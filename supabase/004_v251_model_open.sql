-- Possession Atlas V2.5.1a: allow the free, market-independent MODEL_OPEN checkpoint.
-- Safe/idempotent: preserves all existing rows and keeps the existing checkpoint types.
alter table public.prediction_snapshots
  drop constraint if exists prediction_snapshots_snapshot_type_check;

alter table public.prediction_snapshots
  add constraint prediction_snapshots_snapshot_type_check
  check (snapshot_type in ('MODEL_OPEN','MORNING','AFTERNOON','PRETIP'));
