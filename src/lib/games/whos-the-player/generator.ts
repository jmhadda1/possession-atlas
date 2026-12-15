import "server-only";

import {
  getPlayerSeasons,
} from "@/data/nba-history/player-seasons";

import type {
  PlayerSeason,
} from "@/data/nba-history/player-seasons";


// ==========================================================
// WHO'S THE PLAYER
// TRIVIA GENERATOR V4
// ==========================================================
//
// IMPORTANT:
//
// Trivia now uses exact PLAYER-SEASON records.
//
// If the card says:
//
//   2025-26 · ATL
//
// the stats shown are the actual stored stats for
// that exact Atlanta season.
//
// 82-0 remains completely untouched and continues
// using player-era profiles.
//
// Game structure:
//
//   3 Easy
//   4 Medium
//   3 Hard
//
// A player can appear only once in a 10-round game.
//
// ==========================================================


export type TriviaDifficulty =
  | "EASY"
  | "MEDIUM"
  | "HARD";


export type TriviaEra =
  | "MODERN"
  | "2000s"
  | "1990s"
  | "1980s"
  | "CLASSIC"
  | "ALL";


export interface TriviaChoice {
  id: string;
  name: string;
}


export interface TriviaQuestion {
  id: string;

  difficulty:
    TriviaDifficulty;

  decade: string;

  season: string;

  team_abbrev: string;
  team_name: string;

  position: string;

  stats: {
    ppg: number;
    rpg: number | null;
    apg: number | null;
    spg: number | null;
    bpg: number | null;
    mpg: number | null;
  };

  choices:
    TriviaChoice[];

  correct_player_id:
    string;

  correct_player_name:
    string;
}


export interface TriviaQuestionBank {
  MODERN: TriviaQuestion[];
  "2000s": TriviaQuestion[];
  "1990s": TriviaQuestion[];
  "1980s": TriviaQuestion[];
  CLASSIC: TriviaQuestion[];
  ALL: TriviaQuestion[];
}


// ==========================================================
// SETTINGS
// ==========================================================

const QUESTIONS_PER_POOL =
  45;


// ==========================================================
// RANDOM
// ==========================================================

function randomInt(
  max: number
): number {
  return Math.floor(
    Math.random() * max
  );
}


function shuffle<T>(
  values: T[]
): T[] {
  const result =
    [...values];

  for (
    let i =
      result.length - 1;
    i > 0;
    i--
  ) {
    const j =
      randomInt(i + 1);

    [
      result[i],
      result[j],
    ] = [
      result[j],
      result[i],
    ];
  }

  return result;
}


// ==========================================================
// SEASON YEAR
// ==========================================================

function seasonStartYear(
  season: string
): number | null {
  const match =
    season.match(
      /(\d{4})/
    );

  if (!match) {
    return null;
  }

  const value =
    Number(match[1]);

  return Number.isFinite(
    value
  )
    ? value
    : null;
}


function decadeLabel(
  season: string
): string {
  const year =
    seasonStartYear(
      season
    );

  if (
    year === null
  ) {
    return "Unknown";
  }

  const decade =
    Math.floor(
      year / 10
    ) * 10;

  return `${decade}s`;
}


// ==========================================================
// ERA
// ==========================================================

function belongsToEra(
  player: PlayerSeason,
  era: TriviaEra
): boolean {
  const year =
    seasonStartYear(
      player.season
    );

  if (
    year === null
  ) {
    return false;
  }

  switch (era) {
    case "MODERN":
      return year >= 2010;

    case "2000s":
      return (
        year >= 2000 &&
        year <= 2009
      );

    case "1990s":
      return (
        year >= 1990 &&
        year <= 1999
      );

    case "1980s":
      return (
        year >= 1980 &&
        year <= 1989
      );

    case "CLASSIC":
      return year <= 1979;

    case "ALL":
      return true;
  }
}


// ==========================================================
// POSITION
// ==========================================================

function positionLabel(
  player: PlayerSeason
): string {
  const family =
    (
      player.position_family ??
      ""
    ).toUpperCase();

  switch (family) {
    case "GUARD":
      return "Guard";

    case "WING":
      return "Wing";

    case "FORWARD":
      return "Forward";

    case "FORWARD_BIG":
      return "Forward / Big";

    case "CENTER":
      return "Center";

    case "GUARD_FORWARD":
      return "Guard / Forward";

    case "WING_FORWARD":
      return "Wing / Forward";

    case "FORWARD_CENTER":
      return "Forward / Center";
  }

  if (
    player.position
  ) {
    return player.position;
  }

  return "NBA Player";
}


