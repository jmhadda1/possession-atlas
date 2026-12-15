from __future__ import annotations

import duckdb


CATALOG_URL = (
    "https://basketball-data.billmill.org/"
    "nba/nba.duckdb"
)


def main() -> None:

    print(
        "\n"
        "========================================\n"
        " HOOPTHEORY MODERN SCHEMA INSPECTOR\n"
        "========================================"
    )

    connection = duckdb.connect()

    try:

        connection.execute(
            "INSTALL httpfs"
        )

        connection.execute(
            "LOAD httpfs"
        )

        connection.execute(
            f"""
            ATTACH '{CATALOG_URL}' AS nba;
            """
        )

        tables = [
            "players",
            "player_season_stats",
            "player_game_logs",
            "team_seasons",
        ]

        for table in tables:

            print(
                "\n"
                "========================================"
            )

            print(
                table.upper()
            )

            print(
                "========================================"
            )

            rows = connection.execute(
                f"""
                DESCRIBE nba.{table}
                """
            ).fetchall()

            for row in rows:

                column_name = row[0]
                column_type = row[1]

                print(
                    f"{column_name:<35} "
                    f"{column_type}"
                )

        # Search every catalog table for likely
        # position-related columns.

        print(
            "\n"
            "========================================"
        )

        print(
            " POSITION-LIKE COLUMNS"
        )

        print(
            "========================================"
        )

        columns = connection.execute(
            """
            SELECT
                table_name,
                column_name,
                data_type

            FROM nba.information_schema.columns

            WHERE
                lower(column_name)
                    LIKE '%position%'

                OR lower(column_name)
                    IN (
                        'pos',
                        'position',
                        'player_position'
                    )

            ORDER BY
                table_name,
                column_name
            """
        ).fetchall()

        if not columns:

            print(
                "\nNo position-like columns found."
            )

        else:

            for (
                table_name,
                column_name,
                data_type,
            ) in columns:

                print(
                    f"{table_name:<35} "
                    f"{column_name:<35} "
                    f"{data_type}"
                )

        # Also inspect every players column because
        # the position field may have an unexpected name.

        print(
            "\n"
            "========================================"
        )

        print(
            " SAMPLE PLAYER RECORDS"
        )

        print(
            "========================================"
        )

        sample = connection.execute(
            """
            SELECT *
            FROM nba.players
            LIMIT 3
            """
        )

        names = [
            description[0]
            for description
            in sample.description
        ]

        rows = sample.fetchall()

        print()

        print(
            "Columns:"
        )

        for name in names:

            print(
                f"  {name}"
            )

        print(
            "\nSamples:"
        )

        for row in rows:

            print(
                "\n---"
            )

            for (
                name,
                value,
            ) in zip(
                names,
                row,
            ):

                print(
                    f"{name}: {value}"
                )

    finally:

        connection.close()

    print(
        "\n"
        "========================================\n"
        " INSPECTION COMPLETE\n"
        "========================================"
    )


if __name__ == "__main__":
    main()