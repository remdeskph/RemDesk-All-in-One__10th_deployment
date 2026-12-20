# Releasing an upgrade to RemDesk (Cloudflare from GitHub, no Wrangler on your computer)

## Why an upgrade cannot erase student data
| What | Where it lives | Does a deploy touch it? |
|---|---|---|
| Student **notes, pages, attachments** | The student's own **Google Drive** or **device** | **No.** RemDesk's servers never hold them. |
| Accounts, profiles, community posts, reports, announcements, support requests, logs | **Supabase** database | **No.** A deploy replaces only the website files and the API code. The database is a separate service. |
| The website and API code | GitHub, built and hosted by Cloudflare Pages | Yes, this is the only thing that changes. |

Data can only be lost through the **database update scripts** (`supabase/upgrade-*.sql`) or a human mistake in the Supabase dashboard. So:
1. Upgrade scripts **only add** (new tables, new columns with defaults, new indexes). `node tests/remdesk-release.js` fails if a script drops, truncates, deletes, renames or rewrites existing data. If a destructive change is ever truly needed, the script must carry a line `-- allow-destructive: <reason>` and you take and check a backup first.
2. Never paste `supabase/schema.sql` into a database that already has data. It is for brand-new projects only. Use the upgrade files.
3. Because updates only add, the **previous version of the code keeps working on the newer database**. That is what makes a rollback safe.

## The six things, and where to find them
1. **Version tracking:** Admin > Overview > *Releases and recovery* shows Website, Backend and Database status. `/version.json` (website) and `/api/version` (backend) show the same numbers to anyone, for a quick check after a deploy.
2. **Update history:** the `RELEASES` list in `backend/core/version.js`, shown newest first in the same card. The build **refuses** to run if the current version has no entry.
3. **Database update tracking:** table `app.schema_migrations`. The card lists what is applied and what is **waiting** (with the file names, in order).
4. **Backup verification:** in the same card. *Download a backup now* writes a file with row counts and logs it. *Check a backup file* compares a file with the live database. *I checked a backup somewhere else* records that you looked at Supabase's own backups. The status goes green only for a backup less than 24 hours old.
5. **Rollback guidance:** below, and a short version inside the card.
6. **No erased data:** the table above, plus the automated guard and the restart test in `tests/remdesk-release.js`.

What the app **cannot** do: see inside Supabase's own backup system (it has no access to it). It can only check files you download from it and record that you checked the Supabase dashboard. Supabase's automatic backups depend on your plan; confirm what your plan includes and test one restore before launch.

## Normal release, step by step
1. Make the change. Run the tests you touched, and `node tests/remdesk-release.js`.
2. In `backend/core/version.js`: bump `APP_VERSION`, add a new entry at the **top** of `RELEASES` (date, title, what changed), and if you added a database update, add its file to `MIGRATIONS` (last).
3. A database update file must: add only; say `Safe to run more than once`; end with `insert into app.schema_migrations (id, applied_at) values ('<id>', (extract(epoch from now()) * 1000)::bigint) on conflict (id) do nothing;`. Also add the same id to the seed list near the end of `supabase/schema.sql`.
4. **Backup:** Admin > Overview > Releases and recovery > *Download a backup now* (keep the file private; it holds emails). Confirm the status shows green.
5. **Database first:** if the release has a database update, open Supabase > SQL editor and run the new file, then `verify-lockdown.sql`. The old code keeps working while you do this.
6. **Deploy:** push to the `main` branch on GitHub. Cloudflare builds (`node scripts/build-pages.mjs`, then its own deploy step) and publishes automatically. Watch *Deployments* for a green "Success".
7. **Check:** refresh the Admin card. Website and Backend show the same version; "Database updates: none waiting"; open `/api/version`. Click through sign-in, Notebook, Community and one Admin tab.

## Rollback
**The website and API (fast, safe):** Cloudflare dashboard > **Workers & Pages** > your project > **Deployments** (also called Version history). Pick the last version that worked and use the **Rollback** action on it (wording may change). The old version is live within about a minute. Cloudflare keeps previous versions, so nothing needs rebuilding.
- Leave the database alone. The old code runs fine on the newer database. The Admin card will say the database is *ahead* of the code; that is expected.
- Then fix the problem on a branch, bump the version again, and release normally. Do not edit the old entry in `RELEASES`.

**The database (only if data was damaged):**
1. Stop and think: restoring replaces newer data with older data. Anything students did after the backup is lost.
2. Prefer restoring into a **new, empty Supabase project** or a copy first, and compare.
3. From Supabase: use its backup/restore feature if your plan has one. From a RemDesk backup file: the file is plain JSON with each table's rows; load the rows back with the Supabase table editor's import or a one-off script, parents before children (`profiles`, `categories`, then `posts`, `comments`, and so on). Ask for help before doing this on the live project.
4. Afterwards run `verify-lockdown.sql` and the smoke test in `docs/SETUP-CLOUD.md`.

## Deploying without Wrangler (the simple way)
Cloudflare dashboard > **Workers & Pages** > **Existing Worker** `remdeskstudy` > **Settings > Builds** > **Connect GitHub**, then pick the `RemDesk` repository (allow only that one). Settings:
- **Project / Worker name:** `remdeskstudy` (it must match `name` in `wrangler.toml`).
- **Build command:** `node scripts/build-pages.mjs`
- **Deploy command:** leave the default, `npx wrangler deploy`. This runs on Cloudflare's servers during the build, not on your computer; `wrangler.toml` and `worker.js` tell it what to publish.
- **Root directory / Path:** leave empty.
- **Build variables:** `SUPABASE_URL` (your Supabase project address).
Before deploying, verify that the existing runtime secrets remain configured under **Settings > Variables and Secrets** (names are in `docs/SETUP-CLOUD.md` step 4), including `SUPABASE_URL` again there (the build one is only for the build). Then open the site address Cloudflare shows (`remdeskstudy.rem-deskph.workers.dev`).
From then on every push to `main` is a deploy, and every earlier version stays available for rollback.

If the build says it could not detect a directory of static files, the build command did not run or `dist` was not created: check that the build command is exactly as above and that the build log shows "Built ... dist".
