import impactIndex from "@/data/player-impact-v24.json";
import type { RotationContext } from "@/lib/model/rotation-context";
import { injuryScaleBreakdown } from "@/lib/model/injury-scaling";
export type InjuryImpactPlayer={player:string;status:string|null;points:number;matched:boolean;impact_score:number|null;base_points?:number;status_weight?:number;rotation_factor?:number;novelty_factor?:number;replacement_factor?:number;competitive_mpg?:number;rotation_share?:number;absence_novelty?:number;replacement_quality?:number;replacement_penalty?:number};
export type TeamInjuryImpact={points:number;players:InjuryImpactPlayer[];depth_depletion?:number;competitive_minutes_unavailable?:number;depth_stress_points?:number};
export const normalizePlayerName=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]/g,"");
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
function statusWeight(status:string|null|undefined){const s=String(status??"").toLowerCase();if(/out|inactive/.test(s))return 1;if(/doubtful/.test(s))return .82;if(/questionable|day.to.day|uncertain/.test(s))return .38;return 0;}
export function teamInjuryImpact(rows:any[]|null,team:string,abbr:string,rotation?:RotationContext|null):TeamInjuryImpact{
 if(!rows)return {points:0,players:[]};const nt=normalizePlayerName(team);const matching=rows.filter(r=>normalizePlayerName(r.team??"")===nt||String(r.team_abbrev??r.team??"").toUpperCase()===abbr);const players:InjuryImpactPlayer[]=[];
 for(const r of matching){const weight=statusWeight(r.status);if(!weight)continue;const player=String(r.player_name??r.name??"Unknown");const key=normalizePlayerName(player),idx=impactIndex as Record<string,any>;let rec=idx[key];if(!rec){const near=Object.entries(idx).filter(([k,v]:any)=>String(v?.team??"").toUpperCase()===abbr&&Math.abs(k.length-key.length)<=1&&(k.startsWith(key)||key.startsWith(k)));if(near.length===1)rec=near[0][1];}
   // Static impact ratings are only authoritative when the player's recorded team matches
   // the current injury team. This prevents traded players inheriting stale roster context.
   if(rec&&String(rec?.team??"").toUpperCase()!==abbr)rec=null;
   const currentScore=rec?.impact??null;
   const rc=rotation?.players?.[key];
   let full=.12+(rc?.rotation_share??.12)*.95;
   if(currentScore!==null){const x=clamp((currentScore-50)/50,0,1);full=.25+1.60*x+3.80*x*x;}
   const scale=injuryScaleBreakdown(full,weight,rc);
   const points=Number(scale.points.toFixed(2));players.push({player,status:r.status??null,points,matched:Boolean(rec),impact_score:currentScore,base_points:Number(full.toFixed(2)),status_weight:weight,rotation_factor:Number(scale.rotation_factor.toFixed(2)),novelty_factor:Number(scale.novelty_factor.toFixed(2)),replacement_factor:Number(scale.replacement_factor.toFixed(2)),competitive_mpg:rc?.competitive_mpg,rotation_share:rc?.rotation_share,absence_novelty:rc?.absence_novelty,replacement_quality:rc?.replacement_quality,replacement_penalty:rc?.replacement_penalty});}
 players.sort((a,b)=>b.points-a.points);const depth=rotation?.depth_depletion??0;const raw=players.reduce((s,p)=>s+p.points,0);
 // Competitive minutes already discount likely garbage time. Once more than ~36 meaningful
 // minutes are unavailable, replacement depth becomes progressively more expensive.
 const unavailable=rotation?.competitive_minutes_unavailable??0;const depthStress=rotation?.status==="AVAILABLE"?clamp((unavailable-36)/40,0,1.25)*.90:0;
 return {points:Number(clamp(raw+depthStress,0,10).toFixed(2)),players,depth_depletion:depth,competitive_minutes_unavailable:unavailable,depth_stress_points:Number(depthStress.toFixed(2))};
}
