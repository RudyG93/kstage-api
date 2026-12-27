-- Une copie réduite des tables de KStage, pour la base d'essai seulement.
-- Les noms et les types sont ceux de KStage ; les colonnes que l'API ne lit pas manquent.
-- Ce fichier ne va jamais sur la vraie base.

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
  image_url text,
  discreet boolean not null default false,
  part_of uuid references public.groups (id) on delete set null
);
