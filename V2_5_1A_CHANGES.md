# Possession Atlas V2.5.1a

Forecast hotfix only; V2.5 scoring coefficients are unchanged.

- Adds Supabase migration `004_v251_model_open.sql` so `prediction_snapshots.snapshot_type` accepts `MODEL_OPEN`.
- Makes `/api/jobs/forecast` return stage-specific JSON instead of a silent 500.
- Returns schedule/model/store stage diagnostics, elapsed time, computed/stored counts, and `paid_provider_calls: 0`.
- Returns partial success when individual games cannot produce a model snapshot.
- Refreshes the free ESPN schedule for an explicit forecast run.
- Adds a regression contract for the migration and diagnostics behavior.
