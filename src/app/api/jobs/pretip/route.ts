import { NextRequest, NextResponse } from "next/server";
import { runPretipJob } from "@/lib/jobs/pretip";

function authorized(r: NextRequest) {
  const s = process.env.CRON_SECRET;
  return !s || s === "change-this-before-deploying" || r.headers.get("authorization") === `Bearer ${s}`;
}

export async function GET(r: NextRequest) {
  if (!authorized(r)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  return NextResponse.json({ ok: true, ...(await runPretipJob()) });
}
