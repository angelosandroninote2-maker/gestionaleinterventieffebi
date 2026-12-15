// Scarico merci: motivo obbligatorio, sparo noto → giacenza giù e movimento «scarico» con motivo, codice sconosciuto rifiutato,
// oltre la disponibilità chiede conferma, «Annulla» = storno (nessun movimento cancellato), chiusura e storico separato dai carichi,
// ricarica → scarico aperto ancora lì, stampa, movimenti nella scheda e nelle stampe, sotto scorta, lavoratore, letture.
const puppeteer=require('./cdp.js'); const {APP,AUTH,FS}=require('./mock-firebase.js');
const w=ms=>new Promise(r=>setTimeout(r,ms)); let fails=0; const ok=(n,c,x)=>{ if(!c) fails++; console.log(c?'PASS':'FAIL',n,c?'':(x||'')); };
const D={
 'listino/prodotti-1':{id:'prodotti-1',fonte:'prodotti',parte:1,items:[{c:'D111',d:'FOTOCELLULA BFT',p:50,m:'BFT'},{c:'P111633',d:'MOTORE DEIMOS ULTRA',p:400,m:'BFT'},{c:'MITTO',d:'TELECOMANDO MITTO',p:30,m:'BFT'}]},
 'listino/info-prodotti':{id:'info-prodotti',fonte:'prodotti',info:true,n:3,importato:'2026-12-01T10:00:00.000Z',versione:'luglio 2026'},
 'articoli/a1':{id:'a1',codice:'D111',codici:['8027908000017'],descrizione:'FOTOCELLULA BFT',marca:'BFT',giacenza:10,scortaMin:8},
 'articoli/a2':{id:'a2',codice:'P111633',codici:[],descrizione:'MOTORE DEIMOS ULTRA',marca:'BFT',giacenza:1},
 'articoli/a9':{id:'a9',codice:'',codici:['111222333444'],descrizione:'',marca:'',giacenza:0,sospesoQta:2,daAbbinare:true},
 'carichi/c1':{id:'c1',bolla:'BOLLA VECCHIA',chiuso:'2026-12-01T10:00:00.000Z',chiusoDa:'ufficio@esempio.it',righe:[{s:'s1',t:'2026-12-01T09:00:00.000Z',aid:'a1',qta:3,nome:'FOTOCELLULA BFT',cod:'D111'}]},
 'lavoratori/w1':{id:'w1',nome:'Mario Rossi',attivo:true,colore:0}};
async function open(b,utente,mobile,docs){const p=await (await b.createBrowserContext()).newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); p.on('dialog',d=>d.accept());
 await p.setViewport(mobile?{width:390,height:844,isMobile:true}:{width:1366,height:900});
 await p.evaluateOnNewDocument((D,u)=>{window.__mock={docs:D,user:{uid:'u1',email:u.email}}; window.__mock.docs['utenti/u1']=u; window.print=()=>{};},docs||D,utente);
 await p.setBypassServiceWorker(true); await p.setRequestInterception(true);
 p.on('request',r=>{const u=r.url();const m=/firebase-(app|auth|firestore)\.js/.exec(u); if(m) r.respond({status:200,contentType:'application/javascript',headers:{'access-control-allow-origin':'*'},body:{app:APP,auth:AUTH,firestore:FS}[m[1]]}); else if(/localhost/.test(u)) r.continue(); else r.abort();});
 await p.goto(process.argv[2]||'http://localhost:8080/index.html'); await w(3000); p.errs=errs; return p;}
