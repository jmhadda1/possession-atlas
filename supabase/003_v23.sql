-- Possession Atlas V2.3 correctness migration. Run once after deploying V2.3 code locally.
alter table public.provider_cache add column if not exists error text;
alter table public.pick_results add column if not exists price integer;
alter table public.pick_results add column if not exists modeled_probability numeric;
alter table public.pick_results add column if not exists implied_probability numeric;
alter table public.pick_results add column if not exists probability_edge numeric;
alter table public.pick_results add column if not exists model_edge_points numeric;
alter table public.pick_results add column if not exists line_type text;
alter table public.pick_results add column if not exists source text;
alter table public.pick_results add column if not exists provider_fetched_at timestamptz;
alter table public.pick_results add column if not exists schema_version integer not null default 2;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.provider_cache, public.pick_results, public.prediction_snapshots, public.games TO service_role;

-- Frozen prediction/result receipts: inserts are allowed, updates are rejected.
create or replace function public.possession_atlas_reject_receipt_update()
returns trigger language plpgsql as $$
begin
  raise exception 'Possession Atlas receipts are immutable';
end;
$$;

drop trigger if exists prediction_snapshots_immutable on public.prediction_snapshots;
create trigger prediction_snapshots_immutable before update on public.prediction_snapshots
for each row execute function public.possession_atlas_reject_receipt_update();

drop trigger if exists pick_results_immutable on public.pick_results;
create trigger pick_results_immutable before update on public.pick_results
for each row execute function public.possession_atlas_reject_receipt_update();
