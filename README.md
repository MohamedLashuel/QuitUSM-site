# QuitUSM

The site is built with Eleventy and published on Cloudflare as a Worker. The Worker serves the built site from `_site/` as static assets and runs code only for `/api/*`. A D1 database is used for comments, alongside Cloudflare Access for authorizing.

Tests are managed by Claude Code only for its own purposes, I have not managed them at all.

## Local development

1. Install Node.js (with npm), then run `npm i` in the project directory
2. Copy `.dev.vars.example` to `.dev.vars`
3. Create the local database: `npx wrangler d1 migrations apply quitusm-comments --local`

To preview the site locally, run `npm run preview`. Set `DEV_ADMIN=true` in `.dev.vars` for admin access.

Other commands:

- `npm run build`: build the site into `_site/`
- `npm test`: run the tests (`claude_tests/`)
- `npm run typecheck`: type-check the site scripts and the Worker

## Cloudflare setup

One-time setup for a new Cloudflare account or domain. Run `npx wrangler login` first.

1. **Database:** `npx wrangler d1 create quitusm-comments`, put the printed `database_id` in `wrangler.jsonc`, then `npx wrangler d1 migrations apply quitusm-comments --remote`
2. **Spam protection:** create a Turnstile widget for the site's domain. Put its site key in `site-data.json` (under `turnstile.siteKey`) and its secret in the Worker with `npx wrangler secret put TURNSTILE_SECRET`
3. **Admin login:** in Zero Trust, create a Cloudflare Access application for `<domain>/admin` that only lets you in. Put the team name (`<team>.cloudflareaccess.com`) and the application's AUD tag in `wrangler.jsonc` as `ACCESS_TEAM` and `ACCESS_AUD`. Sign in at `/admin/auth/`
4. **Notifications:** turn on Email Routing for the domain and verify your address as a destination. Notifications go from `notificationSender` to `email`, both in `site-data.json`
5. **Deploy:** `npm run deploy` builds the site and deploys the Worker. Attach the domain to the Worker under its Settings, Domains & Routes

Later deploys need only `npm run deploy`.

## Build the Book

The book in book/ is compiled with R separately from the website. Make sure R is installed with the `bookdown` package installed. Run book/compile_book.sh.