const click=(p,sel)=>p.evaluate(s=>{const e=document.querySelector(s); if(!e) return false; e.click(); return true;},sel);
const goView=(p,v)=>p.evaluate(v=>{const e=document.createElement('button'); e.dataset.act='go'; e.dataset.view=v; document.body.appendChild(e); e.click(); e.remove();},v);
const spara=(p,code,q)=>p.evaluate((c,q)=>{const i=document.querySelector('#scaIn'), n=document.querySelector('#scaQta'); i.value=c; n.value=q; document.querySelector('#scaForm').requestSubmit();},code,q||1);
const has=(p,s)=>p.evaluate(s=>!!document.querySelector(s),s);
const docs=p=>p.evaluate(()=>__mock.docs);
const txt=(p,s)=>p.evaluate(s=>((document.querySelector(s)||{}).textContent||''),s);
const movs=d=>Object.keys(d).filter(k=>k.startsWith('movimenti/')).map(k=>d[k]);
const reads=p=>p.evaluate(()=>__mock.reads);
const readLog=(p,from)=>p.evaluate(f=>__mock.log.slice(f).map(x=>x[0]).join(', '),from);
(async()=>{const b=await puppeteer.launch();
 let p=await open(b,{email:'ufficio@esempio.it',ruolo:'ufficio'});
 await goView(p,'magazzino'); await w(1200);
 // letture: Carico merci (la scheda che si apre per prima) non legge nulla di nuovo
 ok('il tab «Scarico merci» c’è, accanto a «Carico merci»', await p.evaluate(()=>{const t=[...document.querySelectorAll('[data-act="mag-tab"]')].map(e=>e.dataset.tab); return t.indexOf('scarico')===t.indexOf('carico')+1;}));
 ok('nessun ascolto dello scarico finché si è in Carico merci', !/scarico-aperto/.test(await readLog(p,0)));
 const l0=(await p.evaluate(()=>__mock.log.length)), r0=await reads(p);
 await click(p,'[data-act="mag-tab"][data-tab="scarico"]'); await w(800);
 ok('aprire la scheda costa 1 lettura (il documento dello scarico aperto)', (await reads(p))-r0===1 && /snap carichi\/scarico-aperto/.test(await readLog(p,l0)), (await reads(p))-r0+' '+await readLog(p,l0));
 ok('riga fissa: il materiale dei clienti NON si scarica qui', /materiale montato dai clienti NON si scarica qui/.test(await txt(p,'#scaPanel')));
 // 1) motivo obbligatorio
 await spara(p,'8027908000017',2); await w(400);
 let d=await docs(p);
 ok('senza motivo: niente scaricato e messaggio', d['articoli/a1'].giacenza===10 && /Scegli prima il motivo/.test(await txt(p,'#scanFlash')), await txt(p,'#scanFlash'));
 // «Altro» chiede la nota
 await click(p,'[data-act="sca-mot"][data-k="altro"]'); await w(300);
 ok('«Altro» mostra la nota obbligatoria', await has(p,'#scaNota'));
 await spara(p,'8027908000017',1); await w(300);
 ok('«Altro» senza nota: niente scaricato', (await docs(p))['articoli/a1'].giacenza===10 && /scrivi la nota/.test(await txt(p,'#scanFlash')));
 await click(p,'[data-act="sca-mot"][data-k="banco"]'); await w(300);
 ok('«Vendita al banco» scelto, la nota sparisce', !await has(p,'#scaNota') && await p.evaluate(()=>document.querySelector('[data-k="banco"]').getAttribute('aria-pressed')==='true'));
 await p.evaluate(()=>{const e=document.querySelector('#scaRif'); e.value='Rossi Mario'; e.dispatchEvent(new Event('change',{bubbles:true}));}); await w(300);
 // 2) sparo noto
 await spara(p,'8027908000017',2); await w(500);
 d=await docs(p); let m=movs(d).find(x=>x.tipo==='scarico'&&x.articoloId==='a1');
 ok('sparo noto: fotocellula 10 → 8', d['articoli/a1'].giacenza===8, d['articoli/a1'].giacenza);
 ok('movimento «scarico» −2 con motivo, riferimento, chi e quando', m && m.qta===-2 && m.motivo==='banco' && m.rif==='Rossi Mario' && m.chi==='ufficio@esempio.it' && m.quando && !m.jobId, JSON.stringify(m));
 ok('fascia verde con «ne restano 8»', /−2 FOTOCELLULA BFT · ne restano 8/.test(await txt(p,'#scanFlash')), await txt(p,'#scanFlash'));
 ok('«Questo scarico» salvato in carichi/scarico-aperto con tipo scarico', (d['carichi/scarico-aperto']||{}).tipo==='scarico' && d['carichi/scarico-aperto'].righe.length===1 && d['carichi/scarico-aperto'].motivo==='banco');
 ok('motivo e riferimento bloccati dopo il primo pezzo', await p.evaluate(()=>document.querySelector('[data-k="reso"]').disabled && document.querySelector('#scaRif').disabled));
 ok('sotto scorta subito (8 ≤ minimo 8): pallino rosso dell’Inventario', (await txt(p,'#magCntB')).trim()==='1', await txt(p,'#magCntB'));
 // 3) codici sconosciuti / non in magazzino / da abbinare
 const nArt=Object.keys(d).filter(k=>k.startsWith('articoli/')).length, nMov=movs(d).length;
 await spara(p,'3660849000011',1); await w(400);
 ok('codice sconosciuto: rifiutato con messaggio', /non trovato in magazzino/.test(await txt(p,'#scanFlash')), await txt(p,'#scanFlash'));
 await spara(p,'MITTO',1); await w(400);
 ok('articolo di listino non in magazzino: rifiutato', /non è in magazzino/.test(await txt(p,'#scanFlash')), await txt(p,'#scanFlash'));
 await spara(p,'111222333444',1); await w(400);
 ok('codice da abbinare: rifiutato', /ancora da abbinare/.test(await txt(p,'#scanFlash')), await txt(p,'#scanFlash'));
 d=await docs(p);
 ok('nessun articolo creato, nessun codice in sospeso, nessun movimento', Object.keys(d).filter(k=>k.startsWith('articoli/')).length===nArt && movs(d).length===nMov && d['articoli/a9'].sospesoQta===2);
 // 4) oltre la disponibilità
 await spara(p,'P111633',3); await w(400);
 ok('3 Deimos con 1 disponibile: riquadro rosso di conferma, niente scaricato', await has(p,'#scaConf') && (await docs(p))['articoli/a2'].giacenza===1 && /risulta solo 1 pezzo/.test(await txt(p,'#scaConf')), await txt(p,'#scaConf'));
 await spara(p,'8027908000017',1); await w(400);
 ok('un altro sparo annulla la richiesta: Deimos non scaricato, fotocellula sì (8 → 7)', !await has(p,'#scaConf') && (await docs(p))['articoli/a2'].giacenza===1 && (await docs(p))['articoli/a1'].giacenza===7);
 await spara(p,'P111633',3); await w(400);
 await click(p,'[data-act="sca-conf-ok"]'); await w(500);
 d=await docs(p);
 ok('confermato: Deimos 1 → −2 con movimento −3', d['articoli/a2'].giacenza===-2 && movs(d).some(x=>x.articoloId==='a2'&&x.tipo==='scarico'&&x.qta===-3));
 // 5) ricerca per nome (solo articoli in magazzino)
 await spara(p,'deimos',1); await w(400);
 ok('nome scritto: elenco degli articoli in magazzino', /MOTORE DEIMOS ULTRA/.test(await txt(p,'#scaRes')) && await has(p,'#scaQ'));
 await p.evaluate(()=>{const e=document.querySelector('#scaQ'); e.value='mitto'; e.dispatchEvent(new Event('input',{bubbles:true}));}); await w(200);
 ok('un articolo solo di listino non compare nella ricerca', /Nessun articolo in magazzino/.test(await txt(p,'#scaRes')));
 await p.evaluate(()=>{const e=document.querySelector('#scaQ'); e.value='fotocellula'; e.dispatchEvent(new Event('input',{bubbles:true})); e.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));}); await w(500);
 ok('scelto con Invio: fotocellula 7 → 6', (await docs(p))['articoli/a1'].giacenza===6);
 // 6) Annulla = storno, nessun movimento cancellato
 d=await docs(p); const prima=movs(d).length, ids=movs(d).map(x=>x.id);
 await click(p,'[data-act="sca-undo"][data-id="a1"]'); await w(500);
 d=await docs(p); const st=movs(d).find(x=>x.storno!==undefined);
 ok('«Annulla»: giacenza rimessa (6 → 7)', d['articoli/a1'].giacenza===7, d['articoli/a1'].giacenza);
 ok('«Annulla»: nessun movimento cancellato, aggiunto uno storno «scarico» +1', ids.every(i=>d['movimenti/'+i]) && movs(d).length===prima+1 && st && st.tipo==='scarico' && st.qta===1 && st.motivo==='banco' && st.storno, JSON.stringify(st));
 // 7) scheda articolo e stampe dei movimenti
 await p.evaluate(()=>{const b=document.createElement('button'); b.dataset.act='art-open'; b.dataset.id='a1'; document.body.appendChild(b); b.click(); b.remove();}); await w(700);
 const sch=await txt(p,'#artMovList');
 ok('scheda articolo: «Uscita −2 … Vendita al banco · Rif. Rossi Mario» e «Uscita annullata +1»', /Uscita -2/.test(sch) && /Vendita al banco · Rif\. Rossi Mario/.test(sch) && /Uscita annullata \+1/.test(sch), sch.slice(0,400));
 await click(p,'[data-act="stp-open"][data-k="movart"]'); await w(300);
 let h=await p.evaluate(()=>stpUltima);
 ok('stampa movimenti dell’articolo: motivo al posto del cliente', /Vendita al banco · Rif\. Rossi Mario/.test(h) && !/Cliente: Rossi/.test(h));
 await p.evaluate(()=>{artId=null; renderArt();}); await w(200);
 await click(p,'[data-act="mag-tab"][data-tab="inventario"]'); await w(500);
 await click(p,'[data-act="stp-open"][data-k="per"]'); await w(200);
 await click(p,'[data-act="stp-conta"]'); await w(400); await click(p,'[data-act="stp-go"]'); await w(500);
 h=await p.evaluate(()=>stpUltima);
 ok('Movimenti per periodo: «Uscita» con il motivo, uscite della fotocellula al netto dello storno (−4+1 = −3)', /Vendita al banco/.test(h) && /Uscita annullata/.test(h) && /<td class="n">-3<\/td>/.test(h), h.slice(-1500));
 await click(p,'[data-act="mag-tab"][data-tab="scarico"]'); await w(600);
 // 8) stampa dello scarico aperto
 await click(p,'[data-act="stp-open"][data-k="scarico"][data-id="aperto"]'); await w(200);
 await p.evaluate(()=>{const c=document.querySelector('[data-stp="prezzi"]'); c.click();}); await w(100); await click(p,'[data-act="stp-go"]'); await w(300);
 h=await p.evaluate(()=>stpUltima);
 ok('stampa dello scarico: motivo, riferimento, prezzi e firma', /Scarico merci/.test(h) && /Vendita al banco/.test(h) && /Rossi Mario/.test(h) && /Prezzo listino/.test(h) && /Ricevuto da/.test(h));
 // 9) ricarica → scarico aperto ancora lì
 let snap=await docs(p);
 p=await open(b,{email:'ufficio@esempio.it',ruolo:'ufficio'},false,snap);
 await goView(p,'magazzino'); await w(800); await click(p,'[data-act="mag-tab"][data-tab="scarico"]'); await w(800);
 ok('dopo la ricarica «Questo scarico» c’è ancora, col motivo bloccato', /FOTOCELLULA BFT/.test(await txt(p,'#scaList')) && /MOTORE DEIMOS/.test(await txt(p,'#scaList')) && /Rossi Mario/.test(await txt(p,'#scaList')) && await p.evaluate(()=>document.querySelector('[data-k="reso"]').disabled), await txt(p,'#scaList'));
 // 10) chiudi e storico separato
 await click(p,'[data-act="sca-close"]'); await w(100); await click(p,'[data-act="sca-close"]'); await w(600);
 d=await docs(p); const ch=Object.keys(d).filter(k=>/^carichi\/s[0-9a-z]+$/.test(k)&&k!=='carichi/scarico-aperto').map(k=>d[k]);
 ok('«Chiudi scarico»: archiviato con tipo, motivo, righe; quello aperto è vuoto e senza motivo', ch.length===1 && ch[0].tipo==='scarico' && ch[0].motivo==='banco' && ch[0].chiusoS && !ch[0].chiuso && ch[0].righe.length===3 && d['carichi/scarico-aperto'].righe.length===0 && !d['carichi/scarico-aperto'].motivo, JSON.stringify(ch[0]&&ch[0].tot));
 const r1=await reads(p);
 await click(p,'[data-act="sca-prev"]'); await w(500);
 ok('«Scarichi precedenti»: c’è lo scarico, non il carico vecchio', /Vendita al banco/.test(await txt(p,'#scaPrev')) && !/BOLLA VECCHIA/.test(await txt(p,'#scaPrev')), await txt(p,'#scaPrev'));
 ok('«Scarichi precedenti» legge solo gli scarichi (1 lettura)', (await reads(p))-r1===1, (await reads(p))-r1);
 await click(p,'[data-act="stp-open"][data-k="scarico"]:not([data-id="aperto"])'); await w(200); await click(p,'[data-act="stp-go"]'); await w(300);
 ok('stampa di uno scarico chiuso', /Scarico chiuso il/.test(await p.evaluate(()=>stpUltima)));
 await click(p,'[data-act="mag-tab"][data-tab="carico"]'); await w(600);
 await click(p,'[data-act="car-prev"]'); await w(500);
 ok('«Carichi precedenti»: c’è il carico vecchio (senza tipo), non lo scarico', /BOLLA VECCHIA/.test(await txt(p,'#carPrev')) && !/Vendita al banco/.test(await txt(p,'#carPrev')), await txt(p,'#carPrev'));
 ok('uscendo dalla scheda lo scarico aperto non è più ascoltato', await p.evaluate(()=>!sectionSubs['sca-aperto']));
 ok('nessun errore JavaScript (ufficio)', !p.errs.length, p.errs.join(' | '));
 // 11) telefono
 snap=await docs(p);
 let pm=await open(b,{email:'t@esempio.it',ruolo:'titolare'},true,snap);
 await goView(pm,'magazzino'); await w(800); await click(pm,'[data-act="mag-tab"][data-tab="scarico"]'); await w(800);
 await click(pm,'[data-act="sca-mot"][data-k="guasto"]'); await w(300);
 const lay=await pm.evaluate(()=>{const r=s=>document.querySelector(s).getBoundingClientRect(); const mb=[...document.querySelectorAll('[data-act="sca-mot"]')].map(e=>e.getBoundingClientRect()); return {iw:r('#scaIn').width, q:r('#scaQta').top, bt:r('#scaForm button[type=submit]').top, br:r('#scaForm button[type=submit]').right, mh:Math.min(...mb.map(x=>x.height)), mr:Math.max(...mb.map(x=>x.right)), vw:innerWidth, sw:document.documentElement.scrollWidth};});
 ok('telefono: campo largo, Pezzi e Togli sulla stessa riga, motivi grandi e dentro lo schermo', lay.iw>=300 && Math.abs(lay.q-lay.bt)<30 && lay.br<=lay.vw && lay.mh>=44 && lay.mr<=lay.vw && lay.sw<=lay.vw, JSON.stringify(lay));
 await spara(pm,'8027908000017',1); await w(500);
 const mt=movs(await docs(pm)).find(x=>x.motivo==='guasto');
 ok('telefono: scarico «Guasto / rotto» del titolare', mt && mt.qta===-1 && mt.ruolo==='titolare');
 ok('nessun errore JavaScript (telefono)', !pm.errs.length, pm.errs.join(' | '));
 // 12) lavoratore: niente magazzino
 let pw=await open(b,{email:'w@esempio.it',ruolo:'lavoratore',workerId:'w1'},true,await docs(pm));
 await goView(pw,'magazzino'); await w(500);
 ok('lavoratore: niente scarico né magazzino', !await has(pw,'#scaIn') && !await has(pw,'[data-tab="scarico"]') && !/scarico-aperto|carichi/.test(await readLog(pw,0)));
 await b.close(); console.log(fails?'FALLITI: '+fails:'TUTTI PASS'); process.exit(fails?1:0);
})().catch(e=>{console.log('FAIL errore',e&&e.stack||e); process.exit(1);});
