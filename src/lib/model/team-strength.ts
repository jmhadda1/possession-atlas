export type StrengthProfile={
  games:number;ppg:number;papg:number;margin:number;
  last10Ppg:number;last10Papg:number;last10Margin:number;
  restDays:number|null;
};
export type StrengthProjection={
  awayScore:number;homeScore:number;homeMargin:number;total:number;
  diagnostics:{awayPower:number;homePower:number;powerMargin:number;matchupMargin:number;restAdjustment:number;reliabilityAway:number;reliabilityHome:number;awayPaceProxy:number;homePaceProxy:number;gamePaceProxy:number;awayEfficiency:number;homeEfficiency:number};
};
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
const LEAGUE_PPG=113.5;
const power=(p:StrengthProfile)=>{
  const reliability=clamp(p.games/(p.games+8),0,1);
  return {rating:reliability*(.82*p.margin+.18*p.last10Margin),reliability};
};
function blended(p:StrengthProfile){return {pf:.78*p.ppg+.22*p.last10Ppg,pa:.78*p.papg+.22*p.last10Papg};}
export function projectTeamStrength(away:StrengthProfile,home:StrengthProfile):StrengthProjection{
  const a=power(away),h=power(home),ab=blended(away),hb=blended(home);
  // Pace proxy from each team's scoring environment. High-tempo teams tend to raise both
  // points scored and points allowed; dividing by the proxy prevents pace from being
  // mistaken for offensive/defensive quality, then we restore the matchup pace below.
  const awayPaceProxy=clamp((ab.pf+ab.pa)/(2*LEAGUE_PPG),.93,1.07);
  const homePaceProxy=clamp((hb.pf+hb.pa)/(2*LEAGUE_PPG),.93,1.07);
  const gamePaceProxy=clamp((awayPaceProxy+homePaceProxy)/2,.94,1.06);
  const awayOffEff=ab.pf/awayPaceProxy, awayDefEff=ab.pa/awayPaceProxy;
  const homeOffEff=hb.pf/homePaceProxy, homeDefEff=hb.pa/homePaceProxy;
  const awayEfficiency=(awayOffEff+homeDefEff)/2;
  const homeEfficiency=(homeOffEff+awayDefEff)/2;
  const awayRaw=awayEfficiency*gamePaceProxy;
  const homeRaw=homeEfficiency*gamePaceProxy;
  const HOME_COURT=2.2;
  const restRaw=(home.restDays??1)-(away.restDays??1);
  const restAdjustment=clamp(restRaw*.30,-1.2,1.2);
  const powerMargin=(h.rating-a.rating)+HOME_COURT+restAdjustment;
  const matchupMargin=(homeRaw-awayRaw)+HOME_COURT+restAdjustment;
  let homeMargin=.78*powerMargin+.22*matchupMargin;
  if(Math.sign(powerMargin)===Math.sign(matchupMargin)&&Math.abs(powerMargin)>=8){
    homeMargin=Math.sign(powerMargin)*Math.max(Math.abs(homeMargin),Math.abs(powerMargin)*.88);
  }
  // The total comes from pace-adjusted matchup efficiencies. Re-center the two team
  // scores around that total while preserving the independently estimated strength margin.
  const total=awayRaw+homeRaw;
  return {awayScore:(total-homeMargin)/2,homeScore:(total+homeMargin)/2,homeMargin,total,
    diagnostics:{awayPower:a.rating,homePower:h.rating,powerMargin,matchupMargin,restAdjustment,reliabilityAway:a.reliability,reliabilityHome:h.reliability,awayPaceProxy,homePaceProxy,gamePaceProxy,awayEfficiency,homeEfficiency}};
}
