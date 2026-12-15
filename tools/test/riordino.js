// Scorta minima e riordino: scheda articolo, «Imposta scorte», filtro e avviso «Sotto scorta» con carico e correzione,
// badge del menu, Panoramica senza letture in più, Ordine BFT con la pillola «Sotto scorta» (solo BFT) e «Aggiungi tutti».
// Uso: python -m http.server 8080 (dalla radice), poi node tools/test/riordino.js http://localhost:8080/index.html
const puppeteer=require('./cdp.js'); const {APP,AUTH,FS}=require('./mock-firebase.js');
const w=ms=>new Promise(r=>setTimeout(r,ms)); let fails=0; const ok=(n,c,x)=>{ if(!c) fails++; console.log(c?'PASS':'FAIL',n,c?'':(x||'')); };
const oggi=new Date(Date.now()-new Date().getTimezoneOffset()*6e4).toISOString().slice(0,10);
const base=()=>({
 'listino/prodotti-1':{id:'prodotti-1',fonte:'prodotti',parte:1,items:[{c:'D111',d:'FOTOCELLULA BFT',p:50,m:'BFT'},{c:'P111',d:'MOTORE DEIMOS',p:400,m:'BFT'},{c:'1240366',d:'SONESSE 40 RTS',p:300,m:'Somfy'}]},
 'listino/info-prodotti':{id:'info-prodotti',fonte:'prodotti',info:true,n:3},
 'listino/ricambi-1':{id:'ricambi-1',fonte:'ricambi',parte:1,items:[{c:'R1',d:'INGRANAGGIO RICAMBIO',p:12,m:'BFT'}]},
 'listino/info-ricambi':{id:'info-ricambi',fonte:'ricambi',info:true,n:1},
 'articoli/a1':{id:'a1',codice:'D111',codici:['8027908000017'],descrizione:'FOTOCELLULA BFT',marca:'BFT',giacenza:3,scortaMin:5,riordinoQta:10},
 'articoli/a2':{id:'a2',codice:'P111',codici:['8027908000024'],descrizione:'MOTORE DEIMOS',marca:'BFT',giacenza:1,scortaMin:4},
 'articoli/a3':{id:'a3',codice:'1240366',codici:[],descrizione:'SONESSE 40 RTS',marca:'Somfy',giacenza:0,scortaMin:2},
 'articoli/a4':{id:'a4',codice:'',codici:[],descrizione:'STAFFA NON A LISTINO',marca:'BFT',giacenza:0,scortaMin:1},
 'articoli/a5':{id:'a5',codice:'',codici:[],descrizione:'VITE INOX',marca:'BFT',giacenza:10},
 'articoli/a6':{id:'a6',codice:'R1',codici:[],descrizione:'INGRANAGGIO RICAMBIO',marca:'BFT',categoria:'Ricambi',giacenza:1,scortaMin:2},
 'lavoratori/w1':{id:'w1',nome:'Mario Rossi',attivo:true,colore:0},
 'clienti/c1':{id:'c1',tipo:'privato',nome:'Anna',cognome:'Ricci'},
 'interventi/j1':{id:'j1',clienteId:'c1',data:oggi,cliente:'Anna Ricci',via:'Via Roma 1',durata:60,tipo:'Riparazione',workerId:'w1',stato:'da_fare'}});
async function open(b,utente,docs){const p=await (await b.createBrowserContext()).newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); p.on('dialog',d=>d.accept());
 await p.setViewport({width:1366,height:900});
 await p.evaluateOnNewDocument((D,u)=>{window.__mock={docs:D,user:{uid:'u1',email:'ufficio@esempio.it'}}; window.__mock.docs['utenti/u1']=u;},docs,utente);
 await p.setBypassServiceWorker(true); await p.setRequestInterception(true);
 p.on('request',r=>{const u=r.url();const m=/firebase-(app|auth|firestore)\.js/.exec(u); if(m) r.respond({status:200,contentType:'application/javascript',headers:{'access-control-allow-origin':'*'},body:{app:APP,auth:AUTH,firestore:FS}[m[1]]}); else if(/localhost/.test(u)) r.continue(); else r.abort();});
 await p.goto(process.argv[2]||'http://localhost:8080/index.html'); await w(3000); p.errs=errs; return p;}
