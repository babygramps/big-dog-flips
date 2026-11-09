# Big Dog Flips domain cutover

Updated 2026-11-08. Target: **https://bigdogflip.com/game/**.

## Scope and current state

This cutover establishes the permanent domain and tunnel. Keep hosted Supabase
and the existing Vercel playlist scheduler throughout it. Database migration,
scheduler migration, and Vercel retirement are separate changes; follow
[supabase-home-migration.md](supabase-home-migration.md) for the database work.

Verified during this session:

- `bigdogflip.com` is registered at Porkbun. Its DNS still points to Porkbun's
  default destination; mail forwarding MX and SPF records also exist.
- A free Cloudflare zone exists in pending state, ID
  `108c2a664e7e65f0714a1db2b8dc5282`. Assigned nameservers are
  `aaden.ns.cloudflare.com` and `daisy.ns.cloudflare.com`. Registration stays
  at Porkbun when DNS moves to Cloudflare.
- Serverdude is reachable through the private SSH alias `serverdude` at
  `10.77.0.1`; its LAN address is `10.0.0.130`.
- Coolify runs `big-dog-flips-isolated`, with alias `big-dog-flips`, on the
  isolated `app-bigdog` network. Resource UUID: `igmvbn44ajkknjou6g6eo4ib`.
- The existing Quick Tunnel connects directly to `http://big-dog-flips:3000`
  on that network. Its hostname is temporary.
- The running app's runtime Supabase URL is
  `oizihcagxkfqajfjkwcv.supabase.co`. Local Supabase containers exist, but their
  presence does not establish readiness or completion of a database migration.
- `big-dog-flips-auto-deploy.timer` is active and polls GitHub main. Pause it
  during cutover and rollback so it cannot replace the selected release.
- The app currently assumes root-path hosting. `/game` support is unfinished.

The [Coolify runbook](coolify.md) describes the deployment mechanism. The
[Vercel proxy runbook](vercel-home-proxy.md) records the old proxy and rollback
IDs; recheck those against live state before relying on them. Older migration
notes describing manual deployment, no local Supabase containers, or a shared
Coolify/application network are historical, not the current baseline.

## URL and routing contract

- Canonical player URL: `https://bigdogflip.com/game/`.
- Initially redirect the domain root to `/game/` temporarily. Normalize `/game`
  to `/game/`, preserving query strings.
- Serve nested routes, including `/game/rounds/:roundId`, with SPA fallback.
- Prefix new API calls with `/game/`. Share root asset URLs between both entry
  points, reserving `/assets/` and bundled public-file paths for the app. The
  server also accepts prefixed asset paths. Define prefix handling explicitly;
  do not assume stripping the prefix at the proxy fixes client-side routing.
- Preserve root-path compatibility for the existing Vercel entry point during
  the overlap. Both entry points must reach the **same app process** and hosted
  database. Choose a deliberate implementation for serving both prefixes;
  one hardcoded router basename or build base is insufficient by itself.
- Include bundled avatars and stored relative `/anonymous-dogs/...` paths in
  compatibility handling. Do not rewrite unrelated external image URLs.
- Retain `/healthz` and the existing `/api/round-playlists` endpoint for health
  checks and the Vercel cron. Do not redirect cron or API requests into HTML.
- Decide and record `www` handling before launch; it is optional for this cutover.

Players' `ml_player` selection is stored per origin in localStorage. Moving to
bigdogflip.com requires selecting the existing profile under **Already here**
once. Preserve player IDs and all league data; do not create replacement players.
Changing only a path on the same origin does not require another selection.

## 1. Prepare a reproducible, compatible release

1. Inventory the actual running image/digest, source commit, build/runtime
   configuration, tunnel hostname, Vercel proxy deployment, and scheduler state.
   Save recovery configuration privately, without printing or committing secrets.
2. Implement the routing contract above. Cover navigation, deep links, API calls,
   artwork, avatars, and public assets. Keep current scoring and league behavior.
3. Verify both browser build and server runtime still point to the same hosted
   Supabase project. Environment changes alone cannot change a compiled Vite URL.
4. Follow `docs/testing.md`. Run `npm test`, then `npm run build` on the final
   changes before every commit, including documentation-only commits. No lint,
   type-check, browser automation, dev/preview server, or visual review.
5. Build an immutable image from the reviewed commit. Preserve the current image
   and prepare a rollback release compatible with `/game` and current features.
   Do not assume the older saved Vercel application is a suitable fallback.

**Exit:** a release that supports both entry points and a concrete recovery
release/configuration are ready. No database migration or schema change is needed.

## 2. Prepare DNS and the permanent tunnel

1. Export Porkbun's current records and nameservers for recovery. Inspect DNSSEC
   before changing delegation; resolve any existing DS configuration deliberately.
2. Populate the pending Cloudflare zone with the required records, including
   existing mail forwarding MX and SPF. Review wildcard and certificate-validation
   records individually. Replace parking records only with the intended routes.
