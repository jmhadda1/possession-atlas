"use client";

import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock3,
  HeartPulse,
  LineChart,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { useState } from "react";

import Badge from "@/components/ui/Badge";

import {
  formatAmericanOdds,
  formatNumber,
  formatSigned,
  formatTime,
} from "@/lib/format";

import type {
  DashboardGame,
  DashboardSnapshot,
  InjuryCollection,
  InjuryPlayer,
  InjurySide,
  RiskProfileKey,
  RiskWager,
} from "@/lib/types";

interface GameCardProps {
  game: DashboardGame;
  riskProfile: RiskProfileKey;
}

type BadgeTone =
  | "green"
  | "amber"
  | "red"
  | "blue"
  | "neutral";

type NormalizedInjuryPlayer = {
  name: string;
  status: string;
  injury: string | null;
  position: string | null;
  role: string | null;
  stature: string | null;
  absenceContext: string | null;
  impactScore: number | null;
  ppg: number | null;
  mpg: number | null;
};

type DerivedPick = {
  profile: RiskProfileKey;
  label: string;
  description: string;
  market: "SPREAD" | "TOTAL";
  team: string | null;
  side: string | null;
  point: number;
  price: number;
  sportsbook: string | null;
  modelEdge: number;
  breakEven: number;
  valueScore: number;
  source: string;
};



// ==========================================================
// CONFIG
// ==========================================================

const CONSERVATIVE_MAX_JUICE = -275;

/*
 * ==========================================================
 * AGGRESSIVE PROFILE
 * ==========================================================
 *
 * Aggressive is probability/value driven.
 *
 * Requirements:
 *
 * 1. Alternate must be harder than Moderate.
 * 2. Price must be +140 or better.
 * 3. Estimated model hit probability must be >= 50%.
 * 4. Model probability must beat sportsbook break-even
 *    probability by at least 5 percentage points.
 *
 * We currently use an NBA scoring-margin approximation
 * until enough Possession Atlas historical results exist to
 * calibrate these values from our own prediction errors.
 */

const AGGRESSIVE_MIN_PRICE = 140;

const AGGRESSIVE_MAX_PRICE = 350;

const AGGRESSIVE_MIN_HIT_PROBABILITY =
  0.5;

const AGGRESSIVE_MIN_PROBABILITY_EDGE =
  0.05;

/*
 * Initial uncertainty assumptions.
 *
 * Spread outcomes are modeled with roughly
 * 12 points of game-level error.
 *
 * Total outcomes are slightly more volatile.
 *
 * These should eventually be replaced by
 * empirically measured Possession Atlas MAE / RMSE.
 */

const AGGRESSIVE_SPREAD_STD_DEV =
  12;

const AGGRESSIVE_TOTAL_STD_DEV =
  15;

/*
 * Conservative can still move up to six points
 * safer from Moderate. This prevents it from
 * wandering into absurd alternate spreads while
 * still allowing something like:
 *
 * MIL +12.5 -> MIL +17.5 / +18.5
 */
const CONSERVATIVE_MOVE_LIMIT = 6;

// ==========================================================
// BASIC HELPERS
// ==========================================================

function humanize(value: string) {
  return value
    .replaceAll("_", " ")
    .toLowerCase()
    .replace(/\b\w/g, (char) =>
      char.toUpperCase()
    );
}

