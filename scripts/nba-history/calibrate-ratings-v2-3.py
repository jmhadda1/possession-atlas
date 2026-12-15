from __future__ import annotations

import json
import math
import statistics
import unicodedata
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


# ============================================================
# HOOPTHEORY RATING ENGINE V2.3
# ============================================================
#
# INPUTS
#
#   data/generated/player-eras-v2-2.json
#   data/generated/player-seasons-profiled.json
#
# OUTPUTS
#
#   data/generated/player-eras-v2-3.json
#   data/generated/rating-calibration-v2-3-meta.json
#
# MAJOR V2.3 CHANGE
#
# Talent is no longer driven primarily by category ratings.
#
# V2.3 adds an INDEPENDENT production-dominance layer from:
#
#   PPG
#   RPG
#   APG
#   SPG
#   BPG
#   TS%
#   USG%
#
# normalized within season.
#
# Talent now emphasizes:
#
#   peak production
#   sustained production
#   peak impact
#   sustained impact
#   elite offensive burden
#   elite defensive/rebounding impact
#
# Versatility remains useful for lineup construction but does
# NOT directly manufacture Talent.
#
# ============================================================


ROOT = Path(__file__).resolve().parents[2]

GENERATED_DIR = (
    ROOT
    / "data"
    / "generated"
)

ERA_FILE = (
    GENERATED_DIR
    / "player-eras-v2-2.json"
)

SEASON_FILE = (
    GENERATED_DIR
    / "player-seasons-profiled.json"
)

OUTPUT_FILE = (
    GENERATED_DIR
    / "player-eras-v2-3.json"
)

META_FILE = (
    GENERATED_DIR
    / "rating-calibration-v2-3-meta.json"
)

VERSION = "HOOPTHEORY_RATINGS_V2_3"


# ============================================================
# SAMPLE REQUIREMENTS
# ============================================================

MIN_SEASON_GAMES = 10
MIN_SEASON_MINUTES = 250

PEAK_MIN_GAMES = 35
PEAK_MIN_MINUTES = 750

ELITE_ERA_MIN_GAMES = 80
ELITE_ERA_MIN_MINUTES = 1800


# ============================================================
# AUDIT PLAYERS
# ============================================================

AUDIT_NAMES = [
    "Michael Jordan",
    "LeBron James",
    "Kareem Abdul-Jabbar",
    "Wilt Chamberlain",
    "Bill Russell",
    "Magic Johnson",
    "Larry Bird",
    "Stephen Curry",
    "Shaquille O'Neal",
    "Hakeem Olajuwon",
    "Tim Duncan",
    "Kevin Garnett",
    "Nikola Jokic",
    "Giannis Antetokounmpo",
    "Kevin Durant",
    "Kobe Bryant",
    "David Robinson",
    "Charles Barkley",
    "Oscar Robertson",
    "Karl Malone",
    "Dirk Nowitzki",
    "James Harden",
    "Arvydas Sabonis",
]


# ============================================================
# HELPERS
# ============================================================

def safe_float(
    value: Any,
) -> float | None:

    if value is None:
        return None

    try:
        number = float(value)

    except (
        TypeError,
        ValueError,
    ):
        return None

    if not math.isfinite(number):
        return None

    return number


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


def normalize_name(
    value: str,
) -> str:

    value = (
        unicodedata
        .normalize(
            "NFKD",
            str(value),
        )
        .encode(
            "ascii",
            "ignore",
        )
        .decode(
            "ascii"
        )
        .lower()
        .replace("*", "")
        .replace(".", "")
        .replace("'", "")
        .replace("’", "")
        .replace("-", " ")
    )

    return " ".join(
        value.split()
    )


def percentile_rank(
    value: float,
    population: list[float],
) -> float:

    if not population:
        return 0.5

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

    return (
        below
        + 0.5 * equal
    ) / len(population)


def percentile(
    values: list[float],
    pct: float,
) -> float:

    if not values:
        return 0.0

    values = sorted(values)

    if len(values) == 1:
        return values[0]

    position = (
        len(values) - 1
    ) * pct

    lower = math.floor(position)
    upper = math.ceil(position)

    if lower == upper:
        return values[lower]

    fraction = (
        position - lower
    )

    return (
        values[lower]
        * (1 - fraction)
        +
        values[upper]
        * fraction
    )


def weighted_average(
    values: list[
        tuple[
            float | None,
            float,
        ]
    ],
    default: float = 50.0,
) -> float:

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
        return default

    denominator = sum(
        weight
        for _, weight
        in usable
    )

    if denominator <= 0:
        return default

    return (
        sum(
            value * weight
            for value, weight
            in usable
        )
        / denominator
    )


def load_json(
    path: Path,
) -> list[dict[str, Any]]:

    if not path.exists():

        raise FileNotFoundError(
            f"Missing file: {path}"
        )

    with path.open(
        "r",
        encoding="utf-8",
    ) as handle:

        data = json.load(handle)

    if not isinstance(
        data,
        list,
    ):

        raise RuntimeError(
            f"{path.name} must contain an array."
        )

    return data


def write_json(
    path: Path,
    data: Any,
) -> None:

    with path.open(
        "w",
        encoding="utf-8",
    ) as handle:

        json.dump(
            data,
            handle,
            ensure_ascii=False,
            separators=(",", ":"),
        )

    size_mb = (
        path.stat().st_size
        / 1024
        / 1024
    )

    print(
        f"Wrote {path.name}: "
        f"{size_mb:.2f} MB"
    )


