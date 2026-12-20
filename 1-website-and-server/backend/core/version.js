// The single source of truth for "which version is this, what changed, and which database updates does it expect".
// Edit this file for EVERY release (scripts/build-pages.mjs refuses to build if you forget; tests/remdesk-release.js checks it too).
//  1. Bump APP_VERSION and add a new entry at the TOP of RELEASES (newest first).
//  2. If the release needs a database change, add supabase/upgrade-<id>.sql (additive only) and list it in MIGRATIONS (oldest first).
export const APP_VERSION = "2026.12.20";
export const BACKEND_VERSION = APP_VERSION;   // website and API ship together from one repository; the admin screen still shows both, because a stale browser tab can run the old website against the new API

// Every database update the code expects, oldest first. Each file ends by recording its id in app.schema_migrations
// (supabase/schema.sql records all of them for a brand-new database).
export const MIGRATIONS = [
  { id: "2026-12-community-complaints", file: "upgrade-2026-12-community-complaints.sql", note: "Plagiarism and copyright complaints, decision records" },
  { id: "2026-12-admin-suspensions", file: "upgrade-2026-12-admin-suspensions.sql", note: "Pausing community access for a student" },
  { id: "2026-12-admin-alerts-support", file: "upgrade-2026-12-admin-alerts-support.sql", note: "Alerts, announcements, support requests, system issues, page views" },
  { id: "2026-12-release-tracking", file: "upgrade-2026-12-release-tracking.sql", note: "Database update tracking and backup log" },
  { id: "2026-12-messages", file: "upgrade-2026-12-messages.sql", note: "Messages: chats, requests, blocks, message settings, reported-message alerts" }
];

