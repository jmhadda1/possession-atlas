import type { DashboardGame, DashboardSnapshot, RiskProfileKey, InjurySide } from "@/lib/types";
import { loadProviderData } from "@/lib/db/provider-cache";
import { getEspnInjuries } from "@/lib/providers/espn-injuries";
import { standardCandidates, alternateCandidates, normalizeAlternates } from "@/lib/model/market";
import { chooseProfiles } from "@/lib/model/profiles";
import { teamInjuryImpact } from "@/lib/model/injury-impact";
import { projectTeamStrength } from "@/lib/model/team-strength";
import { buildRotationContext } from "@/lib/model/rotation-context";
import { nbaSeasonEndYear } from "@/lib/model/season";

const ESPN_TEAM_SCHEDULE = "https://site.api.espn.com/apis/site/v2/sports/basketball/nba/teams";

type TeamGame = { id:string; date:string; homeAway:string; pf:number; pa:number; opponentWinPct:number|null };
type TeamProfile = { games:number; ppg:number; papg:number; margin:number; last10Ppg:number; last10Papg:number; last10Margin:number; restDays:number|null; seasonSos:number; last10Sos:number; adjustedMargin:number; adjustedLast10Margin:number; homeMargin:number; roadMargin:number; recentGameIds:string[] };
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
    const recordText=String(o?.records?.[0]?.summary??o?.records?.find?.((r:any)=>r?.type==="total")?.summary??"");
    const m=recordText.match(/(\d+)\s*-\s*(\d+)/); const opponentWinPct=m?(Number(m[1])/(Number(m[1])+Number(m[2])||1)):null;
    out.push({id:String(event.id??""),date:event.date,homeAway:t.homeAway,pf,pa,opponentWinPct});
  }
  return out.sort((a,b)=>+new Date(a.date)-+new Date(b.date));
}

function profile(games:TeamGame[], now:string):TeamProfile{
  const last10=games.slice(-10);
  const last=games.at(-1)?.date;
  const restDays=last?Math.max(0,Math.floor((+new Date(now)-+new Date(last))/86400000)-1):null;
  const margin=avg(games.map(g=>g.pf-g.pa)),last10Margin=avg(last10.map(g=>g.pf-g.pa));
  const seasonSos=avg(games.map(g=>g.opponentWinPct).filter((x):x is number=>x!==null)); const last10Sos=avg(last10.map(g=>g.opponentWinPct).filter((x):x is number=>x!==null));
  // Opponent-record adjustment: .500 is neutral; +/- .100 schedule strength moves rating ~0.8 pts.
  const adjustedMargin=margin+(seasonSos?seasonSos-.5:0)*8; const adjustedLast10Margin=last10Margin+(last10Sos?last10Sos-.5:0)*10;
  const homeGames=games.filter(g=>g.homeAway==="home"),roadGames=games.filter(g=>g.homeAway==="away");
  return {games:games.length,ppg:round(avg(games.map(g=>g.pf))),papg:round(avg(games.map(g=>g.pa))),margin:round(margin),last10Ppg:round(avg(last10.map(g=>g.pf))),last10Papg:round(avg(last10.map(g=>g.pa))),last10Margin:round(last10Margin),restDays,seasonSos:round(seasonSos,3),last10Sos:round(last10Sos,3),adjustedMargin:round(adjustedMargin),adjustedLast10Margin:round(adjustedLast10Margin),homeMargin:round(avg(homeGames.map(g=>g.pf-g.pa))),roadMargin:round(avg(roadGames.map(g=>g.pf-g.pa))),recentGameIds:last10.map(g=>g.id).filter(Boolean)};
}

async function teamProfile(teamId:string, gameTime:string):Promise<TeamProfile>{
  const year=nbaSeasonEndYear(gameTime);
  const current=await fetchJson(`${ESPN_TEAM_SCHEDULE}/${teamId}/schedule?season=${year}`,1800);
  const games=parseGames(current,teamId);
  if(games.length>=8) return profile(games,gameTime);
  const prev=await fetchJson(`${ESPN_TEAM_SCHEDULE}/${teamId}/schedule?season=${year-1}`,86400).catch(()=>null);
  const previous=prev?parseGames(prev,teamId).slice(-12):[];
  return profile([...previous,...games],gameTime);
}

