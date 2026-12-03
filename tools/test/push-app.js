// Notifiche ad app chiusa, lato gestionale: registrazione del dispositivo in pushTokens, orari, apertura da notifica, service worker.
const puppeteer=require('./cdp.js'); const {APP,AUTH,FS}=require('./mock-firebase.js'); const fs=require('fs'), path=require('path'), vm=require('vm');
const w=ms=>new Promise(r=>setTimeout(r,ms)); const ok=(n,c,x)=>console.log(c?'PASS':'FAIL',n,c?'':(x||''));
// finto firebase-messaging: restituisce sempre lo stesso "indirizzo" del dispositivo
const MSG=`export const isSupported=async()=>true; export const getMessaging=a=>({a}); export const onMessage=()=>()=>{};
export const getToken=async(m,o)=>{ window.__tokOpt=o; if(!o||!o.vapidKey||!o.serviceWorkerRegistration) throw new Error('opzioni mancanti'); return 'tok-finto-123'; };`;
const D={'lavoratori/w1':{id:'w1',nome:'Mario Rossi',attivo:true,colore:0},'impostazioni/azienda':{id:'azienda',ragione:'Effebi'}};
async function open(b,ruolo,perm,query){const p=await (await b.createBrowserContext()).newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
 await p.setViewport({width:420,height:900,isMobile:true});
 await p.evaluateOnNewDocument((D,ruolo,perm)=>{
   window.Notification=class{constructor(){} static get permission(){return window.__perm;} static async requestPermission(){window.__perm='granted';return 'granted';}}; window.__perm=perm;
   const reg={showNotification:async()=>{}, scope:location.origin+'/'}; Object.defineProperty(navigator,'serviceWorker',{value:{ready:Promise.resolve(reg),register:async()=>reg,getRegistration:async()=>reg,addEventListener(){}}});
   window.__mock={docs:D,user:{uid:'u1',email:'x@esempio.it'}}; window.__mock.docs['utenti/u1']=ruolo==='lavoratore'?{email:'x@esempio.it',ruolo,workerId:'w1'}:{email:'x@esempio.it',ruolo};},D,ruolo,perm);
 await p.setBypassServiceWorker(true); await p.setRequestInterception(true);
 p.on('request',r=>{const u=r.url();const m=/firebase-(app|auth|firestore|messaging)\.js/.exec(u); if(m) r.respond({status:200,contentType:'application/javascript',headers:{'access-control-allow-origin':'*'},body:{app:APP,auth:AUTH,firestore:FS,messaging:MSG}[m[1]]}); else if(/localhost/.test(u)) r.continue(); else r.abort();});
 await p.goto((process.argv[2]||'http://localhost:8080/index.html')+(query||'')); await w(6000); p.errs=errs; return p;}
const tok=p=>p.evaluate(()=>{const k=Object.keys(__mock.docs).filter(k=>k.startsWith('pushTokens/')); return k.map(x=>Object.assign({id:x},__mock.docs[x]));});
const pannello=async p=>{await p.evaluate(()=>{const pn=document.getElementById('npanel'); if(!pn||pn.hidden) document.getElementById('bellBtn').click();}); await w(300); return p.evaluate(()=>{const e=document.querySelector('.np-push'); return e?e.textContent:'';});};
(async()=>{const b=await puppeteer.launch();
 let p=await open(b,'ufficio','granted'), t=await tok(p);
 ok('ufficio con notifiche permesse: dispositivo registrato', t.length===1 && t[0].token==='tok-finto-123' && t[0].uid==='u1' && t[0].ruolo==='ufficio' && JSON.stringify(t[0].ore)==='[16]', JSON.stringify(t));
 ok('chiave VAPID passata a Firebase', await p.evaluate(()=>window.__tokOpt.vapidKey.startsWith('BDTMu7p')));
 ok('nel pannello: «arriva anche con il gestionale chiuso»', /anche con il gestionale chiuso/.test(await pannello(p)));
 if(process.env.OUT) await p.screenshot({path:path.join(process.env.OUT,'push-tel.png')});
 await p.evaluate(()=>document.querySelector('[data-act="prom-ora"][data-h="18"]').click()); await w(800); t=await tok(p);
 ok('cambio orari: aggiornati anche online', t.length===1 && JSON.stringify(t[0].ore)==='[16,18]', JSON.stringify(t));
 ok('nessun errore JavaScript', !p.errs.length, JSON.stringify(p.errs));
 p=await open(b,'ufficio','default'); t=await tok(p);
 ok('notifiche non ancora permesse: nessuna registrazione, invito ad attivarle', t.length===0 && /Attiva notifiche/.test(await pannello(p)));
 await p.evaluate(()=>document.querySelector('[data-act="notif-perm"]').click()); await w(1500); t=await tok(p);
 ok('premuto «Attiva notifiche»: dispositivo registrato', t.length===1);
 p=await open(b,'lavoratore','granted'); t=await tok(p);
 ok('il lavoratore non si registra', t.length===0);
 p=await open(b,'titolare','granted','?giorno=2026-12-04');
 ok('apertura da notifica (?giorno=): Assegna sul giorno', await p.evaluate(()=>document.querySelector('#menu [data-view="assegna"]').getAttribute('aria-selected')==='true' && /4 dicembre/i.test(document.getElementById('app').innerText) && !location.search));
 await b.close();
 // service worker: notifica arrivata da Firebase (solo "data")
 const shown=[], L={}; const self={registration:{scope:'https://x.github.io/g/',showNotification:(t,o)=>{shown.push({t,o});return Promise.resolve();}},addEventListener:(n,f)=>{L[n]=f;},clients:{}};
 vm.runInNewContext(fs.readFileSync(path.resolve(__dirname,'../../sw.js'),'utf8'),{self,caches:{},fetch:()=>{},location:{origin:'https://x.github.io'},URL});
 let wait; L.push({data:{json:()=>({from:'1',data:{title:'Appuntamenti di domani, venerdì 4: 6',body:'Mattina 3',tag:'promemoria-2026-12-03',giorno:'2026-12-04'}})},waitUntil:x=>{wait=x;}}); await wait;
 ok('service worker: mostra la notifica con titolo, testo e collegamento al giorno', shown.length===1 && shown[0].t==='Appuntamenti di domani, venerdì 4: 6' && shown[0].o.tag==='promemoria-2026-12-03' && shown[0].o.data.url==='https://x.github.io/g/?giorno=2026-12-04', JSON.stringify(shown));
 process.exit(0);})().catch(e=>{console.error(e);process.exit(1);});
