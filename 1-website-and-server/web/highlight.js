"use strict";
// RemDesk note highlighting.
// The note's plain text stays the single source of truth (search, AI, export and sharing all keep working untouched).
// Highlights are stored beside it as page.hl = [{s, e, c}] : start offset, end offset (exclusive) and colour key.
// They are saved with the notebook, so they live in the student's own storage exactly like the note.
// Part 1 is pure range logic (no DOM) so it can be tested exhaustively. Part 2 is the editor UI.

const HL_KEYS = "ygbp", HL_NAMES = { y: "Yellow", g: "Green", b: "Blue", p: "Pink" }, HL_MAX = 500;

// ---------- Part 1: range logic ----------

// Sort, trim overlaps (earlier range wins), drop empties, merge touching ranges of the same colour, cap the count.
function hlClean(list, cap = HL_MAX) {
  const sorted = list.filter(r => r && r.e > r.s).sort((a, b) => a.s - b.s || a.e - b.e), out = [];
  for (const r0 of sorted) {
    const r = { s: r0.s, e: r0.e, c: r0.c }, last = out[out.length - 1];
    if (last && r.s < last.e) r.s = last.e;
    if (r.e <= r.s) continue;
    if (last && last.e === r.s && last.c === r.c) last.e = r.e; else out.push(r);
  }
  return out.slice(0, cap);
}

// Validate whatever was loaded from storage or a backup file: unknown colours, non-numbers, out-of-range offsets are discarded.
function hlNorm(list, len) {
  if (typeof len === "string") len = len.length;   // accept the text itself too; a wrong type must never wipe a student's highlights
  if (!Array.isArray(list)) return [];
  if (!Number.isFinite(len)) return Array.isArray(list) ? hlClean(list.filter(r => r && Number.isFinite(+r.s) && Number.isFinite(+r.e) && typeof r.c === "string" && r.c.length === 1 && HL_KEYS.includes(r.c) && +r.e > +r.s && +r.s >= 0).map(r => ({ s: Math.floor(+r.s), e: Math.floor(+r.e), c: r.c }))) : [];
  const out = [];
  for (const r of list.slice(0, HL_MAX * 2)) {
    if (!r || typeof r !== "object") continue;
    const c = String(r.c), s = Math.floor(Number(r.s)), e = Math.floor(Number(r.e));
    if (c.length !== 1 || !HL_KEYS.includes(c) || !Number.isFinite(s) || !Number.isFinite(e)) continue;
    const a = Math.max(0, s), b = Math.min(len, e);
    if (b > a) out.push({ s: a, e: b, c });
  }
  return hlClean(out);
}

// True when every character of [s, e) already carries colour c.
function hlCovered(ranges, s, e, c) {
  let pos = s;
  for (const r of ranges) {
    if (r.e <= pos) continue;
    if (r.s > pos || r.c !== c) return false;
    pos = r.e; if (pos >= e) return true;
  }
  return pos >= e;
}

// Apply colour c (or remove highlighting when c is null) to the selection [s, e) of text.
// Selecting text that already has exactly this colour toggles it off. Returns { ranges, action, s, e }.
function hlApply(ranges, s, e, c, text) {
  while (s < e && /\s/.test(text[s])) s++;          // do not highlight the blanks around a selection
  while (e > s && /\s/.test(text[e - 1])) e--;
  if (e <= s) return { ranges, action: "none", s, e };
  const toggleOff = c !== null && hlCovered(ranges, s, e, c), kept = [];
  for (const r of ranges) {
    if (r.e <= s || r.s >= e) { kept.push(r); continue; }
    if (r.s < s) kept.push({ s: r.s, e: s, c: r.c });
    if (r.e > e) kept.push({ s: e, e: r.e, c: r.c });
  }
  if (c !== null && !toggleOff) kept.push({ s, e, c });
  const out = hlClean(kept, Infinity);
  if (out.length > HL_MAX) return { ranges, action: "full", s, e };   // never silently drop a student's highlights
  return { ranges: out, action: c === null ? "erased" : toggleOff ? "removed" : "added", s, e };
}

