-- Olivo: permite que cada persona borre SU propia cuenta desde la app (lo exige Apple).
-- Ejecutar una sola vez en Supabase → SQL Editor → New query → pegar todo → Run.
-- Solo borra la cuenta de quien la llama (auth.uid()); sus datos en user_data se borran solos (on delete cascade).

create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'No has iniciado sesión';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
