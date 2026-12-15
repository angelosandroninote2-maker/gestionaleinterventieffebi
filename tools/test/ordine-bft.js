// Test del popup «Ordine BFT» (Magazzino) con il finto Firebase, senza puppeteer: pilota Chrome direttamente (Node 22+).
// Uso: python -m http.server 8080 (dalla radice del repo), poi
//      node tools/test/ordine-bft.js http://localhost:8080/index.html   (CHROME=percorso di Chrome; RUOLO=ufficio|lavoratore; OUT=cartella per PDF/.eml/immagini)
const {spawn} = require('child_process'); const fs = require('fs'); const os = require('os'); const path = require('path');
const {APP, AUTH, FS} = require('./mock-firebase.js');
const w = ms => new Promise(r => setTimeout(r, ms)); let fails = 0;
const ok = (n, c, extra) => { console.log(c ? 'PASS' : 'FAIL', n, c ? '' : (extra || '')); if (!c) fails++; };
const RUOLO = process.env.RUOLO || 'titolare', OUT = process.env.OUT || '';
const D = {'utenti/u1': RUOLO === 'lavoratore' ? {email: 't@esempio.it', ruolo: 'lavoratore', workerId: 'w1'} : {email: 't@esempio.it', ruolo: RUOLO},
  'lavoratori/w1': {id: 'w1', nome: 'Mario Rossi', attivo: true}, 'impostazioni/azienda': {id: 'azienda', ragione: 'Effebi'}};
// listino finto: 40 ricambi BFT (codici 26…) e 5 Somfy
const items = [];
for (let i = 0; i < 40; i++) items.push({c: 'P' + (26000 + i), d: (i % 2 ? 'Scheda elettronica motore DEIMOS ' : 'Ingranaggio riduttore PHOBOS lungo descrizione per andare a capo nel PDF ') + i, p: 10 + i * 1.5, m: 'BFT'});
for (let i = 0; i < 5; i++) items.push({c: '9' + (1000 + i), d: 'Telecomando Somfy ' + i, p: 30, m: 'Somfy'});
items.push({c: 'P26999', d: 'Ricambio senza prezzo', p: null, m: 'BFT'});
D['listino/ricambi-1'] = {id: 'ricambi-1', fonte: 'ricambi', parte: 1, items};
D['listino/info-ricambi'] = {id: 'info-ricambi', fonte: 'ricambi', info: true, n: items.length};
// listino finto dei prodotti (separato dai ricambi)
const prod = [{c: 'D111904', d: 'DEIMOS ULTRA BT A 600 motoriduttore', p: 342, m: 'BFT'}, {c: 'P111001', d: 'Fotocellule THEA coppia', p: 89, m: 'BFT'}, {c: '1841234', d: 'Motore Somfy IXENGO', p: 410, m: 'Somfy'}, {c: '2600704', d: 'SP SCHEDA LINX MA 24V', p: 189, m: 'BFT'}, {c: '2600514', d: 'SP3500 MOTORE 380-400V', p: 7628, m: 'BFT'}, {c: '2600569', d: 'SPIRA 2X1 MAGNETIC LOOP', p: 180, m: 'BFT'}];
D['listino/prodotti-1'] = {id: 'prodotti-1', fonte: 'prodotti', parte: 1, items: prod};
D['listino/info-prodotti'] = {id: 'info-prodotti', fonte: 'prodotti', info: true, n: prod.length};
D['ordineBft/contatore'] = {anni: {[new Date().getFullYear()]: 13}};
let CH = null, seq = 0; const pend = new Map();
const send = (method, params = {}) => new Promise(res => { const id = ++seq; pend.set(id, res); CH.send(JSON.stringify({id, method, params})); });
const ev$ = async (expr) => { const r = await send('Runtime.evaluate', {expression: expr, awaitPromise: true, returnByValue: true}); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 400)); return r.result.value; };
const shot = async (file, wd, ht, mobile) => { await send('Emulation.setDeviceMetricsOverride', {width: wd, height: ht, deviceScaleFactor: 1, mobile: !!mobile}); await w(500);
  if (OUT) fs.writeFileSync(path.join(OUT, file), Buffer.from((await send('Page.captureScreenshot', {format: 'png'})).data, 'base64')); };
