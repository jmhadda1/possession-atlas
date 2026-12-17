# Possession Atlas V2.3.1

Compatibility and market-timeline correction after validating V2.3 against immutable V2.2 production receipts.

- Never interprets legacy `model_edge` (probability advantage x100) as point edge.
- Recomputes legacy Moderate point edge from the frozen wager + frozen model projection for display only.
- Hides legacy Conservative/Aggressive receipts because V2.2 did not persist normalized alternate inventory needed to verify them.
- Market Snapshot now shows every retained checkpoint independently: Morning, Afternoon/Pregame, and Pretip, with line, total, source, timestamp, and alternate inventory.
- V2.3+ Conservative/Aggressive remain backend-only decisions. Conservative cannot clone Moderate unless it is a genuinely safer alternate; Aggressive still requires +140 or better, >=50% modeled probability, and positive probability edge.
- No provider calls were added. Odds/Dunk remain limited to scheduled ingestion.

Note: old V2.2 snapshots cannot gain historical alternate lines retroactively. The first V2.3+ ingestion is required to create normalized alternate inventory for new Conservative/Aggressive selections.
