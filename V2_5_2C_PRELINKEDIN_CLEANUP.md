# V2.5.2c Pre-LinkedIn Cleanup

Public-facing cleanup only. No scoring coefficients, injury math, risk thresholds, provider schedules, paid-provider protections, snapshot grading priority, or database history were changed.

## Results
- `Primary model picks` now names the canonical official Moderate record.
- `All official decisions` now names the aggregate of all risk profiles on official eligible receipts.
- Removed the Morning scorecard because V2.5.2c intentionally grades only the official final eligible receipt (Final Pretip or valid Late Status Update).
- Updated explanatory copy to match the official-receipt grading contract.

## Model/About
- Removed stale claims that a separate AI Analyst and AI Judge are active.
- Describes the current deterministic projection, risk engine, explanation fields, and quality/readiness controls accurately.

## Early-day profile display
- Missing schema metadata on a pending schedule placeholder is no longer misclassified as a legacy pre-V2.3 receipt.
- Conservative/Aggressive pending states now display `Waiting for model and market update`.
- Genuine explicitly-versioned historical receipts retain a compatibility warning without implying a current-model failure.

## Verification
- Full `npm test`: PASS, including new pre-LinkedIn regression contract.
- `npx tsc --noEmit`: PASS.
- `npm run build`: source compilation could not be completed in the sandbox because Next.js attempted to download the Linux SWC package and network DNS access to `registry.npmjs.org` failed (`EAI_AGAIN`).
