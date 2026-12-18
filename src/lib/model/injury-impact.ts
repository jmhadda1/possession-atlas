import impactIndex from "@/data/player-impact-v24.json";

export type InjuryImpactPlayer={player:string;status:string|null;points:number;matched:boolean;impact_score:number|null};
export type TeamInjuryImpact={points:number;players:InjuryImpactPlayer[]};
const norm=(s:string)=>s.toLowerCase().replace(/[^a-z0-9]/g,"");
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
function statusWeight(status:string|null|undefined){const s=String(status??"").toLowerCase();if(/out|inactive/.test(s))return 1;if(/doubtful/.test(s))return .65;if(/questionable|day.to.day|uncertain/.test(s))return .35;return 0;}
export function teamInjuryImpact(rows:any[]|null,team:string,abbr:string):TeamInjuryImpact{
 if(!rows)return {points:0,players:[]}; const matching=rows.filter(r=>norm(r.team??"")===norm(team)||String(r.team_abbrev??r.team??"").toUpperCase()===abbr);
 const players:InjuryImpactPlayer[]=[];
 for(const r of matching){const weight=statusWeight(r.status);if(!weight)continue;const player=String(r.player_name??r.name??"Unknown");const rec=(impactIndex as Record<string,any>)[norm(player)];const score=rec?.impact??null;
   // Rating score ranks importance; map to a conservative bounded scoreboard-point absence impact.
   const full=score===null?.30:clamp(.20+(score-50)*.050,.20,3.00);const points=Number((full*weight*.72).toFixed(2));players.push({player,status:r.status??null,points,matched:Boolean(rec),impact_score:score});}
 players.sort((a,b)=>b.points-a.points);return {points:Number(clamp(players.reduce((s,p)=>s+p.points,0),0,4.0).toFixed(2)),players};
}
