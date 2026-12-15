import "server-only";

import {
  getPlayerEras,
} from "@/data/nba-history/players";

import {
  getFranchiseDisplayAbbrev,
  getFranchiseDisplayName,
  getFranchiseEraKey,
  getFranchiseId,
} from "@/data/nba-history/franchises";

import type {
  Difficulty,
  DraftRound,
  PlayerEra,
  PublicPlayerChoice,
} from "@/lib/games/eighty-two-zero/types";


// ==========================================================
// 82-0 DRAFT GENERATOR V5
// ==========================================================
//
// V5 groups by actual franchise lineage.
//
// Examples:
//
//   VAN + MEM
//   SEA + OKC
//   NJN + BKN
//   BUF + SDC + LAC
//
// Historical player-card team labels remain unchanged.
//
// ==========================================================


const STANDARD_MIN_GAMES =
  20;

const STANDARD_MIN_MINUTES =
  300;

const HARD_MIN_GAMES =
  5;

const HARD_MIN_MINUTES =
  50;

const MIN_ROSTER_SIZE =
  5;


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


// ==========================================================
// ELIGIBILITY
// ==========================================================

function qualifiesForMode(
  player: PlayerEra,
  difficulty: Difficulty
): boolean {
  if (
    difficulty ===
    "STANDARD"
  ) {
    return (
      player.games >=
        STANDARD_MIN_GAMES &&
      player.minutes >=
        STANDARD_MIN_MINUTES
    );
  }

  if (
    difficulty ===
    "HARD"
  ) {
    return (
      player.games >=
        HARD_MIN_GAMES &&
      player.minutes >=
        HARD_MIN_MINUTES
    );
  }

  return (
    player.games >= 1
  );
}


// ==========================================================
// PUBLIC CHOICE
// ==========================================================

function toPublicChoice(
  player: PlayerEra
): PublicPlayerChoice {
  return {
    id:
      player.id,

    player_id:
      player.player_id,

    name:
      player.name,

    team_abbrev:
      player.team_abbrev,

    team_name:
      player.team_name,

    decade:
      player.decade,

    seasons:
      player.seasons,

    peak_season:
      player.peak_season,

    stats:
      player.stats,

    roles:
      player.roles,
  };
}


// ==========================================================
// SORT
// ==========================================================

function sortRoster(
  players: PlayerEra[]
): PlayerEra[] {
  return [
    ...players,
  ].sort(
    (
      a,
      b
    ) => {
      const talentDifference =
        b.talent -
        a.talent;

      if (
        talentDifference !== 0
      ) {
        return talentDifference;
      }

      const minuteDifference =
        b.minutes -
        a.minutes;

      if (
        minuteDifference !== 0
      ) {
        return minuteDifference;
      }

      const gameDifference =
        b.games -
        a.games;

      if (
        gameDifference !== 0
      ) {
        return gameDifference;
      }

      return (
        a.name.localeCompare(
          b.name
        )
      );
    }
  );
}


// ==========================================================
// GROUP
// ==========================================================

function buildEraGroups(
  players: PlayerEra[],
  difficulty: Difficulty,
  excludedEraKeys: string[]
): Map<
  string,
  PlayerEra[]
> {
  const groups =
    new Map<
      string,
      PlayerEra[]
    >();

  const excluded =
    new Set(
      excludedEraKeys
    );

  for (
    const player
    of players
  ) {
    if (
      !qualifiesForMode(
        player,
        difficulty
      )
    ) {
      continue;
    }

    const eraKey =
      getFranchiseEraKey(
        player
      );

    if (
      excluded.has(
        eraKey
      )
    ) {
      continue;
    }

    const existing =
      groups.get(
        eraKey
      ) ?? [];

    existing.push(
      player
    );

    groups.set(
      eraKey,
      existing
    );
  }

  return groups;
}


// ==========================================================
// GENERATE ROUND
// ==========================================================

export async function generateDraftRound(
  difficulty:
    Difficulty = "STANDARD",

  roundNumber = 1,

  excludedEraKeys:
    string[] = []
): Promise<DraftRound> {
  const allPlayers =
    await getPlayerEras();

  const groups =
    buildEraGroups(
      allPlayers,
      difficulty,
      excludedEraKeys
    );

  const viableGroups =
    [
      ...groups.entries(),
    ].filter(
      (
        [
          ,
          players,
        ]
      ) =>
        players.length >=
        MIN_ROSTER_SIZE
    );

  if (
    viableGroups.length ===
    0
  ) {
    throw new Error(
      "NO_ELIGIBLE_FRANCHISE_ERAS"
    );
  }

  const [
    eraKey,
    eraPlayers,
  ] =
    viableGroups[
      randomInt(
        viableGroups.length
      )
    ];

  const roster =
    sortRoster(
      eraPlayers
    );

  const representative =
    roster[0];

  if (
    !representative
  ) {
    throw new Error(
      "EMPTY_FRANCHISE_ERA"
    );
  }

  const franchiseId =
    getFranchiseId(
      representative
    );

  const displayAbbrev =
    getFranchiseDisplayAbbrev(
      franchiseId,
      roster
    );

  const displayName =
    getFranchiseDisplayName(
      franchiseId,
      roster
    );

  return {
    round_id:
      `${Date.now()}-${roundNumber}-${eraKey}`,

    round_number:
      roundNumber,

    era_key:
      eraKey,

    // Compatibility field.
    //
    // Raw team_id is NOT used for grouping.
    team_id:
      representative.team_id,

    team_abbrev:
      displayAbbrev,

    team_name:
      displayName,

    decade:
      representative.decade,

    choices:
      roster.map(
        toPublicChoice
      ),
  };
}