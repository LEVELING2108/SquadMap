# 07 · Testing, CI/CD and deployment

## Test pyramid
| Layer | Tools | What to cover | Target |
|---|---|---|---|
| Unit (backend) | JUnit 5, Mockito, AssertJ | Code generation, expiry maths, ETA caching, arrival detection, rate limit rules, token rotation | 80% line on `auth`, `trip`, `location`, `eta` |
| Integration (backend) | Spring Boot Test, Testcontainers (Postgres, Redis), WebSocket test client | Repositories, migrations, REST with security, STOMP authorize/subscribe, Redis pub/sub across two contexts | Every endpoint and destination has an authz test |
| Contract | springdoc OpenAPI snapshot, generated TS types | API and frontend types stay in sync | Build fails on drift |
| Unit (frontend) | Vitest, Testing Library | Hooks (socket, geolocation), interpolation, forms, stores | 70% on `features/*` |
| Accessibility | axe in the Playwright browser tests (`@axe-core/playwright`) | Every screen in light, dark and Atlas (the `THEMES` list and `inTheme` helper in `e2e/smoke.spec.ts`), plus 44 px targets and no sideways scroll | 0 violations |
| E2E | Playwright (Chromium, WebKit, mobile viewports) | Signup, create trip, guest joins in a second context, locations appear, chat, extend, end | Runs on PR |
| Visual regression | Not set up | Pixel baselines (26 screens x 3 themes) were left out for now: they would have to be made on CI's Linux runners and re-approved after every design change. Screenshots are compared by hand against the design for visual changes | n/a |
| Load | k6 (WebSocket + REST) | 200 trips x 10 members for 15 min; spike to 400 | p95 under 3 s end to end, errors under 0.5% |
| Security | OWASP Dependency-Check, npm audit, Trivy, ZAP baseline scan | CVEs, headers, common web flaws | No high/critical |
| Manual | Real phones (Android Chrome, iOS Safari) | GPS accuracy, battery, background, permission flows | Before each release |

### Must-have test cases (write these early)
- Join with invalid, expired, ended, or reused code. Guest token cannot call another trip's endpoints.
- Host-only: extend, end. Non-host gets 403, and the UI hides the buttons.
- Location: rate limit, bad accuracy, impossible jump, paused member, stale after 60 s, TTL purge at trip end.
- Expiry: warning at T minus 10 min is sent once; extension resets it; end closes sockets within 5 s.
- Refresh token reuse revokes the whole family.
- Account deletion removes personal data after the grace period but keeps anonymised summaries.
- Offline queue flushes in order, drops entries older than 2 minutes.

## Environments
| Env | Purpose | Data |
|---|---|---|
| local | Developer machine, docker compose | Seed script with the sample trip |
| ci | GitHub Actions, Testcontainers | Ephemeral |
| staging | Same as prod at smaller size, auto deploy from `research` | Synthetic only |
| production | Real users, manual approval | Real |

## Environment variables (backend)
```
SPRING_PROFILES_ACTIVE=prod
DATABASE_URL, DATABASE_USER, DATABASE_PASSWORD
REDIS_URL
JWT_SECRET (>= 32 bytes) or JWT_PRIVATE_KEY / JWT_PUBLIC_KEY
COOKIE_DOMAIN, ALLOWED_ORIGINS
MAPBOX_SERVER_TOKEN
VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT
SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD, MAIL_FROM
GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET (optional)
SENTRY_DSN
```
Frontend (build time): `VITE_API_URL`, `VITE_WS_URL`, `VITE_MAPBOX_PUBLIC_TOKEN` (URL-restricted), `VITE_SENTRY_DSN`. (The push key is fetched from the API, `GET /api/v1/me/push/key`, so it isn't built in.)

Push keys: make a pair once with `node infra/scripts/vapid-keys.mjs` and keep it in the password manager
with the rest of the env file. The API refuses to start in production without them. Changing them stops
every device's notifications until each person turns them on again (the app does this by itself on its
next start). The API sends only to known push services (Google, Mozilla, Apple, Microsoft), set by
`squadmap.push.allowed-hosts`; a new browser's push host must be added there.
Verify: after a deploy, turn on notifications on a phone and have a friend join a trip; the phone shows
"… joined your trip".

## Containers
- `backend/Dockerfile`: multi-stage (Maven build on JDK 25, run on a slim JRE 25), non-root user, `HEALTHCHECK` on `/actuator/health/readiness`, `JAVA_TOOL_OPTIONS=-XX:MaxRAMPercentage=70`.
- `frontend/Dockerfile`: build with Node 20, serve static files from Nginx with long-cache for hashed assets and `no-cache` for `index.html`, `sw.js` and `manifest.webmanifest`, so a new version is found on the next visit. Serve `manifest.webmanifest` as `application/manifest+json`.
- `infra/docker-compose.prod.yml`: nginx, app (2 replicas), postgres, redis, optional prometheus + grafana. Volumes for postgres and redis. Restart policy `unless-stopped`.

