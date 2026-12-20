// Modello degli accessori nel parco impianti (v70): campo accMod, modulo con caselle + modello, suggerimenti dal catalogo,
// compilazione automatica dal materiale solo se vuoto, scheda dell'ufficio, riquadro del lavoratore, ricerca.
// Uso: python -m http.server 8080 (dalla radice), poi node tools/test/accessori-modello.js http://localhost:8080/index.html
const puppeteer=require('./cdp.js'); const {APP,AUTH,FS}=require('./mock-firebase.js');
const path=require('path'), fs=require('fs');
const OUT=process.env.OUT||path.join(__dirname,'..','..','_test_screens'); try{fs.mkdirSync(OUT,{recursive:true});}catch(e){}
const w=ms=>new Promise(r=>setTimeout(r,ms)); let fails=0; const ok=(n,c,x)=>{ if(!c) fails++; console.log(c?'PASS':'FAIL',n,c?'':(x||'')); };
const pad=n=>String(n).padStart(2,'0');
const day=k=>{const d=new Date(); d.setDate(d.getDate()+k); return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());};
const OGGI=day(0);
const MAT=[{k:'a',c:'D111',d:'COPPIA FOTOCELLULE THEA A15',m:'BFT',q:1},{k:'b',c:'T1',d:'TELECOMANDO MITTO 4 CANALI',m:'BFT',q:1}];
function dati(){
  return {
    'lavoratori/w1':{id:'w1',nome:'Mario Rossi',attivo:true,colore:0},
    'tipi/t3':{id:'t3',nome:'Riparazione',durata:60,prezzo:100},
    'articoli/ar1':{id:'ar1',codice:'D111',descrizione:'COPPIA FOTOCELLULE THEA A15',marca:'BFT',giacenza:3},
    'articoli/ar2':{id:'ar2',codice:'T9',descrizione:'TELECOMANDO PER FOTOCELLULE',marca:'BFT',giacenza:3},
    'clienti/c1':{id:'c1',tipo:'condominio',ragione:'Condominio Aurora',via:'Via Mare 3',citta:'Ascoli',impianti:[
      {id:'i1',codice:'IMP-00001',tipo:'CANCELLO SCORREVOLE',posizione:'Ingresso',acc:['fot']},
      {id:'i2',codice:'IMP-00002',tipo:'CANCELLO SCORREVOLE',posizione:'Pedonale',acc:['fot'],accMod:{fot:'NICE EPM'}},
      {id:'i3',codice:'IMP-00003',tipo:'SBARRA',posizione:'Garage',acc:['lam']}]},
    'interventi/ch1':{id:'ch1',data:day(-1),fascia:'mattina',cliente:'Condominio Aurora',clienteId:'c1',via:'Via Mare 3, Ascoli',tipo:'Riparazione',stato:'fatto',workerId:'w1',creato:'2026-12-20T08:00:00.000Z',impiantoId:'i1',matUsato:MAT,matSyncK:['a','b']},
    'interventi/ch2':{id:'ch2',data:day(-1),fascia:'pomeriggio',cliente:'Condominio Aurora',clienteId:'c1',via:'Via Mare 3, Ascoli',tipo:'Riparazione',stato:'fatto',workerId:'w1',creato:'2026-12-20T08:00:00.000Z',impiantoId:'i2',matUsato:MAT,matSyncK:['a','b']},
    'interventi/a3':{id:'a3',data:OGGI,fascia:'mattina',cliente:'Condominio Aurora',clienteId:'c1',via:'Via Mare 3, Ascoli',tipo:'Riparazione',stato:'da_fare',workerId:'w1',creato:'2026-12-20T08:00:00.000Z',impiantoId:'i3',imp:{c:'IMP-00003',n:'SBARRA – Garage',a:'Lampeggiante'}}
  };
}
async function open(b,utente,D,vp){const p=await (await b.createBrowserContext()).newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); p.on('dialog',d=>d.accept());
 await p.setViewport(vp||{width:1366,height:900});
 await p.evaluateOnNewDocument((D,u)=>{window.__mock={docs:D,user:{uid:'u1',email:'x@esempio.it'}}; window.__mock.docs['utenti/u1']=u;},D,utente);
 await p.setBypassServiceWorker(true); await p.setRequestInterception(true);
 p.on('request',r=>{const u=r.url();const m=/firebase-(app|auth|firestore)\.js/.exec(u); if(m) r.respond({status:200,contentType:'application/javascript',headers:{'access-control-allow-origin':'*'},body:{app:APP,auth:AUTH,firestore:FS}[m[1]]}); else if(/localhost/.test(u)) r.continue(); else r.abort();});
 await p.goto(process.argv[2]||'http://localhost:8080/index.html'); await w(3000); p.errs=errs; return p;}
