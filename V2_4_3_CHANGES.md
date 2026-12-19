# Possession Atlas V2.4.3

Production wiring correction after V2.4.2.

- Dashboard now selects the newest receipt within MORNING / AFTERNOON / PRETIP instead of the oldest matching row. This surfaces recomputed V2.4.2 Afternoon receipts while preserving old receipts in Supabase.
- Public Results excludes Conservative/Aggressive receipts from schema versions below 6. Moderate history remains visible.
- Conservative model rule remains hard-bounded to -150 through -275 in V2.4.2; the old cheap Conservative cards were stale receipts, not the current selector.
- No provider, scoring, Odds, injury, or database-schema changes.
- No paid provider call is required after deployment if a V2.4.2 recompute receipt already exists.
