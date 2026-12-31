-- En qué la gasto: reales (BRL) como moneda de movimientos, medios de pago y grupos.
-- Se corre una vez en Supabase: SQL Editor > New query > pegar y ejecutar.
-- Se puede volver a correr sin problema. No cambia los datos cargados.

alter table public.transactions drop constraint if exists transactions_currency_check;
alter table public.transactions add constraint transactions_currency_check
  check (currency in ('ARS', 'USD', 'BRL'));

alter table public.accounts drop constraint if exists accounts_currency_check;
alter table public.accounts add constraint accounts_currency_check
  check (currency in ('ARS', 'USD', 'BRL'));

-- Moneda principal de cada espacio: en esa moneda se hacen los totales del grupo.
alter table public.households drop constraint if exists households_currency_check;
alter table public.households add constraint households_currency_check
  check (currency in ('ARS', 'USD', 'BRL'));
