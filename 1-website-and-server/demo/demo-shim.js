/* RemDesk DEMO shim. Used ONLY by scripts/build-demo.mjs. It is NOT part of web/ and never ships to production.
   It pretends to be the RemDesk server (in memory) and pre-loads a fake student with sample notebook data on this
   device's browser storage, so the demo opens already signed in with no backend. Nothing leaves the browser. */
(function () {
  "use strict";
  var DAY = 864e5, NOW = Date.now();
  var UID = "demo-student", AID = "demo-admin", TOKEN_KEY = "passpathToken", dbName = function (u) { return "passpath-" + u; }, metaKey = function (u) { return "passpath:" + u + ":meta"; };
  var USER = { id: UID, name: "Demo Student", email: "demo@remdesk.test", role: "student", plan: "premium", planExpires: NOW + 30 * DAY }, ADMIN = { id: AID, name: "Demo Admin", email: "admin@remdesk.test", role: "admin", plan: "premium", planExpires: 0 };
  function curUser() { return localStorage.getItem(TOKEN_KEY) === "demo-admin-token" ? ADMIN : USER; }

  /* ---------- sample notebook (lives in this browser's IndexedDB, exactly like a real "this device" notebook) ---------- */
  function ymd(offset) { var d = new Date(NOW + offset * DAY); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
  function hl(text, marks) { var out = []; marks.forEach(function (m) { var i = text.indexOf(m[0]); if (i >= 0) out.push({ s: i, e: i + m[0].length, c: m[1] }); }); return out; }
  function page(id, title, sid, text, marks, o) { o = o || {}; return { id: id, title: title, subjectId: sid, text: text, hl: hl(text, marks || []), files: [], pinned: !!o.pin, fav: !!o.fav, opened: o.opened || 0, created: NOW - (o.age || 5) * DAY, updated: NOW - (o.upd == null ? 1 : o.upd) * DAY }; }
  function seedBook() {
    var subjects = [
      { id: "s-math", name: "Mathematics", color: "#5446c9" }, { id: "s-sci", name: "Science", color: "#0f9d74" },
      { id: "s-prog", name: "Programming", color: "#2f80ed" }, { id: "s-eng", name: "English", color: "#f08a24" }];
    var quad = "The quadratic formula solves ax^2 + bx + c = 0.\n\nx = (-b +/- sqrt(b^2 - 4ac)) / 2a\n\nThe discriminant is b^2 - 4ac.\n- If it is positive: two real roots.\n- If it is zero: one repeated root.\n- If it is negative: no real roots.\n\nRemember: check that a is not zero before using the formula.";
    var deriv = "Power rule: d/dx of x^n is n * x^(n-1).\nConstant rule: the derivative of a constant is 0.\nSum rule: differentiate each term separately.\n\nExample: f(x) = 3x^4 - 2x + 7 gives f'(x) = 12x^3 - 2.";
    var photo = "Photosynthesis turns light energy into chemical energy.\n\nOverall: 6CO2 + 6H2O + light -> C6H12O6 + 6O2\n\nLight reactions (thylakoid membranes): make ATP and NADPH, release oxygen.\nCalvin cycle (stroma): uses ATP and NADPH to build glucose from CO2.\n\nQuiz myself: Where does the oxygen come from? (Water, not CO2.)";
    var lab = "Titration lab: find the concentration of an unknown acid using 0.10 M NaOH.\n\nEndpoint: the indicator turns faint pink and stays for 30 seconds.\nResults: 24.6 mL of NaOH needed for 25.0 mL of acid.\nCalculated concentration: about 0.098 M.\nSources of error: overshooting the endpoint, air bubble in the burette.";
    var clos = "A closure is a function that remembers the variables from the place where it was created.\n\nfunction counter() {\n  let n = 0;\n  return () => ++n;\n}\nconst c = counter();\nc(); // 1\nc(); // 2\n\nWhy it matters: private state, callbacks, and event handlers all use closures.";
    var bigo = "Big-O cheat sheet (worst case)\nO(1): array index lookup\nO(log n): binary search\nO(n): linear scan\nO(n log n): merge sort\nO(n^2): nested loops, bubble sort\n\nTip: drop constants and lower-order terms.";
    var essay = "Essay outline: climate change and coastal cities\n\n1. Hook: a flooded street in Manila during a typhoon.\n2. Thesis: coastal cities need adaptation, not only prevention.\n3. Body A: sea-level rise and storm surge.\n4. Body B: mangrove restoration and drainage upgrades.\n5. Counter-argument: cost versus benefit.\n6. Conclusion: act now, plan for the long term.";
    var quick = "Reminder: bring calculator and valid ID for the midterm. Review chapter 4 examples tonight.";
    var pages = [
      page("p-quad", "Quadratic formula", "s-math", quad, [["x = (-b +/- sqrt(b^2 - 4ac)) / 2a", "y"], ["The discriminant is b^2 - 4ac.", "g"], ["check that a is not zero", "p"]], { pin: true, opened: NOW - 2 * 36e5, age: 12, upd: 0 }),
      page("p-deriv", "Derivatives: power rule", "s-math", deriv, [["Power rule", "y"], ["f'(x) = 12x^3 - 2", "b"]], { age: 9, upd: 2 }),
      page("p-photo", "Photosynthesis summary", "s-sci", photo, [["Light reactions", "g"], ["Calvin cycle", "b"], ["Water, not CO2", "p"]], { fav: true, age: 20, upd: 3 }),
      page("p-lab", "Lab report: titration", "s-sci", lab, [["about 0.098 M", "y"]], { age: 6, upd: 4 }),
      page("p-clos", "JavaScript closures", "s-prog", clos, [["remembers the variables", "y"]], { fav: true, opened: NOW - 6 * 36e5, age: 15, upd: 1 }),
      page("p-bigo", "Big-O cheat sheet", "s-prog", bigo, [["drop constants and lower-order terms", "g"]], { pin: true, age: 14, upd: 5 }),
      page("p-essay", "Essay outline: climate change", "s-eng", essay, [["Thesis", "b"]], { age: 4, upd: 0 }),
      page("p-quick", "Quick note", "", quick, [["valid ID", "p"]], { age: 1, upd: 0 })
    ];
    var lessons = [
      { id: "l-alg", title: "Algebra, week 3: quadratics", subjectId: "s-math", description: "Factoring, completing the square and the quadratic formula. Practice set due Friday.", files: [], noteIds: ["p-quad"], pinned: true, fav: false, opened: NOW - 3 * 36e5, created: NOW - 10 * DAY, updated: NOW - 1 * DAY },
      { id: "l-cell", title: "Cell biology introduction", subjectId: "s-sci", description: "Organelles, membranes and how energy moves through a cell.", files: [], noteIds: ["p-photo"], pinned: false, fav: true, opened: NOW - 2 * DAY, created: NOW - 16 * DAY, updated: NOW - 3 * DAY }
    ];
    var events = [
      { id: "e-mid", title: "Calculus midterm exam", kind: "exam", date: ymd(3), time: "09:00", remind: 1440, subjectId: "s-math", notes: "Chapters 1 to 4. Bring calculator and ID.", done: false, created: NOW - 5 * DAY },
      { id: "e-ess", title: "Essay draft due", kind: "assignment", date: ymd(1), time: "23:59", remind: 60, subjectId: "s-eng", notes: "", done: false, created: NOW - 4 * DAY },
      { id: "e-proj", title: "Programming project demo", kind: "project", date: ymd(10), time: "14:00", remind: 10080, subjectId: "s-prog", notes: "Show the to-do app with saved data.", done: false, created: NOW - 6 * DAY },
      { id: "e-study", title: "Study group: derivatives", kind: "task", date: ymd(0), time: "18:00", remind: 60, subjectId: "s-math", notes: "", done: false, created: NOW - 2 * DAY }
    ];
    var grades = [{ id: "g-calc", name: "Calculus 1", subjectId: "s-math", passing: 75, updated: NOW - DAY, cats: [
      { id: "gc-q", name: "Quizzes", weight: 20, method: "avg", drop: 1, items: [{ id: "gi1", name: "Quiz 1", score: 8, total: 10, date: ymd(-28) }, { id: "gi2", name: "Quiz 2", score: 9, total: 10, date: ymd(-21) }, { id: "gi3", name: "Quiz 3", score: 6, total: 10, date: ymd(-14) }] },
      { id: "gc-m", name: "Midterm exam", weight: 30, method: "points", drop: 0, items: [{ id: "gi4", name: "Midterm", score: 78, total: 100, date: ymd(-7) }] },
      { id: "gc-f", name: "Final exam", weight: 40, method: "points", drop: 0, items: [] },
      { id: "gc-p", name: "Participation", weight: 10, method: "points", drop: 0, items: [{ id: "gi5", name: "Participation", score: 19, total: 20, date: "" }] }] }];
    return { v: 3, updated: NOW, subjects: subjects, profile: { name: "Demo Student", school: "Sample State University", course: "BS Information Technology", bio: "A test account for previewing RemDesk. Nothing here is real.", showPublic: false }, pages: pages, lessons: lessons, events: events, grades: grades, trash: [], mocks: [], stats: {}, cur: "", activity: { days: [0, 1, 2, 3, 4, 5, 9, 10, 11, 12, 16, 17, 23].map(function (n) { return ymd(-n); }).sort() } };
  }

  /* ---------- seed browser storage once, before the app reads it ---------- */
  function idbOpen(uid) { return new Promise(function (ok, no) { var r = indexedDB.open(dbName(uid), 1); r.onupgradeneeded = function () { r.result.createObjectStore("kv"); r.result.createObjectStore("files"); }; r.onsuccess = function () { ok(r.result); }; r.onerror = function () { no(r.error); }; }); }
  var seeded = {};
  function seed(uid) {
    if (seeded[uid]) return seeded[uid];
    seeded[uid] = (async function () {
      try {
        if (!localStorage.getItem(metaKey(uid))) localStorage.setItem(metaKey(uid), JSON.stringify({ store: "device", ack: true }));
        var db = await idbOpen(uid);
        var has = await new Promise(function (ok) { var t = db.transaction("kv", "readonly"), q = t.objectStore("kv").get("book"); t.oncomplete = function () { ok(!!q.result); }; t.onerror = function () { ok(false); }; });
        if (!has) await new Promise(function (ok) { var t = db.transaction("kv", "readwrite"); t.objectStore("kv").put(seedBook(), "book"); t.oncomplete = ok; t.onerror = ok; });
        db.close();
      } catch (e) { /* the app reports storage problems itself */ }
    })();
    return seeded[uid];
  }
  // First load: sign the student in (unless someone is already signed in) and make sure their notebook exists BEFORE app.js asks for it.
  // Each demo file opens in its own role: the admin file as the admin, the student file as the student. (file:// pages share browser storage, so this is set on every open.)
  var ADMIN_BUILD = window.RD_DEMO_ADMIN === true;
  try { localStorage.setItem(TOKEN_KEY, ADMIN_BUILD ? "demo-admin-token" : "demo-token"); } catch (e) {}
  var firstSeed = seed(curUser().id);

  /* ---------- in-memory community ---------- */
  var CATS = ["Mathematics", "English", "Science", "Information Technology", "Engineering", "Nursing", "Accountancy", "Education", "Business", "Civil Service Examination", "LET Review", "General Academic Discussions"].map(function (n, i) { return { id: i + 1, name: n }; });
  var cid = function (n) { return CATS.filter(function (c) { return c.name === n; })[0].id; };
  var uuid = function (n) { return "00000000-0000-4000-8000-" + String(n).padStart(12, "0"); };
  var AUTH = { 1: { id: uuid(1), name: "Joshua Dela Cruz", school: "Sample State University", course: "BS Mathematics" }, 2: { id: uuid(2), name: "Bea Villanueva", school: "Demo Institute of Technology", course: "BS Computer Science" }, 3: { id: uuid(3), name: "Rafael Mendoza", school: "", course: "" } };
  var POSTS = [
    { n: 1, a: 1, c: "Mathematics", t: "Three ways to remember the quadratic formula", d: "Memory tricks that helped my whole class pass the algebra quiz.", b: "1) Sing it to a tune you already know.\n2) Derive it once by completing the square, then you will never forget the shape.\n3) Always compute the discriminant first. It tells you how many roots to expect before you do the heavy work.\n\nTry the practice set at the end of chapter 3 and check whether your answers match.", h: 14, ago: 5 },
    { n: 2, a: 2, c: "Information Technology", t: "Big-O explained with a library analogy", d: "Finding a book on a shelf: scan every book, or use the catalogue?", b: "Linear search is walking along every shelf: O(n). Binary search on a sorted shelf is opening the middle and halving the problem each time: O(log n).\n\nSorting the shelf first costs time, but if you will search many times it pays off. That trade-off is most of what Big-O helps you think about.", h: 22, ago: 27 },
    { n: 3, a: 3, c: "Science", t: "Where does the oxygen in photosynthesis come from?", d: "A common exam trap, explained in a few lines.", b: "Many students answer carbon dioxide. The oxygen released comes from splitting water in the light reactions. The carbon dioxide's oxygen ends up inside the glucose and in water formed during the Calvin cycle.\n\nThis was proven with isotope-labelled water in classic experiments. Please verify with your own textbook too.", h: 9, ago: 50 },
    { n: 1, a: 1, c: "LET Review", t: "How I organised my LET review schedule", d: "A 12-week plan split by subject area.", b: "Weeks 1 to 4: General Education. Weeks 5 to 8: Professional Education. Weeks 9 to 11: specialisation. Week 12: full practice exams under timed conditions.\n\nI kept a short error log after every practice test and re-read it every weekend.", h: 31, ago: 80 },
    { n: 2, a: 2, c: "General Academic Discussions", t: "Study spots that actually work for you?", d: "Library, cafe, or home? Share what helps you focus.", b: "I focus best in the library with headphones and a two-hour phone-free block. At home I get distracted within minutes. What works for you, and how long can you stay focused before you need a break?", h: 6, ago: 120 }
  ].map(function (p, i) { return { id: uuid(100 + i), author: AUTH[p.a], category: p.c, categoryId: cid(p.c), title: p.t, description: p.d, body: p.b, createdAt: NOW - p.ago * 36e5, helpers: p.h, comments: [] }; });
  var CMTS = {}, HELPED = {}, FOLLOW = {}, GONE = [], REVIEW = {};
  CMTS[POSTS[0].id] = [{ id: uuid(500), parentId: "", body: "The discriminant tip saved me on the last quiz. Thank you!", author: AUTH[2], createdAt: NOW - 3 * 36e5, mine: false }, { id: uuid(501), parentId: uuid(500), body: "Glad it helped! Good luck on the midterm.", author: AUTH[1], createdAt: NOW - 2 * 36e5, mine: false }];
  CMTS[POSTS[1].id] = [{ id: uuid(502), parentId: "", body: "The library analogy finally made binary search click for me.", author: AUTH[3], createdAt: NOW - 20 * 36e5, mine: false }];
  var nextId = 900;
  function deco(p) { return { id: p.id, title: p.title, description: p.description, body: p.body, categoryId: p.categoryId, category: p.category, author: p.author, createdAt: p.createdAt, helpful: p.helpers + (HELPED[p.id] ? 1 : 0), iHelped: !!HELPED[p.id], comments: (CMTS[p.id] || []).length, mine: p.author.id === UID, iFollow: !!FOLLOW[p.author.id] }; }
  function resp(status, data) { return new Response(JSON.stringify(data), { status: status, headers: { "Content-Type": "application/json" } }); }
  function bad(m) { return resp(400, { error: m }); }

  /* ---------- fake student directory + admin routes (only used when signed in as admin@remdesk.test) ---------- */
  var NAMES = ["Joshua Dela Cruz", "Bea Villanueva", "Rafael Mendoza", "Maria Santos", "Luis Garcia", "Anna Reyes", "Paolo Cruz", "Kim Navarro", "Trisha Lim", "Daniel Ramos", "Camille Torres"];
  var FAKE = [{ id: UID, name: "Demo Student", email: "demo@remdesk.test", plan: "premium", exp: NOW + 30 * DAY, created: NOW - 2 * DAY, suspended: false, until: 0, reason: "" }].concat(NAMES.map(function (n, i) { return { id: i < 3 ? uuid(i + 1) : uuid(20 + i), name: n, email: n.toLowerCase().replace(/[^a-z]+/g, ".") + "@example.test", plan: i % 3 === 0 ? "premium" : "free", exp: i % 3 === 0 ? NOW + (10 + i) * DAY : 0, created: NOW - (i * 2 + 1) * DAY, suspended: i === 8, until: 0, reason: i === 8 ? "Repeated spam in comments" : "" }; }));
  var AUDIT = [{ ts: NOW - 3 * DAY, by: "Demo Admin", action: "plan:premium", target: "Joshua Dela Cruz", detail: "30 days" }, { ts: NOW - 2 * DAY, by: "Demo Admin", action: "community:remove", target: "", detail: "" }, { ts: NOW - 1 * DAY, by: "Demo Admin", action: "user:suspend", target: "Trisha Lim", detail: "until reinstated: Repeated spam in comments" }, { ts: NOW - 20 * 36e5, by: "Demo Admin", action: "category:add", target: "Nursing", detail: "" }];
  var REPORTS = [{ id: uuid(700), type: "post", kind: "plagiarism", reason: "Copied from the textbook", details: "The three tips are copied nearly word for word from the textbook.", source: "Stewart, Calculus (8th ed.), ch. 3", ts: NOW - 5 * 36e5, reporter: "Bea Villanueva", status: "open", postIndex: 0 }, { id: uuid(701), type: "post", kind: "inappropriate", reason: "Looks like spam", details: "", source: "", ts: NOW - 9 * 36e5, reporter: "Rafael Mendoza", status: "open", postIndex: 4 }];
  var ALERTS = [{ id: uuid(800), kind: "threat", level: "critical", source: "message", summary: "Death threat", excerpt: "To: Ella Peach\n(sample text for the demo only)", held: false, status: "open", ts: NOW - 36e5, user: { id: uuid(1), name: "Sample Student", email: "sample@example.com", plan: "free", suspended: false } }, { id: uuid(801), kind: "free_abuse", level: "warning", source: "account", summary: "Keeps hitting the free daily comment limit", excerpt: "", held: false, status: "open", ts: NOW - 5 * 36e5, user: null }, { id: uuid(802), kind: "breach", level: "warning", source: "account", summary: "A student account tried to use an admin function", excerpt: "", held: false, status: "open", ts: NOW - 9 * 36e5, user: null }];
  var ISSUES = [{ id: uuid(810), route: "GET /api/community/feed", message: "Sample error for the demo", count: 3, firstSeen: NOW - 2 * DAY, lastSeen: NOW - 36e5, status: "open" }];
  var ANNS = [{ id: uuid(820), kind: "system", title: "Saving notes is slow for some students", body: "We are looking into it. Your notes are safe.", eventAt: 0, shoutName: "", status: "live", pinned: true, createdAt: NOW - 36e5 }, { id: uuid(821), kind: "event", title: "Study jam this Saturday", body: "Join the online study jam. Bring your questions.", eventAt: NOW + 3 * DAY, shoutName: "", status: "live", pinned: false, createdAt: NOW - 2 * DAY }];
  var TICKETS = [{ id: uuid(830), category: "technical", subject: "My notes will not save", message: "I click save and nothing happens on my phone.", context: "Page: book", status: "open", reply: "", repliedAt: 0, ts: NOW - 2 * 36e5, student: { id: uuid(1), name: "Sample Student", email: "sample@example.com", plan: "free", suspended: false } }];
  function studentView() { var f = FAKE[0]; return f.suspended ? Object.assign({}, USER, { suspension: { reason: f.reason, until: f.until } }) : Object.assign({}, USER, { suspension: null }); }
  function isSusp(f) { return f.suspended && (!f.until || f.until > Date.now()); }
  function arow(f) { return { id: f.id, name: f.name, email: f.email, role: "student", plan: f.plan === "premium" && (!f.exp || f.exp > Date.now()) ? "premium" : "free", planExpires: f.exp, createdAt: f.created, suspended: isSusp(f), suspendedUntil: f.until }; }
  function log(action, target, detail) { AUDIT.unshift({ ts: Date.now(), by: "Demo Admin", action: action, target: target, detail: detail || "" }); }
  function adminRoute(method, p, url, body) {
    var sp = url.searchParams, m, b = body || {};
    if (method === "GET" && p === "/api/admin/users") { var q = (sp.get("q") || "").toLowerCase(), st = sp.get("status") || ""; var l = FAKE.filter(function (f) { return !q || f.email.indexOf(q) >= 0 || f.name.toLowerCase().indexOf(q) >= 0; }).map(arow).filter(function (r) { return !st || (st === "suspended" ? r.suspended : r.plan === st); }); return resp(200, { users: l, more: false, next: 0 }); }
    m = p.match(/^\/api\/admin\/users\/([^/]+)$/); if (m && method === "GET") { var f = FAKE.filter(function (x) { return x.id === m[1]; })[0]; if (!f) return resp(404, { error: "Student not found." }); var seedN = f.name.length; return resp(200, { user: Object.assign(arow(f), { consentAt: f.created, suspendReason: isSusp(f) ? f.reason : "", publicProfileShown: false }), activity: { posts: seedN % 4, postsRemoved: 0, comments: seedN % 7, reportsAgainst: seedN % 3 === 0 ? 1 : 0, openReportsAgainst: 0, reportsMade: seedN % 2, sharedPages: 0 }, history: AUDIT.filter(function (a) { return a.target === f.name; }).map(function (a) { return { ts: a.ts, action: a.action, by: a.by, detail: a.detail }; }) }); }
    m = p.match(/^\/api\/admin\/users\/([^/]+)\/(suspend|reinstate|plan)$/);
    if (m && method === "POST") { var u = FAKE.filter(function (x) { return x.id === m[1]; })[0]; if (!u) return resp(404, { error: "Student not found." });
      if (m[2] === "plan") { u.plan = b.plan === "premium" ? "premium" : "free"; u.exp = u.plan === "premium" ? Date.now() + 30 * DAY : 0; log("plan:" + u.plan, u.name, u.plan === "premium" ? "30 days" : ""); return resp(200, { user: arow(u) }); }
      if (m[2] === "suspend") { var rs = String(b.reason || "").trim(); if (rs.length < 3) return bad("Give a short reason (3 to 300 characters). The student will see it."); var days = Math.min(Math.max(Math.round(+b.days) || 0, 0), 365); u.suspended = true; u.reason = rs; u.until = days ? Date.now() + days * DAY : 0; log("user:suspend", u.name, (days ? days + " days: " : "until reinstated: ") + rs); return resp(200, { user: arow(u) }); }
      u.suspended = false; u.reason = ""; u.until = 0; log("user:reinstate", u.name, String(b.reason || "")); return resp(200, { user: arow(u) }); }
    if (method === "GET" && p === "/api/admin/stats") { var t = Date.now(), series = []; for (var i = 13; i >= 0; i--) { var d0 = new Date(t - i * DAY), day = d0.toISOString().slice(0, 10); series.push({ day: day, signups: FAKE.filter(function (f) { return new Date(f.created).toISOString().slice(0, 10) === day; }).length, posts: POSTS.filter(function (x) { return new Date(x.createdAt).toISOString().slice(0, 10) === day; }).length, comments: i % 3 === 0 ? 1 : 0 }); }
      var open = REPORTS.filter(function (r) { return r.status === "open"; }); return resp(200, { capped: false, generatedAt: t, students: { free: FAKE.filter(function (f) { return arow(f).plan !== "premium"; }).length, total: FAKE.length, new7: FAKE.filter(function (f) { return f.created > t - 7 * DAY; }).length, new30: FAKE.length, premium: FAKE.filter(function (f) { return arow(f).plan === "premium"; }).length, suspended: FAKE.filter(isSusp).length, awaitingConsent: 0 }, community: { posts: POSTS.length, postsRemoved: GONE.length, comments: Object.keys(CMTS).reduce(function (n, k) { return n + CMTS[k].length; }, 0), helpfulVotes: POSTS.reduce(function (n, x) { return n + x.helpers; }, 0), openReports: open.length, openByKind: { inappropriate: open.filter(function (r) { return r.kind === "inappropriate"; }).length, plagiarism: open.filter(function (r) { return r.kind === "plagiarism"; }).length, copyright: 0 }, decided30: REPORTS.length - open.length }, sharing: { activePages: 0, reports: 0 }, series: series }); }
    if (method === "GET" && p === "/api/admin/audit") { var ar = sp.get("area") || "", es = AUDIT.filter(function (a) { return !ar || a.action.indexOf(ar + ":") === 0; }); return resp(200, { entries: es.slice(0, 25), more: false, next: 0 }); }
    if (method === "GET" && p === "/api/admin/community/reports") { var hist = sp.get("view") === "history", kf = sp.get("kind") || ""; return resp(200, { reports: REPORTS.filter(function (r) { return (hist ? r.status !== "open" : r.status === "open") && (!kf || r.kind === kf); }).map(function (r) { var po = POSTS[r.postIndex] || POSTS[0]; return { id: r.id, type: "post", kind: r.kind, reason: r.reason, details: r.details, source: r.source, ts: r.ts, reporter: r.reporter, author: po.author.name, title: po.title, excerpt: po.body.slice(0, 200), live: true, status: r.status, decision: hist ? { by: "Demo Admin", at: r.decidedAt || 0, note: r.note || "" } : undefined }; }) }); }
    m = p.match(/^\/api\/admin\/community\/reports\/([^/]+)\/resolve$/); if (m && method === "POST") { var rp = REPORTS.filter(function (r) { return r.id === m[1]; })[0]; if (!rp || rp.status !== "open") return bad("This report has already been decided."); rp.status = b.action === "remove" ? "removed" : "dismissed"; rp.decidedAt = Date.now(); rp.note = String(b.note || "").slice(0, 500); log("community:" + (b.action === "remove" ? "remove" : "dismiss"), "", rp.note); return resp(200, { ok: true }); }
    if (method === "GET" && p === "/api/admin/reports") return resp(200, { reports: [] });
    if (method === "PUT" && p === "/api/admin/business") { log("business:update", "1", ""); return resp(200, { business: b }); }
    if (method === "POST" && p === "/api/admin/categories") { var nm = String(b.name || "").trim(); if (nm.length < 2) return bad("Enter a category name."); CATS.push({ id: CATS.length + 1, name: nm }); log("category:add", nm, ""); return resp(201, { category: CATS[CATS.length - 1] }); }
    if (method === "GET" && p === "/api/admin/system") return resp(200, { backend: { version: "2026.12.2", app: "2026.12.2" }, store: "local", migrations: { tracking: true, applied: [{ id: "2026-12-community-complaints", at: 0, note: "" }], pending: [{ id: "2026-12-admin-suspensions", file: "supabase/upgrade-2026-12-admin-suspensions.sql", note: "" }], ahead: [] }, backups: { recent: [{ id: uuid(850), kind: "export", summary: "profiles 12, posts 5 (sample)", backupAt: NOW - 30 * 36e5, at: NOW - 30 * 36e5 }], lastAt: NOW - 30 * 36e5, ageHours: 30, fresh: false }, releases: [{ version: "2026.12.2", date: "2026-12-11", title: "Release tracking and safer upgrades", changes: ["Sample update history for the demo."], migrations: ["2026-12-release-tracking"] }, { version: "2026.12.1", date: "2026-12-11", title: "Admin tabs", changes: ["Admin page split into five tabs."], migrations: [] }] });
    if (method === "GET" && p === "/api/admin/backup/export") return resp(200, { format: "remdesk-backup-1", takenAt: Date.now(), appVersion: "2026.12.2", store: "demo", counts: { profiles: 12, posts: 5, comments: 5 }, truncated: [], missing: [], tables: {} });
    if (method === "POST" && p === "/api/admin/backup/confirm") { if (String(b.note || "").trim().length < 5) return bad("Write a short note saying where the backup is and what you checked (at least 5 characters)."); return resp(201, { id: uuid(851) }); }
    if (method === "POST" && p === "/api/admin/backup/check") return resp(200, { ok: b.format === "remdesk-backup-1", reason: "", takenAt: b.takenAt || 0, ageHours: 1, truncated: [], rows: Object.keys(b.counts || {}).map(function (k) { return { table: k, inFile: b.counts[k], live: b.counts[k], status: "same" }; }) });
    /* ---- Alerts, announcements, support, issues, web analytics (sample data, in memory) ---- */
    if (method === "GET" && p === "/api/admin/badges") return resp(200, { alerts: { open: ALERTS.filter(function (a) { return a.status === "open"; }).length, critical: ALERTS.filter(function (a) { return a.status === "open" && a.level === "critical"; }).length }, support: TICKETS.filter(function (t) { return t.status === "open"; }).length, issues: 1, reports: REPORTS.filter(function (r) { return r.status === "open"; }).length });
    if (method === "GET" && p === "/api/admin/web-analytics") { var wt = Date.now(), ws = [], wsum = 0; for (var wi = 13; wi >= 0; wi--) { var wv = 40 + ((wi * 37) % 29); ws.push({ day: new Date(wt - wi * DAY).toISOString().slice(0, 10), views: wv }); wsum += wv; } return resp(200, { today: ws[13].views, last7: ws.slice(7).reduce(function (a, r) { return a + r.views; }, 0), last30: wsum * 2, series: ws, topPages: [{ page: "dashboard", views: 310 }, { page: "community", views: 140 }, { page: "grades", views: 96 }] }); }
    if (method === "GET" && p === "/api/admin/alerts") { var cl = sp.get("status") === "closed", kd = sp.get("kind") || ""; return resp(200, { alerts: ALERTS.filter(function (a) { return (cl ? a.status !== "open" : a.status === "open") && (!kd || a.kind === kd); }).map(function (a) { return Object.assign({}, a, { decision: cl ? { by: "Demo Admin", at: a.decidedAt || Date.now(), note: a.note || "" } : undefined }); }) }); }
    m = p.match(/^\/api\/admin\/alerts\/([^/]+)\/resolve$/); if (m && method === "POST") { var al = ALERTS.filter(function (a) { return a.id === m[1]; })[0]; if (!al || al.status !== "open") return bad("This alert has already been decided."); al.status = b.action === "release" || b.action === "dismiss" ? "false_alarm" : "resolved"; al.decidedAt = Date.now(); al.note = b.note || ""; log("alert:" + b.action, al.summary, ""); return resp(200, { ok: true }); }
    if (method === "GET" && p === "/api/admin/issues") return resp(200, { issues: ISSUES.filter(function (i) { return sp.get("status") === "all" || i.status === "open"; }) });
    m = p.match(/^\/api\/admin\/issues\/([^/]+)\/status$/); if (m && method === "POST") { var is = ISSUES.filter(function (i) { return i.id === m[1]; })[0]; if (is) is.status = b.status; return resp(200, { ok: true }); }
    if (method === "GET" && p === "/api/admin/announcements") return resp(200, { announcements: ANNS });
    if (method === "POST" && p === "/api/admin/announcements") { if (String(b.title || "").trim().length < 3) return bad("Give the announcement a title of at least 3 characters."); ANNS.unshift({ id: uuid(900 + ANNS.length + 5), kind: b.kind, title: b.title, body: b.body, eventAt: b.eventAt || 0, shoutName: b.shoutName || "", status: "live", pinned: !!b.pinned, createdAt: Date.now() }); log("announce:create", b.title, b.kind); return resp(201, { id: ANNS[0].id }); }
    m = p.match(/^\/api\/admin\/announcements\/([^/]+)$/); if (m) { var an = ANNS.filter(function (a) { return a.id === m[1]; })[0]; if (!an) return resp(404, { error: "Announcement not found." }); if (method === "DELETE") ANNS.splice(ANNS.indexOf(an), 1); else { if (b.status) an.status = b.status; if (b.pinned !== undefined) an.pinned = !!b.pinned; } return resp(200, { ok: true }); }
    if (method === "GET" && p === "/api/admin/support") { var sf = sp.get("status") || ""; return resp(200, { tickets: TICKETS.filter(function (t) { return !sf || t.status === sf; }) }); }
    m = p.match(/^\/api\/admin\/support\/([^/]+)\/reply$/); if (m && method === "POST") { var tk = TICKETS.filter(function (t) { return t.id === m[1]; })[0]; if (!tk) return resp(404, { error: "Request not found." }); if (b.reply) { tk.reply = b.reply; tk.repliedAt = Date.now(); } tk.status = b.resolve ? "resolved" : b.reply ? "replied" : tk.status; return resp(200, { ok: true }); }
    return resp(404, { error: "Not part of the demo." });
  }

  /* ---------- in-memory messages (demo only; nothing is stored, and a reload resets it) ---------- */
  var DMP = [{ id: uuid(951), name: "Mia Reyes", school: "", course: "" }, { id: uuid(952), name: "Leo Santos", school: "", course: "" }, { id: uuid(953), name: "Ava Cruz", school: "", course: "" }];
  var DM = { open: true, blocked: [], chats: [
    { id: uuid(901), other: DMP[0], status: "active", incoming: false, awaiting: false, unread: 1, msgs: [{ id: uuid(9011), mine: false, text: "Hi! Did you finish the reading activity?", ts: NOW - 36e5 * 3, status: "sent" }, { id: uuid(9012), mine: true, text: "Almost! I liked the story about the moon.", ts: NOW - 36e5 * 2.9, status: "sent" }, { id: uuid(9013), mine: false, text: "Me too! Want to study together later?", ts: NOW - 36e5 * 2.8, status: "sent" }] },
    { id: uuid(902), other: DMP[1], status: "pending", incoming: true, awaiting: false, unread: 1, msgs: [{ id: uuid(9021), mine: false, text: "Hello! I made a quiz about planets. Want to try it?", ts: NOW - 36e5, status: "sent" }] }] };
  function dmChat(id) { return DM.chats.filter(function (c) { return c.id === id; })[0]; }
  function dmState(c) { if (!DM.open) return { ok: false, code: "off", note: "Turn on messages in Message settings to send." }; if (c.blocked) return { ok: false, code: "blocked_by_me", note: "You blocked " + c.other.name + ". Unblock to chat again." }; if (c.status === "pending" && c.awaiting && c.msgs.length) return { ok: false, code: "waiting", note: "Waiting for " + c.other.name + " to accept your request." }; return { ok: true }; }
  function dmRoute(method, p, url, body) {
    var b = body || {}, m, c, last;
    if (p === "/api/messages/settings") { if (method === "POST") DM.open = !!b.open; return resp(200, { open: DM.open, blocked: DM.blocked.map(function (x) { return { id: x.id, name: x.name }; }) }); }
    if (method === "GET" && p === "/api/messages/unread") return resp(200, { unread: DM.chats.filter(function (x) { return !x.incoming; }).reduce(function (n, x) { return n + x.unread; }, 0), requests: DM.chats.filter(function (x) { return x.incoming; }).length });
    if (method === "GET" && p === "/api/messages/people") { var q = (url.searchParams.get("q") || "").toLowerCase(); return resp(200, { people: q.length < 2 ? [] : DMP.filter(function (x) { return x.name.toLowerCase().indexOf(q) >= 0 && DM.blocked.indexOf(x) < 0; }) }); }
    if (method === "GET" && p === "/api/messages/conversations") return resp(200, { open: DM.open, now: Date.now(), conversations: DM.chats.filter(function (x) { return x.status !== "declined"; }).map(function (x) { last = x.msgs[x.msgs.length - 1]; return { id: x.id, status: x.status, incoming: x.incoming, awaiting: x.awaiting, other: x.other, blocked: !!x.blocked, unread: x.unread, last: last ? { text: last.text, mine: last.mine, ts: last.ts } : null, ts: last ? last.ts : NOW }; }) });
    if (method === "POST" && p === "/api/messages/conversations") { var who = DMP.filter(function (x) { return x.id === b.to; })[0]; if (!who) return resp(404, { error: "That student is not available." }); if (!DM.open) return resp(403, { error: "Turn on messages in Message settings to send.", code: "off" }); c = { id: uuid(910 + DM.chats.length), other: who, status: "pending", incoming: false, awaiting: true, unread: 0, msgs: [{ id: uuid(9100 + DM.chats.length), mine: true, text: String(b.text || "").slice(0, 1000), ts: Date.now(), status: "sent" }] }; DM.chats.unshift(c); return resp(201, { conversationId: c.id, item: c.msgs[0] }); }
    m = p.match(/^\/api\/messages\/(block|unblock)\/([^/]+)$/); if (m && method === "POST") { var o = DMP.filter(function (x) { return x.id === m[2]; })[0]; if (o) { DM.blocked = DM.blocked.filter(function (x) { return x !== o; }); if (m[1] === "block") DM.blocked.push(o); DM.chats.forEach(function (x) { if (x.other === o) x.blocked = m[1] === "block"; }); } return resp(200, { blocked: m[1] === "block" }); }
    m = p.match(/^\/api\/messages\/conversations\/([^/]+)(?:\/(send|accept|decline|report|messages\/([^/]+)\/delete))?$/); if (!m || !(c = dmChat(m[1]))) return resp(404, { error: "That chat is not available." });
    var act = m[2] && m[2].split("/")[0];
    if (method === "GET" && !act) { if (url.searchParams.get("peek") !== "1") c.unread = 0; return resp(200, { conversation: { id: c.id, status: c.status, incoming: c.incoming, awaiting: c.awaiting, other: c.other, blocked: !!c.blocked }, state: dmState(c), messages: c.msgs, more: false, now: Date.now() }); }
    if (act === "send") { var st = dmState(c); if (!st.ok) return resp(403, { error: st.note, code: st.code }); var t = String(b.text || "").trim().slice(0, 1000); if (!t) return resp(400, { error: "Write something first." }); var it = { id: uuid(9200 + c.msgs.length + DM.chats.length), mine: true, text: t, ts: Date.now(), status: /kill|shoot up/i.test(t) ? "held" : "sent" }; c.msgs.push(it); if (it.status === "held") return resp(202, { held: true, message: "This message was not sent. A moderator will look at it. If you are in trouble or someone is in danger, tell a teacher, a parent or call 911 right now.", item: it }); return resp(201, { item: it, status: c.status }); }
    if (act === "accept") { c.status = "active"; c.incoming = false; return resp(200, { status: "active" }); }
    if (act === "decline") { c.status = "declined"; return resp(200, { status: "declined" }); }
    if (act === "report") return String(b.reason || "").trim().length < 3 ? resp(400, { error: "Tell us briefly what is wrong (at least 3 characters)." }) : resp(201, { ok: true });
    if (act === "messages") { c.msgs.forEach(function (x) { if (x.id === m[3] && x.mine) { x.status = "removed"; x.text = ""; } }); return resp(200, { ok: true }); }
    return resp(404, { error: "Not part of the demo." });
  }
  async function handle(method, url, body) {
    var p = url.pathname, sp = url.searchParams, m;
    if (method === "GET" && p === "/api/config") return resp(200, { googleClientId: "", authMode: "local", cloud: null });
    if (p === "/api/auth/login" || p === "/api/auth/register") { var asAdmin = /admin/i.test(String((body || {}).email || "")), u0 = asAdmin ? ADMIN : USER; await seed(u0.id); return resp(200, { token: asAdmin ? "demo-admin-token" : "demo-token", user: asAdmin ? ADMIN : studentView() }); }
    if (method === "GET" && p === "/api/me") { var tk = localStorage.getItem(TOKEN_KEY) || ""; if (tk !== "demo-token" && tk !== "demo-admin-token") return resp(401, { error: "Please sign in." }); var cu = curUser(); await seed(cu.id); return resp(200, { user: cu.role === "admin" ? ADMIN : studentView(), needsConsent: false }); }
    if (p === "/api/me/consent" || p === "/api/me/public-profile") return resp(200, { ok: true });
    if (p === "/api/business") return resp(200, { business: {} });
    if (p === "/api/lessons") return resp(200, { lessons: [] });
    if (p === "/api/shared-notes" && method === "GET") return resp(200, { shares: [] });
    if (p.indexOf("/api/shared-note") === 0) return bad("Sharing a note by link is turned off in the demo.");
    if (p === "/api/hit") return resp(200, {});
    if (method === "GET" && p === "/api/announcements") return resp(200, { announcements: ANNS.filter(function (a) { return a.status !== "archived"; }) });
    if (method === "GET" && p === "/api/support/mine") return resp(200, { tickets: TICKETS.map(function (t) { return { id: t.id, category: t.category, subject: t.subject, message: t.message, status: t.status, reply: t.reply, repliedAt: t.repliedAt, createdAt: t.ts }; }) });
    if (method === "POST" && p === "/api/support") { var sb = body || {}; if (String(sb.subject || "").trim().length < 3) return bad("Give your request a short title (at least 3 characters)."); if (String(sb.message || "").trim().length < 10) return bad("Tell us what happened, in at least 10 characters."); TICKETS.unshift({ id: uuid(840 + TICKETS.length), category: sb.category, subject: sb.subject, message: sb.message, context: sb.context || "", status: "open", reply: "", repliedAt: 0, ts: Date.now(), student: { id: uuid(1), name: "Demo Student", email: "demo@example.com", plan: "free", suspended: false } }); return resp(201, { ticket: { status: "open" } }); }
    if (p.indexOf("/api/messages/") === 0) return dmRoute(method, p, url, body);
    if (method === "POST" && p === "/api/safety/message-check") return resp(200, { ok: true, held: false, message: "" });
    if (p.indexOf("/api/admin/") === 0) { if (curUser().role !== "admin") return resp(403, { error: "Admin access required." }); return adminRoute(method, p, url, body); }
    if (p.indexOf("/api/community/") === 0 && curUser().role !== "admin") { var fs0 = FAKE.filter(function (x) { return x.id === UID; })[0]; if (fs0 && fs0.suspended) return resp(403, { error: "Your community and sharing access is paused: " + fs0.reason + ". Your notebook is not affected.", code: "account_suspended" }); }
    if (p.indexOf("/api/community/") !== 0) return resp(404, { error: "Not part of the demo." });
    if (method === "GET" && p === "/api/community/mine") {
      var mine = POSTS.filter(function (x) { return x.author.id === UID; }).concat(GONE.filter(function (x) { return x.author.id === UID; })).sort(function (a, b) { return b.createdAt - a.createdAt; });
      return resp(200, { posts: mine.map(function (x) { var gone = GONE.indexOf(x) >= 0; return { id: x.id, title: x.title, category: x.category, createdAt: x.createdAt, status: gone ? "removed" : REVIEW[x.id] ? "under_review" : "published", removedBy: gone ? "you" : "", reason: "", note: "", helpful: x.helpers + (HELPED[x.id] ? 1 : 0), comments: (CMTS[x.id] || []).length }; }) });
    }
    if (method === "GET" && p === "/api/community/notifications") return resp(200, { notifications: [], now: Date.now() });
    if (method === "GET" && p === "/api/community/categories") return resp(200, { categories: CATS, canPost: true });
    if (method === "GET" && p === "/api/community/topics") {
      var week = NOW - 7 * DAY, rows = CATS.map(function (c) { var ps = POSTS.filter(function (x) { return x.categoryId === c.id; }).sort(function (a, b) { return b.createdAt - a.createdAt; }); return { id: c.id, name: c.name, total: ps.length, week: ps.filter(function (x) { return x.createdAt >= week; }).length, latest: ps[0] ? { id: ps[0].id, title: ps[0].title } : null }; });
      return resp(200, { topics: rows.sort(function (a, b) { return b.week - a.week || b.total - a.total || a.name.localeCompare(b.name); }) });
    }
    if (method === "GET" && p === "/api/community/feed") {
      var author = sp.get("author") || "", cat = parseInt(sp.get("cat"), 10) || 0, q = (sp.get("q") || "").toLowerCase().slice(0, 80), following = sp.get("following") === "1", before = parseInt(sp.get("before"), 10) || 0, limit = Math.min(Math.max(parseInt(sp.get("limit"), 10) || 10, 1), 30);
      var list = POSTS.filter(function (x) { return (!cat || x.categoryId === cat) && (!author || x.author.id === author) && (!before || x.createdAt < before) && (!following || FOLLOW[x.author.id]) && (!q || (x.title + " " + x.description + " " + x.body).toLowerCase().indexOf(q) >= 0); }).sort(function (a, b) { return b.createdAt - a.createdAt; });
      return resp(200, { posts: list.slice(0, limit).map(deco), more: list.length > limit });
    }
    if (method === "POST" && p === "/api/community/posts") {
      var b = body || {}, c = CATS.filter(function (x) { return x.id === parseInt(b.categoryId, 10); })[0], t = String(b.title || "").trim(), d = String(b.description || "").trim(), x = String(b.body || "").trim();
      if (!c) return bad("Choose a category."); if (t.length < 3) return bad("Give your post a title of at least 3 characters."); if (!d) return bad("Add a short description."); if (x.length < 20) return bad("Write at least 20 characters in the main content.");
      if (/https?:|javascript:|data:|www\./i.test(t + d + x)) return bad("Links cannot be posted in the demo. (The real server has its own link-safety rules.)");
      var np = { id: uuid(nextId++), author: { id: UID, name: USER.name, school: "", course: "" }, category: c.name, categoryId: c.id, title: t.slice(0, 150), description: d.slice(0, 300), body: x.slice(0, 10000), createdAt: Date.now(), helpers: 0 };
      POSTS.unshift(np); return resp(201, { post: deco(np) });
    }
    m = p.match(/^\/api\/community\/posts\/([0-9a-f-]{36})(?:\/(helpful|comments|delete))?$/i);
    if (m) {
      var post = POSTS.filter(function (x) { return x.id === m[1]; })[0]; if (!post) return resp(404, { error: "That post is not available." });
      if (method === "GET" && !m[2]) return resp(200, { post: deco(post), comments: CMTS[post.id] || [] });
      if (method === "POST" && m[2] === "helpful") { if (post.author.id === UID) return bad("You cannot mark your own post helpful."); HELPED[post.id] = !HELPED[post.id]; return resp(200, { helpful: post.helpers + (HELPED[post.id] ? 1 : 0), iHelped: !!HELPED[post.id] }); }
      if (method === "POST" && m[2] === "comments") {
        var tx = String((body || {}).body || "").trim(); if (!tx) return bad("Write something first."); if (tx.length > 1000) return bad("Comments must be plain text of up to 1,000 characters.");
        var par = (body || {}).parentId ? (CMTS[post.id] || []).filter(function (cm) { return cm.id === body.parentId; })[0] : null, pid = par ? (par.parentId || par.id) : "";
        var cmt = { id: uuid(nextId++), parentId: pid, body: tx, author: { id: UID, name: USER.name, school: "", course: "" }, createdAt: Date.now(), mine: true }; (CMTS[post.id] = CMTS[post.id] || []).push(cmt);
        return resp(201, { comment: cmt, comments: CMTS[post.id].length });
      }
      if (method === "POST" && m[2] === "delete") { if (post.author.id !== UID) return resp(403, { error: "You can only remove your own posts." }); POSTS.splice(POSTS.indexOf(post), 1); GONE.push(post); return resp(200, { ok: true }); }
    }
    m = p.match(/^\/api\/community\/comments\/([0-9a-f-]{36})\/delete$/i);
    if (m && method === "POST") { Object.keys(CMTS).forEach(function (k) { CMTS[k] = CMTS[k].filter(function (cm) { return !(cm.id === m[1] && cm.mine); }); }); return resp(200, { ok: true }); }
    m = p.match(/^\/api\/community\/follow\/([0-9a-f-]{36})$/i);
    if (m && method === "POST") { if (m[1] === UID) return bad("You cannot follow yourself."); FOLLOW[m[1]] = !FOLLOW[m[1]]; return resp(200, { following: !!FOLLOW[m[1]] }); }
    if (method === "POST" && p === "/api/community/report") {
      var rb = body || {}, kind = ["plagiarism", "copyright"].indexOf(rb.kind) >= 0 ? rb.kind : "inappropriate";
      if (kind !== "inappropriate") { if (rb.type === "comment") return bad("Plagiarism and copyright complaints can only be made about a post."); if (String(rb.source || "").trim().length < 3) return bad("Tell us where the original work is (its title, author or link)."); if (String(rb.details || "").trim().length < 10) return bad("Describe what was copied, in at least 10 characters."); }
      else if (String(rb.reason || "").trim().length < 3) return bad("Tell us briefly what is wrong.");
      return resp(201, { ok: true });
    }
    return resp(404, { error: "Not part of the demo." });
  }

  var realFetch = window.fetch.bind(window);
  window.fetch = function (input, init) {
    var u; try { u = new URL(typeof input === "string" ? input : input.url, location.href); } catch (e) { return realFetch(input, init); }
    if (u.pathname.indexOf("/api/") !== 0) return realFetch(input, init);
    var method = ((init && init.method) || (typeof input !== "string" && input.method) || "GET").toUpperCase(), body = null;
    try { body = init && init.body ? JSON.parse(init.body) : null; } catch (e) {}
    return handle(method, u, body).catch(function (e) { return resp(500, { error: "Demo error: " + e.message }); });
  };

  /* ---------- banner with reset ---------- */
  function resetDemo() {
    try { Object.keys(localStorage).filter(function (k) { return k === TOKEN_KEY || k.indexOf("passpath:demo-") === 0 || k.indexOf("remdesk:") === 0; }).forEach(function (k) { localStorage.removeItem(k); }); sessionStorage.clear(); } catch (e) {}
    var done = false, go = function () { if (!done) { done = true; location.reload(); } };
    try { var left = 2, one = function () { if (--left <= 0) go(); }; [UID, AID].forEach(function (u) { var r = indexedDB.deleteDatabase(dbName(u)); r.onsuccess = r.onerror = r.onblocked = one; }); } catch (e) { go(); }
    setTimeout(go, 1500);
  }
  function banner() {
    var b = document.createElement("div"); b.setAttribute("role", "note");
    b.style.cssText = "position:fixed;left:50%;transform:translateX(-50%);bottom:8px;z-index:99999;background:#1c2340;color:#fff;font:600 12px/1.3 system-ui,sans-serif;padding:8px 10px;border-radius:12px;display:flex;gap:8px;align-items:center;box-shadow:0 4px 14px rgba(0,0,0,.35);max-width:calc(100vw - 24px)";
    var s = document.createElement("span"); s.textContent = ADMIN_BUILD ? "DEMO · fake admin account · fake students · nothing is real" : "DEMO · fake test account · data stays in this browser"; var btn = document.createElement("button"); btn.type = "button"; btn.textContent = "Reset demo";
    btn.style.cssText = "background:#ff9a2e;color:#1c2340;border:0;border-radius:8px;padding:4px 8px;font:700 12px system-ui,sans-serif;cursor:pointer"; btn.addEventListener("click", function () { if (confirm("Reset the demo? This clears the sample changes you made and reloads.")) resetDemo(); });
    b.appendChild(s); b.appendChild(btn); document.body.appendChild(b);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", banner); else banner();
  // Admin file: land on the Admin page as soon as the app has signed in.
  if (ADMIN_BUILD) { var tries = 0, iv = setInterval(function () { tries++; try { if (typeof BOOKSTATE !== "undefined" && BOOKSTATE === "ready" && typeof ME !== "undefined" && ME && ME.role === "admin") { clearInterval(iv); goPage("admin"); } } catch (e) {} if (tries > 80) clearInterval(iv); }, 150); }
  window.RD_DEMO = { reset: resetDemo, ready: firstSeed };
})();
