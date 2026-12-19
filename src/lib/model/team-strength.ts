export type StrengthProfile={
  games:number;ppg:number;papg:number;margin:number;
  last10Ppg:number;last10Papg:number;last10Margin:number;
  restDays:number|null;
};
export type StrengthProjection={
  awayScore:number;homeScore:number;homeMargin:number;total:number;
  diagnostics:{awayPower:number;homePower:number;powerMargin:number;matchupMargin:number;restAdjustment:number;reliabilityAway:number;reliabilityHome:number;awayScoringEnv:number;homeScoringEnv:number;environmentTotal:number;recentTotalSignal:number;varianceExpansion:number;awayExpected:number;homeExpected:number};
};
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
const LEAGUE_PPG=113.5;
const power=(p:StrengthProfile)=>{
  // Small samples still shrink materially; by 25-30 games we trust team identity much more.
  const reliability=clamp(p.games/(p.games+6),0,1);
  const recentWeight=clamp(.12+(1-reliability)*.10,.12,.22);
  return {rating:reliability*((1-recentWeight)*p.margin+recentWeight*p.last10Margin),reliability};
};
function recentWeight(p:StrengthProfile){return clamp(.18-(Math.min(p.games,30)/30)*.06,.12,.18);}
function expectedTeamPoints(off:StrengthProfile,def:StrengthProfile){
  const ow=recentWeight(off),dw=recentWeight(def);
  const offense=(1-ow)*off.ppg+ow*off.last10Ppg;
  const allowed=(1-dw)*def.papg+dw*def.last10Papg;
  // Additive league-relative matchup: unlike a 50/50 mean, strong offense + weak defense
  // can move well above league average and weak offense + strong defense can move below it.
  return LEAGUE_PPG+(offense-LEAGUE_PPG)*.72+(allowed-LEAGUE_PPG)*.58;
}
export function projectTeamStrength(away:StrengthProfile,home:StrengthProfile):StrengthProjection{
  const a=power(away),h=power(home);
  const awayExpected=expectedTeamPoints(away,home);
  const homeExpected=expectedTeamPoints(home,away);
  const awayScoringEnv=((away.ppg+away.papg)/2)-LEAGUE_PPG;
  const homeScoringEnv=((home.ppg+home.papg)/2)-LEAGUE_PPG;
  const seasonEnvironment=(away.ppg+away.papg+home.ppg+home.papg)/2;
  const recentEnvironment=(away.last10Ppg+away.last10Papg+home.last10Ppg+home.last10Papg)/2;
  // Restore variance that repeated averaging used to erase. This is deterministic and driven
  // only by team scoring environments; it has no market input and no arbitrary final cap.
  const environmentTotal=awayExpected+homeExpected;
  const recentTotalSignal=(recentEnvironment-2*LEAGUE_PPG)*.32;
  const environmentSignal=((seasonEnvironment-2*LEAGUE_PPG)*.42)+((awayScoringEnv+homeScoringEnv)*.30);
  const varianceExpansion=recentTotalSignal+environmentSignal;
  const total=environmentTotal+varianceExpansion;

  const HOME_COURT=2.2;
  const restRaw=(home.restDays??1)-(away.restDays??1);
  const restAdjustment=clamp(restRaw*.30,-1.2,1.2);
  const powerMargin=(h.rating-a.rating)+HOME_COURT+restAdjustment;
  const matchupMargin=(homeExpected-awayExpected)+HOME_COURT+restAdjustment;
  let homeMargin=.82*powerMargin+.18*matchupMargin;
  if(Math.sign(powerMargin)===Math.sign(matchupMargin)&&Math.abs(powerMargin)>=8){
    homeMargin=Math.sign(powerMargin)*Math.max(Math.abs(homeMargin),Math.abs(powerMargin)*.92);
  }
  // Intentionally no final margin or total cap. Extreme-but-plausible NBA matchups are valid.
  return {awayScore:(total-homeMargin)/2,homeScore:(total+homeMargin)/2,homeMargin,total,
    diagnostics:{awayPower:a.rating,homePower:h.rating,powerMargin,matchupMargin,restAdjustment,reliabilityAway:a.reliability,reliabilityHome:h.reliability,awayScoringEnv,homeScoringEnv,environmentTotal,recentTotalSignal,varianceExpansion,awayExpected,homeExpected}};
}
