// «Il mio furgone» del lavoratore (v66): righe automatiche dalla chiusura a passi, righe a mano, × con Annulla, Svuota tutto.
// Uso: node tools/test/furgone.js http://localhost:8080/index.html   (schermate in _test_screens/furgone/)
const puppeteer=require('./cdp.js'); const {APP,AUTH,FS}=require('./mock-firebase.js');
const path=require('path'); const fs=require('fs');
const w=ms=>new Promise(r=>setTimeout(r,ms)); let fails=0; const ok=(n,c,x)=>{ if(!c) fails++; console.log(c?'PASS':'FAIL',n,c?'':(x||'')); };
const pad=n=>String(n).padStart(2,'0'); const day=k=>{const d=new Date(Date.now()-k*864e5);return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());};
const OUT=process.env.OUT||path.join(__dirname,'..','..','_test_screens','furgone'); fs.mkdirSync(OUT,{recursive:true});
const URL=process.argv[2]||'http://localhost:8080/index.html';
const D={'lavoratori/w1':{id:'w1',nome:'Mario Rossi',attivo:true,colore:0},'impostazioni/azienda':{id:'azienda',ragione:'Effebi',costoOra:30},
 'catalogo/prodotti-1':{id:'prodotti-1',fonte:'prodotti',parte:1,items:[{c:'D111',d:'FOTOCELLULA BFT THEA A15',m:'BFT'},{c:'M500',d:'TELECOMANDO BFT MITTO B2',m:'BFT'}]},
 'catalogo/info-prodotti':{id:'info-prodotti',fonte:'prodotti',info:true,n:2,parti:1,quando:'2026-12-02T10:00:00.000Z'},
 'articoli/a1':{id:'a1',codice:'D111',descrizione:'FOTOCELLULA BFT THEA A15',prezzo:55,giacenza:3},
 'interventi/j1':{id:'j1',data:day(0),fascia:'mattina',cliente:'Anna Ricci',via:'Via Roma 1',durata:60,tipo:'Riparazione',workerId:'w1',stato:'in_corso'},
 'interventi/j2':{id:'j2',data:day(0),fascia:'pomeriggio',cliente:'Bruno Verdi',via:'Via Po 2',durata:60,tipo:'Riparazione',workerId:'w1',stato:'in_corso'},
 'interventi/j3':{id:'j3',data:day(0),fascia:'pomeriggio',cliente:'Carla Bianchi',via:'Via Po 3',durata:60,tipo:'Manutenzione',workerId:'w1',stato:'da_fare'}};
async function open(b,utente,vp,dark,extra){const p=await (await b.createBrowserContext()).newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); p.on('dialog',d=>d.accept());
 await p.setViewport(Object.assign({isMobile:true},vp||{width:360,height:740}));
 await p.evaluateOnNewDocument((D,u,dark,extra)=>{window.__mock=Object.assign({docs:D,user:{uid:'u1',email:u.email}},extra||{}); window.__mock.docs['utenti/u1']=u; localStorage.setItem('gestionale-tema',dark?'dark':'light');},D,utente,!!dark,extra||null);
 await p.setBypassServiceWorker(true); await p.setRequestInterception(true);
 p.on('request',r=>{const u=r.url();const m=/firebase-(app|auth|firestore)\.js/.exec(u); if(m) r.respond({status:200,contentType:'application/javascript',headers:{'access-control-allow-origin':'*'},body:{app:APP,auth:AUTH,firestore:FS}[m[1]]}); else if(/localhost/.test(u)) r.continue(); else r.abort();});
 await p.goto(URL); await w(3000); p.errs=errs; return p;}
