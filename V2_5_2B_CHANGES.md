# Possession Atlas V2.5.2b - Final injury calibration / release candidate

## Scoring scope
- No changes to the V2.5.2 team-strength, SOS, venue, recent-form, market-profile, or base-total formulas.
- Injury calibration is the only scoring change.
- Injury-adjusted totals can move because the injury inputs are now better calibrated; the underlying total engine is unchanged.

## Injury calibration
- Replaces compounding harsh rotation/novelty/replacement multipliers with partial-recovery factors.
- High-minute stars retain material impact even when an absence is partly embedded in recent team results.
- Fringe/end-of-bench absences remain near zero through low base value and low competitive rotation share.
- Adds nonlinear depth stress once more than ~36 competitive rotation minutes are unavailable.
- Rejects stale static player-impact records when the stored team does not match the player's current injury team.
- Frozen receipts include base injury value, rotation factor, novelty factor, replacement factor, competitive MPG, and replacement quality diagnostics.

## Final baseline / results
- Model version: POSSESSION_ATLAS_V2_5_2B
- Schema version: 10
- Snapshot keys are versioned with V252B.
- Dashboard overlay ignores all pre-V2.5.2b prediction snapshots.
- Grader only grades V2.5.2b Morning/Afternoon/Pretip receipts.
- Results only summarize V2.5.2b graded rows.
- Historical snapshots/results remain in Supabase for audit history and are not deleted.

## Provider/scheduler audit
- Paid provider ingestion remains restricted in production to 10:00 and 16:00 America/Phoenix.
- Morning remains 10:05; Afternoon remains 16:05.
- Pretip cadence remains every 15 minutes and Grade every 30 minutes in the scheduler contract.
- Forecast, Pretip, and recompute do not import Odds API or Dunk provider clients.
- Production force=1 cannot bypass the paid-ingestion time gate.
- Diagnostic provider snapshots do not overwrite production latest payloads.
- Provider cache enforces same-Phoenix-day freshness.

## Validation
- npm test: PASS
- npx tsc --noEmit: PASS
- Next build reaches SWC bootstrap in the Linux sandbox; completion is blocked only because the sandbox cannot download the Linux SWC binary from npm. Run npm run build on Windows as the authoritative production build gate.
