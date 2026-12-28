-- FarmCrew v2.0 — Supabase PostgreSQL Schema & Row-Level Security (PRD Sec 5)
-- Jalankan file ini di Supabase Dashboard -> SQL Editor -> New Query

create extension if not exists "pgcrypto";

-- 1. Users profile (sinkron dari auth.users)
create table if not exists public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  full_name text not null,
  created_at timestamptz not null default now()
);

-- 2. Farm Pods (kebun virtual per box 6 lubang ~6.5L)
create table if not exists public.farm_pods (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.users(id) on delete cascade,
  name text not null,
  crop_type text not null default 'Pakcoy • Wick 6 Lubang (6.5L)',
  autonomy_mode text not null default 'strict' check (autonomy_mode in ('manual', 'strict', 'balanced')),
  ppm_min int not null default 800,
  ppm_max int not null default 1050,
  temp_max numeric(4,1) not null default 28.0,
  tds_cal_factor numeric(4,2) not null default 1.00,
  created_at timestamptz not null default now()
);

-- 3. Pod Members (Owner / Operator / Viewer)
create table if not exists public.pod_members (
  id uuid primary key default gen_random_uuid(),
  pod_id uuid not null references public.farm_pods(id) on delete cascade,
  user_id uuid references public.users(id) on delete cascade,
  email text not null,
  role text not null check (role in ('owner', 'operator', 'viewer')),
  invited_at timestamptz not null default now(),
  unique (pod_id, email)
);

-- 4. Devices (ESP32 fisik + claim_code pairing)
create table if not exists public.devices (
  id uuid primary key default gen_random_uuid(),
  pod_id uuid references public.farm_pods(id) on delete set null,
  device_uid text not null unique,
  claim_code text not null unique,
  api_key_hash text,
  status text not null default 'offline' check (status in ('online', 'offline')),
  last_seen_at timestamptz
);

-- 5. Telemetry Logs (TDS V1.0 + DHT22 + 4 Relay Actuators)
create table if not exists public.telemetry_logs (
  id uuid primary key default gen_random_uuid(),
  pod_id uuid not null references public.farm_pods(id) on delete cascade,
  temperature_c numeric(4,1) not null,
  humidity_pct numeric(4,1) not null,
  tds_ppm int not null,
  vpd_kpa numeric(4,2) not null,
  actuators_json jsonb not null default '{}'::jsonb,
  recorded_at timestamptz not null default now()
);

create index if not exists idx_telemetry_logs_pod_recorded
  on public.telemetry_logs (pod_id, recorded_at desc);

-- 6. Agent Runs (4-Agent Explainability Audit)
create table if not exists public.agent_runs (
  id uuid primary key default gen_random_uuid(),
  pod_id uuid not null references public.farm_pods(id) on delete cascade,
  trigger_type text not null default 'manual',
  observer_json jsonb not null default '{}'::jsonb,
  agronomist_json jsonb not null default '{}'::jsonb,
  operator_json jsonb not null default '{}'::jsonb,
  mandor_verdict text not null,
  block_reason text,
  created_at timestamptz not null default now()
);

create index if not exists idx_agent_runs_pod_created
  on public.agent_runs (pod_id, created_at desc);

-- 7. Actuator Commands & Audit Log
create table if not exists public.actuator_commands (
  id uuid primary key default gen_random_uuid(),
  pod_id uuid not null references public.farm_pods(id) on delete cascade,
  tool_name text not null,
  args_json jsonb not null default '{}'::jsonb,
  source text not null check (source in ('agent', 'manual', 'user', 'interlock', 'watchdog', 'system')),
  status text not null check (status in ('pending_approval', 'queued', 'executed', 'approved', 'blocked', 'rejected')),
  note text,
  created_at timestamptz not null default now(),
  executed_at timestamptz
);

create index if not exists idx_actuator_commands_pod_created
  on public.actuator_commands (pod_id, created_at desc);

