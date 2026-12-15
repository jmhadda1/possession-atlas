from __future__ import annotations

import csv
import json
import math
import statistics
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


# ============================================================
# HOOPTHEORY 82-0 LEGACY DATABASE BUILDER
# ============================================================
#
# INPUT:
#
#   data/legacy/nbaNew.csv
#
# PURPOSE:
#
#   Build historical player/team/season and
#   player/franchise/decade records for pre-modern NBA eras.
#
# IMPORTANT:
#
#   - TOT rows are ignored.
#   - Actual team rows are preserved.
#   - Ratings are normalized within season.
#   - Missing historical statistics are NOT treated as zero.
#   - Three-point statistics are only used when available.
#   - Steals / blocks / turnovers are only used when available.
#
# OUTPUT:
#
#   data/generated/legacy-player-seasons.json
#   data/generated/legacy-player-eras.json
#   data/generated/legacy-meta.json
#
# The live player-eras.json is NOT modified by this script.
#
# ============================================================


ROOT = Path(__file__).resolve().parents[2]

INPUT_FILE = (
    ROOT
    / "data"
    / "legacy"
    / "nbaNew.csv"
)

OUTPUT_DIR = (
    ROOT
    / "data"
    / "generated"
)

OUTPUT_DIR.mkdir(
    parents=True,
    exist_ok=True,
)


DATABASE_VERSION = (
    "HOOPTHEORY_82_0_LEGACY_V1"
)


# ============================================================
# COVERAGE
# ============================================================
#
# Our modern database starts with the 1996-97 season.
#
# Therefore the legacy layer stops BEFORE 1996-97.
#
# SeasonStart:
#
#   1995 = 1995-96
#   1996 = 1996-97
#
# ============================================================

MAX_LEGACY_SEASON_START = 1995


# ============================================================
# ELIGIBILITY
# ============================================================

STANDARD_MIN_GAMES = 20
STANDARD_MIN_MINUTES = 300

HARD_MIN_GAMES = 5
HARD_MIN_MINUTES = 50


# ============================================================
# RATING RANGE
# ============================================================

RATING_MIN = 25
RATING_MAX = 99


# ============================================================
# TEAM NAME LOOKUP
# ============================================================
#
# We intentionally preserve historical abbreviations.
#
# This list can be expanded later without changing the
# database schema.
#
# ============================================================

TEAM_NAMES = {
    "ATL": "Atlanta Hawks",
    "BAL": "Baltimore Bullets",
    "BLB": "Baltimore Bullets",
    "BOS": "Boston Celtics",
    "BRK": "Brooklyn Nets",
    "BUF": "Buffalo Braves",
    "CAP": "Capital Bullets",
    "CHA": "Charlotte Hornets",
    "CHH": "Charlotte Hornets",
    "CHI": "Chicago Bulls",
    "CHO": "Charlotte Hornets",
    "CHP": "Chicago Packers",
    "CHZ": "Chicago Zephyrs",
    "CIN": "Cincinnati Royals",
    "CLE": "Cleveland Cavaliers",
    "DAL": "Dallas Mavericks",
    "DEN": "Denver Nuggets",
    "DET": "Detroit Pistons",
    "FTW": "Fort Wayne Pistons",
    "GSW": "Golden State Warriors",
    "HOU": "Houston Rockets",
    "IND": "Indiana Pacers",
    "KCK": "Kansas City Kings",
    "KCO": "Kansas City-Omaha Kings",
    "LAC": "Los Angeles Clippers",
    "LAL": "Los Angeles Lakers",
    "MEM": "Memphis Grizzlies",
    "MIA": "Miami Heat",
    "MIL": "Milwaukee Bucks",
    "MIN": "Minnesota Timberwolves",
    "MNL": "Minneapolis Lakers",
    "NJN": "New Jersey Nets",
    "NOH": "New Orleans Hornets",
    "NOJ": "New Orleans Jazz",
    "NOP": "New Orleans Pelicans",
    "NYK": "New York Knicks",
    "NYN": "New York Nets",
    "OKC": "Oklahoma City Thunder",
    "ORL": "Orlando Magic",
    "PHI": "Philadelphia 76ers",
    "PHO": "Phoenix Suns",
    "PHW": "Philadelphia Warriors",
    "POR": "Portland Trail Blazers",
    "ROC": "Rochester Royals",
    "SAC": "Sacramento Kings",
    "SAS": "San Antonio Spurs",
    "SDC": "San Diego Clippers",
    "SDR": "San Diego Rockets",
    "SEA": "Seattle SuperSonics",
    "SFW": "San Francisco Warriors",
    "STL": "St. Louis Hawks",
    "SYR": "Syracuse Nationals",
    "TOR": "Toronto Raptors",
    "UTA": "Utah Jazz",
    "VAN": "Vancouver Grizzlies",
    "WAS": "Washington Bullets",
    "WSB": "Washington Bullets",
}


# ============================================================
# HELPERS
# ============================================================

def clean_text(
    value: Any,
) -> str:
    if value is None:
        return ""

    return str(value).strip()


def safe_float(
    value: Any,
) -> float | None:
    if value is None:
        return None

    text = str(value).strip()

    if (
        text == ""
        or text.lower()
        in {
            "nan",
            "na",
            "n/a",
            "null",
            "none",
        }
    ):
        return None

    text = (
        text
        .replace(",", "")
        .replace("$", "")
        .replace("%", "")
    )

    try:
        number = float(text)
    except (
        TypeError,
        ValueError,
    ):
        return None

    if not math.isfinite(number):
        return None

    return number


def safe_int(
    value: Any,
) -> int | None:
    number = safe_float(
        value
    )

    if number is None:
        return None

    return int(
        round(number)
    )


