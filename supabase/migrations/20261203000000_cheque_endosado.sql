-- ─────────────────────────────────────────────────────────────────────────────
-- Alma y Moda · cheques endosados
--
-- Nuevo estado de cheque: "endosado" (se le pasó a otro, por ejemplo a un
-- proveedor). Para la cuenta de la clienta cuenta como pago, igual que cobrado.
-- ─────────────────────────────────────────────────────────────────────────────

alter table public.payments drop constraint if exists payments_cheque_status_check;
alter table public.payments add constraint payments_cheque_status_check
  check (cheque_status in ('cartera', 'depositado', 'endosado', 'cobrado', 'rechazado'));
