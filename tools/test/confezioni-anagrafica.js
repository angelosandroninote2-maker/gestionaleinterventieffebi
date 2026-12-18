// v58: ricambi in bustina «SP xN» (pistola: 1 sparo = 1 bustina = N pezzi; giacenza in pezzi; prezzo al pezzo; Verifica articoli in bustina;
// ordine BFT in bustine per eccesso), filtri Senza codice a barre / Senza prezzo / In bustina, «Associa codice a barre», descrizione rovinata
// 2609519, avviso giallo in pre-fattura per il materiale senza prezzo, Anagrafica (30 per volta, ricerca su tutti, doppioni e «Unisci»,
// cambio tipo senza perdere dati), letture.
const puppeteer=require('./cdp.js'); const {APP,AUTH,FS}=require('./mock-firebase.js');
const w=ms=>new Promise(r=>setTimeout(r,ms)); let fails=0; const ok=(n,c,x)=>{ if(!c) fails++; console.log(c?'PASS':'FAIL',n,c?'':(x||'')); };
const day=n=>{const d=new Date(); d.setDate(d.getDate()+n); return d.toISOString().slice(0,10);};
const D={
 'listino/ricambi-1':{id:'ricambi-1',fonte:'ricambi',parte:1,items:[{c:'2610001',d:'SP x25 ANELLO OR',p:10,m:'BFT'},{c:'2609519',d:'SP x2 SNODO SP x2ECULARE P1213',p:5,m:'BFT'},{c:'2600470',d:'SP FUSIBILE',p:null,m:'BFT'},{c:'2611111',d:'SP x10 MOLLA SP x10ECIALE',p:3,m:'BFT'}]},
 'listino/info-ricambi':{id:'info-ricambi',fonte:'ricambi',info:true,n:4,importato:'2026-12-01T10:00:00.000Z',versione:'luglio 2026'},
 'listino/prodotti-1':{id:'prodotti-1',fonte:'prodotti',parte:1,items:[{c:'D111',d:'FOTOCELLULA BFT',p:50,m:'BFT'}]},
 'listino/info-prodotti':{id:'info-prodotti',fonte:'prodotti',info:true,n:1,importato:'2026-12-01T10:00:00.000Z',versione:'luglio 2026'},
 'articoli/b1':{id:'b1',codice:'2610001',codici:['8027908111111'],descrizione:'SP x25 ANELLO OR',marca:'BFT',categoria:'Ricambi',giacenza:100,scortaMin:110},
 'articoli/b2':{id:'b2',codice:'2609519',codici:[],descrizione:'SP x2 SNODO SP x2ECULARE P1213',marca:'BFT',categoria:'Ricambi',giacenza:3},
 'articoli/b3':{id:'b3',codice:'2600470',codici:[],descrizione:'SP FUSIBILE',marca:'BFT',categoria:'Ricambi',giacenza:2},
 'articoli/a1':{id:'a1',codice:'D111',codici:['8027908000017'],descrizione:'FOTOCELLULA BFT',marca:'BFT',giacenza:10},
 'impostazioni/azienda':{id:'azienda',ragione:'Effebi',costoOra:30},
 'interventi/j1':{id:'j1',clienteId:'c41',data:day(-1),cliente:'Rossi Srl',via:'Via Po 1',durata:60,tipo:'Riparazione',workerId:'w1',stato:'fatto',causale:'ORE=1;PERS=1',esitoIl:new Date().toISOString()},
 'fatturazione/j1':{id:'j1',prefat:true},
 'materiali/m1':{id:'m1',jobId:'j1',workerId:'w1',clienteId:'c41',giorno:day(-1),codice:'2610001',articoloId:'b1',descrizione:'SP x25 ANELLO OR',marca:'BFT',qta:50,seriale:'',creato:'2026-12-10T10:00:00.000Z',da:'ufficio',applicato:50,rev:1,pend:false,aperto:true,verificato:true,annullato:false,preFatturaId:'',prezzo:10},
 'materiali/m2':{id:'m2',jobId:'j1',workerId:'w1',clienteId:'c41',giorno:day(-1),codice:'2600470',articoloId:'b3',descrizione:'SP FUSIBILE',marca:'BFT',qta:1,seriale:'',creato:'2026-12-10T10:00:01.000Z',da:'ufficio',applicato:1,rev:1,pend:false,aperto:true,verificato:true,annullato:false,preFatturaId:'',prezzo:null},
 'interventi/j9':{id:'j9',clienteId:'c42',data:'2024-03-01',cliente:'ROSSI S.R.L.',via:'Via Po 1',durata:60,tipo:'Riparazione',stato:'fatto',preFatturaId:'pf-vecchia'},
 'lavoratori/w1':{id:'w1',nome:'Mario Rossi',attivo:true,colore:0}};
