"use client";

import type {
  RiskProfileDefinition,
  RiskProfileKey,
} from "@/lib/types";

interface RiskSelectorProps {
  profiles: RiskProfileDefinition[];
  selected: RiskProfileKey;
  onChange: (
    profile: RiskProfileKey
  ) => void;
}

export default function RiskSelector({
  profiles,
  selected,
  onChange,
}: RiskSelectorProps) {
  return (
    <div className="inline-flex w-full rounded-xl border border-white/10 bg-[#0d1117] p-1 sm:w-auto">
      {profiles.map((profile) => {
        const active =
          selected === profile.key;

        return (
          <button
            key={profile.key}
            type="button"
            onClick={() =>
              onChange(profile.key)
            }
            aria-pressed={active}
            className={`flex-1 rounded-lg px-4 py-2.5 text-sm font-semibold transition sm:flex-none ${
              active
                ? "bg-orange-500 text-black shadow-sm"
                : "text-zinc-500 hover:bg-white/[0.04] hover:text-white"
            }`}
          >
            {profile.label}
          </button>
        );
      })}
    </div>
  );
}