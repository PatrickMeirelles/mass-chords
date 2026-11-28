# Cecília — Cifras da Missa

[![CI](https://github.com/PatrickMeirelles/mass-chords/actions/workflows/ci.yml/badge.svg)](https://github.com/PatrickMeirelles/mass-chords/actions/workflows/ci.yml)

**Live: [musicascecilia.com.br](https://musicascecilia.com.br)**

A mobile-first PWA that replaces the binder of PDF chord sheets musicians carry to
Mass. Each person keeps a private library of PDFs, builds each Mass section by section
(Entrada, Glória, Salmo… Final), plays it full screen with one tap per song, and
downloads it for the moment the church has no signal. Named after Saint Cecilia,
patron of musicians.

<p align="center">
  <img src="docs/screenshots/landing.png" alt="Landing page" width="100%">
</p>

<p align="center">
  <img src="docs/screenshots/masses.png" alt="Masses list" width="19%">
  <img src="docs/screenshots/mass-editor.png" alt="Mass editor" width="19%">
  <img src="docs/screenshots/library.png" alt="PDF library" width="19%">
  <img src="docs/screenshots/play.png" alt="Modo Missa" width="19%">
  <img src="docs/screenshots/play-dark.png" alt="Modo Missa, dark" width="19%">
</p>

<sub>Screenshots use invented songs and a demo account.</sub>

## Features

- **Library** — upload PDFs, search by title or tag, rename and re-tag; quota per account.
- **Masses** — the eleven sections of the Mass in order, with key and notes per song;
  reorder, hide sections, duplicate last Sunday's Mass. Edits autosave with optimistic
  concurrency (a second phone editing the same Mass gets a conflict, not a silent overwrite).
- **Modo Missa** — full-screen reader built on pdf.js: big "Próxima" button, section
  index, dark mode, screen kept awake.
- **Offline** — "Baixar para offline" stores a Mass and its PDFs through the service
  worker; the app opens and plays in airplane mode, and flags downloads that are out of date.
- **Accounts** — sign-up, login, password change and email reset, "sign out of all devices".
- **Installable** — PWA on iOS and Android; updates never swap in mid-Mass without a tap.

## How it works

```mermaid
flowchart LR
  subgraph Phone
    UI[React SPA] --- SW[Service worker<br/>offline Masses + PDFs]
  end
  UI -- "/api/* (session cookie)" --> F[Pages Functions<br/>Hono]
  F --> D1[(D1 · SQLite<br/>users, sessions, Masses)]
  F --> R2[(R2 · private<br/>PDF bytes)]
  F --> T[Turnstile]
  F --> E[Resend]
```

Everything runs on Cloudflare's free tier: static assets on Pages, the API as Pages
Functions (Hono), data in D1, PDFs in a private R2 bucket.

**Security and privacy, by design**

- Chord sheets are copyrighted: the bucket is never public. PDF bytes are served only
  by the authenticated API, only to their owner; every query is scoped by `owner_id`
  (and an isolation test suite proves one account cannot reach another's data).
- Own auth instead of a vendor: PBKDF2-SHA256 password hashes, random session tokens
  stored only as SHA-256 hashes, `__Host-` HttpOnly SameSite cookies with sliding expiry.
- CSRF protection by Origin check; rate limits on login, sign-up and reset (in D1);
  Turnstile on sign-up, failing closed when misconfigured.
- Password reset: single-use, one-hour tokens (hash stored, token in the URL fragment),
  sent in the background so response timing never reveals whether an account exists.
- The server is the source of truth for the session; the client only keeps an offline
  hint so the app still opens at church without signal.

**Engineering**

- TypeScript end to end; zod schemas in `shared/` validate requests on the server and
  responses on the client.
- 260+ tests: unit (node/jsdom, React Testing Library) and integration tests that run
  the real API inside workerd with Miniflare D1/R2 (`@cloudflare/vitest-plugin`).
- Append-only SQL migrations, tested for upgrades from earlier schemas.
- Specs first: every feature is described in [`docs/specs/`](docs/specs/) before it is
  built, and shipped in small milestones.

**Stack:** Vite · React 19 · TypeScript · TanStack Query · React Router · zod · Hono ·
Cloudflare Pages Functions, D1, R2, Turnstile · Resend · pdf.js · vite-plugin-pwa /
Workbox · Vitest.

> Built with [Claude Code](https://claude.com/claude-code) as a pair programmer;
> [`CLAUDE.md`](CLAUDE.md) holds the project rules it follows.

---

## 1. Local development

Requirements: Node 22+ and npm. No Cloudflare account is needed locally — wrangler
emulates D1 and R2 on disk (`.wrangler/`).

```sh
npm install
cp .dev.vars.example .dev.vars      # AUTH_MODE=dev → cookie works on http://localhost, no Turnstile
npm run db:migrate:local            # create / upgrade the local D1 schema
```

Two terminals:

```sh
npm run dev:api   # Pages Functions + local D1/R2 on http://localhost:8788
npm run dev       # Vite with hot reload on http://localhost:5173 (proxies /api → 8788)
```

Open http://localhost:5173 and create a local account at **Criar conta** (dev mode does
not skip login). Use `npm run dev -- --host` to open it from a phone on the same Wi-Fi
(http://<your-ip>:5173).

**Data from before accounts:** sheets and Masses created before migration 0002 belong
to a placeholder owner (`legacy`). After creating your account, move them to it:

```sh
npm run db:claim-legacy -- you@example.com            # local database
npm run db:claim-legacy -- you@example.com --remote   # production (only if needed)
```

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
functions/   Pages Functions: api/[[route]].ts → server/app.ts; _middleware.ts (canonical host)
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

Copy the printed `database_id` into `wrangler.toml` and commit it — it is an
identifier, not a secret. (`preview_database_id` stays as the all-zero id: it keeps the
local dev database separate.) Then:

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

### 2.5 Turnstile (bot protection on sign-up)

Sign-up is open to anyone, so it is protected by Cloudflare Turnstile (free).

1. Dashboard → **Turnstile → Add widget**: name `Cecília`, hostnames
   `musicascecilia.com.br` and `mass-chords.pages.dev`, mode **Managed**.
2. Copy the **site key** (public) into `.env.production` (gitignored, used by
   `npm run build`):

   ```sh
   echo "VITE_TURNSTILE_SITE_KEY=<site key>" > .env.production
   ```

3. Store the **secret key** as a Pages secret:

   ```sh
   npx wrangler pages secret put TURNSTILE_SECRET --project-name mass-chords
   ```

Without the secret, sign-up answers `500 AUTH_MISCONFIGURED` (fail closed); login keeps
working. Never set `AUTH_MODE` in production: it only exists in the local `.dev.vars`.

### 2.6 Resend (password-reset emails)

"Esqueci minha senha" emails a one-hour link through [Resend](https://resend.com)
(free: 3,000 emails/month, 100/day).

1. Create a Resend account → **Domains → Add domain** → `musicascecilia.com.br`. Resend shows
   **3 DNS records** (DKIM `TXT`, plus an `MX` and an SPF `TXT` on the `send.` subdomain);
   add them in the Cloudflare zone (§5) with proxy **off** (DNS only) and wait for **Verified**.
2. **API Keys → Create** with permission *Sending access* for that domain.
3. Store both as Pages secrets:

   ```sh
   npx wrangler pages secret put RESEND_API_KEY --project-name mass-chords
   npx wrangler pages secret put RESEND_FROM --project-name mass-chords
   #   value: Cecília <nao-responda@musicascecilia.com.br>
   ```

Without them, "Esqueci minha senha" answers `500 AUTH_MISCONFIGURED` (login and sign-up
keep working). Locally no email is sent: the link is printed in the `npm run dev:api`
terminal.

### 2.7 Deploy

```sh
npm run deploy
```

Open https://mass-chords.pages.dev (or https://musicascecilia.com.br once §5 is done) and check:

- The landing page shows; **Criar conta** works (Turnstile appears) and opens **Missas**.
- Upload a PDF in **Biblioteca**, build a Mass, open **Tocar**.
- `https://mass-chords.pages.dev/api/me` in a private window answers `401` (nothing is
  reachable without a session), and a second account sees none of the first one's data.
- **Entrar → Esqueci minha senha** sends the email, and its link sets a new password.
- Sign-up/login stay fast. If they fail with error 1102 ("Worker exceeded CPU"), the
  password hashing is over the free plan's 10 ms CPU limit: switch the account to the
  **Workers Paid** plan (US$ 5/month), or set a lower `PBKDF2_ITERATIONS` var
  (spec 0002 §7).

---

## 3. Everyday deploys

```sh
npm run deploy               # production (branch main)
npx wrangler pages deploy --branch test   # a preview at test.mass-chords.pages.dev
```

Previews use the same D1 and R2 as production (there is a single binding in
`wrangler.toml`) — treat them as real data.

Schema changes: add a new file in `migrations/` (`0004_….sql`), test locally with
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

Release checklist (spec 0001 §11): install PWA, download a Mass, airplane mode, play every
section, screen stays on, dark mode, rotate.

---

## 5. Domain: musicascecilia.com.br

An apex domain on Pages needs the domain's DNS on Cloudflare (free plan). Do it once,
before or after the first deploy:

1. Cloudflare dashboard → **Add a domain** → `musicascecilia.com.br` → **Free** plan.
   Cloudflare shows **two nameservers** (`…ns.cloudflare.com`).
2. At the registrar (registro.br, or the reseller where the domain was bought, e.g.
   Hostinger) → the domain → **nameservers / servidores DNS** → paste the two
   Cloudflare nameservers. Propagation takes from minutes to a few hours; Cloudflare
   emails when the zone is **Active**.
3. **Pages → mass-chords → Custom domains → Set up a domain** → `musicascecilia.com.br`,
   and again for `www.musicascecilia.com.br`. Cloudflare creates the DNS records and
   the HTTPS certificates.
4. Nothing to set up for `www` and `mass-chords.pages.dev`: `functions/_middleware.ts`
   answers both with a 301 to `https://musicascecilia.com.br` (same path and query), so
   everyone uses one origin (sessions and offline downloads are stored per address).
   Preview deploys (`<hash>.mass-chords.pages.dev`) are not redirected. `public/_routes.json`
   keeps hashed assets and the service worker out of Functions.
5. Add `musicascecilia.com.br` to the Turnstile widget (§2.5).

The Resend DNS records (§2.6) also go into this Cloudflare zone.

---

## 6. Free-tier fit

Expected use: a few dozen people, each with a few hundred PDFs (0.1–2 MB), a few
hundred API requests per Mass. Each account has a quota of 500 MB / 1,000 PDFs, so R2
stays within the free 10 GB for ~20 heavy or hundreds of typical libraries. Budget
if needed: Workers Paid (US$ 5/month) — see spec 0002 §7. Free allowances at the time of writing (check the linked pages):

| Service | Free allowance | Our use |
|---|---|---|
| [Pages](https://developers.cloudflare.com/pages/platform/limits/) | unlimited static requests, 500 builds/month | static assets are free |
| [Functions / Workers](https://developers.cloudflare.com/workers/platform/pricing/) | 100,000 requests/day | hundreds/day |
| [D1](https://developers.cloudflare.com/d1/platform/pricing/) | 5 M rows read/day, 100 k rows written/day, 5 GB | tiny |
| [R2](https://developers.cloudflare.com/r2/pricing/) | 10 GB-month, 1 M writes, 10 M reads/month, free egress | < 1 GB |
| [Turnstile](https://developers.cloudflare.com/turnstile/) | free | sign-ups only |
| [Resend](https://resend.com/pricing) | 3,000 emails/month, 100/day | password resets only |

Versioned PDF URLs are cached immutably in the browser and by the service worker, so
each PDF is read from R2 roughly once per device and version.

---

## 7. Troubleshooting

| Symptom | Cause / fix |
|---|---|
| Sign-up returns `500 AUTH_MISCONFIGURED` | `TURNSTILE_SECRET` secret missing → §2.5 |
| Sign-up says it could not confirm you are not a robot | site key / secret mismatch, or hostname missing in the Turnstile widget |
| Error 1102 at login or sign-up | CPU limit of the free plan → Workers Paid or lower `PBKDF2_ITERATIONS` (§2.7) |
| "Esqueci minha senha" returns `500 AUTH_MISCONFIGURED` | `RESEND_API_KEY` / `RESEND_FROM` secrets missing → §2.6 |
| Reset email never arrives | domain not verified in Resend, or `RESEND_FROM` uses another domain; check Resend → Logs |
| `429 RATE_LIMITED` at login | 10 wrong passwords for that email in 15 min (or 30 per IP) → wait |
| `403` on every save | request without the app's own `Origin` (proxy or custom domain misconfigured) |
| Asked to log in again | session ended (60 days without use, "Sair de todos os aparelhos" or password change) |
| `D1_ERROR: no such table` | run `npm run db:migrate:remote` |
| Offline badge never appears | browser without service worker support, or page not on HTTPS/localhost |
| Old version keeps showing | tap "Nova versão disponível", or close all tabs of the app |

---

## License

Code under the [MIT License](LICENSE). The chord sheets people upload belong to their
authors and are never part of this repository.
