export type MarketKind = "SPREAD" | "TOTAL";
export type MarketSide = "HOME" | "AWAY" | "OVER" | "UNDER";

export function americanImplied(price:number){
  if (!Number.isFinite(price) || price === 0) return 0;
  return price < 0 ? (-price) / ((-price) + 100) : 100 / (price + 100);
}
export function normalCdf(x:number){
  const t=1/(1+.2316419*Math.abs(x)); const d=.3989423*Math.exp(-x*x/2);
  let p=1-d*t*(.3193815+t*(-.3565638+t*(1.781478+t*(-1.821256+t*1.330274))));
  return x>=0?p:1-p;
}
export function modeledProbability(market:MarketKind, side:MarketSide, point:number, modelMargin:number, modelTotal:number){
  const sd=market==="SPREAD"?12:18;
  if(market==="SPREAD"){
    // homeMargin = projected home score - away score. A selected side covers when
    // selected-team margin + its spread > 0. This formulation is symmetric and
    // fixes the old away-side sign inversion.
    const selectedMargin=side==="HOME"?modelMargin:-modelMargin;
    return normalCdf((selectedMargin + point)/sd);
  }
  return side==="OVER" ? 1-normalCdf((point-modelTotal)/sd) : normalCdf((point-modelTotal)/sd);
}
export function pointEdge(market:MarketKind, side:MarketSide, point:number, modelMargin:number, modelTotal:number){
  if(market==="SPREAD") return (side==="HOME"?modelMargin:-modelMargin)+point;
  return side==="OVER"?modelTotal-point:point-modelTotal;
}
export function probabilityEdge(probability:number,price:number){return probability-americanImplied(price);}
export function round(n:number,d=1){return Number(n.toFixed(d));}
