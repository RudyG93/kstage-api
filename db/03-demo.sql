-- Des données inventées, pour développer et tester sans la vraie base.
-- Chaque ligne existe pour une règle : le commentaire dit laquelle.

alter role kstage_api password 'demo';

insert into public.groups
  (slug, name, name_aliases, agency, debut_date, disbanded_on, on_hiatus, is_solo, artist_slug, image_url, discreet)
values
  -- Des groupes ordinaires.
  ('paper-comet', 'Paper Comet', '{페이퍼코멧,PPCT}', 'Tidal Works', '2024-05-02', null, false, false, null, 'x', false),
  ('low-tide-club', 'Low Tide Club', '{}', 'Tidal Works', '2021-03-15', null, false, false, null, 'x', false),
  ('n-ova', '(N)O-VA', '{엔오바}', 'Glasshouse', '2022-08-30', null, false, false, null, 'x', false),
  ('velvet-static', 'Velvet Static', '{}', null, null, null, false, false, null, 'x', false),
  -- Le nom contient « comet » sans commencer par lui : après Paper Comet, trouvé par « comet ».
  ('halfcomet', 'Halfcomet', '{}', 'Glasshouse', '2023-01-09', null, false, false, null, 'x', false),
  ('comet', 'COMET', '{}', 'Orbit Line', '2020-02-20', null, false, false, null, 'x', false),
  -- En pause.
  ('sundial', 'Sundial', '{Sün-dial №9,サンダイアル}', 'Orbit Line', '2019-06-11', null, true, false, null, 'x', false),
  -- Séparé ; l'année seule est connue, rangée au 31 décembre.
  ('last-tram', 'Last Tram', '{}', 'Orbit Line', '2016-10-04', '2024-12-31', false, false, null, 'x', false),
  -- Pas encore débuté.
  ('first-light', 'First Light', '{}', 'Glasshouse', '2099-01-01', null, false, false, null, 'x', false),
  -- Un soliste dont la page a un autre slug que lui.
  ('mio', 'Mio', '{미오}', 'Tidal Works', '2025-04-18', null, false, true, 'mio-of-paper-comet', 'x', false),
  -- Discret : absent de la liste, trouvé par la recherche.
  ('quiet-harbor', 'Quiet Harbor', '{}', null, '2023-11-11', null, false, false, null, 'x', true),
  -- Ni lettre ni chiffre dans le nom.
  ('infinity', '∞!', '{}', null, '2018-08-08', null, false, false, null, 'x', false),
  -- Sans image : n'existe pas pour l'API, même en le cherchant.
  ('no-picture-yet', 'No Picture Yet', '{}', 'Orbit Line', '2026-12-01', null, false, false, null, null, false);

-- Une sous-unité dont tout sort au nom de son groupe : absente de la liste, elle aussi.
insert into public.groups (slug, name, image_url, part_of)
select 'paper-comet-dawn', 'Paper Comet Dawn', 'x', id
from public.groups
where slug = 'paper-comet';

update public.groups set wiki_page = 'Paper Comet', mbid = '00000000-0000-4000-8000-0000000000aa'
where slug = 'paper-comet';
update public.groups set wiki_page = 'Low Tide Club' where slug = 'low-tide-club';

insert into public.members (group_id, stage_name, status, on_hiatus, slug)
select g.id, m.stage_name, m.status::public.member_status, m.on_hiatus, m.slug
from (values
  ('paper-comet', 'Sol', 'active', false, null),
  ('paper-comet', 'Haneul', 'active', false, null),
  ('paper-comet', 'Mio', 'active', true, null),
  ('paper-comet', 'Ari', 'former', false, null),
  -- Le seul « membre » d'un soliste, c'est lui : sa fiche n'en montre aucun. Son slug est
  -- celui de sa page : dans KStage, un déclencheur le recopie dans `groups.artist_slug`.
  ('mio', 'Mio', 'active', false, 'mio-of-paper-comet')
) as m (group_slug, stage_name, status, on_hiatus, slug)
join public.groups as g on g.slug = m.group_slug;

