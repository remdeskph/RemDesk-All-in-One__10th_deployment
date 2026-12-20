if(window.REMDESK_EXAM_MODE!==true)document.body.classList.add("exam-off");   // PassPath exam features are parked, not deleted
const examCategories = [
  ["Civil Service Examination",["Professional","Subprofessional","Verbal Ability","Numerical Ability","General Information","Analytical Ability","Clerical Ability"]],
  ["Licensure Examination for Teachers",["Elementary","Secondary","General Education","Professional Education","English","Mathematics","Science","Filipino","Social Studies","Values Education","MAPEH","TLE"]],
  ["Engineering Board Examinations",["Civil Engineering","Mechanical Engineering","Electrical Engineering","Electronics Engineering","Chemical Engineering","Agricultural and Biosystems Engineering","Geodetic Engineering","Sanitary Engineering","Mining Engineering","Metallurgical Engineering","Naval Architecture and Marine Engineering"]],
  ["Elementary Education",["Kindergarten","Grade 1","Grade 2","Grade 3","Grade 4","Grade 5","Grade 6","Mathematics","English","Filipino","Science","Reading Comprehension","Social Studies"]],
  ["Secondary Education",["Grade 7","Grade 8","Grade 9","Grade 10","Grade 11","Grade 12","Mathematics","English","Science","Filipino","History","General Academic Review"]]
];

const questions = {
  "Verbal Ability":[
    {q:"Choose the word closest in meaning to 'Abundant'.",o:["Scarce","Plentiful","Limited","Rare"],a:1,e:"Abundant means existing in large quantities. Plentiful is its closest synonym."},
    {q:"Choose the grammatically correct sentence.",o:["She go to school.","She going school.","She goes to school.","She gone to school."],a:2,e:"The singular subject 'She' takes the verb 'goes' in the simple present tense."},
    {q:"What is the opposite of 'Temporary'?",o:["Brief","Permanent","Short","Passing"],a:1,e:"Permanent means lasting or intended to last indefinitely."}
  ],
  "Numerical Ability":[
    {q:"What is 25% of 200?",o:["25","40","50","75"],a:2,e:"25% means 25/100. Multiply 200 by 0.25 to get 50."},
    {q:"What is the next number: 2, 4, 8, 16, __?",o:["20","24","30","32"],a:3,e:"Each number is multiplied by 2. The next number is 32."},
    {q:"A product costs ₱800 and has a 10% discount. What is the sale price?",o:["₱700","₱720","₱740","₱780"],a:1,e:"10% of ₱800 is ₱80. Subtract ₱80 from ₱800 to get ₱720."}
  ],
  "General Information":[
    {q:"What is the supreme law of the Philippines?",o:["Civil Code","1987 Constitution","Local Government Code","Revised Penal Code"],a:1,e:"The 1987 Constitution is the supreme law of the Philippines."},
    {q:"How many branches does the Philippine national government have?",o:["Two","Three","Four","Five"],a:1,e:"The three branches are the Executive, Legislative and Judiciary."},
    {q:"What is the minimum voting age in the Philippines?",o:["16","17","18","21"],a:2,e:"Filipino citizens who are at least 18 years old may vote, subject to legal qualifications."}
  ],
  "Analytical Ability":[
    {q:"If all roses are flowers and some flowers fade quickly, which statement is certain?",o:["All roses fade quickly","Some roses fade quickly","All roses are flowers","No roses fade"],a:2,e:"The first statement establishes that all roses belong to the category of flowers. The other conclusions are not guaranteed."},
    {q:"Find the odd one out.",o:["Triangle","Square","Circle","Rectangle"],a:2,e:"A circle has no straight sides or corners, unlike the other shapes."},
    {q:"If A is taller than B and B is taller than C, who is shortest?",o:["A","B","C","Cannot be determined"],a:2,e:"A > B > C, so C is the shortest."}
  ]
};

function accountScope(){try{const t=localStorage.getItem("passpathToken")||"";const b=t.split(".")[0];return b?JSON.parse(atob(b.replace(/-/g,"+").replace(/_/g,"/"))).sub:"guest"}catch{return "guest"}}
const scoped=(k)=>"passpath:"+accountScope()+":"+k;
let stats = JSON.parse(localStorage.getItem("passpath:guest:stats") || "{}"); // guests only; signed-in stats live in the notebook
let currentSubject = "Verbal Ability";
let currentIndex = 0;
let sessionCorrect = 0;
let sessionTotal = 0;
let mockTimer = null; // interval id, see mock exam section

function showPage(id,btn) {
  if(id==="admin"&&!IS_ADMIN&&(ME||location.hash!=="#admin")){id="dashboard";btn=null}   // admin page: admins, or a signed-out visitor who used the direct link #admin
  // Intelligence is available to authenticated users only.
  if(id==="intelligence"&&!ME){
    openAuth("in");
    const msg=$("authMsg");
    if(msg)msg.textContent="Please log in or sign up to use the Study tools.";
    return;
  }
  if(id==="grades"&&!ME){openAuth("in");const msg=$("authMsg");if(msg)msg.textContent="Please log in or sign up to use the Grade Tracker.";return}
  if(id==="messages"&&!ME){openAuth("in");const msg=$("authMsg");if(msg)msg.textContent="Please log in or sign up to use Messages.";return}
  document.body.dataset.page=id;{const sg=document.querySelector(".stage");if(sg)sg.scrollTop=0}
  if(id!=="book")closeNotes();   // the editor overlay should not follow you onto other pages
  document.querySelectorAll(".page").forEach(p=>p.classList.remove("active"));
  document.getElementById(id).classList.add("active");
  document.querySelectorAll(".nav-btn").forEach(b=>b.classList.remove("active"));
  if(btn) btn.classList.add("active");
  if(id==="book")renderLibrary();if(id==="safety")sfRender();
  if(id==="intelligence"&&typeof aiRestoreUI==="function")aiRestoreUI();if(id==="intelligence"&&typeof renderStudy==="function")renderStudy();if(id==="messages"&&typeof msgRender==="function")msgRender();if(id==="grades"&&typeof grRender==="function")grRender();if(id==="dashboard")renderDash();if(id==="subjects")renderSubjects();if(id==="favorites")renderFavs();if(id==="community")renderCommunity();if(id==="lessons")renderMyLessons();if(id==="attachments")renderAttachments();if(id==="calendar")renderCalendar();if(id==="trash"){purgeTrash().then(renderTrash);renderTrash()}
  updateStats();
}

function buildExamGrid() {
  const grid = document.getElementById("examGrid");
  gridCategories = examCategories;
  grid.innerHTML = examCategories.map((item,i)=>`
    <div class="card">
      <h3>${item[0]}</h3>
      <p>${item[1].length} available sections and specializations planned.</p>
      <span class="tag">${i===0?"SAMPLE CONTENT":"CONTENT TO BE ADDED"}</span>
      <p>${item[1].slice(0,5).join(" · ")}...</p>
      <button class="btn small" data-act="viewCategory">View Category</button>
    </div>`).join("");
}

function startPractice(subject) {
  currentSubject = subject;
  currentIndex = 0;
  sessionCorrect = 0;
  sessionTotal = 0;
  document.getElementById("subjectSelect").value = subject;
  renderQuestion();
  showPage("practice");
}

function renderQuestion() {
  const list = questions[currentSubject] || questions["Verbal Ability"];
  const area = document.getElementById("quizArea");
  if(currentIndex>=list.length) {
    area.innerHTML = `<div class="card"><h3>Practice Complete!</h3>
      <p>You answered ${sessionTotal} questions and got ${sessionCorrect} correct.</p>
      <p>Score: ${Math.round(sessionCorrect/sessionTotal*100)}%</p>
      <button class="btn" data-act="restartPractice">Try Again</button></div>`;
    return;
  }
  const q = list[currentIndex];
  area.innerHTML = `<div class="question">
    <span class="tag">${currentSubject}</span>
    <p>Question ${currentIndex+1} of ${list.length}</p>
    <h3>${esc(q.q)}</h3>
    ${q.o.map((option,i)=>`<button class="option" data-act="answer" data-i="${i}">${String.fromCharCode(65+i)}. ${esc(option)}</button>`).join("")}
    <div id="feedback"></div>
  </div>`;
}

function answerQuestion(choice) {
  const q = questions[currentSubject][currentIndex];
  const buttons = document.querySelectorAll(".option");
  buttons.forEach((b,i)=>{
    b.disabled = true;
    if(i===q.a) b.classList.add("correct");
    else if(i===choice) b.classList.add("wrong");
  });
  const correct = choice===q.a;
  sessionTotal++;
  if(correct) sessionCorrect++;
  if(!stats[currentSubject]) stats[currentSubject]={answered:0,correct:0};
  stats[currentSubject].answered++;
  if(correct) stats[currentSubject].correct++;
  persistStats();
  document.getElementById("feedback").innerHTML =
    `<div class="feedback"><strong>${correct?"Correct!":"Not quite."}</strong><br>${esc(q.e)}</div>
    <button class="btn small" style="margin-top:14px" data-act="nextQuestion">Next Question</button> <button class="btn small secondary" style="margin-top:14px" data-act="noteCurrent">＋ Add to notes</button>`;
  updateStats();
}

function updateStats() {
  let answered=0,correct=0;
  Object.values(stats).forEach(s=>{answered+=s.answered;correct+=s.correct;});
  const accuracy=answered?Math.round(correct/answered*100):0;
  document.getElementById("totalAnswered").textContent=answered;
  document.getElementById("totalCorrect").textContent=correct;
  document.getElementById("averageScore").textContent=accuracy+"%";
  document.getElementById("progressAnswered").textContent=answered;
  document.getElementById("progressCorrect").textContent=correct;
  document.getElementById("progressAccuracy").textContent=accuracy+"%";
  const entries=Object.entries(stats);
  document.getElementById("subjectProgress").innerHTML=entries.length?entries.map(([name,s])=>{
    const pct=Math.round(s.correct/s.answered*100);
    return `<p><strong>${name}</strong> — ${pct}% (${s.correct}/${s.answered})</p><div class="bar"><span style="width:${pct}%"></span></div>`;
  }).join(""):"No practice records yet.";
  if(entries.length) {
    const weakest=entries.sort((a,b)=>(a[1].correct/a[1].answered)-(b[1].correct/b[1].answered))[0];
    document.getElementById("coachMessage").textContent=`Your current weakest recorded subject is ${weakest[0]}. Your accuracy is ${Math.round(weakest[1].correct/weakest[1].answered*100)}%. Consider reviewing this subject and practicing more questions.`;
  }
}

// ---- Mock exam: timed, scored, with per-question timing ----
const MOCK_QUESTIONS=10, MOCK_MINUTES=15;
const PASS_MARK=80; // percent. 80% is the Civil Service Exam passing rate; change this for other exams.
let MOCK=null, LAST_MOCK=null, lastTick=-1;
const fmt=s=>{s=Math.max(0,Math.round(s));return Math.floor(s/60)+":"+String(s%60).padStart(2,"0")};
const loadMocks=()=>BOOK?BOOK.mocks:[];

