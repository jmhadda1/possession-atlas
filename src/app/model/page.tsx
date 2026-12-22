import {
  ArrowRight,
  BarChart3,
  BrainCircuit,
  Database,
  Scale,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  UserCheck,
} from "lucide-react";

export const metadata = {
  title: "The Model",
};

const stages = [
  {
    title: "Data",
    description:
      "Team performance, advanced metrics, injuries, schedules, sportsbook markets, and external context feed the system.",
    icon: Database,
    accent: "blue",
  },

  {
    title: "Deterministic Projection",
    description:
      "The basketball model calculates projected score, margin, and total before market comparison or risk-profile selection occurs.",
    icon: BarChart3,
    accent: "violet",
  },

  {
    title: "Risk Engine",
    description:
      "Conservative, Moderate, and Aggressive profiles apply different deterministic line-selection and actionability rules without changing the basketball projection.",
    icon: SlidersHorizontal,
    accent: "orange",
  },

  {
    title: "Model Explanation",
    description:
      "Deterministic explanation fields summarize the completed projection, market context, injuries, and risk signals without changing the forecast.",
    icon: BrainCircuit,
    accent: "cyan",
  },

  {
    title: "Quality Controls",
    description:
      "Deterministic readiness checks surface confidence, missing data, extreme divergences, and other conditions that can suppress or qualify a recommendation.",
    icon: ShieldCheck,
    accent: "emerald",
  },

  {
    title: "Human Choice",
    description:
      "The system provides decision support. The user controls risk tolerance and always retains the final decision.",
    icon: Scale,
    accent: "rose",
  },
];

const principles = [
  {
    title: "Deterministic first",
    description:
      "The projected score is produced by the quantitative basketball model. Market comparison, risk selection, and display logic operate on that stored projection rather than inventing a new one.",
    icon: BarChart3,
    accent: "blue",
  },
  {
    title: "Separation of duties",
    description:
      "Projection, line selection, explanation, and quality controls are separate responsibilities so presentation logic cannot silently rewrite the model.",
    icon: ShieldCheck,
    accent: "emerald",
  },
  {
    title: "Human control",
    description:
      "The system recommends and explains. The user chooses the risk profile and retains authority over the final decision.",
    icon: UserCheck,
    accent: "orange",
  },
];

const flow = [
  {
    short: "DATA",
    title: "NBA + Market",
    icon: Database,
  },
  {
    short: "MODEL",
    title: "Projection",
    icon: BarChart3,
  },
  {
    short: "RISK",
    title: "Decision Rules",
    icon: SlidersHorizontal,
  },
  {
    short: "EXPLAIN",
    title: "Model Context",
    icon: BrainCircuit,
  },
  {
    short: "QC",
    title: "Quality Controls",
    icon: ShieldCheck,
  },
  {
    short: "USER",
    title: "Final Choice",
    icon: Scale,
  },
];

function accentClasses(accent: string) {
  switch (accent) {
    case "blue":
      return {
        border: "border-blue-500/20",
        background:
          "from-blue-500/[0.08] to-transparent",
        icon: "text-blue-400",
        iconBg: "bg-blue-500/[0.08]",
      };

    case "violet":
      return {
        border: "border-violet-500/20",
        background:
          "from-violet-500/[0.08] to-transparent",
        icon: "text-violet-400",
        iconBg: "bg-violet-500/[0.08]",
      };

    case "orange":
      return {
        border: "border-orange-500/20",
        background:
          "from-orange-500/[0.08] to-transparent",
        icon: "text-orange-400",
        iconBg: "bg-orange-500/[0.08]",
      };

    case "cyan":
      return {
        border: "border-cyan-500/20",
        background:
          "from-cyan-500/[0.08] to-transparent",
        icon: "text-cyan-400",
        iconBg: "bg-cyan-500/[0.08]",
      };

    case "emerald":
      return {
        border: "border-emerald-500/20",
        background:
          "from-emerald-500/[0.08] to-transparent",
        icon: "text-emerald-400",
        iconBg: "bg-emerald-500/[0.08]",
      };

    case "rose":
      return {
        border: "border-rose-500/20",
        background:
          "from-rose-500/[0.08] to-transparent",
        icon: "text-rose-400",
        iconBg: "bg-rose-500/[0.08]",
      };

    default:
      return {
        border: "border-white/10",
        background:
          "from-white/[0.04] to-transparent",
        icon: "text-zinc-400",
        iconBg: "bg-white/[0.04]",
      };
  }
}

