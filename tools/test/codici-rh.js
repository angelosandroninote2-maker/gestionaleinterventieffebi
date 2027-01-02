// v86: Codici RH (pagina Codici, copia nell'intervento aperto, riquadro del lavoratore), cartella «Non riparabili», manuali per marca.
// Codici e clienti inventati. Uso: node tools/test/codici-rh.js http://localhost:8080/index.html  (screenshot in _test_screens/ o in OUT)
const puppeteer=require('./cdp.js'); const {APP,AUTH,FS}=require('./mock-firebase.js');
const path=require('path'), fs=require('fs');
const OUT=process.env.OUT||path.join(__dirname,'..','..','_test_screens'); try{fs.mkdirSync(OUT,{recursive:true});}catch(e){}
const w=ms=>new Promise(r=>setTimeout(r,ms)); let fails=0; const ok=(n,c,x)=>{ if(!c) fails++; console.log(c?'PASS':'FAIL',n,c?'':(x||'')); };
const pad=n=>String(n).padStart(2,'0'); const day=k=>{const d=new Date(Date.now()-k*864e5);return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());};
const isoAgo=k=>new Date(Date.now()-k*864e5).toISOString();
const man=(id,t,c,m)=>Object.assign({id,t,u:'https://drive.google.com/file/d/prova-'+id,c:c||''},m?{m}:{});
function dati(ruolo){
  const MAN=[man('m1','BFT Ares 1500','Motori'),man('m2','Ixengo L','Somfy motori'),man('m3','ALCOR N')];
  const job=(id,o)=>Object.assign({id,data:day(0),fascia:'mattina',via:'Via dei Pini 12',durata:60,tipo:'Riparazione',workerId:'w1',stato:'da_fare',creato:isoAgo(1)},o);
  const D={'utenti/u1':Object.assign({email:'p@esempio.it',ruolo},ruolo==='lavoratore'?{workerId:'w1'}:{}),
    'lavoratori/w1':{id:'w1',nome:'Mario Rossi',attivo:true,colore:0,ripara:true,manuali:MAN},
    'clienti/c1':{id:'c1',tipo:'condominio',ragione:'Condominio Aurora',via:'Via dei Pini 12',citta:'Ascoli Piceno',codRH:'RH 11111'},
    'clienti/c2':{id:'c2',tipo:'privato',nome:'Lucia',cognome:'Campione',via:'Contrada Fonte 2',citta:'Offida'},
    'clienti/c3':{id:'c3',tipo:'privato',nome:'Mario',cognome:'Esempi',via:'Via Roma 8',citta:'Offida',piva:'12345678901',codRH:'RH 33333',note:'Nota c3'},
    'clienti/c4':{id:'c4',tipo:'azienda',ragione:'Esempi Srl',via:'Via Roma 8',citta:'Offida',piva:'12345678901',codRH:'RH 44444'},
    'interventi/a1':job('a1',{cliente:'Condominio Aurora',clienteId:'c1',codRH:'RH 11111'}),
    'interventi/a2':job('a2',{cliente:'Lucia Campione',clienteId:'c2',data:day(-1)}),
    'interventi/a3':job('a3',{cliente:'Condominio Aurora',clienteId:'c1',codRH:'RH 11111',stato:'fatto',esitoIl:isoAgo(0)}),
    'interventi/a4':job('a4',{cliente:'Mario Esempi',clienteId:'c3',data:day(-2)})};
  for(let i=1;i<=35;i++) D['clienti/z'+i]={id:'z'+i,tipo:'privato',nome:'Zeta'+pad(i),cognome:'Prova',codRH:'ZZ '+(1000+i)};
  const rip=(id,num,o)=>{D['interventi/'+id]=Object.assign({id,rip:true,num,data:day(20),cliente:'Cliente '+id,telefono:'333 1234567',modello:'BFT '+id,workerId:'w1',stato:'non_fatto',noteLavoratore:'Motivo '+id},o);};
  rip('n1','R-2026-001',{esitoIl:isoAgo(9),avvisatoIl:isoAgo(8)}); rip('n2','R-2026-002',{esitoIl:isoAgo(3)}); rip('n3','R-2026-003',{esitoIl:isoAgo(5)});
  rip('n4','R-2026-004',{esitoIl:isoAgo(5),consegnato:true,consegnaIl:isoAgo(1)}); rip('f1','R-2026-005',{stato:'fatto',esitoIl:isoAgo(2),noteLavoratore:''});
  rip('k1','C-2026-001',{cat:'c',esitoIl:isoAgo(2)});
  return D;
}
async function open(b,docs,vp){const p=await (await b.createBrowserContext()).newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); p.on('dialog',d=>d.accept());
 await p.setViewport(vp||{width:1366,height:900});
 await p.evaluateOnNewDocument(D=>{window.__mock={docs:D,user:{uid:'u1',email:'p@esempio.it'}}; window.open=()=>({});},docs);
 await p.setBypassServiceWorker(true); await p.setRequestInterception(true);
 p.on('request',r=>{const u=r.url();const m=/firebase-(app|auth|firestore)\.js/.exec(u); if(m) r.respond({status:200,contentType:'application/javascript',headers:{'access-control-allow-origin':'*'},body:{app:APP,auth:AUTH,firestore:FS}[m[1]]}); else if(/localhost/.test(u)) r.continue(); else r.abort();});
 await p.goto(process.argv[2]||'http://localhost:8080/index.html'); await w(3000); await p.evaluate(()=>{applyTheme('light'); render();}); p.errs=errs; return p;}