// Keep highlights attached to the same words when the text changes (typing, deleting, pasting, reformatting).
// The edit is found by comparing old and new text (common start and common end). Characters outside the edit never lose their colour.
function hlRemap(ranges, oldT, newT) {
  if (!ranges.length || oldT === newT) return ranges;
  const oldLen = oldT.length, newLen = newT.length, max = Math.min(oldLen, newLen);
  let a = 0; while (a < max && oldT.charCodeAt(a) === newT.charCodeAt(a)) a++;
  let b = 0; while (b < max - a && oldT.charCodeAt(oldLen - 1 - b) === newT.charCodeAt(newLen - 1 - b)) b++;
  const oe = oldLen - b, ne = newLen - b, delta = newLen - oldLen, out = [];
  for (const r of ranges) {
    if (r.e <= a) out.push(r);                                           // entirely before the edit
    else if (r.s >= oe) out.push({ s: r.s + delta, e: r.e + delta, c: r.c }); // entirely after it
    else if (a === oe) out.push({ s: r.s, e: r.e + delta, c: r.c });     // text typed inside a highlight stays highlighted
    else if (ne > a && r.s <= a && oe <= r.e && !(a === r.s && oe === r.e)) out.push({ s: r.s, e: r.e + delta, c: r.c }); // edited within a highlight
    else {                                                               // edit cuts or replaces part of it: keep what is untouched
      if (r.s < a) out.push({ s: r.s, e: a, c: r.c });
      if (r.e > oe) out.push({ s: oe + delta, e: r.e + delta, c: r.c });
    }
  }
  return hlClean(out);
}

const hlSnippet = (text, r, n = 90) => { const t = text.slice(r.s, r.e).replace(/\s+/g, " ").trim(); return t.length > n ? t.slice(0, n - 1) + "…" : t; };

// Plain-text version for the .txt download (a plain file cannot show colour, so the passages are listed).
function hlAppendix(p) {
  const r = (p && p.hl) || []; if (!r.length) return "";
  return "\n\nHighlighted passages:\n" + r.map(x => "- [" + HL_NAMES[x.c] + "] " + hlSnippet(p.text, x, 400)).join("\n");
}

// Build text + <mark> elements with DOM calls only (never innerHTML), so highlighted text can never run as markup.
function hlFill(el, text, ranges) {
  el.textContent = ""; let pos = 0;
  for (const r of ranges) {
    if (r.s > pos) el.appendChild(document.createTextNode(text.slice(pos, r.s)));
    const m = document.createElement("mark"); m.className = "hl hl-" + r.c; m.textContent = text.slice(r.s, r.e); el.appendChild(m); pos = r.e;
  }
  if (pos < text.length) el.appendChild(document.createTextNode(text.slice(pos)));
  if (text === "" || text.endsWith("\n")) el.appendChild(document.createTextNode(" ")); // a textarea gives a final empty line its height; so must the mirror
}

// A printable body for print and subject export: same text, highlights as real colour.
function hlBody(p) {
  const d = document.createElement("div"); d.className = "pa-body"; hlFill(d, p.text, (p.hl || []).filter(r => r.e <= p.text.length)); return d;
}

// ---------- Part 2: editor UI ----------

// Called by the notes editor whenever p.text has just been changed from oldText.
function hlOnEdit(p, oldText) { if (p.hl && p.hl.length) p.hl = hlRemap(p.hl, oldText, p.text); hlRefresh(); }

let HL_RAF = 0, HL_MSGT = 0;
const hlEl = id => document.getElementById(id);
function hlSay(msg) { const m = hlEl("hlMsg"); if (!m) return; m.textContent = msg; clearTimeout(HL_MSGT); if (msg) HL_MSGT = setTimeout(() => { m.textContent = ""; }, 4000); }

function hlSyncScroll() { const ta = hlEl("notesText"), mi = hlEl("notesMirror"); if (!ta || !mi) return; mi.scrollTop = ta.scrollTop; mi.scrollLeft = ta.scrollLeft; }
function hlSyncWidth() {   // the textarea's scrollbar narrows its text; the mirror must wrap at exactly the same width
  const ta = hlEl("notesText"), mi = hlEl("notesMirror"); if (!ta || !mi) return;
  const cs = getComputedStyle(ta), bar = ta.offsetWidth - ta.clientWidth - (parseFloat(cs.borderLeftWidth) || 0) - (parseFloat(cs.borderRightWidth) || 0);
  mi.style.paddingRight = ((parseFloat(cs.paddingRight) || 0) + Math.max(0, bar)) + "px";
}

function hlRefresh() {
  const ta = hlEl("notesText"), mi = hlEl("notesMirror"); if (!ta || !mi) return;
  const p = (typeof BOOKSTATE !== "undefined" && BOOKSTATE === "ready" && typeof curPage === "function") ? curPage() : null;
  const ranges = p && p.hl ? p.hl : [];
  hlFill(mi, ta.value, ranges); hlSyncWidth(); hlSyncScroll(); hlRenderList(p, ranges);
}
function hlRefreshSoon() { if (HL_RAF) return; HL_RAF = requestAnimationFrame(() => { HL_RAF = 0; hlRefresh(); }); }

