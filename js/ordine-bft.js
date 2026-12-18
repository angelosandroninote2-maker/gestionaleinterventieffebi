/* Ordine ricambi/prodotti BFT (popup dal Magazzino, solo titolare e ufficio). */
'use strict';
/* ---------- Ordine ricambi BFT (popup dal Magazzino; solo titolare e ufficio) ----------
   Dati: ordineBft/bozza (ordine in preparazione, condiviso), ordineBft/impostazioni (dati documento, ultimi sconti,
   preferiti, ultimo indirizzo email), ordineBft/contatore (numero progressivo per anno), ordiniFornitore/{id} (storico).
   Il catalogo è il listino già in memoria (listArr): la ricerca non fa letture. Gli ascoltatori sono attivi solo a popup aperto. */
ICONS.cart = '<circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M2 3h3l2.6 12.2a2 2 0 0 0 2 1.6h8.2a2 2 0 0 0 2-1.5L21.5 8H6.2"/>';
ICONS.mail = '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-10 6L2 7"/>';
const BFT_DITTA = {tag: ['SISTEMI DI APERTURA AUTOMATICI', 'RIVENDITA AUTORIZZATA BFT', 'IMPIANTI DI SICUREZZA SICURIT', 'PORTONI SEZIONALI BREDA'], nome: 'Di Fares & C. s.r.l.',
  righe: ['Via I° Maggio, 12-14-16', '63076 MONTEPRANDONE AP', 'Tel: 0735701145 Fax: 0735704371', 'e-mail: info@effebiautomazioni.it', 'URL: www.effebiautomazioni.it', 'C.C.I.A.A. AP R.E.A. n. 105647', 'C.F./P.IVA/Registro imprese AP: 00988590444', 'Capitale Sociale € 20.000,00 i.v.'],
  iban: 'IBAN: IT 95W0847469572000000001604'};
const BFT_DEST = {n: 'B.F.T. SPA', v: 'VIA LAGO DI VICO, 44', c: '36015 SCHIO', p: 'VI'};
const BFT_FROM = 'info@effebiautomazioni.it';
/* dati documento: [chiave, etichetta, valore predefinito]. "num" e "data" appartengono al singolo ordine (bozza), il resto è condiviso */
const BFT_MAIN = [['cc', 'Codice cliente', 'F00022'], ['pag', 'Pagamento', 'Ri.b 90/120gg fm +10'], ['mag', 'Magazzino', 'MC'], ['num', 'Numero', ''], ['data', 'Data (vuota = oggi)', ''], ['vettore', 'Vettore', '']];
const BFT_ALTRI = [['piva', 'P.IVA / Cod. fiscale', 'IT-00867710246'], ['tel', 'Telefono fornitore', '0445-696511'], ['val', 'Valuta', 'EURO'], ['dataev', 'Data evasione', ''], ['banca', 'Banca di appoggio', ''], ['agente', 'Agente', ''],
  ['rifordine', 'Riferimento ordine', ''], ['nsrif', 'Ns. riferimento', ''], ['vsrif', 'Vs. riferimento', ''], ['trasp', 'Trasporto a cura', ''], ['porto', 'Porto', ''], ['spesetr', 'Spese trasporto €', ''],
  ['altresp', 'Altre spese €', ''], ['bolli', 'Bolli €', ''], ['omaggio', 'Omaggio €', ''], ['um', 'U.M. righe', 'N.'], ['wa', 'WhatsApp BFT (numero)', '']];
const BFT_DEF = Object.fromEntries(BFT_MAIN.concat(BFT_ALTRI).map(f => [f[0], f[2]]));
const BFT_MAX = 50;
const bft = {open: false, tab: 'nuovo', tipo: 'ricambi', q: '', marca: 'BFT', fav: false, basso: false,
  righe: [], note: '', num: '', data: '', ordId: '', t: 0,
  cfg: {dd: {}, sconti: {}, pref: {}, emailA: ''}, cont: {}, ordini: [], ordLoaded: false,
  unsub: [], unsubOrd: null, saveT: 0, cfgT: 0, cfgPend: null, menuI: -1,
  mailOpen: false, mail: null, armed: '', armT: 0, busy: false, idx: null, idxSrc: null, ddOpen: false};
/* Ricambi e Prodotti sono separati (come nella vecchia app): bozza, dati documento, sconti, preferiti e numerazione propri.
   I ricambi usano i documenti storici (bozza, impostazioni, contatore); i prodotti gli stessi nomi con "-prodotti". */
