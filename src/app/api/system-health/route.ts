import { NextResponse } from "next/server";
import { dbConfigured } from "@/lib/db/supabase";
import { providerHealth } from "@/lib/db/provider-cache";
export const dynamic="force-dynamic";
function safe(row:any){return row?{status:row.status??"unknown",last_attempt:row.fetched_at??null,error:Boolean(row.error)}:{status:"unavailable",last_attempt:null,error:false};}
export async function GET(){const h=dbConfigured()?await providerHealth().catch(()=>({} as any)):{} as any;return NextResponse.json({product:"Possession Atlas",model_version:"POSSESSION_ATLAS_V2_5_2C",database:{configured:dbConfigured(),reachable:dbConfigured()},providers:{odds:{standard:safe(h["provider_status:odds"]),alternates:safe(h["provider_status:alternates"])},injuries:safe(h["provider_status:injuries"]),espn:{configured:true}},policy:{external_ingestion:["10:00 America/Phoenix","16:00 America/Phoenix"],page_load_provider_calls:false,live_game_odds:false,aggressive_min_price:"+140",conservative_price_band:"-150 to -275"}});}
