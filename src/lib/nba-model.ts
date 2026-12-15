import type { DashboardGame, DashboardSnapshot, RiskProfileKey, RiskWager, InjurySide } from "@/lib/types";
import type { DunkInjury } from "@/lib/providers/dunk";
import { loadProviderData } from "@/lib/db/provider-cache";

const ESPN_TEAM_SCHEDULE = "https://site.api.espn.com/apis/site/v2/sports/basketball/nba/teams";

type TeamGame = { date:string; homeAway:string; pf:number; pa:number };
type TeamProfile = { games:number; ppg:number; papg:number; margin:number; last5Ppg:number; last5Papg:number; restDays:number|null };
type Market = { homeSpread:number|null; total:number|null; provider:string|null };

const avg=(xs:number[])=>xs.length?xs.reduce((a,b)=>a+b,0)/xs.length:0;
const round=(n:number,d=1)=>Number(n.toFixed(d));
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
const norm=(s:string)=>s.toLowerCase().replace(/[^a-z0-9]/g,"").replace("laclippers","losangelesclippers");

async function fetchJson(url:string, revalidate=1800){
  const r=await fetch(url,{headers:{Accept:"application/json"},next:{revalidate}});
  if(!r.ok) throw new Error(`${new URL(url).hostname} returned ${r.status}`);
  return r.json();
}

function parseGames(payload:any, teamId:string):TeamGame[]{
  const out:TeamGame[]=[];
  for(const event of payload?.events??[]){
    const c=event?.competitions?.[0];
    if(c?.status?.type?.state!=="post") continue;
    const teams=c.competitors??[];
    const t=teams.find((x:any)=>String(x?.team?.id)===String(teamId));
    const o=teams.find((x:any)=>String(x?.team?.id)!==String(teamId));
    const pf=Number(t?.score?.value??t?.score), pa=Number(o?.score?.value??o?.score);
    if(!Number.isFinite(pf)||!Number.isFinite(pa)) continue;
    out.push({date:event.date,homeAway:t.homeAway,pf,pa});
  }
  return out.sort((a,b)=>+new Date(a.date)-+new Date(b.date));
}

function profile(games:TeamGame[], now:string):TeamProfile{
  const last5=games.slice(-5);
  const last=games.at(-1)?.date;
  const restDays=last?Math.max(0,Math.floor((+new Date(now)-+new Date(last))/86400000)-1):null;
  return {games:games.length,ppg:round(avg(games.map(g=>g.pf))),papg:round(avg(games.map(g=>g.pa))),margin:round(avg(games.map(g=>g.pf-g.pa))),last5Ppg:round(avg(last5.map(g=>g.pf))),last5Papg:round(avg(last5.map(g=>g.pa))),restDays};
}

async function teamProfile(teamId:string, gameTime:string):Promise<TeamProfile>{
  const year=new Date(gameTime).getUTCFullYear()+1;
  const current=await fetchJson(`${ESPN_TEAM_SCHEDULE}/${teamId}/schedule?season=${year}`,1800);
  const games=parseGames(current,teamId);
  if(games.length>=8) return profile(games,gameTime);
  const prev=await fetchJson(`${ESPN_TEAM_SCHEDULE}/${teamId}/schedule?season=${year-1}`,86400).catch(()=>null);
  const previous=prev?parseGames(prev,teamId).slice(-12):[];
  return profile([...previous,...games],gameTime);
}

function median(xs:number[]){ if(!xs.length)return null; const a=[...xs].sort((x,y)=>x-y),m=Math.floor(a.length/2); return a.length%2?a[m]:(a[m-1]+a[m])/2; }
function marketFor(game:DashboardGame, all:any[]):Market{
  const item=all.find(x=>norm(x.home_team??"")===norm(game.home_team)&&norm(x.away_team??"")===norm(game.away_team));
  if(!item) return {homeSpread:null,total:null,provider:null};
  const spreads:number[]=[], totals:number[]=[], books:string[]=[];
  for(const b of item.bookmakers??[]){const sm=b.markets?.find((m:any)=>m.key==="spreads"),tm=b.markets?.find((m:any)=>m.key==="totals");const hp=sm?.outcomes?.find((o:any)=>norm(o.name??"")===norm(game.home_team))?.point,tp=tm?.outcomes?.find((o:any)=>String(o.name).toLowerCase()==="over")?.point;if(Number.isFinite(Number(hp)))spreads.push(Number(hp));if(Number.isFinite(Number(tp)))totals.push(Number(tp));if(sm||tm)books.push(b.title??b.key);}
  return {homeSpread:median(spreads),total:median(totals),provider:books.length?`${books.length} books`:null};
}

