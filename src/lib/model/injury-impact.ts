import impactIndex from "@/data/player-impact-v24.json";
import type { RotationContext } from "@/lib/model/rotation-context";
import { scaledInjuryPoints } from "@/lib/model/injury-scaling";
export type InjuryImpactPlayer={player:string;status:string|null;points:number;matched:boolean;impact_score:number|null;competitive_mpg?:number;rotation_share?:number;absence_novelty?:number;replacement_quality?:number;replacement_penalty?:number};
export type TeamInjuryImpact={points:number;players:InjuryImpactPlayer[];depth_depletion?:number;competitive_minutes_unavailable?:number};
export const normalizePlayerName=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]/g,"");
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
function statusWeight(status:string|null|undefined){const s=String(status??"").toLowerCase();if(/out|inactive/.test(s))return 1;if(/doubtful/.test(s))return .82;if(/questionable|day.to.day|uncertain/.test(s))return .38;return 0;}
export function teamInjuryImpact(rows:any[]|null,team:string,abbr:string,rotation?:RotationContext|null):TeamInjuryImpact{
 if(!rows)return {points:0,players:[]};const nt=normalizePlayerName(team);const matching=rows.filter(r=>normalizePlayerName(r.team??"")===nt||String(r.team_abbrev??r.team??"").toUpperCase()===abbr);const players:InjuryImpactPlayer[]=[];
 for(const r of matching){const weight=statusWeight(r.status);if(!weight)continue;const player=String(r.player_name??r.name??"Unknown");const key=normalizePlayerName(player),idx=impactIndex as Record<string,any>;let rec=idx[key];if(!rec){const near=Object.entries(idx).filter(([k,v]:any)=>String(v?.team??"").toUpperCase()===abbr&&Math.abs(k.length-key.length)<=1&&(k.startsWith(key)||key.startsWith(k)));if(near.length===1)rec=near[0][1];}const score=rec?.impact??null;
   let full=.22;if(score!==null){const x=clamp((score-50)/50,0,1);full=.30+1.25*x+2.15*x*x;}
   const rc=rotation?.players?.[key];
   // Real rotation share, novelty and replacement quality scale incremental injury value. If ESPN
   // box scores are unavailable, retain the conservative V2.5 fallback rather than invent minutes.
   const points=Number(scaledInjuryPoints(full,weight,rc).toFixed(2));players.push({player,status:r.status??null,points,matched:Boolean(rec),impact_score:score,competitive_mpg:rc?.competitive_mpg,rotation_share:rc?.rotation_share,absence_novelty:rc?.absence_novelty,replacement_quality:rc?.replacement_quality,replacement_penalty:rc?.replacement_penalty});}
 players.sort((a,b)=>b.points-a.points);const depth=rotation?.depth_depletion??0;const raw=players.reduce((s,p)=>s+p.points,0);const depthBonus=raw*depth*.18;return {points:Number(clamp(raw+depthBonus,0,8.5).toFixed(2)),players,depth_depletion:depth,competitive_minutes_unavailable:rotation?.competitive_minutes_unavailable};
}
