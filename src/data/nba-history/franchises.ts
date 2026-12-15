import "server-only";

import {
  getPlayerEras,
} from "@/data/nba-history/players";

import type {
  Difficulty,
  PlayerEra,
} from "@/lib/games/eighty-two-zero/types";


// ==========================================================
// HOOPTHEORY FRANCHISE LINEAGE V1
// ==========================================================
//
// PURPOSE
//
// Historical team abbreviations describe what team a player
// actually represented.
//
// Franchise IDs describe organizational lineage.
//
// Example:
//
//   Shareef Abdur-Rahim
//   team_abbrev = VAN
//
//   Pau Gasol
//   team_abbrev = MEM
//
// Both belong to:
//
//   franchise_id = MEM
//
// Their cards remain historically accurate:
//
//   VAN · 2000s
//   MEM · 2000s
//
// But the draft pool can become:
//
//   VAN / MEM · 2000s
//
// ==========================================================


export interface FranchiseEra {
  franchise_id: string;

  era_key: string;

  team_abbrev: string;

  team_name: string;

  decade: string;

  eligible_players: number;
}


// ==========================================================
// LINEAGE MAP
// ==========================================================
//
// Key:
//   historical abbreviation
//
// Value:
//   canonical modern/current franchise identity
//
// IMPORTANT:
//
// This is franchise lineage, NOT a display-name replacement.
//
// ==========================================================

const FRANCHISE_LINEAGE:
  Record<string, string> = {

  // --------------------------------------------------------
  // HAWKS
  // --------------------------------------------------------

  TRI: "ATL",
  MLH: "ATL",
  STL: "ATL",
  ATL: "ATL",


  // --------------------------------------------------------
  // NETS
  // --------------------------------------------------------

  NJA: "BKN",
  NYA: "BKN",
  NYN: "BKN",
  NJN: "BKN",
  BKN: "BKN",


  // --------------------------------------------------------
  // CHARLOTTE
  // --------------------------------------------------------
  //
  // Historical Charlotte Hornets history ultimately belongs
  // with today's Charlotte franchise.
  //
  // New Orleans is intentionally NOT mapped here.
  //
  // --------------------------------------------------------

  CHH: "CHA",
  CHA: "CHA",


  // --------------------------------------------------------
  // WARRIORS
  // --------------------------------------------------------

  PHW: "GSW",
  SFW: "GSW",
  GSW: "GSW",


  // --------------------------------------------------------
  // PISTONS
  // --------------------------------------------------------

  FTW: "DET",
  DET: "DET",


  // --------------------------------------------------------
  // ROCKETS
  // --------------------------------------------------------

  SDR: "HOU",
  HOU: "HOU",


  // --------------------------------------------------------
  // CLIPPERS
  // --------------------------------------------------------

  BUF: "LAC",
  SDC: "LAC",
  LAC: "LAC",


  // --------------------------------------------------------
  // LAKERS
  // --------------------------------------------------------

  MNL: "LAL",
  LAL: "LAL",


  // --------------------------------------------------------
  // GRIZZLIES
  // --------------------------------------------------------

  VAN: "MEM",
  MEM: "MEM",


  // --------------------------------------------------------
  // PELICANS
  // --------------------------------------------------------
  //
  // New Orleans franchise beginning in 2002.
  //
  // NOK was the temporary Oklahoma City designation after
  // Hurricane Katrina.
  //
  // --------------------------------------------------------

  NOH: "NOP",
  NOK: "NOP",
  NOP: "NOP",


  // --------------------------------------------------------
  // THUNDER
  // --------------------------------------------------------

  SEA: "OKC",
  OKC: "OKC",


  // --------------------------------------------------------
  // 76ERS
  // --------------------------------------------------------

  SYR: "PHI",
  PHI: "PHI",


  // --------------------------------------------------------
  // KINGS
  // --------------------------------------------------------

  ROC: "SAC",
  CIN: "SAC",
  KCO: "SAC",
  KCK: "SAC",
  SAC: "SAC",


  // --------------------------------------------------------
  // JAZZ
  // --------------------------------------------------------

  NOJ: "UTA",
  UTA: "UTA",


  // --------------------------------------------------------
  // WIZARDS
  // --------------------------------------------------------

  CHP: "WAS",
  BAL: "WAS",
  CAP: "WAS",
  WSB: "WAS",
  WAS: "WAS",
};


