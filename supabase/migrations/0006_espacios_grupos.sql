-- En qué la gasto: espacio personal, varios grupos compartidos, cierre de mes y saldar cuentas.
-- Se corre una vez en Supabase: SQL Editor > New query > pegar y ejecutar.
-- Se puede volver a correr sin problema. Solo agrega columnas, tablas y funciones:
-- no borra ni modifica movimientos, fijos, proyectos ni categorías ya cargados.

-- Tipo de espacio. El hogar que ya existe queda como "hogar".
alter table public.households add column if not exists kind text not null default 'hogar';
alter table public.households drop constraint if exists households_kind_check;
alter table public.households add constraint households_kind_check
  check (kind in ('personal', 'hogar', 'viaje', 'otro'));
alter table public.households add column if not exists created_by uuid references auth.users(id) on delete set null;

-- Un solo espacio personal por usuario.
create unique index if not exists households_one_personal
  on public.households (created_by) where kind = 'personal';

-- Rol en el grupo: quien lo creó lo administra.
alter table public.members add column if not exists role text not null default 'miembro';
alter table public.members drop constraint if exists members_role_check;
alter table public.members add constraint members_role_check check (role in ('admin', 'miembro'));

-- En los hogares que ya existen, administran todas las personas que ya tienen cuenta.
update public.members m set role = 'admin'
where m.user_id is not null
  and not exists (
    select 1 from public.members m3 where m3.household_id = m.household_id and m3.role = 'admin'
  );

-- Lo que sobró al cerrar cada mes, confirmado por la persona. Es lo que pasa al mes siguiente.
create table if not exists public.month_closings (
  household_id uuid not null references public.households(id) on delete cascade,
  month text not null check (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  amount numeric(14,2) not null,
  confirmed_by uuid references auth.users(id) on delete set null default auth.uid(),
  confirmed_at timestamptz not null default now(),
  primary key (household_id, month)
);

alter table public.month_closings enable row level security;
drop policy if exists "hogar: cierres" on public.month_closings;
create policy "hogar: cierres" on public.month_closings
  for all using (public.is_member(household_id)) with check (public.is_member(household_id));

-- Pagos entre personas de un grupo para quedar a mano ("Saldar"). No cuentan como gasto.
create table if not exists public.settlements (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  from_member uuid not null references public.members(id) on delete cascade,
  to_member uuid not null references public.members(id) on delete cascade,
  amount numeric(14,2) not null check (amount > 0),
  date date not null default current_date,
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);

create index if not exists settlements_household on public.settlements (household_id);

alter table public.settlements enable row level security;
drop policy if exists "hogar: saldos" on public.settlements;
create policy "hogar: saldos" on public.settlements
  for all using (public.is_member(household_id)) with check (public.is_member(household_id));

-- Categorías y medios de pago iniciales de un espacio nuevo.
create or replace function public.seed_household(hid uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.categories (household_id, name, emoji, kind, essential, sort) values
    (hid, 'Vivienda', '🏠', 'egreso', true, 1),
    (hid, 'Comida', '🛒', 'egreso', true, 2),
    (hid, 'Auto', '🚗', 'egreso', true, 3),
    (hid, 'Deudas', '💳', 'egreso', true, 4),
    (hid, 'Suscripciones', '📺', 'egreso', false, 5),
    (hid, 'Celular', '📱', 'egreso', true, 6),
    (hid, 'Educación', '📚', 'egreso', true, 7),
    (hid, 'Salidas y ocio', '🍿', 'egreso', false, 8),
    (hid, 'Hogar', '🛋️', 'egreso', false, 9),
    (hid, 'Personal y regalos', '🎁', 'egreso', false, 10),
    (hid, 'Otros', '📦', 'egreso', false, 11),
    (hid, 'Sueldo', '💼', 'ingreso', false, 20),
    (hid, 'Otros ingresos', '💰', 'ingreso', false, 21)
  on conflict (household_id, name) do nothing;

  insert into public.accounts (household_id, name, currency) values
    (hid, 'Mercado Pago', 'ARS'),
    (hid, 'Banco', 'ARS'),
    (hid, 'Efectivo', 'ARS'),
    (hid, 'Dólares', 'USD')
  on conflict (household_id, name) do nothing;
end;
$$;

revoke all on function public.seed_household(uuid) from public, anon, authenticated;

-- Crea (si falta) el espacio personal del usuario y devuelve su id.
create or replace function public.ensure_personal_space(my_name text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  hid uuid;
begin
  if auth.uid() is null then
    raise exception 'No hay sesión iniciada';
  end if;

  select id into hid from public.households where created_by = auth.uid() and kind = 'personal';
  if hid is not null then
    return hid;
  end if;

  insert into public.households (name, kind, created_by)
    values ('Personal', 'personal', auth.uid()) returning id into hid;
  insert into public.members (household_id, user_id, name, role)
    values (hid, auth.uid(), coalesce(nullif(trim(my_name), ''), 'Yo'), 'admin');
  perform public.seed_household(hid);
  return hid;
end;
$$;

-- Crea un grupo compartido (hogar, viaje u otro) y deja al usuario como administrador.
create or replace function public.create_group(group_name text, group_kind text, my_name text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  hid uuid;
begin
  if auth.uid() is null then
    raise exception 'No hay sesión iniciada';
  end if;
  if coalesce(trim(group_name), '') = '' then
    raise exception 'Poné un nombre para el grupo';
  end if;

  insert into public.households (name, kind, created_by)
    values (trim(group_name), case when group_kind in ('hogar', 'viaje', 'otro') then group_kind else 'otro' end, auth.uid())
    returning id into hid;
  insert into public.members (household_id, user_id, name, role)
    values (hid, auth.uid(), coalesce(nullif(trim(my_name), ''), 'Yo'), 'admin');
  perform public.seed_household(hid);
  return hid;
end;
$$;

-- Sumarse a un grupo con su código. Si el grupo ya tenía a la persona anotada
-- con el mismo nombre (sin cuenta todavía), toma ese lugar.
create or replace function public.join_group(code text, my_name text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  hid uuid;
  mid uuid;
begin
  if auth.uid() is null then
    raise exception 'No hay sesión iniciada';
  end if;

  select id into hid from public.households
    where invite_code = upper(trim(code)) and kind <> 'personal';
  if hid is null then
    raise exception 'Código inválido';
  end if;

  if exists (select 1 from public.members where household_id = hid and user_id = auth.uid()) then
    return hid;
  end if;

  select id into mid from public.members
    where household_id = hid and user_id is null and lower(trim(name)) = lower(trim(my_name))
    order by created_at limit 1;

  if mid is null then
    insert into public.members (household_id, user_id, name)
      values (hid, auth.uid(), coalesce(nullif(trim(my_name), ''), 'Sin nombre'));
  else
    update public.members set user_id = auth.uid() where id = mid;
  end if;

  return hid;
end;
$$;

grant execute on function public.ensure_personal_space(text) to authenticated;
grant execute on function public.create_group(text, text, text) to authenticated;
grant execute on function public.join_group(text, text) to authenticated;