function mockStats(){
  const h=loadMocks();if(!h.length)return null;
  const best=h.reduce((a,b)=>(b.score>a.score||(b.score===a.score&&b.secs<a.secs))?b:a);
  const worst=h.reduce((a,b)=>(b.score<a.score||(b.score===a.score&&b.secs>a.secs))?b:a);
  const passed=h.filter(x=>x.pass).length;
  return {n:h.length,last:h[h.length-1],best,worst,passed,rate:Math.round(passed/h.length*100)};
}
function buildMockSet(){
  const pool=[];
  Object.entries(questions).forEach(([subject,list])=>list.forEach(q=>pool.push({...q,subject})));
  for(let i=pool.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[pool[i],pool[j]]=[pool[j],pool[i]]}
  return pool.slice(0,MOCK_QUESTIONS);
}
function startMock(){
  if(!needBook())return;
  if(MOCK&&!confirm("A mock exam is already running. Restart it?"))return;
  clearInterval(mockTimer);
  const now=Date.now();
  MOCK={qs:buildMockSet(),i:0,start:now,qStart:now,deadline:now+MOCK_MINUTES*60000};
  MOCK.ans=MOCK.qs.map(()=>null);MOCK.qSecs=MOCK.qs.map(()=>0);
  $("mockStartBtn").style.display="none";
  renderMockQ();renderTimer();
  mockTimer=setInterval(tickMock,250);
}
function leaveQ(){const m=MOCK;m.qSecs[m.i]+=(Date.now()-m.qStart)/1000;m.qStart=Date.now()}
function mockClockText(){
  const m=MOCK,now=Date.now();
  return "⏱ "+fmt((m.deadline-now)/1000)+" left · this question "+fmt(m.qSecs[m.i]+(now-m.qStart)/1000);
}
function tickMock(){
  if(!MOCK){clearInterval(mockTimer);return}
  if(Date.now()>=MOCK.deadline){finishMock(true);return}
  const el=$("mockClock");if(el)el.textContent=mockClockText();
  const sec=Math.floor(Date.now()/1000);if(sec!==lastTick){lastTick=sec;renderTimer()}
}
function renderMockQ(){
  const m=MOCK,q=m.qs[m.i],last=m.i===m.qs.length-1;
  $("mockArea").innerHTML=`<div class="mock-top"><span class="tag">Question ${m.i+1} of ${m.qs.length}</span><span class="mock-clock" id="mockClock">${mockClockText()}</span></div>
  <div class="bar" style="margin:12px 0"><span style="width:${Math.round(m.i/m.qs.length*100)}%"></span></div>
  <div class="question" style="margin:0"><span class="tag">${esc(q.subject)}</span><h3>${esc(q.q)}</h3>
  ${q.o.map((o,i)=>`<button class="option${m.ans[m.i]===i?" picked":""}" data-act="mockPick" data-i="${i}">${String.fromCharCode(65+i)}. ${esc(o)}</button>`).join("")}
  <div class="mock-nav">${m.i>0?'<button class="btn secondary" data-act="mockBack">⬅ Back</button>':""}<button class="btn" data-act="mockNext">${last?"Finish exam":"Next ➜"}</button></div></div>`;
}
function mockPick(i){MOCK.ans[MOCK.i]=i;document.querySelectorAll("#mockArea .option").forEach((b,k)=>b.classList.toggle("picked",k===i))}
function mockNext(){
  if(!MOCK)return;
  if(MOCK.i>=MOCK.qs.length-1){
    const open=MOCK.ans.filter(a=>a===null).length;
    if(open&&!confirm("You have "+open+" unanswered question"+(open===1?"":"s")+". Finish anyway?"))return;
    finishMock(false);return;
  }
  leaveQ();MOCK.i++;renderMockQ();
}
function mockBack(){if(!MOCK||MOCK.i===0)return;leaveQ();MOCK.i--;renderMockQ()}
function finishMock(timedOut){
  if(!MOCK)return;
  clearInterval(mockTimer);leaveQ();
  const m=MOCK,secs=Math.min((Date.now()-m.start)/1000,MOCK_MINUTES*60);
  const perQ=m.qs.map((q,i)=>({subject:q.subject,secs:Math.round(m.qSecs[i]),ok:m.ans[i]===q.a,answered:m.ans[i]!==null}));
  const correct=perQ.filter(p=>p.ok).length,total=perQ.length,score=Math.round(correct/total*100);
  const rec={id:m.start,date:new Date().toISOString(),total,correct,score,secs:Math.round(secs),pass:score>=PASS_MARK,perQ,timedOut:!!timedOut};
  BOOK.mocks.push(rec);if(BOOK.mocks.length>50)BOOK.mocks=BOOK.mocks.slice(-50);markDirty();flushSave();   // a finished exam is saved at once, not after the typing delay
  m.qs.forEach((q,i)=>{if(m.ans[i]===null)return;const s=stats[q.subject]||(stats[q.subject]={answered:0,correct:0});s.answered++;if(m.ans[i]===q.a)s.correct++});
  persistStats();
  LAST_MOCK={rec,qs:m.qs,ans:m.ans};
  MOCK=null;$("mockStartBtn").style.display="";
  renderMockReport();renderTimer();updateStats();
}
function analyzeMock(rec){
  const avg=rec.secs/rec.total,slowAt=Math.max(20,avg*1.5);
  const rows=rec.perQ.map((p,i)=>({...p,n:i+1,slow:p.secs>=slowAt}));
  const by={};
  rows.forEach(r=>{const s=by[r.subject]||(by[r.subject]={subject:r.subject,n:0,wrong:0,secs:0});s.n++;s.secs+=r.secs;if(!r.ok)s.wrong++});
  const subjects=Object.values(by).map(s=>({...s,avg:s.secs/s.n})).sort((a,b)=>b.wrong/b.n-a.wrong/a.n||b.avg-a.avg);
  return {avg,slowAt,rows,subjects};
}
function renderMockReport(){
  const {rec,qs}=LAST_MOCK,A=analyzeMock(rec),maxS=Math.max(1,...A.rows.map(r=>r.secs));
  const slowest=A.rows.reduce((a,b)=>b.secs>a.secs?b:a);
  const weak=A.subjects.filter(s=>s.wrong>0||A.rows.some(r=>r.subject===s.subject&&r.slow));
  const struggled=A.rows.filter(r=>!r.ok||r.slow).length;
  $("mockArea").innerHTML=`<div class="report">
  <h3 class="${rec.pass?"good":"bad2"}" style="margin:0 0 4px">${rec.pass?"🎉 Passed":"Not yet passing"} — ${rec.score}%</h3>
  <p class="muted">${rec.timedOut?"Time ran out. ":""}You got ${rec.correct} of ${rec.total} correct. Pass mark is ${PASS_MARK}%.</p>
  <div class="grid" style="margin:14px 0">
    <div class="card"><p>Time taken</p><div class="stat">${fmt(rec.secs)}</div><p>of ${MOCK_MINUTES}:00</p></div>
    <div class="card"><p>Average per question</p><div class="stat">${fmt(A.avg)}</div></div>
    <div class="card"><p>Slowest question</p><div class="stat">${fmt(slowest.secs)}</div><p>Q${slowest.n} · ${esc(slowest.subject)}</p></div>
  </div>
  <h4>Time per question</h4>
  <div class="tq-list">${A.rows.map(r=>`<div class="tq"><span class="tq-n">Q${r.n}</span><div class="tq-bar"><span class="${!r.ok?"no":(r.slow?"slow":"ok")}" style="width:${Math.max(3,Math.round(r.secs/maxS*100))}%"></span></div><span class="tq-t">${fmt(r.secs)}</span><span class="tq-f">${r.ok?"✓":(r.answered?"✗":"—")}${r.slow?" 🐢":""}</span><span class="tq-s">${esc(r.subject)}</span></div>`).join("")}</div>
  <p class="muted" style="font-size:12px">green ✓ correct · red ✗ wrong · — unanswered · amber/🐢 slow (took ${fmt(A.slowAt)} or more)</p>
  <h4>Where to focus</h4>
  ${weak.length?weak.map((s,i)=>`<p style="margin:6px 0"><strong>${i===0?"Start with ":""}${esc(s.subject)}</strong> — ${s.wrong} of ${s.n} wrong, about ${fmt(s.avg)} per question.</p>`).join(""):"<p>No weak spots in this attempt. Nice work!</p>"}
  <div class="mock-nav" style="margin-top:14px"><button class="btn" data-act="startMock">Take another mock</button>${struggled?'<button class="btn secondary" data-act="noteMock">＋ Add missed &amp; slow questions to notes</button>':""}</div></div>`;
}
function renderTimer(){
  const box=$("timerCard");if(!box)return;
  if(!ME||BOOKSTATE!=="ready"){
    box.innerHTML="<h4>⏱ Exam timer</h4><div class=\"timer-sub\">"+(!ME?"Log in to time your mock exams. Your results are saved to your own account.":"Open your notebook to see and save your exam timing.")+"</div>"+(!ME?'<button class="btn small" data-act="authIn">Log in</button>':'<button class="btn small" data-act="openNotes">Open notebook</button>');
    const hh=$("mockHistory");if(hh)hh.textContent="";return;
  }
  const S=mockStats();let h="<h4>⏱ Exam timer</h4>";
  if(MOCK){
    const now=Date.now();
    h+=`<div class="timer-clock" role="timer">${fmt((MOCK.deadline-now)/1000)}</div><div class="timer-sub">left · elapsed ${fmt((now-MOCK.start)/1000)} · Q${MOCK.i+1}/${MOCK.qs.length}</div>`;
  }else if(S){
    h+=`<div class="timer-clock">${fmt(S.last.secs)}</div><div class="timer-sub">last mock · ${S.last.score}% · ${S.last.pass?"passed":"not yet passing"}</div>`;
  }else{
    h+=`<div class="timer-clock">${MOCK_MINUTES}:00</div><div class="timer-sub">Take a mock exam to see your timing here.</div>`;
  }
  if(S){
    h+=`<div class="timer-row"><span>Best score</span><b class="good">${S.best.score}% in ${fmt(S.best.secs)}</b></div>`;
    if(S.n>1)h+=`<div class="timer-row"><span>Lowest score</span><b class="bad2">${S.worst.score}% in ${fmt(S.worst.secs)}</b></div>`;
    h+=`<div class="timer-row"><span>Passing rate</span><b>${S.rate}% (${S.passed}/${S.n})</b></div><div class="timer-sub" style="margin:6px 0 0">Pass mark ${PASS_MARK}%</div>`;
  }
  box.innerHTML=h;
  const hist=$("mockHistory");   // compact copy for phones, where the sidebar card is hidden
  if(hist)hist.innerHTML=S?`<div class="card"><p>Best score</p><div class="stat">${S.best.score}%</div><p>in ${fmt(S.best.secs)}</p></div>`+
    (S.n>1?`<div class="card"><p>Lowest score</p><div class="stat">${S.worst.score}%</div><p>in ${fmt(S.worst.secs)}</p></div>`:"")+
    `<div class="card"><p>Passing rate</p><div class="stat">${S.rate}%</div><p>${S.passed} of ${S.n} passed</p></div>`+
    `<div class="card"><p>Last mock</p><div class="stat">${fmt(S.last.secs)}</div><p>${S.last.score}% · ${S.last.pass?"passed":"not yet passing"}</p></div>`:"";
}

// ---- Accounts + notebook. Content lives in the student's own Google Drive or on their device, never on our server. ----
const SUB_COLORS=["#5446c9","#2f80ed","#0f9d74","#f08a24","#d64575","#8a4fd6","#1aa6b7","#7a8599"];
const BLOCKED_EXT=/\.(exe|bat|cmd|com|scr|msi|dll|js|mjs|vbs|ps1|sh|jar|apk|app|html?|svg)$/i;   // never store or open anything that can run
const GSCOPE="https://www.googleapis.com/auth/drive.file";   // narrow: the app only sees files it created
const GAPI="https://www.googleapis.com/drive/v3/files",GUP="https://www.googleapis.com/upload/drive/v3/files";
const BOOK_FOLDER="RemDesk Notebook",LEGACY_FOLDER="PassPath Study Book",BOOK_FILE="studybook.json",MAX_FILE=25*1024*1024;
const IN_EXT=!!(window.chrome&&chrome.runtime&&chrome.runtime.id);
let GOOGLE_ID=window.PASSPATH_GOOGLE_CLIENT_ID||"",ME=null,META=null,BOOK=null,BOOKSTATE="none",BOOKERR="";
let DIRTY=false,saveT=null,SAVEQ=Promise.resolve(),GD={folder:null,bookId:null},gTok=null,gExp=0,gLoading=null,authKind="in";
const uid=()=>crypto.randomUUID?crypto.randomUUID():Date.now()+"-"+Math.random().toString(36).slice(2);
const mkEl=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e};
const stamp=()=>new Date().toLocaleTimeString([],{hour:"numeric",minute:"2-digit"});
const dt=t=>new Date(t).toLocaleDateString("en-PH",{dateStyle:"medium"});
const guestStats=()=>{try{return JSON.parse(localStorage.getItem("passpath:guest:stats")||"{}")}catch(e){return {}}};
// practice/mock answers: into the signed-in student's book, or (guests only) this browser's guest slot
function persistStats(){if(BOOK){BOOK.stats=stats;markDirty()}else if(!ME)localStorage.setItem("passpath:guest:stats",JSON.stringify(stats))}
function needBook(){
  if(!ME){openAuth("in");toast("Log in to take a mock exam. Your timing is saved to your own account.");return false}
  if(BOOKSTATE!=="ready"){openNotes();toast("Open your notebook first, so your exam timing has somewhere to be saved.");return false}
  return true;
}
// one-time import of data the earlier prototype kept in plain browser storage for this account
function legacyImport(b){
  try{
    const pre="passpath:"+ME.id+":",sb=JSON.parse(localStorage.getItem(pre+"studybook")||"null");
    if(sb&&Array.isArray(sb.pages))sb.pages.forEach(p=>b.pages.push({id:uid(),title:String(p.title||""),subjectId:"",text:String(p.text||""),files:[],pinned:false,fav:false,opened:0,created:p.updated||Date.now(),updated:p.updated||Date.now()}));
    const mk=JSON.parse(localStorage.getItem(pre+"mocks")||"[]");if(Array.isArray(mk))b.mocks=mk.filter(r=>r&&typeof r.score==="number").slice(-50);
    const ss=JSON.parse(localStorage.getItem(pre+"stats")||"{}");if(ss&&typeof ss==="object")b.stats=ss;
  }catch(e){}
  return b;
}
function toast(t){const e=$("toast");e.textContent=t;e.classList.add("show");clearTimeout(toast.t);toast.t=setTimeout(()=>e.classList.remove("show"),4200)}
const showM=(id,on)=>$(id).classList.toggle("show",on);
const closeModals=()=>document.querySelectorAll(".modal").forEach(m=>m.classList.remove("show"));
function saveBlob(blob,name){const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}

