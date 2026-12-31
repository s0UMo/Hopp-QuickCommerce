-- Hopp Security Hardening Migration
-- Fixes:
--   1. Prevents self-escalation of role, warehouse_id, and wallet_balance_inr via Supabase RLS + column privileges (#3)
--   2. Enforces unique Razorpay payment IDs across orders to block replay attacks (#4)
--   3. Provides atomic wallet debit/credit & atomic stock decrement/increment RPCs (#2, #6)

-- 1. Restrict profiles_self_update RLS policy + column-level privileges (#3)
drop policy if exists "profiles_self_update" on public.profiles;
create policy "profiles_self_update"
  on public.profiles for update
  using (auth.uid() = id)
  with check (
    auth.uid() = id
    and role = (select p.role from public.profiles p where p.id = auth.uid())
    and warehouse_id is not distinct from (select p.warehouse_id from public.profiles p where p.id = auth.uid())
    and wallet_balance_inr = (select p.wallet_balance_inr from public.profiles p where p.id = auth.uid())
  );

revoke update on public.profiles from authenticated;
grant update (full_name, avatar_url) on public.profiles to authenticated;

-- 2. Unique constraint on Razorpay payment ID across orders (#4)
create unique index if not exists idx_orders_razorpay_payment_id_unique
  on public.orders (razorpay_payment_id)
  where razorpay_payment_id is not null;

-- 3. Atomic wallet deduction RPC (#2)
create or replace function public.deduct_wallet_balance(
  p_user_id uuid,
  p_amount numeric
)
returns numeric
language plpgsql
security definer
set search_path = public
as $$
declare
  v_next_balance numeric;
begin
  if p_amount is null or p_amount <= 0 then
    raise exception 'Invalid wallet debit amount';
  end if;

  update public.profiles
  set wallet_balance_inr = round((wallet_balance_inr - p_amount)::numeric, 2)
  where id = p_user_id
    and wallet_balance_inr >= p_amount
  returning wallet_balance_inr into v_next_balance;

  if not found then
    raise exception 'Insufficient wallet balance';
  end if;

  return v_next_balance;
end;
$$;

-- 4. Atomic wallet credit RPC (#1 / rollback)
create or replace function public.credit_wallet_balance(
  p_user_id uuid,
  p_amount numeric
)
returns numeric
language plpgsql
security definer
set search_path = public
as $$
declare
  v_next_balance numeric;
begin
  if p_amount is null or p_amount <= 0 then
    raise exception 'Invalid wallet credit amount';
  end if;

  update public.profiles
  set wallet_balance_inr = round((wallet_balance_inr + p_amount)::numeric, 2)
  where id = p_user_id
  returning wallet_balance_inr into v_next_balance;

  if not found then
    raise exception 'Profile not found';
  end if;

  return v_next_balance;
end;
$$;

-- 5. Atomic product stock decrement RPC (#6)
create or replace function public.decrement_product_stock(
  p_product_id uuid,
  p_qty integer
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_next_stock integer;
begin
  if p_qty is null or p_qty <= 0 then
    raise exception 'Invalid stock decrement quantity';
  end if;

  update public.products
  set stock_qty = stock_qty - p_qty
  where id = p_product_id
    and stock_qty >= p_qty
  returning stock_qty into v_next_stock;

  if not found then
    raise exception 'Insufficient stock for product %', p_product_id;
  end if;

  return v_next_stock;
end;
$$;

-- 6. Atomic product stock increment RPC (compensating rollback)
create or replace function public.increment_product_stock(
  p_product_id uuid,
  p_qty integer
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_next_stock integer;
begin
  if p_qty is null or p_qty <= 0 then
    raise exception 'Invalid stock increment quantity';
  end if;

  update public.products
  set stock_qty = stock_qty + p_qty
  where id = p_product_id
  returning stock_qty into v_next_stock;

  if not found then
    raise exception 'Product not found';
  end if;

  return v_next_stock;
end;
$$;

revoke all on function public.deduct_wallet_balance(uuid, numeric) from public, anon, authenticated;
grant execute on function public.deduct_wallet_balance(uuid, numeric) to service_role;

revoke all on function public.credit_wallet_balance(uuid, numeric) from public, anon, authenticated;
grant execute on function public.credit_wallet_balance(uuid, numeric) to service_role;

revoke all on function public.decrement_product_stock(uuid, integer) from public, anon, authenticated;
grant execute on function public.decrement_product_stock(uuid, integer) to service_role;

revoke all on function public.increment_product_stock(uuid, integer) from public, anon, authenticated;
grant execute on function public.increment_product_stock(uuid, integer) to service_role;
