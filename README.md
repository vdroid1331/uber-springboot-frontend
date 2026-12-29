# Ride-hailing web apps

The rider, driver and admin apps of a ride-hailing service, called Tripwing here. Three React apps in one pnpm workspace.

| Folder | App | Address | Path at the gateway |
|---|---|---|---|
| `apps/customer` | Riders: book all kinds of rides, follow them live, chat, share them, pay, rate, get help | http://localhost:5173 | `/rider` |
| `apps/driver` | Drivers: get approved, go online, see where riders wait, accept, drive, see earnings, get help | http://localhost:5174 | `/driver` |
| `apps/admin` | Staff: overview, live map, rides, emergencies, people, prices, zones, vouchers, companies and invoices, refunds, support, roles, audit log, system | http://localhost:5175 | `/admin` |

| Shared package | What it has |
|---|---|
| `packages/api` | Every API call, with types generated from the services. Renews an old token once and repeats the call |
| `packages/realtime` | One STOMP connection per app. It reconnects by itself and then loads everything again |
| `packages/auth` | Sign up, sign in, password reset, verification, devices, and the guard for signed-in pages |
| `packages/i18n` | The texts of the rider and driver apps in English, Hindi and Arabic |
| `packages/map` | The map of a ride, where cars glide from one position to the next, the map of all rides and zones for staff, and the position of the device |
| `packages/rides` | What riders and drivers both need: history, receipt, rating, reviews about them, cancelling, chat and calls, sharing and the emergency button |
| `packages/support` | The help page with the support chat, for riders and drivers |
| `packages/ui` | Theme (light and dark), form fields, loading, empty and error states, a list of messages, names and formats |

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
- When someone presses the emergency button, staff who manage rides see it on every page.
- Phone and document numbers are masked. Showing one needs a reason, which goes into the audit log.

## Full rides in three browsers

```bash
pnpm exec playwright install chromium   # once
pnpm e2e
```

A staff member connects an authenticator app and approves a new driver. A rider books, and both follow the ride to the payment and ratings without loading the page again. Then staff refund part of it and find every step in the audit log, and answer the rider in the support chat. A second test runs at the same time: a ride with a stop, a voucher, a chat, a shared link, an emergency and a new destination, paid by a company, then a parcel and a scheduled rental. Both need the running backend, and this folder inside the platform repo, because scripts there make the staff account and approve a driver. Set `TEST_STAFF` and `APPROVE_DRIVER` to use other commands.

A third test is a ride in Dubai, with a rider who reads Arabic and a driver who reads Hindi. With `SCREENSHOTS=<folder>` it saves a picture of each page.

## Languages and currencies

The rider and driver apps exist in English, Hindi and Arabic, which is written from right to left. The admin app exists in English only.

- The browser decides until someone chooses a language, on the sign-in page or under Account. The choice is saved in the account, for emails and for other devices.
- The English text is the key: `t('Book {car} for {price}', { car, price })`. The type check fails if a translation or a value is missing. `rich` does the same for texts with links in them.
- To add a text, write it in the code and add it to `packages/i18n/src/hi.ts` and `ar.ts`. A test finds texts that nobody uses any more.
- Use classes such as `ps-4` and `text-start` instead of `pl-4` and `text-left`, so that pages work in both directions.
- Each amount has a currency: `money(amount, currency)`. Amounts in different currencies are never added up.

The help articles are written by staff and stay in the language they were written in. The Hindi and Arabic texts were made by an AI and should be read by a native speaker before real people use them.

## When the API changes

Start the services, then run `pnpm api:types`. The type check shows what no longer fits. The generated types do not say which fields can be empty, so `packages/api/src/types.ts` does.

## Calling the API

`packages/api` does all of this:

- Sign-in uses `HttpOnly` cookies, so there is no token to store.
- The value of the `<app>_csrf` cookie (for example `rider_csrf`) is sent in the `X-CSRF-Token` header with every request that changes something. The first response from the gateway sets it.
- On a 401 it calls `POST /<app>/api/v1/auth/refresh` once and repeats the request.

## Good to know

- The rider sees the car live: first its way to the pickup, then the trip. The driver app sends a position every 4 seconds.
- The map of a driver who is online shows where many riders wait for few cars, updated every 20 seconds. The busiest place is also written below it.
- The driver app must stay open with the screen on. Browsers stop sending the location in the background, and after 30 seconds without it the driver is offline.
- Location and installing need HTTPS, except on `localhost`.
- Maps come from [OpenFreeMap](https://openfreemap.org/). `VITE_MAP_STYLE` and `VITE_MAP_STYLE_DARK` set another MapLibre style.
- The rider and driver apps can be installed. The service worker keeps only the app's own files, never anything from the API.
