from __future__ import annotations

import json
import math
import shutil
import unicodedata
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


# ============================================================
# HOOPTHEORY HISTORICAL DATABASE MERGER
# ============================================================
#
# INPUTS:
#
#   data/generated/legacy-player-eras.json
#   data/generated/player-eras.json
#
# OUTPUT:
#
#   data/generated/player-eras.json
#   data/generated/merged-database-meta.json
#
# BACKUP:
#
#   data/generated/backups/
#       modern-player-eras-before-legacy.json
#
# PURPOSE:
#
#   Merge:
#
#       legacy through 1995-96
#                +
#       modern 1996-97+
#
#   while resolving player/franchise/decade overlaps.
#
# IMPORTANT:
#
#   This script DOES NOT blindly concatenate the databases.
#
# ============================================================


ROOT = Path(__file__).resolve().parents[2]

GENERATED_DIR = (
    ROOT
    / "data"
    / "generated"
)

BACKUP_DIR = (
    GENERATED_DIR
    / "backups"
)

LEGACY_FILE = (
    GENERATED_DIR
    / "legacy-player-eras.json"
)

LIVE_FILE = (
    GENERATED_DIR
    / "player-eras.json"
)

META_FILE = (
    GENERATED_DIR
    / "merged-database-meta.json"
)

MODERN_BACKUP_FILE = (
    BACKUP_DIR
    / "modern-player-eras-before-legacy.json"
)


# ============================================================
# HISTORICAL TEAM -> FRANCHISE IDENTITY
# ============================================================
#
# Display names remain historical.
#
# Franchise identity is used ONLY for deciding whether two
# era records belong to the same underlying franchise.
#
# Example:
#
#   SEA -> OKC franchise
#   WSB -> WAS franchise
#   NJN -> BRK franchise
#
# We DO NOT change the historical display name.
#
# ============================================================


FRANCHISE_MAP = {
    # Hawks
    "TRI": "ATL",
    "MLH": "ATL",
    "STL": "ATL",
    "ATL": "ATL",

    # Celtics
    "BOS": "BOS",

    # Nets
    "NYA": "BRK",
    "NJA": "BRK",
    "NYN": "BRK",
    "NJN": "BRK",
    "BRK": "BRK",
    "BKN": "BRK",

    # Hornets lineage
    "CHH": "CHA",
    "CHA": "CHA",
    "CHO": "CHA",

    # Bulls
    "CHI": "CHI",

    # Cavaliers
    "CLE": "CLE",

    # Mavericks
    "DAL": "DAL",

    # Nuggets
    "DNR": "DEN",
    "DEN": "DEN",

    # Pistons
    "FTW": "DET",
    "DET": "DET",

    # Warriors
    "PHW": "GSW",
    "SFW": "GSW",
    "GSW": "GSW",

    # Rockets
    "SDR": "HOU",
    "HOU": "HOU",

    # Pacers
    "INA": "IND",
    "IND": "IND",

    # Clippers
    "BUF": "LAC",
    "SDC": "LAC",
    "LAC": "LAC",

    # Lakers
    "MNL": "LAL",
    "LAL": "LAL",

    # Grizzlies
    "VAN": "MEM",
    "MEM": "MEM",

    # Heat
    "MIA": "MIA",

    # Bucks
    "MIL": "MIL",

    # Timberwolves
    "MIN": "MIN",

    # Pelicans / New Orleans lineage
    "NOH": "NOP",
    "NOK": "NOP",
    "NOP": "NOP",

    # Knicks
    "NYK": "NYK",

    # Thunder / Sonics
    "SEA": "OKC",
    "OKC": "OKC",

    # Magic
    "ORL": "ORL",

    # 76ers
    "SYR": "PHI",
    "PHI": "PHI",

    # Suns
    "PHO": "PHX",
    "PHX": "PHX",

    # Trail Blazers
    "POR": "POR",

    # Kings lineage
    "ROC": "SAC",
    "CIN": "SAC",
    "KCO": "SAC",
    "KCK": "SAC",
    "SAC": "SAC",

    # Spurs
    "DLC": "SAS",
    "TEX": "SAS",
    "SAA": "SAS",
    "SAS": "SAS",

    # Raptors
    "TOR": "TOR",

    # Jazz
    "NOJ": "UTA",
    "UTA": "UTA",

    # Wizards / Bullets
    "CHP": "WAS",
    "CHZ": "WAS",
    "BAL": "WAS",
    "BLB": "WAS",
    "CAP": "WAS",
    "WSB": "WAS",
    "WAS": "WAS",
}


