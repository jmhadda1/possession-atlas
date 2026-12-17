import type {
  DashboardResponse,
} from "@/lib/types";
import { getEspnInjuries } from "@/lib/providers/espn-injuries";


// ==========================================================
// TYPES
// ==========================================================

type SnapshotLike = {
  timestamp?: string | null;
  type?: string | null;

  [key: string]: unknown;
};


type DashboardGameLike = {
  game_id?: string | null;

  matchup?: string | null;

  away_team?: string | null;

  home_team?: string | null;

  commence_time?: string | null;

  latest_snapshot_type?: string | null;

  latest?: SnapshotLike | null;

  snapshots?: {
    morning?: SnapshotLike | null;
    pregame?: SnapshotLike | null;
    pretip?: SnapshotLike | null;

    [key: string]: unknown;
  } | null;

  snapshot_count?: number | null;

  [key: string]: unknown;
};


// ==========================================================
// DATE
// ==========================================================

function getPhoenixDateKey(
  value: string | Date
): string {
  const date =
    value instanceof Date
      ? value
      : new Date(value);

  if (
    Number.isNaN(
      date.getTime()
    )
  ) {
    return "";
  }

  const parts =
    new Intl.DateTimeFormat(
      "en-US",
      {
        timeZone:
          "America/Phoenix",

        year:
          "numeric",

        month:
          "2-digit",

        day:
          "2-digit",
      }
    ).formatToParts(
      date
    );

  const year =
    parts.find(
      (part) =>
        part.type === "year"
    )?.value;

  const month =
    parts.find(
      (part) =>
        part.type === "month"
    )?.value;

  const day =
    parts.find(
      (part) =>
        part.type === "day"
    )?.value;

  if (
    !year ||
    !month ||
    !day
  ) {
    return "";
  }

  return `${year}-${month}-${day}`;
}


// ==========================================================
// GAME IDENTITY
// ==========================================================

function normalizeTeam(
  value:
    | string
    | null
    | undefined
): string {
  const normalized =
    (
      value ??
      ""
    )
      .trim()
      .toLowerCase();

  const aliases:
    Record<
      string,
      string
    > = {
      "la clippers":
        "los angeles clippers",

      "los angeles clippers":
        "los angeles clippers",
    };

  return (
    aliases[normalized] ??
    normalized
  );
}


function getGameKey(
  game: DashboardGameLike
): string {
  const away =
    normalizeTeam(
      game.away_team
    );

  const home =
    normalizeTeam(
      game.home_team
    );

  if (
    away &&
    home
  ) {
    return `${away}|${home}`;
  }

  if (
    game.matchup
  ) {
    return game.matchup
      .trim()
      .toLowerCase();
  }

  return (
    game.game_id ??
    ""
  );
}


// ==========================================================
// SNAPSHOT TYPE
// ==========================================================

function getSnapshotType(
  game: DashboardGameLike
): string {
  return (
    game.latest_snapshot_type ??
    game.latest?.type ??
    ""
  )
    .trim()
    .toUpperCase();
}


function snapshotPriority(
  value:
    | string
    | null
    | undefined
): number {
  const type =
    (
      value ??
      ""
    )
      .trim()
      .toUpperCase();

  if (
    type === "PRETIP"
  ) {
    return 4;
  }

  if (
    type === "PREGAME"
  ) {
    return 3;
  }

  if (
    type === "430" ||
    type === "4:30"
  ) {
    return 2;
  }

  if (
    type === "MORNING"
  ) {
    return 1;
  }

  return 0;
}


// ==========================================================
// TIMESTAMP
// ==========================================================

function getSnapshotTimestamp(
  snapshot:
    | SnapshotLike
    | null
    | undefined
): number {
  const raw =
    snapshot?.timestamp;

  if (!raw) {
    return 0;
  }

  const parsed =
    new Date(
      raw
    ).getTime();

  return Number.isFinite(
    parsed
  )
    ? parsed
    : 0;
}


function getLatestTimestamp(
  game: DashboardGameLike
): number {
  return getSnapshotTimestamp(
    game.latest
  );
}


// ==========================================================
// SNAPSHOT KEY
// ==========================================================