-- Helper RLS functions (SECURITY DEFINER agar tidak rekursif)
create or replace function public.is_pod_member(target_pod_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.farm_pods fp
    where fp.id = target_pod_id and fp.owner_id = auth.uid()
  )
  or exists (
    select 1 from public.pod_members pm
    where pm.pod_id = target_pod_id
      and (pm.user_id = auth.uid() or lower(pm.email) = lower(coalesce(auth.jwt() ->> 'email', '')))
  );
$$;

create or replace function public.has_pod_write_role(target_pod_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.farm_pods fp
    where fp.id = target_pod_id and fp.owner_id = auth.uid()
  )
  or exists (
    select 1 from public.pod_members pm
    where pm.pod_id = target_pod_id
      and pm.role in ('owner', 'operator')
      and (pm.user_id = auth.uid() or lower(pm.email) = lower(coalesce(auth.jwt() ->> 'email', '')))
  );
$$;

-- RPC Zero-Friction Device Pairing (Klaim FC-XXXX ke Farm Pod)
create or replace function public.claim_device_for_pod(target_pod_id uuid, input_claim_code text)
returns table (device_uid text, claim_code text, status text)
language plpgsql
security definer
set search_path = public
as $$
declare
  normalized_code text := upper(trim(input_claim_code));
  dev_row public.devices%rowtype;
begin
  if not public.has_pod_write_role(target_pod_id) then
    raise exception 'Tidak punya izin untuk menautkan alat ke pod ini';
  end if;

  select * into dev_row
  from public.devices d
  where upper(d.claim_code) = normalized_code
  limit 1;

  if not found then
    insert into public.devices (pod_id, device_uid, claim_code, status, last_seen_at)
    values (
      target_pod_id,
      'ESP32-' || substring(normalized_code from 4),
      normalized_code,
      'online',
      now()
    )
    returning * into dev_row;
  else
    update public.devices
    set pod_id = target_pod_id,
        status = 'online',
        last_seen_at = now()
    where id = dev_row.id
    returning * into dev_row;
  end if;

  return query select dev_row.device_uid, dev_row.claim_code, dev_row.status;
end;
$$;

