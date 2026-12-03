# Changelog

All notable changes to SquadMap are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.11.0] - 2026-12-03

A host can pass a running trip to a friend instead of ending it, and phones share their location more
gently when the battery is low or the app is in the background. A build tool gets a security fix.

### Added

- Hand over host: the host can pass a running trip to a friend with an account from the trip menu, and
  can leave in the same step. The friend can then add time and end the trip, gets an alert and a push
  notification, and everyone on the trip sees who the host is now. Before this, a host who had to go
  could only end the trip for everyone.
- Battery saver: while the battery is under 20% and not charging, or the app is in the background,
  the phone shares its location less often (every 10 s at most while moving, every 30 s standing still)
  and without GPS, switching GPS back on by itself if the readings get too vague. A battery icon in the
  top bar shows when it is on. It is on by default and can be turned off in Settings.

### Changed

- The README shows the tech stack as badges with logos and versions, and a one-line status under the
  demo.

### Security

- terser 5.51.3 (GHSA-6jpm-p5cq-9q44). Vite and the service worker build use it to shrink code while
  building; it does not ship in the app.

## [0.10.0] - 2026-12-01

The landing page's text now scales with the screen and with the reader's text size setting, a development
tool gets a security fix, and the repository keeps only what explains and runs the app. Nothing changes
inside the app itself.

### Changed

- The landing page's text uses one set of eight sizes that follow the browser's text size setting and
  zoom, grow smoothly from phones to large screens, and keep body text at 16 px or more. It still fits on
  a 320 px phone with the text size at 200%.
- The backend stays on Spring Boot 4.1 until after the first deployment. Dependabot still proposes 4.1
  patch releases (security and bug fixes) but not the move to 4.2, which passed every check and will be
  made by hand later, with the test client that 4.2 deprecates replaced at the same time.
- The planning documents (roadmap, feature list, screen spec, design brief) and the design mockups are no
  longer in the repository. `docs/05` (architecture) and `docs/07` (testing and deploy) remain, and the
  unused copy of the colours in `design/tokens/theme*.css` is gone; the app's colours come from
  `design/tokens/*.json`.
- Newer minor releases of Sentry (11.20) and ESLint (10.16) for the web app.

### Security

- cross-spawn 7.1.0 (GHSA-ghv9-86vm-4v8m, command injection on Windows when spawning batch files). Only
  ESLint uses it, during development; nothing in the app or its build output.

## [0.9.0] - 2026-11-30

SquadMap gets a public landing page, built from real screens of the app. Nothing changes inside the app
itself; its libraries are brought up to date.

### Added

- A landing page in `landing/`: what SquadMap does, how a trip works, the live map, privacy and install
  steps, shown with real screens from the app. It follows the visitor's light or dark setting, with a
  switch; a "Have a trip code?" box opens the join screen with the code filled in; and on phones a "Start
  a trip" button stays at the bottom of the screen. It is a static page with its own fonts and no
  third-party requests. `frontend/scripts/capture-landing.mjs` takes the screens again after a design
  change, and `npm run e2e:landing` checks the page in CI.

### Changed

- Newer patch and minor releases of the web app's libraries: Vite 8.4, Mapbox GL JS 3.36, Sentry 11.19,
  TanStack Query, React Router, Lucide icons, Vitest, typescript-eslint and the axe test helper. All
  browser, journey and policy checks pass on them.

## [0.8.0] - 2026-11-29

A newer foundation: the backend runs on Java 25 and Spring Boot 4.1. Nothing changes for people using the
app; the API is the same.

### Changed

- The backend builds and runs on Java 25 (the current long-term support release) instead of Java 21,
  locally and in CI. Springdoc 2.10.1, Sentry 8.66.0, Bucket4j 8.23.0 and the PostgreSQL driver 42.7.15
  are updated with it. The tests load Mockito as a Java agent instead of letting it attach itself, which
  Java warns about and a future release will refuse.
- The backend moves to Spring Boot 4.1 (Spring 7, Spring Security 7, Jackson 3, Hibernate 7, Tomcat 11,
  Netty 4.2), with Springdoc 3, Sentry's Spring Boot 4 starter and Testcontainers 2. The API is unchanged:
  its OpenAPI document is identical before and after. A true/false field left out of a request still
  means false.

### Security

