# RemDesk — Plan. Remember. Achieve.

Student notebook + (planned) learning community. Built on top of the PassPath PH codebase (Node backend, plain HTML/JS frontend).
Different Schools. Different Courses. One Learning Community.

## Status: Phase 1 (core student workspace) on the existing Node stack
Supabase / Cloudflare / PayMongo migration is a LATER step. Today the backend is still the zero-dependency Node server with `backend/data.json`.

### Look and feel
Purple shell, orange active tab, soft cards, a profile column with an organization ring, and an activity chart (pages created vs last edited). All styling is in `web/style.css`; icons are inline SVG. Dark mode follows the device or the Appearance setting. The dashboard shows real notebook data only; illustrations and avatars are not included (initials are used), so you can add your own artwork.

### Built and browser-tested
- **Sign-in screen**: illustrated "Create Account or Login." page with email and password, show/hide password, and consent for new accounts. Opens when nobody is signed in.
- **Mandatory storage choice** before anything can be written: this device (IndexedDB) or the student's own Google Drive (`drive.file`). Notebook content never goes to the server, and there is no silent fallback.
- **Honest saving**: "Saved" only after a real write; failures show "Unable to save", a Reconnect button, and keep a draft in the tab. Distinguishes expired access, revoked access and a full Drive.
- **Subjects** (create, rename, recolor, delete), inline "New subject" from the editor, **notebook** pages with pin, favorite, autosave, attachments and **picture thumbnails**.
- **Dashboard**: greeting by local time, continue, pinned/recent note cards, subject tabs, activity chart, organization ring, global search, notification bell. "Today's plan" and "Academic calendar" are labelled placeholders until Phase 2.
- **Favorites**, **Profile** (name, school, course, bio, theme), print / save / backup / import.
- Old PassPath notebooks, Drive folders and backups migrate automatically.
- PassPath exam features are **parked, not deleted** (`window.REMDESK_EXAM_MODE = true` in `web/config.js` shows them).

### Documents
- `docs/IMPLEMENTATION_PLAN.md`: status against every section of the brief, what to reuse/create, costs, and the decisions I need from you.
- `docs/CHANGES_AND_CONSEQUENCES.md`: every change from PassPath and what it affects.
- `supabase/schema.sql`: the database schema (private schema, row level security forced, no public access). Not yet run on a real project.

### Phase 2 (built and browser-tested)
- **Lessons** (free): upload files, file under a subject, search, pin, favorite, link related notes, "Continue lesson" on the dashboard.
- **Attachments manager**, **Academic calendar**, **Recently Deleted** (15 days), and **Download or print a subject** (ZIP or Save as PDF) are Premium. Admins are always Premium; give a student Premium in Admin > Students and plans, or run a pilot with `PREMIUM_FOR_ALL=true`.
- **Search filters** (type, subject, date, favorites), favorites for notes, lessons and files, Today's plan and Academic calendar on the dashboard, reminders in the bell.
- **Students cannot upload videos** (decided). Only the admin account rem.deskph@gmail.com will be able to, once that feature is built. Uploads are checked by content, not only by name.

### Phase 2 Intelligence (new implementation in this build)
- **Personal AI provider connection** for OpenAI, Anthropic Claude and Google Gemini. API keys are held only in the current browser tab's `sessionStorage`, scoped by signed-in account, and requests go directly from the browser to the chosen provider. Keys are not sent to RemDesk's backend and are cleared when the tab session ends. Provider API usage may cost money. Direct browser API calls depend on provider CORS/access policies; a future production hardening step is a user-controlled secure proxy or a local-only encrypted credential vault.
- **Selected-note AI workspace**: students explicitly select notes and can ask the connected provider to explain, summarize, quiz, organize or create flashcards. AI output is reviewed before it can be saved as a new notebook page. The request contains only the selected note text.
- **Photo-to-Notes OCR** using Tesseract.js (English or English + Filipino). Image processing runs in the browser; extracted text is editable and saved into the student's selected subject/storage. OCR accuracy depends on image quality and handwriting.
- **Rule-based note formatting** works without AI; AI-assisted organization is optional.
- **PowerPoint export** using PptxGenJS creates editable `.pptx` presentations from selected notes without requiring an AI API. Generated slide text may need manual layout review.
- **No third-party CDN.** PptxGenJS 4.0.1 is bundled in `web/vendor/pptxgenjs/`. The OCR engine (Tesseract.js) is installed once by the site owner with `node scripts/vendor-ocr.mjs` (needs internet, run on your own machine) into `web/vendor/tesseract/`; until then Photo-to-Notes says plainly that the engine is not installed. The page's Content Security Policy trusts no CDN for scripts, so a compromised package host cannot run code on a page that holds Drive tokens or AI keys.
- AI saves, OCR saves and "Format" now say **Saved** only after the storage write has finished, and show "Unable to save" (keeping the text) if it fails. The Gemini key is sent in a header, not in the URL.

### Community (built and browser-tested)
- **Community** tab in the sidebar: feed, topic tabs, search, "topics classmates are posting about" panel, text-only posts, helpful votes, comments and replies, follow / Following filter, report, and a "From your classmates" card on the dashboard. Premium students publish; free students read, vote, comment (5 a day) and report.
- **Links can never run.** Student text is only ever shown as text; web addresses need a "You are leaving RemDesk" confirmation and open with no link back; code-running and unsafe links are refused or dead. See `docs/IMPLEMENTATION_PLAN.md` section 2c.
- Admin: **Community moderation** (remove or dismiss reports) and **Add category**.

