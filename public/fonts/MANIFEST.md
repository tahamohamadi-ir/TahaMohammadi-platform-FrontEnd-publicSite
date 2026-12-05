# Self-hosted font manifest

Pinned WOFF2 binaries for PUBLIC-050. License: SIL OFL 1.1 (`OFL.txt` beside each family).

| Family              | File                                   | Upstream                                                                                                                     | SHA-256                                                            |
| ------------------- | -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Inter Variable      | `inter/InterVariable.woff2`            | [rsms/inter](https://github.com/rsms/inter) `docs/font-files/InterVariable.woff2`                                            | `693b77d4f32ee9b8bfc995589b5fad5e99adf2832738661f5402f9978429a8e3` |
| Newsreader Variable | `newsreader/Newsreader-Variable.woff2` | [productiontype/Newsreader](https://github.com/productiontype/Newsreader) `fonts/variable/woff2/Newsreader[opsz,wght].woff2` | `1faa3380ac0e87e057b180e03fd94bd708a612afb67d2590677be4508909fae9` |
| Vazirmatn Variable  | `vazirmatn/Vazirmatn-Variable.woff2`   | [rastikerdar/vazirmatn](https://github.com/rastikerdar/vazirmatn) `fonts/webfonts/Vazirmatn[wght].woff2`                     | `4e3fa217d38fdafc1fea4414ceb58ca5e662cf0ab5fa735a8c8c20e8b42cad92` |
| Estedad Variable    | `estedad/Estedad-Variable.woff2`       | [aminabedi68/Estedad](https://github.com/aminabedi68/Estedad) `fonts/webfonts/Estedad[wght].woff2`                           | `18a2278ad5c9c2f60e034270ea2d5856d04c4e984e47c65483aa63b41e3c5a1e` |

Locale pairing (see `Docs/04-design/FONT-ACQUISITION-PLAN.md`):

- **en:** Newsreader Variable (display) + Inter Variable (body)
- **fa:** Estedad Variable (display) + Vazirmatn Variable (body)

## PS-10 subsets (pyftsubset, fonttools 4.64.0, `--flavor=woff2 --layout-features='*'`)

Latin: `U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+2074,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD`.
Arabic: `U+0600-06FF,U+0750-077F,U+08A0-08FF,U+200C-200D,U+FB50-FDFF,U+FE70-FEFF`.
Variation axes preserved (`wght` everywhere; `opsz` on Inter/Newsreader). Full binaries stay as unicode-range-less fallback faces.
Coverage proofs: `tests/fixtures/fonts/subset-coverage.json` (per-file cmap probes, enforced by `src/public-050.font-subsets.test.ts`).
Preloads: EN latin pair (231 KB vs 554 KB full); FA arabic pair (100 KB vs 234 KB full). U+200E/U+200F are absent from the upstream Inter binary too (default-ignorable controls: no tofu).

| Family (script)      | File                                         | Size (full)        | SHA-256                                                            |
| -------------------- | -------------------------------------------- | ------------------ | ------------------------------------------------------------------ |
| Inter Variable latin | `inter/InterVariable-latin.woff2`            | 35.4 KB (344.0 KB) | `06a28c89ecac6312b7524d1b1781eaf9df58fa509631b8a5ed3a6849268594bf` |
| Newsreader latin     | `newsreader/Newsreader-Variable-latin.woff2` | 38.9 KB (209.8 KB) | `598c8dab32149372e252be6f0696b4b4c8b12d8521136943a09020ccc2410f63` |
| Vazirmatn latin      | `vazirmatn/Vazirmatn-Variable-latin.woff2`   | 43.4 KB (108.5 KB) | `779d9ba754ac7f46dcc25c337ec97d53ed13c7de995cc27d548fab477f7ec2a7` |
| Vazirmatn arabic     | `vazirmatn/Vazirmatn-Variable-arabic.woff2`  | 43.3 KB (108.5 KB) | `c0601f44e37bcc1a78f59488edde078c78ea0f2313b504cf38ba07ff6546eb09` |
| Estedad latin        | `estedad/Estedad-Variable-latin.woff2`       | 39.0 KB (125.3 KB) | `529c91a2d078b35f40ee47141a6fac5549fdf5760196f85d23328dcdb82383c6` |
| Estedad arabic       | `estedad/Estedad-Variable-arabic.woff2`      | 42.1 KB (125.3 KB) | `4282596ec6f37cd19f94136b18c3f78a524ff13f41d040da71973dd749f97efd` |

## Phase 0 resilience instances (2026-11-09)

Measured from Iran without a proxy, responses above ~58 KB stalled and never completed, so every declared face must be <= 45 KB.
`scripts/subset-fonts-core.py` (fonttools 4.64.0, deterministic: upstream `head.modified` kept) subsets the full upstream binary with the same unicode ranges, then instances the variation axes. Re-running it with the arguments below reproduces the SHA-256 values above:

- Inter latin: `wght` 400-700, `opsz` pinned at 14; layout features limited to `calt,ccmp,clig,curs,dist,kern,liga,locl,mark,mkmk,rlig,rclt,case,tnum,lnum,frac,sups,numr,dnom`.
- Newsreader latin: `wght` 400-700, `opsz` pinned at 24; same feature list.
- Estedad arabic: `wght` 400-800; all layout features.

The full binaries stay in the repository but are no longer declared in `src/styles/fonts.css`; characters outside a subset use the system fallback stack.
