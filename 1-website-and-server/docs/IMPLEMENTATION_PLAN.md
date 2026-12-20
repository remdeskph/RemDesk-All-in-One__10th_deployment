# RemDesk: technical implementation plan

Written against the brief (sections 1-25) and the code as it exists today. "Done" means built AND covered by a browser test; "Partial" and "Not started" are stated plainly.

## 1. What exists today (inspected, not assumed)
- **Frontend:** plain HTML/CSS/JS, no framework. `web/index.html`, `web/app.js` (~1,100 dense lines), `web/style.css`, `web/legal.js`. Installable as a Manifest V3 side-panel extension.
- **Backend:** one zero-dependency Node file (`backend/server.js`) plus `googleAuth.js`. Data is a single JSON file (`data.json`). Accounts use scrypt-hashed passwords and signed tokens, with rate limits and an admin role set from environment variables.
- **Storage layer (the strongest part):** the student's notebook lives in IndexedDB (device) or the student's own Google Drive (`drive.file` scope). The server never receives notebook text or files.
- (Historical) No Supabase, Cloudflare, payments, community, calendar, messaging or merit system yet. Messaging was added in 2026.12.3.

## 2. Status against the brief
| Brief section | Status |
|---|---|
| 2 Storage (device + Drive, mandatory choice, no fallback, honest save status) | **Done** (device and simulated-Drive tests). Real Google not yet exercised |
| 3 Profile (name, school, course, bio) | **Done**. Profile picture, merit, public view: not started |
| 4 Dashboard (greeting, pinned, continue, recent, search, bell) | **Done**. "Today's plan" and "Academic calendar" are visible placeholders until Phase 2 |
| 5 Subjects (create/rename/recolor/delete, inline create from editor) | **Done** |
| 6 Lessons | **Done** (free): upload, subject, search, pin, favorite, related notes, "Continue lesson" on the dashboard. Files live in the student's storage |
| 7 Notes and pictures (text, title, subject, pin, favorite, search, autosave, thumbnails) | **Done**, including highlighting important words (4 colours, list, print/export/backup). See README|
| 8 Attachments (premium, validation) | **Done**: Attachments manager (premium) with type/subject/search filters; files on notes and lessons; contents are checked against the file type (a fake PDF is refused). **Students cannot upload videos** (decided); admin-only video upload is a separate, unbuilt feature |
| 9 Favorites | **Done**: notes, lessons and files, shown with their subjects; removing one never deletes the original |
| 10 Search | **Done for the student's own notebook**: notes, subjects, lessons, files, events, favorites; filters by type, subject, date and favorites. Classmates, community and published material come with those features |
| 11 Messaging and classmates | **Built (v1, v2026.12.3)**: one-to-one text chats, off by default, requests the other student must accept, block, report (to admin Alerts), delete own messages, server-side threat scan (serious threats never delivered), paused students excluded. **Not yet**: classmates/friends lists, group chats, files, notifications outside the page, message retention rules, lawyer review of the minors question. See README |
| 12 Download and print | **Done**: print / Save as PDF and a ZIP (notes as text + lesson and note files, organised by subject) for a subject or a hand-picked selection (premium); notes and whole-notebook print and the JSON backup stay free. Files are read from the student's own storage and the ZIP is built in the browser |
| 13 Recently Deleted | **Done** (premium): pages, lessons and files go to a bin for 15 days with the days left shown, restore, delete forever, automatic purge (also deletes the stored file). Free accounts delete permanently after a clear warning. Items already in the bin stay restorable after a downgrade |
| 14 Academic calendar | **Done** (premium): month grid, exams / assignments / projects / tasks, reminders (in the bell), edit and delete, device time zone, Today's plan and Academic calendar on the dashboard |
| 15 Settings (theme) | **Partial**: light/dark/device. Backgrounds, text formatting: Phase 7 |
| 16-17 Community and publishing | **Built (v1)**: Facebook-style feed, topic tabs, search, topics-this-week panel, text-only posts with title / description / category / content, author with optional school and course, helpful votes, comments with replies, follow, report, admin removal, admin-added categories. Premium publishes; free reads, votes, comments (5 a day), reports. **Not yet**: plagiarism / copyright complaint workflow beyond reports, forums as a separate thing, contributor profile pages |
| 18 Merit and podium | **Removed from scope (decided).** Helpful votes on posts stay; there is no ranking, merit award or podium |
| 19 Subscriptions and payments | **On hold (decided).** Premium is given by hand in Admin > Students and plans until payments are built. The Premium card collects nothing |
| 20 Admin panel | **Partial** (no Admin button for students; admin opens `/#admin`): business details, shared-page reports. Everything else: later |
| 21 Security and privacy | **Partial**, see section 6 |
| Extra: Intelligence (AI on selected notes, OCR, PowerPoint) and Grade Tracker | **Built.** Intelligence has a 25-check browser test; Grade Tracker has no automated test yet. See `docs/PHASE-2-INTELLIGENCE.md` |
| 22 Performance | Not applicable until a real database is in place |
| 23 UI/UX | **Done** for Phase 1 screens, including the sign-in screen |

