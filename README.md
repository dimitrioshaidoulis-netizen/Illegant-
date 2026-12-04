# Illegant- repository

| Folder | What |
|---|---|
| [`business-os/`](business-os/README.md) | **BUSINESS OS 1.0 Foundation** — personal business operating system (TypeScript PWA, Greek UI, local-first) |
| `theme/`, `docs/`, `tests/`, `tools/` | ILLEGANT Shopify theme source and its documentation (below) |

# ILLEGANT — Shopify theme source

`theme/` mirrors the Shopify theme of the store `wzghvi-w0.myshopify.com`.

- **Published theme:** ILLEGANT — Monochrome WORK 3 Nov (`190832673148`), published 4 November 2026. Never edited directly.
- **Current working copy (unpublished):** ILLEGANT — Launch pass 16 Nov (unpublished) (`191313772924`). `theme/` on the
  branch `claude/global-business-discovery-43fi2p` matches it file for file (MD5).
- The first commit is an exact snapshot of the theme that was live on 2026-11-03 (text files only; the
  `assets/illegant-real-*.jpg` photos are not mirrored).
- `docs/` holds the audits, issue registers and launch checklists; the latest is `docs/2026-11-16-launch-pass.md`.
- `tools/preview/` renders the theme locally without Shopify; `tests/qa/` holds the browser tests that run against it.
- Rollback point for the 16 November pass: tag `rollback/2026-11-16-before-launch-pass` (commit `c604087`).
