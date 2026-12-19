# offlinevibes.com

Static site for Offline events in Bucharest.

| Folder | Purpose |
|---|---|
| `site/` | Public static site. Deployed to GitHub Pages by `.github/workflows/pages.yml` on push to `main`. |
| `supabase/` | Database migrations and Edge Functions (Stripe webhooks, server-side logic). |
| `admin/` | Admin tooling. Not deployed. |
| `docs/` | Project documentation. |

Hosting: GitHub Pages, source = **GitHub Actions** (Settings → Pages). Custom domain: offlinevibes.com.

Secrets (Supabase service_role key, Stripe secret key, webhook signing secret) live in Supabase secrets, never in this repo. The Supabase anon key is public and may be used in `site/`.