# ============================================================
# HELPERS
# ============================================================


def load_json(
    path: Path,
) -> Any:
    with path.open(
        "r",
        encoding="utf-8",
    ) as handle:
        return json.load(
            handle
        )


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


def safe_float(
    value: Any,
) -> float | None:
    if value is None:
        return None

    try:
        number = float(
            value
        )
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


def slugify(
    value: str,
) -> str:
    normalized = normalize_name(
        value
    )

    return (
        normalized
        .replace(
            " ",
            "-",
        )
        .strip("-")
    )


def franchise_key(
    abbreviation: str,
) -> str:
    abbreviation = (
        abbreviation
        .strip()
        .upper()
    )

    return FRANCHISE_MAP.get(
        abbreviation,
        abbreviation,
    )


def source_of(
    era: dict[str, Any],
) -> str:
    source = era.get(
        "source"
    )

    if source:
        return str(
            source
        ).upper()

    return "MODERN"


def record_weight(
    era: dict[str, Any],
) -> float:
    minutes = (
        safe_float(
            era.get(
                "minutes"
            )
        )
        or 0
    )

    if minutes > 0:
        return minutes

    games = (
        safe_float(
            era.get(
                "games"
            )
        )
        or 0
    )

    return max(
        games,
        1,
    )


# ============================================================
# MERGE KEY
# ============================================================


def merge_key(
    era: dict[str, Any],
) -> tuple[
    str,
    str,
    str,
]:
    return (
        normalize_name(
            str(
                era[
                    "name"
                ]
            )
        ),

        franchise_key(
            str(
                era[
                    "team_abbrev"
                ]
            )
        ),

        str(
            era[
                "decade"
            ]
        ),
    )


# ============================================================
# SELECT DISPLAY IDENTITY
# ============================================================


def select_display_record(
    records: list[
        dict[str, Any]
    ],
) -> dict[str, Any]:
    """
    Prefer the record with the most minutes.

    This means the displayed historical team identity reflects
    the team abbreviation/name representing the largest part
    of that player's franchise-decade sample.
    """

    return max(
        records,
        key=lambda record:
            record_weight(
                record
            ),
    )


# ============================================================
# MERGE ERA GROUP
# ============================================================


