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
const shot=(p,n)=>process.env.OUT?p.screenshot({path:require('path').join(process.env.OUT,n+'.png')}):null;
(async()=>{const b=await puppeteer.launch();
 // ---------- 1) lavoratore: intervento ----------
 let p=await open(b,{email:'x@esempio.it',ruolo:'lavoratore',workerId:'w1'},true);
 await click(p,'[data-act="w-open"][data-id="j1"]'); await w(400);
 ok('lavoratore: pulsante «Aggiungi materiale»', await click(p,'[data-act="wm-open"][data-id="j1"]')); await w(800);
 await type(p,'input[data-wmatq="j1"]','fotoc'); await w(200);
 ok('suggerimenti mentre scrive (dal catalogo senza prezzi)', await p.evaluate(()=>/FOTOCELLULA BFT/.test((document.querySelector('[data-wmatres="j1"]')||{}).textContent||'')));
 ok('cursore resta nella ricerca', await p.evaluate(()=>document.activeElement && document.activeElement.dataset.wmatq==='j1'));
 await click(p,'[data-act="wm-f"][data-id="j1"][data-f="ricambi"]'); await w(200);
 ok('filtro Ricambi: la fotocellula sparisce', await p.evaluate(()=>!/FOTOCELLULA/.test((document.querySelector('[data-wmatres="j1"]')||{}).textContent||'')));
 await click(p,'[data-act="wm-f"][data-id="j1"][data-f=""]'); await w(200);
 await click(p,'[data-act="wm-pick"][data-id="j1"]'); await w(400);
 await type(p,'input[data-wmatq="j1"]','scheda'); await w(200);
 await click(p,'[data-act="wm-pick"][data-id="j1"]'); await w(400);
 let k=await p.evaluate(()=>(__mock.docs['interventi/j1'].matUsato||[])[0].k);
 await click(p,`[data-act="wm-q"][data-id="j1"][data-k="${k}"][data-d="1"]`); await w(400);
 await shot(p,'mat-lavoratore');
 let j=await p.evaluate(()=>__mock.docs['interventi/j1']);
 ok('righe salvate nell’intervento (2 articoli, fotocellula ×2)', (j.matUsato||[]).length===2 && j.matUsato[0].c==='D111' && j.matUsato[0].q===2, JSON.stringify(j.matUsato));
 ok('nessun prezzo nelle righe del lavoratore', !/"p"|prezzo/.test(JSON.stringify(j.matUsato)));
 ok('nessun prezzo o € sullo schermo del lavoratore', await p.evaluate(()=>!/€/.test(document.body.innerText)));
 ok('il lavoratore non legge materiali, listino, articoli, motori', await p.evaluate(()=>!__mock.log.some(x=>/materiali|listino|articoli|motoriSmontati|impostazioni/.test(x[0]))), JSON.stringify(await p.evaluate(()=>__mock.log.map(x=>x[0]))));
 // chiusura con ore
 await click(p,'[data-act="w-fatto"][data-id="j1"]'); await w(400);
 await p.evaluate(()=>{document.querySelector('[data-act="q-pick"][data-q="ore"][data-v="2"]').click(); document.querySelector('[data-act="q-pick"][data-q="pers"][data-v="2"]').click();});
 ok('foglio di chiusura ricorda il materiale', await p.evaluate(()=>/Materiale indicato: 2 articoli/.test(document.getElementById('closeOverlay').textContent)));
 await p.evaluate(()=>{const b=document.querySelector('[data-act="close-skip"]')||document.getElementById('closeOk'); b.click();}); await w(800);
 j=await p.evaluate(()=>__mock.docs['interventi/j1']);
 ok('chiuso «Fatto» con ore 2 × 2 persone', j.stato==='fatto' && j.causale==='ORE=2;PERS=2', JSON.stringify(j));
 await click(p,'[data-act="w-open"][data-id="j1"]'); await w(400);
 ok('dopo la chiusura il lavoratore non modifica più il materiale', await p.evaluate(()=>!document.querySelector('[data-act="wm-q"],[data-act="wm-del"],[data-act="wm-open"]') && /FOTOCELLULA/.test(document.getElementById('wOverlay').textContent)));
 await click(p,'[data-act="w-close"]'); await w(200);
 // ---------- 2) lavoratore: motore in laboratorio ----------
 await click(p,'[data-act="rip-open"]'); await w(300); await click(p,'[data-act="rip-wopen"][data-id="r1"]'); await w(300);
 await click(p,'[data-act="rip-wok"]'); await w(300);
 ok('motore: senza ore non si chiude', await p.evaluate(()=>__mock.docs['interventi/r1'].stato==='da_fare'));
 await click(p,'[data-act="rip-ore"][data-v="1.5"]'); await w(200);
 await click(p,'[data-act="wm-open"][data-id="r1"]'); await w(300);
 await type(p,'input[data-wmatq="r1"]','linx'); await w(200); await click(p,'[data-act="wm-pick"][data-id="r1"]'); await w(400);
 await type(p,'#ripWnote','Sostituita scheda'); await p.evaluate(()=>{ripNote='Sostituita scheda';});
 await shot(p,'mat-motore-lavoratore');
 await click(p,'[data-act="rip-wok"]'); await w(600);
 let r=await p.evaluate(()=>__mock.docs['interventi/r1']);
 ok('motore riparato con ore 1,5 e ricambio', r.stato==='fatto' && r.causale==='ORE=1.5;PERS=1' && (r.matUsato||[]).length===1 && r.matUsato[0].c==='R222', JSON.stringify(r));
 ok('lavoratore: niente «Motori smontati» né Magazzino', await p.evaluate(()=>!/Motori smontati|Magazzino/.test(document.body.innerText)));
 ok('nessun errore JavaScript (lavoratore)', !p.errs.length, JSON.stringify(p.errs));
 Object.assign(D, await p.evaluate(()=>__mock.docs));
 // ---------- 3) titolare: registrazione e scarico ----------
 p=await open(b,{email:'x@esempio.it',ruolo:'titolare'});
 await act(p,'open-job','j1'); await w(1800);
 let st=await p.evaluate(()=>{const M=__mock.docs; return {mat:Object.values(M).filter(d=>d&&d.jobId==='j1'&&d.qta&&d.creato).map(d=>({id:d.id,c:d.codice,q:d.qta,p:d.prezzo,pend:d.pend})), mov:Object.keys(M).filter(k=>k.startsWith('movimenti/')).map(k=>M[k]), a1:M['articoli/a1'].giacenza, a2:M['articoli/a2'].giacenza, sync:M['interventi/j1'].matSyncK, rsync:M['interventi/r1'].matSyncK};});
 ok('materiali creati alla chiusura con il prezzo del listino', st.mat.length===2 && st.mat.some(m=>m.c==='D111'&&m.q===2&&m.p===50&&!m.pend), JSON.stringify(st.mat));
 ok('scarico dal magazzino: fotocellula 10→8, scheda 5→3 (una nell’intervento, una nel motore)', st.a1===8 && st.a2===3, JSON.stringify([st.a1,st.a2]));
 ok('movimenti di uscita collegati all’intervento', st.mov.filter(m=>m.tipo==='scarico'&&m.jobId==='j1').length===2 && st.mov.some(m=>m.jobId==='r1'), JSON.stringify(st.mov));
 ok('righe segnate come registrate (matSyncK)', (st.sync||[]).length===2 && (st.rsync||[]).length===1);
 ok('nessun errore JavaScript (titolare, prima apertura)', !p.errs.length, JSON.stringify(p.errs));
 Object.assign(D, await p.evaluate(()=>__mock.docs));
 p=await open(b,{email:'x@esempio.it',ruolo:'titolare'}); await act(p,'open-job','j1'); await w(1800);
 st=await p.evaluate(()=>({n:Object.keys(__mock.docs).filter(k=>k.startsWith('materiali/')).length, mov:Object.keys(__mock.docs).filter(k=>k.startsWith('movimenti/')).length, a1:__mock.docs['articoli/a1'].giacenza}));
 ok('riapertura: nessun doppione (materiali 3, movimenti 3, giacenza 8)', st.n===3 && st.mov===3 && st.a1===8, JSON.stringify(st));
 await shot(p,'mat-ufficio-scheda');
 ok('scheda ufficio: materiale con prezzi e manodopera 2 h × 2 × 30 € = 120 €', await p.evaluate(()=>{const t=document.getElementById('sheet').textContent; return /FOTOCELLULA/.test(t)&&/50,00/.test(t)&&/Manodopera per la pre-fattura/.test(t)&&/120,00/.test(t);}), await p.evaluate(()=>document.getElementById('sheet').textContent.slice(0,1500)));
 // l'ufficio corregge la quantità: un movimento di correzione, nessun doppione
 await p.evaluate(()=>{const i=[...document.querySelectorAll('input[data-matqta]')].find(x=>/FOTOCELLULA/.test(x.closest('.matrow').textContent)); i.value='3'; i.dispatchEvent(new Event('change',{bubbles:true}));}); await w(1500);
 st=await p.evaluate(()=>({a1:__mock.docs['articoli/a1'].giacenza, mov:Object.values(__mock.docs).filter(d=>d&&d.tipo==='scarico'&&d.articoloId==='a1').map(d=>d.qta)}));
 ok('quantità corretta dall’ufficio: giacenza 7, un solo movimento in più', st.a1===7 && st.mov.length===2, JSON.stringify(st));
 // ---------- 4) motori smontati ----------
 await act(p,'close-detail'); await p.evaluate(()=>{const e=document.createElement('button'); e.dataset.act='go'; e.dataset.view='magazzino'; document.body.appendChild(e); e.click();}); await w(300);
 ok('Magazzino: scheda «Motori smontati»', await click(p,'[data-act="mag-tab"][data-tab="motori"]')); await w(500);
 await click(p,'[data-act="mot-new"]'); await w(200);
 await p.evaluate(()=>{const s=(id,v)=>{document.getElementById(id).value=v;}; s('motMarca','BFT'); s('motModello','Ares 1500'); s('motMatr','AB123'); s('motCli','Condominio Sole'); s('motPrezzo','150');});
 await click(p,'[data-act="mot-save"]'); await w(800);
 await shot(p,'motori-smontati');
 let mo=await p.evaluate(()=>Object.values(__mock.docs).find(d=>d&&d.matricola==='AB123'&&d.stato));
 ok('motore smontato caricato (disponibile, con storico)', mo && mo.stato==='disponibile' && mo.prezzo===150 && mo.storico.length===1, JSON.stringify(mo));
 await act(p,'open-job','j1'); await w(600);
 await click(p,'[data-act="mot-pick"][data-id="j1"]'); await w(500);
 await shot(p,'motore-scelta');
 ok('scelta del motore dalla scheda intervento', await click(p,'[data-act="mot-use"][data-id="j1"]')); await w(1500);
 st=await p.evaluate(id=>({mo:__mock.docs['motoriSmontati/'+id], mat:Object.values(__mock.docs).find(d=>d&&d.motoreId===id), mov:Object.keys(__mock.docs).filter(k=>k.startsWith('movimenti/')).length}),mo.id);
 ok('motore usato: nel materiale con il suo prezzo, nessun movimento di magazzino', st.mat && st.mat.prezzo===150 && st.mat.qta===1 && !st.mat.pend && st.mov===4, JSON.stringify(st));
 ok('motore segnato «usato» con lo storico di dove è finito', st.mo.stato==='usato' && st.mo.usatoJobId==='j1' && /Anna Ricci/.test(st.mo.usatoCliente) && st.mo.storico.length===2, JSON.stringify(st.mo));
 // ---------- 5) pre-fattura e PDF ----------
 await click(p,'[data-act="job-prefat"][data-id="j1"]'); await w(300); await act(p,'rip-prefat','r1'); await w(800);
 await act(p,'close-detail'); await p.evaluate(()=>{const e=document.createElement('button'); e.dataset.act='go'; e.dataset.view='prefat'; document.body.appendChild(e); e.click();}); await w(800);
 await shot(p,'prefatturazione');
 const pf=await p.evaluate(()=>[...document.querySelectorAll('.pfgroup')].map(g=>({t:g.querySelector('h3').textContent, imp:g.querySelector('.pf-total').textContent, txt:g.textContent})));
 ok('in pre-fatturazione: intervento e riparazione del motore', pf.some(g=>/Anna Ricci/.test(g.t)) && pf.some(g=>/Bruno Verdi/.test(g.t)&&/Riparazione motore R-2026-001/.test(g.txt)), JSON.stringify(pf.map(g=>g.t)));
 // j1: manodopera 2h×2×30=120 (al posto del tipo) + fotocellula 3×50 + scheda 1×80 + motore 150 = 500
 ok('totale intervento: manodopera + materiale + motore = 500 €', pf.some(g=>/Anna Ricci/.test(g.t)&&/500,00/.test(g.imp)), JSON.stringify(pf.map(g=>g.t+' '+g.imp)));
 ok('totale riparazione: 1,5 h × 30 € + scheda 80 € = 125 €', pf.some(g=>/Bruno Verdi/.test(g.t)&&/125,00/.test(g.imp)), JSON.stringify(pf.map(g=>g.t+' '+g.imp)));
 await p.evaluate(()=>{const g=[...document.querySelectorAll('.pfgroup')].find(g=>/Anna Ricci/.test(g.querySelector('h3').textContent)); g.querySelector('[data-act="pf-create"]').click();}); await w(1200);
 const righe=await p.evaluate(()=>{const k=Object.keys(__mock.docs).find(k=>k.startsWith('prefatture/')); return k?__mock.docs[k].righe:null;});
 ok('righe della pre-fattura: manodopera (4 ore × 30 €) e materiale con prezzi', righe && righe.some(r=>r.ore&&r.qta===4&&r.prezzo===30&&r.importo===120) && righe.some(r=>/FOTOCELLULA/.test(r.descrizione)&&r.importo===150) && righe.some(r=>/Motore smontato/.test(r.descrizione)&&r.importo===150) && !righe.some(r=>r.descrizione==='Riparazione'), JSON.stringify(righe));
 await act(p,'open-job','j1'); await w(400); await click(p,'[data-act="job-pdf"][data-id="j1"]'); await w(1500);
 const pdf=await p.evaluate(()=>{const f=(window.__saved||[]).filter(x=>/^Intervento_/.test(x.filename)).pop(); if(!f) return ''; const b=f.data; let s=''; for(let i=0;i<b.length;i++) s+=typeof b==='string'?b[i]:String.fromCharCode(b[i]); return s;});
 ok('PDF del lavoro con materiale e manodopera', /MATERIALE E MANODOPERA/.test(pdf) && /Manodopera/.test(pdf) && /FOTOCELLULA/.test(pdf) && /Totale \\\(IVA esclusa\\\)/.test(pdf), [/MATERIALE E MANODOPERA/.test(pdf),/Manodopera/.test(pdf),/FOTOCELLULA/.test(pdf),/Totale \\\(IVA/.test(pdf)].join());
 ok('nessun errore JavaScript (titolare)', !p.errs.length, JSON.stringify(p.errs));
 await b.close(); process.exit(0);})().catch(e=>{console.error(e);process.exit(1);});
