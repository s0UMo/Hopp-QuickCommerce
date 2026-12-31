import crypto from "node:crypto";
import { Router } from "express";
import Razorpay from "razorpay";
import { z } from "zod";
import { CreateOrderInputSchema, MAX_QTY_PER_SKU } from "@hopp/shared";
import { getSupabaseAdmin } from "../lib/supabase.js";
import {
  aggregateCartItems,
  atomicCreditWalletBalance,
  atomicDecrementStock,
  atomicDeductWalletBalance,
  restoreStock,
} from "../lib/inventoryWallet.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();

const FREE_DELIVERY_THRESHOLD_INR = 199;
const DELIVERY_FEE_INR = 25;

const TopupCreateSchema = z.object({
  amount_inr: z.number().min(50, "Minimum top-up is ₹50").max(10000, "Maximum top-up is ₹10,000"),
});

const TopupVerifySchema = z.object({
  amount_inr: z.number().positive().optional(),
  razorpay_order_id: z.string().min(1),
  razorpay_payment_id: z.string().min(1),
  razorpay_signature: z.string().min(1),
});

function getRazorpayClient(): { client: Razorpay; keyId: string; keySecret: string } {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret || keyId.includes("your_key_id")) {
    throw new Error("Missing RAZORPAY_KEY_ID or RAZORPAY_KEY_SECRET in environment.");
  }
  return {
    client: new Razorpay({ key_id: keyId, key_secret: keySecret }),
    keyId,
    keySecret,
  };
}

