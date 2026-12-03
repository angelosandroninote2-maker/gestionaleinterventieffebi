// Correzioni del controllo bug di dicembre 2026:
// 1) «Annulla» dopo l'eliminazione di un intervento lo toglie dall'elenco degli eliminati
// 2) «Riprogramma» di un Non fatto segnato dall'ufficio senza note: torna Da fare e da assegnare
// 4) eliminazione di un cliente dopo l'anagrafica scaricata intera: non si perdono le eliminazioni precedenti
// 3) Non fatto / Da completare più vecchi di 60 giorni: restano nelle liste dell'ufficio (e nell'avviso «da riprogrammare»)
// 6) «Esci»: il dispositivo viene tolto dai promemoria ad app chiusa
const puppeteer=require('./cdp.js'); const {APP,AUTH,FS}=require('./mock-firebase.js');
const w=ms=>new Promise(r=>setTimeout(r,ms));
const pad=n=>String(n).padStart(2,'0'); const day=k=>{const d=new Date(Date.now()-k*864e5);return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());};
const D={'utenti/u1':{email:'t@esempio.it',ruolo:'titolare'},'lavoratori/w1':{id:'w1',nome:'Mario Rossi',attivo:true,colore:0},
 'interventi/j1':{id:'j1',data:day(1),cliente:'Anna Ricci',via:'Via Roma 1',durata:60,tipo:'Riparazione',workerId:'w1',stato:'non_fatto',esitoDa:'titolare',esitoIl:new Date().toISOString()},
 'interventi/j2':{id:'j2',data:day(0),cliente:'Bruno Verdi',via:'Via Po 2',durata:60,tipo:'Riparazione',workerId:'w1',stato:'da_fare'},
 'interventi/j3':{id:'j3',data:day(90),cliente:'Dario Bianchi',via:'Via Isonzo 3',durata:60,tipo:'Riparazione',workerId:'w1',stato:'non_fatto',causale:'Cliente assente'},
 'interventi/j4':{id:'j4',data:day(100),cliente:'Elena Gialli',via:'Via Piave 4',durata:60,tipo:'Riparazione',workerId:'w1',stato:'da_completare',causale:'ORE=2;PERS=1',noteLavoratore:'Manca la fotocellula'},
 'interventi/j5':{id:'j5',data:day(90),cliente:'Franco Blu',via:'Via Tevere 5',durata:60,tipo:'Riparazione',workerId:'w1',stato:'fatto'},
 'clienti/c1':{id:'c1',nome:'Carla Neri',tipo:'privato'},
 'impostazioni/clientiEliminati':{id:'clientiEliminati',ids:['cVecchio']},
 'pushTokens/tok1':{token:'T',uid:'u1',ruolo:'titolare',ore:[16]}};
const ok=(n,c,x)=>console.log(c?'PASS':'FAIL',n,c?'':(x||''));
const click=(p,act,id)=>p.evaluate((act,id)=>{const e=document.createElement('button'); e.dataset.act=act; if(id) e.dataset.id=id; document.body.appendChild(e); e.click(); return e;},act,id);
(async()=>{const b=await puppeteer.launch({headless:'new',args:['--no-sandbox'],executablePath:process.env.CHROME||undefined});
 const p=await (await b.createBrowserContext()).newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); p.on('dialog',d=>d.accept());
 await p.evaluateOnNewDocument(D=>{window.__mock={docs:D,user:{uid:'u1',email:'t@esempio.it'}}; try{localStorage.setItem('effebi-push',JSON.stringify({id:'tok1',uid:'u1',ore:[16],il:'2000-01-01'}));}catch(e){}},D);
 await p.setBypassServiceWorker(true); await p.setRequestInterception(true);
 p.on('request',r=>{const u=r.url();const m=/firebase-(app|auth|firestore)\.js/.exec(u); if(m) r.respond({status:200,contentType:'application/javascript',headers:{'access-control-allow-origin':'*'},body:{app:APP,auth:AUTH,firestore:FS}[m[1]]}); else if(/localhost/.test(u)) r.continue(); else r.abort();});
 await p.goto((process.argv[2]||'http://localhost:8080/index.html')); await w(2500);

 // 3) avviso in Panoramica: j1 (ieri) + j3 (90 giorni fa) + j4 (100 giorni fa)
 const av=await p.evaluate(()=>document.body.innerText);
 ok('Non fatto / Da completare di oltre 60 giorni fa scaricati e nell’avviso «da riprogrammare»', /3 interventi da completare o non fatti da riprogrammare/.test(av), (av.match(/.*da riprogrammare.*/)||[''])[0]);

 // 2) Riprogramma di un Non fatto senza note
 await click(p,'edit-job','j1'); await w(700);
 await p.evaluate(d=>{const i=document.querySelector('#jobForm [name=data]'); i.value=d; document.querySelector('#jobForm').requestSubmit();},day(-2)); await w(800);
 const j1=await p.evaluate(()=>__mock.docs['interventi/j1']);
 ok('riprogramma Non fatto senza note: torna «Da fare»', j1.data===day(-2) && j1.stato==='da_fare', JSON.stringify(j1));
 ok('riprogramma Non fatto senza note: torna «Da assegnare» ed esito azzerato', j1.workerId==='' && !j1.esitoDa && !j1.esitoIl, JSON.stringify(j1));

 // 1) elimina e Annulla
 await p.evaluate(()=>{const e=document.createElement('button'); e.dataset.act='del-job'; e.dataset.id='j2'; document.body.appendChild(e); e.click(); e.click();}); await w(800);
 const del1=await p.evaluate(()=>({doc:!!__mock.docs['interventi/j2'], ids:(__mock.docs['impostazioni/interventiEliminati']||{}).ids||[]}));
 ok('eliminazione: intervento nell’elenco degli eliminati', !del1.doc && del1.ids.includes('j2'), JSON.stringify(del1));
 await p.evaluate(()=>{const t=document.querySelector('#toast [data-act="toast-act"]'); t.click();}); await w(1000);
 const del2=await p.evaluate(()=>({doc:!!__mock.docs['interventi/j2'], ids:(__mock.docs['impostazioni/interventiEliminati']||{}).ids||[]}));
 ok('«Annulla»: intervento di nuovo nell’archivio e tolto dall’elenco degli eliminati', del2.doc && !del2.ids.includes('j2'), JSON.stringify(del2));

 // 4) elimina un cliente (anagrafica scaricata intera, senza copia locale)
 await p.evaluate(()=>{const e=document.createElement('button'); e.dataset.act='ana-del'; e.dataset.id='c1'; document.body.appendChild(e); e.click(); e.click();}); await w(1000);
 const ce=await p.evaluate(()=>(__mock.docs['impostazioni/clientiEliminati']||{}).ids||[]);
 ok('cliente eliminato: tenute anche le eliminazioni precedenti', ce.includes('cVecchio') && ce.includes('c1'), JSON.stringify(ce));

 // 6) Esci: dispositivo tolto dai promemoria ad app chiusa
 await click(p,'logout'); await w(1000);
 const pt=await p.evaluate(()=>({doc:!!__mock.docs['pushTokens/tok1'], ls:localStorage.getItem('effebi-push'), user:!!__mock.user}));
 ok('«Esci»: dispositivo tolto dai promemoria ad app chiusa', !pt.doc && pt.ls==='{}' && !pt.user, JSON.stringify(pt));

 ok('nessun errore JavaScript', !errs.length, JSON.stringify(errs)); await b.close(); process.exit(0);})().catch(e=>{console.error(e);process.exit(1);});