// ==========================================================
// CURRENT DISPLAY NAMES
// ==========================================================

const FRANCHISE_NAMES:
  Record<string, string> = {
  ATL:
    "Hawks",

  BKN:
    "Nets",

  CHA:
    "Hornets",

  GSW:
    "Warriors",

  DET:
    "Pistons",

  HOU:
    "Rockets",

  LAC:
    "Clippers",

  LAL:
    "Lakers",

  MEM:
    "Grizzlies",

  NOP:
    "Pelicans",

  OKC:
    "Thunder",

  PHI:
    "76ers",

  SAC:
    "Kings",

  UTA:
    "Jazz",

  WAS:
    "Wizards",
};


// ==========================================================
// ABBREVIATION ORDER
// ==========================================================
//
// Used only for combined display labels.
//
// ==========================================================

const LINEAGE_ORDER:
  Record<string, string[]> = {
  ATL: [
    "TRI",
    "MLH",
    "STL",
    "ATL",
  ],

  BKN: [
    "NJA",
    "NYA",
    "NYN",
    "NJN",
    "BKN",
  ],

  CHA: [
    "CHH",
    "CHA",
  ],

  GSW: [
    "PHW",
    "SFW",
    "GSW",
  ],

  DET: [
    "FTW",
    "DET",
  ],

  HOU: [
    "SDR",
    "HOU",
  ],

  LAC: [
    "BUF",
    "SDC",
    "LAC",
  ],

  LAL: [
    "MNL",
    "LAL",
  ],

  MEM: [
    "VAN",
    "MEM",
  ],

  NOP: [
    "NOH",
    "NOK",
    "NOP",
  ],

  OKC: [
    "SEA",
    "OKC",
  ],

  PHI: [
    "SYR",
    "PHI",
  ],

  SAC: [
    "ROC",
    "CIN",
    "KCO",
    "KCK",
    "SAC",
  ],

  UTA: [
    "NOJ",
    "UTA",
  ],

  WAS: [
    "CHP",
    "BAL",
    "CAP",
    "WSB",
    "WAS",
  ],
};


// ==========================================================
// NORMALIZE ABBREVIATION
// ==========================================================

function normalizeAbbrev(
  value: string
): string {
  return value
    .trim()
    .toUpperCase();
}


// ==========================================================
// FRANCHISE ID
// ==========================================================

export function getFranchiseId(
  player:
    Pick<
      PlayerEra,
      "team_abbrev"
    >
): string {
  const abbreviation =
    normalizeAbbrev(
      player.team_abbrev
    );

  return (
    FRANCHISE_LINEAGE[
      abbreviation
    ] ??
    abbreviation
  );
}


// ==========================================================
// ERA KEY
// ==========================================================
//
// This is the authoritative draft-era identity.
//
// Examples:
//
//   MEM:2000s
//   OKC:2000s
//   BKN:2010s
//
// ==========================================================

export function getFranchiseEraKey(
  player:
    Pick<
      PlayerEra,
      "team_abbrev" |
      "decade"
    >
): string {
  return (
    `${getFranchiseId(player)}:${player.decade}`
  );
}


// ==========================================================
// UNIQUE HISTORICAL ABBREVIATIONS
// ==========================================================

function getHistoricalAbbreviations(
  franchiseId: string,
  players:
    Pick<
      PlayerEra,
      "team_abbrev"
    >[]
): string[] {
  const found =
    new Set(
      players.map(
        (
          player
        ) =>
          normalizeAbbrev(
            player.team_abbrev
          )
      )
    );

  const preferredOrder =
    LINEAGE_ORDER[
      franchiseId
    ] ?? [];

  const ordered =
    preferredOrder.filter(
      (
        abbreviation
      ) =>
        found.has(
          abbreviation
        )
    );

  const extras =
    [...found]
      .filter(
        (
          abbreviation
        ) =>
          !ordered.includes(
            abbreviation
          )
      )
      .sort();

  return [
    ...ordered,
    ...extras,
  ];
}


// ==========================================================
// DISPLAY ABBREVIATION
// ==========================================================
//
// If a decade spans a relocation:
//
//   VAN / MEM
//
// If it contains only one:
//
//   VAN
//
// ==========================================================

export function getFranchiseDisplayAbbrev(
  franchiseId: string,
  players:
    Pick<
      PlayerEra,
      "team_abbrev"
    >[]
): string {
  const abbreviations =
    getHistoricalAbbreviations(
      franchiseId,
      players
    );

  if (
    abbreviations.length === 0
  ) {
    return franchiseId;
  }

  return abbreviations.join(
    " / "
  );
}


