// Chiusura dell'intervento del lavoratore a passi (v52): materiale DOPO «Fatto», una domanda per schermata,
// tutto in memoria e UNA sola scrittura alla conferma. Telefono 360×740 (+ 412×915 con tema scuro).
// Uso: node tools/test/chiusura-passi.js http://localhost:8080/index.html   (schermate in _test_screens/chiusura-passi/)
const puppeteer=require('./cdp.js'); const {APP,AUTH,FS}=require('./mock-firebase.js');
const path=require('path');
const w=ms=>new Promise(r=>setTimeout(r,ms)); let fails=0; const ok=(n,c,x)=>{ if(!c) fails++; console.log(c?'PASS':'FAIL',n,c?'':(x||'')); };
const pad=n=>String(n).padStart(2,'0'); const day=k=>{const d=new Date(Date.now()-k*864e5);return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());};
const OUT=process.env.OUT||path.join(__dirname,'..','..','_test_screens','chiusura-passi');
const unOra=new Date(Date.now()-62*60000).toISOString();
const D={'lavoratori/w1':{id:'w1',nome:'Mario Rossi',attivo:true,colore:0},'impostazioni/azienda':{id:'azienda',ragione:'Effebi',costoOra:30},
 'catalogo/prodotti-1':{id:'prodotti-1',fonte:'prodotti',parte:1,items:[{c:'D111',d:'FOTOCELLULA BFT THEA A 15 CON STAFFA E CAVO DI COLLEGAMENTO LUNGO',m:'BFT'},{c:'M500',d:'MOTORE ARES',m:'BFT'}]},
 'catalogo/ricambi-1':{id:'ricambi-1',fonte:'ricambi',parte:1,items:[{c:'R222',d:'SP SCHEDA LINX',m:'BFT'}]},
 'catalogo/info-prodotti':{id:'info-prodotti',fonte:'prodotti',info:true,n:2,parti:1,quando:'2026-12-02T10:00:00.000Z'},
 'catalogo/info-ricambi':{id:'info-ricambi',fonte:'ricambi',info:true,n:1,parti:1,quando:'2026-12-02T10:00:00.000Z'},
 'interventi/j1':{id:'j1',data:day(0),fascia:'mattina',cliente:'Anna Ricci',via:'Via Roma 1, Giulianova',durata:60,tipo:'Riparazione',automazione:'CANCELLO SCORREVOLE',workerId:'w1',stato:'in_corso',inizioIl:unOra},
 'interventi/j3':{id:'j3',data:day(0),fascia:'pomeriggio',cliente:'Bruno Verdi',via:'Via Po 2',durata:60,tipo:'Riparazione',workerId:'w1',stato:'in_corso'},
 'interventi/j4':{id:'j4',data:day(0),fascia:'pomeriggio',cliente:'Carla Bianchi',via:'Via Po 3',durata:60,tipo:'Manutenzione',workerId:'w1',stato:'da_fare'}};
async function open(b,vp,dark){const p=await (await b.createBrowserContext()).newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); p.on('dialog',d=>d.accept());
 await p.setViewport(Object.assign({isMobile:true},vp));
 await p.evaluateOnNewDocument((D,dark)=>{window.__mock={docs:D,user:{uid:'u1',email:'x@esempio.it'}}; window.__mock.docs['utenti/u1']={email:'x@esempio.it',ruolo:'lavoratore',workerId:'w1'}; localStorage.setItem('gestionale-tema',dark?'dark':'light');},D,!!dark);
 await p.setBypassServiceWorker(true); await p.setRequestInterception(true);
 p.on('request',r=>{const u=r.url();const m=/firebase-(app|auth|firestore)\.js/.exec(u); if(m) r.respond({status:200,contentType:'application/javascript',headers:{'access-control-allow-origin':'*'},body:{app:APP,auth:AUTH,firestore:FS}[m[1]]}); else if(/localhost/.test(u)) r.continue(); else r.abort();});
 await p.goto(process.argv[2]||'http://localhost:8080/index.html'); await w(3000); p.errs=errs; return p;}
