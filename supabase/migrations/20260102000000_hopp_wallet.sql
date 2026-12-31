-- Hopp Wallet Balance & Transactions Migration
-- Idempotent migration: safe to re-run in Supabase SQL Editor or CLI.

alter table public.profiles
  add column if not exists wallet_balance_inr numeric(10, 2) not null default 0
  check (wallet_balance_inr >= 0);

create table if not exists public.wallet_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  type text not null check (type in ('credit', 'debit')),
  amount_inr numeric(10, 2) not null check (amount_inr > 0),
  title text not null,
  reference_id text,
  status text not null default 'completed'
    check (status in ('pending', 'completed', 'failed')),
  created_at timestamptz not null default now()
);

create index if not exists idx_wallet_transactions_user_created
  on public.wallet_transactions (user_id, created_at desc);

create unique index if not exists idx_wallet_transactions_ref_unique
  on public.wallet_transactions (reference_id)
  where reference_id is not null and type = 'credit';

alter table public.wallet_transactions enable row level security;

drop policy if exists "Users can view own wallet transactions" on public.wallet_transactions;
create policy "Users can view own wallet transactions"
  on public.wallet_transactions for select
  using (auth.uid() = user_id);

grant all on public.wallet_transactions to service_role;
grant select on public.wallet_transactions to authenticated;