-- RPC Lepas Tautan Perangkat ESP32 dari Farm Pod
create or replace function public.unpair_device_for_pod(target_pod_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.has_pod_write_role(target_pod_id) then
    raise exception 'Tidak punya izin untuk melepas tautan alat di pod ini';
  end if;

  update public.devices
  set pod_id = null,
      status = 'offline'
  where pod_id = target_pod_id;
end;
$$;

-- Auto-create public.users + starter Pakcoy Pod #01 saat user register
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  starter_pod_id uuid;
  user_name text;
begin
  user_name := coalesce(nullif(new.raw_user_meta_data ->> 'full_name', ''), split_part(new.email, '@', 1), 'Operator');

  insert into public.users (id, email, full_name)
  values (new.id, lower(new.email), user_name)
  on conflict (id) do update set email = excluded.email, full_name = excluded.full_name;

  insert into public.farm_pods (owner_id, name, crop_type, autonomy_mode)
  values (new.id, 'Pakcoy Pod #01', 'Pakcoy • Wick 6 Lubang (6.5L)', 'strict')
  returning id into starter_pod_id;

  insert into public.pod_members (pod_id, user_id, email, role)
  values (starter_pod_id, new.id, lower(new.email), 'owner')
  on conflict (pod_id, email) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

-- Enable Row Level Security
alter table public.users enable row level security;
alter table public.farm_pods enable row level security;
alter table public.pod_members enable row level security;
alter table public.devices enable row level security;
alter table public.telemetry_logs enable row level security;
alter table public.agent_runs enable row level security;
alter table public.actuator_commands enable row level security;

-- Grants for authenticated role (anon tidak diberi akses tabel privat)
grant usage on schema public to authenticated;
grant select, insert, update on public.users to authenticated;
grant select, insert, update, delete on public.farm_pods to authenticated;
grant select, insert, update, delete on public.pod_members to authenticated;
grant select on public.devices to authenticated;
grant select, insert on public.telemetry_logs to authenticated;
grant select, insert on public.agent_runs to authenticated;
grant select, insert, update on public.actuator_commands to authenticated;
grant execute on function public.claim_device_for_pod(uuid, text) to authenticated;
grant execute on function public.unpair_device_for_pod(uuid) to authenticated;

-- RLS Policies
drop policy if exists "users_self_select" on public.users;
create policy "users_self_select" on public.users
  for select to authenticated using (id = auth.uid());

drop policy if exists "users_self_upsert" on public.users;
create policy "users_self_upsert" on public.users
  for insert to authenticated with check (id = auth.uid());

drop policy if exists "users_self_update" on public.users;
create policy "users_self_update" on public.users
  for update to authenticated using (id = auth.uid());

drop policy if exists "farm_pods_member_select" on public.farm_pods;
create policy "farm_pods_member_select" on public.farm_pods
  for select to authenticated using (public.is_pod_member(id));

drop policy if exists "farm_pods_owner_insert" on public.farm_pods;
create policy "farm_pods_owner_insert" on public.farm_pods
  for insert to authenticated with check (owner_id = auth.uid());

drop policy if exists "farm_pods_writer_update" on public.farm_pods;
create policy "farm_pods_writer_update" on public.farm_pods
  for update to authenticated using (public.has_pod_write_role(id));

drop policy if exists "farm_pods_owner_delete" on public.farm_pods;
create policy "farm_pods_owner_delete" on public.farm_pods
  for delete to authenticated using (owner_id = auth.uid());

drop policy if exists "pod_members_select" on public.pod_members;
create policy "pod_members_select" on public.pod_members
  for select to authenticated using (public.is_pod_member(pod_id));

drop policy if exists "pod_members_owner_manage" on public.pod_members;
create policy "pod_members_owner_manage" on public.pod_members
  for all to authenticated
  using (exists (select 1 from public.farm_pods fp where fp.id = pod_id and fp.owner_id = auth.uid()))
  with check (exists (select 1 from public.farm_pods fp where fp.id = pod_id and fp.owner_id = auth.uid()));

drop policy if exists "devices_pod_member_select" on public.devices;
create policy "devices_pod_member_select" on public.devices
  for select to authenticated using (pod_id is not null and public.is_pod_member(pod_id));

drop policy if exists "telemetry_member_select" on public.telemetry_logs;
create policy "telemetry_member_select" on public.telemetry_logs
  for select to authenticated using (public.is_pod_member(pod_id));

drop policy if exists "telemetry_writer_insert" on public.telemetry_logs;
create policy "telemetry_writer_insert" on public.telemetry_logs
  for insert to authenticated with check (public.has_pod_write_role(pod_id));

drop policy if exists "agent_runs_member_select" on public.agent_runs;
create policy "agent_runs_member_select" on public.agent_runs
  for select to authenticated using (public.is_pod_member(pod_id));

drop policy if exists "agent_runs_writer_insert" on public.agent_runs;
create policy "agent_runs_writer_insert" on public.agent_runs
  for insert to authenticated with check (public.has_pod_write_role(pod_id));

drop policy if exists "commands_member_select" on public.actuator_commands;
create policy "commands_member_select" on public.actuator_commands
  for select to authenticated using (public.is_pod_member(pod_id));

drop policy if exists "commands_writer_insert" on public.actuator_commands;
create policy "commands_writer_insert" on public.actuator_commands
  for insert to authenticated with check (public.has_pod_write_role(pod_id));

drop policy if exists "commands_writer_update" on public.actuator_commands;
create policy "commands_writer_update" on public.actuator_commands
  for update to authenticated using (public.has_pod_write_role(pod_id));

-- Seed contoh hardware ESP32 awal (siap di-claim via kode FC-8492)
insert into public.devices (device_uid, claim_code, status)
values ('ESP32-A4CF12', 'FC-8492', 'offline')
on conflict (claim_code) do nothing;

-- Aktifkan Supabase Realtime pada tabel utama
do $$
begin
  alter publication supabase_realtime add table public.farm_pods;
exception when duplicate_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table public.telemetry_logs;
exception when duplicate_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table public.agent_runs;
exception when duplicate_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table public.actuator_commands;
exception when duplicate_object then null;
end $$;
