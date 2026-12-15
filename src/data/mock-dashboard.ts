import type {
  DashboardGame,
  DashboardResponse,
  DashboardSnapshot,
  RiskProfileKey,
  RiskWager,
} from "@/lib/types";


// ==========================================================
// SNAPSHOT
// ==========================================================

function createSnapshot(
  id: string,
  awayScore: number,
  homeScore: number,
  homeMargin: number,
  total: number,
  recommendation:
    | "BET"
    | "LEAN"
    | "NO_BET",
  reasoning: string,
  riskProfiles:
    DashboardSnapshot["risk_profiles"]
): DashboardSnapshot {
  return {
    snapshot_id: id,

    timestamp:
      new Date().toISOString(),

    type: "DEMO",

    model: {
      away_score:
        awayScore,

      home_score:
        homeScore,

      home_margin:
        homeMargin,

      away_margin:
        -homeMargin,

      total,

      confidence:
        76,

      sample_confidence:
        "MEDIUM",
    },

    market: {
      spread: null,

      total: null,

      moneyline: null,

      edge_vs_best:
        null,

      home_spread:
        null,

      market_total:
        null,

      provider:
        null,
    },

    alternate_lines:
      null,

    risk_profiles:
      riskProfiles,

    analyst: {
      selected_risk_profile:
        "MODERATE",

      recommendation,

      market:
        "SPREAD",

      side:
        null,

      line:
        null,

      edge:
        null,

      confidence:
        recommendation ===
        "BET"
          ? "HIGH"
          : "MEDIUM",

      reasoning,
    },

    judge: {
      verdict:
        "PASS",

      score:
        94,

      human_review:
        false,
    },

    injuries: {
      away: {
        out:
          0,

        uncertain:
          1,

        detail:
          null,
      },

      home: {
        out:
          1,

        uncertain:
          0,

        detail:
          null,
      },
    },

    why_this_pick: [
      "The deterministic projection shows a meaningful difference from the current market.",

      "The selected risk profile determines whether the available edge is actionable.",

      "No unresolved safety issue prevents evaluation.",
    ],

    warnings: [
      "Demo data is being shown until live prediction snapshots are available.",
    ],

    diagnostics:
      null,
  };
}


// ==========================================================
// WAGER
// ==========================================================

function wager(
  status: string,
  actionable: boolean,
  market: string,
  selection:
    | string
    | null,
  point:
    | number
    | null,
  price:
    | number
    | null,
  bookmaker:
    | string
    | null,
  edge:
    | number
    | null,
  lineType: string
): RiskWager {
  return {
    status,

    actionable,

    market,

    wager:
      selection,

    line_type:
      lineType,

    point,

    price,

    bookmaker,

    model_edge:
      edge,
  };
}


// ==========================================================
// PROFILE RECOMMENDATIONS
// ==========================================================

function createProfileRecommendations(): DashboardGame["profile_recommendations"] {
  return {
    CONSERVATIVE: {
      morning:
        null,

      latest:
        null,

      latest_calculated:
        false,

      effective:
        null,

      effective_source:
        "DEMO",
    },

    MODERATE: {
      morning:
        null,

      latest:
        null,

      latest_calculated:
        false,

      effective:
        null,

      effective_source:
        "DEMO",
    },

    AGGRESSIVE: {
      morning:
        null,

      latest:
        null,

      latest_calculated:
        false,

      effective:
        null,

      effective_source:
        "DEMO",
    },
  };
}


// ==========================================================
// GAMES
// ==========================================================

