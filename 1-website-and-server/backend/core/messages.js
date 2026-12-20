// RemDesk Messages: one-to-one, TEXT-ONLY chats between students. Runs unchanged in Node and on Cloudflare Pages Functions.
//
// Safeguards (students may be minors, see docs/IMPLEMENTATION_PLAN.md section 6):
//   * Messages are OFF for everyone until the student turns them on (Message settings). Nobody can be messaged, or found by name, before that.
//   * A first message is only a REQUEST. The other student sees it under Requests and must accept (or reply) before a conversation opens.
//     Until then the sender can send that one message and nothing more. Declining is quiet: the sender is not told.
//   * Block (either side, any time) and Report. A report sends the latest messages to the admin Alerts tab as evidence.
//   * Every message is scanned on the server for threats to life (safety.js). A serious hit is NOT delivered: it is kept as "held", only the
//     sender sees it, and an admin alert is raised. Worrying wording is delivered, and an alert is raised for an admin to read.
//   * Plain text only (see ../community.js cleanText): no HTML, no files, no pictures. Links that run code are refused; the page shows web
//     addresses as text with a "You are leaving RemDesk" confirmation.
//   * Paused (suspended) students cannot use Messages. Rate limits apply to starting chats, sending, searching and reporting.
//   * Admins cannot browse conversations. They only see what a student reports, and what the scanner flags.
import { err, json, readJson, isUuid } from "./http.js";
import { cleanText, linkProblem } from "../community.js";
import { StoreError } from "./errors.js";

const MAX_TEXT = 1000, PAGE = 60, MAX_CHATS = 100;
export const HELD_NOTE = "This message was not sent. A moderator will look at it. If you are in trouble or someone is in danger, tell a teacher, a parent or call 911 right now.";
const GENERIC = "Messages can’t be sent in this chat right now.";
const intParam = (v, d = 0) => { if (v === null || v === undefined || v === "") return d; const n = Number(v); return Number.isFinite(n) && Number.isInteger(n) && n >= 0 && n < 1e15 ? n : d; };
const oneLine = s => String(s).replace(/\s+/g, " ").trim();

