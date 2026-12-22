-- Exécutez ce script dans l'éditeur SQL de votre projet Supabase

create table if not exists public.entries (
  id uuid primary key default gen_random_uuid(),
  photo_url text not null,
  date date not null,
  note text not null default '',
  favorite boolean not null default false,
  created_at timestamptz not null default now()
);

-- Index pour accélérer la recherche par jour
create index if not exists idx_entries_date on public.entries (date desc);

-- Activer RLS et autoriser l'accès (à restreindre si vous ajoutez une authentification)
alter table public.entries enable row level security;

create policy "Allow all operations on entries"
  on public.entries
  for all
  using (true)
  with check (true);

-- Bucket de stockage public pour les photos
insert into storage.buckets (id, name, public)
values ('photos', 'photos', true)
on conflict (id) do nothing;

create policy "Public read access for photos"
  on storage.objects
  for select
  using (bucket_id = 'photos');

create policy "Allow upload to photos"
  on storage.objects
  for insert
  with check (bucket_id = 'photos');

create policy "Allow delete from photos"
  on storage.objects
  for delete
  using (bucket_id = 'photos');
