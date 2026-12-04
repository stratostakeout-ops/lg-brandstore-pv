/* =====================================================================
   Accounts, cloud sync and team view (Firebase).
   Without CONFIG.firebase the app keeps working on this phone only.
   ===================================================================== */
const FB = "https://www.gstatic.com/firebasejs/13.4.0/";
const P = window.PVApp;
const $ = id => document.getElementById(id);
const cfg = (typeof CONFIG !== "undefined" && CONFIG.firebase && CONFIG.firebase.apiKey) ? CONFIG.firebase : null;
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const initials = n => (String(n||"?").trim().split(/\s+/).map(w=>w[0]).join("").slice(0,2) || "?").toUpperCase();
const LKEY = "lgbs-orders-v1", INVITE = "lgbs-invite";
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

// Invite links: ...?team=CODE
try{
  const code = new URLSearchParams(location.search).get("team");
  if(code){ localStorage.setItem(INVITE, code.toUpperCase().replace(/[^A-Z0-9]/g,"").slice(0,10));
    history.replaceState(null, "", location.pathname); }
}catch(e){}

const S = { ready:false, user:null, profile:null, team:null, memberOk:null, members:[], orders:{}, online:true, synced:true, busy:"", err:"", mode:"in", migrateAsked:false };
let A, F, auth, db, Cloud;
const unsub = { orders:null, profile:null, team:null, me:null, members:null, mem:{} };
const off = k => { if(unsub[k]){ unsub[k](); unsub[k]=null; } };

P.wireSheet($("acct-sheet")); P.wireSheet($("member-sheet"));
$("acct-btn").onclick = () => { renderAcct(); P.openSheet($("acct-sheet")); };

if(!cfg){ $("acct-btn").hidden = true; }
else boot().catch(e => { console.error(e); $("acct-lbl").textContent = "Offline"; });

async function boot(){
  const [appMod, authMod, fsMod] = await Promise.all([import(FB+"firebase-app.js"), import(FB+"firebase-auth.js"), import(FB+"firebase-firestore.js")]);
  A = authMod; F = fsMod;
  const app = appMod.initializeApp(cfg);
  auth = A.getAuth(app);
  try{ db = F.initializeFirestore(app, { localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }) }); }
  catch(e){ db = F.getFirestore(app); }
  Cloud = makeCloudStore();
  A.getRedirectResult(auth).catch(e => { S.err = authMsg(e); });
  A.onAuthStateChanged(auth, onUser);
  window.addEventListener("online", ()=>{ S.online=true; paintBtn(); });
  window.addEventListener("offline", ()=>{ S.online=false; paintBtn(); });
  S.online = navigator.onLine;
}

/* ---------------- auth ---------------- */
function onUser(u){
  S.ready = true; S.user = u; S.err = ""; S.busy = "";
  ["orders","profile","team","me","members"].forEach(off); Object.keys(unsub.mem).forEach(k=>{ unsub.mem[k](); }); unsub.mem={};
  S.profile=null; S.team=null; S.members=[]; S.orders={}; S.memberOk=null; S.migrateAsked=false; S.syncedName=null;
  if(!u){
    P.Local.load(); P.setStore(P.Local);
    setLeader(false); paintBtn(); renderAcct();
    if(localStorage.getItem(INVITE)){ renderAcct(); P.openSheet($("acct-sheet")); }
    return;
  }
  P.setStore(Cloud);
  P.state.subs = [];
  const uref = F.doc(db,"users",u.uid);
  F.setDoc(uref, { email: u.email || "", lastSeen: F.serverTimestamp() }, { merge:true }).catch(()=>{});
  unsub.profile = F.onSnapshot(uref, snap => {
    const prev = S.profile && S.profile.teamId;
    S.profile = snap.data() || {};
    if(!S.profile.name && (u.displayName || u.email)) F.setDoc(uref, { name: u.displayName || u.email.split("@")[0] }, { merge:true }).catch(()=>{});
    P.state.joined = !!S.profile.joined;
    if(S.profile.teamId && S.profile.name && S.profile.name !== S.syncedName){
      S.syncedName = S.profile.name;
      F.updateDoc(F.doc(db,"teams",S.profile.teamId,"members",u.uid), { name:S.profile.name }).catch(()=>{});
    }
    if(S.profile.teamId !== prev) watchTeam(S.profile.teamId || null);
    paintBtn(); renderAcct(); P.renderAll();
    autoJoin();
  }, e => console.warn("profile", e.code));
  unsub.orders = F.onSnapshot(F.collection(db,"users",u.uid,"orders"), { includeMetadataChanges:true }, snap => {
    S.synced = !snap.metadata.hasPendingWrites;
    P.state.subs = snap.docs.map(d => ({ id:d.id, ...d.data() }));
    P.renderAll(); paintBtn(); maybeAskMigrate();
  }, e => console.warn("orders", e.code));
  paintBtn();
}
const myName = () => (S.profile && S.profile.name) || (S.user && (S.user.displayName || (S.user.email||"").split("@")[0])) || "Agent";

