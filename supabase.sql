-- Ads2AM storage. Safe to run again. Only the server (service key) can reach any of it.
create table if not exists public.bookings (
  id text primary key,
  data jsonb not null,
  version integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists bookings_order on public.bookings ((data->>'razorpay_order_id'));
create table if not exists public.invoice_counters (fy text primary key, last integer not null);
-- rate changes, publisher emails and cutoffs, staff accounts (passwords are stored only as hashes)
create table if not exists public.settings (key text primary key, data jsonb not null);
alter table public.settings enable row level security;
revoke all on public.settings from anon, authenticated;
grant select, insert, update on public.settings to service_role;
-- row level security with no policies: the public (anon) key can read and write nothing
alter table public.bookings enable row level security;
alter table public.invoice_counters enable row level security;
revoke all on public.bookings, public.invoice_counters from anon, authenticated;

create or replace function public.pay_booking(p_id text, p_payment text, p_via text, p_fy text, p_patch jsonb)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare b jsonb; n integer;
begin
  select data into b from public.bookings where id = p_id for update;
  if b is null then return null; end if;
  if b ? 'paid_at' then return jsonb_build_object('fresh', false, 'booking', b); end if;
  insert into public.invoice_counters as c (fy, last) values (p_fy || '/A', 1)
    on conflict (fy) do update set last = c.last + 1 returning last into n;
  b := b || p_patch || jsonb_build_object('status', 'PAID', 'razorpay_payment_id', p_payment, 'paid_via', p_via,
    'paid_at', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
    'invoice_no', 'Ads2AM/' || p_fy || '/' || lpad(n::text, greatest(3, length(n::text)), '0'));
  update public.bookings set data = b, version = version + 1 where id = p_id;
  return jsonb_build_object('fresh', true, 'booking', b);
end $$;
revoke execute on function public.pay_booking(text, text, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.pay_booking(text, text, text, text, jsonb) to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('uploads', 'uploads', false, 10485760, array['application/pdf', 'image/jpeg', 'image/png'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
