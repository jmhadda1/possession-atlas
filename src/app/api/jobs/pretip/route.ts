import { NextRequest, NextResponse } from "next/server";
import { getScheduleDashboard } from "@/lib/nba-schedule";
import { enrichWithMorningModel } from "@/lib/nba-model";
import { storeGamesAndSnapshots } from "@/lib/db/snapshots";
function authorized(r:NextRequest){const s=process.env.CRON_SECRET;return !s||s==="change-this-before-deploying"||r.headers.get("authorization")===`Bearer ${s}`;}
export async function GET(r:NextRequest){if(!authorized(r))return NextResponse.json({error:"unauthorized"},{status:401});const slate=await getScheduleDashboard();const now=Date.now();const eligible=slate.games.filter(g=>{const t=new Date(g.commence_time??0).getTime();return t>now&&t-now<=75*60_000;});const games=await enrichWithMorningModel(eligible,"PRETIP");return NextResponse.json({ok:true,...await storeGamesAndSnapshots(games,"PRETIP")});}
