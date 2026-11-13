# Changelog

## Unreleased

- Phase 0 network resilience (2026-11-09, `perf/phase0-resilience`; plan:
  `Docs/01-product/redesign-2026-11/REDESIGN-PLAN.fa.md` in the coordination
  repo). Measured from Iran without a proxy, responses above ~58 KB stalled
  and left the live Home unstyled for ~58 s.
  - Page CSS is inlined into every HTML page (`build.inlineStylesheets`).
  - Home hero keeps only the static SVG constellation: no Three.js/GSAP
    download; the SVG carries intrinsic `width`/`height`.
  - Language gateway keeps the approved portal raster only; the GLB/Three.js
    runtime is no longer loaded. Scene-only e2e checks are skipped pending
    ADR-0012.
  - Picture fallbacks are WebP instead of PNG (portal PNG fallback was 1.6 MB).
  - Inter latin, Newsreader latin and Estedad arabic regenerated as
    axis-limited subsets (36/39/42 KB); full binaries are no longer declared.
  - `npm run check:budget` (CI) fails the build when any response a page can
    request exceeds 45 KB; exemptions are listed in
    `scripts/budget-exemptions.json`.
  - nginx: `immutable` one-year caching for `/_astro/` and `/fonts/`, short
    shared caching for pages.
- Established the greenfield repository governance and planning baseline.
- No runtime frontend has been scaffolded.