## Nginx essentials
TLS via Let's Encrypt (certbot), HTTP to HTTPS redirect, HSTS (6 months, then 1 year), gzip/brotli, `proxy_set_header Upgrade/Connection` for `/ws`, `proxy_read_timeout 75s` for WebSocket, request size limit 1 MB, security headers (CSP, X-Content-Type-Options, Referrer-Policy, Permissions-Policy: `geolocation=(self)`), per-IP rate limit zone on `/api/v1/auth` and `/api/v1/join`.

**Observability:**
- Logs: in production one JSON object per line (Elastic Common Schema). No places, tokens, passwords, codes, emails or chat text ever reach a log line; `LogPrivacyIT` runs a whole trip and checks.
- Metrics: on the management port only (`MANAGEMENT_PORT`, default 8481), at `/actuator/prometheus` with no token; the public port doesn't serve it. Besides the JVM, HTTP (with p95 buckets), database and Redis numbers: `squadmap_trips_active`, `squadmap_live_connections`, `squadmap_location_updates_total`, `squadmap_eta_routes_total{source=mapbox|cache|estimate}` (mapbox is a paid call) and `squadmap_push_sends_total{outcome=sent|gone|failed}`. Tags are fixed words only, and outgoing calls are recorded without their address, so no metric names a trip, a person or a place (`MetricsIT` checks).
- Dashboard: import `infra/grafana/squadmap-dashboard.json` into Grafana and pick the Prometheus data source.
- Error reports: Sentry, off until a DSN is set. Backend: `SENTRY_DSN` (no request bodies, headers, cookies or user details; errors from logs at ERROR level). Web app: `VITE_SENTRY_DSN` at build time; without it the build contains no Sentry code at all. With it, only the page path is sent with an error, never network calls, console output, cookies, headers, bodies or user details. When turning it on, add the DSN's ingest host (for example `https://o123.ingest.sentry.io`) to `connect-src` in `infra/nginx/security-headers.conf`, or the browser blocks the reports; `npm run e2e:csp` doesn't catch this, as it builds without a DSN.
- **Verify:** `curl -s http://localhost:8481/actuator/prometheus | grep squadmap_` on the server lists the five metrics, and `curl -sI https://<domain>/actuator/prometheus` from outside does not return 200.

**Dependency scan:** the CI job `dependency-scan` runs osv-scanner (pinned image) over the backend's dependency list and `frontend/package-lock.json`, transitive dependencies included, and fails on any known issue that `osv-scanner.toml` doesn't pass over with a reason and a re-check date. The frontend job also runs `npm audit --audit-level=high`. `.github/dependabot.yml` opens grouped minor and patch updates into `research` every Monday. To clear a finding: update the library (or pin a fixed patch version in `backend/pom.xml`); only if it truly can't affect SquadMap, add an entry with the reason and a date, plus a test that keeps the reason true (for example, one that fails if the code starts using the affected feature). The backend list (`backend/target/bom.json`) comes from our own Maven build (`./mvnw org.cyclonedx:cyclonedx-maven-plugin:makeBom`), so the scanner never has to fetch from Maven Central, which refuses it (429) when many CI runs hit it at once. **Verify:** make the list, then run the image locally with the command in `ci.yml`; it ends with "No issues found".

**Security headers:** the web app's headers (CSP, nosniff, Referrer-Policy, Permissions-Policy with `geolocation=(self)`, COOP, HSTS) live in `infra/nginx/security-headers.conf`; include that file in the server block. CI loads the built app under that exact policy (`npm run e2e:csp`) and fails on anything it blocks, so change the file, not a copy. The API sets its own stricter headers (`default-src 'none'`, no referrer, no device features). **Verify:** `curl -sI https://<domain>/ | grep -i content-security-policy` shows the policy, and `curl -sI https://<domain>/api/v1/me` shows `default-src 'none'`.

**Client address:** the app believes `X-Forwarded-For` only from a proxy on the same machine or a private network (Tomcat's `server.tomcat.remoteip.internal-proxies`), and then takes the right-most address that isn't a trusted proxy, so a value a client sends ahead of Nginx's own is ignored. Still, have Nginx *replace* the header: `proxy_set_header X-Forwarded-For $remote_addr;` (behind Cloudflare, first restore the real visitor address with `real_ip_header CF-Connecting-IP` and `set_real_ip_from` for Cloudflare's ranges). Appending with `$proxy_add_x_forwarded_for` would let a client send a fake address and dodge the per-IP limits. **Verify:** send a request with `X-Forwarded-For: 1.2.3.4` through the proxy six times to `/api/v1/auth/login`; the sixth must still return `429`.

