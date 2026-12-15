import {
  Activity,
  Clock3,
  Target,
} from "lucide-react";

interface SlateSummaryProps {
  games: number;
  actionable: number;
  updated: string;
  demo: boolean;
}

export default function SlateSummary({
  games,
  actionable,
  updated,
  demo,
}: SlateSummaryProps) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-1">
      <div className="rounded-xl border border-white/10 bg-white/[0.025] p-4">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-600">
          <Activity size={14} />
          Slate
        </div>

        <div className="mt-2 text-2xl font-semibold">
          {games}
        </div>

        <div className="mt-1 text-xs text-zinc-500">
          games available
        </div>
      </div>

      <div className="rounded-xl border border-white/10 bg-white/[0.025] p-4">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-600">
          <Target size={14} />
          Actionable
        </div>

        <div className="mt-2 text-2xl font-semibold text-emerald-400">
          {actionable}
        </div>

        <div className="mt-1 text-xs text-zinc-500">
          for selected risk profile
        </div>
      </div>

      <div className="col-span-2 rounded-xl border border-white/10 bg-white/[0.025] p-4 sm:col-span-1">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-600">
          <Clock3 size={14} />
          Updated
        </div>

        <div className="mt-2 text-sm font-semibold">
          {updated}
        </div>

        <div className="mt-1 text-xs text-zinc-500">
          {demo ? "Demo data" : "Live model data"}
        </div>
      </div>
    </div>
  );
}