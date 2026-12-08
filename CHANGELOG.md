# Changelog

## Unreleased

- Production deploys keep the image build output in the run log, so a failed
  build shows its error.
- Education index: the subject links are now filters. "All" shows every
  course; a subject shows only its courses and hides empty sections. The
  choice is kept in the address (`?subject=math`) so it can be shared.
  The study section heading is now "درس‌ها" / "Courses".
- Education pages: courses on the index are grouped by subject with jump
  links, and cards sit in a grid. A course home opens with a chapter list, and
  long courses are split into parts. The grouping lives in
  `src/lib/learning/course-groups.ts`.
- Python lab switched on: the production build now sets
  `PUBLIC_LAB_ORIGIN=https://lab.tahamohamadi.ir`. To switch it off again,
  remove that build argument and redeploy.
- Lesson Python labs, switched off until a lab hostname exists: a `pylab` fence
  (code and reference output, readable without scripts), the `<lx-pylab>`
  editor, and an isolated Pyodide runner built into `dist/_lab` that nginx
  refuses on the main hostname. Setting `PUBLIC_LAB_ORIGIN` at build time turns
  it on. Checks: `npm run test:lab`.
- Member account pages under `/{locale}/account/` (backend ADR-0012): sign in,
  register, confirm an address, reset a password, and an account page with the
  profile, course progress, password and address changes, a data download and
  account closure. A signed-in member's learning progress syncs to their account
  instead of the anonymous code; readers without an account are unaffected, and
  the lessons stay readable with no JavaScript.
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