## 2b. Premium, honestly
The server stores each account's plan (free or premium, with an expiry; admins are always premium). Calendar, Recently Deleted, the Attachments manager and subject export keep their data **only in the student's own storage**, so the server cannot stop a determined person from switching those features on in their own browser. They are gated in the app. Anything the server itself stores (community posting, payments, plans) **is** enforced on the server. This is a direct result of the "private files never go to our servers" rule; the alternative would be storing that data centrally. A downgrade never deletes anything.
Until payments exist, Premium is given by hand in **Admin > Students and plans** (audit-logged), or switched on for everyone with `PREMIUM_FOR_ALL=true` during a pilot.

## 2c. Community link safety (decided: links must never be executable)
1. **Text only, always as text.** Posts and comments are stored as plain text and shown only through text nodes. The community front-end code contains no `innerHTML`, no `<a href>` and no `eval`, and a test fails the build if one appears.
2. **No clickable links.** A web address (http/https) is shown as plain text next to an Open button that does not navigate. It first shows "You are leaving RemDesk" with the real address, then opens a new tab with `noopener,noreferrer`. The address is re-checked at every step, so editing the page does not help.
3. **Dead text, never openable:** javascript:, data:, file:, blob: and other schemes; addresses with a hidden username/password; localhost, private and numeric addresses; links to programs or scripts (.exe, .js, .html, .svg, .apk ...). Look-alike (punycode) addresses get an extra warning.
4. **Server refuses** posts, comments, profile names and category names that contain code-running links (including disguised with invisible characters) and more than 10 links; invisible and text-direction-control characters are stripped.
5. **Defence in depth:** the page's CSP allows no inline or eval script.
Honest limit: RemDesk cannot vouch for what is on a website a student chooses to open, which is why opening always asks first and warns.

## 3. Components to reuse / create
**Reuse as is:** the storage layer (device + Drive), autosave and save-status logic, subject/notebook data model, backup/import, legal-page scaffolding, Google Drive error handling, the test harness.
**Built in Phase 2:** Lessons, Attachments manager, Recently Deleted, Calendar, subject export (print/PDF and ZIP), search filters, favorites for notes/lessons/files.
**Create later:** payments (Worker + PayMongo webhooks), community/merit (needs the server database), messaging (needs the server database and moderation tools).

## 4. Database changes (Supabase, draft in `supabase/schema.sql`)
The draft covers Phase 1-3 only: `profiles`, `storage_configs`, `subjects`, `items` (metadata only, **no file content columns**), `subscriptions`, `payments`, with Row Level Security so a student can only read and write their own rows. It has **not** been run against a real Supabase project and must be reviewed before use. Community/merit tables should be designed when Phase 4 starts, once the moderation rules are final.
**Important design point:** under the brief, private notebook text stays in the student's storage. So Supabase would hold metadata only (titles, subject links, Drive file ids). That makes cross-device sync of the *index* possible while content stays with the student. This is a significant change from today (where the whole notebook is one file) and needs a decision before migrating.

