-- ─────────────────────────────────────────────────────────────────────────────
-- Alma y Moda · color de cada código de barras
--
-- Cada color de un artículo suele traer su propio código de barras. Para que
-- al pistolear en el remito entre directo ese color, products.barcode_colors
-- guarda de qué color es cada código: {"7791234567890": "negro", ...}.
-- Un código que no figura acá sirve para cualquier color (se pregunta cuál).
-- ─────────────────────────────────────────────────────────────────────────────

alter table public.products add column if not exists barcode_colors jsonb not null default '{}'::jsonb;

alter table public.products drop constraint if exists products_barcode_colors_check;
alter table public.products add constraint products_barcode_colors_check
  check (jsonb_typeof(barcode_colors) = 'object');