insert into public.discs (group_id, mbid, title, kind, released_on)
select g.id, d.mbid::uuid, d.title, d.kind, d.released_on::date
from (values
  ('paper-comet', '00000000-0000-4000-8000-000000000101', 'Second Orbit', 'album', '2026-03-09'),
  -- Deux disques le même jour : l'ordre doit rester le même d'une page à l'autre.
  ('paper-comet', '00000000-0000-4000-8000-000000000102', 'Second Orbit (Inst.)', 'album', '2026-03-09'),
  -- Un 1er du mois, un 1er janvier : le jour est peut-être inventé.
  ('paper-comet', '00000000-0000-4000-8000-000000000103', 'Night Ferry', 'ep', '2025-05-01'),
  ('paper-comet', '00000000-0000-4000-8000-000000000104', 'Demo Tape', 'single', '2024-01-01'),
  -- Apple a déjà la liste de cet artiste : cette ligne ne sort pas.
  ('comet', '00000000-0000-4000-8000-000000000107', 'Only On MusicBrainz', 'album', '2025-04-11'),
  ('quiet-harbor', '00000000-0000-4000-8000-000000000105', 'Breakwater', 'single', '2024-06-14'),
  ('no-picture-yet', '00000000-0000-4000-8000-000000000106', 'Unseen', 'single', '2026-12-02')
) as d (group_slug, mbid, title, kind, released_on)
join public.groups as g on g.slug = d.group_slug;

-- COMET est chez Apple Music : c'est cette liste-là qui compte.
insert into public.apple_albums (group_id, album_id, title, kind, released_on, stores)
select g.id, a.album_id, a.title, a.kind, a.released_on::date, a.stores::text[]
from (values
  ('comet', 9001, 'Long Way Round', 'album', '2026-01-16', '{us,kr}'),
  -- Le même, traduit.
  ('comet', 9002, '먼 길', 'album', '2026-01-16', '{us,jp}'),
  -- Sorti seul pour annoncer l'album.
  ('comet', 9003, 'Long Way Round', 'single', '2025-12-19', '{us}'),
  -- Ressorti au Japon deux ans après. Et un vrai 1er du mois.
  ('comet', 9004, 'First Contact', 'ep', '2023-06-14', '{jp}'),
  ('comet', 9005, 'First Contact', 'ep', '2021-10-01', '{us}'),
  -- Pour un vieux disque, Apple aussi ne connaît parfois que l'année.
  ('comet', 9006, 'Ice Core', 'single', '2020-01-01', '{us}'),
  -- Apple connaît cet artiste, pas MusicBrainz.
  ('n-ova', 9008, 'Flare', 'single', '2025-11-20', '{us}'),
  ('no-picture-yet', 9007, 'Unseen', 'single', '2026-12-02', '{us}')
) as a (group_slug, album_id, title, kind, released_on, stores)
join public.groups as g on g.slug = a.group_slug;

-- Kpop Wiki, en dernier recours : ni Apple ni MusicBrainz ne connaissent Low Tide Club.
insert into public.wiki_discs (group_id, spotify_id, title, kind, released_on)
select g.id, rpad(w.title_key, 22, '0'), w.title, w.kind, w.released_on::date
from (values
  ('low-tide-club', 'ebb', 'Ebb', 'ep', '2025-09-01'),
  -- Une édition du même disque : le site ne la montre pas.
  ('low-tide-club', 'ebbinst', 'Ebb (Instrumental)', 'ep', '2025-09-01'),
  -- MusicBrainz, puis Apple, ont déjà la liste de ces deux-là : ces lignes ne sortent pas.
  ('quiet-harbor', 'wiki1', 'Only On The Wiki', 'album', '2025-04-11'),
  ('n-ova', 'wiki2', 'Only On The Wiki', 'album', '2025-04-11')
) as w (group_slug, title_key, title, kind, released_on)
join public.groups as g on g.slug = w.group_slug;

insert into public.sources (id, name, type, url) values
  ('00000000-0000-4000-8000-0000000000bb', 'Releases', 'kpop_wiki', 'https://kpop.fandom.com/wiki/Release_Calendar'),
  ('00000000-0000-4000-8000-0000000000ee', 'Visitors', 'community', 'https://kstage.vercel.app/demo'),
  -- Deux sources que l'API ne redonne pas : KOPIS, et une que KStage ajouterait demain.
  ('00000000-0000-4000-8000-0000000000cc', 'Concerts in Korea', 'kopis', 'https://www.kopis.or.kr/demo'),
  ('00000000-0000-4000-8000-0000000000dd', 'Tomorrow', 'added_tomorrow', 'https://tomorrow.example');

