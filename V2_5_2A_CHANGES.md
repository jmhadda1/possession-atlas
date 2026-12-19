# Possession Atlas V2.5.2a - Atlas Enrichment Wiring Hotfix

- Fixes MODEL_OPEN enrichment so season/Last-10 SOS uses a slate-wide ESPN standings map instead of relying on schedule payload opponent records that may be absent.
- Makes home/road context parsing explicit and falls back to season margin only when a venue split truly has no games.
- Hardens ESPN box-score minute parsing across labels/names/keys payload variants.
- Exposes rotation-context failure reason in frozen diagnostics instead of silently collapsing to unavailable.
- Stores repaired MODEL_OPEN receipts under a versioned immutable key (`MODEL_OPEN:V252A`) so a same-day rerun can supersede the earlier broken receipt without mutating history.
- Adds pure-module regression coverage for SOS, venue splits, and ESPN minute parsing.
- Does not change V2.5 totals coefficients, V2.5.2 margin coefficients, or profile thresholds.