function getSnapshotKey(
  type:
    | string
    | null
    | undefined
):
  | "morning"
  | "pregame"
  | "pretip"
  | null {
  const normalized =
    (
      type ??
      ""
    )
      .trim()
      .toUpperCase();

  if (
    normalized ===
    "MORNING"
  ) {
    return "morning";
  }

  if (
    normalized ===
      "PREGAME" ||
    normalized ===
      "430" ||
    normalized ===
      "4:30"
  ) {
    return "pregame";
  }

  if (
    normalized ===
    "PRETIP"
  ) {
    return "pretip";
  }

  return null;
}


// ==========================================================
// SNAPSHOT MERGE
// ==========================================================

function chooseNewerSnapshot(
  current:
    | SnapshotLike
    | null
    | undefined,

  candidate:
    | SnapshotLike
    | null
    | undefined
):
  | SnapshotLike
  | null {
  if (!current) {
    return (
      candidate ??
      null
    );
  }

  if (!candidate) {
    return current;
  }

  const currentTime =
    getSnapshotTimestamp(
      current
    );

  const candidateTime =
    getSnapshotTimestamp(
      candidate
    );

  if (
    candidateTime >
    currentTime
  ) {
    return candidate;
  }

  return current;
}


// ==========================================================
// CHOOSE AUTHORITATIVE RECORD
// ==========================================================

function choosePreferredGame(
  current: DashboardGameLike,
  candidate: DashboardGameLike
): DashboardGameLike {
  const currentPriority =
    snapshotPriority(
      getSnapshotType(
        current
      )
    );

  const candidatePriority =
    snapshotPriority(
      getSnapshotType(
        candidate
      )
    );

  if (
    candidatePriority >
    currentPriority
  ) {
    return candidate;
  }

  if (
    candidatePriority <
    currentPriority
  ) {
    return current;
  }

  if (
    getLatestTimestamp(
      candidate
    ) >
    getLatestTimestamp(
      current
    )
  ) {
    return candidate;
  }

  return current;
}


// ==========================================================
// MERGE SAME GAME
// ==========================================================

function mergeGameRecords(
  records: DashboardGameLike[]
): DashboardGameLike {
  let preferred =
    records[0];

  /*
   * Determine which record should remain
   * authoritative.
   *
   * PRETIP > PREGAME > MORNING.
   */

  for (
    const record of
      records.slice(1)
  ) {
    preferred =
      choosePreferredGame(
        preferred,
        record
      );
  }


  let morning:
    | SnapshotLike
    | null =
    null;

  let pregame:
    | SnapshotLike
    | null =
    null;

  let pretip:
    | SnapshotLike
    | null =
    null;


  // ========================================================
  // PRESERVE SNAPSHOTS ALREADY EMBEDDED IN EACH RECORD
  // ========================================================

  for (
    const record of records
  ) {
    morning =
      chooseNewerSnapshot(
        morning,
        record.snapshots
          ?.morning
      );

    pregame =
      chooseNewerSnapshot(
        pregame,
        record.snapshots
          ?.pregame
      );

    pretip =
      chooseNewerSnapshot(
        pretip,
        record.snapshots
          ?.pretip
      );
  }


  // ========================================================
  // CONVERT EACH RECORD'S LATEST INTO A RETAINED SNAPSHOT
  // ========================================================
  //
  // This is the important fix.
  //
  // Previously:
  //
  // PREGAME record
  // PRETIP record
  //
  // became:
  //
  // PRETIP only
  //
  // Now:
  //
  // latest = PRETIP
  // snapshots.pregame = PREGAME
  // snapshots.pretip = PRETIP
  //
  // ========================================================

  for (
    const record of records
  ) {
    const latest =
      record.latest;

    if (!latest) {
      continue;
    }

    const key =
      getSnapshotKey(
        getSnapshotType(
          record
        )
      );

    if (
      key === "morning"
    ) {
      morning =
        chooseNewerSnapshot(
          morning,
          latest
        );
    }

    if (
      key === "pregame"
    ) {
      pregame =
        chooseNewerSnapshot(
          pregame,
          latest
        );
    }

    if (
      key === "pretip"
    ) {
      pretip =
        chooseNewerSnapshot(
          pretip,
          latest
        );
    }
  }


  // ========================================================
  // ENSURE PREFERRED LATEST IS ALSO RETAINED
  // ========================================================

  const preferredType =
    getSnapshotType(
      preferred
    );

  const preferredKey =
    getSnapshotKey(
      preferredType
    );

  if (
    preferred.latest
  ) {
    if (
      preferredKey ===
      "morning"
    ) {
      morning =
        chooseNewerSnapshot(
          morning,
          preferred.latest
        );
    }

    if (
      preferredKey ===
      "pregame"
    ) {
      pregame =
        chooseNewerSnapshot(
          pregame,
          preferred.latest
        );
    }

    if (
      preferredKey ===
      "pretip"
    ) {
      pretip =
        chooseNewerSnapshot(
          pretip,
          preferred.latest
        );
    }
  }


  const snapshotCount =
    [
      morning,
      pregame,
      pretip,
    ].filter(
      Boolean
    ).length;


  return {
    ...preferred,

    snapshots: {
      ...(
        preferred.snapshots ??
        {}
      ),

      morning,

      pregame,

      pretip,
    },

    snapshot_count:
      snapshotCount,
  };
}


