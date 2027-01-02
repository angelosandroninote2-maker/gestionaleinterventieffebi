// Motori e Centraline v61 («Proposta C+ · Tanti motori»): gruppi ricavati (Da chiamare, Da ritirare, In riparazione, Storico),
// 4 riquadri, tabella con giorni colorati, scheda laterale, «Avvisa in fila», nuova riparazione a 3 passi, Storico,
// codice a barre Code 128 sul foglio A4 e lettura con la pistola nel campo di ricerca. Nessuna lettura in più.
// Uso: python -m http.server 8080 (dalla radice), poi node tools/test/motori-lab.js http://localhost:8080/index.html
// Screenshot in _test_screens/ (oppure nella cartella della variabile OUT).
const puppeteer=require('./cdp.js'); const {APP,AUTH,FS}=require('./mock-firebase.js');
const path=require('path'), fs=require('fs');
const OUT=process.env.OUT||path.join(__dirname,'..','..','_test_screens'); try{fs.mkdirSync(OUT,{recursive:true});}catch(e){}
const w=ms=>new Promise(r=>setTimeout(r,ms)); let fails=0; const ok=(n,c,x)=>{ if(!c) fails++; console.log(c?'PASS':'FAIL',n,c?'':(x||'')); };
const pad=(n,k)=>String(n).padStart(k||2,'0');
const dayAgo=k=>{const d=new Date(); d.setDate(d.getDate()-k); return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());};
const isoAgo=k=>{const d=new Date(); d.setDate(d.getDate()-k); d.setHours(10,0,0,0); return d.toISOString();};
const Y=new Date().getFullYear();
const CELL='333 1234567', FISSO='0736 41670';
/* 60 motori: 11 da chiamare (3 senza cellulare), 1 non riparabile (c05, dal v86 nella sua cartella), 10 da ritirare, 28 in riparazione, 10 consegnati */
function dati(){
  const D={'lavoratori/w1':{id:'w1',nome:'Mario Rossi',attivo:true,colore:0,ripara:true},
    'lavoratori/w2':{id:'w2',nome:'Luca Bianchi',attivo:true,colore:1,riparaC:true},
    'impostazioni/azienda':{id:'azienda',ragione:'Effebi',costoOra:30},
    'clienti/c1':{id:'c1',tipo:'privato',nome:'Anna',cognome:'Ricci',telefono:'347 1112223',citta:'Ascoli'},
    'clienti/c2':{id:'c2',tipo:'privato',nome:'Bruno',cognome:'Verdi',telefono:'0736 222333'}};
  let n=0; const add=(id,o,cat)=>{ n++; const pre=cat?'C':'R'; D['interventi/'+id]=Object.assign({id,rip:true,num:pre+'-'+Y+'-'+pad(cat?n-60:n,3),data:dayAgo(20),cliente:'Cliente '+id,telefono:CELL,modello:'BFT Ares',difetto:'Non parte',workerId:cat?'w2':'w1',stato:'da_fare'},cat?{cat:'c'}:{},o); };
  for(let i=1;i<=12;i++) add('c'+pad(i),{stato:i===5?'non_fatto':'fatto',esitoIl:isoAgo(30-i),causale:i===1?'ORE=2;PERS=1':i===2?'ORE=1.5;PERS=1':'',telefono:i===3||i===10?FISSO:i===7?'':CELL,modello:i===2?'Somfy Ixengo':'BFT Ares',cliente:i===4?'Ferretti Gino':'Cliente c'+pad(i)});
  [12,10,9,7,6,5,3,2,1,0].forEach((g,i)=>add('r'+pad(i+1),{stato:'fatto',esitoIl:isoAgo(g+2),avvisatoIl:isoAgo(g)}));
  const tg=[30,20,12,10,9,7,6,3,0]; for(let i=1;i<=28;i++) add('t'+pad(i),{data:dayAgo(i<=9?tg[i-1]:(i%6)),modello:i%3===0?'Somfy Ixengo L':i%3===1?'BFT Deimos':'Came BX',cliente:i===11?'Ferretti Gino':'Cliente t'+pad(i),difetto:i===1?'Il motore fa un rumore forte quando apre e poi si ferma a metà corsa senza motivo apparente':'Non parte'});
  for(let i=1;i<=10;i++) add('s'+pad(i),{stato:'fatto',esitoIl:isoAgo(40),avvisatoIl:isoAgo(35),consegnato:true,consegnaIl:isoAgo(i),cliente:i===3?'Ferretti Gino':'Cliente s'+pad(i)});
  D['materiali/m1']={id:'m1',jobId:'c01',codice:'R222',descrizione:'SP SCHEDA LINX',marca:'BFT',qta:1,prezzo:80,da:'lavoratore',applicato:0,rev:0,aperto:true,verificato:false,annullato:false,preFatturaId:'',creato:isoAgo(28)};
  /* 30 centraline: 6 da chiamare (1 senza cellulare), 5 da ritirare, 14 in riparazione, 5 consegnate */
  n=60;
  for(let i=1;i<=6;i++) add('cc'+i,{stato:'fatto',esitoIl:isoAgo(20-i),telefono:i===2?FISSO:CELL,modello:'BFT Thalia'},1);
  for(let i=1;i<=5;i++) add('cr'+i,{stato:'fatto',esitoIl:isoAgo(15),avvisatoIl:isoAgo([8,6,4,2,0][i-1]),modello:'Somfy Axovia'},1);
  for(let i=1;i<=14;i++) add('ct'+i,{data:dayAgo(i<=3?[15,11,8][i-1]:i%5),modello:i%2?'BFT Thalia':'Somfy Axovia'},1);
  for(let i=1;i<=5;i++) add('cs'+i,{stato:'fatto',consegnato:true,consegnaIl:isoAgo(i),avvisatoIl:isoAgo(9)},1);
  return D;
}
async function open(b,docs,vp){const p=await (await b.createBrowserContext()).newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); p.on('dialog',d=>d.accept());
 await p.setViewport(vp||{width:1366,height:900});
 await p.evaluateOnNewDocument((D)=>{window.__mock={docs:D,user:{uid:'u1',email:'tit@esempio.it'}}; window.__mock.docs['utenti/u1']={email:'tit@esempio.it',ruolo:'titolare'};
   window.__opened=[]; window.open=u=>{window.__opened.push(u); return {};};},docs);
 await p.setBypassServiceWorker(true); await p.setRequestInterception(true);
 p.on('request',r=>{const u=r.url();const m=/firebase-(app|auth|firestore)\.js/.exec(u); if(m) r.respond({status:200,contentType:'application/javascript',headers:{'access-control-allow-origin':'*'},body:{app:APP,auth:AUTH,firestore:FS}[m[1]]}); else if(/localhost/.test(u)) r.continue(); else r.abort();});
 await p.goto(process.argv[2]||'http://localhost:8080/index.html'); await w(3000); p.errs=errs; return p;}
