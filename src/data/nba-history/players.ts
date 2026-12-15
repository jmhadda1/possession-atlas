import "server-only";

import {
  promises as fs,
} from "fs";

import path from "path";

import type {
  Difficulty,
  HistoricalConfidence,
  PlayerEra,
  PlayerRatings,
  PlayerTendencies,
  PositionFamily,
} from "@/lib/games/eighty-two-zero/types";


// ==========================================================
// RAW DATABASE TYPES
// ==========================================================
//
// player-eras.json is now the promoted V2.5 database.
//
// We deliberately model the raw fields separately from the
// runtime PlayerEra interface.
//
// This prevents the rest of the application from depending on
// version-specific database field names.
//
// ==========================================================

interface RawPlayerEra {
  id: string;

  player_id: string;
  name: string;

  team_id: string;
  team_abbrev: string;
  team_name: string;

  decade: string;

  season_count: number;
  seasons: string[];

  games: number;
  minutes: number;

  peak_season: string;

  stats: PlayerEra["stats"];

  roles: PlayerEra["roles"];

  eligibility: Difficulty;

  // --------------------------------------------------------
  // ORIGINAL / FALLBACK FIELDS
  // --------------------------------------------------------

  ratings?: Partial<PlayerRatings>;

  tendencies?: Partial<PlayerTendencies>;

  // --------------------------------------------------------
  // V2.5
  // --------------------------------------------------------

  talent_v2_5?: number;

  ratings_v2_5?:
    Partial<PlayerRatings>;

  tendencies_v2_5?:
    Partial<PlayerTendencies>;

  historical_confidence_v2_5?:
    HistoricalConfidence;

  // --------------------------------------------------------
  // POSITION / PHYSICAL PROFILE
  // --------------------------------------------------------

  position_family_v2_2?:
    PositionFamily;

  position_group?:
    PositionFamily;

  physical_profile_v2_2?: {
    height_inches?: number | null;
    weight?: number | null;
  };

  // --------------------------------------------------------
  // OLDER VERSION FALLBACKS
  // --------------------------------------------------------

  talent_v2_3?: number;

  ratings_v2_3?:
    Partial<PlayerRatings>;

  tendencies_v2_3?:
    Partial<PlayerTendencies>;

  talent_v2_2?: number;

  ratings_v2_2?:
    Partial<PlayerRatings>;

  tendencies_v2_2?:
    Partial<PlayerTendencies>;
}


let cachedPlayerEras:
  PlayerEra[] | null = null;


// ==========================================================
// NUMBER HELPERS
// ==========================================================

function finiteNumber(
  value: unknown,
  fallback: number
): number {
  if (
    typeof value === "number" &&
    Number.isFinite(value)
  ) {
    return value;
  }

  return fallback;
}


function nullableNumber(
  value: unknown
): number | null {
  if (
    typeof value === "number" &&
    Number.isFinite(value)
  ) {
    return value;
  }

  return null;
}


// ==========================================================
// NORMALIZE RATINGS
// ==========================================================

function normalizeRatings(
  raw: RawPlayerEra
): PlayerRatings {
  const source =
    raw.ratings_v2_5 ??
    raw.ratings_v2_3 ??
    raw.ratings_v2_2 ??
    raw.ratings ??
    {};

  const fallback =
    raw.ratings ?? {};

  const overallFallback =
    finiteNumber(
      fallback.overall,
      50
    );

  return {
    overall:
      finiteNumber(
        source.overall,
        overallFallback
      ),

    scoring:
      finiteNumber(
        source.scoring,
        finiteNumber(
          fallback.scoring,
          50
        )
      ),

    shooting:
      finiteNumber(
        source.shooting,
        finiteNumber(
          fallback.shooting,
          50
        )
      ),

    creation:
      finiteNumber(
        source.creation,
        finiteNumber(
          fallback.creation,
          50
        )
      ),

    playmaking:
      finiteNumber(
        source.playmaking,
        finiteNumber(
          fallback.playmaking,
          50
        )
      ),

    rebounding:
      finiteNumber(
        source.rebounding,
        finiteNumber(
          fallback.rebounding,
          50
        )
      ),

    interior_defense:
      finiteNumber(
        source.interior_defense,
        finiteNumber(
          fallback.interior_defense,
          50
        )
      ),

    perimeter_defense:
      finiteNumber(
        source.perimeter_defense,
        finiteNumber(
          fallback.perimeter_defense,
          50
        )
      ),

    switch_defense:
      finiteNumber(
        source.switch_defense,
        50
      ),

    off_ball:
      finiteNumber(
        source.off_ball,
        finiteNumber(
          fallback.off_ball,
          50
        )
      ),

    efficiency:
      finiteNumber(
        source.efficiency,
        finiteNumber(
          fallback.efficiency,
          50
        )
      ),

    durability:
      finiteNumber(
        source.durability,
        finiteNumber(
          fallback.durability,
          50
        )
      ),

    versatility:
      finiteNumber(
        source.versatility,
        50
      ),
  };
}


// ==========================================================
// NORMALIZE TENDENCIES
// ==========================================================

