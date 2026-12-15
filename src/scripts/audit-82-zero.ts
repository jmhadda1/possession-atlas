import fs from "node:fs";
import path from "node:path";

import {
  evaluateLineup,
} from "../lib/games/eighty-two-zero/engine";

import type {
  LineupEvaluation,
  PlayerEra,
} from "../lib/games/eighty-two-zero/types";


// ==========================================================
// HOOPTHEORY 82-0 ENGINE AUDIT V2
// ==========================================================
//
// READ ONLY.
//
// IMPORTANT:
//
// This script intentionally DOES NOT import:
//
//   @/data/nba-history/players
//
// because that module imports Next.js "server-only".
//
// Instead, this audit reads the same generated player-era
// database directly from disk.
//
// Every sampled lineup is still evaluated by the REAL
// evaluateLineup() function used by the game.
//
// ==========================================================


const SAMPLE_SIZE =
  1_000_000;


const MIN_GAMES =
  20;


const MIN_MINUTES =
  300;


const MAX_EXAMPLES =
  20;


// ==========================================================
// PLAYER DATABASE
// ==========================================================

const PLAYER_DATABASE_PATH =
  path.join(
    process.cwd(),
    "data",
    "generated",
    "player-eras-enriched.json"
  );


// ==========================================================
// LOAD PLAYER DATABASE
// ==========================================================

function loadPlayerEras():
PlayerEra[] {
  if (
    !fs.existsSync(
      PLAYER_DATABASE_PATH
    )
  ) {
    throw new Error(
      [
        "PLAYER_DATABASE_NOT_FOUND",
        "",
        `Expected: ${PLAYER_DATABASE_PATH}`,
      ].join("\n")
    );
  }


  const raw =
    fs.readFileSync(
      PLAYER_DATABASE_PATH,
      "utf8"
    );


  const parsed =
    JSON.parse(
      raw
    );


  // Support either:
  //
  // [ ...players ]
  //
  // or:
  //
  // {
  //   players: [...]
  // }

  if (
    Array.isArray(
      parsed
    )
  ) {
    return (
      parsed as PlayerEra[]
    );
  }


  if (
    Array.isArray(
      parsed?.players
    )
  ) {
    return (
      parsed.players as
        PlayerEra[]
    );
  }


  throw new Error(
    "PLAYER_DATABASE_HAS_UNKNOWN_FORMAT"
  );
}


// ==========================================================
// RANDOM
// ==========================================================

function randomInt(
  max: number
): number {
  return Math.floor(
    Math.random() *
      max
  );
}


// ==========================================================
// FORMAT
// ==========================================================

function playerLabel(
  player: PlayerEra
): string {
  return [
    player.name,
    player.team_abbrev,
    player.decade,
  ].join(
    " | "
  );
}


function lineupKey(
  players: PlayerEra[]
): string {
  return players
    .map(
      player =>
        player.id
    )
    .sort()
    .join(
      "::"
    );
}


// ==========================================================
// RANDOM LEGAL LINEUP
// ==========================================================

function randomLegalLineup(
  pool: PlayerEra[]
): PlayerEra[] {
  const lineup:
    PlayerEra[] =
    [];


  const usedPeople =
    new Set<string>();


  let safety =
    0;


  while (
    lineup.length <
    5
  ) {
    safety++;


    if (
      safety >
      10_000
    ) {
      throw new Error(
        "Unable to construct legal lineup."
      );
    }


    const player =
      pool[
        randomInt(
          pool.length
        )
      ];


    if (
      usedPeople.has(
        player.player_id
      )
    ) {
      continue;
    }


    usedPeople.add(
      player.player_id
    );


    lineup.push(
      player
    );
  }


  return lineup;
}


// ==========================================================
// BUCKET
// ==========================================================

interface Example {
  players:
    PlayerEra[];

  evaluation:
    LineupEvaluation;
}


