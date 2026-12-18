export type StrengthProfile={
  games:number;ppg:number;papg:number;margin:number;
  last10Ppg:number;last10Papg:number;last10Margin:number;
  restDays:number|null;
};
export type StrengthProjection={
  awayScore:number;homeScore:number;homeMargin:number;total:number;
  diagnostics:{awayPower:number;homePower:number;powerMargin:number;matchupMargin:number;restAdjustment:number;reliabilityAway:number;reliabilityHome:number};
};
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
const power=(p:StrengthProfile)=>{
  // Regularize small samples toward league average (0 margin), then blend stable season
  // point differential with a deliberately smaller recent-form component.
  const reliability=clamp(p.games/(p.games+8),0,1);
  return {rating:reliability*(.82*p.margin+.18*p.last10Margin),reliability};
};
export function projectTeamStrength(away:StrengthProfile,home:StrengthProfile):StrengthProjection{
  const a=power(away),h=power(home);
  // Score matchup component: offense vs opposing defense. This primarily anchors the total.
  const awayOff=.78*away.ppg+.22*away.last10Ppg;
  const homeOff=.78*home.ppg+.22*home.last10Ppg;
  const awayDef=.78*away.papg+.22*away.last10Papg;
  const homeDef=.78*home.papg+.22*home.last10Papg;
  const awayRaw=(awayOff+homeDef)/2;
  const homeRaw=(homeOff+awayDef)/2;
  const HOME_COURT=2.2;
  const restRaw=(home.restDays??1)-(away.restDays??1);
  const restAdjustment=clamp(restRaw*.30,-1.2,1.2);
  const powerMargin=(h.rating-a.rating)+HOME_COURT+restAdjustment;
  const matchupMargin=(homeRaw-awayRaw)+HOME_COURT+restAdjustment;
  // Point differential / adjusted-strength style ratings are the backbone. The scoring
  // matchup is intentionally secondary so elite-vs-weak separation is not compressed.
  let homeMargin=.78*powerMargin+.22*matchupMargin;
  // Preserve strong same-direction team-strength signals instead of shrinking a true
  // double-digit quality gap back toward a one-possession game.
  if(Math.sign(powerMargin)===Math.sign(matchupMargin)&&Math.abs(powerMargin)>=8){
    homeMargin=Math.sign(powerMargin)*Math.max(Math.abs(homeMargin),Math.abs(powerMargin)*.88);
  }
  const total=awayRaw+homeRaw;
  return {awayScore:(total-homeMargin)/2,homeScore:(total+homeMargin)/2,homeMargin,total,
    diagnostics:{awayPower:a.rating,homePower:h.rating,powerMargin,matchupMargin,restAdjustment,reliabilityAway:a.reliability,reliabilityHome:h.reliability}};
}
