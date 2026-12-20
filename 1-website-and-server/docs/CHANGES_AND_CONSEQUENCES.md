# What changed from PassPath, and what each change affects

| Change | Consequence for you |
|---|---|
| App renamed and restyled (new `web/style.css`, new layout, inline icons) | Old CSS is gone. Anything that styled the old markup (extension popups, custom CSS) must be re-checked. |
| PassPath exam features hidden (`REMDESK_EXAM_MODE=false` in `web/config.js`) | Not deleted. Setting it to `true` shows nav items again, but their pages were not restyled and are untested in the new layout. |
| Notebook data model v2 (subjects as objects, pin/favorite/opened fields) | Old notebooks migrate automatically on open (tested). **Once a notebook is saved by this version, an older PassPath build can no longer read its subjects correctly.** Keep a backup before upgrading real data. |
| Drive folder is now "RemDesk Notebook" | An existing "PassPath Study Book" folder is **reused** if no RemDesk folder exists (tested), so nothing is orphaned or duplicated. |
| Old profile fields (exam target, exam date, contact email) removed from the Profile page | Values previously saved in the browser are no longer shown. New fields: display name, school, course, bio (saved inside the student's own notebook). |
| Server now **requires** `consent: true` to register, and stores `consentAt` | Any other client calling `/api/auth/register` without it gets a 400. The RemDesk page sends it. |
| Google-only accounts have no password (`pw: null`) | Password login is refused for them (tested). A Google account whose email matches an existing password account signs into that account, because Google has verified the email. |
| New `/api/auth/google`, `backend/googleAuth.js` | Needs `GOOGLE_CLIENT_ID` set. Tested only against a **fake** Google; try once with your real client id. |
| `GOOGLE_TOKENINFO_URL` / `GOOGLE_USERINFO_URL` env overrides | Only for tests. Leave unset in production. |
| Attachments: scripts, `.html`, `.svg` refused; images open only if png/jpeg/gif/webp | Some files students could attach before are now rejected, by design (they could run code in the app's origin). |
| Unsaved-draft copy kept in the browser **tab** when a save fails | Survives a reload in the same tab only; closing the tab discards it. |
| Old PassPath tests moved to `tests/legacy-passpath/` | They target the old UI and no longer pass unchanged. Replaced by three new suites (101 checks). |
| Sign-in screen opens automatically when nobody is logged in; can be closed to read the legal pages | Shared-page links (`?shared=`) skip it. |
| Sign-up checkbox and legal drafts no longer say "18 or older" / "parent or guardian consent" | Follows your decision. Anyone can sign up. The Privacy Notice keeps a bracketed note for a lawyer to confirm this under RA 10173. These legal pages are still drafts. |
| Notebook data model v3 (adds `lessons`, `events`, `trash`; files get a `fav` flag) | Old notebooks migrate on open. **Once saved by this version, older builds will not understand lessons, events or the bin.** Back up first. |
| Calendar, Recently Deleted, Attachments manager and subject export are Premium (PRO badges) | Free students see them locked but lose nothing. **Existing free features stay free**: attaching files to notes, print, Save file, JSON backup, whole-notebook print. |
| Deleting a page / file / lesson: Premium goes to the bin for 15 days; free is permanent with a clearer warning | Same permanent behaviour for free users as before; the warning now mentions Premium. Bin items older than 15 days are removed on open, **together with their stored files**. |
| Uploads are now checked by content, not just name (PDF/Word/Excel/PowerPoint/image/RTF signatures; text files must not be binary) | A file renamed to look like another type is refused, including on notes. Students cannot upload videos at all (decided); there is no approval workflow. |
| Backups now include lessons and events (not file contents) | Importing a backup restores lessons and events as records; attached files are not part of a backup. |
| Notes editor panel closes when you leave the Notebook page | Fixes the panel covering other pages. |
| Accounts now have a plan; admin can set it; `PREMIUM_FOR_ALL=true` switch | New admin screen **Students and plans**, audit-logged. Leave the switch off in production unless you are running a pilot. |
| **The server now stores student-written text** (community posts, comments, votes, follows, reports, public name and opt-in school/course) in `data.json` | First time RemDesk holds student content. Notebook content still never reaches the server. The Privacy Notice and Terms got new sections (6C, 5C) that **a lawyer must review**. Back up `data.json`; plan the move to a real database. |
| New collections `posts`, `comments`, `follows`, `creports`, `categories` | Created automatically; old data files keep working. |
| Free comment limit (5 a day), 10 posts an hour, other rate limits | Tunable constants in `backend/server.js`. Only posts that would actually publish count toward the post limit. |
| Admin screen gained **Community moderation** and **Add category** | Removing content is audit-logged. |
| **Backend rewritten** as a platform-neutral core (`backend/core/`) plus a Node adapter (`backend/server.js`) and a Cloudflare Pages Function (`functions/api/`) | Same API for the website. Local development works as before (`BACKEND=local`). The old single-file server is kept for reference in `backend/legacy/` and is **not used**. |
| **PassPath exam routes are not ported** (published lessons, progress sync, AI lesson studio) | The exam features are hidden in the app anyway. If you ever bring them back, they need porting to the new core. |
| Data file format changed (`data.json` now holds tables like `profiles`, `posts`) | Old local data files are not read. Fine for development; production data lives in Supabase. |
| Production sign-in is **Supabase Auth** (email confirmation, password reset, Google PKCE, optional MFA); the built-in sign-in is development only | Students must confirm their email. The admin must create their account first and turn on two-step verification (see `docs/SETUP-CLOUD.md`). |
| Admin = the verified `ADMIN_EMAIL` account; optional `ADMIN_REQUIRE_MFA=true` | Admin calls are always verified live. Turn the MFA setting on only after the admin has enrolled. |
| The page's CSP is stricter (no inline script, no framing) and CORS is off unless `ALLOWED_ORIGINS` lists an origin (never `*`) | If the browser extension talks to the API, add its origin to `ALLOWED_ORIGINS`. |
| Text fields must be real text; refused: objects, arrays, numbers | Only affects non-browser clients. |
| Deleting now saves the notebook first and deletes files second; if the save fails the files are kept | Fixes a rare case where a reload could bring back a record whose files were already gone. |

## 2026.12.3: Messages
| Change | What it affects |
|---|---|
| Messages is real (was a preview). New tables `dm_settings`, `conversations`, `messages`, `message_blocks`; new `/api/messages/*` routes | Message text is now stored on RemDesk's server (unlike notebooks). The Privacy Notice and Terms have new draft sections 6D / 5D that need lawyer review. Chats are not in the Admin backup file |
| `alerts.kind` check widened to include `message_report` | Existing alerts unaffected. Existing databases must run `upgrade-2026-12-messages.sql` or reporting a chat will fail with a database error |
| Both stores accept an `ilike` ("contains", case-insensitive) filter | Used only for finding students by name; no change to existing queries |
| Duplicate element id `mgList` removed (chat list is `mgChats`) | The *Pages you are sharing* dialog now fills its own list |
| Sidebar Messages item: PREVIEW tag replaced by an unread badge (checks about once a minute while signed in) | One extra small API call per minute per open tab |
| Admin Alerts: new filter and label "Reported chat" | Reports show the reporter's reason and the latest messages; "Pause community access" also stops Messages |