## CI/CD (GitHub Actions)
1. **PR**: backend verify, frontend lint + typecheck + unit, Playwright E2E, axe, dependency scan, build images (no push). Required to merge.
2. **Research** (integration branch): all of the above, build and push images tagged with the commit SHA, deploy to staging, run smoke tests (`/actuator/health`, create-and-join script).
3. **Release** (pull request `research` into `main`, merge commit only): deploy to production with rolling update (one instance at a time), wait for readiness, run smoke test, rollback automatically on failure. Tag `vX.Y.Z` and publish release notes.
4. Database: Flyway migrations are backward compatible (expand, deploy, contract). Never drop a column in the same release that stops using it.

## Hosting options (decide before the first deployment)
| Option | Good for | Notes |
|---|---|---|
| Single VPS (Hetzner, DigitalOcean) 2 vCPU / 4 GB + managed Postgres | Cheapest start, full control | Docker compose, Nginx, certbot. Add a second VPS later |
| Render / Railway / Fly.io | Least ops | WebSockets supported, watch sticky behavior and cold starts |
| AWS (ECS Fargate + RDS + ElastiCache + ALB) | Scale and compliance | More setup, higher cost. India region (ap-south-1) helps data residency |
Recommendation for launch: a VPS in India or Singapore with managed Postgres and Redis, two app containers, Cloudflare in front for DNS and DDoS protection.

## README demo

The README's demo (`docs/media/`: the recording and the stills) shows the real app. After a design change,
record it again with the app running: `node scripts/record-demo.mjs` in `frontend`.

## Landing page

`landing/` is the public page that explains SquadMap and sends people to the app. It is a static site of its
own: `index.html`, `styles.css`, `theme.js` (picks light or dark before the page paints) and `main.js`, with
the fonts (Plus Jakarta Sans and DM Mono, SIL Open Font License) and the app screens next to them. No build
step, no inline scripts or styles, and nothing loads from another site.

- **Where it sends people:** the `app-url` meta tag in `landing/index.html`. "Start a trip" opens the app,
  and the "Have a trip code?" box opens `<app-url>/join/<CODE>`. Set it to the app's address when deploying.
- **Screens:** `landing/screens/` holds real captures of the app, each in light and dark. After a design
  change, refresh them with the stack running (`make up`, `make backend`, `make frontend`):
  `node scripts/capture-landing.mjs` in `frontend`. It runs one trip per theme (three phones, routes from
  Mapbox, so `MAPBOX_SERVER_TOKEN` must be set), creates throwaway accounts and trips in the local database
  only, and ends each trip. The footer credits Mapbox and OpenStreetMap for the maps in the screens; keep it.
- **Tests:** `npm run e2e:landing` in `frontend` (also in CI) serves the page and checks it at phone and
  desktop width, in light and dark: no console errors, no failed or third-party requests, no sideways
  scroll, no axe violations, the code box, start links, theme button and questions work, and the page
  still fits on a 320 px phone with the browser text size at 200%.
- **Text sizes:** the eight `--fs-*` variables at the top of `landing/styles.css`. They are in `rem`, so
  the reader's text size setting and zoom apply, and each grows smoothly from a 390 px phone to a 1760 px
  screen. Use one of them for new text instead of a fixed pixel size.
- **Hosting:** any static host or the same Nginx, for example on the bare domain with the app on `app.`.
  A policy of `default-src 'self'` covers it. **Verify:** the page loads with no console errors,
  "Start a trip" opens the app, and a real trip code typed into the box opens its join screen.

## Observability
- Metrics: active trips, connected sockets, location updates per second, broadcast latency, ETA cache hit rate, Directions calls per minute, JVM and DB pool stats.
- Logs: JSON, request id, no PII and no coordinates. Ship to Loki or the host's log service.
- Alerts: error rate over 2% for 5 min, p95 latency over 1 s, sockets dropping suddenly, DB connections over 80%, disk over 80%, certificate expiring in under 14 days, Mapbox spend 80% of budget.
- Uptime: external ping on `/actuator/health` every minute plus a synthetic "create and join" check every 10 minutes.

## Load and failure drills

**Load:** `infra/k6/ws-load.js` signs up one host per trip, joins guests, and has every member send a location every 2 s over the live connection, measuring the round trip (sent, stored, relayed, received back). Run it against a local or staging stack, never production:

```sh
docker run --rm -i -e BASE=http://host.docker.internal:8480 -e TRIPS=50 -e MEMBERS=10 -e DURATION=5m grafana/k6 run - < infra/k6/ws-load.js
```

