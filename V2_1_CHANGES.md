# Possession Atlas V2.1

## Provider budget policy
- The Odds API and DunkAPI are never called by dashboard page loads.
- External ingestion is restricted to 10:00 AM and 4:00 PM America/Phoenix.
- Each slot is idempotent: a second scheduled invocation for the same date/slot skips before calling providers.
- Already-started games are excluded before alternate-line requests and before stored market snapshots.
- Pretip uses the latest stored Odds/Dunk snapshot plus ESPN's current pregame sportsbook snapshot when ESPN exposes one. ESPN odds are ignored after tip.

## Market and risk profiles
- Standard h2h/spread/total consensus is captured from The Odds API.
- Alternate spreads and alternate totals are requested from the event-odds endpoint for pregame events during the two ingestion windows.
- Conservative: deterministic candidate selection, price no worse than -250, probability/value gates.
- Moderate: deterministic standard/near-standard selection with balanced probability/value gates.
- Aggressive: requires +140 or better plus probability/value gates. No qualifying line means No Bet.

Note: The Odds API charges event-odds requests by markets returned. Alternate-line ingestion can consume materially more credits than standard consensus. The fixed two-window policy controls frequency, but quota consumption should still be monitored at /api/system-health.

## Results
- V2 results start clean; legacy n8n results are not imported.
- Morning and Pretip are the official graded snapshots.
- Afternoon is a non-graded refresh snapshot used for the dashboard and as Pretip context.

## Scheduled sequence
10:00 Phoenix: /api/jobs/ingest then /api/jobs/morning
16:00 Phoenix: /api/jobs/ingest then /api/jobs/afternoon
Pretip: /api/jobs/pretip can run frequently; it makes no Odds/Dunk calls.
Grading: /api/jobs/grade can run frequently; it uses ESPN only.
