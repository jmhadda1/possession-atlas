# Possession Atlas V2.5.2 — Atlas Strength & Rotation Intelligence

- Keeps the V2.5 totals formula and risk-profile thresholds unchanged.
- Adds opponent-record-adjusted season and Last-10 margins from ESPN schedule context.
- Adds home/road split context and agreement-based margin separation.
- Adds ESPN box-score rotation context for injured players: recent minutes, competitive-minute proxy, absence novelty, replacement-minute inference, replacement quality and depth depletion.
- Injury impact now scales by real rotation role, novelty and replacement quality; fringe/mop-up players move the model very little.
- Stores all context in frozen prediction diagnostics and surfaces an Atlas Intelligence panel on each game card.
- No paid-provider calls are added; rotation context uses ESPN summaries and cached Next fetches.
