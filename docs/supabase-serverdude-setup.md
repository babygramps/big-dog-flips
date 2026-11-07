# Supabase preparation on Serverdude

Production continues to use hosted project `oizihcagxkfqajfjkwcv`. The scripts in
`infra/serverdude/` prepare a separate, private Supabase stack. They do not change
the app's environment, Vercel routing, or the hosted project's permissions.

## Installed rehearsal state on November 7 2026

The private stack is installed and its nine services passed health checks. All
20 migrations are applied. A read-only application export was imported into the
destination: all 16 tables matched field-for-field, and all three uploaded
avatars matched their SHA-256 hashes after download from local Storage.

Anonymous REST reads, the `late_submission_deadline` RPC, comment insertion with
a received Realtime event, and avatar upload/upsert/download/delete passed over
an SSH tunnel. Probe records and files were removed. On cold startup, wait for
Realtime's `system` event confirming PostgreSQL subscription before expecting a
database event; channel subscription alone can precede CDC readiness.

The source was live during export. This is a rehearsal copy, not the final
cutover snapshot. Source avatar URLs remain unchanged in player rows until the
permanent target hostname is chosen; the corresponding local objects are copied.
No staging playlist scheduler or public tunnel was enabled.

## Source inventory on November 7 2026

The source runs PostgreSQL 17.6, occupies about 13 MB, and has all 20 repository
migrations through `20261105040437` applied. Its 16 application tables include the
four Side B tables. Storage contains three objects totaling 526,538 bytes in the
public `profile-pictures` bucket, with a 5 MB per-file limit. These figures are a
preparation inventory, not a frozen export.

Serverdude has 14 GiB RAM (13 GiB available at inspection), 82 GiB free disk, and
Docker running. Access is `servy@10.77.0.1` over the configured `serverdude` SSH
alias. Use Homebrew OpenSSH for the FIDO security key; the macOS client in this
session lacked its required provider. Sudo requires separate authentication.

## Installation

The reviewed scripts and migration files are staged under
`/home/servy/apps/supabase-prep`. In an authenticated server terminal:

```sh
sudo bash /home/servy/apps/supabase-prep/prepare-supabase.sh
sudo bash /home/servy/apps/supabase-prep/migrate-local.sh plan
sudo bash /home/servy/apps/supabase-prep/migrate-local.sh apply
sudo bash /home/servy/apps/supabase-prep/inspect-local.sh
```

The installer refuses to overwrite an existing installation. It uses upstream
Supabase revision `dc73b346c1f37eaae9e529fae81a4307b78fefe6`, including pinned
component image tags and PostgreSQL 17.6. Configuration and volumes live in
`/data/big-dog-supabase`; `.env` is private and contains freshly generated secrets.
Keep these files out of Git and command output. The Compose network is
`app-bigdog-supabase`, isolated from the existing app and management networks.

Only the gateway is published, at **server loopback `127.0.0.1:18000`**. Pooler and
Edge Functions are optional profiles and remain disabled. No Docker socket is
mounted. The stack uses Docker Compose directly; it is not yet a Coolify-managed
resource. Docker restart policies provide service restart after reboot.

For private access from the Mac:

```sh
/opt/homebrew/bin/ssh -N -L 18000:127.0.0.1:18000 serverdude
```

Use `http://127.0.0.1:18000` through that tunnel. Studio requires the generated
dashboard credentials. Never publish the whole gateway unfiltered: its Studio
and management routes must remain private.

The local migration runner deliberately has no hosted fallback. `status` and
`plan` only read migration history. `apply` executes each pending migration and
records its version in the same transaction. It is intended for this dedicated
stack, not arbitrary database URLs. Do not apply migrations over an imported
schema without first reconciling the imported migration history.

## Backup preparation

```sh
sudo bash /home/servy/apps/supabase-prep/backup-local.sh
```

This briefly stops the local API writer services, dumps the database and roles,
archives Storage files and configuration, writes checksums, and restarts the
services. Administrator SQL writes must also be idle. Backups are private under
`/data/big-dog-supabase-backups`. These contain passwords and application data.
They are **not encrypted off-server backups**. Choose an encrypted destination,
copy a recovery set there, and restore onto a clean stack before production use.
No recurring backup job is enabled until its destination and recovery are ready.

