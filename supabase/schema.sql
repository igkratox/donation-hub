-- Run this in Supabase SQL Editor (https://supabase.com/dashboard -> SQL Editor)

create table if not exists public.donations (
  id uuid primary key default gen_random_uuid(),
  project_id text not null,
  project_name text,
  donor_name text not null,
  is_anonymous boolean not null default false,
  sender_number text,
  donor_contact text,
  user_key text,
  user_username text,
  user_email text,
  user_phone text,
  amount numeric(12, 2) not null check (amount > 0),
  currency text not null default 'BDT',
  method text not null,
  trx_id text,
  message text,
  screenshot_url text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  telegram_message_id bigint,
  created_at timestamptz not null default now(),
  approved_at timestamptz
);

-- Safe migrations if you already ran an earlier version of this schema:
alter table public.donations drop constraint if exists donations_method_check;
alter table public.donations add column if not exists is_anonymous boolean not null default false;
alter table public.donations add column if not exists sender_number text;
alter table public.donations add column if not exists donor_contact text;
alter table public.donations add column if not exists user_key text;
alter table public.donations add column if not exists user_username text;
alter table public.donations add column if not exists user_email text;
alter table public.donations add column if not exists user_phone text;

create index if not exists idx_donations_leaderboard
  on public.donations (project_id, status, amount desc, created_at desc);

alter table public.donations enable row level security;

drop policy if exists "Public can read approved donations" on public.donations;
create policy "Public can read approved donations"
  on public.donations
  for select
  using (status = 'approved');

-- Registered / Connected Projects (auto-tracked when a project fetches leaderboard or submits)
create table if not exists public.projects (
  id text primary key,
  name text,
  last_seen_at timestamptz not null default now()
);

alter table public.projects enable row level security;

-- Dynamic Payment Methods (managed directly via Telegram Bot!)
create table if not exists public.payment_methods (
  id text primary key,
  label text not null,
  type text not null default 'number' check (type in ('number', 'qr', 'link')),
  value text,
  qr_url text,
  logo_url text,
  accent text not null default '#3b82f6',
  instruction text,
  sort_order int not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.payment_methods enable row level security;

drop policy if exists "Public can read active payment methods" on public.payment_methods;
create policy "Public can read active payment methods"
  on public.payment_methods
  for select
  using (is_active = true);

-- Default payment methods (you can edit/delete/add more anytime from Telegram)
insert into public.payment_methods (id, label, type, value, qr_url, accent, instruction, sort_order)
values
  ('bkash', 'bKash', 'number', '017XXXXXXXX', null, '#E2136E', 'bKash App -> Send Money -> Enter number & amount -> Submit Sender Number & TrxID below.', 1),
  ('nagad', 'Nagad', 'number', '017XXXXXXXX', null, '#F6921E', 'Nagad App -> Send Money -> Enter number & amount -> Submit Sender Number & TrxID below.', 2),
  ('rocket', 'Rocket', 'number', '017XXXXXXXX', null, '#8C3494', 'Rocket App -> Send Money -> Enter number & amount -> Submit Sender Number & TrxID below.', 3),
  ('bangla_qr', 'Bangla QR', 'qr', null, '/bangla-qr.svg', '#00A859', 'Scan with bKash, Nagad, Rocket, or any Bangla QR banking app. Or download the QR.', 4),
  ('visa', 'Visa / Card', 'link', 'https://ko-fi.com/yourhandle', null, '#2563EB', 'Donate internationally or locally using Visa / Mastercard via our card checkout link.', 5)
on conflict (id) do nothing;

-- Create public storage bucket for donation screenshots, QR codes, and logos
insert into storage.buckets (id, name, public)
values ('donation-screenshots', 'donation-screenshots', true)
on conflict (id) do nothing;

drop policy if exists "Public read access for donation screenshots" on storage.objects;
create policy "Public read access for donation screenshots"
  on storage.objects
  for select
  using (bucket_id = 'donation-screenshots');

-- Explicit grants for Supabase new secret keys / API roles
grant usage on schema public to anon, authenticated, service_role;
grant all on table public.donations, public.projects, public.payment_methods to service_role;
grant select on table public.donations, public.payment_methods to anon, authenticated;

-- Lightweight per-project analytics events (visits, checks, donate clicks, leaderboard clicks)
create table if not exists public.site_events (
  id bigint generated always as identity primary key,
  project_id text not null,
  event_type text not null,
  meta jsonb,
  created_at timestamptz not null default now()
);
create index if not exists idx_site_events_project_type
  on public.site_events (project_id, event_type, created_at desc);
alter table public.site_events enable row level security;
