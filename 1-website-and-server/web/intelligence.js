// RemDesk Phase 2 — Intelligence tools. All notebook reads/writes use the student's chosen storage.
// AI credentials stay in this browser tab's sessionStorage and are never sent to RemDesk servers.
const RD5 = { provider: "openai", model: "gpt-4o-mini", busy: false };
const AI_DEFAULT_MODELS = {
  openai: "gpt-4o-mini",
  anthropic: "claude-haiku-4-5-20251001",
  gemini: "gemini-2.5-flash"
};
const $i = id => document.getElementById(id);
const escI = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function aiKeyName(){ return "remdesk:ai:" + (ME && ME.id ? ME.id : "guest"); }
function aiSaved(){ try{return JSON.parse(sessionStorage.getItem(aiKeyName())||"{}")}catch{return {}} }
function aiCurrentKey(){ return aiSaved().key || ""; }
function aiSetStatus(msg, bad=false){ const el=$i("aiStatus"); if(el){el.textContent=msg;el.className="feedback"+(bad?" bad2":"");} }
function aiProviderChanged(){
  const p=$i("aiProvider").value;
  RD5.provider=p;
  RD5.model=AI_DEFAULT_MODELS[p]||AI_DEFAULT_MODELS.openai;
  const info={openai:"OpenAI API key",anthropic:"Anthropic API key",gemini:"Google AI Studio API key"};
  $i("aiKey").placeholder=info[p];
}
function aiSaveConnection(){
  const key=$i("aiKey").value.trim(), provider=$i("aiProvider").value;
  const model=AI_DEFAULT_MODELS[provider]||AI_DEFAULT_MODELS.openai;
  if(!key){aiSetStatus("Enter an API key first.",true);return}
  if(key.length<12){aiSetStatus("That key looks too short. Check it and try again.",true);return}
  sessionStorage.setItem(aiKeyName(),JSON.stringify({provider,model,key}));
  $i("aiKey").value=""; RD5.provider=provider; RD5.model=model;
  aiSetStatus("Connected for this browser tab. RemDesk selected the default model automatically. The key is not saved permanently or sent to RemDesk.");
}
function aiDisconnect(){sessionStorage.removeItem(aiKeyName());$i("aiKey").value="";aiSetStatus("AI connection cleared from this tab.");}
function aiRestoreUI(){
  const c=aiSaved(); if(c.provider){$i("aiProvider").value=c.provider;RD5.provider=c.provider;} aiProviderChanged();
  if(c.key&&c.provider){
    c.model=AI_DEFAULT_MODELS[c.provider]||AI_DEFAULT_MODELS.openai;
    sessionStorage.setItem(aiKeyName(),JSON.stringify(c));
    RD5.model=c.model;
  }
  aiSetStatus(c.key?`A ${c.provider} key is active in this tab. RemDesk selects the model automatically. Re-enter the key only if you want to replace it.`:"No AI provider connected. OCR, formatting and PowerPoint export work without an AI key.");
  renderAIPagePicker();
  const subj=$i("ocrSubject"); if(subj&&BOOKSTATE==="ready"&&BOOK){const keep=subj.value;subj.textContent="";const none=document.createElement("option");none.value="";none.textContent="No subject";subj.append(none);BOOK.subjects.forEach(x=>{const o=document.createElement("option");o.value=x.id;o.textContent=x.name;subj.append(o)});subj.value=keep;}
}
function aiCount(){const n=document.querySelectorAll(".ai-note-check:checked").length,el=$i("aiCount");if(el)el.textContent=n?n+(n>1?" notes selected":" note selected"):"No notes selected"}
function aiFilter(){
  const q=($i("aiSearch")?.value||"").trim().toLowerCase(),fs=RD5.fs||"";let shown=0;
  document.querySelectorAll(".ai-note-row").forEach(r=>{const ok=(!fs||r.dataset.s===(fs==="__none"?"":fs))&&(!q||r.dataset.q.includes(q));r.hidden=!ok;if(ok)shown++});
  document.querySelectorAll(".ai-chip").forEach(c=>c.setAttribute("aria-pressed",String((c.dataset.s||"")===fs)));
  const nm=$i("aiNoMatch");if(nm)nm.hidden=shown>0||!document.querySelector(".ai-note-row");aiCount();
}
function renderAIPagePicker(){
  const box=$i("aiNoteList"); if(!box)return; const keep=new Set([...box.querySelectorAll(".ai-note-check:checked")].map(x=>x.value)); box.textContent="";
  const chips=$i("aiSubjectChips"); if(chips)chips.textContent="";
  if(BOOKSTATE!=="ready"||!BOOK){box.textContent="Open your notebook storage to use your notes here.";return}
  if(!BOOK.pages.length){box.textContent="No notes yet. Create a note first.";return}
  const addChip=(id,label,n,color)=>{if(!chips)return;const c=document.createElement("button");c.type="button";c.className="ai-chip";c.dataset.s=id;if(color){const d=document.createElement("i");d.style.background=color;c.append(d)}c.append(label+" ");const sm=document.createElement("small");sm.textContent=n;c.append(sm);chips.append(c)};
  addChip("","All notes",BOOK.pages.length);
  BOOK.subjects.forEach(s=>{const n=BOOK.pages.filter(p=>p.subjectId===s.id).length;if(n)addChip(s.id,s.name,n,s.color)});
  const un=BOOK.pages.filter(p=>!BOOK.subjects.some(s=>s.id===p.subjectId)).length;if(un)addChip("__none","No subject",un);
  if(RD5.fs&&!chips?.querySelector('[data-s="'+RD5.fs+'"]'))RD5.fs="";
  BOOK.pages.slice().sort((a,b)=>(b.updated||0)-(a.updated||0)).forEach(p=>{
    const row=document.createElement("label");row.className="ai-note-row";
    const cb=document.createElement("input");cb.type="checkbox";cb.value=p.id;cb.className="ai-note-check";cb.checked=keep.has(p.id);
    const meta=document.createElement("span");meta.className="ai-note-meta";
    const sub=BOOK.subjects.find(s=>s.id===p.subjectId);
    const title=document.createElement("b");title.textContent=p.title||"Untitled note";
    const desc=document.createElement("small");desc.textContent=(sub?sub.name+" · ":"")+((p.text||"").trim().slice(0,110)||"No text content");
    row.dataset.s=sub?sub.id:"";row.dataset.q=((p.title||"")+" "+(sub?sub.name:"")+" "+(p.text||"")).toLowerCase();
    meta.append(title,desc);row.append(cb,meta);box.append(row);
  });
  aiFilter();
}
function selectedAIpages(){const ids=[...document.querySelectorAll(".ai-note-check:checked")].map(x=>x.value);return BOOK.pages.filter(p=>ids.includes(p.id));}
function selectedAItext(){return selectedAIpages().map(p=>{
  const sub=BOOK.subjects.find(s=>s.id===p.subjectId);
  return `NOTE: ${p.title||"Untitled"}\nSUBJECT: ${sub?sub.name:"Unassigned"}\n${p.text||""}`;
}).join("\n\n---\n\n").slice(0,60000);}
async function callStudentAI(prompt, context=""){
  const c=aiSaved(); if(!c.key)throw new Error("Connect an AI provider first.");
  const userContent=(context?`Use only the following student-selected notes as source material. If the answer is not supported by them, say so.\n\n${context}\n\n`:"")+prompt;
  let url,headers={"Content-Type":"application/json"},body;
  if(c.provider==="openai"){
    url="https://api.openai.com/v1/chat/completions";headers.Authorization="Bearer "+c.key;
    body={model:c.model||"gpt-4o-mini",messages:[{role:"system",content:"You are RemDesk's study assistant. Be accurate, clear and student-friendly. Do not invent facts. Preserve useful structure."},{role:"user",content:userContent}],temperature:0.3};
  }else if(c.provider==="anthropic"){
    url="https://api.anthropic.com/v1/messages";headers["x-api-key"]=c.key;headers["anthropic-version"]="2023-06-01";headers["anthropic-dangerous-direct-browser-access"]="true";
    body={model:c.model||"claude-haiku-4-5-20251001",max_tokens:5000,messages:[{role:"user",content:userContent}]};
  }else{
    url=`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(c.model||"gemini-2.5-flash")}:generateContent`;headers["x-goog-api-key"]=c.key;   // header, not ?key=, so the key never lands in URLs, logs or history
    body={contents:[{parts:[{text:userContent}]}],generationConfig:{temperature:0.3,maxOutputTokens:5000}};
  }
  const r=await fetch(url,{method:"POST",headers,body:JSON.stringify(body)});
  const data=await r.json().catch(()=>({}));
  if(!r.ok)throw new Error(data.error?.message||data.message||`AI provider returned ${r.status}. Check your key, model and provider access.`);
  if(c.provider==="openai")return data.choices?.[0]?.message?.content||"";
  if(c.provider==="anthropic")return (data.content||[]).filter(x=>x.type==="text").map(x=>x.text).join("\n");
  return (data.candidates?.[0]?.content?.parts||[]).map(x=>x.text||"").join("\n");
}
function aiShowResult(text){$i("aiResult").textContent=text;$i("aiResultWrap").hidden=false;}
function aiBusy(on){RD5.busy=on;document.querySelectorAll("[data-ai-act]").forEach(b=>b.disabled=on);}
async function aiRunAction(action){
  if(RD5.busy)return;const pages=selectedAIpages();
  if(!pages.length){aiSetStatus("Select at least one note first.",true);return}
  if(!aiSaved().key){aiSetStatus("Connect your own AI provider above first.",true);return}
  const prompts={explain:"Explain these selected notes in simple language. Use examples where helpful.",summarize:"Create a concise but complete study summary. Keep key definitions, steps and formulas.",quiz:"Create 10 study questions based only on these notes. Include answers and short explanations after the questions.",organize:"Reorganize the selected notes into clear headings, subheadings, paragraphs and bullet points. Preserve the original meaning and do not add unsupported facts.",flashcards:"Create 12 flashcards in Question: ... / Answer: ... format based only on these notes."};
  aiBusy(true);aiSetStatus("Working with only the notes you selected…");
  try{const out=await callStudentAI(prompts[action],selectedAItext());aiShowResult(out);aiSetStatus("Finished. Review the result before saving it to your notebook.");}
  catch(e){aiSetStatus(e.message,true)}finally{aiBusy(false)}
}
// A success message is shown only after the storage write really finished (flushSave resolves; DIRTY stays true if it failed).
async function savedTruthfully(okMsg){await flushSave();if(DIRTY){toast("Unable to save to "+where()+". Your note is kept in this tab; use Reconnect storage or try again.");return false}toast(okMsg);return true}
async function aiSaveResult(){const text=$i("aiResult").textContent.trim();if(!text||BOOKSTATE!=="ready")return;
  const p=newPageObj("AI study result");p.text=text;const chosen=selectedAIpages();if(chosen.length===1)p.subjectId=chosen[0].subjectId;
  BOOK.pages.push(p);BOOK.cur=p.id;markDirty();renderAll();renderAIPagePicker();await savedTruthfully("AI result saved to "+where()+" as a new page.");
}
function simpleOrganizeText(text){
  const lines=String(text||"").replace(/\r/g,"").split("\n").map(x=>x.trim()).filter(Boolean);let out=[];
  for(const line of lines){
    if(/^#{1,6}\s/.test(line)){out.push(line);continue}
    if(/^(chapter|lesson|topic|unit|part)\s+[\w.-]+[:\s]/i.test(line)||(/^[A-Z0-9][A-Z0-9 &(),.'-]{3,65}$/.test(line)&&line.length<66)){out.push("## "+line.replace(/^#+\s*/,""));continue}
    if(/^([•*▪-]|\d+[.)])\s*/.test(line)){out.push(line.replace(/^([•*▪-]|\d+[.)])\s*/,"- "));continue}
    out.push(line);
  }
  return out.join("\n\n").replace(/\n\n(- )/g,"\n$1");
}
async function saveIntelligenceNote(title,text,subjectId=""){
  const p=newPageObj(title);p.text=text;p.subjectId=BOOK.subjects.some(s=>s.id===subjectId)?subjectId:"";BOOK.pages.push(p);BOOK.cur=p.id;markDirty();renderAll();renderAIPagePicker();return savedTruthfully("Saved to "+where()+".");
}
function ocrSay(msg,bad=false){const el=$i("ocrStatus");if(!el){aiSetStatus(msg,bad);return}el.textContent=msg;el.className="feedback"+(bad?" bad2":"")}
function ocrWhy(e){const m=((e&&e.message)||(typeof e==="string"?e:"")||"").replace(/\s+/g," ").trim();if(/Failed to construct .Worker|cannot be accessed from origin/i.test(m))return "This browser view blocks the background worker that OCR needs (it happens inside sandboxed previews). Download the file or open RemDesk in a normal browser tab, then try again.";if(/attempting to read image|image.*(corrupt|invalid|unsupported)|Unsupported image|cannot read/i.test(m))return "That file could not be read as a picture. Try a clearer JPG or PNG.";return m.slice(0,220)}
async function runOCR(){
  const f=$i("ocrImage").files?.[0];if(!f){ocrSay("Choose a photo first.",true);return}
  if(!/^image\/(png|jpeg|webp|bmp|tiff?)$/i.test(f.type)){ocrSay("Choose a JPG, PNG, WEBP, BMP or TIFF image"+(/hei[cf]/i.test(f.type)?" (iPhone HEIC photos must be saved as JPG first).":"."),true);return}
  if(f.size>15*1024*1024){ocrSay("Image is too large. Please use an image under 15 MB.",true);return}
  if(location.protocol==="chrome-extension:"){ocrSay("Photo-to-Notes is not available inside the Chrome extension. Open RemDesk in a normal browser tab to use it.",true);return}
  aiBusy(true);ocrSay("Loading OCR engine…");
  const blocked=[],onViol=e=>blocked.push((e.blockedURI||"?")+" ("+e.violatedDirective+")");document.addEventListener("securitypolicyviolation",onViol);
  let worker=null,last=Date.now(),timer=null;
  try{
    if(!window.Tesseract){if(!(await ocrEngineInstalled())){throw new Error("The OCR engine is not installed on this RemDesk server yet. The site owner needs to run \"node scripts/vendor-ocr.mjs\" once (see docs/PHASE-2-INTELLIGENCE.md).")}await loadExternalScript("vendor/tesseract/tesseract.min.js");}
    const stalled=new Promise((_,no)=>{timer=setInterval(()=>{if(Date.now()-last>90000)no(new Error("OCR stopped responding for 90 seconds."))},5000)});
    const run=(async()=>{
      worker=await Tesseract.createWorker($i("ocrLanguage").value||"eng",1,{workerPath:"vendor/tesseract/worker.min.js",corePath:"vendor/tesseract/core/",langPath:"vendor/tesseract/lang/",workerBlobURL:false,logger:m=>{last=Date.now();if(m.status)ocrSay("OCR: "+m.status+(m.progress!=null?" · "+Math.round(m.progress*100)+"%":""));},errorHandler:e=>{console.error("OCR worker error:",e);ocrSay("OCR error: "+(ocrWhy(e)||"worker failed"),true)}});
      const result=await worker.recognize(f);return (result.data.text||"").trim();
    })();
    const text=await Promise.race([run,stalled]);
    if(!text)throw new Error("No readable text found. Try a sharper, brighter, straight-on photo.");
    $i("ocrOutput").value=text;$i("ocrReview").hidden=false;ocrSay("Text extracted. Review and correct it before saving.");
  }catch(e){
    console.error("OCR failed:",e,blocked);
    ocrSay((ocrWhy(e)||"OCR could not process this image.")+(blocked.length?" Blocked by security policy: "+blocked.slice(0,2).join(", ")+".":""),true);
  }finally{clearInterval(timer);document.removeEventListener("securitypolicyviolation",onViol);try{await worker?.terminate()}catch{}aiBusy(false)}
}
async function ocrEngineInstalled(){try{const r=await fetch("vendor/tesseract/tesseract.min.js",{method:"HEAD",cache:"no-store"});return r.ok&&/javascript/i.test(r.headers.get("content-type")||"")}catch{return false}}
function loadExternalScript(src){return new Promise((ok,no)=>{const s=document.createElement("script");s.src=src;s.onload=ok;s.onerror=()=>no(new Error("Could not load a bundled library. Refresh the page and try again."));document.head.append(s)})}
async function saveOCR(){const text=$i("ocrOutput").value.trim();if(!text||BOOKSTATE!=="ready")return;const ok=await saveIntelligenceNote(($i("ocrTitle").value.trim()||"Photo to Notes"),text,$i("ocrSubject").value);
  if(!ok){ocrSay("Unable to save. Your extracted text is still here; fix the storage connection and press Save again.",true);return}   // keep the text on screen when the write failed
  $i("ocrOutput").value="";$i("ocrImage").value="";$i("ocrReview").hidden=true;ocrSay("Saved. Your new note is in the notes list below.");}
function formatCurrentNote(){const p=curPage();if(!p){toast("Open a notebook page first.");return}const t=simpleOrganizeText(p.text);if(t===p.text){toast("No obvious formatting changes were found.");return}if(!confirm("Apply basic formatting to this note? The original text will be replaced in your notebook."))return;const oldT=p.text;p.text=t;if(typeof hlOnEdit==="function")hlOnEdit(p,oldT);p.updated=Date.now();markDirty();renderNotesPanel();flushSave().then(()=>{if(DIRTY)toast("Formatting applied here but could not be saved to "+where()+" yet. It is kept in this tab.");else toast("Note formatting applied and saved.")});}
async function aiOrganizeCurrent(){const p=curPage();if(!p){toast("Open a notebook page first.");return}if(!aiSaved().key){toast("Connect an AI provider first.");return}aiBusy(true);aiSetStatus("Organizing the current note…");try{const out=await callStudentAI("Organize this note into a clear structure. Keep all facts and meaning; do not invent details. Return only the revised note.",`NOTE: ${p.title}\n${p.text}`);$i("aiResult").textContent=out; $i("aiResultWrap").hidden=false;aiSetStatus("Review the organized result, then save it as a new page or copy it.");}catch(e){aiSetStatus(e.message,true)}finally{aiBusy(false)}}
async function generatePPT(){
  const pages=selectedAIpages();if(!pages.length){aiSetStatus("Select one or more notes for your presentation.",true);return}
  aiBusy(true);aiSetStatus("Preparing PowerPoint…");
  try{
    if(!window.PptxGenJS)await loadExternalScript("vendor/pptxgenjs/pptxgen.bundle.js");
    const pptx=new PptxGenJS();pptx.layout="LAYOUT_WIDE";pptx.author="RemDesk student";pptx.subject="Study presentation";pptx.title=$i("pptTitle").value.trim()||"My Study Presentation";pptx.company="RemDesk";pptx.lang="en-US";
    const title=pptx.addSlide();title.background={color:"F7F5FF"};title.addText(pptx.title,{x:.7,y:1.6,w:11.9,h:1.1,fontFace:"Aptos Display",fontSize:30,bold:true,color:"30266F",fit:"shrink"});title.addText("Created from selected RemDesk notes",{x:.75,y:2.8,w:11,h:.5,fontSize:16,color:"69708A"});
    for(const p of pages){
      const subject=BOOK.subjects.find(s=>s.id===p.subjectId);const raw=(p.text||"").split(/\n+/).map(x=>x.trim()).filter(Boolean);const chunks=[];let cur=[];
      for(const line of raw){cur.push(line);if(cur.join(" ").length>650){chunks.push(cur.join("\n"));cur=[]}}
      if(cur.length)chunks.push(cur.join("\n"));if(!chunks.length)chunks.push("No text content in this note.");
      chunks.forEach((chunk,i)=>{const s=pptx.addSlide();s.addText(p.title||"Untitled note",{x:.55,y:.25,w:12.2,h:.55,fontSize:24,bold:true,color:"30266F",breakLine:false});if(subject)s.addText(subject.name,{x:.58,y:.82,w:11.8,h:.25,fontSize:10,color:"85859A"});
        const bullets=chunk.split("\n").map(line=>({text:line.replace(/^[-•*]\s*/,""),options:{bullet:/^[-•*]\s*/.test(line),breakLine:true}}));
        s.addText(bullets,{x:.8,y:1.35,w:11.5,h:5.4,fontSize:17,color:"25283B",breakLine:false,paraSpaceAfterPt:9,fit:"shrink",valign:"top",margin:.08});
        s.addText(`${i+1} / ${chunks.length}`,{x:11.6,y:7.05,w:1,h:.2,fontSize:9,color:"888888",align:"right"});
      });
    }
    await pptx.writeFile({fileName:(($i("pptTitle").value.trim()||"RemDesk-Presentation").replace(/[^a-z0-9-_ ]/gi,"").trim()||"RemDesk-Presentation")+".pptx"});aiSetStatus("PowerPoint downloaded. Review slides and add citations or images as needed.");
  }catch(e){aiSetStatus(e.message||"Could not generate the PowerPoint.",true)}finally{aiBusy(false)}
}
function wireP5(){
  $i("aiProvider")?.addEventListener("change",aiProviderChanged);
  $i("aiSelectAll")?.addEventListener("click",()=>{const c=[...document.querySelectorAll(".ai-note-row:not([hidden]) .ai-note-check")],all=c.length&&c.every(x=>x.checked);c.forEach(x=>x.checked=!all);aiCount()});
  $i("aiSearch")?.addEventListener("input",aiFilter);
  $i("aiSubjectChips")?.addEventListener("click",e=>{const c=e.target.closest(".ai-chip");if(c){RD5.fs=c.dataset.s||"";aiFilter()}});
  $i("aiNoteList")?.addEventListener("change",aiCount);
  $i("aiUseOpen")?.addEventListener("click",()=>{if(!BOOK||!BOOK.cur||!BOOK.pages.some(p=>p.id===BOOK.cur)){aiSetStatus("Open a note in the Notes tab first.",true);return}RD5.fs="";if($i("aiSearch"))$i("aiSearch").value="";document.querySelectorAll(".ai-note-check").forEach(x=>x.checked=x.value===BOOK.cur);aiFilter()});
}
const RD5_ACT={aiSaveConnection,aiDisconnect,aiRunExplain:()=>aiRunAction("explain"),aiRunSummary:()=>aiRunAction("summarize"),aiRunQuiz:()=>aiRunAction("quiz"),aiRunOrganize:()=>aiRunAction("organize"),aiRunFlashcards:()=>aiRunAction("flashcards"),aiSaveResult,runOCR,saveOCR,generatePPT,formatCurrentNote,aiOrganizeCurrent};
