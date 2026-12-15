from __future__ import annotations

import json
import math
import statistics
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import duckdb


# ============================================================
# HOOPTHEORY 82-0 HISTORICAL DATABASE BUILDER
# ============================================================
#
# SOURCE:
#
#   basketball-data.billmill.org
#   Maintained NBA Stats historical DuckDB catalog.
#
# CURRENT COVERAGE:
#
#   1996-97 -> present
#
# PURPOSE:
#
#   Build:
#
#     players.json
#     player-seasons.json
#     player-eras.json
#     database-meta.json
#
# 82-0 primarily consumes player-eras.json.
#
# IMPORTANT:
#
#   Ratings below are HOOPTHEORY ratings.
#
#   They are NOT:
#     - NBA 2K ratings
#     - official NBA ratings
#     - copied proprietary ratings
#
#   They are deterministic ratings generated from historical
#   statistical performance and normalized by season.
#
# ============================================================


ROOT = Path(__file__).resolve().parents[2]

OUTPUT_DIR = ROOT / "data" / "generated"

OUTPUT_DIR.mkdir(
    parents=True,
    exist_ok=True,
)


CATALOG_URL = (
    "https://basketball-data.billmill.org/"
    "nba/nba.duckdb"
)


# ============================================================
# CONFIGURATION
# ============================================================

MIN_SEASON_END_YEAR = 1997

MIN_GAMES_FOR_STANDARD = 20
MIN_MINUTES_FOR_STANDARD = 300

MIN_GAMES_FOR_HARD = 5
MIN_MINUTES_FOR_HARD = 50

MIN_GAMES_FOR_CHAOS = 1

RATING_MIN = 25
RATING_MAX = 99

DATABASE_VERSION = "HOOPTHEORY_82_0_DB_V1"


# ============================================================
# HELPERS
# ============================================================

def safe_float(value: Any) -> float | None:
    if value is None:
        return None

    try:
        number = float(value)
    except (TypeError, ValueError):
        return None

    if not math.isfinite(number):
        return None

    return number


def safe_int(value: Any) -> int | None:
    number = safe_float(value)

    if number is None:
        return None

    return int(round(number))


def clamp(
    value: float,
    minimum: float,
    maximum: float,
) -> float:
    return max(
        minimum,
        min(maximum, value),
    )


def round_or_none(
    value: float | None,
    digits: int = 2,
) -> float | None:
    if value is None:
        return None

    return round(value, digits)


def weighted_average(
    values: list[tuple[float | None, float]],
) -> float | None:
    usable = [
        (value, weight)
        for value, weight in values
        if value is not None
        and weight > 0
    ]

    if not usable:
        return None

    denominator = sum(
        weight
        for _, weight in usable
    )

    if denominator <= 0:
        return None

    return sum(
        value * weight
        for value, weight in usable
    ) / denominator


def percentile_rank(
    value: float | None,
    population: list[float],
) -> float | None:
    if value is None:
        return None

    if not population:
        return None

    below = sum(
        1
        for item in population
        if item < value
    )

    equal = sum(
        1
        for item in population
        if item == value
    )

    percentile = (
        below + 0.5 * equal
    ) / len(population)

    return percentile


def percentile_to_rating(
    percentile: float | None,
) -> int:
    if percentile is None:
        return 50

    value = (
        RATING_MIN
        + percentile
        * (RATING_MAX - RATING_MIN)
    )

    return int(
        round(
            clamp(
                value,
                RATING_MIN,
                RATING_MAX,
            )
        )
    )


def average_rating(
    *values: int | float | None,
) -> int:
    usable = [
        float(value)
        for value in values
        if value is not None
    ]

    if not usable:
        return 50

    return int(
        round(
            statistics.fmean(usable)
        )
    )


def weighted_rating(
    values: list[tuple[int | float | None, float]],
) -> int:
    usable = [
        (float(value), weight)
        for value, weight in values
        if value is not None
        and weight > 0
    ]

    if not usable:
        return 50

    denominator = sum(
        weight
        for _, weight in usable
    )

    return int(
        round(
            sum(
                value * weight
                for value, weight in usable
            ) / denominator
        )
    )


