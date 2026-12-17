import { jobAuthorized } from "@/lib/job-auth";
import { NextRequest, NextResponse } from "next/server";
import { getScheduleDashboard } from "@/lib/nba-schedule";
import { enrichWithMorningModel } from "@/lib/nba-model";
import { storeGamesAndSnapshots } from "@/lib/db/snapshots";
export async function GET(r:NextRequest){if(!jobAuthorized(r))return NextResponse.json({error:"unauthorized"},{status:401});const slate=await getScheduleDashboard();const games=await enrichWithMorningModel(slate.games,"MORNING");return NextResponse.json({ok:true,...await storeGamesAndSnapshots(games,"MORNING")});}
