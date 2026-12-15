from __future__ import annotations

import json
import math
import unicodedata
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


# ============================================================
# HOOPTHEORY RATINGS V2.1
# ============================================================
#
# INPUT:
#   data/generated/player-eras-v2.json
#
# OUTPUT:
#   data/generated/player-eras-v2-1.json
#   data/generated/rating-calibration-v2-1-meta.json
#
# PURPOSE:
#
#   Final calibration candidate before promotion.
#
# V2.1 fixes:
#
#   1. Perimeter defense interpretation
#   2. Historical shooting translation
#   3. Historical spacing translation
#   4. Excessive 99 Talent ratings
#   5. Suspicious player/team records are reported
#
# IMPORTANT:
#
#   V1 and V2 remain untouched.
#
# ============================================================


ROOT = Path(__file__).resolve().parents[2]

INPUT_FILE = (
    ROOT
    / "data"
    / "generated"
    / "player-eras-v2.json"
)

OUTPUT_FILE = (
    ROOT
    / "data"
    / "generated"
    / "player-eras-v2-1.json"
)

META_FILE = (
    ROOT
    / "data"
    / "generated"
    / "rating-calibration-v2-1-meta.json"
)

VERSION = "HOOPTHEORY_RATINGS_V2_1"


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

    if not math.isfinite(
        number
    ):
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
    ) / len(
        population
    )


def percentile(
    values: list[float],
    pct: float,
) -> float:

    ordered = sorted(
        values
    )

    if not ordered:
        return 0

    if len(ordered) == 1:
        return ordered[0]

    position = (
        len(ordered) - 1
    ) * pct

    lower = math.floor(
        position
    )

    upper = math.ceil(
        position
    )

    if lower == upper:
        return ordered[
            lower
        ]

    fraction = (
        position
        - lower
    )

    return (
        ordered[lower]
        * (1 - fraction)
        +
        ordered[upper]
        * fraction
    )


# ============================================================
# POSITION
# ============================================================


def position_group(
    era: dict[str, Any],
) -> str:
    """
    Infer broad defensive role.

    Historical records do not always have perfect positional
    metadata, so this deliberately stays broad.
    """

    position = str(
        era.get(
            "position",
            "",
        )
        or ""
    ).upper()

    roles = {
        str(role).upper()
        for role in era.get(
            "roles",
            []
        )
    }

    ratings = era[
        "ratings_v2"
    ]

    rebounding = ratings.get(
        "rebounding",
        50,
    )

    interior = ratings.get(
        "interior_defense",
        50,
    )

    playmaking = ratings.get(
        "playmaking",
        50,
    )

    # Explicit position first.

    if (
        "C" in position
        and "PG" not in position
    ):
        return "BIG"

    if (
        "PF" in position
        and rebounding >= 78
    ):
        return "BIG"

    if (
        "PG" in position
        or "SG" in position
    ):
        return "GUARD"

    if (
        "SF" in position
        or "PF" in position
    ):
        return "WING"

    # Role/rating fallback.

    if (
        interior >= 90
        and rebounding >= 85
    ):
        return "BIG"

    if playmaking >= 88:
        return "GUARD"

    return "WING"


# ============================================================
# PERIMETER DEFENSE V2.1
# ============================================================
#
# Problem:
#
# V1/V2 allowed steals / DBPM / general defensive impact to
# masquerade as point-of-attack perimeter defense.
#
# That produced results such as:
#
#   Curry 2010s -> PD 98
#   Jokic       -> PD 93
#   Hakeem      -> PD 96
#
# V2.1 treats V2 PD as evidence, but translates it through
# defensive role.
#
# This is deliberately conservative.
#
# ============================================================


