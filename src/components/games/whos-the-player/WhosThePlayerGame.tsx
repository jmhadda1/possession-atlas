"use client";

import {
  Check,
  ChevronRight,
  Clock3,
  History,
  RotateCcw,
  Sparkles,
  Trophy,
  X,
} from "lucide-react";

import {
  useMemo,
  useState,
} from "react";

import type {
  TriviaDifficulty,
  TriviaEra,
  TriviaQuestion,
  TriviaQuestionBank,
} from "@/lib/games/whos-the-player/generator";


interface Props {
  questionBank:
    TriviaQuestionBank;
}


// ==========================================================
// ERA OPTIONS
// ==========================================================

const eraOptions: {
  id: TriviaEra;
  title: string;
  description: string;
  badge?: string;
}[] = [
  {
    id: "MODERN",
    title: "Modern NBA",
    description:
      "2010s and 2020s",
    badge: "RECOMMENDED",
  },

  {
    id: "2000s",
    title: "2000s",
    description:
      "Kobe, Duncan and the rise of LeBron",
  },

  {
    id: "1990s",
    title: "1990s",
    description:
      "Jordan, Hakeem, Shaq and more",
  },

  {
    id: "1980s",
    title: "1980s",
    description:
      "Magic, Bird and the Showtime era",
  },

  {
    id: "CLASSIC",
    title: "Classic",
    description:
      "1970s and earlier",
  },

  {
    id: "ALL",
    title: "All Eras",
    description:
      "NBA history from every generation",
  },
];


// ==========================================================
// HELPERS
// ==========================================================