const BFT_TIPI = {ricambi: {nome: 'ricambi', uno: 'ricambio'}, prodotti: {nome: 'prodotti', uno: 'prodotto'}};
const bftT = t => (t || bft.tipo) === 'prodotti' ? 'prodotti' : 'ricambi';
const bftRef = n => fb.doc(fb.db, 'ordineBft', bftT() === 'ricambi' ? n : n + '-prodotti');
const BFT_TIPO_KEY = 'effebi.bftTipo';
const bftErr = e => { logErr('Ordine BFT: ' + ((e && (e.code || e.message)) || e), 'salvataggio'); toast(e && e.code === 'permission-denied' ? 'Permesso negato: vanno aggiornate le regole dell’archivio (Ordine BFT).' : 'Ordine BFT: salvataggio non riuscito.'); };
/* numeri scritti all'italiana: "1.234,56" = 1234.56; "12,5" = 12.5; "1.234" = 1234 */
function bftNum(v){
  if (typeof v === 'number') return isFinite(v) ? v : 0;
  let s = String(v == null ? '' : v).trim().replace(/[\s€]/g, '');
  if (!s) return 0;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  const n = parseFloat(s); return isFinite(n) ? n : 0;
}
/* sconto: "45", "37,5" o a cascata "68+20" (= 74,4%). Restituisce la parte di prezzo che resta (0..1) */
const bftScF = sc => String(sc == null ? '' : sc).split('+').reduce((f, x) => x.trim() ? f * (1 - Math.min(100, Math.max(0, bftNum(x))) / 100) : f, 1);
const bftScPct = sc => Math.round((1 - bftScF(sc)) * 10000) / 100;
const bftNetto = r => round2((Number(r.p) || 0) * bftScF(r.sc));
const bftRigaTot = r => round2(bftNum(r.q) * bftNetto(r));
const bftDD = () => Object.assign({}, BFT_DEF, bft.cfg.dd || {});
function bftCalc(righe, dd){
  let L = 0, N = 0;
  righe.forEach(r => { L += round2(bftNum(r.q) * (Number(r.p) || 0)); N += bftRigaTot(r); });
  L = round2(L); N = round2(N);
  const sp = round2(bftNum(dd.spesetr) + bftNum(dd.altresp) + bftNum(dd.bolli));
  const imp = round2(N + sp), iva = round2(imp * 0.22);
  return {L, sc: round2(L - N), N, sp, imp, iva, tot: round2(imp + iva)};
}
const bftQf = x => { const v = bftNum(x); return Number.isInteger(v) ? String(v) : String(v).replace('.', ','); };
const bftDmy = isoD => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoD || ''); return m ? m[3] + '/' + m[2] + '/' + m[1] : (isoD || ''); };
const bftDataIso = () => /^\d{4}-\d{2}-\d{2}$/.test(bft.data || '') ? bft.data : todayISO();
const bftAnno = () => Number(bftDataIso().slice(0, 4));
const bftNumShow = () => bft.num ? String(bft.num) : String((Number(bft.cont[bftAnno()]) || 0) + 1);
const bftPdfName = (num, anno, dataIso, tipo) => 'Ordine ' + bftT(tipo) + ' BFT n.' + num + '-' + anno + ' ' + bftDmy(dataIso).replace(/\//g, '-') + '.pdf';
function bftMsg(righe, note, num, anno, dataIso, tipo){
  const l = righe.map(r => '• ' + bftQf(r.q) + ' x ' + r.c + (r.d ? ' – ' + r.d : ''));
  return '*Ordine ' + bftT(tipo) + ' BFT n. ' + num + '/' + anno + '* (' + bftDmy(dataIso) + ')\n\n' + l.join('\n') + (String(note || '').trim() ? '\n\nNote: ' + String(note).trim() : '');
}
const bftWaTel = () => { let n = String(bftDD().wa || '').replace(/\D/g, '').replace(/^00/, ''); if (n.length === 10 && n[0] === '3') n = '39' + n; return n; };

/* ---- apertura / chiusura ---- */
function bftOpen(o){
  if (!canWrite) return;
  if (!usingDb || !fb) { toast('L’ordine BFT richiede la connessione all’archivio.'); return; }
  ensureMagData();
  bft.open = true; bft.tab = 'nuovo'; bft.mailOpen = false; bft.menuI = -1; bft.basso = !!(o && o.basso);
  try { const t = localStorage.getItem(BFT_TIPO_KEY); if (t && t !== bft.tipo) { bftReset(); bft.tipo = bftT(t); } } catch(e){}
  if (bft.basso) { bft.q = ''; const altro = bftT() === 'ricambi' ? 'prodotti' : 'ricambi';   // dall'Inventario: si apre sul tipo che ha articoli sotto scorta
    if (!bftBassi().length && bftBassi(altro).length) { bftReset(); bft.tipo = altro; } }
  let ov = $('#bftOv');
  if (!ov) { ov = document.createElement('div'); ov.id = 'bftOv'; ov.className = 'bft-ov'; document.body.appendChild(ov); bftWire(ov); }
  ov.hidden = false;
  ov.innerHTML = `<div class="bft-win" role="dialog" aria-modal="true" aria-labelledby="bftTitle">
    <header class="bft-hd"><span class="bft-hic">${ic('cart', 19)}</span><div class="bft-ht"><h2 id="bftTitle">Ordine ${bftT()} BFT</h2><small id="bftSub"></small></div>
      <div class="bft-tipo" role="group" aria-label="Ricambi o prodotti"><button data-bact="tipo" data-v="ricambi">Ricambi</button><button data-bact="tipo" data-v="prodotti">Prodotti</button></div>
      <div class="bft-tabs" role="tablist"><button role="tab" data-bact="tab" data-tab="nuovo">Nuovo ordine</button><button role="tab" data-bact="tab" data-tab="storico">Storico ordini</button></div>
      <button class="bft-x" data-bact="close" aria-label="Chiudi" title="Chiudi (Esc)">${ic('x', 18)}</button></header>
    <div class="bft-body" id="bftBody"></div></div>`;
  document.body.style.overflow = 'hidden';
  bftSubs(); bftShow(); bftHold = true;
}
/* con la pagina in pausa, l'unica cosa da seguire è il catalogo (listino arrivato o reimportato) */
function bftHoldTick(){ if (bft.open && bft.tab === 'nuovo' && (bft.idxSrc !== listArr || bft.basso)) { bftPills(); bftRes(); } }
function bftSubs(){
  bftUnsub();
  bft.unsub.push(fb.onSnapshot(bftRef('bozza'), s => {
    if (s.metadata && s.metadata.hasPendingWrites) return;      // è la nostra scrittura: lo stato locale è già aggiornato
    if (bft.saveT) return;                                       // abbiamo modifiche non ancora salvate: vincono quelle
    const x = s.exists() ? s.data() : {};
    if (bftSig([x.righe || [], x.note || '', x.num || '', x.data || '', x.ordId || '', x.t || 0]) === bftSig()) return;   // niente di nuovo
    bft.righe = Array.isArray(x.righe) ? x.righe : []; bft.note = x.note || ''; bft.num = x.num || ''; bft.data = x.data || ''; bft.ordId = x.ordId || ''; bft.t = x.t || 0;
    if (bft.open && bft.tab === 'nuovo') bftRemoteRefresh();
  }, fbSnapErr));
  bft.unsub.push(fb.onSnapshot(bftRef('impostazioni'), s => {
    if ((s.metadata && s.metadata.hasPendingWrites) || bft.cfgT) return;
    const x = s.exists() ? s.data() : {};
    bft.cfg = {dd: x.dd || {}, sconti: x.sconti || {}, pref: x.pref || {}, emailA: x.emailA || ''};
    if (bft.open && bft.tab === 'nuovo') { bftFillDD(); bftRes(); bftTot(); }
  }, fbSnapErr));
  bft.unsub.push(fb.onSnapshot(bftRef('contatore'), s => { bft.cont = (s.exists() && s.data().anni) || {}; bftHead(); }, fbSnapErr));
}
const bftSig = a => JSON.stringify(a || [bft.righe, bft.note, bft.num, bft.data, bft.ordId, bft.t]);
function bftUnsub(){
  bft.unsub.forEach(u => { try { u(); } catch(e){} }); bft.unsub = [];
  if (bft.unsubOrd) { try { bft.unsubOrd(); } catch(e){} bft.unsubOrd = null; } bft.ordLoaded = false;
}
function bftClose(){
  if (!bft.open) return;
  bftFlush(); bftCfgFlush();
  bft.open = false; bftMenuClose(); bftUnsub();
  const ov = $('#bftOv'); if (ov) { ov.hidden = true; ov.innerHTML = ''; }
  document.body.style.overflow = '';
  bftHold = false; if (bftHoldPend) { bftHoldPend = false; render(); }
  const b = $('#bftOpenBtn'); if (b) b.focus();
}
function bftShow(){
  const ov = $('#bftOv'); if (!ov) return;
  ov.querySelectorAll('[data-bact="tab"]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === bft.tab)));
  ov.querySelectorAll('[data-bact="tipo"]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === bftT())));
  ov.querySelector('.bft-win').classList.toggle('prod', bftT() === 'prodotti');
  const tt = $('#bftTitle'); if (tt) tt.textContent = 'Ordine ' + bftT() + ' BFT';
  bftMenuClose(); bftHead();
  const body = $('#bftBody');
  if (bft.tab === 'storico') {
    body.innerHTML = '<div class="bft-sto" id="bftSto"></div>';
    if (!bft.unsubOrd) bft.unsubOrd = fb.onSnapshot(fb.query(fb.collection(fb.db, 'ordiniFornitore'), fb.orderBy('t', 'desc'), fb.limit(100)), s => {
      bft.ordiniTutti = s.docs.map(d => Object.assign({id: d.id}, d.data())); bft.ordLoaded = true; bftSto(); }, fbSnapErr);
    bftSto(); return;
  }
  body.innerHTML = `<div class="bft-cols">
    <aside class="bft-cat"><input type="search" id="bftQ" placeholder="Cerca nei ${bftT()} Somfy/BFT" aria-label="Cerca nel listino ${bftT()} Somfy/BFT (codice o descrizione)" autocomplete="off" value="${esc(bft.q)}">
      <div class="bft-pills" id="bftPills"></div><div class="bft-res" id="bftRes"></div></aside>
    <section class="bft-ord"><h3 id="bftN"></h3>
      <div class="bft-tw"><table class="bft-tb"><thead><tr><th>Articolo</th><th>Quantità</th><th class="n">Listino €</th><th>Sconto</th><th class="n">Netto cad. €</th><th class="n">Totale</th><th></th></tr></thead><tbody id="bftRows"></tbody></table></div>
      <details class="bft-ddet" id="bftDdet"${bft.ddOpen ? ' open' : ''}><summary>Dati documento</summary>
        <div class="bft-g6">${BFT_MAIN.map(bftField).join('')}</div>
        <details class="bft-altri"><summary>Altri dati</summary><div class="bft-g6">${BFT_ALTRI.map(bftField).join('')}</div></details></details>
      <div class="bft-low"><label class="bft-note">Annotazioni (vanno nel PDF)<textarea id="bftNote" rows="3" placeholder="Annotazioni e variazioni (facoltativo)">${esc(bft.note)}</textarea></label><div class="bft-tot" id="bftTot"></div></div>
      <div class="bft-acts"><button class="bft-b ghost" data-bact="svuota" id="bftSvuota" title="Svuota l’ordine e ricomincia da capo">${ic('trash', 15)}Svuota ordine</button><span class="sp"></span>
        <button class="bft-b red" data-bact="pdf">${ic('download', 15)}PDF</button>
        <button class="bft-b dark" data-bact="mail" aria-expanded="${bft.mailOpen}">${ic('mail', 15)}Email</button>
        <button class="bft-b wa" data-bact="wa">${ic('chat', 15)}WhatsApp</button>
        <button class="bft-b" data-bact="copy">${ic('copy', 15)}Copia testo</button></div>
      <div class="bft-mail" id="bftMail" hidden></div></section></div>`;
  bftFillDD(); bftPills(); bftRes(); bftRows(); bftTot(); bftMailRender();
  setTimeout(() => { const q = $('#bftQ'); if (q && matchMedia('(pointer:fine)').matches) q.focus(); }, 0);
}
function bftField(f){
  const k = f[0], type = k === 'data' ? 'date' : 'text';
  const ph = k === 'num' ? 'automatico' : f[2];
  return `<label>${esc(f[1])}<input type="${type}" data-bdd="${k}" ${k === 'num' ? 'inputmode="numeric" ' : ''}placeholder="${esc(ph)}" autocomplete="off"></label>`;
}
function bftFillDD(){
  const D = bftDD();
  document.querySelectorAll('#bftOv [data-bdd]').forEach(i => {
    if (document.activeElement === i) return;
    const k = i.dataset.bdd;
    i.value = k === 'num' ? (bft.num || '') : k === 'data' ? (bft.data || '') : (D[k] == null ? '' : D[k]);
    if (k === 'num') i.placeholder = 'automatico (' + bftNumShow() + ')';
  });
}
function bftHead(){
  const s = $('#bftSub'); if (!s) return;
  s.textContent = 'Ordine n. ' + bftNumShow() + '/' + bftAnno() + (bft.ordId ? '' : ' (provvisorio)') + ' · B.F.T. SPA – Schio (VI)';
  const n = document.querySelector('#bftOv [data-bdd="num"]'); if (n && !bft.num) n.placeholder = 'automatico (' + bftNumShow() + ')';
}
function bftRemoteRefresh(){
  const a = document.activeElement, inRows = a && a.closest && a.closest('#bftRows');
  if (!inRows) bftRows();
  const n = $('#bftNote'); if (n && a !== n) n.value = bft.note;
  bftFillDD(); bftRes(); bftTot(); bftHead(); bftMailRender(true);
}
function bftKill(){   // uscita dall'account: chiude senza salvare (i permessi non ci sono più)
  clearTimeout(bft.saveT); clearTimeout(bft.cfgT); bft.saveT = 0; bft.cfgT = 0; bft.cfgPend = null;
  if (bft.open) bftClose();
  bftReset(); bft.ordini = []; bft.ordiniTutti = [];
}
/* dati del tipo in uso (ricambi o prodotti) azzerati: si ricaricano dai documenti del nuovo tipo */
function bftReset(){
  bft.righe = []; bft.note = ''; bft.num = ''; bft.data = ''; bft.ordId = ''; bft.t = 0; bft.cfg = {dd: {}, sconti: {}, pref: {}, emailA: ''}; bft.cont = {}; bft.mail = null; bft.mailOpen = false;
}
function bftSetTipo(t){
  t = bftT(t); if (t === bft.tipo) return;
  bftFlush(); bftCfgFlush(); bftMenuClose();
  bftUnsub(); bftReset(); bft.tipo = t; bft.q = ''; bft.armed = '';
  try { localStorage.setItem(BFT_TIPO_KEY, t); } catch(e){}
  bftSubs(); bftShow();
}

/* ---- catalogo ---- */
/* testo per la ricerca: minuscolo e senza accenti (come norm, ma su tutta la stringa: molto più veloce) */
const bftNorm = s => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/* indice del catalogo diviso per tipo (ricambi / prodotti), calcolato una volta per ogni versione del listino:
   per ogni articolo testo di ricerca e pezzi di HTML già pronti, così ogni tasto premuto costa poco */
function bftIndex(){
  if (bft.idxSrc === listArr && bft.idx) return bft.idx[bftT()];
  const by = {ricambi: [], prodotti: []};
  listArr.forEach(L => { const e = esc(L.c);
    by[(L.f || 'prodotti') === 'ricambi' ? 'ricambi' : 'prodotti'].push({L, k: bftNorm(L.c + ' ' + L.d), e,
      h: `<span class="bft-rt"><b>${e}</b><small>${esc(L.d)}</small></span><span class="bft-rp">${L.p !== null ? esc(fmtNum(L.p)) : '—'}</span>`}); });
  bft.idxSrc = listArr; bft.idx = by; return by[bftT()];
}
const bftResRow = (x, on, f) => `<div class="bft-r${on ? ' on' : ''}" role="checkbox" aria-checked="${on}" tabindex="0" data-bact="tog" data-c="${x.e}"><span class="bft-ck">${on ? '✓' : ''}</span>${x.h}`
  + `<button class="bft-star${f ? ' on' : ''}" data-bact="star" data-c="${x.e}" aria-label="${f ? 'Togli dai preferiti' : 'Aggiungi ai preferiti'}" title="${f ? 'Togli dai preferiti' : 'Aggiungi ai preferiti'}">${f ? '★' : '☆'}</button></div>`;
/* aggiorna solo la riga del catalogo toccata (spunta e stella), senza ridisegnare l'elenco */
function bftResMark(c){
  if (bft.basso) { bftRes(); return; }
  const n = document.querySelector('#bftRes .bft-r[data-c="' + CSS.escape(c) + '"]'); if (!n) return;
  const on = bft.righe.some(r => r.c === c), f = !!(bft.cfg.pref || {})[c];
  n.classList.toggle('on', on); n.setAttribute('aria-checked', String(on)); n.firstElementChild.textContent = on ? '✓' : '';
  const st = n.querySelector('.bft-star'); if (st) { st.classList.toggle('on', f); st.textContent = f ? '★' : '☆'; const t = f ? 'Togli dai preferiti' : 'Aggiungi ai preferiti'; st.title = t; st.setAttribute('aria-label', t); }
}
/* ricerca mentre scrivi: un solo aggiornamento per fotogramma anche se i tasti arrivano più veloci */
let bftResRaf = 0;
function bftResSoon(){ if (!bftResRaf) bftResRaf = requestAnimationFrame(() => { bftResRaf = 0; bftRes(); }); }
function bftPills(){
  const p = $('#bftPills'); if (!p) return;
  const hasSomfy = listArr.some(L => L.m === 'Somfy' && (L.f || 'prodotti') === bftT());
  if (!hasSomfy && bft.marca === 'Somfy') bft.marca = 'BFT';
  const pill = (act, val, label, on) => `<button class="bft-pill" data-bact="${act}" data-v="${val}" aria-pressed="${on}">${label}</button>`;
  const nb = bftBassi().length;
  p.innerHTML = pill('marca', 'BFT', 'BFT', !bft.basso && bft.marca === 'BFT') + (hasSomfy ? pill('marca', 'Somfy', 'Somfy', !bft.basso && bft.marca === 'Somfy') : '') + pill('fav', '1', '★ Preferiti', !bft.basso && bft.fav)
    + `<button class="bft-pill low" data-bact="basso" aria-pressed="${bft.basso}" title="Articoli BFT del magazzino arrivati alla scorta minima">Sotto scorta · ${nb}</button>`;
}
/* ---- «Sotto scorta»: articoli BFT del magazzino arrivati alla scorta minima (i Somfy non si ordinano a BFT).
   Ricambi o prodotti secondo il listino del codice; senza codice di listino compaiono in tutti e due ma non si aggiungono. */
function bftBassi(tipo){
  const t = bftT(tipo);
  return sottoScortaList().map(a => ({a, L: a.codice ? listMap[normCode(a.codice)] || null : null}))
    .filter(({a, L}) => (L ? L.m : a.marca) === 'BFT' && (!L || ((L.f || 'prodotti') === 'ricambi' ? 'ricambi' : 'prodotti') === t))
    .sort((x, y) => artNome(x.a).localeCompare(artNome(y.a)));
}
function bftBassiVis(){
  const words = bftNorm(bft.q).split(/\s+/).filter(Boolean);
  return bftBassi().filter(({a, L}) => { const k = bftNorm([a.codice, artNome(a), L ? L.d : ''].join(' ')); return words.every(w => k.includes(w)); });
}
function bftResBasso(box){
  const l = bftBassiVis(), inOrd = new Set(bft.righe.map(r => r.c));
  if (!l.length) { box.innerHTML = `<p class="bft-hint">${bft.q.trim() ? 'Nessun articolo trovato.' : 'Nessun articolo BFT sotto scorta tra i ' + bftT() + '. La scorta minima si imposta in Magazzino → Inventario → «Imposta scorte».'}</p>`; return; }
  const nAdd = new Set(l.filter(x => x.L && !inOrd.has(x.L.c)).map(x => x.L.c)).size;
  box.innerHTML = `<div class="bft-lowbar"><span>${bftT() === 'ricambi' ? 'Ricambi' : 'Prodotti'} BFT sotto scorta in magazzino</span><button class="bft-b red" data-bact="addall"${nAdd ? '' : ' disabled'}>${ic('plus', 14)}Aggiungi tutti (${nAdd})</button></div>`
    + l.map(({a, L}) => {
      const k = ppcOf(a), lq = `<span class="bft-lq">${esc(pzBu(stockOf(a), k))} · minimo ${minOf(a)} pz${k > 1 ? ' · bustina x' + k : ''}</span>`;
      if (!L) return `<div class="bft-r na" aria-disabled="true"><span class="bft-ck"></span><span class="bft-rt"><b>${esc(a.codice || artNome(a))}</b><small>${esc(artNome(a))}</small>${lq}<span class="bft-why">${a.codice ? 'Il codice ' + esc(a.codice) + ' non è nel listino BFT: non si può ordinare da qui.' : 'Senza codice di listino: non si può ordinare da qui. Mettigli il codice BFT nella scheda articolo.'}</span></span></div>`;
      const on = inOrd.has(L.c), q = bftPropConf(a);
      return `<div class="bft-r${on ? ' on' : ''}" role="checkbox" aria-checked="${on}" tabindex="0" data-bact="tog" data-c="${esc(L.c)}" data-q="${q}"><span class="bft-ck">${on ? '✓' : ''}</span><span class="bft-rt"><b>${esc(L.c)}</b><small>${esc(L.d || artNome(a))}</small>${lq}</span>`
        + `<span class="bft-pq">${on ? '<span class="bft-in">già nell’ordine</span>' : (k > 1 ? '+' + buTxt(q) + '<small>' + q * k + ' pz · ' : '+' + q + '<small>') + (rioOf(a) ? 'da riordinare' : 'per il minimo') + '</small>'}</span></div>`;
    }).join('');
}
/* quantità da ordinare: la scorta è in pezzi, il listino BFT vende la bustina → bustine arrotondate per eccesso */
const bftPropConf = a => { const k = ppcOf(a), q = riordinoProp(a); return k > 1 ? Math.max(1, Math.ceil(q / k)) : q; };
const bftBuTxt = r => { const k = ppcCod(r.c), q = Number(r.q) || 0; return k > 1 ? buTxt(q).replace(/^(\d+(?:\.\d+)?)/, m => bftQf(Number(m))) + ' (' + bftQf(round2(q * k)) + ' pz)' : ''; };
/* «Aggiungi tutti»: quelli mostrati e non ancora nell'ordine, con la quantità proposta */
function bftAddAll(){
  const inOrd = new Set(bft.righe.map(r => r.c)); let n = 0;
  bftBassiVis().forEach(({a, L}) => { if (!L || inOrd.has(L.c)) return; inOrd.add(L.c); const sc = (bft.cfg.sconti || {})[L.c];
    bft.righe.push({c: L.c, d: L.d || '', p: L.p, q: bftPropConf(a), sc: sc == null ? '' : String(sc)}); n++; });
  if (!n) { toast('Sono già tutti nell’ordine.'); return; }
  bftChanged(true); toast(n === 1 ? 'Aggiunto 1 articolo all’ordine.' : 'Aggiunti ' + n + ' articoli all’ordine.');
}
function bftRes(){
  const box = $('#bftRes'); if (!box) return;
  if (bftResRaf) { cancelAnimationFrame(bftResRaf); bftResRaf = 0; }
  if (!listArr.length) { box.innerHTML = `<p class="bft-hint">${lstLoaded ? 'Il catalogo è vuoto: il titolare importa i listini da Magazzino → Inventario → Listini.' : 'Carico il catalogo…'}</p>`; return; }
  if (bft.basso) { bftResBasso(box); return; }
  const idx = bftIndex(), words = bftNorm(bft.q).split(/\s+/).filter(Boolean), pref = bft.cfg.pref || {}, inOrd = new Set(bft.righe.map(r => r.c));
  const out = [], nw = words.length, solo = bft.fav || !nw, marca = bft.marca; let tot = 0;
  for (let i = 0; i < idx.length; i++) {
    const x = idx[i];
    if (marca && x.L.m !== marca) continue;
    if (solo && !pref[x.L.c]) continue;
    if (nw) { let ok = true; for (let k = 0; k < nw; k++) if (!x.k.includes(words[k])) { ok = false; break; } if (!ok) continue; }
    tot++; if (out.length < BFT_MAX) out.push(x);
  }
  if (!out.length) {
    box.innerHTML = `<p class="bft-hint">${nw ? 'Nessun articolo trovato.' : bft.fav ? 'Nessun preferito: tocca la ☆ accanto a un articolo per aggiungerlo.' : 'Scrivi un codice o una descrizione per cercare tra ' + idx.length + ' ' + bftT() + ' (più parole = devono esserci tutte). Con la ☆ fissi qui quelli che usi spesso.'}</p>`;
    return;
  }
  box.innerHTML = out.map(x => bftResRow(x, inOrd.has(x.L.c), !!pref[x.L.c])).join('')
    + (tot > BFT_MAX ? `<p class="bft-hint">Mostrati ${BFT_MAX} di ${tot}: scrivi di più per restringere.</p>` : '');
}
function bftToggle(c, q){
  const i = bft.righe.findIndex(r => r.c === c);
  if (i >= 0) bft.righe.splice(i, 1);
  else { const L = listMap[c]; if (!L) return; const sc = (bft.cfg.sconti || {})[c];
    bft.righe.push({c: L.c, d: L.d || '', p: L.p, q: Math.max(1, parseInt(q, 10) || 1), sc: sc == null ? '' : String(sc)});
    const tb = $('#bftRows'), n = bft.righe.length;
    if (tb && n > 1 && tb.querySelector('tr[data-i]')) { tb.insertAdjacentHTML('beforeend', bftRowHtml(bft.righe[n - 1], n - 1)); const h = $('#bftN'); if (h) h.textContent = 'Righe ordine · ' + n + ' articoli'; bftResMark(c); bftChanged(); return; } }
  bftRows(); bftResMark(c); bftChanged();
}
function bftStar(c){
  const pref = bft.cfg.pref = bft.cfg.pref || {}, on = !pref[c];
  if (on) pref[c] = true; else delete pref[c];
  bftCfgSet('pref', c, on ? true : fb.deleteField());
  if (!on && (bft.fav || !bft.q.trim())) bftRes(); else bftResMark(c);   // tolta dai preferiti mentre si vedono solo i preferiti: sparisce dall'elenco
}

/* ---- righe ordine ---- */
const bftRowHtml = (r, i) => `<tr data-i="${i}">
    <td class="bft-art"><b>${esc(r.c)}</b><small>${esc(r.d)}</small>${ppcCod(r.c) > 1 ? `<small class="bft-bu" data-bu="${i}">${esc(bftBuTxt(r))} · prezzo a bustina</small>` : ''}</td>
    <td data-l="Quantità"><span class="bft-q"><button data-bact="qm" data-i="${i}" aria-label="Meno">−</button><input data-bq="${i}" inputmode="decimal" value="${esc(bftQf(r.q))}" aria-label="Quantità ${esc(r.c)}"><button data-bact="qp" data-i="${i}" aria-label="Più">+</button></span></td>
    <td class="n" data-l="Listino €">${r.p === null || r.p === undefined ? `<input class="bft-pr" data-bp="${i}" inputmode="decimal" placeholder="prezzo" aria-label="Prezzo di listino ${esc(r.c)}">` : esc(fmtNum(r.p))}</td>
    <td data-l="Sconto"><span class="bft-sc"><input data-bs="${i}" inputmode="decimal" value="${esc(String(r.sc || ''))}" placeholder="0" aria-label="Sconto % ${esc(r.c)}"><span class="bft-pc">%</span><button class="bft-dd" data-bact="scdd" data-i="${i}" aria-label="Scegli lo sconto" aria-haspopup="true">▾</button></span></td>
    <td class="n" data-l="Netto cad. €" data-net="${i}">${esc(fmtNum(bftNetto(r)))}</td>
    <td class="n" data-l="Totale" data-tot="${i}"><b>${esc(fmtNum(bftRigaTot(r)))}</b></td>
    <td class="bft-dc"><button class="bft-del" data-bact="del" data-i="${i}" aria-label="Togli ${esc(r.c)}" title="Togli la riga">${ic('x', 15)}</button></td></tr>`;
function bftRows(){
  const tb = $('#bftRows'); if (!tb) return;
  const n = bft.righe.length, h = $('#bftN'); if (h) h.textContent = 'Righe ordine · ' + (n === 1 ? '1 articolo' : n + ' articoli');
  if (!n) { tb.innerHTML = `<tr><td colspan="7" class="bft-empty">Nessun articolo. Cercalo nel catalogo a sinistra e toccalo per aggiungerlo.</td></tr>`; return; }
  tb.innerHTML = bft.righe.map(bftRowHtml).join('');
}
function bftRowCalc(i){
  const r = bft.righe[i]; if (!r) return;
  const a = document.querySelector(`#bftRows [data-net="${i}"]`), b = document.querySelector(`#bftRows [data-tot="${i}"]`);
  if (a) a.textContent = fmtNum(bftNetto(r)); if (b) b.innerHTML = '<b>' + esc(fmtNum(bftRigaTot(r))) + '</b>';
  const u = document.querySelector(`#bftRows [data-bu="${i}"]`); if (u) u.textContent = bftBuTxt(r) + ' · prezzo a bustina';
}
function bftTot(){
  const t = $('#bftTot'); if (!t) return;
  const D = bftDD(), C = bftCalc(bft.righe, D);
  t.innerHTML = `<div><span>Totale listino</span><span>${fmtNum(C.L)} €</span></div><div><span>Sconti</span><span>− ${fmtNum(C.sc)} €</span></div>`
    + (C.sp ? `<div><span>Spese</span><span>${fmtNum(C.sp)} €</span></div>` : '')
    + `<div><span>Imponibile</span><span>${fmtNum(C.imp)} €</span></div><div><span>IVA 22%</span><span>${fmtNum(C.iva)} €</span></div><div class="t"><span>Totale</span><span>${fmtNum(C.tot)} €</span></div>`;
}
/* ogni modifica: salva la bozza (un solo documento) dopo una breve pausa */
function bftChanged(full){
  if (full) { bftRows(); bftRes(); }
  bftTot(); bftHead(); bftMailRender(true);
  clearTimeout(bft.saveT); bft.saveT = setTimeout(bftFlush, 600);
}
function bftFlush(){
  if (!bft.saveT) return;
  clearTimeout(bft.saveT); bft.saveT = 0;
  if (!fb || !usingDb) return;
  return fb.setDoc(bftRef('bozza'), {righe: bft.righe, note: bft.note, num: bft.num, data: bft.data, ordId: bft.ordId, t: bft.t, da: chiSono(), agg: fb.serverTimestamp()}).catch(bftErr);
}
/* impostazioni condivise: le modifiche si raccolgono e si scrivono insieme (merge) */
function bftCfgSet(group, key, val){
  bft.cfgPend = bft.cfgPend || {};
  if (group) { bft.cfgPend[group] = bft.cfgPend[group] || {}; bft.cfgPend[group][key] = val; } else bft.cfgPend[key] = val;
  clearTimeout(bft.cfgT); bft.cfgT = setTimeout(bftCfgFlush, 700);
}
function bftCfgFlush(){
  clearTimeout(bft.cfgT); bft.cfgT = 0;
  const p = bft.cfgPend; bft.cfgPend = null;
  if (!p || !fb || !usingDb) return;
  return fb.setDoc(bftRef('impostazioni'), p, {merge: true}).catch(bftErr);
}
function bftSetSc(i, v){
  const r = bft.righe[i]; if (!r) return;
  r.sc = String(v == null ? '' : v).replace(/%/g, '').replace(/\s/g, '');
  (bft.cfg.sconti = bft.cfg.sconti || {})[r.c] = r.sc;
  bftCfgSet('sconti', r.c, r.sc);           // ogni articolo ricorda l'ultimo sconto usato
}
function bftMenuOpen(i, btn){
  bftMenuClose(); bft.menuI = i;
  const r = bft.righe[i]; if (!r) return;
  const m = document.createElement('div'); m.className = 'bft-menu'; m.id = 'bftMenu'; m.setAttribute('role', 'menu');
  const cur = bftScPct(r.sc);
  m.innerHTML = [10, 20, 30, 40, 50].map(v => `<button role="menuitem" data-bact="scset" data-i="${i}" data-v="${v}" class="${r.sc !== '' && cur === v ? 'on' : ''}">${v} %</button>`).join('');
  $('#bftOv').appendChild(m);
  const b = btn.getBoundingClientRect(), mh = m.offsetHeight;
  m.style.left = Math.max(6, b.right - m.offsetWidth) + 'px';
  m.style.top = (b.bottom + 4 + mh > innerHeight ? Math.max(6, b.top - mh - 4) : b.bottom + 4) + 'px';
  const on = m.querySelector('.on') || m.querySelector('button'); if (on) on.focus();
}
function bftMenuClose(){ const m = $('#bftMenu'); if (m) m.remove(); bft.menuI = -1; }

/* ---- registrazione dell'ordine: numero progressivo per anno con una transazione ---- */
async function bftRegistra(){
  if (!bft.righe.length) { toast('Aggiungi almeno un articolo all’ordine.'); return null; }
  if (bft.righe.some(r => !(bftNum(r.q) > 0))) { toast('Controlla le quantità: devono essere maggiori di zero.'); return null; }
  const dataIso = bftDataIso(), anno = Number(dataIso.slice(0, 4)), D = bftDD();
  let num = parseInt(bft.num, 10) || 0;
  if (!bft.ordId) {
    try {
      num = await fb.runTransaction(fb.db, async tx => {
        const s = await tx.get(bftRef('contatore')); const anni = (s.exists() && s.data().anni) || {};
        const cur = Number(anni[anno]) || 0, n = num || cur + 1;
        tx.set(bftRef('contatore'), {anni: {[anno]: Math.max(cur, n)}}, {merge: true});
        return n;
      });
    } catch(e) { bftErr(e); if (!navigator.onLine) toast('Serve la connessione per assegnare il numero d’ordine.'); return null; }
    bft.ordId = newId('ob'); bft.t = Date.now();
  }
  bft.num = String(num);
  const righe = bft.righe.map(r => ({c: r.c, d: r.d || '', p: r.p === undefined ? null : r.p, q: bftNum(r.q), sc: r.sc || ''}));
  const C = bftCalc(righe, D);
  const o = {id: bft.ordId, fornitore: 'BFT', tipo: bftT(), num, anno, data: dataIso, t: bft.t, da: chiSono(), righe, note: bft.note || '', dd: D, n: righe.length, imponibile: C.imp, totale: C.tot, agg: fb.serverTimestamp()};
  fb.setDoc(fb.doc(fb.db, 'ordiniFornitore', bft.ordId), o).catch(bftErr);
  bft.saveT = bft.saveT || 1; bftFlush();
  bftFillDD(); bftHead();
  return o;
}
function bftPdfBytes(o){ return buildBftPdf(o.righe, o.note, o.dd, o.num, o.anno, o.data, o.tipo); }
async function bftBusy(btn, fn){
  if (bft.busy) return; bft.busy = true; if (btn) btn.disabled = true;
  try { await fn(); } catch(e) { bftErr(e); } finally { bft.busy = false; if (btn) btn.disabled = false; }
}
async function bftPdf(){
  const o = await bftRegistra(); if (!o) return;
  await bftLogo();
  await saveFile(bftPdfName(o.num, o.anno, o.data, o.tipo), bftPdfBytes(o), 'application/pdf');
  toast('PDF dell’ordine n. ' + o.num + '/' + o.anno + ' pronto.');
}
async function bftWa(){
  const w = window.open('', '_blank');               // aperta subito (al tocco), altrimenti il telefono la blocca
  const o = await bftRegistra(); if (!o) { if (w) w.close(); return; }
  const url = 'https://wa.me/' + bftWaTel() + '?text=' + encodeURIComponent(bftMsg(o.righe, o.note, o.num, o.anno, o.data, o.tipo));
  if (w) w.location.href = url; else location.href = url;
}
async function bftCopy(){
  if (!bft.righe.length) { toast('L’ordine è vuoto.'); return; }
  const t = bftMsg(bft.righe, bft.note, bftNumShow(), bftAnno(), bftDataIso(), bftT());
  try { await navigator.clipboard.writeText(t); toast('Testo copiato.'); }
  catch(e) { const a = document.createElement('textarea'); a.value = t; document.body.appendChild(a); a.select(); try { document.execCommand('copy'); toast('Testo copiato.'); } catch(x) { toast('Copia non riuscita.'); } a.remove(); }
}
async function bftSvuota(btn){
  if (bft.armed !== 'svuota') { bft.armed = 'svuota'; btn.classList.add('arm'); btn.lastChild.textContent = 'Svuotare?'; clearTimeout(bft.armT);
    bft.armT = setTimeout(() => { bft.armed = ''; if (btn.isConnected) { btn.classList.remove('arm'); btn.lastChild.textContent = 'Svuota ordine'; } }, 3000); return; }
  clearTimeout(bft.armT); bft.armed = '';
  bft.righe = []; bft.note = ''; bft.num = ''; bft.data = ''; bft.ordId = ''; bft.t = 0; bft.mailOpen = false; bft.mail = null;
  bft.saveT = bft.saveT || 1; bftFlush(); bftShow(); toast('Pronto per un nuovo ordine.');
}

/* ---- email: riquadro, file .eml per Outlook (PC) o condivisione di sistema (telefono) ---- */
function bftMailDefaults(){
  const num = bftNumShow(), anno = bftAnno(), n = bft.righe.length;
  return {subj: 'Ordine ' + bftT() + ' n. ' + num + '/' + anno + ' – Effebi (cod. cliente ' + (bftDD().cc || 'F00022') + ')',
    body: 'Buongiorno,\n\nin allegato inviamo l\'ordine ' + bftT() + ' n. ' + num + ' del ' + bftDmy(bftDataIso()) + ' (' + (n === 1 ? '1 articolo' : n + ' articoli') + ').\nVi chiediamo cortesemente conferma d\'ordine e data di evasione prevista.\n\nCordiali saluti\n\nEffebi – Di Fares & C. s.r.l.\nVia I° Maggio, 12-14-16 – 63076 Monteprandone (AP)\nTel. 0735 701145 – info@effebiautomazioni.it'};
}
function bftMailRender(soft){
  const box = $('#bftMail'), btn = document.querySelector('#bftOv [data-bact="mail"]'); if (!box) return;
  if (btn) btn.setAttribute('aria-expanded', String(bft.mailOpen));
  box.hidden = !bft.mailOpen; if (!bft.mailOpen) return;
  const def = bftMailDefaults();
  if (!bft.mail) bft.mail = {a: bft.cfg.emailA || '', subj: def.subj, body: def.body, es: false, eb: false};
  if (!bft.mail.es) bft.mail.subj = def.subj;   // finché non lo modifichi a mano, oggetto e testo seguono l'ordine
  if (!bft.mail.eb) bft.mail.body = def.body;
  const name = bftPdfName(bftNumShow(), bftAnno(), bftDataIso());
  if (soft && box.childElementCount) {
    const s = $('#bftMs'), b = $('#bftMb'), c = $('#bftChip');
    if (s && document.activeElement !== s) s.value = bft.mail.subj; if (b && document.activeElement !== b) b.value = bft.mail.body; if (c) c.lastChild.textContent = name;
    return;
  }
  const phone = bftPhoneShare();
  box.innerHTML = `<div><div class="bft-from">Da: <b>${esc(BFT_FROM)}</b></div>
      <label>A<input type="email" id="bftMa" value="${esc(bft.mail.a)}" placeholder="Indirizzo BFT (o lo scegli in Outlook)" autocomplete="email"></label>
      <label>Oggetto<input id="bftMs" value="${esc(bft.mail.subj)}"></label>
      <div class="bft-chip" id="bftChip" title="Allegato">${ic('filetext', 14)}<span>${esc(name)}</span></div><br>
      <button class="bft-b red" data-bact="eml">${ic('mail', 15)}${phone ? 'Condividi email' : 'Apri in Outlook'}</button>
      <p class="bft-mnote">${phone ? 'Si apre la condivisione del telefono con il PDF allegato: scegli l’app della posta.' : 'Scarica il file .eml: doppio clic e si apre in Outlook pronta da inviare.'}</p></div>
    <label style="margin:0">Testo<textarea id="bftMb" rows="9">${esc(bft.mail.body)}</textarea></label>`;
}
const bftPhoneShare = () => !!(navigator.canShare && matchMedia('(pointer:coarse)').matches && (() => { try { return navigator.canShare({files: [new File(['x'], 'x.pdf', {type: 'application/pdf'})]}); } catch(e) { return false; } })());
const bftB64Lines = b64 => b64.replace(/.{1,76}/g, '$&\r\n');
function bftB64Bytes(bytes){ let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s); }
const bftB64Utf8 = t => bftB64Bytes(new TextEncoder().encode(t));
/* oggetto codificato RFC 2047: parole =?UTF-8?B?...?= di massimo 75 caratteri, senza spezzare le lettere accentate */
function bftMimeWords(t){
  const enc = new TextEncoder(), out = []; let cur = '';
  for (const ch of String(t)) { if (enc.encode(cur + ch).length > 45) { out.push(cur); cur = ch; } else cur += ch; }
  if (cur || !out.length) out.push(cur);
  return out.map(p => '=?UTF-8?B?' + bftB64Utf8(p) + '?=').join(String.fromCharCode(13, 10, 32));   // a capo + spazio (intestazione ripiegata)
}
function bftEml(to, subj, body, pdfName, pdfBytes){
  const bnd = '----=_EffebiOrdine_' + Date.now().toString(36);
  const h = ['From: ' + BFT_FROM];
  if (to) h.push('To: ' + to);
  h.push('Subject: ' + bftMimeWords(subj), 'Date: ' + new Date().toUTCString().replace('GMT', '+0000'), 'MIME-Version: 1.0', 'X-Unsent: 1',
    'Content-Type: multipart/mixed; boundary="' + bnd + '"', '', 'This is a multi-part message in MIME format.', '',
    '--' + bnd, 'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64', '', bftB64Lines(bftB64Utf8(body.replace(/\r?\n/g, '\r\n'))),
    '--' + bnd, 'Content-Type: application/pdf; name="' + pdfName + '"', 'Content-Transfer-Encoding: base64', 'Content-Disposition: attachment; filename="' + pdfName + '"', '', bftB64Lines(bftB64Bytes(pdfBytes)),
    '--' + bnd + '--', '');
  return h.join('\r\n');
}
async function bftMailSend(){
  const m = bft.mail || {}; const to = String(m.a || '').trim();
  if (to && !/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(to)) { toast('L’indirizzo email non sembra valido.'); return; }
  const phone = bftPhoneShare();
  const o = await bftRegistra(); if (!o) return;
  if (to !== (bft.cfg.emailA || '')) { bft.cfg.emailA = to; bftCfgSet(null, 'emailA', to); }
  bftMailRender(true);
  const subj = bft.mail.subj, body = bft.mail.body;
  await bftLogo();
  const name = bftPdfName(o.num, o.anno, o.data, o.tipo), bytes = bftPdfBytes(o);
  if (phone) {
    const f = new File([bytes], name, {type: 'application/pdf'});
    try { await navigator.share({files: [f], title: subj, text: body}); }
    catch(e) { if (e && e.name === 'NotAllowedError') toast('Ordine salvato: tocca di nuovo «Condividi email».'); else if (e && e.name !== 'AbortError') toast('Condivisione non riuscita.'); }
    return;
  }
  await saveFile('Ordine ' + bftT(o.tipo) + ' BFT n.' + o.num + '-' + o.anno + '.eml', bftEml(to, subj, body, name, bytes), 'message/rfc822');
  toast('File .eml scaricato: aprilo con un doppio clic, si apre in Outlook con il PDF allegato.');
}

/* ---- storico ---- */
function bftSto(){
  const box = $('#bftSto'); if (!box) return;
  if (!bft.ordLoaded) { box.innerHTML = '<p class="bft-hint">Carico lo storico…</p>'; return; }
  bft.ordini = (bft.ordiniTutti || []).filter(o => bftT(o.tipo) === bftT()).slice(0, 50);
  if (!bft.ordini.length) { box.innerHTML = '<p class="bft-hint">Nessun ordine ' + bftT() + ' salvato. Un ordine compare qui quando premi PDF, Email o WhatsApp.</p>'; return; }
  box.innerHTML = '<p class="bft-hint" style="padding-top:0">Ultimi 50 ordini ' + bftT() + '. Solo consultazione: la merce arrivata si carica da «Carico merci».</p>' + bft.ordini.map(o => {
    const chi = String(o.da || '').split('@')[0] || '—', arm = bft.armed === 'del:' + o.id;
    return `<div class="bft-or"><div class="i"><b>Ordine n. ${esc(o.num)}/${esc(o.anno)} · ${esc(bftDmy(o.data))}</b><small>${esc(chi)} · ${o.n === 1 ? '1 articolo' : esc(o.n) + ' articoli'}</small></div>
      <span class="v">${esc(fmtNum(o.totale))} €</span><button class="bft-b red" data-bact="opdf" data-id="${esc(o.id)}">${ic('download', 15)}PDF</button>
      ${role === 'titolare' ? `<button class="bft-b${arm ? ' arm' : ' ghost'}" data-bact="odel" data-id="${esc(o.id)}" aria-label="Elimina ordine n. ${esc(o.num)}/${esc(o.anno)}">${arm ? 'Elimina?' : ic('trash', 15)}</button>` : ''}</div>`; }).join('');
}
async function bftOrdPdf(id){
  const o = bft.ordini.find(x => x.id === id); if (!o) return;
  await bftLogo();
  await saveFile(bftPdfName(o.num, o.anno, o.data, o.tipo), bftPdfBytes(o), 'application/pdf');
}
function bftOrdDel(id){
  if (role !== 'titolare') return;
  const k = 'del:' + id;
  if (bft.armed !== k) { bft.armed = k; clearTimeout(bft.armT); bft.armT = setTimeout(() => { bft.armed = ''; bftSto(); }, 3000); bftSto(); return; }
  clearTimeout(bft.armT); bft.armed = '';
  fb.deleteDoc(fb.doc(fb.db, 'ordiniFornitore', id)).then(() => toast('Ordine eliminato dallo storico.')).catch(bftErr);
  if (bft.ordId === id) { bft.ordId = ''; bft.num = ''; bft.t = 0; bft.saveT = bft.saveT || 1; bftFlush(); }
}

/* ---- eventi del popup ---- */
function bftWire(ov){
  ov.addEventListener('click', e => {
    if (e.target === ov) { bftClose(); return; }
    if (bft.menuI >= 0 && !e.target.closest('#bftMenu') && !e.target.closest('[data-bact="scdd"]')) bftMenuClose();
    const t = e.target.closest('[data-bact]'); if (!t) return;
    const a = t.dataset.bact, i = Number(t.dataset.i);
    if (a === 'close') bftClose();
    else if (a === 'tab') { bftFlush(); bft.tab = t.dataset.tab; bftShow(); }
    else if (a === 'tipo') bftSetTipo(t.dataset.v);
    else if (a === 'marca') { if (bft.basso) { bft.basso = false; bft.marca = t.dataset.v; } else bft.marca = bft.marca === t.dataset.v ? '' : t.dataset.v; bftPills(); bftRes(); }
    else if (a === 'fav') { bft.fav = bft.basso ? true : !bft.fav; bft.basso = false; bftPills(); bftRes(); }
    else if (a === 'basso') { bft.basso = !bft.basso; bftPills(); bftRes(); }
    else if (a === 'addall') { if (!t.disabled) bftAddAll(); }
    else if (a === 'star') { e.stopPropagation(); bftStar(t.dataset.c); }
    else if (a === 'tog') bftToggle(t.dataset.c, t.dataset.q);
    else if (a === 'qp' || a === 'qm') { const r = bft.righe[i]; if (!r) return; const q = bftNum(r.q) + (a === 'qp' ? 1 : -1); if (q < 1 && a === 'qm') return; r.q = round2(q);
      const inp = document.querySelector(`#bftRows [data-bq="${i}"]`); if (inp) inp.value = bftQf(r.q); bftRowCalc(i); bftChanged(); }
    else if (a === 'del') { const g = bft.righe[i]; bft.righe.splice(i, 1); bftRows(); if (g) bftResMark(g.c); bftChanged(); }
    else if (a === 'scdd') { if (bft.menuI === i) bftMenuClose(); else bftMenuOpen(i, t); }
    else if (a === 'scset') { bftSetSc(i, t.dataset.v); bftMenuClose(); const inp = document.querySelector(`#bftRows [data-bs="${i}"]`); if (inp) inp.value = bft.righe[i].sc; bftRowCalc(i); bftChanged(); }
    else if (a === 'pdf') bftBusy(t, bftPdf);
    else if (a === 'mail') { bft.mailOpen = !bft.mailOpen; if (bft.mailOpen) bft.mail = null; bftMailRender(); if (bft.mailOpen) { const m = $('#bftMail'); if (m) m.scrollIntoView({block: 'nearest'}); } }
    else if (a === 'eml') bftBusy(t, bftMailSend);
    else if (a === 'wa') bftBusy(t, bftWa);
    else if (a === 'copy') bftCopy();
    else if (a === 'svuota') bftSvuota(t);
    else if (a === 'opdf') bftBusy(t, () => bftOrdPdf(t.dataset.id));
    else if (a === 'odel') bftOrdDel(t.dataset.id);
  });
  ov.addEventListener('input', e => {
    const t = e.target, d = t.dataset;
    if (t.id === 'bftQ') { bft.q = t.value; bftResSoon(); }
    else if (t.id === 'bftNote') { bft.note = t.value; bftChanged(); }
    else if (d.bq !== undefined) { const r = bft.righe[d.bq]; if (r && t.value.trim()) { r.q = bftNum(t.value); bftRowCalc(d.bq); bftChanged(); } }
    else if (d.bs !== undefined) { bftSetSc(Number(d.bs), t.value); bftRowCalc(d.bs); bftChanged(); }
    else if (d.bp !== undefined) { const r = bft.righe[d.bp]; if (r) { r.p = t.value.trim() ? round2(bftNum(t.value)) : null; bftRowCalc(d.bp); bftChanged(); } }
    else if (d.bdd) { const k = d.bdd;
      if (k === 'num') { bft.num = t.value.replace(/\D/g, ''); bftChanged(); }
      else if (k === 'data') { bft.data = t.value; bftChanged(); }
      else { bft.cfg.dd = bft.cfg.dd || {}; bft.cfg.dd[k] = t.value; bftCfgSet('dd', k, t.value); bftTot(); bftMailRender(true); } }
    else if (t.id === 'bftMa') { bft.mail.a = t.value; }
    else if (t.id === 'bftMs') { bft.mail.subj = t.value; bft.mail.es = true; }
    else if (t.id === 'bftMb') { bft.mail.body = t.value; bft.mail.eb = true; }
  });
  ov.addEventListener('change', e => {
    const d = e.target.dataset;
    if (d.bq !== undefined) { const r = bft.righe[d.bq]; if (r) { if (!(bftNum(e.target.value) > 0)) r.q = 1; e.target.value = bftQf(r.q); bftRowCalc(d.bq); bftChanged(); } }
    else if (d.bp !== undefined) { bftRows(); }
  });
  ov.addEventListener('toggle', e => { if (e.target.id === 'bftDdet') bft.ddOpen = e.target.open; }, true);
  ov.addEventListener('focusin', e => { if (e.target.matches && e.target.matches('[data-bq],[data-bs],[data-bp]')) setTimeout(() => { try { e.target.select(); } catch(x){} }, 0); });
  ov.addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (bft.menuI >= 0) { const i = bft.menuI; bftMenuClose(); const b = document.querySelector(`#bftRows [data-bact="scdd"][data-i="${i}"]`); if (b) b.focus(); } else bftClose(); return; }
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('.bft-r[data-c]')) { e.preventDefault(); bftToggle(e.target.dataset.c, e.target.dataset.q); const n = document.querySelector(`#bftRes .bft-r[data-c="${CSS.escape(e.target.dataset.c)}"]`); if (n) n.focus(); return; }
    if (e.key === 'Enter' && e.target.id === 'bftQ') { if (bftResRaf) bftRes(); const f = document.querySelector('#bftRes .bft-r[data-c]'); if (f) { e.preventDefault(); bftToggle(f.dataset.c, f.dataset.q); } return; }
    if (bft.menuI >= 0 && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { const bs = [...document.querySelectorAll('#bftMenu button')], k = bs.indexOf(document.activeElement);
      e.preventDefault(); const n = bs[(k + (e.key === 'ArrowDown' ? 1 : -1) + bs.length) % bs.length]; if (n) n.focus(); }
  });
}
addEventListener('resize', () => { if (bft.menuI >= 0) bftMenuClose(); });
document.addEventListener('keydown', e => { if (bft.open && e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); if (bft.menuI >= 0) bftMenuClose(); else bftClose(); } }, true);
addEventListener('pagehide', () => { if (bft.open) { bftFlush(); bftCfgFlush(); } });

