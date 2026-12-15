create extension if not exists pgcrypto;

create table if not exists public.games (
  game_id text primary key,
  commence_time timestamptz not null,
  away_team text not null,
  home_team text not null,
  status text not null default 'scheduled',
  away_score integer,
  home_score integer,
  final_at timestamptz,
  updated_at timestamptz not null default now()
);

create table if not exists public.prediction_snapshots (
  id uuid primary key default gen_random_uuid(),
  snapshot_key text unique not null,
  game_id text not null references public.games(game_id) on delete cascade,
  snapshot_type text not null check (snapshot_type in ('MORNING','AFTERNOON','PRETIP')),
  created_at timestamptz not null default now(),
  payload jsonb not null
);
create index if not exists prediction_snapshots_game_idx on public.prediction_snapshots(game_id, snapshot_type, created_at desc);

create table if not exists public.pick_results (
  id uuid primary key default gen_random_uuid(),
  result_key text unique not null,
  game_id text not null references public.games(game_id) on delete cascade,
  snapshot_type text not null,
  risk_profile text not null,
  market text,
  wager text,
  line numeric,
  final_away integer not null,
  final_home integer not null,
  result text not null check (result in ('WIN','LOSS','PUSH','NO_ACTION')),
  graded_at timestamptz not null default now(),
  metadata jsonb not null default '{}'::jsonb
);
create index if not exists pick_results_game_idx on public.pick_results(game_id, snapshot_type, risk_profile);

create table if not exists public.provider_cache (
  cache_key text primary key,
  provider text not null,
  fetched_at timestamptz not null default now(),
  expires_at timestamptz,
  payload jsonb not null,
  status text not null default 'fresh'
);

alter table public.games enable row level security;
alter table public.prediction_snapshots enable row level security;
alter table public.pick_results enable row level security;
alter table public.provider_cache enable row level security;
-- Server-side service-role access bypasses RLS. No public write policies are created.

-- Possession Atlas server-side permissions
GRANT USAGE ON SCHEMA public TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO service_role;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO service_role;
