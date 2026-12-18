# Possession Atlas V2.4.1

- Replaces score-average-first margin projection with a regularized team-strength backbone using season point differential plus a smaller last-10 component.
- Uses offense-vs-defense scoring blends primarily to anchor game total, not to compress the projected margin.
- Adds 2.2-point home court and bounded rest adjustment.
- Preserves strong same-direction double-digit team-strength signals rather than shrinking them toward one possession.
- Reduces injury adjustment magnitude because season/recent team performance already contains some availability effects; team injury adjustment cap reduced from 5.5 to 4.0 points.
- Conservative profile now targets a -150 to -275 protection band; below -250 requires >=74% modeled probability.
- Model/schema versions advance to V2.4.1 / schema 5.
