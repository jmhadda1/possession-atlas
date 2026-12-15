from __future__ import annotations

import json
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


# ============================================================
# HOOPTHEORY PLAYER METADATA JOIN
# ============================================================
#
# PURPOSE
#
# Correctly combine:
#
#   ACTUAL MODERN PLAYER-SEASONS
#       data/generated/player-seasons.json
#
#   NBA PLAYERINDEX METADATA
#       data/generated/player-positions.json
#
#   LEGACY PLAYER-SEASONS
#       data/generated/legacy-player-seasons.json
#
# IMPORTANT
#
# player-positions.json is NOT treated as a historical
# player-season source.
#
# We learned that PlayerIndex returned players for seasons in
# which they did not actually play.
#
# Therefore:
#
#   - PlayerIndex season is IGNORED.
#   - PlayerIndex team is IGNORED.
#   - Actual season/team comes ONLY from player-seasons.json.
#
# PlayerIndex contributes only:
#
#   - listed broad position
#   - height
#   - height_inches
#   - weight
#
# Legacy records retain their historical Pos values.
#
# OUTPUTS
#
#   data/generated/player-seasons-profiled.json
#   data/generated/player-metadata.json
#   data/generated/player-metadata-join-meta.json
#
# NO EXISTING DATABASE IS OVERWRITTEN.
#
# ============================================================


ROOT = Path(__file__).resolve().parents[2]

GENERATED_DIR = (
    ROOT
    / "data"
    / "generated"
)

MODERN_SEASONS_FILE = (
    GENERATED_DIR
    / "player-seasons.json"
)

LEGACY_SEASONS_FILE = (
    GENERATED_DIR
    / "legacy-player-seasons.json"
)

PLAYER_INDEX_FILE = (
    GENERATED_DIR
    / "player-positions.json"
)

OUTPUT_SEASONS_FILE = (
    GENERATED_DIR
    / "player-seasons-profiled.json"
)

OUTPUT_METADATA_FILE = (
    GENERATED_DIR
    / "player-metadata.json"
)

META_FILE = (
    GENERATED_DIR
    / "player-metadata-join-meta.json"
)


# ============================================================
# DATA CUTOFF
# ============================================================
#
# 2025 = 2025-26.
#
# 2026-27 is intentionally excluded from the historical
# database until we deliberately decide to include it.
#
# ============================================================

MAX_SEASON_START = 2025


# ============================================================
# AUDIT IDS
# ============================================================

AUDIT_PLAYERS = {
    "201939": "Stephen Curry",
    "203999": "Nikola Jokic",
    "2544": "LeBron James",
    "203507": "Giannis Antetokounmpo",
    "201142": "Kevin Durant",
    "977": "Kobe Bryant",
    "1495": "Tim Duncan",
    "406": "Shaquille O'Neal",
    "1717": "Dirk Nowitzki",
    "708": "Kevin Garnett",
}


# ============================================================
# HELPERS
# ============================================================