function shuffle<T>(
  values: T[]
): T[] {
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


function stat(
  value: number | null
): string {
  if (
    value === null
  ) {
    return "—";
  }

  return value.toFixed(1);
}


function difficultyStyle(
  difficulty:
    TriviaDifficulty
): string {
  if (
    difficulty === "EASY"
  ) {
    return "border-emerald-500/30 bg-emerald-500/[0.09] text-emerald-300";
  }

  if (
    difficulty === "MEDIUM"
  ) {
    return "border-blue-500/30 bg-blue-500/[0.09] text-blue-300";
  }

  return "border-violet-500/30 bg-violet-500/[0.09] text-violet-300";
}


function questionGradient(
  difficulty:
    TriviaDifficulty
): string {
  if (
    difficulty === "EASY"
  ) {
    return "from-emerald-500/[0.10] via-transparent to-cyan-500/[0.04]";
  }

  if (
    difficulty === "MEDIUM"
  ) {
    return "from-blue-500/[0.11] via-transparent to-violet-500/[0.05]";
  }

  return "from-violet-500/[0.12] via-transparent to-rose-500/[0.05]";
}


function grade(
  score: number
) {
  if (
    score === 10
  ) {
    return {
      title:
        "Basketball Encyclopedia",

      message:
        "Perfect. You know your NBA history.",
    };
  }

  if (
    score >= 8
  ) {
    return {
      title:
        "All-Star Scout",

      message:
        "You know the league extremely well.",
    };
  }

  if (
    score >= 6
  ) {
    return {
      title:
        "Rotation Scout",

      message:
        "Strong NBA knowledge with a few blind spots.",
    };
  }

  if (
    score >= 4
  ) {
    return {
      title:
        "Casual Hooper",

      message:
        "Solid start. The film room is calling.",
    };
  }

  return {
    title:
      "Watch More Film",

    message:
      "The scouting department has assigned homework.",
  };
}


// ==========================================================
// BUILD GAME
// ==========================================================
//
// 3 Easy
// 4 Medium
// 3 Hard
//
// ==========================================================

function buildGame(
  bank: TriviaQuestion[]
): TriviaQuestion[] {
  const easy =
    shuffle(
      bank.filter(
        question =>
          question.difficulty ===
          "EASY"
      )
    );

  const medium =
    shuffle(
      bank.filter(
        question =>
          question.difficulty ===
          "MEDIUM"
      )
    );

  const hard =
    shuffle(
      bank.filter(
        question =>
          question.difficulty ===
          "HARD"
      )
    );

  const used =
    new Set<string>();

  const easySelected:
    TriviaQuestion[] = [];

  const mediumSelected:
    TriviaQuestion[] = [];

  const hardSelected:
    TriviaQuestion[] = [];


  function take(
    pool:
      TriviaQuestion[],
    count: number,
    destination:
      TriviaQuestion[]
  ) {
    for (
      const question
      of pool
    ) {
      if (
        destination.length >=
        count
      ) {
        break;
      }

      if (
        used.has(
          question.correct_player_id
        )
      ) {
        continue;
      }

      used.add(
        question.correct_player_id
      );

      destination.push(
        question
      );
    }
  }


  take(
    easy,
    3,
    easySelected
  );

  take(
    medium,
    4,
    mediumSelected
  );

  take(
    hard,
    3,
    hardSelected
  );


  const selected = [
    ...easySelected,
    ...mediumSelected,
    ...hardSelected,
  ];


  if (
    selected.length < 10
  ) {
    const fallback =
      shuffle(bank);

    for (
      const question
      of fallback
    ) {
      if (
        selected.length >=
        10
      ) {
        break;
      }

      if (
        used.has(
          question.correct_player_id
        )
      ) {
        continue;
      }

      used.add(
        question.correct_player_id
      );

      selected.push(
        question
      );
    }
  }


  return selected.slice(
    0,
    10
  );
}


// ==========================================================
// COMPONENT
// ==========================================================

export default function WhosThePlayerGame({
  questionBank,
}: Props) {
  const [
    selectedEra,
    setSelectedEra,
  ] =
    useState<TriviaEra | null>(
      null
    );

  const [
    gameSeed,
    setGameSeed,
  ] =
    useState(0);

  const [
    round,
    setRound,
  ] =
    useState(0);

  const [
    score,
    setScore,
  ] =
    useState(0);

  const [
    selected,
    setSelected,
  ] =
    useState<string | null>(
      null
    );

  const [
    answered,
    setAnswered,
  ] =
    useState(false);


  const gameQuestions =
    useMemo(
      () => {
        if (
          selectedEra ===
          null
        ) {
          return [];
        }

        void gameSeed;

        return buildGame(
          questionBank[
            selectedEra
          ]
        );
      },
      [
        questionBank,
        selectedEra,
        gameSeed,
      ]
    );


  // ========================================================
  // ERA SELECT
  // ========================================================

  if (
    selectedEra === null
  ) {
    return (
      <div className="mx-auto max-w-4xl">
        <div className="mb-7 text-center">
          <div className="flex items-center justify-center gap-2 text-xs font-bold tracking-[0.16em] text-violet-400">
            <History
              size={15}
            />

            CHOOSE YOUR ERA
          </div>

          <h2 className="mt-3 text-3xl font-semibold tracking-tight">
            Which NBA do you know?
          </h2>

          <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-zinc-500">
            Pick a generation.
            Each game starts with
            stars, then gets
            progressively harder.
          </p>
        </div>


        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {eraOptions.map(
            option => {
              const modern =
                option.id ===
                "MODERN";

              return (
                <button
                  key={
                    option.id
                  }
                  type="button"
                  onClick={() => {
                    setSelectedEra(
                      option.id
                    );

                    setGameSeed(
                      value =>
                        value + 1
                    );
                  }}
                  className={`group min-h-[145px] rounded-2xl border p-5 text-left transition ${
                    modern
                      ? "border-orange-500/30 bg-gradient-to-br from-orange-500/[0.10] via-transparent to-violet-500/[0.04] hover:border-orange-400/50"
                      : "border-white/10 bg-[#0d1117] hover:border-white/20 hover:bg-white/[0.025]"
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div
                      className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                        modern
                          ? "bg-orange-500/10 text-orange-400"
                          : "bg-white/[0.04] text-zinc-500"
                      }`}
                    >
                      {modern ? (
                        <Sparkles
                          size={18}
                        />
                      ) : (
                        <Clock3
                          size={18}
                        />
                      )}
                    </div>

                    {option.badge && (
                      <div className="rounded-full border border-orange-500/20 bg-orange-500/[0.07] px-2.5 py-1 text-[9px] font-bold tracking-[0.12em] text-orange-400">
                        {
                          option.badge
                        }
                      </div>
                    )}
                  </div>

                  <div className="mt-5 text-lg font-semibold">
                    {
                      option.title
                    }
                  </div>

                  <div className="mt-1 text-xs leading-5 text-zinc-600">
                    {
                      option.description
                    }
                  </div>
                </button>
              );
            }
          )}
        </div>
      </div>
    );
  }


  // ========================================================
  // EMPTY
  // ========================================================

  if (
    gameQuestions.length ===
    0
  ) {
    return (
      <div className="mx-auto max-w-3xl rounded-2xl border border-white/10 bg-[#0d1117] p-8 text-center">
        <h2 className="text-xl font-semibold">
          No questions available
        </h2>

        <p className="mt-2 text-sm text-zinc-500">
          This era does not
          currently contain enough
          eligible trivia profiles.
        </p>

        <button
          type="button"
          onClick={() =>
            setSelectedEra(
              null
            )
          }
          className="mt-6 rounded-xl bg-white px-5 py-3 text-sm font-bold text-black"
        >
          Choose Another Era
        </button>
      </div>
    );
  }


  // ========================================================
  // RESULTS
  // ========================================================

  const finished =
    round >=
    gameQuestions.length;


  if (finished) {
    const result =
      grade(score);

    const percentage =
      Math.round(
        (
          score /
          gameQuestions.length
        ) *
          100
      );

    const era =
      eraOptions.find(
        option =>
          option.id ===
          selectedEra
      );


    return (
      <div className="mx-auto max-w-3xl">
        <div className="overflow-hidden rounded-3xl border border-orange-500/20 bg-[#0d1117]">
          <div className="bg-gradient-to-br from-orange-500/[0.14] via-transparent to-violet-500/[0.10] px-6 py-12 text-center sm:px-10">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-orange-500/10 text-orange-400">
              <Trophy
                size={27}
              />
            </div>

            <div className="mt-6 text-xs font-bold tracking-[0.18em] text-orange-400">
              FINAL SCORE
            </div>

            <div className="mt-2 text-xs font-semibold text-zinc-600">
              {era?.title}
            </div>

            <div className="mt-3 text-6xl font-semibold tracking-tight">
              {score}

              <span className="text-2xl text-zinc-600">
                /
                {
                  gameQuestions.length
                }
              </span>
            </div>

            <div className="mt-3 text-sm text-zinc-500">
              {percentage}%
              correct
            </div>

            <h2 className="mt-7 text-2xl font-semibold">
              {result.title}
            </h2>

            <p className="mt-2 text-zinc-400">
              {result.message}
            </p>


            <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
              <button
                type="button"
                onClick={() => {
                  setRound(0);
                  setScore(0);
                  setSelected(
                    null
                  );
                  setAnswered(
                    false
                  );

                  setGameSeed(
                    value =>
                      value + 1
                  );
                }}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-orange-500 px-5 py-3 text-sm font-bold text-black transition hover:bg-orange-400"
              >
                <RotateCcw
                  size={16}
                />

                Play Again
              </button>


              <button
                type="button"
                onClick={() => {
                  setRound(0);
                  setScore(0);
                  setSelected(
                    null
                  );
                  setAnswered(
                    false
                  );

                  setSelectedEra(
                    null
                  );
                }}
                className="inline-flex items-center justify-center rounded-xl border border-white/10 bg-white/[0.03] px-5 py-3 text-sm font-bold text-white transition hover:bg-white/[0.06]"
              >
                Change Era
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }


  // ========================================================
  // ROUND
  // ========================================================

  const question =
    gameQuestions[
      round
    ];


  function choose(
    playerId: string
  ) {
    if (answered) {
      return;
    }

    setSelected(
      playerId
    );

    setAnswered(
      true
    );

    if (
      playerId ===
      question.correct_player_id
    ) {
      setScore(
        value =>
          value + 1
      );
    }
  }


  function next() {
    setRound(
      value =>
        value + 1
    );

    setSelected(
      null
    );

    setAnswered(
      false
    );
  }


  const era =
    eraOptions.find(
      option =>
        option.id ===
        selectedEra
    );


  return (
    <div className="mx-auto max-w-4xl">
      {/* TOP */}

      <div className="mb-5 flex items-end justify-between gap-4">
        <div>
          <div className="text-xs font-bold uppercase tracking-[0.16em] text-zinc-600">
            ROUND{" "}
            {round + 1} OF{" "}
            {
              gameQuestions.length
            }
          </div>

          <div className="mt-1 text-sm text-zinc-500">
            {era?.title}
            {" · "}
            Score{" "}

            <span className="font-semibold text-white">
              {score}
            </span>
          </div>
        </div>

        <div
          className={`rounded-full border px-3 py-1.5 text-[10px] font-bold tracking-[0.12em] ${difficultyStyle(
            question.difficulty
          )}`}
        >
          {
            question.difficulty
          }
        </div>
      </div>


      {/* PROGRESS */}

      <div className="mb-6 h-1.5 overflow-hidden rounded-full bg-white/[0.05]">
        <div
          className="h-full rounded-full bg-gradient-to-r from-orange-500 via-violet-500 to-blue-500 transition-all duration-500"
          style={{
            width:
              `${
                (
                  round /
                  gameQuestions.length
                ) *
                100
              }%`,
          }}
        />
      </div>


      {/* QUESTION */}

      <div className="overflow-hidden rounded-3xl border border-white/10 bg-[#0d1117]">
        <div
          className={`border-b border-white/10 bg-gradient-to-br ${questionGradient(
            question.difficulty
          )} p-6 sm:p-8`}
        >
          <div className="flex flex-wrap items-center gap-2">
            <div className="rounded-full border border-blue-500/20 bg-blue-500/[0.07] px-3 py-1 text-[10px] font-bold tracking-[0.14em] text-blue-300">
              {
                question.season
              }
            </div>

            <div className="rounded-full border border-orange-500/20 bg-orange-500/[0.07] px-3 py-1 text-[10px] font-bold tracking-[0.14em] text-orange-300">
              {
                question.team_abbrev
              }
            </div>
          </div>

          <h2 className="mt-4 text-3xl font-semibold tracking-tight">
            Who&apos;s the player?
          </h2>

          <div className="mt-2 text-sm text-zinc-400">
            {
              question.team_name
            }
            {" · "}
            {
              question.position
            }
          </div>


          {/* COLOR-CODED STATS */}

          <div className="mt-7 grid grid-cols-3 gap-3 sm:grid-cols-6">
            <StatBox
              label="PPG"
              value={stat(
                question.stats.ppg
              )}
              tone="orange"
            />

            <StatBox
              label="RPG"
              value={stat(
                question.stats.rpg
              )}
              tone="blue"
            />

            <StatBox
              label="APG"
              value={stat(
                question.stats.apg
              )}
              tone="violet"
            />

            <StatBox
              label="SPG"
              value={stat(
                question.stats.spg
              )}
              tone="emerald"
            />

            <StatBox
              label="BPG"
              value={stat(
                question.stats.bpg
              )}
              tone="rose"
            />

            <StatBox
              label="MPG"
              value={stat(
                question.stats.mpg
              )}
              tone="cyan"
            />
          </div>
        </div>


        {/* CHOICES */}

        <div className="grid gap-3 p-5 sm:grid-cols-2 sm:p-6">
          {question.choices.map(
            choice => {
              const isCorrect =
                choice.id ===
                question.correct_player_id;

              const isSelected =
                choice.id ===
                selected;

              let style =
                "border-white/10 bg-white/[0.02] hover:border-blue-500/30 hover:bg-blue-500/[0.04]";

              if (
                answered &&
                isCorrect
              ) {
                style =
                  "border-emerald-500/50 bg-emerald-500/[0.11]";
              } else if (
                answered &&
                isSelected &&
                !isCorrect
              ) {
                style =
                  "border-rose-500/50 bg-rose-500/[0.10]";
              }


              return (
                <button
                  key={
                    choice.id
                  }
                  type="button"
                  disabled={
                    answered
                  }
                  onClick={() =>
                    choose(
                      choice.id
                    )
                  }
                  className={`flex min-h-[74px] items-center justify-between rounded-2xl border px-5 py-4 text-left transition ${style}`}
                >
                  <span className="font-semibold">
                    {
                      choice.name
                    }
                  </span>

                  {answered &&
                    isCorrect && (
                      <Check
                        size={19}
                        className="text-emerald-400"
                      />
                    )}

                  {answered &&
                    isSelected &&
                    !isCorrect && (
                      <X
                        size={19}
                        className="text-rose-400"
                      />
                    )}
                </button>
              );
            }
          )}
        </div>


        {/* REVEAL */}

        {answered && (
          <div className="border-t border-white/10 bg-white/[0.015] p-5 sm:p-6">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <div
                  className={`text-xs font-bold tracking-[0.14em] ${
                    selected ===
                    question.correct_player_id
                      ? "text-emerald-400"
                      : "text-rose-400"
                  }`}
                >
                  {selected ===
                  question.correct_player_id
                    ? "CORRECT"
                    : "ANSWER"}
                </div>

                <div className="mt-1 text-lg font-semibold">
                  {
                    question.correct_player_name
                  }
                </div>
              </div>

              <button
                type="button"
                onClick={
                  next
                }
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-bold text-black transition hover:bg-zinc-200"
              >
                {round ===
                gameQuestions.length -
                  1
                  ? "See Results"
                  : "Next Player"}

                <ChevronRight
                  size={16}
                />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}


// ==========================================================
// STAT BOX
// ==========================================================

type StatTone =
  | "orange"
  | "blue"
  | "violet"
  | "emerald"
  | "rose"
  | "cyan";


function StatBox({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone: StatTone;
}) {
  const styles: Record<
    StatTone,
    string
  > = {
    orange:
      "border-orange-500/20 bg-orange-500/[0.07] text-orange-300",

    blue:
      "border-blue-500/20 bg-blue-500/[0.07] text-blue-300",

    violet:
      "border-violet-500/20 bg-violet-500/[0.07] text-violet-300",

    emerald:
      "border-emerald-500/20 bg-emerald-500/[0.07] text-emerald-300",

    rose:
      "border-rose-500/20 bg-rose-500/[0.07] text-rose-300",

    cyan:
      "border-cyan-500/20 bg-cyan-500/[0.07] text-cyan-300",
  };


  return (
    <div
      className={`rounded-xl border px-3 py-3 ${styles[tone]}`}
    >
      <div className="text-[9px] font-bold tracking-[0.14em] opacity-60">
        {label}
      </div>

      <div className="mt-1 text-lg font-semibold text-white">
        {value}
      </div>
    </div>
  );
}