const fire=(p,s,v,ev)=>p.evaluate((s,v,ev)=>{const e=document.querySelector(s); e.value=v; (ev||['input','change']).forEach(x=>e.dispatchEvent(new Event(x,{bubbles:true})));},s,v,ev);
const click=(p,s)=>p.evaluate(s=>{const e=document.querySelector(s); if(!e) return false; e.click(); return true;},s);
const impDoc=(p,id)=>p.evaluate(id=>window.__mock.docs['clienti/c1'].impianti.find(x=>x.id===id),id);
async function apriMod(p,id){ await p.evaluate(()=>go('impianti')); await w(200); await p.evaluate(id=>{impApri(id);},id); await w(300); await click(p,`#impPan [data-act="ipa-mod"][data-id="${id}"]`); await w(400); }
const spunta=(p,k,on)=>p.evaluate((k,on)=>{const c=document.querySelector(`#impForm input[name="acc"][value="${k}"]`); if(c.checked!==on){c.checked=on; c.dispatchEvent(new Event('change',{bubbles:true}));}},k,on);
const vis=(p,k)=>p.evaluate(k=>getComputedStyle(document.querySelector(`#impForm [name="accMod_${k}"]`)).display!=='none',k);
async function salva(p){ await click(p,'#impForm button[type="submit"]'); await w(700); }

