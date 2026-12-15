export type Difficulty =
  | "STANDARD"
  | "HARD"
  | "CHAOS";

export type PlayerRole =
  | "PRIMARY_CREATOR"
  | "SECONDARY_CREATOR"
  | "SPOT_UP_SHOOTER"
  | "MOVEMENT_SHOOTER"
  | "RIM_PRESSURE"
  | "RIM_PROTECTOR"
  | "POINT_OF_ATTACK_DEFENDER"
  | "SWITCH_DEFENDER"
  | "REBOUNDER"
  | "CONNECTOR"
  | "SECONDARY_SCORER"
  | "ROLE_PLAYER"
  | string;


export type PositionFamily =
  | "GUARD"
  | "WING"
  | "FORWARD"
  | "FORWARD_BIG"
  | "CENTER"
  | "GUARD_FORWARD"
  | "WING_FORWARD"
  | "FORWARD_CENTER"
  | "UNKNOWN"
  | string;


// ==========================================================
// PLAYER RATINGS
// ==========================================================

export interface PlayerRatings {
  overall: number;

  scoring: number;
  shooting: number;

  creation: number;
  playmaking: number;

  rebounding: number;

  interior_defense: number;
  perimeter_defense: number;

  switch_defense: number;

  off_ball: number;
  efficiency: number;
  durability: number;

  versatility: number;
}


// ==========================================================
// TENDENCIES
// ==========================================================

export interface PlayerTendencies {
  spacing: number;

  ball_dominance: number;

  rim_pressure: number;

  usage: number;
}


// ==========================================================
// STATS
// ==========================================================

export interface PlayerStats {
  ppg: number | null;
  rpg: number | null;
  apg: number | null;

  spg: number | null;
  bpg: number | null;

  mpg: number | null;

  ts_pct: number | null;
  usg_pct: number | null;
}


// ==========================================================
// HISTORICAL CONFIDENCE
// ==========================================================

export interface HistoricalConfidence {
  overall: number;

  offense: number;

  defense: number;

  shooting: number;

  reason: string;
}


// ==========================================================
// SERVER-SIDE PLAYER ERA
// ==========================================================

export interface PlayerEra {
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

  stats: PlayerStats;

  talent: number;

  ratings: PlayerRatings;

  tendencies: PlayerTendencies;

  roles: PlayerRole[];

  position_family:
    PositionFamily;

  height_inches:
    number | null;

  weight:
    number | null;

  historical_confidence:
    HistoricalConfidence | null;

  eligibility: Difficulty;
}


// ==========================================================
// PUBLIC PLAYER
// ==========================================================

export interface PublicPlayerChoice {
  id: string;

  player_id: string;

  name: string;

  team_abbrev: string;
  team_name: string;

  decade: string;

  seasons: string[];

  peak_season: string;

  stats: PlayerStats;

  roles: PlayerRole[];
}


// ==========================================================
// DRAFT ROUND
// ==========================================================
//
// era_key is the authoritative canonical franchise/decade
// identity.
//
// Example:
//
//   MEM:2000s
//
// Display fields may be:
//
//   team_abbrev = VAN / MEM
//
// ==========================================================

export interface DraftRound {
  round_id: string;

  round_number: number;

  era_key: string;

  team_id: string;

  team_abbrev: string;

  team_name: string;

  decade: string;

  choices:
    PublicPlayerChoice[];
}


// ==========================================================
// DRAFT PICK
// ==========================================================

export interface DraftPick {
  round_id: string;

  player_era_id: string;
}


// ==========================================================
// GRADES
// ==========================================================

export interface CategoryGrades {
  talent: number;

  scoring: number;
  shooting: number;

  creation: number;
  playmaking: number;

  spacing: number;

  defense: number;

  rebounding: number;

  off_ball: number;

  durability: number;

  role_fit: number;
}


// ==========================================================
// EVALUATION PLAYER
// ==========================================================

export interface EvaluationPlayer {
  id: string;

  name: string;

  team_abbrev: string;
  team_name: string;

  decade: string;

  peak_season: string;

  roles: PlayerRole[];
}


// ==========================================================
// FILM ROOM
// ==========================================================

export interface FilmRoom {
  headline: string;

  summary: string;

  strengths: string[];

  weaknesses: string[];

  why_not_82_0: string;

  best_improvement: string;

  archetype: string;
}


// ==========================================================
// FINAL EVALUATION
// ==========================================================

export interface LineupEvaluation {
  wins: number;

  losses: number;

  record: string;

  overall_score: number;

  grades: CategoryGrades;

  players: EvaluationPlayer[];

  film_room: FilmRoom;

  perfect_season: boolean;
}