// ----- per-account settings (which storage was chosen); keyed by account id so accounts never mix -----
const metaKey=()=>"passpath:"+ME.id+":meta";
const readMeta=()=>{try{return JSON.parse(localStorage.getItem(metaKey())||"{}")}catch(e){return {}}};
const writeMeta=()=>localStorage.setItem(metaKey(),JSON.stringify(META));
const blankBook=()=>({v:3,updated:Date.now(),subjects:[],profile:{},pages:[],lessons:[],events:[],grades:[],trash:[],mocks:[],stats:{},cur:""});
const newPageObj=title=>({id:uid(),title:title||"",subjectId:"",text:"",hl:[],files:[],pinned:false,fav:false,opened:0,created:Date.now(),updated:Date.now()});
function normalizeBook(b){
  if(!b||typeof b!=="object")return null;
  b.subjects=(Array.isArray(b.subjects)?b.subjects:[]).filter(x=>x&&x.id&&x.name).map(x=>({id:String(x.id),name:String(x.name).slice(0,40),color:/^#[0-9a-f]{6}$/i.test(x.color)?x.color:SUB_COLORS[0]}));
  const byName=n=>b.subjects.find(x=>x.name.toLowerCase()===n.toLowerCase());
  b.pages=(Array.isArray(b.pages)?b.pages:[]).map(p=>{
    let sid=typeof p.subjectId==="string"?p.subjectId:"";
    if(!sid&&p.subject&&p.subject!=="General"){   // older notebooks kept a subject NAME on each page
      let m=byName(String(p.subject));
      if(!m){m={id:uid(),name:String(p.subject).slice(0,40),color:SUB_COLORS[b.subjects.length%SUB_COLORS.length]};b.subjects.push(m)}
      sid=m.id;
    }
    if(sid&&!b.subjects.some(x=>x.id===sid))sid="";
    return {id:p.id||uid(),title:String(p.title||""),subjectId:sid,text:String(p.text||""),hl:typeof hlNorm==="function"?hlNorm(p.hl,String(p.text||"").length):[],files:Array.isArray(p.files)?p.files:[],pinned:!!p.pinned,fav:!!p.fav,opened:+p.opened||0,created:p.created||Date.now(),updated:p.updated||Date.now(),rev:sfNormRev(p.rev)};
  });
  b.profile=b.profile&&typeof b.profile==="object"?b.profile:{};
  normP2(b);if(typeof normGrades==="function")normGrades(b);
  b.mocks=Array.isArray(b.mocks)?b.mocks:[];b.stats=b.stats&&typeof b.stats==="object"?b.stats:{};b.cur=b.cur||"";sfNormBook(b);b.v=3;return b;
}

// ----- device storage (IndexedDB, one database per account) -----
const idbOpen=()=>new Promise((ok,no)=>{const r=indexedDB.open("passpath-"+ME.id,1);r.onupgradeneeded=()=>{r.result.createObjectStore("kv");r.result.createObjectStore("files")};r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error||new Error("This browser blocked storage on this device."))});
async function idbDo(store,mode,fn){const db=await idbOpen();return new Promise((ok,no)=>{const t=db.transaction(store,mode),r=fn(t.objectStore(store));t.oncomplete=()=>{db.close();ok(r&&r.result)};t.onerror=t.onabort=()=>{db.close();no(t.error||new Error("Storage error."))}})}

// ----- Google Drive (Google Identity Services token flow; no refresh tokens, no server involvement) -----
function gLoad(){return gLoading||(gLoading=new Promise((ok,no)=>{if(window.google&&google.accounts)return ok();const s=document.createElement("script");s.src="https://accounts.google.com/gsi/client";s.onload=ok;s.onerror=()=>{gLoading=null;no(new Error("Could not load Google sign-in. Check your connection."))};document.head.appendChild(s)}))}
function gAuth(interactive){
  if(gTok&&Date.now()<gExp-60000)return Promise.resolve(gTok);
  if(!interactive)return Promise.reject(new Error("Google Drive needs you to reconnect."));
  if(IN_EXT)return Promise.reject(new Error("Google Drive isn't available in the browser extension. Use the RemDesk website, or save on this device."));
  if(!GOOGLE_ID)return Promise.reject(new Error("Google Drive is not set up on this site yet. The site owner needs to add a Google client ID."));
  return gLoad().then(()=>new Promise((ok,no)=>{
    const c=google.accounts.oauth2.initTokenClient({client_id:GOOGLE_ID,scope:GSCOPE,
      callback:r=>{
        if(r.error||!r.access_token)return no(new Error(r.error==="access_denied"?"Access to Google Drive was not allowed.":(r.error_description||"Google Drive access was not granted.")));
        if(!google.accounts.oauth2.hasGrantedAllScopes(r,GSCOPE))return no(new Error("Please allow RemDesk to create its notebook folder in your Drive."));
        gTok=r.access_token;gExp=Date.now()+(+r.expires_in||3600)*1000;ok(gTok)},
      error_callback:e=>no(new Error(e&&e.type==="popup_closed"?"Google sign-in was closed before it finished.":"Could not open Google sign-in. Allow pop-ups for this site and try again."))});
    c.requestAccessToken({prompt:"select_account"});
  }));
}
async function gf(url,opt={}){
  const t=await gAuth(false),r=await fetch(url,{...opt,headers:{Authorization:"Bearer "+t,...(opt.headers||{})}});
  if(r.status===401){gTok=null;throw new Error("Google Drive needs you to reconnect.")}
  if(r.status===403){
    let why="";try{why=JSON.stringify(await r.clone().json())}catch(e){}
    if(/storageQuotaExceeded|quotaExceeded/i.test(why))throw new Error("Your Google Drive is full. Free some space, then try again.");
    if(/rateLimitExceeded|userRateLimitExceeded/i.test(why))throw new Error("Google Drive is busy. Wait a moment and try again.");
    gTok=null;throw new Error("Google Drive needs you to reconnect. Access may have been revoked.");
  }
  if(!r.ok)throw new Error("Google Drive error ("+r.status+").");
  return r;
}
async function gFind(q){return ((await (await gf(GAPI+"?spaces=drive&fields=files(id,name)&q="+encodeURIComponent(q))).json()).files)||[]}
async function gInit(){
  const fq=n=>"name='"+n+"' and mimeType='application/vnd.google-apps.folder' and trashed=false";
  let f=await gFind(fq(BOOK_FOLDER));if(!f.length)f=await gFind(fq(LEGACY_FOLDER));   // a notebook made under the old PassPath name is reused, never duplicated or orphaned
  GD.folder=f.length?f[0].id:(await (await gf(GAPI+"?fields=id",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name:BOOK_FOLDER,mimeType:"application/vnd.google-apps.folder"})})).json()).id;
  const b=await gFind("name='"+BOOK_FILE+"' and '"+GD.folder+"' in parents and trashed=false");GD.bookId=b.length?b[0].id:null;
}
function gUpload(blob,name){
  const bd="pp"+Math.random().toString(36).slice(2),meta=JSON.stringify({name,parents:[GD.folder]});
  const body=new Blob(["--"+bd+"\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n"+meta+"\r\n--"+bd+"\r\nContent-Type: "+(blob.type||"application/octet-stream")+"\r\n\r\n",blob,"\r\n--"+bd+"--"]);
  return gf(GUP+"?uploadType=multipart&fields=id",{method:"POST",headers:{"Content-Type":"multipart/related; boundary="+bd},body});
}
async function gWriteBook(book){
  const body=JSON.stringify(book);
  if(GD.bookId){const r=await gf(GUP+"/"+GD.bookId+"?uploadType=media&fields=modifiedTime",{method:"PATCH",headers:{"Content-Type":"application/json"},body});try{SAF.seen=(await r.json()).modifiedTime||SAF.seen}catch(e){}}
  else GD.bookId=(await (await gUpload(new Blob([body],{type:"application/json"}),BOOK_FILE)).json()).id;
}

// ----- one interface for both storage choices -----
const st=(mode=META&&META.store)=>({
  async load(){if(mode==="device")return sfOpen((await idbDo("kv","readonly",s=>s.get("book")))||null);await gInit();if(!GD.bookId)return null;SAF.seen=await sfRemoteMod().catch(()=>"");return sfOpen(await (await gf(GAPI+"/"+GD.bookId+"?alt=media")).json())},
  async save(b){const v=await sfSeal(b);if(mode==="device")return idbDo("kv","readwrite",s=>s.put(v,"book"));if(!GD.folder)await gInit();return gWriteBook(v)},
  async put(id,blob,name){const z=await sfSealFile(blob);if(mode==="device"){await idbDo("files","readwrite",s=>s.put(z.blob,id));return {...z.extra}}if(!GD.folder)await gInit();return {driveId:(await (await gUpload(z.blob,z.extra.enc?id+".rdenc":name)).json()).id,...z.extra}},
  async get(f){let b;if(mode==="device")b=await idbDo("files","readonly",s=>s.get(f.id));else{if(!f.driveId)return null;b=await (await gf(GAPI+"/"+f.driveId+"?alt=media")).blob()}return sfOpenFile(b,f)},
  async del(f){try{if(mode==="device")await idbDo("files","readwrite",s=>s.delete(f.id));else if(f.driveId)await gf(GAPI+"/"+f.driveId,{method:"DELETE"})}catch(e){}}
});
const where=()=>META&&META.store==="drive"?"Google Drive":"this device";

// ----- autosave -----
let LASTSAVE="";
function setSaveStatus(t){LASTSAVE=t;["notesSaved","bookSaved"].forEach(i=>{const e=$(i);if(e)e.textContent=t});$("reconnect").hidden=!(META&&META.store==="drive"&&/reconnect/i.test(t));if(typeof updateBell==="function")updateBell()}
function markDirty(){if(!BOOK)return;if(typeof anRecord==="function")anRecord();BOOK.updated=Date.now();DIRTY=true;setSaveStatus("Saving…");clearTimeout(saveT);saveT=setTimeout(flushSave,700)}
const draftKey=()=>ME?"remdesk:draft:"+ME.id:"";
function keepDraft(){try{if(ME&&BOOK){if(VT.key)sfSealObj(BOOK).then(e=>sessionStorage.setItem(draftKey(),JSON.stringify(e))).catch(()=>{});else sessionStorage.setItem(draftKey(),JSON.stringify(BOOK))}}catch(e){}}   // text and metadata only, in this tab, so a reload does not lose unsaved work
function clearDraft(){try{if(ME)sessionStorage.removeItem(draftKey())}catch(e){}}
function flushSave(){
  clearTimeout(saveT);
  SAVEQ=SAVEQ.then(async()=>{
    if(!BOOK||!DIRTY)return;DIRTY=false;
    try{if(await sfBeforeSave())return;await st().save(BOOK);clearDraft();setSaveStatus("Saved to "+where()+" · "+stamp());sfAfterSave()}
    catch(e){DIRTY=true;if(await sfSaveFailed(e))return;keepDraft();setSaveStatus("⚠ Unable to save: "+e.message+" Your changes are kept in this tab until they save.")}
  });
  return SAVEQ;
}
window.addEventListener("beforeunload",e=>{if(DIRTY){e.preventDefault();e.returnValue=""}});
document.addEventListener("visibilitychange",()=>{if(document.hidden)flushSave()});   // leaving the tab saves pending changes

// ----- sessions -----
function setAuthUI(){$("acctOut").hidden=!!ME;$("acctIn").hidden=!ME;if(ME)$("acctName").textContent=ME.name||ME.email}
function setAuthMode(k){
  authKind=k;const up=k==="up";
  $("authGo").textContent=up?"Create account":"Log in";$("nameRow").hidden=!up;$("consentRow").hidden=!up;$("pass2Row").hidden=!up;$("aPass2").required=up;$("aPass2").value="";$("authHint").hidden=!up;
  if(up){agreeBoxes().forEach(x=>{x.checked=false});$("aConsent").checked=false}updateAuthGo();$("aPass").autocomplete=up?"new-password":"current-password";$("authMsg").textContent="";if($("authAux"))$("authAux").hidden=up;
  [["segIn",!up],["segUp",up]].forEach(([i,on])=>{$(i).setAttribute("aria-pressed",String(on));$(i).classList.toggle("on",on)});
}
function openAuth(k){setAuthMode(k);showM("authM",true);setTimeout(()=>{if(!$("authM").contains(document.activeElement))$(k==="up"?"aName":"aEmail").focus()},50)}
async function endSession(){
  await flushSave();
  if(DIRTY&&!confirm("Some changes could not be saved to "+where()+". Continue and lose them?"))return false;
  if(MOCK){clearInterval(mockTimer);MOCK=null;$("mockStartBtn").style.display="";$("mockArea").textContent=""}
  LAST_MOCK=null;ME=null;META=null;BOOK=null;BOOKSTATE="none";BOOKERR="";DIRTY=false;GD={folder:null,bookId:null};gTok=null;sfReset();
  stats=guestStats();setAuthUI();renderAll();updateStats();
  return true;
}
async function startSession(user){
  $("toast").classList.remove("show");   // an old "log in first" message must not linger
  ME=user;setAuthUI();META=readMeta();BOOK=null;BOOKERR="";stats={};updateStats();
  if(!META.store||!META.ack){BOOKSTATE="choose";renderAll();openStorage();return}
  if(META.store==="device")await loadBookNow();else{SAF.hasCache=sfLocalOK()&&!!(await sfCacheRead());if(!navigator.onLine&&SAF.hasCache&&await sfOpenOffline())return;BOOKSTATE="locked";renderAll()}
}
async function finishAuth(r){
  if(!(await endSession()))return false;
  TOKEN=r.token;if(!CLOUD.on)localStorage.setItem("passpathToken",TOKEN);IS_ADMIN=r.user.role==="admin";setAdminUI();loadProfile();
  $("aPass").value="";$("aPass2").value="";showM("authM",false);await startSession(r.user);return true;
}
async function authSubmit(e){
  if(CLOUD.on)return cloudAuthSubmit(e);
  e.preventDefault();const up=authKind==="up",m=$("authMsg");
  if(up&&!$("aConsent").checked){m.textContent="Please read and tick every box to continue.";return}
  if(up&&$("aPass").value!==$("aPass2").value){m.textContent="The two passwords are different. Please retype them.";$("aPass2").focus();return}
  m.textContent="One moment…";
  try{
    const r=await api(up?"/api/auth/register":"/api/auth/login",{method:"POST",body:JSON.stringify({name:$("aName").value.trim(),email:$("aEmail").value.trim(),password:$("aPass").value,consent:up&&$("aConsent").checked})});
    if(!(await finishAuth(r)))m.textContent="";
  }catch(err){m.textContent=err.message}
}
function togglePass(){const i=$("aPass"),show=i.type==="password";i.type=show?"text":"password";$("aPass2").type=i.type;const b=$("eyeBtn");b.setAttribute("aria-pressed",String(show));b.setAttribute("aria-label",show?"Hide password":"Show password");b.querySelector(".ico").innerHTML=icoSvg(show?"eyeoff":"eye")}
async function logout(){if(!(await endSession()))return;await cloudSignOut();TOKEN="";localStorage.removeItem("passpathToken");IS_ADMIN=false;setAdminUI();loadProfile();openAuth("in")}

// ----- opening the book -----
async function loadBookNow(){
  BOOKSTATE="loading";renderAll();
  try{const had=normalizeBook(await st().load());if(META.store==="device"){try{navigator.storage&&navigator.storage.persist&&navigator.storage.persist()}catch(e){}}let dr=null;try{dr=JSON.parse(sessionStorage.getItem(draftKey())||"null")}catch(e){}
    if(dr&&dr.rdenc&&VT.key){try{dr=await sfOpenEnv(dr)}catch(x){dr=null}}
    BOOK=had||(META.store==="device"?legacyImport(blankBook()):blankBook());if(had)await sfPendingMerge();
    const restore=dr&&dr.pages&&(dr.updated||0)>(BOOK.updated||0)&&confirm("RemDesk kept changes in this browser tab that could not be saved earlier. Restore them now?");
    if(restore)BOOK=normalizeBook(dr);else if(dr)clearDraft();
    applyBook();if(!had||restore)markDirty()}
  catch(e){if(await sfOfflineFallback(e))return;BOOK=null;BOOKERR=e.message;BOOKSTATE=(META.store==="drive"||e.code==="locked")?"locked":"choose";renderAll()}
}
async function connectDrive(){
  BOOKERR="";
  try{BOOKSTATE="loading";renderAll();await gAuth(true);await loadBookNow()}
  catch(e){if(await sfOfflineFallback(e))return;BOOKERR=e.message;BOOKSTATE="locked";renderAll()}
}
async function reconnect(){try{await gAuth(true);if(SAF.offline){await sfGoOnline();return}if(BOOK){DIRTY=true;await flushSave()}else await loadBookNow()}catch(e){toast(e.message)}}
function applyBook(){
  stats=BOOK.stats;loadProfile();purgeTrash().then(()=>{renderAll()}).catch(()=>{});
  if(!BOOK.pages.length){const p=newPageObj("My first page");BOOK.pages.push(p);BOOK.cur=p.id}
  if(!curPage())BOOK.cur=BOOK.pages[0].id;
  BOOKSTATE="ready";setSaveStatus("Opened from "+where());renderAll();updateStats();sfAfterLoad();
}
const curPage=()=>BOOK&&BOOK.pages.find(p=>p.id===BOOK.cur);

