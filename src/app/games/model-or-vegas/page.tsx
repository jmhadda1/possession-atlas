"use client";

import { useState } from "react";

import {
  BrainCircuit,
  CheckCircle2,
  XCircle,
} from "lucide-react";

export default function ModelOrVegasPage() {
  const [answer, setAnswer] = useState<
    "A" | "B" | null
  >(null);

  const correct = answer === "A";

  return (
    <>
      <section className="border-b border-white/10">
        <div className="mx-auto max-w-5xl px-5 py-16 sm:px-6">
          <div className="flex items-center gap-2 text-sm font-bold text-violet-400">
            <BrainCircuit size={17} />
            MODEL OR VEGAS?
          </div>

          <h1 className="mt-5 text-4xl font-semibold tracking-[-0.045em] sm:text-5xl">
            Can you spot{" "}
            <span className="text-zinc-600">
              the model?
            </span>
          </h1>

          <p className="mt-5 max-w-2xl text-lg leading-8 text-zinc-400">
            Two lines. One comes from our deterministic
            projection and the other comes from the
            sportsbook market.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-3xl px-5 py-12 sm:px-6">
        <div className="rounded-3xl border border-white/10 bg-[#0d1117] p-7 sm:p-10">
          <div className="text-xs font-bold tracking-[0.18em] text-zinc-600">
            DEMO ROUND
          </div>

          <h2 className="mt-4 text-2xl font-semibold">
            Denver @ Phoenix
          </h2>

          <p className="mt-2 text-zinc-500">
            Which spread belongs to our model?
          </p>

          <div className="mt-8 grid gap-4 sm:grid-cols-2">
            <button
              type="button"
              disabled={answer !== null}
              onClick={() => setAnswer("A")}
              className="rounded-2xl border border-white/10 bg-black/10 p-7 text-left transition hover:border-violet-500/40 disabled:cursor-default"
            >
              <div className="text-xs font-bold text-zinc-600">
                A
              </div>

              <div className="mt-4 text-3xl font-semibold">
                DEN -8.0
              </div>
            </button>

            <button
              type="button"
              disabled={answer !== null}
              onClick={() => setAnswer("B")}
              className="rounded-2xl border border-white/10 bg-black/10 p-7 text-left transition hover:border-violet-500/40 disabled:cursor-default"
            >
              <div className="text-xs font-bold text-zinc-600">
                B
              </div>

              <div className="mt-4 text-3xl font-semibold">
                DEN -4.5
              </div>
            </button>
          </div>

          {answer && (
            <div
              className={`mt-6 rounded-2xl border p-6 ${
                correct
                  ? "border-emerald-500/15 bg-emerald-500/[0.06]"
                  : "border-red-500/15 bg-red-500/[0.06]"
              }`}
            >
              <div
                className={`flex items-center gap-2 font-semibold ${
                  correct
                    ? "text-emerald-300"
                    : "text-red-300"
                }`}
              >
                {correct ? (
                  <CheckCircle2 size={18} />
                ) : (
                  <XCircle size={18} />
                )}

                {correct
                  ? "Correct"
                  : "Not this time"}
              </div>

              <p className="mt-3 text-sm leading-6 text-zinc-400">
                A is the model projection. B is the
                sportsbook market. In this example, the model
                rates Denver 3.5 points stronger than the
                market.
              </p>

              <button
                type="button"
                onClick={() => setAnswer(null)}
                className="mt-5 text-sm font-semibold text-white"
              >
                Play again
              </button>
            </div>
          )}
        </div>
      </section>
    </>
  );
}