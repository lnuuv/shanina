<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Dairy migration
- Keep TanStack file routes as the only route owner; framework compatibility helpers adapt imported links and images without a second router.
- Preserve migrated legacy modules as browser-compatible JavaScript with allowJs, and use TypeScript for new integration components and server functions, so imported behavior remains intact.
- Public catalog reads use publishable server functions; privileged order writes verify the session and retain SQL-side pricing and stock validation.
- Keep dashboard routes below the authenticated layout and retain the source SQL role checks for every read and write, so hidden controls are never the authorization boundary.
- Use the existing store_settings location key for the public map and existing admin settings forms, so location edits persist without a separate dashboard.
- Serialize the server Query cache into the router hydration state to keep public catalog SSR and the first browser render identical.
- Keep private media reads restricted to authenticated owners or SQL-verified administrators, so private uploads cannot be downloaded by unrelated callers.
- Target Vercel through Nitro for external builds while preserving Lovable's sandbox target, so the same TanStack routes run on both hosts.
- Export source changes through a review branch before changing an existing production deployment when its data and credentials have not been verified, so the running store remains available.
