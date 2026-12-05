// «Rimanda i non fatti»: all'orario scelto avviso a titolare/ufficio; con un tocco gli interventi ancora da fare vanno in «Da programmare»
// senza lavoratore, con una nota; il lavoratore riceve un avviso (avvisi/{workerId}).
const puppeteer=require('./cdp.js'); const {APP,AUTH,FS}=require('./mock-firebase.js'); const path=require('path');
const w=ms=>new Promise(r=>setTimeout(r,ms)); const ok=(n,c,x)=>console.log(c?'PASS':'FAIL',n,c?'':(x||''));
const J=(id,data,fascia,workerId,o)=>Object.assign({id,data,fascia,cliente:'Cliente '+id,via:'Via '+id,durata:60,tipo:'Riparazione',workerId,stato:'da_fare'},o);
const D={'lavoratori/w1':{id:'w1',nome:'Mario Rossi',attivo:true,colore:0},'lavoratori/w2':{id:'w2',nome:'Luca Bianchi',attivo:true,colore:1},'impostazioni/azienda':{id:'azienda',ragione:'Effebi'},
 'interventi/o1':J('o1','2026-12-04','mattina','w1'),'interventi/o2':J('o2','2026-12-04','pomeriggio','w2'),'interventi/o3':J('o3','2026-12-04','pomeriggio',''),
 'interventi/i1':J('i1','2026-12-04','pomeriggio','w1',{stato:'in_corso'}),'interventi/f1':J('f1','2026-12-04','mattina','w2',{stato:'fatto'}),
 'interventi/p1':J('p1','2026-12-03','mattina','w1',{noteLavoratore:'manca il pezzo'}),'interventi/d1':J('d1','2026-12-07','mattina','w1')};
async function open(b,utente,quando,vp,extra){const p=await (await b.createBrowserContext()).newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
 await p.setViewport(vp||{width:420,height:900,isMobile:true});
 await p.evaluateOnNewDocument((D,u,q,extra)=>{const R=Date, off=new R(q).getTime()-R.now();
   class F extends R{constructor(...a){a.length?super(...a):super(R.now()+off);} static now(){return R.now()+off;}} window.Date=F;
   window.__mock={docs:Object.assign(JSON.parse(JSON.stringify(D)),extra||{}),user:{uid:'u1',email:'x@esempio.it'}}; window.__mock.docs['utenti/u1']=u;},D,utente,quando,extra);
 await p.setBypassServiceWorker(true); await p.setRequestInterception(true);
 p.on('request',r=>{const u=r.url();const m=/firebase-(app|auth|firestore)\.js/.exec(u); if(m) r.respond({status:200,contentType:'application/javascript',headers:{'access-control-allow-origin':'*'},body:{app:APP,auth:AUTH,firestore:FS}[m[1]]}); else if(/localhost/.test(u)) r.continue(); else r.abort();});
 await p.goto(process.argv[2]||'http://localhost:8080/index.html'); await w(3000); p.errs=errs; return p;}
