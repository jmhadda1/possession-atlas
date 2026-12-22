import fs from "node:fs";
import assert from "node:assert/strict";

const results = fs.readFileSync("src/app/results/page.tsx", "utf8");
const model = fs.readFileSync("src/app/model/page.tsx", "utf8");
const card = fs.readFileSync("src/components/dashboard/GameCard.tsx", "utf8");

assert.match(results, /Primary model picks/);
assert.match(results, /All official decisions/);
assert.doesNotMatch(results, /All graded picks/);
assert.doesNotMatch(results, /RecordCard label="Morning"/);
assert.match(results, /official final pretip prediction/);

assert.doesNotMatch(model, /Independent Judge/);
assert.doesNotMatch(model, /AI Analyst/);
assert.doesNotMatch(model, /AI explains/);
assert.match(model, /Quality Controls/);
assert.match(model, /Model Explanation/);

assert.match(card, /rawSchemaVersion == null \? null/);
assert.match(card, /schemaVersion !== null && Number\.isFinite\(schemaVersion\) && schemaVersion < 2/);
assert.match(card, /Waiting for model and market update/);
assert.doesNotMatch(card, /Legacy snapshot — V2\.3 alternate profile unavailable/);

console.log("V2.5.2c pre-LinkedIn public copy / pending-snapshot checks: PASS");
