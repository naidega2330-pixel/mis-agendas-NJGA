-- NUESTRO CALENDARIO: esquema para múltiples calendarios por cuenta e integrantes sin límite fijo.
-- Puedes ejecutar este archivo en un proyecto nuevo o volver a ejecutarlo para actualizar
-- la primera versión (la que permitía un calendario por cuenta y dos integrantes).
-- Nunca publiques la clave service_role/secret en el frontend.

create extension if not exists pgcrypto;

create table if not exists public.calendars (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 50),
  owner_id uuid not null references auth.users(id) on delete cascade,
  invite_code text not null unique default upper(substr(encode(gen_random_bytes(8),'hex'),1,10)),
  created_at timestamptz not null default now()
);

create table if not exists public.calendar_members (
  calendar_id uuid not null references public.calendars(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('owner','member')),
  created_at timestamptz not null default now(),
  primary key (calendar_id,user_id)
);

create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  calendar_id uuid not null references public.calendars(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 90),
  description text not null default '',
  location text not null default '',
  category text not null default 'Otro',
  starts_at timestamptz not null,
  all_day boolean not null default false,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists events_calendar_starts_idx on public.events(calendar_id,starts_at);
create index if not exists calendar_members_user_idx on public.calendar_members(user_id);

create or replace function public.is_calendar_member(p_calendar_id uuid)
returns boolean language sql stable security definer set search_path = public
as $$
  select exists(select 1 from public.calendar_members where calendar_id=p_calendar_id and user_id=auth.uid());
$$;

-- Una misma cuenta puede crear tantos calendarios como necesite.
create or replace function public.create_shared_calendar(p_name text)
returns table(calendar_id uuid, invite_code text)
language plpgsql security definer set search_path = public
as $$
declare new_id uuid; new_code text; clean_name text;
begin
  if auth.uid() is null then raise exception 'Debes iniciar sesión.'; end if;
  clean_name := coalesce(nullif(trim(p_name),''),'Nuevo calendario');
  if char_length(clean_name)>50 then raise exception 'El nombre debe tener máximo 50 caracteres.'; end if;
  insert into public.calendars(name,owner_id) values(clean_name,auth.uid())
  returning id, calendars.invite_code into new_id,new_code;
  insert into public.calendar_members(calendar_id,user_id,role) values(new_id,auth.uid(),'owner');
  return query select new_id,new_code;
end;
$$;

-- Cualquier cuenta puede pertenecer a múltiples calendarios y cada calendario puede
-- tener tantos integrantes como se necesiten. La llave primaria evita duplicados.
create or replace function public.join_shared_calendar(p_code text)
returns uuid language plpgsql security definer set search_path = public
as $$
declare target_id uuid;
begin
  if auth.uid() is null then raise exception 'Debes iniciar sesión.'; end if;
  select id into target_id from public.calendars where invite_code=upper(trim(p_code));
  if target_id is null then raise exception 'El código no es válido.'; end if;
  insert into public.calendar_members(calendar_id,user_id,role)
  values(target_id,auth.uid(),'member')
  on conflict(calendar_id,user_id) do nothing;
  return target_id;
end;
$$;

alter table public.calendars enable row level security;
alter table public.calendar_members enable row level security;
alter table public.events enable row level security;

drop policy if exists "Members can view their calendars" on public.calendars;
create policy "Members can view their calendars" on public.calendars
for select to authenticated using (public.is_calendar_member(id));

drop policy if exists "Owners can update calendar name" on public.calendars;
create policy "Owners can update calendar name" on public.calendars
for update to authenticated using (owner_id=auth.uid()) with check (owner_id=auth.uid());

drop policy if exists "Members can view calendar members" on public.calendar_members;
create policy "Members can view calendar members" on public.calendar_members
for select to authenticated using (public.is_calendar_member(calendar_id));

drop policy if exists "Members can view events" on public.events;
create policy "Members can view events" on public.events
for select to authenticated using (public.is_calendar_member(calendar_id));

drop policy if exists "Members can create events" on public.events;
create policy "Members can create events" on public.events
for insert to authenticated with check (public.is_calendar_member(calendar_id) and created_by=auth.uid());

drop policy if exists "Members can update events" on public.events;
create policy "Members can update events" on public.events
for update to authenticated using (public.is_calendar_member(calendar_id))
with check (public.is_calendar_member(calendar_id));

drop policy if exists "Members can delete events" on public.events;
create policy "Members can delete events" on public.events
for delete to authenticated using (public.is_calendar_member(calendar_id));

grant execute on function public.is_calendar_member(uuid) to authenticated;
grant execute on function public.create_shared_calendar(text) to authenticated;
grant execute on function public.join_shared_calendar(text) to authenticated;
grant select, update on public.calendars to authenticated;
grant select on public.calendar_members to authenticated;
grant select, insert, update, delete on public.events to authenticated;

-- Publica eventos para sincronización en tiempo real, si la publicación está disponible.
do $$
begin
  if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='events') then
    alter publication supabase_realtime add table public.events;
  end if;
exception when undefined_object then
  raise notice 'No existe supabase_realtime; habilita Realtime para events desde el panel de Supabase.';
end $$;
