import assert from "node:assert/strict";
import fs from "node:fs";
import {injuryScaleBreakdown,scaledInjuryPoints} from "../src/lib/model/injury-scaling.ts";

// Injury calibration: stars remain material even after reasonable replacement/novelty recovery.
const star=injuryScaleBreakdown(3.5,1,{rotation_share:.88,absence_novelty:.65,replacement_penalty:.60});
assert.ok(star.points>2,"high-minute recent star absence should remain materially above 2 points");
const longTermStar=scaledInjuryPoints(3.8,1,{rotation_share:.88,absence_novelty:.12,replacement_penalty:.60});
assert.ok(longTermStar>1.3,"long-term star absence should be discounted but not erased");
const fringe=scaledInjuryPoints(.45,1,{rotation_share:.06,absence_novelty:.15,replacement_penalty:.20});
assert.ok(fringe<.12,"fringe long-term absence should remain near zero");

const impact=fs.readFileSync("src/lib/model/injury-impact.ts","utf8");
assert.ok(impact.includes('String(rec?.team??"").toUpperCase()!==abbr'),"stale-team impact records must be rejected");
assert.ok(impact.includes('competitive_minutes_unavailable')&&impact.includes('depthStress'),"depth stress must use competitive unavailable minutes");

// Results/dashboard baseline: old development receipts remain stored but are neither graded nor displayed.
const grader=fs.readFileSync("src/lib/results/grader.ts","utf8");
assert.ok(grader.includes('POSSESSION_ATLAS_V2_5_2B'));
assert.ok(grader.includes('x.payload?.diagnostics?.model_version===CURRENT_MODEL'),"grader must ignore old-model snapshots");
assert.ok(grader.includes('x.metadata?.model_version===CURRENT_MODEL'),"results must ignore old-model graded rows");
const snapshots=fs.readFileSync("src/lib/db/snapshots.ts","utf8");
assert.ok(snapshots.includes('model_version==="POSSESSION_ATLAS_V2_5_2B"'),"dashboard overlay must ignore old-model snapshots");
assert.ok(snapshots.includes('`${g.game_id}:${snapshotType}:V252B`'),"final-model snapshot keys must be versioned");

// Provider/schedule contract: only ingest imports paid providers; production force cannot bypass cadence.
const ingest=fs.readFileSync("src/app/api/jobs/ingest/route.ts","utf8");
assert.ok(ingest.includes('hour!==10&&hour!==16'));
assert.ok(ingest.includes('process.env.NODE_ENV!=="production"'));
for(const file of ["src/app/api/jobs/forecast/route.ts","src/app/api/jobs/pretip/route.ts","src/app/api/jobs/recompute/route.ts","src/lib/jobs/pretip.ts"]){
 const text=fs.readFileSync(file,"utf8");
 assert.ok(!text.includes('@/lib/providers/odds')&&!text.includes('@/lib/providers/dunk'),`${file} must not import paid providers`);
}
const cron=JSON.parse(fs.readFileSync("vercel.cron.example.json","utf8"));
assert.deepEqual(cron.jobs.slice(0,4).map(x=>[x.phoenix,x.path]),[["10:00","/api/jobs/ingest"],["10:05","/api/jobs/morning"],["16:00","/api/jobs/ingest"],["16:05","/api/jobs/afternoon"]]);
assert.equal(cron.jobs[4].cadence,"every 15 minutes");
assert.equal(cron.jobs[5].cadence,"every 30 minutes");
console.log("V2.5.2b final injury/results/provider checks: PASS");
