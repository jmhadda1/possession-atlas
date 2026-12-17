import { NextRequest,NextResponse } from "next/server";
import { getOddsMarkets,getAlternateMarkets } from "@/lib/providers/odds";
import { getDunkInjuries } from "@/lib/providers/dunk";
import { saveProviderBundle,providerSlotExists } from "@/lib/db/provider-cache";
function auth(r:NextRequest){const s=process.env.CRON_SECRET;return Boolean(s&&s!=="change-this-before-deploying"&&r.headers.get("authorization")===`Bearer ${s}`);}
function phoenix(){return new Intl.DateTimeFormat("en-US",{timeZone:"America/Phoenix",hour:"2-digit",hour12:false}).format(new Date());}
export const maxDuration=60;
export async function GET(r:NextRequest){
 if(!auth(r))return NextResponse.json({error:"unauthorized"},{status:401}); const forced=r.nextUrl.searchParams.get("force")==="1"&&process.env.NODE_ENV!=="production"; const hour=Number(phoenix()); if(!forced&&hour!==10&&hour!==16)return NextResponse.json({ok:false,skipped:true,reason:"Provider ingestion is restricted to 10:00 and 16:00 America/Phoenix."});
 const slot=hour<13?"10AM":"4PM",parts=new Intl.DateTimeFormat("en-US",{timeZone:"America/Phoenix",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date()),g=(t:string)=>parts.find(x=>x.type===t)?.value??"",dateKey=`${g("year")}-${g("month")}-${g("day")}`; if(!forced&&await providerSlotExists(slot,dateKey))return NextResponse.json({ok:true,skipped:true,reason:`${slot} provider snapshot already exists for ${dateKey}.`});
 const fetched_at=new Date().toISOString(); let odds:any[]|undefined,alternates:Record<string,any>|undefined,injuries:any[]|undefined; const statuses:any={};
 try{odds=await getOddsMarkets();odds=odds.filter(x=>+new Date(x.commence_time)>Date.now());statuses.odds={status:"fresh"};}catch(e){statuses.odds={status:"error",error:e instanceof Error?e.message:"ODDS_ERROR"};}
 if(odds){try{alternates=await getAlternateMarkets(odds);statuses.alternates={status:"fresh"};}catch(e){statuses.alternates={status:"error",error:e instanceof Error?e.message:"ALTERNATES_ERROR"};}}
 try{injuries=await getDunkInjuries();statuses.injuries={status:injuries.length?"fresh":"empty"};}catch(e){statuses.injuries={status:"error",error:e instanceof Error?e.message:"DUNK_ERROR"};}
 if(!odds&&!injuries)return NextResponse.json({ok:false,error:"ALL_PROVIDERS_FAILED",statuses},{status:502}); const stored=await saveProviderBundle({fetched_at,slot,odds,alternates,injuries,statuses}); return NextResponse.json({ok:true,slot,fetched_at,games:odds?.length??0,alternate_events:alternates?Object.keys(alternates).length:0,injuries:injuries?.length??0,statuses,...stored});
}
