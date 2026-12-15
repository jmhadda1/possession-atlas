# n8n Migration Status

## Live path
The dashboard no longer calls an n8n webhook.

Current live path:
ESPN schedule + ESPN team history -> deterministic TypeScript model -> optional Odds API consensus -> Next.js dashboard.

## n8n archive
`archive/n8n/` is reference-only. Credentials were redacted from archived workflow JSON.

## Remaining parity work
The old n8n system contains richer player/injury, pretip, alternate-line, grading, and LLM judge stages. Standalone V1 prioritizes a reliable daily slate and deterministic morning projections. Remaining stages should be migrated incrementally after V1 is validated against real slates.
