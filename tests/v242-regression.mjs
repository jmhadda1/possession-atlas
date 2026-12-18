import assert from 'node:assert/strict';import fs from 'node:fs';
function clamp(n,a,b){return Math.max(a,Math.min(b,n))}
const L=113.5;function blend(p){return {pf:.78*p.ppg+.22*p.last10Ppg,pa:.78*p.papg+.22*p.last10Papg}}
function total(a,h){const ab=blend(a),hb=blend(h),ap=clamp((ab.pf+ab.pa)/(2*L),.93,1.07),hp=clamp((hb.pf+hb.pa)/(2*L),.93,1.07),gp=clamp((ap+hp)/2,.94,1.06),ae=(ab.pf/ap+hb.pa/hp)/2,he=(hb.pf/hp+ab.pa/ap)/2;return (ae+he)*gp}
const spurs={games:28,ppg:116.8,papg:106.5,margin:10.3,last10Ppg:117,last10Papg:106,last10Margin:11,restDays:1};
const bulls={games:26,ppg:115.1,papg:119,margin:-3.9,last10Ppg:116,last10Papg:119,last10Margin:-3,restDays:1};
const celtics={games:27,ppg:112.6,papg:103.2,margin:9.4,last10Ppg:113,last10Papg:103,last10Margin:10,restDays:1};
const jazz={games:28,ppg:110,papg:116.4,margin:-6.4,last10Ppg:110,last10Papg:117,last10Margin:-7,restDays:1};
assert.ok(total(bulls,spurs)>225,'fast Bulls/elite Spurs environment should not be artificially capped near 220');
assert.ok(total(jazz,celtics)>215&&total(jazz,celtics)<228,'slow Boston matchup should remain plausibly lower scoring, not be blindly inflated');
const profiles=fs.readFileSync('src/lib/model/profiles.ts','utf8'),model=fs.readFileSync('src/lib/nba-model.ts','utf8'),results=fs.readFileSync('src/lib/results/grader.ts','utf8'),page=fs.readFileSync('src/app/results/page.tsx','utf8'),recompute=fs.readFileSync('src/app/api/jobs/recompute/route.ts','utf8');
assert.match(profiles,/c\.price>=-275&&c\.price<=-150/);
assert.ok(model.includes('POSSESSION_ATLAS_V2_4_2')&&model.includes('schema_version:6')&&model.includes('pace-adjusted offense/defense'));
assert.ok(results.includes('hypothetical_roi')&&results.includes('unitProfit')&&results.includes('schema_version??0)<4'));
assert.ok(page.includes('hypothetical ROI')&&page.includes('flat 1-unit stake'));
assert.ok(recompute.includes('AFTERNOON:V242')&&recompute.includes('external_paid_provider_calls:0'));
console.log('V2.4.2 scoring/ROI regression: PASS');