def clamp(
    value: float,
    minimum: float,
    maximum: float,
) -> float:
    return max(
        minimum,
        min(
            maximum,
            value,
        ),
    )


def round_or_none(
    value: float | None,
    digits: int = 2,
) -> float | None:
    if value is None:
        return None

    return round(
        value,
        digits,
    )


def average_available(
    values: list[
        float | int | None
    ],
) -> float | None:
    usable = [
        float(value)
        for value in values
        if value is not None
    ]

    if not usable:
        return None

    return statistics.fmean(
        usable
    )


def weighted_average(
    values: list[
        tuple[
            float | int | None,
            float,
        ]
    ],
) -> float | None:
    usable = [
        (
            float(value),
            float(weight),
        )
        for value, weight
        in values
        if (
            value is not None
            and weight > 0
        )
    ]

    if not usable:
        return None

    denominator = sum(
        weight
        for _, weight
        in usable
    )

    if denominator <= 0:
        return None

    return (
        sum(
            value * weight
            for value, weight
            in usable
        )
        / denominator
    )


def slugify(
    value: str,
) -> str:
    output = []

    for character in value.lower():
        if character.isalnum():
            output.append(
                character
            )
        else:
            output.append(
                "-"
            )

    result = "".join(
        output
    )

    while "--" in result:
        result = result.replace(
            "--",
            "-",
        )

    return result.strip(
        "-"
    )


def decade_label(
    season_start: int,
) -> str:
    decade = (
        season_start
        // 10
    ) * 10

    return f"{decade}s"


def season_label(
    season_start: int,
) -> str:
    end_year = (
        season_start + 1
    )

    return (
        f"{season_start}-"
        f"{str(end_year)[-2:]}"
    )


def normalize_percentage(
    value: float | None,
) -> float | None:
    if value is None:
        return None

    # Some CSV fields may be represented as:
    #
    #   54.6
    #
    # instead of:
    #
    #   .546

    if value > 1.5:
        return value / 100

    return value


def first_existing(
    row: dict[str, Any],
    names: list[str],
) -> Any:
    for name in names:
        if name in row:
            value = row.get(
                name
            )

            if (
                value is not None
                and str(
                    value
                ).strip()
                != ""
            ):
                return value

    return None


def team_name(
    abbreviation: str,
) -> str:
    return TEAM_NAMES.get(
        abbreviation,
        abbreviation,
    )


# ============================================================
# COLUMN HELPERS
# ============================================================

def get_number(
    row: dict[str, Any],
    *names: str,
) -> float | None:
    value = first_existing(
        row,
        list(names),
    )

    return safe_float(
        value
    )


def get_percent(
    row: dict[str, Any],
    *names: str,
) -> float | None:
    return normalize_percentage(
        get_number(
            row,
            *names,
        )
    )


# ============================================================
# READ CSV
# ============================================================

def load_csv() -> tuple[
    list[dict[str, Any]],
    list[str],
]:
    if not INPUT_FILE.exists():
        raise FileNotFoundError(
            f"Legacy CSV not found: "
            f"{INPUT_FILE}"
        )

    print(
        "\nReading legacy NBA CSV..."
    )

    with INPUT_FILE.open(
        "r",
        encoding="utf-8-sig",
        newline="",
    ) as handle:
        reader = csv.DictReader(
            handle
        )

        headers = (
            reader.fieldnames
            or []
        )

        rows = [
            dict(row)
            for row in reader
        ]

    print(
        f"Loaded {len(rows):,} "
        "raw CSV rows."
    )

    print(
        f"Detected {len(headers):,} "
        "columns."
    )

    return (
        rows,
        headers,
    )


# ============================================================
# CLEAN PLAYER TEAM SEASONS
# ============================================================

