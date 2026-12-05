create table if not exists public.injury_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  area text not null check (area in ('Knee', 'Lower back', 'Shoulder', 'Ankle')),
  side text not null check (side in ('Left', 'Right')),
  status text not null check (status in ('active', 'healed', 're-injured')),
  safety_outcome text not null check (safety_outcome in ('clear', 'stop')),
  record jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint injury_record_payload_owner_matches check (record ->> 'userId' = user_id::text)
);

create index if not exists injury_records_owner_updated_idx
  on public.injury_records (user_id, updated_at desc);

alter table public.injury_records enable row level security;
grant select, insert, update, delete on public.injury_records to authenticated;

create policy "Injury records are readable by their owner"
  on public.injury_records for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Injury records are insertable by their owner"
  on public.injury_records for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Injury records are editable by their owner"
  on public.injury_records for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Injury records are deletable by their owner"
  on public.injury_records for delete to authenticated
  using ((select auth.uid()) = user_id);

create or replace function public.touch_injury_record_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger touch_injury_record_updated_at_before_update
  before update on public.injury_records
  for each row execute function public.touch_injury_record_updated_at();

revoke all on function public.touch_injury_record_updated_at() from public, anon, authenticated;

comment on table public.injury_records is
  'Private injury context and user-entered safety check-ins. Access is owner-only; this table does not contain or infer exercise rules or phase progression.';
