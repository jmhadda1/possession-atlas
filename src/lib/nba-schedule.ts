import type {
  DashboardGame,
  DashboardResponse,
  DashboardSnapshot,
  RiskProfileKey,
  RiskWager,
} from "@/lib/types";

const ESPN_SCOREBOARD_URL =
  "https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard";

const riskProfiles: DashboardResponse["risk_profiles"] = [
  {
    key: "CONSERVATIVE",
    label: "Conservative",
    description: "Prioritizes stronger model cushion and lower uncertainty.",
  },
  {
    key: "MODERATE",
    label: "Moderate",
    description: "Balances model edge, uncertainty, and sportsbook price.",
  },
  {
    key: "AGGRESSIVE",
    label: "Aggressive",
    description: "Accepts more uncertainty and may use harder alternate lines for stronger prices.",
  },
];

type EspnCompetitor = {
  homeAway?: "home" | "away";
  team?: {
    id?: string;
    displayName?: string;
    shortDisplayName?: string;
  };
};

type EspnEvent = {
  id?: string;
  date?: string;
  name?: string;
  competitions?: Array<{
    competitors?: EspnCompetitor[];
    odds?: any[];
    status?: any;
  }>;
};

type EspnScoreboard = {
  events?: EspnEvent[];
};

function phoenixDateKey(date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Phoenix",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const value = (type: string) =>
    parts.find((part) => part.type === type)?.value ?? "";

  return `${value("year")}${value("month")}${value("day")}`;
}

function emptyWager(): RiskWager {
  return {
    status: "PENDING",
    actionable: false,
    market: null,
    wager: null,
    line_type: null,
    point: null,
    price: null,
    bookmaker: null,
    model_edge: null,
  };
}

function pendingSnapshot(gameId: string): DashboardSnapshot {
  const risk_profiles = {
    CONSERVATIVE: emptyWager(),
    MODERATE: emptyWager(),
    AGGRESSIVE: emptyWager(),
  } satisfies Record<RiskProfileKey, RiskWager>;

  return {
    snapshot_id: `schedule-${gameId}`,
    timestamp: new Date().toISOString(),
    type: "SCHEDULE",
    model: {
      away_score: null,
      home_score: null,
      home_margin: null,
      away_margin: null,
      total: null,
      confidence: null,
      sample_confidence: null,
    },
    market: {
      spread: null,
      total: null,
      moneyline: null,
      edge_vs_best: null,
      home_spread: null,
      market_total: null,
      provider: null,
    },
    alternate_lines: null,
    risk_profiles,
    analyst: {
      selected_risk_profile: "MODERATE",
      recommendation: "WAIT_FOR_UPDATE",
      market: null,
      side: null,
      line: null,
      edge: null,
      confidence: null,
      reasoning: "Today's game is live on the schedule. Model analysis has not been published yet.",
    },
    judge: {
      verdict: "PENDING",
      score: null,
      human_review: false,
    },
    injuries: {
      away: { out: 0, uncertain: 0, detail: null },
      home: { out: 0, uncertain: 0, detail: null },
    },
    why_this_pick: [],
    warnings: ["Prediction data pending."],
    diagnostics: null,
  };
}

function profileRecommendations(): DashboardGame["profile_recommendations"] {
  const pending = {
    morning: null,
    latest: null,
    latest_calculated: false,
    effective: null,
    effective_source: "PENDING",
  };

  return {
    CONSERVATIVE: { ...pending },
    MODERATE: { ...pending },
    AGGRESSIVE: { ...pending },
  };
}

function mapEvent(event: EspnEvent): DashboardGame | null {
  if (!event.id || !event.date) return null;

  const competitors = event.competitions?.[0]?.competitors ?? [];
  const away = competitors.find((team) => team.homeAway === "away");
  const home = competitors.find((team) => team.homeAway === "home");

  const awayTeam = away?.team?.displayName ?? away?.team?.shortDisplayName;
  const homeTeam = home?.team?.displayName ?? home?.team?.shortDisplayName;

  if (!awayTeam || !homeTeam) return null;

  const latest = pendingSnapshot(event.id);
  const competition:any = event.competitions?.[0] ?? {};
  const rawOdds:any = competition.odds?.[0] ?? null;
  const espnMarket = rawOdds ? {
    provider: rawOdds.provider?.name ?? rawOdds.provider?.displayName ?? "DraftKings via ESPN",
    details: rawOdds.details ?? null,
    overUnder: Number.isFinite(Number(rawOdds.overUnder)) ? Number(rawOdds.overUnder) : null,
    spread: Number.isFinite(Number(rawOdds.spread)) ? Number(rawOdds.spread) : null,
    home: rawOdds.homeTeamOdds ?? null, away: rawOdds.awayTeamOdds ?? null,
  } : null;

  return {
    game_id: event.id,
    matchup: `${awayTeam} @ ${homeTeam}`,
    away_team: awayTeam,
    home_team: homeTeam,
    commence_time: event.date,
    latest_snapshot_type: "SCHEDULE",
    latest,
    snapshots: {
      morning: null,
      pregame: null,
      pretip: null,
    },
    profile_recommendations: profileRecommendations(),
    movement: null,
    snapshot_count: 0,
    __team_ids: { away: away?.team?.id, home: home?.team?.id },
    __espn_market: espnMarket,
  } as DashboardGame;
}

export async function getScheduleDashboard(options: { fresh?: boolean } = {}): Promise<DashboardResponse> {
  const date = phoenixDateKey();
  const url = `${ESPN_SCOREBOARD_URL}?dates=${date}`;

  const response = await fetch(url, options.fresh ? {
    headers: { Accept: "application/json" },
    cache: "no-store",
  } : {
    headers: { Accept: "application/json" },
    next: { revalidate: 900 },
  });

  if (!response.ok) {
    throw new Error(`ESPN schedule returned ${response.status}.`);
  }

  const payload = (await response.json()) as EspnScoreboard;
  const games = (payload.events ?? [])
    .map(mapEvent)
    .filter((game): game is DashboardGame => game !== null)
    .sort((a, b) =>
      new Date(a.commence_time ?? 0).getTime() -
      new Date(b.commence_time ?? 0).getTime()
    );

  return {
    success: true,
    api_version: "POSSESSION_ATLAS_V2",
    generated_at: new Date().toISOString(),
    product: {
      name: "Possession Atlas",
      mode: "LIVE",
      description: "Basketball intelligence built from transparent projections, market context, injury status, and tracked results.",
    },
    features: {
      today: true,
      risk_tolerance: true,
      alternate_lines: true,
      injuries: true,
      line_movement: true,
      model_explanations: true,
      quality_control: true,
      results: true,
      model_methodology: true,
      games: {
        enabled: true,
        eighty_two_zero: {
          enabled: true,
          status: "LIVE",
          route: "/games/82-0",
          description: "Build a five-player lineup from random NBA team-and-decade combinations.",
        },
        guess_the_line: {
          enabled: true,
          status: "IN_DEVELOPMENT",
          route: "/games/guess-the-line",
          description: "Guess the Vegas spread and total before revealing the market.",
        },
      },
    },
    risk_profiles: riskProfiles,
    default_risk_profile: "MODERATE",
    slate: {
      games_available: games.length,
      first_game_time: games[0]?.commence_time ?? null,
      last_game_time: games.at(-1)?.commence_time ?? null,
    },
    games,
  };
}
