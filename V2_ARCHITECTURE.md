# Possession Atlas V2 architecture

Possession Atlas is a standalone Next.js/TypeScript basketball intelligence application. n8n is no longer in the serving or prediction path.

## Data flow

ESPN schedule + historical team results -> deterministic projection engine

DunkAPI injuries -> injury context (graceful fallback)

The Odds API -> multibook consensus -> model/market edge -> risk profiles

Morning / Pretip jobs -> immutable Supabase snapshots -> final-score grader -> Results

## Model principles

The basketball projection is calculated independently of sportsbook lines. Market data is layered on afterward to measure edge. Current deterministic inputs include season scoring, recent form, opponent scoring allowed, home court, rest, and sample-size confidence. The architecture is intentionally transparent and can accept richer team/player inputs later without changing the frontend or persistence model.

## Results integrity

MORNING and PRETIP use separate immutable snapshot keys. Final grading never rewrites the original prediction. Results are upserted by deterministic result keys so retries do not duplicate grades.

## Brand

The V2 working brand is **Possession Atlas**. A web collision check found no obvious basketball analytics product using that exact name at build time; this is not a trademark/legal clearance.
