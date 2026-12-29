-- Une copie réduite des tables de KStage, pour la base d'essai seulement.
-- Les noms et les types sont ceux de KStage ; les colonnes inutiles ici manquent.
-- Ce fichier ne va jamais sur la vraie base. `test/kstage/run.sh` rejoue tous les tests sur
-- les vraies tables : si cette copie s'en éloigne, il échoue.

create type public.member_status as enum ('active', 'former', 'pre_debut', 'deceased');
create type public.event_status as enum ('confirmed', 'tentative', 'cancelled');
create type public.event_type as enum
  ('mv', 'music_show', 'live', 'anniversary', 'concert', 'other', 'release');

create table public.groups (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  name_aliases text[] not null default '{}',
  agency text,
  debut_date date,
  disbanded_on date,
  on_hiatus boolean not null default false,
  is_solo boolean not null default false,
  artist_slug text,
  wiki_page text,
  mbid uuid,
  image_url text,
  discreet boolean not null default false,
  part_of uuid references public.groups (id) on delete set null
);

create table public.members (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  stage_name text not null,
  slug text,
  status public.member_status not null default 'active',
  on_hiatus boolean not null default false
);

create table public.discs (
  group_id uuid not null references public.groups (id) on delete cascade,
  mbid uuid not null,
  title text not null,
  kind text not null check (kind in ('album', 'ep', 'single')),
  released_on date not null,
  primary key (group_id, mbid)
);

create table public.apple_albums (
  group_id uuid not null references public.groups (id) on delete cascade,
  album_id bigint not null,
  title text not null,
  kind text not null check (kind in ('album', 'ep', 'single')),
  released_on date not null,
  stores text[] not null,
  primary key (group_id, album_id)
);

create table public.wiki_discs (
  group_id uuid not null references public.groups (id) on delete cascade,
  spotify_id text not null,
  title text not null,
  kind text not null check (kind in ('album', 'ep', 'single')),
  released_on date not null,
  primary key (group_id, spotify_id)
);

create table public.sources (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  type text not null,
  url text not null
);

create table public.events (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  type public.event_type not null,
  title text not null,
  start_at timestamptz not null,
  end_at timestamptz,
  status public.event_status not null default 'confirmed',
  hidden boolean not null default false,
  source_id uuid references public.sources (id) on delete set null,
  source_url text,
  venue text,
  city text,
  country text,
  ticket_url text,
  slug text unique
);

-- Les mêmes index que KStage : sans eux, un temps de réponse mesuré ici ne voudrait rien dire.
create index on public.members (group_id);
create index on public.events (group_id, start_at);
create index on public.events (type, start_at);
create index on public.discs (released_on);
