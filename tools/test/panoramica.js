// Panoramica (versione di prima del v59, rimessa nel v64): intestazione «Panoramica» con la data, 4 riquadri (kpi),
// Programma della giornata in tabella, Avvisi (con «Assegna» → Assegna sulla stessa giornata), Carico dei lavoratori.
// Controlla anche gli stati di adesso (da completare, urgenze, Tipo di impianto 2) e che non ci sia più il tasto «+ Nuovo».
// Uso: python -m http.server 8080 (dalla radice), poi node tools/test/panoramica.js http://localhost:8080/index.html
const puppeteer=require('./cdp.js'); const {APP,AUTH,FS}=require('./mock-firebase.js');
const w=ms=>new Promise(r=>setTimeout(r,ms)); let fails=0; const ok=(n,c,x)=>{ if(!c) fails++; console.log(c?'PASS':'FAIL',n,c?'':(x||'')); };
const day=n=>{const d=new Date(); d.setDate(d.getDate()+n); return new Date(d.getTime()-d.getTimezoneOffset()*6e4).toISOString().slice(0,10);};
const oggi=day(0);
const base=()=>({
 'lavoratori/w1':{id:'w1',nome:'Mario Rossi',attivo:true,colore:0},
 'lavoratori/w2':{id:'w2',nome:'Luca Bianchi',attivo:true,colore:1},
 'lavoratori/w3':{id:'w3',nome:'Paolo Verdi',attivo:true,colore:2},
 'interventi/j1':{id:'j1',data:oggi,fascia:'mattina',cliente:'Anna Ricci',via:'Via Roma 1, Firenze',durata:120,tipo:'Riparazione',workerId:'w1',stato:'fatto',esitoIl:new Date().toISOString()},
 'interventi/j2':{id:'j2',data:oggi,fascia:'mattina',cliente:'Bruno Neri',via:'Via Dante 5',durata:60,tipo:'Manutenzione',workerId:'w1',stato:'da_fare',priorita:'urgentissimo'},
 'interventi/j3':{id:'j3',data:oggi,fascia:'mattina',cliente:'Carla Gialli',via:'Via Verdi 2',durata:60,tipo:'Sopralluogo',workerId:'',stato:'da_fare',priorita:'urgente'},
 'interventi/j4':{id:'j4',data:oggi,fascia:'',cliente:'Dario Blu',via:'Piazza Duomo 3',durata:60,tipo:'Installazione',workerId:'w2',stato:'in_corso',inizioIl:new Date().toISOString()},
 'interventi/j5':{id:'j5',data:day(-3),fascia:'mattina',cliente:'Elena Rosa',via:'Via Po 9',durata:60,tipo:'Riparazione',workerId:'',stato:'da_fare'},
 'interventi/j7':{id:'j7',data:oggi,fascia:'pomeriggio',cliente:'Gino Grigi',via:'Via Arno 8',durata:60,tipo:'Riparazione',workerId:'w3',stato:'da_completare',causale:'ORE=2;PERS=1',noteLavoratore:'Manca il motore',automazione:'CANCELLO SCORREVOLE',automazione2:'SBARRA'},
 'interventi/j6':{id:'j6',data:day(-1),fascia:'pomeriggio',cliente:'Franco Viola',via:'Via Arno 4',durata:60,tipo:'Riparazione',workerId:'w2',stato:'non_fatto',causale:'Cliente assente'}});
async function open(b,utente,docs,ls){const p=await (await b.createBrowserContext()).newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); p.on('dialog',d=>d.accept());
 await p.setViewport({width:1366,height:900});
 await p.evaluateOnNewDocument((D,u,ls)=>{window.__mock={docs:D,user:{uid:'u1',email:'ufficio@esempio.it'}}; window.__mock.docs['utenti/u1']=u; if(ls) try{localStorage.setItem('effebi-pano-mode',ls);}catch(e){}},docs,utente,ls||'');
 await p.setBypassServiceWorker(true); await p.setRequestInterception(true);
 p.on('request',r=>{const u=r.url();const m=/firebase-(app|auth|firestore)\.js/.exec(u); if(m) r.respond({status:200,contentType:'application/javascript',headers:{'access-control-allow-origin':'*'},body:{app:APP,auth:AUTH,firestore:FS}[m[1]]}); else if(/localhost/.test(u)) r.continue(); else r.abort();});
 await p.goto(process.argv[2]||'http://localhost:8080/index.html'); await w(3000); p.errs=errs; return p;}