def clean_rows(
    raw_rows:
        list[dict[str, Any]],
) -> list[dict[str, Any]]:
    cleaned = []

    ignored_tot = 0
    ignored_modern = 0
    ignored_invalid = 0

    for raw in raw_rows:

        season_start = safe_int(
            first_existing(
                raw,
                [
                    "SeasonStart",
                    "season",
                    "Season",
                    "Year",
                ],
            )
        )
        player_name = clean_text(
            first_existing(
                raw,
                [
                    "PlayerName",
                    "Player",
                    "player",
                ],
            )
        )

        # Basketball-Reference uses "*" to identify
        # Hall of Fame players. It is not part of the name.
        player_name = (
            player_name
            .replace("*", "")
            .strip()
        )

        team = clean_text(
            first_existing(
                raw,
                [
                    "Tm",
                    "Team",
                    "team",
                ],
            )
        ).upper()

        if (
            season_start is None
            or not player_name
            or not team
        ):
            ignored_invalid += 1
            continue
            ignored_invalid += 1
            continue

        if team == "TOT":
            ignored_tot += 1
            continue

        if (
            season_start
            > MAX_LEGACY_SEASON_START
        ):
            ignored_modern += 1
            continue

        games = (
            get_number(
                raw,
                "G",
                "GP",
                "games",
            )
            or 0
        )

        minutes = (
            get_number(
                raw,
                "MP",
                "MIN",
                "minutes",
            )
            or 0
        )

        # --------------------------------------------
        # Determine whether MP is total or per game.
        #
        # Historical CSVs commonly use total minutes.
        # If the value is implausibly small relative
        # to games, treat it as MPG.
        # --------------------------------------------

        if (
            games > 0
            and minutes <= 60
        ):
            total_minutes = (
                minutes
                * games
            )

            mpg = minutes

        else:
            total_minutes = (
                minutes
            )

            mpg = (
                total_minutes
                / games
                if games > 0
                else 0
            )

        points = get_number(
            raw,
            "PTS",
            "Pts",
            "points",
        )

        rebounds = get_number(
            raw,
            "TRB",
            "REB",
            "Reb",
            "rebounds",
        )

        assists = get_number(
            raw,
            "AST",
            "Ast",
            "assists",
        )

        steals = get_number(
            raw,
            "STL",
            "Stl",
            "steals",
        )

        blocks = get_number(
            raw,
            "BLK",
            "Blk",
            "blocks",
        )

        turnovers = get_number(
            raw,
            "TOV",
            "TO",
            "turnovers",
        )

        fg = get_number(
            raw,
            "FG",
            "FGM",
        )

        fga = get_number(
            raw,
            "FGA",
        )

        fg3 = get_number(
            raw,
            "3P",
            "FG3M",
        )

        fg3a = get_number(
            raw,
            "3PA",
            "FG3A",
        )

        ft = get_number(
            raw,
            "FT",
            "FTM",
        )

        fta = get_number(
            raw,
            "FTA",
        )

        orb = get_number(
            raw,
            "ORB",
            "OREB",
        )

        drb = get_number(
            raw,
            "DRB",
            "DREB",
        )

        ts_pct = get_percent(
            raw,
            "TS%",
            "TS_PCT",
            "ts_pct",
        )

        fg_pct = get_percent(
            raw,
            "FG%",
            "FG_PCT",
            "fg_pct",
        )

        fg3_pct = get_percent(
            raw,
            "3P%",
            "FG3_PCT",
            "fg3_pct",
        )

        ft_pct = get_percent(
            raw,
            "FT%",
            "FT_PCT",
            "ft_pct",
        )

        per = get_number(
            raw,
            "PER",
        )

        ws = get_number(
            raw,
            "WS",
        )

        ws48 = get_number(
            raw,
            "WS/48",
            "WS48",
        )

        bpm = get_number(
            raw,
            "BPM",
        )

        obpm = get_number(
            raw,
            "OBPM",
        )

        dbpm = get_number(
            raw,
            "DBPM",
        )

        vorp = get_number(
            raw,
            "VORP",
        )

        usg_pct = get_percent(
            raw,
            "USG%",
            "USG_PCT",
        )

        ast_pct = get_percent(
            raw,
            "AST%",
            "AST_PCT",
        )

        trb_pct = get_percent(
            raw,
            "TRB%",
            "REB%",
            "TRB_PCT",
        )

        stl_pct = get_percent(
            raw,
            "STL%",
            "STL_PCT",
        )

        blk_pct = get_percent(
            raw,
            "BLK%",
            "BLK_PCT",
        )

        position = clean_text(
            first_existing(
                raw,
                [
                    "Pos",
                    "Position",
                    "position",
                ],
            )
        )

        age = get_number(
            raw,
            "Age",
            "age",
        )

        # --------------------------------------------
        # Per-game statistics
        # --------------------------------------------

        def per_game(
            value:
                float | None,
        ) -> float | None:
            if (
                value is None
                or games <= 0
            ):
                return None

            # Detect whether the CSV value already
            # looks like a per-game average.
            #
            # PTS of 30 is plausible per-game.
            # PTS of 2200 is obviously a total.
            #
            # We primarily use totals when available.

            return (
                value / games
            )

        ppg = per_game(
            points
        )

        rpg = per_game(
            rebounds
        )

        apg = per_game(
            assists
        )

        spg = per_game(
            steals
        )

        bpg = per_game(
            blocks
        )

        # --------------------------------------------
        # Per-36 statistics
        # --------------------------------------------

        def per_36(
            value:
                float | None,
        ) -> float | None:
            if (
                value is None
                or total_minutes <= 0
            ):
                return None

            return (
                value
                / total_minutes
                * 36
            )

        pts_per36 = per_36(
            points
        )

        reb_per36 = per_36(
            rebounds
        )

        ast_per36 = per_36(
            assists
        )

        stl_per36 = per_36(
            steals
        )

        blk_per36 = per_36(
            blocks
        )

        tov_per36 = per_36(
            turnovers
        )

        three_rate = (
            fg3a / fga
            if (
                fg3a is not None
                and fga is not None
                and fga > 0
            )
            else None
        )

        ft_rate = (
            fta / fga
            if (
                fta is not None
                and fga is not None
                and fga > 0
            )
            else None
        )

        ast_tov = (
            assists / turnovers
            if (
                assists is not None
                and turnovers is not None
                and turnovers > 0
            )
            else None
        )

        player_slug = slugify(
            player_name
        )

        cleaned.append({
            "id":
                (
                    f"legacy-"
                    f"{player_slug}-"
                    f"{team}-"
                    f"{season_start}"
                ),

            "player_id":
                (
                    f"legacy-"
                    f"{player_slug}"
                ),

            "name":
                player_name,

            "team_id":
                (
                    f"legacy-team-"
                    f"{team}"
                ),

            "team_abbrev":
                team,

            "team_name":
                team_name(
                    team
                ),

            "position":
                position,

            "age":
                age,

            "season_start":
                season_start,

            "season_end_year":
                (
                    season_start
                    + 1
                ),

            "season":
                season_label(
                    season_start
                ),

            "decade":
                decade_label(
                    season_start
                ),

            "games":
                int(
                    round(
                        games
                    )
                ),

            "minutes":
                round(
                    total_minutes,
                    1,
                ),

            "raw_stats": {
                "pts":
                    points,

                "reb":
                    rebounds,

                "ast":
                    assists,

                "stl":
                    steals,

                "blk":
                    blocks,

                "tov":
                    turnovers,

                "fg":
                    fg,

                "fga":
                    fga,

                "fg3":
                    fg3,

                "fg3a":
                    fg3a,

                "ft":
                    ft,

                "fta":
                    fta,

                "orb":
                    orb,

                "drb":
                    drb,
            },

            "stats": {
                "mpg":
                    round_or_none(
                        mpg,
                        1,
                    ),

                "ppg":
                    round_or_none(
                        ppg,
                        1,
                    ),

                "rpg":
                    round_or_none(
                        rpg,
                        1,
                    ),

                "apg":
                    round_or_none(
                        apg,
                        1,
                    ),

                "spg":
                    round_or_none(
                        spg,
                        1,
                    ),

                "bpg":
                    round_or_none(
                        bpg,
                        1,
                    ),

                "ts_pct":
                    round_or_none(
                        ts_pct,
                        3,
                    ),

                "usg_pct":
                    round_or_none(
                        usg_pct,
                        3,
                    ),
            },

            "metrics": {
                "pts_per36":
                    pts_per36,

                "reb_per36":
                    reb_per36,

                "ast_per36":
                    ast_per36,

                "stl_per36":
                    stl_per36,

                "blk_per36":
                    blk_per36,

                "tov_per36":
                    tov_per36,

                "three_rate":
                    three_rate,

                "ft_rate":
                    ft_rate,

                "ast_tov":
                    ast_tov,

                "ts_pct":
                    ts_pct,

                "fg_pct":
                    fg_pct,

                "fg3_pct":
                    fg3_pct,

                "ft_pct":
                    ft_pct,

                "per":
                    per,

                "ws":
                    ws,

                "ws48":
                    ws48,

                "bpm":
                    bpm,

                "obpm":
                    obpm,

                "dbpm":
                    dbpm,

                "vorp":
                    vorp,

                "usg_pct":
                    usg_pct,

                "ast_pct":
                    ast_pct,

                "trb_pct":
                    trb_pct,

                "stl_pct":
                    stl_pct,

                "blk_pct":
                    blk_pct,
            },
        })

    print(
        f"Cleaned {len(cleaned):,} "
        "legacy player-team-season rows."
    )

    print(
        f"Ignored TOT rows: "
        f"{ignored_tot:,}"
    )

    print(
        f"Ignored 1996-97+ rows: "
        f"{ignored_modern:,}"
    )

    print(
        f"Ignored invalid rows: "
        f"{ignored_invalid:,}"
    )

    return cleaned


