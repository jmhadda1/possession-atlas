export const maxDuration=60;
import { jobAuthorized } from "@/lib/job-auth";
import { NextRequest,NextResponse } from "next/server"; import { getScheduleDashboard } from "@/lib/nba-schedule"; import { enrichWithMorningModel } from "@/lib/nba-model"; import { storeGamesAndSnapshots } from "@/lib/db/snapshots";
export async function GET(r:NextRequest){if(!jobAuthorized(r))return NextResponse.json({error:"unauthorized"},{status:401});const slate=await getScheduleDashboard();const games=await enrichWithMorningModel(slate.games.filter(g=>+new Date(g.commence_time??0)>Date.now()),"AFTERNOON");return NextResponse.json({ok:true,...await storeGamesAndSnapshots(games,"AFTERNOON")});}
