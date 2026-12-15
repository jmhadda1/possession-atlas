"use client";

import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Film,
  RefreshCcw,
  Sparkles,
  Trophy,
} from "lucide-react";

import type {
  CategoryGrades,
  LineupEvaluation,
} from "@/lib/games/eighty-two-zero/types";


interface ResultsProps {
  evaluation:
    LineupEvaluation;

  onRestart: () => void;
}


function label(
  value: string
): string {
  return value
    .replaceAll(
      "_",
      " "
    )
    .replace(
      /\b\w/g,
      (letter) =>
        letter.toUpperCase()
    );
}


function gradeTone(
  value: number
): string {
  if (
    value >= 90
  ) {
    return "text-emerald-400";
  }

  if (
    value >= 80
  ) {
    return "text-blue-400";
  }

  if (
    value >= 70
  ) {
    return "text-zinc-200";
  }

  if (
    value >= 60
  ) {
    return "text-amber-400";
  }

  return "text-red-400";
}


export default function Results({
  evaluation,
  onRestart,
}: ResultsProps) {
  const grades =
    Object.entries(
      evaluation.grades
    ) as [
      keyof CategoryGrades,
      number,
    ][];

  return (
    <div className="mx-auto max-w-6xl">
      <section className="overflow-hidden rounded-3xl border border-white/10 bg-[#0d1117]">
        <div className="relative px-6 py-12 text-center sm:px-10 sm:py-16">
          <div className="absolute left-1/2 top-0 h-48 w-96 -translate-x-1/2 rounded-full bg-orange-500/[0.06] blur-3xl" />

          <div className="relative">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-orange-500/10 text-orange-400">
              <Trophy
                size={27}
              />
            </div>

            <div className="mt-7 text-xs font-bold uppercase tracking-[0.2em] text-zinc-600">
              Projected Record
            </div>

            <div className="mt-3 text-7xl font-semibold tracking-[-0.07em] text-white sm:text-8xl">
              {
                evaluation.wins
              }
              <span className="text-zinc-700">
                –
              </span>
              {
                evaluation.losses
              }
            </div>

            <div className="mt-5 text-xl font-semibold text-orange-300">
              {
                evaluation
                  .film_room
                  .headline
              }
            </div>

            <div className="mx-auto mt-3 max-w-2xl text-sm leading-7 text-zinc-500">
              {
                evaluation
                  .film_room
                  .archetype
              }
              {" · "}
              Atlas Score{" "}
              {
                evaluation.overall_score
              }
              /100
            </div>
          </div>
        </div>

        <div className="border-t border-white/10 px-6 py-7 sm:px-10">
          <div className="grid gap-3 sm:grid-cols-5">
            {evaluation.players.map(
              (
                player,
                index
              ) => (
                <div
                  key={
                    player.id
                  }
                  className="rounded-xl border border-white/10 bg-white/[0.025] p-4"
                >
                  <div className="text-[10px] font-bold tracking-[0.14em] text-zinc-700">
                    PICK{" "}
                    {index +
                      1}
                  </div>

                  <div className="mt-2 font-semibold">
                    {
                      player.name
                    }
                  </div>

                  <div className="mt-1 text-xs text-zinc-600">
                    {
                      player.team_abbrev
                    }
                    {" · "}
                    {
                      player.decade
                    }
                  </div>
                </div>
              )
            )}
          </div>
        </div>
      </section>

      <section className="mt-6 rounded-3xl border border-white/10 bg-[#0d1117] p-6 sm:p-8">
        <div className="flex items-center gap-2">
          <Sparkles
            size={17}
            className="text-orange-400"
          />

          <h2 className="font-semibold">
            Lineup Grades
          </h2>
        </div>

        <div className="mt-6 grid gap-x-8 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
          {grades.map(
            ([
              name,
              score,
            ]) => (
              <div
                key={name}
              >
                <div className="flex items-center justify-between text-sm">
                  <span className="text-zinc-500">
                    {label(
                      name
                    )}
                  </span>

                  <span
                    className={`font-bold ${gradeTone(
                      score
                    )}`}
                  >
                    {score}
                  </span>
                </div>

                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/[0.05]">
                  <div
                    className="h-full rounded-full bg-white/60"
                    style={{
                      width:
                        `${score}%`,
                    }}
                  />
                </div>
              </div>
            )
          )}
        </div>
      </section>

      <section className="mt-6 overflow-hidden rounded-3xl border border-white/10 bg-[#0d1117]">
        <div className="border-b border-white/10 p-6 sm:p-8">
          <div className="flex items-center gap-2">
            <Film
              size={18}
              className="text-orange-400"
            />

            <div className="text-xs font-bold uppercase tracking-[0.18em] text-zinc-500">
              The Film Room
            </div>
          </div>

          <h2 className="mt-5 text-2xl font-semibold">
            {
              evaluation
                .film_room
                .archetype
            }
          </h2>

          <p className="mt-3 max-w-4xl text-sm leading-7 text-zinc-400">
            {
              evaluation
                .film_room
                .summary
            }
          </p>
        </div>

        <div className="grid lg:grid-cols-2">
          <div className="border-b border-white/10 p-6 sm:p-8 lg:border-b-0 lg:border-r">
            <div className="text-xs font-bold uppercase tracking-[0.16em] text-emerald-400">
              What Works
            </div>

            <div className="mt-5 space-y-4">
              {evaluation
                .film_room
                .strengths
                .map(
                  (
                    strength,
                    index
                  ) => (
                    <div
                      key={`${strength}-${index}`}
                      className="flex gap-3 text-sm leading-6 text-zinc-400"
                    >
                      <CheckCircle2
                        size={16}
                        className="mt-1 shrink-0 text-emerald-400"
                      />

                      {
                        strength
                      }
                    </div>
                  )
                )}
            </div>
          </div>

          <div className="p-6 sm:p-8">
            <div className="text-xs font-bold uppercase tracking-[0.16em] text-amber-400">
              What Holds You Back
            </div>

            <div className="mt-5 space-y-4">
              {evaluation
                .film_room
                .weaknesses
                .map(
                  (
                    weakness,
                    index
                  ) => (
                    <div
                      key={`${weakness}-${index}`}
                      className="flex gap-3 text-sm leading-6 text-zinc-400"
                    >
                      <AlertTriangle
                        size={16}
                        className="mt-1 shrink-0 text-amber-400"
                      />

                      {
                        weakness
                      }
                    </div>
                  )
                )}
            </div>
          </div>
        </div>

        <div className="border-t border-white/10 p-6 sm:p-8">
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-white/10 bg-black/10 p-5">
              <div className="text-xs font-bold uppercase tracking-[0.15em] text-zinc-600">
                Why Not 82–0?
              </div>

              <p className="mt-3 text-sm leading-7 text-zinc-400">
                {
                  evaluation
                    .film_room
                    .why_not_82_0
                }
              </p>
            </div>

            <div className="rounded-2xl border border-orange-500/10 bg-orange-500/[0.035] p-5">
              <div className="text-xs font-bold uppercase tracking-[0.15em] text-orange-400">
                Best Improvement
              </div>

              <p className="mt-3 text-sm leading-7 text-zinc-400">
                {
                  evaluation
                    .film_room
                    .best_improvement
                }
              </p>
            </div>
          </div>
        </div>
      </section>

      <button
        type="button"
        onClick={
          onRestart
        }
        className="mt-6 flex w-full items-center justify-center gap-2 rounded-2xl bg-white px-6 py-4 font-bold text-black transition hover:bg-zinc-200"
      >
        <RefreshCcw
          size={17}
        />

        Build Another Team

        <ArrowRight
          size={16}
        />
      </button>
    </div>
  );
}