3. Create a named, persistent Cloudflare tunnel. Run its connector on `app-bigdog`
   with restart-on-boot behavior, alongside the existing Quick Tunnel. Route only
   intended application hostnames to `http://big-dog-flips:3000`, with a catch-all
   rejection. Do not expose Coolify, Docker, SSH, registry, Studio, or Postgres.
4. Keep the existing network isolation and private Traefik route. A permanent
   connector does not require moving the app onto the management network.
5. Prepare the new hostname's DNS route, then change Porkbun's nameservers to the
   assigned Cloudflare pair. Verify authoritative delegation, preserved mail
   records, zone activation, and browser-facing certificate issuance.
6. Keep HTML and APIs uncached; retain appropriate immutable asset caching.
   Verify public reachability over both IPv4 and IPv6 without opening new inbound
   router ports or publishing management services.

DNS propagation and certificate issuance are readiness gates, not a fixed-duration
maintenance window. The old player URL stays available throughout this preparation.
Do not announce the new address while those gates are pending.

## 3. Deploy and verify before announcement

1. Choose a window away from phase boundaries and the 08:00 UTC playlist job.
   Prefer submission: Side B counters are in app memory and reset on restart.
   Record that expected reset if a restart occurs after voting has begun.
2. Pause `big-dog-flips-auto-deploy.timer` and confirm no deployment is in flight.
3. Deploy the prepared release. Keep both old and new routes pointing to one app
   process. Do not use parallel production app instances: their Side B counters
   would diverge even though the database is shared.
4. Use nonvisual HTTP checks for TLS, redirects/query preservation, `/game/`,
   deep-link HTML, actual JS/CSS content and MIME types, bundled and stored avatar
   paths, health, API paths, request bodies, and cache headers. Check both URLs.
5. Verify hosted database reads and required Realtime connectivity. Exercise any
   representative write checks only with a controlled test record and cleanup;
   do not mutate real ballots or create TuneMyMusic shares as a connectivity test.
6. Confirm the Vercel cron still reaches the same app and hosted database. Keep
   Vercel as the sole scheduler; do not add a Coolify job during this cutover.

**Exit:** record the checked release, routes, results, and remaining coverage limits.
Tests/build and HTTP/API checks replace visual checking, per repository policy.

## 4. Announce and observe

- Publish the new player address only after the checks pass. Explain the one-time
  existing-profile selection. Keep the old URL working during the overlap.
- Once stable, introduce temporary page redirects from the old URL, preserving
  route suffixes and query strings. Keep API and cron handling functional; avoid
  a blanket redirect that breaks the scheduler or old clients.
- Monitor errors, tunnel availability, server disk/RAM, and the next real playlist
  execution, including partial failures. Observe a complete round cycle.
- Resume automatic deployment only once main matches the intended release and
  durable deployment configuration. Document this explicitly in the cutover log.
- Retire the Quick Tunnel only after identifying and replacing every remaining
  reference, including the Vercel proxy. Retain recovery artifacts.
- Leave database migration, scheduler handover, and Vercel retirement for separate
  work. Do not remove the Supabase Marketplace integration during domain setup.

## Rollback

Trigger rollback for persistent failed health checks, broken assets/deep links,
failed player writes, split app instances/counters, or a wrong database target.

1. Keep the deployment timer paused. Restore the saved compatible app image and
   routing configuration. Prefer route/image rollback over nameserver rollback,
   whose caching makes recovery slower and less predictable.
2. Keep both URLs on the same recovered app instance. If the new address cannot
   be recovered immediately, restore the old working entry point and tell players
   to use it. Do not claim the old root-only image supports `/game` without proof.
3. Keep hosted Supabase authoritative and retain the one Vercel scheduler. Since
   this cutover changes neither database ownership nor storage, no data copy-back
   or database snapshot restoration should be needed.
4. Expect in-memory Side B counters to reset if the app restarts. Never substitute
   independent Vercel serverless instances for the shared counter service.
5. Recheck both entry points and scheduler routing. Record the failure, recovery
   release, and any player impact before resuming automatic deployments.

A home-server outage is a distinct disaster-recovery case: restoring a proxy
cannot recover a failed origin. Before claiming independent failover, prepare and
verify a compatible single-process fallback outside Serverdude. An old Vercel
application deployment alone does not satisfy the current Side B requirements.

## Launch checklist

- [ ] Current deployment, DNS, tunnel, scheduler, and rollback inventory saved.
- [ ] `/game` and old root entry points work with one app process.
- [ ] Final release passes `npm test` followed by `npm run build`.
- [ ] Cloudflare delegation and HTTPS active; required mail records preserved.
- [ ] Permanent connector survives restart and exposes only the app.
- [ ] Nonvisual route, asset, API, database, and Realtime checks recorded.
- [ ] Build and runtime use the same hosted database; no database cutover included.
- [ ] Vercel remains the only playlist scheduler and its route still works.
- [ ] Compatible routing/image rollback rehearsed; counter reset implications noted.
- [ ] Deployment timer paused for cutover, with explicit resumption criteria.
- [ ] Player notice includes the new URL and existing-profile selection.
- [ ] Observation owner, monitoring, and next scheduled-job check recorded.
