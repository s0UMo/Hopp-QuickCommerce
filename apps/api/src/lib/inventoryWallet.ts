import type { SupabaseClient } from "@supabase/supabase-js";

export interface CartItemQuantity {
  product_id: string;
  quantity: number;
}

/**
 * Merges duplicate product_id entries so per-product stock checks cannot be bypassed.
 */
export function aggregateCartItems(items: CartItemQuantity[]): CartItemQuantity[] {
  const merged = new Map<string, number>();
  for (const item of items) {
    merged.set(item.product_id, (merged.get(item.product_id) ?? 0) + item.quantity);
  }
  return Array.from(merged.entries()).map(([product_id, quantity]) => ({
    product_id,
    quantity,
  }));
}

function isMissingRpcError(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false;
  return (
    err.code === "PGRST202" ||
    err.code === "42883" ||
    Boolean(err.message?.includes("Could not find the function"))
  );
}

/**
 * Atomically deducts wallet balance using a Postgres RPC when available,
 * falling back to an optimistic Compare-And-Swap loop to stop double-spend races.
 */
export async function atomicDeductWalletBalance(
  supabase: SupabaseClient,
  userId: string,
  amountInr: number
): Promise<
  | { ok: true; balanceInr: number }
  | { ok: false; insufficient: true; balanceInr: number }
  | { ok: false; insufficient: false; error: string }
> {
  const amount = Math.round(amountInr * 100) / 100;
  if (amount <= 0) {
    return { ok: false, insufficient: false, error: "Invalid debit amount" };
  }

  const { data: rpcBalance, error: rpcErr } = await supabase.rpc(
    "deduct_wallet_balance",
    { p_user_id: userId, p_amount: amount }
  );

  if (!rpcErr && rpcBalance !== null && rpcBalance !== undefined) {
    return { ok: true, balanceInr: Number(rpcBalance) };
  }

  if (rpcErr && !isMissingRpcError(rpcErr)) {
    const msg = rpcErr.message ?? "";
    if (msg.toLowerCase().includes("insufficient")) {
      const { data: prof } = await supabase
        .from("profiles")
        .select("wallet_balance_inr")
        .eq("id", userId)
        .maybeSingle();
      return {
        ok: false,
        insufficient: true,
        balanceInr: Number(prof?.wallet_balance_inr ?? 0),
      };
    }
    return { ok: false, insufficient: false, error: msg || "Wallet deduction failed" };
  }

  // Fallback: optimistic CAS retries if migration RPC is not yet installed
  for (let attempt = 0; attempt < 3; attempt++) {
    const { data: profile, error: profErr } = await supabase
      .from("profiles")
      .select("wallet_balance_inr")
      .eq("id", userId)
      .single();

    if (profErr) {
      return { ok: false, insufficient: false, error: profErr.message };
    }

    const currentBalance = Number(profile?.wallet_balance_inr ?? 0);
    if (currentBalance < amount) {
      return { ok: false, insufficient: true, balanceInr: currentBalance };
    }

    const nextBalance = Math.round((currentBalance - amount) * 100) / 100;
    const { data: updated, error: updErr } = await supabase
      .from("profiles")
      .update({ wallet_balance_inr: nextBalance })
      .eq("id", userId)
      .eq("wallet_balance_inr", currentBalance)
      .select("wallet_balance_inr")
      .maybeSingle();

    if (updErr) {
      return { ok: false, insufficient: false, error: updErr.message };
    }
    if (updated) {
      return { ok: true, balanceInr: Number(updated.wallet_balance_inr) };
    }
  }

  return {
    ok: false,
    insufficient: false,
    error: "Wallet balance changed concurrently. Please retry.",
  };
}

/**
 * Atomically credits wallet balance using RPC or optimistic CAS retries.
 */
