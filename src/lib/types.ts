export type RiskProfileKey =
  | "CONSERVATIVE"
  | "MODERATE"
  | "AGGRESSIVE";

export type Recommendation =
  | "BET"
  | "LEAN"
  | "NO_BET"
  | "WAIT_FOR_UPDATE"
  | "HUMAN_REVIEW"
  | null;

export interface RiskProfileDefinition {
  key: RiskProfileKey;
  label: string;
  description: string;
}

// ==========================================================
// RISK / RECOMMENDATIONS
// ==========================================================

export interface RiskWager {
  status: string | null;
  actionable: boolean;

  market: string | null;
  side?: string | null;
  wager: string | null;
  line_type: string | null;

  point: number | null;
  price: number | null;

  bookmaker: string | null;
  /** Probability advantage in percentage points (legacy-compatible display field). */
  model_edge: number | null;
  /** True cushion versus the selected line, in scoreboard points. */
  model_edge_points?: number | null;
  modeled_probability?: number | null;
  implied_probability?: number | null;
  probability_edge?: number | null;
  source?: string | null;
}

export interface ProfileRecommendation {
  morning: RiskWager | null;

  latest: RiskWager | null;
  latest_calculated: boolean;

  effective: RiskWager | null;
  effective_source: string;
}

// ==========================================================
// MODEL
// ==========================================================

export interface ModelSnapshot {
  away_score: number | null;
  home_score: number | null;

  home_margin: number | null;
  away_margin: number | null;

  total: number | null;

  confidence: number | null;
  sample_confidence: string | null;
}

// ==========================================================
// MARKET
// ==========================================================

export interface MarketSpread {
  market?: string | null;

  side?: string | null;
  team?: string | null;

  home_point?: number | null;
  away_point?: number | null;

  home_spread?: number | null;

  line?: number | null;
  point?: number | null;

  odds?: number | null;

  provider?: string | null;
  sportsbook?: string | null;

  source_type?: string | null;

  edge?: number | null;
  edge_points?: number | null;

  outlier_level?: string | null;
  verification_required?: boolean;

  is_best_available_multibook?: boolean;

  [key: string]: unknown;
}

export interface MarketTotal {
  market?: string | null;

  side?: string | null;
  team?: string | null;

  line?: number | null;
  point?: number | null;

  odds?: number | null;

  provider?: string | null;
  sportsbook?: string | null;

  source_type?: string | null;

  edge?: number | null;
  edge_points?: number | null;

  outlier_level?: string | null;
  verification_required?: boolean;

  is_best_available_multibook?: boolean;

  [key: string]: unknown;
}

export interface MoneylineSide {
  side?: string | null;
  team?: string | null;

  sportsbook?: string | null;

  odds?: number | null;

  implied_probability?: number | null;

  [key: string]: unknown;
}

export interface MoneylineMarket {
  away?: MoneylineSide | null;
  home?: MoneylineSide | null;

  [key: string]: unknown;
}

export interface EdgeOpportunity {
  side?: string | null;
  team?: string | null;

  sportsbook?: string | null;

  line?: number | null;
  odds?: number | null;

  edge?: number | null;
  edge_points?: number | null;

  outlier_level?: string | null;
  verification_required?: boolean;

  [key: string]: unknown;
}

export interface EdgeVsBest {
  home_spread_points?: number | null;
  away_spread_points?: number | null;

  over_points?: number | null;
  under_points?: number | null;

  best_spread_opportunity?: EdgeOpportunity | null;
  best_total_opportunity?: EdgeOpportunity | null;

  spread?: {
    edge?: number | null;
    side?: string | null;
    market_line?: number | null;
    provider?: string | null;
    [key: string]: unknown;
  } | null;

  total?: {
    edge?: number | null;
    side?: string | null;
    market_line?: number | null;
    provider?: string | null;
    [key: string]: unknown;
  } | null;

  note?: string | null;

  [key: string]: unknown;
}

export interface MarketSnapshot {
  spread: MarketSpread | null;
  total: MarketTotal | null;

  moneyline:
    | MoneylineMarket
    | null;

  edge_vs_best:
    | EdgeVsBest
    | null;

  home_spread: number | null;
  market_total: number | null;

  provider: string | null;
}

