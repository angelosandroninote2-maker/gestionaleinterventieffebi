// Stampe del magazzino: giacenze, foglio di conteggio, sotto scorta, carico (aperto e precedente), movimenti di un articolo,
// movimenti per periodo (unica che legge), motori smontati. Controlla l'HTML prodotto, i filtri, i prezzi solo con la spunta,
// la colonna «A sistema» nascosta, le letture (zero in più tranne «Movimenti per periodo»). Salva PDF e PNG in _test_screens/stampe-magazzino/.
// Uso: python -m http.server 8080 (dalla radice), poi node tools/test/stampe-magazzino.js http://localhost:8080/index.html
const puppeteer=require('./cdp.js'); const {APP,AUTH,FS}=require('./mock-firebase.js'); const path=require('path'); const fs=require('fs');
const w=ms=>new Promise(r=>setTimeout(r,ms)); let fails=0; const ok=(n,c,x)=>{ if(!c) fails++; console.log(c?'PASS':'FAIL',n,c?'':(x||'')); };
const OUT=path.join(__dirname,'..','..','_test_screens','stampe-magazzino');
const base=()=>{ const D={
 'listino/prodotti-1':{id:'prodotti-1',fonte:'prodotti',parte:1,items:[{c:'2614118',d:'MITTO COOL C2',p:49,m:'BFT'},{c:'2614324',d:'THALIA BT A80 DUO',p:665,m:'BFT'},{c:'1841241',d:'TELECOMANDO KEYGO RTS',p:38.5,m:'Somfy'}]},
 'listino/info-prodotti':{id:'info-prodotti',fonte:'prodotti',info:true,n:3},
 'listino/ricambi-1':{id:'ricambi-1',fonte:'ricambi',parte:1,items:[{c:'2604550',d:'SP CONDENSATORE 16MF',p:14.79,m:'BFT'},{c:'2616223',d:'SP x5 MADREVITE PHOBOS',p:12.97,m:'BFT'}]},
 'listino/info-ricambi':{id:'info-ricambi',fonte:'ricambi',info:true,n:2},
 'articoli/a1':{id:'a1',codice:'2614118',codici:['8027908772695'],descrizione:'MITTO COOL C2',marca:'BFT',giacenza:1,scortaMin:2},
 'articoli/a2':{id:'a2',codice:'2614324',codici:[],descrizione:'THALIA BT A80 DUO',marca:'BFT',giacenza:3},
 'articoli/a3':{id:'a3',codice:'2604550',codici:[],descrizione:'SP CONDENSATORE 16MF',marca:'BFT',categoria:'Ricambi',giacenza:1,scortaMin:3,riordinoQta:10},
 'articoli/a4':{id:'a4',codice:'2616223',codici:[],descrizione:'SP x5 MADREVITE PHOBOS',marca:'BFT',categoria:'Ricambi',giacenza:6},
 'articoli/a5':{id:'a5',codice:'1841241',codici:[],descrizione:'TELECOMANDO KEYGO RTS',marca:'Somfy',giacenza:2,scortaMin:2},
 'articoli/a6':{id:'a6',codice:'',codici:[],descrizione:'STAFFA SENZA LISTINO',marca:'BFT',giacenza:4},
 'articoli/x1':{id:'x1',codice:'',codici:['8027908999123'],descrizione:'',marca:'BFT',giacenza:0,sospesoQta:3,daAbbinare:true},
 'carichi/aperto':{id:'aperto',bolla:'B.F.T. SPA DDT 4471',aperto:'2026-12-15T08:00:00.000Z',chi:'ufficio@esempio.it',righe:[
   {s:'s1',t:'2026-12-15T08:01:00.000Z',code:'8027908772695',aid:'a1',qta:2,nome:'MITTO COOL C2',cod:'2614118'},
   {s:'s2',t:'2026-12-15T08:02:00.000Z',code:'',aid:'a6',qta:4,nome:'STAFFA SENZA LISTINO',cod:'',man:true},
   {s:'s3',t:'2026-12-15T08:03:00.000Z',code:'8027908999123',aid:'x1',qta:3,sosp:true}]},
 'carichi/cold':{id:'cold',bolla:'SOMFY DDT 99',aperto:'2026-11-10T08:00:00.000Z',chiuso:'2026-11-10T09:00:00.000Z',chiusoDa:'titolare@esempio.it',chi:'titolare@esempio.it',tot:{art:1,pz:2,sosp:0},righe:[
   {s:'s9',t:'2026-11-10T08:30:00.000Z',code:'',aid:'a5',qta:2,nome:'TELECOMANDO KEYGO RTS',cod:'1841241',man:true}]},
 'motoriSmontati/m1':{id:'m1',marca:'BFT',modello:'Ares 1500',matricola:'A15-220931',data:'2026-12-02',provCliente:'Condominio Le Rose',prezzo:180,stato:'disponibile',note:'Scheda nuova'},
 'motoriSmontati/m2':{id:'m2',marca:'BFT',modello:'Deimos BT',matricola:'',data:'2026-11-20',provCliente:'Bianchi',prezzo:0,stato:'disponibile'},
 'motoriSmontati/m3':{id:'m3',marca:'Somfy',modello:'Elixo 500',matricola:'EX5-1',data:'2026-10-05',provCliente:'Verdi',prezzo:150,stato:'usato',usatoDove:'Riparazione',usatoCliente:'Rossi',usatoIl:'2026-12-03T10:00:00.000Z'},
 'lavoratori/w1':{id:'w1',nome:'Mario Rossi',attivo:true,colore:0}};
 // 55 movimenti della madrevite (la scheda ne mostra 50) a novembre 2026, più 3 di altri articoli il 5/12
 for(let i=0;i<55;i++){ const g=String(1+(i%28)).padStart(2,'0'); D['movimenti/mv'+i]={id:'mv'+i,articoloId:'a4',tipo:i%5===0?'rettifica':i%2?'scarico':'carico',qta:i%2?-1:2,prima:i%5===0?4:undefined,dopo:i%5===0?6:undefined,motivo:i%5===0?'conteggio':undefined,nota:i%2?'Cliente '+i:'',chi:'titolare@esempio.it',quando:`2026-11-${g}T09:${String(i%60).padStart(2,'0')}:00.000Z`}; }
 D['movimenti/k1']={id:'k1',articoloId:'a1',tipo:'carico',qta:2,nota:'',chi:'ufficio@esempio.it',quando:'2026-12-05T08:00:00.000Z'};
 D['movimenti/k2']={id:'k2',articoloId:'a1',tipo:'scarico',qta:-1,nota:'Anna Ricci',chi:'mario@esempio.it (Lavoratore)',quando:'2026-12-05T15:00:00.000Z'};
 D['movimenti/k3']={id:'k3',articoloId:'a2',tipo:'rettifica',qta:-1,prima:4,dopo:3,motivo:'rotto',nota:'caduto',chi:'titolare@esempio.it',quando:'2026-12-06T10:00:00.000Z'};
 // 2.001 movimenti a gennaio 2026 (articolo eliminato): troppi da stampare
 for(let i=0;i<2001;i++) D['movimenti/z'+i]={id:'z'+i,articoloId:'zz',tipo:'carico',qta:1,quando:'2026-01-'+String(1+(i%28)).padStart(2,'0')+'T10:00:00.000Z'};
 return D; };