router.get("/", requireAuth, async (req, res) => {
  try {
    const supabase = getSupabaseAdmin();

    const [{ data: profile, error: profErr }, { data: transactions, error: txErr }] =
      await Promise.all([
        supabase
          .from("profiles")
          .select("wallet_balance_inr")
          .eq("id", req.user!.id)
          .single(),
        supabase
          .from("wallet_transactions")
          .select("id, type, amount_inr, title, reference_id, status, created_at")
          .eq("user_id", req.user!.id)
          .order("created_at", { ascending: false })
          .limit(30),
      ]);

    if (profErr) {
      res.status(500).json({ error: profErr.message });
      return;
    }

    res.json({
      balance_inr: Number(profile?.wallet_balance_inr ?? 0),
      transactions: txErr ? [] : (transactions ?? []),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load wallet";
    res.status(500).json({ error: message });
  }
});

router.post("/topup/create-order", requireAuth, async (req, res) => {
  const parsed = TopupCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message ?? "Invalid top-up amount",
    });
    return;
  }

  try {
    const { client: razorpay, keyId } = getRazorpayClient();
    const amountPaise = Math.round(parsed.data.amount_inr * 100);

    const rzpOrder = await razorpay.orders.create({
      amount: amountPaise,
      currency: "INR",
      receipt: `wallet_${req.user!.id.slice(0, 8)}_${Date.now()}`,
      notes: {
        type: "wallet_topup",
        customer_id: req.user!.id,
      },
    });

    res.status(201).json({
      razorpayOrderId: rzpOrder.id,
      amount: amountPaise,
      currency: "INR",
      keyId,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to create wallet top-up order";
    res.status(500).json({ error: message });
  }
});

router.post("/topup/verify", requireAuth, async (req, res) => {
  const parsed = TopupVerifySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: "Invalid verification payload",
      details: parsed.error.flatten(),
    });
    return;
  }

  try {
    const { client: razorpay, keySecret } = getRazorpayClient();
    const {
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
    } = parsed.data;

    const expectedSignature = crypto
      .createHmac("sha256", keySecret)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest("hex");

    const sigBuf = Buffer.from(razorpay_signature);
    const expectedBuf = Buffer.from(expectedSignature);
    const isValid =
      sigBuf.length === expectedBuf.length &&
      crypto.timingSafeEqual(sigBuf, expectedBuf);

    if (!isValid) {
      res.status(400).json({ error: "Invalid Razorpay payment signature" });
      return;
    }

    // Never trust client-supplied amount_inr: fetch authoritative payment details from Razorpay.
    const payment = await razorpay.payments.fetch(razorpay_payment_id);
    if (payment.order_id !== razorpay_order_id) {
      res.status(400).json({ error: "Razorpay payment does not match order ID" });
      return;
    }
    if (payment.status !== "captured" && payment.status !== "authorized") {
      res.status(400).json({ error: "Razorpay payment is not captured" });
      return;
    }
    if (payment.currency !== "INR") {
      res.status(400).json({ error: "Unsupported payment currency" });
      return;
    }

    const verifiedAmountInr = Math.round((Number(payment.amount) / 100) * 100) / 100;
    if (verifiedAmountInr < 50 || verifiedAmountInr > 10000) {
      res.status(400).json({ error: "Verified payment amount is outside allowed bounds" });
      return;
    }

    const supabase = getSupabaseAdmin();

    // Prevent double-crediting the same Razorpay payment via unique constraint on reference_id
    const { data: existingTx } = await supabase
      .from("wallet_transactions")
      .select("id")
      .eq("reference_id", razorpay_payment_id)
      .maybeSingle();

    const { data: profile, error: profErr } = await supabase
      .from("profiles")
      .select("wallet_balance_inr")
      .eq("id", req.user!.id)
      .single();

    if (profErr) {
      const hint = profErr.message.includes("wallet_balance_inr")
        ? "Wallet migration missing: run supabase/migrations/20260102000000_hopp_wallet.sql in Supabase SQL Editor."
        : profErr.message;
      res.status(500).json({ error: hint });
      return;
    }
    if (!profile) {
      res.status(404).json({ error: "Profile not found" });
      return;
    }

    const currentBalance = Number(profile.wallet_balance_inr ?? 0);
    if (existingTx) {
      res.json({ ok: true, balance_inr: currentBalance, alreadyCredited: true });
      return;
    }

    const { error: txErr } = await supabase.from("wallet_transactions").insert({
      user_id: req.user!.id,
      type: "credit",
      amount_inr: verifiedAmountInr,
      title: "Added via Razorpay",
      reference_id: razorpay_payment_id,
      status: "completed",
    });

    if (txErr) {
      if (txErr.code === "23505") {
        res.json({ ok: true, balance_inr: currentBalance, alreadyCredited: true });
        return;
      }
      res.status(500).json({ error: txErr.message });
      return;
    }

    const creditResult = await atomicCreditWalletBalance(
      supabase,
      req.user!.id,
      verifiedAmountInr
    );
    if (!creditResult.ok) {
      res.status(500).json({ error: creditResult.error });
      return;
    }

    res.json({ ok: true, balance_inr: creditResult.balanceInr });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Wallet top-up verification failed";
    res.status(500).json({ error: message });
  }
});

