# Possession Atlas V2.5.2b UI hotfix

UI/explainability only. No scoring coefficients, provider schedules, Results filtering, model version, or profile thresholds changed.

- Separates player stature (Star/Starter/Rotation/Depth) from recent rotation role.
- Adds New absence / Recent absence / Long-term absence / Uncertain context badges.
- Renames injury display from `model pts` to `incremental pts`.
- Long-term absences explain that the absence is largely embedded in recent team performance.
- Keeps V2.5.2b model version and scoring unchanged.

## Stature fallback correction
Established stars with zero recent MPG retain their player stature even when a current-team static impact score is unavailable. This fallback is presentation-only and does not affect injury points. Covered examples include Paolo Banchero, Damian Lillard, and CJ McCollum.