- The two Spring MVC issues the dependency scan used to pass over (Server-Sent Events with view fragments,
  and XsltView paths) are fixed by Spring 7, so the scan now has no exceptions at all.

### Known issues

- Push notifications reach the browser (the server sends them and Chrome receives them) but haven't been
  seen on screen yet in a local test; to be checked again once deployed.
- The Terms and Privacy Policy haven't had a legal review.
- The link preview image (og:image) comes with the real domain.
- Jackson 2 is still in the backend, used only by the API docs library (Springdoc), which has no Jackson 3
  version yet. The docs pages are off in production.

## [0.7.0] - 2026-11-28

A look of its own: the final app icon, a third theme called Atlas, and a tidier Settings page.

### Added

- Atlas, a third theme next to Light and Dark: warm paper, forest ink and vermilion routes, flat panels
  with a fine ink border, and serif titles (Fraunces, served with the app). With the Streets map, the map
  itself is repainted in the same paper, sage, lagoon and ochre colours; the Dark map setting still wins,
  and Outdoors and Satellite are unchanged.
- An Appearance screen (Settings > Theme): Match my phone, Light, Dark or Atlas, each with a small preview
  in its own colours. The look changes at once with a short cross-fade (none with reduced motion) and is
  remembered on this device only.
- Atlas versions of the welcome sky and map pictures.
- Two shortcuts when you long-press the installed app: Start a trip and Join with a code.

### Changed

- The app icon is now the Route S: a dotted route between a coral and a sun-yellow pin on navy, in the
  browser tab, the install prompt, home screens and notifications. Home screens that crop icons into their
  own shape get an edge-to-edge version.
- Settings shows one line per setting. Theme opens the Appearance screen; Map style and Default sharing
  time open a sheet that lists every option with a short description; distance unit and time format are
  small toggles on the row. The page now fits on about one screen.
- The browser tests check every screen for accessibility, 44 px tap targets and sideways scroll in Light,
  Dark and Atlas.

### Fixed

- When the live map failed and the picture took its place, the map's link stayed inside the picture.

### Known issues

- Push notifications reach the browser (the server sends them and Chrome receives them) but haven't been
  seen on screen yet in a local test; to be checked again once deployed.
- The Terms and Privacy Policy haven't had a legal review.
- The link preview image (og:image) comes with the real domain.

## [0.6.0] - 2026-11-27

Ready for people: the full Terms and Privacy Policy with a contact for data questions, and a README that
shows the app working.

### Added

- The full Terms and Privacy Policy at /privacy, written for India's Digital Personal Data Protection Act
  2023: who runs SquadMap and how to reach them (squadmap.help@gmail.com, a reply within 30 days, and the
  right to complain to the Data Protection Board), error reports, hosting, IP addresses, correcting your
  data, naming someone to act for you, breach notices, the rules for using SquadMap, limits of
  liability, governing law and how changes are announced.
- SquadMap is for people aged 18 and over. Sign-up asks you to confirm it, and the "Share your live
  location?" screen tells people joining by link, with a link to the terms.
- The README shows a recorded demo of two friends on one trip (light and dark phones side by side) and
  six screenshots, with a script that records them again after a design change.

### Fixed

- Trip complete and You made it! no longer cut off a long distance or time ("3.3 …") on narrow phones:
  the stat tiles share the row by what they hold and wrap on the narrowest screens.
- One friend now reads "1 Friend", not "1 Friends".

### Changed

- The dependency scan in CI reads the backend's own list of libraries, made by its Maven build, instead
  of asking Maven Central, which sometimes refused with "too many requests" and failed the build. When
  the scanner itself fails it tries again, up to three times.

### Known issues

- Push notifications reach the browser (the server sends them and Chrome receives them) but haven't been
  seen on screen yet in a local test; to be checked again once deployed.
- The Terms and Privacy Policy haven't had a legal review.
- The full load target (200 trips of 10 people for 15 minutes) is for a staging server; it was measured
  locally at 500 phones.

## [0.5.0] - 2026-11-23

Hardening: the app is checked, scanned, measured and tested under load and failure, ready to be put
on the internet.

### Added

- Metrics for Prometheus on a separate internal port (8481): trips running, live connections, location
  updates, ETA routes by source (a Mapbox route call costs money), push notifications by outcome, and
  response times. Counts only: no metric names a trip, a person or a place.