function normalizeTendencies(
  raw: RawPlayerEra
): PlayerTendencies {
  const source =
    raw.tendencies_v2_5 ??
    raw.tendencies_v2_3 ??
    raw.tendencies_v2_2 ??
    raw.tendencies ??
    {};

  const fallback =
    raw.tendencies ?? {};

  return {
    spacing:
      finiteNumber(
        source.spacing,
        finiteNumber(
          fallback.spacing,
          50
        )
      ),

    ball_dominance:
      finiteNumber(
        source.ball_dominance,
        finiteNumber(
          fallback.ball_dominance,
          50
        )
      ),

    rim_pressure:
      finiteNumber(
        source.rim_pressure,
        finiteNumber(
          fallback.rim_pressure,
          50
        )
      ),

    usage:
      finiteNumber(
        source.usage,
        finiteNumber(
          fallback.usage,
          50
        )
      ),
  };
}


// ==========================================================
// NORMALIZE POSITION
// ==========================================================

function normalizePositionFamily(
  raw: RawPlayerEra
): PositionFamily {
  return (
    raw.position_family_v2_2 ??
    raw.position_group ??
    "UNKNOWN"
  );
}


// ==========================================================
// NORMALIZE TALENT
// ==========================================================

function normalizeTalent(
  raw: RawPlayerEra
): number {
  if (
    typeof raw.talent_v2_5 ===
      "number" &&
    Number.isFinite(
      raw.talent_v2_5
    )
  ) {
    return raw.talent_v2_5;
  }

  if (
    typeof raw.talent_v2_3 ===
      "number" &&
    Number.isFinite(
      raw.talent_v2_3
    )
  ) {
    return raw.talent_v2_3;
  }

  if (
    typeof raw.talent_v2_2 ===
      "number" &&
    Number.isFinite(
      raw.talent_v2_2
    )
  ) {
    return raw.talent_v2_2;
  }

  return finiteNumber(
    raw.ratings?.overall,
    50
  );
}


// ==========================================================
// NORMALIZE PLAYER
// ==========================================================

function normalizePlayerEra(
  raw: RawPlayerEra
): PlayerEra {
  const physical =
    raw.physical_profile_v2_2;

  return {
    id:
      raw.id,

    player_id:
      raw.player_id,

    name:
      raw.name,

    team_id:
      raw.team_id,

    team_abbrev:
      raw.team_abbrev,

    team_name:
      raw.team_name,

    decade:
      raw.decade,

    season_count:
      raw.season_count,

    seasons:
      raw.seasons,

    games:
      raw.games,

    minutes:
      raw.minutes,

    peak_season:
      raw.peak_season,

    stats:
      raw.stats,

    talent:
      normalizeTalent(raw),

    ratings:
      normalizeRatings(raw),

    tendencies:
      normalizeTendencies(raw),

    roles:
      raw.roles ?? [],

    position_family:
      normalizePositionFamily(
        raw
      ),

    height_inches:
      nullableNumber(
        physical?.height_inches
      ),

    weight:
      nullableNumber(
        physical?.weight
      ),

    historical_confidence:
      raw.historical_confidence_v2_5 ??
      null,

    eligibility:
      raw.eligibility,
  };
}


// ==========================================================
// LOAD PLAYER DATABASE
// ==========================================================

export async function getPlayerEras():
Promise<PlayerEra[]> {
  if (cachedPlayerEras) {
    return cachedPlayerEras;
  }

  const filePath =
    path.join(
      process.cwd(),
      "data",
      "generated",
      "player-eras.json"
    );

  const rawText =
    await fs.readFile(
      filePath,
      "utf8"
    );

  const parsed:
    unknown = JSON.parse(
      rawText
    );

  if (
    !Array.isArray(parsed)
  ) {
    throw new Error(
      "PLAYER_DATABASE_INVALID: player-eras.json is not an array."
    );
  }

  const normalized =
    (
      parsed as RawPlayerEra[]
    ).map(
      normalizePlayerEra
    );

  // ========================================================
  // DATABASE SAFETY CHECK
  // ========================================================
  //
  // Because V2.5 is now promoted, every live player should
  // have a valid Talent score.
  //
  // We don't require Talent to be elite; we simply require
  // it to be a finite number.
  //
  // ========================================================

  const invalidTalent =
    normalized.filter(
      (player) =>
        !Number.isFinite(
          player.talent
        )
    );

  if (
    invalidTalent.length > 0
  ) {
    throw new Error(
      `PLAYER_DATABASE_INVALID: ${invalidTalent.length} player eras have invalid Talent.`
    );
  }

  cachedPlayerEras =
    normalized;

  return cachedPlayerEras;
}


// ==========================================================
// DIFFICULTY ELIGIBILITY
// ==========================================================

export function eligibleForDifficulty(
  player: PlayerEra,
  difficulty: Difficulty
): boolean {
  if (
    difficulty === "CHAOS"
  ) {
    return true;
  }

  if (
    difficulty === "HARD"
  ) {
    return (
      player.eligibility ===
        "STANDARD" ||
      player.eligibility ===
        "HARD"
    );
  }

  return (
    player.eligibility ===
    "STANDARD"
  );
}


// ==========================================================
// LOOKUP PLAYER ERA
// ==========================================================

export async function getPlayerEraById(
  id: string
): Promise<PlayerEra | null> {
  const players =
    await getPlayerEras();

  return (
    players.find(
      (player) =>
        player.id === id
    ) ?? null
  );
}