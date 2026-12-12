# Dairy updates on Vercel

This branch contains the migrated TanStack Start application, not the previous Next.js application. `vercel.json` overrides the former framework detection and Nitro generates Vercel's Build Output API files. Do not configure a static-only output directory: the application requires server rendering and server functions.

## Before merging to the production branch

- Verify the Vercel project's production branch and root directory. This application builds from the repository root.
- Remove any dashboard build/output overrides that conflict with the checked-in configuration.
- Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` for the browser, and matching `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` for the server. Do not assume the old `NEXT_PUBLIC_*` variables configure this migrated application.
- Privileged ordering, tracking, newsletter, and team-management functions also require the corresponding server-only `SUPABASE_SERVICE_ROLE_KEY`. Never put this key in `VITE_*`, source control, or browser code. Lovable Cloud's service key is not available for export; do not assume this branch can run its privileged operations outside Lovable against that backend. External hosting requires a separately provisioned backend and its credentials, or a separately verified integration design.
- The preview's Lovable Cloud schema and confirmed map address were changed separately from GitHub. Uploading source does not copy database records, existing customer accounts, settings, storage objects, or scheduled jobs into another backend.
- Existing catalog/customer exports, the real administrator, production endpoints and scheduled tasks are still outstanding as listed in `roadmap.md`.
- Check authentication redirects for the actual preview and production origins before testing customer sign-in.

## Deployment status

The owner explicitly approved uploading this migrated application to `main` before importing the old store data. A connected Vercel project may automatically start a deployment, depending on its production branch and Git settings. A GitHub upload does not prove that Vercel has deployed successfully. Review the Vercel build result and exercise sign-in, an administrator save, and a real order before treating the deployment as operational.

## What this branch includes

The migrated storefront and dashboard, glass navigation, company-logo reveal, persistent location editing, and the private-media download access fix. Source excludes local environment values, repository metadata, dependency folders, and generated build output. Original documentation, scripts, and bundled brand files are retained for reference; legacy runtime files and the old dependency lockfile are not used by the new application.