import { NextRequest, NextResponse } from "next/server";
import { getScheduleDashboard } from "@/lib/nba-schedule";
import { enrichWithMorningModel } from "@/lib/nba-model";
import { storeGamesAndSnapshots } from "@/lib/db/snapshots";
function authorized(r:NextRequest){const s=process.env.CRON_SECRET;return !s||s==="change-this-before-deploying"||r.headers.get("authorization")===`Bearer ${s}`;}
export async function GET(r:NextRequest){if(!authorized(r))return NextResponse.json({error:"unauthorized"},{status:401});const slate=await getScheduleDashboard();const games=await enrichWithMorningModel(slate.games,"MORNING");return NextResponse.json({ok:true,...await storeGamesAndSnapshots(games,"MORNING")});}
