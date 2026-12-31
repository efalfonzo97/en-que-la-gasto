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

-- Cotizaciones de cada espacio para pasar otras monedas a la moneda principal,
-- por ejemplo {"BRL": 250, "USD": 1200} en un espacio en pesos
-- (1 real = 250 pesos). Vacío = las otras monedas no entran en los totales.
alter table public.households add column if not exists rates jsonb not null default '{}'::jsonb;
