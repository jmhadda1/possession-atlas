import type { DashboardGame, RiskProfileKey, RiskWager } from "@/lib/types";
import type { Candidate } from "@/lib/model/market";
import { round } from "@/lib/model/math";

const NO=(status:string):RiskWager=>({status,actionable:false,market:null,side:null,wager:null,line_type:null,point:null,price:null,bookmaker:null,model_edge:null,model_edge_points:null,modeled_probability:null,implied_probability:null,probability_edge:null,source:null});
function text(game:DashboardGame,c:Candidate){return c.market==="SPREAD"?`${c.team} ${c.point>0?"+":""}${round(c.point)}`:`${c.side[0]}${c.side.slice(1).toLowerCase()} ${round(c.point)}`;}
function receipt(game:DashboardGame,c:Candidate):RiskWager{return {status:"BET",actionable:true,market:c.market,side:c.side,wager:text(game,c),line_type:c.line_type,point:round(c.point,2),price:c.price,bookmaker:c.sportsbook,model_edge:round(c.probability_edge*100,1),model_edge_points:round(c.model_edge_points,1),modeled_probability:round(c.modeled_probability,4),implied_probability:round(c.implied_probability,4),probability_edge:round(c.probability_edge,4),source:c.sportsbook};}
function rank(xs:Candidate[]){return [...xs].sort((a,b)=>(b.probability_edge*100+b.modeled_probability)-(a.probability_edge*100+a.modeled_probability));}
function sameBetFamily(a:Candidate,b:Candidate){return a.market===b.market&&a.side===b.side&&(a.market!=="SPREAD"||a.team===b.team);}
function safer(c:Candidate,base:Candidate){if(!sameBetFamily(c,base))return false;if(c.market==="SPREAD")return c.point>base.point;return c.side==="OVER"?c.point<base.point:c.point>base.point;}
function harder(c:Candidate,base:Candidate){if(!sameBetFamily(c,base))return false;if(c.market==="SPREAD")return c.point<base.point;return c.side==="OVER"?c.point>base.point:c.point<base.point;}
export function chooseProfiles(game:DashboardGame,standard:Candidate[],alternates:Candidate[],alternatesAvailable:boolean):Record<RiskProfileKey,RiskWager>{
 const moderate=rank(standard.filter(c=>c.price>=-160&&c.price<=130&&c.modeled_probability>=.55&&c.probability_edge>=.02))[0];
 if(!moderate)return {CONSERVATIVE:NO(standard.length?"NO_QUALIFYING_LINE":"WAIT_FOR_MARKET"),MODERATE:NO(standard.length?"NO_QUALIFYING_LINE":"WAIT_FOR_MARKET"),AGGRESSIVE:NO(alternatesAvailable?"NO_QUALIFYING_LINE":"ALTERNATES_UNAVAILABLE")};
 const conservative=rank(alternates.filter(c=>safer(c,moderate)&&c.price>=-275&&c.price<=-150&&c.modeled_probability>=.60&&c.probability_edge>=.005&&(c.price>=-250||c.modeled_probability>=.74)&&Math.abs(c.point-moderate.point)>=1))[0];
 const aggressive=rank(alternates.filter(c=>harder(c,moderate)&&c.price>=140&&c.modeled_probability>=.50&&c.probability_edge>=.005&&Math.abs(c.point-moderate.point)>=1))[0];
 return {CONSERVATIVE:conservative?receipt(game,conservative):NO(alternatesAvailable?"NO_QUALIFYING_LINE":"ALTERNATES_UNAVAILABLE"),MODERATE:receipt(game,moderate),AGGRESSIVE:aggressive?receipt(game,aggressive):NO(alternatesAvailable?"NO_QUALIFYING_LINE":"ALTERNATES_UNAVAILABLE")};
}
