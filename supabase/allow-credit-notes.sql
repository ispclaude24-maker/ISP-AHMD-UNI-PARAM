-- Fixes: new row violates check constraint "gstr2b_invoices_tax_amount_check".
-- A credit note reduces credit, so its taxable value and tax are saved as negative amounts. These rules refused them.
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run. It changes no saved rows and can be run again safely.

begin;
alter table public.gstr2b_invoices
  drop constraint if exists gstr2b_invoices_tax_amount_check,
  drop constraint if exists gstr2b_invoices_taxable_value_check;
alter table public.invoices
  drop constraint if exists invoices_tax_amount_check,
  drop constraint if exists invoices_taxable_value_check;
commit;

-- Lists the value rules that remain, to check them against what the site saves.
select conrelid::regclass as table_name, conname, pg_get_constraintdef(oid) as rule
from pg_constraint
where contype = 'c' and connamespace = 'public'::regnamespace
order by 1, 2;
