import { NextRequest,NextResponse } from "next/server";
import { getOddsMarketsDetailed,getAlternateMarkets } from "@/lib/providers/odds";
import { getDunkInjuries } from "@/lib/providers/dunk";
import { saveProviderBundle,providerSlotExists } from "@/lib/db/provider-cache";
function auth(r:NextRequest){const s=process.env.CRON_SECRET;return Boolean(s&&s!=="change-this-before-deploying"&&r.headers.get("authorization")===`Bearer ${s}`);}
function phoenix(){return new Intl.DateTimeFormat("en-US",{timeZone:"America/Phoenix",hour:"2-digit",hour12:false}).format(new Date());}
export const maxDuration=60;
export async function GET(r:NextRequest){
 if(!auth(r))return NextResponse.json({error:"unauthorized"},{status:401}); const forced=r.nextUrl.searchParams.get("force")==="1"&&process.env.NODE_ENV!=="production"; const diagnostic=r.nextUrl.searchParams.get("diagnostic")==="1"; const hour=Number(phoenix()); if(!forced&&!diagnostic&&hour!==10&&hour!==16)return NextResponse.json({ok:false,skipped:true,reason:"Provider ingestion is restricted to 10:00 and 16:00 America/Phoenix."});
 const slot=diagnostic?"DIAGNOSTIC_V234":hour<13?"10AM":"4PM",parts=new Intl.DateTimeFormat("en-US",{timeZone:"America/Phoenix",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date()),g=(t:string)=>parts.find(x=>x.type===t)?.value??"",dateKey=`${g("year")}-${g("month")}-${g("day")}`; if(!forced&&await providerSlotExists(slot,dateKey))return NextResponse.json({ok:true,skipped:true,reason:`${slot} provider snapshot already exists for ${dateKey}.`});
 const fetched_at=new Date().toISOString(); let odds:any[]|undefined,alternates:Record<string,any>|undefined,injuries:any[]|undefined; const statuses:any={};
 try{const result=await getOddsMarketsDetailed();odds=result.data.filter(x=>+new Date(x.commence_time)>Date.now());statuses.odds={status:"fresh",games:odds.length,quota:{remaining:result.meta.remaining,used:result.meta.used,last_cost:result.meta.last_cost,key_index:result.meta.key_index}};}catch(e){statuses.odds={status:"error",error:e instanceof Error?e.message:"ODDS_ERROR"};}
 // Alternates are enrichment only. Save credits in the morning: standard
 // spreads/totals are enough for MORNING. Full alternates are fetched at 4 PM.
 if(slot==="10AM"){
  alternates={};
  statuses.alternates={status:"not_run",reason:"MORNING_NOT_FETCHED",events:0,successful:0,failed:0};
 } else if(odds){try{const result=await getAlternateMarkets(odds);alternates=result.data;statuses.alternates={status:result.meta.successful?"fresh":result.meta.events?"error":"empty",...result.meta,...(!result.meta.successful&&result.meta.failed?{error:"ALL_ALTERNATE_EVENTS_FAILED"}:{})};}catch(e){statuses.alternates={status:"error",error:e instanceof Error?e.message:"ALTERNATES_ERROR"};}}
 else statuses.alternates={status:"not_run",error:"STANDARD_ODDS_UNAVAILABLE"};
 try{injuries=await getDunkInjuries();statuses.injuries={status:injuries.length?"fresh":"empty",count:injuries.length};}catch(e){statuses.injuries={status:"error",error:e instanceof Error?e.message:"DUNK_ERROR"};}
 if(!odds&&!injuries){return NextResponse.json({ok:false,error:"ALL_PROVIDERS_FAILED",statuses,slot_consumed:false},{status:502});}
 const stored=await saveProviderBundle({fetched_at,slot,odds,alternates,injuries,statuses}); return NextResponse.json({ok:true,slot,fetched_at,games:odds?.length??0,alternate_events:alternates?Object.keys(alternates).length:0,injuries:injuries?.length??0,statuses,...stored});
}
