# SquadMap

Get there together. One link, one live map, everyone's ETA.

SquadMap is a real-time group location-sharing web app. A host starts a trip and shares a link, friends join as guests with just a name, and everyone sees each other live on one map with shared arrival times. Sharing stops automatically when the trip ends.

## Demo

<p align="center">
  <img src="docs/media/demo.gif" width="640" alt="Two phones side by side. Priya plans a trip and gets an invite. Aman opens the link and joins with just a name. Both move on the live map with their routes and arrival times, chat, Aman arrives, and Priya ends the trip for everyone.">
</p>

Priya (left, light theme) hosts; Aman (right, dark theme) joins by link, without an account. This is the real
app running locally with made-up people and locations. Waits are cut and the drive is sped up.

<div align="center">
<table>
  <tr>
    <td align="center"><img src="docs/media/invite.png" width="240" alt="The invite screen: a boarding pass with the trip code, and buttons to share the link or show a QR code"><br>Invite</td>
    <td align="center"><img src="docs/media/live-map-light.png" width="240" alt="The live map in the light theme, with both friends' routes to the destination"><br>Live map, light</td>
    <td align="center"><img src="docs/media/live-map-dark.png" width="240" alt="The same trip on the friend's phone, in the dark theme"><br>Live map, dark</td>
  </tr>
  <tr>
    <td align="center"><img src="docs/media/chat.png" width="240" alt="Trip chat in the dark theme, with quick replies"><br>Trip chat</td>
    <td align="center"><img src="docs/media/arrived.png" width="240" alt="You made it! after reaching the destination, with the distance travelled, the time and the number of friends"><br>You made it!</td>
    <td align="center"><img src="docs/media/trip-complete.png" width="240" alt="Trip complete: the trip as a used boarding pass, with distance, time and friends"><br>Trip complete</td>
  </tr>
</table>
</div>

To record it again after a design change, with the app running: `node scripts/record-demo.mjs` in `frontend`.

