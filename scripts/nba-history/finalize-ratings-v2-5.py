from __future__ import annotations

import json
import math
import unicodedata
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


# ============================================================
# HOOPTHEORY RATINGS V2.5
# FINAL TALENT CALIBRATION CANDIDATE
# ============================================================
#
# INPUT
#
#   data/generated/player-eras-v2-3.json
#
# OUTPUT
#
#   data/generated/player-eras-v2-5.json
#   data/generated/rating-calibration-v2-5-meta.json
#
# PHILOSOPHY
#
# V2.5 does NOT create another basketball model.
#
# V2.3 already produced the continuous individual-dominance
# signal we want:
#
#   calibration_v2_3.dominance_score
#
# V2.5 simply translates that continuous dominance score into
# an intuitive visible Talent rating.
#
# IMPORTANT:
#
# Talent means:
#
#   INDIVIDUAL PLAYER / ERA DOMINANCE
#
# Talent does NOT mean:
#
#   perfect lineup fit
#   best possible teammate
#   team synergy
#   positional fit
#
# Those belong in the 82-0 lineup engine.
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
    / "player-eras-v2-5.json"
)

META_FILE = (
    GENERATED_DIR
    / "rating-calibration-v2-5-meta.json"
)

VERSION = "HOOPTHEORY_RATINGS_V2_5"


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
# ABSOLUTE TALENT SCALE
# ============================================================
#
# This is deliberately NOT percentile-based.
#
# Why?
#
# Percentiles answer:
#
#   "Where does this player rank among this database?"
#
# We want:
#
#   "How dominant was this player?"
#
# Therefore the continuous V2.3 DOM score maps directly onto
# a stable visible scale.
#
# ------------------------------------------------------------
#
# DOM       TALENT
#
# 96.0+       99
# 94.0        98
# 92.0        97
# 89.5        96
# 87.0        95
# 84.0        93
# 81.0        91
# 78.0        89
# 74.0        86
# 70.0        82
# 65.0        76
# 60.0        70
# 55.0        64
# 50.0        58
#
# Continuous interpolation happens between anchors.
#
# ============================================================


TALENT_ANCHORS = [
    (45.0, 50),
    (50.0, 58),
    (55.0, 64),
    (60.0, 70),
    (65.0, 76),
    (70.0, 82),
    (74.0, 86),
    (78.0, 89),
    (81.0, 91),
    (84.0, 93),
    (87.0, 95),
    (89.5, 96),
    (92.0, 97),
    (94.0, 98),
    (96.0, 99),
    (100.0, 99),
]


def absolute_talent(
    dominance: float,
) -> int:

    dominance = clamp(
        dominance,
        TALENT_ANCHORS[0][0],
        TALENT_ANCHORS[-1][0],
    )

    for index in range(
        1,
        len(TALENT_ANCHORS),
    ):

        d0, r0 = (
            TALENT_ANCHORS[
                index - 1
            ]
        )

        d1, r1 = (
            TALENT_ANCHORS[
                index
            ]
        )

        if dominance <= d1:

            if d1 == d0:
                return int(
                    round(r1)
                )

            fraction = (
                (dominance - d0)
                / (d1 - d0)
            )

            rating = (
                r0
                + (
                    r1 - r0
                )
                * fraction
            )

            return int(
                round(rating)
            )

    return 99


# ============================================================
# HISTORICAL DATA CONFIDENCE
# ============================================================
#
# IMPORTANT:
#
# This does NOT alter Talent.
#
# It tells the future lineup engine how much confidence we have
# in the underlying statistical profile.
#
# Older eras have fewer tracked defensive / advanced metrics.
#
# We should communicate uncertainty instead of inventing stats.
#
# ============================================================

