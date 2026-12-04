(function(){
"use strict";
const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e=document.createElement(tag); if(cls) e.className=cls; if(text!=null) e.textContent=text; return e; };
const fmt = n => Math.round(n).toLocaleString("en-MY");
const rm  = n => "RM" + (Math.round(n*100)/100).toLocaleString("en-MY",{minimumFractionDigits:2,maximumFractionDigits:2});
const rm0 = n => "RM" + Math.round(n).toLocaleString("en-MY");
const MON = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const STATUS_LABEL = {Pending:"Pending", Lulus:"Approved", Batal:"Cancelled"};
const pad = n => String(n).padStart(2,"0");
const todayISO = () => { const d=new Date(); return d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate()); };
const ymOf = iso => (iso||"").slice(0,7);
const ymLabel = ym => { const [y,m]=ym.split("-"); return MON[+m-1]+" "+y; };
const shiftYm = (ym,k) => { let [y,m]=ym.split("-").map(Number); m+=k; while(m<1){m+=12;y--} while(m>12){m-=12;y++} return y+"-"+pad(m); };
const dmy = iso => iso ? iso.slice(8,10)+"/"+iso.slice(5,7)+"/"+iso.slice(0,4) : "";
const svg = inner => '<svg viewBox="0 0 24 24" aria-hidden="true">'+inner+'</svg>';
const REDUCED = (()=>{ try{ return matchMedia("(prefers-reduced-motion: reduce)").matches; }catch(e){ return false; } })();

/* ---------- branding ---------- */
(function brand(){
  const C = (typeof CONFIG !== "undefined" && CONFIG) || {};
  if(C.storeName){ $("b-name").textContent=C.storeName; document.title=C.storeName+" · PV Calculator"; }
  const sub=[C.agentName, C.tagline].filter(Boolean).join(" · "); if(sub) $("b-sub").textContent=sub;
  if(C.monogram) $("b-mono").textContent=C.monogram;
  $("b-disc").textContent = C.disclaimer || "";
  const ICONS = {
    TikTok:'<path d="M14 3v11.5a3.5 3.5 0 1 1-3.5-3.5"/><path d="M14 3c.5 2.6 2.3 4.3 5 4.5"/>',
    Instagram:'<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><path d="M17.5 6.5h.01"/>',
    Facebook:'<path d="M15 3h-2.5A3.5 3.5 0 0 0 9 6.5V10H6.5v3.5H9V21h3.5v-7.5H15l.5-3.5h-3V7a1 1 0 0 1 1-1H15z"/>',
    WhatsApp:'<path d="M4 20l1.3-4A8 8 0 1 1 8 18.8z"/><path d="M9 9.5c.3 2.2 2.3 4.3 4.5 4.8l1.2-1.2 1.8.8-.5 1.6c-3.6.5-7.6-3.4-7.1-7.1L10.5 8l.8 1.8z"/>',
    Threads:'<path d="M16.5 11.2C16 8.6 14.3 7.5 12.2 7.5 9.6 7.5 8 9.6 8 12s1.6 4.5 4.2 4.5c2 0 3.6-1.2 3.6-3 0-2.4-3.4-2.6-4.6-1.8"/><path d="M12 21a9 9 0 1 1 9-9c0 3-1.5 5-4 5"/>'
  };
  const box=$("b-links");
  (C.links||[]).filter(l=>l && l.url).forEach(l=>{
    const a=el("a"); a.href=l.url; a.target="_blank"; a.rel="noopener";
    a.innerHTML = svg(ICONS[l.label] || '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>');
    a.append(l.text || l.label); box.append(a);
  });
  if(C.handle && !box.children.length){ const s=el("a",null,C.handle); s.removeAttribute("href"); box.append(s); }
})();

/* ---------- price card ---------- */
const NOTES = DATA.notes; // [text,start,end]
const BY_MODEL = {}; const CATS = [];
DATA.models.forEach(r => { const [cat,range,model,col,ch,svcs]=r; BY_MODEL[model]={cat,range,model,col,ch,svcs}; if(!CATS.includes(cat)) CATS.push(cat); });
const isOutright = plan => plan === "Outright";
const CAT_ICON = {
  "Water Purifier":'<path d="M12 3c3.5 4.2 6 7.6 6 10.5a6 6 0 0 1-12 0C6 10.6 8.5 7.2 12 3z"/>',
  "Air Purifier":'<path d="M3 8h10a3 3 0 1 0-3-3"/><path d="M3 12h15a3 3 0 1 1-3 3"/><path d="M3 16h7"/>',
  "Washer":'<rect x="4" y="3" width="16" height="18" rx="2"/><circle cx="12" cy="13" r="4.5"/><path d="M7.5 6.5h.01M10.5 6.5h.01"/>',
  "Dryer":'<rect x="4" y="3" width="16" height="18" rx="2"/><circle cx="12" cy="13" r="4.5"/><path d="M11 11.3c.8.9.8 2.4 0 3.3M13.5 11.3c.8.9.8 2.4 0 3.3"/><path d="M7.5 6.5h4"/>',
  "Styler":'<path d="M10 6.5a2 2 0 1 1 2 2v1.5"/><path d="M12 10l-8.4 6.3a1 1 0 0 0 .6 1.7h15.6a1 1 0 0 0 .6-1.7z"/>',
  "Refrigerator":'<rect x="6" y="2.5" width="12" height="19" rx="2"/><path d="M6 10h12M9 5.5v2M9 13v3"/>',
  "Air Conditioner":'<path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9"/><path d="M9.5 4.6 12 7l2.5-2.4M9.5 19.4 12 17l2.5 2.4"/>',
  "TV":'<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M8 21h8M12 17v4"/>'
};
const SWATCH = {Beige:"#D9C8A9",Brown:"#7B5A43",Navy:"#24304A",White:"#F7F7F7",Silver:"#C3C7CC",Mint:"#BEE3D2",Gray:"#8B8F94",Pink:"#F2C3CF",Blue:"#9EC3E6",Black:"#1E1E1E"};

