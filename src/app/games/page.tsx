import Link from "next/link";

import {
  ArrowRight,
  BrainCircuit,
  Gamepad2,
  Sparkles,
  Target,
  Trophy,
} from "lucide-react";

export const metadata = {
  title: "Games",
};


// ==========================================================
// GAMES
// ==========================================================

const games = [
  {
    title: "82–0 Challenge",
    eyebrow: "FEATURED",

    description:
      "Five random team-and-decade combinations. Draft one player from each and build a roster capable of surviving an undefeated season.",

    href: "/games/82-0",

    icon: Trophy,

    tone: "orange",

    status: "LIVE",

    live: true,
  },

  {
    title: "Who's the Player?",
    eyebrow: "NBA TRIVIA",

    description:
      "Choose an NBA era and identify players from their real season, team, position, and statistical profile. Ten rounds that get progressively harder.",

    href: "/games/whos-the-player",

    icon: BrainCircuit,

    tone: "violet",

    status: "LIVE",

    live: true,
  },

  {
    title: "Guess the Line",
    eyebrow: "MARKET IQ",

    description:
      "See an NBA matchup before the sportsbook market is revealed. Guess the spread and total, then find out how close you were to Vegas.",

    href: "/games/guess-the-line",

    icon: Target,

    tone: "blue",

    status: "LIVE",

    live: true,
  },
];


// ==========================================================
// COLORS
// ==========================================================

const tones = {
  orange: {
    icon:
      "bg-orange-500/10 text-orange-400",

    eyebrow:
      "text-orange-400",

    border:
      "hover:border-orange-500/30",

    glow:
      "from-orange-500/[0.06]",
  },

  violet: {
    icon:
      "bg-violet-500/10 text-violet-400",

    eyebrow:
      "text-violet-400",

    border:
      "hover:border-violet-500/30",

    glow:
      "from-violet-500/[0.06]",
  },

  blue: {
    icon:
      "bg-blue-500/10 text-blue-400",

    eyebrow:
      "text-blue-400",

    border:
      "hover:border-blue-500/30",

    glow:
      "from-blue-500/[0.06]",
  },
};


// ==========================================================
// PAGE
// ==========================================================

export default function GamesPage() {
  return (
    <>
      {/* HERO */}

      <section className="border-b border-white/10">
        <div className="mx-auto max-w-7xl px-5 py-16 sm:px-6 lg:py-20">
          <div className="flex items-center gap-2 text-sm font-bold text-orange-400">
            <Gamepad2
              size={17}
            />

            GAMES
          </div>


          <h1 className="mt-6 max-w-3xl text-4xl font-semibold tracking-[-0.045em] sm:text-5xl lg:text-6xl">
            How well do you{" "}

            <span className="text-zinc-600">
              know basketball?
            </span>
          </h1>


          <p className="mt-6 max-w-2xl text-lg leading-8 text-zinc-400">
            Build teams, identify
            players, read the market,
            and test your NBA
            instincts. The analytics
            platform becomes the
            playground.
          </p>
        </div>
      </section>


      {/* GAME CARDS */}

      <section className="mx-auto max-w-7xl px-5 py-12 sm:px-6 lg:py-16">
        <div className="grid gap-5 lg:grid-cols-3">
          {games.map(
            game => {
              const Icon =
                game.icon;

              const tone =
                tones[
                  game.tone as keyof typeof tones
                ];


              return (
                <Link
                  key={
                    game.href
                  }
                  href={
                    game.href
                  }
                  className={`group relative flex min-h-[390px] flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#0d1117] p-7 transition duration-300 hover:-translate-y-1 hover:bg-[#10151c] ${tone.border}`}
                >
                  {/* SUBTLE BACKGROUND COLOR */}

                  <div
                    className={`pointer-events-none absolute inset-0 bg-gradient-to-br ${tone.glow} via-transparent to-transparent opacity-70`}
                  />


                  <div className="relative flex h-full flex-1 flex-col">
                    {/* ICON + STATUS */}

                    <div className="flex items-start justify-between gap-4">
                      <div
                        className={`flex h-12 w-12 items-center justify-center rounded-xl ${tone.icon}`}
                      >
                        <Icon
                          size={23}
                        />
                      </div>


                      {game.live ? (
                        <div className="flex items-center gap-2 rounded-full border border-emerald-500/20 bg-emerald-500/[0.07] px-3 py-1.5 text-[9px] font-bold tracking-[0.14em] text-emerald-400">
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />

                          LIVE
                        </div>
                      ) : (
                        <div className="rounded-full border border-blue-500/20 bg-blue-500/[0.06] px-3 py-1.5 text-[9px] font-bold tracking-[0.14em] text-blue-400">
                          COMING NEXT
                        </div>
                      )}
                    </div>


                    {/* EYEBROW */}

                    <div
                      className={`mt-10 text-xs font-bold tracking-[0.18em] ${tone.eyebrow}`}
                    >
                      {
                        game.eyebrow
                      }
                    </div>


                    {/* TITLE */}

                    <h2 className="mt-3 text-2xl font-semibold">
                      {
                        game.title
                      }
                    </h2>


                    {/* DESCRIPTION */}

                    <p className="mt-4 leading-7 text-zinc-500">
                      {
                        game.description
                      }
                    </p>


                    {/* PLAY */}

                    <div className="mt-auto pt-10">
                      <div className="flex items-center gap-2 font-semibold">
                        Play

                        <ArrowRight
                          size={17}
                          className="transition group-hover:translate-x-1"
                        />
                      </div>
                    </div>
                  </div>
                </Link>
              );
            }
          )}
        </div>


        {/* FUTURE NBA IQ */}

        <div className="mt-8 flex gap-3 rounded-2xl border border-white/10 bg-white/[0.02] p-6">
          <Sparkles
            size={19}
            className="mt-0.5 shrink-0 text-orange-400"
          />

          <div>
            <div className="font-semibold">
              Daily NBA IQ is coming next.
            </div>

            <p className="mt-1 max-w-3xl text-sm leading-6 text-zinc-500">
              Your performance across
              82–0, Who&apos;s the
              Player, and Guess the
              Line can eventually
              combine into one daily
              score, streak, and
              leaderboard profile.
            </p>
          </div>
        </div>
      </section>
    </>
  );
}