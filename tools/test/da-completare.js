// «Da completare»: il lavoratore chiude dicendo che bisogna tornare; l'ufficio lo riprogramma (stesso intervento, niente copie).
const puppeteer=require('./cdp.js'); const {APP,AUTH,FS}=require('./mock-firebase.js');
const w=ms=>new Promise(r=>setTimeout(r,ms)); const ok=(n,c,x)=>console.log(c?'PASS':'FAIL',n,c?'':(x||''));
const pad=n=>String(n).padStart(2,'0'); const day=k=>{const d=new Date(Date.now()-k*864e5);return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());};
const D={'lavoratori/w1':{id:'w1',nome:'Mario Rossi',attivo:true,colore:0},'impostazioni/azienda':{id:'azienda',ragione:'Effebi'},
 'interventi/j1':{id:'j1',data:day(0),cliente:'Anna Ricci',via:'Via Roma 1',durata:60,tipo:'Riparazione',workerId:'w1',stato:'in_corso'},
 'interventi/j2':{id:'j2',data:day(0),cliente:'Bruno Verdi',via:'Via Po 2',durata:60,tipo:'Riparazione',workerId:'w1',stato:'non_fatto',causale:'Cliente assente',esitoDa:'lavoratore'}};
async function open(b,utente){const p=await (await b.createBrowserContext()).newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); p.on('dialog',d=>d.accept());
 await p.setViewport({width:420,height:900,isMobile:true});
 await p.evaluateOnNewDocument((D,u)=>{window.__mock={docs:D,user:{uid:'u1',email:'x@esempio.it'}}; window.__mock.docs['utenti/u1']=u;},D,utente);
 await p.setBypassServiceWorker(true); await p.setRequestInterception(true);
 p.on('request',r=>{const u=r.url();const m=/firebase-(app|auth|firestore)\.js/.exec(u); if(m) r.respond({status:200,contentType:'application/javascript',headers:{'access-control-allow-origin':'*'},body:{app:APP,auth:AUTH,firestore:FS}[m[1]]}); else if(/localhost/.test(u)) r.continue(); else r.abort();});
 await p.goto(process.argv[2]||'http://localhost:8080/index.html'); await w(3000); p.errs=errs; return p;}
const click=(p,sel)=>p.evaluate(s=>{const e=document.querySelector(s); if(!e) return false; e.click(); return true;},sel);
(async()=>{const b=await puppeteer.launch();
 // 1) lavoratore
 let p=await open(b,{email:'x@esempio.it',ruolo:'lavoratore',workerId:'w1'});
 await click(p,'[data-act="w-open"][data-id="j1"]'); await w(500);
 if(process.env.OUT) await p.screenshot({path:require('path').join(process.env.OUT,'dc-lavoratore.png')});
 ok('pulsante «Da completare» per il lavoratore', await click(p,'[data-act="w-dc"][data-id="j1"]')); await w(500);
 await click(p,'[data-act="cp-no"]'); await w(300);
 await p.evaluate(()=>{document.querySelector('[data-act="cp-ore"]').click(); document.querySelector('[data-act="cp-pers"]').click();}); await w(100);
 await click(p,'[data-act="cp-next"]'); await w(300);
 if(process.env.OUT) await p.screenshot({path:require('path').join(process.env.OUT,'dc-foglio.png')});
 await click(p,'[data-act="cp-next"]'); await w(300);
 ok('senza nota non si chiude', await p.evaluate(()=>!document.getElementById('cpOverlay').hidden && cp.step===3 && __mock.docs['interventi/j1'].stato==='in_corso'));
 await p.evaluate(()=>{const t=document.getElementById('cpNote'); t.value='Manca il motore, torno con il ricambio'; t.dispatchEvent(new Event('input',{bubbles:true}));});
 await click(p,'[data-act="cp-next"]'); await w(300); await click(p,'[data-act="cp-ok"]'); await w(1900);
 let j=await p.evaluate(()=>__mock.docs['interventi/j1']);
 ok('salvato «Da completare» con ore e nota', j.stato==='da_completare' && /^ORE=/.test(j.causale||'') && /Manca il motore/.test(j.noteLavoratore||''), JSON.stringify(j));
 ok('nessun errore JavaScript (lavoratore)', !p.errs.length, JSON.stringify(p.errs));
 Object.assign(D, await p.evaluate(()=>__mock.docs));
 // 2) ufficio: riprogramma il «Da completare» e il «Non fatto»
 p=await open(b,{email:'x@esempio.it',ruolo:'ufficio'});
 const txt=await p.evaluate(()=>document.getElementById('app').innerText);
 ok('avviso in Panoramica: da riprogrammare', /da riprogrammare/.test(txt));
 for (const id of ['j1','j2']) {
  await p.evaluate(id=>{const e=document.createElement('button'); e.dataset.act='open-job'; e.dataset.id=id; document.body.appendChild(e); e.click();},id); await w(500);
  if(process.env.OUT&&id==='j1') await p.screenshot({path:require('path').join(process.env.OUT,'dc-ufficio.png')});
  ok('scheda '+id+': pulsante «Riprogramma» (non «Continua un altro giorno»)', await p.evaluate(()=>!!document.querySelector('#overlay [data-act="edit-job"].primary') && !document.querySelector('#overlay [data-act="dup-job"]')));
  await click(p,'#overlay [data-act="edit-job"].primary'); await w(600);
  await p.evaluate(d=>{const i=document.querySelector('#jobForm [name=data]'); i.value=d; document.querySelector('#jobForm').requestSubmit();},day(-1)); await w(900);
 }
 const all=await p.evaluate(()=>__mock.docs);
 const j1=all['interventi/j1'], j2=all['interventi/j2'];
 ok('stesso intervento spostato a domani, «Da fare» e «Da assegnare» (nessuna copia)', j1.data===day(-1) && j1.stato==='da_fare' && !j1.workerId && Object.values(all).filter(d=>d.cliente==='Anna Ricci').length===1, JSON.stringify(j1));
 ok('note del primo giorno conservate (nota + ore)', /Da completare/.test(j1.notePrec||'') && /Manca il motore/.test(j1.notePrec||'') && /Ore:/.test(j1.notePrec||''), j1.notePrec);
 ok('«Non fatto» riprogrammato dall’ufficio e da assegnare', j2.data===day(-1) && j2.stato==='da_fare' && !j2.workerId && /Cliente assente/.test(j2.notePrec||''), JSON.stringify(j2));
 ok('nessun errore JavaScript (ufficio)', !p.errs.length, JSON.stringify(p.errs));
 await b.close(); process.exit(0);})().catch(e=>{console.error(e);process.exit(1);});
