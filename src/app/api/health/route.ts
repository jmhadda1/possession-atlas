import { NextResponse } from "next/server";
import { envKeys } from "@/lib/providers/resilient";
import { dbConfigured } from "@/lib/db/supabase";
export async function GET(){return NextResponse.json({ok:true,brand:"Possession Atlas",services:{espn:true,odds_keys:envKeys("ODDS_API_KEY").length,dunk_keys:envKeys("DUNK_API_KEY").length,database:dbConfigured(),openai:Boolean(process.env.OPENAI_API_KEY)}});}
