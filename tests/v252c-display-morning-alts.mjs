import fs from 'node:fs';
import assert from 'node:assert/strict';

const dashboard = fs.readFileSync('src/lib/dashboard-server.ts','utf8');
const ingest = fs.readFileSync('src/app/api/jobs/ingest/route.ts','utf8');
const pretip = fs.readFileSync('src/lib/jobs/pretip.ts','utf8');

// Dashboard must not post-process selected receipt injuries.
assert.ok(!/mergedGames\.map\(\s*applyPregameInjuries\s*\)/s.test(dashboard));
assert.match(dashboard,/selected receipt is the single source of truth/i);

// 10 AM explicitly skips alternate API calls while 4 PM keeps the existing path.
assert.match(ingest,/if\(slot==="10AM"\)/);
assert.match(ingest,/MORNING_NOT_FETCHED/);
assert.match(ingest,/else if\(odds\)\{try\{const result=await getAlternateMarkets\(odds\)/);
const morningBranch = ingest.match(/if\(slot==="10AM"\)\{([\s\S]*?)\} else if\(odds\)/)?.[1] ?? '';
assert.ok(morningBranch.length > 0);
assert.ok(!morningBranch.includes('getAlternateMarkets('));

// Pretip stays paid-provider-free.
assert.ok(!pretip.includes('providers/odds'));
assert.ok(!pretip.includes('providers/dunk'));
assert.ok(!pretip.includes('getAlternateMarkets'));

console.log('V2.5.2c display integrity / morning alternate optimization: PASS');