def perimeter_defense_v21(
    era: dict[str, Any],
) -> int:

    ratings = era[
        "ratings_v2"
    ]

    old_pd = float(
        ratings.get(
            "perimeter_defense",
            55,
        )
    )

    interior = float(
        ratings.get(
            "interior_defense",
            55,
        )
    )

    rebounding = float(
        ratings.get(
            "rebounding",
            55,
        )
    )

    group = position_group(
        era
    )

    roles = {
        str(role).upper()
        for role in era.get(
            "roles",
            []
        )
    }

    # --------------------------------------------
    # GUARDS
    # --------------------------------------------

    if group == "GUARD":

        translated = (
            old_pd * 0.78
            + 55 * 0.22
        )

        # Existing role evidence matters.

        if (
            "POINT_OF_ATTACK_DEFENDER"
            in roles
        ):
            translated += 6

        if (
            "SWITCH_DEFENDER"
            in roles
        ):
            translated += 2

        return int(
            round(
                clamp(
                    translated,
                    35,
                    97,
                )
            )
        )

    # --------------------------------------------
    # WINGS
    # --------------------------------------------

    if group == "WING":

        translated = (
            old_pd * 0.72
            + interior * 0.08
            + 55 * 0.20
        )

        if (
            "POINT_OF_ATTACK_DEFENDER"
            in roles
        ):
            translated += 5

        if (
            "SWITCH_DEFENDER"
            in roles
        ):
            translated += 4

        return int(
            round(
                clamp(
                    translated,
                    35,
                    98,
                )
            )
        )

    # --------------------------------------------
    # BIGS
    # --------------------------------------------
    #
    # Bigs can be excellent switch defenders, but elite rim
    # protection must not automatically become elite POA D.
    # --------------------------------------------

    translated = (
        old_pd * 0.42
        + 52 * 0.38
        + min(
            interior,
            85,
        ) * 0.12
        + min(
            rebounding,
            80,
        ) * 0.08
    )

    if (
        "SWITCH_DEFENDER"
        in roles
    ):
        translated += 8

    if (
        "POINT_OF_ATTACK_DEFENDER"
        in roles
    ):
        translated += 5

    return int(
        round(
            clamp(
                translated,
                30,
                88,
            )
        )
    )


# ============================================================
# HISTORICAL SHOOTING V2.1
# ============================================================
#
# Shooting should mean transferable shooting skill, not simply
# "efficient relative to era."
#
# We keep strong historical shooters valuable while preventing
# pre-three-point efficiency from automatically becoming
# Curry-level shooting.
#
# ============================================================


def shooting_v21(
    era: dict[str, Any],
) -> int:

    old = float(
        era[
            "ratings_v2"
        ].get(
            "shooting",
            55,
        )
    )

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

    ts = safe_float(
        stats.get(
            "ts_pct"
        )
    )

    # --------------------------------------------
    # 1950s
    # --------------------------------------------

    if decade == "1950s":

        translated = (
            old * 0.55
            + 50 * 0.45
        )

        return int(
            round(
                clamp(
                    translated,
                    35,
                    84,
                )
            )
        )

    # --------------------------------------------
    # 1960s
    # --------------------------------------------

    if decade == "1960s":

        translated = (
            old * 0.62
            + 52 * 0.38
        )

        return int(
            round(
                clamp(
                    translated,
                    35,
                    87,
                )
            )
        )

    # --------------------------------------------
    # 1970s
    # --------------------------------------------

    if decade == "1970s":

        translated = (
            old * 0.72
            + 54 * 0.28
        )

        return int(
            round(
                clamp(
                    translated,
                    38,
                    91,
                )
            )
        )

    # --------------------------------------------
    # 1980s
    #
    # Three-point line exists, but volume is still very low.
    # --------------------------------------------

    if decade == "1980s":

        translated = (
            old * 0.88
            + 55 * 0.12
        )

        return int(
            round(
                clamp(
                    translated,
                    35,
                    97,
                )
            )
        )

    # --------------------------------------------
    # 1990s+
    # --------------------------------------------

    translated = old

    if (
        ts is not None
        and ts >= 0.62
    ):
        translated += 1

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
# SPACING V2.1
# ============================================================


