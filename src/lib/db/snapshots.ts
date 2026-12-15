import type { DashboardGame } from "@/lib/types";
import { dbConfigured, dbSelect, dbUpsert, dbInsertIgnore } from "@/lib/db/supabase";

export async function storeGamesAndSnapshots(games:DashboardGame[],snapshotType:"MORNING"|"AFTERNOON"|"PRETIP"){
  if(!dbConfigured()) return {stored:false,reason:"DATABASE_NOT_CONFIGURED"};
  const now=new Date().toISOString();
  await dbUpsert("games",games.map(g=>({game_id:g.game_id,commence_time:g.commence_time,away_team:g.away_team,home_team:g.home_team,status:"scheduled",updated_at:now})),"game_id");
  await dbInsertIgnore("prediction_snapshots",games.map(g=>({snapshot_key:`${g.game_id}:${snapshotType}`,game_id:g.game_id,snapshot_type:snapshotType,created_at:g.latest.timestamp??now,payload:g.latest})),"snapshot_key");
  return {stored:true,count:games.length};
}

export async function loadTodaySnapshots(){
  if(!dbConfigured()) return [];
  const since=new Date(Date.now()-18*3600_000).toISOString();
  return dbSelect<any>("prediction_snapshots",`select=*&created_at=gte.${encodeURIComponent(since)}&order=created_at.asc`);
}

export async function overlayStoredSnapshots(games:DashboardGame[]):Promise<DashboardGame[]>{
  const rows=await loadTodaySnapshots().catch(()=>[]);
  if(!rows.length) return games;
  const byGame=new Map<string,any[]>();
  for(const r of rows){const a=byGame.get(r.game_id)??[];a.push(r);byGame.set(r.game_id,a);}
  return games.map(game=>{
    const rs=byGame.get(game.game_id)??[]; if(!rs.length)return game;
    const morning=rs.filter(r=>r.snapshot_type==="MORNING").sort((a,b)=>+new Date(b.created_at)-+new Date(a.created_at))[0]?.payload??null;
    const afternoon=rs.filter(r=>r.snapshot_type==="AFTERNOON").sort((a,b)=>+new Date(b.created_at)-+new Date(a.created_at))[0]?.payload??null;
    const pretip=rs.filter(r=>r.snapshot_type==="PRETIP").sort((a,b)=>+new Date(b.created_at)-+new Date(a.created_at))[0]?.payload??null;
    const latest=pretip??afternoon??morning??game.latest; const latestType=pretip?"PRETIP":afternoon?"AFTERNOON":morning?"MORNING":game.latest_snapshot_type;
    const rp=latest?.risk_profiles??game.latest.risk_profiles;
    const recs=Object.fromEntries(Object.entries(rp).map(([k,v])=>[k,{morning:morning?.risk_profiles?.[k]??null,latest:v,latest_calculated:true,effective:v,effective_source:latestType}])) as DashboardGame["profile_recommendations"];
    return {...game,latest_snapshot_type:latestType,latest,snapshots:{...game.snapshots,morning,pregame:afternoon,pretip},profile_recommendations:recs,snapshot_count:(morning?1:0)+(afternoon?1:0)+(pretip?1:0)};
  });
}
