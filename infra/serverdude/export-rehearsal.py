#!/usr/bin/env python3
"""Read-only application-data export. Not a transactionally consistent cutover dump.

Usage: python3 export-rehearsal.py /path/to/source.env /private/new/output-directory
Only the known hosted source is accepted. No source writes or credential output.
"""
import hashlib
import json
import os
from pathlib import Path
import sys
from urllib.parse import quote
from urllib.request import Request, urlopen
from datetime import datetime, timezone

TABLES = [
    'players', 'league_settings', 'rounds', 'songs', 'votes', 'comments',
    'duplicate_groups', 'duplicate_group_songs', 'round_groups', 'round_playlists',
    'comment_likes', 'late_submission_invites', 'bonus_songs', 'bonus_comments',
    'bonus_comment_likes', 'bonus_playlists',
]

def main():
    if len(sys.argv) != 3:
        raise SystemExit(__doc__)
    os.umask(0o077)
    values = {}
    for line in Path(sys.argv[1]).read_text().splitlines():
        if line.strip() and not line.lstrip().startswith('#') and '=' in line:
            key, value = line.split('=', 1)
            values[key.strip()] = value.strip().strip('\"\'')
    source = values.get('VITE_SUPABASE_URL') or values.get('NEXT_PUBLIC_SUPABASE_URL')
    key = values.get('VITE_SUPABASE_ANON_KEY') or values.get('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY')
    if source != 'https://oizihcagxkfqajfjkwcv.supabase.co' or not key:
        raise SystemExit('Expected the known hosted source URL and public API key')
    output = Path(sys.argv[2])
    output.mkdir(mode=0o700, parents=True, exist_ok=False)
    def request(path, body=None):
        headers = {'apikey': key, 'Authorization': 'Bearer ' + key}
        if body is not None:
            headers['Content-Type'] = 'application/json'
            body = json.dumps(body).encode()
        with urlopen(Request(source + path, data=body, headers=headers), timeout=60) as response:
            return response.read(), response.headers
    manifest = {'source': source, 'started_at': datetime.now(timezone.utc).isoformat(),
                'purpose': 'rehearsal only; live reads are not a consistent snapshot', 'tables': {}, 'objects': []}
    statements = ['BEGIN;', 'TRUNCATE ' + ', '.join('public.' + t for t in TABLES) + ';']
    for table in TABLES:
        rows, offset = [], 0
        order = {'comment_likes': 'comment_id,player_id', 'bonus_comment_likes': 'comment_id,player_id',
                 'round_groups': 'round_id,player_id'}.get(table, 'id')
        while True:
            payload, _ = request(f'/rest/v1/{table}?select=*&order={order}&limit=1000&offset={offset}')
            page = json.loads(payload)
            rows.extend(page)
            if len(page) < 1000:
                break
            offset += len(page)
        encoded = json.dumps(rows, ensure_ascii=False, separators=(',', ':'))
        (output / (table + '.json')).write_text(encoded)
        manifest['tables'][table] = {'rows': len(rows), 'sha256': hashlib.sha256(encoded.encode()).hexdigest()}
        if rows:
            literal = "'" + encoded.replace("'", "''") + "'"
            statements.append(f'INSERT INTO public.{table} SELECT * FROM json_populate_recordset(NULL::public.{table}, {literal}::json);')
    # Storage list includes folders with null IDs; walk them instead of assuming avatar paths.
    def walk(prefix=''):
        offset = 0
        while True:
            payload, _ = request('/storage/v1/object/list/profile-pictures',
                                 {'prefix': prefix, 'limit': 100, 'offset': offset, 'sortBy': {'column': 'name', 'order': 'asc'}})
            page = json.loads(payload)
            for item in page:
                name = (prefix + '/' if prefix else '') + item['name']
                if not item.get('id'):
                    walk(name)
                    continue
                data, headers = request('/storage/v1/object/public/profile-pictures/' + quote(name, safe='/'))
                digest = hashlib.sha256(data).hexdigest()
                (output / ('object-' + digest)).write_bytes(data)
                manifest['objects'].append({'path': name, 'file': 'object-' + digest,
                                            'sha256': digest, 'bytes': len(data),
                                            'content_type': headers.get_content_type()})
            if len(page) < 100:
                break
            offset += len(page)
    walk()
    statements += ['COMMIT;', "NOTIFY pgrst, 'reload schema';"]
    (output / 'rehearsal-data.sql').write_text('\n'.join(statements) + '\n')
    manifest['completed_at'] = datetime.now(timezone.utc).isoformat()
    (output / 'manifest.json').write_text(json.dumps(manifest, indent=2) + '\n')
    print(f'Exported {len(TABLES)} tables and {len(manifest["objects"])} objects to {output}')

if __name__ == '__main__':
    main()
