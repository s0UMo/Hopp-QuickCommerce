-- Hopp Quick-Commerce Schema, pgvector, Realtime & 4-Role RLS
-- Idempotent migration: safe to re-run in Supabase SQL Editor or CLI.

create extension if not exists pgcrypto;
create extension if not exists vector;

-- 1. Warehouses
create table if not exists public.warehouses (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  address text not null,
  lat double precision not null,
  lng double precision not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- 2. Profiles (linked 1:1 to auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text,
  avatar_url text,
  role text not null default 'customer'
    check (role in ('customer', 'warehouse', 'delivery', 'admin')),
  warehouse_id uuid references public.warehouses(id) on delete set null,
  created_at timestamptz not null default now()
);

-- Helper to read current user role without RLS recursion
create or replace function public.current_user_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid();
$$;

-- Trigger to auto-create profile on auth.users insert
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, avatar_url)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'),
    new.raw_user_meta_data ->> 'avatar_url'
  )
  on conflict (id) do update
    set email = excluded.email,
        full_name = coalesce(excluded.full_name, public.profiles.full_name),
        avatar_url = coalesce(excluded.avatar_url, public.profiles.avatar_url);
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 3. Products
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  warehouse_id uuid not null references public.warehouses(id) on delete cascade,
  sku text not null,
  title text not null,
  brand text not null,
  category text not null,
  description text not null default '',
  unit text not null,
  price_inr numeric(10, 2) not null check (price_inr >= 0),
  mrp_inr numeric(10, 2) not null check (mrp_inr >= 0),
  stock_qty integer not null default 0 check (stock_qty >= 0),
  image_urls text[] not null default '{}',
  source_platform text not null default 'seed',
  metadata jsonb not null default '{}'::jsonb,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (warehouse_id, sku)
);

create index if not exists idx_products_warehouse_active
  on public.products (warehouse_id, is_active);
create index if not exists idx_products_category
  on public.products (category);

-- 4. Product Embeddings (768-dim for gemini-embedding-001)
create table if not exists public.product_embeddings (
  product_id uuid primary key references public.products(id) on delete cascade,
  content text not null,
  embedding vector(768) not null
);

create index if not exists idx_product_embeddings_hnsw
  on public.product_embeddings
  using hnsw (embedding vector_cosine_ops);

-- 5. Addresses
create table if not exists public.addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  label text not null check (label in ('Home', 'Work', 'Other')),
  formatted_address text not null,
  landmark text,
  lat double precision not null,
  lng double precision not null,
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_addresses_user on public.addresses (user_id);

-- 6. Orders
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.profiles(id) on delete restrict,
  warehouse_id uuid not null references public.warehouses(id) on delete restrict,
  delivery_agent_id uuid references public.profiles(id) on delete set null,
  address_snapshot jsonb not null,
  subtotal_inr numeric(10, 2) not null check (subtotal_inr >= 0),
  delivery_fee_inr numeric(10, 2) not null default 0 check (delivery_fee_inr >= 0),
  total_inr numeric(10, 2) not null check (total_inr >= 0),
  payment_status text not null default 'pending'
    check (payment_status in ('pending', 'paid', 'failed')),
  razorpay_order_id text,
  razorpay_payment_id text,
  order_status text not null default 'placed'
    check (order_status in (
      'placed',
      'packing',
      'ready_for_pickup',
      'picked_up',
      'out_for_delivery',
      'delivered',
      'cancelled'
    )),
  delivery_otp text,
  agent_lat double precision,
  agent_lng double precision,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_orders_customer on public.orders (customer_id, created_at desc);
create index if not exists idx_orders_warehouse_status on public.orders (warehouse_id, order_status);
create index if not exists idx_orders_agent_status on public.orders (delivery_agent_id, order_status);

-- 7. Order Items
create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete restrict,
  title_snapshot text not null,
  price_inr numeric(10, 2) not null check (price_inr >= 0),
  quantity integer not null check (quantity > 0)
);

create index if not exists idx_order_items_order on public.order_items (order_id);

-- 8. Reviews (unique per user + product)
create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  order_id uuid references public.orders(id) on delete set null,
  rating integer not null check (rating between 1 and 5),
  comment text,
  created_at timestamptz not null default now(),
  unique (user_id, product_id)
);

create index if not exists idx_reviews_product on public.reviews (product_id, created_at desc);

-- Updated_at trigger helper
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_products_updated_at on public.products;
create trigger trg_products_updated_at
  before update on public.products
  for each row execute function public.set_updated_at();

drop trigger if exists trg_orders_updated_at on public.orders;
create trigger trg_orders_updated_at
  before update on public.orders
  for each row execute function public.set_updated_at();

-- 9. Vector Search RPC: match_products
create or replace function public.match_products(
  query_embedding vector(768),
  match_threshold float default 0.3,
  match_count int default 5
)
returns table (
  id uuid,
  warehouse_id uuid,
  title text,
  brand text,
  category text,
  description text,
  unit text,
  price_inr numeric,
  mrp_inr numeric,
  stock_qty integer,
  image_urls text[],
  metadata jsonb,
  similarity float
)
language sql
stable
as $$
  select
    p.id,
    p.warehouse_id,
    p.title,
    p.brand,
    p.category,
    p.description,
    p.unit,
    p.price_inr,
    p.mrp_inr,
    p.stock_qty,
    p.image_urls,
    p.metadata,
    1 - (pe.embedding <=> query_embedding) as similarity
  from public.product_embeddings pe
  join public.products p on p.id = pe.product_id
  where p.is_active = true
    and 1 - (pe.embedding <=> query_embedding) >= match_threshold
  order by pe.embedding <=> query_embedding
  limit match_count;
