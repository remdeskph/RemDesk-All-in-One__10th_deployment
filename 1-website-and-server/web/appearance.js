/* RemDesk Appearance: background colour.
   Saved on THIS DEVICE only (localStorage). Nothing is sent to the server. (Background pictures were removed; any picture saved by an older version is deleted on load.)
   Themes themselves are plain CSS in style.css, chosen with the Appearance select handled in app.js. */
(function(){
  "use strict";
  const KEY_COLOR="remdesk:bgcolor", KEY_IMG="remdesk:bgimg";
    const SWATCHES=[["Purple","#4f3fd0"],["Navy","#1f3a8a"],["Teal","#0f766e"],["Green","#166534"],["Crimson","#9f1239"],["Plum","#7e22ce"],["Brown","#7c3f1d"],["Slate","#334155"]];
  const root=document.documentElement;
  const $=id=>document.getElementById(id);

  const HEX=/^#[0-9a-f]{6}$/i;
  function lum(hex){const c=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(v=>v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4));return 0.2126*c[0]+0.7152*c[1]+0.0722*c[2]}
  const contrastWhite=hex=>1.05/(lum(hex)+0.05);               // contrast ratio of white text on this colour
  function darken(hex,f){const c=[1,3,5].map(i=>Math.round(parseInt(hex.slice(i,i+2),16)*(1-f)));return "#"+c.map(v=>v.toString(16).padStart(2,"0")).join("")}

  const store={
    get(k){try{return localStorage.getItem(k)}catch(e){return null}},
    set(k,v){try{localStorage.setItem(k,v);return true}catch(e){return false}},
    del(k){try{localStorage.removeItem(k)}catch(e){}}
  };
  function msg(t,bad){const m=$("bgMessage");if(!m)return;m.textContent=t;m.style.color=bad?"var(--bad)":""}

  function applyColor(hex){
    if(hex&&HEX.test(hex)&&contrastWhite(hex)>=4.5){root.style.setProperty("--shell-a",hex);root.style.setProperty("--shell-b",darken(hex,.35));root.dataset.bgcolor=hex.toLowerCase()}
    else{root.style.removeProperty("--shell-a");root.style.removeProperty("--shell-b");delete root.dataset.bgcolor}
  }
  // Title-bar colour: the installed app's minimise / maximise / close buttons sit on the theme-color. The strip behind them is the
  // page colour (the gap around the rounded app), so the theme-color follows --page for every theme.
  let sentBar="";
  function syncBar(){
    const c=getComputedStyle(root).getPropertyValue("--page").trim().toLowerCase();
    if(!HEX.test(c))return;
    let m=document.querySelector('meta[name="theme-color"]');if(!m){m=document.createElement("meta");m.name="theme-color";document.head.appendChild(m)}
    if(m.content!==c)m.content=c;
    try{if(window.remdeskDesktop&&window.remdeskDesktop.setTitleBar&&sentBar!==c){sentBar=c;window.remdeskDesktop.setTitleBar(c)}}catch(e){}   // Windows desktop app: colour its window buttons too
  }
  let barT=0;const queueBar=()=>{cancelAnimationFrame(barT);barT=requestAnimationFrame(syncBar)};
  function paint(){
    const pressed=root.dataset.bgcolor||"";
    document.querySelectorAll("#bgSwatches .bg-sw").forEach(b=>b.setAttribute("aria-pressed",String((b.dataset.c||"")===pressed)));
  }

  function buildSwatches(){
    const box=$("bgSwatches");if(!box)return;
    box.innerHTML="";
    const none=document.createElement("button");none.type="button";none.className="bg-sw none";none.dataset.c="";none.textContent="Auto";none.setAttribute("aria-label","Use the theme's own background colour");box.appendChild(none);
    SWATCHES.forEach(([n,c])=>{const b=document.createElement("button");b.type="button";b.className="bg-sw";b.dataset.c=c;b.style.background=c;b.setAttribute("aria-label",n+" background");box.appendChild(b)});
    box.addEventListener("click",e=>{
      const b=e.target.closest(".bg-sw");if(!b)return;
      const c=b.dataset.c;
      if(!c){store.del(KEY_COLOR);applyColor("");paint();msg("Background colour is back to the theme's own.");return}
      chooseColor(c);
    });
  }
  function chooseColor(c){
    if(!HEX.test(c)){msg("That is not a valid colour.",true);return}
    if(contrastWhite(c)<4.5){msg("That colour is too light: the white menu text would be hard to read. Pick a darker colour.",true);return}
    if(!store.set(KEY_COLOR,c.toLowerCase())){msg("This browser would not save the colour (storage is full or blocked). It will reset when you reload.",true)}
    else msg("Background colour saved on this device.");
    applyColor(c);paint();
  }

  function init(){
    applyColor(store.get(KEY_COLOR)||"");store.del(KEY_IMG);root.style.removeProperty("--bg-image");delete root.dataset.bg;
    syncBar();addEventListener("resize",queueBar);new MutationObserver(queueBar).observe(root,{attributes:true,attributeFilter:["data-theme","data-bgcolor","style","class"]});
    try{matchMedia("(prefers-color-scheme: dark)").addEventListener("change",queueBar)}catch(e){}
    if(!$("bgBox"))return;
    buildSwatches();paint();
    $("bgCustomApply").addEventListener("click",()=>chooseColor($("bgCustom").value));
    $("bgReset").addEventListener("click",()=>{store.del(KEY_COLOR);applyColor("");paint();msg("Background reset.")});
  }
  // Apply immediately (before first paint if possible); wire controls once the page exists.
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init);else init();
  window.RD_APPEARANCE={contrastWhite,chooseColor};
})();
