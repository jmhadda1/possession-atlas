import {
  NextRequest,
  NextResponse,
} from "next/server";

import {
  getPlayerEraById,
} from "@/data/nba-history/players";

import {
  evaluateLineup,
} from "@/lib/games/eighty-two-zero/engine";

interface EvaluationBody {
  player_era_ids?: unknown;
}

export async function POST(
  request: NextRequest
) {
  try {
    const body =
      (
        await request.json()
      ) as EvaluationBody;

    if (
      !Array.isArray(
        body.player_era_ids
      ) ||
      body.player_era_ids.length !==
        5
    ) {
      return NextResponse.json(
        {
          success: false,

          error:
            "Exactly five player era IDs are required.",
        },
        {
          status: 400,
        }
      );
    }

    const ids =
      body.player_era_ids.map(
        (value) =>
          String(value)
      );

    if (
      new Set(ids).size !== 5
    ) {
      return NextResponse.json(
        {
          success: false,

          error:
            "Duplicate player-era selections are not allowed.",
        },
        {
          status: 400,
        }
      );
    }

    const players =
      await Promise.all(
        ids.map(
          (id) =>
            getPlayerEraById(
              id
            )
        )
      );

    if (
      players.some(
        (player) =>
          player === null
      )
    ) {
      return NextResponse.json(
        {
          success: false,

          error:
            "One or more selected players could not be found.",
        },
        {
          status: 404,
        }
      );
    }

    const uniquePeople =
      new Set(
        players.map(
          (player) =>
            player!.player_id
        )
      );

    if (
      uniquePeople.size !== 5
    ) {
      return NextResponse.json(
        {
          success: false,

          error:
            "The same player cannot appear twice in one lineup.",
        },
        {
          status: 400,
        }
      );
    }

    const evaluation =
      evaluateLineup(
        players.filter(
          (
            player
          ): player is NonNullable<
            typeof player
          > =>
            player !== null
        )
      );

    return NextResponse.json({
      success: true,

      game:
        "82-0",

      evaluation,
    });
  } catch (error) {
    console.error(
      "82-0 evaluation error:",
      error
    );

    return NextResponse.json(
      {
        success: false,

        error:
          "Unable to evaluate this lineup.",
      },
      {
        status: 500,
      }
    );
  }
}