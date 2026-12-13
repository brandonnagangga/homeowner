-- Automatically approve any legacy 'pending' homeowner profiles.
-- Homeowners register using an administrator-issued invitation link, so no separate approval step is required.
update public.profiles
set
  approval_status = 'approved',
  approved_at = coalesce(approved_at, now())
where role = 'homeowner'
  and approval_status = 'pending';