# ============================================================
# FRANCHISE NORMALIZATION
# ============================================================

FRANCHISE_MAP = {
    "PHW": "GSW",
    "SFW": "GSW",
    "GSW": "GSW",

    "MNL": "LAL",
    "LAL": "LAL",

    "TRI": "ATL",
    "MLH": "ATL",
    "STL": "ATL",
    "ATL": "ATL",

    "ROC": "SAC",
    "CIN": "SAC",
    "KCO": "SAC",
    "KCK": "SAC",
    "SAC": "SAC",

    "FTW": "DET",
    "DET": "DET",

    "SYR": "PHI",
    "PHI": "PHI",

    "SDR": "HOU",
    "HOU": "HOU",

    "BUF": "LAC",
    "SDC": "LAC",
    "LAC": "LAC",

    "NYA": "BRK",
    "NJA": "BRK",
    "NYN": "BRK",
    "NJN": "BRK",
    "BRK": "BRK",
    "BKN": "BRK",

    "SEA": "OKC",
    "OKC": "OKC",

    "NOJ": "UTA",
    "UTA": "UTA",

    "VAN": "MEM",
    "MEM": "MEM",

    "NOH": "NOP",
    "NOK": "NOP",
    "NOP": "NOP",

    "CHH": "CHA",
    "CHA": "CHA",
    "CHO": "CHA",

    "PHO": "PHX",
    "PHX": "PHX",

    "CHP": "WAS",
    "CHZ": "WAS",
    "BAL": "WAS",
    "BLB": "WAS",
    "CAP": "WAS",
    "WSB": "WAS",
    "WAS": "WAS",
}


def franchise_key(
    value: str,
) -> str:

    value = (
        str(value)
        .strip()
        .upper()
    )

    return FRANCHISE_MAP.get(
        value,
        value,
    )


# ============================================================
# SEASON INDEX
# ============================================================

def build_season_index(
    seasons: list[dict[str, Any]],
) -> dict[
    tuple[str, str, str],
    list[dict[str, Any]],
]:

    index = defaultdict(list)

    for season in seasons:

        name = normalize_name(
            season.get(
                "name",
                ""
            )
        )

        team = franchise_key(
            season.get(
                "team_abbrev",
                ""
            )
        )

        decade = str(
            season.get(
                "decade",
                ""
            )
        )

        if (
            not name
            or not team
            or not decade
        ):
            continue

        index[
            (
                name,
                team,
                decade,
            )
        ].append(
            season
        )

    return index


# ============================================================
# SEASON POPULATIONS
# ============================================================
#
# This is the independent production anchor.
#
# Each season gets distributions for ACTUAL statistical
# production.
#
# ============================================================

PRODUCTION_METRICS = [
    "ppg",
    "rpg",
    "apg",
    "spg",
    "bpg",
    "ts_pct",
    "usg_pct",
]


def build_production_populations(
    seasons: list[dict[str, Any]],
) -> dict[
    str,
    dict[
        str,
        list[float],
    ],
]:

    populations = defaultdict(
        lambda: defaultdict(list)
    )

    for season in seasons:

        games = (
            safe_float(
                season.get(
                    "games"
                )
            )
            or 0
        )

        minutes = (
            safe_float(
                season.get(
                    "minutes"
                )
            )
            or 0
        )

        if (
            games < MIN_SEASON_GAMES
            or minutes < MIN_SEASON_MINUTES
        ):
            continue

        season_name = str(
            season.get(
                "season",
                ""
            )
        )

        stats = (
            season.get(
                "stats",
                {}
            )
            or {}
        )

        for metric in PRODUCTION_METRICS:

            value = safe_float(
                stats.get(metric)
            )

            if value is not None:

                populations[
                    season_name
                ][metric].append(
                    value
                )

    return populations


# ============================================================
# PRODUCTION RATING
# ============================================================

def production_percentile(
    season: dict[str, Any],
    metric: str,
    populations: dict[
        str,
        dict[
            str,
            list[float],
        ],
    ],
) -> float:

    season_name = str(
        season.get(
            "season",
            ""
        )
    )

    stats = (
        season.get(
            "stats",
            {}
        )
        or {}
    )

    value = safe_float(
        stats.get(metric)
    )

    if value is None:
        return 0.50

    population = (
        populations
        .get(
            season_name,
            {}
        )
        .get(
            metric,
            []
        )
    )

    return percentile_rank(
        value,
        population,
    )


def pct_rating(
    percentile_value: float,
) -> float:

    # Continuous 25-99 scale.
    #
    # We intentionally keep this continuous internally.

    return (
        25
        + clamp(
            percentile_value,
            0,
            1,
        )
        * 74
    )


# ============================================================
# SEASON PRODUCTION DOMINANCE
# ============================================================

