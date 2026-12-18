// Materiale e ore dal lavoratore (interventi e motori in laboratorio), scarico dal magazzino senza doppioni,
// manodopera in pre-fattura e nel PDF, motori smontati (solo ufficio/titolare). Il lavoratore non vede mai prezzi.
const puppeteer=require('./cdp.js'); const {APP,AUTH,FS}=require('./mock-firebase.js');
const w=ms=>new Promise(r=>setTimeout(r,ms)); const ok=(n,c,x)=>console.log(c?'PASS':'FAIL',n,c?'':(x||''));
const pad=n=>String(n).padStart(2,'0'); const day=k=>{const d=new Date(Date.now()-k*864e5);return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());};
const D={'lavoratori/w1':{id:'w1',nome:'Mario Rossi',attivo:true,colore:0,ripara:true},
 'impostazioni/azienda':{id:'azienda',ragione:'Effebi',costoOra:30},
 'listino/prodotti-1':{id:'prodotti-1',fonte:'prodotti',parte:1,items:[{c:'D111',d:'FOTOCELLULA BFT',p:50,m:'BFT'},{c:'M500',d:'MOTORE ARES',p:400,m:'BFT'}]},
 'listino/ricambi-1':{id:'ricambi-1',fonte:'ricambi',parte:1,items:[{c:'R222',d:'SP SCHEDA LINX',p:80,m:'BFT'}]},
 'listino/info-prodotti':{id:'info-prodotti',fonte:'prodotti',info:true,importato:'2026-12-01T10:00:00.000Z'},
 'listino/info-ricambi':{id:'info-ricambi',fonte:'ricambi',info:true,importato:'2026-12-01T10:00:00.000Z'},
 'catalogo/prodotti-1':{id:'prodotti-1',fonte:'prodotti',parte:1,items:[{c:'D111',d:'FOTOCELLULA BFT',m:'BFT'},{c:'M500',d:'MOTORE ARES',m:'BFT'}]},
 'catalogo/ricambi-1':{id:'ricambi-1',fonte:'ricambi',parte:1,items:[{c:'R222',d:'SP SCHEDA LINX',m:'BFT'}]},
 'catalogo/info-prodotti':{id:'info-prodotti',fonte:'prodotti',info:true,n:2,parti:1,quando:'2026-12-02T10:00:00.000Z'},
 'catalogo/info-ricambi':{id:'info-ricambi',fonte:'ricambi',info:true,n:1,parti:1,quando:'2026-12-02T10:00:00.000Z'},
 'articoli/a1':{id:'a1',codice:'D111',codici:['8027'],descrizione:'FOTOCELLULA BFT',marca:'BFT',giacenza:10},
 'articoli/a2':{id:'a2',codice:'R222',codici:[],descrizione:'SP SCHEDA LINX',marca:'BFT',categoria:'Ricambi',giacenza:5},
 'clienti/c1':{id:'c1',tipo:'privato',nome:'Anna',cognome:'Ricci'},'clienti/c2':{id:'c2',tipo:'privato',nome:'Bruno',cognome:'Verdi'},
 'interventi/j1':{id:'j1',clienteId:'c1',data:day(0),cliente:'Anna Ricci',via:'Via Roma 1',durata:60,tipo:'Riparazione',workerId:'w1',stato:'in_corso'},
 'clienti/c3':{id:'c3',tipo:'privato',nome:'Carla',cognome:'Bianchi'},
 'interventi/j2':{id:'j2',clienteId:'c3',data:day(2),cliente:'Carla Bianchi',via:'Via Po 3',durata:60,tipo:'Riparazione',workerId:'w1',stato:'da_completare',causale:'ORE=3;PERS=2',noteLavoratore:'Manca il motore',esitoDa:'lavoratore'},
 'interventi/r1':{id:'r1',rip:true,num:'R-2026-001',data:day(1),cliente:'Bruno Verdi',clienteId:'c2',modello:'BFT Ares 1500',difetto:'Non parte',workerId:'w1',stato:'da_fare'}};
async function open(b,utente,mobile){const p=await (await b.createBrowserContext()).newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); p.on('dialog',d=>d.accept());
 await p.setViewport(mobile?{width:420,height:900,isMobile:true}:{width:1366,height:900});
 await p.evaluateOnNewDocument((D,u)=>{window.__mock={docs:D,user:{uid:'u1',email:'x@esempio.it'}}; window.__mock.docs['utenti/u1']=u; window.__saved=[]; window.claude={use:async()=>({save:async o=>{window.__saved.push(o);}})};},D,utente);
 await p.setBypassServiceWorker(true); await p.setRequestInterception(true);
 p.on('request',r=>{const u=r.url();const m=/firebase-(app|auth|firestore)\.js/.exec(u); if(m) r.respond({status:200,contentType:'application/javascript',headers:{'access-control-allow-origin':'*'},body:{app:APP,auth:AUTH,firestore:FS}[m[1]]}); else if(/localhost/.test(u)) r.continue(); else r.abort();});
 await p.goto(process.argv[2]||'http://localhost:8080/index.html'); await w(3000); p.errs=errs; return p;}