function authMsg(e){
  const c = (e && e.code) || "";
  return ({ "auth/invalid-credential":"Wrong email or password.", "auth/wrong-password":"Wrong email or password.", "auth/user-not-found":"No account with that email. Tap Create account.",
    "auth/email-already-in-use":"That email already has an account. Sign in instead.", "auth/weak-password":"Password needs at least 6 characters.",
    "auth/invalid-email":"That email doesn't look right.", "auth/network-request-failed":"No internet connection.", "auth/too-many-requests":"Too many tries. Wait a minute and try again.",
    "auth/popup-closed-by-user":"", "auth/cancelled-popup-request":"" })[c] ?? "Couldn't sign in. Please try again.";
}
async function googleIn(){
  const prov = new A.GoogleAuthProvider(); prov.setCustomParameters({ prompt:"select_account" });
  S.busy="google"; S.err=""; renderAcct();
  try{ await A.signInWithPopup(auth, prov); }
  catch(e){
    if(e.code==="auth/popup-blocked" || e.code==="auth/operation-not-supported-in-this-environment"){ try{ await A.signInWithRedirect(auth, prov); return; }catch(e2){ e=e2; } }
    S.err = authMsg(e); S.busy=""; renderAcct();
  }
}
async function emailIn(create){
  const email = $("a-email").value.trim(), pw = $("a-pw").value, name = create ? $("a-name").value.trim() : "";
  if(create && !name){ S.err="Please enter your name."; renderAcct(); return; }
  S.busy="email"; S.err=""; renderAcct();
  try{
    if(create){ const cr = await A.createUserWithEmailAndPassword(auth, email, pw); await A.updateProfile(cr.user, { displayName:name });
      await F.setDoc(F.doc(db,"users",cr.user.uid), { name }, { merge:true }); }
    else await A.signInWithEmailAndPassword(auth, email, pw);
  }catch(e){ S.err = authMsg(e); S.busy=""; renderAcct(); }
}
async function resetPw(){
  const email = $("a-email").value.trim();
  if(!email){ S.err="Type your email first, then tap Forgot password."; renderAcct(); return; }
  try{ await A.sendPasswordResetEmail(auth, email); P.toast("Reset email sent","Check "+email+" for a link to set a new password.",true); }
  catch(e){ S.err = authMsg(e); renderAcct(); }
}

/* ---------------- cloud store adapter ---------------- */
function makeCloudStore(){
  const ref = id => F.doc(db,"users",S.user.uid,"orders",id);
  const clean = r => { const o = { ...r }; delete o.id; Object.keys(o).forEach(k => o[k]===undefined && delete o[k]); return o; };
  const fail = e => { console.warn(e); P.toast("Not synced", e && e.code==="permission-denied" ? "Your account can't save this order." : "Please check your connection and try again.", false); };
  const batched = async (items, fn) => { for(let i=0;i<items.length;i+=400){ const b=F.writeBatch(db); items.slice(i,i+400).forEach(x=>fn(b,x)); await b.commit(); } };
  return {
    kind:"cloud",
    add(rec){ P.state.subs.push(rec); F.setDoc(ref(rec.id), clean(rec)).catch(fail); return true; },
    addMany(recs){ P.state.subs.push(...recs); batched(recs, (b,r)=>b.set(ref(r.id), clean(r))).catch(fail); return true; },
    update(s, patch){ Object.assign(s, patch); F.updateDoc(ref(s.id), patch).catch(fail); },
    removeIds(ids){ const set=new Set(ids); P.state.subs = P.state.subs.filter(x=>!set.has(x.id)); batched(ids, (b,id)=>b.delete(ref(id))).catch(fail); },
    saveSettings(){
      F.setDoc(F.doc(db,"users",S.user.uid), { joined:P.state.joined }, { merge:true }).catch(fail);
      const t = S.profile && S.profile.teamId; if(t) F.updateDoc(F.doc(db,"teams",t,"members",S.user.uid), { psf:P.state.joined }).catch(()=>{});
    }
  };
}

