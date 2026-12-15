import { NextRequest,NextResponse } from "next/server";
import { getOddsMarkets,getAlternateMarkets } from "@/lib/providers/odds";
import { getDunkInjuries } from "@/lib/providers/dunk";
import { saveProviderBundle,providerSlotExists } from "@/lib/db/provider-cache";
function auth(r:NextRequest){const s=process.env.CRON_SECRET;return !s||s==="change-this-before-deploying"||r.headers.get("authorization")===`Bearer ${s}`;}
function phoenix(){return new Intl.DateTimeFormat("en-US",{timeZone:"America/Phoenix",hour:"2-digit",hour12:false}).format(new Date());}
export async function GET(r:NextRequest){
 if(!auth(r))return NextResponse.json({error:"unauthorized"},{status:401});
 const forced=r.nextUrl.searchParams.get("force")==="1";
 const hour=Number(phoenix()); if(!forced&&hour!==10&&hour!==16)return NextResponse.json({ok:false,skipped:true,reason:"Provider ingestion is restricted to 10:00 and 16:00 America/Phoenix."});
 const slot=hour<13?"10AM":"4PM"; const parts=new Intl.DateTimeFormat("en-US",{timeZone:"America/Phoenix",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date()); const g=(t:string)=>parts.find(x=>x.type===t)?.value??""; const dateKey=`${g("year")}-${g("month")}-${g("day")}`; if(!forced&&await providerSlotExists(slot,dateKey))return NextResponse.json({ok:true,skipped:true,reason:`${slot} provider snapshot already exists for ${dateKey}.`}); const odds=await getOddsMarkets();
 const pregame=odds.filter(x=>+new Date(x.commence_time)>Date.now());
 const [alternates,injuries]=await Promise.all([getAlternateMarkets(pregame),getDunkInjuries()]);
 const fetched_at=new Date().toISOString(); const stored=await saveProviderBundle({fetched_at,slot,odds:pregame,alternates,injuries});
 return NextResponse.json({ok:true,slot,fetched_at,games:pregame.length,alternate_events:Object.keys(alternates).length,injuries:injuries.length,...stored});
}
