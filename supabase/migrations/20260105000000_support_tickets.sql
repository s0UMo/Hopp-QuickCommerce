-- Customer support tickets (raised via Hopp Support Chatbot or Customer Support tab)
create table if not exists public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  order_id uuid references public.orders(id) on delete set null,
  subject text not null,
  description text not null,
  category text not null default 'other'
    check (category in ('delivery', 'missing_item', 'damaged_item', 'payment', 'refund', 'other')),
  priority text not null default 'normal'
    check (priority in ('low', 'normal', 'high')),
  status text not null default 'open'
    check (status in ('open', 'in_progress', 'resolved', 'closed')),
  source text not null default 'chatbot'
    check (source in ('chatbot', 'support_page')),
  resolution_note text,
  refund_amount_inr numeric(10,2),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_support_tickets_user_created
  on public.support_tickets (user_id, created_at desc);

alter table public.support_tickets enable row level security;

drop policy if exists "support_tickets_select_own_or_admin" on public.support_tickets;
create policy "support_tickets_select_own_or_admin"
  on public.support_tickets
  for select
  using (auth.uid() = user_id or public.current_user_role() = 'admin');

drop policy if exists "support_tickets_insert_own" on public.support_tickets;
create policy "support_tickets_insert_own"
  on public.support_tickets
  for insert
  with check (auth.uid() = user_id);

grant all on table public.support_tickets to service_role;
grant select, insert on table public.support_tickets to authenticated;
