import impactIndex from "@/data/player-impact-v24.json";
import { normalizePlayerName } from "@/lib/model/injury-impact";
import { parseEspnTeamMinutes, type MinuteRow } from "@/lib/model/espn-boxscore";

const ESPN_SUMMARY="https://site.api.espn.com/apis/site/v2/sports/basketball/nba/summary";
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
const avg=(x:number[])=>x.length?x.reduce((a,b)=>a+b,0)/x.length:0;
export type RotationPlayerContext={player:string;recent_mpg:number;competitive_mpg:number;rotation_share:number;games_seen:number;games_played:number;absence_novelty:number;replacement_quality:number;replacement_penalty:number;replacement_minutes:Array<{player:string;minutes:number;quality:number|null}>};
export type RotationContext={status:"AVAILABLE"|"UNAVAILABLE"|"NOT_NEEDED";players:Record<string,RotationPlayerContext>;top8_available_estimate:number|null;competitive_minutes_unavailable:number;depth_depletion:number;games_sampled:number;error?:string|null};
function quality(name:string){const rec=(impactIndex as Record<string,any>)[normalizePlayerName(name)];return Number.isFinite(Number(rec?.impact))?Number(rec.impact):null;}
export async function buildRotationContext(gameIds:string[],abbr:string,injuredNames:string[]):Promise<RotationContext>{
 if(!injuredNames.length)return {status:"NOT_NEEDED",players:{},top8_available_estimate:null,competitive_minutes_unavailable:0,depth_depletion:0,games_sampled:0};
 try{
  const ids=gameIds.slice(-8); const payloads=await Promise.all(ids.map(async id=>{const r=await fetch(`${ESPN_SUMMARY}?event=${encodeURIComponent(id)}`,{next:{revalidate:21600}});if(!r.ok)return null;return r.json();}));
  const games:MinuteRow[][]=payloads.filter(Boolean).map(p=>parseEspnTeamMinutes(p,abbr)); if(!games.length)throw new Error("NO_BOX_SCORES");
  const allNames=[...new Set(games.flat().map(x=>x.player))]; const players:Record<string,RotationPlayerContext>={}; let unavailable=0;
  for(const injured of injuredNames){const key=normalizePlayerName(injured);const mins=games.map(rows=>rows.find(x=>normalizePlayerName(x.player)===key)?.minutes??0);const played=mins.filter(x=>x>0);const recentMpg=avg(played);
   // Close-game proxy: low-minute appearances are heavily discounted because they are most likely mop-up time.
   const competitiveMpg=recentMpg>=24?recentMpg:recentMpg>=14?recentMpg*.90:recentMpg>=8?recentMpg*.70:recentMpg*.35;
   const rotationShare=clamp(competitiveMpg/36,0,1);const missed=mins.filter(x=>x===0).length;const absenceNovelty=clamp(1-missed/Math.max(1,games.length),.12,1);
   const playedGames=games.filter(rows=>(rows.find(x=>normalizePlayerName(x.player)===key)?.minutes??0)>0),missedGames=games.filter(rows=>(rows.find(x=>normalizePlayerName(x.player)===key)?.minutes??0)===0);
   const gains=allNames.filter(n=>normalizePlayerName(n)!==key).map(n=>{const p=avg(playedGames.map(rows=>rows.find(x=>normalizePlayerName(x.player)===normalizePlayerName(n))?.minutes??0));const m=avg(missedGames.map(rows=>rows.find(x=>normalizePlayerName(x.player)===normalizePlayerName(n))?.minutes??0));return {player:n,minutes:Math.max(0,m-p),quality:quality(n)};}).filter(x=>x.minutes>=1).sort((a,b)=>b.minutes-a.minutes).slice(0,4);
   const gainTotal=gains.reduce((s,x)=>s+x.minutes,0),replacementQuality=gainTotal?gains.reduce((s,x)=>s+x.minutes*(x.quality??50),0)/gainTotal:50;const q=quality(injured)??50;const replacementPenalty=clamp((q-replacementQuality)/45,.15,1);
   players[key]={player:injured,recent_mpg:Number(recentMpg.toFixed(1)),competitive_mpg:Number(competitiveMpg.toFixed(1)),rotation_share:Number(rotationShare.toFixed(2)),games_seen:games.length,games_played:played.length,absence_novelty:Number(absenceNovelty.toFixed(2)),replacement_quality:Number(replacementQuality.toFixed(1)),replacement_penalty:Number(replacementPenalty.toFixed(2)),replacement_minutes:gains.map(x=>({...x,minutes:Number(x.minutes.toFixed(1))}))};unavailable+=competitiveMpg;
  }
  const depthDepletion=clamp((unavailable-36)/90,0,1);return {status:"AVAILABLE",players,top8_available_estimate:null,competitive_minutes_unavailable:Number(unavailable.toFixed(1)),depth_depletion:Number(depthDepletion.toFixed(2)),games_sampled:games.length};
 }catch(e){return {status:"UNAVAILABLE",players:{},top8_available_estimate:null,competitive_minutes_unavailable:0,depth_depletion:0,games_sampled:0,error:e instanceof Error?e.message:String(e)};}
}