function americanImplied(price:number){return price<0?(-price)/((-price)+100):100/(price+100);}
function normalCdf(x:number){const t=1/(1+.2316419*Math.abs(x));const d=.3989423*Math.exp(-x*x/2);let p=1-d*t*(.3193815+t*(-.3565638+t*(1.781478+t*(-1.821256+t*1.330274))));return x>=0?p:1-p;}
function probabilityFor(market:string,side:string,point:number,modelMargin:number,modelTotal:number){const sd=market==="SPREAD"?12:18;if(market==="SPREAD"){const home=/home/i.test(side);const threshold=home?-point:point;const mean=home?modelMargin:-modelMargin;return 1-normalCdf((threshold-mean)/sd);}const over=/over/i.test(side);return over?1-normalCdf((point-modelTotal)/sd):normalCdf((point-modelTotal)/sd);}
function altCandidates(game:DashboardGame, raw:any, modelMargin:number, modelTotal:number){const out:any[]=[];for(const b of raw?.bookmakers??[]){for(const m of b.markets??[]){if(!["alternate_spreads","alternate_totals"].includes(m.key))continue;for(const o of m.outcomes??[]){const point=Number(o.point),price=Number(o.price);if(!Number.isFinite(point)||!Number.isFinite(price))continue;let market=m.key.includes("spread")?"SPREAD":"TOTAL",side="";if(market==="SPREAD")side=norm(o.name)===norm(game.home_team)?"HOME":"AWAY";else side=String(o.name).toUpperCase();const prob=probabilityFor(market,side,point,modelMargin,modelTotal),implied=americanImplied(price),value=prob-implied;out.push({market,side,team:market==="SPREAD"?(side==="HOME"?game.home_team:game.away_team):null,point,price,sportsbook:b.title??b.key,probability:prob,implied,value});}}}return out;}
function chooseProfiles(game:DashboardGame,modelMargin:number,modelTotal:number,m:Market,altRaw:any):Record<RiskProfileKey,RiskWager>{
 const candidates=altCandidates(game,altRaw,modelMargin,modelTotal);
 const standard:any[]=[]; if(m.homeSpread!==null){for(const side of ["HOME","AWAY"]){const point=side==="HOME"?m.homeSpread:-m.homeSpread;standard.push({market:"SPREAD",side,team:side==="HOME"?game.home_team:game.away_team,point,price:-110,sportsbook:"Consensus",probability:probabilityFor("SPREAD",side,point,modelMargin,modelTotal)});}} if(m.total!==null){for(const side of ["OVER","UNDER"])standard.push({market:"TOTAL",side,team:null,point:m.total,price:-110,sportsbook:"Consensus",probability:probabilityFor("TOTAL",side,m.total,modelMargin,modelTotal)});}
 for(const c of standard){c.implied=americanImplied(c.price);c.value=c.probability-c.implied;} const all=[...candidates,...standard];
 const pick=(xs:any[],status="BET")=>{const c=xs.sort((a,b)=>(b.value*100+b.probability)-(a.value*100+a.probability))[0];if(!c)return wager(all.length?"NO_QUALIFYING_LINE":"WAIT_FOR_MARKET",false,null,null,null,null);const text=c.market==="SPREAD"?`${c.team} ${c.point>0?"+":""}${round(c.point)}`:`${c.side[0]+c.side.slice(1).toLowerCase()} ${round(c.point)}`;return {status,actionable:true,market:c.market,wager:text,line_type:c.sportsbook==="Consensus"?"CONSENSUS":"ALTERNATE",point:round(c.point),price:c.price,bookmaker:c.sportsbook,model_edge:round(c.value*100,1)};};
 const conservative=pick(all.filter(c=>c.price>=-250&&c.price<=100&&c.probability>=.66&&c.value>=.015));
 const moderate=pick(all.filter(c=>c.price>=-160&&c.price<=130&&c.probability>=.55&&c.value>=.02));
 const aggressive=pick(all.filter(c=>c.price>=140&&c.probability>=.40&&c.value>=.025));
 return {CONSERVATIVE:conservative,MODERATE:moderate,AGGRESSIVE:aggressive};
}

