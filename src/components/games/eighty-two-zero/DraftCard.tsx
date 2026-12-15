"use client";

import {
  Activity,
  Crown,
} from "lucide-react";

import type {
  PublicPlayerChoice,
} from "@/lib/games/eighty-two-zero/types";


interface DraftCardProps {
  player: PublicPlayerChoice;

  featured?: boolean;

  disabled?: boolean;

  selected?: boolean;

  onSelect: (
    player: PublicPlayerChoice
  ) => void;
}


function stat(
  value: number | null
): string {
  if (
    value === null ||
    !Number.isFinite(value)
  ) {
    return "—";
  }

  return value.toFixed(1);
}


function roleLabel(
  role: string
): string {
  return role
    .replaceAll(
      "_",
      " "
    )
    .toLowerCase()
    .replace(
      /\b\w/g,
      (letter) =>
        letter.toUpperCase()
    );
}


// ==========================================================
// ROLE COLORS
// ==========================================================

function roleStyle(
  role: string
): string {
  if (
    role.includes(
      "CREATOR"
    ) ||
    role ===
      "SECONDARY_SCORER"
  ) {
    return (
      "border-violet-400/20 " +
      "bg-violet-400/[0.08] " +
      "text-violet-300"
    );
  }

  if (
    role.includes(
      "SHOOTER"
    )
  ) {
    return (
      "border-sky-400/20 " +
      "bg-sky-400/[0.08] " +
      "text-sky-300"
    );
  }

  if (
    role ===
      "RIM_PRESSURE"
  ) {
    return (
      "border-orange-400/20 " +
      "bg-orange-400/[0.08] " +
      "text-orange-300"
    );
  }

  if (
    role.includes(
      "DEFENDER"
    ) ||
    role ===
      "RIM_PROTECTOR"
  ) {
    return (
      "border-emerald-400/20 " +
      "bg-emerald-400/[0.08] " +
      "text-emerald-300"
    );
  }

  if (
    role ===
      "REBOUNDER"
  ) {
    return (
      "border-amber-400/20 " +
      "bg-amber-400/[0.08] " +
      "text-amber-300"
    );
  }

  if (
    role ===
      "CONNECTOR"
  ) {
    return (
      "border-cyan-400/20 " +
      "bg-cyan-400/[0.08] " +
      "text-cyan-300"
    );
  }

  return (
    "border-white/10 " +
    "bg-white/[0.05] " +
    "text-zinc-400"
  );
}


// ==========================================================
// STAT ACCENTS
// ==========================================================

const statStyles = [
  {
    label: "PPG",
    className:
      "text-orange-300",
  },
  {
    label: "RPG",
    className:
      "text-amber-300",
  },
  {
    label: "APG",
    className:
      "text-violet-300",
  },
  {
    label: "SPG",
    className:
      "text-emerald-300",
  },
  {
    label: "BPG",
    className:
      "text-sky-300",
  },
];


