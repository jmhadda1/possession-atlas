"use client";

import {
  Check,
  CircleUserRound,
  Users,
} from "lucide-react";

import type {
  PublicPlayerChoice,
} from "@/lib/games/eighty-two-zero/types";


interface RosterProps {
  players:
    PublicPlayerChoice[];

  activeRound: number;
}


export default function Roster({
  players,
  activeRound,
}: RosterProps) {
  const slots =
    Array.from(
      {
        length: 5,
      },
      (_, index) =>
        players[index] ??
        null
    );

  return (
    <aside className="rounded-2xl border border-white/10 bg-[#0d1117] p-5 lg:sticky lg:top-24">
      <div className="flex items-center gap-2">
        <Users
          size={16}
          className="text-orange-400"
        />

        <div className="text-xs font-bold uppercase tracking-[0.16em] text-zinc-500">
          Your Lineup
        </div>
      </div>

      <div className="mt-5 space-y-2">
        {slots.map(
          (
            player,
            index
          ) => {
            const filled =
              player !== null;

            const current =
              !filled &&
              index ===
                activeRound -
                  1;

            return (
              <div
                key={
                  player?.id ??
                  `slot-${index}`
                }
                className={`
                  rounded-xl border px-4 py-3 transition

                  ${
                    filled
                      ? "border-white/10 bg-white/[0.035]"
                      : current
                      ? "border-orange-500/30 bg-orange-500/[0.04]"
                      : "border-white/[0.06] bg-black/10"
                  }
                `}
              >
                <div className="flex items-center gap-3">
                  <div
                    className={`
                      flex h-8 w-8 shrink-0 items-center justify-center rounded-lg

                      ${
                        filled
                          ? "bg-emerald-500/10 text-emerald-400"
                          : current
                          ? "bg-orange-500/10 text-orange-400"
                          : "bg-white/[0.035] text-zinc-700"
                      }
                    `}
                  >
                    {filled ? (
                      <Check
                        size={15}
                      />
                    ) : (
                      <CircleUserRound
                        size={15}
                      />
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    {player ? (
                      <>
                        <div className="truncate text-sm font-semibold">
                          {player.name}
                        </div>

                        <div className="mt-0.5 truncate text-[11px] text-zinc-600">
                          {player.team_abbrev}
                          {" · "}
                          {player.decade}
                        </div>
                      </>
                    ) : (
                      <>
                        <div
                          className={`
                            text-sm font-medium

                            ${
                              current
                                ? "text-zinc-300"
                                : "text-zinc-700"
                            }
                          `}
                        >
                          Pick{" "}
                          {index +
                            1}
                        </div>

                        <div className="mt-0.5 text-[11px] text-zinc-700">
                          {current
                            ? "Drafting now"
                            : "Waiting"}
                        </div>
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          }
        )}
      </div>

      <div className="mt-5 border-t border-white/10 pt-4">
        <div className="flex items-center justify-between text-xs">
          <span className="text-zinc-600">
            Roster
          </span>

          <span className="font-semibold text-zinc-300">
            {players.length}
            /5
          </span>
        </div>

        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/[0.05]">
          <div
            className="h-full rounded-full bg-orange-500 transition-all duration-500"
            style={{
              width:
                `${
                  (
                    players.length /
                    5
                  ) *
                  100
                }%`,
            }}
          />
        </div>
      </div>
    </aside>
  );
}