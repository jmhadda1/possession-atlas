from __future__ import annotations

from nba_api.stats.endpoints import playerindex


TEST_SEASON = "2023-24"

AUDIT_NAMES = {
    "Stephen Curry",
    "LeBron James",
    "Nikola Jokic",
    "Kevin Durant",
    "Giannis Antetokounmpo",
    "Luka Doncic",
}


def main() -> None:

    print(
        "\n"
        "========================================\n"
        " NBA POSITION SOURCE TEST\n"
        "========================================"
    )

    print(
        f"\nRequesting NBA PlayerIndex "
        f"for {TEST_SEASON}..."
    )

    response = playerindex.PlayerIndex(
        season=TEST_SEASON,
        historical_nullable=1,
        league_id="00",
        timeout=60,
    )

    rows = (
        response
        .player_index
        .get_data_frame()
    )

    print(
        f"\nRows returned: "
        f"{len(rows):,}"
    )

    print(
        "\nColumns:"
    )

    for column in rows.columns:
        print(
            f"  {column}"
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

    found = 0

    for _, row in rows.iterrows():

        first = str(
            row.get(
                "PLAYER_FIRST_NAME",
                "",
            )
        ).strip()

        last = str(
            row.get(
                "PLAYER_LAST_NAME",
                "",
            )
        ).strip()

        name = (
            f"{first} {last}"
            .strip()
        )

        if name not in AUDIT_NAMES:
            continue

        found += 1

        print(
            "\n"
            f"{name}\n"
            f"  NBA ID:   "
            f"{row.get('PERSON_ID')}\n"
            f"  Team:     "
            f"{row.get('TEAM_ABBREVIATION')}\n"
            f"  Position: "
            f"{row.get('POSITION')}\n"
            f"  Height:   "
            f"{row.get('HEIGHT')}\n"
            f"  Weight:   "
            f"{row.get('WEIGHT')}"
        )

    print(
        "\n"
        "========================================"
    )

    print(
        f"Found audit players: "
        f"{found}/{len(AUDIT_NAMES)}"
    )

    print(
        "========================================"
    )


if __name__ == "__main__":
    main()