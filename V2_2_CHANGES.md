# Possession Atlas V2.2

- Keeps V2.1 daily provider ingestion at 10:00 AM and 4:00 PM America/Phoenix.
- Adds a private Vercel Schedule for Pretip every 10 minutes from 3 PM through 11:59 PM Phoenix.
- Pretip only acts on games 0-20 minutes from tip.
- Pretip uses fresh ESPN/DraftKings context plus stored Supabase Odds/Dunk snapshots. It does not call Odds API or DunkAPI.
- PRETIP snapshots remain write-once via the existing snapshot key.
- Adds a private nightly Results grader at 2:00 AM Phoenix.
- Grading is idempotent via result_key and grades Morning + Pretip profile recommendations.
- ESPN schedule fetch can bypass cache for Pretip so the near-tip market is fresh.

After overlaying this patch, run `npm install` to install `@vercel/schedules@0.0.4`, then `npm run build`.
