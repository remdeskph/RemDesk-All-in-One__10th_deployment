/* RemDesk Grade Tracker. Courses live in BOOK.grades, inside the student's own storage. */
const GR={cur:"",need:{cat:"",target:""},presets:{"Quizzes, Midterm, Final":[["Quizzes",20],["Midterm exam",30],["Final exam",40],["Participation",10]],"Lecture + Laboratory":[["Lecture quizzes",15],["Lecture exams",35],["Laboratory",30],["Final exam",20]],"Blank (I'll set my own)":[]}};
const grEl=id=>document.getElementById(id);
const grEsc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const grNum=v=>{if(v===null||v===undefined||v==="")return null;const n=parseFloat(v);return Number.isFinite(n)&&n>=0?n:null};
const grClamp=(v,lo,hi,d)=>{const n=parseFloat(v);return Number.isFinite(n)?Math.min(hi,Math.max(lo,n)):d};
const grFmt=n=>n==null?"—":(Math.round(n*100)/100)+"%";
function normGrades(b){
  b.grades=(Array.isArray(b.grades)?b.grades:[]).filter(c=>c&&c.id).slice(0,60).map(c=>({id:String(c.id),name:String(c.name||"Untitled course").slice(0,80),subjectId:(b.subjects||[]).some(s=>s.id===c.subjectId)?c.subjectId:"",passing:grClamp(c.passing,0,100,75),updated:+c.updated||Date.now(),
    cats:(Array.isArray(c.cats)?c.cats:[]).filter(k=>k&&typeof k==="object").slice(0,30).map(k=>({id:String(k.id||uid()),name:String(k.name||"Category").slice(0,60),weight:grClamp(k.weight,0,1000,0),method:k.method==="avg"?"avg":"points",drop:Math.round(grClamp(k.drop,0,20,0)),
      items:(Array.isArray(k.items)?k.items:[]).filter(i=>i&&typeof i==="object").slice(0,200).map(i=>({id:String(i.id||uid()),name:String(i.name||"").slice(0,60),score:grNum(i.score),total:grNum(i.total),date:typeof anValidDay==="function"?anValidDay(i.date):""}))}))}));
  if(typeof normActivity==="function")normActivity(b);if(typeof normStudy==="function")normStudy(b);
}
const grReady=()=>typeof BOOK!=="undefined"&&BOOK&&(typeof BOOKSTATE==="undefined"||BOOKSTATE==="ready");
const grCourse=()=>grReady()?BOOK.grades.find(c=>c.id===GR.cur):null;
function grCat(k){ // average of one category, honouring "drop lowest N" and the points / average-of-percentages method
  const rows=k.items.filter(i=>i.score!=null&&i.total>0).map(i=>({id:i.id,s:i.score,t:i.total,p:i.score/i.total}));
  const dropped=new Set();
  if(k.drop&&rows.length>k.drop)rows.slice().sort((a,b)=>a.p-b.p||b.t-a.t||(a.id<b.id?-1:a.id>b.id?1:0)).slice(0,k.drop).forEach(r=>dropped.add(r.id));   // ties: drop the bigger item first (best for the student), so entry order never changes the grade
  const kept=rows.filter(r=>!dropped.has(r.id));
  if(!kept.length)return {avg:null,dropped};
  const avg=k.method==="avg"?kept.reduce((a,r)=>a+r.p,0)/kept.length*100:kept.reduce((a,r)=>a+r.s,0)/kept.reduce((a,r)=>a+r.t,0)*100;
  return {avg,dropped};
}
function grCalc(c){let sw=0,sum=0;c.cats.forEach(k=>{const a=grCat(k).avg;if(a!=null){sw+=k.weight;sum+=k.weight*a}});return {grade:sw>0?sum/sw:null,gradedW:sw,sum,totalW:c.cats.reduce((a,k)=>a+k.weight,0)}}
function grNeeded(c,catId,target){const x=c.cats.find(k=>k.id===catId);if(!x||!(x.weight>0)||target==null)return null;let w=0,s=0;c.cats.forEach(k=>{if(k.id===catId)return;const a=grCat(k).avg;if(a!=null){w+=k.weight;s+=k.weight*a}});return (target*(w+x.weight)-s)/x.weight}
function grSave(c){c.updated=Date.now();if(typeof markDirty==="function")markDirty()}
function grRenderList(){
  const L=grEl("grList");if(!grReady()){L.innerHTML="";return}
  L.innerHTML=BOOK.grades.length?BOOK.grades.map(c=>{const g=grCalc(c).grade,sub=BOOK.subjects.find(s=>s.id===c.subjectId);return `<button type="button" class="gr-course${c.id===GR.cur?" active":""}" data-id="${grEsc(c.id)}"><span class="gr-cn"><b>${grEsc(c.name)}</b><small>${sub?grEsc(sub.name):"No subject"}</small></span><span class="gr-cp${g==null?"":g>=c.passing?" ok":" low"}">${grFmt(g)}</span></button>`}).join(""):`<p class="gr-empty">No courses yet. Pick a starting layout above and press Add course.</p>`;
}
function grRender(){
  const D=grEl("grDetail");if(!grEl("grApp"))return;
  if(!grReady()){D.innerHTML='<p class="gr-empty">Open your notebook storage to use the Grade Tracker.</p>';grRenderList();return}
  if(!Array.isArray(BOOK.grades))BOOK.grades=[];if(!BOOK.grades.some(x=>x.id===GR.cur))GR.cur=BOOK.grades[0]?.id||"";
  grRenderList();const c=grCourse();
  if(!c){D.innerHTML='<div class="gr-welcome"><div class="gr-big">📈</div><h3>Track every course</h3><p>Add a course, set each category\'s weight the way your professor does, then enter your scores as you get them.</p></div>';return}
  const cat=k=>`<div class="gr-cat" data-c="${grEsc(k.id)}"><div class="gr-cathead"><input data-f="cname" value="${grEsc(k.name)}" maxlength="60" aria-label="Category name"><label>Weight<input data-f="cweight" type="number" min="0" step="any" value="${k.weight}"><span>%</span></label><label>Counts as<select data-f="cmethod"><option value="points"${k.method==="points"?" selected":""}>Total points</option><option value="avg"${k.method==="avg"?" selected":""}>Average of scores</option></select></label><label>Drop lowest<input data-f="cdrop" type="number" min="0" max="20" value="${k.drop}"></label><b class="gr-avg"></b><button type="button" class="gr-x" data-a="delCat" aria-label="Delete category">✕</button></div>
    ${k.items.map(i=>`<div class="gr-item" data-i="${grEsc(i.id)}"><input data-f="iname" value="${grEsc(i.name)}" maxlength="60" placeholder="e.g. Quiz 1" aria-label="Item name"><input data-f="iscore" type="number" min="0" step="any" value="${i.score??""}" placeholder="Score" aria-label="Score"><span>/</span><input data-f="itotal" type="number" min="0" step="any" value="${i.total??""}" placeholder="Out of" aria-label="Out of"><input data-f="idate" type="date" value="${i.date||""}" aria-label="Date of this score" class="gr-date"><em class="gr-pct"></em><button type="button" class="gr-x" data-a="delItem" aria-label="Delete score">✕</button></div>`).join("")}
    <button type="button" class="btn small secondary" data-a="addItem">+ Add score</button></div>`;
  D.innerHTML=`<div class="gr-head"><input data-f="name" value="${grEsc(c.name)}" maxlength="80" aria-label="Course name" class="gr-title"><select data-f="subjectId" aria-label="Subject"><option value="">No subject</option>${BOOK.subjects.map(s=>`<option value="${grEsc(s.id)}"${s.id===c.subjectId?" selected":""}>${grEsc(s.name)}</option>`).join("")}</select><label>Passing mark<input data-f="passing" type="number" min="0" max="100" value="${c.passing}"><span>%</span></label><button type="button" class="btn small secondary" data-a="delCourse">Delete course</button></div>
  <div class="gr-sum"><div><div class="gr-pctbig" id="grPct"></div><span class="gr-chip" id="grChip"></span></div><div class="gr-sumr"><div class="gr-bar"><i id="grBar"></i></div><p id="grNote"></p></div></div>
  <div class="gr-proj" id="grProj"></div><div class="gr-trend" id="grTrend"></div>
  ${c.cats.map(cat).join("")||'<p class="gr-empty">No categories yet. Add one, like Quizzes or Final exam.</p>'}
  <button type="button" class="btn small" data-a="addCat">+ Add category</button>
  <div class="gr-need"><h3>What do I need?</h3><div class="gr-needrow"><label>Goal<input id="grTarget" type="number" min="0" max="100" step="any" value="${grEsc(GR.need.target||c.passing)}"><span>%</span></label><label>in<select id="grNeedCat">${c.cats.map(k=>`<option value="${grEsc(k.id)}"${k.id===GR.need.cat?" selected":""}>${grEsc(k.name)}</option>`).join("")}</select></label></div><p id="grNeedOut"></p></div>`;
  grCalcUI();
}
function grCalcUI(){
  const c=grCourse();if(!c||!grEl("grPct"))return;const r=grCalc(c),g=r.grade;
  grEl("grPct").textContent=grFmt(g);const chip=grEl("grChip");chip.textContent=g==null?"No scores yet":g>=c.passing?"Passing":"Below passing mark";chip.className="gr-chip"+(g==null?"":g>=c.passing?" ok":" low");
  grEl("grBar").style.width=Math.max(0,Math.min(100,g||0))+"%";
  grEl("grNote").textContent=(g==null?"Add scores to see your grade. ":"Based on the "+(Math.round(r.gradedW*100)/100)+"% of the weight that has scores so far. ")+(Math.abs(r.totalW-100)>0.001&&c.cats.length?"Your category weights add up to "+(Math.round(r.totalW*100)/100)+"%, not 100%. Check them against your syllabus.":"");
  c.cats.forEach(k=>{const el=document.querySelector('.gr-cat[data-c="'+k.id+'"]');if(!el)return;const x=grCat(k);el.querySelector(".gr-avg").textContent=grFmt(x.avg);
    k.items.forEach(i=>{const row=el.querySelector('.gr-item[data-i="'+i.id+'"]');if(!row)return;row.querySelector(".gr-pct").textContent=i.score!=null&&i.total>0?grFmt(i.score/i.total*100):"";row.classList.toggle("dropped",x.dropped.has(i.id))})});
  if(typeof anRenderGrade==="function")anRenderGrade();
  const cat=grEl("grNeedCat"),out=grEl("grNeedOut");if(!cat||!out)return;GR.need.cat=cat.value;const t=grNum(grEl("grTarget").value),n=cat.value?grNeeded(c,cat.value,t):null,nm=(c.cats.find(k=>k.id===cat.value)||{}).name;
  out.textContent=!cat.value?"Add a category first.":n==null?"Enter a goal and give that category a weight above 0.":n>100.0001?"Even a perfect 100% in "+nm+" wouldn't get you to "+grFmt(t)+" with your current scores.":n<=0?"You've already reached that goal, whatever you score in "+nm+".":"You need an average of "+grFmt(n)+" in "+nm+" to finish at "+grFmt(t)+" (other categories stay at their current averages).";
}
function grAdd(){if(!grReady())return;const key=grEl("grPreset").value,c={id:uid(),name:"New course",subjectId:"",passing:75,updated:Date.now(),cats:(GR.presets[key]||[]).map(([n,w])=>({id:uid(),name:n,weight:w,method:"points",drop:0,items:[]}))};BOOK.grades.unshift(c);GR.cur=c.id;GR.need={cat:"",target:""};grSave(c);grRender();const t=document.querySelector(".gr-title");if(t){t.focus();t.select()}}
(function(){
  const app=grEl("grApp");if(!app)return;
  grEl("grPreset").innerHTML=Object.keys(GR.presets).map(k=>`<option>${grEsc(k)}</option>`).join("");
  grEl("grNew").addEventListener("click",grAdd);
  grEl("grList").addEventListener("click",e=>{const b=e.target.closest(".gr-course");if(b){GR.cur=b.dataset.id;GR.need={cat:"",target:""};grRender()}});
  app.addEventListener("input",e=>{if(e.target.id==="grTarget"){GR.need.target=e.target.value;grCalcUI()}});
  app.addEventListener("change",e=>{
    const t=e.target,c=grCourse();if(!c)return;if(t.id==="grNeedCat"||t.id==="grTarget"){grCalcUI();return}
    const f=t.dataset.f;if(!f)return;const kEl=t.closest(".gr-cat"),k=kEl&&c.cats.find(x=>x.id===kEl.dataset.c),iEl=t.closest(".gr-item"),i=k&&iEl&&k.items.find(x=>x.id===iEl.dataset.i);
    if(f==="name")c.name=t.value.trim().slice(0,80)||"Untitled course";else if(f==="subjectId")c.subjectId=t.value;else if(f==="passing")c.passing=grClamp(t.value,0,100,75);
    else if(k&&f==="cname")k.name=t.value.trim().slice(0,60)||"Category";else if(k&&f==="cweight")k.weight=grClamp(t.value,0,1000,0);else if(k&&f==="cmethod")k.method=t.value==="avg"?"avg":"points";else if(k&&f==="cdrop")k.drop=Math.round(grClamp(t.value,0,20,0));
    else if(i&&f==="iname")i.name=t.value.trim().slice(0,60);else if(i&&f==="iscore")i.score=grNum(t.value);else if(i&&f==="itotal")i.total=grNum(t.value);else if(i&&f==="idate")i.date=typeof anValidDay==="function"?anValidDay(t.value):"";
    // Show what was really stored: a rejected negative score or a clamped weight must not stay on screen looking counted.
    if(i&&f==="iscore")t.value=i.score??"";else if(i&&f==="itotal")t.value=i.total??"";else if(i&&f==="idate")t.value=i.date;else if(k&&f==="cweight")t.value=k.weight;else if(k&&f==="cdrop")t.value=k.drop;else if(f==="passing")t.value=c.passing;
    grSave(c);if(f==="name"||f==="subjectId"||f==="cname"){grRender()}else{grRenderList();grCalcUI()}
  });
  app.addEventListener("click",e=>{
    const a=e.target.closest("[data-a]");if(!a)return;const c=grCourse();if(!c)return;const kEl=a.closest(".gr-cat"),k=kEl&&c.cats.find(x=>x.id===kEl.dataset.c),iEl=a.closest(".gr-item");
    if(a.dataset.a==="addCat")c.cats.push({id:uid(),name:"New category",weight:0,method:"points",drop:0,items:[]});
    else if(a.dataset.a==="addItem"&&k)k.items.push({id:uid(),name:"",score:null,total:null,date:typeof anToday==="function"?anToday():""});
    else if(a.dataset.a==="delItem"&&k&&iEl)k.items=k.items.filter(x=>x.id!==iEl.dataset.i);
    else if(a.dataset.a==="delCat"&&k){if(!confirm("Delete the category \""+k.name+"\" and its scores?"))return;c.cats=c.cats.filter(x=>x.id!==k.id)}
    else if(a.dataset.a==="delCourse"){if(!confirm("Delete \""+c.name+"\" and all its scores?"))return;BOOK.grades=BOOK.grades.filter(x=>x.id!==c.id);GR.cur=BOOK.grades[0]?.id||""}
    else return;
    grSave(c);grRender();if(a.dataset.a==="addItem"){const r=document.querySelectorAll('.gr-cat[data-c="'+k.id+'"] .gr-item');r[r.length-1]?.querySelector("input")?.focus()}
  });
  grRender();
})();
