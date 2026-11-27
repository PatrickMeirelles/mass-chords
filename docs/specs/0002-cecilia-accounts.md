# Spec 0002 — "Cecília": brand, landing page, accounts and about page

- Status: **Approved** (2026-11-27, answers in §10)
- Date: 2026-11-27
- Owner: Patrick Meirelles
- Builds on: [0001 — MVP](0001-mvp.md) (everything there stays unless changed here)

## 1. Goal

1. Rename the app to **"Cecília — Cifras da Missa"**, in honor of Saint Cecilia,
   patroness of musicians (feast day: 22 November).
2. A public, beautiful **landing page** inspired by her: what the app does, a fine-line
   drawing of the saint behind the content, gently moving elements.
3. **Real accounts:** sign up and log in with email and password. Each person has their
   own, fully separate library and Masses. This prepares a future community area
   (§9) where people follow each other and see which songs someone plans for a Mass —
   never the PDFs themselves.
4. **"Conheça o Cecília"** page, linked next to "Sair": about the app, who built it,
   and a light, no-pressure Pix button to support it.

UI text stays pt-BR; code and docs English.

## 2. What changes from spec 0001

| Topic | 0001 | 0002 |
|---|---|---|
| Who can enter | Cloudflare Access email allowlist (one-time PIN) | Own accounts: email + password, open sign-up |
| Data | one shared library and set of Masses | every sheet and Mass belongs to one user; nothing is visible to anyone else |
| `/` | Masses list | public landing page (logged out) · redirect to `/missas` (logged in) |
| Hostname protection | Access on the whole host | none at the edge; the API checks the session cookie on every request |
| Custom domain | needed DNS on Cloudflare (for Access) | a plain CNAME at the current registrar is enough |
| Indexing | `noindex` everywhere | landing indexable; app routes and API stay `noindex` |

Cloudflare Access and `server/auth.ts` (JWT) are removed. Copyright rule is unchanged:
PDFs are private to their owner and only served by the authenticated API.

## 3. Brand

- `shared/app.ts`: `APP_NAME = "Cecília — Cifras da Missa"`, `APP_SHORT_NAME = "Cecília"`.
  Page title, PWA manifest, nav brand, README.
- Palette unchanged (warm brown/beige, already approved). Icon: keep the note, add a
  small halo arc above it (same SVG style); regenerate PNGs.
- Display typeface for the landing and brand only: a free serif with character, self-hosted
  (*Playfair Display*, OFL — Cormorant Garamond was tried first and dropped: its "í" accent touches the "l"), subset to Latin, `font-display: swap`. The rest of
  the app keeps the system font stack.

## 4. Landing page (`/`, public)

Mobile-first, responsive; fast (no heavy libraries: CSS animations + a little
IntersectionObserver). Respects `prefers-reduced-motion` (all motion off) and dark mode.

**Background art:** an original fine-line SVG of Saint Cecilia (drawn for this project,
not traced from any artwork): her profile with a halo, a crown of roses and lilies, hands on a
small portative organ, organ pipes rising behind. Thin strokes in the accent color at low
opacity behind the content. On load the strokes "draw themselves" (stroke-dashoffset,
~3 s, once); then a very slow parallax on scroll. Stored as `public/landing/cecilia.svg`
so a commissioned illustration can replace it later without code changes.

**Moving elements:** a few musical notes and small rose petals floating up slowly
(CSS keyframes, randomized delays, pointer-events none, max ~12 elements); section
content fades/slides in when scrolled into view.

**Content (pt-BR, final copy reviewed by the owner):**
1. Hero — "Cecília" (display serif), subtitle "Suas cifras da Missa, organizadas, no
   bolso e sem depender de sinal." Buttons **Criar conta** / **Entrar**.
2. "Como o Cecília ajuda" — four cards: Biblioteca de cifras (PDFs, busca, tags) ·
   Missa parte por parte (Entrada → Final, tom e notas) · Modo Missa (tela cheia, passar
   com um toque, tela não apaga, modo escuro) · Funciona offline (baixe antes, toque sem
   internet).
