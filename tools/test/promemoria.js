// Promemoria appuntamenti del giorno dopo (titolare/ufficio): alle ore scelte compare nella campanella.
const puppeteer=require('./cdp.js'); const {APP,AUTH,FS}=require('./mock-firebase.js');
const w=ms=>new Promise(r=>setTimeout(r,ms)); const ok=(n,c,x)=>console.log(c?'PASS':'FAIL',n,c?'':(x||''));
const J=(id,data,fascia,workerId)=>({id,data,fascia,cliente:'Cliente '+id,via:'Via Roma '+id,durata:60,tipo:'Riparazione',workerId,stato:'da_fare'});
const D={'lavoratori/w1':{id:'w1',nome:'Mario Rossi',attivo:true,colore:0},'impostazioni/azienda':{id:'azienda',ragione:'Effebi'},
 // giovedì 3/12/2026 → venerdì 4: 3 mattina (1 da assegnare), 2 pomeriggio, 1 senza fascia
 'interventi/a1':J('a1','2026-12-04','mattina','w1'),'interventi/a2':J('a2','2026-12-04','mattina','w1'),'interventi/a3':J('a3','2026-12-04','mattina',''),
 'interventi/a4':J('a4','2026-12-04','pomeriggio','w1'),'interventi/a5':J('a5','2026-12-04','pomeriggio','w1'),'interventi/a6':J('a6','2026-12-04','','w1'),
 // sabato 5: 1, lunedì 7: 2
 'interventi/b1':J('b1','2026-12-05','mattina','w1'),'interventi/c1':J('c1','2026-12-07','mattina','w1'),'interventi/c2':J('c2','2026-12-07','pomeriggio','')};
async function open(b,utente,quando,vp,ore){const p=await (await b.createBrowserContext()).newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
 await p.setViewport(vp||{width:420,height:900,isMobile:true});
 await p.evaluateOnNewDocument((D,u,q,ore)=>{const R=Date, off=new R(q).getTime()-R.now();
   class F extends R{constructor(...a){a.length?super(...a):super(R.now()+off);} static now(){return R.now()+off;}} window.Date=F;
   if(ore) localStorage.setItem('effebi-promemoria-ore',JSON.stringify(ore));
   window.__mock={docs:D,user:{uid:'u1',email:'x@esempio.it'}}; window.__mock.docs['utenti/u1']=u;},D,utente,quando,ore);
 await p.setBypassServiceWorker(true); await p.setRequestInterception(true);
 p.on('request',r=>{const u=r.url();const m=/firebase-(app|auth|firestore)\.js/.exec(u); if(m) r.respond({status:200,contentType:'application/javascript',headers:{'access-control-allow-origin':'*'},body:{app:APP,auth:AUTH,firestore:FS}[m[1]]}); else if(/localhost/.test(u)) r.continue(); else r.abort();});
 await p.goto(process.argv[2]||'http://localhost:8080/index.html'); await w(3000); p.errs=errs; return p;}
const bell=p=>p.evaluate(()=>{const pn=document.getElementById('npanel'); if(!pn||pn.hidden) document.getElementById('bellBtn').click();});
const rem=async p=>{await bell(p); await w(200); return p.evaluate(()=>{const e=document.querySelector('.np-item.k-remind'); return e?{title:e.querySelector('strong').textContent,body:e.querySelector('.np-txt>span').textContent,day:e.dataset.day}:null;});};
const shot=(p,n)=>process.env.OUT&&p.screenshot({path:require('path').join(process.env.OUT,n)});
(async()=>{const b=await puppeteer.launch(); const UFF={email:'x@esempio.it',ruolo:'ufficio'};
 let p=await open(b,UFF,'2026-12-03T15:30:00');
 ok('alle 15:30 (orario predefinito 16) nessun promemoria', !(await rem(p)));
 p=await open(b,UFF,'2026-12-03T16:05:00');
 let r=await rem(p);
 ok('alle 16:05 promemoria di domani con il totale', r && /domani, venerdì 4: 6/.test(r.title), JSON.stringify(r));
 ok('mattina, pomeriggio, senza fascia e da assegnare', r && /Mattina 3 · pomeriggio 2 · senza fascia 1 · ⚠ 1 da assegnare/.test(r.body), r&&r.body);
 ok('campanella con notifica nuova', await p.evaluate(()=>!document.getElementById('bellN').hidden && !!document.querySelector('.np-item.k-remind.unread')));
 await shot(p,'prom-tel.png');
 ok('orari 15-18 nel pannello, 16 acceso', await p.evaluate(()=>[...document.querySelectorAll('[data-act="prom-ora"]')].map(x=>x.textContent+(x.classList.contains('on')?'*':'')).join()==='15:00,16:00*,17:00,18:00'));
 await p.evaluate(()=>document.querySelector('[data-act="prom-ora"][data-h="18"]').click()); await w(200);
 ok('scelta salvata (16 e 18)', await p.evaluate(()=>localStorage.getItem('effebi-promemoria-ore'))==='[16,18]');
 await p.evaluate(()=>document.querySelector('.np-item.k-remind').click()); await w(500);
 ok('tocco: apre Assegna sul giorno di domani', await p.evaluate(()=>document.querySelector('#menu [data-view="assegna"]').getAttribute('aria-selected')==='true' && /4 dicembre/i.test(document.getElementById('app').innerText)));
 ok('nessun errore JavaScript', !p.errs.length, JSON.stringify(p.errs));
 p=await open(b,UFF,'2026-12-04T17:10:00',{width:1366,height:860},[15,17]);
 r=await rem(p);
 ok('venerdì: ricorda sabato e lunedì (domenica vuota saltata)', r && /sabato 5 e lunedì 7: 3/.test(r.title) && r.day==='2026-12-05', JSON.stringify(r));
 await shot(p,'prom-pc.png');
 p=await open(b,UFF,'2026-12-03T16:05:00',null,[]);
 ok('nessun orario scelto = promemoria spento', !(await rem(p)));
 p=await open(b,{email:'x@esempio.it',ruolo:'lavoratore',workerId:'w1'},'2026-12-03T16:05:00');
 ok('il lavoratore non lo riceve', !(await rem(p)) && await p.evaluate(()=>!document.querySelector('.np-prom')));
 await b.close(); process.exit(0);})().catch(e=>{console.error(e);process.exit(1);});