(async () => {
  const url = process.argv[2] || 'http://localhost:8080/index.html';
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bft-'));
  const ch = spawn(process.env.CHROME || 'google-chrome', ['--headless=new', '--no-sandbox', '--remote-debugging-port=9341', '--user-data-dir=' + dir, '--window-size=1366,900', 'about:blank'], {stdio: 'ignore'});
  let list = null; for (let i = 0; i < 50 && !list; i++) { await w(200); try { list = await (await fetch('http://127.0.0.1:9341/json/list')).json(); } catch(e){} }
  CH = new WebSocket(list.find(t => t.type === 'page').webSocketDebuggerUrl); await new Promise(r => CH.onopen = r);
  const errs = [];
  CH.onmessage = async m => { const x = JSON.parse(m.data); if (x.id && pend.has(x.id)) { pend.get(x.id)(x.result || x); pend.delete(x.id); return; }
    if (x.method === 'Runtime.exceptionThrown') errs.push(x.params.exceptionDetails.exception ? x.params.exceptionDetails.exception.description : x.params.exceptionDetails.text);
    if (x.method === 'Page.javascriptDialogOpening') send('Page.handleJavaScriptDialog', {accept: true});
    if (x.method === 'Fetch.requestPaused') { const u = x.params.request.url, f = /firebase-(app|auth|firestore)\.js/.exec(u);
      if (f) send('Fetch.fulfillRequest', {requestId: x.params.requestId, responseCode: 200, responseHeaders: [{name: 'Content-Type', value: 'application/javascript'}, {name: 'Access-Control-Allow-Origin', value: '*'}], body: Buffer.from({app: APP, auth: AUTH, firestore: FS}[f[1]]).toString('base64')});
      else if (/localhost|127\.0\.0\.1/.test(u)) send('Fetch.continueRequest', {requestId: x.params.requestId}); else send('Fetch.failRequest', {requestId: x.params.requestId, errorReason: 'BlockedByClient'}); } };
  await send('Runtime.enable'); await send('Page.enable'); await send('Network.enable'); await send('Network.setBypassServiceWorker', {bypass: true});
  await send('Fetch.enable', {patterns: [{urlPattern: '*'}]});
  // i file salvati e i link WhatsApp vengono catturati invece di essere scaricati/aperti
  await send('Page.addScriptToEvaluateOnNewDocument', {source: `window.__mock={docs:${JSON.stringify(D)},user:{uid:'u1',email:'t@esempio.it'}};window.__saved=[];window.__opened=[];
    window.open=function(){const o={location:{href:''},close(){}};window.__opened.push(o);return o;};
    const oc=HTMLAnchorElement.prototype.click;HTMLAnchorElement.prototype.click=function(){if(this.download&&this.href.startsWith('blob:')){const n=this.download;
      fetch(this.href).then(r=>r.arrayBuffer()).then(b=>{const u=new Uint8Array(b);let s='';for(let i=0;i<u.length;i+=8192)s+=String.fromCharCode.apply(null,u.subarray(i,i+8192));window.__saved.push({n,d:s});});return;}return oc.call(this);};`});
  await send('Page.navigate', {url}); await w(3000);
  if (RUOLO === 'lavoratore') {
    ok('lavoratore: niente Magazzino né pulsante', await ev$(`!document.querySelector('#menu [data-view="magazzino"]') && !document.getElementById('bftOpenBtn')`));
    ok('nessun errore JavaScript', !errs.length, JSON.stringify(errs)); console.log(fails ? fails + ' test FALLITI' : 'Tutti i test superati'); CH.close(); ch.kill(); process.exit(fails ? 1 : 0);
  }
  await ev$(`document.querySelector('#menu [data-view="magazzino"]').click()`); await w(1200);
  ok('pulsante Ordine BFT nel Magazzino', await ev$(`!!document.getElementById('bftOpenBtn')`));
  const r0 = await ev$(`__mock.reads`);
  await ev$(`document.getElementById('bftOpenBtn').click()`); await w(900);
  ok('popup aperto', await ev$(`!!document.querySelector('#bftOv:not([hidden]) .bft-win')`));
  ok('intestazione con numero provvisorio 14', /Ordine n\. 14\/\d{4} \(provvisorio\) · B\.F\.T\. SPA – Schio \(VI\)/.test(await ev$(`document.getElementById('bftSub').textContent`)), await ev$(`document.getElementById('bftSub').textContent`));
  console.log('  letture all’apertura del popup:', (await ev$(`__mock.reads`)) - r0);
  ok('pillole: BFT attiva, Somfy presente, Sotto scorta a 0', await ev$(`(()=>{const p=[...document.querySelectorAll('#bftPills .bft-pill')].map(b=>b.textContent+':'+b.getAttribute('aria-pressed'));return p.join('|')==='BFT:true|Somfy:false|★ Preferiti:false|Sotto scorta · 0:false'})()`));
  const r1 = await ev$(`__mock.reads`);
  const setIn = async (sel, v) => ev$(`(()=>{const i=document.querySelector(${JSON.stringify(sel)});i.value=${JSON.stringify(v)};i.dispatchEvent(new Event('input',{bubbles:true}));i.dispatchEvent(new Event('change',{bubbles:true}));})()`);
  const type = async v => ev$(`(()=>{const q=document.getElementById('bftQ');q.value=${JSON.stringify(v)};q.dispatchEvent(new Event('input',{bubbles:true}));return new Promise(r=>setTimeout(()=>r(document.querySelectorAll('#bftRes .bft-r').length),80))})()`);   // la ricerca si disegna al fotogramma successivo
  ok('ricerca a più parole (deimos 1 → 6 risultati: 1,11,13,15,17,19…)', (await type('deimos 1')) >= 5);
  ok('ricerca per codice', (await type('P26003')) === 1);
  ok('«SP SCHEDA…» dal listino prodotti finisce nei ricambi', (await type('2600704')) === 1);
  ok('«SP3500 MOTORE» e «SPIRA» non vanno nei ricambi', (await type('2600514')) === 0 && (await type('2600569')) === 0);
  ok('Somfy esclusi con BFT attivo', (await type('telecomando')) === 0);
  await type('');
  ok('nessuna lettura durante la ricerca', (await ev$(`__mock.reads`)) === r1);
  // aggiunta/rimozione dal catalogo
  await type('P26003'); await ev$(`document.querySelector('#bftRes .bft-r').click()`); await w(100);
  ok('riga aggiunta (spunta + tabella)', await ev$(`document.querySelector('#bftRes .bft-r').classList.contains('on') && document.querySelectorAll('#bftRows tr[data-i]').length===1`));
  await ev$(`document.querySelector('#bftRes .bft-r').click()`); await w(100);
  ok('ritocco: riga tolta', await ev$(`document.querySelectorAll('#bftRows tr[data-i]').length===0`));
  await ev$(`document.querySelector('#bftRes .bft-r').click()`); await w(100);
  // sconto dalla tendina
  await ev$(`document.querySelector('#bftRows [data-bact="scdd"]').click()`); await w(100);
  ok('tendina sconti 10-50', await ev$(`[...document.querySelectorAll('#bftMenu button')].map(b=>b.textContent).join(',')==='10 %,20 %,30 %,40 %,50 %'`));
  await ev$(`document.querySelector('#bftMenu [data-v="30"]').click()`); await w(100);
  // listino P26003 = 14,50 → netto 10,15
  ok('sconto 30% da tendina: netto 10,15', await ev$(`document.querySelector('#bftRows [data-bs="0"]').value==='30' && document.querySelector('#bftRows [data-net="0"]').textContent==='10,15'`));
  await ev$(`document.querySelector('#bftRows [data-bact="scdd"]').click()`); await w(100);
  ok('valore attivo evidenziato', await ev$(`document.querySelector('#bftMenu .on').dataset.v==='30'`));
  await ev$(`document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))`); await w(100);
  ok('Esc chiude solo la tendina', await ev$(`!document.getElementById('bftMenu') && !!document.querySelector('#bftOv:not([hidden])')`));
  await setIn('#bftRows [data-bs="0"]', '37,5'); await w(50);
  ok('sconto scritto a mano 37,5: netto 9,06', await ev$(`document.querySelector('#bftRows [data-net="0"]').textContent==='9,06'`));
  await setIn('#bftRows [data-bs="0"]', '68+20'); await w(50);
  ok('sconto a cascata 68+20 (= 74,4%): netto 3,71', await ev$(`document.querySelector('#bftRows [data-net="0"]').textContent==='3,71'`));
  await ev$(`document.querySelector('#bftRows [data-bact="qp"]').click()`); await ev$(`document.querySelector('#bftRows [data-bact="qp"]').click()`);
  ok('quantità + → 3, totale 11,13', await ev$(`document.querySelector('#bftRows [data-bq="0"]').value==='3' && document.querySelector('#bftRows [data-tot="0"]').textContent==='11,13'`));
  await ev$(`document.querySelector('#bftRows [data-bact="qm"]').click()`);
  await setIn('#bftRows [data-bq="0"]', '2,5'); await w(50);
  ok('quantità decimale 2,5 → totale 9,28', await ev$(`document.querySelector('#bftRows [data-tot="0"]').textContent==='9,28'`));
  const tot = await ev$(`document.getElementById('bftTot').innerText`);
  ok('totali: listino 36,25 · sconti 26,97 · imponibile 9,28 · IVA 2,04 · totale 11,32', /36,25/.test(tot) && /26,97/.test(tot) && /9,28/.test(tot) && /2,04/.test(tot) && /11,32/.test(tot), tot);
  await w(1200);
  ok('bozza salvata in un unico documento', await ev$(`(__mock.docs['ordineBft/bozza'].righe||[]).length===1 && __mock.docs['ordineBft/bozza'].righe[0].sc==='68+20'`));
  ok('ultimo sconto ricordato (mappa codice → sconto)', await ev$(`__mock.docs['ordineBft/impostazioni'].sconti['P26003']==='68+20'`));
  await ev$(`document.querySelector('#bftRows [data-bact="del"]').click()`); await w(50);
  await ev$(`document.querySelector('#bftRes .bft-r').click()`); await w(50);
  ok('riaggiunto: sconto già compilato', await ev$(`document.querySelector('#bftRows [data-bs="0"]').value==='68+20'`));
  // preferiti
  await ev$(`document.querySelector('#bftRes .bft-star').click()`); await type(''); await w(900);
  ok('preferito salvato e mostrato a ricerca vuota', await ev$(`__mock.docs['ordineBft/impostazioni'].pref['P26003']===true && document.querySelectorAll('#bftRes .bft-r').length===1`));
  // prezzi scritti all'italiana
  await type('P26999'); await ev$(`document.querySelector('#bftRes .bft-r').click()`); await w(50);
  await setIn('#bftRows [data-bp="1"]', '1.234,56'); await w(50);
  ok('prezzo scritto "1.234,56" letto come 1234,56', await ev$(`document.querySelector('#bftRows [data-net="1"]').textContent.replace('.','')==='1234,56'`), await ev$(`document.querySelector('#bftRows [data-net="1"]').textContent`));
  await ev$(`document.querySelector('#bftRows [data-bact="del"][data-i="1"]').click()`); await w(50);
  // dati documento salvati su Firestore
  await ev$(`document.getElementById('bftDdet').open=true`);
  await setIn('#bftOv [data-bdd="vettore"]', 'BRT'); await w(1000);
  ok('dati documento su Firestore (condivisi)', await ev$(`__mock.docs['ordineBft/impostazioni'].dd.vettore==='BRT'`));
  // 30 righe per il PDF su più pagine
  await type('P2'); await ev$(`(()=>{for(let k=0;k<29;k++){const r=document.querySelector('#bftRes .bft-r:not(.on)');if(r)r.click();}})()`); await w(100);
  ok('30 righe nell’ordine', await ev$(`document.querySelectorAll('#bftRows tr[data-i]').length`) === 30);
  await setIn('#bftNote', 'Consegna urgente in sede. Annotazione di prova.');
  await shot('popup-pc.png', 1366, 900);
  await send('Emulation.clearDeviceMetricsOverride');
  await ev$(`document.querySelector('#bftOv [data-bact="pdf"]').click()`); await w(1500);
  const pdf = await ev$(`(()=>{const s=__saved.find(x=>/\\.pdf$/.test(x.n));return s?{n:s.n,d:s.d}:null})()`);
  const y = new Date().getFullYear(), oggi = new Date().toLocaleDateString('it-IT', {day: '2-digit', month: '2-digit', year: 'numeric'}).replace(/\//g, '-');
  ok('PDF salvato con il nome giusto', pdf && pdf.n === 'Ordine ricambi BFT n.14-' + y + ' ' + oggi + '.pdf', pdf && pdf.n);
  ok('PDF valido su 2 pagine con «Segue altra pag.» e «Pagina»', pdf && pdf.d.startsWith('%PDF') && (pdf.d.match(/\/Type \/Page /g) || []).length === 2 && pdf.d.includes('Segue altra pag.') && pdf.d.includes('(2/ 2)'));
  ok('PDF con logo e dati BFT', pdf && pdf.d.includes('/DCTDecode') && pdf.d.includes('B.F.T. SPA') && pdf.d.includes('VIA LAGO DI VICO, 44') && pdf.d.includes('BRT') && pdf.d.includes('68+20'));
  if (OUT && pdf) fs.writeFileSync(path.join(OUT, pdf.n), Buffer.from(pdf.d, 'latin1'));
  ok('numero 14 assegnato con la transazione', await ev$(`__mock.docs['ordineBft/contatore'].anni['${y}']===14 && /Ordine n\\. 14\\/${y} ·/.test(document.getElementById('bftSub').textContent)`));
  ok('ordine nello storico', await ev$(`(()=>{const o=Object.keys(__mock.docs).filter(k=>k.startsWith('ordiniFornitore/'));return o.length===1&&__mock.docs[o[0]].num===14&&__mock.docs[o[0]].n===30})()`));
  await ev$(`document.querySelector('#bftOv [data-bact="pdf"]').click()`); await w(800);
  ok('ripremendo PDF lo stesso ordine (niente doppioni, stesso numero)', await ev$(`Object.keys(__mock.docs).filter(k=>k.startsWith('ordiniFornitore/')).length===1 && __mock.docs['ordineBft/contatore'].anni['${y}']===14`));
  // email
  await ev$(`document.querySelector('#bftOv [data-bact="mail"]').click()`); await w(200);
  ok('riquadro email aperto, pulsante pieno', await ev$(`!document.getElementById('bftMail').hidden && document.querySelector('#bftOv [data-bact="mail"]').getAttribute('aria-expanded')==='true'`));
  ok('oggetto predefinito', await ev$(`document.getElementById('bftMs').value`) === 'Ordine ricambi n. 14/' + y + ' – Effebi (cod. cliente F00022)');
  ok('testo predefinito con numero, data e articoli', /ordine ricambi n\. 14 del \d\d\/\d\d\/\d{4} \(30 articoli\)/.test(await ev$(`document.getElementById('bftMb').value`)));
  await shot('popup-email.png', 1366, 1100); await send('Emulation.clearDeviceMetricsOverride');
  await ev$(`(()=>{const a=document.getElementById('bftMa');a.value='ordini@bft.example';a.dispatchEvent(new Event('input',{bubbles:true}))})()`);
  await ev$(`document.querySelector('#bftOv [data-bact="eml"]').click()`); await w(1500);
  const eml = await ev$(`(()=>{const s=__saved.find(x=>/\\.eml$/.test(x.n));return s?{n:s.n,d:s.d,m:s.m}:null})()`);
  ok('file .eml scaricato', eml && eml.n === 'Ordine ricambi BFT n.14-' + y + '.eml', eml && eml.n);
  if (eml) {
    const t = eml.d;
    ok('.eml: tutte le righe con CRLF', !/[^\r]\n/.test(t));
    ok('.eml: intestazioni', /^From: info@effebiautomazioni\.it\r\nTo: ordini@bft\.example\r\nSubject: =\?UTF-8\?B\?/.test(t) && /\r\nX-Unsent: 1\r\n/.test(t) && /\r\nMIME-Version: 1\.0\r\n/.test(t) && /\r\nDate: /.test(t) && /Content-Type: multipart\/mixed; boundary=/.test(t));
    const subj = (t.match(/^Subject: ([\s\S]*?)\r\n(?! )/m) || [])[1] || '';
    const dec = subj.split(/\r\n /).map(p => Buffer.from(p.replace(/^=\?UTF-8\?B\?|\?=$/g, ''), 'base64').toString('utf8')).join('');
    ok('.eml: oggetto RFC 2047 (parole ≤ 75) decodificato giusto', dec === 'Ordine ricambi n. 14/' + y + ' – Effebi (cod. cliente F00022)' && subj.split(/\r\n /).every(p => p.length <= 75), dec);
    ok('.eml: base64 a righe di 76', t.split('\r\n').filter(l => /^[A-Za-z0-9+/=]{20,}$/.test(l)).every(l => l.length <= 76));
    const parts = t.split(/\r\n--[^\r\n]+\r\n/);
    const att = parts.find(p => /application\/pdf; name="Ordine ricambi BFT n\.14-/.test(p) && /Content-Disposition: attachment; filename="/.test(p));
    const raw = att ? Buffer.from(att.split('\r\n\r\n')[1].replace(/\r\n--[\s\S]*$/, '').replace(/\s/g, ''), 'base64') : null;
    ok('.eml: allegato PDF valido', raw && raw.slice(0, 4).toString() === '%PDF');
    const body = parts.find(p => /text\/plain; charset=UTF-8/.test(p));
    ok('.eml: testo in UTF-8 base64', body && /Effebi – Di Fares/.test(Buffer.from(body.split('\r\n\r\n')[1].replace(/\s/g, ''), 'base64').toString('utf8')));
    if (OUT) fs.writeFileSync(path.join(OUT, eml.n), Buffer.from(t, 'latin1'));
  }
  await w(900);
  ok('ultimo indirizzo email ricordato', await ev$(`__mock.docs['ordineBft/impostazioni'].emailA==='ordini@bft.example'`));
  // WhatsApp e copia
  await ev$(`document.querySelector('#bftOv [data-bact="wa"]').click()`); await w(800);
  const wa = await ev$(`(__opened[__opened.length-1]||{location:{}}).location.href`);
  ok('WhatsApp: wa.me con riepilogo', /^https:\/\/wa\.me\/\?text=/.test(wa) && decodeURIComponent(wa).includes('*Ordine ricambi BFT n. 14/' + y + '*') && decodeURIComponent(wa).includes('• 1 x P26003 – ') && decodeURIComponent(wa).includes('Note: Consegna urgente'), decodeURIComponent(wa).slice(0, 200));
  // storico
  await ev$(`document.querySelector('#bftOv [data-bact="tab"][data-tab="storico"]').click()`); await w(500);
  const sto = await ev$(`document.getElementById('bftSto').innerText`);
  ok('storico: ordine con numero, chi, articoli, totale', new RegExp('Ordine n\\. 14/' + y).test(sto) && /^t · 30 articoli/m.test(sto), sto.slice(0, 300));
  const nS = await ev$(`__saved.length`);
  await ev$(`document.querySelector('#bftSto [data-bact="opdf"]').click()`); await w(800);
  ok('PDF rigenerato dallo storico (uguale)', await ev$(`__saved.length===${nS + 1} && __saved[__saved.length-1].n===${JSON.stringify(pdf && pdf.n)} && __saved[__saved.length-1].d.length===__saved.find(x=>/\\.pdf$/.test(x.n)).d.length`));
  await shot('popup-storico.png', 1366, 700); await send('Emulation.clearDeviceMetricsOverride');
  const delBtn = await ev$(`!!document.querySelector('#bftSto [data-bact="odel"]')`);
  if (RUOLO === 'titolare') {
    await ev$(`document.querySelector('#bftSto [data-bact="odel"]').click()`); await w(200);
    ok('primo tocco: «Elimina?»', await ev$(`document.querySelector('#bftSto [data-bact="odel"]').textContent==='Elimina?'`) && await ev$(`Object.keys(__mock.docs).some(k=>k.startsWith('ordiniFornitore/'))`));
    await ev$(`document.querySelector('#bftSto [data-bact="odel"]').click()`); await w(500);
    ok('secondo tocco: eliminato', await ev$(`!Object.keys(__mock.docs).some(k=>k.startsWith('ordiniFornitore/'))`));
  } else ok('ufficio: nessun pulsante elimina', !delBtn);
  // nuovo ordine
  await ev$(`document.querySelector('#bftOv [data-bact="tab"][data-tab="nuovo"]').click()`); await w(300);
  await ev$(`document.getElementById('bftSvuota').click()`); await ev$(`document.getElementById('bftSvuota').click()`); await w(900);
  ok('Svuota ordine: bozza svuotata', await ev$(`__mock.docs['ordineBft/bozza'].righe.length===0 && __mock.docs['ordineBft/bozza'].ordId===''`));
  ok('prossimo numero 15', /Ordine n\. 15\//.test(await ev$(`document.getElementById('bftSub').textContent`)));
  // bozza condivisa: modifica "da un altro utente"
  await ev$(`__mock.docs['ordineBft/bozza']={righe:[{c:'P26010',d:'Da altro PC',p:25,q:2,sc:'10'}],note:'',num:'',data:'',ordId:'',t:0};__mock.touch()`); await w(400);
  ok('bozza aggiornata in tempo reale', await ev$(`document.querySelectorAll('#bftRows tr[data-i]').length===1 && document.querySelector('#bftRows').innerText.includes('Da altro PC')`));
  // Ricambi / Prodotti separati
  ok('selettore Ricambi attivo', await ev$(`document.querySelector('#bftOv [data-bact="tipo"][data-v="ricambi"]').getAttribute('aria-pressed')==='true'`));
  await ev$(`document.querySelector('#bftOv [data-bact="tipo"][data-v="prodotti"]').click()`); await w(600);
  ok('prodotti: titolo e numerazione propria (n. 1)', await ev$(`document.getElementById('bftTitle').textContent==='Ordine prodotti BFT'`) && /Ordine n\. 1\//.test(await ev$(`document.getElementById('bftSub').textContent`)));
  ok('prodotti: ordine vuoto (bozza separata)', await ev$(`document.querySelectorAll('#bftRows tr[data-i]').length===0`));
  ok('prodotti: catalogo solo prodotti', (await type('deimos')) === 1 && (await type('P26003')) === 0);
  ok('prodotti: «SP SCHEDA…» non c’è più, «SP3500 MOTORE» e «SPIRA» sì', (await type('2600704')) === 0 && (await type('2600514')) === 1 && (await type('2600569')) === 1);
  await type('D111904'); await ev$(`document.querySelector('#bftRes .bft-r').click()`); await w(100);
  await setIn('#bftRows [data-bs="0"]', '50'); await w(50);
  ok('prodotti: netto 171,00', await ev$(`document.querySelector('#bftRows [data-net="0"]').textContent==='171,00'`));
  await ev$(`document.getElementById('bftDdet').open=true`); await w(50);
  ok('prodotti: dati documento separati (vettore vuoto)', await ev$(`document.querySelector('#bftOv [data-bdd="vettore"]').value===''`));
  await setIn('#bftOv [data-bdd="vettore"]', 'SDA'); await w(1300);
  ok('prodotti: salvati in bozza-prodotti e impostazioni-prodotti', await ev$(`__mock.docs['ordineBft/bozza-prodotti'].righe[0].c==='D111904' && __mock.docs['ordineBft/impostazioni-prodotti'].dd.vettore==='SDA' && __mock.docs['ordineBft/impostazioni'].dd.vettore==='BRT' && __mock.docs['ordineBft/bozza'].righe[0].c==='P26010'`));
  const nP = await ev$(`__saved.length`);
  await ev$(`document.querySelector('#bftOv [data-bact="pdf"]').click()`); await w(1500);
  const pp = await ev$(`(()=>{const s=__saved[${nP}];return s?{n:s.n,d:s.d}:null})()`);
  ok('prodotti: PDF «Ordine prodotti BFT n.1»', pp && pp.n === 'Ordine prodotti BFT n.1-' + y + ' ' + oggi + '.pdf' && pp.d.startsWith('%PDF'), pp && pp.n);
  ok('prodotti: contatore proprio e ordine con tipo', await ev$(`__mock.docs['ordineBft/contatore-prodotti'].anni[${y}]===1 && Object.keys(__mock.docs).some(k=>k.startsWith('ordiniFornitore/')&&__mock.docs[k].tipo==='prodotti'&&__mock.docs[k].num===1)`));
  await ev$(`document.querySelector('#bftOv [data-bact="tab"][data-tab="storico"]').click()`); await w(500);
  const stoP = await ev$(`document.getElementById('bftSto').innerText`);
  ok('prodotti: storico solo prodotti', new RegExp('Ordine n\\. 1/' + y).test(stoP) && !/Ordine n\. 14\//.test(stoP), stoP.slice(0, 200));
  await ev$(`document.querySelector('#bftOv [data-bact="tab"][data-tab="nuovo"]').click()`); await w(200);
  await ev$(`document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))`); await w(200);
  await ev$(`document.getElementById('bftOpenBtn').click()`); await w(700);
  ok('riaperto: ricorda Prodotti', await ev$(`document.getElementById('bftTitle').textContent==='Ordine prodotti BFT' && document.querySelectorAll('#bftRows tr[data-i]').length===1`));
  await ev$(`document.querySelector('#bftOv [data-bact="tipo"][data-v="ricambi"]').click()`); await w(600);
  ok('di nuovo Ricambi: bozza ricambi e numero 15', await ev$(`document.querySelector('#bftRows').innerText.includes('Da altro PC')`) && /Ordine n\. 15\//.test(await ev$(`document.getElementById('bftSub').textContent`)));
  // telefono
  await ev$(`document.getElementById('bftDdet').open=false`);
  await shot('popup-telefono.png', 390, 844, true);
  ok('telefono: popup a tutto schermo', await ev$(`document.querySelector('.bft-win').getBoundingClientRect().width===innerWidth`));
  await send('Emulation.clearDeviceMetricsOverride');
  await ev$(`document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))`); await w(200);
  ok('Esc chiude il popup', await ev$(`document.getElementById('bftOv').hidden`));
  const subsLeft = await ev$(`[...__mock.subs].filter(s=>s.r.c==='ordineBft'||s.r.c==='ordiniFornitore').length`);
  ok('ascoltatori chiusi a popup chiuso', subsLeft === 0, String(subsLeft));
  ok('nessun errore JavaScript', !errs.length, JSON.stringify(errs));
  console.log(fails ? fails + ' test FALLITI' : 'Tutti i test superati'); CH.close(); ch.kill(); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
