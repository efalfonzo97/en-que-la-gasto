-- En qué la gasto: en un gasto compartido, quiénes ya le pasaron su parte a quien pagó.
-- Se corre una vez en Supabase: SQL Editor > New query > pegar y ejecutar.
-- Se puede volver a correr sin problema. No cambia los datos cargados.

-- Lista de personas (ids de members) que ya le devolvieron su parte a quien pagó.
-- Vacía = nadie todavía, como hasta ahora.
alter table public.transactions add column if not exists reimbursed jsonb not null default '[]'::jsonb;