def historical_confidence(
    era: dict[str, Any],
) -> dict[str, Any]:

    decade = str(
        era.get(
            "decade",
            ""
        )
    )

    if decade == "1950s":

        return {
            "overall":
                0.72,

            "offense":
                0.82,

            "defense":
                0.55,

            "shooting":
                0.62,

            "reason":
                (
                    "Limited historical defensive and "
                    "advanced-stat coverage."
                ),
        }

    if decade == "1960s":

        return {
            "overall":
                0.76,

            "offense":
                0.85,

            "defense":
                0.60,

            "shooting":
                0.66,

            "reason":
                (
                    "Strong basic box-score coverage but "
                    "limited defensive and advanced metrics."
                ),
        }

    if decade == "1970s":

        return {
            "overall":
                0.82,

            "offense":
                0.88,

            "defense":
                0.68,

            "shooting":
                0.72,

            "reason":
                (
                    "Improved historical coverage but still "
                    "missing some modern tracking context."
                ),
        }

    if decade == "1980s":

        return {
            "overall":
                0.88,

            "offense":
                0.92,

            "defense":
                0.78,

            "shooting":
                0.84,

            "reason":
                (
                    "Good historical coverage with less "
                    "defensive detail than modern eras."
                ),
        }

    if decade == "1990s":

        return {
            "overall":
                0.93,

            "offense":
                0.95,

            "defense":
                0.87,

            "shooting":
                0.92,

            "reason":
                (
                    "Strong coverage with some advanced-stat "
                    "limitations."
                ),
        }

    return {
        "overall":
            0.98,

        "offense":
            0.98,

        "defense":
            0.96,

        "shooting":
            0.98,

        "reason":
            "Modern statistical coverage.",
    }


# ============================================================
# FINALIZE
# ============================================================