const click=(p,sel)=>p.evaluate(s=>{const e=document.querySelector(s); if(!e) return false; e.click(); return true;},sel);
const type=(p,sel,v)=>p.evaluate((s,v)=>{const e=document.querySelector(s); if(!e) return false; e.focus(); e.value=v; e.dispatchEvent(new Event('input',{bubbles:true})); return true;},sel,v);
const step=p=>p.evaluate(()=>{const s=document.querySelector('#cpOverlay:not([hidden]) .cp-step'); return s?Number(s.dataset.step):0;});
const txt=(p,s)=>p.evaluate(s=>((document.querySelector(s)||{}).textContent||''),s);
const wlog=(p,k)=>p.evaluate(k=>(__mock.wlog||[]).filter(x=>x===k).length,k);
const shot=(p,n)=>p.screenshot({path:path.join(OUT,n+'.png')});
// pulsante principale visibile in fondo allo schermo, niente scorrimento orizzontale
const layout=p=>p.evaluate(()=>{const b=document.querySelector('.cp-foot .cp-next'); const r=b?b.getBoundingClientRect():null;
  return {foot:!!r && r.bottom<=innerHeight+0.5 && r.top>=innerHeight-200 && r.height>=60, sw:document.documentElement.scrollWidth, vw:innerWidth, body:(()=>{const x=document.querySelector('.cp-body'); return x?x.scrollWidth<=x.clientWidth+1:false;})()};});
const chkLay=async(p,n)=>{const l=await layout(p); ok(n+': «Avanti» visibile in fondo, nessuno scorrimento orizzontale', l.foot && l.sw<=l.vw && l.body, JSON.stringify(l));};
const firma=p=>p.evaluate(()=>{const c=document.getElementById('sigPad'), r=c.getBoundingClientRect(); const ev=(t,x,y)=>c.dispatchEvent(new PointerEvent(t,{bubbles:true,pointerId:1,clientX:r.left+x,clientY:r.top+y}));
  ev('pointerdown',20,60); for(let i=1;i<20;i++) ev('pointermove',20+i*12,60+Math.sin(i)*25); ev('pointerup',260,60);});