// ==========================================================
// DISPLAY NAME
// ==========================================================
//
// If multiple historical abbreviations occur in the decade:
//
//   Vancouver / Memphis Grizzlies
//
// Otherwise preserve the actual historical team name.
//
// ==========================================================

export function getFranchiseDisplayName(
  franchiseId: string,
  players:
    Pick<
      PlayerEra,
      "team_abbrev" |
      "team_name"
    >[]
): string {
  const abbreviations =
    getHistoricalAbbreviations(
      franchiseId,
      players
    );

  if (
    abbreviations.length <= 1
  ) {
    return (
      players[0]
        ?.team_name ??
      FRANCHISE_NAMES[
        franchiseId
      ] ??
      franchiseId
    );
  }

  // --------------------------------------------------------
  // SPECIAL HUMAN-FRIENDLY NAMES
  // --------------------------------------------------------

  if (
    franchiseId === "MEM" &&
    abbreviations.includes(
      "VAN"
    ) &&
    abbreviations.includes(
      "MEM"
    )
  ) {
    return (
      "Vancouver / Memphis Grizzlies"
    );
  }

  if (
    franchiseId === "OKC" &&
    abbreviations.includes(
      "SEA"
    ) &&
    abbreviations.includes(
      "OKC"
    )
  ) {
    return (
      "Seattle / Oklahoma City"
    );
  }

  if (
    franchiseId === "BKN" &&
    abbreviations.includes(
      "NJN"
    ) &&
    abbreviations.includes(
      "BKN"
    )
  ) {
    return (
      "New Jersey / Brooklyn Nets"
    );
  }

  if (
    franchiseId === "LAC" &&
    abbreviations.includes(
      "SDC"
    ) &&
    abbreviations.includes(
      "LAC"
    )
  ) {
    return (
      "San Diego / Los Angeles Clippers"
    );
  }

  // --------------------------------------------------------
  // GENERIC COMBINED NAME
  // --------------------------------------------------------

  const nickname =
    FRANCHISE_NAMES[
      franchiseId
    ];

  if (
    nickname
  ) {
    return (
      `${abbreviations.join(
        " / "
      )} ${nickname}`
    );
  }

  return (
    abbreviations.join(
      " / "
    )
  );
}


// ==========================================================
// ELIGIBILITY
// ==========================================================

function eligibleForMode(
  player: PlayerEra,
  difficulty: Difficulty
): boolean {
  if (
    difficulty ===
    "CHAOS"
  ) {
    return true;
  }

  if (
    difficulty ===
    "HARD"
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
// GET FRANCHISE ERAS
// ==========================================================

export async function getFranchiseEras(
  difficulty: Difficulty
): Promise<
  FranchiseEra[]
> {
  const players =
    await getPlayerEras();

  const grouped =
    new Map<
      string,
      PlayerEra[]
    >();

  for (
    const player
    of players
  ) {
    if (
      !eligibleForMode(
        player,
        difficulty
      )
    ) {
      continue;
    }

    const key =
      getFranchiseEraKey(
        player
      );

    const existing =
      grouped.get(
        key
      ) ?? [];

    existing.push(
      player
    );

    grouped.set(
      key,
      existing
    );
  }

  const eras:
    FranchiseEra[] = [];

  for (
    const [
      eraKey,
      eraPlayers,
    ]
    of grouped
  ) {
    const representative =
      eraPlayers[0];

    if (
      !representative
    ) {
      continue;
    }

    const franchiseId =
      getFranchiseId(
        representative
      );

    eras.push({
      franchise_id:
        franchiseId,

      era_key:
        eraKey,

      team_abbrev:
        getFranchiseDisplayAbbrev(
          franchiseId,
          eraPlayers
        ),

      team_name:
        getFranchiseDisplayName(
          franchiseId,
          eraPlayers
        ),

      decade:
        representative.decade,

      eligible_players:
        eraPlayers.length,
    });
  }

  return eras.sort(
    (
      a,
      b
    ) => {
      if (
        a.decade !==
        b.decade
      ) {
        return (
          a.decade.localeCompare(
            b.decade
          )
        );
      }

      return (
        a.team_name.localeCompare(
          b.team_name
        )
      );
    }
  );
}