function hlRenderList(p, ranges) {
  const box = hlEl("hlItems"), cnt = hlEl("hlCount"); if (!box) return;
  cnt.textContent = String(ranges.length); box.textContent = "";
  const all = hlEl("hlClearAll"); if (all) all.hidden = !ranges.length;
  if (!ranges.length) { box.appendChild(Object.assign(document.createElement("p"), { className: "muted", textContent: "Nothing highlighted on this page yet. Select some words, then pick a colour." })); return; }
  ranges.forEach((r, i) => {
    const b = document.createElement("button"); b.type = "button"; b.className = "hl-item"; b.dataset.act = "hlJump"; b.dataset.i = String(i);
    const dot = document.createElement("span"); dot.className = "hl-dot hl-" + r.c; dot.setAttribute("aria-hidden", "true");
    const t = document.createElement("span"); t.textContent = hlSnippet(p.text, r);
    b.setAttribute("aria-label", HL_NAMES[r.c] + " highlight: " + hlSnippet(p.text, r, 60)); b.append(dot, t); box.appendChild(b);
  });
}

function hlBuildBar() {
  const bar = hlEl("hlBar"); if (!bar || bar.childElementCount) return;
  const lab = document.createElement("span"); lab.className = "hl-label"; lab.textContent = "Highlight"; bar.appendChild(lab);
  for (const k of HL_KEYS) { const b = document.createElement("button"); b.type = "button"; b.className = "hl-sw hl-" + k; b.dataset.act = "hlSet"; b.dataset.c = k; b.setAttribute("aria-label", HL_NAMES[k] + " highlight"); b.title = HL_NAMES[k] + ": select words first"; bar.appendChild(b); }
  const er = document.createElement("button"); er.type = "button"; er.className = "hl-er"; er.dataset.act = "hlErase"; er.textContent = "Remove"; er.title = "Remove highlighting from the selected words"; bar.appendChild(er);
  const msg = document.createElement("span"); msg.id = "hlMsg"; msg.className = "hl-msg"; msg.setAttribute("role", "status"); msg.setAttribute("aria-live", "polite"); bar.appendChild(msg);
  bar.addEventListener("mousedown", e => { if (e.target.closest("button")) e.preventDefault(); });   // keep the selection while a button is pressed
}

function hlChange(c) {
  const ta = hlEl("notesText"), p = (typeof BOOK_ACTIVE === "function" && BOOK_ACTIVE()) ? curPage() : null; if (!p || !ta) return;
  const s = ta.selectionStart, e = ta.selectionEnd;
  if (s === e) { hlSay("Select the words you want to " + (c ? "highlight" : "clear") + " first."); return; }
  p.hl = hlNorm(p.hl, p.text.length);
  const r = hlApply(p.hl, s, e, c, p.text);
  if (r.action === "none") { hlSay("Select some words, not just blank space."); return; }
  if (r.action === "full") { hlSay("This page already has " + HL_MAX + " highlights. Remove some first."); return; }
  p.hl = r.ranges; p.updated = Date.now(); markDirty(); hlRefresh(); ta.setSelectionRange(s, e);
  hlSay(r.action === "added" ? "Highlighted." : r.action === "removed" ? "Highlight removed." : "Cleared.");
}

function hlJump(i) {
  const ta = hlEl("notesText"), p = curPage(), r = p && p.hl && p.hl[i]; if (!r || !ta) return;
  ta.focus(); ta.setSelectionRange(r.s, r.e);
  const m = hlEl("notesMirror").querySelectorAll("mark")[i]; if (m) { ta.scrollTop = Math.max(0, m.offsetTop - 40); hlSyncScroll(); }
}

const RD6_ACT = {
  hlSet: el => hlChange(el.dataset.c),
  hlErase: () => hlChange(null),
  hlJump: el => hlJump(+el.dataset.i),
  hlClearAll: () => { const p = curPage(); if (!p || !p.hl || !p.hl.length) return; if (!confirm("Remove all " + p.hl.length + " highlights from this page? The text itself is not changed.")) return; p.hl = []; p.updated = Date.now(); markDirty(); hlRefresh(); hlSay("All highlights removed."); },
};

(function () {
  const ta = hlEl("notesText"); if (!ta) return;
  hlBuildBar();
  ta.addEventListener("scroll", hlSyncScroll, { passive: true });
  ta.addEventListener("input", hlRefreshSoon);   // app.js remaps the ranges first (pageInput); this redraws the colour layer
  window.addEventListener("resize", hlRefreshSoon);
  if (window.ResizeObserver) new ResizeObserver(hlRefreshSoon).observe(ta);
  hlRefresh();
})();
