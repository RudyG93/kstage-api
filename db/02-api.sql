-- Tout ce que l'API a le droit de voir : des vues dans un schéma à part, et un utilisateur
-- qui ne lit qu'elles.
--
-- Ce fichier sert deux fois, sans y changer un mot : à la base d'essai, et à la vraie, où il
-- part dans une migration de KStage. Il ne crée donc que des choses à lui.
--
-- Attention : une vue lit les tables avec les droits de son propriétaire. Les règles de
-- sécurité (RLS) de KStage ne s'appliquent PAS à travers elle. Chaque règle de visibilité
-- doit être écrite ici, et testée dans `test/`.

create schema api;

-- `security_barrier` : les filtres de la vue passent toujours avant ceux de la demande.
create view api.groups with (security_barrier) as
select
  g.slug,
  g.name,
  case when g.is_solo then 'soloist' else 'group' end as kind,
  g.agency,
  g.debut_date::text as debut_date,
  case
    when g.disbanded_on <= today.kst then 'disbanded'
    when g.debut_date > today.kst then 'pre_debut'
    when g.on_hiatus then 'hiatus'
    else 'active'
  end as status,
  -- L'année seulement : quand KStage ne connaît qu'elle, il range le 31 décembre.
  case when g.disbanded_on <= today.kst then extract(year from g.disbanded_on)::int end
    as disbanded_year,
  -- Un soliste n'a pas de page de groupe : son adresse est celle de l'artiste.
  case
    when g.artist_slug is not null then '/artists/' || g.artist_slug
    else '/groups/' || g.slug
  end as kstage_path,
  g.discreet or g.part_of is not null as is_unlisted,
  -- « (G)I-DLE » → « gidle » : la même réduction que `searchKey`, dans groups.service.ts.
  array(
    select key
    from unnest(array[g.name, g.slug] || g.name_aliases) as spelling,
      regexp_replace(lower(normalize(spelling, nfc)), '[^[:alnum:]]+', '', 'g') as key
    where key <> ''
  ) as search_keys
from public.groups as g
cross join (select (now() at time zone 'Asia/Seoul')::date as kst) as today
-- La règle de KStage : pas d'image, pas de publication.
where g.image_url is not null;

-- L'utilisateur de l'API. Sans mot de passe ici : il ne peut pas encore se connecter.
create role kstage_api login connection limit 5;
-- Deux filets de plus : lecture seule, et trois secondes au plus par demande.
alter role kstage_api set default_transaction_read_only = on;
alter role kstage_api set statement_timeout = '3s';

grant usage on schema api to kstage_api;
grant select on api.groups to kstage_api;
