from __future__ import annotations

import json
import random
import time
import unicodedata
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from nba_api.stats.endpoints import playerindex


# ============================================================
# HOOPTHEORY NBA PLAYER POSITION BUILDER
# ============================================================
#
# PURPOSE
#
# Build a deterministic season-by-season modern NBA position
# database using NBA Stats PlayerIndex.
#
# SOURCE FIELDS
#
#   PERSON_ID
#   PLAYER_FIRST_NAME
#   PLAYER_LAST_NAME
#   TEAM_ID
#   TEAM_ABBREVIATION
#   POSITION
#   HEIGHT
#   WEIGHT
#   FROM_YEAR
#   TO_YEAR
#
# OUTPUT
#
#   data/generated/player-positions.json
#   data/generated/player-positions-meta.json
#
# CACHE
#
#   data/cache/nba-player-index/
#       1996-97.json
#       1997-98.json
#       ...
#       2025-26.json
#
# DESIGN
#
# - NBA PERSON_ID is the primary identity.
# - Position is NEVER inferred from height or stats.
# - Height/weight are stored separately.
# - Every successful season is cached.
# - Failed requests retry with backoff.
# - Existing cache prevents unnecessary NBA Stats requests.
# - 2026-27 is intentionally excluded.
#
# ============================================================


ROOT = Path(__file__).resolve().parents[2]

GENERATED_DIR = (
    ROOT
    / "data"
    / "generated"
)

CACHE_DIR = (
    ROOT
    / "data"
    / "cache"
    / "nba-player-index"
)

OUTPUT_FILE = (
    GENERATED_DIR
    / "player-positions.json"
)

META_FILE = (
    GENERATED_DIR
    / "player-positions-meta.json"
)


# ============================================================
# SEASON RANGE
# ============================================================

FIRST_SEASON_START = 1996
LAST_SEASON_START = 2025


# ============================================================
# NETWORK SETTINGS
# ============================================================

MAX_RETRIES = 5

REQUEST_TIMEOUT = 60

MIN_DELAY_SECONDS = 1.5
MAX_DELAY_SECONDS = 3.0


# ============================================================
# AUDIT PLAYERS
# ============================================================

AUDIT_PLAYERS = {
    201939: "Stephen Curry",
    203999: "Nikola Jokic",
    2544: "LeBron James",
    203507: "Giannis Antetokounmpo",
    201142: "Kevin Durant",
    977: "Kobe Bryant",
    1495: "Tim Duncan",
    406: "Shaquille O'Neal",
    1717: "Dirk Nowitzki",
    708: "Kevin Garnett",
}


# ============================================================
# HELPERS
# ============================================================

def season_string(
    start_year: int,
) -> str:

    end_year = (
        start_year + 1
    )

    return (
        f"{start_year}-"
        f"{str(end_year)[-2:]}"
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


def parse_height_inches(
    value: Any,
) -> int | None:

    if value is None:
        return None

    text = str(
        value
    ).strip()

    if not text:
        return None

    if "-" not in text:
        return None

    try:

        feet_text, inches_text = (
            text.split(
                "-",
                1,
            )
        )

        feet = int(
            feet_text
        )

        inches = int(
            inches_text
        )

        return (
            feet * 12
            + inches
        )

    except (
        TypeError,
        ValueError,
    ):

        return None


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
        "nan",
        "none",
        "null",
    }:
        return None

    return text


# ============================================================
# POSITION NORMALIZATION
# ============================================================
#
# IMPORTANT:
#
# We preserve NBA's raw listed position AND provide a normalized
# broad category.
#
# We do NOT convert:
#
#   6'9" -> forward
#
# or:
#
#   high assists -> guard
#
# Position comes only from NBA Stats.
#
# ============================================================

