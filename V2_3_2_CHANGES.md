# Possession Atlas V2.3.2

Focused provider reliability patch.

- The Odds API featured request now asks only for the markets the model uses (`spreads,totals`) and only today's Phoenix slate.
- 429 quota responses preserve the real HTTP error and fail over immediately to the next configured key.
- Provider attempts/statuses are persisted independently from last successful payloads.
- Standard Odds and alternate Odds have separate health states; alternate failure cannot erase a successful standard market snapshot.
- `/api/system-health` now reports last successful standard/alternate fetches plus sanitized last-attempt status/error/quota metadata.
- Alternate event requests remain event-specific per The Odds API v4 requirements.
- Morning/Afternoon use ESPN/DraftKings as an explicitly labeled fallback book quote if standard Odds data is unavailable, so market snapshots still populate without pretending to be consensus.
- Pretip behavior, model math, injuries, grading, immutable receipts, QStash schedules, and UI profile logic are unchanged.
