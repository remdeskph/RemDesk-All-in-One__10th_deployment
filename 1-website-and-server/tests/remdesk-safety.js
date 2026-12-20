// Tests for web/safety.js (encryption, page history, merge, restore points) in a Node sandbox: node tests/remdesk-safety.js
import fs from "node:fs"; import vm from "node:vm"; import path from "node:path"; import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url));
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log("FAIL:", m); } };
const kv = new Map(), asks = [];
const el = () => ({ textContent: "", value: "", hidden: false, dataset: {}, appendChild() {}, append() {}, focus() {}, style: {}, classList: { toggle() {} } });
const ctx = {
  console, crypto: globalThis.crypto, btoa, atob, TextEncoder, TextDecoder, Blob, Promise, setTimeout, setInterval: () => 0, Date, JSON, Map, Set, Uint8Array, Math,
  navigator: { onLine: true }, window: { addEventListener() {}, crypto: globalThis.crypto }, document: { addEventListener() {}, hidden: false, body: { contains: () => true } },
  $: () => el(), showM() {}, mkEl: () => el(), toast() {}, stamp: () => "t", uid: () => Math.random().toString(36).slice(2), closeModals() {}, goPage() {},
  META: { store: "device" }, BOOK: null, writeMeta() {}, BOOKSTATE: "ready", GD: {}, gTok: "x", gExp: 9e15, DIRTY: false, saveT: 0, ME: { id: "u1" },
  idbDo: async (store, mode, fn) => { const s = { get: k => ({ result: kv.get(store + k) }), put: (v, k) => { kv.set(store + k, JSON.parse(JSON.stringify(v))); return {}; }, delete: k => { kv.delete(store + k); return {}; } }; return fn(s).result; },
  newPageObj: t => ({ id: "n" + Math.random(), title: t, text: "", files: [], rev: [], updated: Date.now() }),
  normalizeBook: b => b, applyBook() {}, markDirty() {}, flushSave() {}, setSaveStatus() {}, keepDraft() {}, updateBell() {}, renderAll() {}, loadProfile() {}, stats: {}
};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(here, "../web/safety.js"), "utf8") + "\n;this.__x={SAF,VT,sfSealObj,sfOpenEnv,sfSealFile,sfOpenFile,sfMerge,sfRev,sfNormRev,sfPushRev,sfSnap,sfSnaps,sfGone,sfDerive,sfB64,sfAsk};", ctx);
const X = ctx.__x, { VT, SAF } = X;
const page = (id, text, updated, extra = {}) => ({ id, title: id, subjectId: "", text, files: [], rev: [], pinned: false, fav: false, opened: 0, created: 1, updated, ...extra });
const book = (pages, up = 1000, extra = {}) => ({ v: 3, updated: up, subjects: [], profile: {}, pages, lessons: [], events: [], grades: [], trash: [], mocks: [], stats: {}, cur: pages[0].id, gone: [], ...extra });

// ---- encryption round trip
const salt = crypto.getRandomValues(new Uint8Array(16));
VT.salt = X.sfB64(salt); VT.key = await X.sfDerive("correct horse battery", salt, 1000); VT.iter = 1000;
const env = await X.sfSealObj({ hello: "world", n: 5 });
ok(env.rdenc === 1 && !JSON.stringify(env).includes("world"), "envelope hides content");
ok((await X.sfOpenEnv(env)).hello === "world", "same session decrypts");
const env2 = await X.sfSealObj({ hello: "world" }); ok(env.iv !== env2.iv, "fresh IV each time");
// a new session: wrong passphrase twice then right one
VT.key = null; asks.length = 0; const answers = ["nope", "also wrong", "correct horse battery"];
ctx.sfAsk = async () => answers.shift(); vm.runInContext("sfAsk = this.sfAsk", ctx);
ok((await X.sfOpenEnv(env)).n === 5 && VT.key, "wrong passphrase retried, right one opens and sets the key");
VT.key = null; vm.runInContext("sfAsk = async () => null", ctx);
let code = ""; try { await X.sfOpenEnv(env); } catch (e) { code = e.code; } ok(code === "locked", "cancelled prompt gives code=locked");
// tampered data is rejected
VT.key = await X.sfDerive("correct horse battery", salt, 1000); const bad = { ...env, data: env.data.slice(0, -4) + "AAAA" };
let err = ""; try { await X.sfOpenEnv(bad); } catch (e) { err = e.message; } ok(/could not be decrypted/.test(err), "tampering detected");
// files
const plain = new Blob([new Uint8Array([1, 2, 3, 4, 5, 250])], { type: "application/pdf" });
const z = await X.sfSealFile(plain); ok(z.extra.enc === 1 && z.blob.size === plain.size + 6 + 12 + 16, "file sealed with magic+iv+tag");
const back = await X.sfOpenFile(z.blob, { type: "application/pdf" }); ok(back.type === "application/pdf" && (await back.arrayBuffer()).byteLength === 6, "file opens with its type");
ok((await X.sfOpenFile(plain, {})) === plain, "plain files pass through untouched");
SAF.plainFiles = true; ok((await X.sfSealFile(plain)).blob === plain, "plainFiles flag skips sealing"); SAF.plainFiles = false;
VT.key = null; ok((await X.sfSealFile(plain)).blob === plain, "no key, no sealing");
let e3 = ""; try { await X.sfOpenFile(z.blob, {}); } catch (e) { e3 = e.message; } ok(/Unlock/.test(e3), "encrypted file without key asks to unlock");