// ----- choosing / switching storage -----
function openStorage(){
  $("ackRow").hidden=!!(META&&META.ack);$("stAck").checked=false;$("stMsg").textContent="";
  $("stDriveHint").textContent=IN_EXT?"Not available inside the browser extension. Use the RemDesk website.":(GOOGLE_ID?"":"Not set up on this site yet (the site owner must add a Google client ID).");
  if(typeof lfStorageDialog==="function")lfStorageDialog();
  showM("storageM",true);
}
async function pickStore(to){
  const msg=$("stMsg");
  if(to==="drive"&&!window.REMDESK_DRIVE_LIVE){msg.textContent="Google Drive is not live yet. Please choose This device for now.";return}
  if(!META.ack&&!$("stAck").checked){msg.textContent="Please tick the box to continue.";return}
  msg.textContent="";const prev=JSON.stringify(META);
  try{
    if(to==="drive")await gAuth(true);
    const from=META.store,moving=!!(BOOK&&BOOKSTATE==="ready"&&from&&from!==to);
    if(moving){msg.textContent="Copying your notebook…";await flushSave()}
    META.store=to;META.ack=META.ack||Date.now();GD={folder:null,bookId:null};
    if(to==="drive")await gInit();
    if(moving){
      for(const p of BOOK.pages)for(const f of p.files){msg.textContent="Copying "+f.name+"…";const blob=await st(from).get(f);if(blob)Object.assign(f,await st().put(f.id,blob,f.name))}
      await st().save(BOOK);
    }
    writeMeta();showM("storageM",false);
    if(moving){setSaveStatus("Saved to "+where()+" · "+stamp());renderAll();toast("Copied to "+where()+". Your old copy stays where it was; delete it yourself if you want.")}
    else await loadBookNow();
  }catch(e){META=JSON.parse(prev);msg.textContent=e.message}
}

// ----- rendering -----
function lockContent(){
  const d=mkEl("div","lockbox");
  const say=(t)=>d.appendChild(mkEl("p","",t)),btn=(t,act,sec)=>{const b=mkEl("button","btn small"+(sec?" secondary":""),t);b.dataset.act=act;d.appendChild(b)};
  if(!ME){say("Your notebook belongs to your account. Log in or create an account to write pages, attach files and organize your subjects.");btn("Log in","authIn");btn("Create account","authUp",1)}
  else if(BOOKSTATE==="loading")say("Opening your notebook…");
  else if(BOOKSTATE==="locked"&&META&&META.store==="device"){say("Your notebook is encrypted. Type your passphrase to open it.");btn("Unlock notebook","sfUnlock");if(BOOKERR)d.appendChild(mkEl("p","feedback bad2",BOOKERR))}
  else if(BOOKSTATE==="locked"){say("Your notebook is saved in your Google Drive. Connect to open it.");btn("Connect Google Drive","connectDrive");if(SAF.hasCache)btn("Open offline copy","sfOffline",1);if(BOOKERR)d.appendChild(mkEl("p","feedback bad2",BOOKERR))}
  else{say("Choose where your notebook will be saved: your Google Drive or this device.");btn("Choose storage","openStorage");if(BOOKERR)d.appendChild(mkEl("p","feedback bad2",BOOKERR))}
  return d;
}
function renderAll(){pruneEmptyLessons();fillSubjectSelects();renderNotesPanel();renderLibrary();renderTimer();renderDash();renderSubjects();renderFavs();renderMyLessons();renderAttachments();renderCalendar();renderTrash();proBadges();updateBell()}
function renderNotesPanel(){
  const ready=BOOKSTATE==="ready",lock=$("notesLock");
  $("notesBody").hidden=!ready;lock.hidden=ready;
  if(!ready){["notesTitle","notesText"].forEach(i=>{$(i).value=""});$("fileList").textContent="";$("pageSel").textContent="";$("notesCount").textContent="0 words";lock.textContent="";lock.appendChild(lockContent());if(typeof hlRefresh==="function")hlRefresh();return}
  const sel=$("pageSel");sel.textContent="";
  BOOK.pages.slice().sort((a,b)=>a.created-b.created).forEach(p=>{const o=mkEl("option","",p.title||"Untitled");o.value=p.id;sel.appendChild(o)});
  sel.value=BOOK.cur;const p=curPage();
  $("notesTitle").value=p.title;$("pageSubject").value=p.subjectId;$("pickHint").hidden=!!p.subjectId;$("notesText").value=p.text;notesMeta();renderFiles();if(typeof hlRefresh==="function")hlRefresh();
  $("pinBtn").setAttribute("aria-pressed",String(p.pinned));$("favBtn").setAttribute("aria-pressed",String(p.fav));
}
function notesMeta(){const t=$("notesText").value.trim();$("notesCount").textContent=(t?t.split(/\s+/).length:0)+" words"}
function renderFiles(){
  const box=$("fileList");box.textContent="";const p=curPage();if(!p)return;
  p.files.forEach(f=>{
    const r=mkEl("div","file"),th=mkEl("span","fthumb"),n=mkEl("span","fname",f.name),s=mkEl("span","fsize",f.size>1048576?(f.size/1048576).toFixed(1)+" MB":Math.max(1,Math.round(f.size/1024))+" KB");
    const o=mkEl("button","btn small secondary","Open"),x=mkEl("button","btn small secondary","✕");o.dataset.act="openFile";o.dataset.id=f.id;x.dataset.act="removeFile";x.dataset.id=f.id;x.setAttribute("aria-label","Remove "+f.name);
    th.appendChild(ico("clip"));if(/^image\/(png|jpeg|gif|webp)$/.test(f.type)&&f.size<=8*1048576)loadThumb(f,th);
    r.append(th,n,s,o,x);box.appendChild(r);
  });
}
// picture thumbnails are fetched from the student's OWN storage (device or Drive); nothing is sent to RemDesk
const THUMBS=new Map();
async function loadThumb(f,th){
  try{
    let u=THUMBS.get(f.id);
    if(!u){const b=await st().get(f);if(!b)return;u=URL.createObjectURL(b.type?b:new Blob([b],{type:f.type}));THUMBS.set(f.id,u)}
    const im=new Image();im.alt="";im.onload=()=>{th.textContent="";th.appendChild(im)};im.src=u;
  }catch(e){}
}
function renderLibrary(){
  const grid=$("bookGrid"),ready=BOOKSTATE==="ready";grid.textContent="";$("bookTools").hidden=!ready;
  if(!ready){const c=mkEl("div","card");c.appendChild(lockContent());grid.appendChild(c);return}
  $("bookStorage").textContent="Saved in "+where();
  const q=$("bookSearch").value.trim().toLowerCase(),sub=$("bookSubject").value;
  const list=BOOK.pages.filter(p=>(!sub||(sub==="__none"?!p.subjectId:p.subjectId===sub))&&(!q||(p.title+" "+p.text).toLowerCase().includes(q))).sort((a,b)=>(b.pinned-a.pinned)||(b.updated-a.updated));
  if(!list.length)grid.appendChild(mkEl("div","card","No pages match."));
  list.forEach(p=>{
    const c=mkEl("div","card sub-card");c.style.setProperty("--ac",subColor(p));
    c.append(subTag(p),mkEl("h3","",p.title||"Untitled"),mkEl("p","",p.text.trim().slice(0,140)||"Empty page"),mkEl("p","muted",(p.pinned?"Pinned · ":"")+(p.fav?"Favorite · ":"")+p.files.length+" attachment"+(p.files.length===1?"":"s")+" · updated "+dt(p.updated)));
    const b=mkEl("button","btn small","Open");b.dataset.act="openPage";b.dataset.id=p.id;c.appendChild(b);grid.appendChild(c);
  });
}
const BOOK_ACTIVE=()=>BOOKSTATE==="ready";

// ----- pages -----
function pageInput(ev){
  const p=curPage();if(!p)return;
  const t=ev&&ev.target;
  if(t&&t.id==="pageSubject"&&t.value==="__new"){t.value=p.subjectId;openSubjectEditor(null,id=>{p.subjectId=id;p.updated=Date.now();markDirty();renderAll()});return}
  const oldText=p.text,oldTitle=p.title,oldUpd=p.updated;p.title=$("notesTitle").value;p.text=$("notesText").value;if(typeof hlOnEdit==="function")hlOnEdit(p,oldText);
  if(t&&t.id==="pageSubject"){p.subjectId=t.value;$("pickHint").hidden=!!p.subjectId}
  sfRev(p,oldText,oldTitle,oldUpd);p.updated=Date.now();
  const o=$("pageSel").selectedOptions[0];if(o)o.textContent=p.title||"Untitled";notesMeta();markDirty()}
function switchPage(id){const pg=BOOK&&BOOK.pages.find(p=>p.id===id);if(pg){BOOK.cur=id;if(Date.now()-pg.opened>60000){pg.opened=Date.now();markDirty()}renderNotesPanel()}}
function newPage(){if(!BOOK_ACTIVE())return;const p=newPageObj(""),f=$("bookSubject").value;if(BOOK.subjects.some(x=>x.id===f))p.subjectId=f;p.opened=Date.now();BOOK.pages.push(p);BOOK.cur=p.id;markDirty();renderAll();openNotes();$("notesTitle").focus()}
async function delPage(){
  const p=curPage();if(!p)return;const pro=isPremium(),nf=p.files.length;
  if(!confirm(pro?"Move this page"+(nf?" and its "+nf+" attached file(s)":"")+" to Recently Deleted? You can restore it for "+TRASH_DAYS+" days.":"Permanently delete this page"+(nf?" and its "+nf+" attached file(s)":"")+" from "+where()+"? This cannot be undone. Premium keeps deleted items for "+TRASH_DAYS+" days. Tip: use Save file first to keep a copy."))return;
  BOOK.pages=BOOK.pages.filter(x=>x!==p);await discard("page",p);
  if(!BOOK.pages.length)BOOK.pages.push(newPageObj("My first page"));BOOK.cur=BOOK.pages[0].id;markDirty();renderAll();
}
function openPage(id){switchPage(id);goPage("book");openNotes()}
async function attachFiles(list){const p=curPage();if(!p)return;await storeFiles(p,list);renderFiles();$("attachIn").value=""}
async function openFile(id){const p=curPage();openStoredFile(p&&p.files.find(x=>x.id===id))}
async function removeFile(id){const p=curPage(),f=p&&p.files.find(x=>x.id===id);if(f)await removeStoredFile(p,"page",f);renderFiles()}

