# supabase

Run `supabase init` here to create `config.toml`, `migrations/` and `functions/`.

- `migrations/`: Postgres schema, with RLS enabled on every table.
- `functions/`: Edge Functions, e.g. Stripe Checkout session creation and the Stripe webhook handler.

Set secrets with `supabase secrets set`, never in files committed to git.