// ---- page history
const p = page("a", "v1 text", 100); X.sfRev(p, "v1 text", "a", 100); ok(p.rev.length === 0, "unchanged text makes no version");
p.text = "v2 text"; X.sfRev(p, "v1 text", "a", 100); ok(p.rev.length === 1 && p.rev[0].text === "v1 text" && p.rev[0].t === 100, "first edit keeps the previous text");
p.text = "v3 text"; X.sfRev(p, "v2 text", "a", 200); ok(p.rev.length === 1, "edits within 5 minutes add no extra version");
for (let i = 0; i < 40; i++) { X.SAF.revGate.clear(); const o = p.text; p.text = "t" + i; X.sfRev(p, o, "a", 300 + i); } ok(p.rev.length === 15, "history capped at 15");
const big = page("b", "x".repeat(70000), 1); for (let i = 0; i < 9; i++) X.sfPushRev(big, { t: i, title: "b", text: "y".repeat(70000 + i) }); ok(big.rev.length === 5, "big pages keep only 5 versions");
ok(X.sfNormRev([{ text: "a", t: 1 }, null, { nope: 1 }]).length === 1, "normalising drops junk revisions");

// ---- sync merge
let L = book([page("a", "local", 2000), page("b", "same", 1000)], 2000), R = book([page("a", "remote", 1500), page("b", "same", 1000), page("c", "new on phone", 1700)], 1800);
let o = X.sfMerge(L, R, "");
ok(L.pages.find(x => x.id === "a").text === "local" && o.needsSave, "newer local page wins and needs upload");
ok(L.pages.find(x => x.id === "a").rev.some(r => r.text === "remote" && /another device/.test(r.note)), "losing remote version kept in history");
ok(L.pages.some(x => x.id === "c") && o.changed, "page created on another device arrives");
L = book([page("a", "old", 1000)], 1000); R = book([page("a", "newer", 3000)], 3000); o = X.sfMerge(L, R, "");
ok(L.pages[0].text === "newer" && o.changed && !o.needsSave && L.pages[0].rev.some(r => r.text === "old"), "newer remote page wins, local kept in history");
L = book([page("a", "typing now", 1000)], 1000); R = book([page("a", "remote edit", 3000)], 3000); o = X.sfMerge(L, R, "a");
ok(L.pages[0].text === "typing now" && L.pages[0].rev.some(r => r.text === "remote edit"), "page being typed in is never overwritten");
// deletions
L = book([page("a", "x", 1000), page("b", "y", 1000)], 1000); R = book([page("a", "x", 1000)], 5000, { gone: [{ id: "b", at: Date.now() }] }); o = X.sfMerge(L, R, "");
ok(L.pages.length === 1 && L.pages[0].id === "a" && o.changed, "page deleted on another device is removed here");
L = book([page("a", "x", 1000)], 5000, { gone: [{ id: "b", at: Date.now() }] }); R = book([page("a", "x", 1000), page("b", "y", 1000)], 900); o = X.sfMerge(L, R, "");
ok(L.pages.length === 1, "deleted page is not brought back by a stale copy");
L = book([page("a", "x", 1000)], 5000, { gone: [{ id: "b", at: 10 }] }); R = book([page("a", "x", 1000), page("b", "y", Date.now())], 900); o = X.sfMerge(L, R, "");
ok(L.pages.some(x => x.id === "b"), "page edited after an old delete survives");
L = book([page("a", "x", 1000)], 1000); R = book([page("a", "x", 1000)], 3000, { lessons: [{ id: "l1", title: "Lesson" }], stats: { q: 3 } }); L.stats = {}; o = X.sfMerge(L, R, "");
ok(L.lessons.length === 1 && L.stats.q === 3 && o.changed, "other collections follow the newer copy");
L = book([page("a", "x", 1000)], 3000, { lessons: [{ id: "l9" }] }); R = book([page("a", "x", 1000)], 1000); o = X.sfMerge(L, R, "");
ok(L.lessons.length === 1 && o.needsSave, "newer local lessons kept and flagged for upload");
L = book([page("a", "x", 1000)], 1000); R = book([page("a", "x", 1000)], 1000); o = X.sfMerge(L, R, ""); ok(!o.changed && !o.needsSave, "identical books: nothing to do (no sync ping-pong)");

// ---- restore points
ctx.BOOK = book([page("a", "hello", 1)]); vm.runInContext("BOOK = this.BOOK", ctx);
for (let i = 0; i < 9; i++) await X.sfSnap("auto"); for (let i = 0; i < 8; i++) await X.sfSnap("manual");
const snaps = await X.sfSnaps(); ok(snaps.filter(s => s.kind === "auto").length === 7 && snaps.filter(s => s.kind === "manual").length === 6, "keeps 7 automatic and 6 manual restore points");
ok(snaps.every((s, i, a) => !i || a[i - 1].at <= s.at), "restore points stay in order");
VT.salt = X.sfB64(salt); VT.key = await X.sfDerive("pw", salt, 1000); await X.sfSnap("manual"); const last = (await X.sfSnaps()).pop(); ok(last.data.rdenc === 1 && !JSON.stringify(last).includes("hello"), "restore points are encrypted when encryption is on");
ctx.META.store = "drive"; ctx.META.localCopy = false; ok(await X.sfSnap("auto") === null, "Google Drive notebook: no local copy unless the student opted in");

console.log("\nSafety checks:", pass, "passed,", fail, "failed"); process.exit(fail ? 1 : 0);
