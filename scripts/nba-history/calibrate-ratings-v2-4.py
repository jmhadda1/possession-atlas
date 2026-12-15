from __future__ import annotations

import json
import math
import unicodedata
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


# ============================================================
# HOOPTHEORY RATING ENGINE V2.4
# ============================================================
#
# INPUT
#
#   data/generated/player-eras-v2-3.json
#
# OUTPUT
#
#   data/generated/player-eras-v2-4.json
#   data/generated/rating-calibration-v2-4-meta.json
#
# PURPOSE
#
# V2.3 successfully fixed:
#
#   - Sabonis inflation
#   - career aging curves
#   - peak/sustained production
#   - season-relative production
#
# V2.4 keeps all of that.
#
# V2.4 adds multiple legitimate pathways to historical
# greatness:
#
#   OFFENSIVE ENGINE
#   TWO-WAY ENGINE
#   DEFENSIVE / INTERIOR ENGINE
#   ALL-AROUND ENGINE
#
# This prevents every player from being evaluated as if he
# must dominate PPG/USG/TS like an offensive heliocentric star.
#
# It also makes 99 intentionally harder to reach.
#
# IMPORTANT
#
#   - No player-name rating overrides.
#   - Names appear only in diagnostic sanity checks.
#   - Existing databases are never overwritten.
#
# ============================================================


ROOT = Path(__file__).resolve().parents[2]

GENERATED_DIR = (
    ROOT
    / "data"
    / "generated"
)

INPUT_FILE = (
    GENERATED_DIR
    / "player-eras-v2-3.json"
)

OUTPUT_FILE = (
    GENERATED_DIR
    / "player-eras-v2-4.json"
)

META_FILE = (
    GENERATED_DIR
    / "rating-calibration-v2-4-meta.json"
)

VERSION = "HOOPTHEORY_RATINGS_V2_4"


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
# RATING ACCESS
# ============================================================

def ratings(
    era: dict[str, Any],
) -> dict[str, float]:

    source = (
        era.get(
            "ratings_v2_3"
        )
        or era.get(
            "ratings_v2_2"
        )
        or {}
    )

    output = {}

    for field in [
        "scoring",
        "shooting",
        "creation",
        "playmaking",
        "rebounding",
        "interior_defense",
        "perimeter_defense",
        "switch_defense",
        "off_ball",
        "efficiency",
        "durability",
        "versatility",
    ]:

        output[field] = (
            safe_float(
                source.get(field)
            )
            or 50.0
        )

    return output


def v23(
    era: dict[str, Any],
    field: str,
    default: float = 50.0,
) -> float:

    return (
        safe_float(
            era.get(
                "calibration_v2_3",
                {}
            ).get(field)
        )
        or default
    )


# ============================================================
# GREATNESS PATHWAYS
# ============================================================
#
# The pathways are intentionally independent.
#
# A player does NOT need to be elite through every pathway.
#
# ============================================================

def offensive_engine(
    r: dict[str, float],
    era: dict[str, Any],
) -> float:

    production_peak = v23(
        era,
        "production_peak",
    )

    production_top3 = v23(
        era,
        "production_top3",
    )

    scoring = r[
        "scoring"
    ]

    creation = r[
        "creation"
    ]

    playmaking = r[
        "playmaking"
    ]

    efficiency = r[
        "efficiency"
    ]

    shooting = r[
        "shooting"
    ]

    value = (
        production_peak * 0.25
        + production_top3 * 0.15
        + scoring * 0.18
        + creation * 0.17
        + efficiency * 0.13
        + playmaking * 0.08
        + shooting * 0.04
    )

    # Historic offensive engine.

    if (
        scoring >= 98
        and creation >= 97
        and efficiency >= 97
    ):
        value += 2.0

    # Historic playmaking engine.

    if (
        creation >= 97
        and playmaking >= 97
        and efficiency >= 94
    ):
        value += 1.5

    return value


