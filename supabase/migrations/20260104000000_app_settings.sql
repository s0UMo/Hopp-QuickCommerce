-- Persistent application settings (e.g., Admin Test Mode state across server restarts)
create table if not exists public.app_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.app_settings enable row level security;

grant all on table public.app_settings to service_role;

-- Only service_role (backend API) may read/write app_settings; no public/authenticated policies.
