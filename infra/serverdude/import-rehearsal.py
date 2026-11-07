#!/usr/bin/env python3
"""Load a rehearsal export into the fixed PRIVATE serverdude stack.

Usage (sudo): python3 import-rehearsal.py /private/export-directory
Refuses a destination containing players. Never targets a supplied database URL.
"""
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
from urllib.parse import quote
from urllib.request import Request, urlopen

ROOT = Path('/data/big-dog-supabase')

def sql(statement):
    return subprocess.check_output(
        ['docker', 'compose', 'exec', '-T', 'db', 'psql', '-X', '-At', '-v',
         'ON_ERROR_STOP=1', '-U', 'postgres', '-d', 'postgres'],
        input=statement.encode(), cwd=ROOT).decode().strip()

def main():
    if len(sys.argv) != 2 or os.geteuid() != 0:
        raise SystemExit(__doc__)
    folder = Path(sys.argv[1]).resolve()
    manifest = json.loads((folder / 'manifest.json').read_text())
    if manifest['source'] != 'https://oizihcagxkfqajfjkwcv.supabase.co':
        raise SystemExit('Unexpected source')
    if sql('select count(*) from public.players;') != '0':
        raise SystemExit('Refusing to replace a destination containing players')
    # Validate every exported file before changing the empty destination.
    for table, info in manifest['tables'].items():
        data = (folder / (table + '.json')).read_bytes()
        if hashlib.sha256(data).hexdigest() != info['sha256']:
            raise SystemExit('Table checksum mismatch: ' + table)
    for obj in manifest['objects']:
        data = (folder / obj['file']).read_bytes()
        if len(data) != obj['bytes'] or hashlib.sha256(data).hexdigest() != obj['sha256']:
            raise SystemExit('Object checksum mismatch')
    sql((folder / 'rehearsal-data.sql').read_text())
    for table, info in manifest['tables'].items():
        # Compare typed whole-row values in both directions, not just row counts.
        literal = "'" + (folder / (table + '.json')).read_text().replace("'", "''") + "'"
        mismatch = sql(f'''with expected as (
          select to_jsonb(r) as row from json_populate_recordset(null::public.{table}, {literal}::json) r
        ), actual as (select to_jsonb(r) as row from public.{table} r)
        select count(*) from ((select * from expected except all select * from actual)
        union all (select * from actual except all select * from expected)) differences;''')
        if mismatch != '0':
            raise SystemExit('Restored content differs: ' + table)
        print(table, info['rows'], 'rows match', flush=True)
    env = dict(line.split('=', 1) for line in (ROOT / '.env').read_text().splitlines()
               if line and not line.startswith('#') and '=' in line)
    for obj in manifest['objects']:
        key = env['SERVICE_ROLE_KEY']
        route = '/storage/v1/object/profile-pictures/' + quote(obj['path'], safe='/')
        request = Request('http://127.0.0.1:18000' + route, data=(folder / obj['file']).read_bytes(),
                          headers={'apikey': key, 'Authorization': 'Bearer ' + key,
                                   'Content-Type': obj['content_type'], 'x-upsert': 'true'}, method='POST')
        with urlopen(request, timeout=60) as response:
            response.read()
        with urlopen('http://127.0.0.1:18000/storage/v1/object/public/profile-pictures/' + quote(obj['path'], safe='/'), timeout=30) as response:
            if hashlib.sha256(response.read()).hexdigest() != obj['sha256']:
                raise SystemExit('Restored avatar checksum mismatch')
    print(f'All rows match; {len(manifest["objects"])} local avatar files match SHA-256.')
    print('Source avatar URLs preserved. Rewrite owned URLs when the permanent endpoint is selected.')

if __name__ == '__main__':
    main()