$$;

-- 10. Enable Supabase Realtime on orders (idempotent)
do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'orders'
  ) then
    alter publication supabase_realtime add table public.orders;
  end if;
end $$;

-- 11. Row-Level Security (RLS)
alter table public.warehouses enable row level security;
alter table public.profiles enable row level security;
alter table public.products enable row level security;
alter table public.product_embeddings enable row level security;
alter table public.addresses enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.reviews enable row level security;

-- Warehouses policies
drop policy if exists "warehouses_public_read" on public.warehouses;
create policy "warehouses_public_read"
  on public.warehouses for select
  using (is_active = true or public.current_user_role() = 'admin');

drop policy if exists "warehouses_admin_all" on public.warehouses;
create policy "warehouses_admin_all"
  on public.warehouses for all
  using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

-- Profiles policies
drop policy if exists "profiles_self_or_admin_read" on public.profiles;
create policy "profiles_self_or_admin_read"
  on public.profiles for select
  using (auth.uid() = id or public.current_user_role() = 'admin');

drop policy if exists "profiles_self_update" on public.profiles;
create policy "profiles_self_update"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

drop policy if exists "profiles_admin_all" on public.profiles;
create policy "profiles_admin_all"
  on public.profiles for all
  using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

-- Products policies
drop policy if exists "products_public_read" on public.products;
create policy "products_public_read"
  on public.products for select
  using (
    is_active = true
    or public.current_user_role() in ('warehouse', 'admin')
  );

drop policy if exists "products_warehouse_admin_write" on public.products;
create policy "products_warehouse_admin_write"
  on public.products for all
  using (public.current_user_role() in ('warehouse', 'admin'))
  with check (public.current_user_role() in ('warehouse', 'admin'));

-- Product embeddings policies
drop policy if exists "embeddings_public_read" on public.product_embeddings;
create policy "embeddings_public_read"
  on public.product_embeddings for select
  using (true);

drop policy if exists "embeddings_warehouse_admin_write" on public.product_embeddings;
create policy "embeddings_warehouse_admin_write"
  on public.product_embeddings for all
  using (public.current_user_role() in ('warehouse', 'admin'))
  with check (public.current_user_role() in ('warehouse', 'admin'));

-- Addresses policies
drop policy if exists "addresses_owner_all" on public.addresses;
create policy "addresses_owner_all"
  on public.addresses for all
  using (auth.uid() = user_id or public.current_user_role() = 'admin')
  with check (auth.uid() = user_id or public.current_user_role() = 'admin');

-- Orders policies
drop policy if exists "orders_read_by_role" on public.orders;
create policy "orders_read_by_role"
  on public.orders for select
  using (
    auth.uid() = customer_id
    or auth.uid() = delivery_agent_id
    or public.current_user_role() in ('warehouse', 'admin')
    or (
      public.current_user_role() = 'delivery'
      and order_status = 'ready_for_pickup'
      and delivery_agent_id is null
    )
  );

drop policy if exists "orders_customer_insert" on public.orders;
create policy "orders_customer_insert"
  on public.orders for insert
  with check (auth.uid() = customer_id);

drop policy if exists "orders_staff_update" on public.orders;
create policy "orders_staff_update"
  on public.orders for update
  using (
    public.current_user_role() in ('warehouse', 'admin')
    or (
      public.current_user_role() = 'delivery'
      and (
        delivery_agent_id = auth.uid()
        or (order_status = 'ready_for_pickup' and delivery_agent_id is null)
      )
    )
  );

-- Order items policies
drop policy if exists "order_items_read_via_order" on public.order_items;
create policy "order_items_read_via_order"
  on public.order_items for select
  using (
    exists (
      select 1 from public.orders o
      where o.id = order_id
        and (
          o.customer_id = auth.uid()
          or o.delivery_agent_id = auth.uid()
          or public.current_user_role() in ('warehouse', 'admin')
        )
    )
  );

drop policy if exists "order_items_customer_insert" on public.order_items;
create policy "order_items_customer_insert"
  on public.order_items for insert
  with check (
    exists (
      select 1 from public.orders o
      where o.id = order_id and o.customer_id = auth.uid()
    )
  );

-- Reviews policies
drop policy if exists "reviews_public_read" on public.reviews;
create policy "reviews_public_read"
  on public.reviews for select
  using (true);

drop policy if exists "reviews_auth_insert" on public.reviews;
create policy "reviews_auth_insert"
  on public.reviews for insert
  with check (auth.uid() = user_id);

drop policy if exists "reviews_owner_or_admin_delete" on public.reviews;
create policy "reviews_owner_or_admin_delete"
  on public.reviews for delete
  using (auth.uid() = user_id or public.current_user_role() = 'admin');

-- 12. Role Grants for PostgREST (anon, authenticated, service_role)
grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant all on all routines in schema public to service_role;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant select on public.warehouses, public.products, public.product_embeddings, public.reviews to anon;