/* ---------- pay scheme (unchanged rules) ---------- */
const BONUS = [[0,5099,.05],[5100,10199,.06],[10200,16999,.08],[17000,22099,.10],[22100,Infinity,.12]];
const PA    = [[5000,8499,800],[8500,11999,1000],[12000,14999,1500],[15000,19999,2500],[20000,29999,3000],[30000,Infinity,4000]];
const PSF   = [[7500,14999,500],[15000,Infinity,1000]];
const YEI   = [[4500,10499,250],[10500,17999,550],[18000,Infinity,1050]];  // Year-End Incentive, monthly
const LEVELS= [[0,"Starter"],[5000,"Bronze"],[12000,"Silver"],[20000,"Gold"],[30000,"Platinum"]];
const tierOf = (t,pv) => t.find(r => pv>=r[0] && pv<=r[1]) || null;
const psfActive = ym => ym>="2026-10" && ym<="2027-03";
const yeiActive = ym => ym>="2026-12" && ym<="2027-02";
const levelOf = pv => { let i=0; LEVELS.forEach((l,k)=>{ if(pv>=l[0]) i=k; }); return i; };

const state = { cat:CATS[0], model:"", svc:"", plan:"", status:"Pending", q:"",
  month: ymOf(todayISO()), tab:"add", joined:false, subs:[], lfilter:"all", lq:"" };

function calcFor(subs, ym, joined){
  const approvedRows = m => subs.filter(s => ymOf(s.date)===m && s.status==="Lulus");
  const rows = approvedRows(ym);
  let rent=0, out=0;
  rows.forEach(s => { if(isOutright(s.plan)) out+=s.pv; else rent+=s.pv; });
  const tot = rent+out;
  const basicR = rent*.15, basicO = out*.15;
  const bt = tierOf(BONUS,tot); const bonus = tot*(bt?bt[2]:0);
  const pt = tierOf(PA,tot); const pa = pt?pt[2]:0;
  const ft = tierOf(PSF,tot); const psf = (joined && psfActive(ym) && ft) ? ft[2] : 0;
  const yt = tierOf(YEI,tot); const yei = (yeiActive(ym) && yt) ? yt[2] : 0;
  let tailsIn = 0;
  for(let k=1;k<=23;k++){ approvedRows(shiftYm(ym,-k)).forEach(s=>{ if(!isOutright(s.plan)) tailsIn += s.pv*.15*.3/23; }); }
  const first = basicR*.7 + basicO + bonus + pa + psf + yei;
  return {rows,rent,out,tot,basicR,basicO,bonus,bonusRate:bt?bt[2]:0,pa,psf,yei,deferred:basicR*.3,tailsIn,first,
          totalComm: basicR+basicO+bonus+pa+psf+yei, payNow: first+tailsIn};
}
const calc = ym => calcFor(state.subs, ym, state.joined);

/* ---------- storage (this browser) ---------- */
const K="lgbs-orders-v1", KS="lgbs-settings-v1";
/* Storage adapters share one shape: they change state.subs straight away (so the
   screen updates instantly) and then persist — to this browser, or to the cloud (cloud.js). */
const Local = {
  kind:"local",
  load(){ try{ state.subs=JSON.parse(localStorage.getItem(K)||"[]"); }catch(e){ state.subs=[]; }
          try{ state.joined=!!JSON.parse(localStorage.getItem(KS)||"{}").joined; }catch(e){} },
  persist(){ try{ localStorage.setItem(K, JSON.stringify(state.subs)); return true; }catch(e){ return false; } },
  add(rec){ state.subs.push(rec); if(!this.persist()){ state.subs.pop(); return false; } return true; },
  addMany(recs){ state.subs.push(...recs); return this.persist(); },
  update(s, patch){ Object.assign(s, patch); this.persist(); },
  removeIds(ids){ const set=new Set(ids); state.subs=state.subs.filter(x=>!set.has(x.id)); this.persist(); },
  saveSettings(){ try{ localStorage.setItem(KS, JSON.stringify({joined:state.joined})); }catch(e){} }
};
const newId = () => "o"+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
let store = Local;

/* ---------- form ---------- */
const PROMO_LABEL = {"Original":"Original","Outright":"Outright","Ohsem Combo":"Ohsem Combo","Ohsem 50%":"Ohsem 50%","Ohsem Trade-In":"Ohsem Trade-In","Promo Bulanan":"Monthly Promo"};
const PROMO_DESC  = {"Original":"No promotion","Outright":"One-time purchase","Ohsem Combo":"RM10 off monthly · save each product separately","Ohsem 50%":"50% for months 1–9","Ohsem Trade-In":"50% for months 1–12"};
const splitPlan = plan => { const m=plan.match(/^(.*) (5\+0|7\+0)$/); return m ? [m[1],m[2]] : [plan,""]; };
const planList = () => { const m=BY_MODEL[state.model]; return (m && m.svcs[state.svc]) || []; };
const current = () => planList().find(p=>p[0]===state.plan) || null;
const planLabel = plan => { const [pr,t]=splitPlan(plan); return (PROMO_LABEL[pr]||pr)+(t?" "+t:""); };
function promoProblem(p, date){
  if(!p || p[3]<0) return "";
  const [, s, e] = NOTES[p[3]]; if(!s || !date) return "";
  if(date < s) return "Starts "+dmy(s);
  if(date > e) return "Ended "+dmy(e);
  return "";
}
const setChecked = (box, val, attr="aria-checked") => box.querySelectorAll("button").forEach(b=>b.setAttribute(attr, b.dataset.v===val?"true":"false"));