- A Grafana dashboard (`infra/grafana/squadmap-dashboard.json`).
- Error reports to Sentry, off until a DSN is set. They carry no personal data: no request bodies,
  headers, cookies, user details or network calls, only the page path on the web app.
- Structured (JSON) logs in production. A test runs a whole trip and checks that no token, password,
  trip code, email, chat message or location ever reaches the logs.
- The health check on the internal port says which part is down (database, Redis, mail).
- `infra/scripts/chaos-drill.sh`: failure drills (restart Redis, restart the app, stop Postgres) for
  any running stack, and the load test's results in docs/07.

### Changed

- Spring Boot 3.3 to 3.5, with newer patch releases of the libraries it uses. Known security issues
  in the backend's libraries went from 98 (12 critical) to 2, and those two don't affect SquadMap.
- When the database or Redis can't be reached, requests now fail within a few seconds with "SquadMap
  can't reach its data right now. Please try again in a moment." (503), instead of waiting 30 seconds
  and then showing a generic error.

### Fixed

- A stopped database under load no longer drops live connections: with 200 phones on the map and
  Postgres down for 30 seconds, all 200 stayed connected and everything recovered within seconds.
- Per-address rate limits can no longer be dodged with a made-up `X-Forwarded-For` header: it is only
  believed from a trusted proxy.
- Scheduled jobs no longer run on the live connection's threads.

### Security

- Every API route's access is now tested: without a token only public routes answer, and a guest's
  pass reaches only the routes a guest needs, for its own trip.
- Strict security headers on every API answer, and a production Content-Security-Policy for the web
  app (`infra/nginx/security-headers.conf`) that CI checks against the built app.
- CI scans every library (backend and web app, transitive ones included) for known security issues and
  fails on any, and Dependabot proposes updates every week.

### Known issues

- Push notifications still haven't been checked on a real device.
- The /privacy page is a summary until the reviewed legal text and a grievance contact are added.
- The full load target (200 trips of 10 people for 15 minutes) is for a staging server; it was measured
  locally at 500 phones.

## [0.4.0] - 2026-11-21

Running a trip and wrapping it up: a trip menu, pausing your location, an installable app, push
notifications, trip summaries, and your privacy controls.

### Added

- Trip menu, from the top right of the live map: invite friends (open to everyone on the trip,
  guests included), who's on the way, extend sharing by 30 minutes, 1 hour or 2 hours (host), end
  the trip for everyone (host, after a confirm) or leave it (others). Ten minutes before sharing
  ends, a warning offers to extend (host) or says how long is left (others).
- Pause my location, from the trip menu: friends keep seeing where you were, marked Paused, until
  you resume, leave or the trip ends. Nothing new is read or sent while paused, and your ETA goes.
- Installable app (PWA): install from the You tab in Chrome and Edge, or Add to Home Screen on
  iPhone. It opens without signal, shows "You're offline" off the map, and offers to reload when a
  new version is ready instead of reloading mid-trip.
- Push notifications: the Alerts screen can turn on notifications for this device, with a switch
  for each kind (friend joins, friend leaves, sharing ends soon, trip ended). Messages are
  encrypted end to end and never contain a location; tapping one opens the trip. Logging out turns
  them off on that device. Not yet checked on a real device: see Known issues.
- "You made it!": shown once when you reach the trip's destination, with your distance, time and
  friends so far and how far behind the others are. Keep sharing, or stop and finish.
- Trip complete: when a trip ends, everyone (guests too) sees a boarding-pass summary with when it
  started, where it went, your distance, its length and how many friends came. Finished trips in
  Trip history show your distance and open this summary.