const click=(p,sel)=>p.evaluate(s=>{const e=document.querySelector(s); if(!e) return false; e.click(); return true;},sel);
const type=(p,sel,v)=>p.evaluate((s,v)=>{const e=document.querySelector(s); if(!e) return false; e.focus(); e.value=v; e.dispatchEvent(new Event('input',{bubbles:true})); return true;},sel,v);
const act=(p,a,id)=>p.evaluate((a,id)=>{const e=document.createElement('button'); e.dataset.act=a; if(id) e.dataset.id=id; document.body.appendChild(e); e.click(); e.remove();},a,id);
const path=require('path'), fs=require('fs'); const OUT=process.env.OUT||'';
const shot=async(p,n,sel)=>{ if(!OUT) return; if(sel) await p.evaluate(s=>{const e=document.querySelector(s); if(e) e.scrollIntoView({block:'start'});},sel); await w(150); await p.screenshot({path:path.join(OUT,n+'.png')}); };
const goView=(p,v)=>p.evaluate(v=>{const e=document.createElement('button'); e.dataset.act='go'; e.dataset.view=v; document.body.appendChild(e); e.click(); e.remove();},v);
const res=p=>p.evaluate(()=>((document.getElementById('cpRes')||{}).textContent||''));
const giac=p=>p.evaluate(()=>({a1:__mock.docs['articoli/a1'].giacenza, a2:__mock.docs['articoli/a2'].giacenza}));
const savePdf=async(p,re,nome)=>{ const s=await p.evaluate(re=>{const f=(window.__saved||[]).filter(x=>new RegExp(re).test(x.filename)).pop(); if(!f) return ''; const b=f.data; let s=''; for(let i=0;i<b.length;i++) s+=typeof b==='string'?b[i]:String.fromCharCode(b[i]); return s;},re);
  if(OUT&&s){ fs.writeFileSync(path.join(OUT,nome+'.pdf'),Buffer.from(s,'latin1')); } return s; };
const pdfShot=async(b,nome)=>{ if(!OUT) return; const f=path.join(OUT,nome+'.pdf'); if(!fs.existsSync(f)) return; const pg=await (await b.createBrowserContext()).newPage(); await pg.setViewport({width:1000,height:1300});
  await pg.goto('file:///'+f.replace(/\\/g,'/')); await w(2500); await pg.screenshot({path:path.join(OUT,nome+'.png')}); };