export function createMessages({ store, user, noSuspended, isSuspended, limited, now, extras }) {
  const bad = (msg, code) => json(400, { error: msg, ...(code ? { code } : {}) });
  const nameOf = pr => (pr && (pr.pub_name || pr.name)) || "Student";   // the same display name Community uses
  const person = pr => pr ? { id: pr.id, name: nameOf(pr), school: pr.pub_show ? pr.pub_school || "" : "", course: pr.pub_show ? pr.pub_course || "" : "" } : { id: "", name: "Former student", school: "", course: "" };
  const profile = async id => isUuid(id) ? (await store.select("profiles", { eq: { id }, limit: 1 }))[0] || null : null;
  const isOpen = async id => { const r = (await store.select("dm_settings", { eq: { user_id: id }, limit: 1 }))[0]; return !!(r && r.open); };
  const blockedBy = async (blocker, blocked) => (await store.select("message_blocks", { eq: { blocker_id: blocker, blocked_id: blocked }, limit: 1 })).length > 0;
  const pairOf = (a, b) => { a = String(a).toLowerCase(); b = String(b).toLowerCase(); return a < b ? [a, b] : [b, a]; };
  const otherOf = (c, me) => c.user_a === me.id ? c.user_b : c.user_a;
  const readKey = (c, me) => c.user_a === me.id ? "read_a" : "read_b";

  async function getConv(id, me) {
    const c = isUuid(id) ? (await store.select("conversations", { eq: { id }, limit: 1 }))[0] : null;
    if (!c || (c.user_a !== me.id && c.user_b !== me.id)) throw err(404, "That chat is not available.");
    return c;
  }

  // Can `me` send a message in this chat right now? (c may be null for a chat that does not exist yet.)
  async function sendState(c, me, other) {
    if (!other) return { ok: false, code: "gone", note: "This student is no longer available." };
    const [mine, theirs, iBlocked, theyBlocked] = await Promise.all([isOpen(me.id), isOpen(other.id), blockedBy(me.id, other.id), blockedBy(other.id, me.id)]);
    if (iBlocked) return { ok: false, code: "blocked_by_me", note: "You blocked " + nameOf(other) + ". Unblock to chat again." };
    if (theyBlocked) return { ok: false, code: "unavailable", note: GENERIC };   // never tell someone they were blocked
    if (!mine) return { ok: false, code: "off", note: "Turn on messages in Message settings to send." };
    if (isSuspended(other)) return { ok: false, code: "unavailable", note: GENERIC };
    if (!theirs) return { ok: false, code: "paused", note: nameOf(other) + " has paused messages." };
    if (c) {
      const iStarted = c.initiator === me.id;
      if (c.status === "pending" && iStarted) {
        const sent = await store.select("messages", { eq: { conversation_id: c.id, sender_id: me.id }, ne: { status: "removed" }, limit: 2 });
        if (sent.length >= 1) return { ok: false, code: "waiting", note: "Waiting for " + nameOf(other) + " to accept your request." };
      }
      if (c.status === "declined" && iStarted) return { ok: false, code: "unavailable", note: GENERIC };
    }
    return { ok: true };
  }

  // Checks the text only (no database writes), so a refused message never leaves an empty chat behind.
  function checkText(raw) {
    const text = cleanText(raw, MAX_TEXT);
    if (text === null) return { res: bad("Messages must be plain text of up to " + MAX_TEXT.toLocaleString("en-US") + " characters.") };
    if (!text) return { res: bad("Write something first.") };
    const lp = linkProblem(text); if (lp) return { res: bad(lp) };
    return { text };
  }

  // Stores one message in chat c (already created) and updates the chat. Scans first: a serious threat is held and never delivered.
  async function deliver(c, me, other, text) {
    if (await limited("msgsend:" + me.id, 60, 6e5)) throw err(429, "You are sending messages too fast. Wait a moment and try again.");
    const id = crypto.randomUUID(), sc = await extras.screen({ text, userId: me.id, source: "message", targetId: id, extra: "To: " + nameOf(other) }), t = now();
    await store.insert("messages", { id, conversation_id: c.id, sender_id: me.id, body: text, status: sc.hold ? "held" : "sent", created_at: t });
    if (sc.hold) return json(202, { held: true, message: HELD_NOTE, item: { id, mine: true, text, ts: t, status: "held" } });
    const reopen = c.initiator !== me.id && c.status !== "active";   // answering a request accepts it
    await store.update("conversations", { eq: { id: c.id } }, { last_at: t, last_text: oneLine(text).slice(0, 100), last_from: me.id, updated_at: t, [readKey(c, me)]: t, ...(reopen ? { status: "active" } : {}) });
    return json(201, { item: { id, mine: true, text, ts: t, status: "sent" }, status: reopen ? "active" : c.status });
  }

  // Everything the chat list and the unread badge need, for one student.
  async function listFor(me) {
    const [a, b, blocks] = await Promise.all([
      store.select("conversations", { eq: { user_a: me.id }, order: ["updated_at", "desc"], limit: MAX_CHATS }),
      store.select("conversations", { eq: { user_b: me.id }, order: ["updated_at", "desc"], limit: MAX_CHATS }),
      store.select("message_blocks", { eq: { blocker_id: me.id } })]);
    const mineBlocks = new Set(blocks.map(x => x.blocked_id));
    const rows = [...a, ...b].filter(c => c.initiator === me.id ? true : (c.status !== "declined" && c.last_at > 0)).sort((x, y) => (y.last_at || y.created_at) - (x.last_at || x.created_at)).slice(0, MAX_CHATS);   // the other side never sees a declined request, or one whose message was held
    const profs = rows.length ? await store.select("profiles", { in: { id: [...new Set(rows.map(c => otherOf(c, me)))] } }) : [];
    const unread = new Map();
    await Promise.all(rows.filter(c => c.last_from && c.last_from !== me.id && c.last_at > c[readKey(c, me)]).slice(0, 40).map(async c => {
      const n = await store.select("messages", { eq: { conversation_id: c.id, status: "sent" }, ne: { sender_id: me.id }, gt: { created_at: c[readKey(c, me)] }, limit: 20 });
      unread.set(c.id, n.length);
    }));
    return rows.map(c => {
      const oid = otherOf(c, me), incoming = c.status === "pending" && c.initiator !== me.id;
      return { id: c.id, status: c.status, incoming, awaiting: c.status === "pending" && c.initiator === me.id, other: person(profs.find(x => x.id === oid) || { id: oid }), blocked: mineBlocks.has(oid), unread: unread.get(c.id) || 0, last: c.last_at ? { text: c.last_text, mine: c.last_from === me.id, ts: c.last_at } : null, ts: c.last_at || c.created_at };
    });
  }

  async function handle(request, url, m, p) {
    if (!p.startsWith("/api/messages/")) return null;
    const me = await user(request); noSuspended(me); const sp = url.searchParams;

    // ----- settings: messages are off until the student turns them on -----
    if (p === "/api/messages/settings") {
      if (m === "GET") {
        const blocks = await store.select("message_blocks", { eq: { blocker_id: me.id }, limit: 200 }), profs = blocks.length ? await store.select("profiles", { in: { id: blocks.map(x => x.blocked_id) } }) : [];
        return json(200, { open: await isOpen(me.id), blocked: blocks.map(x => ({ id: x.blocked_id, name: nameOf(profs.find(q => q.id === x.blocked_id)) })) });
      }
      if (m === "POST") {
        const b = await readJson(request, 1000); if (typeof b.open !== "boolean") return bad("Choose on or off.");
        if (await limited("msgset:" + me.id, 30, 36e5)) throw err(429, "Too many changes. Try again later.");
        const had = (await store.select("dm_settings", { eq: { user_id: me.id }, limit: 1 }))[0];
        if (had) await store.update("dm_settings", { eq: { user_id: me.id } }, { open: b.open, updated_at: now() });
        else { try { await store.insert("dm_settings", { user_id: me.id, open: b.open, updated_at: now() }); } catch (e) { if (!(e instanceof StoreError && e.kind === "conflict")) throw e; await store.update("dm_settings", { eq: { user_id: me.id } }, { open: b.open, updated_at: now() }); } }
        return json(200, { open: b.open });
      }
    }

    // ----- find a student (only students who turned messages on; never yourself, blocked or paused students) -----
    if (m === "GET" && p === "/api/messages/people") {
      const q = String(sp.get("q") || "").replace(/[%*\\,()"\u0000-\u001f]/g, "").trim().slice(0, 40); if (q.length < 2) return json(200, { people: [] });
      if (await limited("msgfind:" + me.id, 60, 6e5)) throw err(429, "Too many searches. Wait a moment.");
      const [x, y] = await Promise.all([store.select("profiles", { ilike: { pub_name: q }, limit: 30 }), store.select("profiles", { ilike: { name: q }, limit: 30 })]);
      const seen = new Set(), cands = [...x, ...y].filter(r => r.id !== me.id && !isSuspended(r) && !seen.has(r.id) && seen.add(r.id)); if (!cands.length) return json(200, { people: [] });
      const ids = cands.map(r => r.id);
      const [open, theyBlock, iBlock] = await Promise.all([store.select("dm_settings", { in: { user_id: ids }, eq: { open: true } }), store.select("message_blocks", { in: { blocker_id: ids }, eq: { blocked_id: me.id } }), store.select("message_blocks", { in: { blocked_id: ids }, eq: { blocker_id: me.id } })]);
      const ok = new Set(open.map(r => r.user_id)); theyBlock.forEach(r => ok.delete(r.blocker_id)); iBlock.forEach(r => ok.delete(r.blocked_id));
      return json(200, { people: cands.filter(r => ok.has(r.id)).slice(0, 10).map(person) });
    }

    // ----- the chat list and the unread numbers -----
    if (m === "GET" && p === "/api/messages/conversations") return json(200, { conversations: await listFor(me), open: await isOpen(me.id), now: now() });
    if (m === "GET" && p === "/api/messages/unread") { const l = await listFor(me); return json(200, { unread: l.filter(c => !c.incoming).reduce((n, c) => n + c.unread, 0), requests: l.filter(c => c.incoming).length }); }

    // ----- start a chat: the first message is a request -----
    if (m === "POST" && p === "/api/messages/conversations") {
      const b = await readJson(request, 6000); if (!isUuid(b.to)) return bad("Choose a student to message.");
      if (b.to === me.id) return bad("You cannot message yourself.");
      const other = await profile(b.to); if (!other) throw err(404, "That student is not available.");
      const ck = checkText(b.text); if (ck.res) return ck.res;
      let c = (await store.select("conversations", { eq: { user_a: pairOf(me.id, other.id)[0], user_b: pairOf(me.id, other.id)[1] }, limit: 1 }))[0];
      const st = await sendState(c || null, me, other); if (!st.ok) return json(403, { error: st.note, code: st.code });
      if (!c) {
        if (await limited("msgnew:" + me.id, 10, 864e5)) throw err(429, "You have started a lot of chats today. Please try again tomorrow.");
        const [ua, ub] = pairOf(me.id, other.id), t = now();
        try { c = await store.insert("conversations", { id: crypto.randomUUID(), user_a: ua, user_b: ub, initiator: me.id, status: "pending", created_at: t, updated_at: t, last_at: 0, last_text: "", last_from: "", read_a: 0, read_b: 0 }); }
        catch (e) { if (!(e instanceof StoreError && e.kind === "conflict")) throw e; c = (await store.select("conversations", { eq: { user_a: ua, user_b: ub }, limit: 1 }))[0]; const again = await sendState(c, me, other); if (!again.ok) return json(403, { error: again.note, code: again.code }); }
      }
      const r = await deliver(c, me, other, ck.text), body = await r.clone().json();
      return json(r.status, { ...body, conversationId: c.id });
    }

    const cm = p.match(/^\/api\/messages\/conversations\/([0-9a-f-]{36})(?:\/(send|accept|decline|report|messages\/([0-9a-f-]{36})\/delete))?$/i);
    if (cm) {
      const c = await getConv(cm[1], me), oid = otherOf(c, me), other = await profile(oid), act = cm[2] && cm[2].split("/")[0];

      if (m === "GET" && !cm[2]) {   // open the chat: the latest messages. Held messages are visible only to their sender; deleted ones show as "deleted".
        const before = intParam(sp.get("before")), q = { eq: { conversation_id: c.id }, order: ["created_at", "desc"], limit: PAGE + 1 }; if (before) q.lt = { created_at: before };
        const rows = await store.select("messages", q), more = rows.length > PAGE, page = rows.slice(0, PAGE).filter(r => r.status !== "held" || r.sender_id === me.id).reverse();
        if (sp.get("peek") !== "1" && c.last_at > c[readKey(c, me)]) await store.update("conversations", { eq: { id: c.id } }, { [readKey(c, me)]: now() });
        return json(200, { conversation: { id: c.id, status: c.status, incoming: c.status === "pending" && c.initiator !== me.id, awaiting: c.status === "pending" && c.initiator === me.id, other: person(other || { id: oid }), blocked: await blockedBy(me.id, oid) }, state: await sendState(c, me, other), messages: page.map(r => ({ id: r.id, mine: r.sender_id === me.id, text: r.status === "removed" ? "" : r.body, ts: r.created_at, status: r.status })), more, now: now() });
      }
      if (m !== "POST") return null;

      if (act === "send") {
        const b = await readJson(request, 6000), ck = checkText(b.text); if (ck.res) return ck.res;
        const st = await sendState(c, me, other); if (!st.ok) return json(403, { error: st.note, code: st.code });
        return await deliver(c, me, other, ck.text);
      }
      if (act === "accept" || act === "decline") {
        if (c.initiator === me.id) return bad("Only the student who received the request can answer it.");
        if (c.status !== "pending") return json(200, { status: c.status });
        const status = act === "accept" ? "active" : "declined"; await store.update("conversations", { eq: { id: c.id } }, { status, updated_at: now(), ...(act === "accept" ? { [readKey(c, me)]: now() } : {}) });
        return json(200, { status });
      }
      if (act === "messages") {   // take back one of your own messages
        const mid = cm[3], row = isUuid(mid) ? (await store.select("messages", { eq: { id: mid, conversation_id: c.id }, limit: 1 }))[0] : null;
        if (!row) throw err(404, "That message is not available."); if (row.sender_id !== me.id) throw err(403, "You can only delete your own messages.");
        if (row.status !== "removed") {
          await store.update("messages", { eq: { id: row.id } }, { status: "removed", body: "" });
          if (row.status === "sent") { const left = await store.select("messages", { eq: { conversation_id: c.id, status: "sent" }, order: ["created_at", "desc"], limit: 1 }), l = left[0]; await store.update("conversations", { eq: { id: c.id } }, l ? { last_at: l.created_at, last_text: oneLine(l.body).slice(0, 100), last_from: l.sender_id } : { last_at: 0, last_text: "", last_from: "" }); }
        }
        return json(200, { ok: true });
      }
      if (act === "report") {   // the latest messages go to the admin Alerts tab as evidence, even if the other student deletes them later
        if (!other) return bad("That student is no longer available.");
        const b = await readJson(request, 3000), reason = cleanText(b.reason, 300); if (reason === null || reason.length < 3) return bad("Tell us briefly what is wrong (at least 3 characters).");
        if (linkProblem(reason)) return bad("Please remove the link from your report.");
        if (await limited("msgrep:" + me.id, 20, 36e5)) throw err(429, "Too many reports. Try again later.");
        const recent = (await store.select("messages", { eq: { conversation_id: c.id, status: "sent" }, order: ["created_at", "desc"], limit: 12 })).reverse(), mine = nameOf(me), theirs = nameOf(other);
        if (!recent.length) return bad("There is nothing to report in this chat yet.");
        const lines = recent.map(r => (r.sender_id === me.id ? mine : theirs) + ": " + oneLine(r.body).slice(0, 160)).join("\n");
        const a = await extras.raise({ kind: "message_report", level: "warning", source: "message", userId: other.id, targetId: c.id, summary: ("Reported by " + mine + ": " + oneLine(reason)).slice(0, 200), excerpt: "Chat between " + mine + " (reporter) and " + theirs + " (reported). Latest messages:\n" + lines });
        if (!a) throw err(503, "We could not record your report. Please try again.");
        return json(201, { ok: true });
      }
    }

    // ----- block / unblock (the other student is never told) -----
    const bm = p.match(/^\/api\/messages\/(block|unblock)\/([0-9a-f-]{36})$/i);
    if (bm && m === "POST") {
      const uid = bm[2].toLowerCase(); if (uid === me.id) return bad("You cannot block yourself.");
      if (await limited("msgblk:" + me.id, 60, 36e5)) throw err(429, "Too many requests. Try again later.");
      if (bm[1].toLowerCase() === "block") { if (!(await profile(uid))) throw err(404, "Student not found."); try { await store.insert("message_blocks", { blocker_id: me.id, blocked_id: uid, created_at: now() }); } catch (e) { if (!(e instanceof StoreError && e.kind === "conflict")) throw e; } return json(200, { blocked: true }); }
      await store.delete("message_blocks", { eq: { blocker_id: me.id, blocked_id: uid } }); return json(200, { blocked: false });
    }
    return null;
  }
  return { handle };
}
