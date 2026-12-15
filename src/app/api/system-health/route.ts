import { NextResponse } from "next/server";
import { dbConfigured,dbSelect } from "@/lib/db/supabase";
import { envKeys } from "@/lib/providers/resilient";
export const dynamic="force-dynamic";
export async function GET(){let cache:any[]=[];if(dbConfigured())cache=await dbSelect<any>("provider_cache","select=cache_key,provider,fetched_at,status&order=fetched_at.desc&limit=10").catch(()=>[]);return NextResponse.json({product:"Possession Atlas",database:{configured:dbConfigured(),reachable:dbConfigured()?Boolean(cache):false},providers:{odds:{keys:envKeys("ODDS_API_KEY").length,last_fetch:cache.find(x=>x.cache_key==="odds:latest")?.fetched_at??null},dunk:{keys:envKeys("DUNK_API_KEY").length,last_fetch:cache.find(x=>x.cache_key==="injuries:latest")?.fetched_at??null},espn:{configured:true}},policy:{external_ingestion:["10:00 America/Phoenix","16:00 America/Phoenix"],page_load_provider_calls:false,live_game_odds:false,aggressive_min_price:"+140",conservative_max_price:"-250"}});}