### Removed from scope / on hold (decided)
- **Merit and podium: removed.** **Payments: on hold** (Premium is given by hand in Admin). **Admin video upload: removed for now.** Students cannot upload videos.


### Note highlighting (new)
Select words in a note and tap a colour (yellow, green, blue, pink). Tap the same colour again to switch it off, or use Remove. A **Highlights** list under the note shows every highlighted passage; tapping one jumps to it.
- **How it works:** the note's plain text is unchanged (so search, AI, export and sharing keep working). Highlights are stored beside it as `page.hl = [{s, e, c}]` in the same notebook file, so they live in the student's own storage (this device or their Google Drive) and are never sent to RemDesk's server. A colour layer sits exactly under the transparent text box (`web/highlight.js`).
- **Editing keeps them attached:** typing, deleting or pasting moves highlights with their words. Typing *inside* a highlighted word extends it; typing at its edge does not. Replacing a whole highlighted word removes that highlight.
- **Where they appear:** the editor, Print, Print Notebook, the selected-materials export, and the JSON backup/restore. The plain-text download lists the highlighted passages with their colour (a .txt file cannot hold colour). Prints force colour on so highlights are not lost.
- **Limits:** 500 highlights per page (the 501st is refused with a message, never by dropping another). Highlighting is not shown when a note is shared to the community (shared notes are plain text).
- **Tested:** `node tests/remdesk-highlight.js` (70 checks incl. 6,000 random edits and a pixel-level alignment check; needs python3 + Pillow for the pixel check).
- **Known limits:** screen readers read the note normally; highlighted passages are exposed through the Highlights list rather than inline. Colour is the only highlight style (no bold/italic/headings yet).

### Study tools (new): the Study lab
The sidebar item is now **Study tools** (it was "Intelligence"). `web/study.js` (new) is the first thing on the page; photo-to-notes, the note picker and PowerPoint follow; connecting your own AI provider is now an **optional, collapsed** section at the bottom (and says that selected notes are sent to that provider). **Free for every student; no key, no account, no cost to run; nothing leaves the device.**
- **Flashcards from the student's own notes.** A highlighted word becomes a fill-in-the-blank card (the full sentence on the back). A highlighted heading becomes "What is it?" with the lines under it as the answer. A fully highlighted sentence or formula, or a long or multi-line highlight, becomes "say it from memory". A question followed by a highlighted answer becomes a question card. Optional (off by default, to avoid surprise cards): "Term: definition" lines, with filters for reminders, conditions, equations, times and outline labels. Filters: subject, highlight colours, new cards per day (5 to 50).
- **Cards are never stored.** They are rebuilt from the notes each time, so they always match the notes. Only progress is saved (`BOOK.study`: box, due date, counts per card fingerprint, plus settings and the last 20 quiz scores). Editing one note changes only that note's cards; reordering notes loses nothing.
- **Spaced review (Leitner boxes):** right answers move a card up a box and wait 3, 7, 14, 30 days; a miss returns it to box 1 and back later in the same session (up to twice). Daily new-card limit holds across sessions. Keyboard: Space shows the answer, 1 = Not yet, 2 = Got it; focus moves automatically; progress bar and results are announced to screen readers.
- **Quizzes:** multiple choice (4 distinct options) built from the same cards, needs at least 4 different answers; missed questions go back into today's review; scores are saved.
- **Study sheet:** one tap saves a note that groups the highlights by subject and note (plus key terms if enabled).
- **Dashboard:** the Study progress card shows flashcards due and a Review now button; any review or rating counts toward the study streak.
- **Not built / honest limits:** the cards are rule-based, so they are only as good as the notes and highlights. There is no AI-written explanation without the optional provider, no images or audio on cards, no sharing of decks, and the spacing is simple boxes, not a tuned algorithm. Not tested on a real phone or Safari.
- Tested by `node tests/remdesk-study.js` (81 checks: card generation edge cases incl. corrupted data and hostile text, scheduling across year ends and leap years, quiz and sheet rules, saved-data repair, and every screen including keyboard use, persistence and phone width). Two bugs found and fixed by it: quizzes treating "alpha" and "Alpha" as different answers, and invalid saved quizzes counting against the 20-quiz limit.

