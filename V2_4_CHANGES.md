# Possession Atlas V2.4

- Binds MORNING to the 10AM provider cache and AFTERNOON to the 4PM provider cache.
- Persists slot-specific standard and alternate Odds API payloads while retaining latest-provider diagnostics.
- Preserves normalized alternate inventory through the shared model path for both Morning and Afternoon.
- Adds bounded, status-weighted injury adjustments using a compact index generated from the existing calibrated player-era database.
- Exposes base projection, player-level injury adjustments, and adjusted projection in snapshot diagnostics/reasoning.
- Tunes Conservative to >=57% modeled probability, >=0.5 percentage-point probability edge, <=-250 price, and at least 1 point safer than Moderate.
- Tunes Aggressive to +140 or better, >=50% modeled probability, >=0.5 percentage-point probability edge, and at least 1 point harder than Moderate.
- Filters known-invalid legacy Conservative results that exactly duplicated Moderate while preserving database rows for audit history.
- V2.4 snapshots carry schema_version 4; future grading inherits the snapshot schema version.
