-- Streamlined Onboarding Migration:
-- Add onboarding_completed flag to profiles so newly invited homeowners
-- complete their Resident Information Setup once right after creating their account.

alter table public.profiles
  add column if not exists onboarding_completed boolean not null default true;

create index if not exists idx_profiles_onboarding_completed
  on public.profiles(onboarding_completed);
