-- Add Homeowner Vehicles and Pets tables (3NF normalized) with Row Level Security

create table if not exists public.homeowner_vehicles (
  id uuid primary key default gen_random_uuid(),
  homeowner_id uuid not null references public.homeowners(id) on delete cascade,
  unit_id uuid references public.units(id) on delete set null,
  vehicle_type text not null check (
    vehicle_type in ('Car', 'Motorcycle', 'SUV / Van', 'Bicycle / E-Bike', 'Other')
  ),
  plate_number text not null,
  make_model text,
  color text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_homeowner_vehicles_homeowner_id
  on public.homeowner_vehicles(homeowner_id);
create unique index if not exists uq_homeowner_vehicles_plate
  on public.homeowner_vehicles(homeowner_id, lower(plate_number));

create trigger trg_homeowner_vehicles_updated_at
  before update on public.homeowner_vehicles
  for each row execute function public.set_updated_at();

alter table public.homeowner_vehicles enable row level security;

create policy "homeowner_vehicles_admin_all" on public.homeowner_vehicles
  for all using (public.is_active_admin()) with check (public.is_active_admin());

create policy "homeowner_vehicles_own_homeowner" on public.homeowner_vehicles
  for all
  using (homeowner_id = public.current_approved_homeowner_id())
  with check (homeowner_id = public.current_approved_homeowner_id());

create table if not exists public.homeowner_pets (
  id uuid primary key default gen_random_uuid(),
  homeowner_id uuid not null references public.homeowners(id) on delete cascade,
  unit_id uuid references public.units(id) on delete set null,
  pet_name text not null,
  pet_type text not null check (pet_type in ('Dog', 'Cat', 'Bird', 'Other')),
  breed text,
  color text,
  notes text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_homeowner_pets_homeowner_id
  on public.homeowner_pets(homeowner_id);

create trigger trg_homeowner_pets_updated_at
  before update on public.homeowner_pets
  for each row execute function public.set_updated_at();

alter table public.homeowner_pets enable row level security;

create policy "homeowner_pets_admin_all" on public.homeowner_pets
  for all using (public.is_active_admin()) with check (public.is_active_admin());

create policy "homeowner_pets_own_homeowner" on public.homeowner_pets
  for all
  using (homeowner_id = public.current_approved_homeowner_id())
  with check (homeowner_id = public.current_approved_homeowner_id());
