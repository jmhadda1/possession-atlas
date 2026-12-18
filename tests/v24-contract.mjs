import assert from 'node:assert/strict';import fs from 'node:fs';
const cache=fs.readFileSync('src/lib/db/provider-cache.ts','utf8'),model=fs.readFileSync('src/lib/nba-model.ts','utf8'),profiles=fs.readFileSync('src/lib/model/profiles.ts','utf8'),results=fs.readFileSync('src/lib/results/grader.ts','utf8'),impact=fs.readFileSync('src/lib/model/injury-impact.ts','utf8');
assert.ok(cache.includes('odds:${bundle.slot}')&&cache.includes('odds:alternates:${bundle.slot}'));
assert.ok(model.includes('snapshotType==="MORNING"?"10AM":snapshotType==="AFTERNOON"?"4PM"'));
assert.ok(model.includes('teamInjuryImpact')&&model.includes('injury_adjustment')&&model.includes('POSSESSION_ATLAS_V2_4'));
assert.match(profiles,/c\.price>=140&&c\.modeled_probability>=\.50&&c\.probability_edge>=\.005/);
assert.ok(profiles.includes('const conservative=')&&profiles.includes('safer(c,moderate)')); // detailed V2.4.1 thresholds live in v241 regression
assert.ok(profiles.includes('Math.abs(c.point-moderate.point)>=1'));
assert.ok(results.includes('x.risk_profile==="CONSERVATIVE"')&&results.includes('x.risk_profile==="MODERATE"')&&results.includes('schema_version??0)<4'));
assert.ok(impact.includes('clamp(players.reduce')); // cap is versioned in later regression
console.log('V2.4 contract checks: PASS');
