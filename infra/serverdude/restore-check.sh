#!/usr/bin/env bash
# Restore a backup into a fresh disposable database in the rehearsal cluster.
# This checks database restore, not full machine/volume disaster recovery.
set -euo pipefail
backup=${1:?Usage: restore-check.sh /data/big-dog-supabase-backups/TIMESTAMP}
case "$backup" in /data/big-dog-supabase-backups/20*) ;; *) echo 'Expected a local backup directory'; exit 1;; esac
test -f "$backup/database.dump"
cd /data/big-dog-supabase
# Refuse to replace an existing database, including a failed previous rehearsal.
docker compose exec -T db createdb -U postgres -T template0 bdf_restore_check </dev/null
# The dump expects the default public schema. Supabase owners require its admin role.
docker compose exec -T db pg_restore --exit-on-error -U supabase_admin -d bdf_restore_check < "$backup/database.dump"
docker compose exec -T db psql -X -v ON_ERROR_STOP=1 -U postgres -d bdf_restore_check -c 'select (select count(*) from players) players, (select count(*) from songs) songs, (select count(*) from votes) votes, (select count(*) from comments) comments, (select count(*) from storage.objects) objects;' </dev/null
docker compose exec -T db dropdb -U postgres bdf_restore_check </dev/null
echo 'Fresh database restore passed; disposable database removed'