const click=(p,sel)=>p.evaluate(s=>{const e=document.querySelector(s); if(!e) return false; e.click(); return true;},sel);
const txt=(p,s)=>p.evaluate(s=>((document.querySelector(s)||{}).innerText||''),s);
const fltOf=p=>p.evaluate(()=>JSON.stringify({view,flt}));
(async()=>{const b=await puppeteer.launch();
 const t={email:'ufficio@esempio.it',ruolo:'titolare'};
 const p=await open(b,t,base());
 const head=await txt(p,'.pagehead');
 ok('intestazione: «Panoramica» con la data e ‹ Oggi ›', /^Panoramica/.test(head) && await p.evaluate(()=>!!document.querySelector('.pagehead [data-act="prev"]')&&!!document.querySelector('.pagehead [data-act="oggi"]')&&!!document.querySelector('.pagehead #dateInput')), head);
 ok('niente Panoramica nuova (saluto, riquadri v59, fasce, Da fare adesso)', await p.evaluate(()=>!document.querySelector('.phead,.pkpis,.pk,.pfasce,.pcard,.dfas,.pl,[data-act^="pano-"]')&&!/Buongiorno|Buonasera|Da fare adesso/.test(document.getElementById('app').innerText)));
 const k=await p.evaluate(()=>[...document.querySelectorAll('.kpis .kpi')].map(e=>e.innerText.replace(/\s+/g,' ').trim()));
 ok('4 riquadri: Interventi del giorno 5, Da assegnare 2, In corso 1, Completati 1 (20%)', k.length===4&&/Interventi del giorno 5/.test(k[0])&&/Da assegnare 2 Richiede attenzione/.test(k[1])&&/In corso 1/.test(k[2])&&/Completati 1 20% della giornata/.test(k[3]), JSON.stringify(k));
 // programma della giornata
 const rows=await p.evaluate(()=>[...document.querySelectorAll('.dash .tbl tbody tr')].map(r=>r.innerText.replace(/\s+/g,' ')));
 ok('Programma: tabella con i 5 interventi del giorno', rows.length===5, JSON.stringify(rows));
 ok('Programma: prima da fare e in corso, poi da completare, in fondo i fatti (v78)', ['Bruno Neri','Carla Gialli','Dario Blu','Gino Grigi','Anna Ricci'].every((n,i)=>(rows[i]||'').includes(n)), JSON.stringify(rows));
 ok('stato «Da completare» mostrato', rows.some(r=>/Gino Grigi/.test(r)&&/Da completare/.test(r)), JSON.stringify(rows));
 ok('urgenze: «Molto urgente» e «Urgente»', rows.some(r=>/Bruno Neri/.test(r)&&/Molto urgente/.test(r))&&rows.some(r=>/Carla Gialli/.test(r)&&/Urgente/.test(r)));
 ok('«Carica lavori» e barra di avanzamento', await p.evaluate(()=>!!document.querySelector('.dash [data-act="go"][data-view="carica"]')&&!!document.querySelector('.dash .progress')));
 // avvisi
 const al=await p.evaluate(()=>[...document.querySelectorAll('.alerts .alert')].map(a=>a.innerText.replace(/\s+/g,' ').trim()));
 ok('Avvisi: da assegnare con «Assegna»', al.some(a=>/2 interventi da assegnare Assegna/.test(a)), JSON.stringify(al));
 ok('Avvisi: urgenti aperti', al.some(a=>/2 interventi urgenti aperti/.test(a)), JSON.stringify(al));
 ok('Avvisi: da completare o non fatti da riprogrammare', al.some(a=>/2 interventi da completare o non fatti da riprogrammare/.test(a)), JSON.stringify(al));
 ok('Avvisi: fatti da mandare in pre-fatturazione', al.some(a=>/1 intervento fatto non ancora mandato in pre-fatturazione/.test(a)), JSON.stringify(al));
 // carico lavoratori
 const wl=await p.evaluate(()=>[...document.querySelectorAll('.lines .wl')].map(e=>e.innerText.replace(/\s+/g,' ')));
 ok('Carico dei lavoratori: 3 righe con ore / 8 h', wl.length===3&&wl.some(r=>/Mario Rossi.*2 interventi.*3 h \/ 8 h/.test(r)), JSON.stringify(wl));
 // riquadro Da assegnare → Finder
 await click(p,'.kpi[data-act="open-unassigned-finder"]'); await w(400);
 ok('riquadro «Da assegnare» → Finder da fare senza lavoratore', await p.evaluate(()=>view==='archivio'&&flt.stato==='da_fare'&&flt.w==='_none'));
 await click(p,'#menu [data-view="panoramica"]'); await w(300);
 await click(p,'.alert [data-act="open-riprogr-finder"]'); await w(400);
 ok('«Vedi» da riprogrammare → Finder «Da riprogrammare»', await p.evaluate(()=>view==='archivio'&&flt.stato==='da_riprogr'));
 await click(p,'#menu [data-view="panoramica"]'); await w(300);
 // nessun «+ Nuovo»
 ok('«+ Nuovo» non c’è (intestazione, menu, barra in basso)', await p.evaluate(()=>!document.getElementById('nuovoWrap')&&!document.querySelector('[data-act="nuovo"],[data-act="nuovo-menu"]')&&!/Nuovo/.test(document.querySelector('header.top').innerText)));
 { const fs=require('fs'), path=require('path'), dir=process.env.OUT||path.join(__dirname,'..','..','_test_screens'); fs.mkdirSync(dir,{recursive:true}); await p.screenshot({path:path.join(dir,'9b-panoramica-vecchia.png'),fullPage:true}); }
 // «Assegna» apre Assegna sulla stessa giornata (date condivisa)
 await click(p,'[data-act="next"]'); await w(300);
 const domani=await p.evaluate(()=>date);
 ok('giorno dopo: Panoramica vuota senza errori', await p.evaluate(()=>/Nessun intervento in programma/.test(document.getElementById('app').innerText)));
 await p.evaluate(()=>[...document.querySelectorAll('.alert button')].find(b=>b.textContent.trim()==='Assegna').click()); await w(400);
 ok('«Assegna» apre Assegna sulla stessa giornata', await p.evaluate(d=>view==='assegna'&&assSub==='giornata'&&date===d&&document.getElementById('dateInput').value===d,domani), await p.evaluate(()=>JSON.stringify({view,date})));
 await click(p,'#menu [data-view="panoramica"]'); await w(300);
 ok('tornando in Panoramica resta la stessa giornata', await p.evaluate(d=>date===d&&document.getElementById('dateInput').value===d,domani));
 await click(p,'[data-act="oggi"]'); await w(300);
 // le altre pagine funzionano ancora
 await click(p,'#menu [data-view="riparazioni"]'); await w(500); await click(p,'[data-act="lab-new"]'); await w(400);
 ok('Motori: «+ Nuova riparazione» funziona', await p.evaluate(()=>view==='riparazioni'&&!!ripDraft));
 await click(p,'#menu [data-view="panoramica"]'); await w(300);
 await p.evaluate(()=>{applyTheme('dark'); render();}); await w(200);
 ok('tema scuro: Panoramica disegnata', await p.evaluate(()=>!!document.querySelector('.kpis')));
 await p.evaluate(()=>{applyTheme('light'); render();}); await w(200);
 ok('nessun errore JavaScript (titolare)', !p.errs.length, JSON.stringify(p.errs));
 // telefono
 const m=await open(b,t,base()); await m.setViewport({width:412,height:860}); await w(400);
 ok('telefono: nessuno sbordo orizzontale', await m.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1), await m.evaluate(()=>document.documentElement.scrollWidth));
 if(process.env.OUT) await m.screenshot({path:require('path').join(process.env.OUT,'pano-tel.png'),fullPage:true});
 await m.setViewport({width:360,height:780}); await w(300);
 ok('telefono stretto (360): EFFEBI intero, niente esce dallo schermo', await m.evaluate(()=>{const h=document.querySelector('header.top h1'), bar=document.querySelector('header.top .bar').getBoundingClientRect(); return h.scrollWidth<=h.clientWidth+1&&[...document.querySelectorAll('header.top .bar > *')].filter(e=>e.offsetParent).every(e=>e.getBoundingClientRect().right<=bar.right+1)&&document.documentElement.scrollWidth<=innerWidth+1;}));
 ok('nessun errore JavaScript (telefono)', !m.errs.length, JSON.stringify(m.errs));
 // ufficio e lavoratore
 const u=await open(b,{email:'u@esempio.it',ruolo:'ufficio'},base());
 ok('ufficio: Panoramica con riquadri e avvisi', await u.evaluate(()=>!!document.querySelector('.kpis')&&!!document.querySelector('.alerts')));
 const l=await open(b,{email:'lav@esempio.it',ruolo:'lavoratore',workerId:'w1'},base());
 ok('lavoratore: niente Panoramica dell’ufficio', await l.evaluate(()=>!document.querySelector('.kpis [data-act="open-unassigned-finder"]')&&!document.querySelector('.alerts')));
 ok('lavoratore: nessun errore JavaScript', !l.errs.length, JSON.stringify(l.errs));
 await b.close(); console.log(fails?fails+' test FALLITI':'Tutti i test superati'); process.exit(fails?1:0);
})().catch(e=>{console.error('ERRORE',e); process.exit(1);});
