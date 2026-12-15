import { envKeys, keyedJsonFetch } from "@/lib/providers/resilient";
const ROOT="https://api.the-odds-api.com/v4/sports/basketball_nba";
export async function getOddsMarkets():Promise<any[]>{
  const result=await keyedJsonFetch<any[]>({keys:envKeys("ODDS_API_KEY"),quotaStatuses:[401,402,403],remainingHeader:"x-requests-remaining",makeRequest:key=>{const u=new URL(`${ROOT}/odds`);u.searchParams.set("apiKey",key);u.searchParams.set("regions","us");u.searchParams.set("markets","h2h,spreads,totals");u.searchParams.set("oddsFormat","american");u.searchParams.set("commenceTimeFrom",new Date().toISOString());return {url:u.toString()};}}); return result.data;
}
export async function getAlternateMarkets(events:any[]):Promise<Record<string,any>>{
  const keys=envKeys("ODDS_API_KEY"); if(!keys.length) throw new Error("NO_API_KEY_CONFIGURED");
  const now=Date.now(); const future=events.filter(e=>+new Date(e.commence_time)>now);
  const out:Record<string,any>={};
  for(const e of future){
    try{
      const r=await keyedJsonFetch<any>({keys,quotaStatuses:[401,402,403],remainingHeader:"x-requests-remaining",makeRequest:key=>{const u=new URL(`${ROOT}/events/${e.id}/odds`);u.searchParams.set("apiKey",key);u.searchParams.set("regions","us");u.searchParams.set("markets","alternate_spreads,alternate_totals");u.searchParams.set("oddsFormat","american");return {url:u.toString()};}});
      out[e.id]=r.data;
    }catch(err){out[e.id]={error:err instanceof Error?err.message:"alternate market unavailable"};}
  }
  return out;
}
