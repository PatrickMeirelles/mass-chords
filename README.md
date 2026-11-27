# Mass Chords — "Cifras da Missa"

Private, mobile-first PWA that replaces the binder of PDF chord sheets used at Mass:
a library of PDFs, Masses built section by section, a full-screen **Modo Missa** and
offline download for the moment the church has no signal.

- Scope and design: [`docs/specs/0001-mvp.md`](docs/specs/0001-mvp.md)
- Agent/contributor rules: [`CLAUDE.md`](CLAUDE.md)

**Stack:** Vite + React + TypeScript · Cloudflare Pages Functions (Hono) · D1 · R2 ·
Cloudflare Access (+ JWT validation in Functions) · pdf.js · vite-plugin-pwa ·
Vitest + `@cloudflare/vitest-plugin`.

> The PDFs are copyrighted. The R2 bucket is private and the bytes are only served by
> the authenticated API (`GET /api/sheets/:id/file`). Never enable public access or an
> `r2.dev` URL on the bucket.

---

## 1. Local development

Requirements: Node 22+ and npm. No Cloudflare account is needed locally — wrangler
emulates D1 and R2 on disk (`.wrangler/`).

```sh
npm install
cp .dev.vars.example .dev.vars      # AUTH_MODE=dev → skips Access, fixed user dev@localhost.test
npm run db:migrate:local            # create the local D1 schema
```

Two terminals:

```sh
npm run dev:api   # Pages Functions + local D1/R2 on http://localhost:8788
npm run dev       # Vite with hot reload on http://localhost:5173 (proxies /api → 8788)
```