/* move orders saved on this phone into the account */
function localOrders(){ try{ return JSON.parse(localStorage.getItem(LKEY)||"[]"); }catch(e){ return []; } }
function maybeAskMigrate(){
  if(S.migrateAsked || !S.user) return;
  const done = localStorage.getItem("lgbs-moved-"+S.user.uid);
  const have = new Set(P.state.subs.map(s=>s.id));
  const pending = localOrders().filter(o => !have.has(o.id));
  if(!done && pending.length){ S.migrateAsked = true; S.migrate = pending.length; renderAcct(); P.openSheet($("acct-sheet")); }
}
function doMigrate(){
  const have = new Set(P.state.subs.map(s=>s.id));
  const list = localOrders().filter(o => !have.has(o.id) && typeof o.pv==="number" && o.date && o.plan).map(o => ({ ...o, id:o.id || P.newId() }));
  Cloud.addMany(list); localStorage.setItem("lgbs-moved-"+S.user.uid,"1"); S.migrate=0;
  P.toast("Orders moved", list.length+(list.length===1?" order is":" orders are")+" now in your account.", true); renderAcct(); P.renderAll();
}

/* ---------------- teams ---------------- */
function watchTeam(teamId){
  ["team","me","members"].forEach(off); Object.keys(unsub.mem).forEach(k=>unsub.mem[k]()); unsub.mem={};
  S.team=null; S.members=[]; S.orders={}; S.memberOk=null; setLeader(false);
  if(!teamId){ renderAcct(); return; }
  unsub.team = F.onSnapshot(F.doc(db,"teams",teamId), snap => {
    S.team = snap.exists() ? { id:teamId, ...snap.data() } : null;
    setLeader(!!S.team && S.team.leaderUid === S.user.uid);
    renderAcct();
  }, e => console.warn("team", e.code));
  unsub.me = F.onSnapshot(F.doc(db,"teams",teamId,"members",S.user.uid), snap => {
    if(snap.metadata.fromCache) return;
    S.memberOk = snap.exists();
    if(!snap.exists() && S.profile && S.profile.teamId===teamId){
      F.setDoc(F.doc(db,"users",S.user.uid), { teamId:null }, { merge:true }).catch(()=>{});
      P.toast("Removed from team", "You're no longer in team "+teamId+". Your orders are still yours.", false);
    }
  }, () => {});
}
function setLeader(on){
  const was = !$("tab-team").hidden;
  $("tab-team").hidden = !on;
  if(was !== on) requestAnimationFrame(P.movePill);
  if(on && !unsub.members){
    unsub.members = F.onSnapshot(F.collection(db,"teams",S.team.id,"members"), snap => {
      S.members = snap.docs.map(d => ({ uid:d.id, ...d.data() }));
      const ids = new Set(S.members.map(m=>m.uid));
      Object.keys(unsub.mem).forEach(uid => { if(!ids.has(uid)){ unsub.mem[uid](); delete unsub.mem[uid]; delete S.orders[uid]; } });
      S.members.forEach(m => { if(!unsub.mem[m.uid]) watchMember(m.uid, 0); });
      queueTeam();
    }, e => console.warn("members", e.code));
  }
  if(!on){ off("members"); Object.keys(unsub.mem).forEach(k=>unsub.mem[k]()); unsub.mem={}; if(P.state.tab==="team") P.setTab("add",{silent:true}); }
  queueTeam();
}
function watchMember(uid, tries){
  unsub.mem[uid] = F.onSnapshot(F.collection(db,"users",uid,"orders"),
    s => { S.orders[uid] = s.docs.map(d=>({ id:d.id, ...d.data() })); queueTeam(); },
    e => {
      S.orders[uid] = S.orders[uid] || []; queueTeam();
      // A new member's access can lag a moment behind their join: try again a few times.
      if(tries < 6) setTimeout(() => { if(unsub.mem[uid] && S.members.some(m=>m.uid===uid)) watchMember(uid, tries+1); }, 1500*(tries+1));
      else console.warn("member orders", uid, e.code);
    });
}
async function joinTeam(raw){
  const code = String(raw||"").toUpperCase().replace(/[^A-Z0-9]/g,"");
  if(code.length < 6){ S.err="Team codes have 6 letters or numbers."; renderAcct(); return false; }
  S.busy="join"; S.err=""; renderAcct();
  try{
    const t = await F.getDoc(F.doc(db,"teams",code));
    if(!t.exists()){ S.err="No team with code "+code+". Check it with your leader."; S.busy=""; renderAcct(); return false; }
    await F.setDoc(F.doc(db,"users",S.user.uid), { teamId:code }, { merge:true });
    await F.setDoc(F.doc(db,"teams",code,"members",S.user.uid), { name:myName(), email:S.user.email||"", psf:!!P.state.joined, joinedAt:F.serverTimestamp() });
    localStorage.removeItem(INVITE); S.busy="";
    P.toast("Joined "+(t.data().name||"the team")+"!", "Your leader can now see your orders and PV.", true); P.confetti();
    return true;
  }catch(e){ console.warn(e); S.err = e.code==="unavailable" ? "You need internet to join a team." : "Couldn't join. Please try again."; S.busy=""; renderAcct(); return false; }
}
function autoJoin(){
  const code = localStorage.getItem(INVITE);
  if(!code || !S.profile || S.busy) return;
  if(S.profile.teamId){ if(S.profile.teamId===code) localStorage.removeItem(INVITE); return; }
  joinTeam(code);
}
async function createTeam(){
  const name = $("t-name").value.trim();
  if(!name){ S.err="Give your team a name."; renderAcct(); return; }
  S.busy="create"; S.err=""; renderAcct();
  for(let tries=0; tries<5; tries++){
    let code=""; const rnd = crypto.getRandomValues(new Uint32Array(6)); rnd.forEach(n => code += CODE_CHARS[n % CODE_CHARS.length]);
    try{
      await F.setDoc(F.doc(db,"teams",code), { name, leaderUid:S.user.uid, leaderName:myName(), createdAt:F.serverTimestamp() });
      await F.setDoc(F.doc(db,"users",S.user.uid), { teamId:code }, { merge:true });
      await F.setDoc(F.doc(db,"teams",code,"members",S.user.uid), { name:myName(), email:S.user.email||"", psf:!!P.state.joined, leader:true, joinedAt:F.serverTimestamp() });
      S.busy=""; P.toast("Team created!", "Share code "+code+" with your agents.", true); P.confetti(); return;
    }catch(e){ if(e.code!=="permission-denied"){ S.err="Couldn't create the team. Check your internet."; break; } }
  }
  S.busy=""; renderAcct();
}
async function leaveTeam(){
  const t = S.profile && S.profile.teamId; if(!t) return;
  try{ await F.deleteDoc(F.doc(db,"teams",t,"members",S.user.uid)); }catch(e){}
  await F.setDoc(F.doc(db,"users",S.user.uid), { teamId:null }, { merge:true }).catch(()=>{});
  P.toast("Left the team", "Your orders stay in your account.", true);
}
async function renameMe(){
  const n = $("p-name").value.trim(); if(!n) return;
  await F.setDoc(F.doc(db,"users",S.user.uid), { name:n }, { merge:true }).catch(()=>{});
  const t = S.profile && S.profile.teamId; if(t) F.updateDoc(F.doc(db,"teams",t,"members",S.user.uid), { name:n }).catch(()=>{});
  P.toast("Name saved", "Your team sees you as "+n+".", true);
}
const inviteText = () => "Join my LG PV team \""+(S.team?S.team.name:"")+"\"! Open "+P.APP_URL+"?team="+S.team.id+" , sign in, and you're in. (Team code: "+S.team.id+")";
async function shareInvite(){
  const text = inviteText();
  if(navigator.share){ try{ await navigator.share({ title:"Join my LG PV team", text }); return; }catch(e){ return; } }
  try{ await navigator.clipboard.writeText(text); P.toast("Invite copied","Paste it in your team chat.",true); }catch(e){ P.toast("Team code", S.team.id, true); }
}