async function open(b,utente,docs){const p=await (await b.createBrowserContext()).newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); p.on('dialog',d=>d.accept());
 await p.setViewport({width:1366,height:900});
 await p.evaluateOnNewDocument((D,u)=>{window.__mock={docs:D,user:{uid:'u1',email:u.email}}; window.__mock.docs['utenti/u1']=u;},docs,utente);
 await p.setBypassServiceWorker(true); await p.setRequestInterception(true);
 p.on('request',r=>{const u=r.url();const m=/firebase-(app|auth|firestore)\.js/.exec(u); if(m) r.respond({status:200,contentType:'application/javascript',headers:{'access-control-allow-origin':'*'},body:{app:APP,auth:AUTH,firestore:FS}[m[1]]}); else if(/localhost/.test(u)) r.continue(); else r.abort();});
 await p.goto(process.argv[2]||'http://localhost:8080/index.html'); await w(3000);
 await p.evaluate(()=>{ window.__stampe=0; printHtml=h=>{ window.__stampe++; }; });   // niente finestra di stampa vera
 p.errs=errs; return p;}
const click=(p,sel)=>p.evaluate(s=>{const e=document.querySelector(s); if(!e) return false; e.click(); return true;},sel);
const goView=(p,v)=>p.evaluate(v=>{const e=document.createElement('button'); e.dataset.act='go'; e.dataset.view=v; document.body.appendChild(e); e.click(); e.remove();},v);
const setSel=(p,sel,v)=>p.evaluate((s,v)=>{const e=document.querySelector(s); e.value=v; e.dispatchEvent(new Event('change',{bubbles:true}));},sel,v);
const spunta=(p,k,on)=>p.evaluate((k,on)=>{const e=document.querySelector(`#stpOverlay [data-stp="${k}"]`); if(!e) return false; e.checked=on; e.dispatchEvent(new Event('change',{bubbles:true})); return true;},k,on);
const reads=p=>p.evaluate(()=>__mock.reads);
const ultima=p=>p.evaluate(()=>stpUltima);
// testo della stampa (senza tag), righe della prima tabella
const testo=h=>h.replace(/<style[\s\S]*?<\/style>/,'').replace(/<[^>]+>/g,' ').replace(/&[a-z#0-9]+;/g,m=>({'&amp;':'&','&laquo;':'«','&raquo;':'»','&#39;':"'"}[m]||' ')).replace(/\s+/g,' ');
const righe=h=>(h.match(/<tr class="(?:z ?)?(?:tall|sosp)?">/g)||[]).length;
let nShot=0; const salva=async(b,nome,html)=>{ fs.mkdirSync(OUT,{recursive:true}); const f=path.join(OUT,nome+'.html'); fs.writeFileSync(f,html);
 const p=await b.newPage(); await p.goto('file:///'+f.replace(/\\/g,'/')); await p.pdf({path:path.join(OUT,nome+'.pdf')});
 await p.setViewport({width:900,height:1250}); await p.goto('file:///'+path.join(OUT,nome+'.pdf').replace(/\\/g,'/')); await w(2000); await p.screenshot({path:path.join(OUT,nome+'.png')}); await p.close(); nShot++; };
(async()=>{const b=await puppeteer.launch();
 const t={email:'ufficio@esempio.it',ruolo:'titolare'};
 const p=await open(b,t,base());
 await goView(p,'magazzino'); await w(800); await click(p,'[data-act="mag-tab"][data-tab="inventario"]'); await w(800);
 // 1) Giacenze
 fs.mkdirSync(OUT,{recursive:true}); await p.screenshot({path:path.join(OUT,'0a-pulsanti-inventario.png')});
 ok('Inventario: pulsanti «Stampa giacenze», «Foglio di conteggio», «Movimenti per periodo»', await p.evaluate(()=>['giac','cont','per'].every(k=>document.querySelector(`#app [data-act="stp-open"][data-k="${k}"]`))));
 let r0=await reads(p);
 await click(p,'[data-act="stp-open"][data-k="giac"]'); await w(200);
 ok('finestra: «Con prezzi» non spuntata di partenza', await p.evaluate(()=>!document.querySelector('#stpOverlay [data-stp="prezzi"]').checked));
 await click(p,'#stpOverlay [data-act="stp-go"]'); await w(200);
 let h=await ultima(p), x=testo(h);
 ok('giacenze: titolo, filtri, chi ha stampato (prima della @)', /Giacenze di magazzino/.test(x) && /Tutti gli articoli · ordinati per descrizione/.test(x) && /Stampato il \d\d\/\d\d\/\d{4} \d\d:\d\d · ufficio\b/.test(x) && !/@esempio/.test(x), x.slice(0,300));
 ok('giacenze: 6 articoli, codice da abbinare escluso e contato in fondo', righe(h)===6 && !/8027908999123/.test(x) && /1 codice da abbinare non incluso/.test(x), righe(h)+' '+x.slice(-300));
 ok('giacenze senza spunta: niente prezzi né valore', !/Prezzo listino|Valore|€/.test(x));
 ok('giacenze: totale pezzi 17, ordinate per descrizione', /Totale: 6 articoli · 17 pezzi/.test(x) && x.indexOf('MITTO COOL')<x.indexOf('SP CONDENSATORE') && x.indexOf('SP x5')<x.indexOf('STAFFA'));
 ok('giacenze: numero di pagina «1/3» e intestazione ripetuta', /counter\(page\) "\/" counter\(pages\)/.test(h) && /thead\{display:table-header-group\}/.test(h));
 await click(p,'[data-act="stp-open"][data-k="giac"]'); await w(200); await spunta(p,'prezzi',true); await setSel(p,'#stpOverlay [data-stp="ord"]','codice'); await w(100);
 await click(p,'#stpOverlay [data-act="stp-go"]'); await w(200);
 h=await ultima(p); x=testo(h); await salva(b,'1-giacenze-con-prezzi',h);
 // valore: 1×49 + 3×665 + 1×14,79 + 6×2,59 (bustina «SP x5» da 12,97 € ÷ 5, dal v58) + 2×38,5 = 2.151,33; staffa senza prezzo
 ok('giacenze con prezzi: valore totale 2.151,33 € (bustina al pezzo) e «1 articolo senza prezzo»', /2\.151,33 €/.test(x) && /bustina x5/.test(x) && /1 articolo senza prezzo di listino/.test(x) && /con prezzi/.test(x), x.slice(-500));
 ok('giacenze per codice: 1841241 prima di 2604550, staffa senza codice in fondo', x.indexOf('1841241')<x.indexOf('2604550') && x.indexOf('2616223')<x.indexOf('STAFFA'));
 await setSel(p,'#magMarca','BFT'); await w(200);
 await click(p,'[data-act="stp-open"][data-k="giac"]'); await w(200);
 ok('finestra: «Stampo quello che vedi: Marca: BFT»', /Marca: BFT/.test(await p.evaluate(()=>document.querySelector('#stpOverlay').textContent)));
 await click(p,'#stpOverlay [data-act="stp-go"]'); await w(200);
 h=await ultima(p); x=testo(h);
 ok('giacenze filtrate Marca BFT: 5 righe, niente Somfy, filtro scritto in testa', righe(h)===5 && !/KEYGO/.test(x) && /Marca: BFT · ordinati per descrizione/.test(x), righe(h)+' '+x.slice(0,250));
 await setSel(p,'#magMarca',''); await w(200);
 // 2) Foglio di conteggio
 await click(p,'[data-act="stp-open"][data-k="cont"]'); await w(200); await click(p,'#stpOverlay [data-act="stp-go"]'); await w(200);
 h=await ultima(p); x=testo(h); await salva(b,'2b-conteggio-con-a-sistema',h);
 ok('conteggio: colonna «A sistema», gruppi per marca, firme', /A sistema/.test(x) && /BFT · Prodotti/.test(x) && /BFT · Ricambi/.test(x) && /BFT · Senza listino/.test(x) && /Somfy · Prodotti/.test(x) && /Contato da:/.test(x) && /Firma:/.test(x));
 ok('conteggio: caselle «Contati» per 6 articoli, firme nello stesso blocco dell’ultima riga', (h.match(/class="box"/g)||[]).length===6 && /<div class="lastblock">[\s\S]*class="box"[\s\S]*Firma:/.test(h));
 await click(p,'[data-act="stp-open"][data-k="cont"]'); await w(200); await spunta(p,'cieco',true); await click(p,'#stpOverlay [data-act="stp-go"]'); await w(200);
 h=await ultima(p); x=testo(h); await salva(b,'2-conteggio-alla-cieca',h);
 ok('conteggio alla cieca: niente colonna «A sistema» e niente giacenze', !/A sistema/.test(x) && !/<td class="n">\d+<\/td>/.test(h) && /conteggio alla cieca/.test(x));
 ok('nessuna lettura per giacenze e conteggio', (await reads(p))===r0, r0+' → '+await reads(p));
 // 3) Sotto scorta
 await click(p,'#abbNote [data-act="stp-open"][data-k="scorta"]'); await w(200);
 h=await ultima(p); x=testo(h); await salva(b,'3-sotto-scorta',h);
 ok('sotto scorta: BFT (Mitto, Condensatore) e altre marche (Keygo) separati', /BFT \(2\)/.test(x) && /Altre marche \(1\)/.test(x) && x.indexOf('KEYGO')>x.indexOf('Altre marche') && x.indexOf('MITTO')<x.indexOf('Altre marche'), x.slice(0,600));
 ok('sotto scorta: proposta 10 (riordino fisso) per il condensatore e 1 per Mitto', /SP CONDENSATORE 16MF Ricambi 1 3 10 \(riordino fisso\)/.test(x) && /MITTO COOL C2 Prodotti 1 2 1 /.test(x), x);
 await setSel(p,'#magFlt','basso'); await w(200);
 ok('filtro «Sotto scorta»: pulsante «Stampa» anche lì', !!await p.evaluate(()=>document.querySelector('#abbNote [data-act="stp-open"][data-k="scorta"]')));
 await setSel(p,'#magFlt',''); await w(200);
 ok('nessuna lettura per il sotto scorta', (await reads(p))===r0);
 // 5) Movimenti dell'articolo (la scheda ne mostra 50 su 55)
 await p.evaluate(()=>{artId='a4'; renderArt();}); await w(600);
 r0=await reads(p);
 await click(p,'#artOverlay [data-act="stp-open"][data-k="movart"]'); await w(200);
 h=await ultima(p); x=testo(h); await salva(b,'5-movimenti-articolo',h);
 ok('movimenti articolo: 50 righe e «Ultimi 50 movimenti di 55»', righe(h)===50 && /Ultimi 50 movimenti di 55/.test(x) && /SP x5 MADREVITE PHOBOS/.test(x) && /Giacenza adesso: 6 pz/.test(x), righe(h)+' '+x.slice(0,400));
 ok('movimenti articolo: entrate, uscite con cliente, correzioni con motivo', /Entrata/.test(x) && /Uscita/.test(x) && /Cliente: Cliente \d+/.test(x) && /Correzione/.test(x) && /4 → 6 pz · Conteggio sbagliato/.test(x));
 ok('nessuna lettura per i movimenti dell’articolo', (await reads(p))===r0);
 await click(p,'[data-act="art-close"]'); await w(200);
 // 6) Movimenti per periodo
 await click(p,'[data-act="stp-open"][data-k="per"]'); await w(200);
 ok('periodo: prima «Conta i movimenti», niente «Stampa»', await p.evaluate(()=>!!document.querySelector('#stpOverlay [data-act="stp-conta"]') && !document.querySelector('#stpOverlay [data-act="stp-go"]')));
 await setSel(p,'#stpOverlay [data-stp="da"]','2026-08-01'); await setSel(p,'#stpOverlay [data-stp="a"]','2026-12-15'); r0=await reads(p);
 await click(p,'#stpOverlay [data-act="stp-conta"]'); await w(300);
 ok('periodo oltre 3 mesi: rifiutato senza letture', /Al massimo 3 mesi/.test(await p.evaluate(()=>document.querySelector('#stpOverlay').textContent)) && (await reads(p))===r0);
 await setSel(p,'#stpOverlay [data-stp="da"]','2026-01-01'); await setSel(p,'#stpOverlay [data-stp="a"]','2026-01-31');
 await click(p,'#stpOverlay [data-act="stp-conta"]'); await w(300);
 ok('periodo con 2.001 movimenti: «troppi», niente stampa, 3 letture del conteggio', /2001 movimenti: troppi/.test(await p.evaluate(()=>document.querySelector('#stpOverlay').textContent)) && !await p.evaluate(()=>document.querySelector('#stpOverlay [data-act="stp-go"]')) && (await reads(p))-r0===3, (await reads(p))-r0);
 await setSel(p,'#stpOverlay [data-stp="da"]','2026-11-01'); await setSel(p,'#stpOverlay [data-stp="a"]','2026-12-15'); r0=await reads(p);
 await click(p,'#stpOverlay [data-act="stp-conta"]'); await w(300);
 ok('periodo 1/11–15/12: «58 movimenti» con 1 lettura', /58 movimenti/.test(await p.evaluate(()=>document.querySelector('#stpOverlay').textContent)) && (await reads(p))-r0===1, (await reads(p))-r0);
 await p.screenshot({path:path.join(OUT,'0b-finestra-movimenti-periodo.png')});
 r0=await reads(p); const st0=await p.evaluate(()=>__stampe);
 await click(p,'#stpOverlay [data-act="stp-go"]'); await w(500);
 h=await ultima(p); x=testo(h); await salva(b,'6-movimenti-periodo',h);
 ok('periodo: letti 58 movimenti (58 letture) e stampa aperta', (await reads(p))-r0===58 && (await p.evaluate(()=>__stampe))===st0+1, (await reads(p))-r0);
 ok('periodo: raggruppati per giorno, totali per articolo, filtro con le date', /Dal 01\/11\/2026 al 15\/12\/2026 · 58 movimenti/.test(x) && /sabato 5 dicembre 2026 · 2 movimenti/.test(x) && /Totali per articolo nel periodo/.test(x) && /Pezzo rotto · caduto/.test(x), x.slice(0,300));
 ok('periodo: i movimenti di gennaio non ci sono', !/Articolo eliminato/.test(x));
 // 4) Carico aperto e precedente
 await click(p,'[data-act="mag-tab"][data-tab="carico"]'); await w(800); r0=await reads(p);
 await click(p,'#carPanel [data-act="stp-open"][data-k="carico"]'); await w(200); await click(p,'#stpOverlay [data-act="stp-go"]'); await w(200);
 h=await ultima(p); x=testo(h);
 ok('carico: bolla, chi ha caricato, 3 righe, codice in sospeso «da abbinare», totale 9 pezzi', /Bolla: B\.F\.T\. SPA DDT 4471/.test(x) && /Caricato da: ufficio/.test(x) && righe(h)===3 && /Codice da abbinare DA ABBINARE/i.test(x) && /Totale: 3 righe 9/.test(x) && x.indexOf('Codice da abbinare')>x.indexOf('STAFFA'), righe(h)+' '+x.slice(0,500));
 ok('carico senza spunta: niente prezzi', !/€|Valore/.test(x));
 await click(p,'#carPanel [data-act="stp-open"][data-k="carico"]'); await w(200); await spunta(p,'prezzi',true); await click(p,'#stpOverlay [data-act="stp-go"]'); await w(200);
 h=await ultima(p); x=testo(h); await salva(b,'4-carico-con-prezzi',h);
 ok('carico con prezzi: valore 98,00 € (2 × 49), staffa senza prezzo, sospeso escluso', /98,00 €/.test(x) && /1 articolo senza prezzo/.test(x) && /non inclusi nel valore/.test(x), x.slice(-500));
 ok('nessuna lettura per stampare il carico aperto', (await reads(p))===r0);
 await click(p,'[data-act="car-prev"]'); await w(500); r0=await reads(p);
 ok('carichi precedenti: pulsante «Stampa questo carico»', await p.evaluate(()=>!!document.querySelector('#carPrev [data-act="stp-open"][data-id="cold"]')));
 await click(p,'#carPrev [data-act="stp-open"][data-id="cold"]'); await w(200); await click(p,'#stpOverlay [data-act="stp-go"]'); await w(200);
 x=testo(await ultima(p));
 ok('carico precedente: chiuso il 10/11/2026 da titolare, senza letture in più', /Carico chiuso il 10\/11\/2026/.test(x) && /Caricato da: titolare/.test(x) && /TELECOMANDO KEYGO/.test(x) && (await reads(p))===r0, x.slice(0,300));
 // 7) Motori smontati
 await click(p,'[data-act="mag-tab"][data-tab="motori"]'); await w(800); r0=await reads(p);
 await click(p,'#app [data-act="stp-open"][data-k="mot"]'); await w(200); await click(p,'#stpOverlay [data-act="stp-go"]'); await w(200);
 h=await ultima(p); x=testo(h);
 ok('motori: solo i 2 disponibili, niente prezzi', righe(h)===2 && !/Elixo/.test(x) && !/€/.test(x) && /Solo disponibili/.test(x) && /A15-220931/.test(x), x.slice(0,400));
 await click(p,'#app [data-act="stp-open"][data-k="mot"]'); await w(200); await spunta(p,'usati',true); await spunta(p,'prezzi',true); await click(p,'#stpOverlay [data-act="stp-go"]'); await w(200);
 h=await ultima(p); x=testo(h); await salva(b,'7-motori-smontati',h);
 ok('motori con usati e prezzi: 3 righe, totale 180,00 € dei disponibili', righe(h)===3 && /Elixo/.test(x) && /Usato/.test(x) && /180,00 €/.test(x) && /Disponibili: 2 · usati: 1/.test(x), x.slice(-400));
 ok('nessuna lettura per i motori', (await reads(p))===r0);
 await click(p,'[data-act="stp-open"][data-k="mot"]'); await w(200);
 await p.evaluate(()=>document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))); await w(100);
 ok('Esc chiude la finestra di stampa', await p.evaluate(()=>!stp && document.querySelector('#stpOverlay').hidden));
 ok('titolare: nessun errore JavaScript', !p.errs.length, JSON.stringify(p.errs));
 await p.close();
 // ufficio: oggi vede i prezzi del magazzino → stessa spunta «Con prezzi»
 const u=await open(b,{email:'ufficio@esempio.it',ruolo:'ufficio'},base());
 await goView(u,'magazzino'); await w(800); await click(u,'[data-act="mag-tab"][data-tab="inventario"]'); await w(800);
 await click(u,'[data-act="stp-open"][data-k="giac"]'); await w(200);
 ok('ufficio: spunta «Con prezzi» presente', !!await u.evaluate(()=>document.querySelector('#stpOverlay [data-stp="prezzi"]')));
 await spunta(u,'prezzi',true); await click(u,'#stpOverlay [data-act="stp-go"]'); await w(200);
 ok('ufficio: giacenze con prezzi come nel magazzino', /2\.151,33 €/.test(testo(await ultima(u))));
 ok('ufficio: nessun errore JavaScript', !u.errs.length, JSON.stringify(u.errs));
 await u.close();
 // lavoratore: niente stampe del magazzino
 const l=await open(b,{email:'mario@esempio.it',ruolo:'lavoratore',workerId:'w1'},base());
 await l.evaluate(()=>stpOpen('giac')); await w(200);
 ok('lavoratore: nessuna finestra di stampa', await l.evaluate(()=>!stp && !stpUltima));
 ok('lavoratore: nessun errore JavaScript', !l.errs.length, JSON.stringify(l.errs));
 await l.close();
 console.log('Anteprime salvate: '+nShot+' in '+OUT);
 await b.close(); console.log(fails?'\n'+fails+' FAIL':'\nTUTTI PASS'); process.exit(fails?1:0);
})().catch(e=>{console.error('ERRORE',e); process.exit(1);});