/* ---- PDF: modulo d'ordine (porta di mkPdf della vecchia app «Magazzino BFT», misure in mm) ---- */
let BFT_LOGO = null;
async function bftLogo(){   // il generatore PDF accetta solo JPEG: il logo PNG viene ritagliato e convertito una volta
  if (BFT_LOGO !== null) return BFT_LOGO;
  try {
    const im = new Image(); im.src = LOGO_BIG; await im.decode();
    const w = im.naturalWidth, h = im.naturalHeight, c0 = document.createElement('canvas'); c0.width = w; c0.height = h;
    const x0 = c0.getContext('2d'); x0.fillStyle = '#fff'; x0.fillRect(0, 0, w, h); x0.drawImage(im, 0, 0);
    const px = x0.getImageData(0, 0, w, h).data; let a = w, b = h, c = -1, d = -1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const k = (y * w + x) * 4; if (px[k] < 235 || px[k + 1] < 235 || px[k + 2] < 235) { if (x < a) a = x; if (x > c) c = x; if (y < b) b = y; if (y > d) d = y; } }
    if (c < 0) { a = 0; b = 0; c = w - 1; d = h - 1; }
    const cw = c - a + 1, chh = d - b + 1, k = 3, cv = document.createElement('canvas'); cv.width = cw * k; cv.height = chh * k;
    const x1 = cv.getContext('2d'); x1.fillStyle = '#fff'; x1.fillRect(0, 0, cv.width, cv.height); x1.imageSmoothingQuality = 'high'; x1.drawImage(c0, a, b, cw, chh, 0, 0, cv.width, cv.height);
    BFT_LOGO = {bin: atob(cv.toDataURL('image/jpeg', 0.92).split(',')[1]), pw: cv.width, ph: cv.height};
  } catch(e) { BFT_LOGO = false; }
  return BFT_LOGO;
}
function buildBftPdf(righe, note, D0, num, anno, dataIso, tipo){
  const D = Object.assign({}, BFT_DEF, D0 || {}), C = bftCalc(righe, D);
  const doc = pdfBuilder(), K = 72 / 25.4, GR = [0.35, 0.35, 0.35], FILL = [0.925, 0.925, 0.925], LN = [0.27, 0.27, 0.27];
  const L = 10, R = 200, TOP = 100, BOT = 232, X = [10, 35, 97, 107, 121, 140, 164, 186, 200];
  const tx = (x, y, s, size, o) => doc.text(x * K, y * K, String(s == null ? '' : s), size, o);
  const ln = (x1, y1, x2, y2) => doc.line(x1 * K, y1 * K, x2 * K, y2 * K, 0.57, LN);
  const box = (x, y, w, h, fill) => doc.rect(x * K, y * K, w * K, h * K, fill || null, LN);
  const lab = (s, x, y) => tx(x, y, s, 5.5, {color: GR});
  const cell = (x, y, w, h, l, v, b) => { box(x, y, w, h); lab(l, x + 1, y + 2.2); const s = String(v == null ? '' : v); tx(x + 1.5, y + h - 1.3, pdfWrap(s, (w - 3) * K, 9, b)[0], 9, {bold: b}); };
  const dt = bftDmy(dataIso), de = D.dataev || dt;
  const rows = righe.map(r => { const l = pdfWrap(String(r.d || ''), (X[2] - X[1] - 2) * K, 8.5, false); return {r, l, t: bftRigaTot(r), h: Math.max(l.length, 1) * 3.75 + 1.5}; });
  const pages = [[]]; let y = TOP + 7;
  rows.forEach(x => { if (y + x.h > BOT - 1) { pages.push([]); y = TOP + 7; } pages[pages.length - 1].push(x); y += x.h; });
  const logo = BFT_LOGO || null;
  pages.forEach((pg, pi) => {
    const last = pi === pages.length - 1; doc.page();
    if (logo) { const lw = 34, lh = Math.min(30, lw * logo.ph / logo.pw); doc.image(L * K, 9 * K, lw * K, lh * K, logo.bin, logo.pw, logo.ph); }
    BFT_DITTA.tag.forEach((s, i) => tx(47, 13 + i * 4.2, s, 8));
    tx(47, 38, BFT_DITTA.nome, 10, {bold: true});
    BFT_DITTA.righe.forEach((s, i) => tx(L, 45 + i * 3.3, s, 7.5));
    tx(L, 45.3 + BFT_DITTA.righe.length * 3.3, BFT_DITTA.iban, 7.5, {bold: true});
    ln(105, 14, 105, 42); ln(105, 42, R, 42);
    lab('Spett.le', 108, 17); tx(108, 23.5, BFT_DEST.n, 10, {bold: true}); tx(108, 32, BFT_DEST.v, 10, {bold: true}); tx(108, 38, BFT_DEST.c, 10, {bold: true}); tx(R - 1, 38, BFT_DEST.p, 10, {bold: true, align: 'right'});
    lab('LUOGO DI DESTINAZIONE', 108, 50); tx(108, 56, 'IDEM', 10, {bold: true});
    tx(L, 75.2, 'CONTRIBUTO AMBIENTALE CONAI ASSOLTO OVE DOVUTO', 7);
    tx(165.5, 75.2, 'Ordine', 11, {bold: true, align: 'right'});
    box(167, 70.5, R - 167, 6.5); lab('Pagina', 168, 73.2); tx(R - 1.5, 76, (pi + 1) + '/ ' + pages.length, 9, {align: 'right'});
    cell(10, 77, 28, 7, 'Codice cliente', D.cc); cell(38, 77, 42, 7, 'P IVA o Cod. fiscale', D.piva); cell(80, 77, 54, 7, 'Descrizione Pagamento', D.pag); cell(134, 77, 18, 7, 'Numero', num, true); cell(152, 77, 24, 7, 'Data', dt, true); cell(176, 77, 24, 7, 'Data evasione', de, true);
    cell(10, 84, 28, 7, 'Telefono fornitore', D.tel); cell(38, 84, 162, 7, 'Banca di Appoggio', D.banca);
    cell(10, 91, 28, 7, 'Agente', D.agente); cell(38, 91, 46, 7, 'Riferimento Ordine', D.rifordine); cell(84, 91, 18, 7, 'Magazzino', D.mag); cell(102, 91, 20, 7, 'Valuta', D.val); cell(122, 91, 39, 7, 'Ns. Riferimento', D.nsrif); cell(161, 91, 39, 7, 'Vs. Riferimento', D.vsrif);
    box(L, TOP, R - L, 6.5, FILL);
    ['Articolo', 'Descrizione', 'U.M.', 'Quantità', 'Prezzo Un.', 'Sconto%', 'Totale', 'Cod.IVA'].forEach((s, i) => lab(s, X[i] + 1, TOP + 4));
    box(L, TOP, R - L, BOT - TOP); for (let i = 1; i < 8; i++) ln(X[i], TOP, X[i], BOT);
    let yy = TOP + 7;
    pg.forEach(x => { const r = x.r, b = yy + 3.6;
      tx(X[0] + 1, b, pdfWrap(String(r.c), (X[1] - X[0] - 2) * K, 8.5, false)[0], 8.5);
      x.l.forEach((s, k) => tx(X[1] + 1, b + k * 3.75, s, 8.5));
      tx(X[2] + 1, b, D.um || 'N.', 8.5); tx(X[4] - 1.5, b, bftQf(r.q), 8.5, {align: 'right'});
      if (r.p !== null && r.p !== undefined) { tx(X[5] - 1.5, b, fmtNum(r.p), 8.5, {align: 'right'}); tx(X[5] + 1, b, String(r.sc || '').replace(/\./g, ','), 8.5); tx(X[7] - 1.5, b, fmtNum(x.t), 8.5, {align: 'right'}); }
      tx(X[8] - 1.5, b, '22', 8.5, {align: 'right'}); yy += x.h; });
    const bx = [[10, 26, 'Totale'], [36, 20, 'Sconti'], [56, 28, 'Sconti Pagamento'], [84, 28, 'Netto'], [112, 26, 'Spese Trasporto'], [138, 24, 'Altre Spese'], [162, 18, 'Bolli'], [180, 20, 'Omaggio']];
    const vals = [fmtNum(C.N), '', '', fmtNum(C.N), fmtNum(bftNum(D.spesetr)), fmtNum(bftNum(D.altresp)), fmtNum(bftNum(D.bolli)), fmtNum(bftNum(D.omaggio))];
    bx.forEach((c, i) => cell(c[0], 234, c[1], 8, c[2], last ? vals[i] : ''));
    box(150, 244, 50, 5.5); lab('Totali', 152, 247.8);
    [['Imponibile', C.imp], ['Imposta', C.iva], ['Documento', C.tot]].forEach((c, i) => { const yb = 249.5 + i * 5.5; box(150, yb, 50, 5.5); lab(c[0], 152, yb + 3.6);
      if (last) tx(R - 1.5, yb + 4.2, fmtNum(c[1]), 9, {align: 'right', bold: i === 2}); else if (i === 2) tx(R - 1.5, yb + 4.2, 'Segue altra pag.', 9, {align: 'right', bold: true}); });
    cell(10, 267, 100, 7, 'Trasporto a cura', D.trasp); cell(110, 267, 90, 7, 'Porto', D.porto); cell(10, 274, 190, 7, 'Vettore: Ditta, Residenza o Domicilio', D.vettore);
    box(10, 281, 190, 11); lab('Annotazioni e variazioni', 11, 283.6);
    if (last && note && String(note).trim()) pdfWrap(String(note).trim(), 186 * K, 8, false).slice(0, 2).forEach((s, k) => tx(12, 287.4 + k * 3.4, s, 8));
  });
  return doc.build('Ordine ' + bftT(tipo) + ' BFT n. ' + num + '/' + anno);
}

