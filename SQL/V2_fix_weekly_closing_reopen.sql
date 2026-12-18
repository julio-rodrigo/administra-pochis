-- AdministraPochi - V2: permitir reaperturas administrativas sin perder metadata.
-- Revisar y respaldar antes de ejecutar. No ejecutar sobre una base no verificada.
BEGIN;
SET LOCAL lock_timeout = '5s';
ALTER TABLE public.weekly_closings
  DROP CONSTRAINT chk_weekly_closings_admin_close;
ALTER TABLE public.weekly_closings
  ADD CONSTRAINT chk_weekly_closings_admin_close CHECK (
    (status = 'OPEN' AND (
      (admin_closed_by IS NULL AND admin_closed_at IS NULL)
      OR (admin_closed_by IS NOT NULL AND admin_closed_at IS NOT NULL)
    ))
    OR (status IN ('ADMIN_CLOSED', 'OWNER_CLOSED')
        AND admin_closed_by IS NOT NULL AND admin_closed_at IS NOT NULL)
  );
COMMIT;

-- Verificacion de solo lectura posterior:
-- SELECT conname, pg_get_constraintdef(oid)
-- FROM pg_constraint
-- WHERE conrelid = 'public.weekly_closings'::regclass
--   AND conname = 'chk_weekly_closings_admin_close';
