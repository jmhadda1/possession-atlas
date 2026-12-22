# Possession Atlas

**Possession Atlas** is an end-to-end NBA decision intelligence system that transforms basketball, injury, schedule, and sportsbook data into deterministic game projections, risk-aware recommendations, and auditable results.

**Live application:** https://possession-atlas.vercel.app/

The project is built around a simple principle:

> **Calculate first. Interpret second. Preserve the evidence.**

The basketball projection is generated independently of sportsbook prices. Market comparison, risk selection, explanation, and quality controls operate on the completed projection rather than rewriting it.

## System Architecture

```text
NBA + Market Data
       ↓
Deterministic Projection
       ↓
Decision / Risk Engine
       ↓
Model Context & Explanation
       ↓
Quality Controls
       ↓
Human Choice
```

Each layer has a separate responsibility so presentation or decision logic cannot silently modify the underlying basketball forecast.

## Core Capabilities

### Deterministic Basketball Projection

The projection engine produces an independent projected score, spread, and total using basketball context including:

- Team strength and efficiency
- Opponent-adjusted performance
- Recent form
- Home / road context
- Schedule and rest
- Rotation availability
- Player injury impact
- Replacement and depth effects

Sportsbook lines are introduced **after** the basketball projection is calculated, allowing the system to measure model-vs-market divergence without using the market to create the forecast itself.

### Injury Intelligence

Possession Atlas evaluates injuries as more than a simple OUT / ACTIVE flag.

The system considers:

- Player role and importance
- Star, rotation, and depth classifications
- Recent playing time
- Replacement quality
- Unavailable rotation minutes
- Team depth depletion
- Whether a long-term absence is already reflected in recent team performance

This produces an incremental injury adjustment rather than treating every unavailable player equally.

### Market Intelligence

Sportsbook information is captured across the pregame lifecycle to surface:

- Consensus spreads and totals
- Available prices
- Alternate markets
- Model edge
- Line movement
- Break-even probability
- Morning vs. pretip market changes

Provider integrations include ESPN, The Odds API, and DunkAPI.

External providers use caching, retry/failover behavior, freshness controls, and graceful degraded states so a provider failure does not silently corrupt the model.

## Risk Profiles

The same basketball projection can be evaluated through three deterministic decision profiles:

**Conservative** — prioritizes additional line protection and lower-risk prices.

**Moderate** — represents the primary model recommendation and balances projected edge, uncertainty, and sportsbook price.

**Aggressive** — searches for higher-return alternate lines while enforcing minimum probability and edge requirements.

These profiles change **line selection and risk tolerance**, not the underlying basketball projection.

## Prediction Receipts & Evaluation

Every eligible prediction leaves a receipt.

Morning and final pretip decisions are stored before the game begins, preserving the projection, sportsbook context, selected line, model version, and information available at decision time.

After games finish, the system automatically grades those stored decisions against final results.

This enables:

- Win/loss/push tracking
- Flat-stake hypothetical ROI
- Performance by risk profile
- Performance by prediction stage
- Immutable historical evaluation
- No retroactive editing of predictions after outcomes are known

The goal is to evaluate what the system actually knew and recommended at the time—not reconstruct a prediction after the game.

## Quality Controls

Possession Atlas includes independent safeguards for:

- Missing or stale data
- Provider availability
- Injury uncertainty
- Extreme model/market divergence
- Prediction readiness
- Snapshot and model-version compatibility
- Pregame timing
- Result grading integrity

Quality-control logic can qualify or suppress a recommendation without silently changing the quantitative projection.

## Model Explainability

The interface exposes the reasoning and evidence behind each recommendation, including:

- Projected score
- Model spread and total
- Model-vs-market edge
- Confidence
- Injury adjustments
- Important unavailable players
- Market movement
- Risk factors
- Team-strength context
- Risk-profile alternatives

The objective is decision support rather than a black-box pick generator.

## Automated Testing

The repository includes regression and integrity tests covering areas such as:

- Projection behavior
- Forecast storage
- Provider usage
- Pregame lifecycle
- Injury impact
- Risk-profile behavior
- Results integrity
- Public display behavior
- Model-version compatibility

Run the full suite with:

```bash
npm test
```

Create a production build with:

```bash
npm run build
```

## Technology

- **Next.js 16**
- **React 19**
- **TypeScript**
- **PostgreSQL / Supabase**
- **Tailwind CSS**
- **REST APIs**
- **Vercel**
- **Git / GitHub**

External basketball and market data is sourced through ESPN, The Odds API, and DunkAPI.

## Production Design

Possession Atlas separates data ingestion from page rendering.

Paid/external provider calls are performed through controlled ingestion jobs rather than normal page loads. Stored provider snapshots and prediction receipts allow the application to serve model output without repeatedly calling upstream services.

The application also supports scheduled forecast, ingestion, pretip, recomputation, and grading workflows.

## Repository

Additional technical documentation is available in:

- `V2_ARCHITECTURE.md` — system architecture
- `V2_SETUP.md` — local and database setup
- `supabase/` — database migrations
- `tests/` — regression and integrity tests
- `src/` — application, model, provider, and lifecycle code

## Disclaimer

Possession Atlas is an independent software engineering and analytics project built for educational and portfolio purposes. Model outputs and hypothetical performance metrics are not financial advice or guarantees of future results.