## 5. Storage integration requirements
- Drive scope stays `drive.file` (RemDesk can only see files it created). Verify Google's current classification and consent-screen requirements before public launch.
- **Community publishing is text only (decided).** A publication is an explicit copy of text the student chooses to post (title, description, category, body, optional plain-text links). It is stored as rows in Postgres, which is small and cheap. No pictures, attachments or video are published, so **no media bucket (Cloudflare R2) is needed** and the "never store private files" rule is never at risk: a private note in someone's Drive or browser is untouched and cannot be read by anyone else.
- Posts are rendered as plain text only (no HTML, no embeds, no auto-loading images); links appear as text and open with `rel="noopener noreferrer"`. Length limits apply to every field.
- **Videos (decided): students cannot upload videos at all.** There is no student video feature and no approval workflow to build. Only the administrator account `rem.deskph@gmail.com` may upload videos. Because that content belongs to RemDesk (it is not a student's private file), it can be hosted centrally. The admin upload feature is not built yet; where the videos live and how students watch them is an open decision (section 9).
- Never fall back silently to server storage. Already enforced and tested.

## 6. Security and privacy
Done and tested: no notebook data on the server; Google sign-in verified server-side (audience, expiry, verified email, id match); consent time recorded server-side; scripts/web pages/SVG cannot be attached or opened; autosave failure never reports success; brute-force rate limits.
Still to do: move to Supabase Auth + RLS; email verification and password reset; audit log; CSRF review of any cookie use; payment webhook signature verification; backup/restore procedure; a real review under RA 10173 by a qualified person.
**Minors (decided):** no parent/guardian consent flow, so the sign-up wording no longer claims users are 18+. Safeguards that stay in the design: collect the minimum (no phone, address or other contact details), profiles private by default, nothing public without the student's own choice, text-only community posts rendered as plain text, and report/block tools before any messaging (Phase 6). The Privacy Notice still carries a bracketed note asking a lawyer to confirm this under RA 10173; I have not claimed compliance.

## 7. Complexity (relative)
Phase 2 medium. Phase 3 medium-high (webhooks, idempotency, expiry rules, backend enforcement of premium). Phase 4 medium-high (moderation, reporting, comments, text only so no media handling). Phase 5 high (fair ranking, anti-manipulation, transparent rules). Phase 6 high (safeguarding for minors). The Supabase/Workers migration is medium and best done before Phase 3.

## 8. Likely recurring costs (check current price lists before committing)
- Cloudflare Pages/Workers: free tier at first. No R2 or media storage is needed now that publishing is text only.
- Supabase: free tier suits development and early use; a paid plan is likely once real users arrive (the free tier also pauses idle projects).
- PayMongo: per-transaction fees, no fixed fee (confirm with their current rate card and merchant approval).
- Domain name; optional email-sending service for verification and password reset.
- Google OAuth: no charge for the `drive.file` and sign-in scopes; verification effort is time, not money.

## 8b. Backend move: status
**Built and tested here (8 suites, 358 checks):** secure core, Supabase store and auth, database schema with deny-everything security, Pages Function, build script with strict headers, cloud sign-in (confirm, reset, Google PKCE, MFA), attack battery. **Not done (needs your accounts):** creating the Supabase and Cloudflare projects, running `supabase/schema.sql` and `verify-lockdown.sql`, real-service smoke test, CAPTCHA, a penetration test. See `docs/SETUP-CLOUD.md` and `docs/SECURITY.md`.

## 9. Decisions
**Settled:** community posts are text only; no guardian-consent flow; students cannot upload videos; **merit/podium removed from scope; payments on hold; admin video upload removed for now.**
**Still needed:**
1. **Backend**: approved. Remaining: you create the Supabase and Cloudflare accounts and follow `docs/SETUP-CLOUD.md`.
2. Whether any PassPath exam features should return (they are hidden, not deleted).
