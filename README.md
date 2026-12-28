# Ride-hailing web apps

Three React apps in one pnpm workspace. They are starting points for now: the screens come later.

| Folder | App | Address | Path at the gateway |
|---|---|---|---|
| `apps/customer` | Riders | http://localhost:5173 | `/rider` |
| `apps/driver` | Drivers | http://localhost:5174 | `/driver` |
| `apps/admin` | Staff | http://localhost:5175 | `/admin` |
| `packages/ui` | Shared components | | |

Built with React, TypeScript, Vite and Tailwind CSS.

## Run

Node 26 and pnpm 12 are needed.

```bash
pnpm install
pnpm dev:customer   # or dev:driver, dev:admin
pnpm check          # lint, types, tests and build
```

The development server passes API calls and WebSockets on to the gateway on port 8080. Start the backend with the scripts in [uber-springboot-platform](https://github.com/vdroid1331/uber-springboot-platform).

## Calling the API

- Sign-in uses `HttpOnly` cookies, so there is no token to store.
- Send the value of the `<app>_csrf` cookie (for example `rider_csrf`) in the `X-CSRF-Token` header with every request that changes something. The first response from the gateway sets it.
- On a 401, call `POST /<app>/api/v1/auth/refresh` once and repeat the request.
