import { Activity } from "lucide-react";

interface EmptyStateProps {
  title: string;
  description: string;
}

export default function EmptyState({
  title,
  description,
}: EmptyStateProps) {
  return (
    <div className="rounded-2xl border border-dashed border-white/10 bg-white/[0.02] px-6 py-16 text-center">
      <Activity
        size={28}
        className="mx-auto text-zinc-600"
      />

      <h3 className="mt-5 text-xl font-semibold">
        {title}
      </h3>

      <p className="mx-auto mt-2 max-w-lg leading-7 text-zinc-500">
        {description}
      </p>
    </div>
  );
}