const click=(p,sel)=>p.evaluate(s=>{const e=document.querySelector(s); if(!e) return false; e.click(); return true;},sel);
const goView=(p,v)=>p.evaluate(v=>{const e=document.createElement('button'); e.dataset.act='go'; e.dataset.view=v; document.body.appendChild(e); e.click(); e.remove();},v);
const txt=(p,s)=>p.evaluate(s=>((document.querySelector(s)||{}).textContent||''),s);
const docs=p=>p.evaluate(()=>__mock.docs);
const setSel=(p,sel,v)=>p.evaluate((s,v)=>{const e=document.querySelector(s); e.value=v; e.dispatchEvent(new Event('change',{bubbles:true}));},sel,v);
const spara=(p,code,q)=>p.evaluate((c,q)=>{const i=document.querySelector('#scanIn'), n=document.querySelector('#scanQta'); i.value=c; n.value=q; document.querySelector('#scanForm').requestSubmit();},code,q);
const bassi=p=>p.evaluate(()=>[...document.querySelectorAll('#artList .artrow.low strong')].map(e=>e.firstChild.textContent.trim()).sort().join(','));
const menuPills=p=>p.evaluate(()=>[...document.querySelectorAll('#menu [data-view="magazzino"] .pill')].map(e=>e.className+':'+e.textContent).join('|'));
(async()=>{const b=await puppeteer.launch();
 // 0) letture invariate: stessi dati senza scorte → stesse letture all'avvio e all'apertura del Magazzino
 const D0=base(); Object.keys(D0).forEach(k=>{ if(k.startsWith('articoli/')){ delete D0[k].scortaMin; delete D0[k].riordinoQta; } });
 const t={email:'ufficio@esempio.it',ruolo:'titolare'};
 let q0=await open(b,t,D0); const r0=await q0.evaluate(()=>__mock.reads); await goView(q0,'magazzino'); await w(1200); const r0m=await q0.evaluate(()=>__mock.reads);
 let p=await open(b,t,base()); const r1=await p.evaluate(()=>__mock.reads);
 ok('letture all’avvio invariate ('+r1+')', r1===r0, r0+' → '+r1);
 ok('Panoramica: articoli non ancora scaricati → nessuna riga «sotto scorta» e nessuna lettura', !/sotto scorta/i.test(await txt(p,'#app')) && !await p.evaluate(()=>artLoaded));
 await goView(p,'magazzino'); await w(1200);
 ok('letture all’apertura del Magazzino invariate', (await p.evaluate(()=>__mock.reads))===r0m, r0m+' → '+await p.evaluate(()=>__mock.reads));
 await q0.close();
 ok('badge del menu: giallo assente, rosso con 5 sotto scorta (Somfy compreso)', await menuPills(p)==='pill bad:5', await menuPills(p));
 await goView(p,'panoramica'); await w(300);
 ok('Panoramica: «5 articoli sotto scorta in magazzino» con i dati già in memoria', /5 articoli sotto scorta in magazzino/.test(await txt(p,'#app')));
 const rP=await p.evaluate(()=>__mock.reads);
 await click(p,'#app [data-act="mag-basso"]'); await w(500);
 ok('«Vedi» porta all’Inventario filtrato «Sotto scorta»', await p.evaluate(()=>magTab==='inventario'&&document.querySelector('#magFlt').value==='basso'));
 ok('righe sotto scorta: 5 con il segno rosso', await bassi(p)==='FOTOCELLULA BFT,INGRANAGGIO RICAMBIO,MOTORE DEIMOS,SONESSE 40 RTS,STAFFA NON A LISTINO', await bassi(p));
 ok('scritta «3 pz · minimo 5»', await p.evaluate(()=>{const r=[...document.querySelectorAll('#artList .artrow')].find(x=>/FOTOCELLULA/.test(x.textContent)); return r&&/^3pz · minimo 5/.test(r.querySelector('.art-q').textContent);}));
 ok('avviso con «Ordina a BFT»', /5 articoli sotto scorta/.test(await txt(p,'#abbNote')) && !!await p.evaluate(()=>document.querySelector('#abbNote [data-act="bft-basso"]')));
 ok('nessuna lettura passando da Panoramica all’Inventario', (await p.evaluate(()=>__mock.reads))===rP);
 await setSel(p,'#magMarca','Somfy'); await w(200);
 ok('filtro marca Somfy: solo Sonesse', await bassi(p)==='SONESSE 40 RTS'); await setSel(p,'#magMarca',''); await w(200);
 // 1) carico e correzione: il motore (1 pz, minimo 4) esce ed entra
 await click(p,'[data-act="mag-tab"][data-tab="carico"]'); await w(500);
 await spara(p,'8027908000024',3); await w(500);
 await click(p,'[data-act="mag-tab"][data-tab="inventario"]'); await w(500);
 ok('carico +3 → 4 pz = minimo 4: ancora sotto scorta (≤)', /MOTORE DEIMOS/.test(await bassi(p)), await bassi(p));
 await click(p,'[data-act="mag-tab"][data-tab="carico"]'); await w(400); await spara(p,'8027908000024',1); await w(500);
 await click(p,'[data-act="mag-tab"][data-tab="inventario"]'); await w(500);
 ok('carico +1 → 5 pz: non più sotto scorta', !/MOTORE DEIMOS/.test(await bassi(p)) && (await docs(p))['articoli/a2'].giacenza===5, await bassi(p));
 ok('badge rosso a 4', await menuPills(p)==='pill bad:4', await menuPills(p));
 await p.evaluate(()=>{artId='a2'; renderArt();}); await w(300);
 await click(p,'[data-act="rett-open"]'); await w(200);
 await p.evaluate(()=>{document.querySelector('#rettQ').value='2';}); await click(p,'[data-act="rett-ok"]'); await w(500);
 await click(p,'[data-act="art-close"]'); await w(300);
 ok('correzione a 2 pz (uscita): torna sotto scorta', /MOTORE DEIMOS/.test(await bassi(p)), await bassi(p));
 // 2) scheda articolo: campi nuovi, salvati solo se cambiati
 await p.evaluate(()=>{const o=fb.updateDoc; window.__upd=[]; fb.updateDoc=(r,v)=>{__upd.push([r.c,r.id,Object.keys(v).sort().join(',')]); return o(r,v);};});
 await p.evaluate(()=>{artId='a5'; renderArt();}); await w(300);
 ok('scheda: «Scorta minima» e «Quantità da riordinare» vuoti', await p.evaluate(()=>document.querySelector('#artMin').value===''&&document.querySelector('#artRio').value===''));
 await p.evaluate(()=>{document.querySelector('#artMin').value='12'; document.querySelector('#artForm').requestSubmit();}); await w(500);
 let d=await docs(p);
 ok('scheda: salvata la scorta minima 12 (niente riordinoQta)', d['articoli/a5'].scortaMin===12 && !('riordinoQta' in d['articoli/a5']), JSON.stringify(d['articoli/a5']));
 ok('VITE INOX (10 pz, minimo 12) ora sotto scorta', /VITE INOX/.test(await bassi(p)));
 // 3) «Imposta scorte»
 await click(p,'[data-act="sco-start"]'); await w(400);
 ok('«Imposta scorte»: elenco con le caselle', await p.evaluate(()=>document.querySelectorAll('#scoList input[data-k="scortaMin"]').length)===6);
 await p.evaluate(()=>{window.__upd=[];});
 const inMin=id=>`#scoList input[data-sco="${id}"][data-k="scortaMin"]`;
 await p.evaluate(s=>{const i=document.querySelector(s); i.focus(); i.value='12'; i.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));},inMin('a5')); await w(300);
 ok('stesso valore → nessuna scrittura', (await p.evaluate(()=>__upd.length))===0, JSON.stringify(await p.evaluate(()=>__upd)));
 const order=await p.evaluate(()=>[...document.querySelectorAll('#scoList input[data-k="scortaMin"]')].map(i=>i.dataset.sco));
 await p.evaluate(s=>{const i=document.querySelector(s); i.focus(); i.value='6'; i.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));},inMin('a5')); await w(400);
 let u=await p.evaluate(()=>__upd);
 ok('Invio: salvato solo scortaMin della riga', u.length===1 && u[0][1]==='a5' && u[0][2]==='scortaMin' && (await docs(p))['articoli/a5'].scortaMin===6, JSON.stringify(u));
 ok('Invio: il cursore passa alla riga dopo', await p.evaluate(()=>document.activeElement&&document.activeElement.dataset.sco)===order[order.indexOf('a5')+1]);
 await p.evaluate(s=>{const i=document.querySelector(s); i.focus(); i.value=''; i.dispatchEvent(new Event('change',{bubbles:true}));},inMin('a4')); await w(300);
 d=await docs(p); ok('casella svuotata → 0 = nessun controllo', d['articoli/a4'].scortaMin===0);
 await click(p,'[data-act="sco-fine"]'); await w(300); await setSel(p,'#magFlt','basso'); await w(200);
 ok('dopo le modifiche: VITE INOX (10 > 6) e STAFFA (nessun controllo) fuori', await bassi(p)==='FOTOCELLULA BFT,INGRANAGGIO RICAMBIO,MOTORE DEIMOS,SONESSE 40 RTS', await bassi(p));
 // staffa di nuovo con il minimo, per l'ordine BFT (articolo non a listino)
 await p.evaluate(()=>{artId='a4'; renderArt();}); await w(200); await p.evaluate(()=>{document.querySelector('#artMin').value='1'; document.querySelector('#artForm').requestSubmit();}); await w(400); await click(p,'[data-act="art-close"]'); await w(200);
 // 4) Ordine BFT dalla lista filtrata
 await click(p,'#abbNote [data-act="bft-basso"]'); await w(900);
 const pills=()=>p.evaluate(()=>[...document.querySelectorAll('#bftPills .bft-pill')].map(b=>b.textContent+':'+b.getAttribute('aria-pressed')).join('|'));
 ok('popup aperto sulla pillola «Sotto scorta» (ricambi: 1 + staffa)', /Sotto scorta · 2:true/.test(await pills()), await pills());
 const res=()=>p.evaluate(()=>[...document.querySelectorAll('#bftRes .bft-r')].map(r=>(r.dataset.c||'NA')+':'+(r.dataset.q||'')+':'+r.classList.contains('on')).join('|'));
 ok('ricambi: R1 proposto 1 (minimo 2 − 1), staffa non aggiungibile', await res()==='R1:1:false|NA::false', await res());
 ok('staffa: spiegazione «Senza codice di listino»', /Senza codice di listino/.test(await txt(p,'#bftRes')));
 await click(p,'[data-bact="tipo"][data-v="prodotti"]'); await w(600);
 ok('prodotti: solo BFT (niente Somfy Sonesse)', await res()==='D111:10:false|P111:2:false|NA::false' && !/SONESSE/.test(await txt(p,'#bftRes')), await res());
 await click(p,'#bftRes .bft-r[data-c="D111"]'); await w(300);
 ok('tocco: D111 aggiunto con «Quantità da riordinare» 10 e segnato «già nell’ordine»', await p.evaluate(()=>bft.righe.length===1&&bft.righe[0].c==='D111'&&bft.righe[0].q===10) && /già nell’ordine/.test(await txt(p,'#bftRes')));
 ok('«Aggiungi tutti (1)»', /Aggiungi tutti \(1\)/.test(await txt(p,'#bftRes')));
 await click(p,'[data-bact="addall"]'); await w(300);
 ok('«Aggiungi tutti»: P111 con 2 (per il minimo), nessun doppione', await p.evaluate(()=>bft.righe.map(r=>r.c+'x'+r.q).join(','))==='D111x10,P111x2', await p.evaluate(()=>JSON.stringify(bft.righe)));
 await click(p,'[data-bact="addall"]'); await w(300);
 ok('seconda volta: pulsante disattivo, ancora 2 righe', await p.evaluate(()=>bft.righe.length===2 && document.querySelector('[data-bact="addall"]').disabled));
 await w(900); d=await docs(p);
 ok('bozza salvata senza doppioni', ((d['ordineBft/bozza-prodotti']||{}).righe||[]).map(r=>r.c).join(',')==='D111,P111', JSON.stringify(d['ordineBft/bozza-prodotti']));
 await click(p,'[data-bact="marca"][data-v="BFT"]'); await w(200);
 ok('pillola BFT: torna il catalogo normale', !/Sotto scorta · \d+:true/.test(await pills()));
 await click(p,'[data-bact="close"]'); await w(300);
 ok('titolare: nessun errore JavaScript', !p.errs.length, JSON.stringify(p.errs));
 await p.close();
 // 5) lavoratore: niente magazzino né scorte
 const l=await open(b,{email:'lav@esempio.it',ruolo:'lavoratore',workerId:'w1'},base()); await w(500);
 ok('lavoratore: niente Magazzino nel menu e nessun «sotto scorta»', !await l.evaluate(()=>!!document.querySelector('#menu [data-view="magazzino"]')) && !/sotto scorta/i.test(await l.evaluate(()=>document.body.innerText)));
 ok('lavoratore: nessun errore JavaScript', !l.errs.length, JSON.stringify(l.errs));
 await b.close(); console.log(fails?fails+' test FALLITI':'Tutti i test superati'); process.exit(fails?1:0);
})().catch(e=>{console.error('ERRORE',e); process.exit(1);});