def defensive_engine(
    r: dict[str, float],
    era: dict[str, Any],
) -> float:

    interior = r[
        "interior_defense"
    ]

    perimeter = r[
        "perimeter_defense"
    ]

    switch = r[
        "switch_defense"
    ]

    rebounding = r[
        "rebounding"
    ]

    durability = r[
        "durability"
    ]

    production_sustained = v23(
        era,
        "production_sustained",
    )

    best_defense = max(
        interior,
        perimeter,
    )

    second_defense = sorted(
        [
            interior,
            perimeter,
            switch,
        ],
        reverse=True,
    )[1]

    value = (
        best_defense * 0.32
        + second_defense * 0.18
        + rebounding * 0.24
        + durability * 0.10
        + production_sustained * 0.16
    )

    # Historic interior anchor.

    if (
        interior >= 98
        and rebounding >= 98
    ):
        value += 4.0

    elif (
        interior >= 95
        and rebounding >= 95
    ):
        value += 2.0

    # Defensive versatility.

    if (
        perimeter >= 90
        and interior >= 90
    ):
        value += 1.5

    return value


def two_way_engine(
    r: dict[str, float],
    era: dict[str, Any],
    offense: float,
    defense: float,
) -> float:

    scoring = r[
        "scoring"
    ]

    efficiency = r[
        "efficiency"
    ]

    value = (
        offense * 0.57
        + defense * 0.43
    )

    if (
        scoring >= 92
        and efficiency >= 92
        and max(
            r[
                "interior_defense"
            ],
            r[
                "perimeter_defense"
            ],
        ) >= 92
    ):
        value += 2.0

    return value


def all_around_engine(
    r: dict[str, float],
    era: dict[str, Any],
) -> float:

    # This is intentionally NOT just an average of everything.

    primary = sorted(
        [
            r[
                "scoring"
            ],
            r[
                "creation"
            ],
            r[
                "playmaking"
            ],
            r[
                "rebounding"
            ],
            max(
                r[
                    "interior_defense"
                ],
                r[
                    "perimeter_defense"
                ],
            ),
            r[
                "efficiency"
            ],
        ],
        reverse=True,
    )

    top4 = (
        primary[0] * 0.32
        + primary[1] * 0.28
        + primary[2] * 0.23
        + primary[3] * 0.17
    )

    production_top3 = v23(
        era,
        "production_top3",
    )

    return (
        top4 * 0.72
        + production_top3 * 0.28
    )


# ============================================================
# V2.4 DOMINANCE
# ============================================================
#
# Key idea:
#
# We reward the strongest legitimate pathway, while still
# requiring support from the player's overall V2.3 dominance.
#
# This prevents:
#
#   elite offense alone -> automatic 99
#
# while allowing:
#
#   Russell-style defensive greatness
#
# to be recognized.
#
# ============================================================

def dominance_v24(
    era: dict[str, Any],
) -> dict[str, float]:

    r = ratings(
        era
    )

    offense = offensive_engine(
        r,
        era,
    )

    defense = defensive_engine(
        r,
        era,
    )

    two_way = two_way_engine(
        r,
        era,
        offense,
        defense,
    )

    all_around = all_around_engine(
        r,
        era,
    )

    pathways = sorted(
        [
            offense,
            defense,
            two_way,
            all_around,
        ],
        reverse=True,
    )

    best = pathways[0]
    second = pathways[1]

    prior = v23(
        era,
        "dominance_score",
    )

    peak = v23(
        era,
        "production_peak",
    )

    top3 = v23(
        era,
        "production_top3",
    )

    sustained = v23(
        era,
        "production_sustained",
    )

    # --------------------------------------------
    # Base
    #
    # Strongest pathway matters most.
    #
    # But one pathway cannot completely overwhelm everything.
    # --------------------------------------------

    value = (
        best * 0.42
        + second * 0.18
        + prior * 0.20
        + peak * 0.08
        + top3 * 0.07
        + sustained * 0.05
    )

    # --------------------------------------------
    # Cross-pathway greatness
    # --------------------------------------------

    elite_pathways = sum(
        1
        for score in [
            offense,
            defense,
            two_way,
            all_around,
        ]
        if score >= 94
    )

    if elite_pathways >= 3:
        value += 2.0

    elif elite_pathways >= 2:
        value += 1.0

    # --------------------------------------------
    # Sustained historic peak
    # --------------------------------------------

    if (
        peak >= 92
        and top3 >= 90
        and sustained >= 87
    ):
        value += 1.5

    return {
        "dominance":
            value,

        "offense":
            offense,

        "defense":
            defense,

        "two_way":
            two_way,

        "all_around":
            all_around,

        "best_pathway":
            best,

        "second_pathway":
            second,
    }