// ----- notes panel helpers, save/print, backup -----
function openNotes(){$("notesPanel").classList.add("open")}
function closeNotes(){$("notesPanel").classList.remove("open")}
function addToNotes(text){
  if(!BOOK_ACTIVE()){openNotes();toast("Log in and open your notebook to save notes.");return}
  const p=curPage(),ta=$("notesText"),oldText=p.text;p.text=(p.text.trim()?p.text.replace(/\s+$/,"")+"\n\n":"")+text;if(typeof hlOnEdit==="function")hlOnEdit(p,oldText);p.updated=Date.now();ta.value=p.text;notesMeta();markDirty();openNotes();ta.scrollTop=ta.scrollHeight;
}
const noteText=(q,subject,mine)=>"["+subject+"] "+q.q+(mine!=null&&mine>=0?"\nYour answer: "+q.o[mine]:"")+"\nAnswer: "+q.o[q.a]+"\nWhy: "+q.e;
function noteCurrent(){const q=(questions[currentSubject]||[])[currentIndex];if(q)addToNotes(noteText(q,currentSubject))}
function noteMock(){
  if(!LAST_MOCK)return;const A=analyzeMock(LAST_MOCK.rec);
  const items=A.rows.filter(r=>!r.ok||r.slow).map(r=>{const q=LAST_MOCK.qs[r.n-1];return noteText(q,q.subject,LAST_MOCK.ans[r.n-1])+"\nTime: "+fmt(r.secs)+(r.slow?" (slow)":"")});
  addToNotes("Mock exam review, "+dt(Date.now())+"\n\n"+items.join("\n\n"));
}
function downloadNotes(){
  if(!BOOK_ACTIVE())return;const p=curPage();
  saveBlob(new Blob(["RemDesk — "+(p.title||"Untitled")+"\n"+subName(p)+" · "+dt(Date.now())+"\n\n"+p.text+(typeof hlAppendix==="function"?hlAppendix(p):"")+(p.files.length?"\n\nAttached files: "+p.files.map(f=>f.name).join(", "):"")+"\n"],{type:"text/plain;charset=utf-8"}),"remdesk-"+(p.title||"page").replace(/[^\w\-]+/g,"-").slice(0,40)+"-"+new Date().toISOString().slice(0,10)+".txt");
}
function printSheet(build){const a=$("printArea");a.textContent="";build(a);window.print()}
function printNotes(){
  if(!BOOK_ACTIVE())return;const p=curPage();
  printSheet(a=>{a.append(mkEl("h1","",p.title||"Untitled"),mkEl("div","pa-meta","RemDesk"+(ME&&ME.name?" · "+ME.name:"")+" · "+subName(p)+" · "+dt(Date.now())),typeof hlBody==="function"?hlBody(p):mkEl("div","pa-body",p.text))});
}
function printBook(){
  if(!BOOK_ACTIVE())return;
  printSheet(a=>{a.append(mkEl("h1","","My Notebook"),mkEl("div","pa-meta","RemDesk"+(ME&&ME.name?" · "+ME.name:"")+" · "+dt(Date.now())));
    BOOK.pages.slice().sort((x,y)=>x.created-y.created).forEach(p=>{const s=mkEl("div","pa-page");s.append(mkEl("h2","",p.title||"Untitled"),mkEl("div","pa-meta",subName(p)+" · updated "+dt(p.updated)),typeof hlBody==="function"?hlBody(p):mkEl("div","pa-body",p.text));
      if(p.files.length)s.append(mkEl("div","pa-meta","Attached files: "+p.files.map(f=>f.name).join(", ")));a.appendChild(s)})});
}
async function exportBook(){
  if(!BOOK_ACTIVE())return;
  const data={app:"RemDesk Notebook",version:2,exported:new Date().toISOString(),subjects:BOOK.subjects,profile:BOOK.profile,pages:BOOK.pages.map(p=>({...p,subject:subName(p),files:p.files.map(f=>({name:f.name,type:f.type,size:f.size}))})),lessons:BOOK.lessons.map(l=>({...l,subject:subName(l),files:l.files.map(f=>({name:f.name,type:f.type,size:f.size}))})),events:BOOK.events,mocks:BOOK.mocks,stats:BOOK.stats};
  const out=await sfExportWrap(data);
  saveBlob(new Blob([JSON.stringify(out,null,2)],{type:"application/json"}),"remdesk-notebook-"+new Date().toISOString().slice(0,10)+".json");
  META.lastBackup=Date.now();writeMeta();updateBell();
  toast(VT.key?"Encrypted backup saved. You need your passphrase to restore it. Attached files are not included.":"Backup saved. It contains your pages and subjects, not the attached files.");
}
async function importBook(file){
  if(!file||!BOOK_ACTIVE())return;
  try{
    let d=JSON.parse(await file.text());if(d&&d.rdenc)d=await sfOpenEnv(d,"This backup is encrypted. Type the passphrase it was made with.");if(!/^(RemDesk Notebook|PassPath Study Book)$/.test(d.app)||!Array.isArray(d.pages))throw new Error("bad");
    let n=0;
    d.pages.slice(0,500).forEach(p=>{
      let sid="";const nm=String(p.subject||"").trim().slice(0,40);
      if(nm&&nm!=="General"&&nm!=="No subject"){let m=BOOK.subjects.find(x=>x.name.toLowerCase()===nm.toLowerCase());if(!m){m={id:uid(),name:nm,color:SUB_COLORS[BOOK.subjects.length%SUB_COLORS.length]};BOOK.subjects.push(m)}sid=m.id}
      BOOK.pages.push({id:uid(),title:String(p.title||"").slice(0,200),subjectId:sid,text:String(p.text||"").slice(0,200000),hl:typeof hlNorm==="function"?hlNorm(p.hl,Math.min(String(p.text||"").length,200000)):[],files:[],pinned:!!p.pinned,fav:!!p.fav,opened:0,created:p.created||Date.now(),updated:Date.now()});n++;
    });
    const subId=nm=>{nm=String(nm||"").trim().slice(0,40);if(!nm||nm==="General"||nm==="No subject")return "";let m=BOOK.subjects.find(x=>x.name.toLowerCase()===nm.toLowerCase());if(!m){m={id:uid(),name:nm,color:SUB_COLORS[BOOK.subjects.length%SUB_COLORS.length]};BOOK.subjects.push(m)}return m.id};
    (Array.isArray(d.lessons)?d.lessons:[]).slice(0,300).forEach(l=>{if(l&&l.title)BOOK.lessons.push({id:uid(),title:String(l.title).slice(0,150),subjectId:subId(l.subject),description:String(l.description||"").slice(0,2000),files:[],noteIds:[],pinned:!!l.pinned,fav:!!l.fav,opened:0,created:l.created||Date.now(),updated:Date.now()})});
    (Array.isArray(d.events)?d.events:[]).slice(0,1000).forEach(e=>{if(e&&/^\d{4}-\d{2}-\d{2}$/.test(e.date||"")&&e.title)BOOK.events.push({...e,id:uid(),subjectId:""})});
    normP2(BOOK);if(typeof normGrades==="function")normGrades(BOOK);
    (Array.isArray(d.mocks)?d.mocks:[]).forEach(r=>{if(r&&r.id&&!BOOK.mocks.some(x=>x.id===r.id)&&typeof r.score==="number")BOOK.mocks.push(r)});
    BOOK.mocks=BOOK.mocks.slice(-50);markDirty();renderAll();toast("Imported "+n+" page(s). Attached files are not part of a backup.");
  }catch(e){toast(e.code==="locked"?e.message:"That file is not a RemDesk notebook backup.")}
  $("importIn").value="";
}


function loadProfile(){
  const g=i=>document.getElementById(i),pr=(BOOK&&BOOK.profile)||{};
  g("profileName").value=pr.name||(ME&&ME.name)||"";g("profileSchool").value=pr.school||"";g("profileCourse").value=pr.course||"";g("profileBio").value=pr.bio||"";
  g("themeSel").value=localStorage.getItem("remdesk:theme")||"";g("profileShowSchool").checked=!!pr.showPublic;g("profileYear").value=pr.year||"";
}

buildExamGrid();
loadProfile();
updateStats();


// ---- Backend API, lessons, admin ----
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const $=id=>document.getElementById(id);
const API=(window.PASSPATH_API||"").replace(/\/$/,"");
let TOKEN="",LESSONS=[],draftQs=[],IS_ADMIN=false;
async function api(path,opt={}){
  if(typeof cloudFresh==="function")await cloudFresh();   // renews a cloud session shortly before it expires
  let r;
  try{r=await fetch(API+path,{...opt,headers:{"Content-Type":"application/json",...(TOKEN?{Authorization:"Bearer "+TOKEN}:{})}})}
  catch(x){   // the browser could not reach the server at all (offline, server not running, or not allowed to talk to this page)
    const e=new Error(location.protocol.startsWith("http")?"Can't reach RemDesk right now. Check your internet connection and try again.":"Can't reach the RemDesk server at "+API+". Start it with: node backend/server.js (when opening this file directly, start it with ALLOWED_ORIGINS=null), then try again.");
    e.status=0;e.code="network";throw e}
  let d={};try{d=await r.json()}catch(e){}
  if(!r.ok){const e=new Error(d.error||"Request failed ("+r.status+")");e.status=r.status;e.code=d.code;throw e}
  return d;
}
function paras(el,text){String(text||"").split(/\n\s*\n/).forEach(t=>{if(!t.trim())return;const p=document.createElement("p");p.style.lineHeight="1.6";p.textContent=t.trim();el.appendChild(p)})}
function renderLessons(){
  const g=$("lessonList");g.textContent="";
  if(!LESSONS.length){g.innerHTML='<div class="card"><p>No lessons published yet. Check back soon.</p></div>'}
  LESSONS.forEach(l=>{
    const c=document.createElement("div");c.className="card";
    const t=document.createElement("span");t.className="tag";t.textContent=l.subject;
    const h=document.createElement("h3");h.style.marginTop="10px";h.textContent=l.title;
    const p=document.createElement("p");p.textContent=l.summary||"";
    const b=document.createElement("button");b.className="btn small";b.textContent="Read lesson";b.onclick=()=>openLesson(l.id);
    c.append(t,h,p,b);g.appendChild(c);
  });
  const a=$("aList");a.textContent=LESSONS.length?"":"None yet.";
  LESSONS.forEach(l=>{
    const r=document.createElement("div");r.style.cssText="display:flex;justify-content:space-between;gap:10px;margin:8px 0";
    const n=document.createElement("span");n.textContent=l.title+" ("+l.subject+")";
    const d=document.createElement("button");d.className="btn small secondary";d.textContent="Delete";
    d.onclick=async()=>{if(confirm("Delete this lesson?")){try{await api("/api/admin/lessons/"+l.id,{method:"DELETE"});await loadLessons()}catch(e){alert(e.message)}}};
    r.append(n,d);a.appendChild(r);
  });
}
function openLesson(id){
  const l=LESSONS.find(x=>x.id===id);if(!l)return;
  const v=$("lessonView");v.textContent="";
  const c=document.createElement("div");c.className="card";c.style.marginTop="18px";
  const h=document.createElement("h2");h.style.marginTop="0";h.textContent=l.title;
  c.appendChild(h);paras(c,l.body);
  const b=document.createElement("button");b.className="btn small";b.textContent="Practice "+l.subject;b.onclick=()=>startPractice(l.subject);
  c.appendChild(b);v.appendChild(c);c.scrollIntoView({behavior:"smooth"});
}
function mergeLessonQs(){
  LESSONS.forEach(l=>(l.questions||[]).forEach(q=>{
    const pool=questions[l.subject];if(pool&&!pool.some(x=>x.q===q.q))pool.push(q);
  }));
}
async function loadLessons(){
  try{LESSONS=(await api("/api/lessons")).lessons;mergeLessonQs();renderLessons()}
  catch(e){$("lessonList").innerHTML='<div class="card"><p>Lessons could not be loaded. Check your connection and try again.</p></div>'}
}
function setAdminUI(){$("adminLogin").style.display=IS_ADMIN?"none":"block";$("adminTools").style.display=IS_ADMIN?"block":"none";if(IS_ADMIN&&typeof admStats==="function"&&Date.now()-ADM_STATS_AT>30000)admStats();
  const n=$("navAdmin");if(n)n.hidden=!IS_ADMIN;   // the Admin button exists only for a signed-in admin; the server still enforces every admin action
  if(!IS_ADMIN&&document.body.dataset.page==="admin"&&(ME||location.hash!=="#admin"))showPage("dashboard")}
