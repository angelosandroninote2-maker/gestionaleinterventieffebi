// Carico merci: sparo noto, sparo sconosciuto → abbinamento al volo dalla ricerca, codici in sospeso fuori dall'inventario,
// «Questo carico» salvato (anche dopo ricarica), chiusura e storico, import EAN da file, conteggio inventario, telefono.
const puppeteer=require('./cdp.js'); const {APP,AUTH,FS}=require('./mock-firebase.js');
const w=ms=>new Promise(r=>setTimeout(r,ms)); let fails=0; const ok=(n,c,x)=>{ if(!c) fails++; console.log(c?'PASS':'FAIL',n,c?'':(x||'')); };
const D={
 'listino/prodotti-1':{id:'prodotti-1',fonte:'prodotti',parte:1,items:[{c:'D111',d:'FOTOCELLULA BFT',p:50,m:'BFT'},{c:'P111633',d:'MOTORE DEIMOS ULTRA',p:400,m:'BFT'},{c:'9017',d:'SONESSE BFT FINTO',p:10,m:'BFT'},{c:'1240366',d:'SONESSE 40 RTS',p:300,m:'Somfy'}]},
 'listino/info-prodotti':{id:'info-prodotti',fonte:'prodotti',info:true,n:4,importato:'2026-12-01T10:00:00.000Z',versione:'luglio 2026'},
 'catalogo/prodotti-1':{id:'prodotti-1',fonte:'prodotti',parte:1,items:[{c:'D111',d:'FOTOCELLULA BFT',m:'BFT'},{c:'P111633',d:'MOTORE DEIMOS ULTRA',m:'BFT'},{c:'1240366',d:'SONESSE 40 RTS',m:'Somfy'}]},
 'catalogo/info-prodotti':{id:'info-prodotti',fonte:'prodotti',info:true,n:3,parti:1,quando:'2026-12-02T10:00:00.000Z'},
 'articoli/a1':{id:'a1',codice:'D111',codici:['8027908000017'],descrizione:'FOTOCELLULA BFT',marca:'BFT',giacenza:10},
 'articoli/a9':{id:'a9',codice:'',codici:['111222333444'],descrizione:'',marca:'',giacenza:3,daAbbinare:true},
 'lavoratori/w1':{id:'w1',nome:'Mario Rossi',attivo:true,colore:0},
 'clienti/c1':{id:'c1',tipo:'privato',nome:'Anna',cognome:'Ricci'},
 'interventi/j1':{id:'j1',clienteId:'c1',data:new Date(Date.now()-new Date().getTimezoneOffset()*6e4).toISOString().slice(0,10),cliente:'Anna Ricci',via:'Via Roma 1',durata:60,tipo:'Riparazione',workerId:'w1',stato:'in_corso'}};
async function open(b,utente,mobile,docs){const p=await (await b.createBrowserContext()).newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); p.on('dialog',d=>d.accept());
 await p.setViewport(mobile?{width:390,height:844,isMobile:true}:{width:1366,height:900});
 await p.evaluateOnNewDocument((D,u)=>{window.__mock={docs:D,user:{uid:'u1',email:'ufficio@esempio.it'}}; window.__mock.docs['utenti/u1']=u;},docs||D,utente);
 await p.setBypassServiceWorker(true); await p.setRequestInterception(true);
 p.on('request',r=>{const u=r.url();const m=/firebase-(app|auth|firestore)\.js/.exec(u); if(m) r.respond({status:200,contentType:'application/javascript',headers:{'access-control-allow-origin':'*'},body:{app:APP,auth:AUTH,firestore:FS}[m[1]]}); else if(/localhost/.test(u)) r.continue(); else r.abort();});
 await p.goto(process.argv[2]||'http://localhost:8080/index.html'); await w(3000); p.errs=errs; return p;}
