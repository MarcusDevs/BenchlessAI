-- Public catalogue content only. A catalogue row is not a safety or prescription decision.
create table if not exists public.exercise_catalog_versions (
  version text primary key,
  published_at timestamptz not null default now(),
  notes text
);

create table if not exists public.exercise_categories (
  slug text primary key,
  name text not null unique,
  sort_order smallint not null default 0
);

create table if not exists public.muscle_groups (
  slug text primary key,
  name text not null unique,
  sort_order smallint not null default 0
);

create table if not exists public.exercise_equipment_catalog (
  slug text primary key,
  name text not null unique,
  sort_order smallint not null default 0
);

create table if not exists public.exercise_sources (
  id uuid primary key,
  source_name text not null,
  source_type text not null check (source_type in ('original', 'external')),
  attribution text,
  license text,
  source_url text,
  created_at timestamptz not null default now(),
  unique (source_name, source_url)
);

create table if not exists public.exercises (
  id uuid primary key,
  slug text not null unique,
  name text not null,
  category text not null references public.exercise_categories(slug),
  exercise_type text not null check (exercise_type in ('strength', 'cardio', 'conditioning', 'mobility', 'flexibility', 'plyometric')),
  summary text,
  search_document tsvector generated always as (to_tsvector('simple', name || ' ' || coalesce(summary, ''))) stored,
  instructions jsonb not null default '[]'::jsonb check (jsonb_typeof(instructions) = 'array'),
  difficulty text check (difficulty in ('beginner', 'intermediate', 'advanced')),
  movement_pattern text,
  laterality text check (laterality in ('bilateral', 'unilateral', 'alternating')),
  impact_level text check (impact_level in ('low', 'moderate', 'high')),
  source_id uuid not null references public.exercise_sources(id),
  source_external_id text,
  publication_status text not null default 'draft' check (publication_status in ('draft', 'published', 'retired')),
  catalog_version text not null references public.exercise_catalog_versions(version),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (source_id, source_external_id)
);

create table if not exists public.exercise_muscles (
  exercise_id uuid not null references public.exercises(id) on delete cascade,
  muscle_slug text not null references public.muscle_groups(slug),
  role text not null check (role in ('primary', 'secondary')),
  primary key (exercise_id, muscle_slug)
);

create table if not exists public.exercise_equipment (
  exercise_id uuid not null references public.exercises(id) on delete cascade,
  equipment_slug text not null references public.exercise_equipment_catalog(slug),
  requirement text not null check (requirement in ('required', 'optional')),
  primary key (exercise_id, equipment_slug)
);

create table if not exists public.exercise_media (
  id uuid primary key default gen_random_uuid(),
  exercise_id uuid not null references public.exercises(id) on delete cascade,
  kind text not null check (kind in ('image', 'video')),
  uri text not null,
  alt_text text,
  attribution text,
  license text,
  source_id uuid references public.exercise_sources(id),
  sort_order smallint not null default 0,
  unique (exercise_id, uri)
);

create index if not exists exercises_published_name_idx on public.exercises (name, id) where publication_status = 'published';
create index if not exists exercises_search_document_idx on public.exercises using gin (search_document);
create index if not exists exercises_category_name_idx on public.exercises (category, name) where publication_status = 'published';
create index if not exists exercises_version_idx on public.exercises (catalog_version, publication_status);
create index if not exists exercise_muscles_filter_idx on public.exercise_muscles (muscle_slug, exercise_id);
create index if not exists exercise_equipment_filter_idx on public.exercise_equipment (equipment_slug, exercise_id);
create index if not exists exercise_media_order_idx on public.exercise_media (exercise_id, sort_order);

alter table public.exercise_catalog_versions enable row level security;
alter table public.exercise_categories enable row level security;
alter table public.muscle_groups enable row level security;
alter table public.exercise_equipment_catalog enable row level security;
alter table public.exercise_sources enable row level security;
alter table public.exercises enable row level security;
alter table public.exercise_muscles enable row level security;
alter table public.exercise_equipment enable row level security;
alter table public.exercise_media enable row level security;

create policy "authenticated read catalog versions" on public.exercise_catalog_versions for select to authenticated using (true);
create policy "authenticated read categories" on public.exercise_categories for select to authenticated using (true);
create policy "authenticated read muscles" on public.muscle_groups for select to authenticated using (true);
create policy "authenticated read equipment" on public.exercise_equipment_catalog for select to authenticated using (true);
create policy "authenticated read sources" on public.exercise_sources for select to authenticated using (true);
create policy "authenticated read published exercises" on public.exercises for select to authenticated using (publication_status = 'published');
create policy "authenticated read published exercise muscles" on public.exercise_muscles for select to authenticated using (exists (select 1 from public.exercises e where e.id = exercise_id and e.publication_status = 'published'));
create policy "authenticated read published exercise equipment" on public.exercise_equipment for select to authenticated using (exists (select 1 from public.exercises e where e.id = exercise_id and e.publication_status = 'published'));
create policy "authenticated read published exercise media" on public.exercise_media for select to authenticated using (exists (select 1 from public.exercises e where e.id = exercise_id and e.publication_status = 'published'));

comment on table public.exercises is 'Versioned exercise catalogue. Classification and descriptive attributes are not injury-safety decisions.';
comment on column public.exercises.instructions is 'Ordered plain-language steps, authored as general exercise guidance; not medical advice.';
