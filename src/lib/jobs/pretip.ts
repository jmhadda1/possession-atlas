import { getScheduleDashboard } from "@/lib/nba-schedule";
import { enrichWithMorningModel } from "@/lib/nba-model";
import { dbConfigured, dbInsertIgnore, dbUpsert } from "@/lib/db/supabase";
import { loadTodaySnapshots } from "@/lib/db/snapshots";
import { checkpointKey, minutesUntilTip, officialPretip, statusFingerprint } from "@/lib/jobs/pregame-lifecycle";

function lateKey(gameId:string,fingerprint:string){
  let h=2166136261;
  for(let i=0;i<fingerprint.length;i++){h^=fingerprint.charCodeAt(i);h=Math.imul(h,16777619);}
  return `${gameId}:PRETIP:V252B:LATE:${(h>>>0).toString(36)}`;
}

export async function runPretipJob() {
  const slate = await getScheduleDashboard({ fresh: true });
  const now = Date.now();
  const upcoming=slate.games.filter(g=>minutesUntilTip(g.commence_time,now)>0);
  if(!upcoming.length) return {stored:true,count:0,reason:"NO_UPCOMING_GAMES"};
  if(!dbConfigured()) return {stored:false,count:0,reason:"DATABASE_NOT_CONFIGURED"};

  const existing=await loadTodaySnapshots().catch(()=>[] as any[]);
  const byGame=new Map<string,any[]>();
  for(const r of existing){const a=byGame.get(r.game_id)??[];a.push(r);byGame.set(r.game_id,a);}

  // Above T-15, recompute only when a new game-relative 30-minute bucket opens.
  // Inside T-15, poll fresh ESPN context so a material late status change can supersede FINAL_PRETIP.
  const candidates=upcoming.filter(g=>{
    const m=minutesUntilTip(g.commence_time,now), rows=byGame.get(g.game_id)??[];
    if(m<=15) return true;
    const key=checkpointKey(g.game_id,g.commence_time,now);
    return Boolean(key&&!rows.some(r=>r.snapshot_key===key));
  });
  if(!candidates.length) return {stored:true,count:0,reason:"NO_NEW_PREGAME_BUCKET"};

  // PRETIP mode refreshes ESPN injuries/team/rotation context and reads sportsbook data only from stored cache.
  const enriched=await enrichWithMorningModel(candidates,"PRETIP");
  const rowsToWrite:any[]=[]; const gamesToUpsert:any[]=[]; let skippedUnchangedLate=0;
  for(const game of enriched){
    if(minutesUntilTip(game.commence_time,Date.now())<=0) continue; // absolute post-tip lock
    if(game.latest?.model?.home_score===null||game.latest?.model?.away_score===null) continue;
    const prior=byGame.get(game.game_id)??[]; const m=minutesUntilTip(game.commence_time,now);
    let kind:"PREGAME_UPDATE"|"FINAL_PRETIP"|"LATE_STATUS_UPDATE"="PREGAME_UPDATE";
    let key=checkpointKey(game.game_id,game.commence_time,now); if(!key) continue;
    const fingerprint=statusFingerprint(game.latest);
    const final=officialPretip(prior);
    if(m<=15){
      if(!final){kind="FINAL_PRETIP";key=`${game.game_id}:PRETIP:V252B:FINAL`;}
      else {
        const priorFp=String(final.payload?.diagnostics?.status_fingerprint??statusFingerprint(final.payload));
        if(priorFp===fingerprint){skippedUnchangedLate++;continue;}
        kind="LATE_STATUS_UPDATE";key=lateKey(game.game_id,fingerprint);
      }
    }
    const timestamp=new Date().toISOString();
    const payload={...game.latest,snapshot_id:key,timestamp,type:"PRETIP",diagnostics:{...(game.latest.diagnostics as any),checkpoint_kind:kind,status_fingerprint:fingerprint,lineup_status:"UNAVAILABLE",pregame_minutes_to_tip:Number(m.toFixed(1)),pregame_refresh:"FREE_ESPN_CONTEXT_STORED_MARKET"}};
    rowsToWrite.push({snapshot_key:key,game_id:game.game_id,snapshot_type:"PRETIP",created_at:timestamp,payload});
    gamesToUpsert.push({game_id:game.game_id,commence_time:game.commence_time,away_team:game.away_team,home_team:game.home_team,updated_at:timestamp});
  }
  if(gamesToUpsert.length) await dbUpsert("games",gamesToUpsert,"game_id");
  const inserted=rowsToWrite.length?await dbInsertIgnore<any>("prediction_snapshots",rowsToWrite,"snapshot_key"):[];
  return {stored:true,count:Array.isArray(inserted)?inserted.length:0,candidates:candidates.length,skipped_unchanged_late:skippedUnchangedLate,paid_provider_calls:0};
}
