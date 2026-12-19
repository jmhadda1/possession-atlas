# Possession Atlas V2.4.4

## Projection calibration
- Replaces compressed pseudo-pace totals with an expanded scoring-environment model.
- Uses adaptive sample-size shrinkage; established teams retain more of their observed identity.
- Removes final total and spread caps. Extreme-but-plausible outputs are allowed.
- Keeps the V2.4.x power-margin architecture while slightly trusting large aligned power mismatches more.
- Injury impact now affects margin fully but only 35% of combined injury impact reduces game total, reflecting replacement usage.

## Market-divergence safety
- 12-17.9 point total disagreement: total wagers require materially stronger probability edge.
- 18+ point total disagreement: total prediction remains visible, but totals wagers are suppressed for review.
- Sportsbook totals never feed the independent projection itself.

## Recompute
- Uses AFTERNOON:V244 receipt keys.
- Only pre-tip games are eligible.
- Reads stored 4PM provider bundle and makes zero paid Odds/Dunk calls.

## Validation
- V2.3 regression math: PASS
- V2.3 contract checks: PASS
- V2.4 contract checks: PASS
- V2.4.1 scoring regression: PASS
- V2.4.2 scoring/ROI regression: PASS
- V2.4.3 wiring regression: PASS
- V2.4.4 distribution/divergence regression: PASS
- TypeScript (`npx tsc --noEmit`): PASS
- Linux Next build not executable against the Windows-installed node_modules in the uploaded archive (`next: Permission denied`); run `npm run build` on Windows before push.