def season_start_year(
    season_end_year: int,
) -> int:
    return season_end_year - 1


def decade_label(
    season_end_year: int,
) -> str:
    start = season_start_year(
        season_end_year
    )

    decade = (
        start // 10
    ) * 10

    return f"{decade}s"


def slugify(value: str) -> str:
    cleaned = []

    for char in value.lower():
        if char.isalnum():
            cleaned.append(char)
        else:
            cleaned.append("-")

    result = "".join(cleaned)

    while "--" in result:
        result = result.replace(
            "--",
            "-",
        )

    return result.strip("-")


# ============================================================
# DATABASE CONNECTION
# ============================================================

def connect() -> duckdb.DuckDBPyConnection:
    print(
        "\nConnecting to historical NBA catalog..."
    )

    connection = duckdb.connect()

    connection.execute(
        "INSTALL httpfs"
    )

    connection.execute(
        "LOAD httpfs"
    )

    connection.execute(
        f"""
        ATTACH '{CATALOG_URL}' AS nba;
        """
    )

    print("Connected.")

    return connection


# ============================================================
# QUERY PLAYER-TEAM-SEASONS
# ============================================================

def load_player_team_seasons(
    connection: duckdb.DuckDBPyConnection,
) -> list[dict[str, Any]]:

    print(
        "\nBuilding player-team-season records..."
    )

    query = f"""
    WITH regular_games AS (

        SELECT
            g.season,
            g.player_id,
            g.team_id,

            COUNT(*) AS gp,

            SUM(g.min) AS minutes,

            SUM(g.pts) AS pts,
            SUM(g.fgm) AS fgm,
            SUM(g.fga) AS fga,
            SUM(g.fg3m) AS fg3m,
            SUM(g.fg3a) AS fg3a,
            SUM(g.ftm) AS ftm,
            SUM(g.fta) AS fta,

            SUM(g.oreb) AS oreb,
            SUM(g.dreb) AS dreb,
            SUM(g.reb) AS reb,

            SUM(g.ast) AS ast,
            SUM(g.stl) AS stl,
            SUM(g.blk) AS blk,
            SUM(g.tov) AS tov,
            SUM(g.pf) AS pf,

            AVG(g.plus_minus) AS plus_minus_pg,

            AVG(g.usg_pct) AS usg_pct_game

        FROM nba.player_game_logs g

        JOIN nba.games game
          ON game.season = g.season
         AND game.game_id = g.game_id

        JOIN nba.team_seasons team
          ON team.season = g.season
         AND team.team_id = g.team_id

        WHERE
            g.season >= {MIN_SEASON_END_YEAR}
            AND game.game_type = 'regular_season'
            AND team.is_nba = TRUE

        GROUP BY
            g.season,
            g.player_id,
            g.team_id
    ),

    season_stats AS (

        SELECT
            s.season,
            s.player_id,

            s.age,
            s.player_height_inches,
            s.player_weight,

            s.ts_pct,
            s.usg_pct,
            s.off_rating,
            s.def_rating,
            s.pie,

            s.fg2_pct

        FROM nba.player_season_stats s

        WHERE
            s.season >= {MIN_SEASON_END_YEAR}
            AND s.season_type = 'regular_season'
    )

    SELECT
        rg.season,
        rg.player_id,
        p.name,
        rg.team_id,

        team.nba_abbrev,
        team.full_name,

        rg.gp,
        rg.minutes,

        rg.pts,
        rg.fgm,
        rg.fga,
        rg.fg3m,
        rg.fg3a,
        rg.ftm,
        rg.fta,

        rg.oreb,
        rg.dreb,
        rg.reb,

        rg.ast,
        rg.stl,
        rg.blk,
        rg.tov,
        rg.pf,

        rg.plus_minus_pg,
        rg.usg_pct_game,

        ss.age,
        ss.player_height_inches,
        ss.player_weight,

        ss.ts_pct,
        ss.usg_pct,
        ss.off_rating,
        ss.def_rating,
        ss.pie,
        ss.fg2_pct

    FROM regular_games rg

    JOIN nba.players p
      ON p.player_id = rg.player_id

    JOIN nba.team_seasons team
      ON team.season = rg.season
     AND team.team_id = rg.team_id

    LEFT JOIN season_stats ss
      ON ss.season = rg.season
     AND ss.player_id = rg.player_id

    ORDER BY
        rg.season,
        p.name,
        rg.team_id
    """

    cursor = connection.execute(query)

    columns = [
        description[0]
        for description
        in cursor.description
    ]

    rows = [
        dict(
            zip(
                columns,
                row,
            )
        )
        for row in cursor.fetchall()
    ]

    print(
        f"Loaded {len(rows):,} "
        "player-team-season records."
    )

    return rows