// ==========================================================
// DEDUPLICATE + MERGE
// ==========================================================

function deduplicateGames(
  games: DashboardGameLike[]
): DashboardGameLike[] {
  const groups =
    new Map<
      string,
      DashboardGameLike[]
    >();

  for (
    const game of games
  ) {
    const key =
      getGameKey(
        game
      );

    if (!key) {
      continue;
    }

    const records =
      groups.get(
        key
      ) ??
      [];

    records.push(
      game
    );

    groups.set(
      key,
      records
    );
  }

  return Array.from(
    groups.values()
  ).map(
    mergeGameRecords
  );
}


// ==========================================================
// INJURY HELPERS
// ==========================================================

function asRecord(
  value: unknown
):
  | Record<
      string,
      unknown
    >
  | null {
  if (
    typeof value ===
      "object" &&
    value !== null &&
    !Array.isArray(
      value
    )
  ) {
    return value as
      Record<
        string,
        unknown
      >;
  }

  return null;
}


function reportedPlayers(
  side: unknown
): number {
  const sideRecord =
    asRecord(
      side
    );

  if (!sideRecord) {
    return 0;
  }

  const detail =
    asRecord(
      sideRecord.detail
    );

  if (!detail) {
    return 0;
  }

  const summary =
    asRecord(
      detail.summary
    );

  const summaryCount =
    summary
      ?.players_reported;

  if (
    typeof summaryCount ===
      "number" &&
    summaryCount > 0
  ) {
    return summaryCount;
  }

  const confirmed =
    Array.isArray(
      detail.confirmed_out
    )
      ? detail.confirmed_out
          .length
      : 0;

  const uncertain =
    Array.isArray(
      detail
        .uncertain_players
    )
      ? detail
          .uncertain_players
          .length
      : 0;

  const probable =
    Array.isArray(
      detail
        .probable_players
    )
      ? detail
          .probable_players
          .length
      : 0;

  return (
    confirmed +
    uncertain +
    probable
  );
}


// ==========================================================
// APPLY PREGAME INJURY FALLBACK
// ==========================================================

function applyPregameInjuries(
  game: DashboardGameLike
): DashboardGameLike {
  if (
    getSnapshotType(
      game
    ) !== "PRETIP"
  ) {
    return game;
  }

  const latest =
    game.latest;

  const pregame =
    game.snapshots
      ?.pregame;

  if (
    !latest ||
    !pregame
  ) {
    return game;
  }

  const latestInjuries =
    asRecord(
      latest.injuries
    );

  const pregameInjuries =
    asRecord(
      pregame.injuries
    );

  if (!pregameInjuries) {
    return game;
  }

  const latestAway =
    latestInjuries
      ?.away;

  const latestHome =
    latestInjuries
      ?.home;

  const pregameAway =
    pregameInjuries
      .away;

  const pregameHome =
    pregameInjuries
      .home;


  const away =
    reportedPlayers(
      latestAway
    ) > 0
      ? latestAway
      : reportedPlayers(
            pregameAway
          ) > 0
        ? pregameAway
        : latestAway;


  const home =
    reportedPlayers(
      latestHome
    ) > 0
      ? latestHome
      : reportedPlayers(
            pregameHome
          ) > 0
        ? pregameHome
        : latestHome;


  return {
    ...game,

    latest: {
      ...latest,

      injuries: {
        ...(
          latestInjuries ??
          {}
        ),

        away,

        home,
      },
    },
  };
}


