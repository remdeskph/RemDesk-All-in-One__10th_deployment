// Server checks for Messages. Run:  node tests/remdesk-messages.js
// Uses the real API core with the in-memory store and a stand-in for sign-in, so no network or database is needed.
import { createApp } from "../backend/core/app.js";
import { MemoryStore } from "../backend/core/store-memory.js";

let pass = 0, fail = 0;
const ok = (cond, name, extra = "") => { if (cond) pass++; else { fail++; console.log("FAIL:", name, extra); } };
const store = new MemoryStore();
const ADMIN = "admin@test.local";
const people = {};   // token -> identity
const mk = (key, name, email) => { const id = crypto.randomUUID(); people[key] = { id, email: email || key + "@test.local", emailVerified: true, name, consentAt: 1, aal: "aal1" }; return id; };
const auth = { async verify(token) { return people[token] || null; } };
const handle = createApp({ store, auth, env: { ADMIN_EMAIL: ADMIN, ALLOWED_ORIGINS: "http://localhost" } });
const call = async (who, method, path, body) => {
  const r = await handle(new Request("http://localhost" + path, { method, headers: { authorization: "Bearer " + who, "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) }), { ip: "1.1.1.1" });
  let d = {}; try { d = await r.json(); } catch {} return { s: r.status, d };
};
const A = mk("ana", "Ana"), B = mk("ben", "Ben"), C = mk("cy", "Cy"), D = mk("dee", "Dee"); mk("admin", "Admin", ADMIN);
for (const k of ["ana", "ben", "cy", "dee", "admin"]) await call(k, "GET", "/api/me").catch(() => {});   // creates the profiles
await store.update("profiles", { eq: { id: A } }, { pub_name: "Ana Reyes", pub_show: true, pub_school: "Visayas State", pub_course: "BS Nursing" });

// ---- off by default ----
let r = await call("ana", "GET", "/api/messages/settings"); ok(r.s === 200 && r.d.open === false, "messages are off by default", JSON.stringify(r));
r = await call("ana", "POST", "/api/messages/conversations", { to: B, text: "hi" }); ok(r.s === 403 && r.d.code === "off", "cannot send while my messages are off", JSON.stringify(r));
r = await call("ana", "POST", "/api/messages/settings", { open: "yes" }); ok(r.s === 400, "settings need a real boolean");
for (const k of ["ana", "ben", "cy"]) { r = await call(k, "POST", "/api/messages/settings", { open: true }); ok(r.s === 200 && r.d.open === true, "turn on " + k); }
r = await call("ana", "POST", "/api/messages/conversations", { to: D, text: "hi" }); ok(r.s === 403 && r.d.code === "paused", "cannot message someone with messages off", JSON.stringify(r));

// ---- find people ----
r = await call("ben", "GET", "/api/messages/people?q=ana"); ok(r.s === 200 && r.d.people.length === 1 && r.d.people[0].name === "Ana Reyes" && r.d.people[0].school === "Visayas State", "find a student who turned messages on", JSON.stringify(r));
r = await call("ben", "GET", "/api/messages/people?q=dee"); ok(r.d.people.length === 0, "a student with messages off is not findable");
r = await call("ben", "GET", "/api/messages/people?q=a"); ok(r.d.people.length === 0, "one letter is not a search");
r = await call("ana", "GET", "/api/messages/people?q=ana"); ok(r.d.people.length === 0, "you do not find yourself");
r = await call("ana", "GET", "/api/messages/people?q=%25%2A"); ok(r.s === 200 && r.d.people.length === 0, "wildcard characters are harmless");
ok(!JSON.stringify((await call("ben", "GET", "/api/messages/people?q=ana")).d).includes("@"), "search never returns an email address");

// ---- request flow ----
r = await call("ana", "POST", "/api/messages/conversations", { to: B, text: "Hi Ben! Want to study together?" }); ok(r.s === 201 && r.d.conversationId, "start a chat", JSON.stringify(r));
const CID = r.d.conversationId;
r = await call("ana", "POST", `/api/messages/conversations/${CID}/send`, { text: "Hello?" }); ok(r.s === 403 && r.d.code === "waiting", "sender gets ONE message until accepted", JSON.stringify(r));
r = await call("ben", "GET", "/api/messages/conversations"); ok(r.d.conversations.length === 1 && r.d.conversations[0].incoming === true && r.d.conversations[0].unread === 1 && r.d.conversations[0].other.name === "Ana Reyes", "recipient sees a request", JSON.stringify(r.d));
r = await call("ben", "GET", "/api/messages/unread"); ok(r.d.requests === 1 && r.d.unread === 0, "request counted separately from unread", JSON.stringify(r.d));
r = await call("ana", "POST", `/api/messages/conversations/${CID}/accept`, {}); ok(r.s === 400, "the sender cannot accept their own request");
r = await call("cy", "GET", `/api/messages/conversations/${CID}`); ok(r.s === 404, "a stranger cannot open someone else's chat");
r = await call("cy", "POST", `/api/messages/conversations/${CID}/send`, { text: "intruder" }); ok(r.s === 404, "a stranger cannot send into a chat");
r = await call("ben", "POST", `/api/messages/conversations/${CID}/accept`, {}); ok(r.s === 200 && r.d.status === "active", "accept");
r = await call("ana", "POST", `/api/messages/conversations/${CID}/send`, { text: "Great, thanks!" }); ok(r.s === 201, "after accepting, the sender can write", JSON.stringify(r));
r = await call("ben", "GET", `/api/messages/conversations/${CID}`); ok(r.s === 200 && r.d.messages.length === 2 && r.d.messages[0].mine === false && r.d.state.ok, "open the thread", JSON.stringify(r.d));
r = await call("ben", "GET", "/api/messages/unread"); ok(r.d.unread === 0 && r.d.requests === 0, "opening a chat marks it read", JSON.stringify(r.d));
r = await call("ben", "POST", `/api/messages/conversations/${CID}/send`, { text: "See you at the library" }); ok(r.s === 201, "recipient replies");
r = await call("ana", "GET", "/api/messages/unread"); ok(r.d.unread === 1, "sender has one unread reply", JSON.stringify(r.d));
r = await call("ana", "GET", `/api/messages/conversations/${CID}?peek=1`); r = await call("ana", "GET", "/api/messages/unread"); ok(r.d.unread === 1, "peeking does not mark read");

// ---- reply accepts a request ----
r = await call("cy", "POST", "/api/messages/conversations", { to: A, text: "Hey Ana" }); const CID2 = r.d.conversationId; ok(r.s === 201, "second request");
r = await call("ana", "POST", `/api/messages/conversations/${CID2}/send`, { text: "Hi Cy!" }); ok(r.s === 201 && r.d.status === "active", "replying to a request accepts it", JSON.stringify(r));
r = await call("cy", "POST", `/api/messages/conversations/${CID2}/send`, { text: "yay" }); ok(r.s === 201, "and then both can write");

// ---- decline is quiet ----
r = await call("ben", "POST", "/api/messages/conversations", { to: C, text: "Hi Cy" }); const CID3 = r.d.conversationId;
r = await call("cy", "POST", `/api/messages/conversations/${CID3}/decline`, {}); ok(r.s === 200 && r.d.status === "declined", "decline");
r = await call("cy", "GET", "/api/messages/conversations"); ok(!r.d.conversations.some(c => c.id === CID3), "a declined request disappears for the recipient");
r = await call("ben", "POST", `/api/messages/conversations/${CID3}/send`, { text: "pls?" }); ok(r.s === 403 && !/declin/i.test(r.d.error), "the sender cannot keep writing and is not told it was declined", JSON.stringify(r));
r = await call("ben", "POST", "/api/messages/conversations", { to: C, text: "again" }); ok(r.s === 403, "no re-requesting after a decline");

// ---- text rules ----
r = await call("ana", "POST", `/api/messages/conversations/${CID}/send`, { text: "   " }); ok(r.s === 400, "empty message refused");
r = await call("ana", "POST", `/api/messages/conversations/${CID}/send`, { text: "x".repeat(1001) }); ok(r.s === 400, "over 1000 characters refused");
r = await call("ana", "POST", `/api/messages/conversations/${CID}/send`, { text: { a: 1 } }); ok(r.s === 400, "non-text refused");
r = await call("ana", "POST", `/api/messages/conversations/${CID}/send`, { text: "click javascript:alert(1)" }); ok(r.s === 400, "code-running links refused");
r = await call("ana", "POST", `/api/messages/conversations/${CID}/send`, { text: "<img src=x onerror=alert(1)>" }); ok(r.s === 201, "markup is accepted as plain text (the page only ever shows text)");
r = await call("ben", "GET", `/api/messages/conversations/${CID}`); ok(r.d.messages.some(m => m.text === "<img src=x onerror=alert(1)>"), "markup is stored unchanged, never interpreted");

// ---- safety scan ----
r = await call("ana", "POST", `/api/messages/conversations/${CID}/send`, { text: "I am going to kill you tomorrow" }); ok(r.s === 202 && r.d.held === true && /not sent/i.test(r.d.message), "a death threat is held", JSON.stringify(r));
r = await call("ben", "GET", `/api/messages/conversations/${CID}`); ok(!r.d.messages.some(m => /kill/.test(m.text)), "a held message is never shown to the recipient");
r = await call("ana", "GET", `/api/messages/conversations/${CID}`); ok(r.d.messages.some(m => m.status === "held"), "the sender still sees it, marked held");
let al = await store.select("alerts", {}); ok(al.some(a => a.kind === "threat" && a.source === "message" && a.user_id === A && a.level === "critical"), "an admin alert is raised for the threat");
r = await call("ana", "POST", "/api/messages/conversations", { to: C, text: "someone should shoot up the school" }); ok(r.s === 201 || r.s === 403 || r.s === 202, "watch-level wording does not crash");
al = await store.select("alerts", {}); ok(al.some(a => a.level === "watch" && a.source === "message"), "worrying wording raises a watch alert");

// ---- delete my message ----
r = await call("ben", "POST", "/api/messages/conversations/" + CID + "/send", { text: "oops wrong chat" }); const mid = r.d.item.id;
r = await call("ana", "POST", `/api/messages/conversations/${CID}/messages/${mid}/delete`, {}); ok(r.s === 403, "cannot delete someone else's message");
r = await call("ben", "POST", `/api/messages/conversations/${CID}/messages/${mid}/delete`, {}); ok(r.s === 200, "delete my own message");
r = await call("ana", "GET", `/api/messages/conversations/${CID}`); const gone = r.d.messages.find(m => m.id === mid); ok(gone && gone.status === "removed" && gone.text === "", "it shows as deleted for the other side, text gone", JSON.stringify(gone));
ok(!(await store.select("messages", { eq: { id: mid } }))[0].body, "the text is erased from the database");

// ---- report ----
r = await call("ben", "POST", `/api/messages/conversations/${CID}/report`, { reason: "x" }); ok(r.s === 400, "a report needs a reason");
r = await call("ben", "POST", `/api/messages/conversations/${CID}/report`, { reason: "She keeps sending me strange messages" }); ok(r.s === 201, "report a chat", JSON.stringify(r));
al = await store.select("alerts", { eq: { kind: "message_report" } }); ok(al.length === 1 && al[0].user_id === A && al[0].target_id === CID && al[0].excerpt.includes("Great, thanks!"), "the report reaches the admin Alerts with the latest messages", JSON.stringify(al));
r = await call("admin", "GET", "/api/admin/alerts?kind=message_report"); ok(r.s === 200 && r.d.alerts.length === 1 && r.d.alerts[0].user.id === A, "admin sees it under the new kind", JSON.stringify(r.s));
r = await call("ana", "GET", "/api/admin/alerts"); ok(r.s === 403, "students cannot read alerts");

// ---- block ----
r = await call("ben", "POST", `/api/messages/block/${A}`, {}); ok(r.s === 200 && r.d.blocked === true, "block");
r = await call("ana", "POST", `/api/messages/conversations/${CID}/send`, { text: "hello??" }); ok(r.s === 403 && !/block/i.test(r.d.error), "the blocked student cannot send and is not told they are blocked", JSON.stringify(r));
r = await call("ben", "POST", `/api/messages/conversations/${CID}/send`, { text: "hello" }); ok(r.s === 403 && r.d.code === "blocked_by_me", "the blocker cannot send either until unblocking");
r = await call("ana", "GET", "/api/messages/people?q=ben"); ok(r.d.people.length === 0, "a blocked student cannot find the blocker");
r = await call("ben", "GET", "/api/messages/people?q=ana"); ok(r.d.people.length === 0, "the blocker does not find them either");
r = await call("ben", "GET", "/api/messages/settings"); ok(r.d.blocked.length === 1 && r.d.blocked[0].id === A, "blocked list is shown in settings");
r = await call("ben", "POST", `/api/messages/block/${A}`, {}); ok(r.s === 200, "blocking twice is fine");
r = await call("ben", "POST", `/api/messages/unblock/${A}`, {}); ok(r.s === 200 && r.d.blocked === false, "unblock");
r = await call("ben", "POST", `/api/messages/conversations/${CID}/send`, { text: "ok we are good" }); ok(r.s === 201, "chat works again after unblocking");
r = await call("ben", "POST", `/api/messages/block/${B}`, {}); ok(r.s === 400, "cannot block yourself");

// ---- turning messages off pauses chats; suspension ----
await call("ben", "POST", "/api/messages/settings", { open: false });
r = await call("ana", "POST", `/api/messages/conversations/${CID}/send`, { text: "still there?" }); ok(r.s === 403 && r.d.code === "paused", "turning messages off pauses existing chats");
r = await call("ben", "GET", `/api/messages/conversations/${CID}`); ok(r.s === 200, "history stays readable while paused");
await call("ben", "POST", "/api/messages/settings", { open: true });
await store.update("profiles", { eq: { id: A } }, { suspended: true, suspended_until: 0, suspend_reason: "test" });
r = await call("ana", "GET", "/api/messages/conversations"); ok(r.s === 403 && r.d.code === "account_suspended", "a paused student cannot use Messages", JSON.stringify(r));
r = await call("ben", "GET", "/api/messages/people?q=ana"); ok(r.d.people.length === 0, "a paused student cannot be found");
r = await call("ben", "POST", `/api/messages/conversations/${CID}/send`, { text: "you there" }); ok(r.s === 403, "and cannot be messaged");
await store.update("profiles", { eq: { id: A } }, { suspended: false });

// ---- auth, ids, limits ----
r = await handle(new Request("http://localhost/api/messages/conversations", { method: "GET" }), {}); ok(r.status === 401, "signed-out requests are refused");
r = await call("ana", "GET", "/api/messages/conversations/not-a-uuid"); ok(r.s === 404 || r.s === 400, "bad id refused");
r = await call("ana", "POST", "/api/messages/conversations", { to: "nope", text: "x" }); ok(r.s === 400, "bad recipient refused");
r = await call("ana", "POST", "/api/messages/conversations", { to: A, text: "x" }); ok(r.s === 400, "cannot message yourself");
r = await call("ana", "POST", "/api/messages/conversations", { to: crypto.randomUUID(), text: "x" }); ok(r.s === 404, "unknown student refused");
let lim = 0; for (let i = 0; i < 70; i++) { const x = await call("ana", "POST", `/api/messages/conversations/${CID2}/send`, { text: "spam " + i }); if (x.s === 429) { lim++; break; } } ok(lim === 1, "sending too fast is rate limited");
// the old preview endpoint still works for anything that calls it
r = await call("cy", "POST", "/api/safety/message-check", { text: "hello", to: "x" }); ok(r.s === 200 && r.d.held === false, "legacy message-check still answers");

console.log(`\nMessages server checks: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