for (let i=1;i<=40;i++) { const n=String(i).padStart(2,'0'); D['clienti/c'+n]={id:'c'+n,tipo:'privato',nome:'Cliente'+n,cognome:i===7?'Nicolò':'Prova',via:'Via '+i,citta:i%2?'Città Alta':'Bassa',telefono:'333 12'+n+' 456',agg:1}; }
D['clienti/c41']={id:'c41',tipo:'azienda',ragione:'Rossi Srl',piva:'01234567897',via:'Via Po 1',citta:'Torino',telefono:'011 555',agg:1};
D['clienti/c42']={id:'c42',tipo:'azienda',ragione:'ROSSI S.R.L.',piva:'01234567897',via:'',citta:'Torino',email:'info@rossi.it',codiceGest:'F123',agg:1};
async function open(b,utente,docs){const p=await (await b.createBrowserContext()).newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); p.on('dialog',d=>d.accept());
 await p.setViewport({width:1366,height:900});
 await p.evaluateOnNewDocument((D,u)=>{window.__mock={docs:D,user:{uid:'u1',email:u.email}}; window.__mock.docs['utenti/u1']=u; window.print=()=>{};},docs||D,utente);
 await p.setBypassServiceWorker(true); await p.setRequestInterception(true);
 p.on('request',r=>{const u=r.url();const m=/firebase-(app|auth|firestore)\.js/.exec(u); if(m) r.respond({status:200,contentType:'application/javascript',headers:{'access-control-allow-origin':'*'},body:{app:APP,auth:AUTH,firestore:FS}[m[1]]}); else if(/localhost/.test(u)) r.continue(); else r.abort();});
 await p.goto(process.argv[2]||'http://localhost:8080/index.html'); await w(3000); p.errs=errs; return p;}
