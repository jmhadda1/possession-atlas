# V2.5.2b Dynamic Pregame Lifecycle

- `/api/jobs/pretip` is a free ESPN-context refresh job and never imports Odds/Dunk providers.
- External polling should run every 5 minutes; ordinary immutable `PREGAME_UPDATE` receipts are deduped into game-relative ~30-minute buckets.
- The first successful run at T-15 or closer writes immutable `FINAL_PRETIP`.
- After final, a changed injury/status fingerprint can write immutable `LATE_STATUS_UPDATE` before tip.
- No receipt is written once the scheduled tip time has passed.
- All lifecycle rows retain database `snapshot_type=PRETIP` for schema compatibility; `diagnostics.checkpoint_kind` distinguishes them.
- Official grading uses latest `LATE_STATUS_UPDATE`, otherwise `FINAL_PRETIP`. Ordinary pregame updates are informational and never graded.
- Scoring coefficients, injury coefficients, risk-profile thresholds, and paid ingestion cadence are unchanged.
- Lineup status is recorded as `UNAVAILABLE` unless a trustworthy free source is added; the app never falsely labels a lineup confirmed.