-- Les sorties de janvier 2027. `start_at` est écrit en heure de Corée.
insert into public.events (id, group_id, type, title, start_at, status, hidden, source_url, source_id)
select e.id::uuid, g.id, e.type::public.event_type, e.title, e.start_at::timestamptz,
  e.status::public.event_status, e.hidden, e.source_url, e.source_id::uuid
from (values
  -- Une vraie heure, y compris à minuit.
  ('00000000-0000-4000-8000-000000000201', 'paper-comet', 'release', 'Paper Comet 3rd EP – Third Orbit (2027)', '2027-01-18 18:00+09', 'confirmed', false, 'https://kpopofficial.com/album/third-orbit/', null),
  ('00000000-0000-4000-8000-000000000202', 'low-tide-club', 'release', 'Undertow', '2027-01-18 00:00+09', 'confirmed', false, 'https://www.youtube.com/watch?v=aaaaaaaaaaa', null),
  -- Jour connu, heure inconnue : rangée à minuit, ou à 18:00 par le robot des débuts.
  ('00000000-0000-4000-8000-000000000203', 'velvet-static', 'release', 'Snowfield', '2027-01-18 00:00+09', 'tentative', false, 'https://kpop.fandom.com/wiki/Snowfield', null),
  -- La même journée, sans heure elle non plus : seul l'identifiant les départage.
  ('00000000-0000-4000-8000-000000000212', 'mio', 'release', 'Small Hours', '2027-01-18 00:00+09', 'tentative', false, null, null),
  ('00000000-0000-4000-8000-000000000204', 'n-ova', 'release', '(N)O-VA debut', '2027-01-20 18:00+09', 'tentative', false, 'https://en.wikipedia.org/wiki/2027_in_South_Korean_music', null),
  -- Le premier et le dernier jour du mois, qui sont encore la veille en Europe.
  ('00000000-0000-4000-8000-000000000205', 'comet', 'release', 'Perihelion', '2027-01-01 00:00+09', 'tentative', false, null, '00000000-0000-4000-8000-0000000000bb'),
  ('00000000-0000-4000-8000-000000000206', 'comet', 'release', 'Aphelion', '2027-02-01 00:00+09', 'tentative', false, null, '00000000-0000-4000-8000-0000000000ee'),
  -- Annulée : montrée, et signalée.
  ('00000000-0000-4000-8000-000000000207', 'sundial', 'release', 'Noon', '2027-01-25 18:00+09', 'cancelled', false, 'https://kpop.fandom.com/wiki/Noon', null),
  -- Un artiste discret : seulement si on le demande.
  ('00000000-0000-4000-8000-000000000208', 'quiet-harbor', 'release', 'Low Lights', '2027-01-12 18:00+09', 'confirmed', false, null, null),
  -- Le disque d'un membre, rangé chez son groupe ; le nom est entre guillemets.
  ('00000000-0000-4000-8000-000000000214', 'paper-comet', 'release', 'SOL (Paper Comet) – 1st Mini Album “Daybreak” (2027)', '2027-01-28 18:00+09', 'confirmed', false, null, null),
  -- Une soliste, sous son nom entier : il reste le sien.
  ('00000000-0000-4000-8000-000000000215', 'mio', 'release', 'HAYASHI MIO 2nd Single – Lantern (2027)', '2027-01-29 18:00+09', 'confirmed', false, null, null),
  -- Jamais montrées : cachée, groupe sans image, source pas encore admise, et un clip, qui
  -- n'est pas une sortie.
  ('00000000-0000-4000-8000-000000000209', 'paper-comet', 'release', 'Third Orbit (duplicate)', '2027-01-19 18:00+09', 'confirmed', true, null, null),
  ('00000000-0000-4000-8000-000000000210', 'no-picture-yet', 'release', 'Unseen Again', '2027-01-13 18:00+09', 'confirmed', false, null, null),
  ('00000000-0000-4000-8000-000000000213', 'paper-comet', 'release', 'Unchecked', '2027-01-14 18:00+09', 'confirmed', false, 'https://tomorrow.example/unchecked', '00000000-0000-4000-8000-0000000000dd'),
  ('00000000-0000-4000-8000-000000000211', 'paper-comet', 'mv', 'Paper Comet ''Third Orbit'' MV', '2027-01-18 18:00+09', 'confirmed', false, null, null)
) as e (id, group_slug, type, title, start_at, status, hidden, source_url, source_id)
join public.groups as g on g.slug = e.group_slug;

