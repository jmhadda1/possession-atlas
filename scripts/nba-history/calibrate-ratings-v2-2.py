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
# HOOPTHEORY RATING ENGINE V2.2
# ============================================================
#
# INPUTS
#
#   data/generated/player-eras-enriched.json
#   data/generated/player-seasons-profiled.json
#
# OUTPUTS
#
#   data/generated/player-eras-v2-2.json
#   data/generated/rating-calibration-v2-2-meta.json
#
# GOALS
#
# 1. Talent measures basketball dominance, NOT average skill.
#
# 2. Peak season matters.
#
# 3. Sustained era performance matters.
#
# 4. Versatility helps, but cannot manufacture a 98 Talent
#    player by itself.
#
# 5. Position affects defensive interpretation, NOT Talent.
#
# 6. Modern listed position comes from deterministic NBA
#    metadata. It is never inferred from height or statistics.
#
# 7. Tiny samples are penalized.
#
# 8. V2.2 does NOT overwrite any existing database.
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
    / "player-eras-enriched.json"
)

PROFILED_SEASONS_FILE = (
    GENERATED_DIR
    / "player-seasons-profiled.json"
)

OUTPUT_FILE = (
    GENERATED_DIR
    / "player-eras-v2-2.json"
)

META_FILE = (
    GENERATED_DIR
    / "rating-calibration-v2-2-meta.json"
)

VERSION = "HOOPTHEORY_RATINGS_V2_2"


# ============================================================
# CONFIG
# ============================================================

MIN_VALID_GAMES = 5
MIN_VALID_MINUTES = 50

PEAK_MIN_GAMES = 20
PEAK_MIN_MINUTES = 500

ELITE_POOL_MIN_GAMES = 40
ELITE_POOL_MIN_MINUTES = 1000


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


def safe_int(
    value: Any,
) -> int | None:

    number = safe_float(value)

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


