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
