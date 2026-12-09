import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { defineConfig, envField } from 'astro/config'
import tailwindcss from '@tailwindcss/vite'
import sitemap from '@astrojs/sitemap'
import designAtlasIntegration from './src/integrations/design-atlas.mjs'
import pagefindIntegration from './src/integrations/pagefind.mjs'

const projectRoot = path.dirname(fileURLToPath(import.meta.url))
const publicMediaRoot = path.join(projectRoot, 'public', 'media')

function localPromotedMediaPath(urlPath) {
  if (!urlPath?.startsWith('/media/')) return null
  const relative = urlPath.replace(/^\//, '').split('/').join(path.sep)
  const candidate = path.join(projectRoot, 'public', relative)
  if (!candidate.startsWith(publicMediaRoot)) return null
  try {
    return fs.existsSync(candidate) && fs.statSync(candidate).isFile()
      ? urlPath
      : null
  } catch {
    return null
  }
}

/**
 * Learning reader stylesheets (they carry KaTeX) are the only ones served as
 * an external file; every other stylesheet stays inline (see build below).
 */
const isLearningCss = (content) => String(content).includes('.katex')

const site = process.env.PUBLIC_SITE_URL ?? 'http://127.0.0.1:4321'
const designAtlasEnabled = process.env.DESIGN_ATLAS === '1'
const apiProxyTarget =
  process.env.PUBLIC_API_PROXY_TARGET ?? 'http://127.0.0.1:8000'

// https://astro.build/config
export default defineConfig({
  site,
  // Phase 0 resilience: pages carry their own CSS so a stalled or dropped
  // stylesheet request can no longer leave the page unstyled. The learning
  // reader's stylesheet (with KaTeX) is the exception: inlined, it pushed
  // every lesson page over the 45 KB response budget, so it is served as one
  // content-hashed file cached for a year (deploy/nginx-public.conf) and
  // crosses the network once instead of on every lesson.
  //
  // Pages are rendered several at a time: a production build spends most of
  // its time waiting on the CMS, not on the CPU. ASTRO_BUILD_CONCURRENCY=1
  // restores one-at-a-time rendering.
  build: {
    inlineStylesheets: 'auto',
    concurrency: Math.max(1, Number(process.env.ASTRO_BUILD_CONCURRENCY) || 4),
  },
  integrations: [
    pagefindIntegration(),
    sitemap({
      i18n: {
        defaultLocale: 'fa',
        locales: {
          fa: 'fa',
          en: 'en',
        },
      },
      filter: (page) => {
        const pathname = new URL(page).pathname
        return (
          !pathname.startsWith('/pagefind/') &&
          !pathname.startsWith('/_design/') &&
          !pathname.includes('/creative/empty-shell') &&
          !pathname.includes('/atlas/preview')
        )
      },
    }),
    ...(designAtlasEnabled ? [designAtlasIntegration()] : []),
  ],
  i18n: {
    defaultLocale: 'fa',
    locales: ['fa', 'en'],
    routing: {
      prefixDefaultLocale: true,
    },
  },
  env: {
    schema: {
      PUBLIC_API_BASE_URL: envField.string({
        context: 'client',
        access: 'public',
        optional: true,
        default: '',
      }),
      PUBLIC_SITE_URL: envField.string({
        context: 'client',
        access: 'public',
        default: 'http://127.0.0.1:4321',
      }),
    },
  },
  vite: {
    build: {
      assetsInlineLimit: (file, content) =>
        file.endsWith('.css') ? !isLearningCss(content) : undefined,
    },
    define: {
      __TM_DESIGN_ATLAS__: JSON.stringify(designAtlasEnabled),
    },
    plugins: [tailwindcss()],
    server: {
      proxy: {
        '/api': { target: apiProxyTarget, changeOrigin: true },
        '/health': { target: apiProxyTarget, changeOrigin: true },
        '/media': {
          target: apiProxyTarget,
          changeOrigin: true,
          bypass(req) {
            return localPromotedMediaPath(req.url) ?? undefined
          },
        },
      },
    },
  },
})