// ==========================================================
// ALTERNATE LINES
// ==========================================================

export interface AlternateSpread {
  market?: string | null;

  side?: string | null;
  team?: string | null;

  point?: number | null;
  price?: number | null;

  sportsbook?: string | null;
  bookmaker_key?: string | null;

  model_edge?: number | null;
  model_edge_points?: number | null;
  modeled_probability?: number | null;
  implied_probability?: number | null;
  probability_edge?: number | null;
}

export interface AlternateTotal {
  market?: string | null;

  side?: string | null;
  team?: string | null;

  point?: number | null;
  price?: number | null;

  sportsbook?: string | null;
  bookmaker_key?: string | null;

  model_edge?: number | null;
  model_edge_points?: number | null;
  modeled_probability?: number | null;
  implied_probability?: number | null;
  probability_edge?: number | null;
}

export interface AlternateLinesSnapshot {
  available: boolean;

  status?: string | null;

  match_method?: string | null;
  match_ambiguous?: boolean;

  event_id?: string | null;

  spreads_available?: boolean;
  totals_available?: boolean;

  spread_count: number;
  total_count: number;

  spread_bookmaker_count?:
    | number
    | null;

  total_bookmaker_count?:
    | number
    | null;

  spread_coverage?:
    | string
    | null;

  total_coverage?:
    | string
    | null;

  best_spread:
    | AlternateSpread
    | null;

  best_total:
    | AlternateTotal
    | null;

  spreads: AlternateSpread[];
  totals: AlternateTotal[];
}

// ==========================================================
// ANALYST / JUDGE
// ==========================================================

export interface AnalystSnapshot {
  selected_risk_profile: string;

  recommendation: Recommendation;

  market: string | null;
  side: string | null;

  line:
    | string
    | number
    | null;

  edge: number | null;

  confidence: string | null;

  reasoning: string | null;

  human_review?: boolean;
}

export interface JudgeSnapshot {
  verdict: string | null;

  score: number | null;

  human_review: boolean;
}

// ==========================================================
// PRETIP PLAYER SHAPE
// ==========================================================

export interface PlayerMatch {
  matched?: boolean;

  method?: string | null;
}

export interface PlayerProfile {
  player?: string | null;
  team?: string | null;

  minutes_per_game?:
    | number
    | null;

  points_per_game?:
    | number
    | null;

  assists_per_game?:
    | number
    | null;

  rebounds_per_game?:
    | number
    | null;

  usage?: number | null;
}

export interface PlayerImpact {
  score?: number | null;

  role?: string | null;

  injury_impact_level?:
    | string
    | null;

  confidence?: string | null;

  status_weight?:
    | number
    | null;

  material?: boolean;
}

export interface InjuryClassification {
  uncertain?: boolean;

  unavailable?: boolean;

  probable?: boolean;

  active?: boolean;

  material?: boolean;
}

// ==========================================================
// INJURY PLAYER
// Supports BOTH PREGAME flattened shape and PRETIP nested shape.
// ==========================================================

export interface InjuryPlayer {
  player_id?: string | null;
  espn_player_id?: string | null;

  player?: string | null;
  team?: string | null;

  matched_player_name?:
    | string
    | null;

  position?: string | null;

  status?: string | null;

  injury_type?: string | null;

  // PRETIP calls the injury text "detail".
  detail?: string | null;

  return_date?: string | null;

  matched?: boolean;

  match_method?: string | null;

  // PREGAME flattened fields
  role?: string | null;

  // V2.5.2b UI explainability: player stature is independent of recent minutes.
  stature?: string | null;
  absence_context?: string | null;

  impact_score?: number | null;

  weighted_status_impact?:
    | number
    | null;

  injury_impact?:
    | number
    | null;

  confidence?: string | null;

  minutes_per_game?:
    | number
    | null;

  points_per_game?:
    | number
    | null;

  // PRETIP nested fields
  player_match?:
    | PlayerMatch
    | null;

  player_profile?:
    | PlayerProfile
    | null;

  player_impact?:
    | PlayerImpact
    | null;

  classification?:
    | InjuryClassification
    | null;
}

// ==========================================================
// INJURY SUMMARY
// Supports PREGAME + PRETIP.
// ==========================================================

