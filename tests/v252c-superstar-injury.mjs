import assert from "node:assert/strict";
import fs from "node:fs";
import {resolveImpactRecord} from "../src/lib/model/impact-lookup.ts";
import {injuryScaleBreakdown} from "../src/lib/model/injury-scaling.ts";

const idx={lukadoni:{team:"LAL",impact:92.07},other:{team:"BOS",impact:99}};
const rec=resolveImpactRecord(idx,"lukadoncic","LAL");
assert.equal(rec?.impact,92.07,"ASCII Luka name should resolve a diacritic-damaged impact-index key on the same team");
const x=(rec.impact-50)/50; const full=.25+1.60*x+3.80*x*x;
const luka=injuryScaleBreakdown(full,1,{rotation_share:1,absence_novelty:1,replacement_penalty:.15});
assert.ok(luka.points>=2.5&&luka.points<=4.5,`new 36+ MPG elite-engine absence should be material, got ${luka.points}`);
const longTerm=injuryScaleBreakdown(full,1,{rotation_share:0,absence_novelty:.12,replacement_penalty:.15});
assert.ok(longTerm.points<.5,"long-term zero-minute absence must remain heavily embedded");
const impact=fs.readFileSync("src/lib/model/injury-impact.ts","utf8");
assert.ok(impact.includes("resolveImpactRecord"),"production injury model must use robust impact lookup");
assert.ok(!impact.includes("Luka Doncic"),"production scoring must not hardcode Luka");
console.log("V2.5.2c superstar injury/name-resolution checks: PASS");
