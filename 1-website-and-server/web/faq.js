/* RemDesk Help & Support: a searchable FAQ for every part of the app. The support form (ids supCat, supSubject, supMsg, supSend,
   supMine) lives on the same page and is wired by help.js. Nothing here talks to a server. Answers are plain text on purpose. */
(function () {
  const $ = id => document.getElementById(id);
  const LIVE = !!window.REMDESK_DRIVE_LIVE;   // Google Drive storage live? (config.js)
  const CATS = [["start", "Getting started"], ["notebook", "Notebook"], ["files", "Lessons and files"], ["study", "Study tools"], ["exams", "Exams and practice"], ["grades", "Grades and calendar"],
    ["people", "Community and messages"], ["plans", "Plans and Premium"], ["safety", "Backups and data safety"], ["account", "Account and sign-in"], ["install", "Installing the app"], ["fix", "Something is wrong"]];
  // [category, question, answer, optional button target ("act:name" or a page id), optional button label]
  const FAQ = [
    ["start", "What is RemDesk?", "RemDesk is a student workspace: a notebook for your notes, plus subjects, lessons, a grade tracker, study tools, exam practice and a community of classmates. It is independent and is not affiliated with any school or government agency."],
    ["start", "Where is my notebook saved?", "You choose when you first open it" + (LIVE ? ": your own Google Drive or this device." : ". For now, choose This device, because Google Drive storage is not live yet.") + " It is never stored on RemDesk’s servers. The status line at the top of the Notebook always tells you where the last save went.", "act:openStorage", "Choose storage"],
    ["start", "Should I choose Google Drive or this device?", LIVE ? "Google Drive lets you use the same notebook on your phone and your computer and protects you if you lose a device. This device is simpler and works offline, but the notebook stays in that one browser or app, and clearing your browser data erases it. Not sure? Choose Google Drive, then turn on safety copies in Data safety so you can still work offline." : "For now, choose This device. Google Drive storage is not live yet, so it cannot be picked. Your notebook stays on that one device, it is erased if you clear your browser data, and it is not copied anywhere else. Use the same device every time, and download a backup file now and then (Profile & Settings → Storage & Data). When Drive goes live you will be able to move your notebook there."],
    ["start", "Why does RemDesk say to use one device?", LIVE ? "If you keep your notebook on this device, it stays in this browser or app. To use it on more than one device, keep it in Google Drive." : "Google Drive storage is not live yet, so a notebook is saved on the device where you use it and is not copied to your other devices. Pick one device, use it every time, and download a backup file now and then so you always have your own copy.", "safety", "Open Data safety"],
    ["start", "Do I need an account?", "Yes. A free RemDesk account lets you open your notebook, join the Community, send Messages and contact support. This Help page is open to everyone."],
    ["start", "How do I find my way around?", "Use the menu on the left. The bell shows reminders such as backups and storage warnings. The Notebook button in the bottom-right corner opens your current page from anywhere."],

    ["notebook", "How do I write and save a page?", "Open Notebook, press New page, then type a title and your notes. RemDesk autosaves a moment after you stop typing, and the status line shows where it saved.", "book", "Open Notebook"],
    ["notebook", "How do I organise pages by subject?", "Create subjects, each with its own colour, on the Subjects page. Then pick a subject for each page at the top of the page. Pages without a subject stay under “No subject”.", "subjects", "Open Subjects"],
    ["notebook", "What do Pin, Favorite and Highlights do?", "Pin keeps an important page easy to find. Favorite adds it to the Favorites page for quick access; removing a favorite never deletes the page. Highlights let you mark parts of your text, and “Remove all highlights” clears them.", "favorites", "Open Favorites"],
    ["notebook", "Can I attach pictures and files to a page?", "Yes. Press Attach on the page. You can add PDF, Word, Excel, PowerPoint, picture and text files up to 25 MB each. They are stored in the same place as your notebook."],
    ["notebook", "How do I print or download my notes?", "Press Print on a page, or use the download and print buttons on the Notebook and Subjects pages. To keep a copy of everything, use “Download a backup file” in Data safety."],
    ["notebook", "Can I share a page?", "Sharing is optional. Press Share on a page and confirm; only that page is shared and everything else stays private. You can review what you have shared and stop sharing at any time."],
    ["notebook", "How do I delete a page, and can I get it back?", "Press Delete on the page. With Premium the page goes to Recently Deleted for 15 days so you can restore it; without Premium, deleting is permanent. Otherwise try the page’s History or a restore point in Data safety.", "trash", "Open Recently Deleted"],

    ["files", "What are Lessons?", "Upload lesson files, file them by subject and link your own notes to them. Lessons stay in your own storage, and “Continue lesson” on the dashboard takes you back to where you left off.", "lessons", "Open Lessons"],
    ["files", "Which files can I upload, and how big can they be?", "PDF, Word, Excel, PowerPoint, pictures and text files, up to 25 MB each. RemDesk also checks that a file really is what its name says, and refuses files that are not."],
    ["files", "Where do my files go?", "Into the same place as your notebook: your Google Drive or this device, never RemDesk’s servers. If you turn on encryption, your files are encrypted too."],
    ["files", "Where can I see all my files together?", "The Attachments page lists every file from your notes and lessons in one place. It is a Premium feature, and Premium is FREE for 1 year after you sign up.", "attachments", "Open Attachments"],

    ["study", "What can Study tools do?", "They turn your own notes into flashcards, quizzes, study sheets and slides, or turn a photo of a page into editable text (Photo-to-Notes). It all runs in your browser, with no account to connect and nothing to pay.", "intelligence", "Open Study tools"],
    ["study", "How does Photo-to-Notes work?", "Pick a photo of your notes or the board, choose English or English + Filipino, press Extract text, check and fix the result, then save it as a notebook page. Clear, well-lit photos give the best results."],
    ["study", "Are my notes sent to an AI?", "No. Nothing leaves your device unless you choose to connect your own AI provider in the optional section at the bottom of Study tools. Even then, only the notes you tick are used."],

    ["exams", "What are the Examination Library, Learning Center, Practice Tests and Mock Examinations?", "Examination Library: choose your examination category and specialization. Learning Center: lessons and explanations organised by examination and subject. Practice Tests: sample questions with explanations. Mock Examinations: simulate an examination and measure your score and your speed.", "exams", "Open Examination Library"],
    ["exams", "What does My Progress show?", "Your learning activity and the areas to improve. The readiness indicators are samples to guide your study. They are not official predictions of your examination result.", "progress", "Open My Progress"],
    ["exams", "Why are some reviewers or questions locked?", "The free plan includes limited sample reviewers and practice questions. Premium unlocks complete reviewers, unlimited practice questions and mock examinations, and it is FREE for 1 year after you sign up.", "subscription", "See plans"],

    ["grades", "How does the Grade Tracker work?", "Add a course, then enter your scores and the weight of each category exactly the way your professor computes your grade. It is saved in your own notebook storage, like your notes.", "grades", "Open Grade Tracker"],
    ["grades", "What is the Academic calendar?", "A place to add events such as exams, assignments and project dates, with “Today’s plan” on your dashboard. The calendar is a Premium feature, and Premium is FREE for 1 year after you sign up.", "calendar", "Open Calendar"],

    ["people", "What is the Community?", "A place to read and share text posts with students from other schools and courses. Posts are written by students and can contain mistakes, so check important facts with your teacher, your textbook or another trusted source.", "community", "Open Community"],
    ["people", "What are the Community rules?", "Posts are text only. Links are shown as plain text and never open by themselves; you are asked first. Do not share phone numbers, addresses or other contact details. Use the report button for anything unkind, copied or wrong."],
    ["people", "Who can see my school and course?", "Only if you turn on “Show my school and course on my community posts” in Profile & Settings. It is off by default. Your name is always shown on your posts.", "profile", "Open Profile & Settings"],
    ["people", "How do Messages work?", "Messages are private chats with classmates who have turned messages on. A new chat starts as a request: the other student can Accept, Decline or Block. “Message settings” in Messages lets you turn Messages on or off for yourself. Never share phone numbers or addresses.", "messages", "Open Messages"],
    ["people", "Someone is bothering me. What can I do?", "Block them in the chat, and tell the support team using the form at the bottom of this page. Messages are also checked for threats to anyone’s safety."],
    ["people", "It says Community or Messages is paused. Why?", "An administrator has paused your access there. Your notebook and everything in your own storage are not affected. Use the form at the bottom of this page to ask the support team about it."],

    ["plans", "What does Premium cost and what is included?", "Premium is FREE for 1 year for every RemDesk account, counted from the day you sign up (the upgrade card in the menu shows your end date). There is nothing to pay and no automatic charge when the year ends. It includes complete reviewers, unlimited practice questions, mock examinations, assisted learning recommendations, advanced progress tracking and all available examination categories. The Premium features in the menu (Attachments, Calendar, Recently Deleted) are marked FREE while the offer lasts.", "subscription", "See plans"],
    ["plans", "What does the free plan include?", "The free plan is FREE. It includes limited sample reviewers and practice questions, basic progress tracking and limited learning resources. Your notebook, subjects, lessons, grade tracker and study tools are not limited by the plan."],
    ["plans", "I do not see Premium on my account. What now?", "Premium is FREE for 1 year from the day you sign up and turns on automatically, so there is nothing to buy. Log out and log in again first. If it is still missing, send us a message below and choose “Premium or payment”. Never include card numbers or passwords."],

    ["safety", "What are restore points?", "Automatic copies of your notebook, made about once a day (the last 7 are kept), plus any you make with Back up now. Restore one from Data safety; your current notebook is saved as a restore point first, so you can undo it. Attached files are not part of a restore point.", "safety", "Open Data safety"],
    ["safety", "How do I undo changes to just one page?", "Open the page and press History. Earlier versions are kept about every 5 minutes while you write (the last 15). Restore one, and your current text is kept as a version first."],
    ["safety", "Can I use RemDesk on my phone and my computer?", LIVE ? "Yes, if your notebook is in Google Drive. RemDesk checks Drive every minute and when you return to the tab, and merges changes page by page. If the same page was edited on two devices, the newest edit wins and the other version is kept in that page’s History. A notebook saved on this device stays on this device." : "Not yet. Until Google Drive storage is live, your notebook is saved on the device where you use it and does not appear on your other phones or computers, so use RemDesk on one device. When Drive goes live you will be able to move your notebook there and use it on every device."],
    ["safety", "Does RemDesk work without internet?", "A notebook saved on this device works offline. For a Google Drive notebook, turn on “Keep safety copies on this device” in Data safety to open and edit it with no connection; your changes upload when you reconnect. Messages, the Community and exam content need a connection."],
    ["safety", "How much storage am I using?", "Data safety shows the size of your notebook, your largest files, this browser’s storage and your Google Drive space. RemDesk warns you at 80% (browser) or 90% (Drive).", "safety", "Open Data safety"],
    ["safety", "How does encryption work? Can you recover my passphrase?", "Encryption is optional. Your notebook, files and backups are locked with a passphrase only you know, and it never leaves your device. If you forget it, nobody, including RemDesk, can recover your notebook, so keep it somewhere safe. To change it, turn encryption off and on again."],
    ["safety", "How do I download a backup file or add pages from one?", "In Data safety, “Download a backup file” saves your pages and subjects (not attached files). “Add pages from a backup file” adds them back as new pages. If encryption is on, the file is encrypted and needs your passphrase."],
    ["safety", "How often should I back up?", "Restore points are automatic, but a downloaded backup file is your own safe copy. Download one every month or so, and before you clear your browser data or change devices."],

    ["account", "How do I create an account?", "Choose Create account, enter your name, email and a password of at least 8 characters, and type the password again. Then read and tick each agreement (the Terms of Use, the Privacy Notice, the Disclaimer and the Community and Messages rules). Each name opens the document without leaving the sign-up window. You can use RemDesk straight away."],
    ["account", "Do I need to confirm my email?", "No. There is no confirmation email and no waiting: you can use RemDesk as soon as you create your account. Use an email address you can read, because password-reset links are sent there."],
    ["account", "What do I agree to when I sign up?", "Four things: the Terms of Use (the terms and conditions of using RemDesk), the Privacy Notice (what is collected and why), the Disclaimer (RemDesk is a study aid and cannot guarantee results) and the Community and Messages rules. You can read all of them again at any time from the links at the bottom of every page.", "disclaimer", "Read the Disclaimer"],
    ["account", "I forgot my password.", "On the login screen choose “Forgot password?”, enter your email, and follow the link we send you. If it does not arrive, check your spam folder and try again."],
    ["account", "How do I change my name, picture or year level?", "Open Profile & Settings → Profile. Type your display name, school, course and year level, and add a short biography. Changes save automatically a moment after you stop typing. Press Change avatar to add a picture; it is saved with your notebook and only you can see it.", "profile", "Open Profile & Settings"],
    ["account", "How do I make the text bigger or reduce motion?", "Profile & Settings → Accessibility lets you make page text larger, reduce motion, raise the contrast and always underline links. Notebook Preferences changes the size of the text you write in. These are saved on this device.", "profile", "Open Profile & Settings"],
    ["account", "How do I turn off a reminder in the bell?", "Profile & Settings → Notifications lets you switch off backup reminders, storage warnings and calendar reminders. Warnings about saving problems and reconnecting always show, because you need them.", "profile", "Open Profile & Settings"],
    ["account", "Can I delete my account?", "Profile & Settings → Account & Security → “Ask support to delete it” sends the support team a request. They delete your RemDesk account and the information on RemDesk’s servers. Your notebook stays in your own Google Drive or on your device, so you remove that yourself.", "profile", "Open Profile & Settings"],
    ["account", "How do I change the theme or background colour?", "Profile & Settings → Appearance: Match my device, Light, Dark, Midnight, Ocean, Forest, Sunset, Lavender, Mint, Rose, Latte, Aurora, Neon, Graphite or Ember, plus a background colour for the frame around your notebook. Appearance is saved on this device only.", "profile", "Open Profile & Settings"],
    ["start", "How do I get RemDesk for Windows?", "On a Windows PC the dashboard shows a “Get RemDesk for Windows” card: press Download. You can also open Profile & Settings → About RemDesk → Get the Windows app. Download the file, open it and follow the four steps on that page. If Windows says “Windows protected your PC”, choose More info, then Run anyway. The first time the app opens it asks for your RemDesk address once; the page shows it with a Copy button."],
    ["account", "How do I log out?", "Use the Log out button in the menu. Your notebook stays where you saved it. On a shared computer, turn off safety copies in Data safety and always log out when you finish."],
    ["account", "What does RemDesk know about me?", "Your account details (name and email) and anything you post in the Community or Messages are stored on RemDesk’s servers. Your notebook, subjects, lessons and files are stored only where you chose. The Privacy Notice explains the details.", "privacy", "Read the Privacy Notice"],

    ["install", "How do I install RemDesk on a computer or phone?", "In Chrome or Edge, choose Install app in the menu, or use the install icon in the address bar. On iPhone, open Share → Add to Home Screen. On Android, choose Add to Home screen. RemDesk then opens in its own window."],
    ["install", "Is there a Windows app?", "Ask your RemDesk administrator for the RemDesk for Windows installer. Windows may say “Windows protected your PC” the first time; choose More info, then Run anyway."],
    ["install", "I cannot see the Install app button.", "Your browser only offers it when the app can be installed. Use Chrome or Edge in a normal (not private) window, with RemDesk open over https. If RemDesk is already installed, the button is hidden."],

    ["fix", "My notes did not save.", "Look at the status line at the top of the Notebook. If it says “Unable to save”, your changes are kept in the tab: check your connection, press Reconnect if you use Google Drive, and make sure your storage is not full. Keep the tab open until it says Saved."],
    ["fix", "Google Drive keeps asking me to connect.", "For your safety Google only keeps RemDesk connected for a limited time. Press Reconnect Drive (or Connect Google Drive) and your changes will save, including anything you wrote in the meantime."],
    ["fix", "My pages or notebook disappeared.", "First check that you are logged in to the same account and using the same storage choice, browser and device: a notebook saved on a device lives only in that browser. Then look in Recently Deleted (Premium), each page’s History, and your restore points in Data safety. Clearing browser data erases a notebook saved on a device.", "safety", "Open Data safety"],
    ["fix", "The app looks broken or out of date.", "Reload the page with Ctrl+F5 (on a phone, pull down to refresh). The installed app updates when you close it completely and open it again. If it still looks old, uninstall and reinstall it."],
    ["fix", "Which browsers work best?", "Recent versions of Chrome, Edge, Firefox and Safari. Chrome and Edge are best if you want to install RemDesk as an app."]
  ];
  let cat = "all", query = "";
  const norm = s => String(s).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[’']/g, "'");
  function chip(id, label) { const b = mkEl("button", "hp-chip", label); b.type = "button"; b.dataset.cat = id; b.setAttribute("aria-pressed", String(cat === id)); return b; }
  function paintCats() { const box = $("faqCats"); box.textContent = ""; box.appendChild(chip("all", "All topics")); CATS.forEach(([id, n]) => box.appendChild(chip(id, n))); }
  function render() {
    const list = $("faqList"); list.textContent = ""; const terms = norm(query).split(/\s+/).filter(Boolean); let n = 0, first = null;
    CATS.forEach(([id, name]) => {
      if (cat !== "all" && cat !== id) return;
      const items = FAQ.filter(f => f[0] === id && terms.every(t => norm(f[1] + " " + f[2]).includes(t))); if (!items.length) return;
      list.appendChild(mkEl("h2", "hp-h", name));
      items.forEach(f => {
        const d = mkEl("details", "faq"), s = mkEl("summary", "", f[1]), a = mkEl("div", "faq-a"); a.appendChild(mkEl("p", "", f[2]));
        if (f[3]) { const b = mkEl("button", "btn small secondary", f[4] || "Open"); b.type = "button"; if (f[3].startsWith("act:")) b.dataset.act = f[3].slice(4); else { b.dataset.act = "nav"; b.dataset.page = f[3]; } a.appendChild(b); }
        d.append(s, a); list.appendChild(d); n++; if (!first) first = d;
      });
    });
    $("faqNone").hidden = n > 0; $("faqCount").textContent = terms.length || cat !== "all" ? n + (n === 1 ? " answer" : " answers") : FAQ.length + " answers";
    if (terms.length && n <= 2 && first) first.open = true;
  }
  function init() {
    if (!$("faqList")) return; paintCats(); render();
    $("faqCats").addEventListener("click", e => { const b = e.target.closest(".hp-chip"); if (!b) return; cat = b.dataset.cat; paintCats(); render(); });
    $("faqSearch").addEventListener("input", e => { query = e.target.value; render(); });
  }
  function toContact() { const h = $("helpHead"); if (h) h.scrollIntoView({ behavior: "smooth", block: "start" }); setTimeout(() => { const s = $("supSubject"); if (s) s.focus({ preventScroll: true }); }, 350); }
  if (typeof ACT !== "undefined") ACT.faqContact = toContact;
  if (typeof showPage === "function") {
    const orig = showPage;
    window.showPage = function (id) {
      const r = orig.apply(this, arguments);
      try { if (document.body.dataset.page === "help") { const g = $("supNeedLogin"); if (g) g.hidden = !!(typeof ME !== "undefined" && ME); } } catch (e) { /* page not ready */ }
      return r;
    };
  }
  init();
})();