- Privacy and data, from the You tab and Settings:
  - Download my data, as a JSON file with everything kept about your account.
  - Delete my account, confirmed with your password. It closes at once (trips you host end,
    you leave the others, you're logged out everywhere) and is deleted for good after 30 days;
    logging in before then keeps it. Friends keep their trips, with you shown as Former member.
  - Share precise location: off shares only an area of about 200 m, blurred on the phone.
  - Keep trip history: off removes finished trips from your history a day after they end, and
    can remove past trips too.
  - Auto-stop at trip end, shown as always on.
- A plain-language Terms and Privacy Policy page at /privacy, which the sign-up page links to.

### Changed

- When a trip ends, the live map moves on to Trip complete instead of showing a small ended card.
- Only a total distance per person is kept for a trip, never a route or any point.

### Fixed

- The sign-up link to the Terms and Privacy Policy no longer leads to a missing page.

### Known issues

- Push notifications have only been tested with a stand-in push service. On one desktop Chrome
  the Alerts screen said the browser can't show notifications; that still needs checking on a
  real device.
- The /privacy page is a summary; the reviewed legal text and a grievance contact come before
  launch.

## [0.3.0] - 2026-11-19

Trips: start a trip, invite friends by link, see everyone live on one map with routes and ETAs,
and chat while you travel.

### Added

- Trips: a signed-in person can start a trip with a name, an optional destination, a sharing time
  of 1, 2, 4 or 8 hours and chat on or off, and gets an 8-character code and invite link. Up to
  three trips can run at once. Only people on a trip can see it or its invite.
- Joining a trip from its invite link: a preview of the trip, then joining as a guest with just a
  name (with a pass that works for that trip only, until it ends) or as yourself when signed in. A
  choice to share location is recorded with the policy version. A trip holds up to 10 people.
  Joining is limited to 10 tries a minute per address, and 20 wrong codes in an hour lock an address
  out, so codes can't be guessed.
- Trip lifecycle: the host can extend sharing by 30 minutes, 1 hour or 2 hours (12 hours at most in
  total) and end the trip for everyone; guests renew their pass after an extension; anyone else can
  leave. Trips whose time runs out are marked expired within 30 seconds, and location consent is
  marked withdrawn whenever someone stops sharing. Starting a trip accepts an `Idempotency-Key`, so
  a retried tap doesn't start a second trip.
- Guests stay on their trip across reloads: joining sets an HttpOnly cookie holding their pass,
  and the web app picks the session back up from it, with a pass that also covers any extension.
- Invite screen: the trip's boarding pass with its code, and ways to send the link: the phone's share
  sheet, copy link, or a QR code to scan. The temporary home lists your running trips.
- Join screens: an invite link shows who invited you and to which trip; a guest gives a name, or
  someone signed in joins with their account. The code can be typed or scanned with the camera
  (the browser's own QR reader where there is one, otherwise a small decoder loaded only when
  scanning). A consent screen explains what sharing means and offers "Share my location" or
  "Not now"; if the browser blocks location, the person can still join and only see friends. An
  ended trip's link shows when it ended. A guest can leave the trip, and after a reload a guest
  whose trip is over is told it has ended.
- Place search for a trip's destination: up to 6 matching places from Mapbox, nearest first when
  you share where you are (rounded to about 1 km before it leaves the server), limited to 30
  searches a minute per person. Results are shown, never stored. A searched place chosen for a
  trip is looked up again in Mapbox's permanent mode, which may be stored, and saved only if the
  same place comes back; a dropped pin is saved as given. Recent places list your last 5
  different destinations from your own trips.
- Starting a trip from the app: pick a destination by searching (results sorted by distance when
  location is already allowed; this screen never asks), from recent places, by dropping a pin on
  the map, or skip it. Then name the trip (a name is suggested), choose 1, 2, 4 or 8 hours and
  whether friends can chat, and create it, which opens the invite. Maps use Mapbox GL, loaded
  only on the screens that show one; without a token or when the map can't load, an illustrated
  map is shown instead and picking on the map points to search. A double tap can't start two trips.
- Trip history: every trip you hosted or joined, running or over, newest first, with the day,
  who came along and a Live or Done badge, loaded a page at a time. Trips with a destination show
  a still map of it. Filters for this month and for the friend you travel with most. A running
  trip opens from its card. A bottom navigation bar links Explore and Trips; more tabs join it as
  their screens are built.
- You tab: a profile with your avatar, name and "Explorer since", the number of trips you've been
  on and of different people you've shared one with, links to trip history and settings, and log
  out. Settings are saved to the account and follow you to other devices: Dark map (maps always
  dark), distance unit (km or mi, used for place distances) and the default sharing time a new trip
  starts on; the app's light or dark theme is chosen per device. Changes made in quick succession
  are all kept.
- Account options on the profile: edit your name and colour (used on trips from then on), change
  your password with the current one (other devices are logged out, this one stays in, and any
  reset link already sent stops working), change your email with your password (the old address
  gets a notice), and log out everywhere else. Five wrong current passwords in 15 minutes pause
  further tries. More settings: map style (Streets, Outdoors or Satellite), chat on by default for
  new trips, reduce animations (remembered on the device so a reload starts still), and 12 or
  24-hour time, shown as "Live until …" on running trips.
- Alerts tab: an in-app inbox with Today and Earlier groups, unread dots and Mark all read. A host
  hears when someone joins or leaves their trip and when sharing ends within 10 minutes (once per
  end time, again after an extension); everyone on a trip with an account hears when it ends,
  except the host who ended it. Tapping an alert opens the running trip, or trip history once it's
  over. The Alerts tab and the profile show the unread count. Guests get no alerts. Alerts are
  deleted after 30 days.
- Home with the map: a full-screen map in your map style, a "You" dot where you are (only if
  location is already allowed; the recenter button asks when tapped), a "Where to?" bar that starts
  a trip, Settings and profile buttons, and a "Ready for a trip?" panel with New trip, Join and your
  live trips (name, friends and when sharing ends). The map centres on the part left visible
  between the top bar and the panel. Signed out, it offers Create account, Log in and Join with a
  code; a guest is sent back to their trip. The bottom navigation is now complete.
- Cafes, Stays and Sights chips on Home: up to 10 places of that kind near where the map is, as dots
  on the map and a list with distances, nearest first. Choosing one shows it with "Plan a trip
  here", which opens Choose on map at that spot with its name filled in; it is saved as your own
  pin, since these results may not be stored. The search point is rounded to about 100 m before it
  leaves the server, searches are limited to 20 a minute, and repeating one in the same area within
  2 minutes is answered from memory. An Alerts chip opens the inbox.
- Live map: everyone on a trip sees each other move on one map in real time, with the destination,
  a list of who's on the way and who hasn't shared yet, toasts when people join or leave, dimmed
  dots with "N min ago" when a spot is old, and an offline banner with Retry. Location is sent only
  after consent, at most every 2 seconds (every 15 while standing still), and the app reconnects by
  itself after a drop. Spots that are inaccurate, too old or impossible jumps are refused. Each
  person's last spot is kept for 10 minutes and only in memory, never in the database, and is
  deleted when they leave or the trip ends. The host, or anyone who chose "Not now", can start
  sharing from the map.
- Routes and ETAs: each person's route to the destination along the roads, in their colour, with
  an ETA that follows traffic for cars and bikes. Everyone picks Car, Bike or Walk; until then the
  app guesses from the distance. "Who's on the way" lists everyone by arrival time or name, with
  distance and ETA. Staying within 60 m of the destination for 20 seconds counts as arrived, with
  a toast for everyone and "Everyone has arrived" at the end. To keep costs down, routes are asked
  for again only after moving 100 m or a minute passing, and are estimated when the limit is
  reached or the route service fails.
- Friend details: tapping a friend shows whether they're moving or stopped, their distance, ETA,
  speed and progress to the destination, with Follow (keeps them centred until you drag the map or
  tap Stop) and directions to where they are now in Google Maps. Dots glide to their new spot
  instead of jumping (they jump with reduced motion). A Layers button switches the map between
  Streets, Outdoors and Satellite.
- Trip chat for everyone on a trip, guests included: a chat button with the unread count, Message
  on a friend's details, typing dots, quick replies (I'm here, Running late, Wait for me), and
  "Not sent" with Retry, which never posts the same message twice. Messages are plain text up to
  280 characters, 20 a minute per person. After the trip ends the chat can still be read but not
  written, and it is deleted 7 days later. When the host turns chat off, there is no chat.