# ============================================================
# CALCULATE PER-GAME / RATE METRICS
# ============================================================

def enrich_basic_metrics(
    rows: list[dict[str, Any]],
) -> None:

    print(
        "\nCalculating season metrics..."
    )

    for row in rows:

        gp = safe_float(
            row.get("gp")
        ) or 0

        minutes = safe_float(
            row.get("minutes")
        ) or 0

        fga = safe_float(
            row.get("fga")
        ) or 0

        fg3a = safe_float(
            row.get("fg3a")
        ) or 0

        fta = safe_float(
            row.get("fta")
        ) or 0

        ast = safe_float(
            row.get("ast")
        ) or 0

        tov = safe_float(
            row.get("tov")
        ) or 0

        def per_game(field: str) -> float:
            value = safe_float(
                row.get(field)
            ) or 0

            if gp <= 0:
                return 0

            return value / gp

        def per_36(field: str) -> float:
            value = safe_float(
                row.get(field)
            ) or 0

            if minutes <= 0:
                return 0

            return (
                value
                / minutes
                * 36
            )

        row["mpg"] = (
            minutes / gp
            if gp > 0
            else 0
        )

        row["ppg"] = per_game("pts")
        row["rpg"] = per_game("reb")
        row["apg"] = per_game("ast")
        row["spg"] = per_game("stl")
        row["bpg"] = per_game("blk")

        row["pts_per36"] = per_36("pts")
        row["reb_per36"] = per_36("reb")
        row["ast_per36"] = per_36("ast")
        row["stl_per36"] = per_36("stl")
        row["blk_per36"] = per_36("blk")
        row["tov_per36"] = per_36("tov")

        row["three_rate"] = (
            fg3a / fga
            if fga > 0
            else 0
        )

        row["ft_rate"] = (
            fta / fga
            if fga > 0
            else 0
        )

        row["ast_tov"] = (
            ast / tov
            if tov > 0
            else ast
        )

        row["minutes_share_proxy"] = (
            clamp(
                row["mpg"] / 36,
                0,
                1,
            )
        )


# ============================================================
# BUILD SEASON POPULATIONS
# ============================================================

RATING_METRICS = [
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
    "usg_pct",
    "off_rating",
    "def_rating",
    "pie",
    "fg2_pct",
    "plus_minus_pg",
]


def build_populations(
    rows: list[dict[str, Any]],
) -> dict[
    int,
    dict[str, list[float]],
]:

    populations: dict[
        int,
        dict[str, list[float]],
    ] = defaultdict(
        lambda: defaultdict(list)
    )

    for row in rows:

        season = int(
            row["season"]
        )

        # Avoid tiny garbage-time samples
        # dominating percentile ratings.
        minutes = (
            safe_float(
                row.get("minutes")
            )
            or 0
        )

        if minutes < 100:
            continue

        for metric in RATING_METRICS:

            value = safe_float(
                row.get(metric)
            )

            if value is not None:
                populations[
                    season
                ][metric].append(
                    value
                )

    return populations


# ============================================================
# GENERATE HOOPTHEORY RATINGS
# ============================================================

