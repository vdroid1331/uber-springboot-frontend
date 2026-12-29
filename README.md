# Ride-hailing web apps

The rider and driver apps of a ride-hailing service, called Tripwing here, and the start of an admin app. Three React apps in one pnpm workspace.

| Folder | App | Address | Path at the gateway |
|---|---|---|---|
| `apps/customer` | Riders: book, follow the ride live, pay, rate | http://localhost:5173 | `/rider` |
| `apps/driver` | Drivers: get approved, go online, accept, drive, see earnings | http://localhost:5174 | `/driver` |
| `apps/admin` | Staff. Only a starting point for now | http://localhost:5175 | `/admin` |

| Shared package | What it has |
|---|---|
| `packages/api` | Every API call, with types generated from the services. Renews an old token once and repeats the call |
| `packages/realtime` | One STOMP connection per app. It reconnects by itself and then loads everything again |
| `packages/auth` | Sign up, sign in, password reset, verification, devices, and the guard for signed-in pages |
| `packages/map` | The map, where cars glide from one position to the next, and the position of the device |
| `packages/rides` | What both apps need for rides: history, receipt, rating, cancelling |
| `packages/ui` | Theme (light and dark), form fields, loading, empty and error states, names and formats |

Built with React, TypeScript, Vite, Tailwind CSS, React Router, TanStack Query, React Hook Form, Zod and MapLibre.

## Run

Node 26 and pnpm 12 are needed.

```bash
pnpm install
pnpm dev:customer   # or dev:driver, dev:admin
pnpm check          # lint, types, tests and build
```

The development server passes API calls and WebSockets on to the gateway on port 8080. Start the backend with the scripts in [uber-springboot-platform](https://github.com/vdroid1331/uber-springboot-platform).

To try the rider app alone, run `node scripts/simulate-drivers.mjs` from that repo: its drivers accept rides and complete them. A driver who signs up in the driver app is approved with `node scripts/approve-driver.mjs <email>`, until the admin app can do it.

## Full ride in two browsers

```bash
pnpm exec playwright install chromium   # once
pnpm e2e
```

A driver signs up and is approved, a rider books, and both follow the ride to the payment and ratings without loading the page again. It needs the running backend, and this folder inside the platform repo, because it approves the driver with the script there. Set `APPROVE_DRIVER` to use another command.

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
- Both apps can be installed. The service worker keeps only the app's own files, never anything from the API.