# ============================================================
# PERCENTILE HELPERS
# ============================================================

def percentile_rank(
    value: float | None,
    population:
        list[float],
) -> float | None:
    if (
        value is None
        or not population
    ):
        return None

    below = sum(
        1
        for item
        in population
        if item < value
    )

    equal = sum(
        1
        for item
        in population
        if item == value
    )

    return (
        below
        + 0.5 * equal
    ) / len(
        population
    )


def percentile_to_rating(
    percentile:
        float | None,
) -> int | None:
    if percentile is None:
        return None

    rating = (
        RATING_MIN
        + percentile
        * (
            RATING_MAX
            - RATING_MIN
        )
    )

    return int(
        round(
            clamp(
                rating,
                RATING_MIN,
                RATING_MAX,
            )
        )
    )


# ============================================================
# SEASON POPULATIONS
# ============================================================

METRICS = [
    "pts_per36",
    "reb_per36",
    "ast_per36",
    "stl_per36",
    "blk_per36",
    "tov_per36",
    "three_rate",
    "ft_rate",
    "ast_tov",
    "ts_pct",
    "fg_pct",
    "fg3_pct",
    "ft_pct",
    "per",
    "ws",
    "ws48",
    "bpm",
    "obpm",
    "dbpm",
    "vorp",
    "usg_pct",
    "ast_pct",
    "trb_pct",
    "stl_pct",
    "blk_pct",
]


def build_populations(
    rows:
        list[dict[str, Any]],
) -> dict[
    int,
    dict[
        str,
        list[float],
    ],
]:
    populations = defaultdict(
        lambda:
            defaultdict(list)
    )

    for row in rows:

        # Ignore microscopic samples when
        # establishing league percentiles.

        if (
            row["minutes"] <
            100
        ):
            continue

        season_start = (
            row[
                "season_start"
            ]
        )

        for metric in METRICS:
            value = (
                row[
                    "metrics"
                ].get(
                    metric
                )
            )

            if value is not None:
                populations[
                    season_start
                ][
                    metric
                ].append(
                    float(
                        value
                    )
                )

    return populations


# ============================================================
# ERA-AWARE RATINGS
# ============================================================