function median(xs:number[]){ if(!xs.length)return null; const a=[...xs].sort((x,y)=>x-y),m=Math.floor(a.length/2); return a.length%2?a[m]:(a[m-1]+a[m])/2; }
function marketSummary(game:DashboardGame,item:any){
 const spreads:number[]=[],totals:number[]=[],books:string[]=[];
 for(const b of item?.bookmakers??[]){const sm=b.markets?.find((m:any)=>m.key==="spreads"),tm=b.markets?.find((m:any)=>m.key==="totals");const hp=sm?.outcomes?.find((o:any)=>norm(o.name??"")===norm(game.home_team))?.point,tp=tm?.outcomes?.find((o:any)=>String(o.name).toLowerCase()==="over")?.point;if(Number.isFinite(Number(hp)))spreads.push(Number(hp));if(Number.isFinite(Number(tp)))totals.push(Number(tp));if(sm||tm)books.push(b.title??b.key);}
 return {homeSpread:median(spreads),total:median(totals),provider:books.length?`${books.length}-book consensus`:null,books:[...new Set(books)]};
}

const TEAM_ABBREV:Record<string,string>={"atlanta hawks":"ATL","boston celtics":"BOS","brooklyn nets":"BKN","charlotte hornets":"CHA","chicago bulls":"CHI","cleveland cavaliers":"CLE","dallas mavericks":"DAL","denver nuggets":"DEN","detroit pistons":"DET","golden state warriors":"GSW","houston rockets":"HOU","indiana pacers":"IND","la clippers":"LAC","los angeles clippers":"LAC","los angeles lakers":"LAL","memphis grizzlies":"MEM","miami heat":"MIA","milwaukee bucks":"MIL","minnesota timberwolves":"MIN","new orleans pelicans":"NOP","new york knicks":"NYK","oklahoma city thunder":"OKC","orlando magic":"ORL","philadelphia 76ers":"PHI","phoenix suns":"PHX","portland trail blazers":"POR","sacramento kings":"SAC","san antonio spurs":"SAS","toronto raptors":"TOR","utah jazz":"UTA","washington wizards":"WAS"};
function injurySide(team:string, rows:any[]|null, source:string, status:string, impacts?:{players:Array<{player:string;points:number;impact_score:number|null}>;points:number}):InjurySide{
 if(status==="UNAVAILABLE"||rows===null) return {out:0,uncertain:0,detail:{data_status:"UNAVAILABLE",source} as any};
 const abbr=TEAM_ABBREV[team.toLowerCase()]??""; const matching=rows.filter(r=>norm(r.team??"")===norm(team)||String(r.team_abbrev??r.team??"").toUpperCase()===abbr);
 const out=matching.filter(r=>/out|inactive/i.test(r.status??"")); const uncertain=matching.filter(r=>/questionable|doubtful|day.to.day|uncertain/i.test(r.status??""));
 const map=(r:any)=>{const player=r.player_name??r.name??null;const hit=impacts?.players.find(p=>norm(p.player)===norm(String(player??"")));return {player,team,status:r.status??null,injury_type:r.injury??null,return_date:r.expected_return??null,injury_impact:hit?.points??0,impact_score:hit?.impact_score??null};};
 return {out:out.length,uncertain:uncertain.length,detail:{team,confirmed_out:out.map(map),uncertain_players:uncertain.map(map),data_status:matching.length?"AVAILABLE":"AVAILABLE_EMPTY",source} as any};
}
function espnPretipCandidates(game:DashboardGame, modelMargin:number, modelTotal:number){
 const e=(game as any).__espn_market; if(!e||+new Date(game.commence_time??0)<=Date.now())return [];
 const fake:any={bookmakers:[{title:e.provider??"DraftKings via ESPN",key:"espn",markets:[]}]}; const markets=fake.bookmakers[0].markets;
 const homePoint=Number(e.home?.spread??e.spread), awayPoint=Number(e.away?.spread); const hp=e.home?.spreadOdds??e.home?.odds,ap=e.away?.spreadOdds??e.away?.odds;
 if(Number.isFinite(homePoint)&&hp!=null&&ap!=null){markets.push({key:"spreads",outcomes:[{name:game.home_team,point:homePoint,price:hp},{name:game.away_team,point:Number.isFinite(awayPoint)?awayPoint:-homePoint,price:ap}]});}
 const total=Number(e.overUnder),op=e.overOdds,up=e.underOdds; if(Number.isFinite(total)&&op!=null&&up!=null)markets.push({key:"totals",outcomes:[{name:"Over",point:total,price:op},{name:"Under",point:total,price:up}]});
 return standardCandidates(game,fake,modelMargin,modelTotal);
}