/* ---------------- header button ---------------- */
function paintBtn(){
  const b=$("acct-btn"), av=$("acct-av"), lbl=$("acct-lbl");
  if(!S.ready){ lbl.textContent="…"; return; }
  b.classList.toggle("on", !!S.user);
  if(!S.user){ av.innerHTML = P.svg('<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>'); lbl.textContent="Sign in"; return; }
  const n = myName();
  if(S.user.photoURL){ av.innerHTML=""; const i=document.createElement("img"); i.src=S.user.photoURL; i.alt=""; i.referrerPolicy="no-referrer"; i.onerror=()=>{ av.textContent=initials(n); }; av.append(i); }
  else av.textContent = initials(n);
  lbl.textContent = n.split(" ")[0];
}

/* ---------------- account sheet ---------------- */
const GOOGLE_SVG = '<svg viewBox="0 0 24 24" style="stroke:none"><path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.7z"/><path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1A12 12 0 0 0 12 24z"/><path fill="#FBBC05" d="M5.3 14.3a7.2 7.2 0 0 1 0-4.6V6.6H1.3a12 12 0 0 0 0 10.8z"/><path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.3 6.6l4 3.1c.9-2.9 3.6-4.9 6.7-4.9z"/></svg>';
function renderAcct(){
  const body=$("acct-body"); if(!body) return;
  const busy = k => S.busy===k ? " disabled" : "";
  const spin = (k, t, d) => S.busy===k ? d : t;
  if(!cfg){ body.innerHTML = '<h3>Accounts are off</h3><p class="sub">Orders are saved on this phone only.</p>'; return; }
  if(!S.ready){ body.innerHTML = '<h3>Loading…</h3><p class="sub">Connecting to your account.</p>'; return; }

  if(!S.user){
    const inv = localStorage.getItem(INVITE);
    const create = S.mode==="up";
    body.innerHTML = `
      <h3>${inv ? "Join your team" : "Sign in"}</h3>
      <p class="sub">${inv ? "You've been invited to team <b>"+esc(inv)+"</b>. Sign in and you'll join automatically." : "Sync your orders to your account and join your leader's team. Without signing in, orders stay on this phone only."}</p>
      <button class="btn google" id="a-google" type="button"${busy("google")}>${GOOGLE_SVG}${spin("google","Continue with Google","Opening Google…")}</button>
      <div class="or">or use email</div>
      ${create ? '<label class="fld"><span>Your name</span><input id="a-name" autocomplete="name" placeholder="As your team will see it"></label>' : ""}
      <label class="fld"><span>Email</span><input id="a-email" type="email" autocomplete="email" inputmode="email"></label>
      <label class="fld"><span>Password</span><input id="a-pw" type="password" autocomplete="${create?"new-password":"current-password"}" placeholder="${create?"At least 6 characters":""}"></label>
      <div class="err" role="alert">${esc(S.err)}</div>
      <button class="btn primary full" id="a-go" type="button"${busy("email")}>${spin("email", create?"Create account":"Sign in", "Please wait…")}</button>
      <div style="display:flex;justify-content:space-between;margin-top:6px">
        <button class="linkbtn" id="a-mode" type="button">${create?"I already have an account":"Create account"}</button>
        ${create ? "" : '<button class="linkbtn" id="a-forgot" type="button">Forgot password?</button>'}
      </div>`;
    $("a-google").onclick = googleIn;
    $("a-go").onclick = () => emailIn(create);
    $("a-mode").onclick = () => { S.mode = create ? "in" : "up"; S.err=""; renderAcct(); };
    if($("a-forgot")) $("a-forgot").onclick = resetPw;
    body.querySelectorAll("input").forEach(i => i.addEventListener("keydown", e => { if(e.key==="Enter") $("a-go").click(); }));
    return;
  }

  const n = myName(), t = S.team, lead = t && t.leaderUid===S.user.uid;
  let teamBox;
  if(S.profile && S.profile.teamId && !t){
    teamBox = `<div class="box"><div class="lbl">Team</div><p class="sub" style="margin:0">Loading team ${esc(S.profile.teamId)}…</p></div>`;
  } else if(lead){
    teamBox = `<div class="box"><div class="lbl">Your team <span class="pill-tag">Leader</span></div>
      <b style="font-size:16px">${esc(t.name)}</b>
      <p class="sub" style="margin:2px 0 0">Agents join with this code. ${S.members.length ? S.members.length+(S.members.length===1?" member":" members")+" so far." : ""}</p>
      <div class="codebig">${esc(t.id)}</div>
      <div class="row-btns"><button class="btn primary" id="t-share" type="button" style="flex:1">Send invite</button><button class="btn" id="t-view" type="button" style="flex:1">Open Team tab</button></div></div>`;
  } else if(t){
    teamBox = `<div class="box"><div class="lbl">Your team</div>
      <b style="font-size:16px">${esc(t.name)}</b>
      <p class="sub" style="margin:2px 0 10px">Leader: ${esc(t.leaderName||"—")} · code ${esc(t.id)}. Your leader can see your orders and PV.</p>
      <button class="btn sm danger" id="t-leave" type="button">${S.leaveArmed?"Tap again to leave":"Leave team"}</button></div>`;
  } else {
    teamBox = `<div class="box"><div class="lbl">Join a team</div>
      <p class="sub" style="margin:0 0 10px">Ask your leader for the 6-character team code.</p>
      <div class="inline"><input class="code" id="t-code" maxlength="8" placeholder="ABC123" autocapitalize="characters" autocomplete="off" value="${esc(localStorage.getItem(INVITE)||"")}"><button class="btn primary" id="t-join" type="button"${busy("join")}>${spin("join","Join","Joining…")}</button></div></div>
      <div class="box"><div class="lbl">Are you a leader?</div>
      <p class="sub" style="margin:0 0 10px">Create a team to see every agent's PV and commission in one place.</p>
      <div class="inline"><input id="t-name" maxlength="40" placeholder="Team name" autocomplete="off"><button class="btn" id="t-create" type="button"${busy("create")}>${spin("create","Create","Creating…")}</button></div></div>`;
  }
  const mig = S.migrate ? `<div class="box" style="border-color:var(--red)"><div class="lbl">Orders on this phone</div>
      <p class="sub" style="margin:0 0 10px">${S.migrate} ${S.migrate===1?"order was":"orders were"} saved on this phone before you signed in. Move ${S.migrate===1?"it":"them"} into your account?</p>
      <div class="row-btns"><button class="btn primary" id="m-yes" type="button" style="flex:1">Move to account</button><button class="btn" id="m-no" type="button">Not now</button></div></div>` : "";
  body.innerHTML = `
    <div class="prof"><div class="av">${esc(initials(n))}</div><div style="min-width:0"><b>${esc(n)}</b><span>${esc(S.user.email||"")}</span>
      <div style="font-size:12px;color:var(--ink-3);margin-top:3px"><span class="sync-dot${S.online&&S.synced?"":" off"}"></span>${!S.online?"Offline — changes sync when you're back online":S.synced?"All orders synced":"Syncing…"}</div></div></div>
    ${mig}
    <div class="err" role="alert">${esc(S.err)}</div>
    ${teamBox}
    <div class="box"><div class="lbl">Name shown to your team</div>
      <div class="inline"><input id="p-name" maxlength="40" value="${esc(n)}" autocomplete="name"><button class="btn" id="p-save" type="button">Save</button></div></div>
    <button class="btn ghost full" id="a-out" type="button">Sign out</button>`;
  const on = (id, fn) => { const x=$(id); if(x) x.onclick=fn; };
  on("a-out", () => { A.signOut(auth); P.closeSheet($("acct-sheet")); P.toast("Signed out","Orders on this phone are shown again.",true); });
  on("p-save", renameMe);
  on("t-join", async () => { if(await joinTeam($("t-code").value)) renderAcct(); });
  on("t-create", createTeam);
  on("t-share", shareInvite);
  on("t-view", () => { P.closeSheet($("acct-sheet")); P.setTab("team"); });
  on("t-leave", () => { if(!S.leaveArmed){ S.leaveArmed=true; renderAcct(); setTimeout(()=>{ S.leaveArmed=false; renderAcct(); },4000); return; } S.leaveArmed=false; leaveTeam(); });
  on("m-yes", doMigrate);
  on("m-no", () => { localStorage.setItem("lgbs-moved-"+S.user.uid,"1"); S.migrate=0; renderAcct(); });
  const code=$("t-code"); if(code) code.addEventListener("keydown", e => { if(e.key==="Enter") $("t-join").click(); });
}