async function adminLogin(){
  const m=$("loginMsg");m.textContent="Signing in…";
  try{
    const r=await api("/api/auth/login",{method:"POST",body:JSON.stringify({email:$("loginEmail").value.trim(),password:$("loginPass").value})});
    if(r.user.role!=="admin"){m.textContent="This account does not have admin access.";return}
    if(!(await endSession())){m.textContent="";return}   // closes the previous account's book first
    TOKEN=r.token;localStorage.setItem("passpathToken",TOKEN);IS_ADMIN=true;$("loginPass").value="";m.textContent="";setAdminUI();loadProfile();
    await startSession(r.user);
  }catch(e){m.textContent=e.message}
}
const adminLogout=()=>logout();
window.addEventListener("hashchange",()=>{if(location.hash==="#admin"&&!ME&&!IS_ADMIN){showM("authM",false);showPage("admin")}});
async function checkSession(){
  if(TOKEN){
    try{const d=await api("/api/me"),u=d.user;if(CLOUD.recovering){showM("resetM",true);return}if(d.needsConsent&&!(await needConsent(u)))return;sfRememberUser(u);IS_ADMIN=u.role==="admin";setAdminUI();loadProfile();await startSession(u);return}
    catch(e){if(e.status===401||e.code==="email_not_verified"){if(e.code==="email_not_verified")CLOUD.notice=e.message;if(CLOUD.on)cloudClear();else{TOKEN="";localStorage.removeItem("passpathToken")}}else if(e.code==="network"&&!ME){const ou=sfOfflineUser();if(ou){IS_ADMIN=false;setAdminUI();loadProfile();await startSession(ou);sfBanner();return}}}   // offline or server error: keep the token; a remembered account can still open its notebook offline
  }
  setAdminUI();
  if(location.hash==="#admin"&&!ME){showPage("admin");return}   // direct admin link: show the admin sign-in, not the student screen
  if(!new URLSearchParams(location.search).has("shared"))openAuth("in");
  if(CLOUD.notice){$("authMsg").textContent=CLOUD.notice;CLOUD.notice=""}
}
async function genLesson(){
  const topic=$("aTopic").value.trim();if(!topic){$("aMsg").textContent="Enter a topic first.";return}
  $("aGen").disabled=true;$("aMsg").textContent="Generating…";
  try{
    const {lesson:r}=await api("/api/admin/generate",{method:"POST",body:JSON.stringify({topic,subject:$("aSubject").value,exam:$("aExam").value,notes:$("aNotes").value})});
    $("dTitle").value=r.title;$("dSummary").value=r.summary;$("dBody").value=r.body;draftQs=r.questions||[];
    $("dQs").textContent=draftQs.length+" practice question(s) will be added with this lesson.";
    $("aDraft").style.display="block";$("aMsg").textContent="Draft ready. Review and edit below.";
  }catch(e){$("aMsg").textContent=e.message}
  $("aGen").disabled=false;
}
async function publishLesson(){
  const title=$("dTitle").value.trim(),body=$("dBody").value.trim();
  if(!title||!body){alert("Title and body are required.");return}
  try{
    await api("/api/admin/lessons",{method:"POST",body:JSON.stringify({title,summary:$("dSummary").value.trim(),body,subject:$("aSubject").value,exam:$("aExam").value,questions:draftQs})});
    $("aDraft").style.display="none";$("aMsg").textContent="Published. Students can now see it in the Learning Center.";$("aTopic").value="";$("aNotes").value="";
    await loadLessons();
  }catch(e){$("aMsg").textContent=e.message}
}
// ---- Business details and legal pages ----
let BIZ={},markData;
function addText(el,text){String(text).split(/(\[[^\]]+\])/).forEach(s=>{if(!s)return;if(/^\[[^\]]+\]$/.test(s)){const m=document.createElement("mark");m.textContent=s;el.appendChild(m)}else el.appendChild(document.createTextNode(s))})}
async function loadBusiness(){try{BIZ=(await api("/api/business")).business||{}}catch(e){BIZ={}}renderBusiness()}
function renderBusiness(){
  const f=$("bizFooter");f.textContent="";
  const parts=[BIZ.name,BIZ.dti&&"DTI Reg. No. "+BIZ.dti,BIZ.tin&&"BIR TIN "+BIZ.tin,BIZ.address].filter(Boolean);
  if(parts.length){const p=document.createElement("div");p.style.marginTop="10px";p.textContent=parts.join(" | ");f.appendChild(p)}
  if(BIZ.mark){const i=document.createElement("img");i.src=BIZ.mark;i.alt="DTI mark";i.style.cssText="max-height:56px;max-width:100%;display:block;margin:10px auto 0";f.appendChild(i)}
  renderLegal();fillBusinessForm();
}
function renderLegal(){
  const docs=legalDocs(BIZ);
  ["privacy","terms","disclaimer"].forEach(k=>{
    const box=$(k+"Body");if(!box)return;box.textContent="";
    legalFill(box,k,docs);
  });
}
// builds one legal document (with the draft notice while the business details are not marked as reviewed)
function legalFill(box,k,docs){
  if(!BIZ.reviewed){const n=document.createElement("div");n.className="card legal";n.style.cssText="border-left:4px solid #f0a020;margin-bottom:18px";const p=document.createElement("p");p.style.margin="0";addText(p,docs.banner);n.appendChild(p);box.appendChild(n)}
  const c=document.createElement("div");c.className="card legal";
  docs[k].forEach(s=>{
    const h=document.createElement("h3");h.style.margin="20px 0 6px";h.textContent=s.h;c.appendChild(h);
    let ul=null;
    s.p.forEach(t=>{
      if(t.startsWith("- ")){if(!ul){ul=document.createElement("ul");c.appendChild(ul)}const li=document.createElement("li");addText(li,t.slice(2));ul.appendChild(li)}
      else{ul=null;const p=document.createElement("p");addText(p,t);c.appendChild(p)}
    });
  });
  box.appendChild(c);
}
function showMarkPreview(src){const b=$("bMarkBox");if(!b)return;b.textContent="";if(src){const i=document.createElement("img");i.src=src;i.alt="DTI mark preview";i.style.cssText="max-height:72px;max-width:100%";b.appendChild(i)}else b.textContent="No image uploaded."}
function fillBusinessForm(){
  if(!$("bName"))return;
  $("bName").value=BIZ.name||"";$("bOwner").value=BIZ.owner||"";$("bAddr").value=BIZ.address||"";$("bEmail").value=BIZ.email||"";
  $("bDti").value=BIZ.dti||"";$("bTin").value=BIZ.tin||"";$("bReviewed").checked=!!BIZ.reviewed;$("bMark").value="";
  markData=undefined;showMarkPreview(BIZ.mark);
}
function readMark(file){return new Promise((ok,no)=>{
  if(!/^image\/(png|jpeg|webp)$/.test(file.type))return no(new Error("Use a PNG, JPG or WebP image."));
  if(file.size>5e6)return no(new Error("Image is too large (max 5 MB)."));
  const fr=new FileReader();
  fr.onload=()=>{const im=new Image();
    im.onload=()=>{const s=Math.min(1,400/Math.max(im.width,im.height)),c=document.createElement("canvas");c.width=Math.max(1,Math.round(im.width*s));c.height=Math.max(1,Math.round(im.height*s));
      c.getContext("2d").drawImage(im,0,0,c.width,c.height);const d=c.toDataURL("image/png");
      d.length>450000?no(new Error("This image is too detailed. Try a smaller or simpler version.")):ok(d)};
    im.onerror=()=>no(new Error("Could not read that image."));im.src=fr.result};
  fr.onerror=()=>no(new Error("Could not read that file."));fr.readAsDataURL(file);
})}
async function markFile(input){const f=input.files[0];if(!f)return;try{markData=await readMark(f);showMarkPreview(markData);$("bMsg").textContent="Image ready. Click Save to upload it."}catch(e){$("bMsg").textContent=e.message;input.value=""}}
function clearMark(){markData="";$("bMark").value="";showMarkPreview("");$("bMsg").textContent="The image will be removed when you save."}
async function saveBusiness(){
  const m=$("bMsg");m.textContent="Saving…";
  const body={name:$("bName").value,owner:$("bOwner").value,address:$("bAddr").value,email:$("bEmail").value,dti:$("bDti").value,tin:$("bTin").value,reviewed:$("bReviewed").checked};
  if(markData!==undefined)body.mark=markData;
  try{BIZ=(await api("/api/admin/business",{method:"PUT",body:JSON.stringify(body)})).business;renderBusiness();$("bMsg").textContent="Saved."}catch(e){m.textContent=e.message}
}
// ---- Optional sharing: the only notebook content that is ever stored on our server ----
function shareNote(){
  if(!ME){openAuth("in");toast("Log in to share a page.");return}
  if(!BOOK_ACTIVE())return;
  if(!curPage().text.trim()){toast("Write something on this page first.");return}
  $("shDone").hidden=true;$("shForm").hidden=false;$("shMsg").textContent="";$("shName").value=$("shName").value||"A RemDesk student";showM("shareM",true);
}
async function confirmShare(){
  const p=curPage(),m=$("shMsg");m.textContent="Creating link…";
  try{
    const d=await api("/api/shared-notes",{method:"POST",body:JSON.stringify({title:p.title||"Untitled",content:p.text,displayName:$("shName").value.trim()})});
    const url=location.origin+d.share.url;$("shLink").value=url;$("shForm").hidden=true;$("shDone").hidden=false;m.textContent="";
    try{await navigator.clipboard.writeText(url);$("shCopied").textContent="Link copied."}catch(e){$("shCopied").textContent="Copy the link above."}
  }catch(e){m.textContent=e.message}
}
async function manageShares(){
  if(!ME){openAuth("in");return}
  const box=$("mgList"),msg=$("mgMsg");box.textContent="";msg.textContent="Loading…";showM("manageM",true);
  try{
    const d=await api("/api/shared-notes");msg.textContent=d.shares.length?"":"You are not sharing any pages.";
    d.shares.forEach(x=>{
      const r=mkEl("div","file"),n=mkEl("span","fname",x.title),t=mkEl("span","fsize","until "+dt(x.expiresAt));
      const c=mkEl("button","btn small secondary","Copy link"),s=mkEl("button","btn small secondary","Stop sharing");
      c.onclick=async()=>{try{await navigator.clipboard.writeText(location.origin+"/?shared="+x.id);toast("Link copied.")}catch(e){toast(location.origin+"/?shared="+x.id)}};
      s.onclick=async()=>{if(!confirm("Stop sharing “"+x.title+"”? The link stops working and RemDesk deletes its copy of the text."))return;try{await api("/api/shared-notes/"+encodeURIComponent(x.id),{method:"DELETE"});manageShares()}catch(e){toast(e.message)}};
      r.append(n,t,c,s);box.appendChild(r);
    });
  }catch(e){msg.textContent=e.message}
}
let SHARED_ID="";
async function openShared(id){
  try{
    const d=await api("/api/shared-note/"+encodeURIComponent(id));SHARED_ID=id;
    $("sharedTitle").textContent=d.note.title;$("sharedOwner").textContent="Shared by "+d.note.displayName+" · view only";$("sharedContent").textContent=d.note.content;$("repMsg").textContent="";showM("sharedNoteView",true);
  }catch(e){toast(e.message)}
}
async function reportShared(){
  try{await api("/api/shared-note/"+encodeURIComponent(SHARED_ID)+"/report",{method:"POST",body:JSON.stringify({reason:$("repReason").value})});$("repMsg").textContent="Thank you. An administrator will review it."}
  catch(e){$("repMsg").textContent=e.message}
}
// admin: review reported shared pages and take them down
async function loadReports(){
  const box=$("repList"),msg=$("repAdminMsg");box.textContent="";msg.textContent="Loading…";
  try{
    const d=await api("/api/admin/reports");msg.textContent=d.reports.length?"":"No reports.";
    d.reports.forEach(r=>{
      const c=mkEl("div","card");c.append(mkEl("span","tag",r.reason),mkEl("h3","",r.title||"(already removed)"),mkEl("p","muted",(r.excerpt||"")+(r.count>1?"  · reported "+r.count+" times":"")));
      const b=mkEl("button","btn small secondary","Remove this shared page");b.disabled=!r.title;b.onclick=async()=>{if(!confirm("Delete this shared page permanently?"))return;try{await api("/api/admin/shared-notes/"+encodeURIComponent(r.noteId),{method:"DELETE"});loadReports()}catch(e){msg.textContent=e.message}};
      c.appendChild(b);box.appendChild(c);
    });
  }catch(e){msg.textContent=e.message}
}


// ===== RemDesk: subjects, dashboard, search, favorites, notifications, profile, theme =====
const subOf=p=>(BOOK&&BOOK.subjects.find(x=>x.id===p.subjectId))||null;
const subName=p=>{const x=subOf(p);return x?x.name:"No subject"};
const subColor=p=>{const x=subOf(p);return x?x.color:"var(--muted)"};
const pgs=n=>n+" page"+(n===1?"":"s");
function subTag(p){const t=mkEl("span","subtag"),d=mkEl("span","dot");d.style.background=subColor(p);t.append(d,mkEl("span","",subName(p)));return t}
const goPage=id=>showPage(id,document.querySelector('.nav-btn[data-page="'+id+'"]'));
const ago=t=>{if(!t)return "";const m=Math.round((Date.now()-t)/60000);if(m<1)return "just now";if(m<60)return m+" min ago";const h=Math.round(m/60);if(h<24)return h+" h ago";const d=Math.round(h/24);return d<8?d+" d ago":dt(t)};

// --- subject dropdowns (page editor + notebook filter) ---
function fillSubjectSelects(){
  if(!BOOK)return;
  const ps=$("pageSubject"),bs=$("bookSubject"),keep=bs.value;
  const add=(sel,v,t)=>{const o=mkEl("option","",t);o.value=v;sel.appendChild(o)};
  ps.textContent="";add(ps,"","— Choose a subject —");BOOK.subjects.forEach(x=>add(ps,x.id,x.name));add(ps,"__new","＋ New subject…");
  bs.textContent="";add(bs,"","All subjects");BOOK.subjects.forEach(x=>add(bs,x.id,x.name));add(bs,"__none","No subject");
  bs.value=[...bs.options].some(o=>o.value===keep)?keep:"";
  const p=curPage();if(p)ps.value=p.subjectId;
  fillP2Selects();
}

// --- create / rename / recolor subjects (works from the editor without leaving the page) ---
let SUBEDIT=null;
function openSubjectEditor(id,then){
  if(BOOKSTATE!=="ready"){toast("Open your notebook first.");return}
  const x=id&&BOOK.subjects.find(y=>y.id===id);
  SUBEDIT={id:x?x.id:null,then:then||null,color:x?x.color:SUB_COLORS[BOOK.subjects.length%SUB_COLORS.length]};
  $("subjTitle").textContent=x?"Edit subject":"New subject";$("subjName").value=x?x.name:"";$("subjMsg").textContent="";
  drawSwatches();showM("subjM",true);setTimeout(()=>$("subjName").focus(),50);
}
function drawSwatches(){
  const box=$("subjColors");box.textContent="";
  SUB_COLORS.forEach(c=>{const b=mkEl("button","sw");b.type="button";b.style.background=c;b.setAttribute("role","radio");b.setAttribute("aria-checked",String(c.toLowerCase()===SUBEDIT.color.toLowerCase()));b.setAttribute("aria-label","Color "+c);b.onclick=()=>{SUBEDIT.color=c;drawSwatches()};box.appendChild(b)});
  const pick=document.createElement("input");pick.type="color";pick.value=SUBEDIT.color;pick.setAttribute("aria-label","Custom color");pick.style.cssText="width:40px;height:30px;padding:0;margin:0";pick.oninput=()=>{SUBEDIT.color=pick.value};box.appendChild(pick);
}
function saveSubject(){
  if(!SUBEDIT)return;
  const name=$("subjName").value.trim().replace(/\s+/g," "),m=$("subjMsg");
  if(!name){m.textContent="Give the subject a name.";return}
  const dup=BOOK.subjects.find(x=>x.name.toLowerCase()===name.toLowerCase()&&x.id!==SUBEDIT.id);
  if(dup){m.textContent="You already have a subject called “"+dup.name+"”.";return}
  const color=/^#[0-9a-f]{6}$/i.test(SUBEDIT.color)?SUBEDIT.color:SUB_COLORS[0];
  let id=SUBEDIT.id;
  if(id){const x=BOOK.subjects.find(y=>y.id===id);x.name=name;x.color=color}else{id=uid();BOOK.subjects.push({id,name,color})}
  const then=SUBEDIT.then;SUBEDIT=null;markDirty();showM("subjM",false);
  if(then)then(id);else renderAll();
}
function delSubject(id){
  const x=BOOK.subjects.find(y=>y.id===id);if(!x)return;
  const n=BOOK.pages.filter(p=>p.subjectId===id).length;
  if(!confirm("Delete the subject “"+x.name+"”?"+(n?" Its "+n+" page(s) are kept and will show as “No subject”.":"")))return;
  BOOK.pages.forEach(p=>{if(p.subjectId===id)p.subjectId=""});BOOK.lessons.forEach(l=>{if(l.subjectId===id)l.subjectId=""});BOOK.events.forEach(e=>{if(e.subjectId===id)e.subjectId=""});
  BOOK.subjects=BOOK.subjects.filter(y=>y!==x);markDirty();renderAll();
}
function openSubject(id){$("bookSubject").value=id;goPage("book");renderLibrary()}
function renderSubjects(){
  const g=$("subjectGrid");if(!g)return;g.textContent="";
  if(BOOKSTATE!=="ready"){const c=mkEl("div","card");c.appendChild(lockContent());g.appendChild(c);return}
  if(!BOOK.subjects.length){const c=mkEl("div","card");c.append(mkEl("h3","","No subjects yet"),mkEl("p","","Create a subject such as Mathematics or Programming, then file your notes under it."));const b=mkEl("button","btn small","＋ New subject");b.dataset.act="newSubject";c.appendChild(b);g.appendChild(c);return}
  BOOK.subjects.slice().sort((a,b)=>a.name.localeCompare(b.name)).forEach(x=>{
    const ps=BOOK.pages.filter(p=>p.subjectId===x.id),ls=BOOK.lessons.filter(l=>l.subjectId===x.id),fl=ps.reduce((a,p)=>a+p.files.length,0)+ls.reduce((a,l)=>a+l.files.length,0);
    const c=mkEl("div","card sub-card");c.style.setProperty("--ac",x.color);
    c.append(mkEl("h3","",x.name),mkEl("p","",ps.length+" page"+(ps.length===1?"":"s")+" · "+ls.length+" lesson"+(ls.length===1?"":"s")+" · "+fl+" file"+(fl===1?"":"s")));
    const row=mkEl("div","notes-actions"),mk=(t,act,sec)=>{const b=mkEl("button","btn small"+(sec?" secondary":""),t);b.dataset.act=act;b.dataset.id=x.id;row.appendChild(b)};
    mk("Notes","openSubject");mk("Lessons","subjLessons",1);mk("Export","subjExport",1);mk("Edit","editSubject",1);mk("Delete","delSubject",1);c.appendChild(row);g.appendChild(c);
  });
}