(async()=>{const b=await puppeteer.launch();
 // ---------- 7a) giacenze prima ----------
 let p=await open(b,{email:'x@esempio.it',ruolo:'titolare'});
 await goView(p,'magazzino'); await w(300); await click(p,'[data-act="mag-tab"][data-tab="inventario"]'); await w(1200);
 await shot(p,'7a-giacenze-prima','#artList');
 let g0=await giac(p); ok('giacenze iniziali: fotocellula 10, scheda 5', g0.a1===10&&g0.a2===5, JSON.stringify(g0));
 // ---------- 8a) «Da completare» riprogrammato: la giornata chiusa resta nelle ore ----------
 await goView(p,'panoramica'); await act(p,'open-job','j2'); await w(500); await click(p,'#overlay [data-act="edit-job"].primary'); await w(600);
 await p.evaluate(d=>{const i=document.querySelector('#jobForm [name=data]'); i.value=d; document.querySelector('#jobForm').requestSubmit();},day(0)); await w(900);
 let j2=await p.evaluate(()=>__mock.docs['interventi/j2']);
 ok('riprogrammato: giornata del '+day(2)+' (3 h × 2 persone) conservata in «giornate», intervento di nuovo «Da fare»', j2.stato==='da_fare' && j2.data===day(0) && !j2.causale && (j2.giornate||[]).length===1 && j2.giornate[0].data===day(2) && j2.giornate[0].ore===3 && j2.giornate[0].pers===2, JSON.stringify(j2));
 Object.assign(D, await p.evaluate(()=>__mock.docs));
 // ---------- 1) lavoratore: intervento ----------
 p=await open(b,{email:'x@esempio.it',ruolo:'lavoratore',workerId:'w1'},true);
 await click(p,'[data-act="w-open"][data-id="j1"]'); await w(400);
 await shot(p,'1a-lavoratore-scheda-intervento');
 ok('lavoratore: nella scheda aperta niente «Materiale usato» (compare dopo «Fatto»)', await p.evaluate(()=>!document.querySelector('[data-act="wm-open"]') && !/Materiale usato/.test(document.getElementById('wOverlay').textContent)));
 await click(p,'[data-act="w-fatto"][data-id="j1"]'); await w(400);
 ok('lavoratore: «Fatto» → «Hai usato materiale?» → SÌ', await click(p,'[data-act="cp-yes"]')); await w(800);
 await type(p,'#cpQ','fotoc'); await w(250);
 ok('ricerca per nome: suggerimenti mentre scrive', /FOTOCELLULA BFT/.test(await res(p)));
 ok('cursore resta nella ricerca', await p.evaluate(()=>document.activeElement && document.activeElement.id==='cpQ'));
 await shot(p,'1b-ricerca-per-nome');
 await type(p,'#cpQ','R222'); await w(250);
 ok('ricerca per codice (R222 → SP SCHEDA LINX)', /SP SCHEDA LINX/.test(await res(p)) && !/FOTOCELLULA/.test(await res(p)));
 await shot(p,'1c-ricerca-per-codice');
 await type(p,'#cpQ','bft'); await w(200);
 await click(p,'[data-act="cp-f"][data-f="ricambi"]'); await w(250);
 let t=await res(p); ok('filtro Ricambi: solo la scheda', /SP SCHEDA/.test(t) && !/FOTOCELLULA|MOTORE ARES/.test(t), t);
 await shot(p,'1d-filtro-ricambi');
 await click(p,'[data-act="cp-f"][data-f="prodotti"]'); await w(250);
 t=await res(p); ok('filtro Prodotti: fotocellula e motore, niente scheda', /FOTOCELLULA/.test(t) && /MOTORE ARES/.test(t) && !/SP SCHEDA/.test(t), t);
 await shot(p,'1e-filtro-prodotti');
 await click(p,'[data-act="cp-f"][data-f=""]'); await w(200);
 await type(p,'#cpQ','fotoc'); await w(200); await click(p,'[data-act="cp-pick"]'); await w(400);
 await type(p,'#cpQ','R222'); await w(200); await click(p,'[data-act="cp-pick"]'); await w(400);
 let k=await p.evaluate(()=>cp.righe[0].k);
 await click(p,`[data-act="cp-q"][data-k="${k}"][data-d="1"]`); await w(300);
 await click(p,`[data-act="cp-q"][data-k="${k}"][data-d="1"]`); await w(300);
 await click(p,`[data-act="cp-q"][data-k="${k}"][data-d="-1"]`); await w(400);
 await shot(p,'1f-quantita-piu-meno');
 let j=await p.evaluate(()=>({matUsato:cp.righe}));
 ok('quantità +/-: fotocellula 2, scheda 1', (j.matUsato||[]).length===2 && j.matUsato[0].c==='D111' && j.matUsato[0].q===2 && j.matUsato[1].q===1, JSON.stringify(j.matUsato));
 ok('nessun prezzo o € sullo schermo del lavoratore', await p.evaluate(()=>!/€|prezz/i.test(document.body.innerText)));
 await click(p,'[data-act="cp-next"]'); await w(300);
 await click(p,'[data-act="cp-ore"][data-v="2"]'); await click(p,'[data-act="cp-pers"][data-v="2"]'); await w(200);
 await click(p,'[data-act="cp-next"]'); await w(300); await click(p,'[data-act="cp-next"]'); await w(300);
 ok('riepilogo: materiale indicato con le quantità', await p.evaluate(()=>/FOTOCELLULA BFT × 2/.test(document.getElementById('cpOverlay').textContent)));
 await shot(p,'1g-chiusura-riepilogo');
 await click(p,'[data-act="cp-ok"]'); await w(1900);
 j=await p.evaluate(()=>__mock.docs['interventi/j1']);
 ok('chiuso «Fatto» con ore 2 h × 2 persone', j.stato==='fatto' && j.causale==='ORE=2;PERS=2', JSON.stringify(j));
 ok('nessun prezzo nelle righe salvate dal lavoratore', (j.matUsato||[]).length===2 && !/"p"|prezzo/.test(JSON.stringify(j.matUsato)));
 await click(p,'[data-act="w-open"][data-id="j1"]'); await w(400);
 ok('dopo la chiusura il lavoratore non modifica più il materiale', await p.evaluate(()=>!document.querySelector('[data-act="wm-q"],[data-act="wm-del"],[data-act="wm-open"]') && /FOTOCELLULA/.test(document.getElementById('wOverlay').textContent)));
 await shot(p,'1h-scheda-dopo-chiusura');
 await click(p,'[data-act="w-close"]'); await w(200);
 // ---------- 2) lavoratore: motore in laboratorio ----------
 await click(p,'[data-act="rip-open"]'); await w(300); await click(p,'[data-act="rip-wopen"][data-id="r1"]'); await w(300);
 await click(p,'[data-act="rip-wok"]'); await w(300);
 ok('motore: senza ore non si chiude', await p.evaluate(()=>__mock.docs['interventi/r1'].stato==='da_fare'));
 await click(p,'[data-act="rip-ore"][data-v="1.5"]'); await w(200);
 await click(p,'[data-act="wm-open"][data-id="r1"]'); await w(300);
 await type(p,'input[data-wmatq="r1"]','linx'); await w(200); await click(p,'[data-act="wm-pick"][data-id="r1"]'); await w(400);
 await click(p,'[data-act="wm-close"][data-id="r1"]'); await w(200);
 await type(p,'#ripWnote','Sostituita scheda');
 await shot(p,'2a-motore-ricambi-e-ore');
 await click(p,'[data-act="rip-wok"]'); await w(600);
 await click(p,'[data-act="rip-wtab"][data-tab="fatti"]'); await w(300);
 await shot(p,'2b-motore-riparato-e-provato');
 let r=await p.evaluate(()=>__mock.docs['interventi/r1']);
 ok('motore «Riparato e provato» con 1,5 h e ricambio', r.stato==='fatto' && r.causale==='ORE=1.5;PERS=1' && (r.matUsato||[]).length===1 && r.matUsato[0].c==='R222', JSON.stringify(r));
 ok('lavoratore: niente prezzi, «Motori smontati» né Magazzino', await p.evaluate(()=>!/Motori smontati|Magazzino|€/.test(document.body.innerText)));
 const letti=await p.evaluate(()=>__mock.log.map(x=>x[0]));
 ok('il telefono del lavoratore non scarica dati con prezzi (materiali, listino, articoli, motori, impostazioni, fatturazione, prefatture)', !letti.some(x=>/materiali|listino|articoli|motoriSmontati|impostazioni|fatturazione|prefatture/.test(x)), JSON.stringify(letti));
 ok('catalogo letto dal lavoratore senza prezzi', await p.evaluate(()=>{const c=Object.keys(__mock.docs).filter(k=>k.startsWith('catalogo/')).map(k=>__mock.docs[k]); return !/"p":/.test(JSON.stringify(c));}));
 ok('nessun errore JavaScript (lavoratore)', !p.errs.length, JSON.stringify(p.errs));
 Object.assign(D, await p.evaluate(()=>__mock.docs));
 // ---------- 3) ufficio: registrazione, scheda, correzione ----------
 p=await open(b,{email:'x@esempio.it',ruolo:'titolare'});
 await act(p,'open-job','j1'); await w(1800);
 let st=await p.evaluate(()=>{const M=__mock.docs; return {mat:Object.values(M).filter(d=>d&&d.jobId==='j1'&&d.qta&&d.creato).map(d=>({id:d.id,c:d.codice,q:d.qta,p:d.prezzo,pend:d.pend})), mov:Object.keys(M).filter(k=>k.startsWith('movimenti/')).map(k=>M[k]), a1:M['articoli/a1'].giacenza, a2:M['articoli/a2'].giacenza, sync:M['interventi/j1'].matSyncK, rsync:M['interventi/r1'].matSyncK};});
 ok('materiale registrato alla chiusura con il prezzo del listino', st.mat.length===2 && st.mat.some(m=>m.c==='D111'&&m.q===2&&m.p===50&&!m.pend), JSON.stringify(st.mat));
 ok('scarico dal magazzino: fotocellula 10→8, scheda 5→3 (intervento + motore)', st.a1===8 && st.a2===3, JSON.stringify([st.a1,st.a2]));
 ok('movimenti di uscita collegati a intervento e motore', st.mov.filter(m=>m.tipo==='scarico'&&m.jobId==='j1').length===2 && st.mov.some(m=>m.jobId==='r1'), JSON.stringify(st.mov));
 ok('righe segnate come registrate (matSyncK)', (st.sync||[]).length===2 && (st.rsync||[]).length===1);
 Object.assign(D, await p.evaluate(()=>__mock.docs));
 p=await open(b,{email:'x@esempio.it',ruolo:'titolare'}); await act(p,'open-job','j1'); await w(1800);
 st=await p.evaluate(()=>({n:Object.keys(__mock.docs).filter(k=>k.startsWith('materiali/')).length, mov:Object.keys(__mock.docs).filter(k=>k.startsWith('movimenti/')).length, a1:__mock.docs['articoli/a1'].giacenza}));
 ok('riapertura: nessun doppione (materiali 3, movimenti 3, giacenza 8)', st.n===3 && st.mov===3 && st.a1===8, JSON.stringify(st));
 await shot(p,'3a-ufficio-scheda-ore','#dOre');
 await shot(p,'3b-ufficio-materiale-prezzi-manodopera','.closebox');
 ok('scheda ufficio: prezzi del materiale e manodopera 2 h × 2 persone × 30 €/ora = 120 €', await p.evaluate(()=>{const t=document.getElementById('sheet').textContent; return /FOTOCELLULA/.test(t)&&/50,00/.test(t)&&/Manodopera per la pre-fattura/.test(t)&&/4 h × 30,00/.test(t)&&/120,00/.test(t);}));
 await p.evaluate(()=>{const i=[...document.querySelectorAll('input[data-matqta]')].find(x=>/FOTOCELLULA/.test(x.closest('.matrow').textContent)); i.value='3'; i.dispatchEvent(new Event('change',{bubbles:true}));}); await w(1500);
 await shot(p,'3c-ufficio-quantita-modificata','#matBox');
 st=await p.evaluate(()=>({a1:__mock.docs['articoli/a1'].giacenza, mov:Object.values(__mock.docs).filter(d=>d&&d.tipo==='scarico'&&d.articoloId==='a1').map(d=>d.qta).sort()}));
 ok('quantità 2→3: giacenza 7 e un solo movimento in più con la sola differenza (−1)', st.a1===7 && st.mov.length===2 && st.mov.includes(-1) && st.mov.includes(-2), JSON.stringify(st));
 st=await p.evaluate(()=>Object.values(__mock.docs).filter(d=>d&&d.tipo==='scarico'&&d.articoloId==='a1').map(d=>({q:d.qta,chi:d.chi,ruolo:d.ruolo})));
 ok('correzione attribuita a chi la fa davvero (utente e ruolo), lo scarico iniziale al lavoratore', st.some(m=>m.q===-1&&m.chi==='x@esempio.it (Titolare)'&&m.ruolo==='titolare') && st.some(m=>m.q===-2&&m.chi==='Lavoratore: Mario Rossi'&&m.ruolo==='lavoratore'), JSON.stringify(st));
 await act(p,'close-detail'); await goView(p,'magazzino'); await w(300); await click(p,'[data-act="mag-tab"][data-tab="inventario"]'); await w(500);
 await act(p,'art-open','a1'); await w(1200);
 await shot(p,'3d-movimenti-fotocellula');
 await p.evaluate(()=>{const x=document.querySelector('#artOverlay [data-act="art-close"],#artOverlay [aria-label="Chiudi"]'); if(x) x.click();}); await w(300);
 // ---------- 4) ufficio: Ricambi, ore e pre-fattura sul motore ----------
 await goView(p,'riparazioni'); await w(400); await click(p,'[data-act="rip-tab"][data-tab="riparato"]'); await w(300);
 ok('motore: pulsante «Ricambi, ore e pre-fattura»', await click(p,'[data-act="rip-mat"][data-id="r1"]')); await w(1500);
 ok('pannello motore: ore 1,5 × 30 € = 45 €, scheda 80 €, totale 125 €', await p.evaluate(()=>{const t=document.getElementById('app').textContent; return /1 h 30 min × 30,00/.test(t)&&/45,00/.test(t)&&/SP SCHEDA LINX/.test(t)&&/80,00/.test(t)&&/125,00/.test(t);}), await p.evaluate(()=>document.getElementById('app').textContent.slice(0,1200)));
 await shot(p,'4a-motore-ricambi-ore-prefattura','[data-act="rip-mat"][data-id="r1"]');
 await click(p,'[data-act="rip-prefat"][data-id="r1"]'); await w(800);
 ok('motore mandato in pre-fatturazione', await p.evaluate(()=>!!(__mock.docs['fatturazione/r1']||{}).prefat));
 await shot(p,'4b-motore-in-prefatturazione','[data-act="rip-mat"][data-id="r1"]');
 // ---------- 6) motori smontati ----------
 await goView(p,'magazzino'); await w(300);
 ok('Magazzino: scheda «Motori smontati»', await click(p,'[data-act="mag-tab"][data-tab="motori"]')); await w(500);
 await click(p,'[data-act="mot-new"]'); await w(200);
 await p.evaluate(()=>{const s=(id,v)=>{document.getElementById(id).value=v;}; s('motMarca','BFT'); s('motModello','Ares 1500'); s('motMatr','AB123'); s('motCli','Condominio Sole'); s('motInt','Sostituzione del 10/12'); s('motPrezzo','150'); s('motNote','Funzionante, provato al banco');});
 await shot(p,'6a-carico-motore-a-mano');
 await click(p,'[data-act="mot-save"]'); await w(800);
 await shot(p,'6b-motore-disponibile');
 let mo=await p.evaluate(()=>Object.values(__mock.docs).find(d=>d&&d.matricola==='AB123'&&d.stato));
 ok('motore caricato a mano: disponibile, prezzo 150 €, storico', mo && mo.stato==='disponibile' && mo.prezzo===150 && mo.storico.length===1, JSON.stringify(mo));
 await act(p,'open-job','j1'); await w(600);
 await click(p,'[data-act="mot-pick"][data-id="j1"]'); await w(500);
 await shot(p,'6c-scelta-motore-nella-scheda','#matBox');
 ok('collegamento del motore all’intervento', await click(p,'[data-act="mot-use"][data-id="j1"]')); await w(1500);
 await shot(p,'6d-motore-nel-materiale','#matBox');
 st=await p.evaluate(id=>({mo:__mock.docs['motoriSmontati/'+id], mat:Object.values(__mock.docs).find(d=>d&&d.motoreId===id&&!d.annullato), mov:Object.keys(__mock.docs).filter(k=>k.startsWith('movimenti/')).length}),mo.id);
 ok('motore nel materiale con il suo prezzo, nessun movimento di magazzino', st.mat && st.mat.prezzo===150 && st.mat.qta===1 && !st.mat.pend && st.mov===4, JSON.stringify(st));
 ok('motore «Usato» con lo storico di dove è finito', st.mo.stato==='usato' && st.mo.usatoJobId==='j1' && /Anna Ricci/.test(st.mo.usatoCliente) && st.mo.storico.length===2, JSON.stringify(st.mo));
 await act(p,'close-detail'); await goView(p,'magazzino'); await w(300); await click(p,'[data-act="mag-tab"][data-tab="motori"]'); await w(300);
 await p.evaluate(()=>{const s=document.getElementById('motFlt'); s.value='usato'; s.dispatchEvent(new Event('change',{bubbles:true}));}); await w(300);
 await p.evaluate(()=>document.querySelectorAll('#motList details').forEach(d=>d.open=true)); await shot(p,'6e-motore-usato-con-storico');
 // tolgo il motore dall'intervento: torna disponibile
 await act(p,'open-job','j1'); await w(600);
 await p.evaluate(()=>{const r=[...document.querySelectorAll('#matBox .matrow')].find(x=>/Motore smontato/.test(x.textContent)); r.querySelector('[data-act="mat-del"]').click();}); await w(200);
 await click(p,'#toast [data-act="toast-act"]'); await w(1500);
 st=await p.evaluate(id=>({mo:__mock.docs['motoriSmontati/'+id], mat:Object.values(__mock.docs).filter(d=>d&&d.motoreId===id)}),mo.id);
 ok('motore tolto dall’intervento: di nuovo disponibile, storico aggiornato', st.mo.stato==='disponibile' && !st.mo.usatoJobId && st.mo.storico.length===3 && /Tolto da/.test(st.mo.storico[2].cosa) && st.mat.every(m=>m.annullato), JSON.stringify(st));
 await shot(p,'6f-scheda-senza-motore','#matBox');
 await act(p,'close-detail'); await goView(p,'magazzino'); await w(300); await click(p,'[data-act="mag-tab"][data-tab="motori"]'); await w(300);
 await p.evaluate(()=>{const s=document.getElementById('motFlt'); s.value='disponibile'; s.dispatchEvent(new Event('change',{bubbles:true}));}); await w(300);
 await p.evaluate(()=>document.querySelectorAll('#motList details').forEach(d=>d.open=true)); await shot(p,'6g-motore-tornato-disponibile');
 // lo ricollego, così entra nella pre-fattura
 await act(p,'open-job','j1'); await w(500); await click(p,'[data-act="mot-pick"][data-id="j1"]'); await w(400); await click(p,'[data-act="mot-use"][data-id="j1"]'); await w(1500);
 ok('motore ricollegato: di nuovo «Usato»', await p.evaluate(id=>__mock.docs['motoriSmontati/'+id].stato==='usato',mo.id));
 // ---------- 8) giornate: chiusura, correzione, manodopera su tutte le giornate ----------
 await act(p,'close-detail'); await act(p,'open-job','j2'); await w(500);
 await p.evaluate(()=>{const e=document.createElement('button'); e.dataset.act='set-stato'; e.dataset.st='fatto'; e.dataset.id='j2'; document.body.appendChild(e); e.click(); e.remove();}); await w(400);
 await p.evaluate(()=>{document.querySelector('[data-act="q-pick"][data-q="ore"][data-v="1"]').click(); document.querySelector('[data-act="q-pick"][data-q="pers"][data-v="1"]').click(); document.getElementById('closeOk').click();}); await w(800);
 await act(p,'open-job','j2'); await w(500);
 ok('scheda: giornate precedenti e ultima giornata, totale 7 h (3×2 + 1×1)', await p.evaluate(()=>{const t=document.getElementById('sheet').textContent; return /Giornate di lavoro precedenti/.test(t)&&/Totale 7 h/.test(t)&&/Ore dell’ultima giornata/.test(t);}), await p.evaluate(()=>document.getElementById('sheet').textContent.slice(0,1400)));
 await shot(p,'8b-scheda-giornate','[data-gio="0"]');
 await p.evaluate(()=>{const s=document.querySelector('select[data-gio="0"][data-gk="ore"]'); s.value='2.5'; s.dispatchEvent(new Event('change',{bubbles:true}));}); await w(700);
 j2=await p.evaluate(()=>__mock.docs['interventi/j2']);
 ok('ufficio corregge le ore della prima giornata (3 h → 2 h 30)', j2.giornate[0].ore===2.5 && j2.giornate[0].pers===2 && j2.causale==='ORE=1;PERS=1', JSON.stringify(j2));
 ok('manodopera su tutte le giornate: (2,5×2 + 1×1) = 6 h × 30 € = 180 €', await p.evaluate(()=>{const t=document.getElementById('sheet').textContent; return /Totale 6 h/.test(t)&&/2 giornate/.test(t)&&/180,00/.test(t);}), await p.evaluate(()=>(document.querySelector('.closebox')||{}).textContent));
 await shot(p,'8c-scheda-giornate-corrette','[data-gio="0"]');
 await click(p,'input[data-act="pdf-prezzi"]'); await click(p,'[data-act="job-pdf"][data-id="j2"]'); await w(1500);   // dal v58 i prezzi solo con «Includi prezzi»
 const pdf2=(await savePdf(p,'^Intervento_.*Carla|^Intervento_.*carla','8e-pdf-giornate')).replace(/\\/g,'');
 ok('PDF: dettaglio per giornata (data, ore, persone), totale ore e manodopera per giornata', new RegExp('Giornata del '+day(2).split('-').reverse().join('/')).test(pdf2) && /Totale ore di lavoro/.test(pdf2) && /6 h/.test(pdf2) && /Manodopera del/.test(pdf2) && /Totale \(IVA esclusa\): 180,00/.test(pdf2), pdf2.length);
 await click(p,'[data-act="job-prefat"][data-id="j2"]'); await w(400);
 // ---------- 5) pre-fattura e PDF ----------
 await act(p,'close-detail'); await act(p,'open-job','j1'); await w(600);
 await click(p,'[data-act="job-prefat"][data-id="j1"]'); await w(500);
 ok('icona verde: intervento in pre-fatturazione', await p.evaluate(()=>!!(__mock.docs['fatturazione/j1']||{}).prefat));
 await shot(p,'5a-icona-verde-pre-fatture');
 await click(p,'[data-act="job-pdf"][data-id="j1"]'); await w(1500);
 { const t=(await savePdf(p,'^Intervento_','5c-pdf-rapporto-senza-prezzi')).replace(/\\/g,'');
   ok('rapporto di intervento senza prezzi (predefinito): materiale e quantità, nessun €', /MATERIALE USATO/.test(t) && /FOTOCELLULA/.test(t) && !/MATERIALE E MANODOPERA/.test(t) && !/IVA esclusa/.test(t) && !/\d,\d\d \x80/.test(t), t.length); }
 ok('«Includi prezzi» torna spenta dopo il PDF', await p.evaluate(()=>!document.querySelector('input[data-act="pdf-prezzi"]').checked));
 await click(p,'input[data-act="pdf-prezzi"]'); await click(p,'[data-act="job-pdf"][data-id="j1"]'); await w(1500);
 const pdf=await savePdf(p,'^Intervento_','5d-pdf-rapporto-intervento');
 ok('«Genera PDF» con «Includi prezzi»: materiale e manodopera con i prezzi', /MATERIALE E MANODOPERA/.test(pdf) && /Manodopera: 2 h × 2 persone/.test(pdf.replace(/\\/g,'')) && /FOTOCELLULA/.test(pdf) && /Motore smontato/.test(pdf) && /Totale \(IVA esclusa\): 500,00/.test(pdf.replace(/\\/g,'')), pdf.length);
 await act(p,'close-detail'); await goView(p,'prefat'); await w(800);
 await shot(p,'5b-prefatturazione');
 const pf=await p.evaluate(()=>[...document.querySelectorAll('.pfgroup')].map(g=>({t:g.querySelector('h3').textContent, imp:g.querySelector('.pf-total').textContent, txt:g.textContent})));
 ok('in pre-fatturazione: intervento e riparazione del motore', pf.some(g=>/Anna Ricci/.test(g.t)) && pf.some(g=>/Bruno Verdi/.test(g.t)&&/Riparazione motore R-2026-001/.test(g.txt)), JSON.stringify(pf.map(g=>g.t)));
 ok('totale intervento: manodopera 120 (al posto del tipo) + fotocellula 150 + scheda 80 + motore 150 = 500 €', pf.some(g=>/Anna Ricci/.test(g.t)&&/500,00/.test(g.imp)), JSON.stringify(pf.map(g=>g.t+' '+g.imp)));
 ok('totale riparazione: 1,5 h × 30 € + scheda 80 € = 125 €', pf.some(g=>/Bruno Verdi/.test(g.t)&&/125,00/.test(g.imp)), JSON.stringify(pf.map(g=>g.t+' '+g.imp)));
 await shot(p,'5c-prefatturazione-motore','.pfgroup:nth-of-type(2)');
 ok('pre-fatturazione: lavoro su 2 giornate = 180 € con il dettaglio', pf.some(g=>/Carla Bianchi/.test(g.t)&&/180,00/.test(g.imp)&&/2 giornate/.test(g.txt)), JSON.stringify(pf.map(g=>g.t+' '+g.imp)));
 await p.evaluate(()=>{const g=[...document.querySelectorAll('.pfgroup')].find(g=>/Carla Bianchi/.test(g.querySelector('h3').textContent)); if(g) g.scrollIntoView();}); await shot(p,'8d-prefatturazione-giornate');
 await p.evaluate(()=>{const g=[...document.querySelectorAll('.pfgroup')].find(g=>/Carla Bianchi/.test(g.querySelector('h3').textContent)); g.querySelector('[data-act="pf-create"]').click();}); await w(1200);
 const r2=await p.evaluate(()=>{const k=Object.keys(__mock.docs).find(k=>k.startsWith('prefatture/')&&(__mock.docs[k].righe||[]).some(r=>r.jobId==='j2')); return k?__mock.docs[k].righe:null;});
 ok('pre-fattura: una riga di manodopera per giornata (5 h → 150 €, 1 h → 30 €)', r2 && r2.filter(r=>r.ore).length===2 && r2.some(r=>r.ore&&r.qta===5&&r.importo===150&&new RegExp(day(2).split('-').reverse().join('/')).test(r.descrizione)) && r2.some(r=>r.ore&&r.qta===1&&r.importo===30), JSON.stringify(r2));
 await savePdf(p,'^PF-','8f-pdf-prefattura-giornate');
 await p.evaluate(()=>{const g=[...document.querySelectorAll('.pfgroup')].find(g=>/Anna Ricci/.test(g.querySelector('h3').textContent)); g.querySelector('[data-act="pf-create"]').click();}); await w(1200);
 const righe=await p.evaluate(()=>{const k=Object.keys(__mock.docs).find(k=>k.startsWith('prefatture/')&&(__mock.docs[k].righe||[]).some(r=>r.jobId==='j1')); return k?__mock.docs[k].righe:null;});
 ok('pre-fattura creata: manodopera (4 ore × 30 €) e materiale con prezzi, senza la riga del tipo', righe && righe.some(r=>r.ore&&r.qta===4&&r.prezzo===30&&r.importo===120) && righe.some(r=>/FOTOCELLULA/.test(r.descrizione)&&r.importo===150) && righe.some(r=>/Motore smontato/.test(r.descrizione)&&r.importo===150) && !righe.some(r=>r.descrizione==='Riparazione'), JSON.stringify(righe));
 ok('PDF del lavoro: matricola del motore smontato una sola volta', (pdf.match(/AB123/g)||[]).length===1, (pdf.match(/AB123/g)||[]).length);
 const ppf=await savePdf(p,'^PF-','5e-pdf-prefattura');
 ok('PDF della pre-fattura: matricola del motore smontato una sola volta', (ppf.match(/AB123/g)||[]).length===1, (ppf.match(/AB123/g)||[]).length); ok('PDF della pre-fattura salvato', /PF-/.test(ppf)||ppf.length>1000, ppf.length);
 // ---------- 7b) giacenze dopo ----------
 await goView(p,'magazzino'); await w(300); await click(p,'[data-act="mag-tab"][data-tab="inventario"]'); await w(800);
 await shot(p,'7b-giacenze-dopo','#artList');
 const g1=await giac(p); ok('giacenze dopo: fotocellula 10→7 (3 usate), scheda 5→3 (intervento + motore); il motore smontato non tocca le giacenze', g1.a1===7&&g1.a2===3, JSON.stringify(g1));
 ok('nessun errore JavaScript (ufficio/titolare)', !p.errs.length, JSON.stringify(p.errs));
 await pdfShot(b,'5d-pdf-rapporto-intervento'); await pdfShot(b,'8e-pdf-giornate'); await pdfShot(b,'8f-pdf-prefattura-giornate'); await pdfShot(b,'5e-pdf-prefattura');
 await b.close(); process.exit(0);})().catch(e=>{console.error(e);process.exit(1);});
