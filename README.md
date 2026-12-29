# NADINA Admin Dashboard

Responsive HTML/CSS/TypeScript admin UI for the NADINA pilot. The dashboard connects to the backend API for organization review and publication moderation.

## Live API connection

1. Run the backend and configure its authentication issuer/audience as described in the Nadina backend README.
2. Serve this dashboard over HTTP (for example, VS Code Live Server or any static web server). Do not rely on opening the file directly when browser storage or API CORS policies block requests.
3. Click **Connect API** and enter the API host without `/api/v1` (for example `http://localhost:5080`) plus an administrator OIDC access token.
4. Click **Refresh** to load the live review queue. The token and base URL are stored in `sessionStorage` for this tab session only.
5. Backend API requests use `Authorization: Bearer <token>`. Admin role enforcement remains server-side.

## Implemented against API contract v1

- Loads admin organization applications for pending, approved, and rejected states using `GET /api/v1/admin/organizations?status=...&limit=50&cursor=...` (cursor pagination).
- Loads all admin publications, including hidden ones, through `GET /api/v1/admin/publications?limit=50&cursor=...` (cursor pagination).
- Shows live organization and publication metrics, recent publications, and the pending review badge.
- Approves applications using `PUT /api/v1/admin/organizations/{id}/decision` with `{ "status": "approved" }`.
- Rejects applications using the same endpoint with `{ "status": "rejected", "reason": "..." }`; reason validation requires at least 10 characters.
- Hides publications through `PUT /api/v1/admin/posts/{id}/visibility` with a hidden visibility payload; repeated hide is safe.
- Refreshes data after successful decisions/moderation and reports API/network errors without silently mutating local records.
- Uses the existing responsive layout, filters, details modal, confirmation dialogs, and accessible empty states.

## Backend contract gaps (not faked in the UI)

The dashboard now consumes the admin publication list and hide endpoint on the `admin-publication-list` backend branch. Merge and deploy that backend branch before using publication moderation against the pilot API.

The contract also does not include an admin identity/profile endpoint for this UI. The dashboard accepts a short-lived access token from the existing OIDC provider; it does not implement an independent username/password login or token refresh flow. Use the organization's secure identity-provider login to obtain the token.

## Build

Requirements: Node.js and TypeScript.

```sh
npm install --save-dev typescript
npx tsc -p tsconfig.json
```

Then serve the repository root as static files. TypeScript compiles `app.ts` to `dist/app.js`, which is loaded by `index.html`.

## Current pilot status

The admin organization review workflow is merged into `main`. On a browser tab with an existing API session, the dashboard automatically reloads its live queue on startup. Signing out clears the stored API base URL and access token for that tab; reconnecting requires a fresh administrator token.

The remaining production dependencies are outside this static dashboard: select and configure the OIDC provider/admin provisioning, define the moderation/reporting API. Do not use this UI with fake publication or moderation data. Before pilot release, verify the configured backend, CORS, admin role authorization, token expiry, and approve/reject behavior in a live browser session.

## Files

- `index.html` — dashboard layout and modal markup
- `styles.css` — styling and responsive rules
- `app.ts` — UI state, API client, rendering and admin actions
- `dist/app.js` — compiled browser script
- `tsconfig.json` — strict TypeScript compiler configuration