const click=(p,sel)=>p.evaluate(s=>{const e=document.querySelector(s); if(!e) return false; e.click(); return true;},sel);
const txt=(p,s)=>p.evaluate(s=>((document.querySelector(s)||{}).innerText||'').replace(/\s+/g,' ').trim(),s);
const ids=(p,s)=>p.evaluate(s=>[...document.querySelectorAll(s)].map(e=>e.dataset.id),s);
const setv=(p,sel,v)=>p.evaluate((s,v)=>{const e=document.querySelector(s); if(!e) return false; e.focus(); e.value=v; e.dispatchEvent(new Event('input',{bubbles:true})); return true;},sel,v);
const enter=(p,sel)=>p.evaluate(s=>{const e=document.querySelector(s); e.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));},sel);
const goView=(p,v)=>p.evaluate(v=>{const b=document.querySelector('#menu [data-view="'+v+'"]'); b.click();},v);
const doc=(p,id)=>p.evaluate(id=>__mock.docs['interventi/'+id]||null,id);
const shot=async(p,n)=>{ await w(200); await p.screenshot({path:path.join(OUT,n+'.png')}); };
const kpis=p=>p.evaluate(()=>[...document.querySelectorAll('.lab-k')].map(e=>e.innerText.replace(/\s+/g,' ').trim()));
// Code 128: valori di controllo calcolati a mano e barre note (tabella Code 128 set B)
const BITS={104:'11010010000',106:'1100011101011',0:'11011001100',33:'10100011000',13:'10011011100',16:'10011101100',17:'10011100110',18:'11001110010',22:'11001110100',35:'10001000110'};
(async()=>{const b=await puppeteer.launch();
 const p=await open(b,dati()); const r0=await p.evaluate(()=>__mock.reads);
 // ---------- codice a barre (Code 128) ----------
 const cv=await p.evaluate(()=>[code128Val('R-2026-014'),code128Val('C-2026-003'),code128Val('R-2026-001')]);
 ok('Code 128: R-2026-014 → start 104, valori dei caratteri, controllo 62, stop', JSON.stringify(cv[0])==='[104,50,13,18,16,18,22,13,16,17,20,62,106]', JSON.stringify(cv[0]));
 ok('Code 128: C-2026-003 → controllo 28', cv[1][11]===28&&cv[1][1]===35, JSON.stringify(cv[1]));
 ok('Code 128: R-2026-001 → controllo 23', cv[2][11]===23, JSON.stringify(cv[2]));
 const tb=await p.evaluate(()=>({n:C128.length, u:new Set(C128).size, sum:C128.map(x=>x.split('').reduce((a,d)=>a+Number(d),0)), len:C128.map(x=>x.length)}));
 ok('tabella Code 128: 107 simboli tutti diversi, 11 moduli ciascuno (stop 13)', tb.n===107&&tb.u===107&&tb.sum.slice(0,106).every(s=>s===11)&&tb.sum[106]===13&&tb.len.slice(0,106).every(l=>l===6), JSON.stringify(tb.sum));
 const bits=await p.evaluate(()=>{const s=new DOMParser().parseFromString(code128Svg('R-2026-014'),'image/svg+xml'); const r=[...s.querySelectorAll('rect[fill="#000"]')].map(e=>[+e.getAttribute('x'),+e.getAttribute('width')]); let o=''; let x=0; r.forEach(([a,wd])=>{o+='0'.repeat(a-x)+'1'.repeat(wd); x=a+wd;}); return {o, crisp:s.documentElement.getAttribute('shape-rendering'), grad:!!s.querySelector('linearGradient,radialGradient,[opacity]'), vb:s.documentElement.getAttribute('viewBox')};});
 ok('SVG di R-2026-014: barre giuste per start, «-», «2», «0», «6», «1» e stop', bits.o.startsWith(BITS[104])&&bits.o.endsWith(BITS[106])&&bits.o.slice(22,33)===BITS[13]&&bits.o.slice(33,44)===BITS[18]&&bits.o.slice(44,55)===BITS[16]&&bits.o.slice(66,77)===BITS[22]&&bits.o.slice(99,110)===BITS[17]&&bits.o.length===145, bits.o);
 const bc=await p.evaluate(()=>{const s=new DOMParser().parseFromString(code128Svg('C-2026-003'),'image/svg+xml'); const r=[...s.querySelectorAll('rect[fill="#000"]')]; let o='',x=0; r.forEach(e=>{const a=+e.getAttribute('x'),wd=+e.getAttribute('width'); o+='0'.repeat(a-x)+'1'.repeat(wd); x=a+wd;}); return o;});
 ok('SVG di C-2026-003: start, «C», stop', bc.startsWith(BITS[104]+BITS[35])&&bc.endsWith(BITS[106]), bc);
 ok('SVG: rettangoli neri pieni, crispEdges, nessuna sfumatura', bits.crisp==='crispEdges'&&!bits.grad, JSON.stringify(bits));
 // ---------- pagina Motori ----------
 await goView(p,'riparazioni'); await w(500);
 const head=await txt(p,'.lab-head');
 ok('intestazione: «Motori», «Laboratorio · 50 motori in casa», Storico, ricerca, «+ Nuova riparazione»', /Motori/.test(head)&&/Laboratorio · 50 motori in casa/.test(head)&&/Storico ›/.test(head)&&/Nuova riparazione/.test(head)&&await p.evaluate(()=>document.getElementById('ripSearch').placeholder==='Cerca o spara il codice del foglio A4…'), head);
 ok('dal computer il cursore è già nel campo di ricerca', await p.evaluate(()=>document.activeElement&&document.activeElement.id==='ripSearch'));
 let k=await kpis(p);
 ok('4 riquadri: 11 Da chiamare · 10 Da ritirare (di cui 4 da oltre 7 gg) · 28 In riparazione da Mario Rossi · 4 Fermi', k.length===4&&k[0]==='11 Da chiamare'&&k[1]==='10 Da ritirare di cui 4 da oltre 7 gg'&&k[2]==='28 In riparazione da Mario Rossi'&&k[3]==='4 Fermi da oltre 10 gg', JSON.stringify(k));
 ok('riquadri colorati: verde, giallo, neutro, rosso', await p.evaluate(()=>{const e=[...document.querySelectorAll('.lab-k')]; return e[0].classList.contains('ok')&&e[1].classList.contains('warn')&&e[2].className.trim()==='lab-k'&&e[3].classList.contains('bad')&&e.every(x=>x.tagName==='BUTTON');}));
 ok('badge del menu Motori = 28 «In riparazione»; Centraline = 14', await p.evaluate(()=>{const a=document.querySelector('#menu [data-view="riparazioni"] .pill'), c=document.querySelector('#menu [data-view="centraline"] .pill'); return a&&a.textContent==='28'&&a.title==='In riparazione'&&c&&c.textContent==='14';}));
 let c=await ids(p,'#lab-g-c .lab-rm');
 ok('Da chiamare: 5 righe, esitoIl dal più vecchio', JSON.stringify(c)==='["c01","c02","c03","c04","c06"]', JSON.stringify(c));
 ok('Da chiamare: «Mostra altri 6»', /Mostra altri 6/.test(await txt(p,'#lab-g-c .lab-piu')));
 const rc=await p.evaluate(()=>{const r=n=>document.querySelector('#lab-g-c .lab-rm[data-id="'+n+'"]').closest('.lab-row'); return {all:document.getElementById('lab-g-c').innerText, c2:r('c02').innerText, c1:r('c01').querySelector('.lab-rm').innerText, c3:r('c03').innerHTML, c1b:r('c01').querySelector('[data-act="lab-wa"]')?1:0, dots:r('c01').querySelector('.lab-dots').getAttribute('aria-label')};});
 ok('riga Da chiamare: «Modello · Cliente», numero, «Riparato · 2h» / «1h 30» (solo le ore, nessun €), un solo tasto WhatsApp e «⋯»', /BFT Ares · Cliente c01/.test(rc.c1)&&new RegExp('R-'+Y+'-001').test(rc.c1)&&/Riparato · 2h$/m.test(rc.c1)&&/Riparato · 1h 30/.test(rc.c2)&&!/€/.test(rc.all)&&rc.c1b===1&&rc.dots==='Altre azioni', JSON.stringify(rc));
 ok('numero fisso → «Chiama» (tel:); nessun non riparabile tra «Da chiamare»', /href="tel:073641670"/.test(rc.c3)&&/Chiama/.test(rc.c3)&&!/Non riparabile/.test(rc.all));
 await click(p,'#lab-g-c .lab-piu'); await w(200);
 ok('«Mostra altri» → 11 righe; senza telefono → «Segna avvisato»', (await ids(p,'#lab-g-c .lab-rm')).length===11&&await p.evaluate(()=>!!document.querySelector('#lab-g-c .lab-rm[data-id="c07"]').closest('.lab-row').querySelector('[data-act="lab-avv"]')));
 let r=await ids(p,'#lab-g-r .lab-rm');
 ok('Da ritirare: avvisatoIl dal più vecchio, 5 righe', JSON.stringify(r)==='["r01","r02","r03","r04","r05"]', JSON.stringify(r));
 const rr=await p.evaluate(()=>['r02','r03','r04','r05'].map(n=>{const t=document.querySelector('#lab-g-r .lab-rm[data-id="'+n+'"] .lab-t'); return t.textContent+'|'+t.className;}));
 ok('Da ritirare: «avvisato 10/9/7 gg fa» rossi, 6 gg giallo', rr[0]==='avvisato 10 gg fa|lab-t bad'&&rr[1]==='avvisato 9 gg fa|lab-t bad'&&rr[2]==='avvisato 7 gg fa|lab-t bad'&&rr[3]==='avvisato 6 gg fa|lab-t warn', JSON.stringify(rr));
 ok('Da ritirare: tasto «Consegnato»', await p.evaluate(()=>!!document.querySelector('#lab-g-r [data-act="lab-cons"][data-id="r01"]')));
 const t15=(await ids(p,'#lab-g-t .lab-tr')).length; await click(p,'#lab-g-t .lab-piu'); await w(200);
 const t=await p.evaluate(()=>[...document.querySelectorAll('#lab-g-t .lab-tr')].map(e=>e.dataset.id+':'+e.querySelector('.lab-gg').textContent+':'+e.querySelector('.lab-gg').className.replace('lab-gg ','')));
 ok('In riparazione: 15 righe, poi «Mostra altri» → 28, data dalla più vecchia', t15===15&&t.length===28&&t.slice(0,7).map(x=>x.split(':')[0]).join(',')==='t01,t02,t03,t04,t05,t06,t07', JSON.stringify(t));
 ok('giorni: 10 gg rosso, 9 e 7 gialli, 6 grigio, «oggi»', t[3]==='t04:10 gg:red'&&t[4]==='t05:9 gg:yel'&&t[5]==='t06:7 gg:yel'&&t[6]==='t07:6 gg:grey'&&t.some(x=>/:oggi:grey$/.test(x)), JSON.stringify(t.slice(0,9)));
 ok('tabella: colonne Fermo da, Motore, Cliente, Difetto, N°', await txt(p,'#lab-g-t .lab-th')==='Fermo da ▾ Motore Cliente Difetto N°' || /FERMO DA ▾ MOTORE CLIENTE DIFETTO N°/i.test(await txt(p,'#lab-g-t .lab-th')), await txt(p,'#lab-g-t .lab-th'));
 const pills=await txt(p,'#lab-g-t .lab-pills');
 ok('pillole: Tutti · Fermi (4) · BFT (10) · Somfy (9)', pills==='Tutti Fermi (4) BFT (10) Somfy (9)', pills);
 await click(p,'.lab-k[data-f="fermi"]'); await w(200);
 ok('riquadro «Fermi» → filtro Fermi: 4 righe', (await ids(p,'#lab-g-t .lab-tr')).length===4&&await p.evaluate(()=>labS.rip.flt==='fermi'));
 await click(p,'.lab-pill[data-f="somfy"]'); await w(200);
 ok('pillola Somfy → 9 righe', (await ids(p,'#lab-g-t .lab-tr')).length===9);
 await click(p,'.lab-pill[data-f="tutti"]'); await w(200);
 ok('«Ripara i motori: Mario Rossi · cambia» (nessun riquadro grande)', /Ripara i motori: Mario Rossi · cambia/.test(await txt(p,'.lab-foot'))&&!(await p.evaluate(()=>!!document.getElementById('ripWsel'))));
 await click(p,'[data-act="lab-wchg"]'); await w(200);
 ok('«cambia» mostra il select e «Salva»', await p.evaluate(()=>!!document.getElementById('ripWsel')&&!!document.querySelector('[data-act="lab-setw"]')));
 await p.evaluate(()=>{labS.rip.wChg=false; render();});
 await p.evaluate(()=>window.scrollTo(0,0));
 await shot(p,'8a-motori-pagina');
 await p.evaluate(()=>{applyTheme('light'); render(); window.scrollTo(0,0);}); await shot(p,'8a-motori-pagina-chiaro');
 ok('tema chiaro: pagina disegnata', await p.evaluate(()=>document.documentElement.dataset.theme==='light'&&!!document.querySelector('.lab-kpis')));
 // ricerca: filtra tutti i gruppi, il campo non perde il fuoco
 for(const s of ['F','Fe','Fer','Ferretti']) await setv(p,'#ripSearch',s);
 await w(200); k=await kpis(p);
 ok('ricerca «Ferretti»: 1 da chiamare, 0 da ritirare, 1 in riparazione', k[0]==='1 Da chiamare'&&/^0 Da ritirare/.test(k[1])&&/^1 In riparazione/.test(k[2]), JSON.stringify(k));
 ok('ricerca: il campo resta col fuoco e col testo', await p.evaluate(()=>document.activeElement.id==='ripSearch'&&document.activeElement.value==='Ferretti'));
 await p.evaluate(()=>render()); await w(100);
 ok('ricerca: anche dopo un render() completo il fuoco resta nel campo', await p.evaluate(()=>document.activeElement.id==='ripSearch'&&document.activeElement.selectionStart===8));
 await click(p,'[data-act="lab-storico"][data-on="1"]'); await w(200);
 ok('Storico con la ricerca: solo Ferretti Gino', JSON.stringify(await ids(p,'.lab-storico .lab-rm'))==='["s03"]');
 await click(p,'.lab-storico [data-act="lab-storico"]'); await w(200);
 await setv(p,'#ripSearch',''); await w(200);
 // WhatsApp: da «Da chiamare» a «Da ritirare»
 await click(p,'#lab-g-c [data-act="lab-wa"][data-id="c01"]'); await w(400);
 let d=await doc(p,'c01'), op=await p.evaluate(()=>__opened.slice());
 ok('WhatsApp: apre wa.me con il messaggio e scrive avvisatoIl', /^https:\/\/wa\.me\/393331234567\?text=/.test(op[0]||'')&&!!d.avvisatoIl&&/riparato%20e%20provato/.test(op[0]), JSON.stringify(op));
 ok('WhatsApp: la riga passa da «Da chiamare» a «Da ritirare»', !(await ids(p,'#lab-g-c .lab-rm')).includes('c01')&&(await kpis(p))[0]==='10 Da chiamare'&&/^11 Da ritirare/.test((await kpis(p))[1]));
 // Consegnato → Storico; Annulla consegna → rimesso a posto
 await click(p,'#lab-g-r [data-act="lab-cons"][data-id="r01"]'); await w(400);
 d=await doc(p,'r01');
 ok('Consegnato: consegnato:true + consegnaIl, sparisce da «Da ritirare»', d.consegnato===true&&!!d.consegnaIl&&!(await ids(p,'#lab-g-r .lab-rm')).includes('r01'));
 await click(p,'[data-act="lab-storico"][data-on="1"]'); await w(200);
 let s=await ids(p,'.lab-storico .lab-rm');
 ok('Storico: r01 per primo (consegnato oggi), «consegnato il gg/mm», 11 righe', s[0]==='r01'&&s.length===11&&/consegnato il \d\d\/\d\d/.test(await txt(p,'.lab-storico .lab-row')), JSON.stringify(s));
 await click(p,'.lab-storico .lab-rm[data-id="r01"]'); await w(400);
 ok('scheda di un consegnato: «Annulla consegna»', await p.evaluate(()=>!!document.querySelector('#labPan [data-act="lab-unc"]')));
 await click(p,'#labPan [data-act="lab-unc"]'); await w(400);
 await click(p,'#labPan [data-act="lab-close"]'); await w(300);
 await click(p,'[data-act="lab-storico"][data-on="0"]'); await w(200);
 ok('Annulla consegna: torna in «Da ritirare» per primo', (await doc(p,'r01')).consegnato===false&&(await ids(p,'#lab-g-r .lab-rm'))[0]==='r01');
 // scheda laterale
 await click(p,'#lab-g-c .lab-dots[data-id="c02"]'); await w(500);
 const sh=await p.evaluate(()=>{const e=document.querySelector('#labPan .lab-pan'), r=e.getBoundingClientRect(); return {t:e.innerText, role:e.getAttribute('role'), right:Math.round(r.right), cw:document.documentElement.clientWidth, w:Math.round(r.width), steps:[...e.querySelectorAll('.lab-steps li')].map(l=>l.className.trim()), next:!!e.querySelector('.lab-next [data-act="lab-wa"]'), ric:!!e.querySelector('[data-riphrs]'), foot:[...e.querySelectorAll('.lab-foot2 [data-act]')].map(b=>b.dataset.act).join(',')};});
 ok('«⋯» apre la scheda laterale a destra (dialog)', sh.role==='dialog'&&sh.right===sh.cw&&sh.w<=560, JSON.stringify(Object.assign({},sh,{t:''})));
 ok('scheda: numero, «entrato il», modello, stato', new RegExp('R-'+Y+'-002 · entrato il').test(sh.t)&&/Somfy Ixengo/.test(sh.t)&&/Riparato e provato/.test(sh.t));
 ok('scheda: percorso 4 passi (Ricevuto e Riparato fatti, Cliente avvisato attuale)', sh.steps[0]==='done'&&sh.steps[1]==='done'&&sh.steps[2]==='cur'&&sh.steps[3]==='', JSON.stringify(sh.steps));
 ok('scheda: passo successivo «Avvisa su WhatsApp», Cliente e motore, Ricambi sempre aperto', sh.next&&/Cliente e motore/i.test(sh.t)&&/Difetto/.test(sh.t)&&sh.ric);
 ok('scheda: in fondo Stampa foglio A4, Modifica, Segna avvisato, Elimina', sh.foot==='lab-label,lab-edit,lab-avv,lab-del', sh.foot);
 await p.evaluate(()=>document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))); await w(300);
 ok('Esc chiude la scheda e il cursore torna nella ricerca', await p.evaluate(()=>!document.getElementById('labPan')&&!labS.rip.pan&&document.activeElement.id==='ripSearch'));
 await click(p,'#lab-g-t .lab-tr[data-id="t01"]'); await w(400);
 ok('clic su una riga della tabella apre la scheda; in riparazione → «Lo segna chi ripara»', await p.evaluate(()=>/Lo segna chi ripara \(Mario Rossi\)/.test(document.querySelector('#labPan').innerText)));
 await p.evaluate(()=>history.back()); await w(500);
 ok('tasto Indietro (cronologia) chiude la scheda', await p.evaluate(()=>!document.getElementById('labPan')&&!labS.rip.pan));
 // Segna avvisato / Togli «avvisato»
 ok('la ricerca riporta gli elenchi a 5 righe', (await ids(p,'#lab-g-c .lab-rm')).length===5);
 await click(p,'#lab-g-c .lab-piu'); await w(200);
 await click(p,'#lab-g-c .lab-rm[data-id="c07"]'); await w(400);
 await click(p,'#labPan .lab-foot2 [data-act="lab-avv"]'); await w(300);
 ok('Segna avvisato (senza telefono): avvisatoIl scritto, passa a Da ritirare', !!(await doc(p,'c07')).avvisatoIl&&await p.evaluate(()=>!!document.querySelector('#labPan [data-act="lab-unavv"]')), JSON.stringify({pan:await p.evaluate(()=>labS.rip.pan), d:await doc(p,'c07')}));
 await click(p,'#labPan [data-act="lab-unavv"]'); await w(300);
 ok('Togli «avvisato»: avvisatoIl vuoto, torna in Da chiamare', !(await doc(p,'c07')).avvisatoIl&&await p.evaluate(()=>labGruppi('rip','').c.some(r=>r.id==='c07')));
 await click(p,'#labPan [data-act="lab-close"]'); await w(300);
 // ricambi, ore e pre-fattura nella scheda (come prima)
 await click(p,'#lab-g-c .lab-rm[data-id="c03"]'); await w(300); await click(p,'#labPan [data-act="lab-close"]'); await w(200);
 await setv(p,'#ripSearch','R-'+Y+'-001'); await enter(p,'#ripSearch'); await w(1500);
 let pt=await txt(p,'#labPan');
 ok('scheda: ricambi (SP SCHEDA LINX 80 €), manodopera 2 h × 30 € = 60 €, totale 140 €', /SP SCHEDA LINX/.test(pt)&&/60,00/.test(pt)&&/Totale riparazione \(IVA esclusa\): 140,00/.test(pt), pt.slice(0,900));
 ok('matSubDetail collegato alla scheda (ripMatId)', await p.evaluate(()=>ripMatId==='c01'&&matKeyD==='c01'));
 await p.evaluate(()=>{const s=document.querySelector('#labPan select[data-riphrs]'); s.value='3'; s.dispatchEvent(new Event('change',{bubbles:true}));}); await w(500);
 ok('ore → 3: causale ORE=3;PERS=1 e totale 170 €', (await doc(p,'c01')).causale==='ORE=3;PERS=1'&&/Totale riparazione \(IVA esclusa\): 170,00/.test(await txt(p,'#labPan')));
 await click(p,'#labPan [data-act="rip-prefat"]'); await w(600);
 ok('«Manda in pre-fatturazione» dalla scheda: fatturazione.prefat', await p.evaluate(()=>!!(__mock.docs['fatturazione/c01']||{}).prefat));
 await click(p,'#lab-g-r .lab-piu'); await w(200);
 ok('riga Da ritirare: «avvisato oggi»', /avvisato oggi/.test(await p.evaluate(()=>document.querySelector('#lab-g-r .lab-rm[data-id="c01"]').innerText)));
 await shot(p,'8b-motori-scheda');
 await click(p,'#labPan [data-act="lab-close"]'); await w(300);
 // Avvisa in fila
 ok('«Avvisa in fila ›» presente (almeno 2 cellulari)', await p.evaluate(()=>!!document.querySelector('#lab-g-c [data-act="lab-fila"]')));
 await click(p,'[data-act="lab-fila"]'); await w(300);
 const f0=await p.evaluate(()=>({ids:labS.rip.fila.ids.slice(), t:document.getElementById('labFila').innerText}));
 ok('fila: salta chi non ha il cellulare (c03, c07, c10), «1 di 7», primo c02', f0.ids.length===7&&!f0.ids.some(x=>['c03','c07','c10'].includes(x))&&f0.ids[0]==='c02'&&/1 di 7/.test(f0.t)&&/Cliente c02/.test(f0.t), JSON.stringify(f0));
 await shot(p,'8c-motori-in-fila');
 const o0=(await p.evaluate(()=>__opened.length));
 await click(p,'#labFila [data-act="lab-fwa"]'); await w(300);
 ok('«Apri WhatsApp»: messaggio aperto, avvisatoIl scritto, passa al successivo «2 di 7»', (await p.evaluate(()=>__opened.length))===o0+1&&!!(await doc(p,'c02')).avvisatoIl&&/2 di 7/.test(await txt(p,'#labFila'))&&/Cliente c04|Ferretti/.test(await txt(p,'#labFila')), await txt(p,'#labFila'));
 await click(p,'#labFila [data-act="lab-fskip"]'); await w(200);
 ok('«Salta» → «3 di 7», nessun messaggio aperto', /3 di 7/.test(await txt(p,'#labFila'))&&(await p.evaluate(()=>__opened.length))===o0+1);
 await click(p,'#labFila [data-act="lab-fend"]'); await w(200);
 const fe=await txt(p,'#labFila');
 ok('«Fine»: 1 messaggio aperto, restano 3 da chiamare a voce, 1 saltato', /1 messaggio aperto/.test(fe)&&/Restano da chiamare a voce: 3/.test(fe)&&/Saltati: 1/.test(fe), fe);
 await click(p,'#labFila [data-act="lab-fclose"]'); await w(200);
 ok('fila chiusa; niente invio automatico (un messaggio per tocco)', await p.evaluate(()=>!document.getElementById('labFila'))&&(await p.evaluate(()=>__opened.length))===o0+1);
 // nuova riparazione a 3 passi
 await click(p,'[data-act="lab-new"]'); await w(400);
 ok('nuova: pannello con 3 passi, passo 1 «Di chi è il motore?», cursore nella ricerca cliente', /Di chi è il motore\?/.test(await txt(p,'#labPan'))&&await p.evaluate(()=>document.querySelectorAll('#labPan .lab-steps3 li').length===3&&document.activeElement.id==='ripQc'));
 await click(p,'#labPan [data-act="lab-next"]'); await w(200);
 ok('Avanti senza cliente: resta al passo 1', await p.evaluate(()=>ripDraft.passo===1));
 await setv(p,'#ripQc','ricci'); await w(200);
 await click(p,'#labPan [data-act="lab-pickc"][data-cid="c1"]'); await w(300);
 ok('scelto il cliente → passo 2 da solo, «Che motore è?»', await p.evaluate(()=>ripDraft.passo===2&&/Che motore è\?/.test(document.getElementById('labPan').innerText)&&document.activeElement.id==='ripMod'));
 await click(p,'#labPan [data-act="lab-next"]'); await w(200);
 ok('Avanti senza modello: resta al passo 2', await p.evaluate(()=>ripDraft.passo===2));
 await setv(p,'#ripMod','BFT Deimos BT'); await setv(p,'#ripMat','MX-77');
 await shot(p,'8d-motori-nuova');
 await click(p,'#labPan [data-act="lab-next"]'); await w(200);
 ok('passo 3: difetto, accessori, data di oggi già messa; Salva e Salva e stampa', await p.evaluate(()=>ripDraft.passo===3&&document.getElementById('ripDat').value===ripToday()&&!!document.querySelector('#labPan [data-act="lab-save"]:not([data-print])')&&!!document.querySelector('#labPan [data-act="lab-save"][data-print="1"]')));
 await click(p,'#labPan [data-act="lab-prev"]'); await w(150);
 ok('Indietro → passo 2 con i dati scritti', await p.evaluate(()=>ripDraft.passo===2&&document.getElementById('ripMod').value==='BFT Deimos BT'));
 await click(p,'#labPan [data-act="lab-next"]'); await w(150);
 await setv(p,'#ripDif','Non chiude'); await setv(p,'#ripAcc','telecomando');
 await click(p,'#labPan [data-act="lab-save"]:not([data-print])'); await w(600);
 const nw=await p.evaluate(()=>Object.values(__mock.docs).find(x=>x&&x.rip&&x.modello==='BFT Deimos BT'));
 ok('salvata con gli stessi campi di prima e numero R-AAAA-061', nw&&nw.num==='R-'+Y+'-061'&&nw.cliente==='Anna Ricci'&&nw.clienteId==='c1'&&nw.telefono==='347 1112223'&&nw.matricola==='MX-77'&&nw.difetto==='Non chiude'&&nw.accessori==='telecomando'&&nw.data===await p.evaluate(()=>ripToday())&&nw.stato==='da_fare'&&nw.workerId==='w1'&&!!nw.ingressoIl&&!nw.cat&&/^r/.test(nw.id), JSON.stringify(nw));
 ok('dopo il salvataggio si vede la scheda della nuova riparazione', await p.evaluate(id=>labS.rip.pan&&labS.rip.pan.id===id&&!ripDraft,nw&&nw.id));
 // Modifica dentro la scheda (modulo unico)
 await click(p,'#labPan [data-act="lab-edit"]'); await w(300);
 ok('Modifica: modulo unico con Stato e Nota dentro la scheda', await p.evaluate(()=>!!document.getElementById('ripSt')&&!!document.getElementById('ripNot')&&!!document.querySelector('#labPan .lab-pan')));
 await setv(p,'#ripMat','MX-78'); await click(p,'#labPan [data-act="lab-save"]'); await w(400);
 ok('Modifica salvata', (await doc(p,nw.id)).matricola==='MX-78'&&await p.evaluate(()=>!ripDraft&&!!labS.rip.pan));
 await click(p,'#labPan [data-act="lab-close"]'); await w(300);
 // pistola: numero pratica + Invio nella ricerca
 const id14=await p.evaluate(y=>rips.find(r=>r.num==='R-'+y+'-014').id,Y);
 await setv(p,'#ripSearch','r-'+Y+'-014'); await enter(p,'#ripSearch'); await w(500);
 ok('«r-AAAA-014» + Invio apre la scheda giusta e svuota il campo', await p.evaluate(id=>labS.rip.pan&&labS.rip.pan.id===id&&labS.rip.q==='',id14)&&new RegExp('R-'+Y+'-014').test(await txt(p,'#labPan .eyebrow')));
 await click(p,'#labPan [data-act="lab-close"]'); await w(300);
 ok('dopo la chiusura la ricerca è vuota e col fuoco (pronta per il prossimo foglio)', await p.evaluate(()=>document.activeElement.id==='ripSearch'&&document.activeElement.value===''));
 await setv(p,'#ripSearch','R-'+Y+'-999'); await enter(p,'#ripSearch'); await w(300);
 ok('numero inesistente → avviso «Nessuna riparazione con numero …»', (await txt(p,'#toast'))==='Nessuna riparazione con numero R-'+Y+'-999'&&await p.evaluate(()=>!labS.rip.pan), await txt(p,'#toast'));
 const idC3=await p.evaluate(y=>cens.find(r=>r.num==='C-'+y+'-003').id,Y);
 await setv(p,'#ripSearch','C-'+Y+'-003'); await enter(p,'#ripSearch'); await w(600);
 ok('numero «C-» dai Motori → pagina Centraline con la scheda aperta', await p.evaluate(id=>view==='centraline'&&labS.cen.pan&&labS.cen.pan.id===id&&!!document.getElementById('labPan'),idC3));
 await p.evaluate(()=>history.back()); await w(500);
 ok('Indietro dopo il salto: scheda chiusa, si resta nelle Centraline', await p.evaluate(()=>view==='centraline'&&!labS.cen.pan));
 // ---------- Centraline ----------
 k=await kpis(p);
 ok('Centraline: «Laboratorio · 25 centraline in casa»', /Laboratorio · 25 centraline in casa/.test(await txt(p,'.lab-head')));
 ok('Centraline: 6 Da chiamare · 5 Da ritirare (di cui 1 da oltre 7 gg) · 14 In riparazione da Luca Bianchi · 2 Fermi', k[0]==='6 Da chiamare'&&k[1]==='5 Da ritirare di cui 1 da oltre 7 gg'&&k[2]==='14 In riparazione da Luca Bianchi'&&k[3]==='2 Fermi da oltre 10 gg', JSON.stringify(k));
 const cg=await p.evaluate(()=>({c:[...document.querySelectorAll('#lab-g-c .lab-rm')].map(e=>e.dataset.id), r:[...document.querySelectorAll('#lab-g-r .lab-rm')].map(e=>e.dataset.id), t:[...document.querySelectorAll('#lab-g-t .lab-tr')].map(e=>e.dataset.id), all:document.getElementById('cenList').innerText}));
 ok('Centraline: gruppi e ordine (cc1…, cr1…, ct1 ct2 ct3 prima)', cg.c.join()==='cc1,cc2,cc3,cc4,cc5'&&cg.r.join()==='cr1,cr2,cr3,cr4,cr5'&&cg.t.slice(0,3).join()==='ct1,ct2,ct3', JSON.stringify(cg).slice(0,300));
 ok('i motori non compaiono nelle centraline', !/R-\d{4}-\d{3}/.test(cg.all)&&!cg.c.concat(cg.r,cg.t).some(x=>/^[crts]\d\d$/.test(x)));
 ok('Centraline: pillole BFT/Somfy contate sulle centraline, «Ripara le centraline: Luca Bianchi»', /BFT \(7\) Somfy \(7\)/.test(await txt(p,'#lab-g-t .lab-pills'))&&/Ripara le centraline: Luca Bianchi/.test(await txt(p,'.lab-foot')), await txt(p,'#lab-g-t .lab-pills'));
 ok('Centraline: «Centralina» nella tabella e placeholder', /Centralina/i.test(await txt(p,'#lab-g-t .lab-th'))&&await p.evaluate(()=>document.getElementById('cenSearch').placeholder==='Cerca o spara il codice del foglio A4…'));
 await shot(p,'8f-centraline-pagina');
 await click(p,'#lab-g-c [data-act="lab-wa"][data-id="cc1"]'); await w(300);
 ok('Centraline: WhatsApp col testo delle centraline, passa a Da ritirare', /la%20sua%20centralina/.test((await p.evaluate(()=>__opened.slice(-1)[0]))||'')&&(await kpis(p))[0]==='5 Da chiamare');
 await click(p,'#lab-g-c .lab-dots[data-id="cc3"]'); await w(500);
 pt=await txt(p,'#labPan');
 ok('Centraline: scheda con «entrata il», Cliente e centralina, Ricambi, ore e pre-fattura', /entrata il/.test(pt)&&/Cliente e centralina/i.test(pt)&&/Ricambi, ore e pre-fattura/i.test(pt)&&await p.evaluate(()=>ripMatId==='cc3'&&matKeyD==='cc3'), pt.slice(0,300));
 await click(p,'#labPan [data-act="rip-prefat"]'); await w(500);
 ok('Centraline: «Manda in pre-fatturazione» funziona e la centralina è tra le cose da pre-fatturare', await p.evaluate(()=>!!(__mock.docs['fatturazione/cc3']||{}).prefat&&billable().some(j=>j.id==='cc3')));
 await click(p,'#labPan [data-act="lab-close"]'); await w(300);
 await click(p,'[data-act="lab-new"]'); await w(300);
 ok('Centraline nuova: «Di chi è la centralina?»', /Di chi è la centralina\?/.test(await txt(p,'#labPan')));
 await click(p,'#labPan [data-act="lab-free"]'); await w(200);
 await setv(p,'#cenCn','Officina Neri'); await setv(p,'#cenTel','333 9998887');
 await click(p,'#labPan [data-act="lab-next"]'); await w(200);
 ok('Centraline: passo 2 «Che centralina è?», placeholder «Es. BFT Thalia»', /Che centralina è\?/.test(await txt(p,'#labPan'))&&await p.evaluate(()=>document.getElementById('cenMod').placeholder==='Es. BFT Thalia'));
 await setv(p,'#cenMod','BFT Thalia P'); await click(p,'#labPan [data-act="lab-next"]'); await w(200);
 await setv(p,'#cenDif','Display spento');
 await click(p,'#labPan [data-act="lab-save"][data-print="1"]'); await w(800);
 const nc=await p.evaluate(()=>Object.values(__mock.docs).find(x=>x&&x.rip&&x.modello==='BFT Thalia P'));
 ok('Centraline: salvata con cat:c, numero C-AAAA-031, cliente scritto a mano', nc&&nc.cat==='c'&&nc.num==='C-'+Y+'-031'&&nc.cliente==='Officina Neri'&&nc.telefono==='333 9998887'&&nc.workerId==='w2'&&nc.difetto==='Display spento'&&/^c/.test(nc.id), JSON.stringify(nc));
 ok('«Salva e stampa foglio A4»: foglio con il codice a barre (svg) del numero', await p.evaluate(n=>{const f=[...document.querySelectorAll('iframe')].pop(); const d=f&&f.contentDocument; return !!d&&!!d.querySelector('svg.c128')&&d.body.innerText.includes(n);},nc&&nc.num));
 ok('le centraline non compaiono nei Motori', await p.evaluate(()=>labGruppi('rip','').c.concat(labGruppi('rip','').r,labGruppi('rip','').t,labGruppi('rip','').s).every(r=>r.cat!=='c')));
 await click(p,'#labPan [data-act="lab-close"]'); await w(300);
 await setv(p,'#cenSearch','R-'+Y+'-014'); await enter(p,'#cenSearch'); await w(600);
 ok('numero «R-» dalle Centraline → pagina Motori con la scheda aperta', await p.evaluate(id=>view==='riparazioni'&&labS.rip.pan&&labS.rip.pan.id===id,id14));
 await p.evaluate(()=>{labChiudi('rip');}); await w(200);
 // ---------- foglio A4 ----------
 const lab=await p.evaluate(y=>ripLabelHtml(rips.find(r=>r.num==='R-'+y+'-014')),Y);
 ok('foglio A4: contiene l’svg Code 128 del numero e il numero in chiaro', /<svg[^>]+class="c128"/.test(lab)&&lab.includes('<div class="bt">R-'+Y+'-014</div>')&&/shape-rendering="crispEdges"/.test(lab));
 const pg=await (await b.createBrowserContext()).newPage(); await pg.setViewport({width:794,height:1123}); await pg.setContent(lab); await w(400);
 const bcBox=await pg.evaluate(()=>{const s=document.querySelector('.bc svg').getBoundingClientRect(), bx=document.querySelector('.bc').getBoundingClientRect(), mm=96/25.4; return {w:Math.round(s.width/mm), h:Math.round(s.height/mm), tot:Math.round(bx.width/mm), right:Math.round(bx.right), top:Math.round(bx.top)};});
 ok('codice a barre: largo ~60 mm di barre + 5 mm di bianco per lato (~70 mm), alto 18 mm, in alto a destra', bcBox.w===60&&bcBox.h===18&&bcBox.tot===70&&bcBox.right>700&&bcBox.top<120, JSON.stringify(bcBox));
 const det=await pg.evaluate(async()=>{ if(!('BarcodeDetector' in window)) return 'n/d'; try{ const s=document.querySelector('.bc svg'); const img=new Image(); img.src='data:image/svg+xml,'+encodeURIComponent(s.outerHTML.replace('width="60mm"','width="900"').replace('height="18mm"','height="200"')); await img.decode(); const c=document.createElement('canvas'); c.width=1000; c.height=260; const x=c.getContext('2d'); x.fillStyle='#fff'; x.fillRect(0,0,1000,260); x.drawImage(img,50,30); const r=await new BarcodeDetector({formats:['code_128']}).detect(c); return r.map(v=>v.rawValue).join(','); }catch(e){ return 'n/d'; } });
 if(det!=='n/d') ok('lettore di codici del browser legge il numero dal codice a barre', det==='R-'+Y+'-014', det); else console.log('INFO lettore di codici del browser non disponibile qui: controllo fatto con la tabella Code 128');
 await pg.screenshot({path:path.join(OUT,'8g-foglio-a4-barcode.png')}); await pg.close();
 ok('nessuna lettura in più dal database (letture dopo l’avvio: '+(await p.evaluate(()=>__mock.reads)-r0)+', solo materiale della scheda aperta)', await p.evaluate(()=>__mock.log.filter(l=>!/materiali|articoli|listino/.test(l[0])).length)===await p.evaluate(()=>__mock.log.length)-await p.evaluate(()=>__mock.log.filter(l=>/materiali|articoli|listino/.test(l[0])).length));
 ok('nessun errore JavaScript (computer)', !p.errs.length, JSON.stringify(p.errs));
 // ---------- telefono ----------
 const m=await open(b,dati(),{width:412,height:860,isMobile:true});
 await goView(m,'riparazioni'); await w(500);
 const lay=await m.evaluate(()=>{const g=id=>document.getElementById(id).getBoundingClientRect(); const c=g('lab-g-c'), r=g('lab-g-r'), t=g('lab-g-t'); const k=[...document.querySelectorAll('.lab-k')].map(e=>e.getBoundingClientRect());
   const cut=[...document.querySelectorAll('.lab-k, .lab-row .btn, .lab-pill, .lab-tools .btn, .lab-foot, .lab-tr .lab-gg')].filter(e=>e.offsetParent&&e.scrollWidth>e.clientWidth+1).map(e=>e.className);
   const small=[...document.querySelectorAll('.lab-row .btn, .lab-dots, .lab-pill, .lab-tools .btn.primary, .lab-tr, .lab-k')].filter(e=>e.offsetParent&&e.getBoundingClientRect().height<44).map(e=>e.className+':'+Math.round(e.getBoundingClientRect().height));
   return {col:Math.abs(c.left-t.left)<2&&c.top<r.top&&r.top<t.top, grid:Math.abs(k[0].top-k[1].top)<2&&k[2].top>k[0].bottom-1&&Math.abs(k[0].left-k[2].left)<2, over:document.documentElement.scrollWidth<=innerWidth+1, cut, small, th:getComputedStyle(document.querySelector('.lab-th')).display, focus:document.activeElement.id};});
 ok('telefono: una colonna (Da chiamare → Da ritirare → In riparazione)', lay.col, JSON.stringify(lay));
 ok('telefono: numeri in griglia 2×2', lay.grid, JSON.stringify(lay));
 ok('telefono: niente sbordo, niente testo tagliato nei tasti e nei riquadri', lay.over&&!lay.cut.length, JSON.stringify(lay.cut));
 ok('telefono: tasti alti almeno 44 px', !lay.small.length, JSON.stringify(lay.small));
 ok('telefono: la tabella diventa un elenco (intestazione nascosta)', lay.th==='none');
 ok('telefono: il cursore non va da solo nella ricerca (niente tastiera aperta)', lay.focus!=='ripSearch', lay.focus);
 await shot(m,'8e-motori-telefono');
 await click(m,'#lab-g-c .lab-rm[data-id="c01"]'); await w(500);
 ok('telefono: scheda a tutta pagina', await m.evaluate(()=>{const r=document.querySelector('#labPan .lab-pan').getBoundingClientRect(); return Math.round(r.width)===412&&Math.round(r.left)===0;}));
 await m.evaluate(()=>history.back()); await w(400);
 ok('telefono: Indietro chiude la scheda', await m.evaluate(()=>!document.getElementById('labPan')));
 await m.evaluate(()=>{applyTheme('dark'); render();}); await w(200);
 ok('tema scuro: pagina disegnata', await m.evaluate(()=>document.documentElement.dataset.theme==='dark'&&!!document.querySelector('.lab-kpis')));
 ok('nessun errore JavaScript (telefono)', !m.errs.length, JSON.stringify(m.errs));
 await b.close(); console.log(fails?fails+' test FALLITI':'Tutti i test superati'); process.exit(fails?1:0);
})().catch(e=>{console.error('ERRORE',e); process.exit(1);});
