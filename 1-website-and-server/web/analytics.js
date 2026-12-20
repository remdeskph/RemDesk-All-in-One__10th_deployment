/* RemDesk study analytics: study streak, grade trend, projected final grade, dashboard "Study progress" card.
   Everything is calculated in the browser from the student's own notebook (BOOK). Nothing is sent anywhere.
   Notes on honesty (also shown on screen):
   - A "study day" is a day you saved a change in your notebook (note, lesson, score, event). The notebook records one
     day-stamp per day from now on; for days before that it uses the created/edited times already stored on notes and lessons.
   - The grade trend only uses scores that have a date. Undated scores are counted in your grade but left out of the trend.
   - The projection treats a category with at least one score as "in progress at its current average". */
(function () {
  "use strict";
  const DAY = 864e5, $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const pad = n => String(n).padStart(2, "0");
  const ymd = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  const today = () => ymd(new Date());
  const dayNum = s => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s); return m ? Math.floor(Date.UTC(+m[1], +m[2] - 1, +m[3]) / DAY) : NaN; };
  const fromNum = n => { const d = new Date(n * DAY); return d.getUTCFullYear() + "-" + pad(d.getUTCMonth() + 1) + "-" + pad(d.getUTCDate()); };
  const validDay = s => { if (typeof s !== "string") return ""; const n = dayNum(s); return Number.isFinite(n) && fromNum(n) === s && s >= "2000-01-01" && s <= "2100-12-31" ? s : ""; };
  const fmtPct = n => n == null ? "—" : (Math.round(n * 10) / 10) + "%";
  const shortDate = s => { const n = dayNum(s); if (!Number.isFinite(n)) return s; return new Date(n * DAY).toLocaleDateString("en", { month: "short", day: "numeric", timeZone: "UTC" }); };

  /* ---------- activity days ---------- */
  function normActivity(b) {
    const a = b.activity && typeof b.activity === "object" ? b.activity : {};
    const seen = new Set(); (Array.isArray(a.days) ? a.days : []).forEach(d => { const v = validDay(d); if (v) seen.add(v); });
    b.activity = { days: [...seen].sort().slice(-400) };
  }
  function record() {   // called whenever the notebook is saved: remember that today was a study day
    if (typeof BOOK === "undefined" || !BOOK) return;
    if (!BOOK.activity || !Array.isArray(BOOK.activity.days)) normActivity(BOOK);
    const t = today(), d = BOOK.activity.days; if (d[d.length - 1] !== t && !d.includes(t)) { d.push(t); d.sort(); if (d.length > 400) d.splice(0, d.length - 400); }
  }
  function activityDays(b) {
    const s = new Set((b.activity && b.activity.days) || []);
    const add = t => { if (+t > 0) { const v = ymd(new Date(+t)); s.add(v); } };
    (b.pages || []).forEach(p => { add(p.created); add(p.updated); add(p.opened); });
    (b.lessons || []).forEach(l => { add(l.created); add(l.updated); add(l.opened); });
    (b.events || []).forEach(e => add(e.created));
    (b.grades || []).forEach(g => add(g.updated));
    return s;
  }
  function streaks(b, now) {
    const set = activityDays(b), t = ymd(now || new Date()), tn = dayNum(t);
    let cur = 0, n = set.has(t) ? tn : set.has(fromNum(tn - 1)) ? tn - 1 : null;
    while (n != null && set.has(fromNum(n))) { cur++; n--; }
    const nums = [...set].map(dayNum).filter(Number.isFinite).sort((a, c) => a - c); let best = 0, run = 0, prev = null;
    nums.forEach(x => { run = prev != null && x === prev + 1 ? run + 1 : 1; if (run > best) best = run; prev = x; });
    const last14 = []; for (let i = 13; i >= 0; i--) last14.push({ day: fromNum(tn - i), on: set.has(fromNum(tn - i)) });
    let last30 = 0; for (let i = 0; i < 30; i++) if (set.has(fromNum(tn - i))) last30++;
    return { current: cur, longest: best, last30, last14, activeToday: set.has(t) };
  }

  /* ---------- grades: trend and projection ---------- */
  const calc = c => (typeof grCalc === "function" ? grCalc(c) : { grade: null, gradedW: 0, sum: 0, totalW: 0 });
  function series(c) {   // course grade as of each date on which a scored item was dated
    const dated = k => k.items.filter(i => i.date && i.score != null && i.total > 0);
    const dates = [...new Set(c.cats.flatMap(k => dated(k).map(i => i.date)))].sort();
    return dates.map(d => ({ date: d, grade: calc({ ...c, cats: c.cats.map(k => ({ ...k, items: k.items.filter(i => i.date && i.date <= d) })) }).grade })).filter(p => p.grade != null);
  }
  function undatedCount(c) { return c.cats.reduce((n, k) => n + k.items.filter(i => i.score != null && i.total > 0 && !i.date).length, 0); }
  function project(c) {
    const r = calc(c), T = r.totalW; if (!(T > 0) || r.grade == null) return null;
    const rem = Math.max(0, T - r.gradedW), cur = r.grade, f = x => (r.sum + rem * x) / T;
    const out = { current: cur, remaining: rem, worst: f(0), best: f(100), same: f(cur), passing: c.passing };
    out.secured = out.worst >= c.passing; out.impossible = out.best < c.passing;
    out.needAvg = rem > 0.0001 && !out.secured && !out.impossible ? (c.passing * T - r.sum) / rem : null;
    return out;
  }
  function trendSvg(pts, passing) {
    const W = 520, H = 190, L = 38, R = 14, T = 14, B = 28, n0 = dayNum(pts[0].date), n1 = dayNum(pts[pts.length - 1].date), span = Math.max(1, n1 - n0);
    const lo = Math.max(0, Math.floor((Math.min(passing, ...pts.map(p => p.grade)) - 8) / 10) * 10), hi = 100, X = d => L + (dayNum(d) - n0) / span * (W - L - R), Y = v => T + (H - T - B) * (1 - (v - lo) / (hi - lo));
    let g = ""; for (let v = lo; v <= hi; v += 10) g += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(v).toFixed(1) + '" y2="' + Y(v).toFixed(1) + '" style="stroke:var(--line)" stroke-width="1"/><text x="' + (L - 6) + '" y="' + (Y(v) + 4).toFixed(1) + '" text-anchor="end" font-size="10" style="fill:var(--muted)">' + v + '</text>';
    const line = pts.map((p, i) => (i ? "L" : "M") + X(p.date).toFixed(1) + " " + Y(p.grade).toFixed(1)).join(" ");
    const dots = pts.map(p => '<circle cx="' + X(p.date).toFixed(1) + '" cy="' + Y(p.grade).toFixed(1) + '" r="4" style="fill:var(--brand)"><title>' + esc(shortDate(p.date) + ": " + fmtPct(p.grade)) + '</title></circle>').join("");
    const py = Y(passing).toFixed(1);
    return '<svg viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="' + esc("Grade over time, from " + fmtPct(pts[0].grade) + " on " + shortDate(pts[0].date) + " to " + fmtPct(pts[pts.length - 1].grade) + " on " + shortDate(pts[pts.length - 1].date) + ". Passing mark " + passing + " percent.") + '" class="an-svg">' + g +
      '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + py + '" y2="' + py + '" style="stroke:var(--orange-ink)" stroke-width="1.5" stroke-dasharray="5 4"/><text x="' + (W - R) + '" y="' + (Number(py) - 5) + '" text-anchor="end" font-size="10" style="fill:var(--orange-ink)">passing ' + passing + '%</text>' +
      '<path d="' + line + '" fill="none" style="stroke:var(--brand)" stroke-width="2.5" stroke-linejoin="round"/>' + dots +
      '<text x="' + L + '" y="' + (H - 8) + '" font-size="10" style="fill:var(--muted)">' + esc(shortDate(pts[0].date)) + '</text><text x="' + (W - R) + '" y="' + (H - 8) + '" text-anchor="end" font-size="10" style="fill:var(--muted)">' + esc(shortDate(pts[pts.length - 1].date)) + '</text></svg>';
  }
  function renderGradeExtras() {   // fills #grProj and #grTrend on the Grade Tracker page for the open course
    const P = $("grProj"), Tn = $("grTrend"); if (!P || !Tn || typeof grCourse !== "function") return;
    const c = grCourse(); if (!c) { P.textContent = ""; Tn.textContent = ""; return; }
    const pr = project(c);
    if (!pr) { P.innerHTML = "<h3>Projected final grade</h3><p class=\"muted\">Add scores to see where you are heading.</p>"; }
    else {
      let verdict;
      if (pr.remaining <= 0.0001) verdict = "Every category has scores, so this is your grade unless you add more.";
      else if (pr.secured) verdict = "You have already secured the passing mark of " + c.passing + "%, even with 0% on the rest.";
      else if (pr.impossible) verdict = "Even a perfect score on the remaining work would finish below the passing mark of " + c.passing + "%.";
      else verdict = "To reach " + c.passing + " you need an average of " + fmtPct(pr.needAvg) + " on the remaining " + (Math.round(pr.remaining * 10) / 10) + "% of the grade.";
      P.innerHTML = "<h3>Projected final grade</h3>" + (pr.remaining > 0.0001 ? '<div class="an-range"><div><small>If the rest is 0%</small><b>' + fmtPct(pr.worst) + '</b></div><div class="mid"><small>At your current average</small><b>' + fmtPct(pr.same) + '</b></div><div><small>If the rest is perfect</small><b>' + fmtPct(pr.best) + "</b></div></div>" : "") + "<p>" + esc(verdict) + '</p><p class="muted an-fine">Categories that already have a score count as in progress at their current average. Only categories with no scores yet count as remaining work.</p>';
    }
    const pts = series(c), und = undatedCount(c);
    let h = "<h3>Grade over time</h3>";
    if (pts.length >= 2) {
      const d = pts[pts.length - 1].grade - pts[0].grade;
      h += trendSvg(pts, c.passing) + '<p class="an-fine">' + (Math.abs(d) < 0.05 ? "Flat" : d > 0 ? "Up " + (Math.round(d * 10) / 10) + " points" : "Down " + (Math.round(-d * 10) / 10) + " points") + " since " + esc(shortDate(pts[0].date)) + ".</p>";
    } else h += '<p class="muted">Give at least two scores different dates to see your trend. New scores get today\'s date automatically.</p>';
    if (und) h += '<p class="muted an-fine">' + und + " scored item" + (und === 1 ? " has" : "s have") + " no date. " + (und === 1 ? "It counts" : "They count") + " in your grade but are left out of this trend. Add a date to include " + (und === 1 ? "it" : "them") + ".</p>";
    Tn.innerHTML = h;
  }

  /* ---------- dashboard card ---------- */
  function mk(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function renderSide(el) {
    if (typeof BOOK === "undefined" || !BOOK || (typeof BOOKSTATE !== "undefined" && BOOKSTATE !== "ready")) return;
    const s = streaks(BOOK), card = mk("section", "an-card"); card.setAttribute("aria-label", "Study progress");
    card.appendChild(mk("h3", "", "Study progress"));
    const st = mk("div", "an-stats");
    [[s.current, s.current === 1 ? "day streak" : "day streak"], [s.longest, "longest"], [s.last30, "active days, last 30"]].forEach(a => { const d = mk("div"); d.append(mk("b", "", String(a[0])), mk("small", "", a[1])); st.appendChild(d); });
    card.appendChild(st);
    const dots = mk("div", "an-dots"); dots.setAttribute("role", "img"); dots.setAttribute("aria-label", "Active on " + s.last14.filter(x => x.on).length + " of the last 14 days");
    s.last14.forEach(x => { const i = mk("i", x.on ? "on" : ""); i.title = shortDate(x.day) + (x.on ? ": studied" : ""); dots.appendChild(i); });
    card.appendChild(dots);
    card.appendChild(mk("p", "an-fine muted", s.current === 0 ? "No streak right now. Saving any change in your notebook today starts one." : s.activeToday ? "You studied today. Keep it going tomorrow." : "Study today to keep your streak alive."));
    if (typeof studySummary === "function") { const f = studySummary(); if (f.total) { const r = mk("div", "an-flash"); r.append(mk("b", "", f.due + " flashcard" + (f.due === 1 ? "" : "s") + " due"), mk("small", "muted", f.newToday ? f.newToday + " new to learn today" : "from your highlights")); if (f.due || f.newToday) { const b = mk("button", "btn small", "Review now"); b.type = "button"; b.dataset.act = "goStudy"; r.appendChild(b); } card.appendChild(r); } }
    const courses = (BOOK.grades || []).map(c => ({ c, g: calc(c).grade })).filter(x => x.g != null).slice(0, 4);
    if (courses.length) {
      card.appendChild(mk("h4", "", "Grades"));
      courses.forEach(({ c, g }) => {
        const row = mk("div", "an-course"), top = mk("div", "r1"); top.append(mk("b", "", c.name), mk("small", g >= c.passing ? "ok" : "low", fmtPct(g) + (g >= c.passing ? " · passing" : " · below " + c.passing + "%")));
        const bar = mk("div", "bar"), f = mk("span"); f.style.width = Math.max(0, Math.min(100, g)) + "%"; bar.appendChild(f); const m = mk("em"); m.style.left = Math.max(0, Math.min(100, c.passing)) + "%"; m.title = "Passing mark"; bar.appendChild(m);
        row.append(top, bar); card.appendChild(row);
      });
      const b = mk("button", "btn small secondary", "Open Grade Tracker"); b.type = "button"; b.dataset.act = "goGrades"; b.style.cssText = "margin-top:10px;width:100%"; card.appendChild(b);
    }
    el.appendChild(card);
  }
  window.normActivity = normActivity; window.anRecord = record; window.anRenderSide = renderSide; window.anRenderGrade = renderGradeExtras; window.anToday = today; window.anValidDay = validDay;
  window.RD_ANALYTICS = { streaks, series, project, activityDays, undatedCount };
})();