// ==========================================================
// BASE ELIGIBILITY
// ==========================================================

function hasUsableStats(
  player: PlayerSeason
): boolean {
  const ppg =
    player.stats.ppg;

  const mpg =
    player.stats.mpg;

  if (
    ppg === null ||
    mpg === null
  ) {
    return false;
  }

  return (
    player.games >= 20 &&
    mpg >= 18 &&
    ppg >= 8 &&
    player.player.trim().length >
      1
  );
}


// ==========================================================
// DIFFICULTY
// ==========================================================
//
// Easy:
//
//   Actual star-level season.
//
// Medium:
//
//   Recognizable productive starter.
//
// Hard:
//
//   Legitimate rotation player / deeper NBA knowledge.
//
// No internal 82-0 talent rating is required.
//
// ==========================================================

function easyEligible(
  player: PlayerSeason
): boolean {
  const ppg =
    player.stats.ppg ?? 0;

  const rpg =
    player.stats.rpg ?? 0;

  const apg =
    player.stats.apg ?? 0;

  const mpg =
    player.stats.mpg ?? 0;

  const scoringStar =
    ppg >= 20;

  const allAroundStar =
    ppg >= 17 &&
    (
      rpg >= 6 ||
      apg >= 6
    );

  const eliteBig =
    ppg >= 16 &&
    rpg >= 9;

  const eliteCreator =
    ppg >= 16 &&
    apg >= 7;

  return (
    player.games >= 30 &&
    mpg >= 28 &&
    (
      scoringStar ||
      allAroundStar ||
      eliteBig ||
      eliteCreator
    )
  );
}


function mediumEligible(
  player: PlayerSeason
): boolean {
  const ppg =
    player.stats.ppg ?? 0;

  const rpg =
    player.stats.rpg ?? 0;

  const apg =
    player.stats.apg ?? 0;

  const mpg =
    player.stats.mpg ?? 0;

  return (
    player.games >= 25 &&
    mpg >= 24 &&
    (
      ppg >= 13 ||
      (
        ppg >= 11 &&
        rpg >= 6
      ) ||
      (
        ppg >= 11 &&
        apg >= 5
      )
    )
  );
}


function hardEligible(
  player: PlayerSeason
): boolean {
  const ppg =
    player.stats.ppg ?? 0;

  const mpg =
    player.stats.mpg ?? 0;

  return (
    player.games >= 20 &&
    mpg >= 18 &&
    ppg >= 8
  );
}


function difficultyForPlayer(
  player: PlayerSeason
): TriviaDifficulty | null {
  if (
    easyEligible(
      player
    )
  ) {
    return "EASY";
  }

  if (
    mediumEligible(
      player
    )
  ) {
    return "MEDIUM";
  }

  if (
    hardEligible(
      player
    )
  ) {
    return "HARD";
  }

  return null;
}


// ==========================================================
// PROFILE SCORE
// ==========================================================
//
// Used when choosing which seasons are most useful
// for the question bank.
//
// Higher-production seasons receive priority.
//
// We DO NOT permanently reduce a player to one season.
//
// ==========================================================

function seasonInterestScore(
  player: PlayerSeason
): number {
  const ppg =
    player.stats.ppg ?? 0;

  const rpg =
    player.stats.rpg ?? 0;

  const apg =
    player.stats.apg ?? 0;

  const spg =
    player.stats.spg ?? 0;

  const bpg =
    player.stats.bpg ?? 0;

  const mpg =
    player.stats.mpg ?? 0;

  return (
    ppg * 4 +
    rpg * 1.5 +
    apg * 1.75 +
    spg * 2 +
    bpg * 2 +
    mpg * 0.5
  );
}


// ==========================================================
// LIMIT SEASONS PER PLAYER IN BANK
// ==========================================================
//
// Replays should be capable of showing another
// season from the same player.
//
// But we don't need 15 LeBron seasons crowding
// the question bank.
//
// Keep up to three strong seasons per player
// within each era.
//
// ==========================================================