# ============================================================
# TALENT SCALE
# ============================================================
#
# V2.4 makes 99 rarer.
#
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
        (0.00000, 50),
        (0.10000, 58),
        (0.25000, 66),
        (0.50000, 75),
        (0.70000, 82),
        (0.85000, 87),
        (0.92000, 90),
        (0.96000, 93),
        (0.98000, 95),
        (0.99000, 96),
        (0.99500, 97),
        (0.99800, 98),

        # 99 is intentionally extreme.
        (0.99970, 98),
        (0.99985, 99),
        (1.00000, 99),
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
# CALIBRATION
# ============================================================

def calibrate(
    eras: list[
        dict[str, Any]
    ],
) -> list[
    dict[str, Any]
]:

    prepared = []

    for era in eras:

        pathway = dominance_v24(
            era
        )

        prepared.append({
            "era":
                era,

            "pathway":
                pathway,
        })

    # Use substantial era records for upper-end calibration.

    population = []

    for item in prepared:

        era = item[
            "era"
        ]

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

        if (
            games >= 80
            and minutes >= 1800
        ):

            population.append(
                item[
                    "pathway"
                ][
                    "dominance"
                ]
            )

    if not population:

        raise RuntimeError(
            "No V2.4 calibration population."
        )

    print(
        f"\nTalent calibration population: "
        f"{len(population):,}"
    )

    output = []

    for item in prepared:

        era = item[
            "era"
        ]

        pathway = item[
            "pathway"
        ]

        dominance = pathway[
            "dominance"
        ]

        p = percentile_rank(
            dominance,
            population,
        )

        talent = talent_scale(
            p
        )

        # Preserve V2.3 small-sample behavior.
        #
        # If V2.3 already rated an era below the percentile
        # result because of sample size, V2.4 cannot magically
        # turn it into a superstar.

        previous_talent = (
            safe_float(
                era.get(
                    "talent_v2_3"
                )
            )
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

        if (
            previous_talent is not None
            and (
                games < 80
                or minutes < 1800
            )
        ):

            talent = min(
                talent,
                int(
                    round(
                        previous_talent
                    )
                ),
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
            "talent_v2_4"
        ] = talent

        record[
            "ratings_v2_4"
        ] = dict(
            era.get(
                "ratings_v2_3",
                {}
            )
        )

        record[
            "tendencies_v2_4"
        ] = dict(
            era.get(
                "tendencies_v2_3",
                {}
            )
        )

        record[
            "calibration_v2_4"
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

            "offensive_pathway":
                round(
                    pathway[
                        "offense"
                    ],
                    4,
                ),

            "defensive_pathway":
                round(
                    pathway[
                        "defense"
                    ],
                    4,
                ),

            "two_way_pathway":
                round(
                    pathway[
                        "two_way"
                    ],
                    4,
                ),

            "all_around_pathway":
                round(
                    pathway[
                        "all_around"
                    ],
                    4,
                ),

            "previous_talent_v2_3":
                previous_talent,

            "previous_dominance_v2_3":
                v23(
                    era,
                    "dominance_score",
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

            c = era[
                "calibration_v2_4"
            ]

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
                        "talent_v2_4"
                    ],

                "previous":
                    era.get(
                        "talent_v2_3"
                    ),

                "dominance":
                    c[
                        "dominance_score"
                    ],

                "offense":
                    c[
                        "offensive_pathway"
                    ],

                "defense":
                    c[
                        "defensive_pathway"
                    ],

                "two_way":
                    c[
                        "two_way_pathway"
                    ],

                "all_around":
                    c[
                        "all_around_pathway"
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
            name
        ] = matches

    return output


def best(
    audit: dict[
        str,
        list[
            dict[str, Any]
        ],
    ],
    name: str,
) -> dict[str, Any] | None:

    rows = audit.get(
        name,
        []
    )

    if not rows:
        return None

    return max(
        rows,
        key=lambda row: (
            row[
                "talent"
            ],
            row[
                "dominance"
            ],
        ),
    )


def specific(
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

    for row in audit.get(
        name,
        []
    ):

        if (
            row[
                "team"
            ] == team
            and row[
                "decade"
            ] == decade
        ):

            return row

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

    jordan = best(
        audit,
        "Michael Jordan",
    )

    lebron = best(
        audit,
        "LeBron James",
    )

    kareem = best(
        audit,
        "Kareem Abdul-Jabbar",
    )

    wilt = best(
        audit,
        "Wilt Chamberlain",
    )

    russell = best(
        audit,
        "Bill Russell",
    )

    magic = best(
        audit,
        "Magic Johnson",
    )

    bird = best(
        audit,
        "Larry Bird",
    )

    shaq = best(
        audit,
        "Shaquille O'Neal",
    )

    hakeem = best(
        audit,
        "Hakeem Olajuwon",
    )

    kg = best(
        audit,
        "Kevin Garnett",
    )

    harden = best(
        audit,
        "James Harden",
    )

    sabonis = best(
        audit,
        "Arvydas Sabonis",
    )

    # --------------------------------------------
    # GOAT ceiling
    # --------------------------------------------

    checks.append({
        "name":
            "GOAT ceiling",

        "pass":
            (
                jordan is not None
                and lebron is not None
                and max(
                    jordan[
                        "talent"
                    ],
                    lebron[
                        "talent"
                    ],
                ) >= 99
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

    # --------------------------------------------
    # Historical interior legends
    # --------------------------------------------

    checks.append({
        "name":
            "Historical interior legends",

        "pass":
            (
                wilt is not None
                and russell is not None
                and wilt[
                    "talent"
                ] >= 96
                and russell[
                    "talent"
                ] >= 94
            ),

        "values":
            {
                "Wilt":
                    (
                        wilt[
                            "talent"
                        ]
                        if wilt
                        else None
                    ),

                "Russell":
                    (
                        russell[
                            "talent"
                        ]
                        if russell
                        else None
                    ),
            },
    })

    # --------------------------------------------
    # Inner-circle legends
    # --------------------------------------------

    checks.append({
        "name":
            "Inner-circle legends",

        "pass":
            all(
                row is not None
                and row[
                    "talent"
                ] >= 96

                for row in [
                    magic,
                    bird,
                    shaq,
                    hakeem,
                ]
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

                "Shaq":
                    (
                        shaq[
                            "talent"
                        ]
                        if shaq
                        else None
                    ),

                "Hakeem":
                    (
                        hakeem[
                            "talent"
                        ]
                        if hakeem
                        else None
                    ),
            },
    })

    # --------------------------------------------
    # KG should be elite but 99 should be harder.
    # --------------------------------------------

    checks.append({
        "name":
            "KG calibration",

        "pass":
            (
                kg is not None
                and 96
                <= kg[
                    "talent"
                ]
                <= 98
            ),

        "values":
            {
                "KG":
                    (
                        kg[
                            "talent"
                        ]
                        if kg
                        else None
                    ),
            },
    })

    # --------------------------------------------
    # Harden offensive peak
    # --------------------------------------------

    checks.append({
        "name":
            "Harden calibration",

        "pass":
            (
                harden is not None
                and 95
                <= harden[
                    "talent"
                ]
                <= 98
            ),

        "values":
            {
                "Harden":
                    (
                        harden[
                            "talent"
                        ]
                        if harden
                        else None
                    ),
            },
    })

    # --------------------------------------------
    # Sabonis
    # --------------------------------------------

    checks.append({
        "name":
            "Sabonis calibration",

        "pass":
            (
                sabonis is not None
                and sabonis[
                    "talent"
                ] <= 94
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
            },
    })

    # --------------------------------------------
    # Career aging checks
    # --------------------------------------------

    jordan_was = specific(
        audit,
        "Michael Jordan",
        "WAS",
        "2000s",
    )

    shaq_bos = specific(
        audit,
        "Shaquille O'Neal",
        "BOS",
        "2010s",
    )

    hakeem_tor = specific(
        audit,
        "Hakeem Olajuwon",
        "TOR",
        "2000s",
    )

    checks.append({
        "name":
            "Career aging",

        "pass":
            (
                jordan is not None
                and jordan_was is not None
                and shaq is not None
                and shaq_bos is not None
                and hakeem is not None
                and hakeem_tor is not None
                and (
                    jordan[
                        "talent"
                    ]
                    - jordan_was[
                        "talent"
                    ]
                ) >= 7
                and (
                    shaq[
                        "talent"
                    ]
                    - shaq_bos[
                        "talent"
                    ]
                ) >= 10
                and (
                    hakeem[
                        "talent"
                    ]
                    - hakeem_tor[
                        "talent"
                    ]
                ) >= 10
            ),

        "values":
            {
                "Jordan prime":
                    (
                        jordan[
                            "talent"
                        ]
                        if jordan
                        else None
                    ),

                "Jordan WAS":
                    (
                        jordan_was[
                            "talent"
                        ]
                        if jordan_was
                        else None
                    ),

                "Shaq prime":
                    (
                        shaq[
                            "talent"
                        ]
                        if shaq
                        else None
                    ),

                "Shaq BOS":
                    (
                        shaq_bos[
                            "talent"
                        ]
                        if shaq_bos
                        else None
                    ),

                "Hakeem prime":
                    (
                        hakeem[
                            "talent"
                        ]
                        if hakeem
                        else None
                    ),

                "Hakeem TOR":
                    (
                        hakeem_tor[
                            "talent"
                        ]
                        if hakeem_tor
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
        " HOOPTHEORY RATING ENGINE V2.4\n"
        "========================================"
    )

    eras = load_json(
        INPUT_FILE
    )

    print(
        f"\nInput V2.3 eras: "
        f"{len(eras):,}"
    )

    print(
        "\nCalculating greatness pathways..."
    )

    calibrated = calibrate(
        eras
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
            "talent_v2_4"
        ]
        for era in calibrated
    ]

    top = sorted(
        calibrated,
        key=lambda era: (
            era[
                "talent_v2_4"
            ],
            era[
                "calibration_v2_4"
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
                "V2.4 preserves V2.3 production calibration."
            ),
            (
                "Multiple independent greatness pathways "
                "allow offensive, defensive, two-way and "
                "all-around historical peaks."
            ),
            (
                "The strongest pathway matters most but cannot "
                "completely determine Talent by itself."
            ),
            (
                "99 Talent is intentionally more exclusive."
            ),
            (
                "No player-name-specific rating overrides "
                "are used."
            ),
            (
                "Player names are used only for diagnostic "
                "sanity checks."
            ),
            (
                "No existing HoopTheory database is overwritten."
            ),
        ],
    }

    print(
        "\nWriting V2.4 candidate..."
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
        " V2.4 CALIBRATION COMPLETE\n"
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
                "calibration_v2_4"
            ]
        )

        print(
            f"{index:>2}. "
            f"{era['name']:<24} "
            f"{era['team_abbrev']:<4} "
            f"{era['decade']:<6} "
            f"T {era['talent_v2_4']:>2} | "
            f"DOM {c['dominance_score']:.1f} | "
            f"OFF {c['offensive_pathway']:.1f} | "
            f"DEF {c['defensive_pathway']:.1f} | "
            f"2WAY {c['two_way_pathway']:.1f} | "
            f"ALL {c['all_around_pathway']:.1f}"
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
                f"T {row['talent']} "
                f"(V23 {row['previous']}) | "
                f"DOM {row['dominance']:.1f} | "
                f"OFF {row['offense']:.1f} | "
                f"DEF {row['defense']:.1f} | "
                f"2WAY {row['two_way']:.1f} | "
                f"ALL {row['all_around']:.1f}"
            )

    print(
        "\n"
        "========================================"
    )

    if failed:

        print(
            " V2.4 STATUS: DO NOT PROMOTE"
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
            " V2.4 STATUS: SANITY CHECKS PASSED"
        )

        print(
            "========================================"
        )

        print(
            "\nCandidate is ready for final "
            "basketball review."
        )

    print(
        "\nV2.4 candidate:"
    )

    print(
        OUTPUT_FILE
    )

    print(
        "\nExisting databases remain unchanged."
    )


if __name__ == "__main__":
    main()