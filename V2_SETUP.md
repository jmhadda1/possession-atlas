# Possession Atlas V2 setup

## 1. Run locally first

```powershell
cd "C:\Users\jhadd\OneDrive\Documents\nba-intelligence-v2\app"
npm install
npm run dev
```

The app works with ESPN-only data even before keys are added.

## 2. Add provider keys

Open `app/.env.local` and fill in only the values you have:

- `ODDS_API_KEY_1`, `ODDS_API_KEY_2`: The Odds API. The app retries temporary errors and can fail over to another configured key when a key is rejected/exhausted.
- `DUNK_API_KEY_1`, `DUNK_API_KEY_2`: DunkAPI. Used for injury intelligence; retry/failover is built in.
- `OPENAI_API_KEY`: reserved for optional narrative analysis. Core projections do not depend on it.

Restart `npm run dev` after changing `.env.local`.

## 3. Connect Supabase

1. Create a free Supabase project.
2. Open SQL Editor.
3. Run `supabase/001_initial_schema.sql`.
4. In Project Settings/API, copy the Project URL into `SUPABASE_URL`.
5. Copy the server-side service-role key into `SUPABASE_SERVICE_ROLE_KEY`. Never expose this key to client-side code or commit it.
6. `DATABASE_URL` is included as a placeholder for future direct Postgres tooling; V2 currently uses Supabase's server-side REST interface.

Once these values are present, scheduled snapshots and results persistence are enabled.

## 4. Scheduled job endpoints

- `/api/jobs/morning` stores immutable MORNING snapshots.
- `/api/jobs/pretip` stores PRETIP snapshots for games tipping within 75 minutes.
- `/api/jobs/grade` detects final games and grades stored risk-profile picks.

Before deployment, replace `CRON_SECRET=change-this-before-deploying` with a long random value. Production schedulers should send `Authorization: Bearer <CRON_SECRET>`.

## 5. Reliability behavior

- ESPN schedule/team-profile failure: affected model card reports the failure instead of inventing values.
- Odds unavailable: projections remain visible; market edges/picks wait.
- Injury provider unavailable: UI says data unavailable instead of claiming `0 OUT`.
- Provider 429/5xx: exponential retry.
- Rejected/exhausted provider key: fail over to another configured key.
- Database unavailable: live dashboard still works; persistence/results pause.
- Grading is idempotent via unique result keys.

## 6. Deployment scheduling

`vercel.cron.example.json` contains the intended production cadence: morning once daily, pretip checks every 15 minutes (the route only processes games within 75 minutes of tip), and grading hourly. Vercel plan limits on cron frequency can vary; if your plan does not allow this cadence, use Supabase scheduled functions or another scheduler to call the same protected endpoints. The application architecture does not depend on a specific scheduler.
