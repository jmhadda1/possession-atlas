import { getScheduleDashboard } from "@/lib/nba-schedule";
import { enrichWithMorningModel } from "@/lib/nba-model";
import { storeGamesAndSnapshots } from "@/lib/db/snapshots";

export async function runPretipJob() {
  const slate = await getScheduleDashboard({ fresh: true });
  const now = Date.now();
  const eligible = slate.games.filter((g) => {
    const tip = new Date(g.commence_time ?? 0).getTime();
    const minutes = (tip - now) / 60_000;
    return minutes > 0 && minutes <= 35;
  });

  if (!eligible.length) {
    return { stored: true, count: 0, reason: "NO_GAMES_IN_PRETIP_WINDOW" };
  }

  // This model path reads Odds/Dunk only from Supabase provider_cache.
  // Fresh external context is ESPN/DraftKings from getScheduleDashboard().
  const games = await enrichWithMorningModel(eligible, "PRETIP");
  return storeGamesAndSnapshots(games, "PRETIP");
}