Open http://localhost:5173. Use `npm run dev -- --host` to open it from a phone on the
same Wi-Fi (http://<your-ip>:5173).

**Offline / service worker locally:** the service worker is only built in production
mode, and browsers only allow it on HTTPS or `localhost`. To try offline on the
computer: `npm run build`, keep `npm run dev:api` running and open
http://localhost:8788 (it serves `dist/`). Use DevTools → Network → Offline.

### Scripts

| Command | What it does |
|---|---|
| `npm run dev` / `npm run dev:api` | dev servers (above) |
| `npm test` | all tests: unit (node/jsdom) + integration (workerd with real D1/R2) |
| `npm run typecheck` | `tsc -b` over app, worker, service worker and configs |
| `npm run check` | typecheck + tests + production build — run before every commit |
| `npm run build` | production build into `dist/` |
| `npm run preview` | build and serve the production build with the Functions |
| `npm run db:migrate:local` / `:remote` | apply `migrations/` to the local / production D1 |
| `npm run deploy` | `check`, then deploy `dist/` + `functions/` to production |

### Project layout

```
src/         React app (routes, features, offline/, sw.ts service worker)
server/      Hono API (auth, routes, D1 queries) — runs in Pages Functions
functions/   Pages Functions entry: api/[[route]].ts → server/app.ts
shared/      types, zod schemas and pure logic used by client and server
migrations/  D1 schema (append-only: never edit an applied migration)
test/        integration tests (workerd + Miniflare D1/R2)
docs/specs/  specs — the source of truth for scope
```

---

## 2. First deploy (one time)

Everything below fits the Cloudflare **free** plan. You need a Cloudflare account;
no domain is required (the app runs on `mass-chords.pages.dev`).

### 2.1 Log in

```sh
npx wrangler login
npx wrangler whoami
```

### 2.2 D1 (database)

```sh
npx wrangler d1 create mass-chords
```

Copy the printed `database_id` into `wrangler.toml` (replace the
`00000000-…` placeholder) and commit it — it is an identifier, not a secret. Then:

```sh
npm run db:migrate:remote
```

### 2.3 R2 (PDF storage)

R2 must be enabled once in the dashboard (**R2 Object Storage → Get started**; the
free plan asks for a payment method but the usage here stays at zero cost). Then:

```sh
npx wrangler r2 bucket create mass-chords-sheets
```

Leave **Public access** and the **r2.dev subdomain disabled** (default). The Functions
reach the bucket through the `SHEETS` binding only.

### 2.4 Pages project

```sh
npx wrangler pages project create mass-chords --production-branch main
```

`wrangler.toml` is the source of truth for the project: bindings (`DB`, `SHEETS`) and
vars come from it on every deploy, so they cannot be edited in the dashboard.

### 2.5 Cloudflare Access (who can open the app)

1. Dashboard → **Zero Trust**. The first time, pick a team name (e.g. `cifras`) and the
   **Free** plan (up to 50 users). Your team domain is `<team>.cloudflareaccess.com`.
2. **Settings → Authentication → Login methods**: make sure **One-time PIN** is enabled
   (a code is emailed; no passwords to manage).
3. **Access → Applications → Add an application → Self-hosted**:
   - Application name: `Cifras da Missa`
   - Session duration: **1 month** (a login never interrupts a Mass)
   - Public hostnames — add both:
     - `mass-chords.pages.dev`
     - `*.mass-chords.pages.dev` (preview deployments)
   - Policy: **Allow**, include **Emails** → the people who may use the app.
4. Open the application's overview and copy the **Application Audience (AUD) Tag**.
5. Fill `wrangler.toml` and commit:

   ```toml
   [vars]
   ACCESS_TEAM_DOMAIN = "<team>.cloudflareaccess.com"
   ACCESS_AUD = "<AUD tag>"
   ```

   Both are public identifiers. If they are empty the API refuses every request with
   `500 AUTH_MISCONFIGURED` (fail closed) — that is the expected state before this step.

6. Optional second allowlist enforced by the API itself (defense in depth), stored as a
   secret so emails stay out of git:

   ```sh
   npx wrangler pages secret put ALLOWED_EMAILS --project-name mass-chords
   # value: ana@example.com,joao@example.com
   ```

   Keep it in sync with the Access policy, or leave it unset.

Never set `AUTH_MODE` in production: it only exists in the local `.dev.vars`.

### 2.6 Deploy

```sh
npm run deploy
```

Open https://mass-chords.pages.dev, log in with the emailed code, and check:

- **Ajustes** shows your email (auth works end to end).
- Upload a PDF in **Biblioteca**, build a Mass, open **Tocar**.
- `https://mass-chords.pages.dev/api/me` in a private window redirects to the Access
  login (nothing is reachable without it).

---

## 3. Everyday deploys

```sh
npm run deploy               # production (branch main)
npx wrangler pages deploy --branch test   # a preview at test.mass-chords.pages.dev
```

Previews use the same D1 and R2 as production (there is a single binding in
`wrangler.toml`) — treat them as real data.

Schema changes: add a new file in `migrations/` (`0002_….sql`), test locally with
`npm run db:migrate:local`, then **before** deploying the code that needs it:

```sh
npm run db:migrate:remote
```

After a deploy, open apps show "Nova versão disponível — toque para atualizar"; the
new version is never swapped in during a Mass without a tap.

Alternatively, connect the GitHub repo in the dashboard (**Pages → mass-chords →
Settings → Builds**) with build command `npm run build` and output `dist`; migrations
still have to be applied by hand.

---

## 4. On the phone

1. Open the app in the browser and log in.
2. Install it:
   - **iPhone/iPad (Safari):** Share → **Adicionar à Tela de Início**. Recommended:
     Safari may erase offline data of sites that are not installed.
   - **Android (Chrome):** menu → **Instalar app**.
3. Before Mass, open the Mass and tap **Baixar para offline**; wait for
   **Disponível offline**. If the Mass is edited later, the badge turns into
   **Desatualizada** → tap **Atualizar offline** while online.
4. In airplane mode, open the app → the Mass → **Tocar**.

Release checklist (spec §11): install PWA, download a Mass, airplane mode, play every
section, screen stays on, dark mode, rotate.

---

## 5. Custom domain (optional, later)

Cloudflare Access only protects hostnames that live on a Cloudflare zone, so to use a
subdomain of an existing domain (e.g. `cifras.<astrophage-domain>`):

1. Add the domain to Cloudflare (**Add a site**, Free plan) and change the nameservers
   at the registrar to the two Cloudflare gives you. Recreate any existing DNS records
   first (Cloudflare imports most of them; check email/MX records carefully).
2. **Pages → mass-chords → Custom domains → Set up a domain** → `cifras.<domain>`.
3. **Zero Trust → Access → Applications → Cifras da Missa** → add the hostname
   `cifras.<domain>` to the same application. Keep the `pages.dev` hostnames there too,
   so the `pages.dev` address stays protected.
4. Nothing changes in the code or `wrangler.toml` (the same team domain and AUD apply).

Offline downloads are stored per address: after switching, download the Masses again
from the new address.

---

## 6. Free-tier fit

Expected use: a handful of people, a few hundred PDFs (0.1–2 MB), a few hundred API
requests per Mass. Free allowances at the time of writing (check the linked pages):

| Service | Free allowance | Our use |
|---|---|---|
| [Pages](https://developers.cloudflare.com/pages/platform/limits/) | unlimited static requests, 500 builds/month | static assets are free |
| [Functions / Workers](https://developers.cloudflare.com/workers/platform/pricing/) | 100,000 requests/day | hundreds/day |
| [D1](https://developers.cloudflare.com/d1/platform/pricing/) | 5 M rows read/day, 100 k rows written/day, 5 GB | tiny |
| [R2](https://developers.cloudflare.com/r2/pricing/) | 10 GB-month, 1 M writes, 10 M reads/month, free egress | < 1 GB |
| [Access](https://www.cloudflare.com/plans/zero-trust-services/) | up to 50 users | a few |

Versioned PDF URLs are cached immutably in the browser and by the service worker, so
each PDF is read from R2 roughly once per device and version.

---

## 7. Troubleshooting

| Symptom | Cause / fix |
|---|---|
| API returns `500 AUTH_MISCONFIGURED` | `ACCESS_TEAM_DOMAIN` / `ACCESS_AUD` empty in `wrangler.toml` → fill and redeploy |
| API returns `401` right after login | AUD tag copied from another application, or team domain typo |
| API returns `403 FORBIDDEN` | email missing from the `ALLOWED_EMAILS` secret |
| "Sua sessão expirou" banner | Access session ended → tap it to log in again |
| `D1_ERROR: no such table` | run `npm run db:migrate:remote` |
| Offline badge never appears | browser without service worker support, or page not on HTTPS/localhost |
| Old version keeps showing | tap "Nova versão disponível", or close all tabs of the app |
