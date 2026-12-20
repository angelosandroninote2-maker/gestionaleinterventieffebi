// Ritocchi del parco impianti (v69):
// Parte 1 — Carica lavori: cliente nuovo → riquadro «Aggiungi anche in Anagrafica» (tipo proposto, «Forse è»), creazione al salvataggio
//           (indirizzo diviso, agg, clienteId), casella tolta = come prima, nessun doppione, «➕ Nuovo impianto» su cliente non salvato.
// Parte 2 — accessori e centralina dal materiale (automatici solo in aggiunta / se vuoti, telecomando ignorato, niente doppie scritture),
//           riquadro del lavoratore con centralina ed etichette, allineamento dei riassunti degli interventi aperti all'avvio.
// Uso: python -m http.server 8080 (dalla radice), poi node tools/test/impianti-ritocchi.js http://localhost:8080/index.html
const puppeteer=require('./cdp.js'); const {APP,AUTH,FS}=require('./mock-firebase.js');
const path=require('path'), fs=require('fs');
const OUT=process.env.OUT||path.join(__dirname,'..','..','_test_screens'); try{fs.mkdirSync(OUT,{recursive:true});}catch(e){}
const w=ms=>new Promise(r=>setTimeout(r,ms)); let fails=0; const ok=(n,c,x)=>{ if(!c) fails++; console.log(c?'PASS':'FAIL',n,c?'':(x||'')); };
const pad=n=>String(n).padStart(2,'0');
const day=k=>{const d=new Date(); d.setDate(d.getDate()+k); return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());};
const OGGI=day(0);
function dati(){
  return {
    'lavoratori/w1':{id:'w1',nome:'Mario Rossi',attivo:true,colore:0},
    'tipi/t3':{id:'t3',nome:'Riparazione',durata:60,prezzo:100},
    'clienti/c1':{id:'c1',tipo:'condominio',ragione:'Condominio Aurora',via:'Via Mare 3',citta:'Ascoli',impianti:[
      {id:'old1',codice:'IMP-00001',tipo:'CANCELLO SCORREVOLE',posizione:'Ingresso',marca:'BFT Deimos',centralina:'',acc:['lam']},
      {id:'old2',codice:'IMP-00002',tipo:'CANCELLO SCORREVOLE',posizione:'Pedonale',centralina:'ALCOR N'},
      {id:'old3',codice:'IMP-00003',tipo:'SBARRA',posizione:'Garage'}]},
    'clienti/c2':{id:'c2',tipo:'privato',nome:'Anna',cognome:'Ricci',via:'Via Verdi 5',citta:'Ascoli',telefono:'347 1112223'},
    // chiuso su old1 (centralina vuota): kit fotocellule + centrale + telecomando
    'interventi/ch1':{id:'ch1',data:day(-1),fascia:'mattina',cliente:'Condominio Aurora',clienteId:'c1',via:'Via Mare 3, Ascoli',tipo:'Riparazione',stato:'fatto',workerId:'w1',creato:'2026-12-20T08:00:00.000Z',impiantoId:'old1',
      matUsato:[{k:'a',c:'F1',d:'KIT FOTOCELLULE',m:'BFT',q:1},{k:'b',c:'C222',d:'QUADRO THALIA',m:'BFT',q:1},{k:'c',c:'T1',d:'TELECOMANDO MITTO 4 CANALI',m:'BFT',q:2}],matSyncK:['a','b','c']},
    // chiuso su old2 (centralina già scritta e diversa): solo la proposta
    'interventi/ch2':{id:'ch2',data:day(-1),fascia:'pomeriggio',cliente:'Condominio Aurora',clienteId:'c1',via:'Via Mare 3, Ascoli',tipo:'Riparazione',stato:'fatto',workerId:'w1',creato:'2026-12-20T08:00:00.000Z',impiantoId:'old2',
      matUsato:[{k:'a',c:'C333',d:'CENTRALE THALIA P',m:'BFT',q:1}],matSyncK:['a']},
    // aperti: a1 con riassunto vecchio (da riscrivere), a2 già giusto (campi in altro ordine: non va riscritto)
    'interventi/a1':{id:'a1',data:day(1),fascia:'mattina',cliente:'Condominio Aurora',clienteId:'c1',via:'Via Mare 3, Ascoli',tipo:'Riparazione',stato:'da_fare',workerId:'',creato:'2026-12-20T08:00:00.000Z',impiantoId:'old1',imp:{c:'IMP-00001',n:'vecchio'}},
    'interventi/a2':{id:'a2',data:day(1),fascia:'pomeriggio',cliente:'Condominio Aurora',clienteId:'c1',via:'Via Mare 3, Ascoli',tipo:'Riparazione',stato:'da_fare',workerId:'',creato:'2026-12-20T08:00:00.000Z',impiantoId:'old3',imp:{n:'SBARRA – Garage',c:'IMP-00003'}}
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
const writes=(p,k)=>p.evaluate(k=>(window.__mock.wlog||[]).filter(x=>x===k).length,k);
const box=p=>p.evaluate(()=>{const b=document.querySelector('#cliNuovo'); const h=b&&b.querySelector('input[name="cliTipo"]'); const on=b&&b.querySelector('[data-act="cli-nuovo-tipo"][aria-pressed="true"]');
  return {vis:!!b&&!b.hidden, tipo:h&&h.value, on:on&&on.dataset.t, add:!!(b&&b.querySelector('input[name="cliAdd"]')&&b.querySelector('input[name="cliAdd"]').checked), txt:b?b.innerText.replace(/\s+/g,' '):'', hint:(document.querySelector('#cliHint')||{}).textContent||''};});
const cliDoc=(p,nome)=>p.evaluate(nome=>{const d=Object.entries(window.__mock.docs).find(([k,x])=>k.startsWith('clienti/')&&x&&(x.ragione===nome||[x.nome,x.cognome].filter(Boolean).join(' ')===nome)); return d?d[1]:null;},nome);
const jobDoc=(p,cli)=>p.evaluate(cli=>Object.entries(window.__mock.docs).filter(([k,x])=>k.startsWith('interventi/')&&x&&x.cliente===cli).map(([k,x])=>x)[0]||null,cli);
async function nuovoLavoro(p,nome,via){
  await p.evaluate(()=>{editingJobId=null; draftJob=null; go('carica'); mounted=null; render();}); await w(300);
  await fire(p,'#fCliente',nome,['input']); await w(100);
  if (via) await fire(p,'#fVia',via,['change']);
  await fire(p,'#fTipo','Riparazione',['change']); await fire(p,'#fData',OGGI,['change']);
}
(async()=>{const b=await puppeteer.launch();
 const p=await open(b,{email:'x@esempio.it',ruolo:'titolare'},dati());

 // 8. allineamento all'avvio: solo gli interventi aperti con riassunto cambiato
 const al=await p.evaluate(()=>({a1:(window.__mock.wlog||[]).filter(x=>x==='interventi/a1').length, a2:(window.__mock.wlog||[]).filter(x=>x==='interventi/a2').length,
   ch1:(window.__mock.wlog||[]).filter(x=>x==='interventi/ch1').length, imp:window.__mock.docs['interventi/a1'].imp, agg:!!window.__mock.docs['interventi/a1'].agg}));
 ok('allineamento: a1 riscritto (con agg) con centralina e accessori nuovi, a2 già giusto non riscritto, chiuso non toccato', al.a1>=1&&al.a2===0&&al.ch1===0&&al.agg&&al.imp&&/THALIA/.test(al.imp.ce||'')&&/^Fotocellule · KIT FOTOCELLULE \(F1\), Lampeggiante$/.test(al.imp.a||''), JSON.stringify(al));

 // 6. materiale del lavoro chiuso → impianto
 const im=await p.evaluate(()=>{const l=window.__mock.docs['clienti/c1'].impianti, i1=l.find(x=>x.id==='old1'), i2=l.find(x=>x.id==='old2'); return {acc1:(i1.acc||[]).join(','), cen1:i1.centralina, comp1:(i1.comp||[]).length, marca1:i1.marca, mot1:i1.motD||'', cen2:i2.centralina, comp2:(i2.comp||[]).length, acc2:(i2.acc||[]).join(','),
   prop2:impCambi(jobs.find(j=>j.id==='ch2'),impById('old2').imp).map(x=>x.cosa).join(','), cls:impClassifica('KIT FOTOCELLULE'), tel:impAccTrova({id:'x',matUsato:[{d:'TELECOMANDO 4 CANALI'}]}).join(',')};});
 ok('KIT FOTOCELLULE → «fot» aggiunto (lam resta), centralina vuota compilata, motore già scritto non toccato, senza conferma', im.acc1==='fot,lam'&&/THALIA/.test(im.cen1)&&im.comp1===0&&im.marca1==='BFT Deimos'&&!im.mot1, JSON.stringify(im));
 ok('centrale diversa da quella registrata → resta «ALCOR N» e c’è solo la proposta', im.cen2==='ALCOR N'&&im.comp2===0&&im.prop2==='centrale', JSON.stringify(im));
 ok('telecomando ignorato e KIT FOTOCELLULE non è un motore', im.tel===''&&im.cls===''&&im.acc2==='', JSON.stringify(im));
 const n1=await writes(p,'clienti/c1');
 await p.evaluate(()=>{impSyncChiusi(); impSyncChiusi();}); await w(400);
 const n2=await writes(p,'clienti/c1');
 ok('una sola scrittura del cliente, nessuna doppia al secondo giro', n1===1&&n2===1, n1+' / '+n2);
 const dj=await p.evaluate(()=>{const j=jobs.find(x=>x.id==='ch1'); return impDaJob(Object.assign({},j,{matUsato:j.matUsato.concat([{d:'LAMPEGGIANTE RADIUS'}])}),1).acc.join(',');});
 ok('«Crea impianto da questo lavoro»: accessori già spuntati dal materiale', dj==='fot,lam', dj);

 // 1. tipo proposto
 await p.evaluate(()=>go('carica')); await w(300);
 const tp={};
 for (const [n,t] of [['FERRAMENTA ROSSI SRL','azienda'],['CONDOMINIO VIA PIAVE','condominio'],['MARIO BIANCHI','privato'],['Edil Sud S.r.l.','azienda']]) { await fire(p,'#fCliente',n,['input']); await w(80); const x=await box(p); tp[n]=x; ok('«'+n+'» → riquadro visibile, casella spuntata, tipo proposto '+t, x.vis&&x.add&&x.tipo===t&&x.on===t&&/Proposto in automatico/.test(x.txt), JSON.stringify(x)); }
 await fire(p,'#fCliente','Condominio Aurora',['input']); await w(80);
 ok('cliente già in anagrafica → riquadro nascosto', !(await box(p)).vis);
 await fire(p,'#fCliente','MARIO BIANCHI',['input']); await w(80);
 await click(p,'#cliNuovo [data-act="cli-nuovo-tipo"][data-t="condominio"]'); await w(50);
 await fire(p,'#fCliente','MARIO BIANCHI SRL',['input']); await w(80);
 const mn=await box(p);
 ok('tipo scelto a mano: non viene più ricalcolato mentre si scrive', mn.tipo==='condominio'&&/scelto da te/i.test(mn.txt), JSON.stringify(mn));

 // 2. salvataggio con casella spuntata
 await nuovoLavoro(p,'FERRAMENTA ROSSI SRL','Via Roma 12, 63100 Ascoli Piceno (AP)');
 await p.screenshot({path:path.join(OUT,'impianti-ritocchi-cliente-nuovo.png')});
 await click(p,'#jobForm button[data-mode="another"]'); await w(600);
 const c=await cliDoc(p,'FERRAMENTA ROSSI SRL'), j=await jobDoc(p,'FERRAMENTA ROSSI SRL'), toastT=await p.evaluate(()=>document.querySelector('#toast').innerText);
 ok('cliente creato: azienda, agg, indirizzo diviso in via/cap/città/prov', c&&c.tipo==='azienda'&&!!c.agg&&c.via==='Via Roma 12'&&c.cap==='63100'&&c.citta==='Ascoli Piceno'&&c.prov==='AP', JSON.stringify(c));
 ok('intervento con clienteId del cliente creato', j&&c&&j.clienteId===c.id, JSON.stringify(j&&{cid:j.clienteId}));
 ok('toast «Intervento salvato e cliente aggiunto in Anagrafica»', /Intervento salvato e cliente aggiunto in Anagrafica/.test(toastT), toastT);
 ok('cliente subito in memoria (Anagrafica e tendine)', await p.evaluate(()=>!!clienteByName('ferramenta rossi srl')&&/FERRAMENTA ROSSI SRL/.test(clientiOptions())));
 const pv=await p.evaluate(()=>{const x=cliCreaDaLavoro({nome:'Giacomo Leopardi',tipo:'privato',telefono:'333',via:'Via del Colle 1, Recanati'}); return x&&{nome:x.nome,cog:x.cognome,via:x.via,cap:x.cap,nc:nomeCliente(x)};});
 ok('privato: nome intero in un solo campo, indirizzo non nel formato → tutto in via', pv&&pv.nome==='Giacomo Leopardi'&&pv.cog===''&&pv.via==='Via del Colle 1, Recanati'&&pv.cap===''&&pv.nc==='Giacomo Leopardi', JSON.stringify(pv));

 // 3. casella tolta
 await nuovoLavoro(p,'GIULIO VERDI','Via Po 1, Ascoli');
 await p.evaluate(()=>{const c=document.querySelector('#cliNuovo input[name="cliAdd"]'); c.checked=false;});
 await click(p,'#jobForm button[data-mode="another"]'); await w(600);
 const c3=await cliDoc(p,'GIULIO VERDI'), j3=await jobDoc(p,'GIULIO VERDI');
 ok('casella tolta: nessun cliente creato, intervento con clienteId vuoto', !c3&&j3&&!j3.clienteId, JSON.stringify({c3,cid:j3&&j3.clienteId}));

 // 4. nome simile
 await p.evaluate(()=>{editingJobId=null; draftJob=null; go('carica'); mounted=null; render();}); await w(300);
 await fire(p,'#fCliente','Anna Ric',['input']); await w(100);
 const s4=await box(p);
 ok('«Forse è: Anna Ricci (già in anagrafica)» con «Usa questo»', s4.vis&&/Forse è: Anna Ricci \(già in anagrafica\)/.test(s4.txt)&&!!(await p.evaluate(()=>document.querySelector('#cliNuovo [data-act="cli-usa-simile"]'))), JSON.stringify(s4));
 await click(p,'#cliNuovo [data-act="cli-usa-simile"]'); await w(150);
 const u4=await p.evaluate(()=>({cli:$('#fCliente').value, tel:document.querySelector('#jobForm [name="telefono"]').value, via:$('#fVia').value}));
 const b4=await box(p);
 ok('«Usa questo»: nome scritto, telefono e indirizzo compilati, riquadro sparito', u4.cli==='Anna Ricci'&&u4.tel==='347 1112223'&&/Via Verdi 5/.test(u4.via)&&!b4.vis&&/in anagrafica/.test(b4.hint), JSON.stringify(u4)+JSON.stringify(b4));
 const nd=await p.evaluate(()=>{const n=clienti.length, x=cliCreaDaLavoro({nome:'anna  RICCI'}); return {same:x&&x.id==='c2', n:clienti.length===n};});
 ok('nessun doppione se il cliente esiste già', nd.same&&nd.n, JSON.stringify(nd));
 await fire(p,'#fCliente','Zz',['input']); await w(80);
 ok('meno di 3 caratteri: nessun «Forse è»', !/Forse è/.test((await box(p)).txt));

 // 5. «➕ Nuovo impianto» su cliente non salvato
 await nuovoLavoro(p,'LUCA NERI','Via Napoli 4, 63100 Ascoli Piceno (AP)');
 const op=await p.evaluate(()=>({hid:document.querySelector('#impWrap').hidden, op:[...document.querySelectorAll('#fImp option')].map(o=>o.textContent)}));
 ok('tendina impianto con cliente non salvato: solo «➕ Nuovo impianto» e «Nessuno»', !op.hid&&op.op.length===2&&/Nuovo impianto/.test(op.op[0])&&op.op[1]==='Nessuno', JSON.stringify(op));
 await fire(p,'#fImp','__new',['change']); await w(400);
 const c5=await cliDoc(p,'LUCA NERI'), s5=await box(p), ov=await p.evaluate(()=>!!document.querySelector('#impOv #impForm')&&/LUCA NERI/.test(document.querySelector('#impOv').innerText));
 ok('cliente creato prima, riquadro sparito, hint «in anagrafica», poi modulo impianto aperto', c5&&c5.cap==='63100'&&!s5.vis&&/in anagrafica/.test(s5.hint)&&ov, JSON.stringify({c5:!!c5,s5,ov}));
 await p.screenshot({path:path.join(OUT,'impianti-ritocchi-nuovo-impianto.png')});
 await fire(p,'#impOv #impForm [name="tipo"]','CANCELLO SCORREVOLE',['change']);
 await click(p,'#impOv button[type="submit"]'); await w(700);
 const sel5=await p.evaluate(()=>{const s=$('#fImp'); const r=s&&impById(s.value); return r?r.c.ragione||[r.c.nome,r.c.cognome].join(' '):'';});
 ok('impianto salvato e scelto nella tendina del lavoro', /LUCA NERI/.test(sel5), sel5);
 ok('titolare: nessun errore', !p.errs.length, p.errs.join(' | '));
 await p.close();

 // 7. card del lavoratore con centralina ed etichette degli accessori
 const D=dati();
 D['interventi/w9']={id:'w9',data:OGGI,fascia:'mattina',cliente:'Condominio Aurora',clienteId:'c1',via:'Via Mare 3, Ascoli',tipo:'Riparazione',stato:'da_fare',workerId:'w1',creato:'2026-12-20T07:00:00.000Z',importo:150,
   impiantoId:'old1',imp:{c:'IMP-00001',n:'CANCELLO SCORREVOLE – Ingresso',m:'BFT Deimos',ce:'QUADRO THALIA (C222)',a:'Fotocellule, Lampeggiante, Tastiera a codice',t:'Fotocellula da pulire'}};
 const q=await open(b,{email:'x@esempio.it',ruolo:'lavoratore',workerId:'w1'},D,{width:412,height:900});
 await q.evaluate(()=>{const e=document.querySelector('[data-act="w-open"][data-id="w9"]'); if(e) e.click();}); await w(500);
 const card=await q.evaluate(()=>{const b=document.querySelector('#wOverlay .imp-wbox'); return b?{t:b.innerText, tags:[...b.querySelectorAll('.imp-wtag')].map(x=>x.textContent), fs:parseFloat(getComputedStyle(b.querySelector('.imp-wacc')).fontSize)}:null;});
 ok('scheda del lavoratore: «Centralina …» e «Accessori:» con un’etichetta per ognuno, testo grande', card&&/Centralina QUADRO THALIA \(C222\)/.test(card.t)&&/Accessori:/.test(card.t)&&card.tags.join('|')==='Fotocellule|Lampeggiante|Tastiera a codice'&&card.fs>=18&&/Fotocellula da pulire/.test(card.t), JSON.stringify(card));
 const sh=await q.evaluate(()=>{const o=document.querySelector('#wOverlay'); return o?{t:o.innerText, box:/Centralina/.test((o.querySelector('.imp-wbox')||{}).innerText||''), targa:!!o.querySelector('[data-targain="w9"]')}:null;});
 ok('scheda: riquadro con centralina, foto targhetta, niente prezzi né garanzia', sh&&sh.box&&sh.targa&&!/€|aranzia|150/.test(sh.t), sh&&sh.t);
 await q.screenshot({path:path.join(OUT,'impianti-ritocchi-lavoratore.png')});
 ok('lavoratore: nessuna scrittura sui clienti', (await q.evaluate(()=>(window.__mock.wlog||[]).filter(x=>x.startsWith('clienti/')).length))===0);
 ok('lavoratore: nessun errore', !q.errs.length, q.errs.join(' | '));
 await b.close(); console.log(fails?`\n${fails} FAIL`:'\nTUTTI PASS'); process.exit(fails?1:0);
})().catch(e=>{console.error(e); process.exit(1);});