A recovery set was created at
`/data/big-dog-supabase-backups/20261107T232140Z`. It includes the main and internal
databases, roles, database configuration volume, Storage, configuration/secrets,
and image inventory. Its encrypted CMS archive was copied to the Mac at
`~/.local/share/bdf-supabase-recovery/rehearsal-backup.cms`. Decryption and all
seven archive checksums passed. The recovery private key and certificate live in
that same private Mac directory; only the public certificate was copied to the
server. Preserve the private key separately before treating this as durable
disaster recovery. A decrypted verification copy remains in `restore-check/`
under that directory and must be protected as carefully as the database.

The main database dump was also restored successfully into a fresh disposable
database in the local cluster: 11 players, 50 songs, 86 votes, 54 comments, and
three Storage metadata rows were present. The disposable database was removed.
`restore-check.sh BACKUP_DIRECTORY` repeats this check. Use `supabase_admin` for
the restore so original object ownership can be applied, and retain the default
empty `public` schema. This does not replace a complete clean-host recovery of
the database, Storage volumes, keys, and services together.

## Refreshing a rehearsal export

```sh
python3 infra/serverdude/export-rehearsal.py /path/to/source.env /private/new-export
```

The exporter accepts only the known hosted project URL. It uses read-only REST
queries and Storage listing/downloads, writes table JSON, a manifest, avatar
files, and SQL into a new private directory, and never prints credentials. It
does not export schema drift, managed internal schemas, or a consistent live
transaction snapshot. The official database export remains the cutover path.

Copy the directory privately to Serverdude, then run:

```sh
sudo python3 /home/servy/apps/supabase-prep/import-rehearsal.py /private/export
```

The importer targets only `/data/big-dog-supabase` and refuses a destination
already containing players. It replaces the fresh schema's seed data within a
transaction, compares every restored row in both directions, then copies and
verifies avatars. Storage transfer is separate from the SQL transaction. A
failure after SQL import leaves the populated rehearsal instance in place;
inspect it before deciding how to retry. It is not a production synchronization
or rollback tool.

## Work required before cutover

1. Repeat the completed local service/API/Realtime/Storage checks after final
   routing and credentials are configured. Follow repository rules: no browser
   automation or visual inspection.
2. Obtain a stable HTTPS hostname and tunnel. The public app can keep its Vercel
   URL. Expose REST, Storage, and Realtime routes with working WebSocket upgrades;
   keep Studio, metadata, database ports, and Coolify private.
3. Obtain source database export access and rehearse the official platform export
   and restore, reconciling managed component versions. Source database passwords
   were not available during initial preparation; never reset one implicitly.
4. Transfer Storage objects through supported APIs. Preserve paths/content types,
   verify hashes, and rewrite only source-owned `players.avatar_url` values.
   Preserve bundled dog paths and external artwork/playlist URLs.
5. Compare source and destination row contents, IDs, relationships, grants,
   functions, publications, and migration history. Rehearsal records must not
   remain in the final import. Do not run TuneMyMusic creation during rehearsal.
6. Prepare an immutable app image using the destination URL/public key for both
   build and runtime. Remove conflicting `NEXT_PUBLIC_*` settings. Keep the old
   image/configuration available. Pause the existing auto-deploy timer during
   cutover so a main-branch deployment cannot undo the configuration change.
7. Rehearse source-side write freeze and reversal, including mutation RPCs and
   Storage. Old browser bundles write directly to Supabase, so a maintenance page
   alone is insufficient. Keep the Vercel playlist job paused during final copy.
8. Take the final frozen copy, validate it, activate exactly one writable database,
   deploy the prepared app, and resume exactly one playlist scheduler. App restart
   resets the intentionally ephemeral Side B vote counters.
9. Keep hosted Supabase frozen during an observation cycle. After local writes
   begin, rollback requires reconciling new rows, edits, deletions, and files back
   to hosted storage; changing the connection URL alone loses activity.

No maintenance window should be promised until the restore and reverse-transfer
rehearsals are timed. Retire hosted billing only after off-server recovery and a
full weekly round cycle pass.

References: [official Docker setup](https://supabase.com/docs/guides/self-hosting/docker),
[platform restore](https://supabase.com/docs/guides/self-hosting/restore-from-platform),
and the broader [migration plan](supabase-home-migration.md).
