import "server-only";

import playerSeasonData from "../../../data/generated/player-seasons-profiled.json";


// ==========================================================
// PLAYER SEASON DATA
// ==========================================================
//
// Exact season-level records.
//
// Unlike player-eras, these stats correspond directly
// to the displayed season.
//
// Who's the Player should use THIS layer.
// 82-0 should continue using player-eras.
//
// ==========================================================


export interface PlayerSeasonStats {
  ppg: number | null;
  rpg: number | null;
  apg: number | null;

  spg: number | null;
  bpg: number | null;

  mpg: number | null;

  ts_pct?: number | null;
  usg_pct?: number | null;
}


export interface PlayerSeason {
  player_id: string;

  player: string;

  season: string;

  team_id: string | null;

  team_abbrev: string;

  team_name: string;

  games: number;

  minutes: number;

  position:
    string | null;

  position_family:
    string | null;

  height_inches:
    number | null;

  weight:
    number | null;

  stats:
    PlayerSeasonStats;

  talent?:
    number | null;
}


// ==========================================================
// NORMALIZATION
// ==========================================================

function numberOrNull(
  value: unknown
): number | null {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return null;
  }

  const parsed =
    Number(value);

  return Number.isFinite(
    parsed
  )
    ? parsed
    : null;
}


function stringValue(
  value: unknown
): string {
  if (
    value === null ||
    value === undefined
  ) {
    return "";
  }

  return String(value);
}


function normalizeRecord(
  raw: any
): PlayerSeason {
  /*
   * The generated dataset has evolved,
   * so this loader deliberately accepts
   * both direct and nested stat fields.
   */

  const stats =
    raw.stats ?? {};

  const playerName =
    raw.player ??
    raw.name ??
    raw.player_name ??
    "";

  const games =
    numberOrNull(
      raw.games ??
      raw.gp ??
      stats.games
    ) ?? 0;

  const minutes =
    numberOrNull(
      raw.minutes ??
      raw.total_minutes ??
      stats.minutes
    ) ?? 0;

  const mpg =
    numberOrNull(
      stats.mpg ??
      raw.mpg ??
      raw.minutes_per_game
    );

  return {
    player_id:
      stringValue(
        raw.player_id ??
        raw.athlete_id ??
        raw.id ??
        playerName
      ),

    player:
      stringValue(
        playerName
      ),

    season:
      stringValue(
        raw.season ??
        raw.season_label ??
        raw.year
      ),

    team_id:
      raw.team_id ===
        null ||
      raw.team_id ===
        undefined
        ? null
        : stringValue(
            raw.team_id
          ),

    team_abbrev:
      stringValue(
        raw.team_abbrev ??
        raw.team ??
        raw.team_abbreviation
      ),

    team_name:
      stringValue(
        raw.team_name ??
        raw.team_display_name ??
        raw.team_abbrev ??
        raw.team ??
        ""
      ),

    games,

    minutes,

    position:
      raw.position
        ? stringValue(
            raw.position
          )
        : null,

    position_family:
      raw.position_family
        ? stringValue(
            raw.position_family
          )
        : null,

    height_inches:
      numberOrNull(
        raw.height_inches
      ),

    weight:
      numberOrNull(
        raw.weight
      ),

    stats: {
      ppg:
        numberOrNull(
          stats.ppg ??
          raw.ppg ??
          raw.points_per_game
        ),

      rpg:
        numberOrNull(
          stats.rpg ??
          raw.rpg ??
          raw.rebounds_per_game
        ),

      apg:
        numberOrNull(
          stats.apg ??
          raw.apg ??
          raw.assists_per_game
        ),

      spg:
        numberOrNull(
          stats.spg ??
          raw.spg ??
          raw.steals_per_game
        ),

      bpg:
        numberOrNull(
          stats.bpg ??
          raw.bpg ??
          raw.blocks_per_game
        ),

      mpg,

      ts_pct:
        numberOrNull(
          stats.ts_pct ??
          raw.ts_pct
        ),

      usg_pct:
        numberOrNull(
          stats.usg_pct ??
          raw.usg_pct
        ),
    },

    talent:
      numberOrNull(
        raw.talent ??
        raw.overall ??
        raw.rating
      ),
  };
}


// ==========================================================
// CACHE
// ==========================================================

let cached:
  PlayerSeason[] | null =
    null;


// ==========================================================
// PUBLIC LOADER
// ==========================================================

export async function getPlayerSeasons():
Promise<PlayerSeason[]> {
  if (cached) {
    return cached;
  }

  const raw =
    Array.isArray(
      playerSeasonData
    )
      ? playerSeasonData
      : [];

  cached =
    raw
      .map(
        normalizeRecord
      )
      .filter(
        season =>
          season.player.length >
            0 &&
          season.player_id.length >
            0 &&
          season.season.length >
            0
      );

  return cached;
}