export interface InjurySummary {
  players_reported?: number;

  players_matched?: number;

  players_unmatched?: number;

  injuries_reported?: number;

  relevant_injuries?: number;

  matched_relevant_injuries?: number;

  confirmed_out_count?: number;

  uncertain_count?: number;

  probable_count?: number;

  impact_level?: string | null;

  missing_rotation_minutes?:
    | number
    | null;

  missing_scoring_ppg?:
    | number
    | null;

  impact_coverage?:
    | string
    | null;

  impact_coverage_rate?:
    | number
    | null;

  name_match_rate?:
    | number
    | null;

  name_match_quality?:
    | string
    | null;

  data_quality?:
    | string
    | null;

  material_uncertain_count?:
    | number
    | null;

  unmatched_material_risk_count?:
    | number
    | null;

  human_review_required?:
    boolean;

  review_reasons?: string[];

  warnings?: string[];
}

// ==========================================================
// INJURY ADJUSTMENT
// ==========================================================

export interface InjuryPlayerAdjustment {
  player?: string | null;

  status?: string | null;

  role?: string | null;

  // V2.5.2b UI explainability: player stature is independent of recent minutes.
  stature?: string | null;
  absence_context?: string | null;

  impact_score?: number | null;

  minutes_per_game?:
    | number
    | null;

  status_weight?:
    | number
    | null;

  confidence?: string | null;

  offensive_rating_penalty?:
    | number
    | null;

  defensive_rating_penalty?:
    | number
    | null;

  total_rating_burden?:
    | number
    | null;
}

export interface InjuryAdjustment {
  team?: string | null;

  players_reported?: number;

  players_used?: number;

  data_quality?: string | null;

  human_review_required?:
    boolean;

  material_uncertain_count?:
    | number
    | null;

  unmatched_material_risk_count?:
    | number
    | null;

  review_reasons?: string[];

  raw_offensive_rating_penalty?:
    | number
    | null;

  raw_defensive_rating_penalty?:
    | number
    | null;

  offensive_rating_penalty?:
    | number
    | null;

  defensive_rating_penalty?:
    | number
    | null;

  offensive_projected_point_effect?:
    | number
    | null;

  defensive_projected_point_effect?:
    | number
    | null;

  total_rating_burden?:
    | number
    | null;

  player_adjustments?:
    InjuryPlayerAdjustment[];
}

// ==========================================================
// INJURY COLLECTION
// ==========================================================

export interface InjuryCollection {
  team?: string | null;

  summary?:
    | InjurySummary
    | null;

  confirmed_out?: InjuryPlayer[];

  uncertain_players?:
    InjuryPlayer[];

  probable_players?:
    InjuryPlayer[];

  active_players?:
    InjuryPlayer[];

  unmatched_players?:
    InjuryPlayer[];

  injury_adjustment?:
    | InjuryAdjustment
    | null;

  [key: string]: unknown;
}

export interface InjuryDetail
  extends InjuryCollection {
  // PRETIP stores the fresh report here.
  pretip?:
    | InjuryCollection
    | null;

  morning?:
    | InjuryCollection
    | null;

  pregame?:
    | InjuryCollection
    | null;

  // PRETIP adjustment can sit beside pretip.
  injury_adjustment?:
    | InjuryAdjustment
    | null;
}

export interface InjurySide {
  out: number;

  uncertain: number;

  detail:
    | InjuryDetail
    | null;
}

// ==========================================================
// MARKET CONSENSUS / MOVEMENT
// ==========================================================

export interface MarketConsensusPoint {
  home_spread?:
    | number
    | null;

  away_spread?:
    | number
    | null;

  total?:
    | number
    | null;

  provider?:
    | string
    | null;

  is_multibook_consensus?:
    boolean;

  [key: string]: unknown;
}

export interface MarketConsensus {
  method?: string | null;

  away_spread?:
    | number
    | null;

  home_spread?:
    | number
    | null;

  expected_home_margin?:
    | number
    | null;

  total?:
    | number
    | null;

  morning?:
    | MarketConsensusPoint
    | null;

  market_430?:
    | MarketConsensusPoint
    | null;

  pretip?:
    | MarketConsensusPoint
    | null;

