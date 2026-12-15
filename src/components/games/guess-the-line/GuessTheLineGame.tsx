"use client";

import {
  BarChart3,
  Check,
  ChevronRight,
  CircleHelp,
  RotateCcw,
  Target,
  Trophy,
} from "lucide-react";

import {
  useState,
} from "react";


// ==========================================================
// TYPES
// ==========================================================

export interface GuessTheLineGameData {
  id: string;

  awayTeam: string;
  homeTeam: string;

  awayAbbrev: string;
  homeAbbrev: string;

  marketHomeSpread: number;
  marketTotal: number;

  modelHomeMargin: number | null;
  modelTotal: number | null;

  snapshot: string | null;
}


interface Props {
  games: GuessTheLineGameData[];
}


interface RoundScore {
  spreadDifference: number;
  totalDifference: number;

  spreadPoints: number;
  totalPoints: number;
}


// ==========================================================
// HELPERS
// ==========================================================

function formatLine(
  value: number
): string {
  if (value === 0) {
    return "PK";
  }

  if (value > 0) {
    return `+${value.toFixed(1)}`;
  }

  return value.toFixed(1);
}


function formatNumber(
  value: number | null
): string {
  if (value === null) {
    return "—";
  }

  return value.toFixed(1);
}


// ==========================================================
// MODEL SPREAD
// ==========================================================
//
// modelHomeMargin:
//
// +14.4 = home team projected to win by 14.4
// -5.2  = away team projected to win by 5.2
//
// Sportsbook notation:
//
// +14.4 home margin -> HOME -14.4
// -5.2 home margin  -> HOME +5.2
//
// ==========================================================

function formatModelSpread(
  homeAbbrev: string,
  homeMargin: number | null
): string {
  if (homeMargin === null) {
    return "—";
  }

  if (homeMargin === 0) {
    return `${homeAbbrev} PK`;
  }

  const sportsbookSpread =
    -homeMargin;

  return `${homeAbbrev} ${formatLine(
    sportsbookSpread
  )}`;
}


// ==========================================================
// SCORING
// ==========================================================

function scoreGuess(
  difference: number
): number {
  if (difference === 0) {
    return 100;
  }

  if (difference <= 0.5) {
    return 95;
  }

  if (difference <= 1) {
    return 90;
  }

  if (difference <= 2) {
    return 80;
  }

  if (difference <= 3) {
    return 65;
  }

  if (difference <= 5) {
    return 45;
  }

  if (difference <= 7) {
    return 25;
  }

  return 10;
}


function performanceGrade(
  percentage: number
) {
  if (percentage >= 90) {
    return {
      title: "Market Maker",

      message:
        "You were basically pricing the games yourself.",
    };
  }

  if (percentage >= 80) {
    return {
      title: "Sharp",

      message:
        "You have an excellent feel for the NBA market.",
    };
  }

  if (percentage >= 65) {
    return {
      title: "Market Reader",

      message:
        "Strong instincts. You were consistently in the neighborhood.",
    };
  }

  if (percentage >= 50) {
    return {
      title: "Getting the Number",

      message:
        "Solid start. A few games moved farther than expected.",
    };
  }

  return {
    title:
      "Back to the Sportsbook",

    message:
      "Vegas got you this time. Run it back.",
  };
}


// ==========================================================
// CLIENT-SAFE SHUFFLE
// ==========================================================
//
// IMPORTANT:
//
// We do NOT shuffle during the initial render.
//
// Doing Math.random() while React is hydrating causes
// the server and browser to potentially render different
// first matchups.
//
// Initial game:
//   API order
//
// Play Again:
//   shuffle happens only after a user click in the browser.
//
// ==========================================================

function shuffleGames(
  values: GuessTheLineGameData[]
): GuessTheLineGameData[] {
  const result =
    [...values];

  for (
    let i =
      result.length - 1;
    i > 0;
    i--
  ) {
    const j =
      Math.floor(
        Math.random() *
          (i + 1)
      );

    [
      result[i],
      result[j],
    ] = [
      result[j],
      result[i],
    ];
  }

  return result;
}


// ==========================================================
// COMPONENT
// ==========================================================