The public landing page lives in [`landing/`](landing): a static page (HTML, CSS and a little JavaScript,
no build step) that shows real screens from the app in light and dark. See
[docs/07](docs/07-testing-deploy.md#landing-page) to refresh its screens or deploy it.

> Status: version 0.10.0, not deployed yet. Accounts, trips, invites, the live map with ETAs, trip chat, the
> trip menu, the installable app (PWA), the Light, Dark and Atlas themes, trip summaries, privacy controls
> and the Terms and Privacy Policy work locally; see [Run it locally](#run-it-locally) to try it. Push
> notifications are sent and received but still to be checked on a device.

## Stack

| Layer | Choice |
| --- | --- |
| Backend | ![Java 25](https://img.shields.io/badge/Java_25-ED8B00?style=flat-square&logo=openjdk&logoColor=white) ![Spring Boot 4.1](https://img.shields.io/badge/Spring_Boot_4.1-6DB33F?style=flat-square&logo=springboot&logoColor=white) ![Spring Security with JWT](https://img.shields.io/badge/Spring_Security-JWT-6DB33F?style=flat-square&logo=springsecurity&logoColor=white) ![STOMP over WebSocket](https://img.shields.io/badge/WebSocket-STOMP-010101?style=flat-square) |
| Data | ![PostgreSQL 16](https://img.shields.io/badge/PostgreSQL_16-4169E1?style=flat-square&logo=postgresql&logoColor=white) ![Redis 7](https://img.shields.io/badge/Redis_7-FF4438?style=flat-square&logo=redis&logoColor=white) ![Flyway migrations](https://img.shields.io/badge/Flyway-CC0200?style=flat-square&logo=flyway&logoColor=white) |
| Frontend | ![React 19](https://img.shields.io/badge/React_19-20232A?style=flat-square&logo=react&logoColor=61DAFB) ![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white) ![Vite](https://img.shields.io/badge/Vite-646CFF?style=flat-square&logo=vite&logoColor=white) ![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white) ![Mapbox GL JS](https://img.shields.io/badge/Mapbox_GL_JS-000000?style=flat-square&logo=mapbox&logoColor=white) |
| Platform | ![Installable PWA](https://img.shields.io/badge/PWA-installable-5A0FC8?style=flat-square&logo=pwa&logoColor=white) ![Light, Dark and Atlas themes](https://img.shields.io/badge/Themes-Light,_Dark,_Atlas-12263A?style=flat-square) |
| Tooling | ![Docker](https://img.shields.io/badge/Docker-2496ED?style=flat-square&logo=docker&logoColor=white) ![GitHub Actions](https://img.shields.io/badge/GitHub_Actions-2088FF?style=flat-square&logo=githubactions&logoColor=white) ![JUnit 5](https://img.shields.io/badge/JUnit_5-25A162?style=flat-square&logo=junit5&logoColor=white) ![Testcontainers](https://img.shields.io/badge/Testcontainers-291A3F?style=flat-square) ![Vitest](https://img.shields.io/badge/Vitest-6E9F18?style=flat-square&logo=vitest&logoColor=white) ![Playwright](https://img.shields.io/badge/Playwright-2EAD33?style=flat-square) |

## Run it locally

You need Docker, Java 25 or newer, Node 22 or newer, and `make`.

| Step | Command | Verify |
| --- | --- | --- |
| 1. Start Postgres, Redis and the mail catcher | `make up` | `make ps` shows three services as `healthy` |
| 2. Run the API | `make backend` | <http://localhost:8481/actuator/health> returns `{"status":"UP"}` (health and metrics have their own port, 8481; the API is on 8480) |
| 3. Install and run the web app (second terminal) | `make install` then `make frontend` | <http://localhost:5480> shows the SquadMap page |
| 4. Run the tests | `make test` and `make e2e` | Both finish without failures |
| 5. Run the full account journey (steps 1 and 2 running) | `make journey` | `1 passed`: sign up, log in, and a password reset through a real email |
| 6. Try the live map (steps 1 to 3 running) | Start a trip, open its invite link in a private window and join as a guest, then open the trip in both | Each window shows the other person within a few seconds, and "Live · … left" in the top bar |
| 7. Try the chat (as in step 6, with "Friends can chat" on) | Open the chat button on the map in one window and send a message | The other window's chat button shows "1" at once; opening it shows the message, and typing in one window shows dots in the other |
| 8. Try the trip menu (as in step 6) | As the host, open the menu (top right on the map), extend sharing by 30 minutes, then end the trip | The guest's window says "The host added more time", and after ending both windows show "This trip has ended" |
| 9. Try pausing (as in step 6, with both windows sharing) | In the guest's window, open the menu and turn on Pause my location | The host's window says "Aman paused their location" and shows the dot dimmed with "Paused"; Resume in the guest's window brings it back |
| 9b. Try handing over host (as in step 6, but join in the private window with an account) | As the host, open the menu, Hand over host, pick the friend and confirm | Both windows say who the host is now ("You're the host now" for the friend); the friend's menu offers Extend and End, yours offers Leave trip, and the friend's Alerts shows "… made you the host" |
| 10. Try the installable app | `npm run build`, then `npm run preview` in `frontend` (stop `npm run dev` first; both use port 5480) | Chrome shows an install icon in the address bar; installed, it opens in its own window and still opens with the network turned off (DevTools, Network, Offline) |
| 11. Try trip summaries (as in step 6, on a trip with a destination) | Share your location in the guest's window and walk or drive to the destination (or, with Chrome DevTools, Sensors, set the location next to it) | "You made it!" opens with your distance and time; when the host ends the trip, both windows show Trip complete, and the trip in Trip history opens it again |
| 12. Try privacy and data (steps 1 to 3 running) | You, then Privacy and data: Download my data, then Delete my account with your password | A file squadmap-data.json downloads; after deleting, "Your account is closed" shows the date, Mailpit has the email, and logging in again says the account is no longer being deleted |
| 13. Try the privacy switches (as in step 6, signed in on both windows) | In one window, Privacy and data: turn off Share precise location, then share on the trip | The other window shows that person as a soft circle with "Area only", and their details say "Approximate location" |
| 14. Try push notifications (as in step 10, plus step 6) | `node infra/scripts/vapid-keys.mjs >> backend/.env.local` once, restart the API, then in the built app open Alerts and turn on Notifications on this device | Allow the browser's question; when a friend joins your trip, a "… joined your trip" notification appears even with the app closed, and tapping it opens the trip |

The live map needs location permission in the browser. Opening the app on `localhost` counts as a secure
page, so browsers allow it there; on another address (say, a phone on your Wi-Fi) they need HTTPS.

Load test for the live connection (stack running; uses the [k6](https://k6.io) Docker image if k6 isn't
installed):

```sh
docker run --rm -i -e BASE=http://host.docker.internal:8480 grafana/k6 run - < infra/k6/ws-load.js
```

Verify: the summary shows `location_round_trip` p(95) under 3 s and `location_refused` under 0.5%.
Raise the load with `-e TRIPS=200 -e MEMBERS=10 -e DURATION=15m` against a staging stack. Failure drills (restart Redis, stop Postgres, restart the app) are in `infra/scripts/chaos-drill.sh`; results in docs/07.

Place search (choosing a trip's destination) and routes to it need your own Mapbox tokens; everything
else works without them (ETAs are then rough estimates). Create two public tokens in your [Mapbox account](https://account.mapbox.com/access-tokens/):

| Token | Where it goes | URL restriction | Verify |
| --- | --- | --- | --- |
| Web app | `frontend/.env.local` as `VITE_MAPBOX_PUBLIC_TOKEN=pk...` | `http://localhost:5480` | the map loads in the app |
| Server | `backend/.env.local` as `MAPBOX_SERVER_TOKEN=pk...` | none (the server sends no web address) | `GET /api/v1/places/search?q=pune` in the API docs returns places; on a trip with a destination, friends' dotted routes appear |

Both files are ignored by git. Restart the API after adding the server token.

Push notifications work only in the built app (step 10), where the offline worker runs. Without push keys
in `backend/.env.local` the API makes temporary ones at each start, and notifications must be turned on
again after a restart.

Other useful addresses: API docs at <http://localhost:8480/swagger-ui.html>, and every email the app sends locally at <http://localhost:8425>.

`make down` stops the services and keeps the data. `make reset` also deletes the local database.

Without `make`, the commands are in the [Makefile](Makefile).

## Privacy by design

- Location is shared only with people who hold the trip link.
- Live positions expire on their own and are deleted when the trip ends.
- Only a trip summary is kept, never a raw location track.
- Trip chat is deleted 7 days after the trip ends.

## Branches

- `main`: stable releases.
- `research`: integration branch; every change arrives here through a pull request.
