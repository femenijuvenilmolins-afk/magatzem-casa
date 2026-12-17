import {initializeApp} from 'https://www.gstatic.com/firebasejs/12.7.0/firebase-app.js';
import {initializeAuth,browserPopupRedirectResolver,browserLocalPersistence,GoogleAuthProvider,onAuthStateChanged,signInWithPopup,signOut} from 'https://www.gstatic.com/firebasejs/12.7.0/firebase-auth.js';
import {initializeFirestore,collection,doc,runTransaction,onSnapshot,getDocFromServer} from 'https://www.gstatic.com/firebasejs/12.7.0/firebase-firestore.js';
import {seedState,nextRevision,parseState,receiptKey} from './sync-core.mjs';
import {mountReceiptInbox} from './receipt-inbox-ui.mjs';
const a=window.MagatzemAdapter;
const modeKey='magatzem-casa-cloud-mode-v1';
const readMode=()=>{try{return localStorage.getItem(modeKey)==='1';}catch{return false;}};
const setMode=v=>{try{if(v)localStorage.setItem(modeKey,'1');else localStorage.removeItem(modeKey);}catch{}};
const app=initializeApp({apiKey:'AIzaSyAPAyjEnIOfaoki828G3tmmSdZpIfFPD68',authDomain:'magatzem-casa-privat.firebaseapp.com',projectId:'magatzem-casa-privat',appId:'1:178140419924:web:8c545eed441b0f35729ac1'},'magatzem-privat');
const auth=initializeAuth(app,{persistence:browserLocalPersistence,popupRedirectResolver:browserPopupRedirectResolver});
const fs=initializeFirestore(app,{experimentalAutoDetectLongPolling:true});
const provider=new GoogleAuthProvider();
provider.setCustomParameters({prompt:'select_account'});
const msg=document.getElementById('cloudstatus'), login=document.getElementById('cloudlogin'), leave=document.getElementById('cloudlogout');
let stopInbox=null;
let active=readMode(),locked=false,ready=false,confirmed=null,unsub=null,ref=null,epoch=0;
function signal(s){msg.textContent=s;}
function stateUI(){if(!active)document.getElementById("export").disabled=false;login.hidden=!!ref;leave.hidden=!active;leave.disabled=locked;document.getElementById('importbtn').disabled=active;document.getElementById('export').disabled=active&&!confirmed;}
function apply(s){
  if(!s||!Number.isSafeInteger(s.rev)||s.rev<1)throw Error('sync-invalid-state');
  if(confirmed&&s.rev<confirmed.rev)return;
  const data=parseState(s.payload);
  confirmed=s;
  a.apply(data);
  stateUI();
}
function reset(){
 ++epoch;stopInbox?.();stopInbox=null;unsub?.();unsub=null;confirmed=null;ref=null;ready=false;locked=false;
}
const oldBackup=()=>doc(fs,'inventoryImports','baseline-2026-11-14');
const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
async function decodeOriginal(info,uid){
 if(info?.ownerUid!==uid||info?.sourceDate!=='2026-11-14'||!/^[a-f0-9]{64}$/.test(info.sha256)||typeof info.jsonGzipBase64!=='string')throw Error('sync-seed-invalid');
 const zip=Uint8Array.from(atob(info.jsonGzipBase64),c=>c.charCodeAt(0));
 const bytes=await new Response(new Blob([zip]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
 if(await digest(bytes)!==info.sha256)throw Error('sync-seed-invalid');
 const d=parseState(new TextDecoder().decode(bytes));
 if(d.items.length!==30||d.history.length!==6||d.updated!=='2026-11-14')throw Error('sync-seed-invalid');
 return seedState(d);
}
async function initializeInventory(dref,uid){
 const old=await getDocFromServer(dref);
 if(old.exists())return old.data();
 const archived=await getDocFromServer(oldBackup());
 if(!archived.exists())throw Error('sync-seed-missing');
 const initial=await decodeOriginal(archived.data(),uid);
 return runTransaction(fs,async t=>{
   const live=await t.get(dref);
   if(live.exists())return live.data();
   t.set(dref,initial);return initial;
 });
}
function joined(s){signal('Sincronitzat · '+parseState(s.payload).items.length+' productes');}
onAuthStateChanged(auth,async user=>{
 reset();
 active=readMode()||!!user;
 if(!active){a.local();signal('Mode local · aquest navegador');stateUI();return;}
 a.clear();
 if(!user){stateUI();signal('Entra amb Google per veure el Magatzem sincronitzat.');return;}
 if(!user.emailVerified){stateUI();signal('Aquest compte no està verificat per Google.');return;}
 const my=epoch;
 ref=doc(fs,'households',user.uid,'state','current');
 const dref=ref;
 stateUI();signal('Obrint l’inventari privat…');
 try {
  const s=await initializeInventory(dref,user.uid);
  if(my!==epoch)return;
  apply(s);ready=true;joined(s);
  stopInbox=mountReceiptInbox({
   panel:document.getElementById('shopping'),
   subscribe:(onData,onError)=>onSnapshot(collection(fs,'receiptInbox',user.uid,'pending'),{includeMetadataChanges:true},snap=>{
     if(my!==epoch||snap.metadata.fromCache||snap.metadata.hasPendingWrites)return;
     onData(snap.docs.map(d=>({...d.data(),id:d.id})));
   },onError),
   readForReview:window.MagatzemAdapter.readPendingPdf,
   isRegistered:id=>window.MagatzemAdapter.pendingPdfRegistered(id),
   acceptForReview:(file,draft,id)=>window.MagatzemAdapter.pickPendingPdf(file,draft,id)
  });

  unsub=onSnapshot(dref,{includeMetadataChanges:true},snap=>{
   if(my!==epoch)return;
   if(snap.metadata.fromCache||snap.metadata.hasPendingWrites){ready=false;if(!locked)signal('Sense confirmació del servidor · només lectura');return;}
   if(!snap.exists()){ready=false;signal('L’inventari no està disponible · cap canvi desat');return;}
   try{apply(snap.data());ready=true;if(!locked)joined(confirmed);}catch{ready=false;signal('No s’ha pogut validar l’inventari · només lectura');}
  },()=>{ready=false;signal('S’ha perdut l’accés al Magatzem privat.');});
 }catch(e){if(my!==epoch)return;ready=false;signal(e.code==='permission-denied'?'Aquest compte no té accés al Magatzem privat.':'No s’ha pogut obrir l’inventari privat. Torna-ho a provar amb connexió.');}
});
login.addEventListener('click',async ()=>{
 if(locked)return;
 active=true;setMode(true);a.clear();login.disabled=true;stateUI();signal('Obrint Google…');
 try{await signInWithPopup(auth,provider);}
 catch(e){signal(e.code==='auth/popup-blocked'?'El navegador ha bloquejat la finestra de Google. Obre el web al navegador.':'No s’ha pogut iniciar sessió. Torna-ho a provar.');}
 finally{login.disabled=false;}
});
leave.addEventListener('click',async ()=>{
 if(locked)return;
 try{await signOut(auth);setMode(false);reset();active=false;a.local();stateUI();signal('Sessió tancada · mode local');}
 catch{signal('No s’ha pogut tancar la sessió.');}
});
window.addEventListener('offline',()=>{if(active){ready=false;signal('Sense connexió · només lectura');}});
window.addEventListener('online',async ()=>{
 const dref=ref,my=epoch;
 if(!active||!dref||locked)return;
 try{const s=await getDocFromServer(dref);if(my===epoch&&s.exists()){apply(s.data());ready=true;joined(confirmed);}}catch{}
});
window.MagatzemCloud={active:()=>active, blocked:()=>active&&(!ready||locked||navigator.onLine===false),receiptKey,async persist(newData){
 if(!active||!ready||locked||!ref||!confirmed||navigator.onLine===false){if(confirmed)a.apply(parseState(confirmed.payload));return false;}
 const dref=ref, expected=confirmed.rev,my=epoch;
 locked=true;stateUI();signal('Desant el canvi…');
 try {
  const result=await runTransaction(fs,async tx=>{
   const server=await tx.get(dref);
   const v=nextRevision(server.data(),expected,newData);
   tx.set(dref,v);return v;
  });
  if(my!==epoch)return false;
  apply(result);ready=true;joined(confirmed);return true;
 }catch(e){
  if(my!==epoch)return false;
  if(confirmed)a.apply(parseState(confirmed.payload));
  if(e.message==='sync-conflict'){
   try{const s=await getDocFromServer(dref);if(my===epoch&&s.exists()){apply(s.data());ready=true;}}catch{ready=false;}
   signal('Hi havia un canvi en un altre dispositiu. He mantingut la versió més recent; torna a revisar aquest canvi abans de desar-lo.');
  }else if(e.message==='sync-too-large')signal('El magatzem és massa gran per desar aquest canvi. Exporta una còpia i no repeteixis l’acció.');
  else signal('El servidor no ha confirmat el canvi. Revisa l’estoc abans de tornar-lo a registrar.');
  return false;
 }finally{if(my===epoch){locked=false;stateUI();}}
}};
login.disabled=false;stateUI();

