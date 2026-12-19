import type { DashboardGame, AlternateLinesSnapshot } from "@/lib/types";
import { modeledProbability, pointEdge, probabilityEdge, round, type MarketKind, type MarketSide } from "@/lib/model/math";

const validAmericanPrice=(v:any)=>{if(v===null||v===undefined||v==="")return false;const n=Number(v);return Number.isFinite(n)&&(n<=-100||n>=100);};
const norm=(s:string)=>s.toLowerCase().replace(/[^a-z0-9]/g,"").replace("laclippers","losangelesclippers");
export type Candidate={market:MarketKind;side:MarketSide;team:string|null;point:number;price:number;sportsbook:string;bookmaker_key:string|null;line_type:"BOOK_QUOTE"|"ALTERNATE";modeled_probability:number;implied_probability:number;probability_edge:number;model_edge_points:number};

function candidate(game:DashboardGame, market:MarketKind, side:MarketSide, team:string|null, point:number, price:number, sportsbook:string, bookmakerKey:string|null, lineType:"BOOK_QUOTE"|"ALTERNATE", modelMargin:number, modelTotal:number):Candidate{
 const probability=modeledProbability(market,side,point,modelMargin,modelTotal);
 return {market,side,team,point:round(point,2),price,sportsbook,bookmaker_key:bookmakerKey,line_type:lineType,modeled_probability:probability,implied_probability:price? (price<0?(-price)/((-price)+100):100/(price+100)):0,probability_edge:probabilityEdge(probability,price),model_edge_points:pointEdge(market,side,point,modelMargin,modelTotal)};
}
export function standardCandidates(game:DashboardGame, item:any, modelMargin:number, modelTotal:number){
 const out:Candidate[]=[];
 for(const b of item?.bookmakers??[]){
  for(const m of b.markets??[]){
   if(m.key==="spreads") for(const o of m.outcomes??[]){const p=Number(o.point),price=Number(o.price);if(!Number.isFinite(p)||!validAmericanPrice(o.price))continue;const home=norm(o.name??"")===norm(game.home_team);const away=norm(o.name??"")===norm(game.away_team);if(!home&&!away)continue;out.push(candidate(game,"SPREAD",home?"HOME":"AWAY",o.name,p,price,b.title??b.key,b.key??null,"BOOK_QUOTE",modelMargin,modelTotal));}
   if(m.key==="totals") for(const o of m.outcomes??[]){const p=Number(o.point),price=Number(o.price),s=String(o.name??"").toUpperCase();if(!Number.isFinite(p)||!validAmericanPrice(o.price)||!["OVER","UNDER"].includes(s))continue;out.push(candidate(game,"TOTAL",s as MarketSide,null,p,price,b.title??b.key,b.key??null,"BOOK_QUOTE",modelMargin,modelTotal));}
  }
 }
 return out;
}
export function alternateCandidates(game:DashboardGame, raw:any, modelMargin:number, modelTotal:number){
 const out:Candidate[]=[]; if(!raw||raw.error)return out;
 for(const b of raw?.bookmakers??[]) for(const m of b.markets??[]){
  if(!["alternate_spreads","alternate_totals"].includes(m.key))continue;
  for(const o of m.outcomes??[]){const p=Number(o.point),price=Number(o.price);if(!Number.isFinite(p)||!validAmericanPrice(o.price))continue;if(m.key==="alternate_spreads"){const home=norm(o.name??"")===norm(game.home_team),away=norm(o.name??"")===norm(game.away_team);if(!home&&!away)continue;out.push(candidate(game,"SPREAD",home?"HOME":"AWAY",o.name,p,price,b.title??b.key,b.key??null,"ALTERNATE",modelMargin,modelTotal));}else{const s=String(o.name??"").toUpperCase();if(!["OVER","UNDER"].includes(s))continue;out.push(candidate(game,"TOTAL",s as MarketSide,null,p,price,b.title??b.key,b.key??null,"ALTERNATE",modelMargin,modelTotal));}}
 }
 return out;
}
export function normalizeAlternates(game:DashboardGame, raw:any, modelMargin:number, modelTotal:number,eventId:string|null):AlternateLinesSnapshot{
 if(!raw||raw.error) return {available:false,status:"ALTERNATES_UNAVAILABLE",event_id:eventId,spread_count:0,total_count:0,best_spread:null,best_total:null,spreads:[],totals:[]};
 const cs=alternateCandidates(game,raw,modelMargin,modelTotal); const spreads=cs.filter(c=>c.market==="SPREAD"),totals=cs.filter(c=>c.market==="TOTAL");
 const map=(c:Candidate)=>({market:c.market,side:c.side,team:c.team,point:c.point,price:c.price,sportsbook:c.sportsbook,bookmaker_key:c.bookmaker_key,model_edge:c.probability_edge*100,model_edge_points:c.model_edge_points,modeled_probability:c.modeled_probability,implied_probability:c.implied_probability,probability_edge:c.probability_edge});
 const s=spreads.map(map),t=totals.map(map); const best=(xs:any[])=>xs.length?[...xs].sort((a,b)=>b.probability_edge-a.probability_edge)[0]:null;
 return {available:cs.length>0,status:cs.length?"AVAILABLE":"AVAILABLE_EMPTY",event_id:eventId,spreads_available:s.length>0,totals_available:t.length>0,spread_count:s.length,total_count:t.length,spread_bookmaker_count:new Set(spreads.map(x=>x.bookmaker_key)).size,total_bookmaker_count:new Set(totals.map(x=>x.bookmaker_key)).size,best_spread:best(s),best_total:best(t),spreads:s,totals:t};
}
