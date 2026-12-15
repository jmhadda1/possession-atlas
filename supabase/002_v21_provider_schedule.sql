alter table public.prediction_snapshots drop constraint if exists prediction_snapshots_snapshot_type_check;
alter table public.prediction_snapshots add constraint prediction_snapshots_snapshot_type_check check (snapshot_type in ('MORNING','AFTERNOON','PRETIP'));
GRANT USAGE ON SCHEMA public TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO service_role;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO service_role;
