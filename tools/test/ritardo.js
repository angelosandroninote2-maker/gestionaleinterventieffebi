// Finder: filtro «⏱ In ritardo (oltre 3 gg)» (v67): creati da più di GIORNI_RITARDO giorni, da fare, senza lavoratore e senza data.
// Badge rosso «In ritardo da N gg» prima di Urgente, striscia rossa, ordine dal più vecchio, Azzera filtri; il lavoratore non vede niente.
// Uso: python -m http.server 8080 (dalla radice), poi node tools/test/ritardo.js http://localhost:8080/index.html
const puppeteer=require('./cdp.js'); const {APP,AUTH,FS}=require('./mock-firebase.js');
const w=ms=>new Promise(r=>setTimeout(r,ms)); let fails=0; const ok=(n,c,x)=>{ if(!c) fails++; console.log(c?'PASS':'FAIL',n,c?'':(x||'')); };
const fa=n=>{const d=new Date(); d.setDate(d.getDate()-n); d.setHours(10,0,0,0); return d.toISOString();};
const day=n=>{const d=new Date(); d.setDate(d.getDate()+n); return new Date(d.getTime()-d.getTimezoneOffset()*6e4).toISOString().slice(0,10);};
const docs=()=>({
 'lavoratori/w1':{id:'w1',nome:'Mario Rossi',attivo:true,colore:0},
 'interventi/a':{id:'a',data:'',fascia:'mattina',cliente:'BELVEDERE',tipo:'Riparazione',stato:'da_fare',workerId:'',creato:fa(19),priorita:'urgente'},
 'interventi/b':{id:'b',data:'',fascia:'pomeriggio',cliente:'MONTECANTINO',tipo:'Riparazione',stato:'da_fare',workerId:'',creato:fa(5)},
 'interventi/c':{id:'c',data:'',fascia:'mattina',cliente:'AC LOG',tipo:'Sopralluogo',stato:'da_fare',workerId:'',creato:fa(3)},
 'interventi/d':{id:'d',data:'',fascia:'mattina',cliente:'ASSEGNATO',tipo:'Riparazione',stato:'da_fare',workerId:'w1',creato:fa(10)},
 'interventi/e':{id:'e',data:day(2),fascia:'mattina',cliente:'PROGRAMMATO',tipo:'Riparazione',stato:'da_fare',workerId:'',creato:fa(10)},
 'interventi/f':{id:'f',data:'',fascia:'mattina',cliente:'NONFATTO',tipo:'Riparazione',stato:'non_fatto',workerId:'',creato:fa(10)},
 'interventi/g':{id:'g',data:'',fascia:'mattina',cliente:'COMPLETARE',tipo:'Riparazione',stato:'da_completare',workerId:'',creato:fa(10)}});
async function open(b,utente,D){const p=await (await b.createBrowserContext()).newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); p.on('dialog',d=>d.accept());
 await p.setViewport({width:1366,height:900});
 await p.evaluateOnNewDocument((D,u)=>{window.__mock={docs:D,user:{uid:'u1',email:'x@esempio.it'}}; window.__mock.docs['utenti/u1']=u;},D,utente);
 await p.setBypassServiceWorker(true); await p.setRequestInterception(true);
 p.on('request',r=>{const u=r.url();const m=/firebase-(app|auth|firestore)\.js/.exec(u); if(m) r.respond({status:200,contentType:'application/javascript',headers:{'access-control-allow-origin':'*'},body:{app:APP,auth:AUTH,firestore:FS}[m[1]]}); else if(/localhost/.test(u)) r.continue(); else r.abort();});
 await p.goto(process.argv[2]||'http://localhost:8080/index.html'); await w(3000); p.errs=errs; return p;}