def production_dominance(
    season: dict[str, Any],
    populations: dict[
        str,
        dict[
            str,
            list[float],
        ],
    ],
) -> dict[str, float]:

    ppg = pct_rating(
        production_percentile(
            season,
            "ppg",
            populations,
        )
    )

    rpg = pct_rating(
        production_percentile(
            season,
            "rpg",
            populations,
        )
    )

    apg = pct_rating(
        production_percentile(
            season,
            "apg",
            populations,
        )
    )

    spg = pct_rating(
        production_percentile(
            season,
            "spg",
            populations,
        )
    )

    bpg = pct_rating(
        production_percentile(
            season,
            "bpg",
            populations,
        )
    )

    ts = pct_rating(
        production_percentile(
            season,
            "ts_pct",
            populations,
        )
    )

    usg = pct_rating(
        production_percentile(
            season,
            "usg_pct",
            populations,
        )
    )

    # --------------------------------------------
    # Offensive production
    # --------------------------------------------

    scoring_load = (
        ppg * 0.50
        + usg * 0.25
        + ts * 0.25
    )

    creation_load = (
        apg * 0.65
        + usg * 0.20
        + ppg * 0.15
    )

    offense = (
        scoring_load * 0.58
        + creation_load * 0.27
        + ts * 0.15
    )

    # --------------------------------------------
    # Defensive/rebounding production
    #
    # Box-score defense is imperfect, so this is deliberately
    # NOT given dominant weight.
    # --------------------------------------------

    defensive_box = (
        spg * 0.30
        + bpg * 0.35
        + rpg * 0.35
    )

    # --------------------------------------------
    # Dominant statistical dimensions
    # --------------------------------------------

    dimensions = sorted(
        [
            ppg,
            apg,
            rpg,
            spg,
            bpg,
            ts,
            usg,
        ],
        reverse=True,
    )

    top_dimensions = (
        dimensions[0] * 0.50
        + dimensions[1] * 0.30
        + dimensions[2] * 0.20
    )

    # --------------------------------------------
    # Production dominance
    # --------------------------------------------

    dominance = (
        offense * 0.60
        + top_dimensions * 0.25
        + defensive_box * 0.15
    )

    # --------------------------------------------
    # High-volume efficient superstar bonus
    # --------------------------------------------

    if (
        ppg >= 94
        and usg >= 90
        and ts >= 88
    ):
        dominance += 3.0

    elif (
        ppg >= 90
        and usg >= 86
        and ts >= 84
    ):
        dominance += 1.5

    # --------------------------------------------
    # Historic creator bonus
    # --------------------------------------------

    if (
        apg >= 96
        and ppg >= 82
    ):
        dominance += 2.0

    # --------------------------------------------
    # Historic interior dominance
    # --------------------------------------------

    if (
        rpg >= 96
        and bpg >= 94
    ):
        dominance += 2.0

    return {
        "production":
            dominance,

        "scoring_load":
            scoring_load,

        "creation_load":
            creation_load,

        "offense":
            offense,

        "defensive_box":
            defensive_box,

        "ppg_rating":
            ppg,

        "rpg_rating":
            rpg,

        "apg_rating":
            apg,

        "spg_rating":
            spg,

        "bpg_rating":
            bpg,

        "ts_rating":
            ts,

        "usg_rating":
            usg,
    }


# ============================================================
# SAMPLE RELIABILITY
# ============================================================

def reliability(
    games: float,
    minutes: float,
) -> float:

    minute_component = (
        minutes
        / (
            minutes
            + 650
        )
        if minutes > 0
        else 0
    )

    game_component = (
        games
        / (
            games
            + 15
        )
        if games > 0
        else 0
    )

    return clamp(
        (
            minute_component * 0.70
            + game_component * 0.30
        ),
        0.15,
        0.99,
    )


# ============================================================
# V2.2 IMPACT ACCESS
# ============================================================

def v22_dominance(
    era: dict[str, Any],
) -> float:

    return (
        safe_float(
            era.get(
                "calibration_v2_2",
                {}
            ).get(
                "dominance_score"
            )
        )
        or 50
    )


def v22_peak(
    era: dict[str, Any],
) -> float:

    return (
        safe_float(
            era.get(
                "calibration_v2_2",
                {}
            ).get(
                "peak_impact"
            )
        )
        or 50
    )


def v22_top3(
    era: dict[str, Any],
) -> float:

    return (
        safe_float(
            era.get(
                "calibration_v2_2",
                {}
            ).get(
                "top3_impact"
            )
        )
        or 50
    )


def v22_sustained(
    era: dict[str, Any],
) -> float:

    return (
        safe_float(
            era.get(
                "calibration_v2_2",
                {}
            ).get(
                "sustained_impact"
            )
        )
        or 50
    )


# ============================================================
# ERA PRODUCTION COMPONENTS
# ============================================================