RATING_FIELDS = [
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

TENDENCY_FIELDS = [
    "spacing",
    "ball_dominance",
    "rim_pressure",
    "usage",
]

STAT_FIELDS = [
    "ppg",
    "rpg",
    "apg",
    "spg",
    "bpg",
    "mpg",
    "ts_pct",
    "usg_pct",
]


def merge_group(
    records: list[
        dict[str, Any]
    ],
) -> dict[str, Any]:

    if len(records) == 1:
        record = dict(
            records[0]
        )

        record[
            "source"
        ] = source_of(
            record
        )

        return record

    display = (
        select_display_record(
            records
        )
    )

    weights = [
        record_weight(
            record
        )
        for record
        in records
    ]

    # ========================================================
    # SEASONS
    # ========================================================

    seasons = sorted(
        {
            season
            for record
            in records
            for season
            in record.get(
                "seasons",
                [],
            )
        }
    )

    # ========================================================
    # TOTAL GAMES / MINUTES
    # ========================================================

    total_games = sum(
        int(
            record.get(
                "games",
                0,
            )
            or 0
        )
        for record
        in records
    )

    total_minutes = sum(
        float(
            record.get(
                "minutes",
                0,
            )
            or 0
        )
        for record
        in records
    )

    # ========================================================
    # RATINGS
    # ========================================================

    ratings = {}

    for field in RATING_FIELDS:

        value = weighted_average([
            (
                record.get(
                    "ratings",
                    {},
                ).get(
                    field
                ),
                weight,
            )
            for record, weight
            in zip(
                records,
                weights,
            )
        ])

        ratings[
            field
        ] = int(
            round(
                value
                if value is not None
                else 50
            )
        )

    # ========================================================
    # TENDENCIES
    # ========================================================

    tendencies = {}

    for field in TENDENCY_FIELDS:

        value = weighted_average([
            (
                record.get(
                    "tendencies",
                    {},
                ).get(
                    field
                ),
                weight,
            )
            for record, weight
            in zip(
                records,
                weights,
            )
        ])

        tendencies[
            field
        ] = int(
            round(
                value
                if value is not None
                else 50
            )
        )

    # ========================================================
    # STATS
    # ========================================================

    stats = {}

    for field in STAT_FIELDS:

        value = weighted_average([
            (
                record.get(
                    "stats",
                    {},
                ).get(
                    field
                ),
                weight,
            )
            for record, weight
            in zip(
                records,
                weights,
            )
        ])

        if value is None:
            stats[
                field
            ] = None

        elif field in {
            "ts_pct",
            "usg_pct",
        }:
            stats[
                field
            ] = round(
                value,
                3,
            )

        else:
            stats[
                field
            ] = round(
                value,
                1,
            )

    # ========================================================
    # ROLES
    # ========================================================

    role_weights: dict[
        str,
        float,
    ] = defaultdict(
        float
    )

    for record, weight in zip(
        records,
        weights,
    ):

        for role in record.get(
            "roles",
            [],
        ):

            if (
                role
                == "ROLE_PLAYER"
            ):
                continue

            role_weights[
                role
            ] += weight

    threshold = (
        sum(
            weights
        )
        * 0.20
    )

    roles = [
        role
        for role, weight
        in sorted(
            role_weights.items(),
            key=lambda pair: (
                -pair[1],
                pair[0],
            ),
        )
        if weight >= threshold
    ][:5]

    if not roles:
        roles = [
            "ROLE_PLAYER"
        ]

    # ========================================================
    # PEAK SEASON
    # ========================================================

    peak_record = max(
        records,
        key=lambda record:
            (
                record
                .get(
                    "ratings",
                    {},
                )
                .get(
                    "overall",
                    0,
                )
            ),
    )

    peak_season = (
        peak_record.get(
            "peak_season"
        )
    )

    # ========================================================
    # ELIGIBILITY
    # ========================================================

    if (
        total_games >= 20
        and total_minutes >= 300
    ):
        eligibility = (
            "STANDARD"
        )

    elif (
        total_games >= 5
        and total_minutes >= 50
    ):
        eligibility = (
            "HARD"
        )

    else:
        eligibility = (
            "CHAOS"
        )

    # ========================================================
    # SOURCE
    # ========================================================

    sources = sorted(
        {
            source_of(
                record
            )
            for record
            in records
        }
    )

    source = (
        "MERGED"
        if len(
            sources
        ) > 1
        else sources[0]
    )

    # ========================================================
    # FINAL ID
    # ========================================================

    player_name = str(
        display[
            "name"
        ]
    )

    franchise = (
        franchise_key(
            str(
                display[
                    "team_abbrev"
                ]
            )
        )
    )

    decade = str(
        display[
            "decade"
        ]
    )

    player_id = (
        f"ht-{slugify(player_name)}"
    )

    era_id = (
        f"{player_id}-"
        f"{franchise}-"
        f"{decade}"
    )

    return {
        "id":
            era_id,

        "player_id":
            player_id,

        "name":
            player_name,

        "team_id":
            (
                f"ht-franchise-"
                f"{franchise}"
            ),

        # Historical display identity is preserved.
        "team_abbrev":
            display[
                "team_abbrev"
            ],

        "team_name":
            display[
                "team_name"
            ],

        # Canonical franchise identity is available separately.
        "franchise_id":
            franchise,

        "decade":
            decade,

        "season_count":
            len(
                seasons
            ),

        "seasons":
            seasons,

        "games":
            total_games,

        "minutes":
            round(
                total_minutes,
                1,
            ),

        "peak_season":
            peak_season,

        "stats":
            stats,

        "ratings":
            ratings,

        "tendencies":
            tendencies,

        "roles":
            roles,

        "eligibility":
            eligibility,

        "source":
            source,

        "source_records":
            len(
                records
            ),
    }


# ============================================================
# BUILD FINAL DATABASE
# ============================================================


def build_merged_database(
    legacy:
        list[dict[str, Any]],
    modern:
        list[dict[str, Any]],
) -> tuple[
    list[dict[str, Any]],
    int,
]:

    groups: dict[
        tuple[
            str,
            str,
            str,
        ],
        list[
            dict[str, Any]
        ],
    ] = defaultdict(
        list
    )

    for era in legacy:
        groups[
            merge_key(
                era
            )
        ].append(
            era
        )

    for era in modern:
        groups[
            merge_key(
                era
            )
        ].append(
            era
        )

    merged = []

    overlap_groups = 0

    for records in groups.values():

        sources = {
            source_of(
                record
            )
            for record
            in records
        }

        if (
            "LEGACY"
            in sources
            and "MODERN"
            in sources
        ):
            overlap_groups += 1

        merged.append(
            merge_group(
                records
            )
        )

    merged.sort(
        key=lambda era: (
            era[
                "decade"
            ],
            franchise_key(
                str(
                    era[
                        "team_abbrev"
                    ]
                )
            ),
            -era[
                "ratings"
            ][
                "overall"
            ],
            era[
                "name"
            ],
        )
    )

    return (
        merged,
        overlap_groups,
    )


# ============================================================
# VALIDATION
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
    "Shaquille O'Neal",
    "Karl Malone",
    "John Stockton",
    "David Robinson",
]


