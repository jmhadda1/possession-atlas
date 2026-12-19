export const maxDuration=60;
import { jobAuthorized } from "@/lib/job-auth";
import { NextRequest, NextResponse } from "next/server";
import { runPretipJob } from "@/lib/jobs/pretip";


export async function GET(r: NextRequest) {
  if (!jobAuthorized(r)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  return NextResponse.json({ ok: true, ...(await runPretipJob()) });
}
