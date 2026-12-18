# Possession Atlas V2.4.2

- Conservative is now a hard -150 through -275 price band. Prices -149 or cheaper are rejected, regardless of edge.
- Score generation now separates pace from efficiency using team scoring-environment pace proxies, then recombines matchup offense/defense at the estimated game pace. This removes the artificial low-score compression without blindly inflating slow/defensive games.
- Team-strength margin engine from V2.4.1 remains independent of sportsbook lines.
- Injury adjustments remain player/status weighted, damped to reduce double-counting, and capped at 4.0 points per team.
- Results now show hypothetical flat 1-unit profit and ROI using the stored American price. Pushes return 0 units.
- Legacy pre-schema-v4 Conservative and Aggressive receipts are excluded from public Results/ROI while remaining in Supabase for audit history.
- Authenticated /api/jobs/recompute now writes a V2.4.2 Afternoon receipt from the stored 4 PM provider bundle with zero paid provider calls.