/* ---------------- Team tab (leader) ---------------- */
let teamQueued=false;
function queueTeam(){ if(teamQueued) return; teamQueued=true; requestAnimationFrame(()=>{ teamQueued=false; renderTeam(); if(openMember) renderMember(openMember); }); }
document.addEventListener("pv-render", queueTeam);
$("tm-invite").onclick = () => S.team && shareInvite();

function memberStats(m, ym){
  const subs = S.orders[m.uid] || [];
  const c = P.calcFor(subs, ym, !!m.psf);
  const mon = subs.filter(s => P.ymOf(s.date)===ym);
  const pend = mon.filter(s=>s.status==="Pending").reduce((a,s)=>a+s.pv,0);
  return { m, c, mon, pend, loaded: !!S.orders[m.uid] };
}
function renderTeam(){
  if($("tab-team").hidden || !S.team) return;
  const ym = P.state.month;
  $("tm-title").textContent = "Team · "+P.ymLabel(ym);
  const rows = S.members.map(m => memberStats(m, ym)).sort((a,b) => b.c.tot-a.c.tot || b.pend-a.pend || String(a.m.name).localeCompare(b.m.name));
  const sum = f => rows.reduce((a,r)=>a+f(r),0);
  const active = rows.filter(r=>r.mon.length).length;
  const tiles=$("tm-tiles"); tiles.replaceChildren();
  const tile=(cls,label,val,small)=>{ const t=P.el("div","tile "+cls); t.append(P.el("span",null,label), P.el("b",null,val), P.el("small",null,small)); tiles.append(t); };
  tile("hl","Team approved PV", P.fmt(sum(r=>r.c.tot))+" PV", rows.length+(rows.length===1?" agent":" agents")+" · "+active+" with orders this month");
  tile("warn","Pending PV", P.fmt(sum(r=>r.pend)), "waiting for approval");
  tile("","Team commission", P.rm0(sum(r=>r.c.totalComm)), "estimated, all agents");
  $("tm-count").textContent = "· "+S.team.name;
  const list=$("tm-list"); list.replaceChildren();
  if(!rows.length){ const e=P.el("div","emptybox"); e.append(P.el("b",null,"No agents yet"), "Tap Invite and send the code to your agents."); list.append(e); return; }
  const max = Math.max(1, ...rows.map(r=>r.c.tot));
  rows.forEach((r,i) => {
    const b=P.el("button","mem"); b.type="button";
    const lv=P.levelOf(r.c.tot);
    const mid=P.el("div"); const nm=P.el("div","nm"); nm.append(P.el("span",null, r.m.name || r.m.email || "Agent"));
    if(r.m.uid===S.user.uid) nm.append(P.el("span","lvtag","YOU"));
    nm.append(P.el("span","lvtag lv-"+lv, P.LEVELS[lv][1].toUpperCase()));
    mid.append(nm, P.el("div","mt", !r.loaded ? "Loading…" : r.mon.length+(r.mon.length===1?" order":" orders")+(r.pend?" · "+P.fmt(r.pend)+" PV pending":"")));
    const bar=P.el("div","bar"); const fill=P.el("i"); fill.style.width=(r.c.tot/max*100)+"%"; bar.append(fill); mid.append(bar);
    const rt=P.el("div","rt"); rt.append(P.el("b",null,P.fmt(r.c.tot)+" PV"), P.el("span",null,P.rm0(r.c.payNow)+" payout"));
    b.append(P.el("span","rk",String(i+1)), mid, rt);
    b.onclick = () => { openMember=r.m.uid; renderMember(r.m.uid); P.openSheet($("member-sheet")); };
    list.append(b);
  });
}
let openMember=null, removeArmed=false;
function renderMember(uid){
  const m = S.members.find(x=>x.uid===uid); const body=$("member-body");
  if(!m){ body.innerHTML='<h3>Agent left the team</h3>'; return; }
  const ym=P.state.month, r=memberStats(m, ym);
  body.replaceChildren();
  const h=P.el("div","prof"); const av=P.el("div","av",initials(m.name)); const inf=P.el("div"); inf.style.minWidth="0";
  inf.append(P.el("b",null,m.name||"Agent"), P.el("span",null,(m.email||"")+(m.leader?" · Leader":"")));
  h.append(av,inf); body.append(h);
  const tiles=P.el("div","tiles"); const tile=(cls,l,v,s)=>{ const t=P.el("div","tile "+cls); t.append(P.el("span",null,l),P.el("b",null,v),P.el("small",null,s)); tiles.append(t); };
  tile("ok","Approved PV",P.fmt(r.c.tot),P.LEVELS[P.levelOf(r.c.tot)][1]+" level");
  tile("warn","Pending PV",P.fmt(r.pend),"waiting for approval");
  tile("","Est. payout",P.rm0(r.c.payNow),"this month");
  tile("","Total commission",P.rm0(r.c.totalComm),"incl. deferred 30%");
  body.append(tiles);
  body.append(Object.assign(P.el("div","lbl","Orders · "+P.ymLabel(ym))));
  const recs=P.el("div","recs mini-recs");
  const mon=[...r.mon].sort((a,b)=> (b.date+(b.created||0)) > (a.date+(a.created||0)) ? 1 : -1);
  if(!mon.length) recs.append(P.el("p","small","No orders this month."));
  mon.forEach(s => {
    const c=P.el("div","rec "+s.status); const r1=P.el("div","r1"); const who=P.el("div","who",s.cust||"(no name)");
    who.append(P.el("span","st-tag "+s.status, P.STATUS_LABEL[s.status]||s.status)); r1.append(who, P.el("div","pvv",P.fmt(s.pv)+" PV")); c.append(r1);
    if(s.ct){ const ct=P.el("div","ct"); ct.append(P.el("span",null,"CT "), s.ct); c.append(ct); }
    c.append(P.el("div","meta", P.dmy(s.date)+" · "+(s.range?s.range+" ":"")+s.model+" · "+s.svc+" · "+P.planLabel(s.plan)+(s.memo?" · "+s.memo:"")));
    recs.append(c);
  });
  body.append(recs);
  if(m.uid!==S.user.uid){
    const rm=P.el("button","btn sm danger"+(removeArmed?" armed":""), removeArmed?"Tap again to remove "+(m.name||"agent"):"Remove from team"); rm.type="button";
    rm.onclick=async()=>{ if(!removeArmed){ removeArmed=true; renderMember(uid); setTimeout(()=>{ removeArmed=false; if(openMember===uid) renderMember(uid); },4000); return; }
      removeArmed=false;
      try{ await F.deleteDoc(F.doc(db,"teams",S.team.id,"members",uid)); P.toast("Agent removed", (m.name||"The agent")+" is no longer in your team.", true); P.closeSheet($("member-sheet")); }
      catch(e){ P.toast("Couldn't remove", "Please check your connection.", false); } };
    body.append(rm);
  }
  const close=P.el("button","btn ghost full","Close"); close.type="button"; close.style.marginTop="10px"; close.onclick=()=>{ openMember=null; P.closeSheet($("member-sheet")); };
  body.append(close);
}

// expose for debugging in the console only
window.PVCloud = { S };
