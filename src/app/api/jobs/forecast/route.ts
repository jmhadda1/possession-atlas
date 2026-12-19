import { jobAuthorized } from "@/lib/job-auth";
import { NextRequest, NextResponse } from "next/server";
import { getScheduleDashboard } from "@/lib/nba-schedule";
import { enrichWithMorningModel } from "@/lib/nba-model";
import { storeGamesAndSnapshots } from "@/lib/db/snapshots";

export const maxDuration = 60;

export async function GET(r: NextRequest) {
  if (!jobAuthorized(r)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const slate = await getScheduleDashboard();
  const eligible = slate.games.filter(g => +new Date(g.commence_time ?? 0) > Date.now());
  const games = await enrichWithMorningModel(eligible, "MODEL_OPEN");
  return NextResponse.json({
    ok: true,
    checkpoint: "MODEL_OPEN",
    provider_policy: "ESPN_FREE_ONLY",
    eligible: eligible.length,
    ...await storeGamesAndSnapshots(games, "MODEL_OPEN"),
  });
}
