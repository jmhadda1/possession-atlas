import type {
  Metadata,
} from "next";

import {
  BrainCircuit,
  Database,
  Trophy,
} from "lucide-react";

import WhosThePlayerGame from "@/components/games/whos-the-player/WhosThePlayerGame";

import {
  generateTriviaQuestionBank,
} from "@/lib/games/whos-the-player/generator";


export const metadata:
  Metadata = {
  title:
    "Who's the Player?",

  description:
    "Identify NBA players from their real historical season statistics.",
};


export const dynamic =
  "force-dynamic";


export default async function WhosThePlayerPage() {
  const questionBank =
    await generateTriviaQuestionBank();

  return (
    <>
      <section className="border-b border-white/10">
        <div className="mx-auto max-w-7xl px-5 py-14 sm:px-6 sm:py-16">
          <div className="flex items-center gap-2 text-sm font-bold text-violet-400">
            <BrainCircuit
              size={17}
            />

            WHO&apos;S THE PLAYER?
          </div>

          <div className="mt-5 grid gap-8 lg:grid-cols-[1.35fr_.65fr] lg:items-end">
            <div>
              <h1 className="max-w-4xl text-4xl font-semibold tracking-[-0.045em] sm:text-5xl lg:text-6xl">
                Stats don&apos;t lie.{" "}

                <span className="text-zinc-600">
                  Do you know the player?
                </span>
              </h1>

              <p className="mt-5 max-w-2xl text-base leading-8 text-zinc-400 sm:text-lg">
                Ten rounds. Real
                historical NBA
                production. Choose
                an era, then identify
                the player from his
                season, team,
                position, and stat
                line.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl border border-white/10 bg-white/[0.025] p-4">
                <Database
                  size={17}
                  className="text-blue-400"
                />

                <div className="mt-4 text-xl font-semibold">
                  14,775
                </div>

                <div className="mt-1 text-xs leading-5 text-zinc-600">
                  Historical
                  player-era
                  records
                </div>
              </div>

              <div className="rounded-2xl border border-white/10 bg-white/[0.025] p-4">
                <Trophy
                  size={17}
                  className="text-orange-400"
                />

                <div className="mt-4 text-xl font-semibold">
                  10
                </div>

                <div className="mt-1 text-xs leading-5 text-zinc-600">
                  Questions
                  per game
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="px-5 py-10 sm:px-6 sm:py-12">
        <WhosThePlayerGame
          questionBank={
            questionBank
          }
        />
      </section>

      <section className="border-t border-white/10">
        <div className="mx-auto max-w-7xl px-5 py-8 text-xs leading-6 text-zinc-700 sm:px-6">
          Trivia clues are
          generated from the
          Possession Atlas
          historical player
          database. Statistics
          represent each player&apos;s
          stored peak-season
          profile.
        </div>
      </section>
    </>
  );
}