(async()=>{const b=await puppeteer.launch();
 // ================= 1) «Fatto» completo, 360×740 =================
 let p=await open(b,{width:360,height:740});
 await click(p,'[data-act="w-open"][data-id="j1"]'); await w(400);
 ok('scheda aperta: niente «Materiale usato» prima di «Fatto»', await p.evaluate(()=>!/Materiale usato/.test(document.getElementById('wOverlay').textContent) && !document.querySelector('[data-act="wm-open"]')));
 ok('scheda: restano Fatto / Da completare / Non fatto', await p.evaluate(()=>!!document.querySelector('[data-act="w-fatto"]')&&!!document.querySelector('[data-act="w-dc"]')&&!!document.querySelector('[data-act="w-nf-open"]')));
 await shot(p,'0-scheda-intervento');
 await click(p,'[data-act="w-fatto"][data-id="j1"]'); await w(500);
 ok('«Fatto» → passo 1 «Hai usato materiale?»', await step(p)===1 && /Passo 1 di 4/.test(await txt(p,'#cpOverlay')) && /Hai usato materiale/.test(await txt(p,'#cpOverlay')));
 ok('passo 1: nessuna risposta scelta all’inizio', await p.evaluate(()=>[...document.querySelectorAll('.cp-yn [aria-pressed]')].every(x=>x.getAttribute('aria-pressed')==='false')));
 ok('pulsanti SÌ/NO grandi (≥ 90 px), «Avanti» ≥ 64 px', await p.evaluate(()=>document.querySelector('[data-act="cp-yes"]').getBoundingClientRect().height>=88 && document.querySelector('.cp-next').getBoundingClientRect().height>=62));
 await chkLay(p,'passo 1');
 await shot(p,'1-passo1-domanda');
 await click(p,'[data-act="cp-next"]'); await w(300);
 ok('«Avanti» senza risposta: resta al passo 1 con «Rispondi SÌ o NO»', await step(p)===1 && /Rispondi SÌ o NO/.test(await txt(p,'#toast')));
 await click(p,'[data-act="cp-yes"]'); await w(600);
 ok('SÌ → compare la ricerca del materiale', await p.evaluate(()=>!!document.getElementById('cpQ')));
 await type(p,'#cpQ','fotoc'); await w(250);
 ok('ricerca: suggerimenti mentre scrive', /FOTOCELLULA BFT/.test(await txt(p,'#cpRes')));
 ok('cursore resta nella ricerca', await p.evaluate(()=>document.activeElement && document.activeElement.id==='cpQ'));
 await click(p,'[data-act="cp-pick"]'); await w(300);
 ok('toast «Aggiunto: …»', /Aggiunto: FOTOCELLULA/.test(await txt(p,'#toast')));
 await type(p,'#cpQ','R222'); await w(200); await click(p,'[data-act="cp-pick"]'); await w(300);
 await click(p,'[data-act="cp-q"][data-d="1"]'); await w(200);
 ok('materiale in memoria: 2 righe, fotocellula × 2', await p.evaluate(()=>cp.righe.length===2 && cp.righe[0].q===2 && cp.righe[1].c==='R222'));
 ok('nessuna scrittura su Firebase durante + / −', await wlog(p,'interventi/j1')===0);
 await p.evaluate(()=>render()); await w(200);
 ok('ridisegno dell’app: il materiale scelto resta', await p.evaluate(()=>document.querySelectorAll('#cpOverlay .cp-mat').length===2 && cp.step===1));
 await p.evaluate(()=>{const e=document.getElementById('cpQ'); e.focus(); e.value='bft'; e.dispatchEvent(new Event('input',{bubbles:true})); render();}); await w(200);
 ok('ridisegno durante la ricerca: cursore e testo restano', await p.evaluate(()=>document.activeElement && document.activeElement.id==='cpQ' && document.activeElement.value==='bft'));
 ok('nomi lunghi: vanno a capo, nessuno scorrimento orizzontale', (await layout(p)).sw<=360);
 ok('pulsanti − / + non schiacciati (≥ 56 px)', await p.evaluate(()=>[...document.querySelectorAll('.cp-qty [data-act="cp-q"]')].every(x=>x.getBoundingClientRect().width>=55)));
 await type(p,'#cpQ',''); await w(100); await p.evaluate(()=>document.activeElement.blur());
 ok('il lavoratore non vede prezzi', await p.evaluate(()=>!/€|prezz/i.test(document.getElementById('cpOverlay').innerText)));
 await chkLay(p,'passo 1 con materiale');
 await p.evaluate(()=>{const b=document.getElementById('cpBody'); b.scrollTop=b.scrollHeight;}); await shot(p,'1-passo1-materiale');
 await click(p,'[data-act="cp-next"]'); await w(400);
 ok('Avanti → passo 2 (ore e persone)', await step(p)===2 && /Quanto è durato/.test(await txt(p,'#cpOverlay')));
 ok('ore proposte da «In corso» (1 h)', await p.evaluate(()=>!!document.querySelector('[data-act="cp-ore"][data-v="1"][aria-pressed="true"]')) && /In corso/.test(await txt(p,'#cpOverlay')));
 await click(p,'[data-act="cp-next"]'); await w(300);
 ok('persone obbligatorie: resta al passo 2', await step(p)===2 && /quante persone/i.test(await txt(p,'#toast')));
 await click(p,'[data-act="cp-pers"][data-v="2"]'); await w(200);
 await chkLay(p,'passo 2');
 await shot(p,'2-passo2-ore-persone');
 await click(p,'[data-act="cp-next"]'); await w(400);
 ok('Avanti → passo 3 (nota e firma)', await step(p)===3);
 await click(p,'[data-act="cp-back"]'); await w(300);
 ok('Indietro → passo 2 con ore e persone ancora scelte', await step(p)===2 && await p.evaluate(()=>!!document.querySelector('[data-act="cp-ore"][data-v="1"][aria-pressed="true"]')&&!!document.querySelector('[data-act="cp-pers"][data-v="2"][aria-pressed="true"]')));
 await click(p,'[data-act="cp-back"]'); await w(300);
 ok('Indietro → passo 1 con il materiale ancora lì', await step(p)===1 && await p.evaluate(()=>document.querySelectorAll('#cpOverlay .cp-mat').length===2));
 await click(p,'[data-act="cp-next"]'); await w(300); await click(p,'[data-act="cp-next"]'); await w(300);
 await click(p,'[data-act="cp-phr"]'); await w(100);
 await p.evaluate(()=>{const t=document.getElementById('cpNote'); t.value=t.value+'. Sostituita la fotocellula, provato'; t.dispatchEvent(new Event('input',{bubbles:true}));});
 await firma(p); await w(100);
 await type(p,'#cpSigNome','Anna Ricci'); await p.evaluate(()=>document.activeElement.blur());
 ok('firma: tela larga quanto lo schermo e senza scorrimento (touch-action: none)', await p.evaluate(()=>{const c=document.getElementById('sigPad'); return getComputedStyle(c).touchAction==='none' && c.getBoundingClientRect().width>=320;}));
 ok('campi con carattere ≥ 16 px (niente zoom di Android)', await p.evaluate(()=>['cpNote','cpSigNome','cpSigRuolo'].every(i=>parseFloat(getComputedStyle(document.getElementById(i)).fontSize)>=16)));
 ok('avviso «Nessuna foto del lavoro»', await p.evaluate(()=>{const n=document.getElementById('cpFotoN'); return n && !n.hidden;}));
 await p.evaluate(()=>document.getElementById('cpBody').scrollTop=0);
 await chkLay(p,'passo 3');
 await shot(p,'3-passo3-nota');
 await p.evaluate(()=>document.getElementById('sigPad').scrollIntoView({block:'center'})); await w(150); await shot(p,'3-passo3-firma');
 // tasto Indietro di Android
 await click(p,'[data-act="cp-next"]'); await w(300);
 ok('Avanti → passo 4 «Controlla e conferma»', await step(p)===4 && /Controlla e conferma/.test(await txt(p,'#cpOverlay')));
 await p.evaluate(()=>history.back()); await w(500);
 ok('tasto Indietro di Android: torna al passo 3 (non esce)', await step(p)===3 && await p.evaluate(()=>!!wOpenId));
 ok('dopo Indietro la firma e la nota restano', await p.evaluate(()=>!!cp.sig && /Sostituita/.test(document.getElementById('cpNote').value)));
 await click(p,'[data-act="cp-next"]'); await w(300);
 const sum=await txt(p,'#cpOverlay');
 ok('riepilogo: materiale con quantità', /FOTOCELLULA BFT.*× 2/.test(sum) && /SP SCHEDA LINX × 1/.test(sum), sum);
 ok('riepilogo: durata e persone', /1 h · 2 persone/.test(sum), sum);
 ok('riepilogo: nota e firma', /Sostituita la fotocellula/.test(sum) && /Sì – Anna Ricci/.test(sum), sum);
 ok('pulsante verde «Chiudi intervento» e frase «non potrai più cambiarlo»', await p.evaluate(()=>!!document.querySelector('.cp-next.ok[data-act="cp-ok"]')) && /non potrai più cambiarlo/.test(sum));
 await chkLay(p,'passo 4');
 await shot(p,'4-passo4-riepilogo');
 await click(p,'[data-act="cp-goto"][data-s="2"]'); await w(300);
 ok('toccare un riquadro riporta a quel passo', await step(p)===2);
 await click(p,'[data-act="cp-next"]'); await w(300); await click(p,'[data-act="cp-next"]'); await w(300);
 ok('nessuna scrittura prima della conferma', await wlog(p,'interventi/j1')===0 && await wlog(p,'firme/j1')===0);
 await click(p,'[data-act="cp-ok"]'); await w(300);
 ok('schermata verde «Intervento chiuso»', /Intervento chiuso/.test(await txt(p,'#cpOverlay .cp-fine')));
 await shot(p,'5-intervento-chiuso');
 await w(1700);
 const j1=await p.evaluate(()=>__mock.docs['interventi/j1']);
 ok('un’unica scrittura dell’intervento alla conferma', await wlog(p,'interventi/j1')===1, await wlog(p,'interventi/j1'));
 ok('scritti stato «fatto», matUsato, causale, nota e agg', j1.stato==='fatto' && j1.causale==='ORE=1;PERS=2' && (j1.matUsato||[]).length===2 && j1.matUsato[0].q===2 && /Sostituita/.test(j1.noteLavoratore||'') && !!j1.agg && j1.esitoDa==='lavoratore', JSON.stringify(j1));
 ok('nessun prezzo nelle righe salvate', !/"p"|prezzo/.test(JSON.stringify(j1.matUsato)));
 ok('firma salvata in «firme» con il nome', await p.evaluate(()=>{const f=__mock.docs['firme/j1']; return !!f && f.nome==='Anna Ricci' && /^data:image\/jpeg/.test(f.data);}) && j1.firmaNome==='Anna Ricci');
 ok('dopo ~1,5 s torna all’elenco', await p.evaluate(()=>{const o=document.getElementById('cpOverlay'); return (!o||o.hidden) && !wOpenId && !document.documentElement.classList.contains('cp-on');}));
 await click(p,'[data-act="w-open"][data-id="j1"]'); await w(400);
 ok('intervento chiuso: materiale in sola lettura nella scheda', await p.evaluate(()=>{const t=document.getElementById('wOverlay').textContent; return /Materiale usato/.test(t) && /FOTOCELLULA/.test(t) && !document.querySelector('[data-act="wm-q"],[data-act="wm-del"],[data-act="wm-open"]');}));
 await shot(p,'6-scheda-dopo-chiusura');
 await click(p,'[data-act="w-close"]'); await w(200);
 // ================= 2) ✕ a metà: niente salvato =================
 await click(p,'[data-act="w-open"][data-id="j4"]'); await w(300); await click(p,'[data-act="w-fatto"][data-id="j4"]'); await w(400);
 await click(p,'[data-act="cp-yes"]'); await w(300); await type(p,'#cpQ','motore'); await w(200); await click(p,'[data-act="cp-pick"]'); await w(300);
 await click(p,'[data-act="cp-x"]'); await w(300);
 ok('✕ con dati inseriti: chiede «Uscire?» (Esci / Resta)', /Uscire\?/.test(await txt(p,'.cp-ask')));
 await shot(p,'7-esci-conferma');
 await click(p,'[data-act="cp-ask-no"]'); await w(200);
 ok('«Resta»: la procedura continua con il materiale', await step(p)===1 && await p.evaluate(()=>cp.righe.length===1));
 await click(p,'[data-act="cp-x"]'); await w(200); await click(p,'[data-act="cp-ask-yes"]'); await w(400);
 ok('«Esci»: procedura chiusa, niente salvato', await p.evaluate(()=>{const o=document.getElementById('cpOverlay'); return (!o||o.hidden) && !__mock.docs['interventi/j4'].matUsato && __mock.docs['interventi/j4'].stato==='da_fare';}) && await wlog(p,'interventi/j4')===0);
 ok('dopo «Esci» la scheda dell’intervento resta aperta', await p.evaluate(()=>wOpenId==='j4'));
 // NO → subito al passo 2; SÌ senza materiale → «Continuare senza?»
 await click(p,'[data-act="w-fatto"][data-id="j4"]'); await w(400);
 await click(p,'[data-act="cp-no"]'); await w(400);
 ok('NO → passo 2 subito, senza «Avanti»', await step(p)===2);
 await click(p,'[data-act="cp-back"]'); await w(300); await click(p,'[data-act="cp-yes"]'); await w(300); await click(p,'[data-act="cp-next"]'); await w(300);
 ok('SÌ ma niente aggiunto: «Non hai aggiunto materiale. Continuare senza?»', /Continuare senza/.test(await txt(p,'.cp-ask')));
 await click(p,'[data-act="cp-ask-yes"]'); await w(300);
 ok('«Sì» → passo 2', await step(p)===2);
 await p.evaluate(()=>history.back()); await w(400); await p.evaluate(()=>history.back()); await w(400);
 ok('Indietro di Android al passo 1 con dati: chiede «Uscire?»', /Uscire\?/.test(await txt(p,'.cp-ask')));
 await click(p,'[data-act="cp-ask-yes"]'); await w(400);
 ok('uscito: niente salvato per j4', await wlog(p,'interventi/j4')===0);
 ok('nessun errore JavaScript', !p.errs.length, JSON.stringify(p.errs));
 // ================= 3) «Da completare»: nota obbligatoria =================
 await click(p,'[data-act="w-close"]'); await w(200);
 await click(p,'[data-act="w-open"][data-id="j3"]'); await w(300); await click(p,'[data-act="w-dc"][data-id="j3"]'); await w(400);
 ok('«Da completare» → stessa procedura (passo 1)', await step(p)===1 && /Da completare/.test(await txt(p,'.cp-tit')));
 await click(p,'[data-act="cp-no"]'); await w(300);
 await click(p,'[data-act="cp-ore"][data-v="2"]'); await click(p,'[data-act="cp-pers"][data-v="1"]'); await w(100); await click(p,'[data-act="cp-next"]'); await w(300);
 ok('passo 3: «Cosa manca? Perché bisogna tornare?» con frasi rapide', /Cosa manca/.test(await txt(p,'#cpOverlay')) && /Ordinare il ricambio/.test(await txt(p,'#cpOverlay')));
 await click(p,'[data-act="cp-next"]'); await w(300);
 ok('senza nota resta al passo 3', await step(p)===3 && /cosa manca/i.test(await txt(p,'#toast')));
 await click(p,'[data-act="cp-phr"][data-t="Manca il materiale"]'); await w(100);
 await click(p,'[data-act="cp-next"]'); await w(300);
 ok('pulsante giallo «Conferma: da completare»', await p.evaluate(()=>{const b=document.querySelector('.cp-next.dc[data-act="cp-ok"]'); return !!b && /Conferma: da completare/.test(b.textContent);}));
 await click(p,'[data-act="cp-ok"]'); await w(1900);
 const j3=await p.evaluate(()=>__mock.docs['interventi/j3']);
 ok('salvato «Da completare» con ore e nota in una scrittura', j3.stato==='da_completare' && j3.causale==='ORE=2;PERS=1' && /Manca il materiale/.test(j3.noteLavoratore||'') && await wlog(p,'interventi/j3')===1, JSON.stringify(j3));
 ok('nessun errore JavaScript (da completare)', !p.errs.length, JSON.stringify(p.errs));
 // ================= 4) telefono grande con tema scuro, e in orizzontale =================
 let q=await open(b,{width:412,height:915},true);
 await click(q,'[data-act="w-open"][data-id="j4"]'); await w(300); await click(q,'[data-act="w-fatto"][data-id="j4"]'); await w(400);
 await click(q,'[data-act="cp-yes"]'); await w(300); await type(q,'#cpQ','fotoc'); await w(200); await click(q,'[data-act="cp-pick"]'); await w(300); await q.evaluate(()=>document.activeElement.blur());
 await chkLay(q,'412×915 scuro, passo 1'); await shot(q,'scuro-412-passo1');
 await click(q,'[data-act="cp-next"]'); await w(300); await click(q,'[data-act="cp-ore"][data-v="1.5"]'); await click(q,'[data-act="cp-pers"][data-v="1"]'); await w(200);
 await chkLay(q,'412×915 scuro, passo 2'); await shot(q,'scuro-412-passo2');
 await click(q,'[data-act="cp-next"]'); await w(300); ok('412: passo 3 raggiunto', await step(q)===3); await firma(q); await chkLay(q,'412×915 scuro, passo 3'); await shot(q,'scuro-412-passo3');
 await click(q,'[data-act="cp-next"]'); await w(300); ok('412: passo 4 raggiunto', await step(q)===4); await chkLay(q,'412×915 scuro, passo 4'); await shot(q,'scuro-412-passo4');
 await q.setViewport({width:740,height:360,isMobile:true}); await w(400);
 await click(q,'[data-act="cp-goto"][data-s="3"]'); await w(300);
 ok('orizzontale 740×360: «Avanti» visibile e contenuto scorrevole', await q.evaluate(()=>{const b=document.querySelector('.cp-next').getBoundingClientRect(), c=document.querySelector('.cp-body'); return b.bottom<=innerHeight+0.5 && c.scrollHeight>c.clientHeight && document.documentElement.scrollWidth<=innerWidth;}));
 await shot(q,'orizzontale-passo3');
 ok('nessun errore JavaScript (412 scuro)', !q.errs.length, JSON.stringify(q.errs));
 console.log('Schermate in', OUT);
 await b.close(); process.exit(fails?1:0);})().catch(e=>{console.error(e);process.exit(1);});