def finalize(
    eras: list[
        dict[str, Any]
    ],
) -> list[
    dict[str, Any]
]:

    output = []

    for era in eras:

        calibration = (
            era.get(
                "calibration_v2_3",
                {}
            )
        )

        dominance = safe_float(
            calibration.get(
                "dominance_score"
            )
        )

        if dominance is None:

            dominance = 50.0

        talent = absolute_talent(
            dominance
        )

        record = dict(
            era
        )

        record[
            "talent_v2_5"
        ] = talent

        record[
            "ratings_v2_5"
        ] = dict(
            era.get(
                "ratings_v2_3",
                {}
            )
        )

        record[
            "tendencies_v2_5"
        ] = dict(
            era.get(
                "tendencies_v2_3",
                {}
            )
        )

        record[
            "historical_confidence_v2_5"
        ] = historical_confidence(
            era
        )

        record[
            "calibration_v2_5"
        ] = {
            "dominance_score":
                round(
                    dominance,
                    4,
                ),

            "talent":
                talent,

            "previous_talent_v2_3":
                era.get(
                    "talent_v2_3"
                ),

            "production_peak":
                calibration.get(
                    "production_peak"
                ),

            "production_top3":
                calibration.get(
                    "production_top3"
                ),

            "production_sustained":
                calibration.get(
                    "production_sustained"
                ),

            "production_peak_season":
                calibration.get(
                    "production_peak_season"
                ),

            "era_reliability":
                calibration.get(
                    "era_reliability"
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

            c = (
                era[
                    "calibration_v2_5"
                ]
            )

            confidence = (
                era[
                    "historical_confidence_v2_5"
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
                        "talent_v2_5"
                    ],

                "previous":
                    era.get(
                        "talent_v2_3"
                    ),

                "dominance":
                    c[
                        "dominance_score"
                    ],

                "production_peak":
                    c[
                        "production_peak"
                    ],

                "production_top3":
                    c[
                        "production_top3"
                    ],

                "production_sustained":
                    c[
                        "production_sustained"
                    ],

                "confidence":
                    confidence[
                        "overall"
                    ],

                "defense_confidence":
                    confidence[
                        "defense"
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

    curry = best(
        audit,
        "Stephen Curry",
    )

    shaq = best(
        audit,
        "Shaquille O'Neal",
    )

    hakeem = best(
        audit,
        "Hakeem Olajuwon",
    )

    duncan = best(
        audit,
        "Tim Duncan",
    )

    kg = best(
        audit,
        "Kevin Garnett",
    )

    jokic = best(
        audit,
        "Nikola Jokic",
    )

    harden = best(
        audit,
        "James Harden",
    )

    sabonis = best(
        audit,
        "Arvydas Sabonis",
    )

    # ========================================================
    # GOAT LEVEL
    # ========================================================

    checks.append({
        "name":
            "GOAT-level peak exists",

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
                ) == 99
            ),

        "values":
            {
                "Jordan":
                    jordan[
                        "talent"
                    ]
                    if jordan
                    else None,

                "LeBron":
                    lebron[
                        "talent"
                    ]
                    if lebron
                    else None,

                "Kareem":
                    kareem[
                        "talent"
                    ]
                    if kareem
                    else None,
            },
    })

    # ========================================================
    # INNER CIRCLE
    # ========================================================

    inner_circle = {
        "Magic":
            magic,

        "Bird":
            bird,

        "Curry":
            curry,

        "Shaq":
            shaq,

        "Hakeem":
            hakeem,

        "Duncan":
            duncan,

        "Jokic":
            jokic,
    }

    checks.append({
        "name":
            "Inner-circle peaks",

        "pass":
            all(
                row is not None
                and row[
                    "talent"
                ] >= 97

                for row
                in inner_circle.values()
            ),

        "values":
            {
                name:
                    (
                        row[
                            "talent"
                        ]
                        if row
                        else None
                    )

                for name, row
                in inner_circle.items()
            },
    })

    # ========================================================
    # KG
    # ========================================================

    checks.append({
        "name":
            "KG elite but not forced GOAT",

        "pass":
            (
                kg is not None
                and 97
                <= kg[
                    "talent"
                ]
                <= 99
            ),

        "values":
            {
                "KG":
                    kg[
                        "talent"
                    ]
                    if kg
                    else None,

                "DOM":
                    kg[
                        "dominance"
                    ]
                    if kg
                    else None,
            },
    })

    # ========================================================
    # HARDEN
    # ========================================================

    checks.append({
        "name":
            "Harden historic offensive peak",

        "pass":
            (
                harden is not None
                and 97
                <= harden[
                    "talent"
                ]
                <= 98
            ),

        "values":
            {
                "Harden":
                    harden[
                        "talent"
                    ]
                    if harden
                    else None,

                "DOM":
                    harden[
                        "dominance"
                    ]
                    if harden
                    else None,
            },
    })

    # ========================================================
    # SABONIS
    # ========================================================

    checks.append({
        "name":
            "Sabonis separation",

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
                    sabonis[
                        "talent"
                    ]
                    if sabonis
                    else None,

                "DOM":
                    sabonis[
                        "dominance"
                    ]
                    if sabonis
                    else None,
            },
    })

    # ========================================================
    # HISTORICAL UNCERTAINTY
    #
    # We do NOT demand Russell receive an arbitrary rating.
    #
    # Instead we verify that the database explicitly records
    # lower confidence in his defensive statistical profile.
    # ========================================================

    checks.append({
        "name":
            "Historical uncertainty preserved",

        "pass":
            (
                russell is not None
                and wilt is not None
                and russell[
                    "defense_confidence"
                ] < 0.70
                and wilt[
                    "defense_confidence"
                ] < 0.70
            ),

        "values":
            {
                "Russell Talent":
                    russell[
                        "talent"
                    ]
                    if russell
                    else None,

                "Russell DEF confidence":
                    russell[
                        "defense_confidence"
                    ]
                    if russell
                    else None,

                "Wilt Talent":
                    wilt[
                        "talent"
                    ]
                    if wilt
                    else None,

                "Wilt DEF confidence":
                    wilt[
                        "defense_confidence"
                    ]
                    if wilt
                    else None,
            },
    })

    # ========================================================
    # CAREER CURVES
    # ========================================================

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
            "Career curves",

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
                ) >= 8
                and (
                    shaq[
                        "talent"
                    ]
                    - shaq_bos[
                        "talent"
                    ]
                ) >= 15
                and (
                    hakeem[
                        "talent"
                    ]
                    - hakeem_tor[
                        "talent"
                    ]
                ) >= 15
            ),

        "values":
            {
                "Jordan prime":
                    jordan[
                        "talent"
                    ]
                    if jordan
                    else None,

                "Jordan WAS":
                    jordan_was[
                        "talent"
                    ]
                    if jordan_was
                    else None,

                "Shaq prime":
                    shaq[
                        "talent"
                    ]
                    if shaq
                    else None,

                "Shaq BOS":
                    shaq_bos[
                        "talent"
                    ]
                    if shaq_bos
                    else None,

                "Hakeem prime":
                    hakeem[
                        "talent"
                    ]
                    if hakeem
                    else None,

                "Hakeem TOR":
                    hakeem_tor[
                        "talent"
                    ]
                    if hakeem_tor
                    else None,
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
        " HOOPTHEORY RATINGS V2.5 FINALIZER\n"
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
        "\nApplying fixed absolute Talent scale..."
    )

    finalized = finalize(
        eras
    )

    audit = build_audit(
        finalized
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
            "talent_v2_5"
        ]
        for era in finalized
    ]

    top = sorted(
        finalized,
        key=lambda era: (
            era[
                "talent_v2_5"
            ],
            era[
                "calibration_v2_5"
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
                finalized
            ),

        "talent_definition":
            (
                "Individual player-era dominance. "
                "Lineup fit and team synergy are evaluated "
                "separately by the lineup engine."
            ),

        "talent_anchors":
            TALENT_ANCHORS,

        "counts": {
            "99":
                count_99,

            "98":
                count_98,

            "97":
                count_97,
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
                "V2.5 preserves the continuous V2.3 "
                "dominance model."
            ),
            (
                "Talent is mapped from absolute dominance "
                "rather than database percentile."
            ),
            (
                "Historical uncertainty is represented as "
                "confidence metadata rather than invented "
                "statistical boosts."
            ),
            (
                "Talent does not include lineup fit or team "
                "synergy."
            ),
            (
                "V2.4 pathway stacking is intentionally not "
                "used because it produced double counting."
            ),
            (
                "No player-name-specific rating overrides "
                "are used."
            ),
            (
                "No existing HoopTheory database is overwritten."
            ),
        ],
    }

    print(
        "\nWriting V2.5 candidate..."
    )

    write_json(
        OUTPUT_FILE,
        finalized,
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
        " V2.5 FINALIZATION COMPLETE\n"
        "========================================"
    )

    print(
        "\nRATING COUNTS"
    )

    print(
        f"  99: {count_99}"
    )

    print(
        f"  98: {count_98}"
    )

    print(
        f"  97: {count_97}"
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
                "calibration_v2_5"
            ]
        )

        print(
            f"{index:>2}. "
            f"{era['name']:<24} "
            f"{era['team_abbrev']:<4} "
            f"{era['decade']:<6} "
            f"T {era['talent_v2_5']:>2} | "
            f"DOM {c['dominance_score']:.1f} | "
            f"V23 {c['previous_talent_v2_3']}"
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
                f"V23 {row['previous']} | "
                f"PROD-P {row['production_peak']} | "
                f"CONF {row['confidence']} | "
                f"DEF-CONF "
                f"{row['defense_confidence']}"
            )

    print(
        "\n"
        "========================================"
    )

    if failed:

        print(
            " V2.5 STATUS: REVIEW REQUIRED"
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
            " V2.5 STATUS: READY TO FREEZE"
        )

        print(
            "========================================"
        )

        print(
            "\nPlayer Talent model is ready "
            "for lineup-engine integration."
        )

    print(
        "\nV2.5 candidate:"
    )

    print(
        OUTPUT_FILE
    )

    print(
        "\nExisting databases remain unchanged."
    )


if __name__ == "__main__":
    main()