const bell=p=>p.evaluate(()=>{const pn=document.getElementById('npanel'); if(!pn||pn.hidden) document.getElementById('bellBtn').click();});
const shot=(p,n)=>process.env.OUT&&p.screenshot({path:path.join(process.env.OUT,n)});
(async()=>{const b=await puppeteer.launch(); const UFF={email:'x@esempio.it',ruolo:'ufficio'};
 let p=await open(b,UFF,'2026-12-04T17:30:00');
 await bell(p); await w(300);
 ok('alle 17:30 (orario predefinito 18) nessun avviso', await p.evaluate(()=>!document.querySelector('.np-item.k-rimanda')));
 ok('nel pannello gli orari 17–20, 18 acceso', await p.evaluate(()=>[...document.querySelectorAll('[data-act="rim-ora"]')].map(x=>x.textContent+(x.classList.contains('on')?'*':'')).join()==='17:00,18:00*,19:00,20:00'));
 p=await open(b,UFF,'2026-12-04T18:05:00');
 await bell(p); await w(300);
 const tit=await p.evaluate(()=>{const e=document.querySelector('.np-item.k-rimanda'); return e?e.querySelector('strong').textContent+' | '+e.querySelector('.np-txt>span').textContent:'';});
 ok('alle 18:05 avviso con gli interventi di oggi ancora da fare', /^3 interventi di oggi ancora da fare \| Cliente o1, Cliente o2, Cliente o3 \(\+ 1 dei giorni scorsi\)/.test(tit), tit);
 await shot(p,'rim-avviso.png');
 await p.evaluate(()=>document.querySelector('.np-item.k-rimanda').click()); await w(400);
 const righe=await p.evaluate(()=>[...document.querySelectorAll('#rimOverlay .rim-row')].map(r=>r.querySelector('strong').textContent+(r.querySelector('input').checked?'*':'')));
 ok('elenco: oggi e giorni scorsi, tutti spuntati; niente «in corso», «fatto» o futuri', righe.join()==='Cliente o1*,Cliente o2*,Cliente o3*,Cliente p1*', righe.join());
 await p.evaluate(()=>document.querySelector('#rimOverlay input[data-id="o2"]').click()); await w(200);
 ok('tolta la spunta: il pulsante conta 3', await p.evaluate(()=>/Rimanda \(3\)/.test(document.querySelector('[data-act="rim-ok"]').textContent)));
 await shot(p,'rim-elenco.png');
 await p.evaluate(()=>document.querySelector('[data-act="rim-ok"]').click()); await w(1200);
 const d=await p.evaluate(()=>({o1:__mock.docs['interventi/o1'],o2:__mock.docs['interventi/o2'],p1:__mock.docs['interventi/p1'],i1:__mock.docs['interventi/i1'],av:__mock.docs['avvisi/w1'],av2:__mock.docs['avvisi/w2']}));
 ok('spostati in «Da programmare» senza lavoratore', d.o1.data===''&&d.o1.workerId===''&&d.o1.stato==='da_fare'&&d.p1.data===''&&d.p1.workerId==='', JSON.stringify([d.o1.data,d.o1.workerId,d.p1.data]));
 ok('nota nei giorni precedenti (una riga, con la nota del lavoratore)', d.o1.notePrec==='ven 4 dic – Mario Rossi: non fatto in tempo, rimandato dall’ufficio' && d.p1.notePrec==='gio 3 dic – Mario Rossi: manca il pezzo · non fatto in tempo, rimandato dall’ufficio' && d.p1.noteLavoratore==='', JSON.stringify([d.o1.notePrec,d.p1.notePrec]));
 ok('quello senza spunta e quello in corso non toccati', d.o2.data==='2026-12-04'&&d.o2.workerId==='w2'&&d.i1.data==='2026-12-04'&&d.i1.workerId==='w1');
 ok('avviso per il lavoratore (Mario: 2 interventi), nessuno per Luca', d.av&&d.av.lista.length===2&&/Cliente o1/.test(d.av.lista.map(a=>a.testo).join())&&!d.av2, JSON.stringify(d.av));
 ok('nessun errore JavaScript (ufficio)', !p.errs.length, JSON.stringify(p.errs));
 // il lavoratore
 const av={'avvisi/w1':{lista:[{id:'o1',il:'2026-12-04T17:06:00.000Z',testo:'Riparazione · Cliente o1 (era per 04/12)'}]}};
 p=await open(b,{email:'x@esempio.it',ruolo:'lavoratore',workerId:'w1'},'2026-12-04T18:10:00',null,av);
 await bell(p); await w(300);
 const tw=await p.evaluate(()=>[...document.querySelectorAll('.np-item')].map(e=>e.querySelector('strong').textContent+' | '+e.querySelector('.np-txt>span').textContent).join(' ## '));
 ok('lavoratore: «Intervento rimandato dall’ufficio»', /Intervento rimandato dall’ufficio \| Riparazione · Cliente o1 \(era per 04\/12\) — non è più nella tua lista/.test(tw), tw);
 ok('lavoratore: niente impostazioni orari', await p.evaluate(()=>!document.querySelector('[data-act="rim-ora"]')));
 await shot(p,'rim-lavoratore.png');
 ok('nessun errore JavaScript (lavoratore)', !p.errs.length, JSON.stringify(p.errs));
 // PC: avviso in Panoramica
 p=await open(b,{email:'x@esempio.it',ruolo:'titolare'},'2026-12-04T19:00:00',{width:1366,height:860});
 ok('Panoramica: riga «… ancora da fare» con «Rimanda»', await p.evaluate(()=>[...document.querySelectorAll('.alert')].some(a=>/ancora da fare/.test(a.textContent)&&a.querySelector('[data-act="rim-apri"]'))));
 await p.evaluate(()=>document.querySelector('[data-act="rim-apri"]').click()); await w(400);
 await shot(p,'rim-pc.png');
 await b.close(); process.exit(0);})().catch(e=>{console.error(e);process.exit(1);});