def add_ratings(
    rows: list[dict[str, Any]],
    populations: dict[
        int,
        dict[str, list[float]],
    ],
) -> None:

    print(
        "\nGenerating era-normalized "
        "HoopTheory ratings..."
    )

    for row in rows:

        season = int(
            row["season"]
        )

        pop = populations[
            season
        ]

        def rating(
            metric: str,
            *,
            inverse: bool = False,
        ) -> int:

            value = safe_float(
                row.get(metric)
            )

            percentile = percentile_rank(
                value,
                pop.get(
                    metric,
                    [],
                ),
            )

            if (
                percentile is not None
                and inverse
            ):
                percentile = (
                    1 - percentile
                )

            return percentile_to_rating(
                percentile
            )

        scoring = weighted_rating([
            (
                rating(
                    "pts_per36"
                ),
                0.55,
            ),
            (
                rating(
                    "ts_pct"
                ),
                0.25,
            ),
            (
                rating(
                    "usg_pct"
                ),
                0.20,
            ),
        ])

        shooting = weighted_rating([
            (
                rating(
                    "three_rate"
                ),
                0.30,
            ),
            (
                rating(
                    "ts_pct"
                ),
                0.45,
            ),
            (
                rating(
                    "ft_rate"
                ),
                0.10,
            ),
            (
                rating(
                    "fg2_pct"
                ),
                0.15,
            ),
        ])

        playmaking = weighted_rating([
            (
                rating(
                    "ast_per36"
                ),
                0.60,
            ),
            (
                rating(
                    "ast_tov"
                ),
                0.40,
            ),
        ])

        creation = weighted_rating([
            (
                playmaking,
                0.40,
            ),
            (
                scoring,
                0.35,
            ),
            (
                rating(
                    "usg_pct"
                ),
                0.25,
            ),
        ])

        rebounding = rating(
            "reb_per36"
        )

        perimeter_defense = weighted_rating([
            (
                rating(
                    "stl_per36"
                ),
                0.55,
            ),
            (
                rating(
                    "def_rating",
                    inverse=True,
                ),
                0.25,
            ),
            (
                rating(
                    "plus_minus_pg"
                ),
                0.20,
            ),
        ])

        interior_defense = weighted_rating([
            (
                rating(
                    "blk_per36"
                ),
                0.55,
            ),
            (
                rebounding,
                0.25,
            ),
            (
                rating(
                    "def_rating",
                    inverse=True,
                ),
                0.20,
            ),
        ])

        efficiency = weighted_rating([
            (
                rating(
                    "ts_pct"
                ),
                0.45,
            ),
            (
                rating(
                    "off_rating"
                ),
                0.25,
            ),
            (
                rating(
                    "pie"
                ),
                0.30,
            ),
        ])

        off_ball = weighted_rating([
            (
                shooting,
                0.45,
            ),
            (
                efficiency,
                0.35,
            ),
            (
                100 - rating(
                    "usg_pct"
                ),
                0.20,
            ),
        ])

        spacing = weighted_rating([
            (
                shooting,
                0.65,
            ),
            (
                rating(
                    "three_rate"
                ),
                0.35,
            ),
        ])

        ball_dominance = weighted_rating([
            (
                rating(
                    "usg_pct"
                ),
                0.55,
            ),
            (
                creation,
                0.45,
            ),
        ])

        rim_pressure = weighted_rating([
            (
                rating(
                    "ft_rate"
                ),
                0.45,
            ),
            (
                scoring,
                0.30,
            ),
            (
                rating(
                    "fg2_pct"
                ),
                0.25,
            ),
        ])

        durability = int(
            round(
                clamp(
                    (
                        (
                            safe_float(
                                row.get(
                                    "gp"
                                )
                            )
                            or 0
                        )
                        / 82
                    )
                    * 100,
                    25,
                    99,
                )
            )
        )

        overall = weighted_rating([
            (scoring, 0.18),
            (creation, 0.14),
            (playmaking, 0.10),
            (shooting, 0.10),
            (rebounding, 0.10),
            (
                perimeter_defense,
                0.10,
            ),
            (
                interior_defense,
                0.10,
            ),
            (efficiency, 0.12),
            (off_ball, 0.06),
        ])

        row["ratings"] = {
            "overall": overall,
            "scoring": scoring,
            "shooting": shooting,
            "creation": creation,
            "playmaking": playmaking,
            "rebounding": rebounding,
            "interior_defense": interior_defense,
            "perimeter_defense": perimeter_defense,
            "off_ball": off_ball,
            "efficiency": efficiency,
            "durability": durability,
        }

        row["tendencies"] = {
            "spacing": spacing,
            "ball_dominance": ball_dominance,
            "rim_pressure": rim_pressure,
            "usage": rating(
                "usg_pct"
            ),
        }


