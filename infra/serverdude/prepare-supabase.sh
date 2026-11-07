#!/usr/bin/env bash
# Run with sudo on serverdude. Creates only the private rehearsal stack.
set -euo pipefail
umask 077
root=/data/big-dog-supabase
revision=dc73b346c1f37eaae9e529fae81a4307b78fefe6
test "$(id -u)" = 0 || { echo 'Run with sudo'; exit 1; }
if test -e "$root"; then
  echo "Refusing to overwrite $root; use its existing compose configuration."
  exit 1
fi
scratch=$(mktemp -d)
trap 'rm -rf "$scratch"' EXIT
git clone --filter=blob:none --no-checkout https://github.com/supabase/supabase.git "$scratch/upstream"
git -C "$scratch/upstream" sparse-checkout set docker
git -C "$scratch/upstream" checkout "$revision"
mkdir -p "$root"
cp -a "$scratch/upstream/docker/." "$root/"
cd "$root"
# Container service users must read the stock bind-mounted initialization files.
# The installation root and generated .env remain private.
chmod -R a+rX volumes
printf '%s\n' "$revision" > UPSTREAM_REVISION
cp .env.example .env
# The upstream generator prints credentials; keep its output private.
sh utils/generate-keys.sh --update-env > "$scratch/key-generation.log" 2>&1
python3 - <<'PY'
from pathlib import Path
import secrets
p = Path('.env')
values = {
    'COMPOSE_FILE': 'docker-compose.yml:docker-compose.serverdude.yml',
    'SUPABASE_PUBLIC_URL': 'http://127.0.0.1:18000',
    'API_EXTERNAL_URL': 'http://127.0.0.1:18000/auth/v1',
    'SITE_URL': 'https://big-dog-flips.vercel.app',
    'DISABLE_SIGNUP': 'true', 'ENABLE_EMAIL_SIGNUP': 'false',
    'ENABLE_PHONE_SIGNUP': 'false', 'ENABLE_PHONE_AUTOCONFIRM': 'false',
    'OPENAI_API_KEY': '', 'POOLER_TENANT_ID': 'big-dog-flips',
    'STUDIO_DEFAULT_PROJECT': 'Big Dog Flips rehearsal',
    'DASHBOARD_USERNAME': 'bdf-admin',
    'DASHBOARD_PASSWORD': secrets.token_hex(24),
}
lines = p.read_text().splitlines()
p.write_text('\n'.join(k + '=' + values[k] if (k := line.partition('=')[0]) in values else line for line in lines) + '\n')
p.chmod(0o600)
PY
cat > docker-compose.serverdude.yml <<'YAML'
name: big-dog-supabase
services:
  api-gw:
    ports: !override
      - "127.0.0.1:18000:8000"
  supavisor:
    profiles: [optional]
    ports: !reset []
  functions:
    profiles: [optional]
networks:
  default:
    name: app-bigdog-supabase
YAML
docker compose up -d --wait --wait-timeout 300
docker compose images --format json > installed-images.json
echo 'Private Supabase ready at server loopback port 18000. Production unchanged.'