def add_ratings(
    rows:
        list[dict[str, Any]],
    populations:
        dict[
            int,
            dict[
                str,
                list[float],
            ],
        ],
) -> None:

    print(
        "\nGenerating legacy era-normalized ratings..."
    )

    for row in rows:

        season_start = (
            row[
                "season_start"
            ]
        )

        population = (
            populations[
                season_start
            ]
        )

        def metric_rating(
            metric: str,
            *,
            inverse: bool = False,
        ) -> int | None:

            value = (
                row[
                    "metrics"
                ].get(
                    metric
                )
            )

            percentile = (
                percentile_rank(
                    value,
                    population.get(
                        metric,
                        [],
                    ),
                )
            )

            if (
                percentile
                is not None
                and inverse
            ):
                percentile = (
                    1
                    - percentile
                )

            return (
                percentile_to_rating(
                    percentile
                )
            )

        # --------------------------------------------
        # SCORING
        # --------------------------------------------

        scoring = weighted_average([
            (
                metric_rating(
                    "pts_per36"
                ),
                0.50,
            ),
            (
                metric_rating(
                    "ts_pct"
                ),
                0.20,
            ),
            (
                metric_rating(
                    "per"
                ),
                0.15,
            ),
            (
                metric_rating(
                    "usg_pct"
                ),
                0.15,
            ),
        ])

        # --------------------------------------------
        # SHOOTING
        #
        # IMPORTANT:
        #
        # No three-point line before 1979-80.
        #
        # Missing 3PT data therefore simply drops
        # out of the weighted average.
        # --------------------------------------------

        shooting = weighted_average([
            (
                metric_rating(
                    "ts_pct"
                ),
                0.35,
            ),
            (
                metric_rating(
                    "fg_pct"
                ),
                0.20,
            ),
            (
                metric_rating(
                    "ft_pct"
                ),
                0.15,
            ),
            (
                metric_rating(
                    "fg3_pct"
                ),
                0.15,
            ),
            (
                metric_rating(
                    "three_rate"
                ),
                0.15,
            ),
        ])

        # --------------------------------------------
        # PLAYMAKING
        # --------------------------------------------

        playmaking = weighted_average([
            (
                metric_rating(
                    "ast_per36"
                ),
                0.60,
            ),
            (
                metric_rating(
                    "ast_pct"
                ),
                0.25,
            ),
            (
                metric_rating(
                    "ast_tov"
                ),
                0.15,
            ),
        ])

        # --------------------------------------------
        # CREATION
        # --------------------------------------------

        creation = weighted_average([
            (
                playmaking,
                0.40,
            ),
            (
                scoring,
                0.35,
            ),
            (
                metric_rating(
                    "usg_pct"
                ),
                0.25,
            ),
        ])

        # --------------------------------------------
        # REBOUNDING
        # --------------------------------------------

        rebounding = weighted_average([
            (
                metric_rating(
                    "reb_per36"
                ),
                0.70,
            ),
            (
                metric_rating(
                    "trb_pct"
                ),
                0.30,
            ),
        ])

        # --------------------------------------------
        # PERIMETER DEFENSE
        #
        # Older eras may not have steals/DBPM.
        # Missing metrics are excluded.
        # --------------------------------------------

        perimeter_defense = weighted_average([
            (
                metric_rating(
                    "stl_per36"
                ),
                0.40,
            ),
            (
                metric_rating(
                    "stl_pct"
                ),
                0.20,
            ),
            (
                metric_rating(
                    "dbpm"
                ),
                0.40,
            ),
        ])

        # --------------------------------------------
        # INTERIOR DEFENSE
        # --------------------------------------------

        interior_defense = weighted_average([
            (
                metric_rating(
                    "blk_per36"
                ),
                0.35,
            ),
            (
                metric_rating(
                    "blk_pct"
                ),
                0.20,
            ),
            (
                rebounding,
                0.20,
            ),
            (
                metric_rating(
                    "dbpm"
                ),
                0.25,
            ),
        ])

        # --------------------------------------------
        # EFFICIENCY
        # --------------------------------------------

        efficiency = weighted_average([
            (
                metric_rating(
                    "ts_pct"
                ),
                0.30,
            ),
            (
                metric_rating(
                    "per"
                ),
                0.25,
            ),
            (
                metric_rating(
                    "ws48"
                ),
                0.20,
            ),
            (
                metric_rating(
                    "bpm"
                ),
                0.15,
            ),
            (
                metric_rating(
                    "vorp"
                ),
                0.10,
            ),
        ])

        # --------------------------------------------
        # OFF BALL
        # --------------------------------------------

        off_ball = weighted_average([
            (
                shooting,
                0.45,
            ),
            (
                efficiency,
                0.35,
            ),
            (
                (
                    100
                    - metric_rating(
                        "usg_pct"
                    )
                )
                if metric_rating(
                    "usg_pct"
                )
                is not None
                else None,
                0.20,
            ),
        ])

        # --------------------------------------------
        # SPACING
        #
        # Before the 3PT era, spacing becomes more
        # of a shooting-efficiency proxy.
        # --------------------------------------------

        if (
            season_start
            < 1979
        ):
            spacing = weighted_average([
                (
                    shooting,
                    0.70,
                ),
                (
                    metric_rating(
                        "ft_pct"
                    ),
                    0.30,
                ),
            ])

        else:
            spacing = weighted_average([
                (
                    shooting,
                    0.60,
                ),
                (
                    metric_rating(
                        "three_rate"
                    ),
                    0.25,
                ),
                (
                    metric_rating(
                        "fg3_pct"
                    ),
                    0.15,
                ),
            ])

        # --------------------------------------------
        # BALL DOMINANCE
        # --------------------------------------------

        ball_dominance = weighted_average([
            (
                metric_rating(
                    "usg_pct"
                ),
                0.55,
            ),
            (
                creation,
                0.45,
            ),
        ])

        # --------------------------------------------
        # RIM PRESSURE
        # --------------------------------------------

        rim_pressure = weighted_average([
            (
                metric_rating(
                    "ft_rate"
                ),
                0.40,
            ),
            (
                scoring,
                0.35,
            ),
            (
                metric_rating(
                    "fg_pct"
                ),
                0.25,
            ),
        ])

        # --------------------------------------------
        # DURABILITY
        # --------------------------------------------

        games = (
            row[
                "games"
            ]
        )

        durability = int(
            round(
                clamp(
                    (
                        games
                        / 82
                    )
                    * 100,
                    25,
                    99,
                )
            )
        )

        # --------------------------------------------
        # FALLBACKS
        #
        # Missing historical categories should use
        # neutral values, NOT terrible values.
        # --------------------------------------------

        scoring_value = int(
            round(
                scoring
                if scoring
                is not None
                else 50
            )
        )

        shooting_value = int(
            round(
                shooting
                if shooting
                is not None
                else 50
            )
        )

        creation_value = int(
            round(
                creation
                if creation
                is not None
                else scoring_value
            )
        )

        playmaking_value = int(
            round(
                playmaking
                if playmaking
                is not None
                else 50
            )
        )

        rebounding_value = int(
            round(
                rebounding
                if rebounding
                is not None
                else 50
            )
        )

        perimeter_defense_value = int(
            round(
                perimeter_defense
                if perimeter_defense
                is not None
                else 55
            )
        )

        interior_defense_value = int(
            round(
                interior_defense
                if interior_defense
                is not None
                else rebounding_value
            )
        )

        efficiency_value = int(
            round(
                efficiency
                if efficiency
                is not None
                else 50
            )
        )

        off_ball_value = int(
            round(
                off_ball
                if off_ball
                is not None
                else shooting_value
            )
        )

        spacing_value = int(
            round(
                spacing
                if spacing
                is not None
                else shooting_value
            )
        )

        ball_dominance_value = int(
            round(
                ball_dominance
                if ball_dominance
                is not None
                else creation_value
            )
        )

        rim_pressure_value = int(
            round(
                rim_pressure
                if rim_pressure
                is not None
                else scoring_value
            )
        )

        # --------------------------------------------
        # OVERALL
        #
        # This remains intentionally broad.
        #
        # We will recalibrate the overall/talent
        # system after modern + legacy are merged.
        # --------------------------------------------

        overall = weighted_average([
            (
                scoring_value,
                0.18,
            ),
            (
                creation_value,
                0.14,
            ),
            (
                playmaking_value,
                0.10,
            ),
            (
                shooting_value,
                0.10,
            ),
            (
                rebounding_value,
                0.10,
            ),
            (
                perimeter_defense_value,
                0.10,
            ),
            (
                interior_defense_value,
                0.10,
            ),
            (
                efficiency_value,
                0.12,
            ),
            (
                off_ball_value,
                0.06,
            ),
        ])

        row["ratings"] = {
            "overall":
                int(
                    round(
                        overall
                        if overall
                        is not None
                        else 50
                    )
                ),

            "scoring":
                scoring_value,

            "shooting":
                shooting_value,

            "creation":
                creation_value,

            "playmaking":
                playmaking_value,

            "rebounding":
                rebounding_value,

            "interior_defense":
                interior_defense_value,

            "perimeter_defense":
                perimeter_defense_value,

            "off_ball":
                off_ball_value,

            "efficiency":
                efficiency_value,

            "durability":
                durability,
        }

        row["tendencies"] = {
            "spacing":
                spacing_value,

            "ball_dominance":
                ball_dominance_value,

            "rim_pressure":
                rim_pressure_value,

            "usage":
                (
                    metric_rating(
                        "usg_pct"
                    )
                    or creation_value
                ),
        }