def era_production_components(
    seasons: list[
        dict[str, Any]
    ],
    populations: dict[
        str,
        dict[
            str,
            list[float],
        ],
    ],
) -> dict[str, Any]:

    rows = []

    for season in seasons:

        games = (
            safe_float(
                season.get(
                    "games"
                )
            )
            or 0
        )

        minutes = (
            safe_float(
                season.get(
                    "minutes"
                )
            )
            or 0
        )

        if (
            games < MIN_SEASON_GAMES
            or minutes < MIN_SEASON_MINUTES
        ):
            continue

        production = (
            production_dominance(
                season,
                populations,
            )
        )

        rel = reliability(
            games,
            minutes,
        )

        # Production itself gets reliability regression.

        adjusted = (
            55
            + (
                production[
                    "production"
                ]
                - 55
            )
            * rel
        )

        rows.append({
            "season":
                season.get(
                    "season"
                ),

            "games":
                games,

            "minutes":
                minutes,

            "raw_production":
                production[
                    "production"
                ],

            "adjusted_production":
                adjusted,

            "details":
                production,

            "peak_eligible":
                (
                    games >= PEAK_MIN_GAMES
                    and minutes >= PEAK_MIN_MINUTES
                ),
        })

    if not rows:

        return {
            "peak":
                50.0,

            "top3":
                50.0,

            "sustained":
                50.0,

            "season_count":
                0,

            "peak_season":
                None,

            "season_rows":
                [],
        }

    peak_rows = [
        row
        for row in rows
        if row[
            "peak_eligible"
        ]
    ]

    if not peak_rows:
        peak_rows = rows

    peak_rows = sorted(
        peak_rows,
        key=lambda row:
            row[
                "adjusted_production"
            ],
        reverse=True,
    )

    all_rows = sorted(
        rows,
        key=lambda row:
            row[
                "adjusted_production"
            ],
        reverse=True,
    )

    top_count = min(
        3,
        len(all_rows),
    )

    peak = (
        peak_rows[0][
            "adjusted_production"
        ]
    )

    top3 = statistics.fmean(
        row[
            "adjusted_production"
        ]
        for row
        in all_rows[
            :top_count
        ]
    )

    sustained = weighted_average(
        [
            (
                row[
                    "adjusted_production"
                ],
                row[
                    "minutes"
                ],
            )
            for row in rows
        ],
        default=50.0,
    )

    return {
        "peak":
            peak,

        "top3":
            top3,

        "sustained":
            sustained,

        "season_count":
            len(rows),

        "peak_season":
            peak_rows[0][
                "season"
            ],

        "season_rows":
            rows,
    }


# ============================================================
# V2.3 DOMINANCE
# ============================================================
#
# THIS IS THE CORE CHANGE.
#
# V2.2 category-based dominance remains useful, but it is now
# only one piece of the model.
#
# ============================================================

def dominance_v23(
    era: dict[str, Any],
    production: dict[str, Any],
) -> float:

    # Existing V2.2 impact:
    #
    # useful because it includes era-adjusted skill/defensive
    # information that raw box stats cannot fully capture.

    old_peak = v22_peak(
        era
    )

    old_top3 = v22_top3(
        era
    )

    old_sustained = v22_sustained(
        era
    )

    old_dominance = v22_dominance(
        era
    )

    # Independent actual-production anchor.

    prod_peak = production[
        "peak"
    ]

    prod_top3 = production[
        "top3"
    ]

    prod_sustained = production[
        "sustained"
    ]

    # ========================================================
    # FINAL DOMINANCE
    #
    # 55% independent production
    # 45% prior impact model
    #
    # Peak matters most.
    # ========================================================

    value = (
        prod_peak * 0.27
        + prod_top3 * 0.18
        + prod_sustained * 0.10
        + old_peak * 0.20
        + old_top3 * 0.10
        + old_sustained * 0.05
        + old_dominance * 0.10
    )

    # ========================================================
    # MULTI-SEASON GREATNESS
    #
    # One incredible statistical season should not equal a
    # decade of sustained superstar play.
    # ========================================================

    if (
        production[
            "season_count"
        ] >= 3
        and prod_top3 >= 86
    ):
        value += 1.5

    if (
        production[
            "season_count"
        ] >= 5
        and prod_sustained >= 82
    ):
        value += 1.0

    # ========================================================
    # CROSS-MODEL AGREEMENT BONUS
    #
    # If BOTH independent production and V2.2 impact identify
    # an extreme peak, confidence in historic greatness rises.
    # ========================================================

    if (
        prod_peak >= 90
        and old_peak >= 90
    ):
        value += 2.0

    elif (
        prod_peak >= 87
        and old_peak >= 87
    ):
        value += 1.0

    return value


# ============================================================
# TALENT SCALE
# ============================================================

def talent_scale(
    p: float,
) -> int:

    p = clamp(
        p,
        0,
        1,
    )

    anchors = [
        (0.0000, 50),
        (0.1000, 58),
        (0.2500, 66),
        (0.5000, 75),
        (0.7000, 82),
        (0.8500, 87),
        (0.9200, 90),
        (0.9600, 93),
        (0.9800, 95),
        (0.9900, 96),
        (0.9950, 97),
        (0.9980, 98),
        (0.9995, 99),
        (1.0000, 99),
    ]

    for index in range(
        1,
        len(anchors),
    ):

        p0, r0 = (
            anchors[
                index - 1
            ]
        )

        p1, r1 = (
            anchors[
                index
            ]
        )

        if p <= p1:

            fraction = (
                (p - p0)
                / (p1 - p0)
                if p1 != p0
                else 1
            )

            value = (
                r0
                + (
                    r1 - r0
                )
                * fraction
            )

            return int(
                round(value)
            )

    return 99


# ============================================================
# QUALIFYING POPULATION
# ============================================================

def qualifies_for_talent_population(
    era: dict[str, Any],
    production: dict[str, Any],
) -> bool:

    games = (
        safe_float(
            era.get(
                "games"
            )
        )
        or 0
    )

    minutes = (
        safe_float(
            era.get(
                "minutes"
            )
        )
        or 0
    )

    return (
        games >= ELITE_ERA_MIN_GAMES
        and minutes >= ELITE_ERA_MIN_MINUTES
        and production[
            "season_count"
        ] >= 1
    )