function renderCats(){
  const box=$("f-cat"); box.replaceChildren();
  CATS.forEach(c=>{
    const b=el("button","cat"); b.type="button"; b.setAttribute("aria-pressed", c===state.cat?"true":"false");
    const ic=el("span","ic"); ic.innerHTML=svg(CAT_ICON[c]||""); b.append(ic, c);
    b.onclick=()=>{ if(state.cat===c) return; state.cat=c; state.model=""; state.svc=""; state.plan=""; state.q=""; $("f-q").value=""; renderForm(); };
    box.append(b);
  });
}
function renderModels(){
  const box=$("f-models"); box.replaceChildren();
  const q=state.q.trim().toLowerCase();
  const list=Object.values(BY_MODEL).filter(m=>m.cat===state.cat && (!q || (m.model+" "+m.range+" "+m.col).toLowerCase().includes(q)));
  if(!list.length){ box.append(el("div","empty-s","No model matches “"+state.q+"”.")); return; }
  list.forEach(m=>{
    const b=el("button","model"); b.type="button"; b.setAttribute("role","radio"); b.setAttribute("aria-checked", m.model===state.model?"true":"false");
    b.append(el("span","rg",m.range), el("span","cd",m.model));
    const vr=el("span","vr");
    if(m.col){ if(SWATCH[m.col]){ const s=el("span","sw"); s.style.background=SWATCH[m.col]; vr.append(s); } vr.append(m.col); }
    vr.append(el("span","tag"+(m.ch==="DST"?" dst":""), m.ch==="DST"?"DST":"ALL"));
    b.append(vr);
    b.onclick=()=>{ if(state.model===m.model) return; const first=!state.model; haptic(10);
      state.model=m.model; const svcs=Object.keys(m.svcs); if(!svcs.includes(state.svc)) state.svc=svcs[0]; state.plan="";
      box.querySelectorAll(".model").forEach(x=>x.setAttribute("aria-checked", x===b?"true":"false"));
      renderPlans(true); renderSaveBar();
      if(first && !REDUCED){ const pb=$("f-plan-body"); pb.classList.remove("reveal"); void pb.offsetWidth; pb.classList.add("reveal"); }
    };
    box.append(b);
  });
}
function renderPlans(animate){
  const m=BY_MODEL[state.model];
  $("f-plan-empty").hidden=!!m; $("f-plan-body").hidden=!m;
  if(!m) return;
  const sv=$("f-svc"); sv.replaceChildren();
  Object.keys(m.svcs).forEach(s=>{ const b=el("button",null,s); b.type="button"; b.dataset.v=s; b.setAttribute("role","radio");
    b.onclick=()=>{ if(state.svc===s) return; state.svc=s; haptic(8); if(!current()) state.plan=""; renderPlans(true); renderSaveBar(); }; sv.append(b); });
  setChecked(sv, state.svc);
  const plans=planList(); if(!current()) state.plan = (plans.find(p=>p[0]==="Original 5+0")||plans[0]||[""])[0];
  const groups=[]; plans.forEach(p=>{ const pr=splitPlan(p[0])[0]; let g=groups.find(x=>x.pr===pr); if(!g){ g={pr,items:[]}; groups.push(g); } g.items.push(p); });
  const box=$("f-plans"); box.replaceChildren();
  const date=$("f-date").value;
  groups.forEach(g=>{
    const wrap=el("div","pgroup"); const h=el("div","ph");
    let desc=PROMO_DESC[g.pr]||""; const n=g.items[0][3];
    if(g.pr==="Promo Bulanan" && n>=0) desc=NOTES[n][0];
    h.append(el("b",null,PROMO_LABEL[g.pr]||g.pr), el("small",null,desc)); wrap.append(h);
    const opts=el("div","popts");
    g.items.forEach(p=>{
      const t=splitPlan(p[0])[1]; const out=isOutright(p[0]); const prob=promoProblem(p,date);
      const b=el("button","popt"+(prob?" off":"")); b.type="button"; b.setAttribute("role","radio"); b.setAttribute("aria-checked", p[0]===state.plan?"true":"false");
      b.append(el("span","tm", t==="5+0"?"5 years":t==="7+0"?"7 years":"One-time"));
      const pr=el("span","pr",rm0(p[1])); if(!out) pr.append(el("small",null," /mo")); b.append(pr);
      b.append(el("span","pv",fmt(p[2])+" PV"));
      if(prob) b.append(el("span","wn",prob));
      b.onclick=()=>{ if(state.plan===p[0]) return; state.plan=p[0]; haptic(10);
        b.closest("#f-plans").querySelectorAll(".popt").forEach(x=>x.setAttribute("aria-checked", x===b?"true":"false")); renderSaveBar(); };
      opts.append(b);
    });
    wrap.append(opts); box.append(wrap);
  });
  if(animate && !REDUCED){ [...box.querySelectorAll(".popt")].forEach((x,i)=>{ x.style.animation="rise .4s var(--ease) both"; x.style.animationDelay=(i*25)+"ms"; }); }
}
let lastBarKey="", lastBarPV=0;
function renderSaveBar(){
  const p=current(), box=$("sb-info"), bar=$("savebar"); box.replaceChildren();
  $("f-save").disabled=!p; bar.classList.toggle("ready", !!p);
  if(!p){ box.append(el("span","sb-empty","Choose a model and plan")); lastBarKey=""; lastBarPV=0; return; }
  const key=state.model+"|"+state.svc+"|"+p[0];
  const num=el("span",null,fmt(p[2])); const a=el("div","a"); a.append(num, el("small",null,"PV")); box.append(a);
  if(key!==lastBarKey){
    if(lastBarPV && lastBarPV!==p[2]) countUp(num, lastBarPV, p[2]);
    if(!REDUCED){ bar.classList.remove("bump"); void bar.offsetWidth; bar.classList.add("bump"); }
  }
  lastBarKey=key; lastBarPV=p[2];
  const m=BY_MODEL[state.model];
  box.append(el("div","b", m.range+" · "+planLabel(p[0])+" · "+(isOutright(p[0])?rm0(p[1]):rm0(p[1])+"/mo")+" · basic "+rm(p[2]*.15)));
  const prob=promoProblem(p,$("f-date").value);
  if(prob) box.append(el("div","w","Promo "+prob.toLowerCase()+" — check with your admin"));
}
function renderForm(){ renderCats(); renderModels(); renderPlans(); renderSaveBar(); setChecked($("f-status"), state.status); }

