# Setting up RemDesk on Cloudflare + Supabase

Order matters. Budget about half a day, including testing. Free tiers are enough to start (check current limits and prices on both sites).

## 0. What you need
A Supabase account, a Cloudflare account, your Google OAuth client (the one used for Drive), the project code, and the email `rem.deskph@gmail.com` (the admin).

## 1. Supabase project
1. Create a project. Choose a strong database password and store it in a password manager.
2. **SQL editor:** paste and run `supabase/schema.sql`, then run `supabase/verify-lockdown.sql`. Every "expect ERROR" line must fail; the two final queries must return nothing wrong. If not, stop.
3. **Settings > API > Exposed schemas:** add `app` (the API needs it; the public roles still cannot use it, which step 2 proved).
4. Copy three values: Project URL, `anon` public key, and the service key (**secret**; legacy name `service_role`, new name "secret key"). The service key never goes in the website or the repository.

## 2. Supabase Auth settings (Authentication)
- **Providers > Email:** enable. **Confirm email: OFF**, so students can use RemDesk the moment they create an account (students are not asked to verify their email). Trade-off: nothing proves an address belongs to the person who typed it, so anyone could sign up with any address, and a mistyped address cannot be recovered except by support. Student accounts hold no money and the notebook is in the student's own storage, but keep the admin protections in section 3.
- **Minimum password length:** 10 or more. Turn on **leaked password protection** if your plan offers it.
- **Multi-factor (TOTP): enabled.**
- **Sessions:** set a time-box / inactivity timeout you are comfortable with (for example 30 days max).
- **URL Configuration:** Site URL = your site. **Redirect URLs allow-list: only your site's address.** Nothing with wildcards for other domains.
- **Providers > Google:** add your Google client ID and secret. In Google Cloud, add Supabase's callback URL (shown on that page) to the client's authorized redirect URIs.
- **Rate limits:** keep the defaults or tighten them. **CAPTCHA (Cloudflare Turnstile):** recommended before launch; the sign-in form does not send a CAPTCHA token yet (see SECURITY.md).
- Disable any provider you do not use.

## 3. Create the admin account FIRST
**Important now that email confirmation is off:** anyone could register your admin email address if you have not done it yourself, and the server would treat that account as the admin. Create the admin account before you announce the site, use **Forgot password** once, enrol two-step verification, and set `ADMIN_REQUIRE_MFA=true` (step 4) so the admin account is useless without your authenticator app.

Before anyone else knows the site exists: sign up as `rem.deskph@gmail.com`, confirm the email, then use **Forgot password** once (this replaces any password an attacker might have set before you), sign in, accept the terms, open **Admin > Your account security** and set up two-step verification with an authenticator app. Save your recovery method.

## 4. Cloudflare (Workers, built from GitHub)
1. Follow **`docs/RELEASING.md` > Deploying without Wrangler** to connect the repository. **Build command:** `node scripts/build-pages.mjs`; **Deploy command:** `npx wrangler deploy` (the default; it runs on Cloudflare, not on your computer). Set the build variable `SUPABASE_URL` (the build writes the strict security headers for it).
2. **Settings > Variables and Secrets** (production), add as **encrypted secrets**: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_KEY`, `ADMIN_EMAIL=rem.deskph@gmail.com`, `GOOGLE_CLIENT_ID`. After step 3 is done, add `ADMIN_REQUIRE_MFA=true`.
3. Add your custom domain; set SSL/TLS to **Full (strict)** and turn on **Always Use HTTPS**.
4. **Security > WAF > Rate limiting:** add a rule for `/api/*` (for example 100 requests per minute per IP). This is the broad protection against floods; the app adds its own per-student limits.
5. Add the same site address to the Google client's "Authorized JavaScript origins" (needed for Drive).

## 5. Smoke test on the real services (do not skip)
Sign up with a test student email and confirm it; log in; accept terms; choose storage; Forgot password; sign out (the old session must stop working); admin login (open `/#admin`; the Admin button is hidden until sign-in) with the authenticator code; grant Premium to the test student in **Admin > Students and plans**; publish a community post; report it and remove it as admin; confirm a free student cannot publish. Then in Supabase **Table editor** confirm the `app` tables hold only metadata, not notebook content.

## 6. After launch
- **Upgrades and rollbacks:** follow `docs/RELEASING.md`. After running `schema.sql` on a new project, the Admin card *Overview > Releases and recovery* should show every database update as applied. On an existing project, run `supabase/upgrade-2026-12-release-tracking.sql` once to turn tracking on.
- **Backups:** use Supabase's backups (check what your plan includes) and also download a backup from Admin > Overview > Releases and recovery before every release; test a restore once.
- **Rotate** the service key if it is ever exposed (Supabase > API keys), then update the Cloudflare secret.
- Watch Supabase logs for failed logins and Cloudflare for blocked requests.
