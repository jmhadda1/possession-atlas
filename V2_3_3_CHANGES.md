# Possession Atlas V2.3.3

- Adds an authenticated `?diagnostic=1` provider-ingestion mode for one controlled out-of-window run.
- Diagnostic runs still require the production `CRON_SECRET`.
- Uses the existing provider-slot idempotency guard with a dedicated `DIAGNOSTIC` slot, so only one diagnostic provider run can execute per Phoenix calendar day.
- Does not alter model logic, UI, provider parsing, QStash schedules, or normal 10 AM / 4 PM policy.
- `force=1` remains disabled in production.