const click=(p,sel)=>p.evaluate(s=>{const e=document.querySelector(s); if(!e) return false; e.click(); return true;},sel);
const txt=(p,s)=>p.evaluate(s=>((document.querySelector(s)||{}).innerText||'').replace(/\s+/g,' ').trim(),s);
const setv=(p,sel,v)=>p.evaluate((s,v)=>{const e=document.querySelector(s); if(!e) return false; e.focus(); e.value=v; e.dispatchEvent(new Event('input',{bubbles:true})); return true;},sel,v);
const key=(p,sel,k)=>p.evaluate((s,k)=>{document.querySelector(s).dispatchEvent(new KeyboardEvent('keydown',{key:k,bubbles:true,cancelable:true}));},sel,k);
const doc=(p,id)=>p.evaluate(id=>__mock.docs[id]||null,id);
const goView=(p,v)=>p.evaluate(v=>{document.querySelector('#menu [data-view="'+v+'"]').click();},v);
const shot=async(p,n)=>{ await w(200); await p.screenshot({path:path.join(OUT,n+'.png')}); };
const marche=(p,root)=>p.evaluate(r=>[...document.querySelectorAll(r+' .man-mk')].map(e=>e.innerText.replace(/\s+/g,' ').trim()).join('|'),root);
(async()=>{const b=await puppeteer.launch();
 let p=await open(b,dati('titolare'));
 // ---------- codici ----------
 await goView(p,'codici'); await w(700);
 let t=await txt(p,'#rhList');
 ok('Codici: senza ricerca solo chi ha il codice, 30 per volta', /Condominio Aurora/.test(t)&&!/Lucia Campione/.test(t)&&(await p.evaluate(()=>document.querySelectorAll('.rh-row').length))===30&&/Mostra altri 8/.test(t), t.slice(0,200));
 await shot(p,'rh1-codici');
 await click(p,'[data-act="rh-piu"]'); ok('«Mostra altri» → 38 righe', (await p.evaluate(()=>document.querySelectorAll('.rh-row').length))===38);
 await setv(p,'#rhQ','zz1007'); ok('ricerca per codice, anche senza spazio', (await p.evaluate(()=>document.querySelectorAll('.rh-row').length))===1);
 await p.evaluate(()=>{window.__q=document.getElementById('rhQ');}); await setv(p,'#rhQ','campione');
 ok('ricerca su tutti i clienti: «Aggiungi codice», il campo tiene il fuoco', /Lucia Campione.*Aggiungi codice/.test(await txt(p,'#rhList'))&&await p.evaluate(()=>document.activeElement===window.__q));
 await click(p,'[data-act="rh-mod"][data-id="c2"]'); await setv(p,'#rhIn','  Ab 222  '); await p.evaluate(()=>refreshCodici());
 ok('un ridisegno non perde il codice che si sta scrivendo', await p.evaluate(()=>document.activeElement.id==='rhIn'&&document.activeElement.value==='  Ab 222  '));
 await key(p,'#rhIn','Enter'); await w(400);
 ok('codice salvato com’è scritto (solo trim)', (await doc(p,'clienti/c2')).codRH==='Ab 222');
 ok('codice copiato nell’intervento aperto', (await doc(p,'interventi/a2')).codRH==='Ab 222');
 await setv(p,'#rhQ','aurora'); await click(p,'[data-act="rh-mod"][data-id="c1"]'); await setv(p,'#rhIn','RH 99'); await key(p,'#rhIn','Escape'); await w(200);
 ok('Esc annulla', (await doc(p,'clienti/c1')).codRH==='RH 11111'&&!await p.evaluate(()=>!!document.getElementById('rhIn')));
 await click(p,'[data-act="rh-mod"][data-id="c1"]'); await setv(p,'#rhIn','RH 12222'); await shot(p,'rh1b-codici-modifica'); await click(p,'[data-act="rh-salva"]'); await w(400);
 ok('codice corretto → aggiornato nell’aperto, non nel chiuso', (await doc(p,'interventi/a1')).codRH==='RH 12222'&&(await doc(p,'interventi/a3')).codRH==='RH 11111');
 await click(p,'[data-act="rh-mod"][data-id="c1"]'); await setv(p,'#rhIn',''); await key(p,'#rhIn','Enter'); await w(400);
 ok('campo vuoto (con conferma) toglie il codice anche dall’intervento', !(await doc(p,'clienti/c1')).codRH&&!('codRH' in (await doc(p,'interventi/a1'))));
 // salvataggio non riuscito: torna il valore di prima
 await p.evaluate(()=>{window.__csc=cliScriviCampi; cliScriviCampi=()=>Promise.reject({code:'permission-denied'}); rhSalva('c2','ERRATO');}); await w(400);
 ok('salvataggio fallito: cliente e intervento tornano com’erano', await p.evaluate(()=>clienteById('c2').codRH==='Ab 222'&&jobs.find(j=>j.id==='a2').codRH==='Ab 222'));
 await p.evaluate(()=>{cliScriviCampi=window.__csc;});
 // anagrafica
 await p.evaluate(()=>{go('anagrafica'); editingClienteId='c2'; cliFormOpen=true; mounted=null; render();}); await w(200);
 await setv(p,'#clienteForm [name="codRH"]','Ab 333'); await p.evaluate(()=>saveCliente(document.getElementById('clienteForm'))); await w(400);
 ok('Anagrafica: codice nel modulo → cliente, intervento aperto e scheda', (await doc(p,'clienti/c2')).codRH==='Ab 333'&&(await doc(p,'interventi/a2')).codRH==='Ab 333'&&/Codice RH: Ab 333/.test(await txt(p,'#anaList')));
 ok('campo «Codice RH» anche nel modulo del condominio', await p.evaluate(()=>/name="codRH"/.test(clienteFormHtml({},'condominio',false))));
 await p.evaluate(()=>{const g=cliDoppi().find(x=>x.l.some(c=>c.id==='c4')); anaUnisci={k:g.k,keep:'c3'}; return cliUnisci(g.k);}); await w(500);
 { const c=await doc(p,'clienti/c3'); ok('Unisci: resta il codice della scheda tenuta, l’altro nelle note', c.codRH==='RH 33333'&&/Nota c3/.test(c.note)&&/Altro codice RH: RH 44444/.test(c.note), JSON.stringify(c)); }
 // ---------- non riparabili ----------
 await goView(p,'riparazioni'); await w(400);
 const g=await p.evaluate(()=>{const g=labGruppi('rip',''); return Object.keys(g).map(k=>k+':'+g[k].map(r=>r.id).join(',')).join(' ');});
 ok('non_fatto solo nella cartella (da avvisare prima, poi il più vecchio)', g==='c:f1 r: t: s:n4 n:n3,n2,n1', g);
 t=await txt(p,'#app'); ok('pagina: «Non riparabili (3) ›», contati in casa, non negli altri elenchi', /Non riparabili \(3\) ›/.test(t)&&/4 motori in casa/.test(t)&&!/Cliente n\d/.test(t), t.slice(0,300));
 await shot(p,'rh2-motori');
 await click(p,'[data-act="lab-nonrip"]'); await w(200); t=await txt(p,'#app');
 ok('cartella: titolo, motivo, stato', /Non riparabili · 3 · 2 da avvisare/i.test(t)&&/Motivo n3/.test(t)&&/avvisato 8 gg fa/.test(t)&&/‹ Torna ai motori/.test(t)&&!/Storico ›/.test(t), t);
 await shot(p,'rh3-non-riparabili');
 await click(p,'[data-act="lab-wa"][data-id="n3"]'); await w(300);
 ok('WhatsApp: resta nella cartella e il messaggio lo dice', await p.evaluate(()=>labGruppi('rip','').n.some(r=>r.id==='n3'&&r.avvisatoIl))&&/resta tra i «Non riparabili»/.test(await txt(p,'body')));
 await setv(p,'#ripSearch','n2'); await w(200); ok('la ricerca funziona nella cartella', (await p.evaluate(()=>[...document.querySelectorAll('.lab-nonrip .lab-rm')].map(e=>e.dataset.id).join()))==='n2');
 await setv(p,'#ripSearch',''); await click(p,'.lab-nonrip [data-act="lab-cons"][data-id="n1"]'); await w(300);
 ok('«Consegnato» → va nello Storico', await p.evaluate(()=>labGruppi('rip','').s.some(r=>r.id==='n1')));
 await goView(p,'centraline'); await w(300); ok('Centraline: «Non riparabili (1) ›»', /Non riparabili \(1\) ›/.test(await txt(p,'#app')));
 // ---------- manuali ----------
 await goView(p,'manuali'); await w(300);
 ok('marche riconosciute da titolo e categoria', (await marche(p,'#app'))==='Tutti 3|BFT 1|SOMFY 1|Senza marca 1', await marche(p,'#app'));
 await setv(p,'#manT','BX-78 installazione'); await setv(p,'#manU','https://drive.google.com/file/d/prova-came'); await setv(p,'#manM','came'); await click(p,'[data-act="man-add"]'); await w(300);
 ok('marca nuova → pulsante nuovo, e la marca è salvata', /\|CAME 1\|/.test(await marche(p,'#app'))&&(await doc(p,'lavoratori/w1')).manuali.some(x=>x.m==='CAME'), await marche(p,'#app'));
 await setv(p,'#manB','https://drive.google.com/file/d/prova-x1 Uno\nhttps://drive.google.com/file/d/prova-x2 Due'); await setv(p,'#manN','marca prova'); await click(p,'[data-act="man-bulk"]'); await w(300);
 ok('aggiunta di più manuali con la marca', /MARCA PROVA 2/.test(await marche(p,'#app')), await marche(p,'#app'));
 await click(p,'.man-mk[data-m="SENZA MARCA"]'); await w(200);
 ok('filtro «Senza marca»', (await p.evaluate(()=>[...document.querySelectorAll('.man-row strong')].map(e=>e.textContent).join()))==='ALCOR N');
 await click(p,'.man-chk'); await setv(p,'#manA','somfy'); ok('spunta: «1 selezionato»', /1 selezionato/.test(await txt(p,'#manBar')));
 await shot(p,'rh4-manuali'); await click(p,'[data-act="man-assegna"]'); await w(300);
 ok('«Assegna ai selezionati»: SOMFY 2, «Senza marca» sparisce', /SOMFY 2/.test(await marche(p,'#app'))&&!/Senza marca/.test(await marche(p,'#app')), await marche(p,'#app'));
 await p.evaluate(()=>{const id=manList().find(x=>x.m==='CAME').id; manSave(manList().filter(x=>x.id!==id));}); await w(200);
 ok('tolto l’ultimo CAME: il pulsante sparisce', !/CAME/.test(await marche(p,'#app')));
 ok('Controllo: prova «Codici» a posto', await p.evaluate(()=>ctlFunzioni().some(x=>x.nome==='Codici'&&x.liv==='ok')));
 await p.evaluate(()=>{applyTheme('dark'); go('codici');}); await shot(p,'rh5-codici-scuro');
 await p.setViewport({width:390,height:844,isMobile:true}); await w(300); await shot(p,'rh6-codici-telefono');
 ok('telefono: nessuno scorrimento di lato', await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 ok('ufficio: nessun errore JavaScript', !p.errs.length, JSON.stringify(p.errs));
 // ---------- lavoratore ----------
 p=await open(b,dati('lavoratore'),{width:390,height:844,isMobile:true});
 ok('lavoratore: nessun menu Codici', !await p.evaluate(()=>!!document.querySelector('[data-view="codici"]')));
 await p.evaluate(()=>{view='codici'; render();}); ok('lavoratore: la pagina Codici non si apre', await p.evaluate(()=>{const r=!document.getElementById('rhList')&&!document.querySelector('.rh-row'); view='panoramica'; render(); return r;}));
 await click(p,'[data-act="w-open"][data-id="a1"]'); await w(300);
 ok('lavoratore: vede il codice, prima dello stato', /CODICE RH RH 11111/.test(await txt(p,'.rh-wbox'))&&await p.evaluate(()=>document.querySelector('.rh-wbox').previousElementSibling.classList.contains('sheet-head')));
 ok('lavoratore: nessun tasto copia', await p.evaluate(()=>!document.querySelector('.rh-wbox button,.rh-wbox [data-act]')&&!/copia/i.test(document.getElementById('wOverlay').innerText)));
 await shot(p,'rh7-operaio');
 await p.evaluate(()=>{const j=jobs.find(x=>x.id==='a1'); delete j.codRH; wSheetRender();}); ok('senza codice non compare nulla', !await p.evaluate(()=>!!document.querySelector('.rh-wbox')));
 await click(p,'[data-act="w-close"]'); await click(p,'[data-act="man-open"]'); await w(300);
 ok('manuali del lavoratore: pulsanti, si apre su «Tutti»', (await marche(p,'#manRes'))==='Tutti 3|BFT 1|SOMFY 1|Senza marca 1'&&await p.evaluate(()=>document.querySelector('#manRes .man-mk[aria-pressed="true"]').dataset.m===''), await marche(p,'#manRes'));
 await click(p,'#manRes .man-mk[data-m="BFT"]'); await w(200); await shot(p,'rh8-manuali-operaio');
 ok('marca scelta: solo BFT', (await p.evaluate(()=>document.querySelectorAll('#manRes .w-row').length))===1);
 await setv(p,'#manQ','ixengo'); ok('marca e ricerca insieme', /Nessun manuale corrisponde/.test(await txt(p,'#manRes')));
 ok('lavoratore: nessun errore JavaScript', !p.errs.length, JSON.stringify(p.errs));
 console.log(fails?fails+' FAIL':'TUTTO PASS'); await b.close(); process.exit(fails?1:0);})().catch(e=>{console.error(e);process.exit(1);});