Measured on a developer laptop (backend jar, Postgres and Redis in Docker, the load generator on the same machine), November 2026, without failures:

| Run | Round trip p95 | Refused | Errors | App CPU avg / max | Database pool |
| --- | --- | --- | --- | --- | --- |
| 50 trips x 10 (500 phones), 5 min | 614 ms (avg 304 ms) | 0 of 71,151 | 0 | 9% / 32% | no waits or timeouts |

The full target (200 trips x 10 for 15 min, then a spike to 400) belongs on the staging server: `-e TRIPS=200 -e DURATION=15m`. Add `-e DEBUG=1` to print why any live connection closes.

**Failure drills:** `infra/scripts/chaos-drill.sh [redis|app|postgres]` restarts or stops one part of a running stack and probes, every 2 s, what users get from the API and what the health check reports, until it has recovered. Run it during a load test. On a server, set `APP_RESTART` (for example `docker restart squadmap-app-1`) and the container names. With 200 phones connected:

| Drill | What users see | Live connections | Recovery |
| --- | --- | --- | --- |
| Restart Redis | Nothing: the API keeps answering, health stays UP | all 200 kept | about 3 s |
| Stop Postgres 30 s | Actions that need the database fail within about 3 s with `503 SERVICE_UNAVAILABLE` ("try again in a moment"); location updates sent meanwhile are refused (about 11% of a 6-minute run's updates); health shows `db: DOWN` | all 200 kept | 2 to 9 s after Postgres is back, on its own |
| Restart the app | Requests fail while it starts; the live map shows "Connecting" and reconnects by itself (covered by the e2e tests) | dropped, then the app reconnects | about 20 s (the time the app takes to start locally) |

Fixed by these drills: requests used to wait 30 s for a database connection (and up to 60 s for Redis), which piled up work and dropped 169 of 200 live connections when the database came back; the waits are now 3 s and 2 s. Scheduled jobs no longer run on the live connection's threads. A missing database now answers 503 with `Retry-After`, not 500.

**Verify:** after a deploy to staging, run the load test and `chaos-drill.sh` during it; every drill ends with "recovered after about N s" and the k6 summary shows p95 under 3 s.

## Backups and recovery
Nightly `pg_dump` to object storage, 14 day retention, weekly restore test into a scratch database. Redis holds only ephemeral data (RDB snapshot is optional). Recovery targets: RPO 24 h, RTO 2 h at launch.

## Launch checklist
- [ ] All P0 features pass acceptance criteria. No open blocker bugs.
- [ ] Real-phone test on Android and iPhone, on mobile data, in a moving car with 3 friends.
- [x] Privacy Policy, Terms and grievance contact published at `/privacy` (written for the DPDP Act 2023; sign-up asks users to confirm they are 18 or older). The contact lives in `frontend/src/features/privacy/grievanceContact.ts`. Before launch: confirm that inbox is read, and have the text reviewed by someone qualified if possible. When a retention rule or a service provider changes, update the page and its "Last updated" date. **Verify:** `/privacy` shows the contact email and the date.
- [ ] Rate limits, CSP, CORS, cookies, HSTS verified with the ZAP scan.
- [ ] Mapbox tokens restricted by URL, billing alerts on.
- [ ] Backups restore tested. Runbook reviewed. On-call plan (even if it is only you).
- [ ] Sentry receiving events from both sides. Dashboards and alerts live.
- [x] PWA icons 192/512/maskable and the Apple touch icon (the "Route S" app icon), generated with `npm run icons` from two SVG sources: `frontend/public/favicon.svg` (the rounded icon for tabs and installs) and `frontend/public/icon-full-bleed.svg` (edge-to-edge navy for home screens that crop the icon into their own shape; keep the artwork inside the central 80% circle). The manifest also offers two long-press shortcuts, Start a trip and Join with a code. `npm run check:pwa` (also in CI) checks the built app has them, the manifest and a service worker that caches only the app's own files.
- [ ] Store listing assets if listing the PWA anywhere: screenshots of the app (as in `docs/media`), short description.
- [ ] Feature flags for risky features (push, Google sign-in) with a kill switch.
- [ ] Push notifications checked on a real Android phone and an iPhone (installed to the Home Screen, iOS 16.4 or later), with the app closed.
- [ ] Beta with 10 to 20 users for a week; collect feedback and crash reports.
- [ ] Landing page deployed with its `app-url` set to the app's address, screens refreshed from the released app, and a link-preview image (og:image) added once the domain is known.

## After launch (v1.1 ideas)
Capacitor wrapper for background tracking, SOS and share-my-ETA link, group stops and meet-up points, trip photos, multi-language (Hindi first), widgets, premium: longer duration and history.