// --- favorites / pin ---
function togglePin(){const p=curPage();if(!p)return;p.pinned=!p.pinned;p.updated=Date.now();markDirty();renderAll()}
function toggleFav(id){const p=id?BOOK.pages.find(x=>x.id===id):curPage();if(!p)return;p.fav=!p.fav;markDirty();renderAll()}

// --- dashboard ---
const greeting=()=>{const h=new Date().getHours();return h<12?"Good morning":h<18?"Good afternoon":"Good evening"};
function miniBtn(title,detail,act,id,color){
  const b=mkEl("button","mini"),d=mkEl("span","dot");if(color)d.style.background=color;
  b.append(d,mkEl("span","t",title),mkEl("span","d",detail||""));b.dataset.act=act;b.dataset.id=id;return b;
}
// icons (inline SVG, stroke style) ----------------------------------------------------------
const ICONS={gear:'<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',palette:'<path d="M12 3a9 9 0 1 0 0 18c1.1 0 1.7-.9 1.4-1.8-.3-1 .2-2.2 1.4-2.2H17a4 4 0 0 0 4-4c0-5-4-10-9-10z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10" cy="7" r="1"/><circle cx="15" cy="7.5" r="1"/>',card:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18"/><path d="M7 15h3"/>',access:'<circle cx="12" cy="4.5" r="1.6"/><path d="M5 8.5l7 1.5 7-1.5"/><path d="M12 10v5"/><path d="M9 21l3-6 3 6"/>',info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><path d="M12 8h.01"/>',help:'<circle cx="12" cy="12" r="9"/><path d="M9.4 9.2a2.7 2.7 0 1 1 3.8 2.5c-.8.4-1.2 1-1.2 1.8"/><path d="M12 17h.01"/>',chart:'<path d="M4 20V10"/><path d="M10 20V4"/><path d="M16 20v-7"/><path d="M22 20H2"/>',home:'<path d="M3 11l9-8 9 8"/><path d="M5 10v10h5v-6h4v6h5V10"/>',grid:'<rect x="3" y="3" width="8" height="8" rx="2"/><rect x="13" y="3" width="8" height="8" rx="2"/><rect x="3" y="13" width="8" height="8" rx="2"/><rect x="13" y="13" width="8" height="8" rx="2"/>',
 book:'<path d="M6 3h12a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H6z"/><path d="M6 3v18"/><path d="M10 8h5"/>',star:'<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
 user:'<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',sliders:'<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
 shield:'<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>',logout:'<path d="M9 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h4"/><path d="M16 8l4 4-4 4M20 12H9"/>',
 login:'<path d="M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4"/><path d="M10 8l4 4-4 4M14 12H4"/>',bell:'<path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 21h4"/>',
 search:'<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',plus:'<path d="M12 5v14M5 12h14"/>',pin:'<path d="M9 3h6l-1 6 3 3v2H7v-2l3-3z"/><path d="M12 14v7"/>',
 print:'<path d="M7 9V3h10v6"/><rect x="4" y="9" width="16" height="8" rx="2"/><path d="M7 14h10v7H7z"/>',download:'<path d="M12 4v11"/><path d="M7 11l5 5 5-5"/><path d="M5 20h14"/>',
 upload:'<path d="M12 16V5"/><path d="M7 9l5-5 5 5"/><path d="M5 20h14"/>',share:'<path d="M8 12l8-5M8 12l8 5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="18" cy="18" r="2.5"/>',
 clip:'<path d="M20 11l-8.5 8.5a5 5 0 0 1-7-7L13 4a3.5 3.5 0 0 1 5 5l-8.5 8.5a2 2 0 0 1-3-3L14 7"/>',save:'<path d="M5 4h11l3 3v13H5z"/><path d="M8 4v5h7V4"/><rect x="8" y="14" width="8" height="6"/>',
 trash:'<path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="M6 7l1 13h10l1-13"/>',cloud:'<path d="M7 18a4.5 4.5 0 0 1-.5-9A6 6 0 0 1 18 9.5 4 4 0 0 1 17.5 18z"/>',laptop:'<rect x="5" y="5" width="14" height="10" rx="2"/><path d="M3 19h18"/>',
 spark:'<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/>',
 mail:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',lock:'<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
 eye:'<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',eyeoff:'<path d="M3 3l18 18"/><path d="M10.6 6.1A9.7 9.7 0 0 1 12 6c6 0 10 6 10 6a17 17 0 0 1-3.2 3.8M6.3 7.6A17 17 0 0 0 2 12s4 7 10 7c1.6 0 3-.4 4.3-1"/><path d="M9.9 10a3 3 0 0 0 4.1 4.1"/>'};
const icoSvg=n=>'<svg viewBox="0 0 24 24" aria-hidden="true">'+(ICONS[n]||ICONS2[n]||"")+'</svg>';
function ico(n){const e=document.createElement("span");e.className="ico";e.innerHTML=icoSvg(n);return e}
function paintIcons(root){(root||document).querySelectorAll(".ico[data-ico]").forEach(e=>{if(!e.firstChild)e.innerHTML=icoSvg(e.dataset.ico)})}
paintIcons();

// --- live date/time in the welcome row ---
function tickClock(){const d=new Date(),a=$("dateTxt"),b=$("timeTxt");if(!a)return;a.textContent=d.toLocaleDateString("en-PH",{weekday:"short",month:"long",day:"numeric",year:"numeric"});b.textContent=d.toLocaleTimeString("en-PH",{hour:"numeric",minute:"2-digit"})}
setInterval(tickClock,20000);
let rzT;window.addEventListener("resize",()=>{clearTimeout(rzT);rzT=setTimeout(()=>{if(document.body.dataset.page==="dashboard"&&BOOKSTATE==="ready")renderChart()},200)});

// --- dashboard: subject tabs, note cards, activity chart, profile ring ---
let DASH_SUB="",CH_MODE="month";
function renderTabs(){
  const t=$("dashTabs");t.textContent="";
  const items=[["","All"],...BOOK.subjects.map(x=>[x.id,x.name])];
  if(BOOK.subjects.length&&BOOK.pages.some(p=>!p.subjectId))items.push(["__none","No subject"]);
  if(!items.some(i=>i[0]===DASH_SUB))DASH_SUB="";
  items.forEach(([id,name])=>{const b=mkEl("button","tab",name);b.type="button";b.setAttribute("role","tab");b.setAttribute("aria-selected",String(id===DASH_SUB));b.dataset.act="dashSub";b.dataset.id=id;t.appendChild(b)});
}
function renderCards(){
  const box=$("dashCards");box.textContent="";
  const list=BOOK.pages.filter(p=>!DASH_SUB||(DASH_SUB==="__none"?!p.subjectId:p.subjectId===DASH_SUB)).sort((a,b)=>(b.pinned-a.pinned)||((b.opened||b.updated)-(a.opened||a.updated))).slice(0,3);
  const lastId=(BOOK.pages.slice().sort((a,b)=>(b.opened||0)-(a.opened||0))[0]||{}).id;
  list.forEach(p=>{
    const c=mkEl("div","ncard"),top=mkEl("div","n-top"),ic=mkEl("div","n-ico",subOf(p)?subOf(p).name.charAt(0).toUpperCase():"–");ic.style.background=subOf(p)?subOf(p).color:"var(--muted)";
    const tx=mkEl("div");tx.append(mkEl("h4","",p.title||"Untitled"),mkEl("small","",subName(p)+" · "+ago(p.updated)));top.append(ic,tx);
    const foot=mkEl("div","n-foot"),chips=mkEl("div");
    if(p.pinned)chips.appendChild(mkEl("span","chip","Pinned"));if(!p.pinned&&p.fav)chips.appendChild(mkEl("span","chip","Favorite"));if(!p.pinned&&!p.fav&&p.files.length)chips.appendChild(mkEl("span","chip",p.files.length+" file"+(p.files.length===1?"":"s")));
    const b=mkEl("button","btn small"+(p.id===lastId?"":" outline"),p.id===lastId?"Continue":"Open");b.dataset.act="openPage";b.dataset.id=p.id;foot.append(chips,b);
    c.append(top,mkEl("p","",p.text.trim().slice(0,160)||"Empty page"),foot);box.appendChild(c);
  });
  if(list.length<3){const c=mkEl("div","ncard new");c.appendChild(mkEl("p","",list.length?"Add another page":"Nothing here yet"));const b=mkEl("button","btn small secondary");b.append(ico("plus"),document.createTextNode("New page"));b.dataset.act="newPage";c.appendChild(b);box.appendChild(c)}
}
function smoothPath(pts,top,bot){
  let d="M"+pts[0][0].toFixed(1)+","+pts[0][1].toFixed(1);
  for(let i=0;i<pts.length-1;i++){
    const p0=pts[i-1]||pts[i],p1=pts[i],p2=pts[i+1],p3=pts[i+2]||p2,cl=y=>Math.min(Math.max(y,top),bot);
    d+=" C"+(p1[0]+(p2[0]-p0[0])/6).toFixed(1)+","+cl(p1[1]+(p2[1]-p0[1])/6).toFixed(1)+" "+(p2[0]-(p3[0]-p1[0])/6).toFixed(1)+","+cl(p2[1]-(p3[1]-p1[1])/6).toFixed(1)+" "+p2[0].toFixed(1)+","+p2[1].toFixed(1);
  }
  return d;
}
function renderChart(){
  const box=$("chartBox");if(!box)return;
  const n=6,DAY=864e5,now=new Date(),B=[];
  if(CH_MODE==="week"){const end=Date.now()+1;for(let i=n-1;i>=0;i--){const to=end-i*7*DAY,from=to-7*DAY;B.push({label:new Date(from).toLocaleDateString("en",{month:"short",day:"numeric"}),from,to})}}
  else for(let i=n-1;i>=0;i--){const a=new Date(now.getFullYear(),now.getMonth()-i,1),b=new Date(now.getFullYear(),now.getMonth()-i+1,1);B.push({label:a.toLocaleDateString("en",{month:"short"}),from:a.getTime(),to:b.getTime()})}
  const cnt=k=>B.map(b=>BOOK.pages.filter(p=>p[k]>=b.from&&p[k]<b.to).length),cr=cnt("created"),ed=cnt("updated");
  const mx=Math.max(4,...cr,...ed),step=Math.ceil(mx/4),yMax=step*4,W=Math.max(300,Math.min(640,Math.round(box.clientWidth||640))),H=240,L=34,R=16,T=30,Bm=30,bot=H-Bm;
  const X=i=>L+i*(W-L-R)/(n-1),Y=v=>T+(bot-T)*(1-v/yMax);
  let g="";
  for(let k=0;k<=4;k++){const y=Y(k*step);g+='<line x1="'+L+'" x2="'+(W-R)+'" y1="'+y+'" y2="'+y+'" style="stroke:var(--line)" stroke-width="1" opacity=".9"/><text x="'+(L-8)+'" y="'+(y+4)+'" text-anchor="end">'+(k*step)+'</text>'}
  B.forEach((b,i)=>{g+='<text x="'+X(i)+'" y="'+(H-8)+'" text-anchor="middle">'+b.label+'</text>'});
  const _cs=getComputedStyle(document.documentElement),_cB=_cs.getPropertyValue("--brand").trim()||"#4a63d4",_cO=_cs.getPropertyValue("--orange").trim()||"#ff9a2e";
  const series=[[ed,_cO,"gO"],[cr,_cB,"gP"]];let defs="",paths="",pts="";
  series.forEach(([arr,col,id])=>{
    const P=arr.map((v,i)=>[X(i),Y(v)]),d=smoothPath(P,T,bot);
    defs+='<linearGradient id="'+id+'" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="'+col+'" stop-opacity=".38"/><stop offset="1" stop-color="'+col+'" stop-opacity=".02"/></linearGradient>';
    paths+='<path d="'+d+' L'+X(n-1)+','+bot+' L'+X(0)+','+bot+' Z" fill="url(#'+id+')"/><path d="'+d+'" fill="none" stroke="'+col+'" stroke-width="2.6" stroke-linecap="round"/>';
    P.forEach((q,i)=>{pts+='<circle cx="'+q[0]+'" cy="'+q[1]+'" r="3.6" fill="var(--panel)" stroke="'+col+'" stroke-width="2"><title>'+B[i].label+': '+arr[i]+(id==="gO"?" pages last edited":" pages created")+'</title></circle>'});
  });
  const pk=Math.max(...ed);let pill="";
  if(pk>0){const i=ed.indexOf(pk),x=Math.min(Math.max(X(i),L+36),W-R-36),y=Math.max(Y(pk)-34,2);pill='<rect x="'+(x-38)+'" y="'+y+'" width="76" height="22" rx="11" style="fill:var(--brand)"/><text x="'+x+'" y="'+(y+15)+'" text-anchor="middle" style="fill:#fff;font-weight:700">Peak: '+pk+'</text>'}
  box.innerHTML='<svg class="chart-svg" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Pages created and last edited over the last six '+(CH_MODE==="week"?"weeks":"months")+'"><defs>'+defs+'</defs>'+g+paths+pts+pill+'</svg>';
  $("chartNote").textContent=(pk+Math.max(...cr))?"Counted from when each page was created and when it was last edited.":"Your activity appears here as you create and edit pages.";
}
function renderSide(){
  const el=$("dashSide");el.textContent="";
  const ready=BOOKSTATE==="ready",pr=(ready&&BOOK.profile)||{};
  const name=pr.name||(ME&&ME.name)||"Guest",sub=[pr.school,pr.course].filter(Boolean).join(" · ")||(ME?"Student":"Log in to get started");
  const me=mkEl("div","me"),l=mkEl("div");l.append(mkEl("b","",name),mkEl("span","",sub));me.appendChild(l);el.appendChild(me);
  const total=ready?BOOK.pages.length:0,filed=ready?BOOK.pages.filter(p=>p.subjectId).length:0,pct=total?Math.round(filed/total*100):0;
  const C=2*Math.PI*60,w=mkEl("div","ring-wrap");
  w.append(mkEl("div","ring-title","Notebook organization"),mkEl("div","ring-sub","pages filed under a subject"));
  const rg=mkEl("div");rg.innerHTML='<svg class="ring" viewBox="0 0 150 150" role="img" aria-label="'+pct+' percent of pages are filed under a subject"><circle cx="75" cy="75" r="60" fill="none" style="stroke:var(--line)" stroke-width="11"/><circle cx="75" cy="75" r="60" fill="none" style="stroke:var(--brand)" stroke-width="11" stroke-linecap="round" stroke-dasharray="'+(C*pct/100).toFixed(1)+' '+C.toFixed(1)+'" transform="rotate(-90 75 75)"/><text x="75" y="80" text-anchor="middle" font-size="30" font-weight="800">'+pct+'%</text><text x="75" y="100" text-anchor="middle" font-size="12" style="fill:var(--muted)">'+filed+' of '+total+' pages</text></svg>';
  w.appendChild(rg);el.appendChild(w);
  if(!ready){el.appendChild(mkEl("div","ph","Open your notebook to see your subjects here."));return}
  if(!BOOK.subjects.length){el.appendChild(mkEl("div","ph","No subjects yet. Create one, like Mathematics, to organize your notes."));const b=mkEl("button","btn small");b.append(ico("plus"),document.createTextNode("New subject"));b.dataset.act="newSubject";b.style.marginTop="10px";el.appendChild(b);return}
  BOOK.subjects.map(x=>({x,n:BOOK.pages.filter(p=>p.subjectId===x.id).length})).sort((a,b)=>b.n-a.n||a.x.name.localeCompare(b.x.name)).slice(0,5).forEach(({x,n})=>{
    const b=mkEl("button","crow"+(x.id===DASH_SUB?" on":"")),r=mkEl("div","r1"),d=mkEl("span","dot");d.style.background=x.color;
    r.append(d,mkEl("b","",x.name),mkEl("small","",pgs(n)));const bar=mkEl("div","bar"),f=mkEl("span");f.style.width=(total?Math.round(n/total*100):0)+"%";bar.appendChild(f);b.append(r,bar);b.dataset.act="dashSub";b.dataset.id=x.id;el.appendChild(b);
  });
  const all=mkEl("button","btn small secondary","Manage subjects");all.dataset.act="goSubjects";all.style.cssText="margin-top:14px;width:100%";el.appendChild(all);
  if(typeof anRenderSide==="function")anRenderSide(el);
}
function renderDash(){
  if(!$("dashCards"))return;
  const nm=(BOOK&&BOOK.profile&&BOOK.profile.name)||(ME&&ME.name)||"";
  $("greet").textContent=greeting()+(nm?", "+nm.split(" ")[0]:"")+"!";
  $("dashAvatar").textContent=(nm.trim().charAt(0)||"R").toUpperCase();if(typeof stPaintAvatar==="function")stPaintAvatar();
  tickClock();
  const ready=BOOKSTATE==="ready";
  $("dashTabs").textContent="";$("dashCards").textContent="";$("chartCard").hidden=!ready;
  if(!ready){$("greetSub").textContent="Plan. Remember. Achieve.";const c=mkEl("div","card");c.style.gridColumn="1/-1";c.appendChild(lockContent());$("dashCards").appendChild(c);renderSide();return}
  const wk=BOOK.pages.filter(p=>p.updated>Date.now()-7*864e5).length;
  $("greetSub").textContent=wk?"You updated "+pgs(wk)+" this week. Keep it up!":"A fresh week. Open a page and start writing.";
  renderTabs();renderCards();renderPlan();renderChart();renderSide();renderCommunityCard();
}

