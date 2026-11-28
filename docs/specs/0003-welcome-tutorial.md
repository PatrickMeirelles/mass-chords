# Spec 0003 — Welcome tutorial

- Status: **Approved** (2026-11-28, owner request)
- Date: 2026-11-28
- Owner: Patrick Meirelles
- Builds on: [0001](0001-mvp.md), [0002](0002-cecilia-accounts.md)
- Note: the community features listed as "future spec 0003" in 0002 §9 move to a later spec.

## 1. Goal

Someone who has just created an account lands on an empty Masses list and does not know
where to start. Right after sign-up, show a short tutorial that explains how Cecília is used,
in the order a person would actually use it.

## 2. Behavior

- Shown **once, after sign-up** (not after login), over the app shell, wherever the
  person lands (`/missas` or the `?volta=` path).
- The "pending" flag is device-local (`localStorage`, key `cecilia:tutorial-pending`), set
  when sign-up succeeds and cleared when the tutorial is closed in any way (skip, close,
  Esc, backdrop, finish). It is a per-user key, so logout wipes it too. No D1 change.
- Can be opened again any time from **Ajustes → Como usar o Cecília**.
- It uses the existing `Dialog` (bottom sheet on phones, card from 600 px). Steps have
  a dot indicator, **Pular** / **Voltar** and **Próximo**; the last step's button is
  **Começar pela Biblioteca**, which closes it and goes to `/biblioteca`.

## 3. Steps (pt-BR)

1. **Boas-vindas ao Cecília** — what the app is, in 3 moves: save chord sheets, build the
   Mass, play from the phone.
2. **1. Guarde suas cifras** — Biblioteca → "Enviar PDF", one PDF per song, title and tags
   (Entrada, Comunhão, Advento…) to find them later. PDFs are private to the account.
3. **2. Monte a Missa** — Missas → "Nova Missa" (name and date); the Mass comes split
   into its parts (Entrada → Final); "Adicionar cifra" in each part, key (tom) and notes;
   saves by itself; unused parts can be hidden.
4. **3. Baixe antes de sair** — "Baixar para offline" in the Mass editor, so it opens
   without signal at church.
5. **4. Na hora da Missa** — "Tocar": full screen, part by part, buttons or swipe, the
   screen stays on, "Índice" jumps to any part, dark mode for dim churches.

## 4. Tests

- Sign-up marks the tutorial pending; login does not.
- The dialog opens when pending, walks through the steps, "Pular" closes and clears the
  flag, the last button goes to `/biblioteca`; Ajustes can reopen it.
- Logout removes the flag (per-user key).

## 5. Milestone

Single milestone: spec, tutorial component, Ajustes entry, tests.
