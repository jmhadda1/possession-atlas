"use client";

import {
  Activity,
  BarChart3,
  BrainCircuit,
  Sparkles,
  ShieldCheck,
} from "lucide-react";
import {
  useMemo,
  useState,
} from "react";

import GameCard from "@/components/dashboard/GameCard";
import RiskSelector from "@/components/dashboard/RiskSelector";
import SlateSummary from "@/components/dashboard/SlateSummary";
import EmptyState from "@/components/ui/EmptyState";

import {
  formatGeneratedTime,
} from "@/lib/format";

import type {
  DashboardResponse,
  RiskProfileKey,
} from "@/lib/types";

interface DashboardProps {
  data: DashboardResponse;
}

export default function Dashboard({
  data,
}: DashboardProps) {
  const [riskProfile, setRiskProfile] =
    useState<RiskProfileKey>(
      data.default_risk_profile ??
        "MODERATE"
    );

  const actionableCount =
    useMemo(() => {
      return data.games.filter(
        (game) =>
          game.latest
            .risk_profiles[
            riskProfile
          ]?.actionable === true
      ).length;
    }, [
      data.games,
      riskProfile,
    ]);

  const selectedDefinition =
    data.risk_profiles.find(
      (profile) =>
        profile.key ===
        riskProfile
    );

  const topEdges = useMemo(() => data.games
    .map((game) => ({ game, wager: game.latest.risk_profiles[riskProfile] }))
    .filter((item) => item.wager?.actionable)
    .sort((a, b) => (b.wager?.model_edge_points ?? 0) - (a.wager?.model_edge_points ?? 0))
    .slice(0, 3), [data.games, riskProfile]);

  const demo =
    data.api_version.includes(
      "DEMO"
    );

  return (
    <>
      <section className="relative overflow-hidden border-b border-white/10">
        <div className="pointer-events-none absolute -left-40 -top-40 h-[420px] w-[420px] rounded-full bg-orange-500/[0.09] blur-3xl" />

        <div className="pointer-events-none absolute right-[-120px] top-[-100px] h-[400px] w-[400px] rounded-full bg-blue-500/[0.08] blur-3xl" />

        <div className="pointer-events-none absolute left-[45%] top-[20%] h-[280px] w-[280px] rounded-full bg-violet-500/[0.05] blur-3xl" />

        <div className="relative mx-auto max-w-7xl px-5 py-14 sm:px-6 sm:py-16 lg:py-20">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-orange-500/20 bg-orange-500/[0.07] px-3 py-1.5 text-sm font-bold text-orange-300">
            <Activity size={15} />
            NBA PREGAME INTELLIGENCE
          </div>

          <div className="grid gap-10 lg:grid-cols-[1.4fr_.6fr] lg:items-end">
            <div>
              <h1 className="max-w-4xl text-4xl font-semibold tracking-[-0.045em] sm:text-5xl lg:text-6xl">
                Understand the game{" "}
                <span className="bg-gradient-to-r from-orange-400 via-rose-300 to-blue-400 bg-clip-text text-transparent">
                  before the game.
                </span>
              </h1>

              <p className="mt-6 max-w-2xl text-base leading-8 text-zinc-400 sm:text-lg">
                Deterministic NBA
                projections, sportsbook
                comparison, injury
                intelligence, line
                movement, risk-aware
                recommendations, and
                independent quality
                control.
              </p>
            </div>

            <SlateSummary
              games={
                data.games.length
              }
              actionable={
                actionableCount
              }
              updated={formatGeneratedTime(
                data.generated_at
              )}
              demo={demo}
            />
          </div>
        </div>
      </section>

      <section className="relative mx-auto max-w-7xl px-5 py-10 sm:px-6 sm:py-12">
        <div className="mb-10 rounded-2xl border border-blue-500/10 bg-gradient-to-r from-blue-500/[0.05] via-violet-500/[0.03] to-orange-500/[0.05] p-5 sm:p-6">
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
            <div>
              <div className="text-xs font-bold uppercase tracking-[0.16em] text-blue-400/70">
                Your risk profile
              </div>

              <h2 className="mt-2 text-2xl font-semibold">
                {selectedDefinition
                  ?.label ??
                  riskProfile}
              </h2>

              <p className="mt-2 max-w-xl text-sm leading-6 text-zinc-400">
                {
                  selectedDefinition
                    ?.description
                }
              </p>
            </div>

            <RiskSelector
              profiles={
                data.risk_profiles
              }
              selected={
                riskProfile
              }
              onChange={
                setRiskProfile
              }
            />
          </div>
        </div>

        {topEdges.length > 0 && (
          <div className="mb-8">
            <div className="mb-3 text-xs font-bold uppercase tracking-[0.16em] text-emerald-400/80">Top model edges</div>
            <div className="grid gap-3 md:grid-cols-3">
              {topEdges.map(({game,wager}) => (
                <div key={game.game_id} className="rounded-2xl border border-emerald-500/15 bg-emerald-500/[0.045] p-4">
                  <div className="text-xs text-zinc-500">{game.away_team} @ {game.home_team}</div>
                  <div className="mt-2 font-semibold">{wager?.wager}</div>
                  <div className="mt-1 text-sm text-emerald-400">{wager?.model_edge_points?.toFixed(1)} pt model edge</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {data.games.length >
        0 ? (
          <div className="space-y-6">
            {data.games.map(
              (game) => (
                <GameCard
                  key={
                    game.game_id
                  }
                  game={game}
                  riskProfile={
                    riskProfile
                  }
                />
              )
            )}
          </div>
        ) : (
          <EmptyState
            title="No pregame slate available"
            description="The dashboard will populate when today's prediction snapshots become available."
          />
        )}
      </section>

      <section className="border-t border-white/10 bg-gradient-to-b from-blue-950/[0.08] to-transparent">
        <div className="mx-auto grid max-w-7xl gap-5 px-5 py-12 sm:px-6 md:grid-cols-3">
          <div className="rounded-2xl border border-blue-500/10 bg-blue-500/[0.035] p-5">
            <BarChart3
              className="text-blue-400"
              size={22}
            />

            <div className="mt-4 font-semibold">
              Deterministic
              projection
            </div>

            <div className="mt-2 text-sm leading-6 text-zinc-500">
              Basketball data creates
              the projection. AI does
              not invent the score.
            </div>
          </div>

          <div className="rounded-2xl border border-emerald-500/10 bg-emerald-500/[0.035] p-5">
            <ShieldCheck
              className="text-emerald-400"
              size={22}
            />

            <div className="mt-4 font-semibold">
              Quality control
            </div>

            <div className="mt-2 text-sm leading-6 text-zinc-500">
              Divergence, injuries,
              uncertainty, and data
              quality are checked
              before publication.
            </div>
          </div>

          <div className="rounded-2xl border border-orange-500/10 bg-orange-500/[0.035] p-5">
            <BrainCircuit
              className="text-orange-400"
              size={22}
            />

            <div className="mt-4 font-semibold">
              Risk-aware
            </div>

            <div className="mt-2 text-sm leading-6 text-zinc-500">
              One basketball model can
              produce different
              decisions depending on
              user risk tolerance.
            </div>
          </div>
        </div>
      </section>

      {demo && (
        <section className="border-t border-orange-500/10 bg-orange-500/[0.025]">
          <div className="mx-auto flex max-w-7xl gap-3 px-5 py-5 text-sm leading-6 text-orange-200/70 sm:px-6">
            <Sparkles
              size={17}
              className="mt-0.5 shrink-0 text-orange-400"
            />

            Demo data is currently
            displayed. Live
            predictions automatically
            replace it when valid
            dashboard snapshots are
            available.
          </div>
        </section>
      )}
    </>
  );
}