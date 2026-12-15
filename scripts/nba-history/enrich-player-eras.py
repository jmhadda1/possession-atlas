from __future__ import annotations

import json
import math
import unicodedata
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


# ============================================================
# HOOPTHEORY PLAYER-ERA ENRICHMENT
# ============================================================
#
# PURPOSE
#
# Add factual player-season information back onto the merged
# player-era database BEFORE Rating Engine V2.2.
#
# INPUTS
#
#   data/generated/player-eras-v2-1.json
#   data/generated/player-seasons.json
#   data/generated/legacy-player-seasons.json
#
# OUTPUTS
#
#   data/generated/player-eras-enriched.json
#   data/generated/player-era-enrichment-meta.json
#
# IMPORTANT
#
#   - Does NOT overwrite the live player-eras.json.
#   - Does NOT change V1/V2/V2.1 ratings.
#   - Does NOT guess position from ratings.
#   - Uses player-season records as the source of position.
#   - Removes season records later than the configured cutoff.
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
    / "player-eras-v2-1.json"
)

MODERN_SEASON_FILE = (
    GENERATED_DIR
    / "player-seasons.json"
)

LEGACY_SEASON_FILE = (
    GENERATED_DIR
    / "legacy-player-seasons.json"
)

OUTPUT_FILE = (
    GENERATED_DIR
    / "player-eras-enriched.json"
)

META_FILE = (
    GENERATED_DIR
    / "player-era-enrichment-meta.json"
)


# ============================================================
# DATA CUTOFF
# ============================================================
#
# We do not want partial / future 2026-27 records contaminating
# the historical game database yet.
#
# 2025 means 2025-26 is the latest allowed season.
#
# When you intentionally want to add 2026-27 later, change this
# after the season/source is trustworthy.
#
# ============================================================

MAX_SEASON_START = 2025


# ============================================================
# HELPERS
# ============================================================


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