export async function atomicCreditWalletBalance(
  supabase: SupabaseClient,
  userId: string,
  amountInr: number
): Promise<{ ok: true; balanceInr: number } | { ok: false; error: string }> {
  const amount = Math.round(amountInr * 100) / 100;
  if (amount <= 0) {
    return { ok: false, error: "Invalid credit amount" };
  }

  const { data: rpcBalance, error: rpcErr } = await supabase.rpc(
    "credit_wallet_balance",
    { p_user_id: userId, p_amount: amount }
  );

  if (!rpcErr && rpcBalance !== null && rpcBalance !== undefined) {
    return { ok: true, balanceInr: Number(rpcBalance) };
  }

  if (rpcErr && !isMissingRpcError(rpcErr)) {
    return { ok: false, error: rpcErr.message || "Wallet credit failed" };
  }

  for (let attempt = 0; attempt < 3; attempt++) {
    const { data: profile, error: profErr } = await supabase
      .from("profiles")
      .select("wallet_balance_inr")
      .eq("id", userId)
      .single();

    if (profErr) {
      return { ok: false, error: profErr.message };
    }

    const currentBalance = Number(profile?.wallet_balance_inr ?? 0);
    const nextBalance = Math.round((currentBalance + amount) * 100) / 100;

    const { data: updated, error: updErr } = await supabase
      .from("profiles")
      .update({ wallet_balance_inr: nextBalance })
      .eq("id", userId)
      .eq("wallet_balance_inr", currentBalance)
      .select("wallet_balance_inr")
      .maybeSingle();

    if (updErr) {
      return { ok: false, error: updErr.message };
    }
    if (updated) {
      return { ok: true, balanceInr: Number(updated.wallet_balance_inr) };
    }
  }

  return { ok: false, error: "Wallet balance changed concurrently. Please retry." };
}

/**
 * Restores previously decremented stock quantities (used as compensating rollback).
 */
export async function restoreStock(
  supabase: SupabaseClient,
  items: CartItemQuantity[]
): Promise<void> {
  for (const item of items) {
    const { error: rpcErr } = await supabase.rpc("increment_product_stock", {
      p_product_id: item.product_id,
      p_qty: item.quantity,
    });
    if (!rpcErr) continue;

    for (let attempt = 0; attempt < 3; attempt++) {
      const { data: prod } = await supabase
        .from("products")
        .select("stock_qty")
        .eq("id", item.product_id)
        .maybeSingle();
      if (!prod) break;
      const { data: updated } = await supabase
        .from("products")
        .update({ stock_qty: prod.stock_qty + item.quantity })
        .eq("id", item.product_id)
        .eq("stock_qty", prod.stock_qty)
        .select("id")
        .maybeSingle();
      if (updated) break;
    }
  }
}

/**
 * Atomically decrements stock for every item; rolls back prior items if any fails.
 */
export async function atomicDecrementStock(
  supabase: SupabaseClient,
  items: CartItemQuantity[]
): Promise<
  | { ok: true }
  | { ok: false; failedProductId: string; availableQty: number }
> {
  const succeeded: CartItemQuantity[] = [];

  for (const item of items) {
    const { data: rpcStock, error: rpcErr } = await supabase.rpc(
      "decrement_product_stock",
      { p_product_id: item.product_id, p_qty: item.quantity }
    );

    if (!rpcErr && rpcStock !== null && rpcStock !== undefined) {
      succeeded.push(item);
      continue;
    }

    if (rpcErr && !isMissingRpcError(rpcErr)) {
      const { data: prod } = await supabase
        .from("products")
        .select("stock_qty")
        .eq("id", item.product_id)
        .maybeSingle();
      await restoreStock(supabase, succeeded);
      return {
        ok: false,
        failedProductId: item.product_id,
        availableQty: prod?.stock_qty ?? 0,
      };
    }

    let decremented = false;
    let lastKnownQty = 0;

    for (let attempt = 0; attempt < 3; attempt++) {
      const { data: prod } = await supabase
        .from("products")
        .select("stock_qty")
        .eq("id", item.product_id)
        .maybeSingle();

      if (!prod) break;
      lastKnownQty = prod.stock_qty;
      if (prod.stock_qty < item.quantity) break;

      const { data: updated } = await supabase
        .from("products")
        .update({ stock_qty: prod.stock_qty - item.quantity })
        .eq("id", item.product_id)
        .eq("stock_qty", prod.stock_qty)
        .gte("stock_qty", item.quantity)
        .select("id")
        .maybeSingle();

      if (updated) {
        decremented = true;
        break;
      }
    }

    if (!decremented) {
      await restoreStock(supabase, succeeded);
      return {
        ok: false,
        failedProductId: item.product_id,
        availableQty: lastKnownQty,
      };
    }
    succeeded.push(item);
  }

  return { ok: true };
}
