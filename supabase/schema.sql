-- Mis Finanzas: tabla donde se guarda una copia de los datos de cada usuario.
-- Ejecutar una sola vez en Supabase → SQL Editor → New query → Run.

create table if not exists public.user_data (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

-- La hora la pone el servidor (así no importa si el reloj del teléfono está mal).
create or replace function public.touch_user_data()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists user_data_touch on public.user_data;
create trigger user_data_touch before insert or update on public.user_data
for each row execute function public.touch_user_data();

-- Seguridad: cada persona solo puede ver y cambiar SUS datos.
alter table public.user_data enable row level security;

drop policy if exists "leer mis datos" on public.user_data;
create policy "leer mis datos" on public.user_data
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "crear mis datos" on public.user_data;
create policy "crear mis datos" on public.user_data
  for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "cambiar mis datos" on public.user_data;
create policy "cambiar mis datos" on public.user_data
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

grant select, insert, update on public.user_data to authenticated;

-- Borrar la propia cuenta desde la app: ver supabase/delete_account.sql (también hay que ejecutarlo).