export async function enrichWithMorningModel(games:DashboardGame[], snapshotType:"MODEL_OPEN"|"MORNING"|"AFTERNOON"|"PRETIP"="MORNING"):Promise<DashboardGame[]>{
 const forecastOnly=snapshotType==="MODEL_OPEN";
 const provider=forecastOnly?{odds:[],alternates:{},injuries:null,oddsFetchedAt:null,alternatesFetchedAt:null}:await loadProviderData(snapshotType==="MORNING"?"10AM":snapshotType==="AFTERNOON"?"4PM":undefined); const allMarkets=provider.odds;
 const espnInj=await getEspnInjuries({fresh:snapshotType==="PRETIP"});
 const injuryRows=espnInj.status!=="UNAVAILABLE"?espnInj.rows:provider.injuries; const injurySource=espnInj.status!=="UNAVAILABLE"?"ESPN":provider.injuries?"DUNKAPI":"UNAVAILABLE"; const injuryStatus=espnInj.status!=="UNAVAILABLE"?espnInj.status:provider.injuries?"AVAILABLE":"UNAVAILABLE";
 return Promise.all(games.map(async game=>{
  const ids=(game as any).__team_ids as {away?:string;home?:string}|undefined; if(!ids?.away||!ids?.home)return game;
  try{
   const [away,home]=await Promise.all([teamProfile(ids.away,game.commence_time??new Date().toISOString()),teamProfile(ids.home,game.commence_time??new Date().toISOString())]);
   const strength=projectTeamStrength(away,home);
   let awayScore=strength.awayScore,homeScore=strength.homeScore;
   const baseAwayScore=awayScore,baseHomeScore=homeScore;
   const injuryNames=(team:string)=>{const ab=TEAM_ABBREV[team.toLowerCase()]??"";return (injuryRows??[]).filter((r:any)=>norm(r.team??"")===norm(team)||String(r.team_abbrev??r.team??"").toUpperCase()===ab).filter((r:any)=>/out|inactive|doubtful|questionable|day.to.day|uncertain/i.test(r.status??"")).map((r:any)=>String(r.player_name??r.name??"Unknown"));};
   const [awayRotation,homeRotation]=await Promise.all([buildRotationContext(away.recentGameIds,TEAM_ABBREV[game.away_team.toLowerCase()]??"",injuryNames(game.away_team)),buildRotationContext(home.recentGameIds,TEAM_ABBREV[game.home_team.toLowerCase()]??"",injuryNames(game.home_team))]);
   const awayImpact=teamInjuryImpact(injuryRows,game.away_team,TEAM_ABBREV[game.away_team.toLowerCase()]??"",awayRotation); const homeImpact=teamInjuryImpact(injuryRows,game.home_team,TEAM_ABBREV[game.home_team.toLowerCase()]??"",homeRotation);
   // Injuries move relative team strength more than game scoring. Replacement players absorb possessions,
   // so only 35% of combined absence impact reduces the total while the differential remains meaningful.
   const injuryMarginDelta=awayImpact.points-homeImpact.points; const injuryTotalPenalty=(awayImpact.points+homeImpact.points)*.28;
   const adjustedMargin=strength.homeMargin+injuryMarginDelta; const adjustedTotal=strength.total-injuryTotalPenalty;
   awayScore=(adjustedTotal-adjustedMargin)/2; homeScore=(adjustedTotal+adjustedMargin)/2;
   const margin=homeScore-awayScore,total=homeScore+awayScore,sample=Math.min(away.games,home.games),rest=(home.restDays??1)-(away.restDays??1),confidence=clamp(52+Math.min(sample,30)*.7-Math.abs(rest)*1.0-(awayImpact.points+homeImpact.points)*.25,46,80);
   const oddsItem=allMarkets.find((x:any)=>norm(x.home_team??"")===norm(game.home_team)&&norm(x.away_team??"")===norm(game.away_team)); const summary=marketSummary(game,oddsItem); const altRaw=oddsItem?provider.alternates?.[oddsItem.id]:null;
   const normalizedAlts=normalizeAlternates(game,altRaw,margin,total,oddsItem?.id??null); let standards=standardCandidates(game,oddsItem,margin,total);
   if(snapshotType==="PRETIP"||!standards.length){const fresh=espnPretipCandidates(game,margin,total);if(fresh.length)standards=fresh;}
   let altCandidatesList=alternateCandidates(game,altRaw,margin,total);
   const totalDivergence=marketSummary(game,oddsItem).total===null?null:Math.abs(total-Number(marketSummary(game,oddsItem).total));
   // A very large total disagreement remains visible as a model opinion, but is not automatically
   // promoted into a betting signal while totals calibration is still being validated.
   if(totalDivergence!==null&&totalDivergence>=18){standards=standards.filter(c=>c.market!=="TOTAL");altCandidatesList=altCandidatesList.filter(c=>c.market!=="TOTAL");}
   else if(totalDivergence!==null&&totalDivergence>=12){standards=standards.filter(c=>c.market!=="TOTAL"||c.probability_edge>=.12);altCandidatesList=altCandidatesList.filter(c=>c.market!=="TOTAL"||c.probability_edge>=.14);}
   const rp=forecastOnly?Object.fromEntries((["MODERATE","CONSERVATIVE","AGGRESSIVE"] as RiskProfileKey[]).map(k=>[k,{status:"WAIT_FOR_MARKET",actionable:false,market:null,wager:null,point:null,price:null,bookmaker:null,source:null,line_type:null,model_edge:null,probability_edge:null,model_edge_points:null,implied_probability:null,modeled_probability:null}])) as any:chooseProfiles(game,standards,altCandidatesList,normalizedAlts.available);
   const best=rp.MODERATE.actionable?rp.MODERATE:null; const espn=(game as any).__espn_market; const useEspnMarket=!forecastOnly&&(snapshotType==="PRETIP"||!oddsItem); const pretipSpread=useEspnMarket&&Number.isFinite(Number(espn?.home?.spread??espn?.spread))?Number(espn.home?.spread??espn.spread):null; const pretipTotal=useEspnMarket&&Number.isFinite(Number(espn?.overUnder))?Number(espn.overUnder):null; const marketProvider=useEspnMarket&&(pretipSpread!==null||pretipTotal!==null)?(espn?.provider??"DraftKings via ESPN"):summary.provider;
   const marketSpread=pretipSpread??summary.homeSpread,marketTotal=pretipTotal??summary.total;
   const snap:DashboardSnapshot={...game.latest,snapshot_id:`${snapshotType.toLowerCase()}-${game.game_id}`,timestamp:new Date().toISOString(),type:snapshotType,
    model:{away_score:round(awayScore),home_score:round(homeScore),home_margin:round(margin),away_margin:round(-margin),total:round(total),confidence:round(confidence),sample_confidence:sample>=20?"HIGH":sample>=10?"GOOD":sample>=5?"MEDIUM":"LOW"},
    market:{spread:marketSpread===null?null:{home_point:marketSpread,provider:marketProvider,source_type:useEspnMarket?"BOOK_QUOTE":"MEDIAN_OF_N",fetched_at:useEspnMarket?new Date().toISOString():provider.oddsFetchedAt},total:marketTotal===null?null:{point:marketTotal,provider:marketProvider,source_type:useEspnMarket?"BOOK_QUOTE":"MEDIAN_OF_N",fetched_at:useEspnMarket?new Date().toISOString():provider.oddsFetchedAt},moneyline:null,edge_vs_best:null,home_spread:marketSpread,market_total:marketTotal,provider:marketProvider},
    alternate_lines:normalizedAlts,risk_profiles:rp,
    analyst:{selected_risk_profile:"MODERATE",recommendation:best?"BET":standards.length?"NO_BET":"WAIT_FOR_UPDATE",market:best?.market??null,side:best?.wager??null,line:best?.point??null,edge:best?.model_edge_points??null,confidence:confidence>=68?"HIGH":confidence>=58?"MEDIUM":"LOW",reasoning:best?`Deterministic projection shows a ${best.model_edge_points}-point cushion versus the selected line; probability advantage is ${best.model_edge} percentage points.`:"No market edge currently clears the selected risk threshold."},
    judge:{verdict:confidence>=55?"MODEL_READY":"LOW_CONFIDENCE",score:round(confidence,1),human_review:false},
    why_this_pick:[`Projected score: ${game.away_team} ${round(awayScore)} – ${game.home_team} ${round(homeScore)}.`,`Projection combines opponent-adjusted team strength, schedule-adjusted recent form, home/road context, rest, and replacement-adjusted injury impact.`,`Injury adjustment: ${game.away_team} -${awayImpact.points.toFixed(1)} pts; ${game.home_team} -${homeImpact.points.toFixed(1)} pts.`,marketProvider?`Market source: ${marketProvider}.`:`Sportsbook market unavailable; projection remains market-independent.`],
    injuries:{away:injurySide(game.away_team,injuryRows,injurySource,injuryStatus,awayImpact),home:injurySide(game.home_team,injuryRows,injurySource,injuryStatus,homeImpact)},
    warnings:[...(marketProvider?[]:["Sportsbook data unavailable; projection remains active without market edges."]),...(injuryStatus==="UNAVAILABLE"?["Injury data unavailable; no zero-injury assumption was made."]:[]),...(totalDivergence!==null&&totalDivergence>=18?[`Extreme total divergence (${round(totalDivergence)} pts): totals wagers suppressed for model review.`]:totalDivergence!==null&&totalDivergence>=12?[`Large total divergence (${round(totalDivergence)} pts): stronger totals edge required.`]:[])],
    diagnostics:{team_profiles:{away,home},model_version:"POSSESSION_ATLAS_V2_5_2",schema_version:9,injury_source:injurySource,injury_fetched_at:espnInj.fetched_at,team_strength:strength.diagnostics,injury_adjustment:{base_projection:{away:round(baseAwayScore),home:round(baseHomeScore)},away:awayImpact,home:homeImpact,rotation:{away:awayRotation,home:homeRotation},adjusted_projection:{away:round(awayScore),home:round(homeScore)}},odds_fetched_at:provider.oddsFetchedAt,alternates_fetched_at:provider.alternatesFetchedAt,provider_slot:forecastOnly?"FREE_ONLY":snapshotType==="MORNING"?"10AM":snapshotType==="AFTERNOON"?"4PM":"LATEST",market_books:summary.books} as any};
   const recs=Object.fromEntries((Object.keys(rp) as RiskProfileKey[]).map(k=>[k,{morning:snapshotType==="MORNING"?rp[k]:null,latest:rp[k],latest_calculated:true,effective:rp[k],effective_source:snapshotType}])) as DashboardGame["profile_recommendations"];
   const clean={...game,latest_snapshot_type:snapshotType,latest:snap,snapshots:{...game.snapshots,...(snapshotType==="MORNING"?{morning:snap}:snapshotType==="AFTERNOON"?{pregame:snap}:snapshotType==="PRETIP"?{pretip:snap}:{})},profile_recommendations:recs,snapshot_count:1}; delete (clean as any).__team_ids;delete (clean as any).__espn_market;return clean;
  }catch(error){const clean={...game};delete (clean as any).__team_ids;clean.latest={...clean.latest,warnings:[...clean.latest.warnings,`Model data unavailable: ${error instanceof Error?error.message:"unknown error"}`]};return clean;}
 }));
}
