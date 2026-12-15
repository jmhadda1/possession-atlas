import type {
  Metadata,
} from "next";

import {
  BarChart3,
  Target,
  Trophy,
} from "lucide-react";

import GuessTheLineGame from "@/components/games/guess-the-line/GuessTheLineGame";

import type {
  GuessTheLineGameData,
} from "@/components/games/guess-the-line/GuessTheLineGame";

import {
  getDashboardData,
} from "@/lib/dashboard-server";


export const metadata:
  Metadata = {
  title:
    "Guess the Line",

  description:
    "Guess the NBA sportsbook spread and total before the market is revealed.",
};


export const dynamic =
  "force-dynamic";


// ==========================================================
// HELPERS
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


// ==========================================================
// ABBREVIATIONS
// ==========================================================

const TEAM_ABBREVIATIONS:
Record<string, string> = {
  "Atlanta Hawks": "ATL",
  "Boston Celtics": "BOS",
  "Brooklyn Nets": "BKN",
  "Charlotte Hornets": "CHA",
  "Chicago Bulls": "CHI",
  "Cleveland Cavaliers": "CLE",
  "Dallas Mavericks": "DAL",
  "Denver Nuggets": "DEN",
  "Detroit Pistons": "DET",
  "Golden State Warriors": "GSW",
  "Houston Rockets": "HOU",
  "Indiana Pacers": "IND",
  "LA Clippers": "LAC",
  "Los Angeles Clippers": "LAC",
  "Los Angeles Lakers": "LAL",
  "Memphis Grizzlies": "MEM",
  "Miami Heat": "MIA",
  "Milwaukee Bucks": "MIL",
  "Minnesota Timberwolves": "MIN",
  "New Orleans Pelicans": "NOP",
  "New York Knicks": "NYK",
  "Oklahoma City Thunder": "OKC",
  "Orlando Magic": "ORL",
  "Philadelphia 76ers": "PHI",
  "Phoenix Suns": "PHX",
  "Portland Trail Blazers": "POR",
  "Sacramento Kings": "SAC",
  "San Antonio Spurs": "SAS",
  "Toronto Raptors": "TOR",
  "Utah Jazz": "UTA",
  "Washington Wizards": "WAS",
};


function teamAbbreviation(
  team: string
): string {
  return (
    TEAM_ABBREVIATIONS[
      team
    ] ??
    team
      .split(" ")
      .map(
        word =>
          word[0]
      )
      .join("")
      .slice(0, 3)
      .toUpperCase()
  );
}


// ==========================================================
// DATA
// ==========================================================

async function getGames():
Promise<GuessTheLineGameData[]> {
  try {
    const payload =
      await getDashboardData();


    const rawGames =
      Array.isArray(
        payload?.games
      )
        ? payload.games
        : [];


    const games:
      GuessTheLineGameData[] =
      [];


    for (
      const raw
      of rawGames
    ) {
      // ====================================================
      // AUTHORITATIVE SNAPSHOT
      // ====================================================
      //
      // The shared dashboard loader already exposes the
      // cleaned daily slate and authoritative `latest`
      // snapshot.
      //
      // PRETIP automatically replaces the earlier snapshot
      // when available.
      //
      // ====================================================

      const latest =
        raw?.latest;


      if (
        !latest
      ) {
        continue;
      }


      const market =
        latest?.market;


      const model =
        latest?.model;


      if (
        !market ||
        !model
      ) {
        continue;
      }


      // ====================================================
      // MARKET
      // ====================================================
      //
      // Canonical dashboard fields:
      //
      // latest.market.home_spread
      // latest.market.market_total
      //
      // ====================================================

      const marketHomeSpread =
        numberOrNull(
          market.home_spread
        );


      const marketTotal =
        numberOrNull(
          market.market_total
        );


      if (
        marketHomeSpread ===
          null ||
        marketTotal ===
          null
      ) {
        continue;
      }


      // ====================================================
      // MODEL
      // ====================================================

      const modelHomeMargin =
        numberOrNull(
          model.home_margin
        );


      const modelTotal =
        numberOrNull(
          model.total
        );


      // ====================================================
      // TEAMS
      // ====================================================

      const awayTeam =
        stringValue(
          raw?.away_team
        );


      const homeTeam =
        stringValue(
          raw?.home_team
        );


      if (
        !awayTeam ||
        !homeTeam
      ) {
        continue;
      }


      // ====================================================
      // ADD ROUND
      // ====================================================

      games.push({
        id:
          stringValue(
            raw?.game_id
          ) ||
          `${awayTeam}-${homeTeam}`,

        awayTeam,

        homeTeam,

        awayAbbrev:
          teamAbbreviation(
            awayTeam
          ),

        homeAbbrev:
          teamAbbreviation(
            homeTeam
          ),

        marketHomeSpread,

        marketTotal,

        modelHomeMargin,

        modelTotal,

        snapshot:
          stringValue(
            raw?.latest_snapshot_type ??
            latest?.type
          ) ||
          null,
      });
    }


    return games;
  } catch (
    error
  ) {
    console.error(
      "Guess the Line failed to load games:",
      error
    );

    return [];
  }
}


// ==========================================================
// PAGE
// ==========================================================

export default async function GuessTheLinePage() {
  const games =
    await getGames();


  return (
    <>
      {/* HERO */}

      <section className="border-b border-white/10">
        <div className="mx-auto max-w-6xl px-5 py-14 sm:px-6 sm:py-16">
          <div className="flex items-center gap-2 text-sm font-bold text-blue-400">
            <Target
              size={17}
            />

            GUESS THE LINE
          </div>


          <div className="mt-5 grid gap-8 lg:grid-cols-[1.35fr_.65fr] lg:items-end">
            <div>
              <h1 className="max-w-4xl text-4xl font-semibold tracking-[-0.045em] sm:text-5xl lg:text-6xl">
                Think you know{" "}

                <span className="text-zinc-600">
                  the market?
                </span>
              </h1>


              <p className="mt-5 max-w-2xl text-base leading-8 text-zinc-400 sm:text-lg">
                Guess the sportsbook
                spread and total before
                the market is revealed,
                then compare your
                instincts with Vegas
                and our independent
                model projection.
              </p>
            </div>


            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl border border-blue-500/20 bg-blue-500/[0.05] p-4">
                <Target
                  size={17}
                  className="text-blue-400"
                />

                <div className="mt-4 text-xl font-semibold">
                  {
                    games.length
                  }
                </div>

                <div className="mt-1 text-xs leading-5 text-zinc-600">
                  Market rounds
                  available
                </div>
              </div>


              <div className="rounded-2xl border border-orange-500/20 bg-orange-500/[0.05] p-4">
                <Trophy
                  size={17}
                  className="text-orange-400"
                />

                <div className="mt-4 text-xl font-semibold">
                  200
                </div>

                <div className="mt-1 text-xs leading-5 text-zinc-600">
                  Points possible
                  per matchup
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>


      {/* GAME */}

      <section className="px-5 py-10 sm:px-6 sm:py-12">
        <GuessTheLineGame
          games={
            games
          }
        />
      </section>


      {/* FOOTER */}

      <section className="border-t border-white/10">
        <div className="mx-auto flex max-w-6xl gap-3 px-5 py-8 text-xs leading-6 text-zinc-700 sm:px-6">
          <BarChart3
            size={16}
            className="mt-1 shrink-0 text-zinc-600"
          />

          <p>
            Sportsbook markets remain
            hidden until both guesses
            are locked. Model
            projections are revealed
            afterward and are generated
            independently from the
            user&apos;s guesses.
          </p>
        </div>
      </section>
    </>
  );
}