# ============================================================
# ROLES
# ============================================================

def assign_roles(
    row:
        dict[str, Any],
) -> list[str]:

    ratings = (
        row[
            "ratings"
        ]
    )

    tendencies = (
        row[
            "tendencies"
        ]
    )

    roles = []

    if (
        ratings[
            "creation"
        ] >= 82
    ):
        roles.append(
            "PRIMARY_CREATOR"
        )

    elif (
        ratings[
            "creation"
        ] >= 70
    ):
        roles.append(
            "SECONDARY_CREATOR"
        )

    if (
        ratings[
            "shooting"
        ] >= 78
        and tendencies[
            "spacing"
        ] >= 75
    ):
        roles.append(
            "SPOT_UP_SHOOTER"
        )

    if (
        ratings[
            "shooting"
        ] >= 85
        and ratings[
            "off_ball"
        ] >= 78
    ):
        roles.append(
            "MOVEMENT_SHOOTER"
        )

    if (
        tendencies[
            "rim_pressure"
        ] >= 80
    ):
        roles.append(
            "RIM_PRESSURE"
        )

    if (
        ratings[
            "interior_defense"
        ] >= 82
    ):
        roles.append(
            "RIM_PROTECTOR"
        )

    if (
        ratings[
            "perimeter_defense"
        ] >= 82
    ):
        roles.append(
            "POINT_OF_ATTACK_DEFENDER"
        )

    if (
        ratings[
            "perimeter_defense"
        ] >= 74
        and ratings[
            "interior_defense"
        ] >= 70
    ):
        roles.append(
            "SWITCH_DEFENDER"
        )

    if (
        ratings[
            "rebounding"
        ] >= 82
    ):
        roles.append(
            "REBOUNDER"
        )

    if (
        ratings[
            "off_ball"
        ] >= 78
        and ratings[
            "playmaking"
        ] >= 65
    ):
        roles.append(
            "CONNECTOR"
        )

    if (
        ratings[
            "scoring"
        ] >= 82
        and tendencies[
            "ball_dominance"
        ] < 75
    ):
        roles.append(
            "SECONDARY_SCORER"
        )

    if not roles:
        roles.append(
            "ROLE_PLAYER"
        )

    return roles


# ============================================================
# ELIGIBILITY
# ============================================================

def eligibility(
    row:
        dict[str, Any],
) -> str:

    games = (
        row[
            "games"
        ]
    )

    minutes = (
        row[
            "minutes"
        ]
    )

    if (
        games >=
        STANDARD_MIN_GAMES
        and minutes >=
        STANDARD_MIN_MINUTES
    ):
        return "STANDARD"

    if (
        games >=
        HARD_MIN_GAMES
        and minutes >=
        HARD_MIN_MINUTES
    ):
        return "HARD"

    return "CHAOS"


# ============================================================
# FINAL PLAYER-SEASON OBJECTS
# ============================================================

