-- AquaFarm AI — Complete Supabase (PostgreSQL) Schema Reference
-- Run this in your Supabase SQL Editor when enabling Supabase persistence.
-- Security: Enable Row Level Security (RLS) on all tables. Never expose SUPABASE_SECRET_KEY in frontend code.

create extension if not exists "pgcrypto";

create table if not exists public.districts (
  id text primary key,
  name_en text not null,
  name_te text not null,
  hq_en text not null,
  hq_te text not null,
  lat double precision not null,
  lng double precision not null,
  created_at timestamptz not null default now()
);

create table if not exists public.species (
  id text primary key,
  category text not null check (category in ('fish', 'shrimp')),
  name_en text not null,
  name_te text not null,
  scientific_name text,
  created_at timestamptz not null default now()
);

create table if not exists public.farmers (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique references auth.users(id) on delete cascade,
  name text not null,
  mobile text not null unique,
  state text not null default 'Andhra Pradesh',
  district text not null,
  village text default '',
  preferred_language text not null default 'te' check (preferred_language in ('en', 'te')),
  role text not null default 'farmer' check (role in ('farmer', 'admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.ponds (
  id uuid primary key default gen_random_uuid(),
  farmer_id uuid not null references public.farmers(id) on delete cascade,
  name text not null,
  area_acres double precision not null check (area_acres > 0),
  species text not null check (species in ('fish', 'shrimp')),
  variety text default '',
  water_source text default '',
  farming_type text default '',
  stocking_date date not null default current_date,
  initial_stocking_qty integer not null default 0 check (initial_stocking_qty >= 0),
  farming_stage text not null default 'grow_out',
  notes text default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.pond_logs (
  id uuid primary key default gen_random_uuid(),
  farmer_id uuid not null references public.farmers(id) on delete cascade,
  pond_id uuid not null references public.ponds(id) on delete cascade,
  log_date date not null default current_date,
  water_temp_c double precision,
  ph double precision check (ph is null or (ph >= 0 and ph <= 14)),
  dissolved_oxygen double precision check (dissolved_oxygen is null or dissolved_oxygen >= 0),
  ammonia double precision check (ammonia is null or ammonia >= 0),
  salinity double precision check (salinity is null or salinity >= 0),
  feed_quantity_kg double precision not null default 0 check (feed_quantity_kg >= 0),
  feeding_frequency integer not null default 2 check (feeding_frequency >= 0),
  feeding_response text default 'good',
  mortality_count integer not null default 0 check (mortality_count >= 0),
  water_appearance text default 'light_green',
  aerator_hours double precision default 0,
  water_exchange_pct double precision default 0,
  observations text default '',
  entry_method text not null default 'manual' check (entry_method in ('manual', 'voice_confirmed')),
  created_at timestamptz not null default now()
);

create table if not exists public.water_quality_reports (
  id uuid primary key default gen_random_uuid(),
  farmer_id uuid not null references public.farmers(id) on delete cascade,
  pond_id uuid not null references public.ponds(id) on delete cascade,
  testing_date date not null default current_date,
  report_ref text not null,
  lab_name text not null,
  extraction_method text not null default 'manual_entry' check (extraction_method in ('gemini_vision', 'manual_entry', 'voice_confirmed')),
  confirmed boolean not null default false,
  measurements jsonb not null,
  created_at timestamptz not null default now()
);

create table if not exists public.schemes (
  id text primary key,
  category text not null check (category in ('ap_state', 'central', 'registration', 'electricity', 'compliance')),
  title_en text not null,
  title_te text not null,
  department_en text not null,
  department_te text not null,
  summary_en text not null,
  summary_te text not null,
  eligibility_en text,
  eligibility_te text,
  benefits_en text,
  benefits_te text,
  required_docs_en text,
  required_docs_te text,
  official_url text not null,
  application_portal_url text,
  status text not null default 'verify',
  last_verified_at timestamptz,
  updated_at timestamptz not null default now()
);

create table if not exists public.market_prices (
  id uuid primary key default gen_random_uuid(),
  district_id text references public.districts(id),
  mandal text default '',
  market_name text not null,
  species text not null check (species in ('fish', 'shrimp')),
  variety text not null,
  size_grade text default '',
  wholesale_price_per_kg double precision,
  retail_price_per_kg double precision,
  farm_gate_price_per_kg double precision,
  production_qty_tonnes double precision,
  source text not null,
  data_status text not null check (data_status in ('live', 'official', 'historical', 'manual')),
  collected_on date not null default current_date,
  updated_at timestamptz not null default now()
);

create table if not exists public.weather_records (
  id uuid primary key default gen_random_uuid(),
  farmer_id uuid references public.farmers(id) on delete set null,
  district_id text references public.districts(id),
  lat double precision not null,
  lng double precision not null,
  payload jsonb not null,
  source text not null,
  fetched_at timestamptz not null default now()
);

create table if not exists public.weather_alerts (
  id uuid primary key default gen_random_uuid(),
  district_id text references public.districts(id),
  level text not null check (level in ('info', 'caution', 'warning')),
  title_en text not null,
  title_te text not null,
  detail_en text not null,
  detail_te text not null,
  active_until timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.laboratories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  district_id text references public.districts(id),
  address text not null,
  phone text not null,
  services text[] default '{}',
  timings text default '',
  lat double precision,
  lng double precision,
  verified boolean not null default false,
  updated_at timestamptz not null default now()
);

create table if not exists public.expert_requests (
  id uuid primary key default gen_random_uuid(),
  farmer_id uuid not null references public.farmers(id) on delete cascade,
  pond_id uuid references public.ponds(id) on delete set null,
  farmer_name text not null,
  pond_location text not null,
  species text not null check (species in ('fish', 'shrimp')),
  symptoms text default '',
  problem_description text not null,
  contact_phone text not null,
  entry_method text not null default 'manual' check (entry_method in ('manual', 'voice_confirmed')),
  status text not null default 'submitted' check (status in ('submitted', 'in_review', 'resolved')),
  created_at timestamptz not null default now()
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  farmer_id uuid not null references public.farmers(id) on delete cascade,
  title_en text not null,
  title_te text not null,
  body_en text,
  body_te text,
  read boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.voice_form_records (
  id uuid primary key default gen_random_uuid(),
  farmer_id uuid not null references public.farmers(id) on delete cascade,
  form_type text not null check (form_type in ('profile', 'pond', 'daily_log', 'water_report', 'expert_request')),
  transcript text not null,
  extracted_fields jsonb not null,
  language text not null default 'te',
  confirmed boolean not null default false,
  created_at timestamptz not null default now()
);

-- Enable Row Level Security (RLS)
alter table public.farmers enable row level security;
alter table public.ponds enable row level security;
alter table public.pond_logs enable row level security;
alter table public.water_quality_reports enable row level security;
alter table public.expert_requests enable row level security;
alter table public.notifications enable row level security;
alter table public.voice_form_records enable row level security;
alter table public.districts enable row level security;
alter table public.species enable row level security;
alter table public.schemes enable row level security;
alter table public.market_prices enable row level security;
alter table public.laboratories enable row level security;
alter table public.weather_alerts enable row level security;

-- Farmer-scoped policies
create policy "farmers_select_own" on public.farmers for select using (auth.uid() = auth_user_id);
create policy "farmers_update_own" on public.farmers for update using (auth.uid() = auth_user_id);

create policy "ponds_own_all" on public.ponds for all using (
  farmer_id in (select id from public.farmers where auth_user_id = auth.uid())
);
create policy "pond_logs_own_all" on public.pond_logs for all using (
  farmer_id in (select id from public.farmers where auth_user_id = auth.uid())
);
create policy "reports_own_all" on public.water_quality_reports for all using (
  farmer_id in (select id from public.farmers where auth_user_id = auth.uid())
);
create policy "expert_requests_own_all" on public.expert_requests for all using (
  farmer_id in (select id from public.farmers where auth_user_id = auth.uid())
);
create policy "notifications_own_all" on public.notifications for all using (
  farmer_id in (select id from public.farmers where auth_user_id = auth.uid())
);
create policy "voice_forms_own_all" on public.voice_form_records for all using (
  farmer_id in (select id from public.farmers where auth_user_id = auth.uid())
);

-- Public read-only reference tables
create policy "districts_read" on public.districts for select using (true);
create policy "species_read" on public.species for select using (true);
create policy "schemes_read" on public.schemes for select using (true);
create policy "markets_read" on public.market_prices for select using (true);
create policy "labs_read" on public.laboratories for select using (true);
create policy "alerts_read" on public.weather_alerts for select using (true);
