-- Append-only history for routine saves and task revisions.
create table if not exists public.workspace_versions (
  household_id uuid not null references public.households(id) on delete cascade,
  operation_id text not null check (length(operation_id) between 1 and 512),
  author_id uuid not null references auth.users(id) on delete cascade,
  entity_type text not null check (entity_type in ('task', 'routine')),
  entity_id text not null check (length(entity_id) between 1 and 240),
  payload jsonb not null check (jsonb_typeof(payload) = 'object'),
  recorded_at timestamptz not null default now(),
  primary key (household_id, operation_id)
);
create index if not exists workspace_versions_lookup
  on public.workspace_versions (household_id, entity_type, recorded_at desc);
alter table public.workspace_versions enable row level security;
revoke all on public.workspace_versions from anon, authenticated;
grant select, insert on public.workspace_versions to authenticated;
create policy "Household reads workspace revisions" on public.workspace_versions
  for select to authenticated using (public.is_household_member(household_id));
create policy "Members append their own revisions" on public.workspace_versions
  for insert to authenticated with check (
    public.is_household_member(household_id) and author_id = (select auth.uid())
  );