def build_player_seasons(
    rows:
        list[dict[str, Any]],
) -> list[
    dict[str, Any]
]:

    seasons = []

    for row in rows:

        seasons.append({
            "id":
                row["id"],

            "player_id":
                row[
                    "player_id"
                ],

            "name":
                row[
                    "name"
                ],

            "team_id":
                row[
                    "team_id"
                ],

            "team_abbrev":
                row[
                    "team_abbrev"
                ],

            "team_name":
                row[
                    "team_name"
                ],

            "position":
                row[
                    "position"
                ],

            "season_end_year":
                row[
                    "season_end_year"
                ],

            "season":
                row[
                    "season"
                ],

            "decade":
                row[
                    "decade"
                ],

            "games":
                row[
                    "games"
                ],

            "minutes":
                row[
                    "minutes"
                ],

            "stats":
                row[
                    "stats"
                ],

            "ratings":
                row[
                    "ratings"
                ],

            "tendencies":
                row[
                    "tendencies"
                ],

            "roles":
                assign_roles(
                    row
                ),

            "eligibility":
                eligibility(
                    row
                ),

            "source":
                "LEGACY",
        })

    return seasons


# ============================================================
# PLAYER ERA AGGREGATION
# ============================================================

def build_player_eras(
    seasons:
        list[dict[str, Any]],
) -> list[
    dict[str, Any]
]:

    print(
        "\nAggregating legacy player/franchise/decade eras..."
    )

    groups = defaultdict(
        list
    )

    for row in seasons:

        key = (
            row[
                "player_id"
            ],
            row[
                "team_abbrev"
            ],
            row[
                "decade"
            ],
        )

        groups[
            key
        ].append(
            row
        )

    rating_fields = [
        "overall",
        "scoring",
        "shooting",
        "creation",
        "playmaking",
        "rebounding",
        "interior_defense",
        "perimeter_defense",
        "off_ball",
        "efficiency",
        "durability",
    ]

    tendency_fields = [
        "spacing",
        "ball_dominance",
        "rim_pressure",
        "usage",
    ]

    stat_fields = [
        "ppg",
        "rpg",
        "apg",
        "spg",
        "bpg",
        "mpg",
        "ts_pct",
        "usg_pct",
    ]

    eras = []

    for (
        player_id,
        team,
        decade,
    ), records in groups.items():

        records.sort(
            key=lambda item:
                item[
                    "season_end_year"
                ]
        )

        total_games = sum(
            item[
                "games"
            ]
            for item
            in records
        )

        total_minutes = sum(
            item[
                "minutes"
            ]
            for item
            in records
        )

        weights = [
            max(
                item[
                    "minutes"
                ],
                1,
            )
            for item
            in records
        ]

        def weighted_section(
            section: str,
            field: str,
        ) -> float | None:

            return weighted_average([
                (
                    item[
                        section
                    ].get(
                        field
                    ),
                    weight,
                )
                for item, weight
                in zip(
                    records,
                    weights,
                )
            ])

        ratings = {
            field:
                int(
                    round(
                        weighted_section(
                            "ratings",
                            field,
                        )
                        or 50
                    )
                )
            for field
            in rating_fields
        }

        tendencies = {
            field:
                int(
                    round(
                        weighted_section(
                            "tendencies",
                            field,
                        )
                        or 50
                    )
                )
            for field
            in tendency_fields
        }

        stats = {
            field:
                round_or_none(
                    weighted_section(
                        "stats",
                        field,
                    ),
                    (
                        3
                        if field
                        in {
                            "ts_pct",
                            "usg_pct",
                        }
                        else 1
                    ),
                )
            for field
            in stat_fields
        }

        best_season = max(
            records,
            key=lambda item:
                item[
                    "ratings"
                ][
                    "overall"
                ],
        )

        role_minutes = defaultdict(
            float
        )

        for item in records:

            item_minutes = max(
                item[
                    "minutes"
                ],
                1,
            )

            for role in item[
                "roles"
            ]:

                if (
                    role ==
                    "ROLE_PLAYER"
                ):
                    continue

                role_minutes[
                    role
                ] += (
                    item_minutes
                )

        threshold = (
            total_minutes
            * 0.20
        )

        roles = [
            role
            for role, minutes
            in sorted(
                role_minutes.items(),
                key=lambda pair: (
                    -pair[1],
                    pair[0],
                ),
            )
            if minutes >= threshold
        ][:5]

        if not roles:
            roles = [
                "ROLE_PLAYER"
            ]

        if (
            total_games >=
            STANDARD_MIN_GAMES
            and total_minutes >=
            STANDARD_MIN_MINUTES
        ):
            era_eligibility = (
                "STANDARD"
            )

        elif (
            total_games >=
            HARD_MIN_GAMES
            and total_minutes >=
            HARD_MIN_MINUTES
        ):
            era_eligibility = (
                "HARD"
            )

        else:
            era_eligibility = (
                "CHAOS"
            )

        era_id = (
            f"{player_id}-"
            f"{team}-"
            f"{decade}"
        )

        eras.append({
            "id":
                era_id,

            "player_id":
                player_id,

            "name":
                records[0][
                    "name"
                ],

            "team_id":
                records[0][
                    "team_id"
                ],

            "team_abbrev":
                team,

            "team_name":
                records[0][
                    "team_name"
                ],

            "decade":
                decade,

            "season_count":
                len(
                    records
                ),

            "seasons": [
                item[
                    "season"
                ]
                for item
                in records
            ],

            "games":
                total_games,

            "minutes":
                round(
                    total_minutes,
                    1,
                ),

            "peak_season":
                best_season[
                    "season"
                ],

            "stats":
                stats,

            "ratings":
                ratings,

            "tendencies":
                tendencies,

            "roles":
                roles,

            "eligibility":
                era_eligibility,

            "source":
                "LEGACY",
        })

    eras.sort(
        key=lambda item: (
            item[
                "decade"
            ],
            item[
                "team_abbrev"
            ],
            -item[
                "ratings"
            ][
                "overall"
            ],
            item[
                "name"
            ],
        )
    )

    print(
        f"Generated {len(eras):,} "
        "legacy player-era records."
    )

    return eras


