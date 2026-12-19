# Possession Atlas V2.5

V2.5 is the clean public performance baseline after the V2.4.4 adversarial audit.

## Model
- Recalibrated totals: sample-size shrinkage, no final cap, broad realistic distribution without V2.4.4 over-expansion.
- Preserved V2.4.4 team-strength spread engine and uncapped large-margin capability.
- Fixed NBA season-end-year lookup for Jan-Jun.
- Strengthened elite injury impacts nonlinearly, raised multi-player cap, improved Doubtful weighting, and reduced injury subtraction from total to reflect replacement usage.
- Fixed diacritic/ASCII injury-name matching fallback.
- V2.5 snapshots use model_version POSSESSION_ATLAS_V2_5 and schema_version 8.

## Markets / recommendations
- Reject null, zero, and invalid American prices.
- ESPN lines without observed prices are no longer fabricated as -110 actionable quotes.
- Stronger total-divergence guard; 18+ point disagreement suppresses totals wagers but never changes the projection.
- Conservative remains -150 through -275; Aggressive remains +140 or better.

## Data integrity / operations
- Provider slot data must be from today's Phoenix date and within freshness windows.
- Morning explicitly filters already-started games.
- Recompute writes versioned V25 receipts and unique snapshot IDs; no Odds/Dunk imports.
- Total provider failure no longer consumes the slot.
- Diagnostic ingestion no longer replaces production latest Odds/alternates.
- Frozen snapshot injuries are no longer overwritten on dashboard render.
- Unrecognized ESPN injury payloads are UNAVAILABLE, not AVAILABLE_EMPTY.
- Public health endpoints expose less provider/key/quota detail.

## Grading / Results
- Wagers persist explicit side in receipts; grading uses side first and normalized team-name fallback.
- Afternoon/recompute receipts can be graded.
- Results are inserted before the game is marked final.
- Public performance filters explicitly to POSSESSION_ATLAS_V2_5.
- Headline Overall is canonical PRETIP MODERATE only to avoid double-counting multiple checkpoints/profiles.
- Old development rows remain in Supabase but are excluded from V2.5 public performance.

## Tests
- V2.5 test gate imports the real team-strength and season modules.
- Stress coverage includes average, 240+, 250+, slow/defensive, 20+ margin, small-sample shrinkage, and season-year boundaries.
- Legacy V2.3 probability regression remains.
- Obsolete V2.4.x source-string/formula-copy tests are no longer part of the release gate.