$("f-q").oninput = e => { state.q=e.target.value; renderModels(); };
$("f-date").oninput = () => { renderPlans(); renderSaveBar(); };
$("f-status").querySelectorAll("button").forEach(b=>b.onclick=()=>{ state.status=b.dataset.v; setChecked($("f-status"), state.status); });
$("f-reset").onclick = () => {
  state.model=""; state.svc=""; state.plan=""; state.status="Pending"; state.q="";
  ["f-cust","f-ct","f-memo","f-q"].forEach(id=>$(id).value=""); $("f-date").value=todayISO();
  renderForm(); window.scrollTo({top:0,behavior:REDUCED?"auto":"smooth"});
};
$("f-save").onclick = e => {
  const p=current(); if(!p) return; const m=BY_MODEL[state.model];
  saveFx(e);
  const beforeMonth=state.month, beforePV=calc(state.month).tot;
  const rec = { id:newId(), date:$("f-date").value || todayISO(), cust:$("f-cust").value.trim(), ct:$("f-ct").value.trim().toUpperCase(), memo:$("f-memo").value.trim(),
    model:m.model, cat:m.cat, range:m.range, svc:state.svc, plan:p[0], price:p[1], pv:p[2], status:state.status, created:Date.now() };
  if(!store.add(rec)){ toast("Order not saved","Browser storage is full. Delete some old orders or make a backup first.",false); return; }
  const who = rec.cust ? rec.cust+"'s order" : rec.range;
  if(rec.status==="Lulus"){
    const after = beforePV + (ymOf(rec.date)===beforeMonth ? rec.pv : 0);
    if(ymOf(rec.date)===beforeMonth && levelOf(after) > levelOf(beforePV)){ confetti(); toast(LEVELS[levelOf(after)][1]+" unlocked!", who+" took you to "+fmt(after)+" PV this month.", true); }
    else toast(pick(["Let's go! +","Boom! +","Nice one! +","Another one! +"])+fmt(rec.pv)+" PV", who+" is in for "+ymLabel(ymOf(rec.date))+". "+pick(["Keep it going!","On to the next!","Momentum is everything!"]), true);
  } else if(rec.status==="Pending") toast("Order saved", who+" is pending. "+fmt(rec.pv)+" PV counts once approved.", true);
  else toast("Order saved", who+" was saved as cancelled and isn't counted.", true);
  ["f-cust","f-ct","f-memo"].forEach(id=>$(id).value="");
  if(ymOf(rec.date)!==state.month) state.month=ymOf(rec.date);
  renderAll();
};
function saveFx(e){
  const b=$("f-save"); haptic([12,40,18]);
  if(!REDUCED){ const r=b.getBoundingClientRect(), d=Math.max(r.width,r.height), x=(e&&e.clientX?e.clientX-r.left:r.width/2)-d/2, y=(e&&e.clientY?e.clientY-r.top:r.height/2)-d/2;
    const rp=el("span","ripple"); rp.style.cssText="width:"+d+"px;height:"+d+"px;left:"+x+"px;top:"+y+"px"; b.append(rp); setTimeout(()=>rp.remove(),650); }
  b.classList.add("done"); b.firstChild.textContent="Saved ✓";
  clearTimeout(saveFx.t); saveFx.t=setTimeout(()=>{ b.classList.remove("done"); b.firstChild.textContent="Save order"; },1300);
}

/* ---------- toast / confetti ---------- */
let toastTimer=null;
function toast(title, detail, ok){
  const b=$("toast"); b.classList.toggle("bad", !ok);
  $("toast-t").textContent=title; $("toast-d").textContent=detail;
  b.classList.remove("show"); void b.offsetWidth; b.classList.add("show");
  clearTimeout(toastTimer); toastTimer=setTimeout(()=>b.classList.remove("show"), 3600);
}
$("toast").onclick=()=>$("toast").classList.remove("show");
const pick = arr => arr[Math.floor(Math.random()*arr.length)];
function confetti(){
  if(REDUCED) return;
  const box=el("div","confetti"); box.setAttribute("aria-hidden","true");
  const cols=["#A50034","#E0245E","#FFFFFF","#F5B700","#1B1A1C","#FF9AB8"];
  for(let i=0;i<80;i++){ const p=el("i"); p.style.left=(Math.random()*100)+"vw"; p.style.background=cols[i%cols.length];
    p.style.setProperty("--dx",(Math.random()*160-80)+"px"); p.style.setProperty("--rot",(Math.random()*720-360)+"deg");
    p.style.animationDuration=(1.6+Math.random()*1.4)+"s"; p.style.animationDelay=(Math.random()*.4)+"s"; box.append(p); }
  document.body.append(box); setTimeout(()=>box.remove(), 3600);
}