function usefulSeasons(
  players: PlayerSeason[]
): PlayerSeason[] {
  const byPlayer =
    new Map<
      string,
      PlayerSeason[]
    >();

  for (
    const player
    of players
  ) {
    if (
      !hasUsableStats(
        player
      )
    ) {
      continue;
    }

    if (
      difficultyForPlayer(
        player
      ) === null
    ) {
      continue;
    }

    const existing =
      byPlayer.get(
        player.player_id
      ) ?? [];

    existing.push(
      player
    );

    byPlayer.set(
      player.player_id,
      existing
    );
  }

  const selected:
    PlayerSeason[] = [];

  for (
    const seasons
    of byPlayer.values()
  ) {
    const ranked =
      [...seasons].sort(
        (a, b) =>
          seasonInterestScore(
            b
          ) -
          seasonInterestScore(
            a
          )
      );

    selected.push(
      ...ranked.slice(
        0,
        3
      )
    );
  }

  return selected;
}


// ==========================================================
// DISTRACTOR SCORE
// ==========================================================

function distractorScore(
  answer: PlayerSeason,
  candidate: PlayerSeason
): number {
  let score = 0;

  const answerPosition =
    (
      answer.position_family ??
      answer.position ??
      ""
    ).toUpperCase();

  const candidatePosition =
    (
      candidate.position_family ??
      candidate.position ??
      ""
    ).toUpperCase();

  if (
    answerPosition &&
    candidatePosition ===
      answerPosition
  ) {
    score += 30;
  }

  const answerYear =
    seasonStartYear(
      answer.season
    );

  const candidateYear =
    seasonStartYear(
      candidate.season
    );

  if (
    answerYear !== null &&
    candidateYear !== null
  ) {
    const yearDifference =
      Math.abs(
        answerYear -
        candidateYear
      );

    score += Math.max(
      0,
      20 -
        yearDifference * 2
    );
  }

  const answerPpg =
    answer.stats.ppg ?? 0;

  const candidatePpg =
    candidate.stats.ppg ?? 0;

  score += Math.max(
    0,
    30 -
      Math.abs(
        answerPpg -
        candidatePpg
      ) * 2
  );

  const answerRpg =
    answer.stats.rpg ?? 0;

  const candidateRpg =
    candidate.stats.rpg ?? 0;

  score += Math.max(
    0,
    10 -
      Math.abs(
        answerRpg -
        candidateRpg
      )
  );

  const answerApg =
    answer.stats.apg ?? 0;

  const candidateApg =
    candidate.stats.apg ?? 0;

  score += Math.max(
    0,
    10 -
      Math.abs(
        answerApg -
        candidateApg
      )
  );

  return score;
}


// ==========================================================
// UNIQUE DISTRACTOR PLAYERS
// ==========================================================

function uniquePlayerCandidates(
  players: PlayerSeason[]
): PlayerSeason[] {
  const map =
    new Map<
      string,
      PlayerSeason
    >();

  for (
    const player
    of players
  ) {
    const existing =
      map.get(
        player.player_id
      );

    if (
      !existing ||
      seasonInterestScore(
        player
      ) >
        seasonInterestScore(
          existing
        )
    ) {
      map.set(
        player.player_id,
        player
      );
    }
  }

  return [
    ...map.values(),
  ];
}


// ==========================================================
// DISTRACTORS
// ==========================================================

function chooseDistractors(
  answer: PlayerSeason,
  pool: PlayerSeason[]
): PlayerSeason[] {
  const answerDifficulty =
    difficultyForPlayer(
      answer
    );

  const uniquePool =
    uniquePlayerCandidates(
      pool
    );

  const sameDifficulty =
    uniquePool.filter(
      player =>
        player.player_id !==
          answer.player_id &&
        player.player !==
          answer.player &&
        difficultyForPlayer(
          player
        ) ===
          answerDifficulty
    );

  const source =
    sameDifficulty.length >= 10
      ? sameDifficulty
      : uniquePool.filter(
          player =>
            player.player_id !==
              answer.player_id &&
            player.player !==
              answer.player
        );

  const ranked =
    source
      .map(
        player => ({
          player,

          score:
            distractorScore(
              answer,
              player
            ) +
            Math.random() * 8,
        })
      )
      .sort(
        (a, b) =>
          b.score -
          a.score
      );

  /*
   * Randomize among a group of
   * genuinely similar players.
   */

  const window =
    ranked
      .slice(0, 22)
      .map(
        item =>
          item.player
      );

  return shuffle(
    window
  ).slice(0, 3);
}


