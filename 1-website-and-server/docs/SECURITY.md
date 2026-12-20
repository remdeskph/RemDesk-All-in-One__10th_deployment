# RemDesk security: design, what is tested, and what is not

## Layers (outside in)
1. **Cloudflare**: HTTPS only, WAF rate limit on `/api/*`, strict headers on every page (CSP with no inline script; WebAssembly compilation is permitted only for the OCR engine, no framing, nosniff, opener policy, HSTS).
2. **Same-origin API** (Pages Function): checks method, Origin (cross-site writes refused), JSON content-type and size, then the identity (verified live with Supabase; admin checks never use a cache), email confirmed, consent given, role, then per-student limits. Errors are generic. Admin actions are audit-logged.
3. **Supabase Auth**: email confirmation, password rules, optional two-step verification (required for the admin with `ADMIN_REQUIRE_MFA=true`), Google via PKCE, rate limits.
4. **Database**: private `app` schema, row level security forced with no policies, no privileges for public roles, check constraints (lengths, no code-running links), append-only audit log. Only the server-side service key can touch it.
5. **Browser**: student text is only ever inserted as text; links are never clickable without a confirmation screen; the sign-in code builds no HTML.
6. **Data minimisation**: notebooks live on the student's device or Google Drive, never on the server.

## Tested (automated, 8 suites)
Forged / truncated / oversized tokens; unconfirmed email and admin-email squatting; role and plan mass-assignment; every admin endpoint vs student and anonymous; other students' posts, comments and shares; cross-site requests and CORS; prototype pollution; nested and oversized bodies; path traversal; SQL-looking and filter-injection input (and proof that attacker text never reaches a database query); code-running links in every text field; HTML in posts and comments; headers and CSP; session refresh, sign-out and revocation; Google PKCE and forged return links; reset-link and error-link handling; admin two-step verification; failure of the database or login service (generic 503, no leaks); schema static checks (RLS forced, no policies, no grants to public roles); no secrets in the website; zero third-party backend dependencies.

## NOT verified here (needs your real accounts)
- The tests use a **stand-in** for Supabase that speaks its protocol. Real behaviour (RLS enforcement, CORS, email delivery, Google, MFA) must be confirmed with `supabase/verify-lockdown.sql` and the smoke test in `docs/SETUP-CLOUD.md`.
- No third-party penetration test has been done. Before real students use it, consider one.
- Google Drive was only tested against simulations.

## Known limits and residual risks
- **Tokens** are kept in the browser's local storage (like most web apps). The strict CSP makes script injection very hard, but a browser extension or malware on a student's device can still read them.
- **A signed-out token** can be accepted for up to 5 seconds on ordinary student calls (a deliberate cache); admin calls are always checked live.
- **No CAPTCHA** on sign-up yet; add Cloudflare Turnstile before launch to slow bot sign-ups.
- **Search and topics** read a bounded window of recent posts in code (safe, but not built for very large communities).
- **Rate limits** use fixed windows (a burst at a window edge can reach about twice the limit).
- **Admin = one email.** Protect that mailbox with two-step verification too. Create the admin account first (see setup), because whoever registers an address first controls its password until it is reset.
- **Posts are visible to all signed-in students.** Students are told not to share contact details; moderation is reactive (reports), not automatic.
- **Legal review** of the Terms, Privacy Notice and handling of students under 18 is still required.

## If something goes wrong
Rotate the service key; revoke sessions in Supabase; set `PREMIUM_FOR_ALL` off; remove content from Admin > Community moderation; check Admin audit log (`app.audit_log`); notify affected students as the Data Privacy Act requires (get legal advice on timelines).


## Phase 2 Intelligence notes
- AI provider keys are stored only in per-account `sessionStorage` in the active browser tab and are sent directly to the selected AI provider. They are not sent to RemDesk API endpoints. This is a convenience for private-device testing, not a hardened long-term secret vault; do not enter keys on shared devices.
- Selected note text is sent only after the student selects notes and starts an AI action. The UI states that only selected notes are included.
- OCR uses Tesseract.js in the browser. The image is processed client-side; extracted text is saved to the student's chosen storage.
- PowerPoint generation uses PptxGenJS in the browser.
- The CSP trusts **no third-party CDN** for scripts: the PowerPoint and OCR libraries are served from `web/vendor/` by RemDesk itself. It permits `'wasm-unsafe-eval'` (lets the OCR engine compile WebAssembly; it does not allow `eval()` or inline script) and direct HTTPS requests to OpenAI, Anthropic and Google Gemini, but only when the student starts an AI request. Those provider origins still widen where a compromised page could send data, so AI keys are tab-only (sessionStorage) and AI use is opt-in. Vendored libraries must be updated by hand when security fixes are released.
- A future production version should consider a dedicated provider proxy with strict per-user authentication, rate limits, spend limits and explicit key-management controls, or continue to use ephemeral client-side keys with clear user disclosure. Never store plaintext API keys in the RemDesk database.
