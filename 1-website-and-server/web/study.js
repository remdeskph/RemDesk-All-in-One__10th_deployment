/* RemDesk Study lab: flashcards, spaced review, quizzes and study sheets built from the student's OWN notes and highlights.
   No AI, no account, no key, no cost: everything runs in the browser and is saved in the student's notebook (BOOK.study).
   - Cards are never stored. They are rebuilt from the notes each time, so they always match what the notes say now.
     Only the student's progress (which box each card is in and when it is due) is saved, keyed by a short fingerprint of the card.
   - Highlight a word or phrase -> a fill-in-the-blank card. Highlight a heading -> "What is it?" with the lines below as the answer.
     A long highlight -> "say it from memory". A line like "Term: definition" -> a term card. */
(function () {
  "use strict";
  const DAY = 864e5, INTERVALS = [0, 1, 3, 7, 14, 30], KEYS = "ygbp", NAMES = { y: "Yellow", g: "Green", b: "Blue", p: "Pink" };
  const MAX_CARDS = 300, MAX_PROGRESS = 3000, PER_DAY = [5, 10, 20, 50];
  const STOP_TERMS = new Set(["note", "notes", "reminder", "remember", "tip", "tips", "example", "examples", "answer", "answers", "quiz", "result", "results", "source", "sources", "why", "step", "steps", "warning", "todo", "hint", "homework", "assignment", "important", "summary", "conclusion", "question", "questions", "objective", "objectives", "date", "time", "topic", "chapter", "lesson", "unit", "name", "due", "deadline", "sample", "problem", "solution", "formula", "given", "find", "solve", "overall", "hook", "thesis", "body", "intro", "introduction", "outline", "counter", "counterargument", "claim", "evidence", "agenda", "schedule", "reading", "readings", "materials", "goal", "goals", "purpose", "overview", "background", "discussion", "analysis", "reflection", "total", "score", "grade"]);
  const STOP_FIRST = new Set(["if", "when", "then", "for", "because", "but", "so", "and", "or", "while", "unless", "since", "after", "before", "once", "as", "to", "by", "with", "in", "on", "at", "the", "a", "an"]);
  const $ = id => document.getElementById(id);
  const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const pad = n => String(n).padStart(2, "0");
  const ymd = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  const today = () => ymd(new Date());
  const dayNum = s => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s); return m ? Math.floor(Date.UTC(+m[1], +m[2] - 1, +m[3]) / DAY) : NaN; };
  const fromNum = n => { const d = new Date(n * DAY); return d.getUTCFullYear() + "-" + pad(d.getUTCMonth() + 1) + "-" + pad(d.getUTCDate()); };
  const addDays = (s, n) => fromNum(dayNum(s) + n);
  const validDay = s => { if (typeof s !== "string") return ""; const n = dayNum(s); return Number.isFinite(n) && fromNum(n) === s && s >= "2000-01-01" && s <= "2100-12-31" ? s : ""; };
  const clampInt = (v, lo, hi) => Math.min(hi, Math.max(lo, Math.floor(Number(v)) || 0));
  const niceDate = s => { const n = dayNum(s); return Number.isFinite(n) ? new Date(n * DAY).toLocaleDateString("en", { month: "short", day: "numeric", timeZone: "UTC" }) : s; };
  const clip = (t, n) => t.length > n ? t.slice(0, n - 1).trimEnd() + "…" : t;
  const squash = t => String(t).replace(/\s+/g, " ").trim();

  /* ---------- saved progress (the only thing stored) ---------- */
  function normStudy(b) {
    const s = b.study && typeof b.study === "object" ? b.study : {}, out = { cards: {}, quizzes: [], settings: { sid: "", colors: KEYS, defs: false, perDay: 10 }, newToday: { day: "", n: 0 } };
    const cs = s.cards && typeof s.cards === "object" && !Array.isArray(s.cards) ? s.cards : {}; let n = 0;
    for (const [id, v] of Object.entries(cs)) { if (n >= MAX_PROGRESS) break; if (!/^[a-z0-9]{1,16}$/.test(id) || !v || typeof v !== "object") continue; out.cards[id] = { box: clampInt(v.box, 1, 5) || 1, due: validDay(v.due) || today(), seen: clampInt(v.seen, 0, 1e6), ok: clampInt(v.ok, 0, 1e6), last: validDay(v.last) }; n++; }
    (Array.isArray(s.quizzes) ? s.quizzes : []).filter(q => q && typeof q === "object").slice(-20).forEach(q => { { const total = clampInt(q.total, 1, 100); out.quizzes.push({ ts: clampInt(q.ts, 0, 4e12), score: clampInt(q.score, 0, total), total, sid: typeof q.sid === "string" ? q.sid.slice(0, 40) : "" }); } });
    const st = s.settings && typeof s.settings === "object" ? s.settings : {}, cols = [...new Set(String(st.colors || "").split("").filter(c => KEYS.includes(c)))].join("");
    out.settings = { sid: typeof st.sid === "string" ? st.sid.slice(0, 40) : "", colors: cols || KEYS, defs: st.defs === true, perDay: PER_DAY.includes(+st.perDay) ? +st.perDay : 10 };
    const nt = s.newToday && typeof s.newToday === "object" ? s.newToday : {}; out.newToday = { day: validDay(nt.day), n: clampInt(nt.n, 0, 1e4) };
    b.study = out;
  }
  const ST = () => { if (!BOOK.study || !BOOK.study.cards) normStudy(BOOK); return BOOK.study; };

  /* ---------- building cards from notes ---------- */
  function fingerprint(str) { let h = 0x811c9dc5; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(36).padStart(7, "0"); }
  function segments(text) {   // sentences and lines with their positions; a full stop between digits (3.14) does not end a sentence
    const out = [], re = /(?:[^.!?\n]|\.(?=\d))+[.!?]*/g; let m;
    while ((m = re.exec(text))) { if (m[0].trim()) out.push({ s: m.index, e: m.index + m[0].length }); if (re.lastIndex === m.index) re.lastIndex++; }
    return out;
  }
  function segAt(segs, pos) { for (let i = 0; i < segs.length; i++) if (pos < segs[i].e && pos >= segs[i].s) return i; for (let i = 0; i < segs.length; i++) if (segs[i].s >= pos) return i; return segs.length - 1; }
  function belowLines(text, from) {   // the lines right under a heading, up to the next blank line
    let rest = text.slice(from).replace(/^[^\S\n]*\n/, ""); const lines = []; for (const ln of rest.split("\n")) { if (!ln.trim()) { if (lines.length) break; else continue; } lines.push(ln.trim()); if (lines.join(" ").length > 300) break; }
    return clip(lines.join(" "), 320);
  }
  function termLines(text) {
    const out = [];
    for (const raw of text.split("\n")) {
      const line = raw.replace(/^\s*(?:[-*•–]|\d+[.)])?\s*/, ""), m = /^([^:=\n]{2,60}?)\s*(?::|\s=\s|\s[—–-]\s)\s*(\S.{5,300})$/.exec(line); if (!m) continue;
      const term = squash(m[1]), def = squash(m[2]), tw = term.split(" "), dw = def.split(" ");
      if (tw.length > 5 || dw.length < 3 || def.length < 10 || /[.!?,;]$/.test(term) || /^[\d\s.,/-]+$/.test(term)) continue;
      if (def.split(/\s+/).filter(w => /^[A-Za-z][A-Za-z'-]{2,}$/.test(w)).length < 3) continue;   // a definition needs real words, not just symbols or numbers
      if (/\b(myself|yourself|matters|outline|body [a-z])\b/i.test(term)) continue;
      if (STOP_TERMS.has(term.toLowerCase().replace(/[^a-z ]/g, "").trim()) || STOP_FIRST.has(tw[0].toLowerCase())) continue;
      out.push({ term, def });
    }
    return out;
  }
  function buildCards(book, opt) {
    opt = opt || {}; const sid = opt.sid || "", cols = opt.colors || KEYS, defs = opt.defs === true, cards = [], seen = new Set();
    const push = c => { const key = c.type + "|" + c.front + "|" + c.back; if (seen.has(key) || cards.length >= MAX_CARDS) return; seen.add(key); c.id = fingerprint(c.pid + "|" + key); cards.push(c); };
    for (const p of (book.pages || [])) {
      if (sid && p.subjectId !== sid) continue; const text = String(p.text || ""); if (!text.trim()) continue;
      const base = { pid: p.id, sid: p.subjectId || "", title: p.title || "Untitled" }, segs = segments(text);
      const hl = typeof hlNorm === "function" ? hlNorm(p.hl, text.length) : [];
      for (const h of hl) {
        if (!cols.includes(h.c)) continue; const raw = text.slice(h.s, h.e), phrase = squash(raw); if (phrase.length < 2) continue;
        const i = segAt(segs, h.s), j = Math.max(i, segAt(segs, h.e - 1)); if (i < 0 || !segs[i]) continue;
        const ctxStart = segs[i].s, ctxEnd = segs[j].e, ctx = text.slice(ctxStart, ctxEnd), rest = squash(ctx.slice(0, h.s - ctxStart) + " " + ctx.slice(h.e - ctxStart));
        if (phrase.length > 110 || /\n/.test(raw.trim())) { push({ ...base, type: "recall", front: "Say it from memory: “" + clip(phrase.split(" ").slice(0, 6).join(" "), 40) + "…”", answer: clip(phrase, 400), back: clip(phrase, 400) }); continue; }
        if (rest.length < 12) {   // the highlight fills its whole line
          const prev = segs[i - 1]; if (prev && !/\n/.test(text.slice(prev.e, segs[i].s)) && /\?\s*$/.test(text.slice(prev.s, prev.e)) && squash(text.slice(prev.s, prev.e)).length >= 8) { push({ ...base, type: "qa", front: squash(text.slice(prev.s, prev.e)).replace(/^[-*•–]\s*/, ""), answer: clip(phrase.replace(/^\(|\)$/g, ""), 300), back: clip(phrase, 300) }); continue; }   // a question followed by its highlighted answer
          const words = phrase.split(" ").length, headingLike = words <= 6 && !/[=^<>*+\/]/.test(phrase) && !/[.!?:;]$/.test(phrase), nxt = headingLike ? belowLines(text, segs[j].e) : "";
          if (headingLike && nxt.length >= 8) push({ ...base, type: "define", front: "What is “" + clip(phrase, 80) + "”?", answer: nxt, back: nxt });   // a highlighted heading: the lines under it are the answer
          else if (words >= 3) push({ ...base, type: "recall", front: "Say it from memory: “" + clip(phrase.split(" ").slice(0, 5).join(" "), 40) + "…”", answer: clip(phrase, 400), back: clip(phrase, 400) });   // a whole highlighted sentence or formula
          continue;
        }
        if (ctx.length > 400) { push({ ...base, type: "recall", front: "Say it from memory: “" + clip(phrase.split(" ").slice(0, 6).join(" "), 40) + "…”", answer: clip(phrase, 400), back: clip(phrase, 400) }); continue; }
        const front = squash(ctx.slice(0, h.s - ctxStart) + "_____" + ctx.slice(h.e - ctxStart));
        push({ ...base, type: "cloze", front, answer: phrase, back: squash(ctx) });
      }
      if (defs) for (const t of termLines(text)) push({ ...base, type: "term", front: "Define: " + clip(t.term, 80), answer: clip(t.def, 320), back: clip(t.def, 320), term: t.term });
    }
    return cards;
  }

  /* ---------- scheduling (Leitner boxes) ---------- */
  function settings() { return ST().settings; }
  function deck() { const s = settings(); return buildCards(BOOK, { sid: s.sid, colors: s.colors, defs: s.defs }); }
  function counts(cards, t) {
    const st = ST(); t = t || today(); let due = 0, fresh = 0, mastered = 0, known = 0;
    cards.forEach(c => { const p = st.cards[c.id]; if (!p) fresh++; else { known++; if (p.due <= t) due++; if (p.box >= 4) mastered++; } });
    const used = st.newToday.day === t ? st.newToday.n : 0, newLeft = Math.max(0, settings().perDay - used);
    let next = ""; cards.forEach(c => { const p = st.cards[c.id]; if (p && p.due > t && (!next || p.due < next)) next = p.due; });
    return { total: cards.length, due, fresh, newToday: Math.min(fresh, newLeft), mastered, known, next };
  }
  function queueFor(cards, t) {
    const st = ST(); t = t || today(); const c = counts(cards, t);
    const due = cards.filter(x => st.cards[x.id] && st.cards[x.id].due <= t).sort((a, b) => st.cards[a.id].due.localeCompare(st.cards[b.id].due) || st.cards[a.id].box - st.cards[b.id].box);
    return [...due, ...cards.filter(x => !st.cards[x.id]).slice(0, c.newToday)];
  }
  function rate(card, ok, t) {
    const st = ST(); t = t || today(); let p = st.cards[card.id];
    if (!p) { p = st.cards[card.id] = { box: 1, due: t, seen: 0, ok: 0, last: "" }; if (st.newToday.day !== t) st.newToday = { day: t, n: 0 }; st.newToday.n++; }
    p.seen++; p.last = t;
    if (ok) { p.ok++; p.box = Math.min(5, p.box + 1); p.due = addDays(t, INTERVALS[p.box]); } else { p.box = 1; p.due = t; }   // "not yet" stays due today and comes back later in the same session
    const ids = Object.keys(st.cards); if (ids.length > MAX_PROGRESS) ids.sort((a, b) => (st.cards[a].last || "").localeCompare(st.cards[b].last || "")).slice(0, ids.length - MAX_PROGRESS).forEach(k => delete st.cards[k]);
    if (typeof markDirty === "function") markDirty();
    return p;
  }

  /* ---------- quiz ---------- */
  const shuffle = a => { const x = a.slice(); for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; } return x; };
  function buildQuiz(cards, n) {
    const ans = c => c.type === "cloze" ? c.answer : c.type === "term" ? c.term : c.front.replace(/^What is “|”\?$/g, "");
    const byAnswer = new Map(); cards.filter(c => c.type === "cloze" || c.type === "term" || c.type === "define").forEach(c => { const k = ans(c).toLowerCase(); if (!byAnswer.has(k)) byAnswer.set(k, c); });   // one question per distinct answer, ignoring capital letters
    const pool = [...byAnswer.values()]; if (pool.length < 4) return [];
    const out = [];
    for (const c of shuffle(pool)) {
      if (out.length >= (n || 10)) break;
      const right = ans(c), rl = right.length, others = shuffle(pool.filter(x => x !== c).map(ans)), near = others.filter(a => a.length >= rl * 0.4 && a.length <= rl * 2.5 + 8), sameSubject = pool.filter(x => x !== c && x.sid === c.sid).map(ans);
      const pick = [...new Set([...shuffle(sameSubject).filter(a => near.includes(a)), ...near, ...others])].slice(0, 3); if (pick.length < 3) continue;
      const q = c.type === "cloze" ? c.front : c.type === "term" ? "Which term means: " + c.back : "Which one is described here? " + c.back;
      out.push({ id: c.id, card: c, question: q, options: shuffle([right, ...pick]), right, explain: c.type === "cloze" ? c.back : c.type === "term" ? c.term + ": " + c.back : right + ": " + c.back });
    }
    return out;
  }

  /* ---------- study sheet ---------- */
  function sheetText(book, opt) {
    const sid = opt.sid || "", cols = opt.colors || KEYS, subs = book.subjects || [], lines = [], by = new Map(), terms = [];
    for (const p of (book.pages || [])) {
      if (sid && p.subjectId !== sid) continue; const text = String(p.text || ""), segs = segments(text), hl = typeof hlNorm === "function" ? hlNorm(p.hl, text.length) : [], items = [];
      for (const h of hl) { if (!cols.includes(h.c)) continue; const phrase = squash(text.slice(h.s, h.e)); if (phrase.length < 2) continue; let out = phrase; if (phrase.length < 30) { const i = segAt(segs, h.s), j = Math.max(i, segAt(segs, h.e - 1)); if (segs[i]) { const ctx = squash(text.slice(segs[i].s, segs[j].e)); if (ctx.length <= 300) out = ctx; } } if (!items.includes(out)) items.push(out); }
      if (opt.defs === true) termLines(text).forEach(t => terms.push([p.title || "Untitled", t.term + ": " + t.def]));
      if (items.length) { const key = p.subjectId || ""; if (!by.has(key)) by.set(key, []); by.get(key).push({ title: p.title || "Untitled", items }); }
    }
    if (!by.size && !terms.length) return "";
    for (const [key, pages] of by) { const sub = subs.find(s => s.id === key); lines.push((sub ? sub.name : "No subject").toUpperCase()); pages.forEach(pg => { lines.push("", pg.title); pg.items.forEach(i => lines.push("- " + i)); }); lines.push(""); }
    if (terms.length) { lines.push("KEY TERMS"); [...new Map(terms.map(t => [t[1], t])).values()].forEach(t => lines.push("- " + t[1])); lines.push(""); }
    return lines.join("\n").trim();
  }

  /* ---------- screens ---------- */
  const S = { view: "home", sess: null, quiz: null, preview: false, msg: "" };
  const host = () => $("studyLab");
  function chip(text, cls) { return mk("span", "chip " + (cls || ""), text); }
  function btn(text, act, cls, data) { const b = mk("button", cls || "btn", text); b.type = "button"; b.dataset.act = act; if (data) Object.entries(data).forEach(([k, v]) => b.dataset[k] = String(v)); return b; }
  function say(t) { const r = $("studyLive"); if (r) r.textContent = t; }
  const TYPE_LABEL = { cloze: "Fill in the blank", define: "What is it?", recall: "Say it from memory", term: "Term", qa: "Question" };
  const subjName = sid => { const s = (BOOK.subjects || []).find(x => x.id === sid); return s ? s.name : ""; };

  function renderHome(root) {
    const s = settings(), cards = deck(), c = counts(cards), st = ST();
    root.appendChild(mk("h2", "", "Study lab")); root.appendChild(mk("p", "muted", "Turn your own notes into flashcards, quizzes and study sheets. It works with what you already write: highlight key words, or write lines like “Term: definition”. Free, private, and nothing leaves your device."));
    // filters
    const f = mk("div", "sl-filters"), sel = document.createElement("select"); sel.id = "slSubject"; sel.setAttribute("aria-label", "Study which subject"); const all = mk("option", "", "All subjects"); all.value = ""; sel.appendChild(all); (BOOK.subjects || []).forEach(x => { const o = mk("option", "", x.name); o.value = x.id; sel.appendChild(o); }); sel.value = s.sid; f.appendChild(sel);
    const cg = mk("span", "sl-cols"); cg.setAttribute("role", "group"); cg.setAttribute("aria-label", "Highlight colours to use");
    [...KEYS].forEach(k => { const l = mk("label", "sl-col"), i = document.createElement("input"); i.type = "checkbox"; i.dataset.col = k; i.checked = s.colors.includes(k); const dot = mk("i", "sl-dot"); dot.dataset.c = k; l.append(i, dot, mk("span", "", NAMES[k])); cg.appendChild(l); }); f.appendChild(cg);
    const dl = mk("label", "sl-col"), di = document.createElement("input"); di.type = "checkbox"; di.id = "slDefs"; di.checked = s.defs; dl.append(di, mk("span", "", "Also make cards from “Term: definition” lines")); f.appendChild(dl);
    const pdl = mk("label", "sl-col"), pd = document.createElement("select"); pd.id = "slPerDay"; pd.setAttribute("aria-label", "New cards per day"); PER_DAY.forEach(n => { const o = mk("option", "", n + " new cards a day"); o.value = String(n); pd.appendChild(o); }); pd.value = String(s.perDay); pdl.appendChild(pd); f.appendChild(pdl);
    root.appendChild(f);
    if (!cards.length) {
      const e = mk("div", "sl-empty"); e.append(mk("h3", "", "No flashcards yet"), mk("p", "", (BOOK.pages || []).length ? "Cards come from your notes. Try one of these:" : "Write a note first, then come back. Cards come from your notes:"));
      const ul = mk("ul"); ["Highlight the important words in a note (select text, then pick a colour). Each highlight becomes a fill-in-the-blank card.", "Highlight a heading and write its explanation on the next line. That becomes a “What is it?” card.", "Write lines like “Photosynthesis: how plants turn light into food”, then tick “Also make cards from Term: definition lines” above. Each line becomes a term card."].forEach(t => ul.appendChild(mk("li", "", t))); e.appendChild(ul);
      if (s.sid || s.colors !== KEYS) e.appendChild(mk("p", "muted", "You have filters on (subject or colours). Loosening them may show more cards."));
      e.appendChild(btn("Open my notebook", "studyGoNotebook", "btn")); root.appendChild(e); return;
    }
    const tiles = mk("div", "sl-tiles"); [[c.total, "cards"], [c.due, "due today"], [c.newToday, "new to learn today"], [c.mastered, "well known"]].forEach(([n, l]) => { const t = mk("div", "sl-tile"); t.append(mk("b", "", String(n)), mk("span", "", l)); tiles.appendChild(t); }); root.appendChild(tiles);
    const q = queueFor(cards), actions = mk("div", "sl-actions");
    const start = btn(q.length ? "Start review · " + q.length + (q.length === 1 ? " card" : " cards") : "Nothing to review right now", "studyStart", "btn"); if (!q.length) { start.disabled = true; start.setAttribute("aria-disabled", "true"); } actions.appendChild(start);
    const quiz = buildQuiz(cards, 10); const qb = btn(quiz.length ? "Quiz me · " + quiz.length + " questions" : "Quiz me", "studyQuiz", "btn secondary"); if (!quiz.length) { qb.disabled = true; qb.setAttribute("aria-disabled", "true"); qb.title = "A quiz needs at least 4 different answers"; } actions.appendChild(qb);
    actions.append(btn("Make a study sheet", "studySheet", "btn secondary"), btn("See all cards", "studyPreview", "btn secondary")); root.appendChild(actions);
    if (!q.length) root.appendChild(mk("p", "sl-note", c.next ? "All caught up. Your next review is on " + niceDate(c.next) + "." : "All caught up. Add more highlights or term lines for new cards, or raise the new-cards-a-day limit."));
    else if (c.fresh > c.newToday) root.appendChild(mk("p", "muted sl-note", (c.fresh - c.newToday) + " more new cards are waiting. They unlock as you finish today’s cards, up to " + s.perDay + " new a day."));
    if (!quiz.length) root.appendChild(mk("p", "muted sl-note", "Quizzes need at least 4 different answers to choose from. Highlight a few more words or add term lines."));
    if (st.quizzes.length) { const last = st.quizzes.slice(-3).reverse(); root.appendChild(mk("p", "muted sl-note", "Recent quizzes: " + last.map(x => x.score + "/" + x.total + " (" + new Date(x.ts).toLocaleDateString("en", { month: "short", day: "numeric" }) + ")").join(" · "))); }
    if (S.msg) { const m = mk("p", "feedback sl-msg", S.msg); m.setAttribute("role", "status"); root.appendChild(m); }
    root.appendChild(mk("p", "muted sl-fine", "Cards are rebuilt from your notes every time, so they always match what your notes say now. Only your progress is saved, in your own notebook storage."));
  }

  function cardFace(card) {
    const wrap = mk("div", "sl-card"), top = mk("div", "sl-top"); top.appendChild(chip(TYPE_LABEL[card.type] || "Card", "kind-inappropriate")); const sn = subjName(card.sid); if (sn) top.appendChild(chip(sn, "")); top.appendChild(mk("small", "muted", "From “" + clip(card.title, 40) + "”")); wrap.appendChild(top);
    const q = mk("div", "sl-front"); if (card.type === "cloze") { card.front.split("_____").forEach((part, i, arr) => { q.appendChild(document.createTextNode(part)); if (i < arr.length - 1) q.appendChild(mk("span", "sl-blank", "      ")); }); } else q.textContent = card.front; wrap.appendChild(q); return wrap;
  }
  function renderReview(root) {
    const ss = S.sess, card = ss.queue[ss.i]; if (!card) { renderSummary(root); return; }
    const total = ss.queue.length, done = ss.i;
    const head = mk("div", "sl-head"); head.append(mk("h2", "", "Review"), mk("span", "muted", "Card " + Math.min(done + 1, total) + " of " + total)); head.appendChild(btn("End session", "studyEnd", "btn small secondary")); root.appendChild(head);
    const bar = mk("div", "sl-bar"); bar.setAttribute("role", "progressbar"); bar.setAttribute("aria-valuemin", "0"); bar.setAttribute("aria-valuemax", String(total)); bar.setAttribute("aria-valuenow", String(done)); const fill = mk("span"); fill.style.width = Math.round(done / total * 100) + "%"; bar.appendChild(fill); root.appendChild(bar);
    const face = cardFace(card); root.appendChild(face);
    if (!ss.shown) { const b = btn("Show answer", "studyReveal", "btn sl-big"); b.id = "slReveal"; root.appendChild(b); root.appendChild(mk("p", "muted sl-fine", "Try to answer in your head first. Press Space to show the answer.")); setTimeout(() => { const r = $("slReveal"); if (r) r.focus({ preventScroll: true }); }, 0); }
    else {
      const a = mk("div", "sl-answer"); a.appendChild(mk("small", "muted", "Answer")); a.appendChild(mk("b", "", card.answer)); if (card.type === "cloze" && card.back !== card.answer) a.appendChild(mk("p", "sl-sentence", card.back)); face.appendChild(a);
      const r = mk("div", "sl-rate"); const no = btn("Not yet", "studyRate", "btn secondary sl-big", { ok: 0 }), yes = btn("Got it", "studyRate", "btn sl-big", { ok: 1 }); yes.id = "slYes"; r.append(no, yes); root.appendChild(r);
      root.appendChild(mk("p", "muted sl-fine", "Not yet: you will see it again soon (press 1). Got it: it comes back later (press 2).")); const o = btn("Open this note", "studyOpenNote", "linkish", { pid: card.pid }); root.appendChild(o);
      setTimeout(() => { const y = $("slYes"); if (y) y.focus({ preventScroll: true }); }, 0);
    }
  }
  function renderSummary(root) {
    const ss = S.sess, cards = deck(), c = counts(cards); root.appendChild(mk("h2", "", "Session complete"));
    const t = mk("div", "sl-tiles"); [[ss.seen, "reviewed"], [ss.ok, "got it"], [ss.again, "not yet"], [ss.seen ? Math.round(ss.ok / ss.seen * 100) + "%" : "–", "recall"]].forEach(([n, l]) => { const d = mk("div", "sl-tile"); d.append(mk("b", "", String(n)), mk("span", "", l)); t.appendChild(d); }); root.appendChild(t);
    root.appendChild(mk("p", "sl-note", ss.seen ? (ss.again ? "The cards you missed will show up again. That repetition is what makes them stick." : "Nice work. Everything you reviewed is scheduled for later.") : "No cards were reviewed.") );
    root.appendChild(mk("p", "muted sl-note", c.due ? c.due + " cards are still due." : c.next ? "Next review: " + niceDate(c.next) + "." : ""));
    const a = mk("div", "sl-actions"); if (queueFor(cards).length) a.appendChild(btn("Keep going", "studyStart", "btn")); a.appendChild(btn("Quiz me", "studyQuiz", "btn secondary")); a.appendChild(btn("Back to Study lab", "studyHome", "btn secondary")); root.appendChild(a);
  }
  function renderQuiz(root) {
    const qz = S.quiz;
    if (qz.i >= qz.items.length) {
      root.appendChild(mk("h2", "", "Quiz result")); const t = mk("div", "sl-tiles"); [[qz.score + "/" + qz.items.length, "correct"], [Math.round(qz.score / qz.items.length * 100) + "%", "score"]].forEach(([n, l]) => { const d = mk("div", "sl-tile"); d.append(mk("b", "", n), mk("span", "", l)); t.appendChild(d); }); root.appendChild(t);
      if (qz.missed.length) { root.appendChild(mk("p", "sl-note", qz.missed.length + (qz.missed.length === 1 ? " question was" : " questions were") + " missed. They were added to your review pile for today.")); const ul = mk("ul", "sl-missed"); qz.missed.forEach(m => ul.appendChild(mk("li", "", m.explain))); root.appendChild(ul); } else root.appendChild(mk("p", "sl-note", "Perfect score. Well done."));
      const a = mk("div", "sl-actions"); a.append(btn("Another quiz", "studyQuiz", "btn"), btn("Review cards", "studyStart", "btn secondary"), btn("Back to Study lab", "studyHome", "btn secondary")); root.appendChild(a); return;
    }
    const it = qz.items[qz.i]; const head = mk("div", "sl-head"); head.append(mk("h2", "", "Quiz"), mk("span", "muted", "Question " + (qz.i + 1) + " of " + qz.items.length), btn("Stop", "studyHome", "btn small secondary")); root.appendChild(head);
    const box = mk("div", "sl-card"); const q = mk("div", "sl-front"); it.question.split("_____").forEach((p, i, arr) => { q.appendChild(document.createTextNode(p)); if (i < arr.length - 1) q.appendChild(mk("span", "sl-blank", "      ")); }); box.appendChild(q); root.appendChild(box);
    const opts = mk("div", "sl-opts"); opts.setAttribute("role", "group"); opts.setAttribute("aria-label", "Choose the answer");
    it.options.forEach((o, i) => { const b = btn(o, "studyAnswer", "sl-opt", { i }); if (qz.picked !== null) { b.disabled = true; if (o === it.right) { b.classList.add("ok"); b.appendChild(mk("em", "", " ✓ Correct")); } else if (i === qz.picked) { b.classList.add("bad"); b.appendChild(mk("em", "", " ✗ Not quite")); } } opts.appendChild(b); }); root.appendChild(opts);
    if (qz.picked !== null) { const ok = it.options[qz.picked] === it.right; const fb = mk("div", "sl-fb " + (ok ? "ok" : "bad")); fb.appendChild(mk("b", "", ok ? "Correct." : "Not quite. The answer is “" + it.right + "”.")); fb.appendChild(mk("p", "", it.explain)); root.appendChild(fb); root.appendChild(btn(qz.i + 1 >= qz.items.length ? "See my score" : "Next question", "studyNext", "btn")); }
  }
  function renderPreview(root) {
    const cards = deck(); root.append(mk("h2", "", "All cards (" + cards.length + ")"), mk("p", "muted", "This is exactly what will be asked. To change a card, edit or re-highlight the note it comes from."));
    root.appendChild(btn("Back to Study lab", "studyHome", "btn secondary")); const list = mk("div", "sl-list");
    cards.slice(0, 100).forEach(c => { const r = mk("div", "sl-prow"); r.append(chip(TYPE_LABEL[c.type] || "Card", "kind-inappropriate"), mk("b", "", c.front.replace(/_____/g, "_____")), mk("span", "", "→ " + c.answer), mk("small", "muted", "From “" + clip(c.title, 40) + "”" + (subjName(c.sid) ? " · " + subjName(c.sid) : ""))); list.appendChild(r); }); root.appendChild(list);
    if (cards.length > 100) root.appendChild(mk("p", "muted", "Showing the first 100 of " + cards.length + "."));
  }
  function render() {
    const root = host(); if (!root) return; if (typeof BOOKSTATE !== "undefined" && BOOKSTATE !== "ready" || !BOOK) { root.textContent = ""; root.appendChild(mk("p", "muted", "Open your notebook storage to use the Study lab.")); return; }
    root.textContent = ""; try {
      if (S.view === "review" && S.sess) renderReview(root); else if (S.view === "quiz" && S.quiz) renderQuiz(root); else if (S.view === "preview") renderPreview(root); else { S.view = "home"; renderHome(root); }
    } catch (e) { root.textContent = ""; root.appendChild(mk("p", "feedback", "The Study lab could not be drawn: " + e.message)); }
  }

  /* ---------- actions ---------- */
  function start() {
    const cards = deck(), q = queueFor(cards); if (!q.length) { S.msg = "Nothing is due right now."; S.view = "home"; render(); return; }
    S.sess = { queue: q.slice(), i: 0, shown: false, ok: 0, again: 0, seen: 0, requeued: {}, counted: {} }; S.view = "review"; S.msg = ""; render(); say("Review started. " + q.length + " cards.");
  }
  function reveal() { if (S.view === "review" && S.sess && !S.sess.shown) { S.sess.shown = true; render(); say("Answer shown."); } }
  function answer(ok) {
    const ss = S.sess; if (S.view !== "review" || !ss || !ss.shown) return; const card = ss.queue[ss.i]; if (!card) return;
    if (!ss.counted[card.id]) { ss.counted[card.id] = 1; ss.seen++; if (ok) ss.ok++; else ss.again++; }   // the first try is what counts
    rate(card, ok);
    if (!ok && (ss.requeued[card.id] || 0) < 2) { ss.requeued[card.id] = (ss.requeued[card.id] || 0) + 1; ss.queue.splice(Math.min(ss.queue.length, ss.i + 4), 0, card); }   // a missed card returns a few cards later, at most twice
    ss.i++; ss.shown = false; render(); say(ok ? "Got it." : "Not yet. You will see it again.");
  }
  function startQuiz() {
    const items = buildQuiz(deck(), 10); if (items.length < 1) { S.msg = "A quiz needs at least 4 different answers. Highlight a few more words or add term lines."; S.view = "home"; render(); return; }
    S.quiz = { items, i: 0, score: 0, picked: null, missed: [] }; S.view = "quiz"; S.msg = ""; render();
  }
  function pick(i) {
    const qz = S.quiz; if (!qz || qz.picked !== null) return; const it = qz.items[qz.i]; qz.picked = i; const ok = it.options[i] === it.right;
    if (ok) qz.score++; else { qz.missed.push(it); rate(it.card, false); }
    render(); say(ok ? "Correct." : "Not quite.");
  }
  function nextQ() {
    const qz = S.quiz; if (!qz) return; qz.i++; qz.picked = null;
    if (qz.i >= qz.items.length) { const st = ST(); st.quizzes.push({ ts: Date.now(), score: qz.score, total: qz.items.length, sid: settings().sid }); st.quizzes = st.quizzes.slice(-20); if (typeof markDirty === "function") markDirty(); }
    render();
  }
  async function makeSheet() {
    const s = settings(), text = sheetText(BOOK, { sid: s.sid, colors: s.colors, defs: s.defs });
    if (!text) { S.msg = "Nothing to put on a sheet yet. Highlight key points in your notes or write “Term: definition” lines first."; render(); return; }
    const name = s.sid ? subjName(s.sid) : "All subjects"; S.msg = "Saving…"; render();
    try { await saveIntelligenceNote("Study sheet: " + name + " (" + niceDate(today()) + ")", text, s.sid); S.msg = "Saved as a new note called “Study sheet: " + name + "”. Find it in your Notebook."; } catch (e) { S.msg = "Could not save the sheet: " + e.message; }
    render();
  }
  function openNote(el) { const p = (BOOK.pages || []).find(x => x.id === el.dataset.pid); if (!p) { toast("That note no longer exists."); return; } if (typeof openPage === "function") openPage(p.id); }

  const RD8_ACT = {
    studyStart: start, studyReveal: reveal, studyRate: el => answer(el.dataset.ok === "1"), studyEnd: () => { if (S.sess) { S.sess.queue.length = S.sess.i; } render(); },
    studyQuiz: startQuiz, studyAnswer: el => pick(+el.dataset.i), studyNext: nextQ, studySheet: makeSheet, studyPreview: () => { S.view = "preview"; render(); },
    studyHome: () => { S.view = "home"; S.msg = ""; render(); }, studyGoNotebook: () => { if (typeof goPage === "function") goPage("book"); }, studyOpenNote: openNote, goStudy: () => { if (typeof goPage === "function") goPage("intelligence"); S.view = "home"; start(); }
  };
  // settings changes (event delegation, so the screen can be redrawn freely)
  function wire() {
    const root = host(); if (!root || root.dataset.wired) return; root.dataset.wired = "1";
    root.addEventListener("change", e => {
      const t = e.target, s = settings();
      if (t.id === "slSubject") s.sid = t.value; else if (t.id === "slDefs") s.defs = t.checked; else if (t.id === "slPerDay") s.perDay = +t.value || 10;
      else if (t.dataset && t.dataset.col) { const on = [...root.querySelectorAll("input[data-col]")].filter(i => i.checked).map(i => i.dataset.col).join(""); s.colors = on || t.dataset.col; }
      else return; if (typeof markDirty === "function") markDirty(); S.msg = ""; render();
    });
  }
  document.addEventListener("keydown", e => {
    if (document.body.dataset.page !== "intelligence" || e.ctrlKey || e.metaKey || e.altKey) return; const tag = (e.target && e.target.tagName || "").toLowerCase(); if (tag === "input" || tag === "textarea" || tag === "select") return;
    if (S.view === "review" && S.sess) { if (e.key === " " || e.key === "Enter") { if (!S.sess.shown && tag !== "button") { e.preventDefault(); reveal(); } else if (!S.sess.shown) { /* the focused Show answer button handles it */ } } else if (e.key === "1" && S.sess.shown) { e.preventDefault(); answer(false); } else if (e.key === "2" && S.sess.shown) { e.preventDefault(); answer(true); } }
  });
  function renderStudy() { wire(); render(); }
  function summary() {   // for the dashboard card
    if (typeof BOOK === "undefined" || !BOOK || (typeof BOOKSTATE !== "undefined" && BOOKSTATE !== "ready")) return { total: 0, due: 0, newToday: 0 };
    try { const c = counts(deck()); return { total: c.total, due: c.due, newToday: c.newToday }; } catch (e) { return { total: 0, due: 0, newToday: 0 }; }
  }
  window.normStudy = normStudy; window.renderStudy = renderStudy; window.RD8_ACT = RD8_ACT; window.studySummary = summary;
  window.RD_STUDY = { buildCards, termLines, segments, queueFor, counts, rate, buildQuiz, sheetText, normStudy, fingerprint, start, INTERVALS, addDays, _S: S };
})();