# ============================================================
# CALIBRATION
# ============================================================

def calibrate(
    eras: list[
        dict[str, Any]
    ],
    season_index: dict[
        tuple[str, str, str],
        list[dict[str, Any]],
    ],
    populations: dict[
        str,
        dict[
            str,
            list[float],
        ],
    ],
) -> list[
    dict[str, Any]
]:

    prepared = []

    for era in eras:

        name = normalize_name(
            era.get(
                "name",
                ""
            )
        )

        team = franchise_key(
            era.get(
                "team_abbrev",
                ""
            )
        )

        decade = str(
            era.get(
                "decade",
                ""
            )
        )

        seasons = list(
            season_index.get(
                (
                    name,
                    team,
                    decade,
                ),
                [],
            )
        )

        valid_era_seasons = {
            str(value)
            for value
            in era.get(
                "seasons",
                []
            )
        }

        if valid_era_seasons:

            seasons = [
                season
                for season
                in seasons
                if str(
                    season.get(
                        "season"
                    )
                )
                in valid_era_seasons
            ]

        production = (
            era_production_components(
                seasons,
                populations,
            )
        )

        dominance = (
            dominance_v23(
                era,
                production,
            )
        )

        prepared.append({
            "era":
                era,

            "seasons":
                seasons,

            "production":
                production,

            "dominance":
                dominance,
        })

    # ========================================================
    # ELITE CALIBRATION POPULATION
    # ========================================================

    talent_population = [
        item[
            "dominance"
        ]
        for item in prepared
        if qualifies_for_talent_population(
            item[
                "era"
            ],
            item[
                "production"
            ],
        )
    ]

    if not talent_population:

        raise RuntimeError(
            "No qualifying V2.3 Talent population."
        )

    print(
        f"\nTalent calibration population: "
        f"{len(talent_population):,}"
    )

    output = []

    for item in prepared:

        era = item[
            "era"
        ]

        production = item[
            "production"
        ]

        dominance = item[
            "dominance"
        ]

        p = percentile_rank(
            dominance,
            talent_population,
        )

        talent = talent_scale(
            p
        )

        games = (
            safe_float(
                era.get(
                    "games"
                )
            )
            or 0
        )

        minutes = (
            safe_float(
                era.get(
                    "minutes"
                )
            )
            or 0
        )

        era_reliability = reliability(
            games,
            minutes,
        )

        # --------------------------------------------
        # Small-era protection
        # --------------------------------------------

        if (
            games < ELITE_ERA_MIN_GAMES
            or minutes < ELITE_ERA_MIN_MINUTES
        ):

            talent = int(
                round(
                    72
                    + (
                        talent - 72
                    )
                    * era_reliability
                )
            )

        talent = int(
            clamp(
                talent,
                45,
                99,
            )
        )

        record = dict(
            era
        )

        record[
            "talent_v2_3"
        ] = talent

        # V2.2 skill ratings remain our current skill profile.
        #
        # V2.3 is changing Talent calibration, not silently
        # redesigning every skill category again.

        record[
            "ratings_v2_3"
        ] = dict(
            era.get(
                "ratings_v2_2",
                {}
            )
        )

        record[
            "tendencies_v2_3"
        ] = dict(
            era.get(
                "tendencies_v2_2",
                {}
            )
        )

        record[
            "calibration_v2_3"
        ] = {
            "dominance_score":
                round(
                    dominance,
                    4,
                ),

            "talent_percentile":
                round(
                    p,
                    6,
                ),

            "production_peak":
                round(
                    production[
                        "peak"
                    ],
                    4,
                ),

            "production_top3":
                round(
                    production[
                        "top3"
                    ],
                    4,
                ),

            "production_sustained":
                round(
                    production[
                        "sustained"
                    ],
                    4,
                ),

            "production_peak_season":
                production[
                    "peak_season"
                ],

            "production_season_count":
                production[
                    "season_count"
                ],

            "v2_2_peak":
                round(
                    v22_peak(
                        era
                    ),
                    4,
                ),

            "v2_2_top3":
                round(
                    v22_top3(
                        era
                    ),
                    4,
                ),

            "v2_2_sustained":
                round(
                    v22_sustained(
                        era
                    ),
                    4,
                ),

            "v2_2_dominance":
                round(
                    v22_dominance(
                        era
                    ),
                    4,
                ),

            "era_reliability":
                round(
                    era_reliability,
                    4,
                ),
        }

        output.append(
            record
        )

    return output


# ============================================================
# AUDIT
# ============================================================

