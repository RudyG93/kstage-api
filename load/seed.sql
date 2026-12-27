-- Remplit une copie de la base d'essai autant que la vraie, pour mesurer des temps qui veulent
-- dire quelque chose. Utilisé par `npm run load`. Tout est inventé.
-- La taille vient de KStage, fin décembre 2026 : 360 artistes, 3 800 disques chez Apple.

insert into public.groups (slug, name, name_aliases, agency, debut_date, image_url)
select 'load-' || i, 'Load Group ' || i, array['부하 ' || i, 'LG' || i], 'Load Records',
  date '2012-01-01' + i * 14, 'x'
from generate_series(1, 360) as i;

insert into public.members (group_id, stage_name)
select g.id, 'Member ' || n from public.groups as g, generate_series(1, 6) as n
where g.slug like 'load-%';

insert into public.apple_albums (group_id, album_id, title, kind, released_on, stores)
select g.id, n, 'Record ' || n, (array['album', 'ep', 'single'])[1 + n % 3],
  g.debut_date + n * 97, '{us,jp,kr,id}'
from public.groups as g, generate_series(1, 11) as n
where g.slug like 'load-%';

-- Surtout des clips et des émissions : l'API doit les écarter, comme dans la vraie base.
insert into public.events (group_id, type, title, start_at, status, venue, city, country, source_url)
select g.id, (array['mv', 'music_show', 'release', 'music_show', 'concert', 'mv', 'music_show'])[1 + n % 7]::public.event_type,
  g.name || ' 3rd EP – Title ' || n, now() + (n * 9 - 60) * interval '1 day', 'confirmed',
  'Load Hall', 'Paris', (array['France', 'Japan', 'United States'])[1 + n % 3],
  'https://kpop.fandom.com/wiki/Load_' || n
from public.groups as g, generate_series(1, 21) as n
where g.slug like 'load-%';

analyze;
