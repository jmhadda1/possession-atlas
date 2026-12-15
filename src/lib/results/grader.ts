import { dbConfigured, dbSelect, dbUpsert } from "@/lib/db/supabase";
import type { RiskProfileKey, RiskWager } from "@/lib/types";

const ESPN="https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard";
const profiles:RiskProfileKey[]=["CONSERVATIVE","MODERATE","AGGRESSIVE"];

function dateKey(iso:string){const d=new Date(iso);return `${d.getUTCFullYear()}${String(d.getUTCMonth()+1).padStart(2,"0")}${String(d.getUTCDate()).padStart(2,"0")}`;}
function grade(w:RiskWager,away:number,home:number,awayTeam:string,homeTeam:string):"WIN"|"LOSS"|"PUSH"|"NO_ACTION"{
  if(!w?.actionable||w.point===null||!w.market) return "NO_ACTION";
  if(w.market==="TOTAL"){
    const actual=away+home; const over=/over/i.test(w.wager??"");
    if(actual===w.point) return "PUSH"; return (over?actual>w.point:actual<w.point)?"WIN":"LOSS";
  }
  if(w.market==="SPREAD"){
    const text=(w.wager??"").toLowerCase(); const selectedHome=text.startsWith(homeTeam.toLowerCase())?true:text.startsWith(awayTeam.toLowerCase())?false:(w.point<0); const selectedScore=selectedHome?home:away; const other=selectedHome?away:home; const adjusted=selectedScore+w.point;
    if(adjusted===other)return "PUSH";return adjusted>other?"WIN":"LOSS";
  }
  return "NO_ACTION";
}

export async function gradeCompletedSnapshots(){
  if(!dbConfigured()) return {graded:0,reason:"DATABASE_NOT_CONFIGURED"};
  const games=await dbSelect<any>("games","select=*&status=neq.final&order=commence_time.asc&limit=200");
  let graded=0;
  for(const game of games){
    const r=await fetch(`${ESPN}?dates=${dateKey(game.commence_time)}`,{cache:"no-store"}); if(!r.ok) continue;
    const payload=await r.json(); const event=(payload.events??[]).find((e:any)=>String(e.id)===String(game.game_id)); const comp=event?.competitions?.[0];
    if(comp?.status?.type?.state!=="post") continue;
    const away=comp.competitors?.find((x:any)=>x.homeAway==="away"); const home=comp.competitors?.find((x:any)=>x.homeAway==="home");
    const as=Number(away?.score?.value??away?.score), hs=Number(home?.score?.value??home?.score); if(!Number.isFinite(as)||!Number.isFinite(hs))continue;
    await dbUpsert("games",{...game,status:"final",away_score:as,home_score:hs,final_at:new Date().toISOString(),updated_at:new Date().toISOString()},"game_id");
    const snaps=await dbSelect<any>("prediction_snapshots",`select=*&game_id=eq.${encodeURIComponent(game.game_id)}`);
    const rows=[];
    for(const s of snaps.filter((x:any)=>x.snapshot_type==="MORNING"||x.snapshot_type==="PRETIP")){ for(const p of profiles){ const w=s.payload?.risk_profiles?.[p] as RiskWager|undefined; if(!w)continue; rows.push({result_key:`${s.snapshot_key}:${p}`,game_id:game.game_id,snapshot_type:s.snapshot_type,risk_profile:p,market:w.market,wager:w.wager,line:w.point,final_away:as,final_home:hs,result:grade(w,as,hs,game.away_team,game.home_team),graded_at:new Date().toISOString(),metadata:{model_edge:w.model_edge,bookmaker:w.bookmaker}}); } }
    if(rows.length){await dbUpsert("pick_results",rows,"result_key");graded+=rows.length;}
  }
  return {graded};
}

export async function getResultsSummary(){
  if(!dbConfigured()) return null;
  const rows=await dbSelect<any>("pick_results","select=*&result=neq.NO_ACTION&order=graded_at.desc&limit=1000");
  const summarize=(r:any[])=>{const wins=r.filter(x=>x.result==="WIN").length,losses=r.filter(x=>x.result==="LOSS").length,pushes=r.filter(x=>x.result==="PUSH").length,dec=wins+losses;return {wins,losses,pushes,graded:r.length,win_rate:dec?wins/dec*100:null};};
  return {updated_at:new Date().toISOString(),overall:summarize(rows),morning:summarize(rows.filter(x=>x.snapshot_type==="MORNING")),pretip:summarize(rows.filter(x=>x.snapshot_type==="PRETIP")),by_risk:Object.fromEntries(profiles.map(p=>[p,summarize(rows.filter(x=>x.risk_profile===p))])),recent:rows.slice(0,30)};
}
