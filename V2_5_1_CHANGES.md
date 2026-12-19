# Possession Atlas V2.5.1

Adds a frozen `MODEL_OPEN` checkpoint for market-independent score forecasts before sportsbook data is available.

- New authenticated `GET /api/jobs/forecast` job.
- Forecast uses the same V2.5 scoring engine and ESPN team/injury context.
- Forecast mode skips provider cache, Odds API, alternate markets, and Dunk.
- No Moderate/Conservative/Aggressive wager is actionable until a real market exists.
- `MODEL_OPEN` is stored separately and is only the dashboard's latest snapshot until Morning/Afternoon/Pretip exists.
- V2.5 scoring coefficients and Results baseline are unchanged.
