import { jobAuthorized } from "@/lib/job-auth";
import { NextRequest, NextResponse } from "next/server";
import { getScheduleDashboard } from "@/lib/nba-schedule";
import { enrichWithMorningModel } from "@/lib/nba-model";
import { storeGamesAndSnapshots } from "@/lib/db/snapshots";

export const maxDuration = 60;

type ForecastFailure = { stage: string; error: string };
const message = (e: unknown) => e instanceof Error ? e.message : String(e ?? "unknown error");

export async function GET(r: NextRequest) {
  if (!jobAuthorized(r)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const startedAt = Date.now();
  const failures: ForecastFailure[] = [];
  let slate;
  try {
    slate = await getScheduleDashboard({ fresh: true });
  } catch (e) {
    return NextResponse.json({
      ok: false,
      checkpoint: "MODEL_OPEN",
      provider_policy: "ESPN_FREE_ONLY",
      paid_provider_calls: 0,
      stage: "SCHEDULE",
      error: message(e),
      elapsed_ms: Date.now() - startedAt,
    }, { status: 502 });
  }

  const eligible = slate.games.filter(g => +new Date(g.commence_time ?? 0) > Date.now());
  if (!eligible.length) {
    return NextResponse.json({
      ok: true,
      checkpoint: "MODEL_OPEN",
      provider_policy: "ESPN_FREE_ONLY",
      paid_provider_calls: 0,
      eligible: 0,
      forecasts_created: 0,
      failures: [],
      reason: "NO_PREGAME_GAMES",
      elapsed_ms: Date.now() - startedAt,
    });
  }

  let games;
  try {
    games = await enrichWithMorningModel(eligible, "MODEL_OPEN");
  } catch (e) {
    return NextResponse.json({
      ok: false,
      checkpoint: "MODEL_OPEN",
      provider_policy: "ESPN_FREE_ONLY",
      paid_provider_calls: 0,
      eligible: eligible.length,
      stage: "MODEL",
      error: message(e),
      elapsed_ms: Date.now() - startedAt,
    }, { status: 502 });
  }

  const valid = games.filter(g => g.latest?.type === "MODEL_OPEN" && g.latest?.model?.home_score !== null && g.latest?.model?.away_score !== null);
  for (const g of games) {
    if (g.latest?.type !== "MODEL_OPEN") {
      failures.push({ stage: `MODEL:${g.game_id}`, error: g.latest?.warnings?.at(-1) ?? "MODEL_SNAPSHOT_NOT_CREATED" });
    }
  }

  let stored: Awaited<ReturnType<typeof storeGamesAndSnapshots>>;
  try {
    stored = await storeGamesAndSnapshots(games, "MODEL_OPEN");
  } catch (e) {
    const error = message(e);
    const migrationRequired = error.includes("prediction_snapshots_snapshot_type_check") || error.includes("23514");
    return NextResponse.json({
      ok: false,
      checkpoint: "MODEL_OPEN",
      provider_policy: "ESPN_FREE_ONLY",
      paid_provider_calls: 0,
      eligible: eligible.length,
      forecasts_computed: valid.length,
      forecasts_created: 0,
      stage: "STORE",
      error,
      migration_required: migrationRequired ? "supabase/004_v251_model_open.sql" : null,
      failures,
      elapsed_ms: Date.now() - startedAt,
    }, { status: 500 });
  }

  return NextResponse.json({
    ok: failures.length === 0,
    status: failures.length ? "partial_success" : "success",
    checkpoint: "MODEL_OPEN",
    provider_policy: "ESPN_FREE_ONLY",
    paid_provider_calls: 0,
    eligible: eligible.length,
    forecasts_computed: valid.length,
    forecasts_created: stored.count ?? 0,
    failures,
    elapsed_ms: Date.now() - startedAt,
    ...stored,
  }, { status: failures.length ? 207 : 200 });
}
