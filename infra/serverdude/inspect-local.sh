#!/usr/bin/env bash
set -euo pipefail
cd /data/big-dog-supabase
docker compose ps
docker compose exec -T db psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres <<'SQL'
select version();
select schemaname, tablename from pg_tables where schemaname='public' order by tablename;
select pubname, schemaname, tablename from pg_publication_tables order by 1,2,3;
select id, public, file_size_limit from storage.buckets;
SQL
# Keep API credentials out of shell arguments and output.
python3 - <<'PY'
from pathlib import Path
from urllib.request import Request, urlopen
env = dict(line.split('=', 1) for line in Path('.env').read_text().splitlines() if line and not line.startswith('#') and '=' in line)
request = Request('http://127.0.0.1:18000/rest/v1/league_settings?select=id', headers={'apikey': env['ANON_KEY'], 'Authorization': 'Bearer ' + env['ANON_KEY']})
with urlopen(request, timeout=15) as response:
    print('Anonymous REST settings read:', response.status)
PY
