#!/usr/bin/env bash
# L'API marche-t-elle encore avec KStage tel qu'il est aujourd'hui ?
#
#   test/kstage/run.sh ../kstage
#
# Rejoue toutes les migrations de KStage dans une base vide, compare ses vues aux nôtres, puis
# lance tous les tests dessus, et `rules.test.ts`, qui compare ses règles aux nôtres. Tout se passe dans la base d'essai : la vraie n'est pas lue.
set -euo pipefail

kstage=$(realpath "${1:?Usage: test/kstage/run.sh <path to the KStage repository>}")
server=${ADMIN_SERVER_URL:-postgres://postgres:demo@localhost:5433}
copy=kstage_copy
cd "$(dirname "$0")/../.."

# `-X` ignore les réglages personnels ; `ON_ERROR_STOP` s'arrête à la première erreur.
sql() { psql -X -q -v ON_ERROR_STOP=1 "$server/$1" "${@:2}"; }

export PGOPTIONS='-c client_min_messages=error'
sql postgres -c "drop database if exists $copy with (force)" -c "create database $copy"
sql "$copy" -f test/kstage/supabase.sql
# Comme chez Supabase : les fonctions des extensions se trouvent sans dire leur schéma.
sql postgres -c "alter database $copy set search_path = public, extensions"

for migration in "$kstage"/supabase/migrations/*.sql; do
  sql "$copy" --single-transaction -f "$migration" || {
    echo "KStage migration failed: $(basename "$migration")"
    exit 1
  }
done

has_views=$(sql "$copy" -At -c "select count(*) from pg_namespace where nspname = 'api'")
if [ "$has_views" = 0 ]; then
  echo 'KStage does not have the views yet: adding db/02-api.sql.'
  sql "$copy" -f db/02-api.sql
fi

# Le texte de chaque vue, ses options et ses droits. PostgreSQL le réécrit à sa façon : deux
# vues au même sens donnent le même texte.
describe="
  select c.relname, c.reloptions, c.relacl, pg_get_viewdef(c.oid)
  from pg_class as c
  where c.relnamespace = 'api'::regnamespace
  order by 1"
if ! diff <(sql kstage -c "$describe") <(sql "$copy" -c "$describe"); then
  echo 'The views in KStage are not those of db/02-api.sql.'
  exit 1
fi
echo 'Same views in KStage and in db/02-api.sql.'

sql "$copy" --single-transaction -f db/03-demo.sql
DATABASE_URL="${server/postgres:demo@/kstage_api:demo@}/$copy" \
  ADMIN_DATABASE_URL="$server/$copy" \
  KSTAGE_DIR="$kstage" \
  npx vitest run

# Une source inconnue ne sort pas de l'API : quelqu'un doit décider si elle le peut.
# Refusées pour l'instant : KOPIS (pas d'accord) et les émissions musicales (hors sujet).
undecided=$(sql "$copy" -At -c "
  select distinct type from public.sources
  where id not in (select id from api.sources)
    and type not in ('kopis', 'music_shows', 'added_tomorrow')")
if [ -n "$undecided" ]; then
  echo "New KStage source: $undecided. Allow it in api.sources (db/02-api.sql), or refuse it here."
  exit 1
fi

sql postgres -c "drop database $copy with (force)"
