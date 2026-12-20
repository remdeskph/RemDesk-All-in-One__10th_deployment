// Browser checks for Messages: two students in two real browsers talk through the real server.
//   node tests/remdesk-messages-ui.js        (needs Playwright with Chromium; set SHOTS=dir to save screenshots)
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, "..");
let chromium; try { ({ chromium } = createRequire(import.meta.url)("playwright")); } catch { ({ chromium } = createRequire("/npm-tools/node_modules/")("playwright")); }
const PORT = 3917 + Math.floor(Math.random() * 50), BASE = "http://localhost:" + PORT, SHOTS = process.env.SHOTS || "";
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "rd-msg-")), env = { ...process.env, PORT: String(PORT), DATA_FILE: path.join(tmp, "data.json"), ADMIN_EMAIL: "admin@test.local", ADMIN_PASSWORD: "admin-password-1", SESSION_SECRET: "test-secret-test-secret-test-secret", ALLOWED_ORIGINS: BASE };
const srv = spawn("node", ["backend/server.js"], { cwd: root, env, stdio: ["ignore", "pipe", "pipe"] });
let pass = 0, fail = 0; const ok = (c, n, x = "") => { if (c) pass++; else { fail++; console.log("FAIL:", n, x); } };
const done = async code => { try { srv.kill(); } catch {} fs.rmSync(tmp, { recursive: true, force: true }); process.exit(code); };
await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error("server did not start")), 8000); srv.stdout.on("data", d => { if (String(d).includes("running")) { clearTimeout(t); res(); } }); srv.stderr.on("data", d => process.stderr.write(d)); });
const post = async (p, b, tok) => { const r = await fetch(BASE + p, { method: "POST", headers: { "content-type": "application/json", ...(tok ? { authorization: "Bearer " + tok } : {}) }, body: JSON.stringify(b) }); return { s: r.status, d: await r.json().catch(() => ({})) }; };
const reg = async (name, email) => { const r = await post("/api/auth/register", { name, email, password: "password-123", consent: true }); if (r.s !== 201) throw new Error("register failed " + JSON.stringify(r)); return { token: r.d.token, id: r.d.user.id, name }; };
const ana = await reg("Ana Reyes", "ana@test.local"), ben = await reg("Ben Cruz", "ben@test.local");

const browser = await chromium.launch();
const open = async (who, vp = { width: 1200, height: 800 }) => {
  const ctx = await browser.newContext({ viewport: vp }); await ctx.addInitScript(([t, id]) => { try { localStorage.setItem("passpathToken", t); localStorage.setItem("passpath:" + id + ":meta", JSON.stringify({ store: "device", ack: true })); } catch {} }, [who.token, who.id]);
  const pg = await ctx.newPage(); const errs = []; pg.on("pageerror", e => errs.push(e.message)); pg.errs = errs; pg.dialogs = []; pg.on("dialog", d => { pg.dialogs.push(d.message()); d.dismiss(); });
  await pg.goto(BASE + "/"); await pg.evaluate(async t => { TOKEN = t; await checkSession(); showM("authM", false); }, who.token); await pg.waitForFunction(() => typeof ME !== "undefined" && ME, null, { timeout: 8000 }); return pg;
};
const goMsgs = async pg => { await pg.click('.nav-btn[data-page="messages"]'); await pg.waitForSelector("#mgApp:not([hidden])"); };
const shot = async (pg, n) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await pg.screenshot({ path: path.join(SHOTS, n + ".png") }); } };
const text = (pg, sel) => pg.locator(sel).innerText();
const dlgBtn = (pg, name) => pg.locator("#mgDialogCard button", { hasText: name });