def audit_players(
    eras:
        list[dict[str, Any]],
) -> dict[
    str,
    list[
        dict[str, Any]
    ],
]:

    audit = {}

    for name in AUDIT_NAMES:

        target = (
            normalize_name(
                name
            )
        )

        matches = [
            {
                "team":
                    era[
                        "team_abbrev"
                    ],

                "franchise":
                    franchise_key(
                        era[
                            "team_abbrev"
                        ]
                    ),

                "decade":
                    era[
                        "decade"
                    ],

                "games":
                    era[
                        "games"
                    ],

                "seasons":
                    era[
                        "seasons"
                    ],

                "peak":
                    era[
                        "peak_season"
                    ],

                "overall":
                    era[
                        "ratings"
                    ][
                        "overall"
                    ],

                "source":
                    era.get(
                        "source"
                    ),
            }

            for era in eras

            if normalize_name(
                era[
                    "name"
                ]
            )
            == target
        ]

        audit[
            name
        ] = matches

    return audit


# ============================================================
# MAIN
# ============================================================


def main() -> None:

    print(
        "\n"
        "========================================\n"
        " HOOPTHEORY HISTORICAL DATABASE MERGER\n"
        "========================================"
    )

    if not LEGACY_FILE.exists():
        raise FileNotFoundError(
            f"Missing legacy database: "
            f"{LEGACY_FILE}"
        )

    if not LIVE_FILE.exists():
        raise FileNotFoundError(
            f"Missing modern database: "
            f"{LIVE_FILE}"
        )

    # ========================================================
    # BACKUP MODERN DATABASE
    # ========================================================

    BACKUP_DIR.mkdir(
        parents=True,
        exist_ok=True,
    )

    if not MODERN_BACKUP_FILE.exists():

        shutil.copy2(
            LIVE_FILE,
            MODERN_BACKUP_FILE,
        )

        print(
            "\nCreated modern database backup:"
        )

        print(
            MODERN_BACKUP_FILE
        )

    else:

        print(
            "\nModern backup already exists."
        )

    # ========================================================
    # IMPORTANT:
    #
    # Always read modern data from the immutable backup once
    # that backup exists.
    #
    # This makes the merge script safe to rerun.
    # ========================================================

    modern_source = (
        MODERN_BACKUP_FILE
        if MODERN_BACKUP_FILE.exists()
        else LIVE_FILE
    )

    legacy = load_json(
        LEGACY_FILE
    )

    modern = load_json(
        modern_source
    )

    if not isinstance(
        legacy,
        list,
    ):
        raise RuntimeError(
            "legacy-player-eras.json must contain an array."
        )

    if not isinstance(
        modern,
        list,
    ):
        raise RuntimeError(
            "Modern player-eras database must contain an array."
        )

    print(
        f"\nLegacy source records: "
        f"{len(legacy):,}"
    )

    print(
        f"Modern source records: "
        f"{len(modern):,}"
    )

    # ========================================================
    # MERGE
    # ========================================================

    merged, overlap_groups = (
        build_merged_database(
            legacy,
            modern,
        )
    )

    print(
        f"\nCross-boundary era groups merged: "
        f"{overlap_groups:,}"
    )

    print(
        f"Final player-era records: "
        f"{len(merged):,}"
    )

    # ========================================================
    # VALIDATE
    # ========================================================

    audit = audit_players(
        merged
    )

    missing = [
        name
        for name, matches
        in audit.items()
        if not matches
    ]

    if missing:
        print(
            "\nWARNING: Missing audit players:"
        )

        for name in missing:
            print(
                f"  - {name}"
            )

    # ========================================================
    # WRITE LIVE DATABASE
    # ========================================================

    write_json(
        LIVE_FILE,
        merged,
    )

    # ========================================================
    # META
    # ========================================================

    unique_players = {
        normalize_name(
            era[
                "name"
            ]
        )
        for era
        in merged
    }

    decades = sorted(
        {
            era[
                "decade"
            ]
            for era
            in merged
        }
    )

    franchises = sorted(
        {
            franchise_key(
                era[
                    "team_abbrev"
                ]
            )
            for era
            in merged
        }
    )

    standard = sum(
        1
        for era
        in merged
        if era[
            "eligibility"
        ]
        == "STANDARD"
    )

    metadata = {
        "database_version":
            "HOOPTHEORY_ALL_TIME_V1",

        "generated_at":
            datetime.now(
                timezone.utc
            ).isoformat(),

        "legacy_source_records":
            len(
                legacy
            ),

        "modern_source_records":
            len(
                modern
            ),

        "cross_boundary_groups_merged":
            overlap_groups,

        "final_player_eras":
            len(
                merged
            ),

        "unique_players":
            len(
                unique_players
            ),

        "standard_eligible_eras":
            standard,

        "decades":
            decades,

        "franchises":
            franchises,

        "audit":
            audit,

        "notes": [
            (
                "Legacy and modern records are merged by "
                "normalized player name, canonical franchise, "
                "and decade."
            ),
            (
                "Historical team names and abbreviations are "
                "preserved for display."
            ),
            (
                "Canonical franchise identity is stored "
                "separately when records cross historical "
                "franchise names."
            ),
            (
                "The original modern player-era database is "
                "preserved in the backups directory."
            ),
            (
                "Player ratings have not yet undergone the "
                "planned all-time calibration pass."
            ),
        ],
    }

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
        " MERGE COMPLETE\n"
        "========================================"
    )

    print(
        f"\nUnique players: "
        f"{len(unique_players):,}"
    )

    print(
        f"Final player eras: "
        f"{len(merged):,}"
    )

    print(
        f"Standard eligible: "
        f"{standard:,}"
    )

    print(
        f"Decades: "
        f"{', '.join(decades)}"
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
                f"peak {match['peak']} | "
                f"overall {match['overall']} | "
                f"{match['source']}"
            )

    print(
        "\nLive database:"
    )

    print(
        LIVE_FILE
    )

    print(
        "\nModern backup:"
    )

    print(
        MODERN_BACKUP_FILE
    )


if __name__ == "__main__":
    main()