export default function GuessTheLineGame({
  games,
}: Props) {
  // IMPORTANT:
  // Initial state is deterministic.
  //
  // Server and browser both receive the same API order.

  const [
    gameOrder,
    setGameOrder,
  ] =
    useState<
      GuessTheLineGameData[]
    >(() => [...games]);


  const [
    round,
    setRound,
  ] =
    useState(0);


  const [
    spreadGuess,
    setSpreadGuess,
  ] =
    useState("");


  const [
    totalGuess,
    setTotalGuess,
  ] =
    useState("");


  const [
    revealed,
    setRevealed,
  ] =
    useState(false);


  const [
    scores,
    setScores,
  ] =
    useState<
      RoundScore[]
    >([]);


  // ========================================================
  // EMPTY
  // ========================================================

  if (
    gameOrder.length ===
    0
  ) {
    return (
      <div className="mx-auto max-w-3xl rounded-3xl border border-white/10 bg-[#0d1117] p-10 text-center">
        <CircleHelp
          size={30}
          className="mx-auto text-zinc-600"
        />

        <h2 className="mt-5 text-xl font-semibold">
          No market rounds available
        </h2>

        <p className="mt-2 text-sm leading-6 text-zinc-500">
          The current slate does
          not contain enough
          sportsbook spread and
          total data to play.
        </p>
      </div>
    );
  }


  // ========================================================
  // RESULTS
  // ========================================================

  const finished =
    round >=
    gameOrder.length;


  if (finished) {
    const totalPossible =
      gameOrder.length *
      200;


    const earned =
      scores.reduce(
        (
          sum,
          result
        ) =>
          sum +
          result.spreadPoints +
          result.totalPoints,
        0
      );


    const percentage =
      totalPossible > 0
        ? Math.round(
            (
              earned /
              totalPossible
            ) *
              100
          )
        : 0;


    const grade =
      performanceGrade(
        percentage
      );


    const averageSpreadError =
      scores.length > 0
        ? scores.reduce(
            (
              sum,
              result
            ) =>
              sum +
              result.spreadDifference,
            0
          ) /
          scores.length
        : 0;


    const averageTotalError =
      scores.length > 0
        ? scores.reduce(
            (
              sum,
              result
            ) =>
              sum +
              result.totalDifference,
            0
          ) /
          scores.length
        : 0;


    return (
      <div className="mx-auto max-w-3xl">
        <div className="overflow-hidden rounded-3xl border border-blue-500/20 bg-[#0d1117]">
          <div className="bg-gradient-to-br from-blue-500/[0.12] via-transparent to-violet-500/[0.09] px-6 py-12 text-center sm:px-10">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-500/10 text-blue-400">
              <Trophy
                size={27}
              />
            </div>


            <div className="mt-6 text-xs font-bold tracking-[0.18em] text-blue-400">
              MARKET IQ SCORE
            </div>


            <div className="mt-3 text-6xl font-semibold tracking-tight">
              {percentage}

              <span className="text-2xl text-zinc-600">
                %
              </span>
            </div>


            <h2 className="mt-7 text-2xl font-semibold">
              {grade.title}
            </h2>


            <p className="mt-2 text-zinc-400">
              {grade.message}
            </p>


            <div className="mx-auto mt-8 grid max-w-lg grid-cols-2 gap-3">
              <div className="rounded-2xl border border-orange-500/20 bg-orange-500/[0.06] p-4">
                <div className="text-[10px] font-bold tracking-[0.12em] text-orange-400">
                  AVG SPREAD ERROR
                </div>

                <div className="mt-2 text-2xl font-semibold">
                  {averageSpreadError.toFixed(
                    1
                  )}

                  <span className="ml-1 text-sm text-zinc-600">
                    pts
                  </span>
                </div>
              </div>


              <div className="rounded-2xl border border-violet-500/20 bg-violet-500/[0.06] p-4">
                <div className="text-[10px] font-bold tracking-[0.12em] text-violet-400">
                  AVG TOTAL ERROR
                </div>

                <div className="mt-2 text-2xl font-semibold">
                  {averageTotalError.toFixed(
                    1
                  )}

                  <span className="ml-1 text-sm text-zinc-600">
                    pts
                  </span>
                </div>
              </div>
            </div>


            <button
              type="button"
              onClick={() => {
                setGameOrder(
                  shuffleGames(
                    games
                  )
                );

                setRound(0);

                setSpreadGuess(
                  ""
                );

                setTotalGuess(
                  ""
                );

                setRevealed(
                  false
                );

                setScores(
                  []
                );
              }}
              className="mt-8 inline-flex items-center justify-center gap-2 rounded-xl bg-blue-500 px-5 py-3 text-sm font-bold text-white transition hover:bg-blue-400"
            >
              <RotateCcw
                size={16}
              />

              Play Again
            </button>
          </div>
        </div>
      </div>
    );
  }


  // ========================================================
  // CURRENT ROUND
  // ========================================================

  const game =
    gameOrder[
      round
    ];


  const numericSpread =
    Number(
      spreadGuess
    );


  const numericTotal =
    Number(
      totalGuess
    );


  const validSpread =
    spreadGuess !== "" &&
    Number.isFinite(
      numericSpread
    );


  const validTotal =
    totalGuess !== "" &&
    Number.isFinite(
      numericTotal
    );


  const canReveal =
    validSpread &&
    validTotal;


  const spreadDifference =
    validSpread
      ? Math.abs(
          numericSpread -
          game.marketHomeSpread
        )
      : null;


  const totalDifference =
    validTotal
      ? Math.abs(
          numericTotal -
          game.marketTotal
        )
      : null;


  // ========================================================
  // ACTIONS
  // ========================================================

  function reveal() {
    if (
      !canReveal ||
      spreadDifference ===
        null ||
      totalDifference ===
        null
    ) {
      return;
    }


    setScores(
      previous => [
        ...previous,

        {
          spreadDifference,

          totalDifference,

          spreadPoints:
            scoreGuess(
              spreadDifference
            ),

          totalPoints:
            scoreGuess(
              totalDifference
            ),
        },
      ]
    );


    setRevealed(
      true
    );
  }


  function next() {
    setRound(
      value =>
        value + 1
    );

    setSpreadGuess(
      ""
    );

    setTotalGuess(
      ""
    );

    setRevealed(
      false
    );
  }


  // ========================================================
  // UI
  // ========================================================

  return (
    <div className="mx-auto max-w-4xl">
      {/* REMOVE NUMBER INPUT SPINNERS */}

      <style>
        {`
          .market-number-input::-webkit-inner-spin-button,
          .market-number-input::-webkit-outer-spin-button {
            -webkit-appearance: none;
            margin: 0;
          }

          .market-number-input {
            -moz-appearance: textfield;
            appearance: textfield;
          }
        `}
      </style>


      {/* ROUND INFO */}

      <div className="mb-5 flex items-end justify-between gap-4">
        <div>
          <div className="text-xs font-bold tracking-[0.16em] text-zinc-600">
            ROUND{" "}
            {round + 1} OF{" "}
            {
              gameOrder.length
            }
          </div>

          <div className="mt-1 text-sm text-zinc-500">
            Guess the market before
            the reveal.
          </div>
        </div>


        <div className="rounded-full border border-blue-500/20 bg-blue-500/[0.06] px-3 py-1.5 text-[10px] font-bold tracking-[0.12em] text-blue-300">
          MARKET IQ
        </div>
      </div>


      {/* PROGRESS */}

      <div className="mb-6 h-1.5 overflow-hidden rounded-full bg-white/[0.05]">
        <div
          className="h-full rounded-full bg-gradient-to-r from-blue-500 via-violet-500 to-orange-500 transition-all duration-500"
          style={{
            width:
              `${
                (
                  round /
                  gameOrder.length
                ) *
                100
              }%`,
          }}
        />
      </div>


      {/* GAME CARD */}

      <div className="overflow-hidden rounded-3xl border border-white/10 bg-[#0d1117]">
        {/* MATCHUP */}

        <div className="border-b border-white/10 bg-gradient-to-br from-blue-500/[0.10] via-transparent to-violet-500/[0.05] p-6 sm:p-8">
          <div className="text-xs font-bold tracking-[0.16em] text-blue-400">
            NBA MARKET ROUND
          </div>


          <div className="mt-7 grid grid-cols-[1fr_auto_1fr] items-center gap-5">
            {/* AWAY */}

            <div>
              <div className="text-[10px] font-bold tracking-[0.14em] text-zinc-600">
                AWAY
              </div>

              <div className="mt-2 text-2xl font-semibold">
                {
                  game.awayTeam
                }
              </div>

              <div className="mt-1 text-sm font-semibold text-blue-400">
                {
                  game.awayAbbrev
                }
              </div>
            </div>


            <div className="text-xl text-zinc-700">
              @
            </div>


            {/* HOME */}

            <div className="text-right">
              <div className="text-[10px] font-bold tracking-[0.14em] text-zinc-600">
                HOME
              </div>

              <div className="mt-2 text-2xl font-semibold">
                {
                  game.homeTeam
                }
              </div>

              <div className="mt-1 text-sm font-semibold text-orange-400">
                {
                  game.homeAbbrev
                }
              </div>
            </div>
          </div>
        </div>


        {!revealed ? (
          // ==================================================
          // GUESS
          // ==================================================

          <div className="p-5 sm:p-7">
            {/* SPREAD */}

            <div className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-5">
              <div className="text-xs font-bold tracking-[0.14em] text-orange-400">
                1 · HOME SPREAD
              </div>


              <label
                htmlFor="spread"
                className="mt-3 block text-sm leading-6 text-zinc-400"
              >
                What do you think
                Vegas made{" "}

                <span className="font-semibold text-white">
                  {
                    game.homeTeam
                  }
                </span>

                &apos;s spread?
              </label>


              <input
                id="spread"
                type="number"
                step="0.5"
                value={
                  spreadGuess
                }
                onChange={
                  event =>
                    setSpreadGuess(
                      event.target
                        .value
                    )
                }
                placeholder="-4.5"
                className="market-number-input mt-4 w-full rounded-xl border border-orange-500/15 bg-orange-500/[0.04] px-4 py-4 text-xl font-semibold outline-none transition placeholder:text-zinc-700 focus:border-orange-500/50"
              />


              <div className="mt-2 text-xs text-zinc-700">
                Negative = home
                favorite · Positive =
                home underdog
              </div>
            </div>


            {/* TOTAL */}

            <div className="mt-4 rounded-2xl border border-white/[0.07] bg-white/[0.02] p-5">
              <div className="text-xs font-bold tracking-[0.14em] text-violet-400">
                2 · GAME TOTAL
              </div>


              <label
                htmlFor="total"
                className="mt-3 block text-sm leading-6 text-zinc-400"
              >
                What do you think
                Vegas set as the
                combined game total?
              </label>


              <input
                id="total"
                type="number"
                step="0.5"
                value={
                  totalGuess
                }
                onChange={
                  event =>
                    setTotalGuess(
                      event.target
                        .value
                    )
                }
                placeholder="226.5"
                className="market-number-input mt-4 w-full rounded-xl border border-violet-500/15 bg-violet-500/[0.04] px-4 py-4 text-xl font-semibold outline-none transition placeholder:text-zinc-700 focus:border-violet-500/50"
              />
            </div>


            {/* LOCK */}

            <button
              type="button"
              disabled={
                !canReveal
              }
              onClick={
                reveal
              }
              className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-white px-5 py-4 font-bold text-black transition hover:bg-zinc-200 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Target
                size={18}
              />

              Lock In Guesses
            </button>
          </div>
        ) : (
          // ==================================================
          // REVEAL
          // ==================================================

          <div className="p-5 sm:p-7">
            {/* MARKET */}

            <div className="overflow-hidden rounded-2xl border border-blue-500/20 bg-blue-500/[0.04]">
              <div className="border-b border-white/10 px-5 py-4">
                <div className="flex items-center gap-2 font-semibold text-blue-300">
                  <Check
                    size={18}
                  />

                  Market revealed
                </div>
              </div>


              {/* TABLE */}

              <div className="grid grid-cols-3 border-b border-white/10 text-center">
                <div className="p-4" />


                <div className="border-l border-white/10 p-4">
                  <div className="text-[9px] font-bold tracking-[0.14em] text-zinc-600">
                    YOUR GUESS
                  </div>
                </div>


                <div className="border-l border-white/10 p-4">
                  <div className="text-[9px] font-bold tracking-[0.14em] text-blue-400">
                    VEGAS
                  </div>
                </div>


                {/* SPREAD */}

                <div className="border-t border-white/10 p-4 text-left text-xs font-semibold text-zinc-500">
                  Home Spread
                </div>


                <div className="border-l border-t border-white/10 p-4 text-lg font-semibold">
                  {
                    game.homeAbbrev
                  }{" "}

                  {formatLine(
                    numericSpread
                  )}
                </div>


                <div className="border-l border-t border-white/10 p-4 text-lg font-semibold text-blue-200">
                  {
                    game.homeAbbrev
                  }{" "}

                  {formatLine(
                    game.marketHomeSpread
                  )}
                </div>


                {/* TOTAL */}

                <div className="border-t border-white/10 p-4 text-left text-xs font-semibold text-zinc-500">
                  Game Total
                </div>


                <div className="border-l border-t border-white/10 p-4 text-lg font-semibold">
                  {numericTotal.toFixed(
                    1
                  )}
                </div>


                <div className="border-l border-t border-white/10 p-4 text-lg font-semibold text-violet-200">
                  {game.marketTotal.toFixed(
                    1
                  )}
                </div>
              </div>


              {/* ERRORS */}

              <div className="grid gap-3 p-4 sm:grid-cols-2">
                <div className="rounded-xl border border-orange-500/15 bg-orange-500/[0.05] p-4">
                  <div className="text-[9px] font-bold tracking-[0.13em] text-orange-400">
                    {spreadDifference ===
                    0
                      ? "PERFECT LINE"
                      : "SPREAD ERROR"}
                  </div>

                  <div className="mt-1 text-2xl font-semibold">
                    {spreadDifference?.toFixed(
                      1
                    )}

                    <span className="ml-1 text-sm text-zinc-600">
                      pts
                    </span>
                  </div>
                </div>


                <div className="rounded-xl border border-violet-500/15 bg-violet-500/[0.05] p-4">
                  <div className="text-[9px] font-bold tracking-[0.13em] text-violet-400">
                    {totalDifference ===
                    0
                      ? "PERFECT TOTAL"
                      : "TOTAL ERROR"}
                  </div>

                  <div className="mt-1 text-2xl font-semibold">
                    {totalDifference?.toFixed(
                      1
                    )}

                    <span className="ml-1 text-sm text-zinc-600">
                      pts
                    </span>
                  </div>
                </div>
              </div>
            </div>


            {/* MODEL */}

            <div className="mt-4 rounded-2xl border border-orange-500/20 bg-gradient-to-r from-orange-500/[0.07] to-transparent p-5">
              <div className="flex items-center gap-2 text-xs font-bold tracking-[0.14em] text-orange-400">
                <BarChart3
                  size={15}
                />

                OUR MODEL
              </div>


              <p className="mt-2 text-xs leading-5 text-zinc-600">
                The model did not
                create the sportsbook
                line. This is its
                independent projection.
              </p>


              <div className="mt-4 grid grid-cols-2 gap-4">
                {/* MODEL SPREAD */}

                <div>
                  <div className="text-[9px] font-bold tracking-[0.12em] text-zinc-600">
                    MODEL SPREAD
                  </div>

                  <div className="mt-1 text-xl font-semibold">
                    {formatModelSpread(
                      game.homeAbbrev,
                      game.modelHomeMargin
                    )}
                  </div>
                </div>


                {/* MODEL TOTAL */}

                <div>
                  <div className="text-[9px] font-bold tracking-[0.12em] text-zinc-600">
                    MODEL TOTAL
                  </div>

                  <div className="mt-1 text-xl font-semibold">
                    {formatNumber(
                      game.modelTotal
                    )}
                  </div>
                </div>
              </div>
            </div>


            {/* NEXT */}

            <button
              type="button"
              onClick={
                next
              }
              className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-blue-500 px-5 py-4 font-bold text-white transition hover:bg-blue-400"
            >
              {round ===
              gameOrder.length -
                1
                ? "See Final Score"
                : "Next Matchup"}

              <ChevronRight
                size={18}
              />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}