const setSel=(p,s,v)=>p.evaluate((s,v)=>{const e=document.querySelector(s); e.value=v; e.dispatchEvent(new Event('change',{bubbles:true})); e.dispatchEvent(new Event('input',{bubbles:true}));},s,v);
const rows=p=>p.evaluate(()=>[...document.querySelectorAll('#listPanel .row')].map(r=>({t:r.innerText.replace(/\s+/g,' '),late:r.classList.contains('late'),strip:getComputedStyle(r,'::before').backgroundColor})));
(async()=>{const b=await puppeteer.launch();
 for (const ruolo of ['titolare','ufficio']) {
  const p=await open(b,{email:'x@esempio.it',ruolo},docs());
  await p.evaluate(()=>go('archivio')); await w(500);
  const op=await p.evaluate(()=>[...document.querySelectorAll('select[data-flt="stato"] option')].map(o=>o.textContent));
  ok(ruolo+': voce «⏱ In ritardo (oltre 3 gg)» subito dopo «Da fare»', op[1]==='Da fare'&&op[2]==='⏱ In ritardo (oltre 3 gg)', JSON.stringify(op));
  let r=await rows(p);
  const a=r.find(x=>/BELVEDERE/.test(x.t));
  ok(ruolo+': badge anche senza filtro, prima di Urgente', a&&/In ritardo da 19 gg Urgente/.test(a.t)&&a.late, a&&a.t);
  ok(ruolo+': non in ritardo gli assegnati/programmati/chiusi/3 giorni', r.filter(x=>x.late).length===2, JSON.stringify(r.map(x=>[x.t.slice(0,20),x.late])));
  await setSel(p,'select[data-flt="stato"]','ritardo'); await w(400);
  r=await rows(p);
  ok(ruolo+': filtro → 2 trovati, dal più vecchio', r.length===2&&/BELVEDERE/.test(r[0].t)&&/MONTECANTINO/.test(r[1].t)&&/In ritardo da 5 gg/.test(r[1].t), JSON.stringify(r.map(x=>x.t)));
  ok(ruolo+': conteggio «2 interventi trovati»', /2 interventi trovati/.test(await p.evaluate(()=>document.querySelector('#listPanel .split').innerText)));
  { const m=(r[0].strip.match(/\d+/g)||[]).map(Number); ok(ruolo+': striscia rossa', m.length>=3&&m[0]>m[1]+60&&m[0]>m[2]+60, r[0].strip); }
  if (ruolo==='titolare') await p.screenshot({path:'_test_screens/ritardo.png'});
  await setSel(p,'select[data-flt="urgenza"]','urg'); await w(400);
  r=await rows(p);
  ok(ruolo+': insieme a Urgenza → 1', r.length===1&&/BELVEDERE/.test(r[0].t), JSON.stringify(r.map(x=>x.t)));
  await p.evaluate(()=>{flt.q='monte'; flt.urgenza=''; mounted=null; render();}); await w(300);
  r=await rows(p); ok(ruolo+': insieme a Cerca → 1', r.length===1&&/MONTECANTINO/.test(r[0].t));
  await p.evaluate(()=>document.querySelector('[data-act="clear-filters"]').click()); await w(300);
  ok(ruolo+': Azzera filtri toglie il filtro', await p.evaluate(()=>flt.stato===''&&document.querySelector('select[data-flt="stato"]').value===''));
  ok(ruolo+': nessun errore', !p.errs.length, p.errs.join(' | '));
 }
 const D=docs(); Object.values(D).forEach(j=>{ if(j.stato) j.workerId='w1'; });
 const q=await open(b,{email:'x@esempio.it',ruolo:'lavoratore',workerId:'w1'},D);
 ok('lavoratore: nessun badge di ritardo', await q.evaluate(()=>!/In ritardo/.test(document.body.innerText)&&ritardoGiorni({stato:'da_fare',creato:'2020-01-01'})===0));
 await b.close(); console.log(fails?`\n${fails} FAIL`:'\nTUTTI PASS'); process.exit(fails?1:0);
})().catch(e=>{console.error(e); process.exit(1);});
