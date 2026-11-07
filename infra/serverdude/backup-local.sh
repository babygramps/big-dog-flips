#!/usr/bin/env bash
# A consistent backup of this isolated Supabase stack, including stored objects.
# Briefly stops its API writers. Does not stop or alter the production app.
set -euo pipefail
umask 077
cd /data/big-dog-supabase
backup_root=/data/big-dog-supabase-backups
mkdir -p "$backup_root"
stamp=$(date -u +%Y%m%dT%H%M%SZ)
stage=$(mktemp -d "$backup_root/.backup-XXXXXX")
restart() { docker compose start auth rest realtime storage >/dev/null; }
trap restart EXIT
docker compose stop auth rest realtime storage
# Direct administrator SQL writes must also be idle during this backup.
docker compose exec -T db pg_dump -U postgres -d postgres --format=custom > "$stage/database.dump"
docker compose exec -T db pg_dump -U postgres -d _supabase --format=custom > "$stage/internal.dump"
docker compose exec -T db pg_dumpall -U postgres --roles-only > "$stage/roles.sql"
docker compose exec -T db tar -czf - -C /etc/postgresql-custom . > "$stage/db-config.tar.gz"
tar -czf "$stage/storage.tar.gz" volumes/storage
tar -czf "$stage/config.tar.gz" .env docker-compose.yml docker-compose.serverdude.yml UPSTREAM_REVISION volumes/api volumes/db/*.sql
docker compose images --format json > "$stage/images.json"
(cd "$stage" && sha256sum database.dump internal.dump roles.sql db-config.tar.gz storage.tar.gz config.tar.gz images.json > SHA256SUMS)
mv "$stage" "$backup_root/$stamp"
echo "Backup complete: $backup_root/$stamp"
echo 'Contains secrets and league data. Copy encrypted off-server before relying on it.'
