# Mass Chords — agent guide

Private, mobile-first PWA that replaces a binder of PDF chord sheets used at Mass.
The source of truth for scope and design is `docs/specs/`. Read the latest approved
spec before changing code; do not implement anything not covered by an approved spec.

## Stack
Vite + React + TypeScript · Cloudflare Pages Functions (Hono) · D1 · R2 ·
Cloudflare Access (+ JWT validation in Functions) · pdf.js · Vitest +
@cloudflare/vitest-pool-workers · wrangler.

## Conventions
- UI text in Brazilian Portuguese; code, comments, file names, commits and docs in English.
- PDFs are copyrighted: never expose R2 publicly; bytes only through the authenticated API.
- Everything should fit the Cloudflare free tiers; the Workers Paid plan (US$ 5/month)
  is acceptable if needed (owner budget: ~R$ 50/month, spec 0002 §7).
- D1 schema changes only through new files in `migrations/` (never edit an applied one).
- Shared types and zod schemas live in `shared/` and are used by client and server.

## Workflow
- Work in small milestones as listed in the spec.
- Every milestone ships meaningful automated tests (API routes, D1 queries, setlist
  ordering logic, offline cache logic).
- When a milestone passes tests and build, stop and summarize the changes so the
  owner can validate and commit before the next milestone.
