#!/usr/bin/env bash
# Explicitly targets only the dedicated serverdude stack; never reads .env.local.
set -euo pipefail
root=/data/big-dog-supabase
action=${1:-status}
migrations=${2:-/home/servy/apps/supabase-prep/migrations}
case "$action" in status|plan|apply) ;; *) echo 'Usage: migrate-local.sh status|plan|apply [migration-directory]'; exit 2;; esac
cd "$root"
sql() { docker compose exec -T db psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres "$@"; }
exists=$(sql -Atc "select to_regclass('supabase_migrations.schema_migrations') is not null" </dev/null)
applied=''
if test "$exists" = t; then
  applied=$(sql -Atc 'select version from supabase_migrations.schema_migrations order by version' </dev/null)
fi
for file in "$migrations"/*.sql; do
  test -f "$file" || { echo 'No migrations found'; exit 1; }
  filename=$(basename "$file")
  version=${filename%%_*}
  [[ "$version" =~ ^[0-9]+$ ]] || { echo 'Invalid migration version'; exit 1; }
  if printf '%s\n' "$applied" | grep -qx "$version"; then
    printf 'applied %s\n' "$filename"
  elif test "$action" != apply; then
    printf 'pending %s\n' "$filename"
  else
    # Each migration and its history entry are one transaction.
    {
      printf 'BEGIN;\nCREATE SCHEMA IF NOT EXISTS supabase_migrations;\n'
      printf 'CREATE TABLE IF NOT EXISTS supabase_migrations.schema_migrations(version text PRIMARY KEY, name text, statements text[]);\n'
      cat "$file"
      printf "\nINSERT INTO supabase_migrations.schema_migrations(version) VALUES ('%s');\nCOMMIT;\n" "$version"
    } | sql
    printf 'applied %s\n' "$filename"
  fi
done