def load_json(
    path: Path,
) -> list[dict[str, Any]]:

    if not path.exists():
        raise FileNotFoundError(
            f"Missing required file: {path}"
        )

    with path.open(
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
            f"{path.name} must contain a JSON array."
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


def clean_string(
    value: Any,
) -> str | None:

    if value is None:
        return None

    text = str(
        value
    ).strip()

    if not text:
        return None

    if text.lower() in {
        "none",
        "null",
        "nan",
    }:
        return None

    return text


def safe_int(
    value: Any,
) -> int | None:

    if value is None:
        return None

    try:
        return int(
            float(
                value
            )
        )

    except (
        TypeError,
        ValueError,
    ):
        return None


def parse_season_start(
    record: dict[str, Any],
) -> int | None:

    direct = safe_int(
        record.get(
            "season_start"
        )
    )

    if direct is not None:
        return direct

    season = clean_string(
        record.get(
            "season"
        )
    )

    if season:

        try:
            return int(
                season[:4]
            )

        except (
            TypeError,
            ValueError,
        ):
            pass

    season_end = safe_int(
        record.get(
            "season_end_year"
        )
    )

    if season_end is not None:
        return (
            season_end - 1
        )

    return None


# ============================================================
# POSITION NORMALIZATION
# ============================================================

def normalize_modern_position(
    value: Any,
) -> str | None:

    text = clean_string(
        value
    )

    if text is None:
        return None

    text = (
        text
        .upper()
        .replace(" ", "")
        .replace("/", "-")
        .replace("\\", "-")
    )

    aliases = {
        "GUARD": "G",
        "FORWARD": "F",
        "CENTER": "C",

        "GUARD-FORWARD": "G-F",
        "FORWARD-GUARD": "F-G",

        "FORWARD-CENTER": "F-C",
        "CENTER-FORWARD": "C-F",
    }

    return aliases.get(
        text,
        text,
    )


def normalize_legacy_position(
    value: Any,
) -> str | None:

    text = clean_string(
        value
    )

    if text is None:
        return None

    return (
        text
        .upper()
        .replace("/", "-")
        .replace("\\", "-")
        .replace(" ", "")
    )


def position_family(
    position: str | None,
) -> str:

    if not position:
        return "UNKNOWN"

    value = (
        position
        .upper()
        .strip()
    )

    # Modern broad labels.

    if value == "G":
        return "GUARD"

    if value == "F":
        return "FORWARD"

    if value == "C":
        return "CENTER"

    if value in {
        "G-F",
        "F-G",
    }:
        return "GUARD_FORWARD"

    if value in {
        "F-C",
        "C-F",
    }:
        return "FORWARD_CENTER"

    # Legacy specific labels.

    pieces = {
        piece
        for piece
        in value.split("-")
        if piece
    }

    if pieces == {"PG"}:
        return "GUARD"

    if pieces == {"SG"}:
        return "GUARD"

    if pieces == {"SF"}:
        return "WING"

    if pieces == {"PF"}:
        return "FORWARD_BIG"

    if pieces == {"C"}:
        return "CENTER"

    if (
        "PG" in pieces
        or "SG" in pieces
    ) and (
        "SF" in pieces
        or "PF" in pieces
    ):
        return "GUARD_FORWARD"

    if (
        "SF" in pieces
        and "PF" in pieces
    ):
        return "WING_FORWARD"

    if (
        "PF" in pieces
        and "C" in pieces
    ):
        return "FORWARD_CENTER"

    if "C" in pieces:
        return "CENTER"

    if "PF" in pieces:
        return "FORWARD_BIG"

    if "SF" in pieces:
        return "WING"

    if (
        "PG" in pieces
        or "SG" in pieces
    ):
        return "GUARD"

    return "UNKNOWN"


# ============================================================
# MODE / CONSENSUS
# ============================================================
#
# PlayerIndex was downloaded repeatedly across seasons.
#
# Because those requested seasons were NOT valid historical
# snapshots, we collapse all records for a PERSON_ID and use
# only stable player metadata.
#
# Team and season are never used here.
#
# ============================================================

def consensus_value(
    values: list[Any],
) -> tuple[
    Any | None,
    float,
    dict[str, int],
]:

    cleaned = [
        value
        for value in values
        if value is not None
        and str(value).strip() != ""
    ]

    if not cleaned:

        return (
            None,
            0.0,
            {},
        )

    counter = Counter(
        str(value)
        for value in cleaned
    )

    value, count = (
        counter.most_common(
            1
        )[0]
    )

    confidence = (
        count
        / len(cleaned)
    )

    return (
        value,
        confidence,
        dict(counter),
    )


# ============================================================
# BUILD PLAYERINDEX METADATA
# ============================================================

def build_modern_metadata(
    rows: list[
        dict[str, Any]
    ],
) -> tuple[
    dict[
        str,
        dict[str, Any]
    ],
    list[
        dict[str, Any]
    ],
]:

    grouped: dict[
        str,
        list[
            dict[str, Any]
        ],
    ] = defaultdict(list)

    for row in rows:

        player_id = clean_string(
            row.get(
                "player_id"
            )
        )

        if not player_id:
            continue

        grouped[
            player_id
        ].append(
            row
        )

    metadata = {}

    conflicts = []

    for player_id, records in (
        grouped.items()
    ):

        names = [
            clean_string(
                row.get(
                    "name"
                )
            )
            for row
            in records
        ]

        positions = [
            normalize_modern_position(
                row.get(
                    "position"
                )
            )
            for row
            in records
        ]

        heights = [
            clean_string(
                row.get(
                    "height"
                )
            )
            for row
            in records
        ]

        height_inches = [
            safe_int(
                row.get(
                    "height_inches"
                )
            )
            for row
            in records
        ]

        weights = [
            safe_int(
                row.get(
                    "weight"
                )
            )
            for row
            in records
        ]

        (
            name,
            name_confidence,
            name_values,
        ) = consensus_value(
            names
        )

        (
            position,
            position_confidence,
            position_values,
        ) = consensus_value(
            positions
        )

        (
            height,
            height_confidence,
            height_values,
        ) = consensus_value(
            heights
        )

        (
            height_inches_value,
            height_inches_confidence,
            height_inches_values,
        ) = consensus_value(
            height_inches
        )

        (
            weight,
            weight_confidence,
            weight_values,
        ) = consensus_value(
            weights
        )

        position = (
            normalize_modern_position(
                position
            )
        )

        height_inches_final = (
            safe_int(
                height_inches_value
            )
        )

        weight_final = (
            safe_int(
                weight
            )
        )

        record = {
            "player_id":
                player_id,

            "name":
                name,

            "listed_position":
                position,

            "position_family":
                position_family(
                    position
                ),

            "height":
                height,

            "height_inches":
                height_inches_final,

            "weight":
                weight_final,

            "source":
                "NBA_STATS_PLAYER_INDEX_METADATA",

            "metadata_confidence": {
                "name":
                    round(
                        name_confidence,
                        4,
                    ),

                "position":
                    round(
                        position_confidence,
                        4,
                    ),

                "height":
                    round(
                        height_confidence,
                        4,
                    ),

                "height_inches":
                    round(
                        height_inches_confidence,
                        4,
                    ),

                "weight":
                    round(
                        weight_confidence,
                        4,
                    ),
            },

            "source_record_count":
                len(
                    records
                ),
        }

        metadata[
            player_id
        ] = record

        # Flag genuine disagreements.
        #
        # We do NOT consider repeated identical values a
        # problem.

        if (
            len(
                position_values
            ) > 1
            or len(
                height_values
            ) > 1
            or len(
                weight_values
            ) > 1
        ):

            conflicts.append({
                "player_id":
                    player_id,

                "name":
                    name,

                "position_values":
                    position_values,

                "height_values":
                    height_values,

                "weight_values":
                    weight_values,
            })

    return (
        metadata,
        conflicts,
    )


# ============================================================
# PROFILE MODERN SEASONS
# ============================================================

def profile_modern_seasons(
    seasons: list[
        dict[str, Any]
    ],
    metadata: dict[
        str,
        dict[str, Any]
    ],
) -> tuple[
    list[
        dict[str, Any]
    ],
    dict[str, int],
]:

    output = []

    stats = {
        "input":
            len(
                seasons
            ),

        "after_cutoff":
            0,

        "output":
            0,

        "metadata_matched":
            0,

        "metadata_unmatched":
            0,

        "known_position":
            0,

        "unknown_position":
            0,
    }

    for season in seasons:

        start = (
            parse_season_start(
                season
            )
        )

        if (
            start is not None
            and start
            > MAX_SEASON_START
        ):

            stats[
                "after_cutoff"
            ] += 1

            continue

        record = dict(
            season
        )

        player_id = clean_string(
            season.get(
                "player_id"
            )
        )

        player_meta = (
            metadata.get(
                player_id
            )
            if player_id
            else None
        )

        if player_meta:

            stats[
                "metadata_matched"
            ] += 1

            listed_position = (
                player_meta[
                    "listed_position"
                ]
            )

            record[
                "position"
            ] = listed_position

            record[
                "position_family"
            ] = (
                player_meta[
                    "position_family"
                ]
            )

            record[
                "height"
            ] = (
                player_meta[
                    "height"
                ]
            )

            record[
                "height_inches"
            ] = (
                player_meta[
                    "height_inches"
                ]
            )

            record[
                "weight"
            ] = (
                player_meta[
                    "weight"
                ]
            )

            record[
                "profile_source"
            ] = (
                "NBA_STATS_PLAYER_INDEX_METADATA"
            )

            record[
                "profile_confidence"
            ] = (
                player_meta[
                    "metadata_confidence"
                ]
            )

        else:

            stats[
                "metadata_unmatched"
            ] += 1

            record[
                "position"
            ] = None

            record[
                "position_family"
            ] = "UNKNOWN"

            record[
                "height"
            ] = None

            record[
                "height_inches"
            ] = None

            record[
                "weight"
            ] = None

            record[
                "profile_source"
            ] = None

            record[
                "profile_confidence"
            ] = None

        if record[
            "position"
        ]:

            stats[
                "known_position"
            ] += 1

        else:

            stats[
                "unknown_position"
            ] += 1

        record[
            "source"
        ] = (
            record.get(
                "source"
            )
            or "MODERN"
        )

        output.append(
            record
        )

        stats[
            "output"
        ] += 1

    return (
        output,
        stats,
    )


# ============================================================
# PROFILE LEGACY SEASONS
# ============================================================

def profile_legacy_seasons(
    seasons: list[
        dict[str, Any]
    ],
) -> tuple[
    list[
        dict[str, Any]
    ],
    dict[str, int],
]:

    output = []

    stats = {
        "input":
            len(
                seasons
            ),

        "output":
            0,

        "known_position":
            0,

        "unknown_position":
            0,
    }

    for season in seasons:

        record = dict(
            season
        )

        position = (
            normalize_legacy_position(
                season.get(
                    "position"
                )
            )
        )

        record[
            "position"
        ] = position

        record[
            "position_family"
        ] = (
            position_family(
                position
            )
        )

        record[
            "profile_source"
        ] = (
            "LEGACY_HISTORICAL_POSITION"
        )

        record[
            "profile_confidence"
        ] = {
            "position":
                (
                    1.0
                    if position
                    else 0.0
                )
        }

        record[
            "source"
        ] = (
            record.get(
                "source"
            )
            or "LEGACY"
        )

        if position:

            stats[
                "known_position"
            ] += 1

        else:

            stats[
                "unknown_position"
            ] += 1

        output.append(
            record
        )

        stats[
            "output"
        ] += 1

    return (
        output,
        stats,
    )


# ============================================================
# AUDIT
# ============================================================

def audit_modern_players(
    seasons: list[
        dict[str, Any]
    ],
) -> dict[
    str,
    dict[str, Any]
]:

    grouped: dict[
        str,
        list[
            dict[str, Any]
        ],
    ] = defaultdict(list)

    for season in seasons:

        player_id = clean_string(
            season.get(
                "player_id"
            )
        )

        if player_id in AUDIT_PLAYERS:

            grouped[
                player_id
            ].append(
                season
            )

    output = {}

    for player_id, expected_name in (
        AUDIT_PLAYERS.items()
    ):

        records = grouped.get(
            player_id,
            [],
        )

        records.sort(
            key=lambda row:
                parse_season_start(
                    row
                )
                or 0
        )

        output[
            expected_name
        ] = {
            "player_id":
                player_id,

            "actual_season_count":
                len(
                    records
                ),

            "first_season":
                (
                    records[0].get(
                        "season"
                    )
                    if records
                    else None
                ),

            "last_season":
                (
                    records[-1].get(
                        "season"
                    )
                    if records
                    else None
                ),

            "position":
                (
                    records[-1].get(
                        "position"
                    )
                    if records
                    else None
                ),

            "position_family":
                (
                    records[-1].get(
                        "position_family"
                    )
                    if records
                    else None
                ),

            "height":
                (
                    records[-1].get(
                        "height"
                    )
                    if records
                    else None
                ),

            "weight":
                (
                    records[-1].get(
                        "weight"
                    )
                    if records
                    else None
                ),

            "teams":
                sorted(
                    {
                        str(
                            row.get(
                                "team_abbrev"
                            )
                        )
                        for row
                        in records
                        if row.get(
                            "team_abbrev"
                        )
                    }
                ),

            "seasons": [
                row.get(
                    "season"
                )
                for row
                in records
            ],
        }

    return output


# ============================================================
# MAIN
# ============================================================

def main() -> None:

    print(
        "\n"
        "========================================\n"
        " HOOPTHEORY PLAYER METADATA JOIN\n"
        "========================================"
    )

    modern_seasons = load_json(
        MODERN_SEASONS_FILE
    )

    legacy_seasons = load_json(
        LEGACY_SEASONS_FILE
    )

    player_index_rows = load_json(
        PLAYER_INDEX_FILE
    )

    print(
        f"\nModern actual player-seasons: "
        f"{len(modern_seasons):,}"
    )

    print(
        f"Legacy actual player-seasons: "
        f"{len(legacy_seasons):,}"
    )

    print(
        f"PlayerIndex metadata rows: "
        f"{len(player_index_rows):,}"
    )

    # ========================================================
    # COLLAPSE PLAYERINDEX TO PLAYER-LEVEL METADATA
    # ========================================================

    (
        modern_metadata,
        metadata_conflicts,
    ) = build_modern_metadata(
        player_index_rows
    )

    print(
        f"\nUnique NBA player metadata records: "
        f"{len(modern_metadata):,}"
    )

    print(
        f"Metadata conflicts flagged: "
        f"{len(metadata_conflicts):,}"
    )

    # ========================================================
    # PROFILE ACTUAL SEASONS
    # ========================================================

    (
        profiled_modern,
        modern_stats,
    ) = profile_modern_seasons(
        modern_seasons,
        modern_metadata,
    )

    (
        profiled_legacy,
        legacy_stats,
    ) = profile_legacy_seasons(
        legacy_seasons
    )

    combined = (
        profiled_legacy
        + profiled_modern
    )

    # ========================================================
    # PLAYER METADATA OUTPUT
    # ========================================================

    metadata_output = sorted(
        modern_metadata.values(),
        key=lambda row: (
            str(
                row.get(
                    "name"
                )
                or ""
            ),
            row[
                "player_id"
            ],
        ),
    )

    # ========================================================
    # AUDIT
    # ========================================================

    audit = audit_modern_players(
        profiled_modern
    )

    # ========================================================
    # SUMMARY
    # ========================================================

    known_positions = sum(
        1
        for row
        in combined
        if row.get(
            "position"
        )
    )

    unknown_positions = (
        len(combined)
        - known_positions
    )

    position_families = Counter(
        row.get(
            "position_family",
            "UNKNOWN",
        )
        for row
        in combined
    )

    output_meta = {
        "version":
            "HOOPTHEORY_PLAYER_METADATA_JOIN_V1",

        "generated_at":
            datetime.now(
                timezone.utc
            ).isoformat(),

        "season_cutoff_start_year":
            MAX_SEASON_START,

        "modern":
            modern_stats,

        "legacy":
            legacy_stats,

        "combined_player_seasons":
            len(
                combined
            ),

        "known_position_records":
            known_positions,

        "unknown_position_records":
            unknown_positions,

        "position_families":
            dict(
                position_families
            ),

        "unique_modern_player_metadata":
            len(
                modern_metadata
            ),

        "metadata_conflict_count":
            len(
                metadata_conflicts
            ),

        "metadata_conflicts":
            metadata_conflicts,

        "audit":
            audit,

        "notes": [
            (
                "Actual season and team membership comes only "
                "from the existing HoopTheory player-season "
                "databases."
            ),
            (
                "NBA PlayerIndex requested-season and team "
                "fields are intentionally ignored."
            ),
            (
                "NBA PlayerIndex contributes player-level "
                "listed position, height and weight only."
            ),
            (
                "Modern metadata is joined by NBA PERSON_ID."
            ),
            (
                "Legacy historical position is retained from "
                "the legacy player-season source."
            ),
            (
                "Position is never inferred from height, "
                "weight or statistical production."
            ),
            (
                "2026-27 and later seasons are excluded."
            ),
        ],
    }

    # ========================================================
    # WRITE
    # ========================================================

    print(
        "\nWriting profiled databases..."
    )

    write_json(
        OUTPUT_SEASONS_FILE,
        combined,
    )

    write_json(
        OUTPUT_METADATA_FILE,
        metadata_output,
    )

    write_json(
        META_FILE,
        output_meta,
    )

    # ========================================================
    # REPORT
    # ========================================================

    print(
        "\n"
        "========================================\n"
        " METADATA JOIN COMPLETE\n"
        "========================================"
    )

    print(
        f"\nCombined actual player-seasons: "
        f"{len(combined):,}"
    )

    print(
        f"Known positions: "
        f"{known_positions:,}"
    )

    print(
        f"Unknown positions: "
        f"{unknown_positions:,}"
    )

    print(
        "\nModern join:"
    )

    print(
        f"  Input seasons: "
        f"{modern_stats['input']:,}"
    )

    print(
        f"  Removed after cutoff: "
        f"{modern_stats['after_cutoff']:,}"
    )

    print(
        f"  Metadata matched: "
        f"{modern_stats['metadata_matched']:,}"
    )

    print(
        f"  Metadata unmatched: "
        f"{modern_stats['metadata_unmatched']:,}"
    )

    print(
        "\nLegacy:"
    )

    print(
        f"  Seasons: "
        f"{legacy_stats['output']:,}"
    )

    print(
        f"  Known positions: "
        f"{legacy_stats['known_position']:,}"
    )

    print(
        f"  Unknown positions: "
        f"{legacy_stats['unknown_position']:,}"
    )

    print(
        "\nPOSITION FAMILIES"
    )

    for family, count in sorted(
        position_families.items()
    ):

        print(
            f"  {family:<18} "
            f"{count:,}"
        )

    print(
        "\n"
        "========================================"
    )

    print(
        " MODERN STAR AUDIT"
    )

    print(
        "========================================"
    )

    for name in AUDIT_PLAYERS.values():

        row = audit[
            name
        ]

        print(
            f"\n{name}"
        )

        print(
            f"  Actual seasons: "
            f"{row['actual_season_count']}"
        )

        print(
            f"  First: "
            f"{row['first_season']}"
        )

        print(
            f"  Last:  "
            f"{row['last_season']}"
        )

        print(
            f"  Teams: "
            f"{', '.join(row['teams'])}"
        )

        print(
            f"  Position: "
            f"{row['position']}"
        )

        print(
            f"  Family: "
            f"{row['position_family']}"
        )

        print(
            f"  Size: "
            f"{row['height']} / "
            f"{row['weight']} lbs"
        )

    print(
        "\nOutputs:"
    )

    print(
        OUTPUT_SEASONS_FILE
    )

    print(
        OUTPUT_METADATA_FILE
    )

    print(
        META_FILE
    )

    print(
        "\nNo existing HoopTheory database "
        "was overwritten."
    )


if __name__ == "__main__":
    main()