const TEAM_ABBREV:Record<string,string>={"atlanta hawks":"ATL","boston celtics":"BOS","brooklyn nets":"BKN","charlotte hornets":"CHA","chicago bulls":"CHI","cleveland cavaliers":"CLE","dallas mavericks":"DAL","denver nuggets":"DEN","detroit pistons":"DET","golden state warriors":"GSW","houston rockets":"HOU","indiana pacers":"IND","la clippers":"LAC","los angeles clippers":"LAC","los angeles lakers":"LAL","memphis grizzlies":"MEM","miami heat":"MIA","milwaukee bucks":"MIL","minnesota timberwolves":"MIN","new orleans pelicans":"NOP","new york knicks":"NYK","oklahoma city thunder":"OKC","orlando magic":"ORL","philadelphia 76ers":"PHI","phoenix suns":"PHX","portland trail blazers":"POR","sacramento kings":"SAC","san antonio spurs":"SAS","toronto raptors":"TOR","utah jazz":"UTA","washington wizards":"WAS"};
function injurySide(team:string, rows:DunkInjury[]|null):InjurySide{
  if(rows===null) return {out:0,uncertain:0,detail:{data_status:"UNAVAILABLE"} as any};
  const abbr=TEAM_ABBREV[team.toLowerCase()]??"";
  const matching=rows.filter(r=>norm(r.team??"")===norm(team)||String(r.team_abbrev??r.team??"").toUpperCase()===abbr);
  const out=matching.filter(r=>/out|inactive/i.test(r.status??""));
  const uncertain=matching.filter(r=>/questionable|doubtful|day.to.day|uncertain/i.test(r.status??""));
  const map=(r:DunkInjury)=>({player:r.player_name??r.name??null,team,status:r.status??null,injury_type:r.injury??null,return_date:r.expected_return??null});
  return {out:out.length,uncertain:uncertain.length,detail:{team,confirmed_out:out.map(map),uncertain_players:uncertain.map(map),data_status:"AVAILABLE",source:"DUNKAPI"} as any};
}

function wager(status:string, actionable:boolean, market:string|null, wagerText:string|null, point:number|null, edge:number|null):RiskWager{
 return {status,actionable,market,wager:wagerText,line_type:point===null?null:"CONSENSUS",point,price:null,bookmaker:"Consensus",model_edge:edge};
}