router.post("/pay-order", requireAuth, async (req, res) => {
  const parsed = CreateOrderInputSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: "Invalid order payload",
      details: parsed.error.flatten(),
    });
    return;
  }

  try {
    const supabase = getSupabaseAdmin();
    const aggregatedItems = aggregateCartItems(parsed.data.items);
    const productIds = aggregatedItems.map((i) => i.product_id);

    const [{ data: dbProducts, error: prodError }, { data: profile, error: profErr }] =
      await Promise.all([
        supabase
          .from("products")
          .select("id, title, price_inr, stock_qty, is_active")
          .in("id", productIds),
        supabase
          .from("profiles")
          .select("wallet_balance_inr")
          .eq("id", req.user!.id)
          .single(),
      ]);

    if (prodError || !dbProducts || dbProducts.length === 0) {
      res.status(400).json({ error: "Unable to verify products in cart" });
      return;
    }
    if (profErr) {
      const hint = profErr.message.includes("wallet_balance_inr")
        ? "Wallet migration missing: run supabase/migrations/20260102000000_hopp_wallet.sql in Supabase SQL Editor."
        : profErr.message;
      res.status(500).json({ error: hint });
      return;
    }
    if (!profile) {
      res.status(404).json({ error: "Customer profile not found" });
      return;
    }

    const productMap = new Map(dbProducts.map((p) => [p.id, p]));
    let subtotalInr = 0;
    const orderItemsToInsert: Array<{
      product_id: string;
      title_snapshot: string;
      price_inr: number;
      quantity: number;
    }> = [];

    for (const item of aggregatedItems) {
      const dbProd = productMap.get(item.product_id);
      if (!dbProd || !dbProd.is_active) {
        res.status(400).json({ error: `Product ${item.product_id} is unavailable` });
        return;
      }
      if (item.quantity > MAX_QTY_PER_SKU) {
        res.status(400).json({
          error: `Maximum ${MAX_QTY_PER_SKU} units allowed per order for ${dbProd.title}`,
        });
        return;
      }
      if (dbProd.stock_qty < item.quantity) {
        res.status(409).json({
          error: `Insufficient stock for ${dbProd.title} (${dbProd.stock_qty} available)`,
        });
        return;
      }
      const unitPrice = Number(dbProd.price_inr);
      subtotalInr += unitPrice * item.quantity;
      orderItemsToInsert.push({
        product_id: dbProd.id,
        title_snapshot: dbProd.title,
        price_inr: unitPrice,
        quantity: item.quantity,
      });
    }

    const deliveryFeeInr =
      subtotalInr >= FREE_DELIVERY_THRESHOLD_INR ? 0 : DELIVERY_FEE_INR;
    const totalInr = Math.round((subtotalInr + deliveryFeeInr) * 100) / 100;

    // 1. Atomically decrement stock first (compensating rollback on any failure)
    const stockResult = await atomicDecrementStock(supabase, aggregatedItems);
    if (!stockResult.ok) {
      const failedTitle = productMap.get(stockResult.failedProductId)?.title ?? "item";
      res.status(409).json({
        error: `Insufficient stock for ${failedTitle} (${stockResult.availableQty} available)`,
      });
      return;
    }

    // 2. Atomically deduct wallet balance so concurrent double-spend requests cannot both succeed
    const debitResult = await atomicDeductWalletBalance(supabase, req.user!.id, totalInr);
    if (!debitResult.ok) {
      await restoreStock(supabase, aggregatedItems);
      if (debitResult.insufficient) {
        res.status(409).json({
          error: `Insufficient Hopp Wallet balance (₹${debitResult.balanceInr.toFixed(2)} available, ₹${totalInr.toFixed(2)} required).`,
        });
      } else {
        res.status(409).json({ error: debitResult.error });
      }
      return;
    }

    const deliveryOtp = String(crypto.randomInt(1000, 10000));

    const { data: order, error: orderError } = await supabase
      .from("orders")
      .insert({
        customer_id: req.user!.id,
        warehouse_id: parsed.data.warehouse_id,
        address_snapshot: parsed.data.address_snapshot,
        subtotal_inr: subtotalInr,
        delivery_fee_inr: deliveryFeeInr,
        total_inr: totalInr,
        payment_status: "paid",
        order_status: "placed",
        razorpay_payment_id: `wallet_${Date.now()}_${crypto.randomUUID().slice(0, 8)}`,
        delivery_otp: deliveryOtp,
      })
      .select("id")
      .single();

    if (orderError || !order) {
      await Promise.all([
        atomicCreditWalletBalance(supabase, req.user!.id, totalInr),
        restoreStock(supabase, aggregatedItems),
      ]);
      res.status(500).json({
        error: orderError?.message ?? "Failed to create wallet order",
      });
      return;
    }

    await Promise.all([
      supabase.from("order_items").insert(
        orderItemsToInsert.map((item) => ({
          order_id: order.id,
          ...item,
        }))
      ),
      supabase.from("wallet_transactions").insert({
        user_id: req.user!.id,
        type: "debit",
        amount_inr: totalInr,
        title: `Placed Order #${order.id.slice(0, 8)}`,
        reference_id: order.id,
        status: "completed",
      }),
    ]);

    res.status(201).json({
      ok: true,
      orderId: order.id,
      deliveryOtp,
      balance_inr: debitResult.balanceInr,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to pay with Hopp Wallet";
    res.status(500).json({ error: message });
  }
});

export default router;