def build_audit(
    eras: list[
        dict[str, Any]
    ],
) -> dict[
    str,
    list[
        dict[str, Any]
    ],
]:

    output = {}

    for name in AUDIT_NAMES:

        target = normalize_name(
            name
        )

        matches = []

        for era in eras:

            if normalize_name(
                era.get(
                    "name",
                    ""
                )
            ) != target:
                continue

            calibration = (
                era[
                    "calibration_v2_3"
                ]
            )

            ratings = (
                era.get(
                    "ratings_v2_3",
                    {}
                )
            )

            matches.append({
                "team":
                    era.get(
                        "team_abbrev"
                    ),

                "decade":
                    era.get(
                        "decade"
                    ),

                "talent":
                    era[
                        "talent_v2_3"
                    ],

                "dominance":
                    calibration[
                        "dominance_score"
                    ],

                "production_peak":
                    calibration[
                        "production_peak"
                    ],

                "production_top3":
                    calibration[
                        "production_top3"
                    ],

                "production_sustained":
                    calibration[
                        "production_sustained"
                    ],

                "production_peak_season":
                    calibration[
                        "production_peak_season"
                    ],

                "v22_peak":
                    calibration[
                        "v2_2_peak"
                    ],

                "scoring":
                    ratings.get(
                        "scoring"
                    ),

                "creation":
                    ratings.get(
                        "creation"
                    ),

                "playmaking":
                    ratings.get(
                        "playmaking"
                    ),

                "rebounding":
                    ratings.get(
                        "rebounding"
                    ),

                "interior_defense":
                    ratings.get(
                        "interior_defense"
                    ),

                "perimeter_defense":
                    ratings.get(
                        "perimeter_defense"
                    ),

                "switch_defense":
                    ratings.get(
                        "switch_defense"
                    ),

                "efficiency":
                    ratings.get(
                        "efficiency"
                    ),
            })

        matches.sort(
            key=lambda row: (
                -row[
                    "talent"
                ],
                -row[
                    "dominance"
                ],
            )
        )

        output[
            name
        ] = matches

    return output


def best_record(
    audit: dict[
        str,
        list[
            dict[str, Any]
        ],
    ],
    name: str,
) -> dict[str, Any] | None:

    records = audit.get(
        name,
        []
    )

    if not records:
        return None

    return max(
        records,
        key=lambda row: (
            row[
                "talent"
            ],
            row[
                "dominance"
            ],
        ),
    )


def find_record(
    audit: dict[
        str,
        list[
            dict[str, Any]
        ],
    ],
    name: str,
    team: str,
    decade: str,
) -> dict[str, Any] | None:

    for record in audit.get(
        name,
        []
    ):

        if (
            record[
                "team"
            ] == team
            and record[
                "decade"
            ] == decade
        ):

            return record

    return None


# ============================================================
# SANITY CHECKS
# ============================================================

