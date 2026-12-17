# Possession Atlas V2.3 — Correctness Release

V2.3 fixes the model/data-contract issues found during independent audit.

- True point edge is separate from probability edge.
- Away-spread probability sign is corrected.
- One backend risk-profile engine is authoritative for UI and grading.
- Conservative: safer same-side alternate, max -250 price, positive value.
- Aggressive: harder same-side alternate, +140 or better, >=50% modeled hit probability, positive probability edge.
- Alternate Odds API markets are normalized into spreads/totals instead of raw blobs.
- ESPN current injuries refresh independently of limited Odds/Dunk calls; empty vs unavailable is explicit.
- Provider ingestion saves successful providers independently and fails closed on cron auth.
- Public dashboard no longer recomputes predictions.
- Market snapshot shows source and alternate inventory; movement compares stored Morning to latest.
- Grader resolves ESPN finals by event ID and writes immutable result keys with full wager receipt fields.
- Mock dashboard fallback removed.
- Vercel Schedules dead code removed; QStash remains the scheduler.

## Required setup
Run `supabase/003_v23.sql` once before deploying V2.3 to production.
Keep the existing QStash schedules and environment variables.
