"use client";

 

import {

  AlertCircle,

  ArrowRight,

  LoaderCircle,

  Search,

  ShieldCheck,

  Sparkles,

  Trophy,

} from "lucide-react";

 

import {

  useMemo,

  useState,

} from "react";

 

import DraftCard from "@/components/games/eighty-two-zero/DraftCard";

import Results from "@/components/games/eighty-two-zero/Results";

import Roster from "@/components/games/eighty-two-zero/Roster";

 

import type {

  DraftRound,

  LineupEvaluation,

  PublicPlayerChoice,

} from "@/lib/games/eighty-two-zero/types";

 

 

interface DrawResponse {

  success: boolean;

 

  difficulty:

    "STANDARD";

 

  draft:

    DraftRound & {

      available_players:

        number;

    };

 

  error?: string;

}

 

 

interface EvaluationResponse {

  success: boolean;

 

  evaluation:

    LineupEvaluation;

 

  error?: string;

}

 

 

type GameStage =

  | "INTRO"

  | "DRAFT"

  | "RESULTS";

 

 

const TOTAL_ROUNDS =

  5;

 

const FEATURED_COUNT =

  6;

 

 

function playerIdentityKey(

  player:

    PublicPlayerChoice

): string {

  const playerId =

    player.player_id

      .trim()

      .toLowerCase();

 

  const syntheticHistoricalId =

    playerId.startsWith(

      "legacy-"

    ) ||

    playerId.startsWith(

      "ht-"

    );

 

  if (

    !syntheticHistoricalId

  ) {

    return `id:${playerId}`;

  }

 

  const normalizedName =

    player.name

      .normalize("NFD")

      .replace(

        /[\u0300-\u036f]/g,

        ""

      )

      .toLowerCase()

      .replace(

        /[^a-z0-9]+/g,

        " "

      )

      .trim()

      .replace(

        /\s+/g,

        "-"

      );

 

  return `historical:${normalizedName}`;

}

 

 

// ==========================================================

// MAIN

// ==========================================================

 

