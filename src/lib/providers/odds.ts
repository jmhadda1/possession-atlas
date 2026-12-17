import { envKeys, keyedJsonFetch } from "@/lib/providers/resilient";
const ROOT="https://api.the-odds-api.com/v4/sports/basketball_nba";
export type OddsFetchMeta={key_index:number;remaining:string|null;used:string|null;last_cost:string|null};
export type OddsMarketsResult={data:any[];meta:OddsFetchMeta};

function oddsApiIso(d:Date){return d.toISOString().replace(/\.\d{3}Z$/,"Z");}

function phoenixDayEndIso(){
  const parts=new Intl.DateTimeFormat("en-US",{timeZone:"America/Phoenix",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date());
  const g=(t:string)=>Number(parts.find(x=>x.type===t)?.value??0);
  // Phoenix is UTC-7 year-round. 23:59:59 Phoenix = 06:59:59Z the following UTC day.
  return oddsApiIso(new Date(Date.UTC(g("year"),g("month")-1,g("day")+1,6,59,59)));
}

export async function getOddsMarketsDetailed():Promise<OddsMarketsResult>{
  const result=await keyedJsonFetch<any[]>({keys:envKeys("ODDS_API_KEY"),remainingHeader:"x-requests-remaining",makeRequest:key=>{const u=new URL(`${ROOT}/odds`);u.searchParams.set("apiKey",key);u.searchParams.set("regions","us");u.searchParams.set("markets","spreads,totals");u.searchParams.set("oddsFormat","american");u.searchParams.set("commenceTimeFrom",oddsApiIso(new Date()));u.searchParams.set("commenceTimeTo",phoenixDayEndIso());return {url:u.toString(),init:{headers:{"Accept-Encoding":"gzip"}}};}});
  return {data:result.data,meta:{key_index:result.keyIndex,remaining:result.remaining,used:result.used,last_cost:result.lastCost}};
}
export async function getOddsMarkets():Promise<any[]>{return (await getOddsMarketsDetailed()).data;}

export async function getAlternateMarkets(events:any[]):Promise<{data:Record<string,any>;meta:{events:number;successful:number;failed:number}}>{
  const keys=envKeys("ODDS_API_KEY"); if(!keys.length) throw new Error("NO_API_KEY_CONFIGURED");
  const now=Date.now(); const future=events.filter(e=>+new Date(e.commence_time)>now);
  const out:Record<string,any>={}; let successful=0,failed=0;
  for(const e of future){
    try{
      const r=await keyedJsonFetch<any>({keys,remainingHeader:"x-requests-remaining",makeRequest:key=>{const u=new URL(`${ROOT}/events/${e.id}/odds`);u.searchParams.set("apiKey",key);u.searchParams.set("regions","us");u.searchParams.set("markets","alternate_spreads,alternate_totals");u.searchParams.set("oddsFormat","american");return {url:u.toString(),init:{headers:{"Accept-Encoding":"gzip"}}};}});
      out[e.id]=r.data; successful++;
    }catch(err){out[e.id]={error:err instanceof Error?err.message:"alternate market unavailable"};failed++;}
  }
  return {data:out,meta:{events:future.length,successful,failed}};
}