(async()=>{const b=await puppeteer.launch();
 const p=await open(b,{email:'x@esempio.it',ruolo:'titolare'},dati());

 // 4. materiale del lavoro chiuso → modello solo se vuoto
 const i1=await impDoc(p,'i1'), i2=await impDoc(p,'i2');
 ok('lavoro chiuso con «COPPIA FOTOCELLULE THEA A15» → modello compilato dove mancava', i1.accMod&&i1.accMod.fot==='COPPIA FOTOCELLULE THEA A15 (D111)', JSON.stringify(i1));
 ok('impianto con modello già scritto → non cambia', i2.accMod&&i2.accMod.fot==='NICE EPM', JSON.stringify(i2));
 const dj=await p.evaluate(()=>{const o=impDaJob(jobs.find(j=>j.id==='ch1'),1); return {acc:o.acc.join(','), m:o.accMod};});
 ok('«Crea impianto da questo lavoro»: modello delle fotocellule già scritto, telecomando ignorato', dj.acc==='fot'&&dj.m.fot==='COPPIA FOTOCELLULE THEA A15 (D111)'&&Object.keys(dj.m).length===1, JSON.stringify(dj));

 // 7. suggerimenti dal catalogo
 const sg=await p.evaluate(()=>{listArr=[{c:'D111',d:'COPPIA FOTOCELLULE THEA A15',m:'BFT',f:'bft'},{c:'T9',d:'TELECOMANDO PER FOTOCELLULE',m:'BFT',f:'bft'},{c:'L1',d:'LAMPEGGIANTE RADIUS LED',m:'BFT',f:'bft'},{c:'X1',d:'MOTORE DEIMOS',m:'BFT',f:'bft'}];
   return {fot:impAccSugg('fot'), lam:impAccSugg('lam')};});
 ok('datalist: solo articoli dell’accessorio giusto, niente telecomandi', sg.fot.join('|')==='COPPIA FOTOCELLULE THEA A15 (D111)'&&sg.lam.join('|')==='LAMPEGGIANTE RADIUS LED (L1)', JSON.stringify(sg));

 // 3. impianto vecchio senza accMod: si apre e si salva
 await apriMod(p,'i3');
 const f0=await p.evaluate(()=>{const f=document.querySelector('#impPan #impForm'); return f?{campi:[...f.querySelectorAll('.imp-accm')].map(e=>e.name).join(','), dl:[...f.querySelectorAll('#impAccL_fot option')].map(o=>o.value)}:null;});
 ok('modulo: un campo modello per accessorio con i suggerimenti', f0&&f0.campi==='accMod_fot,accMod_lam,accMod_cos,accMod_ric,accMod_sel'&&f0.dl.join('|')==='COPPIA FOTOCELLULE THEA A15 (D111)', JSON.stringify(f0));
 ok('campo visibile solo con la casella spuntata', (await vis(p,'lam'))&&!(await vis(p,'fot')));
 // 1. spunto Fotocellule e scrivo il modello
 await spunta(p,'fot',true); await w(100);
 ok('spunto Fotocellule → compare il campo', await vis(p,'fot'));
 await fire(p,'#impForm [name="accMod_fot"]','BFT THEA A15');
 await p.screenshot({path:path.join(OUT,'accessori-modello-modulo.png')});
 await salva(p);
 let i3=await impDoc(p,'i3');
 ok('salvato: accMod {fot: BFT THEA A15}, lampeggiante senza modello', i3.acc.join(',')==='fot,lam'&&JSON.stringify(i3.accMod)==='{"fot":"BFT THEA A15"}', JSON.stringify(i3));
 await p.evaluate(()=>impApri('i3')); await w(300);
 const sch=await p.evaluate(()=>[...document.querySelectorAll('#impPan .imp-accv span')].map(x=>x.textContent));
 ok('scheda dell’ufficio: «Fotocellule — BFT THEA A15», poi «Lampeggiante»', sch.join('|')==='Fotocellule — BFT THEA A15|Lampeggiante', JSON.stringify(sch));
 await p.screenshot({path:path.join(OUT,'accessori-modello-scheda.png')});
 const a3=await p.evaluate(()=>window.__mock.docs['interventi/a3'].imp);
 ok('riassunto dell’intervento aperto aggiornato con il modello', a3&&a3.a==='Fotocellule · BFT THEA A15, Lampeggiante', JSON.stringify(a3));
 // 6. ricerca
 const rc=await p.evaluate(()=>{impS.q='THEA'; const h=impListHtml(); impS.q=''; return {i3:h.includes('IMP-00003'), i1:h.includes('IMP-00001'), i2:h.includes('IMP-00002')};});
 ok('ricerca «THEA» → trova gli impianti con quelle fotocellule (non quello con NICE EPM)', rc.i3&&rc.i1&&!rc.i2, JSON.stringify(rc));
 // 5. modello con la virgola
 await apriMod(p,'i3'); await fire(p,'#impForm [name="accMod_fot"]','BFT THEA, A15'); await salva(p);
 const tg=await p.evaluate(()=>{const j=jobs.find(x=>x.id==='a3'); const d=document.createElement('div'); d.innerHTML=impWorkerHtml(j); return [...d.querySelectorAll('.imp-wtag')].map(x=>x.textContent);});
 ok('modello con la virgola → etichette del lavoratore giuste', tg.join('|')==='Fotocellule · BFT THEA A15|Lampeggiante', JSON.stringify(tg));
 ok('il modello salvato conserva la virgola', (await impDoc(p,'i3')).accMod.fot==='BFT THEA, A15');
 // 2. tolgo la spunta e salvo
 await apriMod(p,'i3'); await spunta(p,'fot',false); await w(100);
 ok('tolta la spunta → il campo sparisce', !(await vis(p,'fot')));
 await salva(p);
 i3=await impDoc(p,'i3');
 ok('salvato senza Fotocellule → il modello sparisce', i3.acc.join(',')==='lam'&&JSON.stringify(i3.accMod)==='{}', JSON.stringify(i3));
 // allineamento: nessuna scrittura inutile al secondo giro
 const n1=await p.evaluate(()=>(window.__mock.wlog||[]).filter(x=>x.startsWith('interventi/')).length);
 const n=await p.evaluate(()=>impAllineaAperti()); const n2=await p.evaluate(()=>(window.__mock.wlog||[]).filter(x=>x.startsWith('interventi/')).length);
 ok('allineamento: nessun intervento riscritto se il riassunto non cambia', n===0&&n1===n2, n+' '+n1+' '+n2);
 ok('titolare: nessun errore', !p.errs.length, p.errs.join(' | '));
 // telefono: casella e campo uno sotto l'altro
 await p.setViewport({width:412,height:900}); await apriMod(p,'i1'); await w(200);
 const mob=await p.evaluate(()=>{const r=document.querySelector('#impForm input[name="acc"][value="fot"]').closest('.imp-accr'); const c=r.querySelector('.check').getBoundingClientRect(), m=r.querySelector('.imp-accm').getBoundingClientRect(); return {sotto:m.top>=c.bottom-1, w:m.width, val:r.querySelector('.imp-accm').value};});
 ok('telefono: modello sotto la casella, largo e già compilato', mob.sotto&&mob.w>250&&mob.val==='COPPIA FOTOCELLULE THEA A15 (D111)', JSON.stringify(mob));
 await p.screenshot({path:path.join(OUT,'accessori-modello-telefono.png')});
 await p.close();

 // lavoratore: riquadro con il modello
 const D=dati();
 D['interventi/a3'].imp={c:'IMP-00003',n:'SBARRA – Garage',a:'Fotocellule · BFT THEA A15, Lampeggiante'};
 const q=await open(b,{email:'x@esempio.it',ruolo:'lavoratore',workerId:'w1'},D,{width:412,height:900});
 await q.evaluate(()=>{const e=document.querySelector('[data-act="w-open"][data-id="a3"]'); if(e) e.click();}); await w(500);
 const card=await q.evaluate(()=>{const b=document.querySelector('#wOverlay .imp-wbox'); return b?[...b.querySelectorAll('.imp-wtag')].map(x=>x.textContent):null;});
 ok('lavoratore: etichetta «Fotocellule · BFT THEA A15»', card&&card.join('|')==='Fotocellule · BFT THEA A15|Lampeggiante', JSON.stringify(card));
 ok('lavoratore: nessun errore', !q.errs.length, q.errs.join(' | '));
 await b.close(); console.log(fails?`\n${fails} FAIL`:'\nTUTTI PASS'); process.exit(fails?1:0);
})().catch(e=>{console.error(e); process.exit(1);});
