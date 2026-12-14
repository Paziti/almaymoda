-- ─────────────────────────────────────────────────────────────────────────────
-- Alma y Moda · hasta 4 códigos de barras por artículo
--
-- Un mismo artículo (por ejemplo el 16029) viene con un código de barras
-- distinto por color. products.barcode sigue siendo el primero y
-- products.more_barcodes guarda hasta 3 más.
--
-- Ningún código de barras puede repetirse entre artículos: lo controla el
-- trigger products_barcodes_unique.
-- ─────────────────────────────────────────────────────────────────────────────

alter table public.products add column if not exists more_barcodes text[] not null default '{}';

alter table public.products drop constraint if exists products_more_barcodes_check;
alter table public.products add constraint products_more_barcodes_check
  check (cardinality(more_barcodes) <= 3 and array_to_string(more_barcodes, '') ~ '^[0-9]*$');

create index if not exists products_more_barcodes_idx on public.products using gin (more_barcodes);

create or replace function public.check_barcodes_unique() returns trigger
language plpgsql as $$
declare
  codes text[] := array_remove(array_prepend(new.barcode, new.more_barcodes), null);
  other text;
begin
  if cardinality(codes) = 0 then
    return new;
  end if;
  if cardinality(codes) <> (select count(distinct c) from unnest(codes) c) then
    raise exception 'El artículo % tiene un código de barras repetido', new.code;
  end if;
  select p.code into other
  from public.products p
  where p.id <> new.id
    and (p.barcode = any (codes) or p.more_barcodes && codes)
  limit 1;
  if other is not null then
    raise exception 'Un código de barras de % ya lo tiene el artículo %', new.code, other;
  end if;
  return new;
end;
$$;

drop trigger if exists products_barcodes_unique on public.products;
create trigger products_barcodes_unique before insert or update of barcode, more_barcodes on public.products
  for each row execute function public.check_barcodes_unique();