const click=(p,sel)=>p.evaluate(s=>{const e=document.querySelector(s); if(!e) return false; e.click(); return true;},sel);
const goView=(p,v)=>p.evaluate(v=>{const e=document.createElement('button'); e.dataset.act='go'; e.dataset.view=v; document.body.appendChild(e); e.click(); e.remove();},v);
const spara=(p,code,q,form)=>p.evaluate((c,q,f)=>{const i=document.querySelector(f==='inv'?'#invIn':'#scanIn'), n=document.querySelector(f==='inv'?'#invQta':'#scanQta'); i.value=c; if(q) n.value=q; document.querySelector(f==='inv'?'#invForm':'#scanForm').requestSubmit();},code,q||1,form||'');
const cerca=(p,v)=>p.evaluate(v=>{const e=document.querySelector('#flyQ'); if(!e) return false; e.focus(); e.value=v; e.dispatchEvent(new Event('input',{bubbles:true})); return true;},v);
const invio=p=>p.evaluate(()=>{const e=document.querySelector('#flyQ'); e.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));});
const has=(p,s)=>p.evaluate(s=>!!document.querySelector(s),s);
const docs=p=>p.evaluate(()=>__mock.docs);
const artBy=(d,cod)=>Object.values(d).find(x=>x&&x.codice===cod&&x.id&&x.id.startsWith('a')&&('giacenza' in x));
const sospBy=(d,code)=>Object.keys(d).filter(k=>k.startsWith('articoli/')).map(k=>d[k]).find(x=>x.daAbbinare&&(x.codici||[]).includes(code));
const txt=(p,s)=>p.evaluate(s=>((document.querySelector(s)||{}).textContent||''),s);
(async()=>{const b=await puppeteer.launch();
 let p=await open(b,{email:'ufficio@esempio.it',ruolo:'titolare'});
 await goView(p,'magazzino'); await w(1200);
 ok('pagina Carico merci: «Questo carico» al posto di «Ultimi spari», niente «Merce senza codice a barre»', !!await has(p,'#carPanel') && !/Ultimi spari|Merce senza codice/.test(await txt(p,'#app')));
 // 1) sparo noto
 await spara(p,'8027908000017',2); await w(500);
 let d=await docs(p);
 ok('sparo noto: +2 fotocellula (10 → 12), nessun riquadro giallo', d['articoli/a1'].giacenza===12 && !await has(p,'#flyQ'), d['articoli/a1'].giacenza);
 ok('il carico aperto è salvato in carichi/aperto', (d['carichi/aperto']||{}).righe && d['carichi/aperto'].righe.length===1);
 // 2) sparo sconosciuto → riquadro → ricerca → Invio
 await spara(p,'3660849000011',2); await w(500);
 d=await docs(p); let s=sospBy(d,'3660849000011');
 ok('sconosciuto: riquadro giallo con la ricerca e il cursore dentro', await p.evaluate(()=>document.activeElement&&document.activeElement.id==='flyQ') && /non riconosciuto/.test(await txt(p,'#flyBox')));
 ok('sconosciuto: pezzi in sospeso, giacenza 0', s && s.giacenza===0 && s.sospesoQta===2, JSON.stringify(s));
 ok('prefisso 3660849 → «Somfy» nel riquadro', /Somfy/.test(await txt(p,'#flyBox')));
 await cerca(p,'sonesse'); await w(200);
 let res=await p.evaluate(()=>[...document.querySelectorAll('#flyRes .flyrow strong')].map(e=>e.textContent));
 ok('ricerca «sonesse»: prima l’articolo Somfy, poi quello BFT', res[0]==='SONESSE 40 RTS' && res.includes('SONESSE BFT FINTO'), JSON.stringify(res));
 await invio(p); await w(600);
 d=await docs(p); let so=artBy(d,'1240366');
 ok('scelto con Invio: articolo Sonesse con 2 pz e l’EAN abbinato', so && so.giacenza===2 && (so.codici||[]).includes('3660849000011') && !so.daAbbinare, JSON.stringify(so));
 ok('movimento di carico da 2 sull’articolo', Object.values(d).some(m=>m.tipo==='carico'&&m.articoloId===so.id&&m.qta===2));
 ok('riquadro chiuso e cursore di nuovo sul campo di sparo', !await has(p,'#flyQ') && await p.evaluate(()=>document.activeElement&&document.activeElement.id==='scanIn'));
 ok('fascia verde con il nome e la giacenza', /\+2 SONESSE 40 RTS · ora 2/.test(await txt(p,'#scanFlash')), await txt(p,'#scanFlash'));
 await spara(p,'3660849000011',1); await w(500);
 d=await docs(p); ok('la volta dopo lo stesso EAN è riconosciuto da solo (2 → 3)', artBy(d,'1240366').giacenza===3 && !await has(p,'#flyQ'));
 // 3) «Lo abbino dopo»
 await spara(p,'3660849000028',4); await w(400);
 ok('«Lo abbino dopo» presente', await click(p,'[data-act="fly-later"]')); await w(400);
 d=await docs(p); s=sospBy(d,'3660849000028');
 ok('in sospeso: giacenza 0, 4 pezzi in sospeso', s && s.giacenza===0 && s.sospesoQta===4, JSON.stringify(s));
 ok('«Questo carico»: riga gialla con «Abbina» e totali con «in sospeso»', !!await has(p,'.carrow.sosp [data-act="car-abb"]') && /in sospeso/.test(await txt(p,'#carList')));
 // 4) un altro sparo con il riquadro aperto: il precedente resta in sospeso
 await spara(p,'8027908000055',1); await w(400);
 await p.evaluate(()=>{const e=document.querySelector('#flyQ'); e.value='8027908000017'; e.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));}); await w(500);
 d=await docs(p);
 ok('sparo dentro il riquadro aperto: il nuovo codice è caricato, il precedente resta in sospeso', d['articoli/a1'].giacenza===13 && sospBy(d,'8027908000055') && sospBy(d,'8027908000055').sospesoQta===1);
 // 5) Inventario: niente righe col numero, solo l'avviso
 await click(p,'[data-act="mag-tab"][data-tab="inventario"]'); await w(600);
 let inv=await txt(p,'#artList'), note=await txt(p,'#abbNote');
 ok('Inventario: i codici in sospeso non sono tra le giacenze', !/Codice da abbinare|3660849000028|111222333444/.test(inv), inv);
 ok('Inventario: avviso «3 codici da abbinare»', /3 codici da abbinare/.test(note), note);
 ok('contatore del tab Inventario senza i codici in sospeso (2 articoli)', (await txt(p,'#magCntA')).trim()==='2', await txt(p,'#magCntA'));
 // 6) pulizia dei vecchi
 ok('avviso per i codici vecchi con pezzi in giacenza', /codice vecchio/.test(note));
 await click(p,'[data-act="abb-vecchi"]'); await w(100); await click(p,'[data-act="abb-vecchi"]'); await w(500);
 d=await docs(p); ok('vecchio codice: giacenza 3 → pezzi in sospeso 3', d['articoli/a9'].giacenza===0 && d['articoli/a9'].sospesoQta===3, JSON.stringify(d['articoli/a9']));
 // 7) «Abbina ora» uno dopo l'altro
 await click(p,'[data-act="abb-coda"]'); await w(400);
 let first=await txt(p,'#flyBox h3');
 await cerca(p,'deimos'); await w(200); await invio(p); await w(600);
 d=await docs(p); let de=artBy(d,'P111633');
 ok('«Abbina ora»: il primo codice abbinato a Deimos, i pezzi in sospeso entrano in giacenza', de && de.giacenza>0, first+' '+JSON.stringify(de));
 ok('«Abbina ora»: si passa subito al codice successivo', !!await has(p,'#flyQ'));
 await click(p,'[data-act="fly-later"]'); await w(300); await click(p,'[data-act="fly-later"]'); await w(300);
 ok('dopo l’ultimo il riquadro si chiude', !await has(p,'#flyQ'));
 // 8) conteggio inventario: codice sconosciuto → stessa ricerca
 await click(p,'[data-act="inv-start"]'); await w(500);
 await spara(p,'9990001112223',5,'inv'); await w(400);
 d=await docs(p);
 ok('inventario: codice sconosciuto non crea articoli col numero, apre la ricerca', !sospBy(d,'9990001112223') && !!await has(p,'#flyQ'));
 await cerca(p,'fotocellula'); await w(200); await invio(p); await w(500);
 let cnt=await p.evaluate(()=>(JSON.parse(localStorage.getItem('effebi-inventario-v1')||'{}').counts||{})['a1']);
 ok('inventario: il conteggio va all’articolo scelto e l’EAN resta abbinato', cnt===5 && (await docs(p))['articoli/a1'].codici.includes('9990001112223'), cnt);
 await click(p,'[data-act="inv-cancel"]'); await w(100); await click(p,'[data-act="inv-cancel"]'); await w(300);
 // 9) ricarica: il carico aperto c'è ancora
 const righe=(await docs(p))['carichi/aperto'].righe.length; const snap=await docs(p);
 p=await open(b,{email:'ufficio@esempio.it',ruolo:'titolare'},false,snap);
 await goView(p,'magazzino'); await w(1200);
 ok('dopo la ricarica «Questo carico» è ancora lì', /SONESSE 40 RTS/.test(await txt(p,'#carList')) && /FOTOCELLULA/.test(await txt(p,'#carList')), await txt(p,'#carList'));
 // 10) bolla e chiusura
 await p.evaluate(()=>{const e=document.querySelector('#carBolla'); e.value='BFT DDT 4512'; e.dispatchEvent(new Event('change',{bubbles:true}));}); await w(300);
 await click(p,'[data-act="car-close"]'); await w(100); await click(p,'[data-act="car-close"]'); await w(600);
 d=await docs(p); let ch=Object.keys(d).filter(k=>/^carichi\/c/.test(k)).map(k=>d[k]);
 ok('«Chiudi carico»: archiviato con bolla, righe e chi; quello aperto è vuoto', ch.length===1 && ch[0].bolla==='BFT DDT 4512' && ch[0].righe.length===righe && ch[0].chiusoDa && d['carichi/aperto'].righe.length===0, JSON.stringify(ch[0]&&ch[0].tot));
 await click(p,'[data-act="car-prev"]'); await w(500);
 ok('«Carichi precedenti» mostra il carico chiuso', /BFT DDT 4512/.test(await txt(p,'#carPrev')));
 // 11) carico a mano: nome scritto nel campo
 await spara(p,'deimos',2); await w(400);
 ok('nome scritto nel campo → ricerca già pronta', /MOTORE DEIMOS/.test(await txt(p,'#flyRes')));
 let g0=artBy(await docs(p),'P111633').giacenza; await invio(p); await w(500);
 ok('carico a mano: +2 Deimos', artBy(await docs(p),'P111633').giacenza===g0+2);
 // 12) import EAN
 await click(p,'[data-act="mag-tab"][data-tab="inventario"]'); await w(500);
 ok('Inventario: niente più riquadro dei listini in fondo', !await has(p,'#lstPanel') && !await has(p,'#app #eanFile'));
 await click(p,'[data-act="lst-open"]'); await w(500);
 ok('tasto blu «Listini Somfy / BFT» apre la finestra con gli import', await has(p,'#lstOv #catInfo') && await has(p,'#lstOv #eanFile') && await has(p,'#lstOv [data-act="lst-del"]'));
 await p.evaluate(()=>{const i=document.querySelector('#eanFile'), dt=new DataTransfer(); dt.items.add(new File(['Codice articolo;EAN\nP111633;8027908999990\n1240366;3660849777777\n'],'ean-bft.csv')); i.files=dt.files; i.dispatchEvent(new Event('change',{bubbles:true}));}); await w(700);
 ok('anteprima import EAN', /2 codici/.test(await txt(p,'#catInfo')));
 await click(p,'[data-act="ean-ok"]'); await w(800);
 d=await docs(p); ok('EAN salvati per l’ufficio (listino) e per i lavoratori (catalogo, senza prezzi)', (d['listino/ean-1']||{}).coppie && d['catalogo/ean-1'] && d['catalogo/info-ean'] && !JSON.stringify(d['catalogo/ean-1']).includes('"p"'));
 await click(p,'[data-act="lst-close"]'); await w(300);
 ok('✕ chiude la finestra dei listini', !await has(p,'#lstOv'));
 await click(p,'[data-act="mag-tab"][data-tab="carico"]'); await w(500);
 g0=artBy(await docs(p),'P111633').giacenza; await spara(p,'8027908999990',1); await w(500);
 ok('dopo l’import l’EAN è riconosciuto al primo sparo', artBy(await docs(p),'P111633').giacenza===g0+1 && !await has(p,'#flyQ'));
 ok('nessun errore JavaScript (ufficio)', !p.errs.length, p.errs.join(' | '));
 // 13) lavoratore: la fotocamera riconosce l'EAN importato, il magazzino resta invisibile
 const snap2=await docs(p);
 let pw=await open(b,{email:'w@esempio.it',ruolo:'lavoratore',workerId:'w1'},true,snap2);
 await click(pw,'[data-act="w-open"][data-id="j1"]'); await w(400); await click(pw,'[data-act="w-fatto"][data-id="j1"]'); await w(400); await click(pw,'[data-act="cp-yes"]'); await w(800);
 await pw.evaluate(()=>{const e=document.getElementById('cpQ'); e.focus(); e.value='3660849777777'; e.dispatchEvent(new Event('input',{bubbles:true}));}); await w(300);
 const v=await txt(pw,'#cpRes'); await pw.evaluate(()=>cpEnd());
 ok('lavoratore: l’EAN importato trova l’articolo nel catalogo (senza prezzi)', /SONESSE 40 RTS/.test(v) && !/€/.test(v), v);
 await goView(pw,'magazzino'); await w(400);
 ok('lavoratore: niente magazzino', !await has(pw,'#scanIn'));
 // 14) telefono
 let pm=await open(b,{email:'ufficio@esempio.it',ruolo:'titolare'},true,snap2);
 await goView(pm,'magazzino'); await w(1000);
 const lay=await pm.evaluate(()=>{const r=s=>document.querySelector(s).getBoundingClientRect(); return {iw:r('#scanIn').width, q:r('#scanQta').top, bt:r('#scanForm button[type=submit]').top, br:r('#scanForm button[type=submit]').right, vw:innerWidth};});
 ok('telefono: campo di sparo largo, Pezzi e Aggiungi sulla stessa riga', lay.iw>=300 && Math.abs(lay.q-lay.bt)<30 && lay.br<=lay.vw, JSON.stringify(lay));
 await spara(pm,'1234567890128',1); await w(500);
 const fl=await pm.evaluate(()=>{const r=[...document.querySelectorAll('#flyBox .flyact .btn')].map(e=>e.getBoundingClientRect()); return {h:Math.min(...r.map(x=>x.height)), right:Math.max(...r.map(x=>x.right)), vw:innerWidth};});
 ok('telefono: tasti del riquadro grandi e dentro lo schermo', fl.h>=44 && fl.right<=fl.vw, JSON.stringify(fl));
 // 15) «Elimina importati» (solo titolare): EAN via, listino e articoli intatti
 await click(pm,'[data-act="lst-open"]'); await w(500); await click(pm,'[data-act="lst-del"]'); await w(300);
 ok('Elimina: EAN già spuntati, tasto spento finché non si scrive ELIMINA', await pm.evaluate(()=>document.querySelector('[data-lstdel="ean"]').checked && document.querySelector('#lstDelOk').disabled));
 await pm.evaluate(()=>{const e=document.querySelector('#lstDelTxt'); e.value='elimina'; e.dispatchEvent(new Event('input',{bubbles:true}));}); await w(200);
 ok('Elimina: scritto ELIMINA il tasto si accende', await pm.evaluate(()=>!document.querySelector('#lstDelOk').disabled));
 await click(pm,'[data-act="lst-del-ok"]'); await w(1000);
 d=await docs(pm);
 ok('Elimina: codici EAN cancellati da listino e catalogo', !d['listino/ean-1'] && !d['listino/info-ean'] && !d['catalogo/ean-1'] && !d['catalogo/info-ean'], Object.keys(d).filter(k=>/ean/.test(k)).join(','));
 ok('Elimina: listino prodotti, catalogo e articoli intatti', d['listino/prodotti-1'] && d['listino/info-prodotti'] && d['catalogo/prodotti-1'] && artBy(d,'D111') && artBy(d,'D111').giacenza===snap2['articoli/a1'].giacenza);
 ok('nessun errore JavaScript (telefono)', !pm.errs.length, pm.errs.join(' | '));
 let pu=await open(b,{email:'u2@esempio.it',ruolo:'ufficio'},false,snap2);
 await goView(pu,'magazzino'); await w(1000); await click(pu,'[data-act="lst-open"]'); await w(500);
 ok('ufficio: vede la finestra dei listini ma senza import né Elimina', await has(pu,'#lstOv #catInfo') && !await has(pu,'#lstOv #eanFile') && !await has(pu,'#lstOv [data-act="lst-del"]'));
 await b.close(); console.log(fails?'FALLITI: '+fails:'TUTTI PASS'); process.exit(fails?1:0);
})().catch(e=>{console.log('FAIL errore',e&&e.stack||e); process.exit(1);});
