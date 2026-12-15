import {
  NextRequest,
  NextResponse,
} from "next/server";

import {
  generateDraftRound,
} from "@/lib/games/eighty-two-zero/generator";

import type {
  Difficulty,
} from "@/lib/games/eighty-two-zero/types";


export const dynamic =
  "force-dynamic";


// ==========================================================
// VALID MODES
// ==========================================================
//
// We're keeping these internal names temporarily so we do
// not need to rewrite other types yet.
//
// STANDARD:
//   Full meaningful roster.
//
// HARD:
//   Deeper roster.
//
// CHAOS:
//   Almost anybody.
//
// The frontend can later give these friendlier labels.
//
// ==========================================================

const difficulties =
  new Set<Difficulty>([
    "STANDARD",
    "HARD",
    "CHAOS",
  ]);


// ==========================================================
// GET DRAW
// ==========================================================

export async function GET(
  request: NextRequest
) {
  try {
    const params =
      request.nextUrl
        .searchParams;


    // ======================================================
    // MODE
    // ======================================================

    const requestedDifficulty =
      (
        params.get(
          "difficulty"
        ) ??
        "STANDARD"
      )
        .trim()
        .toUpperCase() as Difficulty;


    const difficulty =
      difficulties.has(
        requestedDifficulty
      )
        ? requestedDifficulty
        : "STANDARD";


    // ======================================================
    // ROUND
    // ======================================================

    const roundRaw =
      Number(
        params.get(
          "round"
        ) ??
        "1"
      );


    const round =
      Number.isInteger(
        roundRaw
      )
        ? Math.max(
            1,
            Math.min(
              5,
              roundRaw
            )
          )
        : 1;


    // ======================================================
    // PREVIOUSLY USED TEAM/DECADE COMBINATIONS
    // ======================================================

    const excluded =
      (
        params.get(
          "exclude"
        ) ??
        ""
      )
        .split(",")
        .map(
          (value) =>
            value.trim()
        )
        .filter(
          Boolean
        );


    // ======================================================
    // GENERATE
    // ======================================================

    const draft =
      await generateDraftRound(
        difficulty,
        round,
        excluded
      );


    // ======================================================
    // RESPONSE
    // ======================================================

    return NextResponse.json({
      success:
        true,

      game:
        "82-0",

      difficulty,

      rules: {
        rounds:
          5,

        roster_size:
          5,

        duplicate_players_allowed:
          false,

        repeated_franchise_era_allowed:
          false,

        stats_visible:
          true,

        eligibility:
          difficulty ===
          "STANDARD"
            ? {
                minimum_games:
                  20,

                minimum_minutes:
                  300,

                description:
                  "Full meaningful franchise/decade roster.",
              }
            : difficulty ===
              "HARD"
            ? {
                minimum_games:
                  5,

                minimum_minutes:
                  50,

                description:
                  "Expanded franchise/decade roster including smaller stints.",
              }
            : {
                minimum_games:
                  1,

                minimum_minutes:
                  0,

                description:
                  "Nearly every player-era in the historical database.",
              },
      },

      draft: {
        ...draft,

        available_players:
          draft.choices.length,
      },
    });
  } catch (
    error
  ) {
    console.error(
      "82-0 draw error:",
      error
    );

    return NextResponse.json(
      {
        success:
          false,

        error:
          "Unable to generate a draft round.",
      },
      {
        status:
          500,
      }
    );
  }
}