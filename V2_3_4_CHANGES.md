# Possession Atlas V2.3.4

- Fixes The Odds API `commenceTimeFrom` and `commenceTimeTo` formatting to seconds-only UTC (`YYYY-MM-DDTHH:MM:SSZ`), matching the provider requirement and eliminating `HTTP_422 INVALID_COMMENCE_TIME_FROM`.
- Uses a new authenticated one-time diagnostic slot `DIAGNOSTIC_V234` so the corrected provider request can be tested once today without touching normal 10 AM / 4 PM slots.
- Adds contract checks preventing millisecond timestamps from being reintroduced.
- No model, UI, database schema, QStash schedule, injury, Pretip, or grading changes.