### Fixed

- A reload at the wrong moment could log you out. If the page reloaded while the app was renewing
  its sign-in, the server had already replaced the cookie but the browser never got the new one,
  so its next renewal looked like a stolen cookie and the session was ended. A replaced cookie
  presented again within 20 seconds is now treated as a lost reply: the session continues with a
  single usable cookie. Later reuse still ends the session, and a session that was ended (log out,
  password change, log out everywhere else) can't be revived this way.
- The web app could not send PUT requests: the browser call rules allowed GET, POST, PATCH and
  DELETE only, so the first PUT route answered 403. A test now checks every method the API uses.
- Logging in right as the app opened could log you straight out again: a late "no session" answer
  from the startup check overwrote the new sign-in. It is now ignored once someone has logged in.

### Security

- The code checker's file-matching library (minimatch) is pinned to 11, which fixes a published
  denial-of-service advisory. It is a development tool only and never ships in the app.

## [0.2.1] - 2026-11-12

Security update.

### Security

- Upgraded BouncyCastle, the password-hashing library, from 1.80 to 1.87, fixing five published
  advisories (two critical). None affected the Argon2 hashing SquadMap uses, and existing password
  hashes keep working.

## [0.2.0] - 2026-11-12

Accounts: people can sign up, log in, stay signed in, and reset a forgotten password.

