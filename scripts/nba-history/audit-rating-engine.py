from __future__ import annotations

import json
import math
import random
import statistics
import unicodedata
from collections import Counter
from pathlib import Path
from typing import Any


ROOT = Path(__file__).resolve().parents[2]

DATABASE = (
    ROOT
    / "data"
    / "generated"
    / "player-eras.json"
)


# ============================================================
# CONFIG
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

AUDIT_PLAYERS = [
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


# ============================================================
# HELPERS
# ============================================================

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


def percentile(
    values: list[float],
    pct: float,
) -> float:
    if not values:
        return 0.0

    ordered = sorted(
        values
    )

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
        position - lower
    )

    return (
        ordered[lower]
        * (
            1 - fraction
        )
        +
        ordered[upper]
        * fraction
    )


def average(
    values: list[float],
) -> float:
    if not values:
        return 0.0

    return statistics.fmean(
        values
    )


def load_database() -> list[
    dict[str, Any]
]:
    with DATABASE.open(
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
# DISTRIBUTIONS
# ============================================================

def print_distribution(
    eras: list[
        dict[str, Any]
    ],
    section: str,
    field: str,
) -> None:

    values = [
        float(
            era[
                section
            ][
                field
            ]
        )
        for era
        in eras
        if (
            era.get(
                section
            )
            and era[
                section
            ].get(
                field
            )
            is not None
        )
    ]

    print(
        f"\n{field.upper()}"
    )

    print(
        f"  Count: {len(values):,}"
    )

    print(
        f"  Min:   {min(values):.1f}"
    )

    print(
        f"  P25:   {percentile(values, 0.25):.1f}"
    )

    print(
        f"  P50:   {percentile(values, 0.50):.1f}"
    )

    print(
        f"  P75:   {percentile(values, 0.75):.1f}"
    )

    print(
        f"  P90:   {percentile(values, 0.90):.1f}"
    )

    print(
        f"  P95:   {percentile(values, 0.95):.1f}"
    )

    print(
        f"  P99:   {percentile(values, 0.99):.1f}"
    )

    print(
        f"  Max:   {max(values):.1f}"
    )


# ============================================================
# TOP PLAYERS BY CATEGORY
# ============================================================

def print_top(
    eras: list[
        dict[str, Any]
    ],
    field: str,
    count: int = 20,
) -> None:

    ranked = sorted(
        eras,
        key=lambda era:
            era[
                "ratings"
            ].get(
                field,
                0,
            ),
        reverse=True,
    )

    print(
        f"\nTOP {count} — "
        f"{field.upper()}"
    )

    for index, era in enumerate(
        ranked[:count],
        start=1,
    ):

        value = (
            era[
                "ratings"
            ][
                field
            ]
        )

        print(
            f"{index:>2}. "
            f"{era['name']:<24} "
            f"{era['team_abbrev']:<4} "
            f"{era['decade']:<6} "
            f"{value:>3}"
        )


# ============================================================
# PLAYER AUDIT
# ============================================================

def print_player(
    eras: list[
        dict[str, Any]
    ],
    player_name: str,
) -> None:

    target = normalize_name(
        player_name
    )

    matches = [
        era
        for era
        in eras
        if normalize_name(
            era[
                "name"
            ]
        ) == target
    ]

    print(
        "\n"
        "----------------------------------------"
    )

    print(
        player_name.upper()
    )

    print(
        "----------------------------------------"
    )

    if not matches:
        print(
            "NOT FOUND"
        )
        return

    matches.sort(
        key=lambda era: (
            era[
                "decade"
            ],
            era[
                "team_abbrev"
            ],
        )
    )

    for era in matches:

        ratings = (
            era[
                "ratings"
            ]
        )

        tendencies = (
            era[
                "tendencies"
            ]
        )

        stats = (
            era.get(
                "stats",
                {}
            )
        )

        print(
            f"\n{era['team_abbrev']} "
            f"{era['decade']}"
        )

        print(
            f"  Seasons: "
            f"{', '.join(era['seasons'])}"
        )

        print(
            f"  Peak: "
            f"{era['peak_season']}"
        )

        print(
            f"  Games: "
            f"{era['games']}"
        )

        print(
            f"  Source: "
            f"{era.get('source', 'UNKNOWN')}"
        )

        print(
            "\n  Traditional:"
        )

        print(
            "    "
            f"PPG {stats.get('ppg')} | "
            f"RPG {stats.get('rpg')} | "
            f"APG {stats.get('apg')} | "
            f"SPG {stats.get('spg')} | "
            f"BPG {stats.get('bpg')}"
        )

        print(
            "\n  Ratings:"
        )

        for field in RATING_FIELDS:
            print(
                f"    "
                f"{field:<20} "
                f"{ratings.get(field)}"
            )

        print(
            "\n  Tendencies:"
        )

        for field in TENDENCY_FIELDS:
            print(
                f"    "
                f"{field:<20} "
                f"{tendencies.get(field)}"
            )

        print(
            "\n  Roles:"
        )

        print(
            "    "
            + ", ".join(
                era.get(
                    "roles",
                    []
                )
            )
        )


# ============================================================
# DECADE ANALYSIS
# ============================================================

def decade_report(
    eras: list[
        dict[str, Any]
    ],
) -> None:

    groups: dict[
        str,
        list[
            dict[str, Any]
        ],
    ] = {}

    for era in eras:
        groups.setdefault(
            era[
                "decade"
            ],
            [],
        ).append(
            era
        )

    print(
        "\n"
        "========================================"
    )

    print(
        " OVERALL BY DECADE"
    )

    print(
        "========================================"
    )

    for decade in sorted(
        groups
    ):

        values = [
            era[
                "ratings"
            ][
                "overall"
            ]
            for era
            in groups[
                decade
            ]
        ]

        print(
            f"\n{decade}"
        )

        print(
            f"  Eras: "
            f"{len(values):,}"
        )

        print(
            f"  Average: "
            f"{average(values):.1f}"
        )

        print(
            f"  P90: "
            f"{percentile(values, 0.90):.1f}"
        )

        print(
            f"  P95: "
            f"{percentile(values, 0.95):.1f}"
        )

        print(
            f"  P99: "
            f"{percentile(values, 0.99):.1f}"
        )

        print(
            f"  Max: "
            f"{max(values)}"
        )


# ============================================================
# STANDARD POOL
# ============================================================

def standard_report(
    eras: list[
        dict[str, Any]
    ],
) -> None:

    standard = [
        era
        for era
        in eras
        if era.get(
            "eligibility"
        ) == "STANDARD"
    ]

    print(
        "\n"
        "========================================"
    )

    print(
        " STANDARD GAME POOL"
    )

    print(
        "========================================"
    )

    print(
        f"\nStandard eras: "
        f"{len(standard):,}"
    )

    players = {
        normalize_name(
            era[
                "name"
            ]
        )
        for era
        in standard
    }

    print(
        f"Unique Standard players: "
        f"{len(players):,}"
    )

    decades = Counter(
        era[
            "decade"
        ]
        for era
        in standard
    )

    print(
        "\nBy decade:"
    )

    for decade in sorted(
        decades
    ):
        print(
            f"  {decade}: "
            f"{decades[decade]:,}"
        )


# ============================================================
# RANDOM LINEUP TALENT BASELINE
# ============================================================

def lineup_talent_report(
    eras: list[
        dict[str, Any]
    ],
) -> None:

    standard = [
        era
        for era
        in eras
        if era.get(
            "eligibility"
        ) == "STANDARD"
    ]

    if len(
        standard
    ) < 5:
        return

    samples = []

    for _ in range(
        20_000
    ):

        lineup = random.sample(
            standard,
            5,
        )

        score = average([
            player[
                "ratings"
            ][
                "overall"
            ]
            for player
            in lineup
        ])

        samples.append(
            score
        )

    print(
        "\n"
        "========================================"
    )

    print(
        " CURRENT FIVE-PLAYER TALENT BASELINE"
    )

    print(
        "========================================"
    )

    print(
        "\nCurrent calculation = "
        "average player overall."
    )

    print(
        f"\nRandom lineup P50: "
        f"{percentile(samples, 0.50):.1f}"
    )

    print(
        f"Random lineup P90: "
        f"{percentile(samples, 0.90):.1f}"
    )

    print(
        f"Random lineup P95: "
        f"{percentile(samples, 0.95):.1f}"
    )

    print(
        f"Random lineup P99: "
        f"{percentile(samples, 0.99):.1f}"
    )

    print(
        f"Best sampled: "
        f"{max(samples):.1f}"
    )


# ============================================================
# MAIN
# ============================================================

def main() -> None:

    print(
        "\n"
        "========================================\n"
        " HOOPTHEORY ALL-TIME RATING AUDIT\n"
        "========================================"
    )

    eras = load_database()

    print(
        f"\nLoaded "
        f"{len(eras):,} "
        "player-era records."
    )

    print(
        "\n"
        "========================================"
    )

    print(
        " RATING DISTRIBUTIONS"
    )

    print(
        "========================================"
    )

    for field in RATING_FIELDS:
        print_distribution(
            eras,
            "ratings",
            field,
        )

    print_top(
        eras,
        "overall",
        30,
    )

    print_top(
        eras,
        "scoring",
        15,
    )

    print_top(
        eras,
        "shooting",
        15,
    )

    print_top(
        eras,
        "creation",
        15,
    )

    print_top(
        eras,
        "rebounding",
        15,
    )

    print_top(
        eras,
        "interior_defense",
        15,
    )

    print_top(
        eras,
        "perimeter_defense",
        15,
    )

    decade_report(
        eras
    )

    standard_report(
        eras
    )

    lineup_talent_report(
        eras
    )

    print(
        "\n"
        "========================================"
    )

    print(
        " STAR PLAYER AUDIT"
    )

    print(
        "========================================"
    )

    for player in AUDIT_PLAYERS:
        print_player(
            eras,
            player,
        )

    print(
        "\n"
        "========================================"
    )

    print(
        " AUDIT COMPLETE"
    )

    print(
        "========================================"
    )


if __name__ == "__main__":
    main()