export default function EightyTwoZeroGame() {

  const [

    stage,

    setStage,

  ] =

    useState<GameStage>(

      "INTRO"

    );

 

  const [

    round,

    setRound,

  ] =

    useState(1);

 

  const [

    draft,

    setDraft,

  ] =

    useState<

      DrawResponse["draft"] |

      null

    >(null);

 

  const [

    picks,

    setPicks,

  ] =

    useState<

      PublicPlayerChoice[]

    >([]);

 

  const [

    usedEraKeys,

    setUsedEraKeys,

  ] =

    useState<string[]>(

      []

    );

 

  const [

    search,

    setSearch,

  ] =

    useState("");

 

  const [

    loading,

    setLoading,

  ] =

    useState(false);

 

  const [

    error,

    setError,

  ] =

    useState<

      string | null

    >(null);

 

  const [

    evaluation,

    setEvaluation,

  ] =

    useState<

      LineupEvaluation |

      null

    >(null);

 

 

  // ========================================================

  // DRAFTED PEOPLE

  // ========================================================

 

  const draftedPeople =

    useMemo(

      () =>

        new Set(

          picks.map(

            (

              player

            ) =>

              playerIdentityKey(

                player

              )

          )

        ),

      [

        picks,

      ]

    );

 

 

  // ========================================================

  // SEARCH

  // ========================================================

 

  const visiblePlayers =

    useMemo(

      () => {

        if (

          !draft

        ) {

          return [];

        }

 

        const query =

          search

            .trim()

            .toLowerCase();

 

        if (

          !query

        ) {

          return (

            draft.choices

          );

        }

 

        return (

          draft

            .choices

            .filter(

              (

                player

              ) =>

                player.name

                  .toLowerCase()

                  .includes(

                    query

                  ) ||

                player.roles

                  .some(

                    (

                      role

                    ) =>

                      role

                        .replaceAll(

                          "_",

                          " "

                        )

                        .toLowerCase()

                        .includes(

                          query

                        )

                  )

            )

        );

      },

      [

        draft,

        search,

      ]

    );

 

 

  // ========================================================

  // LOAD ROUND

  // ========================================================

 

  async function loadRound(

    roundNumber: number,

    excluded:

      string[]

  ) {

    setLoading(

      true

    );

 

    setDraft(

      null

    );

 

    setError(

      null

    );

 

    setSearch("");

 

    try {

      const params =

        new URLSearchParams({

          difficulty:

            "STANDARD",

 

          round:

            String(

              roundNumber

            ),

        });

 

      if (

        excluded.length >

        0

      ) {

        params.set(

          "exclude",

          excluded.join(

            ","

          )

        );

      }

 

      const response =

        await fetch(

          `/api/games/82-0/draw?${params.toString()}`,

          {

            cache:

              "no-store",

          }

        );

 

      const data =

        (

          await response.json()

        ) as DrawResponse;

 

      if (

        !response.ok ||

        !data.success ||

        !data.draft

      ) {

        throw new Error(

          data.error ??

            "Unable to generate the next round."

        );

      }

 

      setDraft(

        data.draft

      );

    } catch (

      problem

    ) {

      setError(

        problem instanceof

          Error

          ? problem.message

          : "Unable to generate the next round."

      );

    } finally {

      setLoading(

        false

      );

    }

  }

 

 

  // ========================================================

  // START

  // ========================================================

 

  async function startGame() {

    setPicks(

      []

    );

 

    setUsedEraKeys(

      []

    );

 

    setEvaluation(

      null

    );

 

    setRound(

      1

    );

 

    setDraft(

      null

    );

 

    setSearch("");

 

    setError(

      null

    );

 

    setStage(

      "DRAFT"

    );

 

    await loadRound(

      1,

      []

    );

  }

 

 

  // ========================================================

  // SELECT

  // ========================================================

 

  async function selectPlayer(

    player:

      PublicPlayerChoice

  ) {

    if (

      loading ||

      !draft

    ) {

      return;

    }

 

    if (

      draftedPeople.has(

        playerIdentityKey(

          player

        )

      )

    ) {

      setError(

        `${player.name} is already on your roster. Choose a different player.`

      );

 

      return;

    }

 

    setError(

      null

    );

 

    const nextPicks = [

      ...picks,

      player,

    ];

 

    // The server already knows the authoritative franchise

    // lineage. Never reconstruct it in the browser.

    const currentEraKey =

      draft.era_key;

 

    const nextUsedEraKeys = [

      ...usedEraKeys,

      currentEraKey,

    ];

 

    setPicks(

      nextPicks

    );

 

    setUsedEraKeys(

      nextUsedEraKeys

    );

 

    if (

      nextPicks.length ===

      TOTAL_ROUNDS

    ) {

      await evaluate(

        nextPicks

      );

 

      return;

    }

 

    const nextRound =

      round + 1;

 

    setRound(

      nextRound

    );

 

    await loadRound(

      nextRound,

      nextUsedEraKeys

    );

  }

 

 

  // ========================================================

  // EVALUATE

  // ========================================================

 

  async function evaluate(

    finalPicks:

      PublicPlayerChoice[]

  ) {

    setLoading(

      true

    );

 

    setError(

      null

    );

 

    try {

      const response =

        await fetch(

          "/api/games/82-0/evaluate",

          {

            method:

              "POST",

 

            headers: {

              "Content-Type":

                "application/json",

            },

 

            body:

              JSON.stringify({

                player_era_ids:

                  finalPicks.map(

                    (

                      player

                    ) =>

                      player.id

                  ),

              }),

          }

        );

 

      const data =

        (

          await response.json()

        ) as EvaluationResponse;

 

      if (

        !response.ok ||

        !data.success ||

        !data.evaluation

      ) {

        throw new Error(

          data.error ??

            "Unable to evaluate this lineup."

        );

      }

 

      setEvaluation(

        data.evaluation

      );

 

      setStage(

        "RESULTS"

      );

    } catch (

      problem

    ) {

      setError(

        problem instanceof

          Error

          ? problem.message

          : "Unable to evaluate this lineup."

      );

    } finally {

      setLoading(

        false

      );

    }

  }

 

 

  // ========================================================

  // RESTART

  // ========================================================

 

  function restart() {

    setStage(

      "INTRO"

    );

 

    setRound(

      1

    );

 

    setDraft(

      null

    );

 

    setPicks(

      []

    );

 

    setUsedEraKeys(

      []

    );

 

    setSearch("");

 

    setLoading(

      false

    );

 

    setError(

      null

    );

 

    setEvaluation(

      null

    );

  }

 

 

  // ========================================================

  // RESULTS

  // ========================================================

 

  if (

    stage ===

      "RESULTS" &&

    evaluation

  ) {

    return (

      <Results

        evaluation={

          evaluation

        }

        onRestart={

          restart

        }

      />

    );

  }

 

 

  // ========================================================

  // INTRO

  // ========================================================

 

  if (

    stage ===

    "INTRO"

  ) {

    return (

      <div className="mx-auto max-w-5xl">

        <div className="overflow-hidden rounded-3xl border border-white/10 bg-[#0d1117]">

          <div className="relative px-6 py-12 sm:px-10 sm:py-16">

            <div className="absolute -top-32 left-1/2 h-80 w-80 -translate-x-1/2 rounded-full bg-orange-500/[0.07] blur-3xl" />

 

            <div className="relative mx-auto max-w-3xl text-center">

              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-orange-500/10 text-orange-400">

                <Trophy

                  size={

                    27

                  }

                />

              </div>

 

              <div className="mt-7 text-xs font-bold uppercase tracking-[0.2em] text-orange-400">

                82–0 Challenge

              </div>

 

              <h2 className="mt-4 text-4xl font-semibold tracking-[-0.045em] sm:text-5xl">

                Five draws.

                <br />

 

                <span className="text-zinc-600">

                  Build the perfect five.

                </span>

              </h2>

 

              <p className="mx-auto mt-6 max-w-2xl text-base leading-8 text-zinc-400">

                Each round gives

                you a random NBA

                franchise and

                decade. Choose any

                meaningful player

                who represented

                that franchise

                during the era.

              </p>

            </div>

 

            <div className="relative mx-auto mt-10 grid max-w-3xl gap-3 sm:grid-cols-3">

              <div className="rounded-2xl border border-white/10 bg-black/10 p-5">

                <div className="text-xs font-bold text-orange-400">

                  01

                </div>

 

                <div className="mt-3 font-semibold">

                  Get your draw

                </div>

 

                <div className="mt-1 text-sm leading-6 text-zinc-600">

                  Random franchise

                  + decade.

                </div>

              </div>

 

              <div className="rounded-2xl border border-white/10 bg-black/10 p-5">

                <div className="text-xs font-bold text-orange-400">

                  02

                </div>

 

                <div className="mt-3 font-semibold">

                  Draft one

                </div>

 

                <div className="mt-1 text-sm leading-6 text-zinc-600">

                  Full meaningful

                  era roster.

                </div>

              </div>

 

              <div className="rounded-2xl border border-white/10 bg-black/10 p-5">

                <div className="text-xs font-bold text-orange-400">

                  03

                </div>

 

                <div className="mt-3 font-semibold">

                  Face the model

                </div>

 

                <div className="mt-1 text-sm leading-6 text-zinc-600">

                  See if your five

                  can go 82–0.

                </div>

              </div>

            </div>

 

            <div className="relative mx-auto mt-8 max-w-3xl rounded-2xl border border-white/10 bg-white/[0.025] p-5">

              <div className="flex gap-3">

                <ShieldCheck

                  size={

                    18

                  }

                  className="mt-0.5 shrink-0 text-emerald-400"

                />

 

                <div>

                  <div className="text-sm font-semibold">

                    Standard Mode

                  </div>

 

                  <div className="mt-1 text-sm leading-6 text-zinc-500">

                    Players qualify

                    with at least 20

                    games and 300

                    minutes for the

                    franchise during

                    the decade. Player

                    quality does not

                    determine

                    eligibility.

                  </div>

                </div>

              </div>

            </div>

 

            <button

              type="button"

              onClick={

                startGame

              }

              className="relative mx-auto mt-8 flex w-full max-w-3xl items-center justify-center gap-2 rounded-2xl bg-white px-6 py-4 font-bold text-black transition hover:bg-zinc-200"

            >

              <Sparkles

                size={

                  18

                }

              />

 

              Start Challenge

 

              <ArrowRight

                size={

                  17

                }

              />

            </button>

          </div>

        </div>

      </div>

    );

  }

 

 

  // ========================================================

  // DRAFT

  // ========================================================

 

  return (

    <div className="mx-auto max-w-7xl">

      <div className="mb-7">

        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">

          <div>

            <div className="text-xs font-bold uppercase tracking-[0.18em] text-orange-400">

              Round{" "}

              {round} of{" "}

              {

                TOTAL_ROUNDS

              }

            </div>

 

            {draft ? (

              <>

                <h2 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">

                  {

                    draft.decade

                  }{" "}

                  {

                    draft.team_name

                  }

                </h2>

 

                <div className="mt-2 flex flex-wrap items-center gap-2">

                  <span className="rounded-full border border-orange-400/15 bg-orange-400/[0.06] px-2.5 py-1 text-[10px] font-bold tracking-[0.12em] text-orange-300">

                    {

                      draft.team_abbrev

                    }

                  </span>

 

                  <span className="text-sm text-zinc-500">

                    Choose one

                    player from{" "}

                    {

                      draft.available_players

                    }{" "}

                    eligible options.

                  </span>

                </div>

              </>

            ) : (

              <h2 className="mt-2 text-3xl font-semibold">

                Drawing your

                next era...

              </h2>

            )}

          </div>

 

          <div className="flex gap-1.5">

            {Array.from(

              {

                length:

                  TOTAL_ROUNDS,

              },

              (

                _,

                index

              ) => {

                const number =

                  index +

                  1;

 

                const completed =

                  number <

                  round;

 

                const active =

                  number ===

                  round;

 

                return (

                  <div

                    key={

                      number

                    }

                    className={`

                      h-2 rounded-full transition-all

 

                      ${

                        completed

                          ? "w-7 bg-emerald-500"

                          : active

                          ? "w-10 bg-orange-500"

                          : "w-7 bg-white/10"

                      }

                    `}

                  />

                );

              }

            )}

          </div>

        </div>

      </div>

 

      {error && (

        <div className="mb-5 flex gap-3 rounded-2xl border border-red-500/15 bg-red-500/[0.06] p-4 text-sm text-red-300">

          <AlertCircle

            size={

              17

            }

            className="mt-0.5 shrink-0"

          />

 

          {error}

        </div>

      )}

 

      <div className="grid gap-6 lg:grid-cols-[1fr_260px]">

        <div>

          {loading &&

          !draft ? (

            <div className="flex min-h-[420px] items-center justify-center rounded-3xl border border-white/10 bg-[#0d1117]">

              <div className="text-center">

                <LoaderCircle

                  size={

                    28

                  }

                  className="mx-auto animate-spin text-orange-400"

                />

 

                <div className="mt-4 font-semibold">

                  Drawing an

                  NBA era...

                </div>

 

                <div className="mt-1 text-sm text-zinc-600">

                  Searching the

                  historical

                  database.

                </div>

              </div>

            </div>

          ) : draft ? (

            <>

              <div className="rounded-2xl border border-white/10 bg-[#0d1117] p-4">

                <div className="relative">

                  <Search

                    size={

                      17

                    }

                    className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-600"

                  />

 

                  <input

                    value={

                      search

                    }

                    onChange={(

                      event

                    ) =>

                      setSearch(

                        event

                          .target

                          .value

                      )

                    }

                    placeholder="Search players or roles..."

                    className="w-full rounded-xl border border-white/10 bg-black/20 py-3.5 pl-11 pr-4 text-sm text-white outline-none transition placeholder:text-zinc-700 focus:border-orange-500/40"

                  />

                </div>

              </div>

 

              {!search &&

                draft

                  .choices

                  .length >

                  FEATURED_COUNT && (

                  <div className="mt-7">

                    <div className="mb-4 text-xs font-bold uppercase tracking-[0.16em] text-zinc-600">

                      Featured

                      Players

                    </div>

 

                    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">

                      {draft

                        .choices

                        .slice(

                          0,

                          FEATURED_COUNT

                        )

                        .map(

                          (

                            player

                          ) => (

                            <DraftCard

                              key={`featured-${player.id}`}

                              player={

                                player

                              }

                              featured

                              disabled={

                                draftedPeople.has(

                                  playerIdentityKey(

                                player

                              )

                                )

                              }

                              onSelect={

                                selectPlayer

                              }

                            />

                          )

                        )}

                    </div>

                  </div>

                )}

 

              <div className="mt-8">

                <div className="mb-4 flex items-center justify-between">

                  <div className="text-xs font-bold uppercase tracking-[0.16em] text-zinc-600">

                    {search

                      ? "Search Results"

                      : "All Eligible Players"}

                  </div>

 

                  <div className="text-xs text-zinc-700">

                    {

                      visiblePlayers.length

                    }{" "}

                    players

                  </div>

                </div>

 

                {visiblePlayers.length >

                0 ? (

                  <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">

                    {visiblePlayers.map(

                      (

                        player

                      ) => (

                        <DraftCard

                          key={

                            player.id

                          }

                          player={

                            player

                          }

                          disabled={

                            draftedPeople.has(

                              playerIdentityKey(

                                player

                              )

                            )

                          }

                          onSelect={

                            selectPlayer

                          }

                        />

                      )

                    )}

                  </div>

                ) : (

                  <div className="rounded-2xl border border-dashed border-white/10 px-6 py-14 text-center text-sm text-zinc-600">

                    No players

                    match your

                    search.

                  </div>

                )}

              </div>

            </>

          ) : null}

        </div>

 

        <Roster

          players={

            picks

          }

          activeRound={

            round

          }

        />

      </div>

 

      {loading &&

        draft && (

          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm">

            <div className="rounded-2xl border border-white/10 bg-[#0d1117] px-8 py-7 text-center shadow-2xl">

              <LoaderCircle

                size={

                  27

                }

                className="mx-auto animate-spin text-orange-400"

              />

 

              <div className="mt-4 font-semibold">

                Evaluating your

                lineup...

              </div>

            </div>

          </div>

        )}

    </div>

  );

}

