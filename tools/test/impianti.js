// Parco impianti (v68): voce «Impianti» in Officina, conversione dei vecchi impianti dei condomini (garanzia conservata),
// codici IMP-00001/IMP-00002 senza matricola, tendina in Carica lavori (via, Maps, tipo, impiantoId e riassunto conservati da cleanJob),
// riquadro del lavoratore senza prezzi/garanzia, proposta «Crea impianto da questo lavoro» solo dal v68, impSyncChiusi senza doppie
// scritture, Finder per matricola, chip «Manutenzioni in scadenza» e badge del menu.
// Uso: python -m http.server 8080 (dalla radice), poi node tools/test/impianti.js http://localhost:8080/index.html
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
    'tipi/t1':{id:'t1',nome:'Installazione motore cancello',durata:120,prezzo:400},
    'tipi/t2':{id:'t2',nome:'Manutenzione',durata:60,prezzo:80},
    'tipi/t3':{id:'t3',nome:'Riparazione',durata:60,prezzo:100},
    'clienti/c1':{id:'c1',tipo:'condominio',ragione:'Condominio Aurora',via:'Via Mare 3',citta:'Ascoli',impianti:[
      {id:'old1',tipo:'scorrevole',posizione:'Ingresso carrabile',marca:'BFT Deimos',garanzia:'2027-01-01',manut:'annuale',ultima:day(-300)},
      {id:'old2',tipo:'battente',posizione:'Pedonale',seriale:'SN-4455',prossima:day(10)},
      {id:'old3',tipo:'sbarra',posizione:'Garage',manut:'semestrale',ultima:day(-200)}]},
    'clienti/c2':{id:'c2',tipo:'privato',nome:'Anna',cognome:'Ricci',via:'Via Verdi 5',citta:'Ascoli',telefono:'347 1112223'},
    // installazione fatta dopo IMP_DAL con motore e centrale nel materiale
    'interventi/inst1':{id:'inst1',data:day(-1),fascia:'mattina',cliente:'Anna Ricci',clienteId:'c2',via:'Via Verdi 5, Ascoli',tipo:'Installazione motore cancello',automazione:'CANCELLO SCORREVOLE',stato:'fatto',workerId:'w1',creato:'2026-12-20T09:00:00.000Z',
      matUsato:[{k:'a',c:'P111',d:'MOTORIDUTTORE DEIMOS ULTRA',m:'BFT',q:1},{k:'b',c:'C222',d:'QUADRO THALIA',m:'BFT',q:1},{k:'c',c:'F1',d:'COPPIA FOTOCELLULE',m:'BFT',q:1}],matSyncK:['a','b','c']},
    // installazione vecchia (prima del v68): nessuna proposta
    'interventi/inst0':{id:'inst0',data:day(-30),fascia:'mattina',cliente:'Anna Ricci',clienteId:'c2',via:'Via Verdi 5, Ascoli',tipo:'Installazione motore cancello',stato:'fatto',workerId:'w1',creato:'2026-11-20T09:00:00.000Z'},
    // manutenzione fatta sull'impianto old1: impSyncChiusi aggiorna ultimi e manutenzione
    'interventi/man1':{id:'man1',data:OGGI,fascia:'mattina',cliente:'Condominio Aurora',clienteId:'c1',via:'Via Mare 3, Ascoli',tipo:'Manutenzione',stato:'fatto',workerId:'w1',creato:'2026-12-20T08:00:00.000Z',impiantoId:'old1',noteLavoratore:'Ingrassato e regolato'},
    // intervento collegato all'impianto con matricola SN-4455
    'interventi/j2':{id:'j2',data:day(-2),fascia:'pomeriggio',cliente:'Condominio Aurora',clienteId:'c1',via:'Via Mare 3, Ascoli',tipo:'Riparazione',stato:'fatto',workerId:'w1',creato:'2026-12-20T07:00:00.000Z',impiantoId:'old2'}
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
(async()=>{const b=await puppeteer.launch();
 // 1. voce Impianti in Officina (titolare e ufficio), assente per il lavoratore
 for (const ruolo of ['ufficio','titolare']) {
  const p=await open(b,{email:'x@esempio.it',ruolo},dati());
  const m=await p.evaluate(()=>({menu:!!document.querySelector('#menu [data-view="impianti"]'),off:SHELL_GROUPS.find(g=>g[0]==='Officina')[1].join(','),
    side:[...document.querySelectorAll('#side button')].map(x=>x.dataset.view||x.dataset.act).join(',')}));
  ok(ruolo+': voce «Impianti» nel menu, gruppo Officina dopo Centraline', m.menu&&/centraline,impianti,muletti/.test(m.off)&&/centraline,impianti/.test(m.side), JSON.stringify(m));
  if (ruolo==='ufficio') { ok('ufficio: nessun errore', !p.errs.length, p.errs.join(' | ')); await p.close(); continue; }

  // 2. conversione dei vecchi impianti e garanzia conservata
  const cv=await p.evaluate(()=>{const r=impById('old1'), cc=cleanCliente({id:'x',tipo:'privato',nome:'A',cognome:'B',impianti:[{id:'i1',tipo:'basculante',garanzia:'2028-02-02'}]});
    return {tipo:r&&r.imp.tipo, gar:r&&r.imp.garanzia, ped:impTipoNorm('pedonale'), alt:impTipoNorm('altro'), ccTipo:cc.impianti[0].tipo, ccGar:cc.impianti[0].garanzia};});
  ok('conversione scorrevole → CANCELLO SCORREVOLE e garanzia conservata in lettura', cv.tipo==='CANCELLO SCORREVOLE'&&cv.gar==='2027-01-01'&&cv.ped==='CANCELLO'&&cv.alt===''&&cv.ccTipo==='PORTONE SEZIONALE'&&cv.ccGar==='2028-02-02', JSON.stringify(cv));
  await p.evaluate(()=>{go('anagrafica'); cliFormOpen=true; editingClienteId='c1'; mounted=null; render();}); await w(300);
  ok('modulo del condominio: niente garanzia né vecchio blocco impianti', await p.evaluate(()=>!/Garanzia/i.test(document.querySelector('#clienteForm').innerText)&&!document.querySelector('#impList')&&!document.querySelector('[data-imp]')));
  await p.evaluate(()=>{cliFormOpen=false; editingClienteId=null; anaOpen='c2'; mounted=null; render();}); await w(300);
  ok('card del privato: riga «N impianti» e sezione Impianti con «Nuovo impianto»', await p.evaluate(()=>{const t=document.querySelector('.ana-det').innerText; return /0 impianti/.test(t)&&!!document.querySelector('.ana-det [data-act="ipa-nuovo"][data-cid="c2"]');}));

  // 7. impSyncChiusi: manutenzione fatta → ultimi e manutenzione, una sola scrittura
  const sy=await p.evaluate(()=>{const c=window.__mock.docs['clienti/c1'], i=(c.impianti||[]).find(x=>x.id==='old1'); return {ultima:i&&i.ultima, pros:i&&i.prossima, ult:i&&(i.ultimi||[]).map(u=>u.jobId).join(','), gar:i&&i.garanzia, tipo:i&&i.tipo, j2:((c.impianti||[]).find(x=>x.id==='old2').ultimi||[]).map(u=>u.jobId).join(',')};});
  const prev=await p.evaluate(()=>impAddMesi(todayISO(),12));
  ok('impSyncChiusi: ultima = data del lavoro, prossima ricalcolata, ultimi aggiornati', sy.ultima===OGGI&&sy.pros===prev&&sy.ult==='man1'&&sy.j2==='j2', JSON.stringify(sy));
  ok('salvando il cliente: garanzia ancora nel documento, tipo convertito', sy.gar==='2027-01-01'&&sy.tipo==='CANCELLO SCORREVOLE', JSON.stringify(sy));
  const n1=await writes(p,'clienti/c1');
  await p.evaluate(()=>{impSyncChiusi(); impSyncChiusi();}); await w(400);
  const n2=await writes(p,'clienti/c1');
  ok('impSyncChiusi: una sola scrittura del cliente, nessuna doppia', n1===1&&n2===1, n1+' / '+n2);

  // 8. chip manutenzioni in scadenza e badge (old3 scaduta, old2 entro 30 giorni)
  const bd=await p.evaluate(()=>{const e=document.querySelector('#menu [data-view="impianti"] .pill.bad'); return e?e.textContent:'';});
  ok('badge rosso del menu = 1 manutenzione scaduta', bd==='1', bd);
  await p.evaluate(()=>go('panoramica')); await w(200);
  ok('Panoramica: avviso «2 manutenzioni impianti scadute o entro 30 giorni»', await p.evaluate(()=>/2 manutenzioni impianti scadute o entro 30 giorni/.test(document.querySelector('.alerts').innerText)));
  await click(p,'.alerts [data-act="ipa-manut"]'); await w(300);
  const mc=await p.evaluate(()=>({v:view, on:document.querySelector('[data-act="ipa-manut"]').getAttribute('aria-pressed'), rows:[...document.querySelectorAll('#impList tbody tr')].map(r=>r.innerText.replace(/\s+/g,' ')), lav:document.querySelectorAll('#impList [data-act="ipa-manlav"]').length}));
  ok('chip «⏰ Manutenzioni in scadenza»: 2 righe, la scaduta prima, con «Crea lavoro»', mc.v==='impianti'&&mc.on==='true'&&mc.rows.length===2&&/Scaduta/.test(mc.rows[0])&&/Garage/.test(mc.rows[0])&&/Pedonale/.test(mc.rows[1])&&mc.lav===2, JSON.stringify(mc));
  await p.screenshot({path:path.join(OUT,'impianti-manutenzioni.png')});
  await p.evaluate(()=>document.querySelector('#impList [data-act="ipa-manlav"]').click()); await w(500);
  const ml=await p.evaluate(()=>{const f=document.querySelector('#jobForm'); return {v:view, cli:f.elements.cliente.value, tipo:f.elements.tipo.value, imp:f.elements.impiantoId.value, via:f.elements.via.value};});
  ok('«Crea lavoro»: Carica lavori compilato (cliente, tipo Manutenzione, impianto, indirizzo)', ml.v==='carica'&&ml.cli==='Condominio Aurora'&&ml.tipo==='Manutenzione'&&ml.imp==='old3'&&/Via Mare 3/.test(ml.via), JSON.stringify(ml));

  // 3. creazione impianto senza matricola: IMP-00001 poi IMP-00002
  await p.evaluate(()=>go('impianti')); await w(300);
  for (const [i,pos] of [[1,'Cancello di casa'],[2,'Basculante garage']]) {
    await click(p,'[data-act="ipa-nuovo"]'); await w(300);
    await fire(p,'#impCli','Anna Ricci'); await fire(p,'#impForm [name="tipo"]',i===1?'CANCELLO SCORREVOLE':'SERRANDA BASCULANTE');
    await fire(p,'#impForm [name="posizione"]',pos); if (i===1) { await fire(p,'#impVia','Via Garibaldi 7, Ascoli'); await fire(p,'#impForm [name="note"]','Fotocellula da pulire'); }
    const req=await p.evaluate(()=>document.querySelector('#impForm [name="seriale"]').required);
    if (i===1) ok('matricola facoltativa (nessun required)', !req);
    await click(p,'#impForm button[type="submit"]'); await w(700);
  }
  const cr=await p.evaluate(()=>{const l=window.__mock.docs['clienti/c2'].impianti||[]; return {cod:l.map(x=>x.codice).join(','), ser:l.map(x=>x.seriale).join(','), n:(window.__mock.docs['impostazioni/contatoreImpianti']||{}).n, pan:!!document.querySelector('#impPan'), agg:!!window.__mock.docs['clienti/c2'].agg, maps:l[0]&&l[0].maps};});
  ok('due impianti senza matricola: IMP-00001 e IMP-00002, contatore a 2, agg impostato', cr.cod==='IMP-00001,IMP-00002'&&cr.ser===','&&cr.n===2&&cr.agg, JSON.stringify(cr));
  ok('link Maps creato dalla via dell’impianto', /Garibaldi/.test(decodeURIComponent(cr.maps||'')), cr.maps);
  await w(300); await p.screenshot({path:path.join(OUT,'impianti-scheda.png')});
  ok('dopo il salvataggio si apre la scheda con il codice', await p.evaluate(()=>/IMP-00002/.test(document.querySelector('#impPan').innerText)&&/Storico interventi/i.test(document.querySelector('#impPan').innerText)));
  await p.evaluate(()=>impChiudi()); await w(200);
  await fire(p,'#impSearch','00001'); await w(200);
  ok('ricerca per codice', await p.evaluate(()=>{const r=[...document.querySelectorAll('#impList tbody tr')]; return r.length===1&&/IMP-00001/.test(r[0].innerText);}));
  await p.screenshot({path:path.join(OUT,'impianti-elenco.png')});

  // 4. Carica lavori: tendina degli impianti del cliente, via/maps/tipo compilati, impiantoId e riassunto salvati e conservati da cleanJob
  await p.evaluate(()=>go('carica')); await w(300);
  await fire(p,'#fCliente','Anna Ricci',['input']); await w(100);
  const sel=await p.evaluate(()=>({hid:document.querySelector('#impWrap').hidden, op:[...document.querySelectorAll('#fImp option')].map(o=>o.textContent)}));
  ok('tendina «Impianto del cliente» con gli impianti attivi, «Nuovo impianto» e «Nessuno»', !sel.hid&&sel.op.length===4&&/IMP-00001/.test(sel.op[0])&&/Nuovo impianto/.test(sel.op[2])&&sel.op[3]==='Nessuno', JSON.stringify(sel));
  const id1=await p.evaluate(()=>impTutti().find(r=>r.imp.codice==='IMP-00001').imp.id);
  await fire(p,'#fImp',id1,['change']); await w(100);
  const fl=await p.evaluate(()=>({via:$('#fVia').value, maps:$('#fMaps').value, aut:document.querySelector('#jobForm [name="automazione"]').value}));
  ok('scelto l’impianto: via, Maps e tipo compilati', fl.via==='Via Garibaldi 7, Ascoli'&&/Garibaldi/.test(decodeURIComponent(fl.maps))&&fl.aut==='CANCELLO SCORREVOLE', JSON.stringify(fl));
  await fire(p,'#fTipo','Riparazione',['change']); await fire(p,'#fData',OGGI,['change']);
  await p.screenshot({path:path.join(OUT,'impianti-carica.png')});
  await click(p,'#jobForm button[data-mode="another"]'); await w(600);
  const sj=await p.evaluate(id1=>{const d=Object.values(window.__mock.docs).find(x=>x&&x.impiantoId===id1&&x.tipo==='Riparazione'); if(!d) return null; const c=cleanJob(d); return {id:d.impiantoId, c:d.imp&&d.imp.c, t:d.imp&&d.imp.t, cid:c&&c.impiantoId, cc:c&&c.imp&&c.imp.c, agg:!!d.agg, prezzi:/importo|€/.test(JSON.stringify(d.imp))};},id1);
  ok('intervento salvato con impiantoId e riassunto imp (con agg)', sj&&sj.id===id1&&sj.c==='IMP-00001'&&sj.t==='Fotocellula da pulire'&&sj.agg&&!sj.prezzi, JSON.stringify(sj));
  ok('cleanJob conserva impiantoId e imp', sj&&sj.cid===id1&&sj.cc==='IMP-00001', JSON.stringify(sj));

  // 8b. Finder per matricola
  await p.evaluate(()=>go('archivio')); await w(300);
  await fire(p,'input[data-flt="imp"]','4455',['input']); await w(200);
  const fi=await p.evaluate(()=>({rows:[...document.querySelectorAll('#listPanel .row')].map(r=>r.innerText.replace(/\s+/g,' ')), nota:/Per lo storico completo apri la scheda impianto/.test(document.body.innerText)}));
  ok('Finder «Impianto o matricola»: 4455 → 1 intervento, con la nota sullo storico', fi.rows.length===1&&/Riparazione/.test(fi.rows[0])&&fi.nota, JSON.stringify(fi));
  await fire(p,'input[data-flt="imp"]','IMP-00001',['input']); await w(200);
  ok('Finder per codice IMP e tag del codice nella riga', await p.evaluate(()=>{const r=[...document.querySelectorAll('#listPanel .row')]; return r.length===1&&!!r[0].querySelector('.tag.imp-tag')&&/IMP-00001/.test(r[0].innerText);}));
  await click(p,'[data-act="clear-filters"]'); await w(200);

  // 6. proposta «Crea impianto da questo lavoro» su installazione dopo IMP_DAL, nessuna sul lavoro vecchio
  await p.evaluate(()=>{detailId='inst0'; renderDetail();}); await w(300);
  ok('installazione vecchia: nessuna proposta', await p.evaluate(()=>!document.querySelector('#sheet .imp-prop')));
  await p.evaluate(()=>{detailId='inst1'; renderDetail();}); await w(300);
  ok('installazione dal v68: riquadro «Crea impianto da questo lavoro»', await p.evaluate(()=>/Crea impianto da questo lavoro/.test(document.querySelector('#sheet .imp-prop').innerText)));
  ok('Panoramica conterebbe 1 installazione senza impianto', await p.evaluate(()=>jobs.filter(impInstSenza).length===1));
  await click(p,'#sheet [data-act="ipa-dajob"]'); await w(400);
  const pf=await p.evaluate(()=>{const f=document.querySelector('#impOv #impForm'); return f?{tipo:f.elements.tipo.value, motD:f.elements.motD.value, motC:f.elements.motC.value, cen:f.elements.centralina.value, inst:f.elements.installato.value, noi:f.elements.daNoi.checked}:null;});
  ok('modulo già compilato: tipo, motore e centrale dal materiale, data, da noi', pf&&pf.tipo==='CANCELLO SCORREVOLE'&&pf.motD==='MOTORIDUTTORE DEIMOS ULTRA'&&pf.motC==='P111'&&/THALIA/.test(pf.cen)&&pf.inst===await p.evaluate(()=>jobs.find(j=>j.id==='inst1').data)&&pf.noi, JSON.stringify(pf));
  await p.screenshot({path:path.join(OUT,'impianti-da-lavoro.png')});
  await click(p,'#impOv button[type="submit"]'); await w(700);
  const lk=await p.evaluate(()=>{const j=window.__mock.docs['interventi/inst1'], l=window.__mock.docs['clienti/c2'].impianti, i=l.find(x=>x.id===j.impiantoId); return {cod:i&&i.codice, ult:i&&(i.ultimi||[]).map(u=>u.jobId).join(','), imp:j.imp&&j.imp.c, ov:!!document.querySelector('#impOv'), prop:!!document.querySelector('#sheet .imp-prop')};});
  ok('impianto creato dal lavoro (IMP-00003), intervento collegato, ultimi aggiornati, proposta sparita', lk.cod==='IMP-00003'&&lk.ult==='inst1'&&lk.imp==='IMP-00003'&&!lk.ov&&!lk.prop, JSON.stringify(lk));
  ok('titolare: nessun errore', !p.errs.length, p.errs.join(' | '));
  await p.close();
 }

 // 5. card del lavoratore: riquadro impianto, niente prezzi né garanzia, tasto foto targhetta
 const D=dati();
 D['interventi/w9']={id:'w9',data:OGGI,fascia:'mattina',cliente:'Condominio Aurora',clienteId:'c1',via:'Via Mare 3, Ascoli',tipo:'Riparazione',stato:'da_fare',workerId:'w1',creato:'2026-12-20T07:00:00.000Z',importo:150,
   impiantoId:'old1',imp:{c:'IMP-00009',n:'CANCELLO SCORREVOLE – Ingresso carrabile',m:'BFT Deimos',i:'03/2024',s:'AB123',t:'Fotocellula da pulire',u:[{d:day(-40),t:'Manutenzione',n:'Ingrassato'}]}};
 const q=await open(b,{email:'x@esempio.it',ruolo:'lavoratore',workerId:'w1'},D,{width:412,height:900});
 ok('lavoratore: nessuna voce Impianti', await q.evaluate(()=>!document.querySelector('[data-view="impianti"]')&&!/Impianti/.test(document.querySelector('#menu').innerText)));
 await q.evaluate(()=>{const e=document.querySelector('[data-act="w-open"][data-id="w9"]'); if(e) e.click();}); await w(500);
 const wb=await q.evaluate(()=>{const b=document.querySelector('#wOverlay .imp-wbox'); return b?{t:b.innerText, fs:parseFloat(getComputedStyle(b).fontSize), targa:!!document.querySelector('#wOverlay [data-targain="w9"]'), all:document.querySelector('#wOverlay').innerText}:null;});
 ok('riquadro impianto: IMPIANTO, tipo + posizione, motore e installazione, matricola, note, ultimi', wb&&/IMPIANTO/.test(wb.t)&&/CANCELLO SCORREVOLE – Ingresso carrabile/.test(wb.t)&&/Motore BFT Deimos – installato 03\/2024/.test(wb.t)&&/Matricola AB123/.test(wb.t)&&/Fotocellula da pulire/.test(wb.t)&&/Ultimi interventi/i.test(wb.t), wb&&wb.t);
 ok('testo grande (≥ 18 px) e tasto «Aggiungi foto targhetta»', wb&&wb.fs>=18&&wb.targa, wb&&String(wb.fs));
 ok('niente prezzi né garanzia nella scheda del lavoratore', wb&&!/€|aranzia|150/.test(wb.all), wb&&wb.all);
 await q.screenshot({path:path.join(OUT,'impianti-lavoratore.png')});
 ok('lavoratore: nessun errore', !q.errs.length, q.errs.join(' | '));
 await b.close(); console.log(fails?`\n${fails} FAIL`:'\nTUTTI PASS'); process.exit(fails?1:0);
})().catch(e=>{console.error(e); process.exit(1);});