  pregame?:
    | MarketConsensusPoint
    | null;

  [key: string]: unknown;
}

export interface LineMovementDiagnostics {
  morning_to_430_spread?:
    | number
    | null;

  late_to_pregame_spread?:
    | number
    | null;

  morning_to_pregame_spread?:
    | number
    | null;

  late_to_pretip_spread?:
    | number
    | null;

  morning_to_pretip_spread?:
    | number
    | null;

  morning_to_430_total?:
    | number
    | null;

  late_to_pregame_total?:
    | number
    | null;

  morning_to_pregame_total?:
    | number
    | null;

  late_to_pretip_total?:
    | number
    | null;

  morning_to_pretip_total?:
    | number
    | null;

  material_spread_move?:
    boolean;

  material_total_move?:
    boolean;

  material_move?: boolean;

  reason_codes?: string[];

  reason_summary?:
    | string
    | null;
}

export interface MarketQuality {
  provider?: string | null;

  market_source?:
    | string
    | null;

  fresh_espn_market_available?:
    boolean;

  spread_available?:
    boolean;

  total_available?:
    boolean;

  market_430_available?:
    boolean;

  sportsbooks_compared?:
    number;

  has_outliers?: boolean;

  requires_verification?:
    boolean;

  outlier_count?: number;

  outlier_opportunities?:
    unknown[];

  line_movement?:
    | LineMovementDiagnostics
    | null;

  [key: string]: unknown;
}

// ==========================================================
// SIGNALS
// ==========================================================

export interface ProprietarySignals {
  version?: string | null;

  roster_shock_index?:
    | number
    | null;

  matchup_friction_index?:
    | number
    | null;

  information_freshness_score?:
    | number
    | null;

  market_resistance_index?:
    | number
    | null;

  edge_integrity_score?:
    | number
    | null;

  context_divergence_index?:
    | number
    | null;

  volatility_tax?:
    | number
    | null;

  signal_quality_score?:
    | number
    | null;

  signal_quality_tier?:
    | string
    | null;

  [key: string]: unknown;
}

// ==========================================================
// EXTERNAL TEAM STRENGTH
// ==========================================================

export interface ExternalTeamStrengthSide {
  team?: string | null;

  abbreviation?: string | null;

  championship_odds?:
    | string
    | null;

  market_strength_rank?:
    | number
    | null;

  market_strength_score?:
    | number
    | null;

  normalized_championship_probability_pct?:
    | number
    | null;

  [key: string]: unknown;
}

export interface ExternalTeamStrength {
  available?: boolean;

  source?: string | null;

  purpose?: string | null;

  affects_projection?: boolean;

  interpretation?:
    | string
    | null;

  away?:
    | ExternalTeamStrengthSide
    | null;

  home?:
    | ExternalTeamStrengthSide
    | null;

  comparison?: {
    market_prior_favorite?:
      | string
      | null;

    model_favorite?:
      | string
      | null;

    rank_difference?:
      | number
      | null;

    strength_score_difference?:
      | number
      | null;

    disagreement?: boolean;

    disagreement_level?:
      | string
      | null;

    disagreement_reason?:
      | string
      | null;

    human_review_suggested?:
      boolean;

    [key: string]: unknown;
  } | null;

  data_quality?: {
    futures_teams_available?:
      number;

    away_team_matched?:
      boolean;

    home_team_matched?:
      boolean;

    complete?: boolean;

    [key: string]: unknown;
  } | null;

  [key: string]: unknown;
}

// ==========================================================
// DIAGNOSTICS
// ==========================================================

export interface EdgeVsConsensus {
  spread_points?:
    | number
    | null;

  spread_direction?:
    | string
    | null;

  spread_strength?:
    | string
    | null;

  total_points?:
    | number
    | null;

  total_direction?:
    | string
    | null;

  total_strength?:
    | string
    | null;

  spread?: {
    pretip_edge?:
      | number
      | null;

    side?:
      | string
      | null;

    [key: string]: unknown;
  } | null;

  total?: {
    pretip_edge?:
      | number
      | null;

    side?:
      | string
      | null;

    [key: string]: unknown;
  } | null;

  note?: string | null;

  [key: string]: unknown;
}

