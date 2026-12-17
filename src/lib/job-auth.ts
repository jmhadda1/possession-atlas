import type { NextRequest } from "next/server";
export function jobAuthorized(r:NextRequest){const s=process.env.CRON_SECRET;return Boolean(s&&s!=="change-this-before-deploying"&&r.headers.get("authorization")===`Bearer ${s}`);}