def normalize_position(
    position: Any,
) -> str | None:

    text = clean_string(
        position
    )

    if text is None:
        return None

    value = (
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
        value,
        value,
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

    return "UNKNOWN"


# ============================================================
# CACHE
# ============================================================

def cache_path(
    season: str,
) -> Path:

    return (
        CACHE_DIR
        / f"{season}.json"
    )


def load_cached_season(
    season: str,
) -> list[
    dict[str, Any]
] | None:

    path = cache_path(
        season
    )

    if not path.exists():
        return None

    try:

        with path.open(
            "r",
            encoding="utf-8",
        ) as handle:

            payload = json.load(
                handle
            )

        if isinstance(
            payload,
            dict,
        ):

            rows = payload.get(
                "rows"
            )

        else:

            rows = payload

        if not isinstance(
            rows,
            list,
        ):

            return None

        return rows

    except (
        OSError,
        json.JSONDecodeError,
    ):

        return None


def save_cached_season(
    season: str,
    rows: list[
        dict[str, Any]
    ],
) -> None:

    CACHE_DIR.mkdir(
        parents=True,
        exist_ok=True,
    )

    path = cache_path(
        season
    )

    payload = {
        "season":
            season,

        "fetched_at":
            datetime.now(
                timezone.utc
            ).isoformat(),

        "row_count":
            len(
                rows
            ),

        "rows":
            rows,
    }

    with path.open(
        "w",
        encoding="utf-8",
    ) as handle:

        json.dump(
            payload,
            handle,
            ensure_ascii=False,
            separators=(",", ":"),
        )


# ============================================================
# NBA REQUEST
# ============================================================

def request_season(
    season: str,
) -> list[
    dict[str, Any]
]:

    last_error = None

    for attempt in range(
        1,
        MAX_RETRIES + 1,
    ):

        try:

            print(
                f"  Request attempt "
                f"{attempt}/{MAX_RETRIES}..."
            )

            response = (
                playerindex.PlayerIndex(
                    season=season,
                    historical_nullable=1,
                    league_id="00",
                    timeout=REQUEST_TIMEOUT,
                )
            )

            frame = (
                response
                .player_index
                .get_data_frame()
            )

            if frame.empty:

                raise RuntimeError(
                    "NBA Stats returned zero rows."
                )

            rows = (
                frame
                .where(
                    frame.notna(),
                    None,
                )
                .to_dict(
                    orient="records"
                )
            )

            print(
                f"  Received "
                f"{len(rows):,} rows."
            )

            return rows

        except Exception as exc:

            last_error = exc

            print(
                f"  Attempt {attempt} failed: "
                f"{type(exc).__name__}: "
                f"{exc}"
            )

            if attempt >= MAX_RETRIES:
                break

            wait = min(
                5 * attempt,
                30,
            )

            print(
                f"  Waiting "
                f"{wait} seconds..."
            )

            time.sleep(
                wait
            )

    raise RuntimeError(
        f"Unable to fetch "
        f"{season} after "
        f"{MAX_RETRIES} attempts. "
        f"Last error: {last_error}"
    )


# ============================================================
# CLEAN NBA ROW
# ============================================================

def clean_row(
    row: dict[str, Any],
    season: str,
) -> dict[str, Any] | None:

    player_id = safe_int(
        row.get(
            "PERSON_ID"
        )
    )

    if player_id is None:
        return None

    first_name = (
        clean_string(
            row.get(
                "PLAYER_FIRST_NAME"
            )
        )
        or ""
    )

    last_name = (
        clean_string(
            row.get(
                "PLAYER_LAST_NAME"
            )
        )
        or ""
    )

    name = (
        f"{first_name} {last_name}"
        .strip()
    )

    if not name:

        slug = (
            clean_string(
                row.get(
                    "PLAYER_SLUG"
                )
            )
        )

        name = (
            slug
            or str(
                player_id
            )
        )

    raw_position = (
        clean_string(
            row.get(
                "POSITION"
            )
        )
    )

    position = normalize_position(
        raw_position
    )

    height = (
        clean_string(
            row.get(
                "HEIGHT"
            )
        )
    )

    weight = safe_int(
        row.get(
            "WEIGHT"
        )
    )

    team_id = safe_int(
        row.get(
            "TEAM_ID"
        )
    )

    team_abbrev = (
        clean_string(
            row.get(
                "TEAM_ABBREVIATION"
            )
        )
    )

    return {
        "season":
            season,

        "season_start":
            int(
                season[:4]
            ),

        "player_id":
            str(
                player_id
            ),

        "name":
            name,

        "normalized_name":
            normalize_name(
                name
            ),

        "team_id":
            (
                str(
                    team_id
                )
                if team_id is not None
                else None
            ),

        "team_abbrev":
            team_abbrev,

        "position_raw":
            raw_position,

        "position":
            position,

        "position_family":
            position_family(
                position
            ),

        "height":
            height,

        "height_inches":
            parse_height_inches(
                height
            ),

        "weight":
            weight,

        "from_year":
            safe_int(
                row.get(
                    "FROM_YEAR"
                )
            ),

        "to_year":
            safe_int(
                row.get(
                    "TO_YEAR"
                )
            ),

        "source":
            "NBA_STATS_PLAYER_INDEX",
    }


# ============================================================
# FETCH / CACHE ALL SEASONS
# ============================================================

def build_position_rows() -> tuple[
    list[
        dict[str, Any]
    ],
    dict[str, Any],
]:

    all_rows = []

    season_report = []

    for start_year in range(
        FIRST_SEASON_START,
        LAST_SEASON_START + 1,
    ):

        season = season_string(
            start_year
        )

        print(
            "\n"
            "----------------------------------------"
        )

        print(
            f"{season}"
        )

        cached = load_cached_season(
            season
        )

        if cached is not None:

            raw_rows = cached

            source = "CACHE"

            print(
                f"  Cache hit: "
                f"{len(raw_rows):,} rows."
            )

        else:

            print(
                "  Cache miss."
            )

            raw_rows = request_season(
                season
            )

            save_cached_season(
                season,
                raw_rows,
            )

            source = "NBA_STATS"

            delay = random.uniform(
                MIN_DELAY_SECONDS,
                MAX_DELAY_SECONDS,
            )

            print(
                f"  Cached. Waiting "
                f"{delay:.1f}s..."
            )

            time.sleep(
                delay
            )

        accepted = 0
        missing_position = 0

        for raw in raw_rows:

            cleaned = clean_row(
                raw,
                season,
            )

            if cleaned is None:
                continue

            if cleaned[
                "position"
            ] is None:

                missing_position += 1

            all_rows.append(
                cleaned
            )

            accepted += 1

        season_report.append({
            "season":
                season,

            "source":
                source,

            "raw_rows":
                len(
                    raw_rows
                ),

            "accepted":
                accepted,

            "missing_position":
                missing_position,
        })

    return (
        all_rows,
        {
            "seasons":
                season_report,
        },
    )


# ============================================================
# DEDUPLICATION
# ============================================================

def deduplicate(
    rows: list[
        dict[str, Any]
    ],
) -> tuple[
    list[
        dict[str, Any]
    ],
    int,
]:

    # PlayerIndex should normally give one player record per
    # season.
    #
    # Key strictly by NBA PERSON_ID + season.
    #
    # If duplicates ever occur, prefer a record with:
    #
    #   1. a position
    #   2. a team abbreviation
    #   3. height
    #
    # rather than silently taking arbitrary input order.

    grouped: dict[
        tuple[
            str,
            str,
        ],
        list[
            dict[str, Any]
        ],
    ] = {}

    for row in rows:

        key = (
            row[
                "player_id"
            ],
            row[
                "season"
            ],
        )

        grouped.setdefault(
            key,
            [],
        ).append(
            row
        )

    output = []

    duplicate_count = 0

    for group in grouped.values():

        if len(group) > 1:

            duplicate_count += (
                len(group) - 1
            )

        best = max(
            group,
            key=lambda row: (
                row[
                    "position"
                ]
                is not None,

                row[
                    "team_abbrev"
                ]
                is not None,

                row[
                    "height_inches"
                ]
                is not None,

                row[
                    "weight"
                ]
                is not None,
            ),
        )

        output.append(
            best
        )

    output.sort(
        key=lambda row: (
            row[
                "season_start"
            ],
            row[
                "name"
            ],
            row[
                "player_id"
            ],
        )
    )

    return (
        output,
        duplicate_count,
    )


# ============================================================
# AUDIT
# ============================================================

def build_audit(
    rows: list[
        dict[str, Any]
    ],
) -> dict[
    str,
    list[
        dict[str, Any]
    ],
]:

    by_player: dict[
        str,
        list[
            dict[str, Any]
        ],
    ] = {}

    for row in rows:

        by_player.setdefault(
            row[
                "player_id"
            ],
            [],
        ).append(
            row
        )

    audit = {}

    for player_id, expected_name in (
        AUDIT_PLAYERS.items()
    ):

        matches = by_player.get(
            str(
                player_id
            ),
            [],
        )

        audit[
            expected_name
        ] = [
            {
                "season":
                    row[
                        "season"
                    ],

                "name":
                    row[
                        "name"
                    ],

                "team":
                    row[
                        "team_abbrev"
                    ],

                "position":
                    row[
                        "position"
                    ],

                "position_raw":
                    row[
                        "position_raw"
                    ],

                "height":
                    row[
                        "height"
                    ],

                "weight":
                    row[
                        "weight"
                    ],
            }

            for row in matches
        ]

    return audit


# ============================================================
# WRITE
# ============================================================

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
# MAIN
# ============================================================

def main() -> None:

    print(
        "\n"
        "========================================\n"
        " HOOPTHEORY NBA PLAYER POSITION BUILDER\n"
        "========================================"
    )

    print(
        f"\nSeason range: "
        f"{season_string(FIRST_SEASON_START)} "
        f"through "
        f"{season_string(LAST_SEASON_START)}"
    )

    print(
        "\nNBA Stats is only contacted for seasons "
        "that are not already cached."
    )

    rows, report = (
        build_position_rows()
    )

    print(
        "\n"
        "========================================"
    )

    print(
        " DEDUPLICATING"
    )

    print(
        "========================================"
    )

    rows, duplicates = (
        deduplicate(
            rows
        )
    )

    missing_position = sum(
        1
        for row in rows
        if row[
            "position"
        ] is None
    )

    known_position = (
        len(rows)
        - missing_position
    )

    position_counts: dict[
        str,
        int,
    ] = {}

    for row in rows:

        position = (
            row[
                "position"
            ]
            or "UNKNOWN"
        )

        position_counts[
            position
        ] = (
            position_counts.get(
                position,
                0,
            )
            + 1
        )

    audit = build_audit(
        rows
    )

    metadata = {
        "version":
            "HOOPTHEORY_PLAYER_POSITIONS_V1",

        "generated_at":
            datetime.now(
                timezone.utc
            ).isoformat(),

        "source":
            "NBA Stats PlayerIndex",

        "first_season":
            season_string(
                FIRST_SEASON_START
            ),

        "last_season":
            season_string(
                LAST_SEASON_START
            ),

        "records":
            len(
                rows
            ),

        "known_position":
            known_position,

        "missing_position":
            missing_position,

        "duplicate_rows_removed":
            duplicates,

        "position_counts":
            position_counts,

        "season_report":
            report[
                "seasons"
            ],

        "audit":
            audit,

        "notes": [
            (
                "Position is sourced directly from NBA Stats "
                "PlayerIndex and is never inferred from height "
                "or player statistics."
            ),
            (
                "NBA PERSON_ID plus season is the canonical "
                "join key."
            ),
            (
                "Height and weight are stored independently "
                "from position."
            ),
            (
                "2026-27 is intentionally excluded from the "
                "historical 82-0 game database."
            ),
            (
                "Successful season responses are cached so "
                "future runs do not repeatedly contact NBA "
                "Stats."
            ),
        ],
    }

    print(
        "\nWriting database..."
    )

    write_json(
        OUTPUT_FILE,
        rows,
    )

    write_json(
        META_FILE,
        metadata,
    )

    print(
        "\n"
        "========================================\n"
        " POSITION BUILD COMPLETE\n"
        "========================================"
    )

    print(
        f"\nPlayer-season position records: "
        f"{len(rows):,}"
    )

    print(
        f"Known positions: "
        f"{known_position:,}"
    )

    print(
        f"Missing positions: "
        f"{missing_position:,}"
    )

    print(
        f"Duplicate rows removed: "
        f"{duplicates:,}"
    )

    print(
        "\nPOSITION COUNTS"
    )

    for position, count in sorted(
        position_counts.items()
    ):

        print(
            f"  {position:<10} "
            f"{count:,}"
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

    for expected_name in (
        AUDIT_PLAYERS.values()
    ):

        matches = audit[
            expected_name
        ]

        print(
            f"\n{expected_name}: "
            f"{len(matches)} season(s)"
        )

        if not matches:

            print(
                "  NOT FOUND"
            )

            continue

        # Print first, last, and a few middle records so the
        # console does not become enormous.

        if len(matches) <= 6:

            display = matches

        else:

            display = (
                matches[:2]
                + matches[
                    len(matches) // 2
                    - 1:
                    len(matches) // 2
                    + 1
                ]
                + matches[-2:]
            )

        seen = set()

        for row in display:

            key = row[
                "season"
            ]

            if key in seen:
                continue

            seen.add(
                key
            )

            print(
                "  "
                f"{row['season']} | "
                f"{str(row['team']):<4} | "
                f"POS {str(row['position']):<3} | "
                f"{str(row['height']):<5} | "
                f"{row['weight']} lbs"
            )

    print(
        "\nDatabase:"
    )

    print(
        OUTPUT_FILE
    )

    print(
        "\nCache:"
    )

    print(
        CACHE_DIR
    )


if __name__ == "__main__":
    main()