def spacing_v21(
    era: dict[str, Any],
    shooting: int,
) -> int:

    decade = str(
        era.get(
            "decade",
            ""
        )
    )

    old_spacing = float(
        era[
            "tendencies_v2"
        ].get(
            "spacing",
            55,
        )
    )

    # Pre-3PT spacing should be conservative.

    if decade == "1950s":

        value = (
            shooting * 0.58
            + 42 * 0.42
        )

        return int(
            round(
                clamp(
                    value,
                    32,
                    72,
                )
            )
        )

    if decade == "1960s":

        value = (
            shooting * 0.62
            + 44 * 0.38
        )

        return int(
            round(
                clamp(
                    value,
                    34,
                    76,
                )
            )
        )

    if decade == "1970s":

        value = (
            shooting * 0.68
            + 47 * 0.32
        )

        return int(
            round(
                clamp(
                    value,
                    36,
                    82,
                )
            )
        )

    if decade == "1980s":

        value = (
            shooting * 0.72
            + old_spacing * 0.28
        )

        return int(
            round(
                clamp(
                    value,
                    35,
                    92,
                )
            )
        )

    value = (
        shooting * 0.60
        + old_spacing * 0.40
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
# TALENT V2.1
# ============================================================
#
# We keep the V2 Talent Index.
#
# Only the final percentile -> rating translation changes.
#
# 99 becomes intentionally rare.
#
# ============================================================


def talent_scale_v21(
    percentile_value: float,
) -> int:

    p = clamp(
        percentile_value,
        0,
        1,
    )

    anchors = [
        (0.0000, 45),
        (0.1000, 55),
        (0.2500, 63),
        (0.5000, 72),
        (0.7500, 81),
        (0.9000, 88),
        (0.9500, 92),
        (0.9750, 94),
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

            value = (
                r0
                +
                (
                    r1 - r0
                )
                * fraction
            )

            return int(
                round(
                    value
                )
            )

    return 99


# ============================================================
# SUSPICIOUS RECORD AUDIT
# ============================================================


EXPECTED_FRANCHISES = {
    "Michael Jordan": {
        "CHI",
        "WAS",
    },

    "LeBron James": {
        "CLE",
        "MIA",
        "LAL",
    },

    "Magic Johnson": {
        "LAL",
    },

    "Larry Bird": {
        "BOS",
    },

    "Stephen Curry": {
        "GSW",
    },

    "Kevin Durant": {
        "SEA",
        "OKC",
        "GSW",
        "BKN",
        "PHX",
        "HOU",
    },

    "Kobe Bryant": {
        "LAL",
    },

    "Shaquille O'Neal": {
        "ORL",
        "LAL",
        "MIA",
        "PHX",
        "CLE",
        "BOS",
    },

    "Kareem Abdul-Jabbar": {
        "MIL",
        "LAL",
    },

    "Wilt Chamberlain": {
        "PHW",
        "SFW",
        "PHI",
        "LAL",
    },

    "Bill Russell": {
        "BOS",
    },

    "Hakeem Olajuwon": {
        "HOU",
        "TOR",
    },

    "Tim Duncan": {
        "SAS",
    },

    "Kevin Garnett": {
        "MIN",
        "BOS",
        "BKN",
    },

    "Nikola Jokic": {
        "DEN",
    },

    "Giannis Antetokounmpo": {
        "MIL",
    },

    "David Robinson": {
        "SAS",
    },

    "Charles Barkley": {
        "PHI",
        "PHO",
        "HOU",
    },

    "Oscar Robertson": {
        "CIN",
        "MIL",
    },
}


def suspicious_records(
    eras: list[
        dict[str, Any]
    ],
) -> list[
    dict[str, Any]
]:

    suspicious = []

    for era in eras:

        name = str(
            era.get(
                "name",
                ""
            )
        )

        expected = (
            EXPECTED_FRANCHISES.get(
                name
            )
        )

        if not expected:
            continue

        team = str(
            era.get(
                "team_abbrev",
                ""
            )
        ).upper()

        if team not in expected:

            suspicious.append({
                "name":
                    name,

                "team":
                    team,

                "decade":
                    era.get(
                        "decade"
                    ),

                "seasons":
                    era.get(
                        "seasons"
                    ),

                "games":
                    era.get(
                        "games"
                    ),

                "source":
                    era.get(
                        "source"
                    ),

                "id":
                    era.get(
                        "id"
                    ),
            })

    return suspicious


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
            "player-eras-v2.json must contain an array."
        )

    return data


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

    # V2 already computed the Talent Index.
    #
    # We use the continuous index rather than the rounded
    # V2 Talent rating to make the upper tail more selective.

    talent_population = [
        float(
            era[
                "calibration_v2"
            ][
                "talent_index"
            ]
        )
        for era in eras
    ]

    output = []

    for era in eras:

        record = dict(
            era
        )

        ratings = dict(
            era[
                "ratings_v2"
            ]
        )

        tendencies = dict(
            era[
                "tendencies_v2"
            ]
        )

        # --------------------------------------------
        # SHOOTING
        # --------------------------------------------

        shooting = shooting_v21(
            era
        )

        ratings[
            "shooting"
        ] = shooting

        # --------------------------------------------
        # PERIMETER DEFENSE
        # --------------------------------------------

        ratings[
            "perimeter_defense"
        ] = perimeter_defense_v21(
            era
        )

        # --------------------------------------------
        # SPACING
        # --------------------------------------------

        tendencies[
            "spacing"
        ] = spacing_v21(
            era,
            shooting,
        )

        # --------------------------------------------
        # TALENT
        # --------------------------------------------

        talent_index = float(
            era[
                "calibration_v2"
            ][
                "talent_index"
            ]
        )

        talent_percentile = (
            percentile_rank(
                talent_index,
                talent_population,
            )
        )

        talent = talent_scale_v21(
            talent_percentile
        )

        record[
            "ratings_v2_1"
        ] = ratings

        record[
            "tendencies_v2_1"
        ] = tendencies

        record[
            "talent_v2_1"
        ] = talent

        record[
            "calibration_v2_1"
        ] = {
            "talent_index":
                round(
                    talent_index,
                    4,
                ),

            "talent_percentile":
                round(
                    talent_percentile,
                    6,
                ),

            "position_group":
                position_group(
                    era
                ),
        }

        output.append(
            record
        )

    return output


# ============================================================
# AUDIT
# ============================================================


AUDIT_NAMES = list(
    EXPECTED_FRANCHISES.keys()
)


def audit_players(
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

        matches = []

        for era in eras:

            if normalize_name(
                str(
                    era[
                        "name"
                    ]
                )
            ) != target:
                continue

            ratings = (
                era[
                    "ratings_v2_1"
                ]
            )

            tendencies = (
                era[
                    "tendencies_v2_1"
                ]
            )

            matches.append({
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
                        "talent_v2_1"
                    ],

                "v2_talent":
                    era[
                        "talent"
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

                "off_ball":
                    ratings[
                        "off_ball"
                    ],

                "efficiency":
                    ratings[
                        "efficiency"
                    ],

                "spacing":
                    tendencies[
                        "spacing"
                    ],

                "position_group":
                    era[
                        "calibration_v2_1"
                    ][
                        "position_group"
                    ],
            })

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
        " HOOPTHEORY RATING CALIBRATION V2.1\n"
        "========================================"
    )

    eras = load_database()

    print(
        f"\nLoaded "
        f"{len(eras):,} "
        "V2 player-era records."
    )

    calibrated = calibrate(
        eras
    )

    talents = [
        era[
            "talent_v2_1"
        ]
        for era in calibrated
    ]

    suspicious = (
        suspicious_records(
            calibrated
        )
    )

    audit = audit_players(
        calibrated
    )

    top = sorted(
        calibrated,
        key=lambda era: (
            era[
                "talent_v2_1"
            ],
            era[
                "calibration_v2_1"
            ][
                "talent_index"
            ],
        ),
        reverse=True,
    )

    talent_99_count = sum(
        1
        for era in calibrated
        if era[
            "talent_v2_1"
        ] == 99
    )

    talent_98_count = sum(
        1
        for era in calibrated
        if era[
            "talent_v2_1"
        ] == 98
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

            "max":
                max(
                    talents
                ),

            "99_count":
                talent_99_count,

            "98_count":
                talent_98_count,
        },

        "suspicious_records":
            suspicious,

        "star_audit":
            audit,

        "notes": [
            (
                "V2.1 preserves V1 and V2 data."
            ),
            (
                "Talent 99 is intentionally much rarer."
            ),
            (
                "Perimeter defense is translated by broad defensive role."
            ),
            (
                "Historical shooting is translated more conservatively."
            ),
            (
                "Pre-three-point spacing is translated conservatively."
            ),
            (
                "Suspicious star/team combinations are reported but not automatically deleted."
            ),
            (
                "The live 82-0 database is still unchanged."
            ),
        ],
    }

    print(
        "\nWriting V2.1 database..."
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
        " V2.1 CALIBRATION COMPLETE\n"
        "========================================"
    )

    print(
        "\nTalent distribution:"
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
        f"  98 ratings: "
        f"{talent_98_count}"
    )

    print(
        f"  99 ratings: "
        f"{talent_99_count}"
    )

    print(
        "\nTOP 30 TALENT"
    )

    for index, era in enumerate(
        top[:30],
        start=1,
    ):

        print(
            f"{index:>2}. "
            f"{era['name']:<24} "
            f"{era['team_abbrev']:<4} "
            f"{era['decade']:<6} "
            f"Talent {era['talent_v2_1']:>2} | "
            f"V2 {era['talent']:>2}"
        )

    print(
        "\nSTAR AUDIT"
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
                f"SC {row['scoring']} | "
                f"SH {row['shooting']} | "
                f"CR {row['creation']} | "
                f"PM {row['playmaking']} | "
                f"REB {row['rebounding']} | "
                f"ID {row['interior_defense']} | "
                f"PD {row['perimeter_defense']} | "
                f"OB {row['off_ball']} | "
                f"EFF {row['efficiency']} | "
                f"SPACE {row['spacing']} | "
                f"{row['position_group']}"
            )

    print(
        "\nSUSPICIOUS STAR/TEAM RECORDS"
    )

    if not suspicious:

        print(
            "  None found."
        )

    else:

        for row in suspicious:

            print(
                "  "
                f"{row['name']} | "
                f"{row['team']} "
                f"{row['decade']} | "
                f"{row['games']} games | "
                f"{row['seasons']} | "
                f"{row['source']}"
            )

    print(
        "\nV2.1 database:"
    )

    print(
        OUTPUT_FILE
    )

    print(
        "\nV2 database remains unchanged:"
    )

    print(
        INPUT_FILE
    )


if __name__ == "__main__":
    main()