### Added

- This changelog.
- Accounts: sign up with name, email and password, log in, and fetch your own profile. Passwords are
  hashed with Argon2id; access tokens last 15 minutes.
- Staying signed in: a 30-day refresh cookie, replaced on every use. Presenting a cookie that was
  already replaced ends that whole session, and logging out ends the session on that device.
- Forgot password: an email with a link that works once, for 30 minutes. Asking again cancels the
  older link, and setting a new password signs the account out on every device. The request answers
  the same way whether or not the email has an account.
- Rate limits on the account routes, shared across app instances through Redis: log in 5 a minute
  per address and per account, forgot password 3 an hour per email and 10 per address, sign up and
  reset 10 an hour per address, refresh 60 a minute. Limited requests get `429` with `Retry-After`.
- Welcome screen, in light and dark, with its sunrise and night scenes. The web app restores a
  session on load and refreshes it in one tab at a time, so several open tabs never sign each
  other out.
- Log in, Sign up, Forgot password and a new "Set a new password" screen, in light and dark. Errors
  appear on the field they belong to and are read out with it; the password field has a show/hide
  button and a strength meter that says its rating in words. A temporary home page greets you by
  name and lets you log out until the real home arrives.

### Changed

- Browser tests in CI run inside the official Playwright image, so they no longer depend on the
  Ubuntu package mirrors.
- A new required CI check, `journey`, runs the whole account flow in a real browser against the
  real backend, database and mail catcher on every pull request. `make journey` runs it locally.

### Fixed

- `make help` no longer prints its lines wrapped in quotes on Windows.
- Sizes in the web app were 1/16 smaller than designed (buttons 48.75 px instead of 52, tap
  targets 41.25 px instead of 44), because the root font size was set to 15 px.

## [0.1.0] - 2026-11-11

Project foundations. No user-facing features yet.

### Added

- Product documentation: roadmap, feature list, design system, screen specs, architecture, and the
  testing and deployment plan.
- Design reference: tokens, map assets and all 26 screens in light and dark.
- Backend service (Spring Boot 3.3, Java 21) with deny-by-default security, `application/problem+json`
  error responses carrying a stable `code`, per-profile configuration and a Flyway baseline.
- Web app (React 19, TypeScript, Vite) with Tailwind mapped to the design tokens, self-hosted fonts and
  a light, dark or system theme that is remembered per device.
- Local development stack (PostgreSQL 16, Redis 7, a mail catcher) with a Makefile for common tasks.
- Continuous integration: backend tests, frontend lint, type-check, unit tests and build, browser
  tests, a secret scan, and a guard that only lets `research` merge into `main`.

[Unreleased]: https://github.com/LEVELING2108/SquadMap/compare/v0.11.0...research
[0.11.0]: https://github.com/LEVELING2108/SquadMap/compare/v0.10.0...v0.11.0
[0.10.0]: https://github.com/LEVELING2108/SquadMap/compare/v0.9.0...v0.10.0
[0.9.0]: https://github.com/LEVELING2108/SquadMap/compare/v0.8.0...v0.9.0
[0.8.0]: https://github.com/LEVELING2108/SquadMap/compare/v0.7.0...v0.8.0
[0.7.0]: https://github.com/LEVELING2108/SquadMap/compare/v0.6.0...v0.7.0
[0.6.0]: https://github.com/LEVELING2108/SquadMap/compare/v0.5.0...v0.6.0
[0.5.0]: https://github.com/LEVELING2108/SquadMap/compare/v0.4.0...v0.5.0
[0.4.0]: https://github.com/LEVELING2108/SquadMap/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/LEVELING2108/SquadMap/compare/v0.2.1...v0.3.0
[0.2.1]: https://github.com/LEVELING2108/SquadMap/compare/v0.2.0...v0.2.1
[0.2.0]: https://github.com/LEVELING2108/SquadMap/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/LEVELING2108/SquadMap/releases/tag/v0.1.0