export default function DraftCard({
  player,
  featured = false,
  disabled = false,
  selected = false,
  onSelect,
}: DraftCardProps) {
  const stats = [
    player.stats.ppg,
    player.stats.rpg,
    player.stats.apg,
    player.stats.spg,
    player.stats.bpg,
  ];

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() =>
        onSelect(
          player
        )
      }
      className={`
        group relative w-full overflow-hidden rounded-2xl
        border p-5 text-left
        transition-all duration-200

        ${
          selected
            ? `
              border-orange-400/70
              bg-gradient-to-br
              from-orange-500/[0.16]
              via-[#15171c]
              to-[#101318]
              shadow-[0_0_35px_rgba(249,115,22,0.12)]
            `
            : featured
            ? `
              border-orange-400/25
              bg-gradient-to-br
              from-orange-500/[0.08]
              via-[#15191f]
              to-[#10141a]
              hover:-translate-y-1
              hover:border-orange-400/45
              hover:shadow-[0_14px_40px_rgba(249,115,22,0.10)]
            `
            : `
              border-white/[0.09]
              bg-gradient-to-br
              from-[#171c23]
              to-[#10141a]
              hover:-translate-y-1
              hover:border-white/20
              hover:from-[#1b2129]
              hover:to-[#12171e]
              hover:shadow-[0_14px_35px_rgba(0,0,0,0.28)]
            `
        }

        ${
          disabled
            ? `
              cursor-not-allowed
              opacity-60
              saturate-[0.7]
              hover:translate-y-0
              hover:shadow-none
            `
            : ""
        }
      `}
    >
      {/* ==================================================
          TOP ACCENT
      ================================================== */}

      <div
        className={`
          absolute inset-x-0 top-0 h-[2px]

          ${
            selected
              ? "bg-orange-400"
              : featured
              ? "bg-gradient-to-r from-orange-500 via-amber-300 to-transparent"
              : "bg-gradient-to-r from-white/20 to-transparent"
          }
        `}
      />


      {/* ==================================================
          FEATURED
      ================================================== */}

      {featured && (
        <div
          className="
            absolute right-4 top-4
            flex items-center gap-1.5
            rounded-full
            border border-orange-400/20
            bg-orange-400/[0.08]
            px-2.5 py-1
            text-[9px] font-bold
            tracking-[0.14em]
            text-orange-300
          "
        >
          <Crown
            size={11}
          />

          FEATURED
        </div>
      )}


      {/* ==================================================
          PLAYER
      ================================================== */}

      <div className="pr-20">
        <div
          className="
            text-lg font-semibold
            tracking-tight
            text-zinc-50
            transition
            group-hover:text-white
          "
        >
          {player.name}
        </div>

        <div
          className="
            mt-1 text-xs
            font-medium
            text-zinc-500
          "
        >
          <span className="text-zinc-400">
            {player.team_abbrev}
          </span>

          {" · "}

          {player.decade}

          {" · "}

          <span className="text-zinc-500">
            Peak{" "}
            {player.peak_season}
          </span>
        </div>
      </div>


      {/* ==================================================
          STATS
      ================================================== */}

      <div
        className="
          mt-6 grid grid-cols-5 gap-2
          rounded-xl
          border border-white/[0.07]
          bg-black/20
          px-3 py-4
        "
      >
        {statStyles.map(
          (
            item,
            index
          ) => (
            <div
              key={item.label}
            >
              <div
                className={`
                  text-base
                  font-bold
                  sm:text-lg
                  ${item.className}
                `}
              >
                {stat(
                  stats[
                    index
                  ] ?? null
                )}
              </div>

              <div
                className="
                  mt-0.5
                  text-[9px]
                  font-bold
                  tracking-[0.13em]
                  text-zinc-600
                "
              >
                {item.label}
              </div>
            </div>
          )
        )}
      </div>


      {/* ==================================================
          ROLES
      ================================================== */}

      <div
        className="
          mt-4 flex
          min-h-12
          flex-wrap
          content-start
          gap-1.5
        "
      >
        {player.roles
          .slice(
            0,
            3
          )
          .map(
            (role) => (
              <span
                key={role}
                className={`
                  rounded-full
                  border
                  px-2.5 py-1
                  text-[10px]
                  font-semibold
                  ${roleStyle(
                    role
                  )}
                `}
              >
                {roleLabel(
                  role
                )}
              </span>
            )
          )}
      </div>


      {/* ==================================================
          ACTION
      ================================================== */}

      <div
        className={`
          mt-5 flex
          items-center
          justify-center
          gap-2
          rounded-xl
          border
          py-2.5
          text-xs
          font-bold
          transition-all

          ${
            selected
              ? `
                border-orange-400
                bg-orange-500
                text-black
                shadow-[0_0_20px_rgba(249,115,22,0.18)]
              `
              : disabled
              ? `
                border-white/[0.06]
                bg-white/[0.03]
                text-zinc-600
              `
              : `
                border-white/[0.08]
                bg-white/[0.06]
                text-zinc-300
                group-hover:border-orange-400/40
                group-hover:bg-orange-500
                group-hover:text-black
              `
          }
        `}
      >
        <Activity
          size={13}
        />

        {selected
          ? "Selected"
          : disabled
          ? "Unavailable"
          : "Draft Player"}
      </div>
    </button>
  );
}