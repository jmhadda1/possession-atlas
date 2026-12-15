import { envKeys, keyedJsonFetch } from "@/lib/providers/resilient";

const BASE="https://mcp.dunkapi.com/v1";

type DunkEnvelope<T>={data?:T}&T;
export type DunkInjury={team?:string;team_abbrev?:string;player_name?:string;name?:string;status?:string;injury?:string;expected_return?:string};

async function call<T>(tool:string,body:Record<string,unknown>):Promise<T>{
  const result=await keyedJsonFetch<DunkEnvelope<T>>({
    keys:envKeys("DUNK_API_KEY"),
    quotaStatuses:[401,402,403],
    remainingHeader:"x-credits-remaining",
    makeRequest:key=>({url:`${BASE}/${tool}`,init:{method:"POST",headers:{"Content-Type":"application/json","x-api-key":key,"x-idempotency-key":crypto.randomUUID()},body:JSON.stringify(body)}}),
  });
  return (result.data as DunkEnvelope<T>).data ?? result.data as T;
}

export async function getDunkInjuries():Promise<DunkInjury[]>{
  const data:any=await call<any>("get_injuries",{league:"nba"});
  return Array.isArray(data?.injuries)?data.injuries:Array.isArray(data)?data:[];
}

export async function getDunkTeamStats(team:string,season:number,last?:number){
  return call<any>("get_team_stats",{league:"nba",team,season,...(last?{last}:{})});
}