const games:
  DashboardGame[] = [
  // ========================================================
  // BOSTON @ NEW YORK
  // ========================================================

  {
    game_id:
      "demo-bos-nyk",

    matchup:
      "Boston @ New York",

    away_team:
      "Boston",

    home_team:
      "New York",

    commence_time:
      new Date(
        Date.now() +
          4 *
            60 *
            60 *
            1000
      ).toISOString(),

    latest_snapshot_type:
      "DEMO",

    latest:
      createSnapshot(
        "demo-bos-nyk",

        118,

        112,

        -6,

        230,

        "LEAN",

        "The model favors Boston, but the Moderate profile keeps this below a full BET because the available edge is not strong enough after uncertainty controls.",

        {
          CONSERVATIVE:
            wager(
              "NO_EDGE",

              false,

              "SPREAD",

              "Boston -2.5",

              -2.5,

              -135,

              "Demo Sportsbook",

              3.5,

              "ALTERNATE"
            ),

          MODERATE:
            wager(
              "RISK_PROFILE_RESTRICTED",

              false,

              "SPREAD",

              "Boston -3.5",

              -3.5,

              -110,

              "Demo Sportsbook",

              2.5,

              "STANDARD"
            ),

          AGGRESSIVE:
            wager(
              "ACTIONABLE",

              true,

              "SPREAD",

              "Boston -4.5",

              -4.5,

              140,

              "Demo Sportsbook",

              1.5,

              "ALTERNATE"
            ),
        }
      ),

    snapshots: {
      morning:
        null,

      pretip:
        null,

      pregame:
        null,
    },

    profile_recommendations:
      createProfileRecommendations(),

    movement:
      null,

    snapshot_count:
      1,
  },


  // ========================================================
  // DENVER @ PHOENIX
  // ========================================================

  {
    game_id:
      "demo-den-phx",

    matchup:
      "Denver @ Phoenix",

    away_team:
      "Denver",

    home_team:
      "Phoenix",

    commence_time:
      new Date(
        Date.now() +
          5.5 *
            60 *
            60 *
            1000
      ).toISOString(),

    latest_snapshot_type:
      "DEMO",

    latest:
      createSnapshot(
        "demo-den-phx",

        121,

        113,

        -8,

        234,

        "BET",

        "Denver maintains a meaningful injury-adjusted advantage relative to the market, and the Moderate profile clears the required threshold.",

        {
          CONSERVATIVE:
            wager(
              "ACTIONABLE",

              true,

              "SPREAD",

              "Denver -3.5",

              -3.5,

              -135,

              "Demo Sportsbook",

              4.5,

              "ALTERNATE"
            ),

          MODERATE:
            wager(
              "ACTIONABLE",

              true,

              "SPREAD",

              "Denver -5.5",

              -5.5,

              115,

              "Demo Sportsbook",

              2.5,

              "ALTERNATE"
            ),

          AGGRESSIVE:
            wager(
              "ACTIONABLE",

              true,

              "SPREAD",

              "Denver -6.5",

              -6.5,

              145,

              "Demo Sportsbook",

              1.5,

              "ALTERNATE"
            ),
        }
      ),

    snapshots: {
      morning:
        null,

      pretip:
        null,

      pregame:
        null,
    },

    profile_recommendations:
      createProfileRecommendations(),

    movement:
      null,

    snapshot_count:
      1,
  },


  // ========================================================
  // ORLANDO @ WASHINGTON
  // ========================================================

  {
    game_id:
      "demo-orl-was",

    matchup:
      "Orlando @ Washington",

    away_team:
      "Orlando",

    home_team:
      "Washington",

    commence_time:
      new Date(
        Date.now() +
          7 *
            60 *
            60 *
            1000
      ).toISOString(),

    latest_snapshot_type:
      "DEMO",

    latest:
      createSnapshot(
        "demo-orl-was",

        116,

        108,

        -8,

        224,

        "BET",

        "The model shows a strong Orlando advantage while the selected line preserves enough model cushion for the Moderate profile.",

        {
          CONSERVATIVE:
            wager(
              "ACTIONABLE",

              true,

              "SPREAD",

              "Orlando -2.5",

              -2.5,

              -140,

              "Demo Sportsbook",

              5.5,

              "ALTERNATE"
            ),

          MODERATE:
            wager(
              "ACTIONABLE",

              true,

              "SPREAD",

              "Orlando -5.5",

              -5.5,

              125,

              "Demo Sportsbook",

              2.5,

              "ALTERNATE"
            ),

          AGGRESSIVE:
            wager(
              "ACTIONABLE",

              true,

              "SPREAD",

              "Orlando -6.5",

              -6.5,

              150,

              "Demo Sportsbook",

              1.5,

              "ALTERNATE"
            ),
        }
      ),

    snapshots: {
      morning:
        null,

      pretip:
        null,

      pregame:
        null,
    },

    profile_recommendations:
      createProfileRecommendations(),

    movement:
      null,

    snapshot_count:
      1,
  },
];


// ==========================================================
// DASHBOARD RESPONSE
// ==========================================================

export const mockDashboard:
  DashboardResponse = {
  success:
    true,

  api_version:
    "NBA_V4_DEMO",

  generated_at:
    new Date().toISOString(),

  product: {
    name:
      "Possession Atlas",

    mode:
      "DEMO",

    description:
      "NBA model projections, market comparison, risk-adjusted recommendations, and interactive basketball games.",
  },

  features: {
    today:
      true,

    risk_tolerance:
      true,

    alternate_lines:
      true,

    injuries:
      true,

    line_movement:
      true,

    model_explanations:
      true,

    quality_control:
      true,

    results:
      true,

    model_methodology:
      true,

    games: {
      enabled:
        true,

      eighty_two_zero: {
        enabled:
          true,

        status:
          "IN_DEVELOPMENT",

        route:
          "/games/82-0",

        description:
          "Build a five-player lineup from random NBA team-and-decade combinations.",
      },

      guess_the_line: {
        enabled:
          true,

        status:
          "IN_DEVELOPMENT",

        route:
          "/games/guess-the-line",

        description:
          "Guess the Vegas spread and total before revealing the market.",
      },
    },
  },

  risk_profiles: [
    {
      key:
        "CONSERVATIVE",

      label:
        "Conservative",

      description:
        "Prioritizes stronger model cushion and lower uncertainty.",
    },

    {
      key:
        "MODERATE",

      label:
        "Moderate",

      description:
        "Balances model edge, uncertainty, and sportsbook price.",
    },

    {
      key:
        "AGGRESSIVE",

      label:
        "Aggressive",

      description:
        "Accepts more uncertainty and may use harder alternate lines for stronger prices.",
    },
  ],

  default_risk_profile:
    "MODERATE" as RiskProfileKey,

  slate: {
    games_available:
      games.length,

    first_game_time:
      games[0]
        ?.commence_time ??
      null,

    last_game_time:
      games[
        games.length - 1
      ]?.commence_time ??
      null,
  },

  games,
};