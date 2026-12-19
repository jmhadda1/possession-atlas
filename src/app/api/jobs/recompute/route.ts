import { NextRequest,NextResponse } from "next/server";
import { jobAuthorized } from "@/lib/job-auth";
import { getScheduleDashboard } from "@/lib/nba-schedule";
import { enrichWithMorningModel } from "@/lib/nba-model";
import { dbConfigured,dbInsertIgnore } from "@/lib/db/supabase";

// Authenticated pre-tip model-upgrade recompute. Reads the already-stored 4PM provider
// bundle through enrichWithMorningModel("AFTERNOON"); it never imports/calls Odds or Dunk.
export const maxDuration=60;
export async function GET(r:NextRequest){
  if(!jobAuthorized(r)) return NextResponse.json({error:"unauthorized"},{status:401});
  if(!dbConfigured()) return NextResponse.json({error:"DATABASE_NOT_CONFIGURED"},{status:503});
  const slate=await getScheduleDashboard();
  const eligible=slate.games.filter(g=>+new Date(g.commence_time??0)>Date.now());
  const games=await enrichWithMorningModel(eligible,"AFTERNOON");
  const valid=games.filter(g=>g.latest?.type==="AFTERNOON"&&g.latest?.model?.home_score!==null&&g.latest?.model?.away_score!==null);
  if(!valid.length) return NextResponse.json({ok:true,stored:0,reason:"NO_VALID_PREGAME_GAMES"});
  const rows=valid.map(g=>({snapshot_key:`${g.game_id}:AFTERNOON:V252B`,game_id:g.game_id,snapshot_type:"AFTERNOON",created_at:g.latest.timestamp??new Date().toISOString(),payload:{...g.latest,snapshot_id:`afternoon-${g.game_id}-v252b`,diagnostics:{...(g.latest.diagnostics as any),recomputed_pre_tip:true,supersedes_snapshot_type:"AFTERNOON"}}}));
  const inserted=await dbInsertIgnore("prediction_snapshots",rows,"snapshot_key");
  return NextResponse.json({ok:true,model_version:"POSSESSION_ATLAS_V2_5_2B",eligible:eligible.length,stored:Array.isArray(inserted)?inserted.length:0,provider_bundle:"4PM_STORED",external_paid_provider_calls:0});
}