### Admin panel: overview, students, suspensions, audit log
`web/admin.js` (new), admin routes in `backend/core/app.js`, small changes to `phase2.js`, `index.html`, `community.js`, `app.js`. **No payment features** (skipped on purpose). Admin-only video review is still not built.
- **Overview** (top of the Admin page): students (total, new this week/month, Premium, paused, not yet accepted terms), community (posts, removed, comments, helpful votes, open reports by kind, decided in 30 days), shared pages, and 14-day charts of sign-ups, posts and comments. Counts read at most 5,000 rows per table and say so when capped.
- **Students:** search, filter (Premium / Free / Paused), 50 per page with Load more. Click a name for an account summary: join date, terms accepted, posts, comments, reports against and by them, and the admin history for that student. It shows account and community facts only. Notebook content is never on the server, so it is never visible.
- **Suspensions** (pause community access): needs a reason the student will see; optional length (1 to 365 days, or until restored); a timed pause lifts itself. **Server-enforced:** a paused student is refused every community, sharing and public-profile action (403 `account_suspended`). **Their own notebook is untouched:** they can still sign in, open and edit it, and see a notice explaining why (Community page and bell). The admin account cannot be paused. Existing posts stay visible until moderated separately. Restoring is one click, with an optional note.
- **Audit log screen:** readable entries (who, what, to whom, why, when), filter by area, Load more. Entries cannot be edited or deleted through the app (the database also blocks it). Suspend and restore are logged.
- **Database:** new installs get the new columns and indexes from `supabase/schema.sql`. For an existing database run `supabase/upgrade-2026-12-admin-suspensions.sql` once (safe to repeat). Both parse cleanly but have NOT been run on a real Postgres. The `app` schema is closed to students, so they cannot edit their own suspension.
- Tested by `node tests/remdesk-admin-panel.js` (47 server checks) and `node tests/remdesk-admin-ui.js` (29 screen checks).
- Not built: video review, payment records, per-admin roles (there is one admin account), email notice to a suspended student, appeals.