export async function enrichWithMorningModel(games:DashboardGame[], snapshotType:"MORNING"|"AFTERNOON"|"PRETIP"="MORNING"):Promise<DashboardGame[]>{
  const provider=await loadProviderData(); const allMarkets=provider.odds; const injuryRows=provider.injuries;
  return Promise.all(games.map(async game=>{
    const ids=(game as any).__team_ids as {away?:string;home?:string}|undefined;
    if(!ids?.away||!ids?.home) return game;
    try{
      const [away,home]=await Promise.all([teamProfile(ids.away,game.commence_time??new Date().toISOString()),teamProfile(ids.home,game.commence_time??new Date().toISOString())]);
      // Blend season and recent form, then cross offense with opponent defense.
      const awayOff=.72*away.ppg+.28*away.last5Ppg, homeOff=.72*home.ppg+.28*home.last5Ppg;
      const awayDef=.72*away.papg+.28*away.last5Papg, homeDef=.72*home.papg+.28*home.last5Papg;
      let awayScore=(awayOff+homeDef)/2, homeScore=(homeOff+awayDef)/2+1.6;
      const rest=(home.restDays??1)-(away.restDays??1); homeScore+=clamp(rest*.35,-1.4,1.4); awayScore-=clamp(rest*.2,-.8,.8);
      const margin=homeScore-awayScore,total=homeScore+awayScore;
      const sample=Math.min(away.games,home.games); const confidence=clamp(52+Math.min(sample,30)*.7-Math.abs(rest)*1.2,48,78);
      let market=marketFor(game,allMarkets);
      const espn=(game as any).__espn_market; if(snapshotType==="PRETIP"&&espn&&+new Date(game.commence_time??0)>Date.now()){if(Number.isFinite(espn.overUnder))market={...market,total:espn.overUnder,provider:"DraftKings via ESPN"}; if(Number.isFinite(espn.spread))market={...market,homeSpread:espn.spread,provider:"DraftKings via ESPN"};}
      const oddsItem=allMarkets.find((x:any)=>norm(x.home_team??"")===norm(game.home_team)&&norm(x.away_team??"")===norm(game.away_team)); const altRaw=oddsItem?provider.alternates?.[oddsItem.id]:null; const rp=chooseProfiles(game,margin,total,market,altRaw);
      const best=rp.MODERATE.actionable?rp.MODERATE:rp.AGGRESSIVE.actionable?rp.AGGRESSIVE:null;
      const snap:DashboardSnapshot={...game.latest,snapshot_id:`${snapshotType.toLowerCase()}-${game.game_id}`,timestamp:new Date().toISOString(),type:snapshotType,
        model:{away_score:round(awayScore),home_score:round(homeScore),home_margin:round(margin),away_margin:round(-margin),total:round(total),confidence:round(confidence),sample_confidence:sample>=20?"HIGH":sample>=10?"GOOD":sample>=5?"MEDIUM":"LOW"},
        market:{spread:market.homeSpread===null?null:{home_point:market.homeSpread,provider:market.provider},total:market.total===null?null:{point:market.total,provider:market.provider},moneyline:null,edge_vs_best:null,home_spread:market.homeSpread,market_total:market.total,provider:market.provider},
        alternate_lines:altRaw?{available:true,status:"AVAILABLE",event_id:oddsItem?.id??null,raw:altRaw} as any:null,
        risk_profiles:rp,
        analyst:{selected_risk_profile:"MODERATE",recommendation:best?"BET":market.homeSpread===null&&market.total===null?"WAIT_FOR_UPDATE":"NO_BET",market:best?.market??null,side:best?.wager??null,line:best?.point??null,edge:best?.model_edge??null,confidence:confidence>=68?"HIGH":confidence>=58?"MEDIUM":"LOW",reasoning:best?`Deterministic projection shows a ${best.model_edge}-point edge versus the current consensus.`:"No market edge currently clears the selected risk threshold."},
        judge:{verdict:confidence>=55?"MODEL_READY":"LOW_CONFIDENCE",score:round(confidence,1),human_review:false},
        why_this_pick:[`Projected score: ${game.away_team} ${round(awayScore)} – ${game.home_team} ${round(homeScore)}.`,`Projection blends season scoring, recent form, opponent scoring allowed, home court, and rest.`,market.provider?`Market consensus built from ${market.provider}.`:`Sportsbook market unavailable; projection remains market-independent.`],
        injuries:{away:injurySide(game.away_team,injuryRows),home:injurySide(game.home_team,injuryRows)},
        warnings:[...(market.provider?[]:["Sportsbook data unavailable; projection remains active without market edges."]),...(injuryRows?[]:["Injury data unavailable; no zero-injury assumption was made."])],
        diagnostics:{team_profiles:{away,home},model_version:"POSSESSION_ATLAS_V2_1",injury_source:injuryRows?"DUNKAPI":"UNAVAILABLE"} as any};
      const recs=Object.fromEntries((Object.keys(rp) as RiskProfileKey[]).map(k=>[k,{morning:snapshotType==="MORNING"?rp[k]:null,latest:rp[k],latest_calculated:true,effective:rp[k],effective_source:snapshotType}])) as DashboardGame["profile_recommendations"];
      const clean={...game,latest_snapshot_type:snapshotType,latest:snap,snapshots:{...game.snapshots,...(snapshotType==="MORNING"?{morning:snap}:snapshotType==="AFTERNOON"?{pregame:snap}:{pretip:snap})},profile_recommendations:recs,snapshot_count:1};
      delete (clean as any).__team_ids; delete (clean as any).__espn_market; return clean;
    }catch(error){
      const clean={...game}; delete (clean as any).__team_ids;
      clean.latest={...clean.latest,warnings:[...clean.latest.warnings,`Model data unavailable: ${error instanceof Error?error.message:"unknown error"}`]}; return clean;
    }
  }));
}