interface RecordBucket {
  count:
    number;

  examples:
    Example[];
}


function createBucket():
RecordBucket {
  return {
    count: 0,

    examples: [],
  };
}


// ==========================================================
// MAIN
// ==========================================================

async function main() {
  console.log("");
  console.log(
    "=============================================="
  );
  console.log(
    "HOOPTHEORY 82-0 ENGINE AUDIT V2"
  );
  console.log(
    "=============================================="
  );
  console.log("");


  // ========================================================
  // LOAD DATABASE
  // ========================================================

  console.log(
    `Database: ${PLAYER_DATABASE_PATH}`
  );


  const allPlayers =
    loadPlayerEras();


  console.log(
    `Raw player-era records: ${allPlayers.length.toLocaleString()}`
  );


  // ========================================================
  // STANDARD ELIGIBILITY
  // ========================================================

  const eligible =
    allPlayers.filter(
      player =>
        player.games >=
          MIN_GAMES &&
        player.minutes >=
          MIN_MINUTES
    );


  console.log(
    `STANDARD eligible player-eras: ${eligible.length.toLocaleString()}`
  );


  const uniquePeople =
    new Set(
      eligible.map(
        player =>
          player.player_id
      )
    );


  console.log(
    `Unique real players: ${uniquePeople.size.toLocaleString()}`
  );


  if (
    eligible.length <
    5
  ) {
    throw new Error(
      "Not enough eligible players."
    );
  }


  // ========================================================
  // BUCKETS
  // ========================================================

  const perfect =
    createBucket();


  const wins80Plus =
    createBucket();


  const wins76Plus =
    createBucket();


  const wins70Plus =
    createBucket();


  const wins60Plus =
    createBucket();


  const below60 =
    createBucket();


  // ========================================================
  // DISTRIBUTION
  // ========================================================

  const winDistribution =
    new Map<
      number,
      number
    >();


  // ========================================================
  // UNIQUE SAMPLES
  // ========================================================

  const sampledLineups =
    new Set<string>();


  const perfectLineups =
    new Set<string>();


  // ========================================================
  // PERFECT PLAYER FREQUENCY
  // ========================================================

  const perfectPlayerFrequency =
    new Map<
      string,
      {
        name:
          string;

        count:
          number;
      }
    >();


  // ========================================================
  // BEST LINEUPS
  // ========================================================

  const bestLineups:
    Example[] =
    [];


  // ========================================================
  // SAMPLE
  // ========================================================

  console.log("");
  console.log(
    `Evaluating ${SAMPLE_SIZE.toLocaleString()} random legal lineups...`
  );
  console.log("");


  const started =
    Date.now();


  let attempts =
    0;


  while (
    sampledLineups.size <
      SAMPLE_SIZE &&
    attempts <
      SAMPLE_SIZE *
        1.2
  ) {
    attempts++;


    const lineup =
      randomLegalLineup(
        eligible
      );


    const key =
      lineupKey(
        lineup
      );


    // Avoid evaluating the exact same
    // player-era combination twice.

    if (
      sampledLineups.has(
        key
      )
    ) {
      continue;
    }


    sampledLineups.add(
      key
    );


    let evaluation:
      LineupEvaluation;


    try {
      evaluation =
        evaluateLineup(
          lineup
        );
    } catch (
      error
    ) {
      console.error(
        "Evaluation failed:",
        error
      );

      continue;
    }


    const wins =
      evaluation.wins;


    // ======================================================
    // WIN DISTRIBUTION
    // ======================================================

    winDistribution.set(
      wins,
      (
        winDistribution.get(
          wins
        ) ??
        0
      ) +
        1
    );


    // ======================================================
    // PERFECT
    // ======================================================

    if (
      wins === 82
    ) {
      perfect.count++;


      if (
        !perfectLineups.has(
          key
        )
      ) {
        perfectLineups.add(
          key
        );


        if (
          perfect.examples.length <
          MAX_EXAMPLES
        ) {
          perfect.examples.push({
            players:
              lineup,

            evaluation,
          });
        }


        for (
          const player
          of lineup
        ) {
          const existing =
            perfectPlayerFrequency.get(
              player.player_id
            );


          perfectPlayerFrequency.set(
            player.player_id,
            {
              name:
                player.name,

              count:
                (
                  existing?.count ??
                  0
                ) +
                1,
            }
          );
        }
      }
    }


    // ======================================================
    // 80+
    // ======================================================

    if (
      wins >= 80
    ) {
      wins80Plus.count++;


      if (
        wins80Plus.examples.length <
        MAX_EXAMPLES
      ) {
        wins80Plus.examples.push({
          players:
            lineup,

          evaluation,
        });
      }
    }


    // ======================================================
    // 76+
    // ======================================================

    if (
      wins >= 76
    ) {
      wins76Plus.count++;


      if (
        wins76Plus.examples.length <
        MAX_EXAMPLES
      ) {
        wins76Plus.examples.push({
          players:
            lineup,

          evaluation,
        });
      }
    }


    // ======================================================
    // 70+
    // ======================================================

    if (
      wins >= 70
    ) {
      wins70Plus.count++;


      if (
        wins70Plus.examples.length <
        MAX_EXAMPLES
      ) {
        wins70Plus.examples.push({
          players:
            lineup,

          evaluation,
        });
      }
    }


    // ======================================================
    // 60+
    // ======================================================

    if (
      wins >= 60
    ) {
      wins60Plus.count++;
    } else {
      below60.count++;
    }


    // ======================================================
    // TOP LINEUPS
    // ======================================================

    bestLineups.push({
      players:
        lineup,

      evaluation,
    });


    bestLineups.sort(
      (
        a,
        b
      ) => {
        if (
          b.evaluation.wins !==
          a.evaluation.wins
        ) {
          return (
            b.evaluation.wins -
            a.evaluation.wins
          );
        }


        return (
          b.evaluation
            .overall_score -
          a.evaluation
            .overall_score
        );
      }
    );


    if (
      bestLineups.length >
      25
    ) {
      bestLineups.pop();
    }


    // ======================================================
    // PROGRESS
    // ======================================================

    if (
      sampledLineups.size %
        50_000 ===
      0
    ) {
      const elapsed =
        (
          Date.now() -
          started
        ) /
        1000;


      console.log(
        [
          `${sampledLineups.size.toLocaleString()} evaluated`,
          `${perfect.count.toLocaleString()} perfect`,
          `${wins80Plus.count.toLocaleString()} 80+`,
          `${wins76Plus.count.toLocaleString()} 76+`,
          `${elapsed.toFixed(1)} sec`,
        ].join(
          " | "
        )
      );
    }
  }


  // ========================================================
  // SUMMARY
  // ========================================================

  const evaluated =
    sampledLineups.size;


  function percentage(
    value: number
  ): string {
    if (
      evaluated === 0
    ) {
      return "0.000000%";
    }


    return (
      (
        value /
        evaluated
      ) *
      100
    ).toFixed(
      6
    ) +
      "%";
  }


  console.log("");
  console.log(
    "=============================================="
  );
  console.log(
    "RESULTS"
  );
  console.log(
    "=============================================="
  );
  console.log("");


  console.log(
    `Unique lineups evaluated: ${evaluated.toLocaleString()}`
  );


  console.log("");


  console.log(
    `82-0: ${perfect.count.toLocaleString()} (${percentage(
      perfect.count
    )})`
  );


  console.log(
    `80+ wins: ${wins80Plus.count.toLocaleString()} (${percentage(
      wins80Plus.count
    )})`
  );


  console.log(
    `76+ wins: ${wins76Plus.count.toLocaleString()} (${percentage(
      wins76Plus.count
    )})`
  );


  console.log(
    `70+ wins: ${wins70Plus.count.toLocaleString()} (${percentage(
      wins70Plus.count
    )})`
  );


  console.log(
    `60+ wins: ${wins60Plus.count.toLocaleString()} (${percentage(
      wins60Plus.count
    )})`
  );


  console.log(
    `<60 wins: ${below60.count.toLocaleString()} (${percentage(
      below60.count
    )})`
  );


  // ========================================================
  // WIN DISTRIBUTION
  // ========================================================

  console.log("");
  console.log(
    "=============================================="
  );
  console.log(
    "WIN DISTRIBUTION"
  );
  console.log(
    "=============================================="
  );
  console.log("");


  const distribution =
    [
      ...winDistribution.entries(),
    ].sort(
      (
        a,
        b
      ) =>
        b[0] -
        a[0]
    );


  for (
    const [
      wins,
      count,
    ]
    of distribution
  ) {
    console.log(
      `${wins}-${82 - wins}: ${count.toLocaleString()} (${percentage(
        count
      )})`
    );
  }


  // ========================================================
  // PERFECT EXAMPLES
  // ========================================================

  console.log("");
  console.log(
    "=============================================="
  );
  console.log(
    "82-0 LINEUP EXAMPLES"
  );
  console.log(
    "=============================================="
  );
  console.log("");


  if (
    perfect.examples.length ===
    0
  ) {
    console.log(
      "NO 82-0 LINEUP FOUND IN THIS SAMPLE."
    );
  } else {
    perfect.examples.forEach(
      (
        result,
        index
      ) => {
        console.log(
          `#${index + 1}`
        );


        for (
          const player
          of result.players
        ) {
          console.log(
            `  ${playerLabel(
              player
            )}`
          );
        }


        console.log(
          `  Overall: ${result.evaluation.overall_score}`
        );


        console.log(
          `  Record: ${result.evaluation.record}`
        );


        console.log("");
      }
    );
  }


  // ========================================================
  // COMMON PERFECT PLAYERS
  // ========================================================

  console.log("");
  console.log(
    "=============================================="
  );
  console.log(
    "MOST COMMON PLAYERS ON 82-0 TEAMS"
  );
  console.log(
    "=============================================="
  );
  console.log("");


  const perfectPlayers =
    [
      ...perfectPlayerFrequency.values(),
    ].sort(
      (
        a,
        b
      ) =>
        b.count -
        a.count
    );


  if (
    perfectPlayers.length ===
    0
  ) {
    console.log(
      "None found."
    );
  } else {
    for (
      const player
      of perfectPlayers.slice(
        0,
        30
      )
    ) {
      console.log(
        `${player.name}: ${player.count.toLocaleString()}`
      );
    }
  }


  // ========================================================
  // TOP 25
  // ========================================================

  console.log("");
  console.log(
    "=============================================="
  );
  console.log(
    "TOP 25 LINEUPS FOUND"
  );
  console.log(
    "=============================================="
  );
  console.log("");


  bestLineups.forEach(
    (
      result,
      index
    ) => {
      console.log(
        `#${index + 1} — ${result.evaluation.record} — Overall ${result.evaluation.overall_score}`
      );


      for (
        const player
        of result.players
      ) {
        console.log(
          `  ${playerLabel(
            player
          )}`
        );
      }


      console.log("");
    }
  );


  // ========================================================
  // FINISH
  // ========================================================

  const elapsed =
    (
      Date.now() -
      started
    ) /
      1000;


  console.log(
    "=============================================="
  );


  console.log(
    `Finished in ${elapsed.toFixed(
      1
    )} seconds.`
  );


  console.log(
    "=============================================="
  );
}


// ==========================================================
// RUN
// ==========================================================

main().catch(
  error => {
    console.error("");
    console.error(
      "AUDIT FAILED"
    );
    console.error(
      error
    );

    process.exitCode =
      1;
  }
);