export interface SnapshotDiagnostics {
  market_consensus?:
    | MarketConsensus
    | null;

  edge_vs_consensus?:
    | EdgeVsConsensus
    | null;

  market_quality?:
    | MarketQuality
    | null;

  proprietary_signals?:
    | ProprietarySignals
    | null;

  external_team_strength?:
    | ExternalTeamStrength
    | null;

  [key: string]: unknown;
}

// ==========================================================
// SNAPSHOT
// ==========================================================

export interface DashboardSnapshot {
  snapshot_id: string | null;

  timestamp: string | null;

  type: string;

  model: ModelSnapshot;

  market: MarketSnapshot;

  alternate_lines:
    | AlternateLinesSnapshot
    | null;

  risk_profiles: Record<
    RiskProfileKey,
    RiskWager
  >;

  analyst: AnalystSnapshot;

  judge: JudgeSnapshot;

  injuries: {
    away: InjurySide;
    home: InjurySide;
  };

  why_this_pick: string[];

  warnings: string[];

  diagnostics?:
    | SnapshotDiagnostics
    | null;
}

// ==========================================================
// MOVEMENT
// ==========================================================

export interface Movement {
  from_snapshot_type?:
    | string
    | null;

  to_snapshot_type?:
    | string
    | null;

  morning_away_score?:
    | number
    | null;

  latest_away_score?:
    | number
    | null;

  away_score_change?:
    | number
    | null;

  morning_home_score?:
    | number
    | null;

  latest_home_score?:
    | number
    | null;

  home_score_change?:
    | number
    | null;

  morning_model_home_margin?:
    | number
    | null;

  latest_model_home_margin?:
    | number
    | null;

  model_home_margin_change:
    | number
    | null;

  morning_model_total?:
    | number
    | null;

  latest_model_total?:
    | number
    | null;

  model_total_change:
    | number
    | null;

  morning_home_spread?:
    | number
    | null;

  latest_home_spread?:
    | number
    | null;

  spread_change?:
    | number
    | null;

  morning_market_total?:
    | number
    | null;

  latest_market_total?:
    | number
    | null;

  total_change?:
    | number
    | null;

  morning_recommendation?:
    Recommendation;

  latest_recommendation?:
    Recommendation;

  recommendation_changed:
    boolean;

  morning_risk_profile?:
    | string
    | null;

  latest_risk_profile?:
    | string
    | null;

  risk_profile_changed:
    boolean;
}

// ==========================================================
// GAME
// ==========================================================

export interface DashboardGame {
  game_id: string;

  matchup: string;

  away_team: string;

  home_team: string;

  commence_time:
    | string
    | null;

  latest_snapshot_type:
    string;

  latest: DashboardSnapshot;

  snapshots: {
    morning:
      | DashboardSnapshot
      | null;

    pretip:
      | DashboardSnapshot
      | null;

    pregame?:
      | DashboardSnapshot
      | null;
  };

  profile_recommendations:
    Record<
      RiskProfileKey,
      ProfileRecommendation
    >;

  movement:
    | Movement
    | null;

  snapshot_count: number;
}

// ==========================================================
// PRODUCT FEATURES
// ==========================================================

export interface ProductFeatures {
  today: boolean;

  risk_tolerance: boolean;

  alternate_lines: boolean;

  injuries: boolean;

  line_movement: boolean;

  model_explanations: boolean;

  quality_control: boolean;

  results: boolean;

  model_methodology: boolean;

  games: {
    enabled: boolean;

    eighty_two_zero: {
      enabled: boolean;
      status: string;
      route: string;
      description: string;
    };

    guess_the_line: {
      enabled: boolean;
      status: string;
      route: string;
      description: string;
    };
  };
}

// ==========================================================
// DASHBOARD RESPONSE
// ==========================================================

export interface DashboardResponse {
  success: boolean;

  api_version: string;

  generated_at: string;

  product: {
    name: string;
    mode: string;
    description: string;
  };

  features: ProductFeatures;

  risk_profiles:
    RiskProfileDefinition[];

  default_risk_profile:
    RiskProfileKey;

  slate: {
    games_available: number;

    first_game_time:
      | string
      | null;

    last_game_time:
      | string
      | null;
  };

  games: DashboardGame[];
}