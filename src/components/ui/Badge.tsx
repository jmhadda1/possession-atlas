import type { ReactNode } from "react";

interface BadgeProps {
  children: ReactNode;
  tone?: "green" | "amber" | "red" | "blue" | "neutral";
}

export default function Badge({
  children,
  tone = "neutral",
}: BadgeProps) {
  const styles = {
    green:
      "border-emerald-500/15 bg-emerald-500/10 text-emerald-400",
    amber:
      "border-amber-500/15 bg-amber-500/10 text-amber-400",
    red:
      "border-red-500/15 bg-red-500/10 text-red-400",
    blue:
      "border-blue-500/15 bg-blue-500/10 text-blue-400",
    neutral:
      "border-white/10 bg-white/[0.04] text-zinc-400",
  };

  return (
    <span
      className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-bold ${styles[tone]}`}
    >
      {children}
    </span>
  );
}