export default function ModelPage() {
  return (
    <>
      {/* HERO */}

      <section className="relative overflow-hidden border-b border-white/10">
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-blue-500/[0.05] via-transparent to-orange-500/[0.05]" />

        <div className="relative mx-auto max-w-7xl px-5 py-16 sm:px-6 lg:py-20">
          <div className="flex items-center gap-2 text-sm font-bold text-orange-400">
            <Sparkles size={16} />
            THE MODEL
          </div>

          <h1 className="mt-5 max-w-4xl text-4xl font-semibold tracking-[-0.045em] sm:text-5xl lg:text-6xl">
            The model predicts.{" "}
            <span className="text-zinc-600">
              The system shows why.
            </span>
          </h1>

          <p className="mt-6 max-w-3xl text-base leading-8 text-zinc-400 sm:text-lg">
            Quantitative prediction, risk
            selection, explanation, and quality
            controls are separated so that no
            presentation layer silently controls
            the underlying decision.
          </p>
        </div>
      </section>

      {/* SIX STAGES */}

      <section className="mx-auto max-w-7xl px-5 py-12 sm:px-6 lg:py-16">
        <div>
          <div className="text-xs font-bold uppercase tracking-[0.16em] text-zinc-600">
            SYSTEM ARCHITECTURE
          </div>

          <h2 className="mt-2 text-2xl font-semibold">
            Six stages. Clear responsibilities.
          </h2>

          <p className="mt-2 max-w-2xl text-sm leading-6 text-zinc-500">
            Each stage has a defined role before a
            recommendation reaches the user.
          </p>
        </div>

        <div className="mt-7 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {stages.map((stage, index) => {
            const Icon = stage.icon;
            const style =
              accentClasses(stage.accent);

            return (
              <div
                key={stage.title}
                className={`rounded-2xl border ${style.border} bg-gradient-to-br ${style.background} bg-[#0d1117] p-7`}
              >
                <div className="flex items-center justify-between">
                  <div
                    className={`flex h-11 w-11 items-center justify-center rounded-xl ${style.iconBg} ${style.icon}`}
                  >
                    <Icon size={20} />
                  </div>

                  <div className="text-xs font-bold text-zinc-700">
                    0{index + 1}
                  </div>
                </div>

                <h3 className="mt-7 text-xl font-semibold">
                  {stage.title}
                </h3>

                <p className="mt-3 text-sm leading-7 text-zinc-500">
                  {stage.description}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* FLOW */}

      <section className="border-y border-white/10 bg-white/[0.015]">
        <div className="mx-auto max-w-7xl px-5 py-12 sm:px-6 lg:py-16">
          <div className="text-xs font-bold uppercase tracking-[0.16em] text-blue-300">
            DECISION FLOW
          </div>

          <h2 className="mt-2 text-2xl font-semibold">
            How a prediction moves through the
            system
          </h2>

          <p className="mt-2 max-w-2xl text-sm leading-6 text-zinc-500">
            Data becomes a basketball projection
            first. Interpretation and quality
            control happen afterward.
          </p>

          <div className="mt-8 overflow-x-auto pb-2">
            <div className="flex min-w-[980px] items-center">
              {flow.map((item, index) => {
                const Icon = item.icon;

                return (
                  <div
                    key={item.short}
                    className="flex flex-1 items-center"
                  >
                    <div className="flex min-w-[130px] flex-1 flex-col items-center rounded-2xl border border-white/10 bg-[#0d1117] px-4 py-5 text-center">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/[0.04] text-zinc-400">
                        <Icon size={18} />
                      </div>

                      <div className="mt-4 text-[10px] font-bold tracking-[0.14em] text-zinc-600">
                        {item.short}
                      </div>

                      <div className="mt-1 text-sm font-semibold">
                        {item.title}
                      </div>
                    </div>

                    {index <
                      flow.length - 1 && (
                      <ArrowRight
                        size={18}
                        className="mx-3 shrink-0 text-zinc-700"
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* DESIGN PRINCIPLES */}

      <section className="mx-auto max-w-7xl px-5 py-12 sm:px-6 lg:py-16">
        <div className="text-xs font-bold uppercase tracking-[0.16em] text-violet-300">
          DESIGN PRINCIPLES
        </div>

        <h2 className="mt-2 text-2xl font-semibold">
          Built to separate prediction from
          presentation.
        </h2>

        <p className="mt-2 max-w-2xl text-sm leading-6 text-zinc-500">
          The architecture is designed around
          explicit responsibilities: the model
          calculates, the risk engine selects, and
          the interface explains what was stored.
        </p>

        <div className="mt-7 grid gap-4 md:grid-cols-3">
          {principles.map((principle) => {
            const Icon = principle.icon;
            const style =
              accentClasses(
                principle.accent
              );

            return (
              <div
                key={principle.title}
                className={`rounded-2xl border ${style.border} bg-[#0d1117] p-6`}
              >
                <Icon
                  size={20}
                  className={style.icon}
                />

                <h3 className="mt-5 font-semibold">
                  {principle.title}
                </h3>

                <p className="mt-2 text-sm leading-7 text-zinc-500">
                  {principle.description}
                </p>
              </div>
            );
          })}
        </div>

        {/* BOTTOM LINE */}

        <div className="mt-8 rounded-2xl border border-orange-500/20 bg-gradient-to-r from-orange-500/[0.07] via-transparent to-blue-500/[0.05] p-7">
          <div className="flex gap-4">
            <BrainCircuit
              size={21}
              className="mt-0.5 shrink-0 text-orange-400"
            />

            <div>
              <div className="font-semibold">
                The projection stays authoritative.
              </div>

              <p className="mt-2 max-w-4xl text-sm leading-7 text-zinc-400">
                The basketball projection, risk
                selection, explanation fields, and
                readiness checks are derived from
                stored model inputs and deterministic
                rules. The interface explains those
                results without rewriting them after
                the fact.
              </p>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}