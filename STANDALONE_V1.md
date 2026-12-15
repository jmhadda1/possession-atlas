# NBA Intelligence Standalone V1

This build removes n8n from the live dashboard request path and adds a standalone deterministic morning projection layer.

## Implemented
- Direct ESPN daily slate (15 minute Next.js cache)
- ESPN team schedule/form profiles (season + recent form)
- Early-season stabilization using prior-season games
- Deterministic score/total/margin projection
- Home-court and rest adjustments
- Optional The Odds API consensus spreads/totals via `ODDS_API_KEY`
- Conservative / Moderate / Aggressive risk gates
- Graceful operation when sportsbook data is unavailable
- CDN stale-while-revalidate cache on `/api/dashboard`
- Existing dashboard, Results, games, and 82-0 system preserved
- n8n workflow exports retained only as sanitized architecture reference

## Environment
Copy `.env.example` to `.env.local` and add:

ODDS_API_KEY=your_key_here

No n8n URL is required.

## Run
npm install
npm run dev

## Reliability behavior
Schedule/model data are independent from sportsbook data. If odds are unavailable, the model still renders and risk profiles wait for market data instead of failing the dashboard.

## Next migration targets
- richer injury/player impact from ESPN roster/injury feeds
- pretip refresh logic
- results grading persistence
- optional OpenAI explanation/judge layer

These are intentionally not faked in this build.
