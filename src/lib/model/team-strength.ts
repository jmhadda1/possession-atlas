export type StrengthProfile={games:number;ppg:number;papg:number;margin:number;last10Ppg:number;last10Papg:number;last10Margin:number;restDays:number|null};
export type StrengthProjection={awayScore:number;homeScore:number;homeMargin:number;total:number;diagnostics:{awayPower:number;homePower:number;powerMargin:number;matchupMargin:number;restAdjustment:number;reliabilityAway:number;reliabilityHome:number;awayScoringEnv:number;homeScoringEnv:number;environmentTotal:number;recentTotalSignal:number;varianceExpansion:number;awayExpected:number;homeExpected:number;leaguePpg:number}};
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
export const DEFAULT_LEAGUE_PPG=114.5;
const power=(p:StrengthProfile)=>{const reliability=clamp(p.games/(p.games+6),0,1);const recentWeight=clamp(.12+(1-reliability)*.10,.12,.22);return {rating:reliability*((1-recentWeight)*p.margin+recentWeight*p.last10Margin),reliability};};
const scoreReliability=(games:number)=>clamp(games/(games+10),0,1);
function expectedTeamPoints(off:StrengthProfile,def:StrengthProfile,leaguePpg:number){
 const rel=Math.min(scoreReliability(off.games),scoreReliability(def.games));
 const recentWeight=clamp(.10+(1-rel)*.08,.10,.18);
 const offense=(1-recentWeight)*off.ppg+recentWeight*off.last10Ppg;
 const allowed=(1-recentWeight)*def.papg+recentWeight*def.last10Papg;
 // Additive league-relative matchup with sample-size shrinkage. Coefficients sum to 1,
 // preserving real scoring-environment variance without V2.4.4's >2x amplification.
 return leaguePpg+rel*((offense-leaguePpg)*.55+(allowed-leaguePpg)*.45);
}
export function projectTeamStrength(away:StrengthProfile,home:StrengthProfile,leaguePpg=DEFAULT_LEAGUE_PPG):StrengthProjection{
 const a=power(away),h=power(home);const awayExpected=expectedTeamPoints(away,home,leaguePpg),homeExpected=expectedTeamPoints(home,away,leaguePpg);
 const awayScoringEnv=((away.ppg+away.papg)/2)-leaguePpg,homeScoringEnv=((home.ppg+home.papg)/2)-leaguePpg;
 const rel=Math.min(scoreReliability(away.games),scoreReliability(home.games));
 const recentEnvironment=(away.last10Ppg+away.last10Papg+home.last10Ppg+home.last10Papg)/4;
 const recentTotalSignal=rel*(recentEnvironment-leaguePpg)*.30;
 // Small deterministic variance restoration only; no final cap. Extreme realistic inputs can
 // still reach 240/250+, but ordinary deviations are not mechanically doubled.
 const varianceExpansion=rel*(awayScoringEnv+homeScoringEnv)*.18+recentTotalSignal;
 const environmentTotal=awayExpected+homeExpected,total=environmentTotal+varianceExpansion;
 const HOME_COURT=2.2,restRaw=(home.restDays??1)-(away.restDays??1),restAdjustment=clamp(restRaw*.30,-1.2,1.2);
 const powerMargin=(h.rating-a.rating)+HOME_COURT+restAdjustment,matchupMargin=(homeExpected-awayExpected)+HOME_COURT+restAdjustment;
 let homeMargin=.82*powerMargin+.18*matchupMargin;if(Math.sign(powerMargin)===Math.sign(matchupMargin)&&Math.abs(powerMargin)>=8)homeMargin=Math.sign(powerMargin)*Math.max(Math.abs(homeMargin),Math.abs(powerMargin)*.92);
 return {awayScore:(total-homeMargin)/2,homeScore:(total+homeMargin)/2,homeMargin,total,diagnostics:{awayPower:a.rating,homePower:h.rating,powerMargin,matchupMargin,restAdjustment,reliabilityAway:a.reliability,reliabilityHome:h.reliability,awayScoringEnv,homeScoringEnv,environmentTotal,recentTotalSignal,varianceExpansion,awayExpected,homeExpected,leaguePpg}};
}
