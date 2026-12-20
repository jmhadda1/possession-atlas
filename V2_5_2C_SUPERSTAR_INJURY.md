# Possession Atlas V2.5.2c - Superstar Injury Resolution Hotfix

- Fixes robust player-impact lookup when the static index key was damaged by diacritic normalization (e.g. Luka Doncic vs stored `lukadoni`).
- Same-team fuzzy resolution is capped at edit distance 2 and requires a unique match.
- Restores elite impact scores to the existing V2.5.2b injury formula; no player-specific scoring hardcode or final-point floor.
- A representative 36+ MPG, 92-impact, new OUT absence now produces a material ~3-point incremental adjustment under the existing replacement/novelty factors.
- Long-term/zero-minute and fringe absences remain strongly discounted.
- Model baseline advances to POSSESSION_ATLAS_V2_5_2C / schema 11 so V2.5.2b results do not mix with the scoring hotfix.
- Dynamic pregame lifecycle and paid-provider cadence are unchanged.
