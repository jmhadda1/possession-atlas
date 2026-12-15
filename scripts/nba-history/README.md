# HoopTheory 82-0 Historical Database

This pipeline builds the historical player database used by the
HoopTheory 82-0 Challenge.

## Current coverage

1996-97 through the present.

The source data uses NBA player, team, and game identifiers.

## Generated files

The builder writes:

- `data/generated/players.json`
- `data/generated/player-seasons.json`
- `data/generated/player-eras.json`
- `data/generated/database-meta.json`

## Game database grain

82-0 primarily uses `player-eras.json`.

A player era represents:

`player + franchise + decade`

Examples:

- LeBron James / Cleveland / 2000s
- LeBron James / Cleveland / 2010s
- LeBron James / Miami / 2010s
- LeBron James / Los Angeles / 2010s
- LeBron James / Los Angeles / 2020s

This allows the game to evaluate the version of the player that
actually represented the drawn franchise and era.

## Ratings

HoopTheory generates its own deterministic ratings.

They are not NBA 2K ratings or official NBA ratings.

Ratings are normalized within each season before player seasons are
aggregated into franchise/decade eras.

Current categories include:

- Overall
- Scoring
- Shooting
- Creation
- Playmaking
- Rebounding
- Interior defense
- Perimeter defense
- Off-ball value
- Efficiency
- Durability
- Spacing
- Ball dominance
- Rim pressure

## Eligibility

### Standard

Meaningful rotation players and stars.

### Hard

Includes smaller samples and deeper rotation players.

### Chaos

Nearly any player with an eligible NBA appearance.

## Build

Install DuckDB:

```cmd
python -m pip install duckdbcd