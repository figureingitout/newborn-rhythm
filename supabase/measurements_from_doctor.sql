-- Marks a saved measurement as taken by the doctor. Existing rows stay unmarked.
alter table public.baby_measurements add column if not exists from_doctor boolean not null default false;