def sanity_checks(
    audit: dict[
        str,
        list[
            dict[str, Any]
        ],
    ],
) -> list[
    dict[str, Any]
]:

    checks = []

    jordan = best_record(
        audit,
        "Michael Jordan",
    )

    lebron = best_record(
        audit,
        "LeBron James",
    )

    kareem = best_record(
        audit,
        "Kareem Abdul-Jabbar",
    )

    magic = best_record(
        audit,
        "Magic Johnson",
    )

    bird = best_record(
        audit,
        "Larry Bird",
    )

    sabonis = best_record(
        audit,
        "Arvydas Sabonis",
    )

    goat_values = [
        row[
            "talent"
        ]
        for row in [
            jordan,
            lebron,
            kareem,
        ]
        if row is not None
    ]

    goat_reference = (
        max(
            goat_values
        )
        if goat_values
        else None
    )

    # ========================================================
    # GOAT tier
    # ========================================================

    checks.append({
        "name":
            "GOAT tier reaches 98+",

        "pass":
            (
                bool(
                    goat_values
                )
                and max(
                    goat_values
                ) >= 98
            ),

        "values":
            {
                "Jordan":
                    (
                        jordan[
                            "talent"
                        ]
                        if jordan
                        else None
                    ),

                "LeBron":
                    (
                        lebron[
                            "talent"
                        ]
                        if lebron
                        else None
                    ),

                "Kareem":
                    (
                        kareem[
                            "talent"
                        ]
                        if kareem
                        else None
                    ),
            },
    })

    # ========================================================
    # Magic / Bird
    # ========================================================

    checks.append({
        "name":
            "Magic/Bird remain all-time elite",

        "pass":
            (
                magic is not None
                and bird is not None
                and magic[
                    "talent"
                ] >= 95
                and bird[
                    "talent"
                ] >= 95
            ),

        "values":
            {
                "Magic":
                    (
                        magic[
                            "talent"
                        ]
                        if magic
                        else None
                    ),

                "Bird":
                    (
                        bird[
                            "talent"
                        ]
                        if bird
                        else None
                    ),
            },
    })

    # ========================================================
    # Sabonis
    # ========================================================

    checks.append({
        "name":
            "Sabonis separation",

        "pass":
            (
                sabonis is not None
                and goat_reference
                is not None
                and sabonis[
                    "talent"
                ] <= 94
                and (
                    goat_reference
                    - sabonis[
                        "talent"
                    ]
                ) >= 4
            ),

        "values":
            {
                "Sabonis":
                    (
                        sabonis[
                            "talent"
                        ]
                        if sabonis
                        else None
                    ),

                "GOAT_reference":
                    goat_reference,
            },
    })

    # ========================================================
    # Jordan prime > Washington Jordan
    # ========================================================

    jordan_was = find_record(
        audit,
        "Michael Jordan",
        "WAS",
        "2000s",
    )

    checks.append({
        "name":
            "Prime Jordan > Washington Jordan",

        "pass":
            (
                jordan is not None
                and jordan_was is not None
                and (
                    jordan[
                        "talent"
                    ]
                    - jordan_was[
                        "talent"
                    ]
                ) >= 7
            ),

        "values":
            {
                "Prime":
                    (
                        jordan[
                            "talent"
                        ]
                        if jordan
                        else None
                    ),

                "WAS":
                    (
                        jordan_was[
                            "talent"
                        ]
                        if jordan_was
                        else None
                    ),
            },
    })

    # ========================================================
    # Prime Shaq > Boston Shaq
    # ========================================================

    shaq_prime = find_record(
        audit,
        "Shaquille O'Neal",
        "LAL",
        "2000s",
    )

    shaq_bos = find_record(
        audit,
        "Shaquille O'Neal",
        "BOS",
        "2010s",
    )

    checks.append({
        "name":
            "Prime Shaq > Boston Shaq",

        "pass":
            (
                shaq_prime is not None
                and shaq_bos is not None
                and (
                    shaq_prime[
                        "talent"
                    ]
                    - shaq_bos[
                        "talent"
                    ]
                ) >= 10
            ),

        "values":
            {
                "Prime":
                    (
                        shaq_prime[
                            "talent"
                        ]
                        if shaq_prime
                        else None
                    ),

                "Boston":
                    (
                        shaq_bos[
                            "talent"
                        ]
                        if shaq_bos
                        else None
                    ),
            },
    })

    # ========================================================
    # Prime Hakeem > Toronto Hakeem
    # ========================================================

    hakeem_prime = find_record(
        audit,
        "Hakeem Olajuwon",
        "HOU",
        "1990s",
    )

    hakeem_tor = find_record(
        audit,
        "Hakeem Olajuwon",
        "TOR",
        "2000s",
    )

    checks.append({
        "name":
            "Prime Hakeem > Toronto Hakeem",

        "pass":
            (
                hakeem_prime is not None
                and hakeem_tor is not None
                and (
                    hakeem_prime[
                        "talent"
                    ]
                    - hakeem_tor[
                        "talent"
                    ]
                ) >= 10
            ),

        "values":
            {
                "Prime":
                    (
                        hakeem_prime[
                            "talent"
                        ]
                        if hakeem_prime
                        else None
                    ),

                "Toronto":
                    (
                        hakeem_tor[
                            "talent"
                        ]
                        if hakeem_tor
                        else None
                    ),
            },
    })

    # ========================================================
    # Prime KG > Brooklyn KG
    # ========================================================

    kg_prime = find_record(
        audit,
        "Kevin Garnett",
        "MIN",
        "2000s",
    )

    kg_bkn = find_record(
        audit,
        "Kevin Garnett",
        "BKN",
        "2010s",
    )

    checks.append({
        "name":
            "Prime KG > Brooklyn KG",

        "pass":
            (
                kg_prime is not None
                and kg_bkn is not None
                and (
                    kg_prime[
                        "talent"
                    ]
                    - kg_bkn[
                        "talent"
                    ]
                ) >= 10
            ),

        "values":
            {
                "Prime":
                    (
                        kg_prime[
                            "talent"
                        ]
                        if kg_prime
                        else None
                    ),

                "Brooklyn":
                    (
                        kg_bkn[
                            "talent"
                        ]
                        if kg_bkn
                        else None
                    ),
            },
    })

    # ========================================================
    # Prime LeBron > late Lakers LeBron
    # ========================================================

    lebron_late = find_record(
        audit,
        "LeBron James",
        "LAL",
        "2020s",
    )

    checks.append({
        "name":
            "Prime LeBron > late Lakers LeBron",

        "pass":
            (
                lebron is not None
                and lebron_late
                is not None
                and (
                    lebron[
                        "talent"
                    ]
                    - lebron_late[
                        "talent"
                    ]
                ) >= 3
            ),

        "values":
            {
                "Prime":
                    (
                        lebron[
                            "talent"
                        ]
                        if lebron
                        else None
                    ),

                "LAL 2020s":
                    (
                        lebron_late[
                            "talent"
                        ]
                        if lebron_late
                        else None
                    ),
            },
    })

    return checks


# ============================================================
# MAIN
# ============================================================