const click=(p,sel)=>p.evaluate(s=>{const e=document.querySelector(s); if(!e) return false; e.click(); return true;},sel);
const goView=(p,v)=>p.evaluate(v=>{const e=document.createElement('button'); e.dataset.act='go'; e.dataset.view=v; document.body.appendChild(e); e.click(); e.remove();},v);
const txt=(p,s)=>p.evaluate(s=>((document.querySelector(s)||{}).textContent||''),s);
const M=(p,k)=>p.evaluate(k=>__mock.docs[k],k);
const movs=p=>p.evaluate(()=>Object.keys(__mock.docs).filter(k=>k.startsWith('movimenti/')).map(k=>__mock.docs[k]));
const setSel=(p,s,v)=>p.evaluate((s,v)=>{const e=document.querySelector(s); e.value=v; e.dispatchEvent(new Event('change',{bubbles:true})); e.dispatchEvent(new Event('input',{bubbles:true}));},s,v);
(async()=>{const b=await puppeteer.launch();
 const p=await open(b,{email:'tit@esempio.it',ruolo:'titolare'});
 await goView(p,'magazzino'); await w(1500);
 // ---------- 1) pistola nel Carico: 1 sparo = 1 bustina ----------
 ok('campo quantità: «Pezzi / bustine»', /Pezzi \/ bustine/.test(await txt(p,'#scanForm')));
 await p.evaluate(()=>{const i=document.querySelector('#scanIn'); i.value='8027908111111'; document.querySelector('#scanForm').requestSubmit();}); await w(600);
 let fl=await txt(p,'#scanFlash');
 ok('carico: «SP x25 ANELLO OR: +1 bustina (25 pz) — totale 125 pz (5 bustine)»', /SP x25 ANELLO OR: \+1 bustina \(25 pz\) — totale 125 pz \(5 bustine\)/.test(fl), fl);
 ok('giacenza in pezzi: 100 + 25 = 125', (await M(p,'articoli/b1')).giacenza===125);
 let mv=(await movs(p)).filter(m=>m.articoloId==='b1'&&m.tipo==='carico');
 ok('movimento di carico di 25 pezzi', mv.length===1&&mv[0].qta===25, JSON.stringify(mv));
 ok('«Questo carico»: riga +25 con «1 bustina x25»', /\+25/.test(await txt(p,'#carList'))&&/1 bustina x25/.test(await txt(p,'#carList')), await txt(p,'#carList'));
 // ---------- 2) Inventario: giacenza, filtri ----------
 await click(p,'[data-act="mag-tab"][data-tab="inventario"]'); await w(800);
 const row=await p.evaluate(()=>{const r=document.querySelector('[data-act="art-open"][data-id="b1"]'); return r?r.textContent.replace(/\s+/g,' '):'';});
 ok('Giacenze: «125 pz (5 bustine)», etichetta «bustina x25», prezzo al pezzo 0,40 €/pz', /125/.test(row)&&/\(5 bustine\)/.test(row)&&/bustina x25/.test(row)&&/0,40 €\/pz/.test(row), row);
 const ids=async()=>p.evaluate(()=>[...document.querySelectorAll('#artList [data-act="art-open"]')].map(e=>e.dataset.id).sort().join(','));
 await setSel(p,'#magFlt','bustina'); await w(300); ok('filtro «In bustina»: b1, b2', await ids()==='b1,b2', await ids());
 await setSel(p,'#magFlt','noean'); await w(300); ok('filtro «Senza codice a barre»: b2, b3', await ids()==='b2,b3', await ids());
 await setSel(p,'#magFlt','noprezzo'); await w(300); ok('filtro «Senza prezzo»: b3', await ids()==='b3', await ids());
 await setSel(p,'#magFlt',''); await w(300);
 // ---------- 3) descrizione rovinata 2609519 ----------
 ok('articolo 2609519 corretto: «SP x2 SNODO SPECULARE P1213»', (await M(p,'articoli/b2')).descrizione==='SP x2 SNODO SPECULARE P1213', (await M(p,'articoli/b2')).descrizione);
 // ---------- 4) Verifica articoli in bustina ----------
 ok('avviso «articoli in bustina da verificare»', /2 articoli in bustina da verificare/.test(await txt(p,'#abbNote')), await txt(p,'#abbNote'));
 await click(p,'[data-act="bu-open"]'); await w(400);
 let bu=await txt(p,'#buOv');
 ok('finestra: 2 articoli, Sono pezzi / Sono bustine / A mano', /2 articoli da verificare/.test(bu)&&/Sono pezzi/.test(bu)&&/Sono bustine/.test(bu)&&/A mano/.test(bu)&&/3 × 2 = 6 pz/.test(bu), bu.slice(0,600));
 ok('elenca (senza correggere) l’altra descrizione rovinata 2611111', /SP x10 MOLLA SP x10ECIALE/.test(bu)&&/Descrizioni da controllare \(1\)/.test(bu)&&!/2609519/.test(bu.split('Descrizioni da controllare')[1]||''), bu.slice(-400));
 await click(p,'[data-act="bu-bustine"][data-id="b2"]'); await w(400);
 ok('«Sono bustine»: 3 → 6 pezzi', (await M(p,'articoli/b2')).giacenza===6 && (await M(p,'articoli/b2')).bustineOk==='bustine');
 await click(p,'[data-act="bu-mano"][data-id="b1"]'); await w(300);
 await p.evaluate(()=>{const i=document.querySelector('#buManoQ'); i.value='120'; i.closest('form').requestSubmit();}); await w(400);
 ok('«A mano»: 125 → 120 pezzi', (await M(p,'articoli/b1')).giacenza===120 && (await M(p,'articoli/b1')).bustineOk==='mano');
 mv=(await movs(p)).filter(m=>m.tipo==='rettifica'&&m.motivo==='bustine');
 ok('ogni scelta = movimento «rettifica» (bustine) con data e utente', mv.length===2 && mv.every(m=>m.chi==='tit@esempio.it'&&m.quando) && mv.some(m=>m.articoloId==='b2'&&m.qta===3&&m.prima===3&&m.dopo===6) && mv.some(m=>m.articoloId==='b1'&&m.qta===-5), JSON.stringify(mv));
 ok('tutti verificati', /Tutti gli articoli in bustina sono verificati/.test(await txt(p,'#buOv')));
 await click(p,'[data-act="bu-close"]'); await w(300);
 // ---------- 5) Scarico: 1 sparo = 1 bustina ----------
 await click(p,'[data-act="mag-tab"][data-tab="scarico"]'); await w(800);
 await click(p,'[data-act="sca-mot"][data-k="banco"]'); await w(300);
 await p.evaluate(()=>{const i=document.querySelector('#scaIn'); i.value='8027908111111'; document.querySelector('#scaForm').requestSubmit();}); await w(600);
 fl=await txt(p,'#scanFlash');
 ok('scarico: −1 bustina (25 pz), ne restano 95 pz (3 bustine + 20 pz)', /−1 bustina \(25 pz\) — ne restano 95 pz \(3 bustine \+ 20 pz\)/.test(fl)&&(await M(p,'articoli/b1')).giacenza===95, fl);
 // ---------- 6) Associa codice a barre ----------
 await click(p,'[data-act="mag-tab"][data-tab="inventario"]'); await w(600);
 await click(p,'[data-act="art-open"][data-id="b3"]'); await w(400);
 await click(p,'[data-act="art-bar"]'); await w(300);
 await p.evaluate(()=>{const i=document.querySelector('#artBarIn'); i.value='8027908000017'; document.querySelector('#artBarForm').requestSubmit();}); await w(300);
 ok('EAN già di un altro articolo: avviso e niente salvato', /già di «FOTOCELLULA BFT»/.test(await txt(p,'#artBarMsg')) && !((await M(p,'articoli/b3')).codici||[]).length, await txt(p,'#artBarMsg'));
 await p.evaluate(()=>{const i=document.querySelector('#artBarIn'); i.value='8027908333333'; document.querySelector('#artBarForm').requestSubmit();}); await w(400);
 ok('EAN nuovo associato all’articolo', ((await M(p,'articoli/b3')).codici||[]).includes('8027908333333'));
 ok('pezzi per confezione nella scheda', await p.evaluate(()=>!!document.querySelector('#artPpc')));
 await click(p,'[data-act="art-close"]'); await w(300);
 // ---------- 7) prezzi al pezzo, ordine BFT in bustine ----------
 ok('materiale: prezzo bustina fissato prima del v58 (10 €) → 0,40 € al pezzo', await p.evaluate(()=>matPrezzo(materiali.find(m=>m.id==='m1'))===0.4));
 ok('ordine BFT: sotto scorta 95 ≤ 110 → mancano 15 pz → 1 bustina', await p.evaluate(()=>bftPropConf(artById('b1'))===1));
 await click(p,'#bftOpenBtn'); await w(800);
 await p.evaluate(()=>{const e=document.querySelector('[data-bact="basso"]')||[...document.querySelectorAll('[data-bact]')].find(x=>/Sotto scorta/.test(x.textContent)); e&&e.click();}); await w(500);
 const bres=await txt(p,'#bftRes');
 ok('ordine BFT: «+1 bustina» (25 pz)', /\+1 bustina/.test(bres)&&/25 pz/.test(bres), bres.slice(0,400));
 await p.evaluate(()=>{const e=document.querySelector('#bftRes [data-bact="tog"][data-c="2610001"]'); e&&e.click();}); await w(400);
 ok('riga ordine: «1 bustina (25 pz) · prezzo a bustina»', /1 bustina \(25 pz\) · prezzo a bustina/.test(await txt(p,'#bftRows')), await txt(p,'#bftRows'));
 await p.evaluate(()=>{const e=document.querySelector('[data-bact="close"]')||document.querySelector('.bft-x'); e&&e.click();}); await w(300);
 // ---------- 8) pre-fattura: avviso giallo ----------
 await goView(p,'prefat'); await w(800);
 const pf=await txt(p,'.pf-noprice');
 ok('pre-fattura: avviso giallo «1 materiale senza prezzo» (non blocca)', /1 materiale senza prezzo/.test(pf)&&/SP FUSIBILE/.test(pf)&&/Puoi crearla lo stesso/.test(pf), pf);
 ok('pre-fattura: anello 50 pz = 2 bustine, 0,40 € al pezzo, 20,00 €', await p.evaluate(()=>{const t=document.querySelector('.pfgroup').textContent; return /2 bustine \(50 pz\)/.test(t)&&/0,40 € al pezzo/.test(t)&&/20,00 €/.test(t);}));
 // ---------- 9) Anagrafica ----------
 const r0=await p.evaluate(()=>__mock.reads);
 await goView(p,'anagrafica'); await w(1500);
 const nRows=async()=>p.evaluate(()=>document.querySelectorAll('#anaList .ana-item').length);
 ok('Anagrafica: primi 30 e «Mostrati 30 di 42»', await nRows()===30 && /Mostrati 30 di 42/.test(await txt(p,'#anaList')), (await nRows())+' '+(await txt(p,'.ana-more')));
 await click(p,'[data-act="ana-piu"]'); await w(300);
 ok('«Mostra altri 12» → 42', await nRows()===42);
 const r1=await p.evaluate(()=>__mock.reads);
 await goView(p,'panoramica'); await w(300); await goView(p,'anagrafica'); await w(800);
 ok('riaprire l’Anagrafica: 0 letture (clienti già in memoria)', (await p.evaluate(()=>__mock.reads))===r1, (await p.evaluate(()=>__mock.reads))-r1);
 ok('riaperta: di nuovo 30', await nRows()===30);
 const cerca=async v=>{ await p.evaluate(v=>{const i=document.querySelector('#anaQ'); i.value=v; i.dispatchEvent(new Event('input',{bubbles:true}));},v); await w(450); return nRows(); };
 ok('ricerca «  ROSSI   srl» (spazi doppi, maiuscole): 1', await cerca('  ROSSI   srl')===1);
 ok('ricerca senza accenti «nicolo»: 1', await cerca('nicolo')===1);
 ok('ricerca per città «citta alta»: 20, mostrati 20', await cerca('citta alta')===20);
 ok('ricerca per telefono «3331207»: 1', await cerca('3331207')===1);
 ok('ricerca per P.IVA: 2', await cerca('01234567897')===2);
 await cerca('');
 await click(p,'[data-act="ana-tab"][data-tab="azienda"]'); await w(300);
 ok('filtro Aziende: 2, conteggi giusti', await nRows()===2 && (await txt(p,'#anaCntP'))==='40' && (await txt(p,'#anaCntA'))==='2', (await txt(p,'#anaCntP'))+' '+(await txt(p,'#anaCntA')));
 await click(p,'[data-act="ana-tab"][data-tab="tutti"]'); await w(300);
 // doppioni e Unisci
 ok('«Possibili doppioni (1)»', /Possibili doppioni \(1\)/.test(await txt(p,'#anaDopBtn')));
 await click(p,'[data-act="ana-doppi"]'); await w(400);
 ok('gruppo «stessa P.IVA», da tenere quello con più dati/interventi (c41)', /stessa P\.IVA 01234567897/.test(await txt(p,'#anaDoppi')) && await p.evaluate(()=>document.querySelector('input[data-act="dop-keep"][data-id="c41"]').checked));
 await click(p,'[data-act="dop-unisci"]'); await w(200);
 ok('primo tocco: «Tocca ancora per unire»', /Tocca ancora per unire/.test(await txt(p,'#anaDoppi')));
 await click(p,'[data-act="dop-unisci"]'); await w(1200);
 const c41=await M(p,'clienti/c41');
 ok('Unisci: c42 cancellato, c41 tiene i suoi dati e prende quelli mancanti (email, codice gestionale)', !(await M(p,'clienti/c42')) && c41.email==='info@rossi.it' && c41.codiceGest==='F123' && c41.via==='Via Po 1' && c41.telefono==='011 555', JSON.stringify(c41));
 const j9=await M(p,'interventi/j9');
 ok('Unisci: intervento vecchio (2024, non in memoria) spostato su c41, nome scritto invariato', j9.clienteId==='c41' && j9.cliente==='ROSSI S.R.L.', JSON.stringify(j9));
 ok('c42 tra i clienti eliminati', ((await M(p,'impostazioni/clientiEliminati'))||{ids:[]}).ids.includes('c42'));
 // modifica: cambio tipo senza perdere dati, niente cliente nuovo, interventi passati invariati
 const n0=await p.evaluate(()=>Object.keys(__mock.docs).filter(k=>k.startsWith('clienti/')).length);
 await p.evaluate(()=>{const e=document.createElement('button'); e.dataset.act='ana-edit'; e.dataset.id='c41'; document.body.appendChild(e); e.click(); e.remove();}); await w(400);
 await click(p,'[data-act="ana-tipo"][data-tipo="privato"]'); await w(300);
 ok('cambio tipo Azienda → Privato: nome ricavato dalla ragione sociale', await p.evaluate(()=>{const f=document.querySelector('#clienteForm'); return f.dataset.tipo==='privato'&&f.elements.nome.value==='Rossi'&&f.elements.cognome.value==='Srl'&&f.elements.telefono.value==='011 555';}));
 await click(p,'[data-act="ana-tipo"][data-tipo="azienda"]'); await w(300);
 await p.evaluate(()=>{const f=document.querySelector('#clienteForm'); f.elements.ragione.value='Rossi Impianti Srl'; f.requestSubmit();}); await w(800);
 const c41b=await M(p,'clienti/c41');
 ok('modifica salvata sulla stessa scheda (nessun cliente nuovo), campi non a modulo conservati', c41b.ragione==='Rossi Impianti Srl' && c41b.codiceGest==='F123' && c41b.tipo==='azienda' && (await p.evaluate(()=>Object.keys(__mock.docs).filter(k=>k.startsWith('clienti/')).length))===n0, JSON.stringify(c41b));
 ok('interventi già fatti: nome cliente invariato', (await M(p,'interventi/j1')).cliente==='Rossi Srl' && (await M(p,'interventi/j9')).cliente==='ROSSI S.R.L.');
 // doppione per P.IVA bloccato
 await p.evaluate(()=>{const e=document.createElement('button'); e.dataset.act='ana-new'; e.dataset.tipo='azienda'; document.body.appendChild(e); e.click(); e.remove();}); await w(400);
 await p.evaluate(()=>{const f=document.querySelector('#clienteForm'); f.elements.ragione.value='Altra Ditta'; f.elements.piva.value='01234567897'; f.requestSubmit();}); await w(500);
 ok('nuovo cliente con P.IVA già presente: non salvato', !(await p.evaluate(()=>Object.values(__mock.docs).some(d=>d&&d.ragione==='Altra Ditta'))));
 ok('nessun errore JavaScript', !p.errs.length, p.errs.join(' | '));
 // ---------- 10) lavoratore: nessun prezzo, indicazione dei pezzi singoli ----------
 const q=await open(b,{email:'mario@esempio.it',ruolo:'lavoratore',workerId:'w1'});
 ok('lavoratore: catalogo e funzioni bustina caricate senza errori', !q.errs.length, q.errs.join(' | '));
 ok('lavoratore: ppcDesc riconosce «SP x25» dalla descrizione del catalogo', await q.evaluate(()=>ppcDesc('SP x25 ANELLO OR')===25 && ppcDesc('SP3500 MOTORE')===1 && ppcDesc('SPIRA')===1));
 console.log(fails?fails+' FAIL':'TUTTO OK'); await b.close(); process.exit(fails?1:0);
})().catch(e=>{console.error(e);process.exit(1);});