function normalizeTeamName(
  value: string | null | undefined
) {
  return (value ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

function sameTeam(
  first: string | null | undefined,
  second: string | null | undefined
) {
  return (
    normalizeTeamName(first) !== "" &&
    normalizeTeamName(first) ===
      normalizeTeamName(second)
  );
}

function statusTone(
  status: string | null
): BadgeTone {
  switch (status) {
    case "ACTIONABLE":
    case "BET":
      return "green";

    case "WAIT_FOR_UPDATE":
    case "WAIT_MAJOR_ABSENCE":
      return "blue";

    case "HUMAN_REVIEW":
    case "HUMAN_REVIEW_INJURY":
    case "RISK_PROFILE_RESTRICTED":
    case "LEAN":
      return "amber";

    case "NO_BET":
    case "NO_BET_SAFETY":
    case "NO_EDGE":
      return "red";

    default:
      return "neutral";
  }
}

function statusLabel(
  status: string | null
) {
  switch (status) {
    case "ACTIONABLE":
    case "BET":
      return "BET";

    case "WAIT_FOR_UPDATE":
    case "WAIT_MAJOR_ABSENCE":
      return "WAIT";

    case "HUMAN_REVIEW":
    case "HUMAN_REVIEW_INJURY":
      return "REVIEW";

    case "RISK_PROFILE_RESTRICTED":
    case "LEAN":
      return "LEAN";

    case "NO_BET":
    case "NO_BET_SAFETY":
    case "NO_EDGE":
      return "NO BET";

    default:
      return status
        ? humanize(status)
        : "NO BET";
  }
}

function qcLabel(
  verdict: string | null
) {
  switch (verdict) {
    case "PASS":
    case "MODEL_READY":
      return "Model Confidence";

    case "REVISE":
    case "LOW_CONFIDENCE":
      return "Low Model Confidence";

    case "HUMAN_REVIEW":
      return "Human Review Required";

    case "PRETIP_V4_RESCORE_ENGINE":
      return "PRETIP Check Passed";

    default:
      return verdict
        ? humanize(verdict)
        : "QC Pending";
  }
}

function signedLine(
  value:
    | number
    | null
    | undefined
) {
  if (
    value === null ||
    value === undefined
  ) {
    return "—";
  }

  if (value === 0) {
    return "PK";
  }

  return `${
    value > 0 ? "+" : ""
  }${formatNumber(value, 1)}`;
}

function changeText(
  value:
    | number
    | null
    | undefined
) {
  if (
    value === null ||
    value === undefined
  ) {
    return "—";
  }

  if (value === 0) {
    return "0.0";
  }

  return `${
    value > 0 ? "+" : ""
  }${formatNumber(value, 1)}`;
}

// ==========================================================
// ODDS
// ==========================================================

function impliedProbability(
  americanOdds: number
) {
  if (americanOdds < 0) {
    return (
      Math.abs(americanOdds) /
      (
        Math.abs(americanOdds) +
        100
      )
    );
  }

  return (
    100 /
    (americanOdds + 100)
  );
}

// ==========================================================
// AGGRESSIVE PROBABILITY MODEL
// ==========================================================

function normalCdf(
  value: number
) {
  /*
   * Fast approximation of the standard normal CDF.
   *
   * Accurate enough for ranking alternate-line
   * candidates in the UI.
   */

  const sign =
    value < 0
      ? -1
      : 1;

  const x =
    Math.abs(value) /
    Math.sqrt(2);

  const t =
    1 /
    (
      1 +
      0.3275911 * x
    );

  const a1 =
    0.254829592;

  const a2 =
    -0.284496736;

  const a3 =
    1.421413741;

  const a4 =
    -1.453152027;

  const a5 =
    1.061405429;

  const erf =
    1 -
    (
      (
        (
          (
            (
              a5 * t +
              a4
            ) *
              t +
            a3
          ) *
            t +
          a2
        ) *
          t +
        a1
      ) *
        t *
        Math.exp(
          -x * x
        )
    );

  return (
    0.5 *
    (
      1 +
      sign * erf
    )
  );
}


function estimatedHitProbability(
  edge: number,
  market:
    | "SPREAD"
    | "TOTAL"
) {
  const standardDeviation =
    market === "SPREAD"
      ? AGGRESSIVE_SPREAD_STD_DEV
      : AGGRESSIVE_TOTAL_STD_DEV;

  const z =
    edge /
    standardDeviation;

  return normalCdf(z);
}


function probabilityEdge(
  hitProbability: number,
  americanOdds: number
) {
  return (
    hitProbability -
    impliedProbability(
      americanOdds
    )
  );
}


function aggressiveProbabilityScore(
  hitProbability: number,
  breakEven: number,
  price: number,
  adverseMarketMove: number
) {
  /*
   * Aggressive ranking priorities:
   *
   * 1. Probability advantage over the sportsbook.
   * 2. Absolute estimated chance of winning.
   * 3. Better payout.
   * 4. Penalize adverse market movement.
   */

  const probabilityAdvantage =
    hitProbability -
    breakEven;

  const probabilityValueScore =
    probabilityAdvantage *
    200;

  const hitRateScore =
    hitProbability *
    50;

  const payoutScore =
    Math.min(
      Math.max(
        price -
        AGGRESSIVE_MIN_PRICE,
        0
      ) / 5,
      30
    );

  const movementPenalty =
    Math.max(
      adverseMarketMove,
      0
    ) * 3;

  return Number(
    (
      probabilityValueScore +
      hitRateScore +
      payoutScore -
      movementPenalty
    ).toFixed(2)
  );
}

// ==========================================================
// CONSERVATIVE VALUE
// ==========================================================

function conservativeValueScore(
  edge: number,
  price: number,
  protection: number
) {
  /*
   * Conservative priorities:
   *
   * 1. More protection
   * 2. Still maintain positive model edge
   * 3. Avoid excessive juice
   */

  const protectionScore =
    protection * 9;

  const edgeScore =
    edge * 2.5;

  const juicePenalty =
    price < -110
      ? (
          Math.abs(
            price + 110
          ) / 10
        ) * 1.35
      : 0;

  return Number(
    (
      protectionScore +
      edgeScore -
      juicePenalty
    ).toFixed(2)
  );
}

// ==========================================================
// AGGRESSIVE VALUE
// ==========================================================

function aggressiveValueScore(
  originalEdge: number,
  remainingEdge: number,
  originalPrice: number | null,
  candidatePrice: number,
  adverseMarketMove: number
) {
  /*
   * Aggressive asks:
   *
   * "How much model cushion am I giving up,
   * and how much am I being paid for it?"
   */

  const edgeSurrendered =
    Math.max(
      0,
      originalEdge -
        remainingEdge
    );

  // --------------------------------------------------------
  // PAYOUT VALUE
  // --------------------------------------------------------

  let payoutScore = 0;

  if (candidatePrice >= 200) {
    payoutScore =
      80 +
      Math.min(
        (
          candidatePrice -
          200
        ) * 0.15,
        20
      );
  } else if (
    candidatePrice >= 150
  ) {
    payoutScore =
      60 +
      (
        candidatePrice -
        150
      ) *
        0.4;
  } else if (
    candidatePrice >= 120
  ) {
    payoutScore =
      40 +
      (
        candidatePrice -
        120
      ) *
        0.65;
  } else if (
    candidatePrice >= 100
  ) {
    payoutScore =
      25 +
      (
        candidatePrice -
        100
      ) *
        0.5;
  } else if (
    candidatePrice >= -110
  ) {
    payoutScore = 8;
  } else {
    payoutScore =
      Math.max(
        -30,
        5 -
          Math.abs(
            candidatePrice +
              110
          ) *
            0.4
      );
  }

  // --------------------------------------------------------
  // PRICE IMPROVEMENT VS MODERATE
  // --------------------------------------------------------

  let priceImprovementScore =
    0;

  if (
    originalPrice !== null
  ) {
    const originalBreakEven =
      impliedProbability(
        originalPrice
      );

    const candidateBreakEven =
      impliedProbability(
        candidatePrice
      );

    const probabilityImprovement =
      originalBreakEven -
      candidateBreakEven;

    priceImprovementScore =
      probabilityImprovement *
      120;
  }

  // --------------------------------------------------------
  // REMAINING MODEL CUSHION
  // --------------------------------------------------------

  const remainingEdgeScore =
    remainingEdge * 5;

  // --------------------------------------------------------
  // COST OF SURRENDERING MODEL EDGE
  // --------------------------------------------------------

  const surrenderPenalty =
    edgeSurrendered * 2.5;

  // --------------------------------------------------------
  // MARKET MOVEMENT
  // --------------------------------------------------------

  /*
   * Large movement against our model side makes
   * us less willing to sell additional points.
   *
   * This is a penalty, NOT a hard rejection.
   */

  const marketPenalty =
    Math.max(
      0,
      adverseMarketMove
    ) * 4;

  // --------------------------------------------------------
  // PAYOUT PER POINT SURRENDERED
  // --------------------------------------------------------

  let efficiencyBonus = 0;

  if (
    edgeSurrendered > 0 &&
    candidatePrice > -110
  ) {
    const payoutImprovement =
      candidatePrice -
      (
        originalPrice ??
        -110
      );

    efficiencyBonus =
      Math.max(
        0,
        payoutImprovement
      ) /
      edgeSurrendered *
      0.12;
  }

  return Number(
    (
      payoutScore +
      priceImprovementScore +
      remainingEdgeScore +
      efficiencyBonus -
      surrenderPenalty -
      marketPenalty
    ).toFixed(2)
  );
}

// ==========================================================
// WAGER HELPERS
// ==========================================================

function displayWager(
  risk: RiskWager | null
) {
  if (
    !risk ||
    !risk.wager ||
    risk.wager === "null"
  ) {
    return "No actionable line";
  }

  if (
    risk.wager.startsWith("{")
  ) {
    try {
      const parsed =
        JSON.parse(
          risk.wager
        ) as {
          team?: string;
          side?: string;
          line?: number;
        };

      const team =
        parsed.team ??
        parsed.side ??
        "";

      const line =
        typeof parsed.line ===
        "number"
          ? signedLine(
              parsed.line
            )
          : "";

      return [
        team,
        line,
      ]
        .filter(Boolean)
        .join(" ");
    } catch {
      return risk.wager;
    }
  }

  return risk.wager;
}

function displayBookmaker(
  risk: RiskWager | null
) {
  if (!risk) {
    return null;
  }

  if (risk.bookmaker) {
    return risk.bookmaker;
  }

  if (
    risk.wager &&
    risk.wager.startsWith("{")
  ) {
    try {
      const parsed =
        JSON.parse(
          risk.wager
        ) as {
          sportsbook?: string;
        };

      return (
        parsed.sportsbook ??
        null
      );
    } catch {
      return null;
    }
  }

  return null;
}

function displayOdds(
  risk: RiskWager | null
) {
  if (!risk) {
    return "";
  }

  if (
    risk.price !== null
  ) {
    return formatAmericanOdds(
      risk.price
    );
  }

  if (
    risk.wager &&
    risk.wager.startsWith("{")
  ) {
    try {
      const parsed =
        JSON.parse(
          risk.wager
        ) as {
          odds?: number;
        };

      if (
        typeof parsed.odds ===
        "number"
      ) {
        return formatAmericanOdds(
          parsed.odds
        );
      }
    } catch {
      return "";
    }
  }

  return "";
}

function displayEdge(
  risk: RiskWager | null,
  fallback: number | null
) {
  if (
    risk?.model_edge !==
      null &&
    risk?.model_edge !==
      undefined
  ) {
    return risk.model_edge_points ?? risk.model_edge;
  }

  if (
    risk?.wager &&
    risk.wager.startsWith("{")
  ) {
    try {
      const parsed =
        JSON.parse(
          risk.wager
        ) as {
          edge_points?: number;
        };

      if (
        typeof parsed.edge_points ===
        "number"
      ) {
        return parsed.edge_points;
      }
    } catch {
      // fallback
    }
  }

  return fallback;
}

function getRiskPoint(
  risk: RiskWager | null
) {
  if (!risk) {
    return null;
  }

  if (
    risk.point !== null &&
    risk.point !== undefined
  ) {
    return risk.point;
  }

  if (
    risk.wager &&
    risk.wager.startsWith("{")
  ) {
    try {
      const parsed =
        JSON.parse(
          risk.wager
        ) as {
          line?: number;
        };

      if (
        typeof parsed.line ===
        "number"
      ) {
        return parsed.line;
      }
    } catch {
      // fallback
    }
  }

  return null;
}

function getRiskPrice(
  risk: RiskWager | null
) {
  if (!risk) {
    return null;
  }

  if (
    risk.price !== null &&
    risk.price !== undefined
  ) {
    return risk.price;
  }

  if (
    risk.wager &&
    risk.wager.startsWith("{")
  ) {
    try {
      const parsed =
        JSON.parse(
          risk.wager
        ) as {
          odds?: number;
        };

      if (
        typeof parsed.odds ===
        "number"
      ) {
        return parsed.odds;
      }
    } catch {
      // fallback
    }
  }

  return null;
}

// ==========================================================
// MODERATE MODEL PICK
// ==========================================================

function getModerateMarket(
  risk: RiskWager | null
):
  | "SPREAD"
  | "TOTAL"
  | null {
  const market =
    risk?.market?.toUpperCase();

  if (
    market === "SPREAD"
  ) {
    return "SPREAD";
  }

  if (
    market === "TOTAL"
  ) {
    return "TOTAL";
  }

  return null;
}

function getModerateTeam(
  game: DashboardGame,
  risk: RiskWager | null
) {
  if (!risk) {
    return null;
  }

  /*
   * Structured JSON first.
   */

  if (
    risk.wager &&
    risk.wager.startsWith("{")
  ) {
    try {
      const parsed =
        JSON.parse(
          risk.wager
        ) as {
          team?: string;
          side?: string;
        };

      if (parsed.team) {
        if (
          sameTeam(
            parsed.team,
            game.away_team
          )
        ) {
          return game.away_team;
        }

        if (
          sameTeam(
            parsed.team,
            game.home_team
          )
        ) {
          return game.home_team;
        }
      }

      if (
        parsed.side === "AWAY"
      ) {
        return game.away_team;
      }

      if (
        parsed.side === "HOME"
      ) {
        return game.home_team;
      }
    } catch {
      // continue
    }
  }

  /*
   * Text fallback.
   */

  const wager =
    normalizeTeamName(
      risk.wager
    );

  const away =
    normalizeTeamName(
      game.away_team
    );

  const home =
    normalizeTeamName(
      game.home_team
    );

  if (
    away &&
    wager.includes(away)
  ) {
    return game.away_team;
  }

  if (
    home &&
    wager.includes(home)
  ) {
    return game.home_team;
  }

  /*
   * Final fallback:
   * use analyst side when possible.
   */

  const analystSide =
    game.latest.analyst.side ??
    "";

  const normalizedAnalyst =
    normalizeTeamName(
      analystSide
    );

  if (
    away &&
    normalizedAnalyst.includes(
      away
    )
  ) {
    return game.away_team;
  }

  if (
    home &&
    normalizedAnalyst.includes(
      home
    )
  ) {
    return game.home_team;
  }

  return null;
}

function getModerateTotalSide(
  risk: RiskWager | null
) {
  const wager =
    risk?.wager?.toUpperCase() ??
    "";

  if (
    wager.includes("OVER")
  ) {
    return "OVER";
  }

  if (
    wager.includes("UNDER")
  ) {
    return "UNDER";
  }

  return null;
}

// ==========================================================
// MARKET MOVEMENT
// ==========================================================

function getMarketMovement(
  game: DashboardGame
) {
  if (game.movement && typeof game.movement === "object") return game.movement as any;
  /*
   * Latest market.
   *
   * PRETIP remains authoritative when available.
   */

  const latestSpread =
    game.latest.market
      .home_spread ??
    null;

  const latestTotal =
    game.latest.market
      .market_total ??
    null;


  /*
   * Use the retained PREGAME snapshot as the
   * baseline when PRETIP is latest.
   *
   * dashboard-server.ts now preserves this
   * snapshot instead of throwing it away.
   */

  const pregame =
    game.snapshots.morning ?? game.snapshots.pregame;

  const baselineSpread =
    pregame?.market
      ?.home_spread ??
    null;

  const baselineTotal =
    pregame?.market
      ?.market_total ??
    null;


  /*
   * If there is no retained PREGAME market,
   * try the older diagnostic structure.
   */

  const consensus =
    game.latest.diagnostics
      ?.market_consensus;

  const morning =
    consensus?.morning;


  const startingSpread =
    baselineSpread ??
    morning?.home_spread ??
    null;

  const startingTotal =
    baselineTotal ??
    morning?.total ??
    null;


  /*
   * Nothing to compare.
   */

  if (
    startingSpread === null &&
    startingTotal === null
  ) {
    return null;
  }


  return {
    morningSpread:
      startingSpread,

    latestSpread,

    spreadChange:
      startingSpread !== null &&
      latestSpread !== null
        ? Number(
            (
              latestSpread -
              startingSpread
            ).toFixed(2)
          )
        : null,

    morningTotal:
      startingTotal,

    latestTotal,

    totalChange:
      startingTotal !== null &&
      latestTotal !== null
        ? Number(
            (
              latestTotal -
              startingTotal
            ).toFixed(2)
          )
        : null,
  };
}

function getAdverseSpreadMovement(
  game: DashboardGame,
  team: string
) {
  const movement =
    getMarketMovement(game);

  if (
    !movement ||
    movement.morningSpread ===
      null ||
    movement.latestSpread ===
      null
  ) {
    return 0;
  }

  const change =
    movement.latestSpread -
    movement.morningSpread;

  /*
   * HOME example:
   *
   * CHI morning -2
   * CHI PRETIP +2.5
   *
   * +4.5 = movement against Chicago.
   */

  if (
    sameTeam(
      team,
      game.home_team
    )
  ) {
    return Math.max(
      0,
      change
    );
  }

  /*
   * Away sign reverses.
   */

  if (
    sameTeam(
      team,
      game.away_team
    )
  ) {
    return Math.max(
      0,
      -change
    );
  }

  return 0;
}

// ==========================================================
// INJURY HELPERS
// ==========================================================

function getInjuryCollection(
  injury: InjurySide,
  snapshotType: string
): InjuryCollection | null {
  const detail =
    injury.detail;

  if (!detail) {
    return null;
  }

  const type =
    snapshotType.toUpperCase();

  if (
    type === "PRETIP" &&
    detail.pretip
  ) {
    return detail.pretip;
  }

  if (
    type === "MORNING" &&
    detail.morning
  ) {
    return detail.morning;
  }

  if (
    type === "PREGAME" &&
    detail.pregame
  ) {
    return detail.pregame;
  }

  return detail;
}

function injurySideHasData(
  injury: InjurySide
): boolean {
  if (
    injury.out > 0 ||
    injury.uncertain > 0
  ) {
    return true;
  }

  const detail =
    injury.detail;

  if (!detail) {
    return false;
  }

  /*
   * Standard dashboard snapshots store the
   * injury collection directly on detail.
   *
   * Example:
   *
   * detail.confirmed_out
   * detail.uncertain_players
   * detail.probable_players
   */

  if (
    (detail.confirmed_out?.length ?? 0) > 0 ||
    (detail.uncertain_players?.length ?? 0) > 0 ||
    (detail.probable_players?.length ?? 0) > 0
  ) {
    return true;
  }

  /*
   * Keep support for nested snapshot-shaped
   * injury payloads as a fallback.
   */

  const collections = [
    detail.pretip,
    detail.pregame,
    detail.morning,
  ];

  return collections.some(
    (collection) =>
      Boolean(
        collection &&
          (
            (collection.confirmed_out?.length ?? 0) > 0 ||
            (collection.uncertain_players?.length ?? 0) > 0 ||
            (collection.probable_players?.length ?? 0) > 0
          )
      )
  );
}

function getDisplayInjurySide(
  game: DashboardGame,
  side: "away" | "home"
): {
  injury: InjurySide;
  snapshotType: string;
} {
  const latest =
    game.latest.injuries[side];

  /*
   * PRETIP currently refreshes the market but does not
   * refresh the full injury inventory. In those records,
   * a zero-player injury payload means "not refreshed",
   * not "everyone is healthy".
   *
   * Keep PRETIP when it actually contains injury data.
   * Otherwise preserve the richer PREGAME injury report.
   */
  if (
    game.latest.type === "PRETIP" &&
    !injurySideHasData(latest)
  ) {
    const pregame =
      game.snapshots.pregame
        ?.injuries?.[side];

    if (
      pregame &&
      injurySideHasData(pregame)
    ) {
      return {
        injury: pregame,
        snapshotType: "PREGAME",
      };
    }
  }

  return {
    injury: latest,
    snapshotType: game.latest.type,
  };
}

function normalizeInjuryPlayer(
  player: InjuryPlayer
): NormalizedInjuryPlayer {
  const profile =
    player.player_profile;

  const impact =
    player.player_impact;

  return {
    name:
      player.player ??
      player.matched_player_name ??
      profile?.player ??
      "Unknown player",

    status:
      player.status ??
      "UNKNOWN",

    injury:
      player.injury_type ??
      player.detail ??
      null,

    position:
      player.position ??
      null,

    role:
      player.role ??
      impact?.role ??
      null,

    stature:
      player.stature ??
      player.role ??
      impact?.role ??
      null,

    absenceContext:
      player.absence_context ??
      null,

    impactScore:
      player.weighted_status_impact ??
      player.injury_impact ??
      player.impact_score ??
      impact?.score ??
      null,

    ppg:
      player.points_per_game ??
      profile?.points_per_game ??
      null,

    mpg:
      player.minutes_per_game ??
      profile?.minutes_per_game ??
      null,
  };
}

function rolePriority(
  role: string | null
) {
  switch (
    role?.toUpperCase()
  ) {
    case "STAR":
      return 5;

    case "CORE_STARTER":
    case "STARTER":
      return 4;

    case "ROTATION":
      return 3;

    case "DEPTH":
      return 2;

    case "NO_CURRENT_ROLE":
      return 1;

    default:
      return 0;
  }
}

function roleClasses(
  role: string | null
) {
  switch (
    role?.toUpperCase()
  ) {
    case "STAR":
      return "border-orange-500/25 bg-orange-500/[0.12] text-orange-300";

    case "CORE_STARTER":
    case "STARTER":
      return "border-violet-500/25 bg-violet-500/[0.12] text-violet-300";

    case "ROTATION":
      return "border-blue-500/20 bg-blue-500/[0.09] text-blue-300";

    case "DEPTH":
      return "border-zinc-500/15 bg-zinc-500/[0.08] text-zinc-400";

    default:
      return "border-white/10 bg-white/[0.04] text-zinc-500";
  }
}

// ==========================================================
// MAIN
// ==========================================================

export default function GameCard({
  game,
  riskProfile,
}: GameCardProps) {
  const [
    expanded,
    setExpanded,
  ] = useState(false);

  /*
   * IMPORTANT:
   *
   * game.latest is already doing what we want:
   *
   * Morning exists only
   * -> Morning model shown.
   *
   * PRETIP arrives
   * -> PRETIP becomes latest and replaces it.
   *
   * So we do NOT need extra model-switching logic.
   */

  const snapshot =
    game.latest;

  // V2.3: the backend snapshot is the single source of truth for every profile.
  // The UI no longer re-derives Conservative/Aggressive picks.
  const schemaVersion = Number((snapshot.diagnostics as any)?.schema_version ?? 1);
  const legacySnapshot = schemaVersion < 2;
  // V2.3 must not present legacy V2.2 alternate-profile receipts as if they were
  // selected by the corrected V2.3 engine. Legacy snapshots did not persist the
  // normalized alternate inventory or point-edge fields needed to verify them.
  const selectedRisk = legacySnapshot && riskProfile !== "MODERATE"
    ? null
    : (snapshot.risk_profiles[riskProfile] ?? null);
  const moderateRisk = snapshot.risk_profiles.MODERATE ?? null;
  const isModerate = riskProfile === "MODERATE";
  const unavailable = !selectedRisk || !selectedRisk.actionable;
  const recommendation = statusLabel(selectedRisk?.status ?? null);
  const wagerText = selectedRisk?.actionable
    ? displayWager(selectedRisk)
    : legacySnapshot && riskProfile !== "MODERATE"
      ? "Legacy snapshot — V2.3 alternate profile unavailable"
    : selectedRisk?.status === "ALTERNATES_UNAVAILABLE"
      ? "Alternate market data unavailable"
      : riskProfile === "CONSERVATIVE"
        ? "No qualifying safer alternate"
        : riskProfile === "AGGRESSIVE"
          ? "No qualifying +140 alternate"
          : "No qualifying line";
  const wagerOdds = displayOdds(selectedRisk);
  const bookmaker = displayBookmaker(selectedRisk);
  const receiptPointEdge = (risk: RiskWager | null): number | null => {
    if (!risk?.actionable || risk.point === null || !risk.market) return null;
    if (typeof risk.model_edge_points === "number") return risk.model_edge_points;
    // Compatibility for immutable pre-V2.3 receipts: recompute the point edge
    // from the frozen wager and projection; never reinterpret old model_edge
    // (which was probability advantage x100) as points.
    if (risk.market === "TOTAL") {
      if (snapshot.model.total === null) return null;
      const side = (risk.wager ?? "").toUpperCase().startsWith("UNDER") ? "UNDER" : "OVER";
      return side === "OVER" ? snapshot.model.total - risk.point : risk.point - snapshot.model.total;
    }
    const wagerTeam = (risk.wager ?? "").replace(/ [+-].*/, "").trim();
    const selectedMargin = wagerTeam === game.home_team ? snapshot.model.home_margin : wagerTeam === game.away_team ? snapshot.model.away_margin : null;
    return selectedMargin === null ? null : selectedMargin + risk.point;
  };
  const displayedEdge = receiptPointEdge(selectedRisk) ?? (legacySnapshot ? null : snapshot.analyst.edge ?? null);
  const derivedPick: DerivedPick | null = !isModerate && selectedRisk?.actionable && selectedRisk.point !== null && selectedRisk.price !== null && selectedRisk.market
    ? {profile:riskProfile,label:riskProfile,description:"Deterministic backend-selected profile wager.",market:selectedRisk.market as "SPREAD"|"TOTAL",team:selectedRisk.market==="SPREAD"?(selectedRisk.wager?.replace(/ [+-].*/,"")??null):null,side:selectedRisk.market==="TOTAL"?(selectedRisk.wager?.split(" ")[0]?.toUpperCase()??null):null,point:selectedRisk.point,price:selectedRisk.price,sportsbook:selectedRisk.bookmaker,modelEdge:receiptPointEdge(selectedRisk)??0,breakEven:selectedRisk.implied_probability??0,valueScore:selectedRisk.probability_edge??0,source:snapshot.type}
    : null;
  const derivedUnavailable = !isModerate && !selectedRisk?.actionable;
  const backendDerived = (profile: RiskProfileKey): DerivedPick | null => {
    if (legacySnapshot && profile !== "MODERATE") return null;
    const r = snapshot.risk_profiles[profile];
    if (!r?.actionable || r.point === null || r.price === null || !r.market) return null;
    return {profile,label:profile,description:"Deterministic backend-selected profile wager.",market:r.market as "SPREAD"|"TOTAL",team:r.market==="SPREAD"?(r.wager?.replace(/ [+-].*/,"")??null):null,side:r.market==="TOTAL"?(r.wager?.split(" ")[0]?.toUpperCase()??null):null,point:r.point,price:r.price,sportsbook:r.bookmaker,modelEdge:receiptPointEdge(r)??0,breakEven:r.implied_probability??0,valueScore:r.probability_edge??0,source:snapshot.type};
  };
  const conservativePick = backendDerived("CONSERVATIVE");
  const aggressivePick = backendDerived("AGGRESSIVE");
  const awayScore =
    snapshot.model
      .away_score;

  const homeScore =
    snapshot.model
      .home_score;

  const modelMargin =
    snapshot.model
      .home_margin;

  const projectedFavorite =
    modelMargin === null
      ? null
      : modelMargin > 0
        ? game.home_team
        : modelMargin < 0
          ? game.away_team
          : "Even";

  const modelLine =
    modelMargin === null
      ? "—"
      : modelMargin === 0
        ? "PK"
        : `${projectedFavorite} ${formatSigned(
            -Math.abs(
              modelMargin
            )
          )}`;

  const checkpointKind = (snapshot.diagnostics as any)?.checkpoint_kind as string | undefined;
  const snapshotLabel =
    checkpointKind === "PREGAME_UPDATE"
      ? "PREGAME UPDATE"
      : checkpointKind === "FINAL_PRETIP"
        ? "FINAL PRETIP"
        : checkpointKind === "LATE_STATUS_UPDATE"
          ? "LATE STATUS UPDATE"
          : snapshot.type === "PRETIP"
            ? "PRETIP"
            : snapshot.type === "PREGAME"
              ? "PREGAME"
              : snapshot.type;

  const awayDisplayInjury =
    getDisplayInjurySide(
      game,
      "away"
    );

  const homeDisplayInjury =
    getDisplayInjurySide(
      game,
      "home"
    );

  const totalOut =
    awayDisplayInjury
      .injury.out +
    homeDisplayInjury
      .injury.out;

  const totalUncertain =
    awayDisplayInjury
      .injury.uncertain +
    homeDisplayInjury
      .injury.uncertain;

  const marketMovement =
    getMarketMovement(game);

  const isBet =
    recommendation ===
    "BET";

  const isReview =
    recommendation ===
    "REVIEW";

  const cardAccent =
    isBet
      ? "border-emerald-500/25 shadow-[0_20px_80px_rgba(16,185,129,.07)]"
      : isReview
        ? "border-amber-500/25 shadow-[0_20px_80px_rgba(245,158,11,.06)]"
        : "border-blue-500/15 shadow-[0_20px_80px_rgba(59,130,246,.04)]";

  const atlasDiag = snapshot.diagnostics as any;
  const atlasProfiles = atlasDiag?.team_profiles;
  const atlasStrength = atlasDiag?.team_strength;
  const atlasRotation = atlasDiag?.injury_adjustment?.rotation;

  return (
    <article
      className={`overflow-hidden rounded-2xl border bg-[#0d1117] ${cardAccent}`}
    >
      <div className="grid lg:grid-cols-[1.35fr_.65fr]">
        {/* MODEL */}

        <div className="relative p-6 sm:p-8">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-r from-blue-500/[0.07] via-violet-500/[0.04] to-orange-500/[0.07]" />

          <div className="relative">
            <div className="mb-7 flex items-center justify-between gap-4">
              <div className="flex items-center gap-2 text-sm text-zinc-400">
                <Clock3
                  size={14}
                  className="text-blue-400"
                />

                {formatTime(
                  game.commence_time
                )}

                <span className="text-zinc-700">
                  ·
                </span>

                <span className="font-semibold text-zinc-300">
                  {snapshotLabel}
                </span>
              </div>

              <Badge
                tone={
                  unavailable
                    ? "neutral"
                    : isBet
                      ? "green"
                      : statusTone(
                          moderateRisk
                            ?.status ??
                            null
                        )
                }
              >
                {recommendation}
              </Badge>
            </div>

            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-4">
              <div>
                <div className="text-[11px] font-bold tracking-wider text-blue-400/70">
                  AWAY
                </div>

                <div className="mt-1 text-xl font-semibold sm:text-2xl">
                  {game.away_team}
                </div>

                <div className="mt-4 text-5xl font-semibold">
                  {formatNumber(
                    awayScore,
                    0
                  )}
                </div>
              </div>

              <div className="rounded-full border border-white/10 bg-white/[0.03] px-3 py-2 text-xs text-zinc-600">
                @
              </div>

              <div className="text-right">
                <div className="text-[11px] font-bold tracking-wider text-orange-400/70">
                  HOME
                </div>

                <div className="mt-1 text-xl font-semibold sm:text-2xl">
                  {game.home_team}
                </div>

                <div className="mt-4 text-5xl font-semibold">
                  {formatNumber(
                    homeScore,
                    0
                  )}
                </div>
              </div>
            </div>

            <div className="mt-8 grid grid-cols-2 gap-3 border-t border-white/10 pt-6 sm:grid-cols-4">
              <MetricCard
                label="MODEL"
                value={
                  modelLine
                }
                tone="blue"
              />

              <MetricCard
                label="TOTAL"
                value={formatNumber(
                  snapshot.model
                    .total
                )}
                tone="violet"
              />

              <MetricCard
                label="EDGE"
                value={
                  displayedEdge ===
                  null
                    ? "—"
                    : `${formatSigned(
                        displayedEdge
                      )} pts`
                }
                tone="emerald"
              />

              <MetricCard
                label="CONFIDENCE"
                value={
                  snapshot.model
                    .confidence !==
                  null
                    ? `${formatNumber(
                        snapshot.model
                          .confidence,
                        0
                      )}%`
                    : "—"
                }
                tone="orange"
              />
            </div>
          </div>
        </div>

        {/* PICK */}

        <div className="border-t border-white/10 bg-gradient-to-br from-orange-500/[0.08] via-violet-500/[0.04] to-transparent p-6 sm:p-8 lg:border-l lg:border-t-0">
          <div className="flex flex-wrap items-center gap-2">
            <div className="text-[11px] font-bold uppercase tracking-[0.18em] text-orange-400">
              {riskProfile} PROFILE
            </div>

            <span className="rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[9px] font-bold uppercase text-zinc-400">
              {isModerate
                ? "MODEL PICK"
                : derivedPick
                  ? `${derivedPick.source} MARKET`
                  : "NO MATCH"}
            </span>
          </div>

          <div className="mt-5 text-sm text-zinc-400">
            {isModerate
              ? "Model recommendation"
              : riskProfile ===
                  "CONSERVATIVE"
                ? "Safer value line"
                : "Higher-return value line"}
          </div>

          <div className="mt-1 text-2xl font-semibold">
            {wagerText}

            {wagerOdds && (
              <span className="ml-2 text-zinc-400">
                ({wagerOdds})
              </span>
            )}
          </div>

          {bookmaker && (
            <div className="mt-2 text-sm text-blue-300/70">
              {bookmaker}
            </div>
          )}

          {derivedPick && (
            <div className="mt-5 grid grid-cols-2 gap-2">
              <SmallStat
                label="MODEL EDGE"
                value={`${formatSigned(
                  derivedPick.modelEdge
                )} pts`}
              />

              <SmallStat
                label="BREAK-EVEN"
                value={`${formatNumber(
                  derivedPick.breakEven *
                    100,
                  1
                )}%`}
              />
            </div>
          )}

          {derivedPick && (
            <div className="mt-3 text-xs leading-5 text-zinc-500">
              {derivedPick.description}
            </div>
          )}

          {derivedUnavailable && (
            <div className="mt-4 rounded-xl border border-blue-500/20 bg-blue-500/[0.07] p-3 text-xs leading-5 text-blue-100/70">
              {riskProfile ===
              "AGGRESSIVE"
                ? "No +140 or better alternate retained at least a 50% estimated hit probability and sufficient value over the sportsbook break-even rate."
                : "No safer alternate met the positive-edge requirement in the -150 to -275 protection band (prices below -250 require especially high modeled probability)."}
            </div>
          )}

          <div className="mt-6 space-y-3">
            <div className="flex items-center gap-2 text-sm text-zinc-300">
              <ShieldCheck
                size={16}
                className={
                  snapshot.judge
                    .human_review
                    ? "text-amber-400"
                    : "text-emerald-400"
                }
              />

              {qcLabel(
                snapshot.judge
                  .verdict
              )}

              {snapshot.judge
                .score !==
                null &&
                ` · ${snapshot.judge.score}/100`}
            </div>

            {(totalOut > 0 ||
              totalUncertain >
                0) && (
              <div className="flex items-center gap-2 text-sm text-zinc-400">
                <HeartPulse
                  size={16}
                  className="text-rose-400"
                />

                {totalOut} OUT

                {totalUncertain >
                  0 &&
                  ` · ${totalUncertain} uncertain`}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() =>
              setExpanded(
                (value) =>
                  !value
              )
            }
            className="mt-8 flex items-center gap-2 text-sm font-semibold text-orange-300"
          >
            Why this pick?

            {expanded ? (
              <ChevronUp
                size={16}
              />
            ) : (
              <ChevronDown
                size={16}
              />
            )}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="border-t border-white/10 px-6 py-7 sm:px-8">
          <div className="mb-8">
            <SectionTitle icon={<LineChart size={16} />} title="Market snapshot" tone="blue" />
            <div className="mt-4 grid gap-3 lg:grid-cols-3">
              {[
                ["MORNING", game.snapshots.morning],
                ["AFTERNOON / PREGAME", game.snapshots.pregame],
                ["PRETIP", game.snapshots.pretip],
              ].map(([label, snap]) => {
                const s = snap as DashboardSnapshot | null;
                return (
                  <div key={String(label)} className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-4">
                    <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-blue-300">{String(label)}</div>
                    {s ? (
                      <>
                        <div className="mt-3 grid grid-cols-2 gap-3">
                          <SmallStat label="HOME SPREAD" value={s.market.home_spread === null ? "Unavailable" : formatSigned(s.market.home_spread)} />
                          <SmallStat label="TOTAL" value={s.market.market_total === null ? "Unavailable" : formatNumber(s.market.market_total)} />
                        </div>
                        <div className="mt-3 text-xs text-zinc-400">{s.market.provider ?? "Source unavailable"}</div>
                        <div className="mt-1 text-[11px] text-zinc-600">{s.timestamp ? new Date(s.timestamp).toLocaleString() : "Timestamp unavailable"}</div>
                        <div className="mt-2 text-[11px] text-zinc-500">Alternates: {s.alternate_lines?.available ? `${s.alternate_lines.spread_count} spreads · ${s.alternate_lines.total_count} totals` : s.alternate_lines?.status === "ALTERNATES_UNAVAILABLE" ? "unavailable" : "none stored"}</div>
                      </>
                    ) : (
                      <div className="mt-3 text-sm text-zinc-600">No stored snapshot</div>
                    )}
                  </div>
                );
              })}
            </div>
            {legacySnapshot && (
              <div className="mt-3 rounded-lg border border-amber-500/15 bg-amber-500/[0.05] px-3 py-2 text-xs text-amber-200/80">
                Legacy pre-V2.3 receipt: alternate-profile selections are hidden because normalized alternate inventory was not stored with this snapshot.
              </div>
            )}
          </div>
{/* MARKET MOVEMENT */}

{marketMovement && (
  <div className="mb-8">
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <SectionTitle
          icon={
            <LineChart
              size={16}
            />
          }
          title="Market movement"
          tone="blue"
        />

        <div className="mt-2 text-sm text-zinc-500">
          {game.snapshots.pregame
            ? "PREGAME → PRETIP"
            : `MORNING → ${snapshotLabel}`}
        </div>
      </div>

      <div className="rounded-full border border-blue-500/15 bg-blue-500/[0.06] px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-blue-300">
        Sportsbook movement
      </div>
    </div>

    <div className="mt-4 overflow-hidden rounded-xl border border-blue-500/15 bg-blue-500/[0.025]">
      <div className="grid grid-cols-[1.4fr_.8fr_.8fr_.8fr] border-b border-white/[0.06] bg-white/[0.025] px-4 py-2.5 text-[10px] font-bold uppercase tracking-[0.12em] text-zinc-600">
        <div>Market</div>

        <div>
          {game.snapshots.pregame
            ? "Pregame"
            : "Morning"}
        </div>

        <div>
          {snapshotLabel}
        </div>

        <div>Move</div>
      </div>

      <MovementRow
        label={`${game.home_team} spread`}
        morning={
          marketMovement
            .morningSpread
        }
        latest={
          marketMovement
            .latestSpread
        }
        change={
          marketMovement
            .spreadChange
        }
        signed
      />

      <MovementRow
        label="Game total"
        morning={
          marketMovement
            .morningTotal
        }
        latest={
          marketMovement
            .latestTotal
        }
        change={
          marketMovement
            .totalChange
        }
      />
    </div>

    <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-500">
      <span className="font-semibold text-zinc-400">
        Market read:
      </span>

      <span>
        {marketMovement.spreadChange ===
        null
          ? "Spread movement unavailable"
          : marketMovement.spreadChange ===
              0
            ? "Spread held steady"
            : `Spread moved ${Math.abs(
                marketMovement.spreadChange
              ).toFixed(1)} pts`}
      </span>

      <span className="text-zinc-700">
        ·
      </span>

      <span>
        {marketMovement.totalChange ===
        null
          ? "Total movement unavailable"
          : marketMovement.totalChange ===
              0
            ? "Total held steady"
            : `Total moved ${
                marketMovement.totalChange >
                0
                  ? "up"
                  : "down"
              } ${Math.abs(
                marketMovement.totalChange
              ).toFixed(1)} pts`}
      </span>
    </div>
  </div>
)}

     {/* ATLAS INTELLIGENCE */}
     {atlasProfiles && atlasStrength && (
       <div className="mb-8 rounded-2xl border border-blue-500/15 bg-blue-500/[0.035] p-5">
         <div className="mb-4 flex items-center justify-between gap-3">
           <div>
             <div className="text-xs font-semibold uppercase tracking-[0.18em] text-blue-300">Atlas intelligence</div>
             <div className="mt-1 text-sm text-zinc-400">How schedule, venue and rotation context shaped the independent margin.</div>
           </div>
           <div className="rounded-full border border-zinc-700 px-3 py-1 text-xs text-zinc-400">V2.5.2</div>
         </div>
         <div className="grid gap-3 md:grid-cols-2">
           {[{name:game.away_team,p:atlasProfiles.away,r:atlasRotation?.away},{name:game.home_team,p:atlasProfiles.home,r:atlasRotation?.home}].map((x:any)=>(
             <div key={x.name} className="rounded-xl border border-zinc-800 bg-black/20 p-4">
               <div className="font-semibold text-zinc-100">{x.name}</div>
               <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                 <span className="text-zinc-500">Season margin</span><span className="text-right text-zinc-200">{Number(x.p?.margin??0).toFixed(1)}</span>
                 <span className="text-zinc-500">SOS-adjusted</span><span className="text-right text-zinc-200">{Number(x.p?.adjustedMargin??x.p?.margin??0).toFixed(1)}</span>
                 <span className="text-zinc-500">Last 10 raw</span><span className="text-right text-zinc-200">{Number(x.p?.last10Margin??0).toFixed(1)}</span>
                 <span className="text-zinc-500">Last 10 adjusted</span><span className="text-right text-zinc-200">{Number(x.p?.adjustedLast10Margin??x.p?.last10Margin??0).toFixed(1)}</span>
                 <span className="text-zinc-500">Last 10 opp win%</span><span className="text-right text-zinc-200">{x.p?.last10Sos?`${(Number(x.p.last10Sos)*100).toFixed(1)}%`:"—"}</span>
                 <span className="text-zinc-500">Venue margin</span><span className="text-right text-zinc-200">{Number((x.name===game.home_team?x.p?.homeMargin:x.p?.roadMargin)??0).toFixed(1)}</span>
                 <span className="text-zinc-500">Comp. min unavailable</span><span className="text-right text-zinc-200">{x.r?.status==="AVAILABLE"?`${Number(x.r.competitive_minutes_unavailable??0).toFixed(1)} min`:"—"}</span>
                 <span className="text-zinc-500">Depth depletion</span><span className="text-right text-zinc-200">{x.r?.status==="AVAILABLE"?`${Math.round(Number(x.r.depth_depletion??0)*100)}%`:"—"}</span>
               </div>
             </div>
           ))}
         </div>
         <div className="mt-3 grid gap-2 text-xs text-zinc-400 sm:grid-cols-3">
           <div>Venue adjustment <span className="text-zinc-200">{Number(atlasStrength.venueAdjustment??0).toFixed(1)} pts</span></div>
           <div>Signal agreement <span className="text-zinc-200">{Number(atlasStrength.agreementAdjustment??0).toFixed(1)} pts</span></div>
           <div>Rest adjustment <span className="text-zinc-200">{Number(atlasStrength.restAdjustment??0).toFixed(1)} pts</span></div>
         </div>
       </div>
     )}

     {/* WHY / RISKS */}

          <div className="grid gap-8 lg:grid-cols-2">
            <div>
              <SectionTitle
                icon={
                  <Sparkles
                    size={16}
                  />
                }
                title="Why this pick"
                tone="green"
              />

              {snapshot
                .why_this_pick
                .length > 0 ? (
                <div className="mt-4 space-y-3">
                  {snapshot.why_this_pick.map(
                    (
                      item,
                      index
                    ) => (
                      <div
                        key={
                          index
                        }
                        className="flex gap-3 text-sm leading-6 text-zinc-300"
                      >
                        <CheckCircle2
                          size={
                            16
                          }
                          className="mt-1 shrink-0 text-emerald-400"
                        />

                        {item}
                      </div>
                    )
                  )}
                </div>
              ) : (
                <div className="mt-4 text-sm text-zinc-500">
                  No explanation
                  available.
                </div>
              )}
            </div>

            <div>
              <SectionTitle
                icon={
                  <AlertTriangle
                    size={16}
                  />
                }
                title="Risk factors"
                tone="amber"
              />

              {snapshot.warnings
                .length > 0 ? (
                <div className="mt-4 space-y-3">
                  {snapshot.warnings.map(
                    (
                      warning,
                      index
                    ) => (
                      <div
                        key={
                          index
                        }
                        className="flex gap-3 text-sm leading-6 text-zinc-300"
                      >
                        <AlertTriangle
                          size={
                            16
                          }
                          className="mt-1 shrink-0 text-amber-400"
                        />

                        {humanize(
                          warning
                        )}
                      </div>
                    )
                  )}
                </div>
              ) : (
                <div className="mt-4 text-sm text-zinc-500">
                  No material
                  warnings.
                </div>
              )}
            </div>
          </div>

          {/* INJURIES */}

          <div className="mt-8 border-t border-white/10 pt-6">
            <SectionTitle
              icon={
                <HeartPulse
                  size={16}
                />
              }
              title="Injury intelligence"
              tone="rose"
            />

            <div className="mt-4 grid gap-4 lg:grid-cols-2">
              <InjuryTeamCard
                team={
                  game.away_team
                }
                injury={
                  awayDisplayInjury
                    .injury
                }
                snapshotType={
                  awayDisplayInjury
                    .snapshotType
                }
                side="AWAY"
              />

              <InjuryTeamCard
                team={
                  game.home_team
                }
                injury={
                  homeDisplayInjury
                    .injury
                }
                snapshotType={
                  homeDisplayInjury
                    .snapshotType
                }
                side="HOME"
              />
            </div>
          </div>

          {/* PROFILE CHOICES */}

          <div className="mt-8 border-t border-white/10 pt-6">
            <SectionTitle
              icon={
                <LineChart
                  size={16}
                />
              }
              title="Risk profile choices"
              tone="violet"
            />

            <p className="mt-2 max-w-4xl text-xs leading-5 text-zinc-500">
              Moderate is the
              original model
              recommendation.
              Conservative buys
              additional protection
              in a -150 to -275
              protection band; prices
              below -250 require especially
              high modeled probability. Aggressive targets
              +140 or better alternate
              lines where the model
              still estimates at least
              a 50% chance of success
              and maintains a meaningful
              probability advantage over
              the sportsbook break-even
              rate.
            </p>

            <div className="mt-4 grid gap-4 lg:grid-cols-3">
              <ProfileChoiceCard
                title="Conservative"
                active={
                  riskProfile ===
                  "CONSERVATIVE"
                }
                pick={
                  conservativePick
                }
                fallback="No qualifying safer alternate"
              />

              <ModerateChoiceCard
                active={
                  riskProfile ===
                  "MODERATE"
                }
                risk={
                  moderateRisk
                }
              />

              <ProfileChoiceCard
                title="Aggressive"
                active={
                  riskProfile ===
                  "AGGRESSIVE"
                }
                pick={
                  aggressivePick
                }
                fallback="No qualifying higher-return alternate"
              />
            </div>
          </div>

          {/* EXPLANATION */}

          {snapshot.analyst
            .reasoning && (
            <div className="mt-8 border-t border-white/10 pt-6">
              <div className="text-xs font-bold uppercase tracking-[0.16em] text-blue-300">
                Model explanation
              </div>

              <p className="mt-3 text-sm leading-7 text-zinc-400">
                {
                  snapshot
                    .analyst
                    .reasoning
                }
              </p>
            </div>
          )}
        </div>
      )}
    </article>
  );
}

function derivedPickText(p:DerivedPick){return p.market==="SPREAD"?`${p.team} ${p.point>0?"+":""}${p.point}`:`${p.side?.[0]??""}${p.side?.slice(1).toLowerCase()??""} ${p.point}`;}

// ==========================================================
// UI
// ==========================================================

function MetricCard({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone:
    | "blue"
    | "violet"
    | "emerald"
    | "orange";
}) {
  const classes = {
    blue:
      "bg-blue-500/[0.06] text-blue-400",
    violet:
      "bg-violet-500/[0.06] text-violet-400",
    emerald:
      "bg-emerald-500/[0.06] text-emerald-400",
    orange:
      "bg-orange-500/[0.06] text-orange-400",
  };

  return (
    <div
      className={`rounded-xl p-3 ${classes[tone]}`}
    >
      <div className="text-[10px] font-bold">
        {label}
      </div>

      <div className="mt-1 font-semibold text-white">
        {value}
      </div>
    </div>
  );
}

function SmallStat({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-lg border border-white/[0.06] bg-black/20 p-2.5">
      <div className="text-[9px] font-bold text-zinc-600">
        {label}
      </div>

      <div className="mt-1 text-sm font-semibold">
        {value}
      </div>
    </div>
  );
}

function SectionTitle({
  icon,
  title,
  tone,
}: {
  icon: React.ReactNode;
  title: string;
  tone:
    | "blue"
    | "green"
    | "amber"
    | "rose"
    | "violet";
}) {
  const colors = {
    blue:
      "text-blue-300",
    green:
      "text-emerald-300",
    amber:
      "text-amber-300",
    rose:
      "text-rose-300",
    violet:
      "text-violet-300",
  };

  return (
    <div
      className={`flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] ${colors[tone]}`}
    >
      {icon}
      {title}
    </div>
  );
}

function MovementRow({
  label,
  morning,
  latest,
  change,
  signed = false,
}: {
  label: string;
  morning:
    | number
    | null
    | undefined;
  latest:
    | number
    | null
    | undefined;
  change:
    | number
    | null
    | undefined;
  signed?: boolean;
}) {
  const display = (
    value:
      | number
      | null
      | undefined
  ) =>
    signed
      ? signedLine(value)
      : value === null ||
          value === undefined
        ? "—"
        : formatNumber(
            value,
            1
          );

  const moveText =
    change === null ||
    change === undefined
      ? "—"
      : change === 0
        ? "No move"
        : `${
            change > 0
              ? "↑"
              : "↓"
          } ${Math.abs(
            change
          ).toFixed(1)} pts`;

  return (
    <div className="grid grid-cols-[1.4fr_.8fr_.8fr_.8fr] items-center border-t border-white/[0.06] px-4 py-3.5 text-sm first:border-t-0">
      <div className="pr-3 font-medium text-zinc-200">
        {label}
      </div>

      <div className="text-zinc-500">
        {display(
          morning
        )}
      </div>

      <div className="font-semibold text-zinc-100">
        {display(
          latest
        )}
      </div>

      <div
        className={
          change === null ||
          change === undefined
            ? "font-semibold text-zinc-600"
            : change === 0
              ? "font-semibold text-zinc-500"
              : "font-semibold text-blue-300"
        }
      >
        {moveText}
      </div>
    </div>
  );
}

// ==========================================================
// PROFILE CARDS
// ==========================================================

function ProfileChoiceCard({
  title,
  active,
  pick,
  fallback,
}: {
  title: string;
  active: boolean;
  pick:
    | DerivedPick
    | null;
  fallback: string;
}) {
  return (
    <div
      className={`rounded-xl border p-4 ${
        active
          ? "border-orange-500/35 bg-orange-500/[0.07]"
          : "border-white/10 bg-white/[0.02]"
      }`}
    >
      <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">
        {title}
      </div>

      {pick ? (
        <>
          <div className="mt-2 text-lg font-semibold">
            {derivedPickText(
              pick
            )}
          </div>

          <div className="mt-1 text-sm text-zinc-400">
            {formatAmericanOdds(
              pick.price
            )}
            {" · "}
            {pick.sportsbook ??
              "Sportsbook"}
          </div>

          <div className="mt-3 text-xs text-emerald-400">
            {formatSigned(
              pick.modelEdge
            )}{" "}
            pts model edge
          </div>

          <div className="mt-1 text-xs text-zinc-600">
            {formatNumber(
              pick.breakEven *
                100,
              1
            )}
            % break-even
          </div>
        </>
      ) : (
        <div className="mt-2 text-sm text-zinc-500">
          {fallback}
        </div>
      )}
    </div>
  );
}

function ModerateChoiceCard({
  active,
  risk,
}: {
  active: boolean;
  risk:
    | RiskWager
    | null;
}) {
  return (
    <div
      className={`rounded-xl border p-4 ${
        active
          ? "border-orange-500/35 bg-orange-500/[0.07]"
          : "border-white/10 bg-white/[0.02]"
      }`}
    >
      <div className="text-[10px] font-bold uppercase tracking-wider text-orange-400">
        Moderate · Model Pick
      </div>

      <div className="mt-2 text-lg font-semibold">
        {displayWager(
          risk
        )}
      </div>

      <div className="mt-1 text-sm text-zinc-400">
        {displayOdds(
          risk
        )}

        {displayBookmaker(
          risk
        ) &&
          ` · ${displayBookmaker(
            risk
          )}`}
      </div>

      {displayEdge(
        risk,
        null
      ) !== null && (
        <div className="mt-3 text-xs text-emerald-400">
          {formatSigned(
            displayEdge(
              risk,
              null
            )
          )}{" "}
          pts model edge
        </div>
      )}
    </div>
  );
}

// ==========================================================
// INJURIES
// ==========================================================

function InjuryTeamCard({
  team,
  side,
  injury,
  snapshotType,
}: {
  team: string;
  side:
    | "AWAY"
    | "HOME";
  injury: InjurySide;
  snapshotType: string;
}) {
  const detail =
    getInjuryCollection(
      injury,
      snapshotType
    );

  const players = [
    ...(detail
      ?.confirmed_out ??
      []),
    ...(detail
      ?.uncertain_players ??
      []),
    ...(detail
      ?.probable_players ??
      []),
  ]
    .map(
      normalizeInjuryPlayer
    )
    .sort(
      (a, b) =>
        rolePriority(
          b.role
        ) -
          rolePriority(
            a.role
          ) ||
        (
          b.impactScore ??
          0
        ) -
          (
            a.impactScore ??
            0
          )
    );

  const injuryUnavailable = (injury.detail as any)?.data_status === "UNAVAILABLE";

  return (
    <div
      className={`overflow-hidden rounded-xl border ${
        side === "AWAY"
          ? "border-blue-500/15 bg-blue-500/[0.05]"
          : "border-orange-500/15 bg-orange-500/[0.05]"
      }`}
    >
      <div className="p-4">
        <div className="flex justify-between">
          <div>
            <div className="text-[10px] font-bold text-zinc-500">
              {side}
            </div>

            <div className="mt-1 font-semibold">
              {team}
            </div>
          </div>

          <div className="text-right">
            <div className={`text-sm font-semibold ${injuryUnavailable ? "text-zinc-500" : "text-rose-300"}`}>
              {injuryUnavailable ? "Data unavailable" : `${injury.out} OUT`}
            </div>

            {injury.uncertain >
              0 && (
              <div className="mt-1 text-xs text-amber-300">
                {
                  injury.uncertain
                }{" "}
                uncertain
              </div>
            )}
          </div>
        </div>
      </div>

      {players.length >
        0 && (
        <div className="border-t border-white/10">
          {players.map(
            (
              player,
              index
            ) => (
              <InjuryPlayerRow
                key={`${player.name}-${index}`}
                player={
                  player
                }
              />
            )
          )}
        </div>
      )}
    </div>
  );
}

function InjuryPlayerRow({
  player,
}: {
  player:
    NormalizedInjuryPlayer;
}) {
  const establishedStature: Record<string, "STAR" | "STARTER"> = {
    "paolo banchero": "STAR",
    "damian lillard": "STAR",
    "cj mccollum": "STAR",
    "kyrie irving": "STAR",
    "jalen johnson": "STAR",
    "franz wagner": "STAR",
    "brandon miller": "STAR",
    "jrue holiday": "STARTER",
    "pj washington": "STARTER",
    "p.j. washington": "STARTER",
    "rui hachimura": "STARTER",
    "derrick jones jr.": "STARTER",
    "derrick jones jr": "STARTER",
  };
  const role =
    establishedStature[player.name.trim().toLowerCase()] ??
    player.stature?.toUpperCase() ??
    player.role?.toUpperCase() ??
    null;

  const absenceContext =
    player.absenceContext
      ?.toUpperCase() ??
    null;

  const status =
    player.status.toUpperCase();

  return (
    <div className="flex items-center justify-between gap-4 border-t border-white/[0.06] px-4 py-3 first:border-t-0">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold">
            {player.name}
          </span>

          {role && (
            <span
              className={`rounded-full border px-2 py-0.5 text-[9px] font-bold ${roleClasses(
                role
              )}`}
            >
              {humanize(role)}
            </span>
          )}

          {absenceContext && (
            <span className="rounded-full border border-amber-500/20 bg-amber-500/[0.07] px-2 py-0.5 text-[9px] font-bold text-amber-300">
              {humanize(absenceContext)}
            </span>
          )}
        </div>

        <div className="mt-1 flex flex-wrap gap-3 text-xs text-zinc-500">
          {player.injury && (
            <span>
              {
                player.injury
              }
            </span>
          )}

          {player.ppg !==
            null && (
            <span>
              {formatNumber(
                player.ppg,
                1
              )}{" "}
              PPG
            </span>
          )}

          {player.mpg !==
            null && (
            <span>
              {formatNumber(
                player.mpg,
                1
              )}{" "}
              MPG
            </span>
          )}

          {player.impactScore !== null && player.impactScore > 0 && (
            <span className="text-violet-300">
              -{formatNumber(player.impactScore, 2)} incremental pts
            </span>
          )}
        </div>

        {absenceContext === "LONG_TERM_ABSENCE" && (
          <div className="mt-1 text-[11px] text-zinc-600">
            Absence largely embedded in recent team performance.
          </div>
        )}
      </div>

      <span
        className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${
          status === "OUT"
            ? "bg-rose-500/[0.12] text-rose-300"
            : status ===
                "PROBABLE"
              ? "bg-emerald-500/[0.12] text-emerald-300"
              : "bg-amber-500/[0.12] text-amber-300"
        }`}
      >
        {humanize(
          player.status
        )}
      </span>
    </div>
  );
}




