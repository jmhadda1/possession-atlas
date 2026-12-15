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
# HOOPTHEORY ALL-TIME RATING CALIBRATION V2
# ============================================================
#
# INPUT:
#
#   data/generated/player-eras.json
#
# OUTPUT:
#
#   data/generated/player-eras-v2.json
#   data/generated/rating-calibration-v2-meta.json
#
# IMPORTANT:
#
#   - Does NOT overwrite the live database.
#   - Preserves original V1 ratings.
#   - Adds ratings_v2.
#   - Adds talent.
#   - Applies sample-size reliability regression.
#   - Recalibrates category scales.
#   - Separates "talent" from lineup-specific skills.
#   - Makes historical spacing more conservative.
#
# ============================================================


ROOT = Path(__file__).resolve().parents[2]

INPUT_FILE = (
    ROOT
    / "data"
    / "generated"
    / "player-eras.json"
)

OUTPUT_FILE = (
    ROOT
    / "data"
    / "generated"
    / "player-eras-v2.json"
)

META_FILE = (
    ROOT
    / "data"
    / "generated"
    / "rating-calibration-v2-meta.json"
)

VERSION = "HOOPTHEORY_RATINGS_V2"


# ============================================================
# CONFIGURATION
# ============================================================

RATING_FIELDS = [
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

TENDENCY_FIELDS = [
    "spacing",
    "ball_dominance",
    "rim_pressure",
    "usage",
]


# ============================================================
# HELPERS
# ============================================================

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


def normalize_name(
    name: str,
) -> str:
    value = (
        unicodedata
        .normalize(
            "NFKD",
            name,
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
    ordered = sorted(values)

    if not ordered:
        return 0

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


def weighted_average(
    values: list[
        tuple[
            float | int | None,
            float,
        ]
    ],
) -> float:
    usable = [
        (
            float(value),
            float(weight),
        )
        for value, weight in values
        if (
            value is not None
            and weight > 0
        )
    ]

    if not usable:
        return 50.0

    denominator = sum(
        weight
        for _, weight in usable
    )

    return (
        sum(
            value * weight
            for value, weight in usable
        )
        / denominator
    )


# ============================================================
# SAMPLE RELIABILITY
# ============================================================
#
# We trust large franchise/decade samples much more than
# tiny stints.
#
# This prevents:
#
#   12 minutes of absurd per-36 production
#       ->
#   99 rating
#
# ============================================================

def reliability(
    minutes: float,
    games: float,
) -> float:

    # Minutes are the primary signal.
    #
    # 300 minutes  -> ~0.35
    # 800          -> ~0.57
    # 1500         -> ~0.71
    # 3000         -> ~0.83
    # 6000         -> ~0.91

    minute_reliability = (
        minutes
        / (
            minutes
            + 550
        )
        if minutes > 0
        else 0
    )

    # Games provide a second stability signal.

    game_reliability = (
        games
        / (
            games
            + 12
        )
        if games > 0
        else 0
    )

    combined = (
        minute_reliability
        * 0.75
        +
        game_reliability
        * 0.25
    )

    return clamp(
        combined,
        0.15,
        0.98,
    )


def regress_to_mean(
    rating: float,
    reliability_score: float,
    mean: float = 55.0,
) -> float:

    return (
        mean
        +
        (
            rating
            - mean
        )
        * reliability_score
    )


# ============================================================
# CATEGORY SCALE
# ============================================================
#
# V1 categories are already percentile-derived, but:
#
#   - tiny samples distort extremes
#   - categories are inconsistently distributed
#
# V2 first applies reliability regression and then maps the
# resulting percentile into an intuitive sports-game scale.
#
# ============================================================

def category_scale(
    percentile_value: float,
) -> int:

    p = clamp(
        percentile_value,
        0,
        1,
    )

    anchors = [
        (0.00, 35),
        (0.10, 45),
        (0.25, 55),
        (0.50, 67),
        (0.75, 78),
        (0.90, 86),
        (0.95, 90),
        (0.975, 93),
        (0.99, 96),
        (0.995, 97),
        (0.999, 99),
        (1.00, 99),
    ]

    for index in range(
        1,
        len(anchors),
    ):

        p0, r0 = anchors[
            index - 1
        ]

        p1, r1 = anchors[
            index
        ]

        if p <= p1:

            if p1 == p0:
                return int(
                    round(r1)
                )

            fraction = (
                (p - p0)
                / (p1 - p0)
            )

            rating = (
                r0
                +
                (
                    r1 - r0
                )
                * fraction
            )

            return int(
                round(rating)
            )

    return 99


# ============================================================
# TALENT SCALE
# ============================================================
#
# Talent is NOT average skill.
#
# It measures elite basketball value / dominance.
#
# A player may therefore be:
#
#   Talent 99
#   Rebounding 65
#
# or:
#
#   Talent 98
#   Spacing 55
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
        (0.00, 45),
        (0.10, 55),
        (0.25, 63),
        (0.50, 72),
        (0.75, 81),
        (0.90, 88),
        (0.95, 92),
        (0.975, 95),
        (0.99, 97),
        (0.995, 98),
        (0.999, 99),
        (1.00, 99),
    ]

    for index in range(
        1,
        len(anchors),
    ):

        p0, r0 = anchors[
            index - 1
        ]

        p1, r1 = anchors[
            index
        ]

        if p <= p1:

            fraction = (
                (p - p0)
                / (p1 - p0)
                if p1 != p0
                else 1
            )

            rating = (
                r0
                +
                (
                    r1 - r0
                )
                * fraction
            )

            return int(
                round(rating)
            )

    return 99


# ============================================================
# TALENT INDEX
# ============================================================
#
# Key idea:
#
# Elite players do not need to be elite at everything.
#
# Talent rewards:
#
#   1. best basketball dimensions
#   2. scoring / creation / efficiency
#   3. two-way impact
#   4. sustained production
#
# Weak categories matter somewhat, but do not destroy an
# all-time superstar's talent rating.
#
# ============================================================

def talent_index(
    ratings: dict[str, float],
    tendencies: dict[str, float],
) -> float:

    scoring = ratings[
        "scoring"
    ]

    creation = ratings[
        "creation"
    ]

    playmaking = ratings[
        "playmaking"
    ]

    shooting = ratings[
        "shooting"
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

    efficiency = ratings[
        "efficiency"
    ]

    off_ball = ratings[
        "off_ball"
    ]

    durability = ratings[
        "durability"
    ]

    dimensions = sorted(
        [
            scoring,
            creation,
            playmaking,
            shooting,
            rebounding,
            interior,
            perimeter,
            efficiency,
            off_ball,
        ],
        reverse=True,
    )

    # Best skills matter more than weakest skills.

    elite_dimension_score = (
        dimensions[0] * 0.26
        + dimensions[1] * 0.22
        + dimensions[2] * 0.18
        + dimensions[3] * 0.12
        + dimensions[4] * 0.08
    )

    # Core superstar offensive value.

    offensive_engine = (
        scoring * 0.30
        + creation * 0.25
        + efficiency * 0.25
        + playmaking * 0.12
        + shooting * 0.08
    )

    # Best defensive contribution rather than simply averaging
    # perimeter + interior.

    primary_defense = max(
        interior,
        perimeter,
    )

    secondary_defense = min(
        interior,
        perimeter,
    )

    defense_value = (
        primary_defense * 0.75
        + secondary_defense * 0.25
    )

    # Overall basketball impact index.

    index = (
        elite_dimension_score * 0.38
        + offensive_engine * 0.34
        + defense_value * 0.10
        + rebounding * 0.06
        + off_ball * 0.04
        + durability * 0.08
    )

    # Truly dominant two-way players get a modest bonus.

    if (
        scoring >= 88
        and creation >= 82
        and primary_defense >= 82
    ):
        index += 2.0

    # Elite offensive engines get recognition.

    if (
        scoring >= 92
        and creation >= 90
        and efficiency >= 90
    ):
        index += 2.0

    # Historic defensive anchors should not be crushed simply
    # because their offensive profile is limited.

    if (
        interior >= 95
        and rebounding >= 95
    ):
        index += 2.0

    return index


# ============================================================
# SPACING V2
# ============================================================
#
# V1 gave some pre-3PT players unrealistic modern spacing.
#
# V2:
#
#   - preserves era-relative shooting skill
#   - but caps translation into modern floor-spacing value
#     when there is no meaningful three-point-era evidence
#
# ============================================================

def spacing_v2(
    era: dict[str, Any],
    shooting_v2: int,
    original_spacing: float,
) -> int:

    decade = str(
        era.get(
            "decade",
            ""
        )
    )

    stats = era.get(
        "stats",
        {}
    )

    ts_pct = safe_float(
        stats.get(
            "ts_pct"
        )
    )

    # 1950s / 1960s:
    # no three-point environment.

    if decade in {
        "1950s",
        "1960s",
    }:

        translated = (
            shooting_v2 * 0.58
            + 42 * 0.42
        )

        return int(
            round(
                clamp(
                    translated,
                    35,
                    82,
                )
            )
        )

    # 1970s:
    # mostly pre-three-point NBA.

    if decade == "1970s":

        translated = (
            shooting_v2 * 0.68
            + 48 * 0.32
        )

        return int(
            round(
                clamp(
                    translated,
                    38,
                    86,
                )
            )
        )

    # Modern eras can use the existing spacing signal,
    # recalibrated alongside shooting.

    translated = (
        shooting_v2 * 0.55
        + original_spacing * 0.45
    )

    if (
        ts_pct is not None
        and ts_pct >= 0.60
    ):
        translated += 2

    return int(
        round(
            clamp(
                translated,
                30,
                99,
            )
        )
    )


# ============================================================
# LOAD
# ============================================================

def load_database() -> list[
    dict[str, Any]
]:

    with INPUT_FILE.open(
        "r",
        encoding="utf-8",
    ) as handle:

        data = json.load(
            handle
        )

    if not isinstance(
        data,
        list,
    ):
        raise RuntimeError(
            "player-eras.json must contain an array."
        )

    return data


# ============================================================
# BUILD REGRESSED CATEGORY VALUES
# ============================================================

def build_regressed_values(
    eras: list[
        dict[str, Any]
    ],
) -> dict[
    str,
    list[float],
]:

    populations: dict[
        str,
        list[float],
    ] = defaultdict(list)

    for era in eras:

        minutes = (
            safe_float(
                era.get(
                    "minutes"
                )
            )
            or 0
        )

        games = (
            safe_float(
                era.get(
                    "games"
                )
            )
            or 0
        )

        rel = reliability(
            minutes,
            games,
        )

        original = era[
            "ratings"
        ]

        for field in RATING_FIELDS:

            value = safe_float(
                original.get(
                    field
                )
            )

            if value is None:
                continue

            regressed = (
                regress_to_mean(
                    value,
                    rel,
                )
            )

            populations[
                field
            ].append(
                regressed
            )

    return populations


# ============================================================
# CALIBRATE
# ============================================================

def calibrate(
    eras: list[
        dict[str, Any]
    ],
) -> list[
    dict[str, Any]
]:

    print(
        "\nBuilding category populations..."
    )

    populations = (
        build_regressed_values(
            eras
        )
    )

    print(
        "Calibrating player eras..."
    )

    calibrated = []

    # First pass:
    # produce V2 skill ratings.

    for era in eras:

        output = dict(
            era
        )

        minutes = (
            safe_float(
                era.get(
                    "minutes"
                )
            )
            or 0
        )

        games = (
            safe_float(
                era.get(
                    "games"
                )
            )
            or 0
        )

        rel = reliability(
            minutes,
            games,
        )

        original = era[
            "ratings"
        ]

        ratings_v2 = {}

        regressed_debug = {}

        for field in RATING_FIELDS:

            original_value = (
                safe_float(
                    original.get(
                        field
                    )
                )
                or 55
            )

            regressed = (
                regress_to_mean(
                    original_value,
                    rel,
                )
            )

            regressed_debug[
                field
            ] = round(
                regressed,
                3,
            )

            pct = percentile_rank(
                regressed,
                populations[
                    field
                ],
            )

            ratings_v2[
                field
            ] = category_scale(
                pct
            )

        # ====================================================
        # TENDENCIES
        # ====================================================

        old_tendencies = (
            era.get(
                "tendencies",
                {}
            )
        )

        original_spacing = (
            safe_float(
                old_tendencies.get(
                    "spacing"
                )
            )
            or 55
        )

        new_spacing = spacing_v2(
            era,
            ratings_v2[
                "shooting"
            ],
            original_spacing,
        )

        tendencies_v2 = {
            "spacing":
                new_spacing,

            "ball_dominance":
                int(
                    round(
                        clamp(
                            (
                                safe_float(
                                    old_tendencies.get(
                                        "ball_dominance"
                                    )
                                )
                                or 55
                            ),
                            25,
                            99,
                        )
                    )
                ),

            "rim_pressure":
                int(
                    round(
                        clamp(
                            (
                                safe_float(
                                    old_tendencies.get(
                                        "rim_pressure"
                                    )
                                )
                                or 55
                            ),
                            25,
                            99,
                        )
                    )
                ),

            "usage":
                int(
                    round(
                        clamp(
                            (
                                safe_float(
                                    old_tendencies.get(
                                        "usage"
                                    )
                                )
                                or 55
                            ),
                            25,
                            99,
                        )
                    )
                ),
        }

        output[
            "ratings_v2"
        ] = ratings_v2

        output[
            "tendencies_v2"
        ] = tendencies_v2

        output[
            "calibration_v2"
        ] = {
            "reliability":
                round(
                    rel,
                    4,
                ),

            "regressed_v1":
                regressed_debug,
        }

        calibrated.append(
            output
        )

    # ========================================================
    # SECOND PASS:
    # build Talent Index population.
    # ========================================================

    talent_indexes = []

    for era in calibrated:

        index = talent_index(
            era[
                "ratings_v2"
            ],
            era[
                "tendencies_v2"
            ],
        )

        era[
            "calibration_v2"
        ][
            "talent_index"
        ] = round(
            index,
            4,
        )

        talent_indexes.append(
            index
        )

    # ========================================================
    # THIRD PASS:
    # map Talent Index -> intuitive 45-99 rating.
    # ========================================================

    for era in calibrated:

        index = (
            era[
                "calibration_v2"
            ][
                "talent_index"
            ]
        )

        pct = percentile_rank(
            index,
            talent_indexes,
        )

        talent = talent_scale(
            pct
        )

        era[
            "talent"
        ] = talent

        era[
            "calibration_v2"
        ][
            "talent_percentile"
        ] = round(
            pct,
            6,
        )

    return calibrated


# ============================================================
# AUDIT
# ============================================================

AUDIT_NAMES = [
    "Michael Jordan",
    "LeBron James",
    "Magic Johnson",
    "Larry Bird",
    "Stephen Curry",
    "Kevin Durant",
    "Kobe Bryant",
    "Shaquille O'Neal",
    "Kareem Abdul-Jabbar",
    "Wilt Chamberlain",
    "Bill Russell",
    "Hakeem Olajuwon",
    "Tim Duncan",
    "Kevin Garnett",
    "Nikola Jokic",
    "Giannis Antetokounmpo",
    "David Robinson",
    "Charles Barkley",
    "Oscar Robertson",
]


def audit(
    eras: list[
        dict[str, Any]
    ],
) -> dict[
    str,
    list[
        dict[str, Any]
    ],
]:

    result = {}

    for name in AUDIT_NAMES:

        target = normalize_name(
            name
        )

        matches = [
            {
                "team":
                    era[
                        "team_abbrev"
                    ],

                "decade":
                    era[
                        "decade"
                    ],

                "games":
                    era[
                        "games"
                    ],

                "talent":
                    era[
                        "talent"
                    ],

                "old_overall":
                    era[
                        "ratings"
                    ][
                        "overall"
                    ],

                "scoring":
                    era[
                        "ratings_v2"
                    ][
                        "scoring"
                    ],

                "shooting":
                    era[
                        "ratings_v2"
                    ][
                        "shooting"
                    ],

                "creation":
                    era[
                        "ratings_v2"
                    ][
                        "creation"
                    ],

                "playmaking":
                    era[
                        "ratings_v2"
                    ][
                        "playmaking"
                    ],

                "rebounding":
                    era[
                        "ratings_v2"
                    ][
                        "rebounding"
                    ],

                "interior_defense":
                    era[
                        "ratings_v2"
                    ][
                        "interior_defense"
                    ],

                "perimeter_defense":
                    era[
                        "ratings_v2"
                    ][
                        "perimeter_defense"
                    ],

                "off_ball":
                    era[
                        "ratings_v2"
                    ][
                        "off_ball"
                    ],

                "efficiency":
                    era[
                        "ratings_v2"
                    ][
                        "efficiency"
                    ],

                "spacing":
                    era[
                        "tendencies_v2"
                    ][
                        "spacing"
                    ],

                "reliability":
                    era[
                        "calibration_v2"
                    ][
                        "reliability"
                    ],
            }

            for era in eras

            if normalize_name(
                era[
                    "name"
                ]
            ) == target
        ]

        result[
            name
        ] = matches

    return result


# ============================================================
# WRITE
# ============================================================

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
# MAIN
# ============================================================

def main() -> None:

    print(
        "\n"
        "========================================\n"
        " HOOPTHEORY RATING CALIBRATION V2\n"
        "========================================"
    )

    eras = load_database()

    print(
        f"\nLoaded "
        f"{len(eras):,} "
        "player-era records."
    )

    calibrated = calibrate(
        eras
    )

    talents = [
        era[
            "talent"
        ]
        for era in calibrated
    ]

    print(
        "\nTalent distribution:"
    )

    for pct in [
        0.25,
        0.50,
        0.75,
        0.90,
        0.95,
        0.975,
        0.99,
        0.995,
        0.999,
    ]:

        print(
            f"  P{pct * 100:g}: "
            f"{percentile(talents, pct):.1f}"
        )

    print(
        f"  Max: "
        f"{max(talents)}"
    )

    star_audit = audit(
        calibrated
    )

    top_talent = sorted(
        calibrated,
        key=lambda era: (
            era[
                "talent"
            ],
            era[
                "calibration_v2"
            ][
                "talent_index"
            ],
        ),
        reverse=True,
    )[:50]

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

            "max":
                max(
                    talents
                ),
        },

        "top_50_talent": [
            {
                "name":
                    era[
                        "name"
                    ],

                "team":
                    era[
                        "team_abbrev"
                    ],

                "decade":
                    era[
                        "decade"
                    ],

                "talent":
                    era[
                        "talent"
                    ],

                "talent_index":
                    era[
                        "calibration_v2"
                    ][
                        "talent_index"
                    ],

                "old_overall":
                    era[
                        "ratings"
                    ][
                        "overall"
                    ],
            }

            for era
            in top_talent
        ],

        "star_audit":
            star_audit,

        "notes": [
            (
                "V2 preserves V1 ratings for comparison."
            ),
            (
                "Talent is separate from individual skill ratings."
            ),
            (
                "Small samples are regressed toward league average."
            ),
            (
                "Skill categories are percentile-calibrated after reliability regression."
            ),
            (
                "Pre-three-point spacing is translated conservatively."
            ),
            (
                "This file is not yet used by the live 82-0 engine."
            ),
        ],
    }

    print(
        "\nWriting V2 database..."
    )

    write_json(
        OUTPUT_FILE,
        calibrated,
    )

    write_json(
        META_FILE,
        metadata,
    )

    print(
        "\n"
        "========================================\n"
        " V2 CALIBRATION COMPLETE\n"
        "========================================"
    )

    print(
        "\nTOP 30 TALENT"
    )

    for index, era in enumerate(
        top_talent[:30],
        start=1,
    ):

        print(
            f"{index:>2}. "
            f"{era['name']:<24} "
            f"{era['team_abbrev']:<4} "
            f"{era['decade']:<6} "
            f"Talent {era['talent']:>2} | "
            f"V1 {era['ratings']['overall']:>2}"
        )

    print(
        "\nSTAR AUDIT"
    )

    for name in AUDIT_NAMES:

        print(
            f"\n{name}"
        )

        for row in star_audit[
            name
        ]:

            print(
                "  "
                f"{row['team']} "
                f"{row['decade']} | "
                f"Talent {row['talent']} | "
                f"V1 {row['old_overall']} | "
                f"SC {row['scoring']} | "
                f"SH {row['shooting']} | "
                f"CR {row['creation']} | "
                f"PM {row['playmaking']} | "
                f"REB {row['rebounding']} | "
                f"ID {row['interior_defense']} | "
                f"PD {row['perimeter_defense']} | "
                f"OB {row['off_ball']} | "
                f"EFF {row['efficiency']} | "
                f"SPACE {row['spacing']}"
            )

    print(
        "\nV2 database:"
    )

    print(
        OUTPUT_FILE
    )

    print(
        "\nLive database remains unchanged:"
    )

    print(
        INPUT_FILE
    )


if __name__ == "__main__":
    main()