// --- global search (your own notebook only; classmates and community come in later phases) ---

// --- notification bell: things that need the student's attention ---
const prefOn=k=>typeof stPref==="function"?!!stPref(k):true;   // device preferences from Settings (default: on)
function notices(){
  const n=[];
  if(!ME)n.push({t:"Log in to open your notebook.",act:"authIn",b:"Log in"});
  else if(BOOKSTATE==="choose")n.push({t:"Choose where your notebook is saved to start writing.",act:"openStorage",b:"Choose storage"});
  else if(BOOKSTATE==="locked")n.push(META&&META.store==="device"?{t:"Unlock your encrypted notebook.",act:"sfUnlock",b:"Unlock"}:{t:"Reconnect Google Drive to open your notebook.",act:"connectDrive",b:"Connect"});
  if(/Unable to save/.test(LASTSAVE))n.push({t:LASTSAVE.replace("⚠ ",""),act:/reconnect/i.test(LASTSAVE)?"reconnect":"",b:/reconnect/i.test(LASTSAVE)?"Reconnect storage":""});
  if(BOOKSTATE==="ready"&&META&&META.store==="device"){
    const lb=META.lastBackup||0;
    if(prefOn("nBackup")&&Date.now()-lb>30*864e5)n.push({t:lb?"It has been over 30 days since your last backup.":"Your notebook is stored only on this device. Make a backup in case browser data is cleared or the device is lost.",act:"exportBook",b:"Back up now"});
  }
  if(ME&&ME.suspension)n.push({t:suspensionText(ME.suspension),act:"",b:""});
  n.push(...(typeof cmNotices==="function"?cmNotices():[]));
  if(prefOn("nCal"))n.push(...reminderNotices());n.push(...sfNotices().filter(x=>prefOn("nStore")||x.act!=="sfOpenPage"));
  if(BOOKSTATE==="ready"&&!BOOK.subjects.length)n.push({t:"Create your first subject to organize your notes.",act:"newSubject",b:"New subject"});
  return n;
}
function suspensionText(sp){return "Your community and sharing access is paused"+(sp.reason?": "+sp.reason:"")+(sp.until?". It ends "+new Date(sp.until).toLocaleDateString("en",{month:"short",day:"numeric",year:"numeric"})+".":". An admin will restore it when it is resolved.")+" Your notebook is not affected."}
function updateBell(){const c=$("bellCount");if(!c)return;const k=notices().length;c.textContent=k;c.hidden=!k}
function openNotices(){
  const draw=()=>{const box=$("noticeList");box.textContent="";const list=notices();
    if(!list.length)box.appendChild(mkEl("p","muted","You’re all caught up."));
    list.forEach(x=>{const r=mkEl("div","notice");r.appendChild(mkEl("span","",x.t));if(x.act){const b=mkEl("button","btn small secondary",x.b);b.dataset.act=x.act;if(x.id)b.dataset.id=x.id;b.onclick=()=>showM("noticeM",false);r.appendChild(b)}box.appendChild(r)});
    box.appendChild(mkEl("p","muted","Replies and comments on your posts, study reminders and account alerts appear here. Messages and subscription alerts will appear as those features are added."))};
  draw();showM("noticeM",true);
  if(typeof cmFetchNotices==="function")cmFetchNotices(true).then(()=>{if($("noticeM").classList.contains("show"))draw();if(typeof cmMarkNoticesSeen==="function")cmMarkNoticesSeen()});
}

// --- profile + theme ---
function saveProfile(){
  const m=$("profileMessage");
  if(BOOKSTATE!=="ready"){m.textContent="Open your notebook first, so your profile has somewhere to be saved.";return}
  const t=(id,n)=>$(id).value.trim().slice(0,n);
  BOOK.profile={...(BOOK.profile||{}),name:t("profileName",80),school:t("profileSchool",120),course:t("profileCourse",120),bio:t("profileBio",300),year:$("profileYear").value,showPublic:$("profileShowSchool").checked};
  markDirty();renderDash();syncPublicProfile();m.textContent="Profile saved to "+where()+".";
}
function setTheme(v){
  if(v)localStorage.setItem("remdesk:theme",v);else localStorage.removeItem("remdesk:theme");
  if(v)document.documentElement.dataset.theme=v;else delete document.documentElement.dataset.theme;
  try{if(typeof renderChart==="function"&&document.getElementById("chartBox"))renderChart()}catch(e){/* chart colours refresh next time the dashboard opens */}
}
setTheme(localStorage.getItem("remdesk:theme")||"");
const RD_ACT={newSubject:()=>openSubjectEditor(null),editSubject:el=>openSubjectEditor(el.dataset.id),delSubject:el=>delSubject(el.dataset.id),openSubject:el=>openSubject(el.dataset.id),saveSubject,
  togglePin,toggleFav:()=>toggleFav(),unfav:el=>toggleFav(el.dataset.id),openNotices,dashSub:el=>{DASH_SUB=el.dataset.id;renderDash()},goSubjects:()=>goPage("subjects"),goGrades:()=>goPage("grades")};

const ACT={...SF_ACT,...RD_ACT,...RD2_ACT,...RD3_ACT,...RD4_ACT,...RD5_ACT,...RD6_ACT,...RD7_ACT,...RD8_ACT,saveBusiness,clearMark,mockPick:el=>mockPick(+el.dataset.i),mockNext,mockBack,noteCurrent,noteMock,saveNotes:downloadNotes,printNotes,openNotes,closeNotes,
  nav:el=>showPage(el.dataset.page,el),go:el=>{closeModals();showPage(el.dataset.page);window.scrollTo(0,0)},practice:el=>startPractice(el.dataset.subject),
  startMock:()=>startMock(),saveProfile:()=>saveProfile(),genLesson,publishLesson,adminLogin,adminLogout,
  discardDraft:()=>{$("aDraft").style.display="none"},restartPractice:()=>startPractice(currentSubject),
  answer:el=>answerQuestion(+el.dataset.i),nextQuestion:()=>{currentIndex++;renderQuestion()},
  explorePremium:()=>{if(typeof promoOn==="function"&&promoOn()){toast("You already have Premium. It is FREE for 1 year.");return}if(ME){toast("Premium is FREE for 1 year from the day you signed up. Log out and in again if you do not see it yet.");return}toast("Sign up to get Premium FREE for 1 year.");openAuth("up")},
  viewCategory:()=>alert("This category is part of the platform framework. Its reviewers will be added as content becomes available."),
  fullTab:()=>chrome.tabs.create({url:chrome.runtime.getURL("index.html")}),
  authIn:()=>openAuth("in"),authUp:()=>openAuth("up"),authSwitch:()=>setAuthMode(authKind==="up"?"in":"up"),togglePass,logout,closeModal:el=>showM(el.dataset.x,false),
  openStorage,pickStore:el=>pickStore(el.dataset.store),connectDrive,reconnect,
  newPage,delPage,attach:()=>$("attachIn").click(),openFile:el=>openFile(el.dataset.id),removeFile:el=>removeFile(el.dataset.id),openPage:el=>openPage(el.dataset.id),
  printBook,exportBook,importBook:()=>$("importIn").click(),
  shareNote,confirmShare,manageShares,reportShared,closeShared:()=>showM("sharedNoteView",false),loadReports
};
document.addEventListener("click",e=>{const el=e.target.closest("[data-act]");if(el&&ACT[el.dataset.act]){if(el.tagName==="A")e.preventDefault();ACT[el.dataset.act](el)}});
document.addEventListener("change",e=>{const c=e.target.dataset.change;if(c==="theme")setTheme(e.target.value);if(c==="chartMode"){CH_MODE=e.target.value;renderChart()}if(c==="practice")startPractice(e.target.value);if(c==="markFile")markFile(e.target);if(c==="pageSel")switchPage(e.target.value);if(c==="attach")attachFiles([...e.target.files]);if(c==="import")importBook(e.target.files[0])});
if(window.chrome&&chrome.runtime&&chrome.runtime.id&&window.innerWidth<700)$("fullTabBtn").style.display="";
const CFG=api("/api/config").catch(()=>({}));   // the server says whether sign-in is local (dev) or Supabase (cloud) BEFORE we decide how to sign in
CFG.then(c=>{if(c.googleClientId)GOOGLE_ID=c.googleClientId;cloudConfigure(c)});
CFG.then(()=>cloudBoot()).then(()=>checkSession());loadLessons();loadBusiness();
renderAll();
["notesText","notesTitle"].forEach(i=>$(i).addEventListener("input",pageInput));$("pageSubject").addEventListener("change",pageInput);
$("bookSearch").addEventListener("input",renderLibrary);$("bookSubject").addEventListener("change",renderLibrary);
$("authForm").addEventListener("submit",authSubmit);
$("dashSearch").addEventListener("input",runSearch);
wireP2();wireP3();wireP5();
$("subjName").addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();saveSubject()}});
const sharedId=new URLSearchParams(location.search).get("shared");if(sharedId)openShared(sharedId);
document.addEventListener("keydown",e=>{if(e.key==="Escape"){closeNotes();closeModals()}});

// ---- Sign-up agreement: the Terms of Use, Privacy Notice, Disclaimer and Community/Messages rules must all be accepted before an account is created ----
function agreeBoxes(){return [...document.querySelectorAll("#consentRow .agr")]}
function updateAuthGo(){const up=typeof authKind!=="undefined"&&authKind==="up";const b=$("authGo");if(b)b.disabled=up&&!$("aConsent").checked;const hint=$("authHint");if(hint&&up)hint.textContent=$("aConsent").checked?"Use at least 8 characters.":"Use at least 8 characters, and read and tick every box below to continue."}
function syncAgree(src){const all=$("aConsent");if(src===all)agreeBoxes().forEach(x=>{x.checked=all.checked});else all.checked=agreeBoxes().every(x=>x.checked);updateAuthGo()}
(function(){const row=$("consentRow");if(row)row.addEventListener("change",e=>{if(e.target.matches("input[type=checkbox]"))syncAgree(e.target)})})();
const LEGAL_TITLES={terms:"Terms of Use",privacy:"Privacy Notice",disclaimer:"Disclaimer"};
function legalPeek(k,anchor){   // opens a document on top of the sign-up window, so nobody has to leave it to read
  const box=$("lgBody");if(!box||!LEGAL_TITLES[k])return;$("lgTitle").textContent=LEGAL_TITLES[k];box.textContent="";legalFill(box,k,legalDocs(BIZ));showM("legalM",true);
  const d=document.querySelector("#legalM .dialog");if(d)d.scrollTop=0;
  if(anchor){const h=[...box.querySelectorAll("h3")].find(x=>x.textContent.startsWith(anchor));if(h)setTimeout(()=>h.scrollIntoView({block:"start"}),30)}
}
ACT.legalPeek=el=>legalPeek(el.dataset.doc,el.dataset.anchor);