const LAV={email:'mario@esempio.it',ruolo:'lavoratore',workerId:'w1'};
const click=(p,sel)=>p.evaluate(s=>{const e=document.querySelector(s); if(!e) return false; e.click(); return true;},sel);
const type=(p,sel,v)=>p.evaluate((s,v)=>{const e=document.querySelector(s); if(!e) return false; e.focus(); e.value=v; e.dispatchEvent(new Event('input',{bubbles:true})); return true;},sel,v);
const txt=(p,s)=>p.evaluate(s=>((document.querySelector(s)||{}).innerText||''),s);
const shot=(p,n)=>p.screenshot({path:path.join(OUT,n+'.png')});
const doc=p=>p.evaluate(()=>JSON.parse(JSON.stringify(__mock.docs['furgoni/w1']||null)));
const righe=p=>p.evaluate(()=>[...document.querySelectorAll('.fur-row')].map(r=>({q:Number(r.querySelector('.fur-qta b').textContent),d:r.querySelector('strong').textContent,s:(r.querySelector('small:not(.fur-qta small)')||{}).textContent||'',mano:!!r.querySelector('.fur-mano'),sec:r.closest('.fur-list').previousElementSibling.textContent})));
const menuHa=p=>p.evaluate(()=>!!document.querySelector('#menu [data-act="fur-open"]'));
// chiusura a passi con materiale (codici del catalogo e quantità)
async function chiudi(p,id,mat){
 await click(p,`[data-act="w-open"][data-id="${id}"]`); await w(300);
 await click(p,`[data-act="w-fatto"][data-id="${id}"]`); await w(400);
 if(mat.length){ await click(p,'[data-act="cp-yes"]'); await w(400);
  for(const [c,q] of mat){ await type(p,'#cpQ',c); await w(250); await click(p,'[data-act="cp-pick"]'); await w(250); for(let i=1;i<q;i++){ await p.evaluate(c=>{const r=[...document.querySelectorAll('.cp-mat')].find(x=>x.textContent.includes(c)); r.querySelector('[data-act="cp-q"][data-d="1"]').click();},c); await w(120);} }
 } else { await click(p,'[data-act="cp-no"]'); await w(300); }
 if(mat.length){ await click(p,'[data-act="cp-next"]'); await w(300); }
 await click(p,'[data-act="cp-ore"][data-v="1"]'); await click(p,'[data-act="cp-pers"][data-v="1"]'); await w(150);
 await click(p,'[data-act="cp-next"]'); await w(300); await click(p,'[data-act="cp-next"]'); await w(300);
 await click(p,'[data-act="cp-ok"]'); await w(2000);
}
(async()=>{const b=await puppeteer.launch();
 // ===== 1) menu: solo il lavoratore =====
 for(const r of ['ufficio','titolare']){ const u=await open(b,{email:r+'@esempio.it',ruolo:r},{width:1280,height:800});
  ok(r+': nessuna voce «Furgone» nel menu né nella barra', !(await menuHa(u)) && await u.evaluate(()=>!document.querySelector('[data-act="fur-open"]')));
  ok(r+': nessun ascolto di furgoni', await u.evaluate(()=>!__mock.log.some(x=>/furgoni/.test(x[0]))));
  ok(r+': nessun errore JavaScript', !u.errs.length, JSON.stringify(u.errs)); await u.close(); }
 let p=await open(b,LAV);
 ok('lavoratore: «Furgone» nel menu', await menuHa(p));
 ok('lavoratore: «Furgone» nella barra in basso del telefono', await p.evaluate(()=>{const t=document.querySelector('#tabbar [data-act="fur-open"]'); return !!t && /Furgone/.test(t.textContent) && t.getBoundingClientRect().height>0;}));
 ok('una sola lettura del furgone all’avvio', await p.evaluate(()=>__mock.log.filter(x=>/furgoni\/w1/.test(x[0])).length===1));
 ok('pallino nascosto con il furgone vuoto', await p.evaluate(()=>!document.querySelector('#tabbar [data-act="fur-open"] .tb-n')));
 await click(p,'#tabbar [data-act="fur-open"]'); await w(300);
 ok('pagina aperta: «Il mio furgone» + «Niente da ricaricare» + messaggio del furgone vuoto', /Il mio furgone/.test(await txt(p,'#app')) && /Niente da ricaricare/.test(await txt(p,'#app')) && /Il furgone è a posto\. Quando chiudi un intervento, il materiale usato compare qui\./.test(await txt(p,'#app')));
 ok('furgone vuoto: «Svuota tutto» nascosto', await p.evaluate(()=>!document.querySelector('[data-act="fur-clear"]')));
 ok('Furgone selezionato nella barra in basso', await p.evaluate(()=>document.querySelector('#tabbar [data-act="fur-open"]').getAttribute('aria-selected')==='true'));
 await shot(p,'0-vuoto');
 // Indietro di Android
 await p.evaluate(()=>history.back()); await w(400);
 ok('Indietro di Android: torna agli interventi', await p.evaluate(()=>!furOn && !!document.querySelector('[data-act="w-open"]')));
 // ===== 2) righe automatiche =====
 await chiudi(p,'j1',[['D111',2],['M500',1]]);
 let f=await doc(p);
 ok('chiusura con 2 materiali → 2 righe automatiche con il cliente', f && f.righe.length===2 && f.righe.every(r=>r.auto && r.da[0].cliente==='Anna Ricci') && f.righe.find(r=>r.chiave==='D111').q===2 && f.fatti.filter(x=>x.startsWith('j1|')).length===2, JSON.stringify(f));   // v73: fatti = «intervento|riga»
 ok('nessun movimento di magazzino né materiale creati dal furgone', await p.evaluate(()=>!Object.keys(__mock.docs).some(k=>/^(movimenti|materiali)\//.test(k))));
 await chiudi(p,'j2',[['D111',1]]);
 f=await doc(p);
 const foto=f.righe.find(r=>r.chiave==='D111');
 ok('secondo intervento con lo stesso articolo → quantità sommata (3) e 2 clienti', f.righe.length===2 && foto.q===3 && foto.da.map(a=>a.cliente).join(',')==='Anna Ricci,Bruno Verdi', JSON.stringify(foto));
 ok('pallino del menu = 2 righe', await p.evaluate(()=>{const t=document.querySelector('#tabbar [data-act="fur-open"] .tb-n'); return !!t && t.textContent==='2';}));
 // ===== 3) niente doppioni =====
 await p.evaluate(()=>{ const j=jobs.find(j=>j.id==='j2'); furAddJob(j, j.matUsato); }); await w(300);   // v73: stesse righe della chiusura
 f=await doc(p); ok('stesso intervento una seconda volta: non raddoppia (fatti)', f.righe.find(r=>r.chiave==='D111').q===3 && f.fatti.filter(x=>x.startsWith('j2|')).length===1, JSON.stringify(f.righe));
 await chiudi(p,'j3',[]);
 f=await doc(p); ok('intervento senza materiale: righe invariate, niente in fatti', f.righe.length===2 && !f.fatti.some(x=>x.startsWith('j3')));
 await click(p,'#tabbar [data-act="fur-open"]'); await w(300);
 let rr=await righe(p);
 ok('pagina: sezione «Usato negli interventi» con 3 pz e clienti separati da virgola', rr.length===2 && rr.every(r=>/Usato negli interventi/i.test(r.sec)) && rr.some(r=>r.q===3 && r.s==='Anna Ricci, Bruno Verdi'), JSON.stringify(rr));
 ok('pagina: ordine per descrizione', rr[0].d<rr[1].d, JSON.stringify(rr.map(r=>r.d)));
 ok('intestazione «Cose da ricaricare · 2 righe» e «Svuota tutto» visibile', /Cose da ricaricare · 2 righe/.test(await txt(p,'.fur-head')) && await p.evaluate(()=>!!document.querySelector('[data-act="fur-clear"]')));
 ok('360 px: titolo «Il mio furgone» su una riga, accanto a «Svuota tutto»', await p.evaluate(()=>{const t=document.querySelector('.fur-tit'), c=document.querySelector('.fur-clear').getBoundingClientRect(), r=t.getBoundingClientRect(); return r.height<34 && t.scrollWidth<=t.clientWidth+1 && r.right<=c.left;}));
 ok('× rossa almeno 44×44 px', await p.evaluate(()=>[...document.querySelectorAll('.fur-del')].every(x=>{const r=x.getBoundingClientRect(); return r.width>=44 && r.height>=44;})));
 ok('«Aggiungi a mano» alto almeno 54 px', await p.evaluate(()=>document.querySelector('.fur-add').getBoundingClientRect().height>=54));
 // ===== 4) aggiunta a mano =====
 await click(p,'[data-act="fur-add"]'); await w(300);
 ok('foglio «Cosa manca nel furgone?» con le 6 chip frequenti', /Cosa manca nel furgone\?/.test(await txt(p,'#furOv')) && await p.evaluate(()=>document.querySelectorAll('#furOv .fur-chip').length===6));
 ok('«Aggiungi» disattivo con il campo vuoto', await p.evaluate(()=>document.getElementById('furAddOk').disabled));
 await type(p,'#furCosa','x'); await w(100);
 ok('«Aggiungi» disattivo con 1 carattere', await p.evaluate(()=>document.getElementById('furAddOk').disabled));
 await click(p,'[data-act="fur-chip"][data-t="Fascette"]'); await w(100);
 ok('chip «Fascette» riempie il campo e attiva «Aggiungi»', await p.evaluate(()=>document.getElementById('furCosa').value==='Fascette' && !document.getElementById('furAddOk').disabled));
 await click(p,'[data-act="fur-qty"][data-d="1"]'); await click(p,'[data-act="fur-qty"][data-d="1"]'); await click(p,'[data-act="fur-qty"][data-d="-1"]'); await click(p,'[data-act="fur-qty"][data-d="1"]'); await w(100);
 ok('quantità 3 con − / ＋', (await txt(p,'#furQv'))==='3');
 await p.evaluate(()=>render()); await w(150);
 ok('ridisegno dell’app: il foglio resta con «Fascette» e 3', await p.evaluate(()=>document.getElementById('furCosa').value==='Fascette' && document.getElementById('furQv').textContent==='3'));
 await shot(p,'2-aggiungi-a-mano');
 await p.evaluate(()=>{const i=document.getElementById('furCosa'); i.focus(); i.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));}); await w(300);
 rr=await righe(p); const fa=rr.find(r=>r.d==='Fascette');
 ok('Invio = Aggiungi: riga «a mano» Fascette 3 pz nella sezione «Aggiunte a mano»', !!fa && fa.q===3 && fa.mano && /Aggiunte a mano/i.test(fa.sec), JSON.stringify(rr));
 f=await doc(p); ok('salvata come riga a mano (chiave m:fascette)', f.righe.some(r=>r.chiave==='m:fascette' && r.auto===false && r.q===3));
 ok('foglio chiuso dopo l’aggiunta', await p.evaluate(()=>{const o=document.getElementById('furOv'); return !o || o.hidden;}));
 await shot(p,'1-lista');
 // ===== 5) × e Annulla =====
 const idF=f.righe.find(r=>r.chiave==='m:fascette').id;
 await click(p,`[data-act="fur-del"][data-id="${idF}"]`); await w(300);
 ok('× elimina subito la riga, toast «Tolto dal furgone» con «Annulla»', !(await righe(p)).some(r=>r.d==='Fascette') && /Tolto dal furgone/.test(await txt(p,'#toast')) && /Annulla/.test(await txt(p,'#toast')) && !(await doc(p)).righe.some(r=>r.id===idF));
 await click(p,'#toast [data-act="toast-act"]'); await w(300);
 ok('«Annulla» rimette la riga', (await righe(p)).some(r=>r.d==='Fascette' && r.q===3) && (await doc(p)).righe.some(r=>r.id===idF));
 await click(p,`[data-act="fur-del"][data-id="${idF}"]`); await w(5400);
 ok('dopo 5 secondi il toast con «Annulla» sparisce', await p.evaluate(()=>document.getElementById('toast').hidden));
 await click(p,'[data-act="fur-add"]'); await w(200); await click(p,'[data-act="fur-chip"][data-t="Fascette"]'); await click(p,'[data-act="fur-qty"][data-d="1"]'); await click(p,'[data-act="fur-qty"][data-d="1"]'); await click(p,'[data-act="fur-add-ok"]'); await w(300);
 // ===== 7) niente prezzi, 360 px senza sbordi =====
 ok('nessun prezzo nella pagina', await p.evaluate(()=>!/€|prezz|\d+,\d\d\b/i.test(document.getElementById('app').innerText)));
 ok('telefono 360 px: niente scorrimento orizzontale', await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth && [...document.querySelectorAll('.fur-page *')].every(e=>e.getBoundingClientRect().right<=innerWidth+0.5)));
 // ===== 6) Svuota tutto =====
 await click(p,'[data-act="fur-clear"]'); await w(300);
 ok('conferma «Svuotare il furgone?» con il numero di righe', /Svuotare il furgone\?/.test(await txt(p,'#furOv')) && /Le 3 righe vengono cancellate\. Non si può annullare\./.test(await txt(p,'#furOv')));
 await shot(p,'3-svuota-tutto');
 ok('tasti «No» / «Sì, svuota» colorati (rosso pieno su «Sì, svuota»)', await p.evaluate(()=>{const y=getComputedStyle(document.querySelector('[data-act="fur-clear-ok"]')); return y.backgroundColor!=='rgba(0, 0, 0, 0)' && y.color==='rgb(255, 255, 255)';}));
 await click(p,'[data-act="fur-clear-no"]'); await w(200);
 ok('«No»: righe intatte', (await righe(p)).length===3);
 await click(p,'[data-act="fur-clear"]'); await w(200); await click(p,'[data-act="fur-clear-ok"]'); await w(300);
 f=await doc(p);
 ok('«Sì, svuota»: lista vuota con il messaggio, fatti conservati', !(await righe(p)).length && /Il furgone è a posto/.test(await txt(p,'#app')) && f.righe.length===0 && ['j1','j2'].every(x=>f.fatti.some(y=>y.startsWith(x+'|'))));
 ok('nessun errore JavaScript (lavoratore)', !p.errs.length, JSON.stringify(p.errs));
 // ===== tema scuro, telefono grande + permesso negato =====
 const q=await open(b,LAV,{width:412,height:915},true,{denySet:['furgoni']});
 await click(q,'#tabbar [data-act="fur-open"]'); await w(300);
 await click(q,'[data-act="fur-add"]'); await w(200); await type(q,'#furCosa','Silicone trasparente'); await click(q,'[data-act="fur-add-ok"]'); await w(400);
 ok('permesso negato: toast «Furgone non salvato: permesso negato (regole Firestore da aggiornare)»', /Furgone non salvato: permesso negato \(regole Firestore da aggiornare\)/.test(await txt(q,'#toast')));
 await shot(q,'scuro-412');
 ok('tema scuro 412 px: niente scorrimento orizzontale', await q.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 ok('nessun errore JavaScript (tema scuro)', !q.errs.length, JSON.stringify(q.errs));
 console.log('Schermate in', OUT);
 await b.close(); process.exit(fails?1:0);})().catch(e=>{console.error(e);process.exit(1);});