3. "Quem foi Santa Cecília" — short paragraph: Roman martyr of the 3rd century,
   patroness of music and musicians; tradition says that during her wedding, "enquanto
   os instrumentos tocavam, ela cantava a Deus em seu coração". Feast day 22 November.
4. "Suas cifras são só suas" — PDFs stay private (copyright), nothing is shared.
5. Final call to action + footer (link to "Conheça o Cecília", year).

## 5. Accounts

### 5.1 Data model — migration `0002_accounts.sql`

```sql
CREATE TABLE users (
  id            TEXT PRIMARY KEY,
  email         TEXT NOT NULL UNIQUE,   -- lowercased, trimmed
  display_name  TEXT NOT NULL,          -- 1–60 chars, shown in the future community
  password_hash TEXT NOT NULL,          -- "pbkdf2-sha256$<iterations>$<salt b64>$<hash b64>"
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL
);

CREATE TABLE sessions (
  id_hash      TEXT PRIMARY KEY,        -- SHA-256 of the cookie token (token never stored)
  user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at   TEXT NOT NULL,
  expires_at   TEXT NOT NULL,
  last_seen_at TEXT NOT NULL,
  user_agent   TEXT
);
CREATE INDEX idx_sessions_user ON sessions(user_id);

CREATE TABLE auth_attempts (            -- rate limiting (§5.4)
  key        TEXT NOT NULL,             -- "email:<email>" or "ip:<ip>"
  at         TEXT NOT NULL
);
CREATE INDEX idx_auth_attempts_key_at ON auth_attempts(key, at);
```

`sheets` and `masses` get `owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE`
(SQLite table rebuild inside the migration: create new table, copy, drop, rename,
recreate indexes). Existing rows are assigned to a placeholder user `legacy`
(not loggable: impossible password hash); the README documents a one-line
`wrangler d1 execute` to hand them to a real account (used once for the owner's local
data; production has no data yet). Indexes: `(owner_id, title)` on sheets,
`(owner_id, date)` on masses.

New R2 keys: `users/<userId>/sheets/<sheetId>/<fileVersion>.pdf` (old keys keep working
because the key is stored per row).

### 5.2 Passwords

- Rules: 8–128 chars; no other composition rules; reject the 1,000 most common
  passwords (small list bundled in `shared/`).
- Hash: PBKDF2-HMAC-SHA-256 via WebCrypto, 100,000 iterations (the Workers maximum),
  16-byte random salt, 32-byte output; parameters stored in the hash string so they can be
  raised later (rehash on next login). Constant-time comparison.
- Login with an unknown email still runs one PBKDF2 with a dummy hash (no user
  enumeration by timing); errors are always "Email ou senha incorretos."

### 5.3 Sessions

- 32 random bytes, base64url, in cookie `__Host-cecilia_session`: `HttpOnly; Secure;
  SameSite=Lax; Path=/`, Max-Age 60 days. D1 stores only its SHA-256.
- Sliding expiry: when a request arrives and `last_seen_at` is older than 1 day, extend
  `expires_at` to now + 60 days (so a regular user is never logged out mid-Mass).
- Logout deletes the session row and clears the cookie. "Sair de todos os aparelhos"
  in Ajustes deletes all of the user's sessions.