// ==========================================================
// QUESTION
// ==========================================================

function buildQuestion(
  player: PlayerSeason,
  distractorPool:
    PlayerSeason[]
): TriviaQuestion | null {
  const difficulty =
    difficultyForPlayer(
      player
    );

  if (
    difficulty === null ||
    player.stats.ppg === null
  ) {
    return null;
  }

  const distractors =
    chooseDistractors(
      player,
      distractorPool
    );

  if (
    distractors.length < 3
  ) {
    return null;
  }

  const choices =
    shuffle([
      {
        id:
          player.player_id,

        name:
          player.player,
      },

      ...distractors.map(
        distractor => ({
          id:
            distractor.player_id,

          name:
            distractor.player,
        })
      ),
    ]);

  return {
    id:
      `${player.player_id}-${player.season}-${player.team_abbrev}`,

    difficulty,

    decade:
      decadeLabel(
        player.season
      ),

    season:
      player.season,

    team_abbrev:
      player.team_abbrev,

    team_name:
      player.team_name,

    position:
      positionLabel(
        player
      ),

    stats: {
      ppg:
        player.stats.ppg,

      rpg:
        player.stats.rpg,

      apg:
        player.stats.apg,

      spg:
        player.stats.spg,

      bpg:
        player.stats.bpg,

      mpg:
        player.stats.mpg,
    },

    choices,

    correct_player_id:
      player.player_id,

    correct_player_name:
      player.player,
  };
}


// ==========================================================
// ERA BANK
// ==========================================================

function buildEraBank(
  allSeasons: PlayerSeason[],
  era: TriviaEra
): TriviaQuestion[] {
  const eraSeasons =
    usefulSeasons(
      allSeasons.filter(
        player =>
          belongsToEra(
            player,
            era
          )
      )
    );

  const easy =
    shuffle(
      eraSeasons
        .filter(
          player =>
            difficultyForPlayer(
              player
            ) === "EASY"
        )
        .sort(
          (a, b) =>
            seasonInterestScore(
              b
            ) -
            seasonInterestScore(
              a
            )
        )
    );

  const medium =
    shuffle(
      eraSeasons
        .filter(
          player =>
            difficultyForPlayer(
              player
            ) ===
            "MEDIUM"
        )
        .sort(
          (a, b) =>
            seasonInterestScore(
              b
            ) -
            seasonInterestScore(
              a
            )
        )
    );

  const hard =
    shuffle(
      eraSeasons
        .filter(
          player =>
            difficultyForPlayer(
              player
            ) === "HARD"
        )
        .sort(
          (a, b) =>
            seasonInterestScore(
              b
            ) -
            seasonInterestScore(
              a
            )
        )
    );

  const selected = [
    ...easy.slice(
      0,
      QUESTIONS_PER_POOL
    ),

    ...medium.slice(
      0,
      QUESTIONS_PER_POOL
    ),

    ...hard.slice(
      0,
      QUESTIONS_PER_POOL
    ),
  ];

  const questions:
    TriviaQuestion[] = [];

  for (
    const player
    of selected
  ) {
    const question =
      buildQuestion(
        player,
        eraSeasons
      );

    if (question) {
      questions.push(
        question
      );
    }
  }

  return questions;
}


// ==========================================================
// QUESTION BANK
// ==========================================================

export async function generateTriviaQuestionBank():
Promise<TriviaQuestionBank> {
  const allSeasons =
    await getPlayerSeasons();

  return {
    MODERN:
      buildEraBank(
        allSeasons,
        "MODERN"
      ),

    "2000s":
      buildEraBank(
        allSeasons,
        "2000s"
      ),

    "1990s":
      buildEraBank(
        allSeasons,
        "1990s"
      ),

    "1980s":
      buildEraBank(
        allSeasons,
        "1980s"
      ),

    CLASSIC:
      buildEraBank(
        allSeasons,
        "CLASSIC"
      ),

    ALL:
      buildEraBank(
        allSeasons,
        "ALL"
      ),
  };
}