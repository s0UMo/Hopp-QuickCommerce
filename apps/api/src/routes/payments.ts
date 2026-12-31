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

const VerifyPaymentSchema = z.object({
  internalOrderId: z.string().uuid(),
  razorpay_order_id: z.string().min(1),
  razorpay_payment_id: z.string().min(1),
  razorpay_signature: z.string().min(1),
});

function getRazorpayClient(): { client: Razorpay; keyId: string; keySecret: string } {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret || keyId.includes("your_key_id")) {
    throw new Error(
      "Missing RAZORPAY_KEY_ID or RAZORPAY_KEY_SECRET in environment."
    );
  }
  return {
    client: new Razorpay({ key_id: keyId, key_secret: keySecret }),
    keyId,
    keySecret,
  };
}

router.post("/create-order", requireAuth, async (req, res) => {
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
    const { client: razorpay, keyId } = getRazorpayClient();

    const aggregatedItems = aggregateCartItems(parsed.data.items);
    const productIds = aggregatedItems.map((i) => i.product_id);
    const { data: dbProducts, error: prodError } = await supabase
      .from("products")
      .select("id, title, price_inr, stock_qty, warehouse_id, is_active")
      .in("id", productIds);

    if (prodError || !dbProducts || dbProducts.length === 0) {
      res.status(400).json({ error: "Unable to verify products in cart" });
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
        res.status(400).json({
          error: `Product ${item.product_id} is unavailable`,
        });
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

    let walletAppliedInr = 0;
    if (parsed.data.use_wallet) {
      const { data: profile, error: profErr } = await supabase
        .from("profiles")
        .select("wallet_balance_inr")
        .eq("id", req.user!.id)
        .maybeSingle();

      if (profErr) {
        const hint = profErr.message.includes("wallet_balance_inr")
          ? "Wallet migration missing: run supabase/migrations/20260102000000_hopp_wallet.sql in Supabase SQL Editor."
          : profErr.message;
        res.status(500).json({ error: hint });
        return;
      }

      const currentBalance = Math.max(0, Number(profile?.wallet_balance_inr ?? 0));
      walletAppliedInr = Math.round(Math.min(currentBalance, totalInr) * 100) / 100;
      const tentativeRemaining = Math.round((totalInr - walletAppliedInr) * 100) / 100;
      // Razorpay requires a minimum charge of ₹1 (100 paise) for online split orders.
      if (tentativeRemaining > 0 && tentativeRemaining < 1 && totalInr >= 1) {
        walletAppliedInr = Math.max(0, Math.round((totalInr - 1) * 100) / 100);
      }
    }

    const remainingInr = Math.round((totalInr - walletAppliedInr) * 100) / 100;
    if (remainingInr <= 0) {
      res.status(400).json({
        error: "Hopp Wallet balance covers the full order total. Use wallet checkout instead.",
      });
      return;
    }

    const amountPaise = Math.round(remainingInr * 100);

    // 1. Create pending internal order in Supabase
    const { data: order, error: orderError } = await supabase
      .from("orders")
      .insert({
        customer_id: req.user!.id,
        warehouse_id: parsed.data.warehouse_id,
        address_snapshot: parsed.data.address_snapshot,
        subtotal_inr: subtotalInr,
        delivery_fee_inr: deliveryFeeInr,
        total_inr: totalInr,
        payment_status: "pending",
        order_status: "placed",
      })
      .select("id")
      .single();

    if (orderError || !order) {
      res.status(500).json({
        error: orderError?.message ?? "Failed to create internal order",
      });
      return;
    }

    // 2. Insert order_items
    const { error: itemsError } = await supabase.from("order_items").insert(
      orderItemsToInsert.map((item) => ({
        order_id: order.id,
        ...item,
      }))
    );

    if (itemsError) {
      res.status(500).json({ error: itemsError.message });
      return;
    }

    // 3. Reserve pending wallet debit record if partial wallet balance was applied
    if (walletAppliedInr > 0) {
      const { error: walletTxErr } = await supabase
        .from("wallet_transactions")
        .insert({
          user_id: req.user!.id,
          type: "debit",
          amount_inr: walletAppliedInr,
          title: `Wallet split for Order #${order.id.slice(0, 8)}`,
          reference_id: order.id,
          status: "pending",
        });

      if (walletTxErr) {
        res.status(500).json({ error: walletTxErr.message });
        return;
      }
    }

    // 4. Create Razorpay Order for the remaining payable amount
    const rzpOrder = await razorpay.orders.create({
      amount: amountPaise,
      currency: "INR",
      receipt: order.id,
      notes: {
        internal_order_id: order.id,
        customer_id: req.user!.id,
        wallet_applied_inr: String(walletAppliedInr),
      },
    });

    await supabase
      .from("orders")
      .update({ razorpay_order_id: rzpOrder.id })
      .eq("id", order.id);

    res.status(201).json({
      razorpayOrderId: rzpOrder.id,
      amount: amountPaise,
      walletAppliedInr,
      currency: "INR",
      keyId,
      internalOrderId: order.id,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to create payment order";
    res.status(500).json({ error: message });
  }
});

router.post("/cod-order", requireAuth, async (req, res) => {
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
    const { data: dbProducts, error: prodError } = await supabase
      .from("products")
      .select("id, title, price_inr, stock_qty, warehouse_id, is_active")
      .in("id", productIds);

    if (prodError || !dbProducts || dbProducts.length === 0) {
      res.status(400).json({ error: "Unable to verify products in cart" });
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

    // Atomically decrement stock before creating the COD order
    const dec = await atomicDecrementStock(supabase, aggregatedItems);
    if (!dec.ok) {
      const failedTitle =
        productMap.get(dec.failedProductId)?.title ?? "item";
      res.status(409).json({
        error: `Insufficient stock for ${failedTitle} (${dec.availableQty} available)`,
      });
      return;
    }

    const { data: order, error: orderError } = await supabase
      .from("orders")
      .insert({
        customer_id: req.user!.id,
        warehouse_id: parsed.data.warehouse_id,
        address_snapshot: parsed.data.address_snapshot,
        subtotal_inr: subtotalInr,
        delivery_fee_inr: deliveryFeeInr,
        total_inr: totalInr,
        payment_status: "pending",
        razorpay_order_id: "cod",
        order_status: "placed",
      })
      .select("id")
      .single();

    if (orderError || !order) {
      await restoreStock(supabase, aggregatedItems);
      res.status(500).json({
        error: orderError?.message ?? "Failed to create COD order",
      });
      return;
    }

    const { error: itemsError } = await supabase.from("order_items").insert(
      orderItemsToInsert.map((item) => ({
        order_id: order.id,
        ...item,
      }))
    );

    if (itemsError) {
      await restoreStock(supabase, aggregatedItems);
      res.status(500).json({ error: itemsError.message });
      return;
    }

    res.status(201).json({
      ok: true,
      orderId: order.id,
      total_inr: totalInr,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to create COD order";
    res.status(500).json({ error: message });
  }
});

const CancelPaymentSchema = z.object({
  internalOrderId: z.string().uuid(),
  reason: z.enum(["dismissed", "failed"]).default("dismissed"),
});

router.post("/cancel", requireAuth, async (req, res) => {
  const parsed = CancelPaymentSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid cancel payload" });
    return;
  }

  try {
    const supabase = getSupabaseAdmin();
    const { data: existingOrder } = await supabase
      .from("orders")
      .select("id, customer_id, payment_status, order_status")
      .eq("id", parsed.data.internalOrderId)
      .maybeSingle();

    if (!existingOrder) {
      res.status(404).json({ error: "Order not found" });
      return;
    }
    if (existingOrder.customer_id !== req.user!.id) {
      res.status(403).json({ error: "Forbidden" });
      return;
    }
    if (existingOrder.payment_status === "paid") {
      res.json({ ok: false, alreadyPaid: true });
      return;
    }

    const nextPaymentStatus =
      parsed.data.reason === "failed" ? "failed" : existingOrder.payment_status;

    await Promise.all([
      supabase
        .from("orders")
        .update({
          order_status: "cancelled",
          payment_status: nextPaymentStatus,
        })
        .eq("id", existingOrder.id),
      supabase
        .from("wallet_transactions")
        .update({ status: "failed" })
        .eq("reference_id", existingOrder.id)
        .eq("user_id", req.user!.id)
        .eq("type", "debit")
        .eq("status", "pending"),
    ]);

    res.json({ ok: true, orderId: existingOrder.id, order_status: "cancelled" });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : "Failed to cancel order",
    });
  }
});

router.post("/verify", requireAuth, async (req, res) => {
  const parsed = VerifyPaymentSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: "Invalid verification payload",
      details: parsed.error.flatten(),
    });
    return;
  }

  try {
    const supabase = getSupabaseAdmin();
    const { client: razorpay, keySecret } = getRazorpayClient();
    const {
      internalOrderId,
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
      await Promise.all([
        supabase
          .from("orders")
          .update({ payment_status: "failed", order_status: "cancelled" })
          .eq("id", internalOrderId)
          .eq("customer_id", req.user!.id)
          .neq("payment_status", "paid"),
        supabase
          .from("wallet_transactions")
          .update({ status: "failed" })
          .eq("reference_id", internalOrderId)
          .eq("user_id", req.user!.id)
          .eq("type", "debit")
          .eq("status", "pending"),
      ]);

      res.status(400).json({ error: "Invalid Razorpay payment signature" });
      return;
    }

    // Verify order ownership, razorpay_order_id match, and prevent payment replay across orders
    const { data: existingOrder, error: fetchError } = await supabase
      .from("orders")
      .select("id, customer_id, payment_status, razorpay_order_id")
      .eq("id", internalOrderId)
      .single();

    if (fetchError || !existingOrder) {
      res.status(404).json({ error: "Order not found" });
      return;
    }
    if (existingOrder.customer_id !== req.user!.id) {
      res.status(403).json({ error: "Forbidden" });
      return;
    }
    if (existingOrder.razorpay_order_id !== razorpay_order_id) {
      res.status(400).json({ error: "Razorpay order ID does not match this order" });
      return;
    }
    if (existingOrder.payment_status === "paid") {
      res.json({ ok: true, orderId: internalOrderId, alreadyPaid: true });
      return;
    }

    // Block replay of a Razorpay payment ID already claimed by another order
    const { data: replayOrder } = await supabase
      .from("orders")
      .select("id")
      .eq("razorpay_payment_id", razorpay_payment_id)
      .neq("id", internalOrderId)
      .maybeSingle();

    if (replayOrder) {
      res.status(409).json({
        error: "This Razorpay payment has already been applied to another order.",
      });
      return;
    }

    // Confirm captured/authorized payment directly from Razorpay API
    const payment = await razorpay.payments.fetch(razorpay_payment_id);
    if (payment.order_id !== razorpay_order_id) {
      res.status(400).json({ error: "Razorpay payment does not match order ID" });
      return;
    }
    if (payment.status !== "captured" && payment.status !== "authorized") {
      res.status(400).json({ error: "Razorpay payment is not captured" });
      return;
    }

    // Fetch and aggregate order items, then atomically decrement stock
    const { data: rawItems } = await supabase
      .from("order_items")
      .select("product_id, quantity")
      .eq("order_id", internalOrderId);

    const aggregatedItems = aggregateCartItems(
      (rawItems ?? []).map((item) => ({
        product_id: item.product_id,
        quantity: item.quantity,
      }))
    );

    const stockResult = await atomicDecrementStock(supabase, aggregatedItems);
    if (!stockResult.ok) {
      res.status(409).json({
        error: `Insufficient stock to fulfill item (${stockResult.availableQty} available).`,
      });
      return;
    }

    // If a partial wallet deduction was attached to this order, deduct it atomically
    let walletDeductedAmount = 0;
    let walletTxId: string | null = null;
    const { data: pendingWalletTx } = await supabase
      .from("wallet_transactions")
      .select("id, amount_inr")
      .eq("reference_id", internalOrderId)
      .eq("user_id", req.user!.id)
      .eq("type", "debit")
      .eq("status", "pending")
      .maybeSingle();

    if (pendingWalletTx) {
      const debitAmount = Number(pendingWalletTx.amount_inr);
      const debitResult = await atomicDeductWalletBalance(
        supabase,
        req.user!.id,
        debitAmount
      );

      if (!debitResult.ok) {
        await restoreStock(supabase, aggregatedItems);
        await supabase
          .from("wallet_transactions")
          .update({ status: "failed" })
          .eq("id", pendingWalletTx.id);
        res.status(409).json({
          error: debitResult.insufficient
            ? "Insufficient Hopp Wallet balance to finalize split payment."
            : debitResult.error,
        });
        return;
      }

      walletDeductedAmount = debitAmount;
      walletTxId = pendingWalletTx.id;
    }

    const deliveryOtp = String(crypto.randomInt(1000, 10000));

    // Conditional update ensures only a single request transitions pending -> paid
    const { data: updatedOrder, error: updateError } = await supabase
      .from("orders")
      .update({
        payment_status: "paid",
        order_status: "placed",
        razorpay_payment_id,
        delivery_otp: deliveryOtp,
      })
      .eq("id", internalOrderId)
      .neq("payment_status", "paid")
      .select("id")
      .maybeSingle();

    if (updateError || !updatedOrder) {
      await restoreStock(supabase, aggregatedItems);
      if (walletDeductedAmount > 0) {
        await atomicCreditWalletBalance(supabase, req.user!.id, walletDeductedAmount);
      }
      if (updateError?.code === "23505") {
        res.status(409).json({
          error: "This Razorpay payment has already been applied to another order.",
        });
        return;
      }
      if (!updateError && !updatedOrder) {
        res.json({ ok: true, orderId: internalOrderId, alreadyPaid: true });
        return;
      }
      res.status(500).json({ error: updateError?.message ?? "Payment verification failed" });
      return;
    }

    if (walletTxId) {
      await supabase
        .from("wallet_transactions")
        .update({
          status: "completed",
          title: `Paid toward Order #${internalOrderId.slice(0, 8)}`,
        })
        .eq("id", walletTxId);
    }

    res.json({
      ok: true,
      orderId: internalOrderId,
      deliveryOtp,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Payment verification failed";
    res.status(500).json({ error: message });
  }
});

export default router;
