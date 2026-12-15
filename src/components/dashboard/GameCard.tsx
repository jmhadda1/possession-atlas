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
import { useMemo, useState } from "react";

import Badge from "@/components/ui/Badge";

import {
  formatAmericanOdds,
  formatNumber,
  formatSigned,
  formatTime,
} from "@/lib/format";

import type {
  AlternateLinesSnapshot,
  AlternateSpread,
  AlternateTotal,
  DashboardGame,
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

type AltCandidate = {
  market: "SPREAD" | "TOTAL";
  team: string | null;
  side: string | null;
  point: number;
  price: number;
  sportsbook: string | null;
  edge: number;
  breakEven: number;
};

// ==========================================================
// CONFIG
// ==========================================================

const CONSERVATIVE_MAX_JUICE = -250;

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
    return risk.model_edge;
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
// ALTERNATE LINE SOURCE
// ==========================================================

function getAlternateLines(
  game: DashboardGame
): {
  data:
    | AlternateLinesSnapshot
    | null;
  source: string;
} {
  /*
   * Use latest alternates when
   * the latest snapshot has them.
   */

  const latest =
    game.latest.alternate_lines;

  if (
    latest?.available &&
    (
      latest.spreads.length >
        0 ||
      latest.totals.length >
        0
    )
  ) {
    return {
      data: latest,
      source:
        game.latest.type,
    };
  }

  /*
   * PRETIP snapshots may not contain
   * the full alternate-line inventory.
   *
   * Fall back to PREGAME alternates.
   */

  const pregame =
    game.snapshots.pregame
      ?.alternate_lines;

  if (
    pregame?.available &&
    (
      pregame.spreads.length >
        0 ||
      pregame.totals.length >
        0
    )
  ) {
    return {
      data: pregame,
      source: "PREGAME",
    };
  }

  return {
    data: null,
    source: "NONE",
  };
}

// ==========================================================
// MODEL EDGE
// ==========================================================

function calculateSpreadEdge(
  game: DashboardGame,
  team: string,
  alternatePoint: number
) {
  /*
   * IMPORTANT:
   *
   * Always use game.latest.model.
   *
   * That means:
   *
   * Morning only -> Morning model.
   * PRETIP exists -> PRETIP model.
   * PREGAME latest -> PREGAME model.
   *
   * We do NOT mix an old model projection
   * with a new alternate-line decision.
   */

  const homeMargin =
    game.latest.model
      .home_margin;

  const awayMargin =
    game.latest.model
      .away_margin;

  if (
    sameTeam(
      team,
      game.home_team
    )
  ) {
    if (
      homeMargin !== null
    ) {
      return Number(
        (
          homeMargin +
          alternatePoint
        ).toFixed(2)
      );
    }

    if (
      awayMargin !== null
    ) {
      return Number(
        (
          -awayMargin +
          alternatePoint
        ).toFixed(2)
      );
    }
  }

  if (
    sameTeam(
      team,
      game.away_team
    )
  ) {
    if (
      awayMargin !== null
    ) {
      return Number(
        (
          awayMargin +
          alternatePoint
        ).toFixed(2)
      );
    }

    if (
      homeMargin !== null
    ) {
      return Number(
        (
          -homeMargin +
          alternatePoint
        ).toFixed(2)
      );
    }
  }

  return null;
}

function calculateTotalEdge(
  game: DashboardGame,
  side: string,
  alternatePoint: number
) {
  const modelTotal =
    game.latest.model.total;

  if (
    modelTotal === null
  ) {
    return null;
  }

  const upper =
    side.toUpperCase();

  if (
    upper === "OVER"
  ) {
    return Number(
      (
        modelTotal -
        alternatePoint
      ).toFixed(2)
    );
  }

  if (
    upper === "UNDER"
  ) {
    return Number(
      (
        alternatePoint -
        modelTotal
      ).toFixed(2)
    );
  }

  return null;
}

// ==========================================================
// CANDIDATES
// ==========================================================

function spreadCandidates(
  game: DashboardGame,
  lines: AlternateSpread[],
  team: string
): AltCandidate[] {
  const candidates:
    AltCandidate[] = [];

  for (
    const line of lines
  ) {
    if (
      !sameTeam(
        line.team,
        team
      )
    ) {
      continue;
    }

    if (
      line.point === null ||
      line.point ===
        undefined ||
      line.price === null ||
      line.price ===
        undefined
    ) {
      continue;
    }

    const edge =
      calculateSpreadEdge(
        game,
        team,
        line.point
      );

    if (
      edge === null
    ) {
      continue;
    }

    candidates.push({
      market: "SPREAD",
      team:
        line.team ??
        team,
      side:
        line.side ??
        null,
      point:
        line.point,
      price:
        line.price,
      sportsbook:
        line.sportsbook ??
        null,
      edge,
      breakEven:
        impliedProbability(
          line.price
        ),
    });
  }

  return candidates;
}

function totalCandidates(
  game: DashboardGame,
  lines: AlternateTotal[],
  side: string
): AltCandidate[] {
  const candidates:
    AltCandidate[] = [];

  const target =
    side.toUpperCase();

  for (
    const line of lines
  ) {
    if (
      line.side?.toUpperCase() !==
      target
    ) {
      continue;
    }

    if (
      line.point === null ||
      line.point ===
        undefined ||
      line.price === null ||
      line.price ===
        undefined
    ) {
      continue;
    }

    const edge =
      calculateTotalEdge(
        game,
        target,
        line.point
      );

    if (
      edge === null
    ) {
      continue;
    }

    candidates.push({
      market: "TOTAL",
      team: null,
      side:
        line.side ??
        target,
      point:
        line.point,
      price:
        line.price,
      sportsbook:
        line.sportsbook ??
        null,
      edge,
      breakEven:
        impliedProbability(
          line.price
        ),
    });
  }

  return candidates;
}

// ==========================================================
// MARKET MOVEMENT
// ==========================================================

function getMarketMovement(
  game: DashboardGame
) {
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
    game.snapshots.pregame;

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
// CONSERVATIVE SPREAD
// ==========================================================

function chooseConservativeSpread(
  candidates:
    AltCandidate[],
  moderatePoint: number
) {
  const qualifying =
    candidates
      .filter(
        (candidate) => {
          const protection =
            candidate.point -
            moderatePoint;

          return (
            protection > 0 &&
            protection <=
              CONSERVATIVE_MOVE_LIMIT &&
            candidate.edge >
              0 &&
            candidate.price >=
              CONSERVATIVE_MAX_JUICE
          );
        }
      )
      .map(
        (candidate) => {
          const protection =
            candidate.point -
            moderatePoint;

          return {
            ...candidate,

            score:
              conservativeValueScore(
                candidate.edge,
                candidate.price,
                protection
              ),
          };
        }
      )
      .sort(
        (a, b) =>
          b.score -
          a.score
      );

  return (
    qualifying[0] ??
    null
  );
}

// ==========================================================
// AGGRESSIVE SPREAD
// ==========================================================

function chooseAggressiveSpread(
  game: DashboardGame,
  candidates:
    AltCandidate[],
  moderatePoint: number,
  moderateEdge: number,
  moderatePrice:
    | number
    | null,
  team: string
) {
  const adverseMarketMove =
    getAdverseSpreadMovement(
      game,
      team
    );

  const qualifying =
    candidates
      .map(
        (candidate) => {
          const harderBy =
            moderatePoint -
            candidate.point;

          const hitProbability =
            estimatedHitProbability(
              candidate.edge,
              "SPREAD"
            );

          const breakEven =
            impliedProbability(
              candidate.price
            );

          const modelProbabilityEdge =
            probabilityEdge(
              hitProbability,
              candidate.price
            );

          return {
            ...candidate,

            harderBy,

            hitProbability,

            breakEven,

            probabilityEdge:
              modelProbabilityEdge,

            score:
              aggressiveProbabilityScore(
                hitProbability,
                breakEven,
                candidate.price,
                adverseMarketMove
              ),
          };
        }
      )
      .filter(
        (candidate) =>
          candidate.harderBy >
            0 &&
          candidate.price >=
            AGGRESSIVE_MIN_PRICE &&
          candidate.price <=
            AGGRESSIVE_MAX_PRICE &&
          candidate.hitProbability >=
            AGGRESSIVE_MIN_HIT_PROBABILITY &&
          candidate.probabilityEdge >=
            AGGRESSIVE_MIN_PROBABILITY_EDGE
      )
      .sort(
        (a, b) =>
          b.score -
          a.score
      );

  if (
    qualifying.length >
    0
  ) {
    return qualifying[0];
  }

  return null;
}

// ==========================================================
// CONSERVATIVE TOTAL
// ==========================================================

function chooseConservativeTotal(
  candidates:
    AltCandidate[],
  moderatePoint: number,
  side: string
) {
  const upper =
    side.toUpperCase();

  const qualifying =
    candidates
      .filter(
        (candidate) => {
          const safer =
            upper === "OVER"
              ? candidate.point <
                moderatePoint
              : candidate.point >
                moderatePoint;

          const protection =
            Math.abs(
              candidate.point -
                moderatePoint
            );

          return (
            safer &&
            protection > 0 &&
            protection <=
              CONSERVATIVE_MOVE_LIMIT &&
            candidate.edge >
              0 &&
            candidate.price >=
              CONSERVATIVE_MAX_JUICE
          );
        }
      )
      .map(
        (candidate) => {
          const protection =
            Math.abs(
              candidate.point -
                moderatePoint
            );

          return {
            ...candidate,

            score:
              conservativeValueScore(
                candidate.edge,
                candidate.price,
                protection
              ),
          };
        }
      )
      .sort(
        (a, b) =>
          b.score -
          a.score
      );

  return (
    qualifying[0] ??
    null
  );
}

// ==========================================================
// AGGRESSIVE TOTAL
// ==========================================================

function chooseAggressiveTotal(
  candidates:
    AltCandidate[],
  moderatePoint: number,
  moderateEdge: number,
  moderatePrice:
    | number
    | null,
  side: string
) {
  const upper =
    side.toUpperCase();

  const qualifying =
    candidates
      .map(
        (candidate) => {
          const harder =
            upper === "OVER"
              ? candidate.point >
                moderatePoint
              : candidate.point <
                moderatePoint;

          const hitProbability =
            estimatedHitProbability(
              candidate.edge,
              "TOTAL"
            );

          const breakEven =
            impliedProbability(
              candidate.price
            );

          const modelProbabilityEdge =
            probabilityEdge(
              hitProbability,
              candidate.price
            );

          return {
            ...candidate,

            harder,

            hitProbability,

            breakEven,

            probabilityEdge:
              modelProbabilityEdge,

            score:
              aggressiveProbabilityScore(
                hitProbability,
                breakEven,
                candidate.price,
                0
              ),
          };
        }
      )
      .filter(
        (candidate) =>
          candidate.harder &&
          candidate.price >=
            AGGRESSIVE_MIN_PRICE &&
          candidate.price <=
            AGGRESSIVE_MAX_PRICE &&
          candidate.hitProbability >=
            AGGRESSIVE_MIN_HIT_PROBABILITY &&
          candidate.probabilityEdge >=
            AGGRESSIVE_MIN_PROBABILITY_EDGE
      )
      .sort(
        (a, b) =>
          b.score -
          a.score
      );

  if (
    qualifying.length >
    0
  ) {
    return qualifying[0];
  }

  return null;
}
// ==========================================================
// DERIVE PROFILE PICK
// ==========================================================

function deriveProfilePick(
  profile: RiskProfileKey,
  game: DashboardGame,
  moderateRisk:
    | RiskWager
    | null,
  alternateLines:
    | AlternateLinesSnapshot
    | null,
  alternateSource: string
): DerivedPick | null {
  if (
    profile ===
      "MODERATE" ||
    !moderateRisk ||
    !alternateLines
  ) {
    return null;
  }

  const market =
    getModerateMarket(
      moderateRisk
    );

  if (!market) {
    return null;
  }

  /*
   * Important for PREGAME structured
   * risk objects:
   *
   * point may be null at the top level
   * while the actual line exists inside
   * the wager JSON.
   */

  const moderatePoint =
    getRiskPoint(
      moderateRisk
    );

  if (
    moderatePoint === null
  ) {
    return null;
  }

  const moderatePrice =
    getRiskPrice(
      moderateRisk
    );

  let selected:
    | AltCandidate
    | null = null;

  let description = "";

  if (
    market === "SPREAD"
  ) {
    const team =
      getModerateTeam(
        game,
        moderateRisk
      );

    if (!team) {
      return null;
    }

    const candidates =
      spreadCandidates(
        game,
        alternateLines.spreads,
        team
      );

    const calculatedModerateEdge =
      calculateSpreadEdge(
        game,
        team,
        moderatePoint
      ) ?? 0;

    const moderateEdge =
      displayEdge(
        moderateRisk,
        calculatedModerateEdge
      ) ??
      calculatedModerateEdge;

    if (
      profile ===
      "CONSERVATIVE"
    ) {
      selected =
        chooseConservativeSpread(
          candidates,
          moderatePoint
        );

      description =
        "Safer alternate on the same model side. The app uses the latest model projection, adds protection from the Moderate line, and caps the price at -250.";
    } else {
      selected =
        chooseAggressiveSpread(
          game,
          candidates,
          moderatePoint,
          moderateEdge,
          moderatePrice,
          team
        );

      description =
        "Higher-return alternate on the same model side. The app trades some model cushion for payout, keeps at least 1.5 points of calculated edge, and penalizes major market movement against the model side.";
    }
  }

  if (
    market === "TOTAL"
  ) {
    const side =
      getModerateTotalSide(
        moderateRisk
      );

    if (!side) {
      return null;
    }

    const candidates =
      totalCandidates(
        game,
        alternateLines.totals,
        side
      );

    const calculatedModerateEdge =
      calculateTotalEdge(
        game,
        side,
        moderatePoint
      ) ?? 0;

    const moderateEdge =
      displayEdge(
        moderateRisk,
        calculatedModerateEdge
      ) ??
      calculatedModerateEdge;

    if (
      profile ===
      "CONSERVATIVE"
    ) {
      selected =
        chooseConservativeTotal(
          candidates,
          moderatePoint,
          side
        );

      description =
        "Safer total on the same model side. The app uses the latest model projection, adds point protection from the Moderate total, and caps the price at -250.";
    } else {
      selected =
        chooseAggressiveTotal(
          candidates,
          moderatePoint,
          moderateEdge,
          moderatePrice,
          side
        );

      description =
        "Higher-return total on the same model side. The app trades some model cushion for payout while preserving at least 1.5 points of calculated model edge.";
    }
  }

  if (!selected) {
    return null;
  }

  return {
    profile,

    label:
      profile ===
      "CONSERVATIVE"
        ? "Safer Value Pick"
        : "Higher-Return Value Pick",

    description,

    market:
      selected.market,

    team:
      selected.team,

    side:
      selected.side,

    point:
      selected.point,

    price:
      selected.price,

    sportsbook:
      selected.sportsbook,

    modelEdge:
      selected.edge,

    breakEven:
      selected.breakEven,

    valueScore:
      profile ===
      "CONSERVATIVE"
        ? conservativeValueScore(
            selected.edge,
            selected.price,
            Math.abs(
              selected.point -
                moderatePoint
            )
          )
        : aggressiveValueScore(
            displayEdge(
              moderateRisk,
              selected.edge
            ) ??
              selected.edge,
            selected.edge,
            moderatePrice,
            selected.price,
            market ===
              "SPREAD" &&
              selected.team
              ? getAdverseSpreadMovement(
                  game,
                  selected.team
                )
              : 0
          ),

    source:
      alternateSource,
  };
}

function derivedPickText(
  pick: DerivedPick
) {
  if (
    pick.market ===
    "SPREAD"
  ) {
    return `${
      pick.team ?? ""
    } ${signedLine(
      pick.point
    )}`;
  }

  return `${
    pick.side?.toUpperCase() ??
    ""
  } ${formatNumber(
    pick.point,
    1
  )}`;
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

  /*
   * Moderate remains the authoritative
   * n8n/model recommendation.
   */

  const moderateRisk =
    snapshot.risk_profiles
      .MODERATE ??
    null;

  const alternateSource =
    getAlternateLines(game);

  const conservativePick =
    useMemo(
      () =>
        deriveProfilePick(
          "CONSERVATIVE",
          game,
          moderateRisk,
          alternateSource.data,
          alternateSource.source
        ),
      [
        game,
        moderateRisk,
        alternateSource.data,
        alternateSource.source,
      ]
    );

  const aggressivePick =
    useMemo(
      () =>
        deriveProfilePick(
          "AGGRESSIVE",
          game,
          moderateRisk,
          alternateSource.data,
          alternateSource.source
        ),
      [
        game,
        moderateRisk,
        alternateSource.data,
        alternateSource.source,
      ]
    );

  const derivedPick =
    riskProfile ===
    "CONSERVATIVE"
      ? conservativePick
      : riskProfile ===
          "AGGRESSIVE"
        ? aggressivePick
        : null;

  const isModerate =
    riskProfile ===
    "MODERATE";

  const moderateUnavailable =
    !moderateRisk ||
    moderateRisk.status ===
      "PRETIP_PROFILE_NOT_CALCULATED";

  const derivedUnavailable =
    !isModerate &&
    !derivedPick;

  const unavailable =
    isModerate
      ? moderateUnavailable
      : derivedUnavailable;

  const recommendation =
    isModerate
      ? statusLabel(
          moderateRisk
            ?.status ??
            null
        )
      : derivedPick
        ? "BET"
        : "NO QUALIFYING LINE";

  const wagerText =
    isModerate
      ? displayWager(
          moderateRisk
        )
      : derivedPick
        ? derivedPickText(
            derivedPick
          )
        : riskProfile ===
            "CONSERVATIVE"
          ? "No qualifying safer alternate"
          : "No qualifying higher-return alternate";

  const wagerOdds =
    isModerate
      ? displayOdds(
          moderateRisk
        )
      : derivedPick
        ? formatAmericanOdds(
            derivedPick.price
          )
        : "";

  const bookmaker =
    isModerate
      ? displayBookmaker(
          moderateRisk
        )
      : derivedPick
          ?.sportsbook ??
        null;

  const displayedEdge =
    isModerate
      ? displayEdge(
          moderateRisk,
          snapshot.analyst.edge
        )
      : derivedPick
          ?.modelEdge ??
        null;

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

  const snapshotLabel =
    snapshot.type ===
    "PRETIP"
      ? "PRETIP"
      : snapshot.type ===
          "PREGAME"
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
                : "No safer alternate met the positive-edge requirement within the -250 price cap."}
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
              with price capped at
              -250. Aggressive targets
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
  const role =
    player.role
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
              {humanize(
                role
              )}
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
        </div>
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




