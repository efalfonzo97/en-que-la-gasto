-- En qué la gasto: subgrupos dentro de un grupo (por ejemplo, en un viaje:
-- Lai 2 personas, Naty 3, Luci 2, Lili 2) y personas sin cuenta.
-- Se corre una vez en Supabase: SQL Editor > New query > pegar y ejecutar.
-- Se puede volver a correr sin problema. No cambia los datos cargados.

-- Subgrupo de cada persona del grupo. Vacío = la persona va sola.
alter table public.members add column if not exists subgroup text;

-- Suma una persona al grupo aunque todavía no tenga cuenta.
-- Si después crea su cuenta y entra con el código usando el mismo nombre,
-- queda unida a esta persona con todos sus gastos.
create or replace function public.add_person(hid uuid, person_name text, person_subgroup text default null)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  new_id uuid;
begin
  if not public.is_member(hid) then
    raise exception 'No sos parte de este grupo';
  end if;
  if exists (select 1 from public.households where id = hid and kind = 'personal') then
    raise exception 'En tu espacio personal no se suman personas';
  end if;
  if coalesce(trim(person_name), '') = '' then
    raise exception 'Falta el nombre';
  end if;
  insert into public.members (household_id, user_id, name, subgroup)
    values (hid, null, trim(person_name), nullif(trim(coalesce(person_subgroup, '')), ''))
    returning id into new_id;
  return new_id;
end;
$$;

revoke all on function public.add_person(uuid, text, text) from public;
grant execute on function public.add_person(uuid, text, text) to authenticated;