### Community boost: complaints, publication status, notifications, contributor filter
Server rules live in `backend/core/app.js`; screens in `web/community.js`; database in `supabase/schema.sql`.
- **Plagiarism and copyright complaints:** the Report dialog now asks what kind of problem it is. Plagiarism and copyright complaints (posts only) must say where the original is and what was copied; code-running links are refused. One open complaint per student per post. The author is never told who complained.
- **Record of decisions:** an admin's Remove or Dismiss now records a note, who decided and when. A decided report cannot be decided twice. The admin queue can be filtered by kind and has a **Decision history** view. (The existing admin page was extended, not redesigned.)
- **Publication status for authors:** a **My posts** tab shows each post as Published, **Under review** (someone reported it; it stays visible until a moderator decides, so one report cannot hide a post) or Removed (by you, or by a moderator, with the reason kind and the moderator's note).
- **Reply notifications:** comments on your posts, replies to your comments, and "a moderator removed your post" appear in the bell. They are computed when the dashboard or bell opens (no polling, nothing stored). "Seen" is remembered on this device.
- **Contributor filter:** click a student's name to see only their posts (combines with category); "Show everyone" clears it.
- **Disclaimer** ("shared by students, check important facts") now shows above the feed and on the dashboard's classmates card, as well as the side panel and composer.
- **Database:** new installs get everything from `schema.sql`. For an existing Supabase database run `supabase/upgrade-2026-12-community-complaints.sql` once (safe to repeat). Both files parse cleanly; they have NOT been run on a real Postgres.
- Tested by `node tests/remdesk-community2.js` (64 checks).
- Not done: admin screens beyond the report queue, appeals, notifying a complainant of the outcome, free-vs-premium community rules review (free students can already read, vote, comment 5 a day and report).

### Photo-to-Notes (OCR) is installed and tested
`node scripts/vendor-ocr.mjs` was run (Tesseract.js 5, English and Filipino, 33 MB in `web/vendor/tesseract/`). `node tests/remdesk-ocr.js` (8 checks) runs it through the real server and security policy: reads printed English and Filipino, refuses fake and non-image files, saves the reviewed text as a note, and sends nothing to any outside server. Two fixes came out of it: the local dev server now answers HEAD requests for static files (the app's "is the engine installed?" check uses HEAD), and a corrupt image now gives a plain message. Not tested: handwriting or poor-quality phone photos, Safari or real phones, the language "fast" models' accuracy on long documents.

### Study analytics: streaks, grade trend, projected final grade
`web/analytics.js` (new), small hooks in `grades.js`, `app.js` (dashboard + save) and `style.css`. Calculated in the browser from the student's own notebook. Nothing is sent anywhere.
- **Study streak** (dashboard "Study progress" card): current streak, longest streak, active days in the last 30, and a 14-day strip. A "study day" is a day the student saved a change in the notebook. The notebook now stores one day-stamp per day (`BOOK.activity.days`, last 400 days). For older notebooks, the created/edited times already on notes and lessons count too. If today is not done yet, yesterday's streak stays alive.
- **Grades on the dashboard:** each course with its grade, a passing marker and "passing / below" status, and a button to the Grade Tracker.
- **Dated scores:** every score now has an optional date (new scores get today's date). Only real calendar dates are accepted. Old notebooks open unchanged; their scores are simply undated.
- **Grade over time** (Grade Tracker): the course grade as of each scored date, with "drop lowest" applied at each point, a passing line and a screen-reader description. Undated scores count in the grade but are left out of the trend, and the screen says how many.
- **Projected final grade** (Grade Tracker): a range: "if the rest is 0%", "at your current average", "if the rest is perfect", plus whether passing is secured, out of reach, or what average is needed on the remaining work. Works when weights do not add to 100. Categories that already have a score count as in progress at their current average; only categories with no scores count as remaining work (the screen says so).
- Tested by `node tests/remdesk-analytics.js` (38 checks: streak edge cases incl. month ends and leap year, date validation, trend and projection maths, screens, persistence, no HTML injection, phone width).
- Not done: linking a calendar exam to a grade category; per-subject study time (nothing records minutes); streak reminders/notifications.

### Appearance: themes and background
Profile & Settings > Appearance now has **fifteen options**: Match my device, Light, Dark, **Midnight, Ocean, Forest and Sunset**, plus the newer light themes **Lavender, Mint, Rose and Latte** and dark themes **Aurora, Neon, Graphite and Ember**. Under **Background** a student can pick a frame colour (8 swatches or any custom colour) or upload a **background picture**.
- **Saved on this device only** (browser storage), not in the student's notebook file and never sent to RemDesk's server. It will not follow the student to another device. The screen says so.
- **Readability is enforced, not hoped for:** a custom colour that would make the white menu text hard to read (contrast below 4.5:1) is refused with a reason; a picture always gets a dark layer over it.
- **Pictures were removed** (2026.12.6): the background is a colour only; a picture saved by an older version is deleted from the device when the app opens.
- Files: `web/appearance.js` (new), theme CSS in `web/style.css`, controls in `web/index.html`. Tested by `node tests/remdesk-appearance.js` (41 checks: contrast of every theme, theme vs a dark-mode device, tampered storage, fake/oversize/SVG files, full storage, reload, phone width).
- Not done: text styles (bold, italic, headings) in notes, and syncing appearance across devices.

### Demo file with a fake test account (new)
`node scripts/build-demo.mjs` writes `dist-standalone/remdesk-demo.html`. **Double-click it: no backend, no sign-in, no setup.** It opens already signed in as a fake "Demo Student" (Premium) with sample subjects, notes (with highlights), lessons, calendar events, a Grade Tracker course and a sample community feed.
- **How it works:** `demo/demo-shim.js` pretends to be the RemDesk server in memory and puts the sample notebook in this browser's own storage, like a real "this device" notebook. It lives in `demo/`, not `web/`, so it can never ship with the real site. Any email and password sign in to the demo account.
- **What is fake:** the server (so community posts, votes and comments vanish when the page is closed), sign-in, the Premium plan, and the other students. Google Drive, sharing by link, the admin area, AI providers and OCR/PowerPoint need real services or the `vendor/` folder and are not part of it.
- **Your changes** (notes, theme, background) stay in that browser until you press **Reset demo** (bottom of the screen).
- **Admin preview:** `node scripts/build-demo.mjs --admin` writes `dist-standalone/remdesk-admin-demo.html`, which opens straight into the fake admin account on the Admin page (tested by `node tests/remdesk-demo-admin.js`, 14 checks). In the student demo file you can also sign out and sign in with any email containing "admin" (for example `admin@remdesk.test`) to see the admin panel with 12 fake students, fake statistics, a sample plagiarism complaint and an audit log. Pausing the Demo Student there shows the student what a suspension looks like. **Never deploy it.** It accepts any password. Tested by `node tests/remdesk-demo.js` (42 checks, opened from disk with no server, nothing requested from outside the file).

### Standalone file (one-file build)
`node scripts/build-standalone.mjs` writes `dist-standalone/remdesk-standalone.html`: the whole front end (styles and all 14 scripts) in a single file, about 350 KB. Rebuild it after any change to `web/`.
- **Use it for:** previewing the app, showing it to someone, offline viewing of the screens, local testing. Open it by double-clicking.
- **It still needs the backend for accounts.** From a file it looks for the backend at `http://localhost:3000`. Start it with `ALLOWED_ORIGINS=null node backend/server.js` (the value `null` is what a browser sends for a page opened from disk; leave it out in production, where the strict allow-list stays). Without it, sign-up says exactly what to start.
- **Do not deploy it to Cloudflare Pages.** That host sends a security policy that blocks inline scripts, which is correct. Deploy with `scripts/build-pages.mjs` instead.
- **Two features need the `vendor/` folder and will say so in the single file:** PowerPoint export and photo-to-notes.
- Tested by `node tests/remdesk-standalone.js` (14 checks, opened from disk: sign-up, notebook on this device, highlighting, reopen, no admin button, `#admin`, honest errors).

### Admin access (changed)
Students never see an Admin button or admin sign-in anywhere in the app. The **Admin button appears only after a real admin has signed in**. To reach the admin page, the admin opens the site with the direct link **`https://your-site/#admin`**, which shows the admin sign-in instead of the student sign-in. A signed-in student who opens that link, or tries to force the page, is simply returned to the dashboard.
- This is a convenience, **not** the security. Every admin action is still checked by the server (a student calling an admin function gets 403/401), so keep the admin password strong and consider `ADMIN_REQUIRE_MFA=true`.
- Anyone who learns the `#admin` link would see the admin sign-in form, so do not publish it. A separate `/admin` page is the stricter option if you want it later.
- Tested by `node tests/remdesk-admin-access.js` (20 checks: signed-out visitors, a student across all 19 pages and on a phone, forced navigation, server refusal, and the admin sign-in/sign-out flow). With the bug deliberately re-introduced the test fails, so it does catch a regression.

### Community fixes (this session)
- A slow feed load can no longer overwrite the list and hide a post the student has just published.
- The composer and report dialogs no longer pull keyboard focus back to their first field after the student has already started typing elsewhere (this had caused text to land in the wrong box and publishes to be refused, roughly 1 run in 4 in the browser test). `tests/remdesk-community.js` then passed 24 of 24 consecutive runs.

### Also in this build (not in earlier notes)
- **Grade Tracker** (`web/grades.js`): courses with weighted categories, drop-lowest, passing mark, and a "what do I need?" calculator. Data lives in the notebook, so it stays in the student's own storage. Tested by `tests/remdesk-grades.js` (54 checks): worked scenarios, 3,000 seeded random courses checked against an independent calculator, properties (weight scaling, entry order, bounds, round trip), the real UI, persistence and corrupt-data handling.
  - **Rules to know:** when scores tie under drop-lowest, the bigger tied item is dropped (so entry order never changes the grade). Weights that do not add to 100 are normalised and a warning is shown. "What do I need" treats categories with no scores yet as not counting, the same way the grade does.
  - **Known quirk (a policy choice, not changed):** with *Total points* + *Drop lowest*, raising one mark can occasionally lower the grade, because a different score becomes the dropped one. About 0.6% of random courses showed it. It matches a professor who drops the lowest percentage. *Average of scores* never does this.
- **Messages (preview only)** (`web/messages.js`): a chat-style screen filled with **sample conversations kept in memory**. Nothing is sent, stored or received, and it is labelled PREVIEW. Real messaging (Phase 6) still needs the classmate, block, report and minor-safety design first.

### NOT built yet
real classmates and messaging, profile pictures, Supabase/Cloudflare migration, email verification, password reset. See the plan for order and costs.

### Phase 2 verification: what is and is not proven
`node tests/remdesk-intelligence.js` (25 checks) proves, in a real browser: only ticked notes are sent to the provider, the key stays in the tab and never reaches the RemDesk backend, AI output is not saved until the student chooses, a failed storage write is reported honestly, the CSP trusts no CDN, and a real `.pptx` is produced (unzipped and its slide text checked).
**Still not verified:** real OpenAI / Claude / Gemini calls (the test intercepts them, so model names and provider CORS rules are untested), OCR accuracy (the engine is not vendored in this build, so only the "not installed" path is tested), and how the `.pptx` looks in PowerPoint itself. Try each once with your own key and a clear photo. API keys should only be entered on a trusted private device. For a public launch, consider a dedicated secure key-handling design, usage limits, abuse controls, and clear provider data-processing disclosures.

### Needs a decision / review
- **Minors**: no guardian-consent flow (your decision); the 18+ wording is gone and the privacy safeguards stay. The Privacy Notice keeps a bracketed note asking a lawyer to confirm this under RA 10173.
- **Community posts are text only** (decided). **Students cannot upload videos** (decided); only the admin account can, later.
- The legal text is a draft with PassPath-era wording and needs rewriting for RemDesk.
- Google Drive is tested against simulations only; try them once with your real Google client id.

## Architecture (backend move, built and tested against a stand-in for Supabase)
Cloudflare Pages serves the website and a same-origin API (`functions/api/`), which uses Supabase for login and the database. The browser never talks to the database; the database also denies the public roles everything. The same API code (`backend/core/`) runs locally for development and in the tests. **Setup guide: `docs/SETUP-CLOUD.md`. Security design and what is/ isn't verified: `docs/SECURITY.md`.** Production needs your Supabase and Cloudflare accounts; nothing has been deployed or verified against the real services yet.

## Run it locally (development)
```
cd backend
cp .env.example .env     # BACKEND=local is the default: file-backed store and built-in dev sign-in. Set SESSION_SECRET, ADMIN_PASSWORD (ADMIN_EMAIL is already rem.deskph@gmail.com); GOOGLE_CLIENT_ID for Drive
npm start                # Node 20.6+, then open http://localhost:3000
```
Google setup: create an OAuth "Web application" client, add your site origin under Authorized JavaScript origins, and put the client id in `GOOGLE_CLIENT_ID`. It is used for Drive storage only (there is no Google sign-in). Drive does not work from `file://` or inside the extension.

## Tests (browser, Playwright + Chromium)
```
node tests/remdesk-phase1.js          # 63: workspace, sign-in screen, subjects, dashboard, phone layouts
node tests/remdesk-phase2.js          # 65: lessons, attachments, calendar, bin, export, search, plans
node tests/remdesk-community.js       # 72: community + link-safety attack battery
node tests/remdesk-drive.js           # 27: against a simulated Google Drive
node tests/remdesk-cloud.js           # 39: production path (Supabase login + data layer) against a Supabase stand-in
node tests/remdesk-cloud-ui.js        # 36: cloud sign-in in a real browser (confirm, reset, MFA)
node tests/remdesk-security.js        # 39: attack battery on the API, static server and database schema
node tests/remdesk-standalone.js      # 14: the one-file build opened from disk
node tests/remdesk-admin-access.js    # 20: no admin button or form for students; admin direct link /#admin
node tests/remdesk-highlight.js       # 70: highlighting logic, editor alignment (pixel check), print/export/backup
node tests/remdesk-study.js           # 81: study lab (flashcards, review, quiz, sheet)
node tests/remdesk-admin-panel.js     # 47: suspensions, stats, audit (server)
node tests/remdesk-admin-ui.js        # 29: admin screens, suspended-student view
node tests/remdesk-community2.js      # 64: complaints, status, notifications, filters
node tests/remdesk-ocr.js             # 8: real photo-to-notes
node tests/remdesk-analytics.js       # 38: streaks, grade trend, projection
node tests/remdesk-appearance.js      # 41: themes, background colour and picture
node tests/remdesk-grades.js          # 54: Grade Tracker maths (vs an independent calculator) and UI
node tests/remdesk-intelligence.js    # 25: AI provider connection, selected-note privacy, OCR gate, PowerPoint export, honest save messages
```
If Playwright/Chromium are elsewhere: `PW=/path/to/playwright CHROME=/path/to/chrome node tests/...`.

## Admin tabs (Overview, Reports, Alerts, Announcements, Support)

The Admin page now has five tabs. Everything is enforced on the server; the screens only draw it. Test: `node tests/remdesk-admin-tabs.js`.

| Tab | What is in it |
|---|---|
| **Overview** | Students in all, **Premium subscribers**, **Free students**, sign-ups, community summary, **Web analytics**, Business details, Students and plans, Community moderation (summary and categories), account security |
| **Reports** | Reported posts and comments (the existing queue), **Issues in the system** (server errors grouped with a count), reported shared pages, audit log |
| **Alerts** | **Threats to life** in posts, comments and Messages; **System breach**; **Free-plan abuse**. A red bar and a count badge show on the tab and on the Admin button when something urgent is open |
| **Announcements** | Event, Ongoing issue / system enhancement (can be marked resolved), Student shout-out, General. Shown on every signed-in student's dashboard |
| **Support** | Requests from **My Profile, Get help**. The admin replies or resolves; the reply shows on the student's profile |

**Threat detection** (`backend/safety.js`, run by the server in `app.js`): English and Filipino phrases for death threats, school-attack plans, weapons at school, mass-murder and kill-list wording. A *critical* match in a post or comment is **held back from other students** until an admin decides (remove for good, or release as a false alarm); in Messages the message is not sent. A *watch* match (unclear wording) only raises an alert. It reads phrases, not intent: it will miss some threats and flag some jokes, so a person always decides, and the Alerts tab tells the admin to call 911 and the school when a danger looks real.

**Breach and abuse signals:** a student account calling admin endpoints, a blocked cross-site write request, a student repeatedly trying to publish on a free plan or hitting the free comment cap, and a burst of 15 or more new accounts in an hour.

**Web analytics** counts page views per page and day. No cookie, IP address or account is stored.

**Existing database:** run `supabase/upgrade-2026-12-admin-alerts-support.sql` once, then `supabase/verify-lockdown.sql`.

**Known limits (read these):**
- **Messages are still a sample preview.** The checker is wired in (each message sent while signed in is checked by the server, and only a flagged one is kept), but real student-to-student messaging does not exist yet. When it is built, the check must sit in the server's send path.
- **Nobody is paged.** Alerts appear in the admin screen (and a badge, refreshed every 45 seconds while it is open). There is no email or text to the admin yet. For a life-safety function that is the next thing to add.
- **Not covered:** self-harm wording, other languages, code words and images; password-guessing against sign-in (that is handled by the login service).
- The Privacy Notice should mention that messages are checked for threats and that page views are counted. That is legal text, so it was left for your reviewer.

## Releases, update history, backups and rollback (no Wrangler)
Deploy by connecting the GitHub repository to Cloudflare (Workers Builds) in the dashboard (steps in `docs/RELEASING.md`; `worker.js` and `wrangler.toml` are what Cloudflare's own build reads). Admin > Overview > **Releases and recovery** shows the website and backend versions, the update history, which database updates are applied or waiting, backup status, and the rollback steps. Every release needs an entry in `backend/core/version.js` (the build refuses without one) and its database update, if any, in `supabase/`. Upgrade scripts may only **add**; `node tests/remdesk-release.js` (30 checks) fails if one deletes or rewrites data, and proves a restart keeps accounts, posts and plans. Student notes live in their own Google Drive or device, so a deploy cannot touch them. **Existing database:** run `supabase/upgrade-2026-12-release-tracking.sql` once. Limits: the app cannot see inside Supabase's own backups (it can only check files you download and record that you looked); a backup file holds up to 5,000 rows per table and says so when it is incomplete.

### Messages (built and tested) — v2026.12.3
One-to-one, **text-only** chats between students, replacing the sample-data preview. Files: `backend/core/messages.js` (new), `web/messages.js` (rewritten), routes under `/api/messages/*`.
- **Off by default.** A student turns messages on in *Message settings*; only students who did can be found (by display name) or messaged. School and course show only if the student chose to show them in their profile. Turning it off pauses every chat.
- **A first message is a request.** The other student sees it under *Requests* and must accept (or reply) before a chat opens. Until then the sender gets that one message and no more. Declining is quiet: the sender is not told, and cannot re-request.
- **Block, report, delete.** Blocking is silent (the blocked student just can't send and is never told why). *Report this chat* sends the reason and the latest messages to the admin **Alerts** tab (new kind: *Reported chat*). A student can delete their own messages; the text is erased on the server and the other side sees "This message was deleted."
- **Safety scan on every message** (same server-side scanner as Community). A serious threat is **never delivered**: it is kept as *held*, only the sender sees it ("not sent, a moderator will look at it, call 911 if in danger"), and an Urgent alert is raised. Worrying wording is delivered and raises a Watch alert.
- **Plain text only.** No HTML, files or pictures. Code-running links are refused by the server; web addresses are shown as text with the "You are leaving RemDesk" confirmation (same `richText` as Community).
- **Paused (suspended) students cannot use Messages.** Rate limits: 60 messages / 10 min, 10 new chats / day, 60 searches / 10 min, 20 reports / hour.
- **Admins cannot browse chats.** They see only what a student reports or the scanner flags.
- **Delivery is by polling** (every 8 s while the Messages page is open and visible; the sidebar badge checks about once a minute). Fine for a pilot; at larger scale each signed-in tab adds ~1 request/minute, so consider Supabase Realtime later.
- **Database:** new installs get the tables from `supabase/schema.sql`. For an existing database run `supabase/upgrade-2026-12-messages.sql` once (safe to repeat; additive, but it does replace the `alerts.kind` check so reported chats can be stored). Both parse cleanly (checked with a PostgreSQL parser) but have **NOT been run on a real Postgres**. Re-run `supabase/verify-lockdown.sql` afterwards.
- **Not in server backups:** the Admin backup (`BACKUP_TABLES`) deliberately leaves out `conversations`, `messages`, `message_blocks` and `dm_settings`, so private chats don't end up in a downloadable file. Rely on Supabase's own backups for them. Revisit if you want them included.
- **Privacy Notice and Terms** got draft sections 6D and 5D (marked for lawyer review: retention period, minors, legal basis for the automated check).
- Tested by `node tests/remdesk-messages.js` (77 server checks) and `node tests/remdesk-messages-ui.js` (42 two-browser checks, needs Playwright).
- **Not built:** read receipts, typing indicators, group chats, images/files, push or email notifications, auto-deletion of old messages, an admin "look at this chat" view beyond reports, appeals.
- Also fixed on the way: the old preview and the *Pages you are sharing* dialog both used `id="mgList"` (the share manager could write into the wrong element). The chat list is now `mgChats`.

### Install as an app (Windows, Mac, Chromebook, Android) — v2026.12.4
RemDesk is an installable web app (PWA): `web/app.webmanifest`, `web/sw.js` (service worker), `web/pwa.js` (registers it and shows the sidebar **Install app** button), icons in `web/icons/` (192, 512, maskable, favicon.ico). See `docs/INSTALL-WINDOWS.md` for student steps.
- Needs **HTTPS** (your Cloudflare address) or `localhost`. It cannot be installed from a `file://` copy or the standalone/demo HTML.
- The service worker **only saves the app's own files** (network first, so updates always arrive). It never touches `/api/`, messages, tokens or notebook content. `_headers` sets `no-cache` on `sw.js` and the manifest so updates are picked up.
- Tested in Chromium: no installability errors, controlled by the service worker, opens offline, no `/api` entry in the cache. **Not tested** on a real Windows PC, in Edge, or in Safari.
- `manifest.json` (no extension) is still the Chrome side-panel extension manifest; the web-app manifest is the separate `app.webmanifest`.
- **Not built:** a native `.exe` installer (Electron). Say if you want one; it would need building and signing on a Windows machine, and an unsigned `.exe` triggers Windows SmartScreen warnings.

## Data safety (2026.12.5)
- **Files:** `web/safety.js` (all logic), the Data safety page and dialogs in `web/index.html`, small hooks in `web/app.js` (saving, loading, storage layer) and `web/phase2.js` (deleted pages are remembered for sync). Nothing here touches RemDesk's servers.
- **Restore points and recovery:** stored in the browser (IndexedDB) for device notebooks; for Google Drive notebooks only if the student turns on "safety copies on this device". Restoring first saves the current notebook as a restore point.
- **Page history:** `rev` on each page (last 15, at most one per 5 minutes of writing). Stripped from downloaded backups.
- **Sync:** Drive notebooks only. Pages merge one by one (newest edit wins, the other copy goes to Page history); deletions are tombstones kept 60 days; other collections follow the newer copy. Limits: two devices saving within the same second can still overwrite each other (Drive has no compare-and-swap), and subjects, lessons, calendar and grades are not merged item by item.
- **Offline:** Drive notebooks keep an opt-in offline copy; offline edits wait and are merged in on reconnect. A signed-in account can open its notebook offline (its name is remembered in this browser).
- **Encryption:** AES-256-GCM, key from a passphrase (PBKDF2-SHA-256, 310,000 rounds), kept in memory only. Attachments are encrypted too and Drive file names become random. Forgotten passphrase = unrecoverable, by design. Change it by turning encryption off and on.
- Tested by `node tests/remdesk-safety.js` (33 checks: encryption, tampering, merge rules, history, restore points) and, in a real browser, the full flow with a mock Google Drive (sync between two devices, conflicts, deletions, offline edits, reconnect).

## Rounded app and installed-app title bar (2026.12.8)
- On a computer the app is a rounded rectangle (34px) floating in the window with a 12px gap of page colour, so every outer edge is curved, in a browser tab and in the installed app alike. It still fills the window.
- The manifest asks for `window-controls-overlay`. In that mode the page paints its own title bar: `.titlebar` (drag strip, `app-region: drag`) above the rounded app, in the page colour. `appearance.js` keeps `<meta name="theme-color">` (what the window buttons sit on) equal to `--page`, so it follows every theme. Nothing sits under the buttons (`--gt` = title bar height + 2px).
- The window's own outer corners are drawn by the operating system and cannot be changed by a web app.
- Display-mode media queries must be a top-level comma list (a comma inside parentheses is invalid and the whole block is ignored).

## Help & Support (2026.12.11)
- `Help & Support` is its own page (menu, above Profile & Settings). `web/faq.js` holds the FAQ (54 answers in 12 topics, plain text) with search and topic filters; answers can carry a button that opens the page or dialog they describe. Edit the `FAQ` array to add or change answers: each entry is `[topic, question, answer, optional page or "act:name", optional button label]`.
- The support form (`supCat`, `supSubject`, `supMsg`, `supSend`, `supMine`) moved there from Profile & Settings; `help.js` loads "Your requests" when the page opens. The server side (`/api/support`) and the admin Support tab are unchanged.
- When you change a limit or price (file size, Premium price, trash days, restore-point counts), update the matching FAQ answers.

## Premium FREE for 1 year after sign up (2026.12.13)
- Server: every account is Premium for `PREMIUM_FREE_DAYS` (default 365) counted from its own sign-up time (`profiles.created_at`). Accounts created before `PREMIUM_FREE_START` (default 2026-12-16) get their year from that date. Environment variables: `PREMIUM_FREE_DAYS=0` turns the offer off for everyone; `PREMIUM_FREE_SIGNUPS_UNTIL=2027-06-30` stops giving it to accounts created after that date (accounts that already have it keep their year). `/api/me` returns `freeUntil` (that account's end date) while it is on. Accounts upgraded by hand and `PREMIUM_FOR_ALL=true` still work. When a student's year ends they fall back to the free plan; their notebook is never touched.
- App: while `ME.freeUntil` is in the future the menu badges read FREE (otherwise PRO), the upgrade card shows the old price struck through with that student's end date, and the plans page shows FREE / 1 YEAR FREE. No price appears anywhere. When you end the offer for new sign-ups, change the upgrade-card and plans-page wording (search for "1 year FREE") and the Premium FAQ answers.
- The terms text (section 6) still needs a lawyer before payments go live.

## Profile & Settings (2026.12.14)
- `web/settings.js` drives ten sections (markup in `#profile` in `index.html`, styles `.st-*`). Profile fields live in your own notebook storage (`BOOK.profile`: name, school, course, year, bio, avatar, showPublic) and the public name/school/course goes to the server through the existing `syncPublicProfile`. "Let classmates find and message me" is the existing `/api/messages/settings` switch.
- Device-only preferences (writing size, spell check, start page, which reminders show in the bell, page text size, reduced motion, contrast, underlined links) are in `localStorage["remdesk:prefs"]` and applied as attributes on `<html>`. Read them with `stPref("name")`.
- There is no "Friends only" visibility and no "show my study activity" option because RemDesk has no friends list or activity feed; add those server features before adding the controls. Language is English only.
- The profile picture is a 192 px JPEG kept inside `BOOK.profile.avatar`, so it travels with the notebook (and with encryption and backups) and is never uploaded to the server.

## Agreements before sign-up, no email confirmation (2026.12.15)
- Sign-up shows four required agreements (`#consentRow`): Terms of Use, Privacy Notice, Disclaimer, and the Community and Messages rules, plus "I agree to all of the above" (`#aConsent`, which is on only when all four are). `legalPeek` (app.js) opens any document in `#legalM` above the sign-up window. Create account stays disabled until `#aConsent` is ticked. The Disclaimer lives in `legal.js` (`disclaimer`) and shows on `#disclaimer`; like the Terms and Privacy Notice it is a draft for a Philippine lawyer to review.
- Enforcement: the local server rejects registration without `consent: true`; with Supabase the first sign-in records `consent_at` (`/api/me/consent`) and until it is recorded every other request returns `needs_consent`. The record is the date; which version of the documents was accepted is not stored (add a `consent_version` column and send it from the client if you need that).
- Email confirmation: `cloudAuthSubmit` logs the student in right after `signup`; if the server still has Confirm email ON it falls back to the old "check your email" message. Set Confirm email OFF in Supabase. See the admin warning in `docs/SETUP-CLOUD.md`.

## Use one device until Google Drive is live (2026.12.16)
- `window.REMDESK_DRIVE_LIVE` (web/config.js; the build writes it from the environment variable `DRIVE_LIVE=true`, default false) controls everything in `web/localfirst.js`: the banner (`#syncBanner`, hideable for 24 hours per student), the storage window guidance (`lfStorageDialog`: This device first and Recommended, Google Drive "Coming soon" and disabled), the Data safety sync card, and the Help answers (`faq.js` reads the same flag). `pickStore("drive")` also refuses while the flag is false.
- Students who already keep a notebook in Google Drive keep working. To launch Drive: set `DRIVE_LIVE=true`, rebuild (`node scripts/build-pages.mjs`), make sure `GOOGLE_CLIENT_ID` is set on the server, and check the Drive flow once with a real account before announcing it.
- The Disclaimer (section 5) mentions the one-device limit in plain words; edit it when Drive goes live.
