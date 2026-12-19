import impactIndex from "@/data/player-impact-v24.json";
export type InjuryImpactPlayer={player:string;status:string|null;points:number;matched:boolean;impact_score:number|null};
export type TeamInjuryImpact={points:number;players:InjuryImpactPlayer[]};
export const normalizePlayerName=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]/g,"");
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
function statusWeight(status:string|null|undefined){const s=String(status??"").toLowerCase();if(/out|inactive/.test(s))return 1;if(/doubtful/.test(s))return .82;if(/questionable|day.to.day|uncertain/.test(s))return .38;return 0;}
export function teamInjuryImpact(rows:any[]|null,team:string,abbr:string):TeamInjuryImpact{
 if(!rows)return {points:0,players:[]};const nt=normalizePlayerName(team);const matching=rows.filter(r=>normalizePlayerName(r.team??"")===nt||String(r.team_abbrev??r.team??"").toUpperCase()===abbr);const players:InjuryImpactPlayer[]=[];
 for(const r of matching){const weight=statusWeight(r.status);if(!weight)continue;const player=String(r.player_name??r.name??"Unknown");const key=normalizePlayerName(player),idx=impactIndex as Record<string,any>;let rec=idx[key];if(!rec){const near=Object.entries(idx).filter(([k,v]:any)=>String(v?.team??"").toUpperCase()===abbr&&Math.abs(k.length-key.length)<=1&&(k.startsWith(key)||key.startsWith(k)));if(near.length===1)rec=near[0][1];}const score=rec?.impact??null;
   // Nonlinear importance curve: depth stays small while elite players can matter materially.
   let full=.22;if(score!==null){const x=clamp((score-50)/50,0,1);full=.30+1.25*x+2.15*x*x;}const points=Number((full*weight*.78).toFixed(2));players.push({player,status:r.status??null,points,matched:Boolean(rec),impact_score:score});}
 players.sort((a,b)=>b.points-a.points);return {points:Number(clamp(players.reduce((s,p)=>s+p.points,0),0,7.0).toFixed(2)),players};
}