def safe_int(
    value: Any,
) -> int | None:

    number = safe_float(
        value
    )

    if number is None:
        return None

    return int(
        round(
            number
        )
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


def franchise_key(
    team: str,
) -> str:

    team = (
        team
        .strip()
        .upper()
    )

    aliases = {
        # Warriors
        "PHW": "GSW",
        "SFW": "GSW",
        "GSW": "GSW",

        # Lakers
        "MNL": "LAL",
        "LAL": "LAL",

        # Hawks
        "TRI": "ATL",
        "MLH": "ATL",
        "STL": "ATL",
        "ATL": "ATL",

        # Kings
        "ROC": "SAC",
        "CIN": "SAC",
        "KCO": "SAC",
        "KCK": "SAC",
        "SAC": "SAC",

        # Wizards / Bullets
        "CHP": "WAS",
        "CHZ": "WAS",
        "BAL": "WAS",
        "BLB": "WAS",
        "CAP": "WAS",
        "WSB": "WAS",
        "WAS": "WAS",

        # Pistons
        "FTW": "DET",
        "DET": "DET",

        # 76ers
        "SYR": "PHI",
        "PHI": "PHI",

        # Rockets
        "SDR": "HOU",
        "HOU": "HOU",

        # Clippers
        "BUF": "LAC",
        "SDC": "LAC",
        "LAC": "LAC",

        # Nets
        "NYA": "BRK",
        "NJA": "BRK",
        "NYN": "BRK",
        "NJN": "BRK",
        "BRK": "BRK",
        "BKN": "BRK",

        # Thunder / Sonics
        "SEA": "OKC",
        "OKC": "OKC",

        # Jazz
        "NOJ": "UTA",
        "UTA": "UTA",

        # Grizzlies
        "VAN": "MEM",
        "MEM": "MEM",

        # Pelicans
        "NOH": "NOP",
        "NOK": "NOP",
        "NOP": "NOP",

        # Hornets
        "CHH": "CHA",
        "CHA": "CHA",
        "CHO": "CHA",

        # Suns
        "PHO": "PHX",
        "PHX": "PHX",
    }

    return aliases.get(
        team,
        team,
    )


def decade_label(
    season_start: int,
) -> str:

    decade = (
        season_start
        // 10
    ) * 10

    return f"{decade}s"


def parse_season_start(
    season: str,
) -> int | None:

    if not season:
        return None

    text = str(
        season
    ).strip()

    try:
        return int(
            text[:4]
        )

    except (
        TypeError,
        ValueError,
    ):
        return None


# ============================================================
# POSITION NORMALIZATION
# ============================================================


def normalize_position(
    position: Any,
) -> str | None:

    if position is None:
        return None

    text = (
        str(position)
        .upper()
        .strip()
        .replace(" ", "")
    )

    if not text:
        return None

    # Normalize separators.

    text = (
        text
        .replace("/", "-")
        .replace("\\", "-")
        .replace("_", "-")
    )

    pieces = [
        piece
        for piece
        in text.split("-")
        if piece
    ]

    valid = {
        "PG",
        "SG",
        "SF",
        "PF",
        "C",
        "G",
        "F",
    }

    cleaned = []

    for piece in pieces:

        if piece in valid:
            cleaned.append(
                piece
            )

    if not cleaned:

        # Handle compact values if they appear.

        if text in valid:
            return text

        return None

    # Remove duplicates while preserving order.

    unique = []

    for piece in cleaned:

        if piece not in unique:
            unique.append(
                piece
            )

    return "-".join(
        unique
    )


def position_group(
    position: str | None,
) -> str:

    if not position:
        return "UNKNOWN"

    pieces = set(
        position.split("-")
    )

    # Pure center.

    if pieces == {"C"}:
        return "BIG"

    # PF/C frontcourt.

    if (
        "C" in pieces
        and "PF" in pieces
    ):
        return "FORWARD_BIG"

    # Other center hybrids remain big.

    if "C" in pieces:
        return "BIG"

    # Pure point guard.

    if pieces == {"PG"}:
        return "GUARD"

    # Guard hybrids.

    if (
        pieces
        & {
            "PG",
            "SG",
            "G",
        }
    ) and (
        pieces
        & {
            "SF",
            "F",
        }
    ):
        return "GUARD_WING"

    if pieces <= {
        "PG",
        "SG",
        "G",
    }:
        return "GUARD"

    # Wing/forward hybrids.

    if (
        "SF" in pieces
        and "PF" in pieces
    ):
        return "WING_FORWARD"

    if pieces <= {
        "SF",
        "F",
    }:
        return "WING"

    if pieces <= {
        "PF",
        "F",
    }:
        return "FORWARD_BIG"

    if "PF" in pieces:
        return "FORWARD_BIG"

    if "SF" in pieces:
        return "WING"

    return "UNKNOWN"


# ============================================================
# RELIABILITY
# ============================================================


def sample_reliability(
    minutes: float,
    games: float,
) -> float:

    minute_component = (
        minutes
        / (
            minutes
            + 550
        )
        if minutes > 0
        else 0
    )

    game_component = (
        games
        / (
            games
            + 12
        )
        if games > 0
        else 0
    )

    value = (
        minute_component
        * 0.75
        +
        game_component
        * 0.25
    )

    return max(
        0.15,
        min(
            0.98,
            value,
        ),
    )


# ============================================================
# LOAD JSON
# ============================================================


def load_json(
    path: Path,
) -> list[
    dict[str, Any]
]:

    if not path.exists():

        raise FileNotFoundError(
            f"Missing file: {path}"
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
            f"{path.name} must contain an array."
        )

    return data


# ============================================================
# CLEAN SEASON RECORD
# ============================================================


def clean_season(
    record: dict[str, Any],
    source: str,
) -> dict[str, Any] | None:

    name = str(
        record.get(
            "name",
            ""
        )
    ).strip()

    team = str(
        record.get(
            "team_abbrev",
            ""
        )
    ).strip().upper()

    season = str(
        record.get(
            "season",
            ""
        )
    ).strip()

    season_start = (
        safe_int(
            record.get(
                "season_start"
            )
        )
    )

    if season_start is None:

        season_start = (
            parse_season_start(
                season
            )
        )

    if (
        not name
        or not team
        or season_start is None
    ):

        return None

    if (
        season_start
        > MAX_SEASON_START
    ):

        return None

    position = (
        normalize_position(
            record.get(
                "position"
            )
        )
    )

    games = (
        safe_float(
            record.get(
                "games"
            )
        )
        or 0
    )

    minutes = (
        safe_float(
            record.get(
                "minutes"
            )
        )
        or 0
    )

    return {
        "name":
            name,

        "normalized_name":
            normalize_name(
                name
            ),

        "team_abbrev":
            team,

        "franchise_id":
            franchise_key(
                team
            ),

        "season":
            season,

        "season_start":
            season_start,

        "decade":
            decade_label(
                season_start
            ),

        "position":
            position,

        "position_group":
            position_group(
                position
            ),

        "games":
            games,

        "minutes":
            minutes,

        "stats":
            record.get(
                "stats",
                {}
            ),

        "ratings":
            record.get(
                "ratings",
                {}
            ),

        "tendencies":
            record.get(
                "tendencies",
                {}
            ),

        "roles":
            record.get(
                "roles",
                []
            ),

        "source":
            source,
    }


# ============================================================
# SEASON INDEX
# ============================================================


def build_season_index(
    modern:
        list[dict[str, Any]],
    legacy:
        list[dict[str, Any]],
) -> tuple[
    dict[
        tuple[
            str,
            str,
            str,
        ],
        list[
            dict[str, Any]
        ],
    ],
    dict[str, int],
]:

    index = defaultdict(
        list
    )

    stats = {
        "modern_loaded":
            len(modern),

        "legacy_loaded":
            len(legacy),

        "accepted":
            0,

        "invalid":
            0,

        "after_cutoff":
            0,
    }

    for source, records in [
        (
            "MODERN",
            modern,
        ),
        (
            "LEGACY",
            legacy,
        ),
    ]:

        for record in records:

            raw_season = str(
                record.get(
                    "season",
                    ""
                )
            )

            start = (
                safe_int(
                    record.get(
                        "season_start"
                    )
                )
            )

            if start is None:

                start = (
                    parse_season_start(
                        raw_season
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

            cleaned = (
                clean_season(
                    record,
                    source,
                )
            )

            if cleaned is None:

                stats[
                    "invalid"
                ] += 1

                continue

            key = (
                cleaned[
                    "normalized_name"
                ],

                cleaned[
                    "franchise_id"
                ],

                cleaned[
                    "decade"
                ],
            )

            index[
                key
            ].append(
                cleaned
            )

            stats[
                "accepted"
            ] += 1

    return (
        index,
        stats,
    )


# ============================================================
# DOMINANT POSITION
# ============================================================


def dominant_position(
    seasons:
        list[
            dict[str, Any]
        ],
) -> tuple[
    str | None,
    str,
]:

    weights = defaultdict(
        float
    )

    for season in seasons:

        position = (
            season.get(
                "position"
            )
        )

        if not position:
            continue

        weight = max(
            float(
                season.get(
                    "minutes",
                    0,
                )
                or 0
            ),
            1,
        )

        weights[
            position
        ] += weight

    if not weights:

        return (
            None,
            "UNKNOWN",
        )

    position = max(
        weights,
        key=weights.get,
    )

    return (
        position,
        position_group(
            position
        ),
    )


# ============================================================
# PEAK SEASON
# ============================================================


def season_impact_proxy(
    season: dict[str, Any],
) -> float:

    ratings = (
        season.get(
            "ratings",
            {}
        )
    )

    overall = (
        safe_float(
            ratings.get(
                "overall"
            )
        )
    )

    if overall is not None:
        return overall

    stats = (
        season.get(
            "stats",
            {}
        )
    )

    ppg = (
        safe_float(
            stats.get(
                "ppg"
            )
        )
        or 0
    )

    rpg = (
        safe_float(
            stats.get(
                "rpg"
            )
        )
        or 0
    )

    apg = (
        safe_float(
            stats.get(
                "apg"
            )
        )
        or 0
    )

    spg = (
        safe_float(
            stats.get(
                "spg"
            )
        )
        or 0
    )

    bpg = (
        safe_float(
            stats.get(
                "bpg"
            )
        )
        or 0
    )

    return (
        ppg
        + rpg * 0.7
        + apg * 0.8
        + spg * 1.5
        + bpg * 1.5
    )


def find_peak_season(
    seasons:
        list[
            dict[str, Any]
        ],
) -> dict[str, Any] | None:

    if not seasons:
        return None

    eligible = [
        season
        for season
        in seasons
        if (
            season[
                "games"
            ] >= 20
            and season[
                "minutes"
            ] >= 300
        )
    ]

    candidates = (
        eligible
        if eligible
        else seasons
    )

    return max(
        candidates,
        key=season_impact_proxy,
    )


# ============================================================
# ENRICH ERA
# ============================================================


def enrich_era(
    era: dict[str, Any],
    seasons:
        list[
            dict[str, Any]
        ],
) -> dict[str, Any]:

    output = dict(
        era
    )

    position, group = (
        dominant_position(
            seasons
        )
    )

    peak = (
        find_peak_season(
            seasons
        )
    )

    total_games = sum(
        float(
            season[
                "games"
            ]
        )
        for season in seasons
    )

    total_minutes = sum(
        float(
            season[
                "minutes"
            ]
        )
        for season in seasons
    )

    season_details = []

    for season in sorted(
        seasons,
        key=lambda item:
            item[
                "season_start"
            ],
    ):

        season_details.append({
            "season":
                season[
                    "season"
                ],

            "season_start":
                season[
                    "season_start"
                ],

            "team_abbrev":
                season[
                    "team_abbrev"
                ],

            "position":
                season[
                    "position"
                ],

            "position_group":
                season[
                    "position_group"
                ],

            "games":
                int(
                    round(
                        season[
                            "games"
                        ]
                    )
                ),

            "minutes":
                round(
                    season[
                        "minutes"
                    ],
                    1,
                ),

            "stats":
                season[
                    "stats"
                ],

            "ratings":
                season[
                    "ratings"
                ],

            "source":
                season[
                    "source"
                ],
        })

    output[
        "position"
    ] = position

    output[
        "position_group"
    ] = group

    output[
        "season_details"
    ] = season_details

    output[
        "data_quality"
    ] = {
        "season_records":
            len(
                seasons
            ),

        "sample_reliability":
            round(
                sample_reliability(
                    total_minutes,
                    total_games,
                ),
                4,
            ),

        "position_known":
            position
            is not None,

        "position_source":
            (
                "PLAYER_SEASON_MINUTES"
                if position
                is not None
                else "UNKNOWN"
            ),
    }

    if peak is not None:

        output[
            "peak_detail"
        ] = {
            "season":
                peak[
                    "season"
                ],

            "team_abbrev":
                peak[
                    "team_abbrev"
                ],

            "position":
                peak[
                    "position"
                ],

            "games":
                int(
                    round(
                        peak[
                            "games"
                        ]
                    )
                ),

            "minutes":
                round(
                    peak[
                        "minutes"
                    ],
                    1,
                ),

            "stats":
                peak[
                    "stats"
                ],

            "ratings":
                peak[
                    "ratings"
                ],

            "impact_proxy":
                round(
                    season_impact_proxy(
                        peak
                    ),
                    3,
                ),
        }

    else:

        output[
            "peak_detail"
        ] = None

    return output


# ============================================================
# MAIN ENRICHMENT
# ============================================================


def enrich_database(
    eras:
        list[
            dict[str, Any]
        ],
    season_index:
        dict[
            tuple[
                str,
                str,
                str,
            ],
            list[
                dict[str, Any]
            ],
        ],
) -> tuple[
    list[
        dict[str, Any]
    ],
    list[
        dict[str, Any]
    ],
]:

    enriched = []

    unmatched = []

    for era in eras:

        name = str(
            era.get(
                "name",
                ""
            )
        )

        team = str(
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

        key = (
            normalize_name(
                name
            ),

            franchise_key(
                team
            ),

            decade,
        )

        seasons = (
            season_index.get(
                key,
                []
            )
        )

        # Only use seasons explicitly represented by the era
        # when the era already has a season list.

        era_seasons = set(
            str(value)
            for value
            in era.get(
                "seasons",
                []
            )
        )

        if era_seasons:

            seasons = [
                season
                for season
                in seasons
                if season[
                    "season"
                ] in era_seasons
            ]

        if not seasons:

            unmatched.append({
                "name":
                    name,

                "team":
                    team,

                "decade":
                    decade,

                "id":
                    era.get(
                        "id"
                    ),
            })

            output = dict(
                era
            )

            output[
                "position"
            ] = None

            output[
                "position_group"
            ] = "UNKNOWN"

            output[
                "season_details"
            ] = []

            output[
                "peak_detail"
            ] = None

            output[
                "data_quality"
            ] = {
                "season_records":
                    0,

                "sample_reliability":
                    0.15,

                "position_known":
                    False,

                "position_source":
                    "UNKNOWN",
            }

            enriched.append(
                output
            )

            continue

        enriched.append(
            enrich_era(
                era,
                seasons,
            )
        )

    return (
        enriched,
        unmatched,
    )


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
    "Arvydas Sabonis",
]


def audit_players(
    eras:
        list[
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

        target = (
            normalize_name(
                name
            )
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

            matches.append({
                "team":
                    era.get(
                        "team_abbrev"
                    ),

                "decade":
                    era.get(
                        "decade"
                    ),

                "position":
                    era.get(
                        "position"
                    ),

                "position_group":
                    era.get(
                        "position_group"
                    ),

                "season_records":
                    era.get(
                        "data_quality",
                        {},
                    ).get(
                        "season_records"
                    ),

                "reliability":
                    era.get(
                        "data_quality",
                        {},
                    ).get(
                        "sample_reliability"
                    ),

                "peak":
                    (
                        era.get(
                            "peak_detail",
                            {}
                        )
                        or {}
                    ).get(
                        "season"
                    ),

                "seasons": [
                    detail[
                        "season"
                    ]
                    for detail
                    in era.get(
                        "season_details",
                        []
                    )
                ],
            })

        output[
            name
        ] = matches

    return output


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
        " HOOPTHEORY PLAYER-ERA ENRICHMENT\n"
        "========================================"
    )

    eras = load_json(
        ERA_FILE
    )

    modern = load_json(
        MODERN_SEASON_FILE
    )

    legacy = load_json(
        LEGACY_SEASON_FILE
    )

    print(
        f"\nPlayer eras: "
        f"{len(eras):,}"
    )

    print(
        f"Modern player-seasons: "
        f"{len(modern):,}"
    )

    print(
        f"Legacy player-seasons: "
        f"{len(legacy):,}"
    )

    season_index, index_stats = (
        build_season_index(
            modern,
            legacy,
        )
    )

    print(
        f"\nAccepted season records: "
        f"{index_stats['accepted']:,}"
    )

    print(
        f"Excluded after "
        f"{MAX_SEASON_START}-"
        f"{str(MAX_SEASON_START + 1)[-2:]}: "
        f"{index_stats['after_cutoff']:,}"
    )

    enriched, unmatched = (
        enrich_database(
            eras,
            season_index,
        )
    )

    # ========================================================
    # Remove eras with no valid seasons remaining after cutoff.
    #
    # This removes contaminated/future-only records such as
    # the suspicious 2026-27 records we identified.
    # ========================================================

    valid_enriched = [
        era
        for era
        in enriched
        if (
            era.get(
                "season_details"
            )
            or (
                era.get(
                    "source"
                )
                == "LEGACY"
                and era.get(
                    "data_quality",
                    {}
                ).get(
                    "season_records",
                    0,
                ) > 0
            )
        )
    ]

    removed_count = (
        len(enriched)
        - len(valid_enriched)
    )

    audit = audit_players(
        valid_enriched
    )

    position_groups = Counter(
        era.get(
            "position_group",
            "UNKNOWN",
        )
        for era
        in valid_enriched
    )

    unknown_positions = sum(
        1
        for era
        in valid_enriched
        if era.get(
            "position_group"
        )
        == "UNKNOWN"
    )

    metadata = {
        "version":
            "HOOPTHEORY_PLAYER_ERA_ENRICHMENT_V1",

        "generated_at":
            datetime.now(
                timezone.utc
            ).isoformat(),

        "season_cutoff":
            MAX_SEASON_START,

        "input_eras":
            len(
                eras
            ),

        "output_eras":
            len(
                valid_enriched
            ),

        "removed_no_valid_seasons":
            removed_count,

        "unmatched_before_filter":
            len(
                unmatched
            ),

        "unknown_positions":
            unknown_positions,

        "position_groups":
            dict(
                position_groups
            ),

        "season_index":
            index_stats,

        "star_audit":
            audit,

        "notes": [
            (
                "Positions come from player-season records, "
                "not from ratings."
            ),
            (
                "Dominant era position is weighted by minutes."
            ),
            (
                "Peak season is selected from player-season "
                "records using existing season rating when "
                "available."
            ),
            (
                "Future/partial records after the configured "
                "season cutoff are excluded."
            ),
            (
                "No player ratings are changed by this script."
            ),
        ],
    }

    print(
        "\nWriting enriched database..."
    )

    write_json(
        OUTPUT_FILE,
        valid_enriched,
    )

    write_json(
        META_FILE,
        metadata,
    )

    print(
        "\n"
        "========================================\n"
        " ENRICHMENT COMPLETE\n"
        "========================================"
    )

    print(
        f"\nOutput eras: "
        f"{len(valid_enriched):,}"
    )

    print(
        f"Removed eras with no valid "
        f"season records: "
        f"{removed_count:,}"
    )

    print(
        f"Unknown positions: "
        f"{unknown_positions:,}"
    )

    print(
        "\nPOSITION GROUPS"
    )

    for group, count in sorted(
        position_groups.items()
    ):

        print(
            f"  {group:<14} "
            f"{count:,}"
        )

    print(
        "\nSTAR POSITION AUDIT"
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
                f"POS {row['position']} | "
                f"{row['position_group']} | "
                f"peak {row['peak']} | "
                f"{row['season_records']} season records | "
                f"rel {row['reliability']}"
            )

    print(
        "\nEnriched database:"
    )

    print(
        OUTPUT_FILE
    )

    print(
        "\nOriginal V2.1 database remains unchanged:"
    )

    print(
        ERA_FILE
    )


if __name__ == "__main__":
    main()