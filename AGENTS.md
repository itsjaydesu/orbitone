# AGENTS.md

Repo facts only; global rules live in `~/.claude/AGENTS.md`.

## Stack & Commands

Next.js 16 (App Router), React 19, Three.js (`@react-three/fiber`), Tone.js, Vitest, `@antfu/eslint-config`. Requires Node 24 (`24.18.0`) and pnpm (`11.1.1`). Install with `pnpm install --frozen-lockfile --ignore-scripts` (skips the Lightpanda browser installer).

- `pnpm test` — Vitest unit suite
- `pnpm lint` — ESLint (`@antfu/eslint-config`; full baseline has known debt tracked in DIG-3939 — touched-file lint and `pnpm exec tsc --noEmit` must pass)
- `pnpm build` — Next.js production build
- `pnpm perf:baseline` — playback benchmark harness (`docs/performance.md`)

## PM2 Services (`ecosystem.config.js`)

- `orbitone` — local dev server (`next dev` via Portless).
- `orbitone-perf-3937` — production perf harness (`perf/service.mjs`, builds and serves `next start` via Portless).

## Safety & Perf Rules

- **Local-only video export:** keep `NEXT_PUBLIC_ENABLE_VIDEO_EXPORT` and `ENABLE_VIDEO_EXPORT` set to `false` in production and in the perf harness (`ecosystem.config.js`).
- **Clean tree for perf:** `orbitone-perf-3937` and `pnpm perf:baseline` validate `perf/build-inputs.mjs` and reject dirty/untracked build inputs with `UNCOMMITTED_BUILD_INPUTS`. Commit changes before measuring; see `docs/performance.md`.
