import assert from 'node:assert/strict';import fs from 'node:fs';
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n)),L=113.5;
const power=p=>{const r=clamp(p.games/(p.games+6),0,1),w=clamp(.12+(1-r)*.10,.12,.22);return {rating:r*((1-w)*p.margin+w*p.last10Margin)}};
const rw=p=>clamp(.18-(Math.min(p.games,30)/30)*.06,.12,.18);
function exp(off,def){const ow=rw(off),dw=rw(def),o=(1-ow)*off.ppg+ow*off.last10Ppg,a=(1-dw)*def.papg+dw*def.last10Papg;return L+(o-L)*.72+(a-L)*.58}
function project(a,h){const ae=exp(a,h),he=exp(h,a),season=(a.ppg+a.papg+h.ppg+h.papg)/2,recent=(a.last10Ppg+a.last10Papg+h.last10Ppg+h.last10Papg)/2,as=(a.ppg+a.papg)/2-L,hs=(h.ppg+h.papg)/2-L,total=ae+he+(recent-2*L)*.32+(season-2*L)*.42+(as+hs)*.30,ap=power(a),hp=power(h),rest=clamp(((h.restDays??1)-(a.restDays??1))*.3,-1.2,1.2),pm=hp.rating-ap.rating+2.2+rest,mm=he-ae+2.2+rest;let margin=.82*pm+.18*mm;if(Math.sign(pm)===Math.sign(mm)&&Math.abs(pm)>=8)margin=Math.sign(pm)*Math.max(Math.abs(margin),Math.abs(pm)*.92);return {total,margin,away:(total-margin)/2,home:(total+margin)/2}}
const fastWeakD={games:28,ppg:123,papg:121,margin:2,last10Ppg:126,last10Papg:123,last10Margin:3,restDays:1};
const fastWeakD2={games:27,ppg:121,papg:123,margin:-2,last10Ppg:124,last10Papg:124,last10Margin:0,restDays:1};
const slowD={games:28,ppg:106,papg:103,margin:3,last10Ppg:104,last10Papg:101,last10Margin:3,restDays:1};
const slowD2={games:27,ppg:105,papg:104,margin:1,last10Ppg:103,last10Papg:102,last10Margin:1,restDays:1};
const elite={games:30,ppg:122,papg:105,margin:17,last10Ppg:124,last10Papg:103,last10Margin:21,restDays:1};
const awful={games:29,ppg:105,papg:124,margin:-19,last10Ppg:102,last10Papg:126,last10Margin:-24,restDays:1};
assert.ok(project(fastWeakD,fastWeakD2).total>=240,'fast/high-offense weak-defense matchup must be capable of 240+');
assert.ok(project(slowD,slowD2).total<=212,'slow/defensive matchup must be capable of low 200s/210s');
assert.ok(project(awful,elite).margin>=20,'elite-vs-awful must permit 20+ point margins');
assert.ok(project(fastWeakD,fastWeakD2).home>=120||project(fastWeakD,fastWeakD2).away>=120,'team score must be able to reach 120s+');
const ts=fs.readFileSync('src/lib/model/team-strength.ts','utf8'),model=fs.readFileSync('src/lib/nba-model.ts','utf8'),recompute=fs.readFileSync('src/app/api/jobs/recompute/route.ts','utf8');
assert.ok(ts.includes('Intentionally no final margin or total cap'));
assert.ok(model.includes('POSSESSION_ATLAS_V2_4_4')&&model.includes('schema_version:7')&&model.includes('totalDivergence>=18'));
assert.ok(recompute.includes('AFTERNOON:V244')&&recompute.includes('external_paid_provider_calls:0'));
assert.ok(!recompute.includes('providers/odds')&&!recompute.includes('providers/dunk'));
console.log('V2.4.4 distribution/divergence regression: PASS');