try {
  const A = await open(ana), B = await open(ben);

  // ---- A: Messages are off by default ----
  await goMsgs(A); await A.waitForFunction(() => document.querySelector("#mgChats .mg-empty"));
  ok(/Messages are off/i.test(await text(A, "#mgChats")), "A sees that messages are off");
  ok(!(await A.locator("#mgNavBadge").isVisible()), "no unread badge yet");
  await shot(A, "01-off");
  await A.click("#mgNew"); ok(/Messages are off for your account/i.test(await text(A, "#mgDialogCard")), "new chat explains messages are off");
  await dlgBtn(A, "Turn on messages").click(); await A.waitForSelector("#mgDialogCard input[type=search]");
  ok(true, "turning on leads straight to search");
  await A.fill("#mgDialogCard input[type=search]", "Ben"); await A.waitForSelector("#mgDialogCard .mg-empty");
  ok(/No one found/i.test(await text(A, "#mgDialogCard")), "Ben cannot be found before he turns messages on");
  await A.keyboard.press("Escape"); ok(await A.locator("#mgDialog").isHidden(), "Escape closes the dialog");

  // ---- B turns messages on in settings ----
  await goMsgs(B); await B.click("#mgSettingsBtn"); await B.waitForSelector("#mgDialogCard .mg-switch input");
  ok(!(await B.locator("#mgDialogCard .mg-switch input").isChecked()), "the setting starts off");
  await B.locator("#mgDialogCard .mg-switch input").check(); await B.waitForFunction(() => MG.open === true);
  await shot(B, "02-settings"); await dlgBtn(B, "Done").click();

  // ---- A finds B and sends a request ----
  await A.click("#mgNew"); await A.fill("#mgDialogCard input[type=search]", "Ben"); await A.waitForSelector("#mgDialogCard .mg-results .mg-item");
  ok(/Ben Cruz/.test(await text(A, "#mgDialogCard .mg-results")), "A now finds Ben");
  ok(!/@/.test(await text(A, "#mgDialogCard .mg-results")), "no email address is shown in results");
  await A.click("#mgDialogCard .mg-results .mg-item"); await A.fill("#mgDialogCard textarea", "Hi Ben! Want to study for the quiz together?");
  await shot(A, "03-new-chat"); await dlgBtn(A, "Send request").click(); await A.waitForSelector("#mgDialog", { state: "hidden" });
  await A.waitForSelector("#mgThread .mg-bubble");
  ok(/Hi Ben/.test(await text(A, "#mgThread")), "A's first message is shown"); ok(/Waiting for them to accept/i.test(await text(A, "#mgHeadStatus")), "A sees it's waiting");
  ok(/Waiting for Ben Cruz to accept/i.test(await text(A, "#mgNote")) && await A.locator("#mgInput").isDisabled(), "A cannot send a second message until Ben accepts");

  // ---- B: the badge appears, the request is under Requests ----
  await B.click('.nav-btn[data-page="dashboard"]'); await B.evaluate(() => { MG.badgeAt = Date.now() - 61000; });   // the badge refreshes at most once a minute; pretend the minute has passed
  await B.waitForFunction(() => { const b = document.getElementById("mgNavBadge"); return b && !b.hidden && b.textContent === "1"; }, null, { timeout: 25000 });
  ok(true, "B's nav badge shows 1 without opening Messages");
  await goMsgs(B); await B.click("#mgTabReq"); await B.waitForSelector("#mgChats .mg-item");
  ok(/Ana Reyes/.test(await text(B, "#mgChats")), "the request is listed under Requests");
  await B.click("#mgChats .mg-item"); await B.waitForSelector("#mgReqBar:not([hidden])");
  ok(await B.locator("#mgForm").isHidden(), "B cannot type until accepting"); ok(/Hi Ben/.test(await text(B, "#mgThread")), "B can read the request"); await shot(B, "04-request");
  await B.click("#mgAccept"); await B.waitForSelector("#mgForm:not([hidden])"); ok(await B.locator("#mgReqBar").isHidden(), "after accepting, the chat opens");

  // ---- links and markup are only ever text ----
  await B.fill("#mgInput", "notes here https://example.com/notes and javascript is fun"); await B.click("#mgSend"); await B.waitForSelector("#mgThread .urlbox");
  ok((await B.locator("#mgThread a").count()) === 0, "no <a> link is ever created"); ok((await B.locator("#mgThread .urlbox .linkbtn").count()) === 1, "a web address gets the safe Open button");
  await B.locator("#mgThread .urlbox .linkbtn").click(); await B.waitForSelector("#linkM.show"); ok(/example\.com/.test(await text(B, "#linkM")), "Open asks 'You are leaving RemDesk' first"); await B.keyboard.press("Escape"); await B.evaluate(() => showM("linkM", false));

  // ---- A receives it by polling; XSS attempt ----
  await A.waitForFunction(() => document.querySelector("#mgThread")?.innerText.includes("notes here"), null, { timeout: 25000 }); ok(true, "A receives B's reply without reloading");
  await A.fill("#mgInput", '<img src=x onerror="window.__xss=1"><b>bold</b>'); await A.click("#mgSend"); await A.waitForFunction(() => document.querySelector("#mgThread")?.innerText.includes("<img src=x"));
  ok((await A.locator("#mgThread img, #mgThread b").count()) === 0, "markup in a message is not rendered"); ok(!(await A.evaluate(() => window.__xss)), "no script ran");
  await B.waitForFunction(() => document.querySelector("#mgThread")?.innerText.includes("<img src=x"), null, { timeout: 25000 });
  ok((await B.locator("#mgThread img, #mgThread b").count()) === 0 && !(await B.evaluate(() => window.__xss)), "nor on the receiving side");

  // ---- threat: held, never delivered ----
  await A.fill("#mgInput", "I am going to kill you tomorrow"); await A.click("#mgSend"); await A.waitForSelector("#mgThread .mg-bubble.held");
  ok(/not sent/i.test(await text(A, "#mgNote")) && !(await A.locator("#mgNote").isHidden()), "A is told it was not sent and why"); ok(/911/.test(await text(A, "#mgNote")), "and told where to get help");
  await shot(A, "05-held");
  await B.evaluate(() => mgOpenChat(MG.active)); await B.waitForTimeout(500); ok(!/kill you/.test(await text(B, "#mgThread")), "B never sees the held message");
  await A.evaluate(() => mgOpenChat(MG.active)); await A.waitForTimeout(300); ok(/not sent/i.test(await text(A, "#mgNote")), "the held notice is not wiped by the next refresh");

  // ---- delete my message ----
  const mine = A.locator("#mgThread .mg-row.mine", { hasText: "<img src=x" }); await mine.locator(".mg-del").click(); await A.waitForSelector("#mgDialogCard"); ok(/can’t be undone/.test(await text(A, "#mgDialogCard")), "delete asks first");
  await dlgBtn(A, "Delete").click(); await A.waitForFunction(() => !document.querySelector("#mgThread")?.innerText.includes("<img src="));
  ok(/This message was deleted/.test(await text(A, "#mgThread")), "A sees it as deleted");
  await B.waitForFunction(() => document.querySelector("#mgThread")?.innerText.includes("This message was deleted"), null, { timeout: 25000 }); ok(true, "and so does B, with the text gone");

  // ---- report + block from B ----
  await B.click("#mgMore"); await dlgBtn(B, "Report this chat").click(); await dlgBtn(B, "Send report").click(); ok(/Tell us briefly/.test(await text(B, "#mgDialogCard")), "a report needs a reason");
  await B.fill("#mgDialogCard textarea", "She sent me a threat"); await shot(B, "06-report"); await dlgBtn(B, "Send report").click(); await B.waitForSelector("#mgDialog", { state: "hidden" });
  await B.waitForFunction(() => /You blocked/.test(document.getElementById("mgNote").innerText)); ok(true, "reporting also blocked her (the box was ticked)");
  await A.fill("#mgInput", "why did you block me"); await A.click("#mgSend"); await A.waitForFunction(() => document.getElementById("toast").classList.contains("show"));
  ok(!/block/i.test(await text(A, "#toast")), "A is not told she was blocked", await text(A, "#toast"));
  const adm = await post("/api/auth/login", { email: "admin@test.local", password: "admin-password-1" }); const al = await (await fetch(BASE + "/api/admin/alerts?kind=message_report", { headers: { authorization: "Bearer " + adm.d.token } })).json();
  ok(al.alerts && al.alerts.length === 1 && /threat/.test(al.alerts[0].summary) && al.alerts[0].user.name === "Ana Reyes" && /Hi Ben/.test(al.alerts[0].excerpt), "the report is in the admin Alerts with the evidence", JSON.stringify(al).slice(0, 300));
  const thr = await (await fetch(BASE + "/api/admin/alerts?kind=threat", { headers: { authorization: "Bearer " + adm.d.token } })).json(); ok(thr.alerts.some(a => a.source === "message" && a.level === "critical"), "and the threat alert is there too");

  // ---- unblock from settings ----
  await B.click("#mgSettingsBtn"); await B.waitForSelector("#mgDialogCard .mg-blockrow"); ok(/Ana Reyes/.test(await text(B, "#mgDialogCard")), "blocked list shows Ana"); await dlgBtn(B, "Unblock").click(); await B.waitForSelector("#mgDialogCard .mg-blockrow", { state: "detached" }); await dlgBtn(B, "Done").click();

  // ---- signed out, and a phone-sized screen ----
  const P = await open(ben, { width: 390, height: 780 }); await goMsgs(P); await P.waitForSelector("#mgChats");
  ok(await P.locator("#mgApp.show-list").count() === 1 && await P.locator(".mg-side").isVisible(), "on a phone the chat list shows first");
  await P.click("#mgChats .mg-item"); await P.waitForSelector("#mgThread .mg-bubble"); ok(await P.locator("#mgBack").isVisible() && await P.locator(".mg-side").isHidden(), "opening a chat shows the thread with a Back button"); await shot(P, "07-phone");
  await P.click("#mgBack"); ok(await P.locator(".mg-side").isVisible(), "Back returns to the list");
  await P.evaluate(() => { ME = null; }); await P.evaluate(() => msgRender()); ok(await P.locator("#mgLogin").isVisible() && await P.locator("#mgApp").isHidden(), "signed out: a login card instead of chats");
  const bad = [...A.errs, ...B.errs, ...P.errs]; ok(bad.length === 0, "no script errors on any page", bad.join(" | "));
} catch (e) { fail++; console.log("ERROR:", e.message.split("\n").slice(0, 6).join(" ")); }
console.log(`\nMessages screen checks: ${pass} passed, ${fail} failed`); await browser.close(); await done(fail ? 1 : 0);