-- KStage donne une page à chaque sortie, quelques heures après l'avoir apprise.
update public.events set slug = 'paper-comet-third-orbit'
where id = '00000000-0000-4000-8000-000000000201';

-- Hier et aujourd'hui, pour la règle « sans date, on part d'aujourd'hui ».
insert into public.events (group_id, type, title, start_at, status)
select g.id, 'release', e.title, (e.day || ' 00:00+09')::timestamptz, 'tentative'
from (select (now() at time zone 'Asia/Seoul')::date as kst) as today
cross join lateral (values ('Out Today', today.kst), ('Out Yesterday', today.kst - 1)) as e (title, day)
join public.groups as g on g.slug = 'halfcomet';

-- Les concerts : le jour dans la ville, rangé à minuit, heure de Corée.
insert into public.events
  (id, group_id, type, title, start_at, end_at, status, hidden, venue, city, country, ticket_url, source_url, source_id)
select e.id::uuid, g.id, 'concert', e.title, e.start_at::timestamptz, e.end_at::timestamptz,
  e.status::public.event_status, e.hidden, e.venue, e.city, e.country, e.ticket_url, e.source_url,
  e.source_id::uuid
from (values
  -- Deux soirs, et une billetterie.
  ('00000000-0000-4000-8000-000000000301', 'paper-comet', 'Paris — Low Tide', '2027-03-06 00:00+09', '2027-03-07 00:00+09', 'confirmed', false, 'Salle des Quais', 'Paris', 'France', 'https://tickets.example/low-tide', 'https://kpop.fandom.com/wiki/Low_Tide', null),
  ('00000000-0000-4000-8000-000000000302', 'paper-comet', 'Los Angeles — Low Tide', '2027-03-14 00:00+09', '2027-03-14 00:00+09', 'confirmed', false, null, 'Los Angeles', 'United States', null, 'https://kpop.fandom.com/wiki/Low_Tide', null),
  -- Le même jour que le précédent, ailleurs.
  ('00000000-0000-4000-8000-000000000307', 'comet', 'Tokyo — Perihelion', '2027-03-14 00:00+09', '2027-03-14 00:00+09', 'confirmed', false, 'Hall Kita', 'Tokyo', 'Japan', null, null, null),
  -- Saisi à la main : ni fin, ni pays, ni source.
  ('00000000-0000-4000-8000-000000000303', 'sundial', 'Solstice Fan Meeting', '2027-03-20 00:00+09', null, 'cancelled', false, null, 'Seoul', null, null, null, null),
  ('00000000-0000-4000-8000-000000000304', 'quiet-harbor', 'Busan — Harbor Night', '2027-03-08 00:00+09', '2027-03-08 00:00+09', 'confirmed', false, 'Pier 4', 'Busan', 'South Korea', 'https://tickets.example/harbor-night', null, null),
  ('00000000-0000-4000-8000-000000000305', 'paper-comet', 'Lyon — Low Tide', '2027-03-09 00:00+09', '2027-03-09 00:00+09', 'confirmed', true, null, 'Lyon', 'France', null, null, null),
  ('00000000-0000-4000-8000-000000000306', 'no-picture-yet', 'Osaka — Unseen', '2027-03-10 00:00+09', '2027-03-10 00:00+09', 'confirmed', false, null, 'Osaka', 'Japan', null, null, null),
  ('00000000-0000-4000-8000-000000000308', 'velvet-static', 'Incheon — Snowfield', '2027-03-21 00:00+09', '2027-03-21 00:00+09', 'confirmed', false, 'Hall Bada', 'Incheon', 'South Korea', null, 'https://www.kopis.or.kr/demo/1', '00000000-0000-4000-8000-0000000000cc')
) as e (id, group_slug, title, start_at, end_at, status, hidden, venue, city, country, ticket_url, source_url, source_id)
join public.groups as g on g.slug = e.group_slug;