def normalize_name(
    value: str,
) -> str:

    normalized = (
        unicodedata
        .normalize(
            "NFKD",
            value,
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
        normalized.split()
    )


def weighted_average(
    values: list[
        tuple[
            float | int | None,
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

    ordered = sorted(values)

    if len(ordered) == 1:
        return ordered[0]

    position = (
        len(ordered) - 1
    ) * pct

    lower = math.floor(position)
    upper = math.ceil(position)

    if lower == upper:
        return ordered[lower]

    fraction = (
        position - lower
    )

    return (
        ordered[lower]
        * (1 - fraction)
        +
        ordered[upper]
        * fraction
    )


def load_json(
    path: Path,
) -> list[
    dict[str, Any]
]:

    if not path.exists():

        raise FileNotFoundError(
            f"Missing required file: {path}"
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

    path.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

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
# FRANCHISE IDENTITY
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

    team = (
        str(value)
        .strip()
        .upper()
    )

    return FRANCHISE_MAP.get(
        team,
        team,
    )


# ============================================================
# SEASON INDEX
# ============================================================

def build_season_index(
    seasons: list[
        dict[str, Any]
    ],
) -> dict[
    tuple[
        str,
        str,
        str,
    ],
    list[
        dict[str, Any]
    ],
]:

    index = defaultdict(list)

    for season in seasons:

        name = normalize_name(
            str(
                season.get(
                    "name",
                    ""
                )
            )
        )

        team = franchise_key(
            str(
                season.get(
                    "team_abbrev",
                    ""
                )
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

        key = (
            name,
            team,
            decade,
        )

        index[key].append(
            season
        )

    return index


# ============================================================
# RELIABILITY
# ============================================================

def reliability_score(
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

    value = (
        minute_component * 0.70
        +
        game_component * 0.30
    )

    return clamp(
        value,
        0.15,
        0.99,
    )


# ============================================================
# V2.1 RATINGS ACCESS
# ============================================================

def era_ratings(
    era: dict[str, Any],
) -> dict[str, float]:

    source = (
        era.get(
            "ratings_v2_1"
        )
        or era.get(
            "ratings_v2"
        )
        or era.get(
            "ratings"
        )
        or {}
    )

    fields = [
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

    output = {}

    for field in fields:

        output[field] = (
            safe_float(
                source.get(field)
            )
            or 50.0
        )

    return output


def era_tendencies(
    era: dict[str, Any],
) -> dict[str, float]:

    source = (
        era.get(
            "tendencies_v2_1"
        )
        or era.get(
            "tendencies_v2"
        )
        or era.get(
            "tendencies"
        )
        or {}
    )

    output = {}

    for field in [
        "spacing",
        "ball_dominance",
        "rim_pressure",
        "usage",
    ]:

        output[field] = (
            safe_float(
                source.get(field)
            )
            or 50.0
        )

    return output


# ============================================================
# POSITION / PHYSICAL PROFILE
# ============================================================

def position_family(
    era: dict[str, Any],
    seasons: list[
        dict[str, Any]
    ],
) -> str:

    # Prefer season metadata because that is the clean
    # deterministic source we just built.

    weights = defaultdict(float)

    for season in seasons:

        family = str(
            season.get(
                "position_family",
                "UNKNOWN",
            )
            or "UNKNOWN"
        )

        if family == "UNKNOWN":
            continue

        minutes = (
            safe_float(
                season.get(
                    "minutes"
                )
            )
            or 1
        )

        weights[
            family
        ] += max(
            minutes,
            1,
        )

    if weights:

        return max(
            weights,
            key=weights.get,
        )

    existing = str(
        era.get(
            "position_group",
            "UNKNOWN",
        )
        or "UNKNOWN"
    )

    return existing


def physical_profile(
    seasons: list[
        dict[str, Any]
    ],
) -> dict[str, Any]:

    heights = []

    weights = []

    for season in seasons:

        height = safe_float(
            season.get(
                "height_inches"
            )
        )

        weight = safe_float(
            season.get(
                "weight"
            )
        )

        if height is not None:
            heights.append(height)

        if weight is not None:
            weights.append(weight)

    height = (
        statistics.median(heights)
        if heights
        else None
    )

    weight = (
        statistics.median(weights)
        if weights
        else None
    )

    return {
        "height_inches":
            (
                round(height, 1)
                if height is not None
                else None
            ),

        "weight":
            (
                round(weight, 1)
                if weight is not None
                else None
            ),
    }


# ============================================================
# DEFENSE V2.2
# ============================================================
#
# IMPORTANT:
#
# We are NOT trying to create a fake single "defense stat."
#
# We preserve:
#
#   perimeter defense
#   interior defense
#
# but interpret the perimeter component based on actual listed
# position family.
#
# This prevents:
#
#   Jokic -> elite POA defender
#
# while still allowing:
#
#   Garnett -> switchable big
#   Jordan -> elite perimeter defender
#
# ============================================================

def perimeter_defense_v22(
    base_pd: float,
    interior: float,
    family: str,
) -> int:

    family = family.upper()

    if family == "GUARD":

        value = (
            base_pd * 0.82
            + 55 * 0.18
        )

        cap = 99

    elif family in {
        "GUARD_FORWARD",
        "WING",
        "WING_FORWARD",
        "FORWARD",
    }:

        value = (
            base_pd * 0.78
            + interior * 0.07
            + 55 * 0.15
        )

        cap = 99

    elif family in {
        "FORWARD_BIG",
        "FORWARD_CENTER",
    }:

        value = (
            base_pd * 0.62
            + min(
                interior,
                90,
            ) * 0.13
            + 52 * 0.25
        )

        cap = 92

    elif family == "CENTER":

        value = (
            base_pd * 0.45
            + min(
                interior,
                88,
            ) * 0.15
            + 50 * 0.40
        )

        cap = 84

    else:

        # Unknown means uncertainty, not "guard."

        value = (
            base_pd * 0.65
            + 55 * 0.35
        )

        cap = 92

    return int(
        round(
            clamp(
                value,
                30,
                cap,
            )
        )
    )


def switch_defense_v22(
    perimeter: float,
    interior: float,
    family: str,
) -> int:

    family = family.upper()

    if family == "CENTER":

        value = (
            perimeter * 0.55
            + interior * 0.45
        )

    elif family in {
        "FORWARD_CENTER",
        "FORWARD_BIG",
    }:

        value = (
            perimeter * 0.58
            + interior * 0.42
        )

    else:

        value = (
            perimeter * 0.68
            + interior * 0.32
        )

    return int(
        round(
            clamp(
                value,
                30,
                99,
            )
        )
    )


# ============================================================
# SEASON IMPACT
# ============================================================
#
# This is the biggest conceptual change.
#
# Peak Talent should not be derived solely from decade-average
# category percentiles.
#
# Season impact uses the season-level ratings that already
# existed BEFORE V2.
#
# It rewards:
#
#   - elite scoring/creation
#   - efficiency
#   - strongest defensive contribution
#   - playmaking
#   - rebounding
#
# It does NOT reward merely collecting many 85s.
#
# ============================================================

def season_impact(
    season: dict[str, Any],
) -> float:

    ratings = (
        season.get(
            "ratings",
            {}
        )
        or {}
    )

    scoring = (
        safe_float(
            ratings.get(
                "scoring"
            )
        )
        or 50
    )

    creation = (
        safe_float(
            ratings.get(
                "creation"
            )
        )
        or 50
    )

    playmaking = (
        safe_float(
            ratings.get(
                "playmaking"
            )
        )
        or 50
    )

    shooting = (
        safe_float(
            ratings.get(
                "shooting"
            )
        )
        or 50
    )

    rebounding = (
        safe_float(
            ratings.get(
                "rebounding"
            )
        )
        or 50
    )

    interior = (
        safe_float(
            ratings.get(
                "interior_defense"
            )
        )
        or 50
    )

    perimeter = (
        safe_float(
            ratings.get(
                "perimeter_defense"
            )
        )
        or 50
    )

    efficiency = (
        safe_float(
            ratings.get(
                "efficiency"
            )
        )
        or 50
    )

    off_ball = (
        safe_float(
            ratings.get(
                "off_ball"
            )
        )
        or 50
    )

    durability = (
        safe_float(
            ratings.get(
                "durability"
            )
        )
        or 50
    )

    # --------------------------------------------
    # Offensive engine
    # --------------------------------------------

    offense = (
        scoring * 0.32
        + creation * 0.25
        + efficiency * 0.23
        + playmaking * 0.12
        + shooting * 0.08
    )

    # --------------------------------------------
    # Defense
    #
    # Best defensive dimension matters more than weakest.
    # --------------------------------------------

    defense_high = max(
        interior,
        perimeter,
    )

    defense_low = min(
        interior,
        perimeter,
    )

    defense = (
        defense_high * 0.78
        + defense_low * 0.22
    )

    # --------------------------------------------
    # Dominant skill
    #
    # Superstar value should reward truly elite impact.
    # --------------------------------------------

    core_dimensions = sorted(
        [
            scoring,
            creation,
            efficiency,
            playmaking,
            defense_high,
            rebounding,
        ],
        reverse=True,
    )

    dominant_skills = (
        core_dimensions[0] * 0.50
        + core_dimensions[1] * 0.30
        + core_dimensions[2] * 0.20
    )

    # --------------------------------------------
    # Base impact
    # --------------------------------------------

    impact = (
        offense * 0.47
        + dominant_skills * 0.25
        + defense * 0.13
        + rebounding * 0.05
        + off_ball * 0.03
        + durability * 0.07
    )

    # --------------------------------------------
    # Superstar bonuses
    #
    # These are archetype-based, NOT player-name based.
    # --------------------------------------------

    # Historic offensive engine.

    if (
        scoring >= 94
        and creation >= 90
        and efficiency >= 90
    ):
        impact += 3.0

    elif (
        scoring >= 90
        and creation >= 86
        and efficiency >= 88
    ):
        impact += 1.5

    # Elite two-way superstar.

    if (
        scoring >= 88
        and creation >= 82
        and defense_high >= 90
    ):
        impact += 2.0

    # Historic defensive anchor.

    if (
        interior >= 95
        and rebounding >= 92
    ):
        impact += 2.0

    # Elite creator/playmaker.

    if (
        creation >= 94
        and playmaking >= 94
        and scoring >= 86
    ):
        impact += 1.5

    return impact


# ============================================================
# SEASON SAMPLE ADJUSTMENT
# ============================================================

def adjusted_season_impact(
    season: dict[str, Any],
) -> float:

    raw = season_impact(
        season
    )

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

    reliability = (
        reliability_score(
            games,
            minutes,
        )
    )

    # Regress small samples toward 55.

    adjusted = (
        55
        + (
            raw - 55
        )
        * reliability
    )

    return adjusted


# ============================================================
# PEAK / SUSTAINED IMPACT
# ============================================================

def era_impact_components(
    era: dict[str, Any],
    seasons: list[
        dict[str, Any]
    ],
) -> dict[str, Any]:

    usable = [
        season
        for season in seasons
        if (
            (
                safe_float(
                    season.get(
                        "games"
                    )
                )
                or 0
            )
            >= MIN_VALID_GAMES
            and (
                safe_float(
                    season.get(
                        "minutes"
                    )
                )
                or 0
            )
            >= MIN_VALID_MINUTES
        )
    ]

    if not usable:

        return {
            "peak":
                50.0,

            "second_peak":
                50.0,

            "third_peak":
                50.0,

            "top3_average":
                50.0,

            "sustained":
                50.0,

            "season_count":
                0,

            "peak_season":
                None,

            "season_impacts":
                [],
        }

    season_scores = []

    for season in usable:

        raw = season_impact(
            season
        )

        adjusted = (
            adjusted_season_impact(
                season
            )
        )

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

        peak_eligible = (
            games >= PEAK_MIN_GAMES
            and minutes >= PEAK_MIN_MINUTES
        )

        season_scores.append({
            "season":
                season.get(
                    "season"
                ),

            "games":
                games,

            "minutes":
                minutes,

            "raw":
                raw,

            "adjusted":
                adjusted,

            "peak_eligible":
                peak_eligible,
        })

    peak_pool = [
        item
        for item in season_scores
        if item[
            "peak_eligible"
        ]
    ]

    if not peak_pool:
        peak_pool = season_scores

    peak_pool.sort(
        key=lambda item:
            item[
                "adjusted"
            ],
        reverse=True,
    )

    all_sorted = sorted(
        season_scores,
        key=lambda item:
            item[
                "adjusted"
            ],
        reverse=True,
    )

    peak = (
        peak_pool[0][
            "adjusted"
        ]
    )

    second = (
        all_sorted[
            min(
                1,
                len(all_sorted) - 1,
            )
        ][
            "adjusted"
        ]
    )

    third = (
        all_sorted[
            min(
                2,
                len(all_sorted) - 1,
            )
        ][
            "adjusted"
        ]
    )

    top_count = min(
        3,
        len(all_sorted),
    )

    top3_average = (
        statistics.fmean(
            item[
                "adjusted"
            ]
            for item
            in all_sorted[
                :top_count
            ]
        )
    )

    # Sustained value uses all qualifying seasons weighted
    # by minutes.

    sustained = weighted_average(
        [
            (
                item[
                    "adjusted"
                ],
                max(
                    item[
                        "minutes"
                    ],
                    1,
                ),
            )
            for item
            in season_scores
        ],
        default=50.0,
    )

    return {
        "peak":
            peak,

        "second_peak":
            second,

        "third_peak":
            third,

        "top3_average":
            top3_average,

        "sustained":
            sustained,

        "season_count":
            len(
                season_scores
            ),

        "peak_season":
            peak_pool[0][
                "season"
            ],

        "season_impacts":
            season_scores,
    }


# ============================================================
# ERA DOMINANCE
# ============================================================

def era_dominance_score(
    era: dict[str, Any],
    components: dict[str, Any],
) -> float:

    ratings = era_ratings(
        era
    )

    scoring = ratings[
        "scoring"
    ]

    creation = ratings[
        "creation"
    ]

    efficiency = ratings[
        "efficiency"
    ]

    playmaking = ratings[
        "playmaking"
    ]

    rebounding = ratings[
        "rebounding"
    ]

    interior = ratings[
        "interior_defense"
    ]

    perimeter = ratings[
        "perimeter_defense"
    ]

    defense_high = max(
        interior,
        perimeter,
    )

    # Era-level superstar engine.
    #
    # Unlike V2, this does NOT sort all categories and reward
    # being good at everything.

    offensive_dominance = (
        scoring * 0.34
        + creation * 0.27
        + efficiency * 0.24
        + playmaking * 0.15
    )

    defensive_dominance = (
        defense_high * 0.72
        + rebounding * 0.28
    )

    # Peak is intentionally the largest component.

    dominance = (
        components[
            "peak"
        ] * 0.38
        +
        components[
            "top3_average"
        ] * 0.24
        +
        components[
            "sustained"
        ] * 0.16
        +
        offensive_dominance * 0.14
        +
        defensive_dominance * 0.08
    )

    # --------------------------------------------
    # Sustained greatness bonuses
    # --------------------------------------------

    if (
        components[
            "season_count"
        ] >= 3
        and components[
            "top3_average"
        ] >= 88
    ):
        dominance += 1.5

    if (
        components[
            "season_count"
        ] >= 5
        and components[
            "sustained"
        ] >= 84
    ):
        dominance += 1.0

    # --------------------------------------------
    # True superstar profile bonuses
    # --------------------------------------------

    if (
        scoring >= 96
        and creation >= 94
        and efficiency >= 94
    ):
        dominance += 2.5

    elif (
        scoring >= 92
        and creation >= 90
        and efficiency >= 90
    ):
        dominance += 1.25

    if (
        defense_high >= 96
        and rebounding >= 95
    ):
        dominance += 1.5

    return dominance


# ============================================================
# TALENT SCALE
# ============================================================
#
# V2.2 does NOT percentile-map against every bench stint.
#
# First:
#
#   build continuous dominance score
#
# Then:
#
#   percentile-map within a meaningful qualifying population.
#
# Finally:
#
#   apply a more exclusive upper tail.
#
# ============================================================

def talent_scale(
    percentile_value: float,
) -> int:

    p = clamp(
        percentile_value,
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

            if p1 == p0:
                return int(
                    round(r1)
                )

            fraction = (
                (p - p0)
                / (p1 - p0)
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
# QUALIFYING TALENT POPULATION
# ============================================================

def qualifies_for_elite_population(
    era: dict[str, Any],
    components: dict[str, Any],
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
        games >= ELITE_POOL_MIN_GAMES
        and minutes >= ELITE_POOL_MIN_MINUTES
        and components[
            "season_count"
        ] >= 1
    )


# ============================================================
# VERSATILITY
# ============================================================
#
# Versatility is useful for lineup construction.
#
# It is deliberately NOT a major Talent component anymore.
#
# ============================================================

def versatility_score(
    ratings: dict[str, float],
) -> int:

    fields = [
        ratings[
            "scoring"
        ],
        ratings[
            "shooting"
        ],
        ratings[
            "creation"
        ],
        ratings[
            "playmaking"
        ],
        ratings[
            "rebounding"
        ],
        ratings[
            "interior_defense"
        ],
        ratings[
            "perimeter_defense"
        ],
        ratings[
            "off_ball"
        ],
    ]

    strong = sum(
        1
        for value in fields
        if value >= 80
    )

    elite = sum(
        1
        for value in fields
        if value >= 90
    )

    value = (
        45
        + strong * 5
        + elite * 3
    )

    return int(
        round(
            clamp(
                value,
                40,
                99,
            )
        )
    )


# ============================================================
# CALIBRATE
# ============================================================

def calibrate(
    eras: list[
        dict[str, Any]
    ],
    season_index: dict[
        tuple[
            str,
            str,
            str,
        ],
        list[
            dict[str, Any]
        ],
    ],
) -> list[
    dict[str, Any]
]:

    prepared = []

    print(
        "\nCalculating season-level "
        "dominance..."
    )

    for era in eras:

        name = normalize_name(
            str(
                era.get(
                    "name",
                    ""
                )
            )
        )

        team = franchise_key(
            str(
                era.get(
                    "team_abbrev",
                    ""
                )
            )
        )

        decade = str(
            era.get(
                "decade",
                ""
            )
        )

        key = (
            name,
            team,
            decade,
        )

        seasons = list(
            season_index.get(
                key,
                []
            )
        )

        # Restrict to the seasons represented by this era.

        era_seasons = {
            str(value)
            for value
            in era.get(
                "seasons",
                []
            )
        }

        if era_seasons:

            seasons = [
                season
                for season
                in seasons
                if str(
                    season.get(
                        "season"
                    )
                )
                in era_seasons
            ]

        components = (
            era_impact_components(
                era,
                seasons,
            )
        )

        dominance = (
            era_dominance_score(
                era,
                components,
            )
        )

        family = position_family(
            era,
            seasons,
        )

        physical = physical_profile(
            seasons
        )

        prepared.append({
            "era":
                era,

            "seasons":
                seasons,

            "components":
                components,

            "dominance":
                dominance,

            "position_family":
                family,

            "physical":
                physical,
        })

    # ========================================================
    # TALENT POPULATION
    # ========================================================

    elite_population = [
        item[
            "dominance"
        ]
        for item
        in prepared
        if qualifies_for_elite_population(
            item[
                "era"
            ],
            item[
                "components"
            ],
        )
    ]

    if not elite_population:

        raise RuntimeError(
            "No qualifying Talent population."
        )

    population_floor = min(
        elite_population
    )

    print(
        f"Talent calibration population: "
        f"{len(elite_population):,} eras."
    )

    # ========================================================
    # FINAL RECORDS
    # ========================================================

    output = []

    for item in prepared:

        era = item[
            "era"
        ]

        components = item[
            "components"
        ]

        dominance = item[
            "dominance"
        ]

        family = item[
            "position_family"
        ]

        physical = item[
            "physical"
        ]

        ratings = era_ratings(
            era
        )

        tendencies = era_tendencies(
            era
        )

        # --------------------------------------------
        # Talent percentile
        # --------------------------------------------

        percentile_value = (
            percentile_rank(
                dominance,
                elite_population,
            )
        )

        talent = talent_scale(
            percentile_value
        )

        # --------------------------------------------
        # Sample penalty
        #
        # Tiny era samples cannot receive historical
        # superstar Talent solely from extreme rates.
        # --------------------------------------------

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

        era_reliability = (
            reliability_score(
                games,
                minutes,
            )
        )

        if (
            games < ELITE_POOL_MIN_GAMES
            or minutes < ELITE_POOL_MIN_MINUTES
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

        # --------------------------------------------
        # Defense V2.2
        # --------------------------------------------

        perimeter = (
            perimeter_defense_v22(
                ratings[
                    "perimeter_defense"
                ],
                ratings[
                    "interior_defense"
                ],
                family,
            )
        )

        interior = int(
            round(
                ratings[
                    "interior_defense"
                ]
            )
        )

        switch = (
            switch_defense_v22(
                perimeter,
                interior,
                family,
            )
        )

        # --------------------------------------------
        # V2.2 skill record
        # --------------------------------------------

        ratings_v22 = {
            "scoring":
                int(
                    round(
                        ratings[
                            "scoring"
                        ]
                    )
                ),

            "shooting":
                int(
                    round(
                        ratings[
                            "shooting"
                        ]
                    )
                ),

            "creation":
                int(
                    round(
                        ratings[
                            "creation"
                        ]
                    )
                ),

            "playmaking":
                int(
                    round(
                        ratings[
                            "playmaking"
                        ]
                    )
                ),

            "rebounding":
                int(
                    round(
                        ratings[
                            "rebounding"
                        ]
                    )
                ),

            "interior_defense":
                interior,

            "perimeter_defense":
                perimeter,

            "switch_defense":
                switch,

            "off_ball":
                int(
                    round(
                        ratings[
                            "off_ball"
                        ]
                    )
                ),

            "efficiency":
                int(
                    round(
                        ratings[
                            "efficiency"
                        ]
                    )
                ),

            "durability":
                int(
                    round(
                        ratings[
                            "durability"
                        ]
                    )
                ),

            "versatility":
                versatility_score(
                    ratings
                ),
        }

        tendencies_v22 = {
            key:
                int(
                    round(value)
                )
            for key, value
            in tendencies.items()
        }

        record = dict(
            era
        )

        record[
            "talent_v2_2"
        ] = talent

        record[
            "ratings_v2_2"
        ] = ratings_v22

        record[
            "tendencies_v2_2"
        ] = tendencies_v22

        record[
            "position_family_v2_2"
        ] = family

        record[
            "physical_profile_v2_2"
        ] = physical

        record[
            "calibration_v2_2"
        ] = {
            "dominance_score":
                round(
                    dominance,
                    4,
                ),

            "talent_percentile":
                round(
                    percentile_value,
                    6,
                ),

            "era_reliability":
                round(
                    era_reliability,
                    4,
                ),

            "peak_impact":
                round(
                    components[
                        "peak"
                    ],
                    4,
                ),

            "top3_impact":
                round(
                    components[
                        "top3_average"
                    ],
                    4,
                ),

            "sustained_impact":
                round(
                    components[
                        "sustained"
                    ],
                    4,
                ),

            "impact_season_count":
                components[
                    "season_count"
                ],

            "peak_season_v2_2":
                components[
                    "peak_season"
                ],

            "elite_population_floor":
                round(
                    population_floor,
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

    for player_name in AUDIT_NAMES:

        target = normalize_name(
            player_name
        )

        matches = []

        for era in eras:

            if normalize_name(
                str(
                    era.get(
                        "name",
                        ""
                    )
                )
            ) != target:

                continue

            ratings = (
                era[
                    "ratings_v2_2"
                ]
            )

            calibration = (
                era[
                    "calibration_v2_2"
                ]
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
                        "talent_v2_2"
                    ],

                "dominance":
                    calibration[
                        "dominance_score"
                    ],

                "peak":
                    calibration[
                        "peak_impact"
                    ],

                "top3":
                    calibration[
                        "top3_impact"
                    ],

                "sustained":
                    calibration[
                        "sustained_impact"
                    ],

                "peak_season":
                    calibration[
                        "peak_season_v2_2"
                    ],

                "position_family":
                    era[
                        "position_family_v2_2"
                    ],

                "scoring":
                    ratings[
                        "scoring"
                    ],

                "shooting":
                    ratings[
                        "shooting"
                    ],

                "creation":
                    ratings[
                        "creation"
                    ],

                "playmaking":
                    ratings[
                        "playmaking"
                    ],

                "rebounding":
                    ratings[
                        "rebounding"
                    ],

                "interior_defense":
                    ratings[
                        "interior_defense"
                    ],

                "perimeter_defense":
                    ratings[
                        "perimeter_defense"
                    ],

                "switch_defense":
                    ratings[
                        "switch_defense"
                    ],

                "efficiency":
                    ratings[
                        "efficiency"
                    ],

                "versatility":
                    ratings[
                        "versatility"
                    ],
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
            player_name
        ] = matches

    return output


# ============================================================
# SANITY CHECKS
# ============================================================

def best_talent(
    audit: dict[
        str,
        list[
            dict[str, Any]
        ],
    ],
    name: str,
) -> int | None:

    records = audit.get(
        name,
        []
    )

    if not records:
        return None

    return max(
        record[
            "talent"
        ]
        for record
        in records
    )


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

    jordan = best_talent(
        audit,
        "Michael Jordan",
    )

    lebron = best_talent(
        audit,
        "LeBron James",
    )

    kareem = best_talent(
        audit,
        "Kareem Abdul-Jabbar",
    )

    magic = best_talent(
        audit,
        "Magic Johnson",
    )

    bird = best_talent(
        audit,
        "Larry Bird",
    )

    sabonis = best_talent(
        audit,
        "Arvydas Sabonis",
    )

    # --------------------------------------------
    # GOAT tier should actually reach the top.
    # --------------------------------------------

    goat_values = [
        value
        for value in [
            jordan,
            lebron,
            kareem,
        ]
        if value is not None
    ]

    checks.append({
        "name":
            "GOAT tier reaches 98+",

        "pass":
            (
                bool(goat_values)
                and max(
                    goat_values
                ) >= 98
            ),

        "values":
            {
                "Jordan":
                    jordan,

                "LeBron":
                    lebron,

                "Kareem":
                    kareem,
            },
    })

    # --------------------------------------------
    # Magic/Bird should remain elite.
    # --------------------------------------------

    checks.append({
        "name":
            "Magic/Bird remain all-time elite",

        "pass":
            (
                magic is not None
                and bird is not None
                and magic >= 95
                and bird >= 95
            ),

        "values":
            {
                "Magic":
                    magic,

                "Bird":
                    bird,
            },
    })

    # --------------------------------------------
    # THE SABONIS TEST
    #
    # This is intentionally explicit.
    #
    # It does NOT hardcode Sabonis's rating.
    #
    # It verifies the model actually separates him from the
    # inner-circle all-time peak tier.
    # --------------------------------------------

    goat_reference = (
        max(
            goat_values
        )
        if goat_values
        else None
    )

    sabonis_pass = (
        sabonis is not None
        and goat_reference is not None
        and sabonis <= 94
        and (
            goat_reference
            - sabonis
        ) >= 4
    )

    checks.append({
        "name":
            "Sabonis separation test",

        "pass":
            sabonis_pass,

        "values":
            {
                "Sabonis":
                    sabonis,

                "GOAT_reference":
                    goat_reference,

                "required":
                    "Sabonis <= 94 and at least 4 points below GOAT reference",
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
        " HOOPTHEORY RATING ENGINE V2.2\n"
        "========================================"
    )

    eras = load_json(
        ERA_FILE
    )

    seasons = load_json(
        PROFILED_SEASONS_FILE
    )

    print(
        f"\nInput eras: "
        f"{len(eras):,}"
    )

    print(
        f"Profiled player-seasons: "
        f"{len(seasons):,}"
    )

    season_index = (
        build_season_index(
            seasons
        )
    )

    calibrated = calibrate(
        eras,
        season_index,
    )

    talents = [
        era[
            "talent_v2_2"
        ]
        for era
        in calibrated
    ]

    audit = build_audit(
        calibrated
    )

    checks = sanity_checks(
        audit
    )

    top = sorted(
        calibrated,
        key=lambda era: (
            era[
                "talent_v2_2"
            ],
            era[
                "calibration_v2_2"
            ][
                "dominance_score"
            ],
        ),
        reverse=True,
    )

    count_99 = sum(
        1
        for value in talents
        if value == 99
    )

    count_98 = sum(
        1
        for value in talents
        if value == 98
    )

    count_97 = sum(
        1
        for value in talents
        if value == 97
    )

    failed_checks = [
        check
        for check in checks
        if not check[
            "pass"
        ]
    ]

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
                failed_checks
            ),

        "star_audit":
            audit,

        "notes": [
            (
                "Talent V2.2 emphasizes peak and sustained "
                "season-level dominance."
            ),
            (
                "Versatility is no longer a major Talent "
                "component."
            ),
            (
                "Position does not determine Talent."
            ),
            (
                "Position family is used only for defensive "
                "interpretation."
            ),
            (
                "Modern season participation comes from actual "
                "HoopTheory player-season records."
            ),
            (
                "No player-name-specific Talent adjustments "
                "are used."
            ),
            (
                "Sanity checks are diagnostic only. Failed "
                "checks do not silently modify ratings."
            ),
            (
                "No existing HoopTheory database is overwritten."
            ),
        ],
    }

    print(
        "\nWriting V2.2 candidate..."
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
        " V2.2 CALIBRATION COMPLETE\n"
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

        calibration = (
            era[
                "calibration_v2_2"
            ]
        )

        print(
            f"{index:>2}. "
            f"{era['name']:<24} "
            f"{era['team_abbrev']:<4} "
            f"{era['decade']:<6} "
            f"T {era['talent_v2_2']:>2} | "
            f"DOM "
            f"{calibration['dominance_score']:.1f} | "
            f"PEAK "
            f"{calibration['peak_impact']:.1f} | "
            f"{calibration['peak_season_v2_2']}"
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
                f"PEAK {row['peak']:.1f} "
                f"({row['peak_season']}) | "
                f"TOP3 {row['top3']:.1f} | "
                f"SUS {row['sustained']:.1f} | "
                f"POS {row['position_family']} | "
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

    if failed_checks:

        print(
            " V2.2 STATUS: DO NOT PROMOTE"
        )

        print(
            "========================================"
        )

        print(
            f"\nFailed sanity checks: "
            f"{len(failed_checks)}"
        )

        print(
            "\nThis is intentional. "
            "The script does not manipulate ratings "
            "to force the checks to pass."
        )

    else:

        print(
            " V2.2 STATUS: SANITY CHECKS PASSED"
        )

        print(
            "========================================"
        )

        print(
            "\nThis does NOT automatically promote "
            "V2.2. We still review the rankings."
        )

    print(
        "\nV2.2 candidate:"
    )

    print(
        OUTPUT_FILE
    )

    print(
        "\nExisting databases remain unchanged."
    )


if __name__ == "__main__":
    main()