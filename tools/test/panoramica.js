// Panoramica v59: saluto e riepilogo, 4 riquadri cliccabili, programma a Fasce (predefinito) / Elenco salvato sul dispositivo,
// schede dei lavori, «+ Carica lavoro» con giorno e fascia, «Da fare adesso», carico dei lavoratori, «Assegna ora» nel programma; niente più «+ Nuovo» nell'intestazione.
// Nessuna lettura in più. Uso: python -m http.server 8080 (dalla radice), poi node tools/test/panoramica.js http://localhost:8080/index.html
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
 const p=await open(b,t,base()); const r0=await p.evaluate(()=>__mock.reads);
 const head=await txt(p,'.phead');
 ok('intestazione: saluto + «oggi» + giorno', /^(Buongiorno|Buonasera), oggi /.test(head), head);
 ok('riepilogo: 4 interventi · 2 lavoratori impegnati · 2 urgenti aperti', /4 interventi · 2 lavoratori impegnati · 2 urgenti aperti/.test(head), head);
 ok('‹ Oggi › e data restano', await p.evaluate(()=>!!document.querySelector('.phead [data-act="prev"]')&&!!document.querySelector('.phead [data-act="oggi"]')&&!!document.querySelector('.phead #dateInput')));
 const k=await p.evaluate(()=>[...document.querySelectorAll('.pk')].map(e=>e.innerText.replace(/\s+/g,' ')));
 ok('4 riquadri', k.length===4, JSON.stringify(k));
 ok('Interventi: 4 + «3 mattina · 0 pomeriggio · 1 senza fascia» + 5 barre (ultima rossa)', /4/.test(k[0])&&/3 mattina · 0 pomeriggio · 1 senza fascia/.test(k[0]) && await p.evaluate(()=>{const i=document.querySelectorAll('.pk-bars i'); return i.length===5&&i[4].classList.contains('on')&&document.querySelectorAll('.pk-bars i.on').length===1;}), k[0]);
 ok('Da assegnare: 1 del giorno, bordo rosso, «+ 1 arretrato · vedi»', /Da assegnare 1/.test(k[1])&&/\+ 1 arretrato · vedi/.test(k[1]) && await p.evaluate(()=>document.querySelectorAll('.pk')[1].classList.contains('red')), k[1]);
 ok('In corso: 1 + ora ultimo aggiornamento', /In corso 1/.test(k[2])&&/Ultimo aggiornamento alle \d\d:\d\d/.test(k[2]), k[2]);
 ok('Completati: 1 su 4 + cerchio 25%', /1 su 4/.test(k[3]) && await p.evaluate(()=>document.querySelector('.pk-ring').style.getPropertyValue('--p')==='25'), k[3]);
 // programma a fasce (predefinito)
 ok('Fasce predefinito: 3 colonne con conteggio', await p.evaluate(()=>[...document.querySelectorAll('.pcol-h')].map(e=>e.innerText.replace(/\s+/g,' ')).join('|'))==='MATTINA 3|POMERIGGIO 0|SENZA FASCIA 1', await p.evaluate(()=>[...document.querySelectorAll('.pcol-h')].map(e=>e.innerText).join('|')));
 const ord=await p.evaluate(()=>[...document.querySelectorAll('.pcol')[0].querySelectorAll('.pcard strong')].map(e=>e.textContent).join(','));
 ok('ordine mattina: urgenti, da fare, fatti', ord==='Bruno Neri,Carla Gialli,Anna Ricci', ord);
 const c2=await p.evaluate(()=>{const c=document.querySelector('.pcard[data-id="j2"]'); return {cls:c.className, st:c.querySelector('.pc-st').textContent, via:c.querySelector('a.pc-via').href, w:c.querySelector('.pc-w').textContent, chip:c.querySelector('.pc-chip').textContent};});
 ok('scheda molto urgente: bordo rosso, «Molto urgente», Maps, chip tipo · durata, lavoratore', /p-xx/.test(c2.cls)&&/Molto urgente/.test(c2.st)&&/google\.com\/maps/.test(c2.via)&&c2.w==='Mario Rossi'&&c2.chip==='Manutenzione · 1 h', JSON.stringify(c2));
 ok('scheda non assegnata: «Da assegnare»; fatto: «Fatto»; in corso: «In corso»', await p.evaluate(()=>/Da assegnare/.test(document.querySelector('.pcard[data-id="j3"] .pc-w').textContent)&&document.querySelector('.pcard[data-id="j1"] .pc-st').textContent==='Fatto'&&document.querySelector('.pcard[data-id="j4"] .pc-st').textContent==='In corso'));
 ok('colonna vuota: «+ Carica lavoro»', await p.evaluate(()=>!!document.querySelectorAll('.pcol')[1].querySelector('[data-act="pano-new"][data-fascia="pomeriggio"]')));
 await click(p,'.pcard[data-id="j2"]'); await w(400);
 ok('clic sulla scheda apre l’intervento', await p.evaluate(()=>detailId==='j2'&&!document.getElementById('overlay').hidden));
 await p.evaluate(()=>{detailId=null; renderDetail();});
 await click(p,'[data-act="pano-new"][data-fascia="pomeriggio"]'); await w(500);
 ok('«+ Carica lavoro»: Carica lavori con data e fascia Pomeriggio', await p.evaluate(d=>view==='carica'&&document.getElementById('fData').value===d&&document.querySelector('input[name="fascia"][value="pomeriggio"]').checked,oggi));
 await click(p,'#menu [data-view="panoramica"]'); await w(300);
 // da fare adesso
 const df=await txt(p,'.dfas');
 ok('Da fare adesso: urgenti → Apri', /2 interventi urgenti aperti\s*Apri/.test(df), df);
 ok('Da fare adesso: da riprogrammare → Vedi', /1 intervento da completare o non fatto da riprogrammare\s*Vedi/.test(df), df);
 ok('Da fare adesso: fatti non mandati → Invia', /1 intervento fatto non ancora mandato in pre-fatturazione\s*Invia/.test(df), df);
 ok('sotto scorta nascosto (magazzino non caricato)', !/sotto scorta/.test(df));
 await click(p,'.dfa [data-k="inviare"]'); await w(400);
 ok('Invia → Finder «Fatti da mandare in pre-fatturazione» con 1 intervento', await p.evaluate(()=>view==='archivio'&&flt.stato==='da_inviare'&&/1 intervento trovato/.test(document.getElementById('listPanel').innerText)), await fltOf(p));
 await click(p,'#menu [data-view="panoramica"]'); await w(300);
 await click(p,'.dfa [data-k="urg"]'); await w(400);
 ok('Apri (urgenti) → Finder urgenti del giorno: 2', await p.evaluate(()=>flt.urgenza==='urg'&&/2 interventi trovati/.test(document.getElementById('listPanel').innerText)), await fltOf(p));
 await click(p,'#menu [data-view="panoramica"]'); await w(300);
 await click(p,'[data-k="arretrati"]'); await w(400);
 ok('«+ 1 arretrato · vedi» → Finder: solo Elena Rosa', await p.evaluate(()=>{const t=document.getElementById('listPanel').innerText; return /1 intervento trovato/.test(t)&&/Elena Rosa/.test(t);}), await fltOf(p));
 await click(p,'#menu [data-view="panoramica"]'); await w(300);
 await click(p,'.pk[data-k="daass"]'); await w(400);
 ok('riquadro Da assegnare → Finder del giorno senza lavoratore: Carla Gialli', await p.evaluate(()=>{const t=document.getElementById('listPanel').innerText; return /1 intervento trovato/.test(t)&&/Carla Gialli/.test(t);}), await fltOf(p));
 await click(p,'#menu [data-view="panoramica"]'); await w(300);
 // carico lavoratori
 const pl=await p.evaluate(()=>[...document.querySelectorAll('.stack .pl')].map(e=>e.innerText.replace(/\s+/g,' ')));
 ok('carico: prima chi lavora (ore / 8 h), il libero nascosto', pl.length===2&&/Mario Rossi 3 h \/ 8 h/.test(pl[0])&&/Luca Bianchi 1 h \/ 8 h/.test(pl[1]), JSON.stringify(pl));
 await click(p,'[data-act="pano-liberi"]'); await w(200);
 ok('«+ 1 libero» si apre e mostra Paolo Verdi', /Paolo Verdi/.test(await txt(p,'.pl-free')));
 // elenco salvato
 await click(p,'[data-act="pano-mode"][data-mode="elenco"]'); await w(300);
 ok('Elenco: tabella e scelta salvata', await p.evaluate(()=>!!document.querySelector('.pdash .tbl')&&!document.querySelector('.pfasce')&&localStorage.getItem('effebi-pano-mode')==='elenco'));
 // niente più «+ Nuovo»
 ok('«+ Nuovo» tolto dall’intestazione', await p.evaluate(()=>!document.getElementById('nuovoWrap')&&!document.getElementById('nuovoBtn')&&!/Nuovo/.test(document.querySelector('header.top').innerText)));
 ok('«Nuovo» nemmeno nel menu, nella barra in basso o in «Altro»', await p.evaluate(()=>!document.querySelector('[data-act="nuovo"],[data-act="nuovo-menu"]')));
 // Assegna ora
 await click(p,'#menu [data-view="panoramica"]'); await w(300); await click(p,'[data-act="pano-mode"][data-mode="fasce"]'); await w(300);
 const ao=await p.evaluate(()=>{const h=document.querySelector('.pprog-h'), b=h.querySelector('[data-act="go"][data-view="assegna"]'); if(!b) return null; const t=h.querySelector('h2').getBoundingClientRect(), r=b.getBoundingClientRect(), seg=h.querySelector('.seg').getBoundingClientRect();
   return {txt:b.innerText.replace(/\s+/g,' ').trim(), cls:b.className, pill:(b.querySelector('.ass-n')||{}).textContent, ic:!!b.querySelector('svg'), dopoTitolo:r.left>=t.right-1&&Math.abs((r.top+r.bottom)/2-(t.top+t.bottom)/2)<12, primaSeg:r.right<=seg.left+1||seg.top>=r.bottom-1};});
 ok('«Assegna ora 1»: rosso, icona, pillola col numero, a destra del titolo prima di Fasce/Elenco', ao&&ao.txt==='Assegna ora 1'&&/btn small primary/.test(ao.cls)&&ao.pill==='1'&&ao.ic&&ao.dopoTitolo&&ao.primaSeg, JSON.stringify(ao));
 { const fs=require('fs'), path=require('path'), dir=process.env.OUT||path.join(__dirname,'..','..','_test_screens'); fs.mkdirSync(dir,{recursive:true}); await p.screenshot({path:path.join(dir,'9a-panoramica-assegna-ora.png')}); }
 await click(p,'[data-act="next"]'); await w(300);
 const domani=await p.evaluate(()=>date);
 ok('giornata senza lavori da assegnare: solo «Assegna ora» senza numero', await p.evaluate(()=>{const b=document.querySelector('.pprog-h [data-view="assegna"]'); return !!b&&b.innerText.trim()==='Assegna ora'&&!b.querySelector('.ass-n');}));
 await click(p,'.pprog-h [data-view="assegna"]'); await w(400);
 ok('«Assegna ora» apre Assegna sulla stessa giornata', await p.evaluate(d=>view==='assegna'&&assSub==='giornata'&&date===d&&document.getElementById('dateInput').value===d,domani), await p.evaluate(()=>JSON.stringify({view,date})));
 await click(p,'#menu [data-view="panoramica"]'); await w(300); await click(p,'[data-act="oggi"]'); await w(300);
 await click(p,'.pprog-h [data-view="assegna"]'); await w(400);
 ok('da oggi: Assegna su oggi con Carla Gialli da assegnare', await p.evaluate(d=>view==='assegna'&&date===d&&/Carla Gialli/.test(document.getElementById('app').innerText),oggi));
 // le stesse cose si fanno dalle loro pagine
 await click(p,'#menu [data-view="carica"]'); await w(400);
 ok('Carica lavori si apre', await p.evaluate(()=>view==='carica'&&!!document.getElementById('fData')));
 await click(p,'#menu [data-view="anagrafica"]'); await w(500);
 await p.evaluate(()=>{const b=document.querySelector('[data-act="ana-new"][data-tipo="privato"]'); b.click();}); await w(400);
 ok('Anagrafica: «Nuovo cliente» apre il modulo', await p.evaluate(()=>view==='anagrafica'&&cliFormOpen&&!editingClienteId&&!!document.getElementById('cliFormPanel')));
 await click(p,'#menu [data-view="riparazioni"]'); await w(500); await click(p,'[data-act="lab-new"]'); await w(400);
 ok('Motori: «+ Nuova riparazione» apre la scheda nuova', await p.evaluate(()=>view==='riparazioni'&&!!ripDraft));
 await click(p,'#menu [data-view="centraline"]'); await w(500); await click(p,'[data-act="lab-new"]'); await w(400);
 ok('Centraline: «+ Nuova riparazione» apre la scheda nuova', await p.evaluate(()=>view==='centraline'&&!!cenDraft));
 await click(p,'#menu [data-view="panoramica"]'); await w(300);
 await click(p,'[data-act="pano-mode"][data-mode="fasce"]'); await w(300);
 await p.evaluate(()=>{applyTheme('light'); render();}); await w(200);
 if(process.env.OUT) await p.screenshot({path:require('path').join(process.env.OUT,'pano-chiaro.png'),fullPage:true});
 await p.evaluate(()=>{applyTheme('dark'); render();}); await w(200);
 if(process.env.OUT) await p.screenshot({path:require('path').join(process.env.OUT,'pano-scuro.png'),fullPage:true});
 ok('tema scuro: Panoramica ancora disegnata', await p.evaluate(()=>document.documentElement.dataset.theme==='dark'&&!!document.querySelector('.pkpis')));
 ok('nessun errore JavaScript (titolare)', !p.errs.length, JSON.stringify(p.errs));
 // stesso archivio con la scelta «Elenco» già salvata: si apre in elenco; letture all'avvio uguali
 const q=await open(b,t,base(),'elenco');
 ok('scelta «Elenco» ricordata alla riapertura', await q.evaluate(()=>!!document.querySelector('.pdash .tbl')));
 ok('letture all’avvio uguali con Fasce ed Elenco ('+r0+')', await q.evaluate(()=>__mock.reads)===r0, r0+' → '+await q.evaluate(()=>__mock.reads));
 await q.close();
 // telefono: colonne impilate
 const m=await open(b,t,base()); await m.setViewport({width:412,height:860}); await w(400);
 ok('telefono: colonne impilate', await m.evaluate(()=>{const c=[...document.querySelectorAll('.pcol')].map(e=>e.getBoundingClientRect()); return c.length===3&&c[1].top>c[0].bottom-1&&Math.abs(c[0].left-c[1].left)<2;}));
 ok('telefono: nessuno sbordo orizzontale', await m.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1), await m.evaluate(()=>document.documentElement.scrollWidth));
 const hdr=()=>m.evaluate(()=>{const h=document.querySelector('header.top h1'), b1=h.querySelector('.b1').getBoundingClientRect(), bar=document.querySelector('header.top .bar').getBoundingClientRect(), vis=[...document.querySelectorAll('header.top .bar > *')].filter(e=>e.offsetParent);
   return {intero:h.scrollWidth<=h.clientWidth+1, dentro:vis.every(e=>e.getBoundingClientRect().right<=bar.right+1), centrati:vis.filter(e=>e.tagName!=='H1'&&!e.classList.contains('hspacer')).every(e=>{const r=e.getBoundingClientRect(); return Math.abs((r.top+r.bottom)/2-(bar.top+bar.bottom)/2)<6;})};});
 const pph=()=>m.evaluate(()=>{const h=document.querySelector('.pprog-h'), t=h.querySelector('h2').getBoundingClientRect(), bs=[...h.querySelectorAll('button')].map(b=>b.getBoundingClientRect());
   const sovr=bs.some((a,i)=>bs.some((c,j)=>j>i&&a.left<c.right-1&&c.left<a.right-1&&a.top<c.bottom-1&&c.top<a.bottom-1));
   return {sotto:bs.every(r=>r.top>=t.bottom-1), sovr, dentro:bs.every(r=>r.right<=h.getBoundingClientRect().right+1)};});
 let hd=await hdr(), pp=await pph();
 ok('telefono: nome EFFEBI intero, intestazione dentro lo schermo e allineata', hd.intero&&hd.dentro&&hd.centrati, JSON.stringify(hd));
 ok('telefono: titolo del programma sopra, pulsanti sotto senza sovrapposizioni', pp.sotto&&!pp.sovr&&pp.dentro, JSON.stringify(pp));
 if(process.env.OUT) await m.screenshot({path:require('path').join(process.env.OUT,'pano-tel.png')});
 await m.setViewport({width:360,height:780}); await w(300); hd=await hdr(); pp=await pph();
 ok('telefono stretto (360): EFFEBI intero, niente esce dallo schermo', hd.intero&&hd.dentro&&await m.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1), JSON.stringify(hd));
 ok('telefono stretto (360): pulsanti del programma senza sovrapposizioni', pp.sotto&&!pp.sovr&&pp.dentro, JSON.stringify(pp));
 if(process.env.OUT) await m.screenshot({path:require('path').join(process.env.OUT,'pano-tel360.png')});
 await m.setViewport({width:412,height:860}); await w(200);
 ok('nessun errore JavaScript (telefono)', !m.errs.length, JSON.stringify(m.errs));
 // ufficio e lavoratore
 const u=await open(b,{email:'u@esempio.it',ruolo:'ufficio'},base());
 ok('ufficio: «Assegna ora» visibile e Panoramica nuova', await u.evaluate(()=>!!document.querySelector('.pprog-h [data-view="assegna"]')&&!!document.querySelector('.pkpis')));
 const l=await open(b,{email:'lav@esempio.it',ruolo:'lavoratore',workerId:'w1'},base());
 ok('lavoratore: niente «Assegna ora» e niente Panoramica dell’ufficio', await l.evaluate(()=>!document.querySelector('[data-view="assegna"].primary')&&!document.querySelector('.pkpis')));
 ok('lavoratore: nessun errore JavaScript', !l.errs.length, JSON.stringify(l.errs));
 await b.close(); console.log(fails?fails+' test FALLITI':'Tutti i test superati'); process.exit(fails?1:0);
})().catch(e=>{console.error('ERRORE',e); process.exit(1);});
