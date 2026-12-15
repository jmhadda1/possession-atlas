import { dbConfigured, dbSelect, dbUpsert } from "@/lib/db/supabase";

export type ProviderBundle = { fetched_at:string; slot:string; odds:any[]; alternates:Record<string,any>; injuries:any[] };

function phoenixDateKey(value:string){const parts=new Intl.DateTimeFormat("en-US",{timeZone:"America/Phoenix",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date(value));const g=(t:string)=>parts.find(x=>x.type===t)?.value??"";return `${g("year")}-${g("month")}-${g("day")}`;}

export async function saveProviderBundle(bundle:ProviderBundle){
  if(!dbConfigured()) throw new Error("DATABASE_NOT_CONFIGURED");
  const rows=[
    {cache_key:"odds:latest",provider:"THE_ODDS_API",fetched_at:bundle.fetched_at,payload:bundle.odds,status:"fresh"},
    {cache_key:"odds:alternates:latest",provider:"THE_ODDS_API",fetched_at:bundle.fetched_at,payload:bundle.alternates,status:"fresh"},
    {cache_key:"injuries:latest",provider:"DUNKAPI",fetched_at:bundle.fetched_at,payload:bundle.injuries,status:"fresh"},
    {cache_key:`provider_bundle:${phoenixDateKey(bundle.fetched_at)}:${bundle.slot}`,provider:"POSSESSION_ATLAS",fetched_at:bundle.fetched_at,payload:bundle,status:"fresh"},
  ];
  await dbUpsert("provider_cache",rows,"cache_key");
  return {stored:true,rows:rows.length};
}

async function one(key:string){
  if(!dbConfigured()) return null;
  const rows=await dbSelect<any>("provider_cache",`select=*&cache_key=eq.${encodeURIComponent(key)}&limit=1`).catch(()=>[]);
  return rows[0]??null;
}
export async function loadProviderData(){
  const [o,a,i]=await Promise.all([one("odds:latest"),one("odds:alternates:latest"),one("injuries:latest")]);
  return {odds:Array.isArray(o?.payload)?o.payload:[],alternates:a?.payload&&typeof a.payload==="object"?a.payload:{},injuries:Array.isArray(i?.payload)?i.payload:null,oddsFetchedAt:o?.fetched_at??null,injuriesFetchedAt:i?.fetched_at??null};
}

export async function providerSlotExists(slot:string,dateKey:string){
  if(!dbConfigured()) return false;
  const key=`provider_bundle:${dateKey}:${slot}`;
  const rows=await dbSelect<any>("provider_cache",`select=cache_key&cache_key=eq.${encodeURIComponent(key)}&limit=1`).catch(()=>[]); return rows.length>0;
}
