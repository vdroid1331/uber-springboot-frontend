# Ride-hailing web apps

The rider, driver and admin apps of a ride-hailing service, called Tripwing here. Three React apps in one pnpm workspace.

| Folder | App | Address | Path at the gateway |
|---|---|---|---|
| `apps/customer` | Riders: book, follow the ride live, pay, rate, get help | http://localhost:5173 | `/rider` |
| `apps/driver` | Drivers: get approved, go online, accept, drive, see earnings, get help | http://localhost:5174 | `/driver` |
| `apps/admin` | Staff: overview, live map, rides, people, prices, refunds, support, roles, audit log, system | http://localhost:5175 | `/admin` |

| Shared package | What it has |
|---|---|
| `packages/api` | Every API call, with types generated from the services. Renews an old token once and repeats the call |
| `packages/realtime` | One STOMP connection per app. It reconnects by itself and then loads everything again |
| `packages/auth` | Sign up, sign in, password reset, verification, devices, and the guard for signed-in pages |
| `packages/map` | The map of a ride, where cars glide from one position to the next, the map of all rides for staff, and the position of the device |
| `packages/rides` | What riders and drivers both need: history, receipt, rating, reviews about them, cancelling |
| `packages/support` | The help page with the support chat, for riders and drivers, and the message list that staff use too |
| `packages/ui` | Theme (light and dark), form fields, loading, empty and error states, names and formats |

Built with React, TypeScript, Vite, Tailwind CSS, React Router, TanStack Query and Table, Recharts, React Hook Form, Zod and MapLibre.

## Run

Node 26 and pnpm 12 are needed.

```bash
pnpm install
pnpm dev:customer   # or dev:driver, dev:admin
pnpm check          # lint, types, tests and build
```

The development server passes API calls and WebSockets on to the gateway on port 8080. Start the backend with the scripts in [uber-springboot-platform](https://github.com/vdroid1331/uber-springboot-platform).

To try the rider app alone, run `node scripts/simulate-drivers.mjs` from that repo: its drivers accept rides and complete them. A driver who signs up in the driver app is approved with `node scripts/approve-driver.mjs <email>`, or in the admin app under Drivers.

## Admin app

The backend creates the first staff account from `ADMIN_EMAIL` and `ADMIN_PASSWORD`, as the platform repo describes. Others are invited under Staff and roles. The first sign-in connects an authenticator app.

- The menu shows only what the person may see. The services check every permission again.
- Search, sorting and pages are done by the server and kept in the address, so a list can be bookmarked or sent to a colleague.
- Refunds, role changes and downloads ask for a new authenticator code if the last one is more than 10 minutes old, and then go on by themselves.
- Support is a queue of tickets. After taking one, staff write in the person's chat. An AI can summarise it and draft an answer, which is only sent when staff send it.
- Phone and document numbers are masked. Showing one needs a reason, which goes into the audit log.

## Full ride in three browsers

```bash
pnpm exec playwright install chromium   # once
pnpm e2e
```

A staff member connects an authenticator app and approves a new driver. A rider books, and both follow the ride to the payment and ratings without loading the page again. Then staff refund part of it and find every step in the audit log, and answer the rider in the support chat. It needs the running backend, and this folder inside the platform repo, because a script there makes the staff account. Set `TEST_STAFF` to use another command.

## When the API changes

Start the services, then run `pnpm api:types`. The type check shows what no longer fits. The generated types do not say which fields can be empty, so `packages/api/src/types.ts` does.

## Calling the API

`packages/api` does all of this:

- Sign-in uses `HttpOnly` cookies, so there is no token to store.
- The value of the `<app>_csrf` cookie (for example `rider_csrf`) is sent in the `X-CSRF-Token` header with every request that changes something. The first response from the gateway sets it.
- On a 401 it calls `POST /<app>/api/v1/auth/refresh` once and repeats the request.

## Good to know

- The rider sees the car live: first its way to the pickup, then the trip. The driver app sends a position every 4 seconds.
- The driver app must stay open with the screen on. Browsers stop sending the location in the background, and after 30 seconds without it the driver is offline.
- Location and installing need HTTPS, except on `localhost`.
- Maps come from [OpenFreeMap](https://openfreemap.org/). `VITE_MAP_STYLE` and `VITE_MAP_STYLE_DARK` set another MapLibre style.
- The rider and driver apps can be installed. The service worker keeps only the app's own files, never anything from the API.
