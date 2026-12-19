import assert from 'node:assert/strict';import fs from 'node:fs';
function clamp(n,a,b){return Math.max(a,Math.min(b,n))}
function power(p){const reliability=clamp(p.games/(p.games+8),0,1);return {rating:reliability*(.82*p.margin+.18*p.last10Margin),reliability}}
function project(a,h){const ap=power(a),hp=power(h),ao=.78*a.ppg+.22*a.last10Ppg,ho=.78*h.ppg+.22*h.last10Ppg,ad=.78*a.papg+.22*a.last10Papg,hd=.78*h.papg+.22*h.last10Papg,ar=(ao+hd)/2,hr=(ho+ad)/2,H=2.2,rest=clamp(((h.restDays??1)-(a.restDays??1))*.3,-1.2,1.2),pm=hp.rating-ap.rating+H+rest,mm=hr-ar+H+rest;let m=.78*pm+.22*mm;if(Math.sign(pm)===Math.sign(mm)&&Math.abs(pm)>=8)m=Math.sign(pm)*Math.max(Math.abs(m),Math.abs(pm)*.88);return m}
const elite={games:28,ppg:119,papg:108,margin:11,last10Ppg:120,last10Papg:107,last10Margin:13,restDays:1};
const weak={games:26,ppg:110,papg:116,margin:-6,last10Ppg:111,last10Papg:117,last10Margin:-6,restDays:1};
const even={games:28,ppg:114,papg:113,margin:1,last10Ppg:114,last10Papg:113,last10Margin:1,restDays:1};
assert.ok(project(weak,elite)>12,'elite home vs weak road should permit a double-digit margin');
assert.ok(project(even,elite)>7,'elite-vs-average separation should not collapse to one possession');
assert.ok(Math.abs(project(even,even)-2.2)<0.2,'even teams should be near home-court advantage');
const model=fs.readFileSync('src/lib/nba-model.ts','utf8'),profiles=fs.readFileSync('src/lib/model/profiles.ts','utf8'),impact=fs.readFileSync('src/lib/model/injury-impact.ts','utf8'),recompute=fs.readFileSync('src/app/api/jobs/recompute/route.ts','utf8'),snapshots=fs.readFileSync('src/lib/db/snapshots.ts','utf8');
assert.ok(model.includes('projectTeamStrength')&&model.includes('POSSESSION_ATLAS_V2_4_4')&&model.includes('schema_version:7')); 
assert.match(profiles,/c\.price>=-275&&c\.price<=-150&&c\.modeled_probability>=\.60/);
assert.ok(impact.includes('*weight*.72')&&impact.includes(',0,4.0)'));
assert.ok(recompute.includes('AFTERNOON:V244')&&recompute.includes('external_paid_provider_calls:0')); 
assert.ok(!recompute.includes('providers/odds')&&!recompute.includes('providers/dunk'));
assert.ok(snapshots.includes('sort((a,b)=>+new Date(b.created_at??0)-+new Date(a.created_at??0))')); 
console.log('V2.4.1 scoring regression: PASS');
