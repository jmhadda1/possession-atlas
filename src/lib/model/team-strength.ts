export type StrengthProfile={games:number;ppg:number;papg:number;margin:number;last10Ppg:number;last10Papg:number;last10Margin:number;restDays:number|null;seasonSos?:number;last10Sos?:number;adjustedMargin?:number;adjustedLast10Margin?:number;homeMargin?:number;roadMargin?:number};
export type StrengthProjection={awayScore:number;homeScore:number;homeMargin:number;total:number;diagnostics:{awayPower:number;homePower:number;powerMargin:number;matchupMargin:number;restAdjustment:number;reliabilityAway:number;reliabilityHome:number;awayScoringEnv:number;homeScoringEnv:number;environmentTotal:number;recentTotalSignal:number;varianceExpansion:number;awayExpected:number;homeExpected:number;leaguePpg:number;awaySeasonAdjusted:number;homeSeasonAdjusted:number;awayRecentAdjusted:number;homeRecentAdjusted:number;awayVenueMargin:number;homeVenueMargin:number;venueAdjustment:number;agreementAdjustment:number}};
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
export const DEFAULT_LEAGUE_PPG=114.5;
const seasonAdj=(p:StrengthProfile)=>p.adjustedMargin??p.margin;
const recentAdj=(p:StrengthProfile)=>p.adjustedLast10Margin??p.last10Margin;
const power=(p:StrengthProfile)=>{const reliability=clamp(p.games/(p.games+6),0,1);const recentWeight=clamp(.12+(1-reliability)*.10,.12,.22);return {rating:reliability*((1-recentWeight)*seasonAdj(p)+recentWeight*recentAdj(p)),reliability};};
const scoreReliability=(games:number)=>clamp(games/(games+10),0,1);
function expectedTeamPoints(off:StrengthProfile,def:StrengthProfile,leaguePpg:number){
 const rel=Math.min(scoreReliability(off.games),scoreReliability(def.games));
 const recentWeight=clamp(.10+(1-rel)*.08,.10,.18);
 const offense=(1-recentWeight)*off.ppg+recentWeight*off.last10Ppg;
 const allowed=(1-recentWeight)*def.papg+recentWeight*def.last10Papg;
 return leaguePpg+rel*((offense-leaguePpg)*.55+(allowed-leaguePpg)*.45);
}
export function projectTeamStrength(away:StrengthProfile,home:StrengthProfile,leaguePpg=DEFAULT_LEAGUE_PPG):StrengthProjection{
 const a=power(away),h=power(home);const awayExpected=expectedTeamPoints(away,home,leaguePpg),homeExpected=expectedTeamPoints(home,away,leaguePpg);
 // TOTAL ENGINE IS V2.5-FROZEN. Margin-only context below must not change these lines.
 const awayScoringEnv=((away.ppg+away.papg)/2)-leaguePpg,homeScoringEnv=((home.ppg+home.papg)/2)-leaguePpg;
 const rel=Math.min(scoreReliability(away.games),scoreReliability(home.games));
 const recentEnvironment=(away.last10Ppg+away.last10Papg+home.last10Ppg+home.last10Papg)/4;
 const recentTotalSignal=rel*(recentEnvironment-leaguePpg)*.30;
 const varianceExpansion=rel*(awayScoringEnv+homeScoringEnv)*.18+recentTotalSignal;
 const environmentTotal=awayExpected+homeExpected,total=environmentTotal+varianceExpansion;
 const HOME_COURT=2.2,restRaw=(home.restDays??1)-(away.restDays??1),restAdjustment=clamp(restRaw*.30,-1.2,1.2);
 const awayVenue=away.roadMargin??seasonAdj(away),homeVenue=home.homeMargin??seasonAdj(home);
 // Venue form is contextual, not a replacement for season strength. Reliability prevents tiny splits from dominating.
 const venueReliability=clamp(Math.min(away.games,home.games)/30,0,.85);
 const venueRaw=(homeVenue-seasonAdj(home))-(awayVenue-seasonAdj(away));
 const venueAdjustment=clamp(venueRaw*.22*venueReliability,-2.5,2.5);
 const powerMargin=(h.rating-a.rating)+HOME_COURT+restAdjustment+venueAdjustment;
 const matchupMargin=(homeExpected-awayExpected)+HOME_COURT+restAdjustment;
 let homeMargin=.84*powerMargin+.16*matchupMargin;
 // When season-adjusted, recent-adjusted and venue signals agree, stop repeatedly shrinking a real mismatch.
 const seasonSignal=seasonAdj(home)-seasonAdj(away),recentSignal=recentAdj(home)-recentAdj(away),venueSignal=homeVenue-awayVenue;
 const signs=[seasonSignal,recentSignal,venueSignal].filter(x=>Math.abs(x)>=1).map(Math.sign);
 let agreementAdjustment=0;
 if(signs.length>=2&&signs.every(s=>s===signs[0])){
   const magnitude=(Math.abs(seasonSignal)+Math.abs(recentSignal)+Math.abs(venueSignal))/3;
   agreementAdjustment=signs[0]*clamp((magnitude-4)*.10,0,2.25);
   homeMargin+=agreementAdjustment;
 }
 if(Math.sign(powerMargin)===Math.sign(matchupMargin)&&Math.abs(powerMargin)>=8)homeMargin=Math.sign(powerMargin)*Math.max(Math.abs(homeMargin),Math.abs(powerMargin)*.94);
 return {awayScore:(total-homeMargin)/2,homeScore:(total+homeMargin)/2,homeMargin,total,diagnostics:{awayPower:a.rating,homePower:h.rating,powerMargin,matchupMargin,restAdjustment,reliabilityAway:a.reliability,reliabilityHome:h.reliability,awayScoringEnv,homeScoringEnv,environmentTotal,recentTotalSignal,varianceExpansion,awayExpected,homeExpected,leaguePpg,awaySeasonAdjusted:seasonAdj(away),homeSeasonAdjusted:seasonAdj(home),awayRecentAdjusted:recentAdj(away),homeRecentAdjusted:recentAdj(home),awayVenueMargin:awayVenue,homeVenueMargin:homeVenue,venueAdjustment,agreementAdjustment}};
}