/* ---------- hero ---------- */
let shownPV=null, shownMonth=null;
function countUp(node, from, to){
  if(REDUCED || from===to){ node.textContent=fmt(to); return; }
  const t0=performance.now(), dur=700;
  const step=t=>{ const k=Math.min(1,(t-t0)/dur), e=1-Math.pow(1-k,3); node.textContent=fmt(from+(to-from)*e); if(k<1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
function nextMilestone(tot){
  const ms=[]; PA.forEach(t=>ms.push([t[0],"the "+rm0(t[2])+" allowance"])); BONUS.slice(1).forEach(t=>ms.push([t[0],"the "+(t[2]*100)+"% bonus rate"]));
  if(state.joined && psfActive(state.month)) PSF.forEach(t=>ms.push([t[0],"the "+rm0(t[2])+" support fund"]));
  if(yeiActive(state.month)) YEI.forEach(t=>ms.push([t[0],"the "+rm0(t[2])+" year-end incentive"]));
  ms.sort((a,b)=>a[0]-b[0]);
  return { next: ms.find(x=>x[0]>tot), prev: [...ms].reverse().find(x=>x[0]<=tot) };
}
function motiLine(tot, togo, hasPending){
  if(tot===0) return hasPending ? "Get those pending orders approved. Let's go!" : "Fresh month, fresh start. Let's get the first one in!";
  if(togo===null) return "Legend status unlocked. Keep it rolling!";
  if(togo<=1500) return "So close! One more push and it's yours.";
  if(togo<=4000) return "You're on fire. Keep the momentum going!";
  return "Let's fight! Every order counts.";
}
function renderHero(){
  $("m-label").textContent = ymLabel(state.month);
  const c=calc(state.month), node=$("t-pv");
  const changed = shownPV!==null && shownMonth===state.month && shownPV!==c.tot;
  if(!changed) node.textContent=fmt(c.tot);
  else { countUp(node, shownPV, c.tot); countUp($("mini-pv"), shownPV, c.tot);
    if(!REDUCED){ const big=node.parentNode, h=document.querySelector(".hero");
      big.classList.remove("pop"); h.classList.remove("glow"); void big.offsetWidth; big.classList.add("pop"); h.classList.add("glow"); } }
  if(!changed) $("mini-pv").textContent=fmt(c.tot);
  $("mini-m").textContent=ymLabel(state.month); $("mini-pay").textContent=rm0(c.payNow);
  shownPV=c.tot; shownMonth=state.month;
  $("t-pay").textContent = rm0(c.payNow);
  $("t-comm").textContent = rm0(c.totalComm)+" total commission";
  const lv=levelOf(c.tot); $("t-badge").className="badge lv-"+lv; $("t-level").textContent=LEVELS[lv][1];
  const {next, prev} = nextMilestone(c.tot);
  const lo = prev?prev[0]:0, hi = next?next[0]:lo;
  const frac = next ? Math.max(0.02, Math.min(1,(c.tot-lo)/(hi-lo))) : 1;
  $("t-bar").style.width = (frac*100)+"%";
  const hasPending = state.subs.some(s=>ymOf(s.date)===state.month && s.status==="Pending");
  if(next){ $("t-togo").textContent = fmt(next[0]-c.tot)+" PV to go"; $("t-hint").textContent = "to unlock "+next[1]; }
  else { $("t-togo").textContent = "Top tier reached"; $("t-hint").textContent = "— every reward this month is unlocked."; }
  $("t-moti").textContent = motiLine(c.tot, next ? next[0]-c.tot : null, hasPending);
}

/* ---------- orders ---------- */
let armed=null, clearArmed=null;
const monthAll = () => state.subs.filter(s=>ymOf(s.date)===state.month);
function renderList(){
  const all = monthAll().sort((a,b)=> (b.date+b.created) > (a.date+a.created) ? 1 : -1);
  $("c-list").textContent = all.length; $("c-list").hidden = !all.length;
  $("l-head").textContent = "Orders · "+ymLabel(state.month);
  $("l-export").hidden = !all.length;
  const clr=$("l-clear"); clr.hidden=!all.length; clr.classList.toggle("armed", clearArmed===state.month);
  clr.textContent = clearArmed===state.month ? "Tap again to delete "+all.length : "Delete month";

  const fb=$("l-filter"); fb.replaceChildren();
  [["all","All"],["Pending","Pending"],["Lulus","Approved"],["Batal","Cancelled"]].forEach(([v,t])=>{
    const n = v==="all" ? all.length : all.filter(s=>s.status===v).length;
    const b=el("button","chip",t); b.type="button"; b.append(el("em",null,String(n))); b.setAttribute("aria-pressed", state.lfilter===v?"true":"false");
    b.onclick=()=>{ state.lfilter=v; renderList(); }; fb.append(b);
  });

  const q=state.lq.trim().toLowerCase();
  const shown = all.filter(s => (state.lfilter==="all" || s.status===state.lfilter) && (!q || [s.cust,s.ct,s.model,s.range,s.memo].join(" ").toLowerCase().includes(q)));
  const box=$("l-items"); box.replaceChildren();
  if(!shown.length){
    const e=el("div","emptybox"); e.append(el("b",null, all.length ? "No orders match" : "No orders for "+ymLabel(state.month)),
      all.length ? "Try a different filter or search." : "Add one in New Order — PV and commission are worked out for you.");
    box.append(e); return;
  }
  shown.forEach(s=>{
    const c=el("div","rec "+s.status);
    const r1=el("div","r1"); r1.append(el("div","who",s.cust||"(no name)"), el("div","pvv",fmt(s.pv)+" PV")); c.append(r1);
    if(s.ct){ const ct=el("div","ct"); ct.append(el("span",null,"CT "), s.ct); c.append(ct); }
    c.append(el("div","meta", dmy(s.date)+" · "+(s.range?s.range+" ":"")+s.model+" · "+s.svc+" · "+planLabel(s.plan)+" · "+(isOutright(s.plan)?rm0(s.price):rm0(s.price)+"/mo")+(s.memo?" · "+s.memo:"")));
    const act=el("div","act");
    const seg=el("div","seg st"); seg.setAttribute("role","radiogroup"); seg.setAttribute("aria-label","Status");
    ["Pending","Lulus","Batal"].forEach(v=>{ const b=el("button",null,STATUS_LABEL[v]); b.type="button"; b.dataset.v=v; b.setAttribute("role","radio");
      b.onclick=()=>setStatus(s,v); seg.append(b); });
    setChecked(seg, s.status);
    const del=el("button","del"+(armed===s.id?" armed":""), armed===s.id?"Confirm":"Delete"); del.type="button";
    del.onclick=()=>{ if(armed!==s.id){ armed=s.id; renderList(); return; } armed=null;
      store.removeIds([s.id]); haptic(15);
      toast("Order deleted", fmt(s.pv)+" PV for "+(s.cust||s.model)+" removed from "+ymLabel(ymOf(s.date))+".", true);
      if(REDUCED){ renderAll(); return; } c.classList.add("out"); setTimeout(renderAll, 340); };
    act.append(seg,del); c.append(act); box.append(c);
  });
}
function setStatus(s, v){
  if(s.status===v) return;
  const was=s.status, beforePV=calc(ymOf(s.date)).tot;
  store.update(s,{status:v}); haptic(10);
  if(v==="Lulus" && was!=="Lulus"){ const after=beforePV+s.pv;
    if(levelOf(after)>levelOf(beforePV)){ confetti(); toast(LEVELS[levelOf(after)][1]+" unlocked!", "You're now at "+fmt(after)+" PV this month.", true); }
    else toast("Approved! +"+fmt(s.pv)+" PV", (s.cust? s.cust+"'s order": s.model)+" now counts. Keep pushing!", true); }
  renderAll();
}
$("l-q").oninput = e => { state.lq=e.target.value; renderList(); };
$("l-clear").onclick = () => {
  if(clearArmed!==state.month){ clearArmed=state.month; renderList(); return; }
  clearArmed=null; const n=monthAll().length, mon=ymLabel(state.month);
  store.removeIds(monthAll().map(s=>s.id));
  toast(n===1?"Order deleted":"All orders deleted", n+(n===1?" order":" orders")+" removed from "+mon+".", true); renderAll();
};
function download(filename, data, type){
  const a=el("a"); a.href=URL.createObjectURL(new Blob([data],{type})); a.download=filename;
  document.body.append(a); a.click(); setTimeout(()=>{ URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
$("l-export").onclick = () => {
  const all = monthAll().sort((a,b)=>a.date<b.date?-1:1);
  const esc = v => { v=String(v??""); return /[",\n]/.test(v) ? '"'+v.replace(/"/g,'""')+'"' : v; };
  const lines=[["Date","Customer","CT Number","Category","Range","Model","Service","Plan","Price (RM)","PV","Status","Notes"].join(",")];
  all.forEach(s=>lines.push([s.date,s.cust,s.ct,s.cat,s.range,s.model,s.svc,planLabel(s.plan),s.price,s.pv,STATUS_LABEL[s.status]||s.status,s.memo].map(esc).join(",")));
  download("orders-pv-"+state.month+".csv", "﻿"+lines.join("\n"), "text/csv");
};
$("d-backup").onclick = () => download("pv-backup-"+todayISO()+".json", JSON.stringify({app:"lgbs-pv",v:1,joined:state.joined,orders:state.subs},null,1), "application/json");
$("d-restore").onchange = async e => {
  const f=e.target.files[0]; e.target.value=""; if(!f) return;
  try{
    const j=JSON.parse(await f.text()); const list=Array.isArray(j)?j:j.orders;
    if(!Array.isArray(list)) throw 0;
    const have=new Set(state.subs.map(s=>s.id)); const add=[];
    list.forEach(r=>{ if(!r || typeof r.pv!=="number" || !r.date || !r.plan) return; if(!r.id) r.id=newId(); if(have.has(r.id)) return; add.push(r); have.add(r.id); });
    store.addMany(add); const added=add.length; toast("Backup restored", added+(added===1?" order":" orders")+" added. Existing orders were kept.", true); renderAll();
  }catch(err){ toast("Couldn't restore", "That file isn't a valid backup.", false); }
};

/* ---------- PV view ---------- */
function line(parent, label, small, amt, cls){
  const d=el("div","line"+(cls?" "+cls:"")); const l=el("div","d",label);
  if(small) l.append(el("small",null,small));
  d.append(l, el("div","a",amt)); parent.append(d);
}
function renderPV(){
  $("pv-title").textContent="Total PV · "+ymLabel(state.month);
  const all=monthAll();
  const sum=st=>all.filter(s=>s.status===st).reduce((a,s)=>a+s.pv,0);
  const cnt=st=>all.filter(s=>s.status===st).length;
  const ord=n=>n+(n===1?" order":" orders");
  const live=all.filter(s=>s.status==="Lulus");
  const rent=live.filter(s=>!isOutright(s.plan)).reduce((a,s)=>a+s.pv,0), out=sum("Lulus")-rent;
  const tiles=$("pv-tiles"); tiles.replaceChildren();
  const tile=(cls,label,val,small)=>{ const t=el("div","tile "+cls); t.append(el("span",null,label), el("b",null,val), el("small",null,small)); tiles.append(t); };
  tile("ok","Approved",fmt(sum("Lulus"))+" PV",ord(cnt("Lulus")));
  tile("warn","Pending",fmt(sum("Pending"))+" PV",ord(cnt("Pending"))+" · counts once approved");
  tile("bad","Cancelled",fmt(sum("Batal"))+" PV",ord(cnt("Batal"))+" · not counted");
  tile("","Rental / Outright",fmt(rent)+" / "+fmt(out),"split of approved PV");
  const cats=$("pv-cats"); cats.replaceChildren();
  const by={}; live.forEach(s=>{ by[s.cat]=(by[s.cat]||0)+s.pv; });
  const rows=Object.entries(by).sort((a,b)=>b[1]-a[1]); const max=rows.length?rows[0][1]:0;
  if(!rows.length) cats.append(el("p","small","No approved orders this month yet."));
  rows.forEach(([c,v])=>{ const r=el("div","catrow"); const t=el("div","t"); const n=el("span"); n.innerHTML=svg(CAT_ICON[c]||""); n.append(c);
    t.append(n, el("b",null,fmt(v)+" PV")); const bar=el("div","bar"); const i=el("i"); i.style.width=(max?v/max*100:0)+"%"; bar.append(i); r.append(t,bar); cats.append(r); });
  const lad=$("pv-levels"); lad.replaceChildren(); const tot=sum("Lulus"), cur=levelOf(tot);
  LEVELS.forEach((l,k)=>{ const r=el("div","lv"+(k<cur?" done":k===cur?" now":"")); r.append(el("span","d"), el("b",null,l[1]), el("span",null, k===0?"0 PV":fmt(l[0])+" PV")); lad.append(r); });
}

/* ---------- commission view ---------- */
function tierTable(box, tiers, val, fmtV, active){
  box.replaceChildren();
  tiers.forEach(t=>{ const tr=el("tr"); if(active && val>=t[0] && val<=t[1]) tr.className="on";
    tr.append(el("td",null, t[1]===Infinity ? fmt(t[0])+" PV and above" : fmt(t[0])+" – "+fmt(t[1])+" PV"), el("td",null,fmtV(t[2]))); box.append(tr); });
}
function renderPay(){
  const c=calc(state.month);
  $("p-title").textContent="Commission · "+ymLabel(state.month);
  $("p-instant").textContent=rm(c.first); $("p-total").textContent=rm(c.totalComm); $("p-def").textContent=rm(c.deferred);
  const box=$("p-lines"); box.replaceChildren();
  box.append(el("div","subhead","Commission"));
  line(box,"Approved PV", c.rows.length+(c.rows.length===1?" approved order":" approved orders"), fmt(c.tot)+" PV");
  line(box,"Basic commission · rental", "Rental PV × 15%", rm(c.basicR));
  line(box,"Basic commission · outright", "Outright PV × 15%", rm(c.basicO));
  line(box,"Bonus commission", "Total PV × "+Math.round(c.bonusRate*100)+"%", rm(c.bonus));
  line(box,"Performance allowance", c.pa? "Tier "+fmt(tierOf(PA,c.tot)[0])+"+ PV" : "Needs at least 5,000 PV", rm(c.pa));
  line(box,"Performance Support Fund", !psfActive(state.month) ? "Oct 2026 – Mar 2027 only" : (!state.joined ? "Turn on eligibility below if it applies" : (c.psf? "7,500+ PV" : "Needs at least 7,500 PV")), rm(c.psf));
  line(box,"Year-End Incentive", !yeiActive(state.month) ? "Dec 2026 – Feb 2027 only" : (c.yei? "Tier "+fmt(tierOf(YEI,c.tot)[0])+"+ PV" : "Needs at least 4,500 PV"), rm(c.yei));
  line(box,"Total commission this month", "Everything above, including the deferred 30%", rm(c.totalComm), "total");
  box.append(el("div","subhead","Payout"));
  line(box,"Instant payout", "70% rental basic + 100% outright basic + bonus + allowance + fund + incentive", rm(c.first));
  line(box,"Instalments from earlier months", "30% of earlier months' rental basic ÷ 23", rm(c.tailsIn));
  line(box,"Deferred from this month", "Paid as "+rm(c.deferred/23)+" a month for 23 months", rm(c.deferred));
  line(box,"Estimated payout this month", "Instant payout + instalments", rm(c.payNow), "total");
  $("p-foot").textContent = "Based on approved orders only. Pending orders count once approved. This is an estimate; refer to your official statement.";
  $("p-joined").checked = state.joined;
  tierTable($("p-bonus"), BONUS, c.tot, v=>Math.round(v*100)+"%", true);
  tierTable($("p-pa"), PA, c.tot, rm0, true);
  tierTable($("p-psf"), PSF, c.tot, rm0, state.joined && psfActive(state.month));
  tierTable($("p-yei"), YEI, c.tot, rm0, yeiActive(state.month));
}
$("p-joined").onchange = e => { state.joined=e.target.checked; store.saveSettings(); renderAll(); };

/* ---------- tabs / month ---------- */
const TABS=["add","list","pv","pay","team"];
const visibleTabs = () => TABS.filter(k=>!$("tab-"+k).hidden);
const haptic = ms => { try{ const ua=navigator.userActivation; if(navigator.vibrate && (!ua || ua.hasBeenActive)) navigator.vibrate(ms); }catch(e){} };
function movePill(){
  const b=$("tab-"+state.tab), pill=$("tab-pill"); if(!b) return;
  pill.style.width=b.offsetWidth+"px"; pill.style.transform="translateX("+(b.offsetLeft-6)+"px)";
}
function stagger(view){
  if(REDUCED) return;
  const kids=[...view.children].filter(c=>!c.hidden && !c.classList.contains("savebar"));
  kids.forEach((c,i)=>{ c.style.setProperty("--i",i); });
  view.classList.remove("stag"); void view.offsetWidth; view.classList.add("stag");
  setTimeout(()=>view.classList.remove("stag"), 900);
}
function setTab(t, opts){
  const prev=state.tab; state.tab=t;
  TABS.forEach(k=>{ $("tab-"+k).setAttribute("aria-selected", k===t?"true":"false"); $("v-"+k).hidden = k!==t; });
  movePill();
  const v=$("v-"+t);
  if(prev!==t && !REDUCED){
    v.classList.remove("in-l","in-r"); void v.offsetWidth;
    v.classList.add(TABS.indexOf(t)>TABS.indexOf(prev)?"in-r":"in-l");
    stagger(v);
    const heroBottom=document.querySelector(".hero").getBoundingClientRect().bottom;
    if(heroBottom<0) window.scrollTo({top:document.querySelector("main").offsetTop-90,behavior:"smooth"});
  }
  if(!(opts&&opts.silent)) haptic(8);
}
document.querySelectorAll(".tabbar button").forEach(b=>b.onclick=()=>{ setTab(b.dataset.t); });
window.addEventListener("resize", movePill);

function changeMonth(k){
  state.month=shiftYm(state.month,k); clearArmed=null; haptic(8);
  const h=document.querySelector(".hero");
  if(REDUCED){ renderAll(); return; }
  h.classList.remove("sw-l","sw-r"); h.classList.add(k>0?"sw-r":"sw-l");
  renderAll();
  requestAnimationFrame(()=>requestAnimationFrame(()=>h.classList.remove("sw-l","sw-r")));
}
$("m-prev").onclick=()=>changeMonth(-1);
$("m-next").onclick=()=>changeMonth(1);

/* ---------- swipe gestures ---------- */
function onSwipe(node, cb, skip){
  let x0=0,y0=0,t0=0,ok=false;
  node.addEventListener("touchstart",e=>{ const t=e.touches[0]; x0=t.clientX; y0=t.clientY; t0=Date.now();
    ok = e.touches.length===1 && !(skip && e.target.closest(skip)); },{passive:true});
  node.addEventListener("touchend",e=>{ if(!ok) return; ok=false; const t=e.changedTouches[0], dx=t.clientX-x0, dy=t.clientY-y0;
    if(Math.abs(dx)>60 && Math.abs(dx)>Math.abs(dy)*1.6 && Date.now()-t0<600) cb(dx<0?1:-1); },{passive:true});
}
onSwipe(document.querySelector(".hero"), changeMonth);
onSwipe(document.querySelector("main"), d=>{ const v=visibleTabs(), i=v.indexOf(state.tab)+d; if(i>=0 && i<v.length) setTab(v[i]); },
  ".cats,.models,.chips,input,.seg,.tiers,.savebar");

/* ---------- compact header on scroll ---------- */
try{
  new IntersectionObserver(([en])=>{ const on=!en.isIntersecting && en.boundingClientRect.top<0; $("mini").classList.toggle("show",on); $("mini").setAttribute("aria-hidden",on?"false":"true"); },
    {threshold:0}).observe(document.querySelector(".hero-main"));
}catch(e){}
function renderAll(){ renderHero(); renderList(); renderPV(); renderPay(); document.dispatchEvent(new Event("pv-render")); }

/* ---------- theme ---------- */
const THEME_KEY="lgbs-theme", root=document.documentElement;
const SUN=svg('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>');
const MOON=svg('<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>');
const themeNow = () => root.getAttribute("data-theme")==="dark" ? "dark" : "light";
function paintTheme(){ const dark=themeNow()==="dark"; $("theme-btn").innerHTML=(dark?SUN:MOON)+"<span class=\"hide-sm\">"+(dark?"Light":"Dark")+"</span>";
  document.querySelector('meta[name=theme-color]').setAttribute("content", dark?"#0F0E10":"#A50034"); }
$("theme-btn").onclick=()=>{ const next=themeNow()==="dark"?"light":"dark"; root.setAttribute("data-theme",next); try{ localStorage.setItem(THEME_KEY,next); }catch(e){} paintTheme(); };
try{ matchMedia("(prefers-color-scheme: dark)").addEventListener("change",e=>{ let saved=null; try{ saved=localStorage.getItem(THEME_KEY); }catch(_){} if(!saved){ root.setAttribute("data-theme",e.matches?"dark":"light"); paintTheme(); } }); }catch(e){}
paintTheme();

/* ---------- boot ---------- */
$("f-date").value = todayISO();
Local.load();
renderForm(); renderAll(); setTab("add",{silent:true});
requestAnimationFrame(movePill);
if(document.fonts && document.fonts.ready) document.fonts.ready.then(movePill);

/* ---------- splash ---------- */
const splash=$("splash");
const hideSplash=()=>{ splash.classList.add("gone"); setTimeout(()=>splash.remove(),600); stagger($("v-add")); movePill(); };
if(REDUCED) splash.remove(); else setTimeout(hideSplash, 550);

/* ---------- share with other agents ---------- */
const APP_URL = "https://stratostakeout-ops.github.io/lg-brandstore-pv/";
const SHARE_TEXT = ((typeof CONFIG!=="undefined" && CONFIG.storeName) || "LG Brand Store")+" PV & Commission Calculator — track your PV and commission. Open and tap Install:";
$("share-url").textContent = APP_URL;
$("share-wa").href = "https://wa.me/?text="+encodeURIComponent(SHARE_TEXT+" "+APP_URL);
/* generic bottom sheet: <div class="sheet-bg"> immediately followed by <div class="sheet"> */
let openSheetEl=null, sheetOpener=null;
function openSheet(sheet, focusEl){
  if(openSheetEl && openSheetEl!==sheet) closeSheet(openSheetEl, true);
  const bg=sheet.previousElementSibling; haptic(8); sheetOpener=document.activeElement;
  bg.hidden=false; sheet.hidden=false; bg.classList.remove("closing"); sheet.classList.remove("closing");
  openSheetEl=sheet; if(focusEl) setTimeout(()=>focusEl.focus({preventScroll:true}), 60);
}
function closeSheet(sheet, instant){
  sheet = sheet || openSheetEl; if(!sheet || sheet.hidden) return;
  const bg=sheet.previousElementSibling; if(openSheetEl===sheet) openSheetEl=null;
  const done=()=>{ bg.hidden=true; sheet.hidden=true; if(!instant && sheetOpener && sheetOpener.focus) sheetOpener.focus({preventScroll:true}); };
  if(REDUCED || instant){ done(); return; }
  bg.classList.add("closing"); sheet.classList.add("closing"); setTimeout(done, 280);
}
function wireSheet(sheet){
  sheet.previousElementSibling.onclick=()=>closeSheet(sheet);
  let y0=0;
  sheet.addEventListener("touchstart",e=>{ y0=e.touches[0].clientY; },{passive:true});
  sheet.addEventListener("touchend",e=>{ if(e.changedTouches[0].clientY-y0>90 && sheet.scrollTop<=0 && !e.target.closest("input,textarea")) closeSheet(sheet); },{passive:true});
}
document.addEventListener("keydown", e=>{ if(e.key==="Escape") closeSheet(); });
wireSheet($("share-sheet"));
$("share-btn").onclick=()=>openSheet($("share-sheet"), $("share-go"));
$("share-close").onclick=()=>closeSheet($("share-sheet"));
$("share-go").onclick=async()=>{
  if(navigator.share){ try{ await navigator.share({title:"LG PV Calculator", text:SHARE_TEXT, url:APP_URL}); }catch(e){} return; }
  $("share-copy").click();
};
$("share-copy").onclick=async()=>{
  let ok=false; try{ await navigator.clipboard.writeText(APP_URL); ok=true; }catch(e){}
  if(!ok){ const t=el("textarea"); t.value=APP_URL; document.body.append(t); t.select(); try{ ok=document.execCommand("copy"); }catch(e){} t.remove(); }
  toast(ok?"Link copied":"Couldn't copy", ok?"Paste it in WhatsApp or Telegram for your agents.":APP_URL, ok); haptic(10);
};

/* ---------- installable app ---------- */
if("serviceWorker" in navigator && (location.protocol==="https:" || location.hostname==="localhost")){
  navigator.serviceWorker.register("sw.js").catch(()=>{});
}
let deferredPrompt=null;
window.addEventListener("beforeinstallprompt", e=>{ e.preventDefault(); deferredPrompt=e; $("install-btn").hidden=false; });
$("install-btn").onclick=async()=>{ if(!deferredPrompt){ if(isIOS) openIOSGuide(); return; } deferredPrompt.prompt(); try{ await deferredPrompt.userChoice; }catch(e){} deferredPrompt=null; $("install-btn").hidden=true; };
window.addEventListener("appinstalled", ()=>{ $("install-btn").hidden=true; toast("App installed","Find LG PV on your home screen.",true); });
const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
const UA = navigator.userAgent;
const isIOS = /iphone|ipad|ipod/i.test(UA) || (/Macintosh/.test(UA) && navigator.maxTouchPoints>1);
const inApp = /FBAN|FBAV|FB_IAB|Instagram|Line\/|WhatsApp|TikTok|musical_ly|Bytedance|Barcelona|Threads|Messenger|Snapchat|Twitter|MicroMessenger|GSA\//i.test(UA);
let tipOff=false; try{ tipOff=localStorage.getItem("lgbs-iostip")==="1"; }catch(e){}
if(isIOS && !standalone){
  $("install-btn").hidden=false;
  if(!tipOff) $("ios-tip").hidden=false;
  if(/CriOS|EdgiOS|FxiOS/.test(UA)) $("ios-where").innerHTML="In Chrome it's the Share icon at the top right, next to the address bar.";
  $("ios-inapp").hidden=!inApp;
}
wireSheet($("ios-sheet"));
function openIOSGuide(){ openSheet($("ios-sheet"), $("ios-close")); }
$("ios-close").onclick=()=>closeSheet($("ios-sheet"));
$("ios-copy").onclick=async()=>{ try{ await navigator.clipboard.writeText(location.href); toast("Link copied","Paste it into Safari.",true); }catch(e){ prompt("Copy this link:", location.href); } };
$("ios-tip").querySelector("span").onclick=openIOSGuide;
$("ios-x").onclick=()=>{ $("ios-tip").hidden=true; try{ localStorage.setItem("lgbs-iostip","1"); }catch(e){} };

/* ---------- API for cloud.js (accounts, sync, team) ---------- */
window.PVApp = {
  state, renderAll, renderForm, toast, haptic, confetti, setTab, movePill, stagger,
  openSheet, closeSheet, wireSheet, el, svg, fmt, rm, rm0, ymLabel, ymOf, dmy, shiftYm, todayISO, newId,
  calcFor, levelOf, LEVELS, planLabel, isOutright, STATUS_LABEL, CAT_ICON, APP_URL, REDUCED,
  Local, getStore: () => store,
  setStore(s){ store = s; renderAll(); }
};
document.dispatchEvent(new Event("pvapp-ready"));
})();