# ============================================================
# AUDIT STARS
# ============================================================

AUDIT_NAMES = [
    "Michael Jordan",
    "Magic Johnson",
    "Larry Bird",
    "Kareem Abdul-Jabbar",
    "Wilt Chamberlain",
    "Bill Russell",
    "Hakeem Olajuwon",
    "Charles Barkley",
    "Julius Erving",
    "Oscar Robertson",
]


def audit_players(
    eras:
        list[dict[str, Any]],
) -> dict[
    str,
    list[dict[str, Any]],
]:

    audit = {}

    for name in AUDIT_NAMES:

        matches = [
            {
                "id":
                    era[
                        "id"
                    ],

                "team":
                    era[
                        "team_abbrev"
                    ],

                "decade":
                    era[
                        "decade"
                    ],

                "seasons":
                    era[
                        "seasons"
                    ],

                "games":
                    era[
                        "games"
                    ],

                "peak_season":
                    era[
                        "peak_season"
                    ],

                "overall":
                    era[
                        "ratings"
                    ][
                        "overall"
                    ],

                "stats":
                    era[
                        "stats"
                    ],
            }

            for era in eras

            if (
                era[
                    "name"
                ].lower()
                ==
                name.lower()
            )
        ]

        audit[
            name
        ] = matches

    return audit


# ============================================================
# WRITE JSON
# ============================================================

def write_json(
    filename: str,
    data: Any,
) -> None:

    path = (
        OUTPUT_DIR
        / filename
    )

    with path.open(
        "w",
        encoding="utf-8",
    ) as handle:

        json.dump(
            data,
            handle,
            ensure_ascii=False,
            separators=(
                ",",
                ":",
            ),
        )

    size_mb = (
        path.stat().st_size
        / 1024
        / 1024
    )

    print(
        f"Wrote {filename}: "
        f"{size_mb:.2f} MB"
    )


# ============================================================
# MAIN
# ============================================================

def main() -> None:

    started = datetime.now(
        timezone.utc
    )

    print(
        "\n"
        "========================================\n"
        " HOOPTHEORY LEGACY DATABASE BUILDER\n"
        "========================================"
    )

    raw_rows, headers = (
        load_csv()
    )

    print(
        "\nFirst detected columns:"
    )

    for header in headers[:25]:
        print(
            f"  - {header}"
        )

    cleaned = clean_rows(
        raw_rows
    )

    if not cleaned:
        raise RuntimeError(
            "No valid legacy rows were produced."
        )

    populations = (
        build_populations(
            cleaned
        )
    )

    add_ratings(
        cleaned,
        populations,
    )

    player_seasons = (
        build_player_seasons(
            cleaned
        )
    )

    player_eras = (
        build_player_eras(
            player_seasons
        )
    )

    audit = audit_players(
        player_eras
    )

    completed = datetime.now(
        timezone.utc
    )

    decades = sorted(
        {
            era[
                "decade"
            ]
            for era
            in player_eras
        }
    )

    teams = sorted(
        {
            era[
                "team_abbrev"
            ]
            for era
            in player_eras
        }
    )

    standard_count = sum(
        1
        for era in player_eras
        if era[
            "eligibility"
        ] == "STANDARD"
    )

    metadata = {
        "database_version":
            DATABASE_VERSION,

        "generated_at":
            completed.isoformat(),

        "input_file":
            str(
                INPUT_FILE
            ),

        "coverage":
            (
                "Legacy seasons through "
                "1995-96"
            ),

        "counts": {
            "player_team_seasons":
                len(
                    player_seasons
                ),

            "player_eras":
                len(
                    player_eras
                ),

            "standard_eligible_eras":
                standard_count,

            "teams":
                len(
                    teams
                ),

            "decades":
                len(
                    decades
                ),
        },

        "decades":
            decades,

        "teams":
            teams,

        "star_audit":
            audit,

        "build_seconds":
            round(
                (
                    completed
                    - started
                ).total_seconds(),
                2,
            ),

        "notes": [
            (
                "TOT rows are excluded."
            ),
            (
                "Legacy ratings are normalized "
                "within season."
            ),
            (
                "Missing historical statistics "
                "are excluded from applicable "
                "rating formulas rather than "
                "treated as zero."
            ),
            (
                "Modern 1996-97+ data is not "
                "included in this build."
            ),
            (
                "The live player-eras.json is "
                "not modified by this script."
            ),
        ],
    }

    print(
        "\nWriting legacy database..."
    )

    write_json(
        "legacy-player-seasons.json",
        player_seasons,
    )

    write_json(
        "legacy-player-eras.json",
        player_eras,
    )

    write_json(
        "legacy-meta.json",
        metadata,
    )

    print(
        "\n"
        "========================================\n"
        " LEGACY BUILD COMPLETE\n"
        "========================================"
    )

    print(
        f"\nPlayer-team-seasons: "
        f"{len(player_seasons):,}"
    )

    print(
        f"Player eras: "
        f"{len(player_eras):,}"
    )

    print(
        f"Standard eligible: "
        f"{standard_count:,}"
    )

    print(
        "\nSTAR AUDIT"
    )

    for name in AUDIT_NAMES:

        matches = (
            audit[
                name
            ]
        )

        print(
            f"\n{name}: "
            f"{len(matches)} era(s)"
        )

        for match in matches:

            print(
                "  "
                f"{match['team']} "
                f"{match['decade']} | "
                f"{match['games']} games | "
                f"peak {match['peak_season']} | "
                f"overall {match['overall']}"
            )

    print(
        "\nOutput:"
    )

    print(
        OUTPUT_DIR
    )


if __name__ == "__main__":
    main()