# ============================================================
# ROLE CLASSIFICATION
# ============================================================

def assign_roles(
    row: dict[str, Any],
) -> list[str]:

    ratings = row["ratings"]
    tendencies = row["tendencies"]

    roles: list[str] = []

    if ratings["creation"] >= 82:
        roles.append(
            "PRIMARY_CREATOR"
        )

    elif ratings["creation"] >= 70:
        roles.append(
            "SECONDARY_CREATOR"
        )

    if (
        ratings["shooting"] >= 78
        and tendencies["spacing"] >= 78
    ):
        roles.append(
            "SPOT_UP_SHOOTER"
        )

    if (
        ratings["shooting"] >= 85
        and ratings["off_ball"] >= 78
    ):
        roles.append(
            "MOVEMENT_SHOOTER"
        )

    if tendencies[
        "rim_pressure"
    ] >= 80:
        roles.append(
            "RIM_PRESSURE"
        )

    if ratings[
        "interior_defense"
    ] >= 82:
        roles.append(
            "RIM_PROTECTOR"
        )

    if ratings[
        "perimeter_defense"
    ] >= 82:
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

    if ratings[
        "rebounding"
    ] >= 82:
        roles.append(
            "REBOUNDER"
        )

    if (
        ratings["off_ball"] >= 78
        and ratings[
            "playmaking"
        ] >= 65
    ):
        roles.append(
            "CONNECTOR"
        )

    if (
        ratings["scoring"] >= 82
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

def eligibility_tier(
    games: int,
    minutes: float,
    overall: int,
) -> str:

    if (
        games >= MIN_GAMES_FOR_STANDARD
        and minutes
        >= MIN_MINUTES_FOR_STANDARD
        and overall >= 55
    ):
        return "STANDARD"

    if (
        games >= MIN_GAMES_FOR_HARD
        and minutes
        >= MIN_MINUTES_FOR_HARD
    ):
        return "HARD"

    if games >= MIN_GAMES_FOR_CHAOS:
        return "CHAOS"

    return "INELIGIBLE"


# ============================================================
# SERIALIZE PLAYER-SEASONS
# ============================================================

def build_player_seasons(
    rows: list[dict[str, Any]],
) -> list[dict[str, Any]]:

    result = []

    for row in rows:

        season = int(
            row["season"]
        )

        games = int(
            row["gp"]
        )

        minutes = (
            safe_float(
                row["minutes"]
            )
            or 0
        )

        ratings = row["ratings"]

        record = {
            "id": (
                f"{row['player_id']}-"
                f"{row['team_id']}-"
                f"{season}"
            ),

            "player_id":
                str(
                    row["player_id"]
                ),

            "name":
                row["name"],

            "team_id":
                str(
                    row["team_id"]
                ),

            "team_abbrev":
                row["nba_abbrev"],

            "team_name":
                row["full_name"],

            "season_end_year":
                season,

            "season":
                (
                    f"{season - 1}-"
                    f"{str(season)[-2:]}"
                ),

            "decade":
                decade_label(
                    season
                ),

            "games":
                games,

            "minutes":
                round(
                    minutes,
                    1,
                ),

            "stats": {
                "mpg":
                    round_or_none(
                        row["mpg"],
                        1,
                    ),

                "ppg":
                    round_or_none(
                        row["ppg"],
                        1,
                    ),

                "rpg":
                    round_or_none(
                        row["rpg"],
                        1,
                    ),

                "apg":
                    round_or_none(
                        row["apg"],
                        1,
                    ),

                "spg":
                    round_or_none(
                        row["spg"],
                        1,
                    ),

                "bpg":
                    round_or_none(
                        row["bpg"],
                        1,
                    ),

                "ts_pct":
                    round_or_none(
                        safe_float(
                            row.get(
                                "ts_pct"
                            )
                        ),
                        3,
                    ),

                "usg_pct":
                    round_or_none(
                        safe_float(
                            row.get(
                                "usg_pct"
                            )
                        ),
                        3,
                    ),
            },

            "ratings":
                ratings,

            "tendencies":
                row["tendencies"],

            "roles":
                assign_roles(
                    row
                ),

            "eligibility":
                eligibility_tier(
                    games,
                    minutes,
                    ratings[
                        "overall"
                    ],
                ),
        }

        result.append(
            record
        )

    return result


# ============================================================
# BUILD PLAYER ERA RECORDS
# ============================================================

def build_player_eras(
    seasons: list[dict[str, Any]],
) -> list[dict[str, Any]]:

    print(
        "\nAggregating player-franchise-decade eras..."
    )

    groups: dict[
        tuple[str, str, str],
        list[dict[str, Any]],
    ] = defaultdict(list)

    for row in seasons:

        key = (
            row["player_id"],
            row["team_id"],
            row["decade"],
        )

        groups[key].append(
            row
        )

    eras: list[
        dict[str, Any]
    ] = []

    rating_names = [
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

    tendency_names = [
        "spacing",
        "ball_dominance",
        "rim_pressure",
        "usage",
    ]

    for (
        player_id,
        team_id,
        decade,
    ), records in groups.items():

        records.sort(
            key=lambda item:
                item[
                    "season_end_year"
                ]
        )

        total_games = sum(
            item["games"]
            for item in records
        )

        total_minutes = sum(
            item["minutes"]
            for item in records
        )

        # ====================================================
        # WEIGHTS
        # ====================================================

        minute_weights = [
            max(
                item["minutes"],
                1,
            )
            for item in records
        ]

        game_weights = [
            max(
                item["games"],
                1,
            )
            for item in records
        ]

        # ====================================================
        # WEIGHTED HELPERS
        # ====================================================

        def weighted_field(
            section: str,
            field: str,
        ) -> int:

            values = [
                (
                    item[
                        section
                    ][field],
                    weight,
                )
                for item, weight
                in zip(
                    records,
                    minute_weights,
                )
            ]

            value = weighted_average(
                values
            )

            return int(
                round(
                    value
                    if value is not None
                    else 50
                )
            )

        def weighted_stat(
            field: str,
            *,
            weight_type: str = "games",
        ) -> float | None:

            weights = (
                game_weights
                if weight_type == "games"
                else minute_weights
            )

            values = [
                (
                    safe_float(
                        item[
                            "stats"
                        ].get(
                            field
                        )
                    ),
                    weight,
                )
                for item, weight
                in zip(
                    records,
                    weights,
                )
            ]

            return weighted_average(
                values
            )

        # ====================================================
        # ERA RATINGS
        # ====================================================

        ratings = {
            field:
                weighted_field(
                    "ratings",
                    field,
                )
            for field
            in rating_names
        }

        tendencies = {
            field:
                weighted_field(
                    "tendencies",
                    field,
                )
            for field
            in tendency_names
        }

        # ====================================================
        # ERA TRADITIONAL STATS
        # ====================================================
        #
        # These are specific to:
        #
        #   PLAYER + FRANCHISE + DECADE
        #
        # Example:
        #
        #   LeBron / CLE / 2010s
        #
        # They are NOT generic career averages.
        #
        # ====================================================

        era_stats = {

            "ppg":
                round_or_none(
                    weighted_stat(
                        "ppg"
                    ),
                    1,
                ),

            "rpg":
                round_or_none(
                    weighted_stat(
                        "rpg"
                    ),
                    1,
                ),

            "apg":
                round_or_none(
                    weighted_stat(
                        "apg"
                    ),
                    1,
                ),

            "spg":
                round_or_none(
                    weighted_stat(
                        "spg"
                    ),
                    1,
                ),

            "bpg":
                round_or_none(
                    weighted_stat(
                        "bpg"
                    ),
                    1,
                ),

            "mpg":
                round_or_none(
                    weighted_stat(
                        "mpg"
                    ),
                    1,
                ),

            "ts_pct":
                round_or_none(
                    weighted_stat(
                        "ts_pct",
                        weight_type="minutes",
                    ),
                    3,
                ),

            "usg_pct":
                round_or_none(
                    weighted_stat(
                        "usg_pct",
                        weight_type="minutes",
                    ),
                    3,
                ),
        }

        # ====================================================
        # ROLES
        # ====================================================

        role_counts: dict[
            str,
            int,
        ] = defaultdict(int)

        role_minutes: dict[
            str,
            float,
        ] = defaultdict(float)

        for item in records:

            item_minutes = max(
                item["minutes"],
                1,
            )

            for role in item[
                "roles"
            ]:

                # ROLE_PLAYER is only useful if no more
                # descriptive role survives aggregation.
                if role == "ROLE_PLAYER":
                    continue

                role_counts[
                    role
                ] += 1

                role_minutes[
                    role
                ] += item_minutes

        # Prefer roles that represent a meaningful portion
        # of the player's minutes in this franchise/decade.

        role_threshold = (
            total_minutes * 0.20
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
            if minutes >= role_threshold
        ]

        # Keep cards readable.
        roles = roles[:5]

        if not roles:
            roles = [
                "ROLE_PLAYER"
            ]

        # ====================================================
        # PEAK SEASON
        # ====================================================

        best_season = max(
            records,
            key=lambda item:
                item[
                    "ratings"
                ][
                    "overall"
                ],
        )

        # ====================================================
        # ELIGIBILITY
        # ====================================================

        standard_seasons = sum(
            1
            for item in records
            if item[
                "eligibility"
            ] == "STANDARD"
        )

        hard_seasons = sum(
            1
            for item in records
            if item[
                "eligibility"
            ] in {
                "STANDARD",
                "HARD",
            }
        )

        if (
            standard_seasons > 0
            and total_games >= 20
        ):
            eligibility = (
                "STANDARD"
            )

        elif (
            hard_seasons > 0
            and total_games >= 5
        ):
            eligibility = "HARD"

        else:
            eligibility = "CHAOS"

        # ====================================================
        # TEAM IDENTITY
        # ====================================================

        team_abbrev = (
            records[-1][
                "team_abbrev"
            ]
        )

        team_name = (
            records[-1][
                "team_name"
            ]
        )

        era_id = (
            f"{player_id}-"
            f"{team_id}-"
            f"{decade}"
        )

        # ====================================================
        # FINAL ERA RECORD
        # ====================================================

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
                team_id,

            "team_abbrev":
                team_abbrev,

            "team_name":
                team_name,

            "decade":
                decade,

            "season_count":
                len(records),

            "seasons": [
                item["season"]
                for item in records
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

            # NEW
            "stats":
                era_stats,

            "ratings":
                ratings,

            "tendencies":
                tendencies,

            "roles":
                roles,

            "eligibility":
                eligibility,
        })

    eras.sort(
        key=lambda item: (
            item["decade"],
            item["team_abbrev"],
            -item[
                "ratings"
            ][
                "overall"
            ],
            item["name"],
        )
    )

    print(
        f"Generated {len(eras):,} "
        "player-franchise-decade records."
    )

    return eras

# ============================================================
# BUILD UNIQUE PLAYERS
# ============================================================

def build_players(
    eras: list[dict[str, Any]],
) -> list[dict[str, Any]]:

    grouped: dict[
        str,
        list[dict[str, Any]],
    ] = defaultdict(list)

    for era in eras:
        grouped[
            era["player_id"]
        ].append(
            era
        )

    players = []

    for player_id, records in grouped.items():

        best = max(
            records,
            key=lambda item:
                item[
                    "ratings"
                ][
                    "overall"
                ],
        )

        players.append({
            "player_id":
                player_id,

            "name":
                best["name"],

            "career_peak_rating":
                best[
                    "ratings"
                ][
                    "overall"
                ],

            "career_peak_era_id":
                best["id"],

            "teams":
                sorted(
                    {
                        item[
                            "team_abbrev"
                        ]
                        for item
                        in records
                    }
                ),

            "decades":
                sorted(
                    {
                        item[
                            "decade"
                        ]
                        for item
                        in records
                    }
                ),

            "era_count":
                len(records),
        })

    players.sort(
        key=lambda item:
            item["name"]
    )

    return players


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
        " HOOPTHEORY 82-0 DATABASE BUILDER\n"
        "========================================"
    )

    connection = connect()

    try:

        raw_rows = (
            load_player_team_seasons(
                connection
            )
        )

        enrich_basic_metrics(
            raw_rows
        )

        populations = (
            build_populations(
                raw_rows
            )
        )

        add_ratings(
            raw_rows,
            populations,
        )

        player_seasons = (
            build_player_seasons(
                raw_rows
            )
        )

        player_eras = (
            build_player_eras(
                player_seasons
            )
        )

        players = (
            build_players(
                player_eras
            )
        )

    finally:
        connection.close()

    standard_eras = [
        era
        for era in player_eras
        if era[
            "eligibility"
        ] == "STANDARD"
    ]

    hard_or_better = [
        era
        for era in player_eras
        if era[
            "eligibility"
        ] in {
            "STANDARD",
            "HARD",
        }
    ]

    teams = sorted(
        {
            era["team_abbrev"]
            for era in player_eras
        }
    )

    decades = sorted(
        {
            era["decade"]
            for era in player_eras
        }
    )

    completed = datetime.now(
        timezone.utc
    )

    metadata = {
        "database_version":
            DATABASE_VERSION,

        "generated_at":
            completed.isoformat(),

        "source":
            "basketball-data.billmill.org NBA catalog",

        "source_coverage":
            "1996-97 to present",

        "rating_system":
            "HoopTheory deterministic era-normalized ratings",

        "counts": {
            "unique_players":
                len(players),

            "player_team_seasons":
                len(
                    player_seasons
                ),

            "player_franchise_decade_eras":
                len(
                    player_eras
                ),

            "standard_eligible_eras":
                len(
                    standard_eras
                ),

            "hard_or_better_eras":
                len(
                    hard_or_better
                ),

            "team_abbreviations":
                len(teams),

            "decades":
                len(decades),
        },

        "teams":
            teams,

        "decades":
            decades,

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
                "Ratings are HoopTheory-generated "
                "and are not NBA 2K ratings."
            ),
            (
                "Ratings are normalized within "
                "season to reduce era distortion."
            ),
            (
                "Player-team-season records use "
                "actual regular-season game logs "
                "to preserve traded-team history."
            ),
            (
                "Legacy pre-1996-97 coverage will "
                "be added as a separate compatible "
                "historical layer."
            ),
        ],
    }

    print(
        "\nWriting generated database..."
    )

    write_json(
        "players.json",
        players,
    )

    write_json(
        "player-seasons.json",
        player_seasons,
    )

    write_json(
        "player-eras.json",
        player_eras,
    )

    write_json(
        "database-meta.json",
        metadata,
    )

    print(
        "\n"
        "========================================\n"
        " BUILD COMPLETE\n"
        "========================================"
    )

    print(
        f"\nUnique players: "
        f"{len(players):,}"
    )

    print(
        f"Player-team-seasons: "
        f"{len(player_seasons):,}"
    )

    print(
        f"Player eras: "
        f"{len(player_eras):,}"
    )

    print(
        f"Standard eligible: "
        f"{len(standard_eras):,}"
    )

    print(
        f"Hard or better: "
        f"{len(hard_or_better):,}"
    )

    print(
        f"\nOutput:\n{OUTPUT_DIR}\n"
    )


if __name__ == "__main__":
    main()