// ==========================================================
// SORT
// ==========================================================

function sortGames(
  games: DashboardGameLike[]
): DashboardGameLike[] {
  return [
    ...games,
  ].sort(
    (a, b) => {
      const aTime =
        a.commence_time
          ? new Date(
              a.commence_time
            ).getTime()
          : 0;

      const bTime =
        b.commence_time
          ? new Date(
              b.commence_time
            ).getTime()
          : 0;

      return (
        aTime -
        bTime
      );
    }
  );
}


// ==========================================================
// CLEAN DASHBOARD
// ==========================================================

function cleanDashboard(
  data: DashboardResponse
): DashboardResponse {
  if (
    !Array.isArray(
      data?.games
    )
  ) {
    return data;
  }


  const todayKey =
    getPhoenixDateKey(
      new Date()
    );


  const todaysGames =
    (
      data.games as unknown as
        DashboardGameLike[]
    ).filter(
      (game) => {
        if (
          !game
            ?.commence_time
        ) {
          return false;
        }

        return (
          getPhoenixDateKey(
            game.commence_time
          ) ===
          todayKey
        );
      }
    );


  /*
   * Group duplicate game records and
   * preserve every snapshot.
   */

  const mergedGames =
    deduplicateGames(
      todaysGames
    );


  /*
   * Now PREGAME exists under
   * snapshots.pregame, so PRETIP can
   * inherit PREGAME injuries when its
   * own injury inventory is empty.
   */

  const gamesWithInjuries =
    mergedGames.map(
      applyPregameInjuries
    );


  const cleanGames =
    sortGames(
      gamesWithInjuries
    );


  return {
    ...data,

    games:
      cleanGames as unknown as
        DashboardResponse["games"],

    slate: {
      ...data.slate,

      games_available:
        cleanGames.length,

      first_game_time:
        cleanGames.length >
        0
          ? cleanGames[0]
              .commence_time ??
            null
          : null,

      last_game_time:
        cleanGames.length >
        0
          ? cleanGames[
              cleanGames.length -
                1
            ]
              .commence_time ??
            null
          : null,
    },
  };
}


// ==========================================================
// LIVE DASHBOARD
// ==========================================================

import { getScheduleDashboard } from "@/lib/nba-schedule";
import { overlayStoredSnapshots } from "@/lib/db/snapshots";

export async function getDashboardData():
Promise<DashboardResponse> {
  const data = await getScheduleDashboard();
  // V2.3 public dashboard is render-only for predictions and limited providers.
  // ESPN injuries are free/current display context and do not mutate frozen prediction receipts.
  let games = await overlayStoredSnapshots(data.games);
  const injuryFeed = await getEspnInjuries().catch(() => ({ status: "UNAVAILABLE" as const, rows: [], fetched_at: new Date().toISOString() }));
  if (injuryFeed.status !== "UNAVAILABLE") {
    const normTeam=(v:string)=>v.toLowerCase().replace(/[^a-z0-9]/g,"");
    const side=(team:string)=>{const rows=injuryFeed.rows.filter((r:any)=>normTeam(r.team??"")===normTeam(team));const out=rows.filter((r:any)=>/out|inactive/i.test(r.status??""));const uncertain=rows.filter((r:any)=>/questionable|doubtful|day.to.day/i.test(r.status??""));const map=(r:any)=>({player:r.player_name??r.name??null,team,status:r.status??null,injury_type:r.injury??null,return_date:r.expected_return??null});return {out:out.length,uncertain:uncertain.length,detail:{team,confirmed_out:out.map(map),uncertain_players:uncertain.map(map),data_status:rows.length?"AVAILABLE":"AVAILABLE_EMPTY",source:"ESPN",fetched_at:injuryFeed.fetched_at}};};
    games=games.map((g:any)=>({...g,latest:{...g.latest,injuries:{away:side(g.away_team),home:side(g.home_team)}}}));
  }
  return cleanDashboard({ ...data, api_version: "POSSESSION_ATLAS_V2_3", generated_at: new Date().toISOString(), games });
}