def main() -> None:

    print(
        "\n"
        "========================================\n"
        " HOOPTHEORY RATING ENGINE V2.3\n"
        "========================================"
    )

    eras = load_json(
        ERA_FILE
    )

    seasons = load_json(
        SEASON_FILE
    )

    print(
        f"\nInput V2.2 eras: "
        f"{len(eras):,}"
    )

    print(
        f"Profiled seasons: "
        f"{len(seasons):,}"
    )

    print(
        "\nBuilding actual-production "
        "season populations..."
    )

    populations = (
        build_production_populations(
            seasons
        )
    )

    print(
        f"Season populations: "
        f"{len(populations):,}"
    )

    season_index = (
        build_season_index(
            seasons
        )
    )

    print(
        "\nCalibrating V2.3 Talent..."
    )

    calibrated = calibrate(
        eras,
        season_index,
        populations,
    )

    audit = build_audit(
        calibrated
    )

    checks = sanity_checks(
        audit
    )

    failed = [
        check
        for check in checks
        if not check[
            "pass"
        ]
    ]

    talents = [
        era[
            "talent_v2_3"
        ]
        for era in calibrated
    ]

    top = sorted(
        calibrated,
        key=lambda era: (
            era[
                "talent_v2_3"
            ],
            era[
                "calibration_v2_3"
            ][
                "dominance_score"
            ],
        ),
        reverse=True,
    )

    count_99 = sum(
        value == 99
        for value in talents
    )

    count_98 = sum(
        value == 98
        for value in talents
    )

    count_97 = sum(
        value == 97
        for value in talents
    )

    metadata = {
        "version":
            VERSION,

        "generated_at":
            datetime.now(
                timezone.utc
            ).isoformat(),

        "records":
            len(
                calibrated
            ),

        "talent_distribution": {
            "p50":
                percentile(
                    talents,
                    0.50,
                ),

            "p90":
                percentile(
                    talents,
                    0.90,
                ),

            "p95":
                percentile(
                    talents,
                    0.95,
                ),

            "p99":
                percentile(
                    talents,
                    0.99,
                ),

            "count_97":
                count_97,

            "count_98":
                count_98,

            "count_99":
                count_99,

            "max":
                max(
                    talents
                ),
        },

        "sanity_checks":
            checks,

        "failed_sanity_checks":
            len(
                failed
            ),

        "star_audit":
            audit,

        "notes": [
            (
                "V2.3 adds an independent season-relative "
                "production dominance model."
            ),
            (
                "Production is derived from actual PPG, RPG, "
                "APG, SPG, BPG, TS% and USG%."
            ),
            (
                "Production is normalized within season."
            ),
            (
                "Talent combines production dominance with "
                "V2.2 impact rather than relying solely on "
                "category ratings."
            ),
            (
                "Versatility does not directly contribute "
                "to Talent."
            ),
            (
                "Sanity checks never modify player ratings."
            ),
            (
                "No existing HoopTheory database is overwritten."
            ),
        ],
    }

    print(
        "\nWriting V2.3 candidate..."
    )

    write_json(
        OUTPUT_FILE,
        calibrated,
    )

    write_json(
        META_FILE,
        metadata,
    )

    # ========================================================
    # REPORT
    # ========================================================

    print(
        "\n"
        "========================================\n"
        " V2.3 CALIBRATION COMPLETE\n"
        "========================================"
    )

    print(
        "\nTALENT DISTRIBUTION"
    )

    print(
        f"  P50: "
        f"{percentile(talents, 0.50):.1f}"
    )

    print(
        f"  P90: "
        f"{percentile(talents, 0.90):.1f}"
    )

    print(
        f"  P95: "
        f"{percentile(talents, 0.95):.1f}"
    )

    print(
        f"  P99: "
        f"{percentile(talents, 0.99):.1f}"
    )

    print(
        f"  97 ratings: "
        f"{count_97}"
    )

    print(
        f"  98 ratings: "
        f"{count_98}"
    )

    print(
        f"  99 ratings: "
        f"{count_99}"
    )

    print(
        "\nTOP 40 TALENT"
    )

    for index, era in enumerate(
        top[:40],
        start=1,
    ):

        c = (
            era[
                "calibration_v2_3"
            ]
        )

        print(
            f"{index:>2}. "
            f"{era['name']:<24} "
            f"{era['team_abbrev']:<4} "
            f"{era['decade']:<6} "
            f"T {era['talent_v2_3']:>2} | "
            f"DOM {c['dominance_score']:.1f} | "
            f"PROD {c['production_peak']:.1f} | "
            f"{c['production_peak_season']}"
        )

    print(
        "\n"
        "========================================"
    )

    print(
        " SANITY CHECKS"
    )

    print(
        "========================================"
    )

    for check in checks:

        status = (
            "PASS"
            if check[
                "pass"
            ]
            else "FAIL"
        )

        print(
            f"\n[{status}] "
            f"{check['name']}"
        )

        print(
            f"  {check['values']}"
        )

    print(
        "\n"
        "========================================"
    )

    print(
        " STAR AUDIT"
    )

    print(
        "========================================"
    )

    for name in AUDIT_NAMES:

        print(
            f"\n{name}"
        )

        for row in audit[
            name
        ]:

            print(
                "  "
                f"{row['team']} "
                f"{row['decade']} | "
                f"T {row['talent']} | "
                f"DOM {row['dominance']:.1f} | "
                f"PROD-P "
                f"{row['production_peak']:.1f} "
                f"({row['production_peak_season']}) | "
                f"PROD-3 "
                f"{row['production_top3']:.1f} | "
                f"PROD-S "
                f"{row['production_sustained']:.1f} | "
                f"V22-P "
                f"{row['v22_peak']:.1f} | "
                f"SC {row['scoring']} | "
                f"CR {row['creation']} | "
                f"PM {row['playmaking']} | "
                f"REB {row['rebounding']} | "
                f"ID {row['interior_defense']} | "
                f"PD {row['perimeter_defense']} | "
                f"SW {row['switch_defense']} | "
                f"EFF {row['efficiency']}"
            )

    print(
        "\n"
        "========================================"
    )

    if failed:

        print(
            " V2.3 STATUS: DO NOT PROMOTE"
        )

        print(
            "========================================"
        )

        print(
            f"\nFailed checks: "
            f"{len(failed)}"
        )

    else:

        print(
            " V2.3 STATUS: SANITY CHECKS PASSED"
        )

        print(
            "========================================"
        )

        print(
            "\nCandidate is ready for manual "
            "basketball review."
        )

    print(
        "\nV2.3 candidate:"
    )

    print(
        OUTPUT_FILE
    )

    print(
        "\nExisting databases remain unchanged."
    )


if __name__ == "__main__":
    main()