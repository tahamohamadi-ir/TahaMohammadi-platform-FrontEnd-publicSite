# content-snapshot

Saved copies of the published public API responses, used when the live API is
slow or unreachable (see `src/lib/api/public-fetch.ts`).

- Refresh from the live API: `PUBLIC_API_BASE_URL=https://tahamohamadi.ir npm run snapshot:refresh`.
- `api__v1__pages__*` files were generated from the backend `seed_pages` starter
  content (Back-End `apps/composition/seeds/pages.json`) because the pages API is
  not deployed yet. They are replaced by real responses on the first refresh after
  the owner publishes pages in the admin.
