# Nallam HMS frontend

Built with React 19, Vite 8, JavaScript, SCSS, Redux Toolkit + RTK Query, React Router 7 and React Hook Form. For first-time setup, follow the root [README](../README.md#production-app-setup-both-developers).

## Commands

Run these from `frontend/`.

| What | Command |
|---|---|
| Install exactly the locked versions | `npm ci` |
| Dev server on http://localhost:5173 (calls to `/api` go to `localhost:8080`) | `npm run dev` |
| Tests (Vitest + Testing Library) | `npm test` (or `npm run test:watch`) |
| Lint | `npm run lint` |
| Production build → `dist/` | `npm run build` |
| Serve the build on http://localhost:4173 (same proxy) | `npm run preview` |

## Settings

Copy `.env.example` to `.env.local` only if you need to change something:

| Variable | Default | Meaning |
|---|---|---|
| `VITE_API_BASE_URL` | `/api/v1` | Where the app sends API calls |
| `VITE_API_PROXY_TARGET` | `http://localhost:8080` | Where the dev / preview server forwards `/api` |

## Where things go

See [ARCHITECTURE.md §6](../docs/production/ARCHITECTURE.md) for the full layout. In short:

- **Server data:** in `src/modules/<module>/api/<module>Api.js`, using `baseApi.injectEndpoints({ endpoints: ... })`. Hooks come out of that file. Never copy server data into a slice.
- **Screens:** go in `src/modules/<module>/pages/`. Register them in `src/app/routes.jsx`, with `handle: { perm: '<permission>' }`.
- **Forms:** use `useForm()` with rules from `src/shared/validation/validators.js`. Show server field errors with `fieldErrors(error)` → `setError`.
- **Styles:** each component gets its own `Component.module.scss`. Colours come only from the CSS variables in `src/styles/_tokens.scss`.
- **Errors:** every failed call arrives as `{ status, code, message, details, requestId }`. Show `message`, and `requestId` as "Reference".
- **Signed-in user:** `useSelector(selectCurrentUser)`; check a permission with `hasPermission(user, 'patient.register')` or `useSelector(selectCan('patient.register'))`. This only decides what to show; the server checks again.
- **Sign-in handling** lives in `src/modules/auth`. `baseApi` adds `Authorization: Bearer <token>` to every call, and any 401 signs the screen out with the server's reason. `RequireAuth` guards every page except `/login`. The screen signs out after the server's idle time with no mouse or keyboard activity.
- **Tests:** `renderApp(url, { user: OWNER })` starts signed in; `mockApi({ 'GET /health': [200, body] })` fakes the backend. Tests render in StrictMode like the real app.