export const RELEASES = [
  { version: "2026.12.20", date: "2026-12-20", title: "A new look", changes: [
    "New look: a blue icon rail with a labelled menu, a light content area, soft rounded cards and a new top bar with search, messages, notifications and your account.",
    "A new greeting card on the dashboard. The dashboard search now lives in the top bar and works on every page.",
    "All themes use the new layout and keep their own colours. The login window and charts follow the theme."
  ], migrations: [] },
  { version: "2026.12.19", date: "2026-12-20", title: "RemDesk for Windows download", changes: [
    "New \"RemDesk for Windows\" page with install steps, your RemDesk address to copy, and an optional file fingerprint check.",
    "Windows PCs see a dismissible \"Get RemDesk for Windows\" card on the dashboard. It is hidden in the Windows app itself, on phones and Macs, and for 30 days after you hide it.",
    "Also reachable from Profile & Settings > About RemDesk."
  ], migrations: [] },
  { version: "2026.12.18", date: "2026-12-20", title: "Eight new themes", changes: [
    "New themes in Profile & Settings > Appearance: Lavender, Mint, Rose and Latte (light), and Aurora, Neon, Graphite and Ember (dark).",
    "Your profile picture circle now follows the theme colour."
  ], migrations: [] },
  { version: "2026.12.17", date: "2026-12-19", title: "Text encoding clean-up", changes: [
    "Fixed garbled characters that appeared in place of dashes, dots, quotes, the peso sign and ticks, by restoring the website files with correct UTF-8 text.",
    "Fixed the warning sign in the \"Unable to save: you are offline\" message.",
    "Phones and tablets: the header no longer drifts apart on short pages, and the floating Notebook button no longer covers the last lines of a page."
  ], migrations: [] },
  { version: "2026.12.16", date: "2026-12-18", title: "Use one device until Google Drive is live", changes: [
    "A banner on every page tells students to use RemDesk on one device: the notebook is saved on that device only and does not appear on other phones or computers until Google Drive storage goes live. It offers Download a backup and Why?, and can be hidden for a day.",
    "Right after sign-up the storage window asks students to save on This device for now. This device is Recommended and listed first; Google Drive shows Coming soon and cannot be picked.",
    "Help, Data safety and the Disclaimer explain the one-device limit. Students who already keep a notebook in Google Drive are not affected.",
    "One setting turns it all off when Drive goes live: REMDESK_DRIVE_LIVE in config.js (build variable DRIVE_LIVE=true)."
  ], migrations: [] },
  { version: "2026.12.15", date: "2026-12-17", title: "Agreements before sign-up, no email confirmation", changes: [
    "Before creating an account, students must read and tick four agreements: Terms of Use (the terms and conditions), Privacy Notice, Disclaimer and the Community and Messages rules. Each opens in a reader on top of the sign-up window, and Create account stays off until all are ticked.",
    "New Disclaimer page (also linked in the footer, the login window and Profile & Settings → About). It is a draft for lawyer review, like the Terms and Privacy Notice.",
    "No email confirmation: a new student is logged in straight after signing up. For the live site, turn Confirm email OFF in Supabase (Authentication > Providers > Email) and read the admin warning in docs/SETUP-CLOUD.md.",
    "The server still refuses to let an account be used until the agreements are on record, and the messages now name all three documents."
  ], migrations: [] },
  { version: "2026.12.14", date: "2026-12-16", title: "New Profile & Settings", changes: [
    "Profile & Settings is rebuilt with ten sections: Profile, Account & Security, Appearance, Notebook Preferences, Notifications, Storage & Data, Privacy & Community, Subscription & Billing, Accessibility and About RemDesk.",
    "Profile saves automatically and adds year level, a profile picture (kept with your notebook, visible only to you) and a Reset button. The Community switch turns Messages on or off, and 'Show my school and course' controls what classmates see on your posts.",
    "New preferences saved on the device: writing text size, spell check, start page, which reminders appear in the bell, page text size, reduced motion, higher contrast and underlined links.",
    "Four new Help answers about the new settings."
  ], migrations: [] },
  { version: "2026.12.13", date: "2026-12-16", title: "1 year FREE after sign up", changes: [
    "Premium is now FREE for 1 year counted from each person's own sign-up day (not one shared end date). Accounts made before 16 December 2026 get their year from that day.",
    "The upgrade card, plans page, Help answers and Terms wording say 1 year FREE after sign up; guests see Sign up: 1 year FREE, and each student sees their own end date.",
    "Server settings: PREMIUM_FREE_DAYS (default 365, 0 turns the offer off), PREMIUM_FREE_START, PREMIUM_FREE_SIGNUPS_UNTIL (stop offering it to new sign-ups). PREMIUM_FREE_UNTIL is no longer used."
  ], migrations: [] },
  { version: "2026.12.12", date: "2026-12-15", title: "Premium is FREE for 1 year", changes: [
    "Premium is FREE for 1 year for every account (until 16 December 2027): Attachments, Calendar, Recently Deleted, complete reviewers, mock examinations and publishing in the Community are all on. Menu badges say FREE instead of PRO.",
    "Prices removed from the app: the plans page says FREE and 1 YEAR FREE, and the upgrade card shows the old price (P75) struck through with 1 year FREE. The Help answers and the Terms wording were updated to match.",
    "To end or change the offer, set PREMIUM_FREE_UNTIL on the server to off or to a date. Accounts you upgraded by hand keep their own plan."
  ], migrations: [] },
  { version: "2026.12.11", date: "2026-12-14", title: "Help & Support", changes: [
    "New Help & Support page in the menu: a searchable FAQ (54 answers across 12 topics) covering every part of RemDesk, with the support form below it.",
    "The Get help form moved out of Profile & Settings to the Help & Support page. Existing support requests and replies are unchanged and still appear under Your requests."
  ], migrations: [] },
  { version: "2026.12.10", date: "2026-12-14", title: "New app icon", changes: [
    "New RemDesk book icon for the browser tab, the installed app, the phone home screen and the Windows desktop app."
  ], migrations: [] },
  { version: "2026.12.9", date: "2026-12-14", title: "RemDesk for Windows", changes: [
    "RemDesk can now be installed as a Windows desktop app (an installer you download). It opens this same site in its own window, with the same rounded look and title bar."
  ], migrations: [] },
  { version: "2026.12.8", date: "2026-12-13", title: "Rounded app and blended title bar", changes: [
    "The app is a rounded rectangle floating in the window with a small gap around it, so every outer edge is curved (browser tab and installed app).",
    "In the installed app the minimise, maximise and close buttons sit on a title bar in the page colour that follows your theme, and you can drag the window by it. Nothing hides under the buttons."
  ], migrations: [] },
  { version: "2026.12.7", date: "2026-12-13", title: "Installed app window", changes: [
    "The installed app's minimise, maximise and close buttons now blend into the app: the title bar is painted in the same colour as the frame around your notebook, follows your theme and chosen background colour, and you can drag the window by it.",
    "In the installed app the screen has curved edges all round, with a soft frame showing around it.",
    "No content hides under the window buttons any more: the screen starts below the title bar."
  ], migrations: [] },
  { version: "2026.12.6", date: "2026-12-13", title: "Fits the browser, no background pictures", changes: [
    "The app now fills the whole browser window on a computer: no outer frame or margin. The menu and the page area scroll on their own, so nothing is cut off at any window size.",
    "Background pictures were removed. The frame colour choice stays; a picture saved by an older version is deleted from the device when the app opens.",
    "The Privacy and Terms links now sit at the end of the page area so they stay reachable."
  ], migrations: [] },
  { version: "2026.12.5", date: "2026-12-13", title: "Data safety", changes: [
    "New Data safety page: automatic restore points, page history, sync across devices, storage monitor, offline copy and optional encryption.",
    "Restore points: about one a day (last 7) plus your own, kept on the device; restoring first saves a restore point of the current notebook so it can be undone.",
    "Page history: every page keeps its earlier versions (about every 5 minutes of writing, last 15); open a page and press History to restore one.",
    "Sync (Google Drive notebooks): RemDesk checks Drive every minute and when you return to the tab, merges changes page by page, keeps the losing copy of a conflict in Page history, and remembers deleted pages so they do not come back.",
    "Offline: a Google Drive notebook can keep an offline copy on the device (opt in); edits made offline upload and merge when you reconnect. Device notebooks already worked offline.",
    "Storage monitor: notebook size, largest files, browser storage and Google Drive space, with a warning at 80 percent (browser) or 90 percent (Drive).",
    "Encryption (optional): AES-256-GCM with a passphrase that never leaves the device; covers the notebook, attached files, restore points and downloaded backups. A forgotten passphrase cannot be recovered."
  ], migrations: [] },
  { version: "2026.12.4", date: "2026-12-12", title: "Install RemDesk as an app", changes: [
    "RemDesk can be installed on Windows (Edge or Chrome), Mac, Chromebook and Android: its own window, Start menu and taskbar icon.",
    "Offline start: the app screens open without a connection. Notebook, messages and the community still need their own storage or the server.",
    "The saved copy never includes API calls, messages, tokens or notebook content, and an online visit always loads the newest version."
  ], migrations: [] },
  { version: "2026.12.3", date: "2026-12-12", title: "Messages", changes: [
    "Messages is now real: one-to-one text chats between students, replacing the sample-data preview.",
    "Off by default. A student turns messages on in Message settings; only students who did can be found or messaged.",
    "A first message is a request the other student must accept (or answer). Block, report and delete-my-message are built in.",
    "Reported chats and threats to life reach the admin Alerts tab; serious threats are never delivered. Paused students cannot use Messages."
  ], migrations: ["2026-12-messages"] },
  { version: "2026.12.2", date: "2026-12-11", title: "Release tracking and safer upgrades", changes: [
    "Admin > Overview > Releases and recovery: website and backend versions, update history, database updates applied or pending, backup log.",
    "Download a backup of the server data, check a backup file against the live database, and record that Supabase's own backup was checked.",
    "Rollback and upgrade steps written down in docs/RELEASING.md; an automated check refuses upgrade scripts that delete data."
  ], migrations: ["2026-12-release-tracking"] },
  { version: "2026.12.1", date: "2026-12-11", title: "Admin tabs, alerts, announcements, support; bigger Notebook", changes: [
    "Admin page split into Overview, Reports, Alerts, Announcements and Support tabs.",
    "Threat detection for community posts, comments and Messages; held posts; breach and free-plan abuse alerts.",
    "Announcements on the student dashboard; Get help on My Profile; web analytics.",
    "The Notebook editor now fills the app to the right of the sidebar."
  ], migrations: ["2026-12-admin-alerts-support"] },
  { version: "2026.12.0", date: "2026-12-01", approx: true, title: "Baseline", changes: [
    "Everything built before release tracking existed: notebook, subjects, community, grade tracker, study tools, admin overview, suspensions and complaints."
  ], migrations: ["2026-12-community-complaints", "2026-12-admin-suspensions"] }
];