- Local dev (http://localhost): cookie `cecilia_session` without `Secure`/`__Host-`
  when `AUTH_MODE=dev` (which no longer bypasses auth — it only relaxes the cookie).

### 5.4 Abuse protection (free tier)

- CSRF: `SameSite=Lax` + every non-GET `/api` request must carry an `Origin` equal to
  the request host (else 403).
- Rate limit, stored in `auth_attempts` (rows older than 1 h purged opportunistically):
  login — 10 failures per email and 30 per IP per 15 min → `429 RATE_LIMITED`
  ("Muitas tentativas. Tente de novo em alguns minutos."); sign-up — 5 per IP per hour.
- **Cloudflare Turnstile** (free, invisible/managed) on the sign-up form, verified
  server-side with a secret (`TURNSTILE_SECRET`). Skipped in dev.
- Per-user quota so one account cannot exhaust the free R2 tier: **500 MB and 1,000
  PDFs** per user (`413 QUOTA_EXCEEDED`, "Seu espaço de cifras está cheio."). Ajustes
  shows usage.

### 5.5 API

| Method & path | Auth | Notes |
|---|---|---|
| `POST /api/auth/signup` | — | `{ displayName, email, password, turnstileToken }` → 201, sets cookie. Duplicate email → 409 `EMAIL_TAKEN` |
| `POST /api/auth/login` | — | `{ email, password }` → 200, sets cookie; 401 `INVALID_CREDENTIALS`; 429 |
| `POST /api/auth/logout` | session | deletes session, clears cookie |
| `POST /api/auth/logout-all` | session | deletes all sessions of the user |
| `GET /api/me` | session | `{ id, email, displayName, usage: { bytes, sheets } }` |
| `PATCH /api/me` | session | change `displayName` |
| `POST /api/me/password` | session | `{ currentPassword, newPassword }`; other sessions are revoked |
| `POST /api/auth/forgot` | — | `{ email }` → always 200; emails a reset link if the account exists (§5.7) |
| `POST /api/auth/reset` | — | `{ token, password }` → 200, sets cookie; 400 `RESET_TOKEN_INVALID` |
| everything from 0001 | session | scoped to `owner_id` |

**Isolation rule:** every query filters by `owner_id = <session user>`. Someone else's
sheet or Mass answers **404** (never 403, so ids cannot be probed). A Mass `PUT`
referencing another user's sheet → `422 UNKNOWN_SHEET` (existing code). Integration
tests cover each route with two users.

### 5.6 Screens

- `/entrar` — email, password (show/hide), "Entrar", link "Criar conta". Same
  Cecília art at low opacity, no animation clutter.
- `/cadastro` — nome, email, senha (with strength hint), Turnstile, "Criar conta",
  link "Já tenho conta". After sign-up → `/missas` with an empty-state guide
  ("Comece enviando suas cifras na Biblioteca").
- Route guard: app routes need a session; without one → `/entrar?volta=<path>`.
- Offline: the last signed-in user is remembered locally (id + name only), so an
  installed app opened without signal goes straight to the downloaded Masses instead of
  the login screen. A `401` while online → login screen.
- Logout and account switch clear the offline caches (`mass-data-v1`,
  `sheet-files-v1`) and the TanStack Query cache, so the next person on the same device
  sees nothing of the previous one.
- PWA `start_url` becomes `/missas`.

### 5.7 Password reset (by email, §10.1)

- **Esqueci minha senha** on `/entrar` → `/esqueci-senha`: email field →
  `POST /api/auth/forgot { email }`. The answer is always the same `200` ("Se existir uma
  conta com esse email, enviamos um link…"), so it never reveals who has an account; the
  email is sent in the background (`waitUntil`) so the timing does not reveal it either.
  Limits: 3 per email and 10 per IP per hour.
- If the account exists: a random 32-byte token; only its SHA-256 is stored in
  `password_resets` (migration 0003). Valid for **1 hour**, single use; a new request
  replaces older tokens of that user.
- The email goes through the **Resend** REST API (`RESEND_API_KEY` and
  `RESEND_FROM` Pages secrets, the latter such as `Cecília <nao-responda@musicascecilia.com.br>`), in pt-BR, plain
  HTML + text, with the link `<app origin>/redefinir-senha#<token>`. The token is in the
  fragment, so it never reaches server logs or a `Referer`.
- `/redefinir-senha`: new password (same rules as sign-up, strength meter) →
  `POST /api/auth/reset { token, password }` → new hash, **all sessions and reset tokens
  of the user are deleted**, and this device is logged in (→ `/missas`). Invalid, expired
  or used token → `400 RESET_TOKEN_INVALID` with a link to ask for a new one.
- Without `RESEND_API_KEY`: in `AUTH_MODE=dev` the link is printed to the dev server
  console; in production `forgot` answers `500 AUTH_MISCONFIGURED` (checked before
  looking up the email).
- No email confirmation at sign-up (§10.1).

## 6. "Conheça o Cecília" (`/sobre`)

Linked from Ajustes in the account group, right above **Sair** (and from the landing footer).

- What it is (2–3 lines) and the privacy promise (your PDFs are only yours).
- "Por que Cecília" — one line about the saint, link to the landing section.
- **Quem fez:** "Feito por Patrick Meirelles", a short sentence written by the owner,
  and links (icons + labels) to the owner's profiles.
- **Apoie, se quiser** — light tone, small card, no nagging, never shown elsewhere:
  "O Cecília é gratuito e vai continuar sendo. Se ele te ajuda e você quiser contribuir
  com os custos e o tempo, qualquer valor é bem-vindo — e se não puder, tudo bem: reze
  por nós. 🙏" Button **Copiar chave Pix** (clipboard + toast "Chave Pix copiada"), the key
  shown in plain text, and a static Pix QR code (BR Code "copia e cola" payload without
  amount, built by a pure, tested function with CRC16).
- App version (from the build) and a link to the landing.

Owner data lives in `shared/about.ts` (name, sentence, links, Pix key, Pix receiver name/city).

## 7. Free-tier fit

Same services minus Access, plus Turnstile (free). Open sign-up raises the ceiling only
on R2 storage (10 GB): quotas in §5.4 keep it safe for ~20 heavy users or hundreds of
typical ones (a typical library is 50–200 MB).

**Risk — CPU per request:** the Workers free plan allows 10 ms of CPU per request and
PBKDF2 with 100k iterations may take longer than that (it only runs on sign-up, login and
password change). M2 starts by measuring it on a real deployment (preview). If it is over
the limit: lower the iterations to what fits (stored per hash, so it can be raised later)
and rely more on the rate limits; the decision is reported to the owner before going on.

**Budget (owner decision, 2026-11-27):** spending up to ~R$ 50/month on hosting is
acceptable. If the free CPU limit is a problem, the first fallback is the **Workers Paid
plan (US$ 5/month)**, which raises the CPU limit far beyond PBKDF2's needs with zero
architecture change. Moving to AWS was evaluated and rejected: it means rewriting the
infrastructure (Lambda/API Gateway, S3, a database) and a managed database alone
(RDS) costs more than the whole budget; DynamoDB would mean rewriting every query.

## 8. Tests

- Unit: password hashing/verification and parameter parsing, password rules, Pix BR Code
  payload + CRC16 (checked against a known valid example), landing reduced-motion logic,
  route guard redirects.
- Integration (workerd, real D1/R2): sign-up/login/logout/logout-all, duplicate email,
  wrong password, rate limits, Origin check, session sliding expiry and expiry, Turnstile
  failure (mocked fetch), quota, **two-user isolation on every sheet/Mass route**,
  migration 0002 from a database with 0001 data (rows end up owned by `legacy`).
- RTL: login and sign-up forms (validation, error messages), "Copiar chave Pix".

## 9. Out of scope (future spec 0003 — community)

Follow people, profile pages, publishing a Mass setlist (titles, sections, key —
**never** PDFs) to followers. 0002 only prepares for it: `users.display_name`, ownership
on every row, ids that never leak across users.

## 10. Resolved questions (owner, 2026-11-27)

1. **Password reset** — yes, by email through **Resend** (free tier) from the app domain
   `musicascecilia.com.br` (registered 2026-11-27); built in milestone 4. No email confirmation on sign-up for now.
2. **About page content** — placeholder (fake) name sentence, links and Pix key for now,
   in `shared/about.ts`; the owner replaces them later.
3. **Indexing** — the landing (`/`) is indexable; app routes and API are not.
4. **Owner data** — the owner's whole `~/Documents/cifras` folder is imported into the
   owner's local account (after milestone 3), plus the Advent Mass.
5. **Quota** — 500 MB / 1,000 PDFs per user approved.

## 11. Milestones

Each ends with green tests and build, then a stop for review and commit.

1. **Brand & landing** — rename, icon, display font, fine-line Cecília SVG, animations,
   landing at `/` (buttons point to `/entrar` and `/cadastro`), app list moves to `/missas`.
   Implementation notes: `/entrar` and `/cadastro` show a temporary placeholder ("Abrir o
   app") until milestone 3, since Access still guards the host; Playfair Display
   (latin + latin-ext variable woff2 + latin italic, OFL) is self-hosted in `src/assets/fonts/` and
   precached; the SVG keeps its draw-in animation and reduced-motion rule inside the
   file, so it animates as a plain `<img>`; `robots.txt`, `_headers` and a per-route
   robots meta leave only `/` indexable.
2. **Accounts backend** — migration 0002, password hashing, sessions, auth routes,
   Origin check, rate limit, Turnstile verification, quotas, ownership on every query,
   two-user isolation tests. Access/JWT code removed.
   Implementation notes: `owner_id` is added with `ALTER TABLE … DEFAULT 'legacy'`
   (SQLite cannot add a REFERENCES column with a default, and a table rebuild would
   cascade-delete Mass sections); ownership is enforced by triggers instead: owner must
   exist, deleting a user deletes their data, a Mass item must use a sheet of the same
   owner. The common-password list is a short curated one (incl. Brazilian favourites),
   not 1,000 entries. PBKDF2 at 100k iterations measured ~9 ms in Node on the owner's
   machine (workerd's clock does not advance during pure CPU work, so it cannot be timed
   in tests): borderline for the free plan, hence `PBKDF2_ITERATIONS` is a documented
   knob and Workers Paid the fallback. Confirmed on production (2026-11-27, free plan):
   35/35 logins at 100k iterations succeeded, so no paid plan is needed for now.
3. **Login & sign-up UI** — `/entrar`, `/cadastro`, route guard, logout (+ all devices),
   change name/password in Ajustes, offline remembered user, cache wipe on logout,
   README rewrite (no Access; Turnstile + optional Resend setup; custom domain via CNAME).
   Implementation notes: the Turnstile site key comes from `VITE_TURNSTILE_SITE_KEY`
   (`.env.production`); without it (local dev) no widget is shown and the dev server
   skips the check. `?volta=` only accepts in-app paths (no open redirect). A 401 with
   a code other than `UNAUTHENTICATED` (wrong password) is a normal error, not an
   expired session. `npm run db:claim-legacy -- <email>` moves pre-0002 data to an
   account. Resend setup is documented with milestone 4.
   Follow-up (owner feedback): the landing, `/entrar` and `/cadastro` ask the server
   (`GET /api/me`, i.e. the HttpOnly cookie) whether a session exists and skip ahead if
   so; the localStorage "remembered user" is only an offline hint, never the source of
   truth. Sign-up, password reset and "Trocar senha" have a **Confirme a senha** field
   (client-side check, the API takes one password).
4. **Conheça o Cecília** — `/sobre`, Pix copy + QR, links; password reset by email
   (§5.7, approved in §10.1), README section for Resend.
   Implementation notes: owner data in `shared/about.ts` is placeholder (§10.2); the Pix
   payload builder reproduces the Banco Central manual example (CRC `1D3D`); besides
   **Copiar chave Pix** there is a secondary **Copiar Pix copia e cola**, since a QR
   cannot be scanned by the same phone that shows it; the QR comes from
   `qrcode-generator` (MIT, no dependencies). `/sobre` is public but not indexed, with
   the back link pointing to Ajustes when signed in. `RESEND_FROM` is a secret too, so no
   email address lives in git. Version shown is `package.json` (now 0.2.0).
