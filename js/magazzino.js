/* Magazzino: articoli, Carico merci, Inventario, listini Somfy/BFT, materiale usato negli interventi, motori smontati. */
'use strict';
/* ---------- Magazzino (fase 1: carico rapido, articoli, da abbinare, rettifica) ---------- */
const normCode = c => String(c || '').replace(/\s+/g, '').toUpperCase();
function buildCodeMap(){ codeMap = {}; articoli.forEach(a => { (a.codici || []).forEach(c => { codeMap[normCode(c)] = a.id; }); if (a.codice) codeMap[normCode(a.codice)] = codeMap[normCode(a.codice)] || a.id; }); }
const daAbbinare = () => articoli.filter(a => a.daAbbinare);
const artById = id => articoli.find(a => a.id === id);
const artNome = a => a ? (a.descrizione || (a.daAbbinare ? 'Codice da abbinare' : 'Articolo senza nome')) : '';
const qtaOf = a => Number(a && a.giacenza) || 0;
const matTarget = m => m.annullato ? 0 : (Number(m.qta) || 0);
const matOfArt = (m, a) => m.articoloId ? m.articoloId === a.id : (!!a.codice && normCode(m.codice) === normCode(a.codice));
const pendOf = a => materiali.reduce((s, m) => s + (m.pend && matOfArt(m, a) ? matTarget(m) - (Number(m.applicato) || 0) : 0), 0);
const stockOf = a => qtaOf(a) - (a ? pendOf(a) : 0);
const chiSono = () => (me && me.email) || '';
/* ---------- Ricambi in bustina (dal v58): descrizione «SP xN …» = bustina da N pezzi ----------
   Codice, EAN e prezzo di listino sono della BUSTINA; giacenza, scorte e materiale degli interventi sono sempre in PEZZI.
   N = articoli.pezziPerConfezione se scritto a mano (ufficio/titolare), altrimenti ricavato dalla descrizione (articolo o listino).
   Pistola (Carico, Scarico, Conteggio): 1 sparo = 1 bustina = N pezzi. Prezzo al pezzo = prezzo bustina ÷ N (2 decimali). */
const ppcDesc = d => { const m = /^\s*SP\s*x\s*(\d{1,4})(?!\d)/i.exec(String(d || '')); const n = m ? parseInt(m[1], 10) : 1; return n >= 2 ? n : 1; };
const ppcOf = a => { if (!a) return 1; const v = parseInt(a.pezziPerConfezione, 10); if (v >= 1) return Math.min(9999, v);
  const n = ppcDesc(a.descrizione); if (n > 1) return n; const L = a.codice ? listMap[normCode(a.codice)] : null; return L ? ppcDesc(L.d) : 1; };
/* N di un codice articolo (materiale degli interventi, ordine BFT): articolo in magazzino, poi listino, poi catalogo dei lavoratori */
const ppcCod = c => { c = normCode(c); if (!c) return 1; const a = articoli.find(x => !x.daAbbinare && normCode(x.codice) === c); if (a) return ppcOf(a);
  const L = listMap[c] || (catArr || []).find(x => x.c === c); return L ? ppcDesc(L.d) : 1; };
const buTxt = n => n === 1 ? '1 bustina' : n + ' bustine';
/* «125 pz (5 bustine)», «118 pz (4 bustine + 18 pz)»; senza bustine solo «125 pz» */
const pzBu = (pz, n) => { if (!(n > 1) || pz <= 0) return pz + ' pz'; const b = Math.floor(pz / n), r = pz - b * n; return pz + ' pz (' + buTxt(b) + (r ? ' + ' + r + ' pz' : '') + ')'; };
const buTag = a => ppcOf(a) > 1 ? ` <span class="butag">bustina x${ppcOf(a)}</span>` : '';
const prezzoPz = (p, n) => p === null || p === undefined ? null : n > 1 ? Math.round(p / n * 100) / 100 : p;
/* messaggio dello sparo: «SP x25 ANELLO OR: +1 bustina (25 pz) — totale 125 pz (5 bustine)» */
const buMsg = (a, conf, pz, segno, dopo) => `${artNome(a)}: ${segno}${buTxt(conf)} (${pz} pz) — ${dopo} ${pzBu(stockOf(a), ppcOf(a))}`;
/* ---------- Scorta minima e riordino (campi articoli.scortaMin e articoli.riordinoQta; 0 o mancante = nessun controllo) ---------- */
let magMarca = '', scoMode = false, scoKey = '';
const minOf = a => Math.max(0, Math.floor(Number(a && a.scortaMin) || 0));
const rioOf = a => Math.max(0, Math.floor(Number(a && a.riordinoQta) || 0));
/* sotto scorta: c'è un minimo e la disponibilità (stockOf, già al netto del materiale in sospeso) è uguale o minore */
const sottoScorta = a => !!a && !a.daAbbinare && minOf(a) > 0 && stockOf(a) <= minOf(a);
const sottoScortaList = () => articoli.filter(sottoScorta);
/* quantità da proporre nell'ordine: «Quantità da riordinare» se c'è, altrimenti quanto manca per tornare al minimo (almeno 1) */
const riordinoProp = a => rioOf(a) || Math.max(1, minOf(a) - stockOf(a));
const artMarca = a => { const L = a && a.codice ? listMap[normCode(a.codice)] : null; return (L && L.m) || (a && a.marca) || ''; };
/* marche conosciute: Somfy e BFT più quelle dei listini importati e degli articoli (dal v82, es. CCE) */
function marcheNote(){
  const out = ['Somfy', 'BFT'], seen = {somfy: 1, bft: 1, altro: 1}, add = m => { const k = norm(m || ''); if (k && !seen[k]) { seen[k] = 1; out.push(m); } };
  listArr.forEach(L => add(L.m)); articoli.forEach(a => add(a.marca));
  return out.slice(0, 2).concat(out.slice(2).sort((a, b) => a.localeCompare(b)));
}
const marcheCon = v => { const l = marcheNote(); return v && v !== 'Altro' && !l.includes(v) ? l.concat(v) : l; };   // la marca già scelta c'è sempre
const marcheScelta = v => [['', 'Scegli…']].concat(marcheCon(v).map(m => [m, m]), [['Altro', 'Altro']]);
const marcheFlt = () => [['', 'Tutte'], ['BFT', 'BFT']].concat(marcheCon(magMarca).filter(m => m !== 'BFT').map(m => [m, m]));
let audioCtx = null;
function beep(ok){
  try { audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const tones = ok ? [[1046, 0, 0.07]] : [[523, 0, 0.09], [392, 0.12, 0.12]];
    tones.forEach(([f, at, d]) => { const o = audioCtx.createOscillator(), g = audioCtx.createGain(); o.frequency.value = f; o.type = 'sine';
      g.gain.value = 0.08; o.connect(g); g.connect(audioCtx.destination); const t0 = audioCtx.currentTime + at; o.start(t0); o.stop(t0 + d); });
  } catch(e){}
}
function newId(p){ return p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
/* ---------- Carico merci: riconoscimento, abbinamento al volo, codici in sospeso, «Questo carico» ---------- */
/* prefisso EAN del produttore → marca (per mostrare prima gli articoli giusti). Per aggiungerne uno: ['prefisso', 'Marca'] */
const EAN_PREF = [['3660849', 'Somfy'], ['8027908', 'BFT']];
const marcaDaEan = c => (EAN_PREF.find(([p]) => String(c || '').startsWith(p)) || [])[1] || '';
const prefDaEan = c => (EAN_PREF.find(([p]) => String(c || '').startsWith(p)) || [])[0] || '';
const isBarcode = c => /^\d{8,14}$/.test(c);
let eanMap = {};   // EAN importati da Excel → codice articolo (dal listino per l'ufficio, dal catalogo per i lavoratori)
function buildEanMap(docs){ eanMap = {}; docs.filter(d => d.ean && Array.isArray(d.coppie)).forEach(d => d.coppie.forEach(x => { const e = normCode(x.e), c = normCode(x.c); if (e && c) eanMap[e] = c; })); }
/* codice letto → {a} articolo in magazzino (anche "da abbinare"), {L} voce di listino, {} sconosciuto */
function riconosci(code){
  const id = codeMap[code], a = id ? artById(id) : null; if (a) return {a};
  const ce = eanMap[code];
  if (ce) { const i2 = codeMap[ce], b = i2 ? artById(i2) : null; if (b && !b.daAbbinare) return {a: b}; if (listMap[ce]) return {L: listMap[ce]}; }
  return listMap[code] ? {L: listMap[code]} : {};
}
const sospOf = a => Number(a && a.sospesoQta) || 0;
function addCodice(a, code){   // l'EAN sparato resta abbinato all'articolo: la volta dopo è riconosciuto subito
  if (!a || !code || !isBarcode(code) || code === normCode(a.codice) || (a.codici || []).includes(code)) return null;
  a.codici = (a.codici || []).concat([code]); codeMap[code] = a.id; return a.codici;
}
function movCarico(aid, qta, code, nota){
  const mid = newId('m'), m = {id: mid, articoloId: aid, tipo: 'carico', qta, chi: chiSono(), quando: new Date().toISOString()};
  if (code) m.codice = code; if (nota) m.nota = nota;
  fb.setDoc(fb.doc(fb.db, 'movimenti', mid), m).catch(() => {}); return mid;
}
function artDaListino(L, code, giac){
  const id = newId('a'), a = {id, codici: code && isBarcode(code) && code !== L.c ? [code] : [], codice: L.c, descrizione: L.d, marca: L.m, categoria: L.f === 'ricambi' ? 'Ricambi' : '', giacenza: giac, daAbbinare: false, creato: new Date().toISOString()};
  articoli.push(a); buildCodeMap(); fb.setDoc(fb.doc(fb.db, 'articoli', id), a).catch(() => toast('Non sono riuscito a salvare l’articolo.')); return a;
}
/* qta = quantità dello sparo: per gli articoli in bustina sono BUSTINE (in giacenza entrano qta × N pezzi) */
function caricaArt(a, qta, code, nota){
  const n = ppcOf(a), pz = qta * n;
  const patch = {giacenza: fb.increment(pz)}, cc = addCodice(a, code); if (cc) patch.codici = cc;
  a.giacenza = qtaOf(a) + pz;
  fb.updateDoc(fb.doc(fb.db, 'articoli', a.id), patch).catch(() => toast('Non sono riuscito ad aggiornare la giacenza.'));
  const mid = movCarico(a.id, pz, code, n > 1 ? [nota, buTxt(qta) + ' x' + n].filter(Boolean).join(' · ') : nota);
  const row = {code: code || '', aid: a.id, qta: pz, mid, nome: artNome(a), cod: a.codice || '', man: !code}; if (n > 1) row.bu = qta;
  carAdd(row);
  beep(true); flyMsg('ok', n > 1 ? buMsg(a, qta, pz, '+', 'totale') : `+${qta} ${artNome(a)} · ora ${stockOf(a)}`);
}
function caricaL(L, qta, code, nota){
  const a = articoli.find(x => !x.daAbbinare && normCode(x.codice) === L.c);
  if (a) return caricaArt(a, qta, code, nota);
  const k = ppcDesc(L.d), pz = qta * k;
  const n = artDaListino(L, code, pz), mid = movCarico(n.id, pz, code, k > 1 ? [nota, buTxt(qta) + ' x' + k].filter(Boolean).join(' · ') : nota);
  const row = {code: code || '', aid: n.id, qta: pz, mid, nome: artNome(n), cod: n.codice, man: !code, nuovo: true}; if (k > 1) row.bu = qta;
  carAdd(row);
  beep(true); flyMsg('ok', k > 1 ? 'Nuovo in magazzino dal listino: ' + buMsg(n, qta, pz, '+', 'totale') : `Nuovo in magazzino dal listino: +${qta} ${artNome(n)} · ora ${stockOf(n)}`);
}
function sospendi(code, qta){   // codice sconosciuto: nessuna giacenza, i pezzi restano in sospeso finché non si abbina
  let a = codeMap[code] ? artById(codeMap[code]) : null;
  if (a && a.daAbbinare) { a.sospesoQta = sospOf(a) + qta; fb.updateDoc(fb.doc(fb.db, 'articoli', a.id), {sospesoQta: fb.increment(qta)}).catch(() => {}); return a; }
  const id = newId('a'); a = {id, codici: [code], codice: '', descrizione: '', marca: marcaDaEan(code), categoria: '', giacenza: 0, sospesoQta: qta, daAbbinare: true, creato: new Date().toISOString()};
  articoli.push(a); codeMap[code] = id; fb.setDoc(fb.doc(fb.db, 'articoli', id), a).catch(() => toast('Non sono riuscito a salvare il codice nuovo.'));
  return a;
}
function scanCode(raw, qtaRaw){
  const txt = String(raw || '').trim(), code = normCode(txt), qta = Math.max(1, Math.min(9999, parseInt(qtaRaw, 10) || 1));
  if (!code || !usingDb) return;
  const prev = fly, r = riconosci(code);
  if (r.a && !r.a.daAbbinare) { flyLascia(prev); caricaArt(r.a, qta, code); refreshMagazzino(); return; }
  if (r.L) { flyLascia(prev); caricaL(r.L, qta, code); refreshMagazzino(); return; }
  if (!r.a && !isBarcode(code)) { fly = {mode: 'cerca', q: txt, code, qta, sel: 0}; magFlash('idle', 'Scegli l’articolo da caricare nel riquadro giallo.'); refreshMagazzino(); flyFocus(); return; }
  flyLascia(prev);
  const a = sospendi(code, qta);
  carAdd({code, aid: a.id, qta, sosp: true, nome: 'Codice ' + code});
  beep(false); fly = {mode: 'scan', aid: a.id, code, qta, q: '', sel: 0};
  magFlash('new', `Codice ${code} non riconosciuto: +${qta} in sospeso (non ancora in giacenza). Scegli l’articolo qui sotto.`);
  refreshMagazzino(); flyFocus();
}
function flyLascia(prev){   // si spara un altro codice con il riquadro aperto: il precedente resta in sospeso
  if (!prev) return; fly = null;
  if (prev.mode === 'scan' && !prev.queue) toast('Codice ' + prev.code + ' lasciato in sospeso: lo abbini dopo.');
}
function flyMsg(kind, msg){ if ($('#scanFlash')) magFlash(kind, msg); else toast(msg); }
function magFlash(kind, msg){ const f = $('#scanFlash'); if (!f) return; f.className = 'scanflash k-' + kind; f.textContent = msg; }

/* «Questo carico»: un documento carichi/aperto (sopravvive a cambio pagina e ricarica); «Chiudi carico» lo archivia in carichi/{id} */
let car = null, carLoaded = false, carQ = [], carPrev = null, fly = null;
const carVuoto = () => ({id: 'aperto', bolla: '', aperto: new Date().toISOString(), chi: chiSono(), righe: []});
function carSub(){
  if (!usingDb || !canWrite || !fb) return;
  sectionSub('mag-carico', fb.doc(fb.db, 'carichi', 'aperto'), s => {
    car = s.exists() ? s.data() : carVuoto(); if (!Array.isArray(car.righe)) car.righe = [];
    carLoaded = true;
    if (carQ.length) { car.righe = car.righe.concat(carQ); carQ = []; carSave(); }
    refreshMagazzino();
  });
}
function carSave(){
  if (!car || !usingDb) return;
  fb.setDoc(fb.doc(fb.db, 'carichi', 'aperto'), JSON.parse(JSON.stringify(car)))
    .catch(e => toast(e && e.code === 'permission-denied' ? 'Carico non salvato: mancano le regole di «carichi» nella console Firebase.' : 'Carico non salvato.'));
}
function carAdd(r){
  const row = Object.assign({s: newId('s'), t: new Date().toISOString()}, r);
  if (!carLoaded) { carQ.push(row); carSub(); return; }   // il carico aperto non è ancora arrivato: lo aggiungo appena c'è
  car.righe.push(row); if (car.righe.length > 600) car.righe = car.righe.slice(-600); carSave();
}
function carRighe(){ return (car ? car.righe : []).concat(carQ); }
function carRelink(oldId, nid, mid, mq, k){   // codice in sospeso abbinato: le sue righe diventano carico dell'articolo giusto (k = pezzi per bustina)
  const a = artById(nid); let ch = false;
  carRighe().forEach(r => { if (r.aid === oldId && r.sosp) { r.aid = nid; r.sosp = false; r.mid = mid; r.sh = mq; r.nome = artNome(a); r.cod = (a && a.codice) || '';
    if (k > 1) { r.bu = Number(r.qta) || 0; r.qta = r.bu * k; } ch = true; } });
  if (ch && carLoaded) carSave();
}
function carGroups(righe){
  const g = {}, out = [];
  righe.forEach(r => { const k = (r.sosp ? 's:' : '') + r.aid;
    if (!g[k]) { g[k] = {k, aid: r.aid, sosp: !!r.sosp, qta: 0, bu: 0, n: 0, man: 0, last: r, code: r.code}; out.push(g[k]); }
    const x = g[k]; x.qta += Number(r.qta) || 0; x.bu += Number(r.bu) || 0; x.n++; if (r.man) x.man++; x.last = r; if (r.code) x.code = r.code; });
  return out.sort((a, b) => a.last.t < b.last.t ? 1 : -1);
}
function carTot(righe){ const gr = carGroups(righe); return {art: gr.filter(x => !x.sosp).length, pz: righe.reduce((s, r) => s + (Number(r.qta) || 0), 0), sosp: gr.filter(x => x.sosp).length}; }
const carTotHtml = t => `<div class="cartot"><span>${plural(t.art, 'articolo', 'articoli')}</span><span>${plural(t.pz, 'pezzo', 'pezzi')}</span>${t.sosp ? `<span class="w">${t.sosp} in sospeso</span>` : ''}</div>`;
function carRowHtml(x, live){
  const a = artById(x.aid), r = x.last;
  const nome = x.sosp ? 'Codice ' + (x.code || '') : (a ? artNome(a) : r.nome || 'Articolo');
  const det = x.sosp ? ['In sospeso: non ancora in giacenza', hhmm(r.t)]
    : [(a && a.codice) || r.cod, a && a.marca, x.bu ? buTxt(x.bu) + ' x' + ppcOf(a) : '', x.n > 1 ? x.n + ' spari · ultimo ' + hhmm(r.t) : (x.man ? 'caricato a mano · ' : '') + hhmm(r.t)];
  return `<div class="carrow${x.sosp ? ' sosp' : ''}"><span class="q">+${x.qta}</span><span class="m"><strong>${esc(nome)}</strong><small>${det.filter(Boolean).map(esc).join(' · ')}</small></span>
    ${live ? `<span class="caract">${x.sosp && a && a.daAbbinare ? `<button class="btn small primary" data-act="car-abb" data-id="${esc(x.aid)}">Abbina</button>` : ''}<button class="btn small ghost" data-act="car-undo" data-id="${esc(x.k)}" title="Annulla l’ultimo sparo di questa riga">Annulla</button></span>` : ''}</div>`;
}
function carFix(){   // righe in sospeso abbinate altrove (Inventario, import EAN, altro computer): diventano carico
  if (!carLoaded || !artLoaded || !car) return; let ch = false;
  car.righe.forEach(r => { if (!r.sosp) return; const a = artById(r.aid); if (a && a.daAbbinare) return;
    const b = a || (r.code && codeMap[r.code] ? artById(codeMap[r.code]) : null); if (!b || b.daAbbinare) return;
    const k = ppcOf(b), q0 = Number(r.qta) || 0;
    Object.assign(r, {aid: b.id, sosp: false, sh: (k > 1 ? q0 * k : q0) || 1, nome: artNome(b), cod: b.codice || ''}); if (k > 1) { r.bu = q0; r.qta = q0 * k; } ch = true; });
  if (ch) carSave();
}
/* elenchi lunghi (dal v57): «Questo carico» mostra gli ultimi CAR_VIS articoli sparati, l'Inventario MAG_PASSO articoli per volta */
const CAR_VIS = 10, MAG_PASSO = 30;
let carTutti = false, magLim = MAG_PASSO;
const carVecchio = () => !!(car && car.aperto && car.righe && car.righe.length && new Date(car.aperto) < new Date(new Date().setHours(0, 0, 0, 0)));
function carListHtml(){
  if (!carLoaded && !carQ.length) return '<p class="muted">Carico il carico aperto…</p>';
  carFix();
  const righe = carRighe(); if (!righe.length) { carTutti = false; return '<p class="muted" style="margin:10px 0 0">Ancora niente in questo carico: spara il primo codice.</p>'; }
  const gr = carGroups(righe), vis = carTutti ? gr : gr.slice(0, CAR_VIS);
  const avviso = carVecchio() ? `<div class="notice" style="margin:10px 0 0"><span>Carico aperto ${esc(whenTxt(car.aperto))}: quando hai finito di caricare la merce premi «Chiudi carico».</span></div>` : '';
  const piu = gr.length > CAR_VIS ? `<div class="morebar"><small class="muted">${carTutti ? `Tutti i ${gr.length} articoli` : `Ultimi ${CAR_VIS} di ${gr.length} articoli`}</small><button type="button" class="btn small" data-act="car-tutti">${carTutti ? 'Mostra solo gli ultimi ' + CAR_VIS : 'Mostra tutti (' + gr.length + ')'}</button></div>` : '';
  return avviso + carTotHtml(carTot(righe)) + `<div class="carlist">${vis.map(x => carRowHtml(x, true)).join('')}</div>` + piu;
}
function carUndo(k){   // annulla l'ultimo sparo della riga
  const righe = car ? car.righe : []; let i = -1;
  for (let j = righe.length - 1; j >= 0; j--) if ((righe[j].sosp ? 's:' : '') + righe[j].aid === k) { i = j; break; }
  if (i < 0) return;
  const r = righe[i], a = artById(r.aid), q = Number(r.qta) || 0;
  righe.splice(i, 1);
  if (r.sosp) {
    if (a && a.daAbbinare) { a.sospesoQta = sospOf(a) - q;
      if (a.sospesoQta <= 0 && qtaOf(a) <= 0) { articoli = articoli.filter(x => x.id !== a.id); buildCodeMap(); fb.deleteDoc(fb.doc(fb.db, 'articoli', a.id)).catch(() => {}); if (fly && fly.aid === a.id) fly = null; }
      else fb.updateDoc(fb.doc(fb.db, 'articoli', a.id), {sospesoQta: fb.increment(-q)}).catch(() => {}); }
  } else if (a) {
    const solo = r.nuovo && !righe.some(x => x.aid === a.id) && qtaOf(a) === q && !pendOf(a);
    if (solo) { articoli = articoli.filter(x => x.id !== a.id); buildCodeMap(); fb.deleteDoc(fb.doc(fb.db, 'articoli', a.id)).catch(() => {}); }
    else { a.giacenza = qtaOf(a) - q; fb.updateDoc(fb.doc(fb.db, 'articoli', a.id), {giacenza: fb.increment(-q)}).catch(() => {}); }
    if (r.mid && !r.sh) fb.deleteDoc(fb.doc(fb.db, 'movimenti', r.mid)).catch(() => {});
    else movCarico(a.id, -q, r.code, 'Sparo annullato');
  }
  carSave(); magFlash('undo', 'Sparo annullato.'); refreshMagazzino();
}
function carChiudi(){
  const righe = car ? car.righe : []; if (!righe.length) { toast('Il carico è vuoto: niente da chiudere.'); return; }
  const now = new Date().toISOString(), id = 'c' + Date.now().toString(36);
  const d = Object.assign(JSON.parse(JSON.stringify(car)), {id, chiuso: now, chiusoDa: chiSono(), tot: carTot(righe)});
  fb.setDoc(fb.doc(fb.db, 'carichi', id), d).catch(() => toast('Carico non archiviato: riprova.'));
  car = carVuoto(); carSave(); carPrev = null; fly = null;
  toast('Carico chiuso e archiviato. Ne è aperto uno nuovo.'); mounted = null; render();
}
async function carPrevLoad(){
  if (carPrev) { carPrev = null; refreshMagazzino(); return; }
  carPrev = 'load'; refreshMagazzino();
  try { const sn = await fb.getDocs(fb.query(fb.collection(fb.db, 'carichi'), fb.orderBy('chiuso', 'desc'), fb.limit(20)));
    carPrev = sn.docs.map(d => d.data()).filter(d => d.chiuso && d.tipo !== 'scarico').sort((a, b) => a.chiuso < b.chiuso ? 1 : -1);
  } catch(e) { carPrev = null; toast('Non riesco a leggere i carichi precedenti.'); }
  refreshMagazzino();
}
function carPrevHtml(){
  if (!carPrev) return ''; if (carPrev === 'load') return '<p class="muted">Carico l’elenco…</p>';
  if (!carPrev.length) return '<p class="muted">Nessun carico chiuso.</p>';
  return `<h3 class="panel-title" style="margin-top:16px">Carichi precedenti</h3><div class="carlist">` + carPrev.map(c => { const t = c.tot || carTot(c.righe || []);
    return `<details class="carold"><summary><b>${esc(whenTxt(c.chiuso))}</b>${c.bolla ? ' · ' + esc(c.bolla) : ''} <span class="muted">· ${plural(t.pz, 'pezzo', 'pezzi')}${t.sosp ? ' · ' + t.sosp + ' in sospeso' : ''}${c.chiusoDa ? ' · ' + esc(c.chiusoDa) : ''}</span></summary>
      <div class="carlist">${carGroups(c.righe || []).map(x => carRowHtml(x, false)).join('')}</div>${c.id ? `<div class="form-actions"><button class="btn small" data-act="stp-open" data-k="carico" data-id="${esc(c.id)}">${ic('printer', 15)}Stampa questo carico</button></div>` : ''}</details>`; }).join('') + `</div>`;
}

/* ---------- Scarico merci: uscite fuori dagli interventi (banco, reso, guasto, altro) ----------
   «Questo scarico» = carichi/scarico-aperto (tipo 'scarico'); «Chiudi scarico» lo archivia in carichi/s… con chiusoS (non «chiuso»:
   così «Carichi precedenti», ordinato per «chiuso», non li vede e viceversa, senza indici nuovi). Ogni sparo = movimento tipo 'scarico'
   con motivo/rif/nota. «Annulla» non può cancellarlo (regole): aggiunge uno storno tipo 'scarico' con i pezzi in positivo e storno = id. */
/* motivi: [chiave, etichetta, nota obbligatoria]. Per aggiungerne uno: una riga qui */
const SCA_MOTIVI = [['banco', 'Vendita al banco'], ['reso', 'Reso a BFT'], ['guasto', 'Guasto / rotto'], ['altro', 'Altro', true]];
const scaMotLab = k => (SCA_MOTIVI.find(x => x[0] === k) || [])[1] || k || '';
const scaNotaObbl = k => !!(SCA_MOTIVI.find(x => x[0] === k) || [])[2];
let sca = null, scaLoaded = false, scaPrev = null, scaConf = null, scaFly = null;
const scaVuoto = () => ({id: 'scarico-aperto', tipo: 'scarico', motivo: '', rif: '', nota: '', aperto: new Date().toISOString(), chi: chiSono(), righe: []});
const scaLocked = () => !!(sca && sca.righe.length);
function scaSub(){
  if (!usingDb || !canWrite || !fb) return;
  if (!sectionSubs['sca-aperto']) scaLoaded = false;
  sectionSub('sca-aperto', fb.doc(fb.db, 'carichi', 'scarico-aperto'), s => {
    sca = s.exists() ? s.data() : scaVuoto(); if (!Array.isArray(sca.righe)) sca.righe = [];
    scaLoaded = true; scaRender();
  });
}
function scaStop(){ stopSection('sca-aperto'); scaLoaded = false; scaConf = null; scaFly = null; }
function scaSave(){
  if (!sca || !usingDb) return;
  fb.setDoc(fb.doc(fb.db, 'carichi', 'scarico-aperto'), JSON.parse(JSON.stringify(sca))).catch(() => toast('Scarico non salvato.'));
}
function scaCampi(){   // motivo, riferimento e nota scritti ma non ancora salvati (si spara subito dopo averli scritti)
  if (!sca || scaLocked()) return;
  const r = $('#scaRif'), n = $('#scaNota'); let ch = false;
  if (r && r.value.trim().slice(0, 120) !== (sca.rif || '')) { sca.rif = r.value.trim().slice(0, 120); ch = true; }
  if (n && n.value.trim().slice(0, 160) !== (sca.nota || '')) { sca.nota = n.value.trim().slice(0, 160); ch = true; }
  if (ch) scaSave();
}
function scaMotivo(k){
  if (!sca || scaLocked() || !SCA_MOTIVI.some(x => x[0] === k)) return;
  scaCampi(); sca.motivo = k; if (!scaNotaObbl(k)) sca.nota = ''; scaSave(); scaRender(true);
  setTimeout(() => { const i = scaNotaObbl(k) ? $('#scaNota') : $('#scaIn'); if (i) i.focus(); scanStateUpd(); }, 0);
}
function scaMsg(kind, msg){ const f = $('#scanFlash'); if (f) { f.className = 'scanflash k-' + kind; f.textContent = msg; } else toast(msg); }
function scaPronto(){   // motivo (e nota per «Altro») prima di sparare
  if (!scaLoaded || !sca) { scaMsg('bad', 'Aspetta un attimo: sto aprendo lo scarico.'); return false; }
  scaCampi();
  if (!sca.motivo) { beep(false); scaMsg('bad', 'Scegli prima il motivo dello scarico (in alto).'); return false; }
  if (scaNotaObbl(sca.motivo) && !String(sca.nota || '').trim()) { beep(false); scaMsg('bad', 'Con «' + scaMotLab(sca.motivo) + '» scrivi la nota prima di sparare.'); const n = $('#scaNota'); if (n) n.focus(); return false; }
  return true;
}
/* codice → articolo in magazzino, oppure il motivo per cui non si può scaricare */
function scaTrova(code){
  const r = riconosci(code);
  if (r.a && r.a.daAbbinare) return {err: `Il codice ${code} è ancora da abbinare (pezzi in sospeso, non in giacenza): abbinalo prima da Inventario → «Abbina ora». Niente scaricato.`};
  if (r.a) return {a: r.a};
  if (r.L) { const a = articoli.find(x => !x.daAbbinare && normCode(x.codice) === r.L.c); return a ? {a} : {err: `«${r.L.d}» non è in magazzino: niente scaricato.`}; }
  return {err: `Codice ${code} non trovato in magazzino: niente scaricato.`, ignoto: true};
}
function scaCode(raw, qtaRaw){
  const txt = String(raw || '').trim(), code = normCode(txt), qta = Math.max(1, Math.min(9999, parseInt(qtaRaw, 10) || 1));
  if (!code || !usingDb) return;
  if (scaConf) { toast('«' + scaConf.nome + '» non scaricato.'); scaConf = null; }
  scaFly = null;
  if (!scaPronto()) { scaRender(); return; }
  const t = scaTrova(code);
  if (t.ignoto && !isBarcode(code)) { scaFly = {q: txt, qta, sel: 0}; scaMsg('idle', 'Scegli l’articolo da togliere nell’elenco qui sotto.'); scaRender(); scaFocus(); return; }
  if (t.err) { beep(false); scaMsg('bad', t.err); scaRender(); return; }
  scaProva(t.a, qta, code, false);
}
/* conf = quantità dello sparo (bustine per gli articoli in bustina): si tolgono conf × N pezzi */
function scaProva(a, conf, code, man){
  const disp = stockOf(a), k = ppcOf(a), qta = conf * k;
  if (qta > disp) { beep(false); scaConf = {aid: a.id, qta, conf, code, man, nome: artNome(a), disp}; scaMsg('bad', 'Pezzi non sufficienti: conferma qui sopra o spara il codice successivo.'); scaRender(); return; }
  scaricaArt(a, qta, code, man, conf);
}
function scaricaArt(a, qta, code, man, conf){
  const k = ppcOf(a); conf = conf || qta;
  a.giacenza = qtaOf(a) - qta;
  fb.updateDoc(fb.doc(fb.db, 'articoli', a.id), {giacenza: fb.increment(-qta)}).catch(() => toast('Non sono riuscito ad aggiornare la giacenza.'));
  const mid = newId('m'), m = {id: mid, articoloId: a.id, tipo: 'scarico', qta: -qta, motivo: sca.motivo, rif: sca.rif || '', nota: sca.nota || '', chi: chiSono(), ruolo: role || '', quando: new Date().toISOString()};
  if (code) m.codice = code;
  fb.setDoc(fb.doc(fb.db, 'movimenti', mid), m).catch(() => toast('Movimento di scarico non salvato.'));
  const row = {s: newId('s'), t: m.quando, code: code || '', aid: a.id, qta, mid, nome: artNome(a), cod: a.codice || ''}; if (man) row.man = true; if (k > 1) row.bu = conf;
  sca.righe.push(row); if (sca.righe.length > 600) sca.righe = sca.righe.slice(-600);
  scaSave(); beep(true); scaMsg('ok', k > 1 ? buMsg(a, conf, qta, '−', 'ne restano') : `−${qta} ${artNome(a)} · ne restano ${stockOf(a)}`); refreshMagazzino(); scaRender(true);
}
function scaConfOk(){
  const c = scaConf; scaConf = null; if (!c) return;
  const a = artById(c.aid); if (!a || !scaPronto()) { scaRender(); return; }
  scaricaArt(a, c.qta, c.code, c.man, c.conf); scaFocus();
}
function scaConfNo(){ if (scaConf) scaMsg('undo', '«' + scaConf.nome + '» non scaricato.'); scaConf = null; scaRender(); scaFocus(); }
function scaUndo(aid){   // annulla l'ultimo sparo della riga: storno (il movimento di scarico non si cancella) e giacenza rimessa
  if (!sca) return; const righe = sca.righe; let i = -1;
  for (let j = righe.length - 1; j >= 0; j--) if (righe[j].aid === aid) { i = j; break; }
  if (i < 0) return;
  const r = righe[i], q = Number(r.qta) || 0, a = artById(r.aid);
  righe.splice(i, 1);
  if (a) { a.giacenza = qtaOf(a) + q; fb.updateDoc(fb.doc(fb.db, 'articoli', a.id), {giacenza: fb.increment(q)}).catch(() => {}); }
  const mid = newId('m');
  fb.setDoc(fb.doc(fb.db, 'movimenti', mid), {id: mid, articoloId: r.aid, tipo: 'scarico', qta: q, storno: r.mid || '', motivo: sca.motivo, rif: sca.rif || '', nota: sca.nota || '', chi: chiSono(), ruolo: role || '', quando: new Date().toISOString()}).catch(() => {});
  scaSave(); scaMsg('undo', `Annullato: ${q} ${r.nome || artNome(a)} rimess${q === 1 ? 'o' : 'i'} in magazzino.`); refreshMagazzino(); scaRender(true); scaFocus();
}
function scaTot(righe){ const gr = carGroups(righe); return {art: gr.length, pz: righe.reduce((s, r) => s + (Number(r.qta) || 0), 0)}; }
function scaRowHtml(x, live){
  const a = artById(x.aid), r = x.last;
  const det = [(a && a.codice) || r.cod, a && a.marca, x.bu ? buTxt(x.bu) + ' x' + ppcOf(a) : '', x.n > 1 ? x.n + ' spari · ultimo ' + hhmm(r.t) : (x.man ? 'cercato per nome · ' : '') + hhmm(r.t), live && a ? 'ne restano ' + stockOf(a) : ''];
  return `<div class="carrow"><span class="q out">−${x.qta}</span><span class="m"><strong>${esc(a ? artNome(a) : r.nome || 'Articolo')}</strong><small>${det.filter(Boolean).map(esc).join(' · ')}</small></span>
    ${live ? `<span class="caract"><button class="btn small ghost" data-act="sca-undo" data-id="${esc(x.aid)}" title="Annulla l’ultimo sparo di questa riga">Annulla</button></span>` : ''}</div>`;
}
function scaListHtml(){
  if (!scaLoaded) return '<p class="muted">Apro lo scarico…</p>';
  const righe = sca.righe; if (!righe.length) return '<p class="muted" style="margin:10px 0 0">Ancora niente in questo scarico.</p>';
  const t = scaTot(righe);
  return `<div class="cartot"><span>${esc(scaMotLab(sca.motivo))}</span>${sca.rif ? `<span>Rif.: ${esc(sca.rif)}</span>` : ''}<span>${plural(t.art, 'articolo', 'articoli')}</span><span>${plural(t.pz, 'pezzo', 'pezzi')}</span></div>`
    + `<div class="carlist">${carGroups(righe).map(x => scaRowHtml(x, true)).join('')}</div>`;
}
function scaHeadHtml(){   // motivo, riferimento, nota
  if (!scaLoaded) return '<p class="muted">Apro lo scarico…</p>';
  const lk = scaLocked(), m = sca.motivo;
  return `<span class="lbl scalbl">Motivo dello scarico (obbligatorio, vale per tutto lo scarico)</span>
    <div class="scamot" role="group" aria-label="Motivo dello scarico">${SCA_MOTIVI.map(([k, l]) => `<button type="button" class="qc" data-act="sca-mot" data-k="${k}" aria-pressed="${m === k}"${lk && m !== k ? ' disabled' : ''}>${esc(l)}</button>`).join('')}</div>
    <div class="fgrid">${scaNotaObbl(m) ? `<label class="field span2"><span>Nota (obbligatoria con «${esc(scaMotLab(m))}»)</span><input id="scaNota" maxlength="160" value="${esc(sca.nota || '')}" placeholder="Cosa è successo alla merce"${lk ? ' disabled' : ''}></label>` : ''}
      <label class="field span2"><span>Riferimento (facoltativo)</span><input id="scaRif" maxlength="120" value="${esc(sca.rif || '')}" placeholder="Es. nome del cliente al banco, numero DDT di reso"${lk ? ' disabled' : ''}></label></div>
    <p class="scalock">${lk ? 'Motivo e riferimento sono bloccati: per un motivo diverso «Chiudi scarico» qui sotto e ne apri un altro.' : 'Motivo e riferimento si bloccano al primo pezzo scaricato.'}</p>`;
}
function scaConfHtml(){
  const c = scaConf; if (!c) return '';
  const dopo = c.disp - c.qta;
  return `<div class="scaconf" id="scaConf"><b>Attenzione: in magazzino ${c.disp <= 0 ? 'non risulta nessun pezzo' : c.disp === 1 ? 'risulta solo 1 pezzo' : 'risultano solo ' + c.disp + ' pezzi'} di «${esc(c.nome)}».</b>
    <span>Stai togliendo ${c.conf && c.qta !== c.conf ? buTxt(c.conf) + ' = ' : ''}${plural(c.qta, 'pezzo', 'pezzi')}: la giacenza andrà a ${dopo}. Lo scarico lo stesso?</span>
    <div class="flyact"><button type="button" class="btn danger" data-act="sca-conf-ok">Sì, scarica lo stesso</button><button type="button" class="btn ghost" data-act="sca-conf-x">No, lascia stare</button></div>
    <small>Se spari un altro codice, questo non viene scaricato.</small></div>`;
}
/* ricerca per nome: solo articoli già in magazzino */
function scaFlyList(){
  const q = norm(String((scaFly && scaFly.q) || '').trim()); if (!q) return [];
  const parole = q.split(/\s+/);
  return articoli.filter(a => !a.daAbbinare && (h => parole.every(p => h.includes(p)))(norm([a.descrizione, a.codice, a.marca].concat(a.codici || []).join(' '))))
    .sort((x, y) => artNome(x).localeCompare(artNome(y))).slice(0, 8);
}
function scaFlyResHtml(){
  const f = scaFly; if (!f) return '';
  if (!String(f.q || '').trim()) return '<p class="muted" style="margin:0">Scrivi il nome o il codice dell’articolo.</p>';
  const l = scaFlyList(); f.list = l; if (f.sel >= l.length) f.sel = 0;
  if (!l.length) return '<p class="muted" style="margin:0">Nessun articolo in magazzino con questo nome: si scaricano solo articoli già in magazzino.</p>';
  return l.map((a, i) => `<button type="button" class="flyrow${i === f.sel ? ' sel' : ''}" data-act="sca-pick" data-id="${esc(a.id)}"><span><strong>${esc(artNome(a))}</strong><small>${[a.codice, a.marca, 'in magazzino ' + pzBu(stockOf(a), ppcOf(a))].filter(Boolean).map(esc).join(' · ')}</small></span><span class="btn small${i === f.sel ? ' primary' : ''}">Scegli</span></button>`).join('');
}
function scaFlyHtml(){
  const f = scaFly; if (!f) return '';
  return `<div class="abbfly"><h3>Che articolo togli?</h3><div class="hint">pezzi da togliere: <b>${f.qta}</b> · solo articoli già in magazzino</div>
    <label class="field" style="margin:0"><span>Cerca in magazzino</span><input type="search" id="scaQ" value="${esc(f.q || '')}" autocomplete="off" spellcheck="false" placeholder="Nome o codice articolo"></label>
    <div class="flyres" id="scaRes">${scaFlyResHtml()}</div>
    <small class="muted">Frecce ↑↓ e Invio per scegliere.</small>
    <div class="flyact"><button type="button" class="btn ghost" data-act="sca-fly-x">Chiudi</button></div></div>`;
}
function scaPick(id){
  const f = scaFly, a = artById(id); scaFly = null;
  if (!f || !a || a.daAbbinare) { scaRender(); scaFocus(); return; }
  if (!scaPronto()) { scaRender(); return; }
  scaProva(a, f.qta, '', true); scaRender(); scaFocus();
}
function scaKey(e){
  const f = scaFly; if (!f) return;
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const n = (f.list || []).length; if (!n) return; f.sel = (f.sel + (e.key === 'ArrowDown' ? 1 : n - 1)) % n; const r = $('#scaRes'); if (r) r.innerHTML = scaFlyResHtml(); return; }
  if (e.key === 'Escape') { e.preventDefault(); scaFly = null; scaRender(); scaFocus(); return; }
  if (e.key !== 'Enter') return;
  e.preventDefault();
  const v = String(e.target.value || '').trim(), c = normCode(v);
  if (isBarcode(c) || codeMap[c]) { scaFly = null; scaCode(c, ($('#scaQta') || {}).value || 1); return; }   // la pistola ha sparato dentro la ricerca
  f.q = v; const l = scaFlyList(); f.list = l;
  if (l[f.sel]) scaPick(l[f.sel].id);
}
function scaFocus(){ setTimeout(() => { const i = $('#scaQ') || $('#scaIn'); if (i) { i.focus(); try { const n = i.value.length; i.setSelectionRange(n, n); } catch(e){} } scanStateUpd(); }, 0); }
function scaRender(force){   // force: azione dell'utente (motivo, sparo, annulla); senza, non tocco i campi mentre si scrive
  const h = $('#scaHead'); if (h && (force || !(h.contains(document.activeElement) && document.activeElement.tagName === 'INPUT'))) h.innerHTML = scaHeadHtml();
  const c = $('#scaConfBox'); if (c) c.innerHTML = scaConfHtml();
  const fbx = $('#scaFlyBox'); if (fbx) { if (scaFly && fbx.contains(document.activeElement)) { const r = $('#scaRes'); if (r) r.innerHTML = scaFlyResHtml(); } else fbx.innerHTML = scaFlyHtml(); }
  const s = $('#scaIn'); if (s) { const ok = scaLoaded && sca && sca.motivo; s.placeholder = ok ? 'In attesa della pistola…' : 'Scegli prima il motivo qui sopra'; s.closest('.scanrow').classList.toggle('off', !ok); }
  scaRefresh();
}
function scaRefresh(){
  const l = $('#scaList'); if (l) l.innerHTML = scaListHtml();
  const p = $('#scaPrev'); if (p) p.innerHTML = scaPrevHtml();
  const i = $('#scaInfo'); if (i) i.textContent = sca && sca.righe.length ? 'aperto ' + whenTxt(sca.aperto) + (sca.chi ? ' · ' + sca.chi : '') : '';
  if ($('#scaHead') && scaLoaded && !$('#scaHead [data-act="sca-mot"]')) scaRender();
}
function scaChiudi(){
  const righe = sca ? sca.righe : []; if (!righe.length) { toast('Lo scarico è vuoto: niente da chiudere.'); return; }
  const now = new Date().toISOString(), id = 's' + Date.now().toString(36);
  const d = Object.assign(JSON.parse(JSON.stringify(sca)), {id, tipo: 'scarico', chiusoS: now, chiusoDa: chiSono(), tot: scaTot(righe)});
  fb.setDoc(fb.doc(fb.db, 'carichi', id), d).catch(() => toast('Scarico non archiviato: riprova.'));
  sca = scaVuoto(); scaSave(); scaPrev = null; scaConf = null; scaFly = null;
  toast('Scarico chiuso e archiviato. Ne è aperto uno nuovo: scegli il motivo.'); mounted = null; render();
}
async function scaPrevLoad(){
  if (scaPrev) { scaPrev = null; scaRefresh(); return; }
  scaPrev = 'load'; scaRefresh();
  try { const sn = await fb.getDocs(fb.query(fb.collection(fb.db, 'carichi'), fb.orderBy('chiusoS', 'desc'), fb.limit(20)));
    scaPrev = sn.docs.map(d => d.data()).filter(d => d.tipo === 'scarico' && d.chiusoS).sort((a, b) => a.chiusoS < b.chiusoS ? 1 : -1);
  } catch(e) { scaPrev = null; toast('Non riesco a leggere gli scarichi precedenti.'); }
  scaRefresh();
}
function scaPrevHtml(){
  if (!scaPrev) return ''; if (scaPrev === 'load') return '<p class="muted">Carico l’elenco…</p>';
  if (!scaPrev.length) return '<p class="muted">Nessuno scarico chiuso.</p>';
  return `<h3 class="panel-title" style="margin-top:16px">Scarichi precedenti</h3><div class="carlist">` + scaPrev.map(c => { const t = c.tot || scaTot(c.righe || []);
    return `<details class="carold"><summary><b>${esc(whenTxt(c.chiusoS))}</b> · ${esc(scaMotLab(c.motivo))}${c.rif ? ' · ' + esc(c.rif) : ''} <span class="muted">· ${plural(t.pz, 'pezzo', 'pezzi')}${c.chiusoDa ? ' · ' + esc(c.chiusoDa) : ''}</span></summary>
      ${c.nota ? `<p class="muted" style="margin:6px 0">Nota: ${esc(c.nota)}</p>` : ''}<div class="carlist">${carGroups(c.righe || []).map(x => scaRowHtml(x, false)).join('')}</div><div class="form-actions"><button class="btn small" data-act="stp-open" data-k="scarico" data-id="${esc(c.id)}">${ic('printer', 15)}Stampa questo scarico</button></div></details>`; }).join('') + `</div>`;
}
/* testo di un movimento di scarico: motivo (banco, reso…) oppure cliente dell'intervento (matConsolida) */
function movScaTxt(m){
  if (m.motivo) return [m.storno ? 'Annullo: ' + scaMotLab(m.motivo) : scaMotLab(m.motivo), m.rif ? 'Rif. ' + m.rif : '', m.nota || ''].filter(Boolean).join(' · ');
  return [m.nota ? 'Cliente: ' + m.nota : '', m.lavoro || ''].filter(Boolean).join(' · ');
}
const movTipoLab = m => m.tipo === 'scarico' && m.storno !== undefined ? 'Uscita annullata' : ({carico: 'Entrata', scarico: 'Uscita', rettifica: 'Correzione'})[m.tipo] || m.tipo || '';

/* riquadro giallo di abbinamento: mode scan (codice sparato), cerca (nome scritto a mano), inv (conteggio inventario); queue = «Abbina ora» uno dopo l'altro */
function flyList(){
  const f = fly; if (!f || !String(f.q || '').trim()) return [];
  const brand = marcaDaEan(f.code); let l = catSearch(f.q, brand ? 400 : 8);
  if (brand) l = l.filter(L => L.m === brand).concat(l.filter(L => L.m !== brand));
  return l.slice(0, 8);
}
function flyResHtml(){
  const f = fly; if (!f) return '';
  if (!listArr.length) return '<p class="muted" style="margin:0">I listini Somfy/BFT non sono ancora importati: usa «Articolo non a listino».</p>';
  if (!String(f.q || '').trim()) return '<p class="muted" style="margin:0">Scrivi il nome o il codice (es. «deimos 600», «P111», «sonesse»).</p>';
  const l = flyList(); f.list = l; if (f.sel >= l.length) f.sel = 0;
  if (!l.length) return '<p class="muted" style="margin:0">Nessun articolo trovato: prova un’altra parola o usa «Articolo non a listino».</p>';
  const by = {}; articoli.forEach(a => { if (a.codice && !a.daAbbinare) by[normCode(a.codice)] = a; });
  return l.map((L, i) => { const a = by[L.c];
    return `<button type="button" class="flyrow${i === f.sel ? ' sel' : ''}" data-act="fly-pick" data-code="${esc(L.c)}"><span><strong>${esc(L.d)}</strong><small>${esc(L.c)} · ${esc(L.m)}${L.f === 'ricambi' ? ' · ricambio' : ''} · ${a ? 'in magazzino ' + stockOf(a) + ' pz' : 'non in magazzino'}</small></span><span class="btn small${i === f.sel ? ' primary' : ''}">Scegli</span></button>`; }).join('');
}
function flyHtml(){
  const f = fly; if (!f) return '';
  const a = f.aid ? artById(f.aid) : null;
  if (f.aid && (!a || !a.daAbbinare)) { fly = null; return ''; }   // abbinato altrove nel frattempo
  const pref = prefDaEan(f.code), brand = marcaDaEan(f.code);
  const pz = f.mode === 'inv' ? (f.code && inv ? inv.counts['c:' + f.code] || f.qta : f.qta) : a ? sospOf(a) : f.qta;
  const title = f.mode === 'cerca' ? 'Che articolo vuoi caricare?' : `Codice <code>${esc(f.code)}</code> non riconosciuto: che articolo è?`;
  const left = f.queue ? daAbbinare().filter(x => !(f.skip || []).includes(x.id)).length : 0;
  const hint = [brand ? `Inizia con ${pref} → prima gli articoli <b>${esc(brand)}</b>` : '', `${f.mode === 'inv' ? 'pezzi contati' : f.mode === 'cerca' ? 'pezzi da caricare' : 'pezzi in sospeso'}: <b>${pz}</b>`, left > 1 ? `ancora ${left - 1} dopo questo` : ''].filter(Boolean).join(' · ');
  if (f.nuovo) {
    const marche = marcheScelta(brand);
    return `<div class="abbfly"><h3>${title}</h3><div class="hint">${hint}</div>
      <div class="fgrid"><label class="field span2"><span>Descrizione</span><input id="flyD" maxlength="160" placeholder="Es. Staffa di fissaggio motore"></label>
        <label class="field"><span>Marca</span><select id="flyM">${opts(marche, brand)}</select></label>
        <label class="field"><span>Codice articolo (facoltativo)</span><input id="flyC" maxlength="40"></label></div>
      <div class="flyact"><button type="button" class="btn primary" data-act="fly-new-ok">${ic('check', 16)}${f.mode === 'inv' ? 'Crea e conta' : 'Crea e carica'}</button><button type="button" class="btn ghost" data-act="fly-new-x">Torna alla ricerca</button></div></div>`;
  }
  const keep = f.mode === 'cerca' && f.code && !/\s/.test(String(f.q || '').trim());
  return `<div class="abbfly"><h3>${title}</h3><div class="hint">${hint}</div>
    <label class="field" style="margin:0"><span>Cerca nel listino</span><input type="search" id="flyQ" value="${esc(f.q || '')}" autocomplete="off" spellcheck="false" placeholder="Nome o codice articolo"></label>
    <div class="flyres" id="flyRes">${flyResHtml()}</div>
    <small class="muted">Frecce ↑↓ e Invio per scegliere.${f.mode !== 'cerca' ? ' Da ora la pistola riconoscerà questo codice da sola.' : ''}</small>
    <div class="flyact"><button type="button" class="btn" data-act="fly-new">Articolo non a listino</button>
      ${keep ? `<button type="button" class="btn ghost" data-act="fly-keep">È un codice a barre: tienilo in sospeso</button>` : ''}
      <button type="button" class="btn ghost" data-act="fly-later">${f.mode === 'cerca' ? 'Chiudi' : f.queue ? 'Lo abbino dopo (prossimo)' : 'Lo abbino dopo'}</button></div></div>`;
}
function flyRender(focus){ const b = $('#flyBox'); if (b) b.innerHTML = flyHtml(); if (focus) flyFocus(); scanStateUpd(); }
function flyFocus(){ setTimeout(() => { const i = $('#flyQ') || $('#flyD'); if (i) { i.focus(); try { const n = i.value.length; i.setSelectionRange(n, n); } catch(e){} } else { const s = $('#scanIn') || $('#invIn'); if (s) s.focus(); } }, 0); }
function flyBack(){ const s = $('#scanIn') || $('#invIn'); if (s) s.focus(); }
function flyNext(){   // «Abbina ora»: passa al prossimo codice da abbinare
  const f = fly, skip = (f && f.skip) || [];
  const a = daAbbinare().find(x => !skip.includes(x.id));
  if (!a) { fly = null; flyRender(); toast(skip.length ? 'Fatto. Restano ' + plural(skip.length, 'codice', 'codici') + ' da abbinare dopo.' : 'Tutti i codici sono abbinati.'); refreshMagazzino(); return; }
  fly = {mode: 'scan', queue: true, skip, aid: a.id, code: (a.codici || [])[0] || '', q: '', sel: 0}; flyRender(true);
}
function flyDone(){ if (fly && fly.queue) flyNext(); else { fly = null; flyRender(); flyBack(); } refreshMagazzino(); }
function flyPick(L){
  const f = fly; if (!f || !L) return;
  if (f.mode === 'cerca') { fly = null; caricaL(L, f.qta, '', 'caricato a mano'); flyDone(); return; }
  if (f.mode === 'inv') { invAbbina(f, a => a || articoli.find(x => !x.daAbbinare && normCode(x.codice) === L.c) || artDaListino(L, f.code, 0), L); return; }
  const a = artById(f.aid); if (!a || !a.daAbbinare) { flyDone(); return; }
  const q = sospOf(a), nid = abbinaA(a, L), b = artById(nid), k = ppcOf(b);
  beep(true); flyMsg('ok', q && k > 1 ? buMsg(b, q, q * k, '+', 'totale') : `${q ? '+' + q + ' ' : 'Abbinato: '}${artNome(b)} · ora ${stockOf(b)}`);
  flyDone();
}
function flyNuovo(){
  const f = fly; if (!f) return;
  const d = String(($('#flyD') || {}).value || '').trim().slice(0, 160), m = String(($('#flyM') || {}).value || ''), c = normCode(($('#flyC') || {}).value).slice(0, 40);
  if (!d) { toast('Scrivi la descrizione dell’articolo.'); const i = $('#flyD'); if (i) i.focus(); return; }
  if (c && articoli.some(x => !x.daAbbinare && normCode(x.codice) === c)) { toast('Il codice ' + c + ' è già in magazzino: cercalo nella ricerca.'); return; }
  const extra = {descrizione: d, marca: m, codice: c, categoria: ''};
  const nuovo = giac => { const id = newId('a'), a = Object.assign({id, codici: f.code && isBarcode(f.code) ? [f.code] : [], giacenza: giac, daAbbinare: false, creato: new Date().toISOString()}, extra);
    articoli.push(a); buildCodeMap(); fb.setDoc(fb.doc(fb.db, 'articoli', id), a).catch(() => toast('Non sono riuscito a salvare l’articolo.')); return a; };
  if (f.mode === 'inv') { invAbbina(f, a => a || nuovo(0), null, extra); return; }
  if (f.mode === 'cerca') { fly = null; const k = ppcDesc(d), pz = f.qta * k, a = nuovo(pz), mid = movCarico(a.id, pz, '', 'caricato a mano');
    const row = {code: '', aid: a.id, qta: pz, mid, nome: d, cod: c, man: true, nuovo: true}; if (k > 1) row.bu = f.qta;
    carAdd(row); beep(true); flyMsg('ok', k > 1 ? buMsg(a, f.qta, pz, '+', 'totale') : `+${f.qta} ${d} · ora ${stockOf(a)}`); flyDone(); return; }
  const a = artById(f.aid); if (!a || !a.daAbbinare) { flyDone(); return; }
  const q = sospOf(a), nid = abbinaA(a, null, extra), b = artById(nid), k = ppcOf(b);
  beep(true); flyMsg('ok', q && k > 1 ? buMsg(b, q, q * k, '+', 'totale') : `+${q} ${artNome(b)} · ora ${stockOf(b)}`); flyDone();
}
function flyLater(){
  const f = fly; if (!f) return;
  if (f.queue) { f.skip = (f.skip || []).concat([f.aid]); flyNext(); return; }
  if (f.mode === 'scan') toast('Codice ' + f.code + ' in sospeso: i pezzi non entrano in giacenza finché non lo abbini (Inventario → Abbina ora).');
  fly = null; flyRender(); flyBack(); refreshMagazzino();
}
function flyKeep(){   // nome scritto che in realtà è un codice a barre non numerico
  const f = fly; if (!f || f.mode !== 'cerca') return;
  const a = sospendi(f.code, f.qta); carAdd({code: f.code, aid: a.id, qta: f.qta, sosp: true, nome: 'Codice ' + f.code});
  fly = null; magFlash('new', `Codice ${f.code}: +${f.qta} in sospeso.`); flyRender(); flyBack(); refreshMagazzino();
}
function flyKey(e){
  const f = fly; if (!f) return;
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const n = (f.list || []).length; if (!n) return; f.sel = (f.sel + (e.key === 'ArrowDown' ? 1 : n - 1)) % n; const r = $('#flyRes'); if (r) r.innerHTML = flyResHtml(); return; }
  if (e.key === 'Escape') { e.preventDefault(); flyLater(); return; }
  if (e.key !== 'Enter') return;
  e.preventDefault();
  const v = String(e.target.value || '').trim(), c = normCode(v);
  if (isBarcode(c) && !listMap[c]) {   // la pistola ha sparato dentro la ricerca: è il codice successivo
    e.target.value = ''; f.q = '';
    if (f.mode === 'inv') { invScan(c, ($('#invQta') || {}).value || 1); }
    else if (!$('#scanIn')) toast('Per caricare i pezzi vai in Carico merci.');
    else scanCode(c, ($('#scanQta') || {}).value || 1);
    return;
  }
  f.q = v; const l = flyList(); f.list = l;
  if (listMap[c] && !l.includes(listMap[c])) { flyPick(listMap[c]); return; }
  if (l[f.sel]) flyPick(l[f.sel]);
}
function mountMagazzino(){
  if (magTab !== 'carico' && magTab !== 'scarico' && magTab !== 'inventario' && magTab !== 'motori') magTab = 'carico';
  if (magFlt === 'abbinare') magFlt = '';
  if (fly && ((fly.mode === 'inv') !== (magTab === 'inventario' && !!inv) || (fly.mode !== 'inv' && !fly.queue && magTab !== 'carico'))) fly = null;
  if (magTab === 'carico') carSub();
  if (magTab === 'scarico') scaSub(); else scaStop();   // il documento dello scarico aperto si ascolta solo dentro la scheda
  if (magTab === 'motori') ensureMotori();
  const tab = (t, icon, label, pill) => `<button role="tab" data-act="mag-tab" data-tab="${t}" aria-selected="${magTab === t}">${ic(icon, 16)}${label}${pill || ''}</button>`;
  const head = `<div class="pagehead"><div><h2>Magazzino</h2><p class="sub">Somfy e BFT: entrate e uscite con la pistola e controllo della merce</p></div>${canWrite ? `<span class="btnrow" style="align-self:flex-start"><button class="btn lst" id="lstOpenBtn" data-act="lst-open">${ic('filetext', 17)}Listini Somfy / BFT</button><button class="btn primary" id="bftOpenBtn" data-act="bft-open">${ic('cart', 17)}Ordine BFT</button></span>` : ''}</div>
    <div class="subnav" role="tablist" aria-label="Sezioni del magazzino">${tab('carico', 'scan', 'Carico merci')}${tab('scarico', 'boxout', 'Scarico merci')}${tab('inventario', 'box', 'Inventario', '<span class="pill" id="magCntA">0</span><span class="pill warn" id="magCntS"' + (daAbbinare().length ? '' : ' hidden') + ' title="Codici da abbinare">' + daAbbinare().length + '</span><span class="pill bad" id="magCntB"' + (sottoScortaList().length ? '' : ' hidden') + ' title="Articoli sotto scorta">' + sottoScortaList().length + '</span>')}${canWrite ? tab('motori', 'motor', 'Motori smontati', '<span class="pill" id="magCntM">' + motori.filter(mo => mo.stato !== 'usato').length + '</span>') : ''}</div>`;
  let body = '';
  if (magTab === 'motori') {
    body = `${motDraft ? motFormHtml() : ''}<section class="panel"><div class="split"><h2 class="panel-title" style="margin:0">Motori smontati</h2>${motDraft ? '' : `<span class="btnrow"><button class="btn" data-act="stp-open" data-k="mot">${ic('printer', 16)}Stampa</button><button class="btn primary" data-act="mot-new">${ic('plus', 16)}Carica motore</button></span>`}</div>
      <p class="muted" style="margin:6px 0 10px">Pezzi singoli caricati a mano. Per riusarne uno: apri l’intervento → Materiale usato → «Motore smontato». Non li vedono i lavoratori.</p>
      <div class="magtools"><label class="field" style="margin:0;flex:1"><span>Cerca</span><input type="search" id="motQ" value="${esc(motQ)}" placeholder="Marca, modello, matricola, cliente"></label>
        <label class="field" style="margin:0"><span>Mostra</span><select id="motFlt">${opts([['disponibile', 'Disponibili'], ['usato', 'Usati']], motFlt)}</select></label></div>
      <div id="motList" style="margin-top:12px"></div></section>`;
  } else if (magTab === 'carico') {
    body = `<section class="panel scanpanel"><h2 class="panel-title">Merce entrata</h2>
      <form id="scanForm" autocomplete="off"><div class="scanrow">
        <label class="field scanfield"><span>Spara il codice (o scrivi il nome e premi Invio)</span><input id="scanIn" name="code" inputmode="none" autocomplete="off" spellcheck="false" placeholder="In attesa della pistola…"></label>
        <div class="scanqty"><label class="field qtyfield"><span title="Per i ricambi in bustina (SP x25…) il numero conta le bustine">Pezzi / bustine</span><input id="scanQta" name="qta" type="number" min="1" max="9999" value="1" inputmode="numeric"></label>
        <button class="btn primary" type="submit">Aggiungi</button></div></div></form>
      <p class="scanstate" id="scanState"></p>
      <div id="flyBox">${flyHtml()}</div>
      <div class="scanflash k-idle" id="scanFlash" role="status" aria-live="polite">Ogni sparo aggiunge i pezzi indicati. Ricambi in bustina (SP x25…): 1 sparo = 1 bustina, i pezzi li conto io. Per una scatola da 10 pezzi sfusi, scrivi 10 prima di sparare. Senza codice a barre: scrivi il nome nel campo e premi Invio.</div>
    </section>
    <section class="panel" id="carPanel"><div class="split"><h2 class="panel-title" style="margin:0">Questo carico</h2><small class="muted" id="carInfo"></small></div>
      <label class="field" style="margin:10px 0 0"><span>Bolla (facoltativa)</span><input id="carBolla" maxlength="120" placeholder="Fornitore, numero e data del documento" value="${esc((car && car.bolla) || '')}"></label>
      <div id="carList">${carListHtml()}</div>
      <div class="form-actions"><button class="btn primary" data-act="car-close">${ic('check', 16)}Chiudi carico</button><button class="btn" data-act="stp-open" data-k="carico" data-id="aperto">${ic('printer', 16)}Stampa</button><button class="btn ghost" data-act="car-prev">Carichi precedenti</button></div>
      <div id="carPrev"></div></section>`;
  } else if (magTab === 'scarico') {
    body = `<section class="panel scanpanel" id="scaPanel"><h2 class="panel-title">Merce uscita</h2>
      <div class="scainfo">${ic('alert', 18)}<span>Il materiale montato dai clienti NON si scarica qui: si scala da solo quando è segnato nell’intervento.</span></div>
      <div id="scaHead">${scaHeadHtml()}</div>
      <form id="scaForm" autocomplete="off"><div class="scanrow${scaLoaded && sca && sca.motivo ? '' : ' off'}">
        <label class="field scanfield"><span>Spara il codice (o scrivi il nome e premi Invio)</span><input id="scaIn" name="code" inputmode="none" autocomplete="off" spellcheck="false" placeholder="${scaLoaded && sca && sca.motivo ? 'In attesa della pistola…' : 'Scegli prima il motivo qui sopra'}"></label>
        <div class="scanqty"><label class="field qtyfield"><span title="Per i ricambi in bustina (SP x25…) il numero conta le bustine">Pezzi / bustine</span><input id="scaQta" name="qta" type="number" min="1" max="9999" value="1" inputmode="numeric"></label>
        <button class="btn primary" type="submit">Togli</button></div></div></form>
      <p class="scanstate" id="scanState"></p>
      <div id="scaConfBox">${scaConfHtml()}</div>
      <div id="scaFlyBox">${scaFlyHtml()}</div>
      <div class="scanflash k-idle" id="scanFlash" role="status" aria-live="polite">Ogni sparo toglie dal magazzino i pezzi indicati (ricambi in bustina: 1 sparo = 1 bustina intera). Si scaricano solo articoli già in magazzino.</div>
    </section>
    <section class="panel" id="scaPanel2"><div class="split"><h2 class="panel-title" style="margin:0">Questo scarico</h2><small class="muted" id="scaInfo"></small></div>
      <div id="scaList">${scaListHtml()}</div>
      <div class="form-actions"><button class="btn primary" data-act="sca-close">${ic('check', 16)}Chiudi scarico</button><button class="btn" data-act="stp-open" data-k="scarico" data-id="aperto">${ic('printer', 16)}Stampa</button><button class="btn ghost" data-act="sca-prev">Scarichi precedenti</button></div>
      <div id="scaPrev">${scaPrevHtml()}</div></section>`;
  } else if (scoMode && !inv) {
    scoKey = '';
    body = `<section class="panel"><div class="split"><h2 class="panel-title" style="margin:0">Imposta scorte</h2><button class="btn primary" data-act="sco-fine">${ic('check', 16)}Fatto</button></div>
      <p class="muted" style="margin:6px 0 10px">Scrivi la scorta minima nella riga: si salva da sola. Invio passa alla riga dopo. Vuota o 0 = nessun controllo. «Riordina» = quanti pezzi proporre nell’ordine BFT (facoltativa).</p>
      <div class="magtools"><label class="field" style="margin:0;flex:1"><span>Cerca (descrizione o codice)</span><input type="search" id="magQ" value="${esc(magQ)}"></label>
        <label class="field" style="margin:0"><span>Marca</span><select id="magMarca">${opts(marcheFlt(), magMarca)}</select></label></div>
      <div class="scohead" style="margin-top:12px"><span>Articolo</span><span>Ci sono</span><span>Minimo</span><span class="rq">Riordina</span></div>
      <div id="scoList" class="scolist" style="margin-top:4px"></div></section>`;
  } else {
    body = `${inv ? invPanelHtml() : ''}
    <section class="panel"><div class="split"><h2 class="panel-title" style="margin:0">Giacenze</h2>
        ${inv ? '' : `<span class="btnrow"><button class="btn" data-act="stp-open" data-k="giac">${ic('printer', 16)}Stampa giacenze</button><button class="btn" data-act="sco-start">${ic('edit', 16)}Imposta scorte</button><button class="btn" data-act="bu-open">${ic('box', 16)}Articoli in bustina</button><button class="btn" data-act="stp-open" data-k="per">${ic('printer', 16)}Movimenti per periodo</button><button class="btn" data-act="stp-open" data-k="cont">${ic('printer', 16)}Foglio di conteggio</button><button class="btn primary" data-act="inv-start">${ic('scan', 16)}Conteggio inventario</button></span>`}</div>
      <div class="magtools" style="margin-top:12px"><label class="field" style="margin:0;flex:1"><span>Cerca (descrizione, codice articolo o codice a barre)</span><input type="search" id="magQ" value="${esc(magQ)}"></label>
        <label class="field" style="margin:0"><span>Marca</span><select id="magMarca">${opts(marcheFlt(), magMarca)}</select></label>
        <label class="field" style="margin:0"><span>Mostra</span><select id="magFlt">${opts(MAG_FLT, magFlt)}</select></label></div>
      <div id="abbNote"></div>${inv ? '' : `<div id="flyBox">${flyHtml()}</div>`}
      <div id="artList" style="margin-top:12px"></div></section>`;
  }
  $('#app').innerHTML = head + body;
  if (magTab === 'carico') setTimeout(() => { const i = $('#flyQ') || $('#scanIn'); if (i) i.focus(); scanStateUpd(); carInfoUpd(); }, 0);
  if (magTab === 'scarico') setTimeout(() => { scaRefresh(); const i = $('#scaQ') || (sca && sca.motivo ? $('#scaIn') : null); if (i) i.focus(); scanStateUpd(); }, 0);
  if (magTab === 'inventario' && inv) setTimeout(() => { const i = $('#flyQ') || $('#invIn'); if (i) i.focus(); }, 0);
}
function carInfoUpd(){
  const i = $('#carInfo'); if (i) i.textContent = car && car.righe.length ? 'aperto ' + whenTxt(car.aperto) + (car.chi ? ' · ' + car.chi : '') : '';
  const b = $('#carBolla'); if (b && document.activeElement !== b) b.value = (car && car.bolla) || '';
}
const daAbbVecchi = () => daAbbinare().filter(a => qtaOf(a) > 0);   // creati prima del v47: i pezzi erano in giacenza
function abbVecchiSposta(){
  const l = daAbbVecchi(); if (!l.length) return;
  l.forEach(a => { const q = qtaOf(a); a.sospesoQta = sospOf(a) + q; a.giacenza = 0;
    fb.updateDoc(fb.doc(fb.db, 'articoli', a.id), {giacenza: 0, sospesoQta: a.sospesoQta}).catch(() => {});
    movCarico(a.id, -q, (a.codici || [])[0] || '', 'Spostato in sospeso: codice da abbinare'); });
  toast(plural(l.length, 'codice spostato', 'codici spostati') + ' in sospeso. I pezzi tornano in giacenza quando li abbini.'); refreshMagazzino();
}
function scanStateUpd(){
  const st = $('#scanState'); if (!st) return;
  const sid = $('#scaIn') ? 'scaIn' : 'scanIn', on = document.activeElement && document.activeElement.id === sid;
  if (sid === 'scaIn' && !(scaLoaded && sca && sca.motivo)) { st.className = 'scanstate scan-off'; st.textContent = '● Scegli il motivo per iniziare'; return; }
  if (scaFly && !on) { st.className = 'scanstate scan-on'; st.textContent = '● Scegli l’articolo nell’elenco, oppure spara il codice successivo'; return; }
  if (fly && !on) { st.className = 'scanstate scan-on'; st.textContent = '● Scegli l’articolo nel riquadro giallo, oppure spara il codice successivo'; return; }
  st.className = 'scanstate ' + (on ? 'scan-on' : 'scan-off');
  st.innerHTML = on ? '● Pronto: spara il codice' : '● In pausa: <button class="linkbtn" data-act="scan-focus">tocca qui per riprendere a sparare</button>';
}
function artRow(a){
  const q = stockOf(a), low = sottoScorta(a), mn = minOf(a), k = ppcOf(a), pr = listPrice(a);
  const bu = k > 1 && q > 0 ? pzBu(q, k).replace(/^\S+ pz /, '') : '';   // «(5 bustine)»
  return `<button class="artrow${a.daAbbinare ? ' todo' : ''}${low ? ' low' : ''}" data-act="art-open" data-id="${esc(a.id)}">
    <span class="art-main"><strong>${esc(artNome(a))}${buTag(a)}${low ? ' <span class="lowtag">Sotto scorta</span>' : ''}</strong><small>${[a.marca, a.codice ? 'Cod. ' + a.codice : '', (a.codici || []).join(', ')].filter(Boolean).map(esc).join(' · ')}</small></span>
    <span class="art-q${q <= 0 ? ' zero' : ''}${low ? ' low' : ''}"><b>${q}</b><small>pz${bu ? ' ' + esc(bu) : ''}${mn ? ' · minimo ' + mn : ''}${pr !== null ? ' · ' + esc(fmtEur(k > 1 ? prezzoPz(pr, k) : pr)) + (k > 1 ? '/pz' : '') : ''}</small></span></button>`;
}
/* codici a barre: abbinati a mano (codici) o EAN importati da Excel che puntano al codice dell'articolo */
let eanCodSet = null, eanCodSrc = null;
const conBarcode = a => { if ((a.codici || []).some(Boolean)) return true; if (eanCodSrc !== eanMap) { eanCodSrc = eanMap; eanCodSet = new Set(Object.values(eanMap)); }
  return !!(a.codice && eanCodSet.has(normCode(a.codice))); };
function refreshMagazzino(){
  if (bft.open && bft.idxSrc !== listArr) { bftPills(); bftRes(); }
  if (!bft.open && canWrite && listArr.length && bft.idxSrc !== listArr) (window.requestIdleCallback || setTimeout)(() => { if (bft.idxSrc !== listArr) bftIndex(); });
  const ca = $('#magCntA'), cd = null, cl = $('#magCntL');
  { const ml = $('#motList'); if (ml) ml.innerHTML = motListHtml(); const mc = $('#magCntM'); if (mc) mc.textContent = motori.filter(mo => mo.stato !== 'usato').length; }
  const an = $('#abbNote'); if (an) { const n = daAbbinare().length, nv = daAbbVecchi().length;
    an.innerHTML = (n ? `<div class="notice" style="margin:10px 0 0"><span>${plural(n, 'codice da abbinare', 'codici da abbinare')}: i pezzi sono in sospeso e non contano nelle giacenze.</span><button class="btn small primary" data-act="abb-coda">Abbina ora</button></div>` : '')
      + (buDaVerificare().length ? `<div class="notice" style="margin:10px 0 0"><span>${plural(buDaVerificare().length, 'articolo in bustina da verificare', 'articoli in bustina da verificare')}: dimmi se la giacenza di prima era in pezzi o in bustine.</span><button class="btn small primary" data-act="bu-open">Verifica</button></div>` : '')
      + scoNoteHtml()
      + (nv ? `<div class="notice" style="margin:10px 0 0"><span>${plural(nv, 'codice vecchio da abbinare ha', 'codici vecchi da abbinare hanno')} ancora pezzi in giacenza (${daAbbVecchi().reduce((s, a) => s + qtaOf(a), 0)} pz). Spostali in sospeso: i pezzi non si perdono, tornano in giacenza quando li abbini.</span><button class="btn small" data-act="abb-vecchi">Sposta in sospeso</button></div>` : ''); }
  { const s = $('#magCntS'); if (s) { s.textContent = daAbbinare().length; s.hidden = !daAbbinare().length; } }
  { const s = $('#magCntB'), n = sottoScortaList().length; if (s) { s.textContent = n; s.hidden = !n; } }
  scoRefresh();
  const fbx = $('#flyBox'); if (fbx) { if (fly && fbx.contains(document.activeElement)) { const r = $('#flyRes'); if (r) r.innerHTML = flyResHtml(); } else fbx.innerHTML = flyHtml(); }
  if ($('#scaList')) scaRefresh();
  { const cl2 = $('#carList'); if (cl2) cl2.innerHTML = carListHtml(); const cp = $('#carPrev'); if (cp) cp.innerHTML = carPrevHtml(); carInfoUpd(); }
  const il = $('#invList'); if (il) il.innerHTML = invListHtml();
  if (cl) cl.textContent = listArr.length;
  const cr = $('#catRes'); if (cr) cr.innerHTML = catResHtml();
  const ci = $('#catInfo'); if (ci) { if (impPrev && $('#impDyn') && ci.contains(document.activeElement) && document.activeElement.closest('.fgrid')) impDynUpd(); else ci.innerHTML = catInfoHtml(); }   // non togliere il campo mentre si scrive
  const mm = $('#magMarca'); if (mm) { const l = marcheFlt(); if ([...mm.options].map(o => o.value).join('|') !== l.map(x => x[0]).join('|')) mm.innerHTML = opts(l, magMarca); }
  if (ca) ca.textContent = articoli.filter(a => !a.daAbbinare).length;
  if (cd) cd.textContent = daAbbinare().length;
  const al = $('#artList');
  if (al) {
    const q = norm(magQ.trim());
    const l = magFiltrati();   // i codici da abbinare non sono giacenze: hanno l'avviso sopra
    const n = Math.min(l.length, magLim);
    al.innerHTML = l.length ? `<div class="artlist">${l.slice(0, n).map(artRow).join('')}</div>${l.length > MAG_PASSO ? `<div class="morebar"><small class="muted">Mostrati ${n} di ${l.length}</small><span class="btnrow">${n < l.length ? `<button type="button" class="btn small" data-act="mag-piu">Mostra altri ${Math.min(MAG_PASSO, l.length - n)}</button><button type="button" class="btn small ghost" data-act="mag-tutti">Tutti</button>` : `<button type="button" class="btn small ghost" data-act="mag-meno">Mostra meno</button>`}</span></div>` : ''}`
      : `<p class="muted">${magFlt === 'basso' && !q && !magMarca ? 'Nessun articolo sotto scorta.' : l.length || articoli.some(a => !a.daAbbinare) ? 'Nessun articolo corrisponde.' : 'Ancora nessun articolo: inizia da Carico merci.'}</p>`;
  }
  renderArt();
}
/* ---------- Scorta minima: avviso, «Imposta scorte» ---------- */
const scoNum = v => { const n = parseInt(String(v == null ? '' : v).trim(), 10); return isFinite(n) && n > 0 ? Math.min(99999, n) : 0; };
function scoNoteHtml(){
  const n = sottoScortaList().length; if (!n) return '';
  return magFlt === 'basso'
    ? `<div class="notice bad" style="margin:10px 0 0"><span><b>${plural(n, 'articolo sotto scorta', 'articoli sotto scorta')}</b> (mostrati qui sotto). All’ordine BFT vanno solo gli articoli BFT.</span><span class="btnrow"><button class="btn small" data-act="stp-open" data-k="scorta">${ic('printer', 15)}Stampa</button><button class="btn small primary" data-act="bft-basso">${ic('cart', 15)}Ordina a BFT</button></span></div>`
    : `<div class="notice bad" style="margin:10px 0 0"><span><b>${plural(n, 'articolo sotto scorta', 'articoli sotto scorta')}</b>: la disponibilità è arrivata al minimo.</span><span class="btnrow"><button class="btn small" data-act="stp-open" data-k="scorta">${ic('printer', 15)}Stampa</button><button class="btn small primary" data-act="mag-basso">Mostra</button></span></div>`;
}
function scoRows(){
  const q = norm(magQ.trim());
  let l = articoli.filter(a => !a.daAbbinare);
  if (magMarca) l = l.filter(a => artMarca(a) === magMarca);
  if (q) l = l.filter(a => norm([a.descrizione, a.codice, a.marca].concat(a.codici || []).join(' ')).includes(q));
  return l.sort((x, y) => artNome(x).localeCompare(artNome(y))).slice(0, 300);
}
const scoRowHtml = a => `<div class="scorow${sottoScorta(a) ? ' low' : ''}" data-sid="${esc(a.id)}"><span class="art-main"><strong>${esc(artNome(a))}</strong><small>${esc([artMarca(a), a.codice ? 'Cod. ' + a.codice : ''].filter(Boolean).join(' · '))} <span class="saved"></span></small></span>
  <span class="d">${stockOf(a)}<small>pz</small></span>
  <input type="number" min="0" max="99999" inputmode="numeric" enterkeyhint="next" data-sco="${esc(a.id)}" data-k="scortaMin" value="${minOf(a) || ''}" placeholder="—" aria-label="Scorta minima ${esc(artNome(a))}">
  <input class="rq" type="number" min="0" max="99999" inputmode="numeric" enterkeyhint="next" data-sco="${esc(a.id)}" data-k="riordinoQta" value="${rioOf(a) || ''}" placeholder="—" aria-label="Quantità da riordinare ${esc(artNome(a))}"></div>`;
/* l'elenco si ridisegna solo se cambiano le righe: mentre si scrive in una casella si aggiornano solo i numeri */
function scoRefresh(){
  const box = $('#scoList'); if (!box) return;
  const l = scoRows(), key = l.map(a => a.id).join(',') + '|' + l.length;
  if (key !== scoKey || !box.firstElementChild) {
    const f = document.activeElement, fs = f && f.dataset && f.dataset.sco ? [f.dataset.sco, f.dataset.k] : null;
    scoKey = key;
    box.innerHTML = l.length ? l.map(scoRowHtml).join('') + (l.length >= 300 ? '<p class="muted">Mostro i primi 300: affina la ricerca.</p>' : '')
      : `<p class="muted">${articoli.some(a => !a.daAbbinare) ? 'Nessun articolo corrisponde.' : 'Ancora nessun articolo: inizia da Carico merci.'}</p>`;
    if (fs) { const n = box.querySelector(`[data-sco="${CSS.escape(fs[0])}"][data-k="${fs[1]}"]`); if (n) n.focus(); }
    return;
  }
  l.forEach(a => { const r = box.querySelector(`[data-sid="${CSS.escape(a.id)}"]`); if (!r) return;
    r.classList.toggle('low', sottoScorta(a)); const d = r.querySelector('.d'); if (d) d.firstChild.textContent = stockOf(a);
    r.querySelectorAll('input[data-sco]').forEach(i => { if (i !== document.activeElement) { const v = String(Math.floor(Number(a[i.dataset.k]) || 0) || ''); if (i.value !== v) i.value = v; } }); });
}
/* salva un solo campo, e solo se è cambiato */
function scoSave(inp){
  const a = artById(inp.dataset.sco), k = inp.dataset.k; if (!a || (k !== 'scortaMin' && k !== 'riordinoQta')) return;
  const v = scoNum(inp.value); inp.value = v || '';
  if (v === Math.floor(Number(a[k]) || 0)) return;
  a[k] = v;
  fb.updateDoc(fb.doc(fb.db, 'articoli', a.id), {[k]: v}).catch(() => toast('Non sono riuscito a salvare la scorta.'));
  const r = inp.closest('.scorow'); if (r) { r.classList.toggle('low', sottoScorta(a)); const s = r.querySelector('.saved'); if (s) s.textContent = '· salvato ✓'; }
  render();
}
/* Invio: stessa casella nella riga sotto */
function scoNext(inp){
  const all = [...document.querySelectorAll(`#scoList input[data-k="${inp.dataset.k}"]`)], i = all.indexOf(inp);
  scoSave(inp);
  const n = all[i + 1]; if (n) { n.focus(); try { n.select(); } catch(e){} } else inp.blur();
}

/* scheda articolo */
function artSubMov(id){
  if (id === artMovKey) return;
  if (artMovUnsub) { try { artMovUnsub(); } catch(e){} artMovUnsub = null; }
  artMovKey = id || ''; artMov = [];
  if (!id) return;
  artMovUnsub = fb.onSnapshot(fb.query(fb.collection(fb.db, 'movimenti'), fb.where('articoloId', '==', id)), s => {
    artMov = s.docs.map(d => d.data()).sort((a, b) => a.quando < b.quando ? 1 : -1); renderArt(); }, fbSnapErr);
}
function renderArt(){
  let ov = $('#artOverlay');
  const a = artId ? artById(artId) : null;
  artSubMov(a ? a.id : '');
  if (!a) { artId = null; if (ov) { ov.hidden = true; ov.innerHTML = ''; } return; }
  if (!ov) { ov = document.createElement('div'); ov.id = 'artOverlay'; ov.className = 'overlay'; document.body.appendChild(ov); }
  const keep = document.activeElement && ov.contains(document.activeElement) ? document.activeElement.id : '';
  if (keep && ov.innerHTML) { /* l'utente sta scrivendo nella scheda: aggiorno solo lo storico */ const h = $('#artMovList'); if (h) h.innerHTML = artMovHtml(); return; }
  const owner = role === 'titolare';
  const marche = marcheScelta(a.marca);
  ov.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="Scheda articolo">
    <div class="sheet-head"><div><p class="eyebrow">${a.daAbbinare ? 'Codice da abbinare' : 'Articolo'}</p><h2>${esc(artNome(a))}</h2></div>
      <button class="icon-btn" data-act="art-close" aria-label="Chiudi">${ic('x', 20)}</button></div>
    <div class="art-stock"><div><span class="muted">Giacenza${buTag(a)}</span><b class="${stockOf(a) <= 0 || sottoScorta(a) ? 'zero' : ''}">${esc(pzBu(stockOf(a), ppcOf(a)))}</b>${stockOf(a) < 0 ? '<small class="warnx">Sotto zero: usato più di quanto caricato</small>' : ''}${sottoScorta(a) ? '<small class="warnx">Sotto scorta: il minimo è ' + minOf(a) + '</small>' : ''}</div>
      ${owner ? `<button class="btn" data-act="rett-open">${ic('edit', 16)}Correggi giacenza</button>` : '<small class="muted">Le correzioni le fa il titolare.</small>'}</div>
    <div id="rettBox" hidden></div>
    ${a.daAbbinare ? '' : `<div class="artbar" id="artBarBox">${artBarHtml(a)}</div>`}
    ${artListinoHtml(a)}
    <form id="artForm" data-id="${esc(a.id)}"><div class="fgrid">
      <label class="field span2"><span>Descrizione</span><input id="artDesc" name="descrizione" maxlength="160" value="${esc(a.descrizione || '')}" placeholder="Es. Motore scorrevole BFT Deimos"></label>
      <label class="field"><span>Marca</span><select id="artMarca" name="marca">${opts(marche, a.marca || '')}</select></label>
      <label class="field"><span>Codice articolo (del produttore)</span><input id="artCod" name="codice" maxlength="40" value="${esc(a.codice || '')}"></label>
      <label class="field span2"><span>Codici a barre abbinati</span><input id="artBar" name="codici" value="${esc((a.codici || []).join(', '))}"><small class="muted">Separati da virgola. Si riempiono da soli sparando.</small></label>
      <label class="field"><span>Pezzi per confezione</span><input id="artPpc" name="ppc" type="number" min="1" max="9999" inputmode="numeric" value="${esc(a.pezziPerConfezione || '')}" placeholder="${ppcDesc(a.descrizione || (listMap[normCode(a.codice)] || {}).d) > 1 ? 'dalla descrizione: ' + ppcDesc(a.descrizione || (listMap[normCode(a.codice)] || {}).d) : '1 (pezzo singolo)'}"><small class="muted">Bustina «SP x25» = 25. Vuoto = lo ricavo dalla descrizione. La giacenza resta in pezzi.</small></label>
    </div>
    <div class="scobox"><h4>Scorta e riordino</h4><div class="scogrid">
      <label class="field"><span>Scorta minima (pz)</span><input id="artMin" name="scortaMin" type="number" min="0" max="99999" inputmode="numeric" value="${minOf(a) || ''}" placeholder="nessuna"></label>
      <label class="field"><span>Quantità da riordinare</span><input id="artRio" name="riordinoQta" type="number" min="0" max="99999" inputmode="numeric" value="${rioOf(a) || ''}" placeholder="facoltativa"></label></div>
      <p class="muted scohint">Vuota o 0 = nessun controllo. «Quantità da riordinare» = quanti pezzi proporre nell’ordine BFT (es. confezione da 10); se è vuota propongo quelli che mancano per tornare al minimo.</p></div><div class="form-actions"><button class="btn primary" type="submit">${ic('check', 16)}Salva scheda</button>
      ${owner ? `<button class="btn danger" type="button" data-act="art-del" data-id="${esc(a.id)}">${ic('trash', 16)}Elimina articolo</button>` : ''}</div></form>
    <div class="split" style="margin-top:18px"><h3 class="panel-title" style="margin:0">Movimenti</h3><button class="btn small" type="button" data-act="stp-open" data-k="movart">${ic('printer', 15)}Stampa movimenti</button></div><div id="artMovList">${artMovHtml()}</div></div>`;
  ov.hidden = false;
}
function artMovHtml(){
  if (!artMov.length) return '<p class="muted">Nessun movimento registrato.</p>';
  const mot = Object.fromEntries(MOTIVI_RETT.concat([['bustine', 'Rettifica inventario (bustine)']]));
  return `<div class="rows">` + artMov.slice(0, 50).map(m => `<div class="row"><div class="row-main"><strong>${esc(movTipoLab(m))} ${m.qta > 0 ? '+' : ''}${m.qta}</strong>${m.tipo === 'rettifica' ? ` <span class="muted">(${m.prima} → ${m.dopo} pz · ${esc(mot[m.motivo] || m.motivo || '')})</span>` : ''}
    <small>${esc(whenTxt(m.quando))}${m.chi ? ' · ' + esc(m.chi) : ''}${m.motivo && m.tipo === 'scarico' ? ' · ' + esc(movScaTxt(m)) : m.nota ? ' · ' + esc(m.nota) : ''}</small></div></div>`).join('') + `</div>`;
}
function openRett(){
  const a = artById(artId), b = $('#rettBox'); if (!a || !b) return;
  b.hidden = false;
  b.innerHTML = `<div class="rettbox"><h4>Correggi giacenza</h4><p class="muted" style="margin:0">Adesso risultano <b>${stockOf(a)}</b> pezzi. Scrivi quanti ce ne sono davvero.</p>
    <div class="fgrid"><label class="field"><span>Pezzi reali</span><input id="rettQ" type="number" min="0" max="99999" inputmode="numeric" value="${Math.max(0, stockOf(a))}"></label>
    <label class="field"><span>Motivo</span><select id="rettM">${opts(MOTIVI_RETT, 'conteggio')}</select></label>
    <label class="field span2"><span>Nota (facoltativa)</span><input id="rettN" maxlength="120" placeholder="Es. trovato danneggiato in furgone"></label></div>
    <div class="form-actions"><button class="btn primary" data-act="rett-ok">Conferma correzione</button><button class="btn" data-act="rett-cancel">Annulla</button></div></div>`;
  const i = $('#rettQ'); if (i) { i.focus(); i.select(); }
}
function doRett(){
  const a = artById(artId); if (!a || role !== 'titolare') return;
  const v = parseInt(($('#rettQ') || {}).value, 10), m = ($('#rettM') || {}).value || 'altro', nota = String(($('#rettN') || {}).value || '').trim().slice(0, 120);
  if (!isFinite(v) || v < 0) { toast('Scrivi un numero di pezzi valido.'); return; }
  const prima = stockOf(a), d = v - prima, pend = qtaOf(a) - stockOf(a);
  if (!d) { toast('La giacenza è già ' + v + ': niente da correggere.'); const b = $('#rettBox'); if (b) b.hidden = true; return; }
  a.giacenza = v + pend;
  fb.updateDoc(fb.doc(fb.db, 'articoli', a.id), {giacenza: v + pend}).catch(() => toast('Non sono riuscito a salvare la correzione.'));
  const mid = newId('m');
  fb.setDoc(fb.doc(fb.db, 'movimenti', mid), {id: mid, articoloId: a.id, tipo: 'rettifica', qta: d, prima, dopo: v, motivo: m, nota, chi: chiSono(), quando: new Date().toISOString()})
    .catch(e => toast(e && e.code === 'permission-denied' ? 'Solo il titolare può correggere la giacenza.' : 'Correzione non registrata nello storico.'));
  toast('Giacenza corretta: ' + prima + ' → ' + v + ' pz.');
  const ov = $('#artOverlay'); if (ov) ov.innerHTML = ''; renderArt(); refreshMagazzino();
}
function saveArt(f){
  const a = artById(f.dataset.id); if (!a) return;
  const fd = new FormData(f);
  const codici = String(fd.get('codici') || '').split(/[,;\n]/).map(normCode).filter(Boolean).filter((c, i, arr) => arr.indexOf(c) === i);
  const clash = codici.find(c => codeMap[c] && codeMap[c] !== a.id);
  if (clash) { toast('Il codice ' + clash + ' è già abbinato a «' + artNome(artById(codeMap[clash])) + '».'); return; }
  const patch = {descrizione: String(fd.get('descrizione') || '').trim().slice(0, 160), marca: String(fd.get('marca') || ''), codice: normCode(fd.get('codice')).slice(0, 40), codici};
  ['scortaMin', 'riordinoQta'].forEach(k => { const v = scoNum(fd.get(k)); if (v !== Math.floor(Number(a[k]) || 0)) patch[k] = v; });   // solo se cambiati
  { const v = scoNum(fd.get('ppc')), old = parseInt(a.pezziPerConfezione, 10) || 0;   // pezzi per confezione: vuoto = dalla descrizione
    if (v !== old) patch.pezziPerConfezione = v ? Math.min(9999, v) : fb.deleteField(); }
  if (patch.descrizione && a.daAbbinare) {   // scritto a mano: i pezzi in sospeso entrano in giacenza
    const q = sospOf(a); abbinaA(a, null, patch); toast('Scheda salvata: l’articolo passa tra gli Articoli' + (q ? ' con ' + q + ' pz.' : '.'));
    const ov0 = $('#artOverlay'); if (ov0) ov0.innerHTML = ''; renderArt(); refreshMagazzino(); return;
  }
  Object.assign(a, patch); if (patch.pezziPerConfezione !== undefined && typeof patch.pezziPerConfezione !== 'number') delete a.pezziPerConfezione;
  buildCodeMap();
  fb.updateDoc(fb.doc(fb.db, 'articoli', a.id), patch).catch(() => toast('Non sono riuscito a salvare la scheda.'));
  toast(patch.daAbbinare === false ? 'Scheda salvata: l’articolo passa tra gli Articoli.' : 'Scheda salvata.');
  const ov = $('#artOverlay'); if (ov) ov.innerHTML = ''; renderArt(); refreshMagazzino();
}

/* «Associa codice a barre»: si spara l'EAN nella scheda; se è già di un altro articolo avvisa e non salva */
let artBarOn = false;
function artBarHtml(a){
  const n = (a.codici || []).length;
  if (!artBarOn) return `<button class="btn" type="button" data-act="art-bar">${ic('scan', 16)}Associa codice a barre</button>${n ? '' : ' <small class="muted">Questo articolo non ha ancora un codice a barre abbinato.</small>'}`;
  return `<form id="artBarForm" autocomplete="off" class="artbarf"><label class="field" style="margin:0;flex:1"><span>Spara il codice a barre (o scrivilo e premi Invio)</span><input id="artBarIn" autocomplete="off" spellcheck="false" placeholder="In attesa della pistola…"></label>
    <button class="btn primary" type="submit">Associa</button><button class="btn ghost" type="button" data-act="art-bar-x">Annulla</button></form><p class="scanflash k-idle" id="artBarMsg" role="status" aria-live="polite" style="margin:8px 0 0">Il codice resterà abbinato a questo articolo: la pistola lo riconoscerà da sola.</p>`;
}
function artBarOpen(on){ artBarOn = !!on; const b = $('#artBarBox'), a = artById(artId); if (b && a) b.innerHTML = artBarHtml(a); if (on) setTimeout(() => { const i = $('#artBarIn'); if (i) i.focus(); }, 0); }
function artBarSave(raw){
  const a = artById(artId), code = normCode(raw), m = $('#artBarMsg'), msg = (k, t) => { if (m) { m.className = 'scanflash k-' + k; m.textContent = t; } else toast(t); };
  if (!a || !code) return;
  if (code === normCode(a.codice) || (a.codici || []).includes(code)) { beep(true); msg('ok', 'Il codice ' + code + ' è già abbinato a questo articolo.'); return; }
  const altro = codeMap[code] && codeMap[code] !== a.id ? artById(codeMap[code]) : null;
  if (altro) { beep(false); msg('bad', `Il codice ${code} è già di «${artNome(altro)}»${altro.codice ? ' (cod. ' + altro.codice + ')' : ''}${altro.daAbbinare ? ', ancora da abbinare: abbinalo da Inventario → «Abbina ora»' : ''}. Non salvato.`); return; }
  const ce = eanMap[code];
  if (ce && ce !== normCode(a.codice)) { const L = listMap[ce]; beep(false); msg('bad', `Il codice ${code} è già dell’articolo ${ce}${L ? ' «' + L.d + '»' : ''} (codici EAN importati). Non salvato.`); return; }
  a.codici = (a.codici || []).concat([code]); codeMap[code] = a.id;
  fb.updateDoc(fb.doc(fb.db, 'articoli', a.id), {codici: a.codici}).catch(() => toast('Codice a barre non salvato.'));
  beep(true); artBarOn = false; toast('Codice a barre ' + code + ' associato a «' + artNome(a) + '».');
  const ov = $('#artOverlay'); if (ov) ov.innerHTML = ''; renderArt(); refreshMagazzino();
}

/* ---------- Verifica articoli in bustina (una tantum, titolare/ufficio): prima del v58 la giacenza di questi articoli
   poteva essere in bustine o in pezzi. Niente si converte da solo: per ogni articolo si sceglie Sono pezzi / Sono bustine (×N) / A mano.
   Ogni scelta = movimento «rettifica» motivo 'bustine' (data e utente) + articoli.bustineOk = scelta ---------- */
let buOpen = false, buTutti = false, buMano = '';
const buDaVerificare = () => articoli.filter(a => !a.daAbbinare && ppcOf(a) > 1 && !a.bustineOk);
const buElenco = () => articoli.filter(a => !a.daAbbinare && ppcOf(a) > 1 && (buTutti || !a.bustineOk)).sort((x, y) => (!!x.bustineOk - !!y.bustineOk) || artNome(x).localeCompare(artNome(y)));
/* descrizioni rovinate come «SP x2 SNODO SP x2ECULARE» (cod. 2609519): «SP xN» attaccato a una parola, non all'inizio */
const descRovinata = d => /.\bSP\s?x\d+[A-Z]/i.test(String(d || ''));
const descSistemata = d => String(d || '').replace(/(.)\bSP\s?x\d+(?=[A-Z])/gi, '$1SP');
const DESC_FIX = ['2609519'];   // unici corretti in automatico (scelta dell'utente); gli altri solo elencati
function descRovinateList(){
  const out = [], seen = {};
  articoli.filter(a => !a.daAbbinare && descRovinata(a.descrizione)).forEach(a => { const c = normCode(a.codice); if (c) seen[c] = 1; out.push({c: a.codice || '', d: a.descrizione, dove: 'magazzino'}); });
  listArr.filter(L => !seen[L.c] && descRovinata(L.d)).forEach(L => out.push({c: L.c, d: L.d, dove: 'listino'}));
  return out;
}
/* correzione una tantum dell'articolo 2609519 (descrizione in magazzino); nel listino in memoria la sistema buildListino */
function descFixArticoli(){
  if (!canWrite || !usingDb) return;
  articoli.forEach(a => { if (!DESC_FIX.includes(normCode(a.codice)) || !descRovinata(a.descrizione)) return;
    a.descrizione = descSistemata(a.descrizione); fb.updateDoc(fb.doc(fb.db, 'articoli', a.id), {descrizione: a.descrizione}).catch(() => {}); });
}
function buRowHtml(a){
  const k = ppcOf(a), g = stockOf(a), pend = qtaOf(a) - g, comeBu = qtaOf(a) * k - pend;
  const fatto = a.bustineOk ? `<span class="bu-ok">${ic('check', 14)}${{pezzi: 'Erano pezzi', bustine: 'Erano bustine', mano: 'Corretta a mano'}[a.bustineOk] || 'Verificato'}${a.bustineIl ? ' il ' + esc(new Date(a.bustineIl).toLocaleDateString('it-IT')) : ''}</span>` : '';
  return `<div class="bu-row${a.bustineOk ? ' done' : ''}" data-bu="${esc(a.id)}"><div class="bu-t"><strong>${esc(artNome(a))}</strong><small>${esc([a.codice ? 'Cod. ' + a.codice : '', artMarca(a), 'bustina da ' + k + ' pezzi'].filter(Boolean).join(' · '))}</small>
      <span class="bu-g">Giacenza attuale: <b>${g}</b></span>${fatto}</div>
    ${a.bustineOk ? '' : `<div class="bu-acts"><button type="button" class="btn" data-act="bu-pezzi" data-id="${esc(a.id)}"><b>Sono pezzi</b><small>resta ${g} pz</small></button>
      <button type="button" class="btn" data-act="bu-bustine" data-id="${esc(a.id)}"><b>Sono bustine</b><small>${g} × ${k} = ${comeBu} pz</small></button>
      <button type="button" class="btn ghost" data-act="bu-mano" data-id="${esc(a.id)}"><b>A mano</b><small>scrivo i pezzi</small></button></div>
      ${buMano === a.id ? `<form class="bu-mano" data-bumano="${esc(a.id)}" autocomplete="off"><label class="field" style="margin:0"><span>Pezzi reali (singoli)</span><input id="buManoQ" type="number" min="0" max="99999" inputmode="numeric" value="${Math.max(0, g)}"></label><button class="btn primary" type="submit">Conferma</button><button class="btn ghost" type="button" data-act="bu-mano-x">Annulla</button></form>` : ''}`}</div>`;
}
function buRender(){
  let ov = $('#buOv');
  if (!buOpen) { if (ov) ov.remove(); if (!bft.open && !lstOpen) document.body.style.overflow = ''; return; }
  if (!ov) { ov = document.createElement('div'); ov.id = 'buOv'; ov.className = 'lst-ov'; document.body.appendChild(ov); }
  const keep = document.activeElement && document.activeElement.id === 'buManoQ' ? document.activeElement.value : null;
  const l = buElenco(), n = buDaVerificare().length, rov = descRovinateList();
  ov.innerHTML = `<div class="lst-win bu-win" role="dialog" aria-modal="true" aria-labelledby="buTitle">
    <header class="lst-hd"><h2 id="buTitle">${ic('box', 19)}Verifica articoli in bustina</h2><button type="button" class="lst-x" data-act="bu-close" aria-label="Chiudi">${ic('x', 18)}</button></header>
    <div class="lst-body"><p class="bu-intro">I ricambi «SP x25…» sono bustine da 25 pezzi. Da ora la giacenza è sempre in <b>pezzi singoli</b>. Per ogni articolo guarda lo scaffale e scegli com’era contata finora la giacenza: <b>Sono pezzi</b> (resta così), <b>Sono bustine</b> (la moltiplico per i pezzi della bustina) o <b>A mano</b> (scrivi i pezzi). Ogni scelta resta nei movimenti come «Rettifica inventario» con data e utente.</p>
      <div class="split" style="margin:6px 0 10px"><b>${n ? plural(n, 'articolo da verificare', 'articoli da verificare') : 'Tutti gli articoli in bustina sono verificati.'}</b>
        <label class="check"><input type="checkbox" data-act="bu-tutti"${buTutti ? ' checked' : ''}><span>Mostra anche quelli già verificati</span></label></div>
      <div class="bu-list">${l.length ? l.map(buRowHtml).join('') : '<p class="muted">Nessun articolo da mostrare.</p>'}</div>
      ${rov.length ? `<h3 class="panel-title" style="margin-top:18px">Descrizioni da controllare (${rov.length})</h3><p class="muted" style="margin:0 0 8px">«SP xN» attaccato a una parola (es. «SP x2ECULARE» invece di «SPECULARE»). Non le correggo da solo: correggile nella scheda articolo o nel file del listino.</p>
        <div class="bu-list">${rov.map(x => `<div class="bu-row"><div class="bu-t"><strong>${esc(x.d)}</strong><small>${esc((x.c ? 'Cod. ' + x.c + ' · ' : '') + (x.dove === 'listino' ? 'solo nel listino' : 'in magazzino'))} · forse «${esc(descSistemata(x.d))}»</small></div></div>`).join('')}</div>` : ''}
    </div></div>`;
  document.body.style.overflow = 'hidden';
  if (keep !== null) { const i = $('#buManoQ'); if (i) { i.value = keep; i.focus(); } }
}
function buOpenWin(){ if (!canWrite) return; ensureMagData(); buOpen = true; buMano = ''; buRender(); const x = $('#buOv .lst-x'); if (x) x.focus(); }
function buClose(){ buOpen = false; buMano = ''; buRender(); refreshMagazzino(); }
/* scelta: 'pezzi' | 'bustine' | 'mano' (v = pezzi reali) */
function buScegli(id, cosa, v){
  const a = artById(id); if (!a || !canWrite || a.bustineOk) return;
  const k = ppcOf(a), prima = stockOf(a), pend = qtaOf(a) - prima;
  let raw = qtaOf(a);
  if (cosa === 'bustine') raw = qtaOf(a) * k;
  else if (cosa === 'mano') { v = parseInt(v, 10); if (!isFinite(v) || v < 0) { toast('Scrivi un numero di pezzi valido.'); return; } raw = v + pend; }
  const dopo = raw - pend, d = dopo - prima, quando = new Date().toISOString();
  const patch = {bustineOk: cosa, bustineIl: quando, bustineDa: chiSono()}; if (raw !== qtaOf(a)) patch.giacenza = raw;
  Object.assign(a, patch);
  fb.updateDoc(fb.doc(fb.db, 'articoli', a.id), patch).catch(() => toast('Non sono riuscito a salvare la giacenza.'));
  const mid = newId('m'), nota = {pezzi: 'Verifica bustine: la giacenza era già in pezzi', bustine: 'Verifica bustine: erano ' + buTxt(prima) + ' da ' + k + ' pezzi', mano: 'Verifica bustine: pezzi contati a mano'}[cosa];
  fb.setDoc(fb.doc(fb.db, 'movimenti', mid), {id: mid, articoloId: a.id, tipo: 'rettifica', qta: d, prima, dopo, motivo: 'bustine', nota, chi: chiSono(), ruolo: role || '', quando})
    .catch(e => toast(e && e.code === 'permission-denied' ? 'Movimento non registrato: per l’ufficio servono le regole nuove di «movimenti» (vedi note della versione).' : 'Movimento non registrato nello storico.'));
  buMano = ''; toast(artNome(a) + ': ' + (d ? prima + ' → ' + dopo + ' pz.' : 'restano ' + dopo + ' pz.'));
  buRender(); refreshMagazzino();
}

/* ---------- Inventario: conteggio con la pistola e correzioni ---------- */
const INV_KEY = 'effebi-inventario-v1';
function invLoad(){ try { const o = JSON.parse(localStorage.getItem(INV_KEY) || 'null'); if (o && o.counts) inv = o; } catch(e){} }
function invSave(){ try { if (inv) localStorage.setItem(INV_KEY, JSON.stringify(inv)); else localStorage.removeItem(INV_KEY); } catch(e){} }
function invRows(){
  return Object.keys(inv ? inv.counts : {}).map(k => { const a = k.startsWith('c:') ? null : artById(k);
    return {k, a, code: k.startsWith('c:') ? k.slice(2) : '', n: inv.counts[k], sys: a ? stockOf(a) : 0}; });
}
function invScan(raw, qRaw){
  const txt = String(raw || '').trim(), code = normCode(txt), q = Math.max(1, Math.min(9999, parseInt(qRaw, 10) || 1)); if (!code || !inv) return;
  const r = riconosci(code); let a = r.a && !r.a.daAbbinare ? r.a : null;
  if (!a && r.L) a = articoli.find(x => !x.daAbbinare && normCode(x.codice) === r.L.c) || artDaListino(r.L, code, 0);   // dal listino, mai caricato: giacenza 0, il conteggio dirà quanti sono
  const f = $('#invFlash'); fly = null;
  if (a) { const cc = addCodice(a, code); if (cc) fb.updateDoc(fb.doc(fb.db, 'articoli', a.id), {codici: cc}).catch(() => {});
    const k = ppcOf(a);   // bustina: 1 sparo = N pezzi contati
    inv.counts[a.id] = (inv.counts[a.id] || 0) + q * k; invSave(); beep(true);
    if (f) { f.className = 'scanflash k-ok'; f.textContent = k > 1 ? `${artNome(a)}: +${buTxt(q)} (${q * k} pz) — contati ${pzBu(inv.counts[a.id], k)} (a sistema ${stockOf(a)} pz)` : `${artNome(a)}: contati ${inv.counts[a.id]} (a sistema ${stockOf(a)})`; }
  } else if (!r.a && !isBarcode(code)) {   // nome scritto a mano: ricerca, il conteggio va all'articolo scelto
    fly = {mode: 'inv', q: txt, code: '', qta: q, sel: 0};
    if (f) { f.className = 'scanflash k-idle'; f.textContent = 'Scegli l’articolo contato nel riquadro giallo.'; }
  } else {   // sconosciuto (o codice ancora da abbinare): stessa ricerca del carico
    const k = 'c:' + code; inv.counts[k] = (inv.counts[k] || 0) + q; invSave(); beep(false);
    fly = {mode: 'inv', code, qta: q, aid: r.a ? r.a.id : '', q: '', sel: 0};
    if (f) { f.className = 'scanflash k-new'; f.textContent = `Codice ${code} non riconosciuto: contati ${inv.counts[k]}. Scegli l’articolo qui sotto.`; }
  }
  flyRender(!!fly);
  const il = $('#invList'); if (il) il.innerHTML = invListHtml();
}
function invAbbina(f, getArt, L, extra){   // codice contato abbinato dalla ricerca: il conteggio passa all'articolo giusto
  const k = f.code ? 'c:' + f.code : '', n = k ? ((inv && inv.counts[k]) || 0) : f.qta, p = f.aid ? artById(f.aid) : null;
  let a;
  if (p && p.daAbbinare) a = artById(abbinaA(p, L, extra));
  else { a = getArt(null); const cc = addCodice(a, f.code); if (cc) fb.updateDoc(fb.doc(fb.db, 'articoli', a.id), {codici: cc}).catch(() => {}); }
  if (inv && a) { if (k) delete inv.counts[k]; inv.counts[a.id] = (inv.counts[a.id] || 0) + n * ppcOf(a); invSave(); }   // spari di una bustina = N pezzi l'uno
  beep(true); fly = null; flyRender();
  const fl = $('#invFlash'); if (fl && a) { fl.className = 'scanflash k-ok'; fl.textContent = `${artNome(a)}: contati ${inv ? inv.counts[a.id] : n} (a sistema ${stockOf(a)})`; }
  const il = $('#invList'); if (il) il.innerHTML = invListHtml(); flyBack(); refreshMagazzino();
}
function invListHtml(){
  const r = invRows(); if (!r.length) return '<p class="muted" style="margin:0">Ancora nessun pezzo contato.</p>';
  const diff = r.filter(x => x.n !== x.sys).length;
  return `<div class="tbl-wrap"><table class="tbl"><tr><th>Articolo</th><th style="text-align:right">A sistema</th><th style="text-align:right">Contati</th><th style="text-align:right">Differenza</th><th></th></tr>
    ${r.map(x => { const d = x.n - x.sys, k = x.a ? ppcOf(x.a) : 1; return `<tr><td><strong>${esc(x.a ? artNome(x.a) : 'Codice ' + x.code)}</strong>${k > 1 ? buTag(x.a) + `<br><small class="muted">contati ${esc(pzBu(x.n, k))}</small>` : ''}${x.a ? '' : ` <span class="tag late">Da abbinare</span> <button class="btn small" data-act="inv-abb" data-code="${esc(x.code)}">Abbina</button>`}</td>
      <td style="text-align:right">${x.a ? x.sys : '—'}</td><td style="text-align:right"><b>${x.n}</b></td>
      <td style="text-align:right" class="${d ? (d < 0 ? 'neg' : 'pos') : ''}">${d > 0 ? '+' : ''}${d}</td>
      <td style="white-space:nowrap"><button class="btn small ghost" data-act="inv-d" data-k="${esc(x.k)}" data-d="-1" aria-label="Uno in meno">−</button><button class="btn small ghost" data-act="inv-d" data-k="${esc(x.k)}" data-d="1" aria-label="Uno in più">+</button></td></tr>`; }).join('')}</table></div>
    <p class="muted" style="margin:8px 0 0">${plural(r.length, 'articolo contato', 'articoli contati')}, ${plural(diff, 'con differenza', 'con differenza')}. Gli articoli che non conti restano come sono.</p>`;
}
function invPanelHtml(){
  const owner = role === 'titolare';
  return `<section class="panel invpanel"><div class="split"><h2 class="panel-title" style="margin:0">Conteggio inventario</h2><small class="muted">iniziato ${esc(whenTxt(inv.start))}</small></div>
    <p class="muted" style="margin:6px 0 10px">Spara ogni pezzo che trovi sullo scaffale. Alla fine il gestionale confronta i pezzi contati con quelli a sistema.</p>
    <form id="invForm" autocomplete="off"><div class="scanrow">
      <label class="field scanfield"><span>Spara il codice a barre</span><input id="invIn" inputmode="none" autocomplete="off" spellcheck="false" placeholder="In attesa della pistola…"></label>
      <div class="scanqty"><label class="field qtyfield"><span title="Per i ricambi in bustina (SP x25…) il numero conta le bustine">Pezzi / bustine</span><input id="invQta" type="number" min="1" max="9999" value="1" inputmode="numeric"></label>
      <button class="btn primary" type="submit">Conta</button></div></div></form>
    <div id="flyBox">${flyHtml()}</div>
    <div class="scanflash k-idle" id="invFlash" role="status" aria-live="polite">Ricambi in bustina (SP x25…): 1 sparo = 1 bustina, i pezzi li conto io. Per una scatola da 10 pezzi sfusi, scrivi 10 prima di sparare.</div>
    <div id="invList" style="margin-top:12px">${invListHtml()}</div>
    <div class="form-actions">${owner ? `<button class="btn primary" data-act="inv-apply">${ic('check', 16)}Applica le correzioni</button>` : '<small class="muted">Le correzioni le conferma il titolare: il conteggio resta salvato su questo computer.</small>'}
      <button class="btn" data-act="inv-cancel">Annulla conteggio</button></div></section>`;
}
function invApply(){
  if (!inv || role !== 'titolare') return;
  const r = invRows(), when = new Date(), nota = 'Inventario del ' + when.toLocaleDateString('it-IT');
  let n = 0;
  r.forEach(x => {
    let a = x.a;
    if (!a) {   // codice non abbinato: i pezzi contati restano in sospeso (non in giacenza) finché non si abbina
      const p = codeMap[x.code] ? artById(codeMap[x.code]) : null;
      if (p && p.daAbbinare) { p.sospesoQta = x.n; fb.updateDoc(fb.doc(fb.db, 'articoli', p.id), {sospesoQta: x.n}).catch(() => {}); }
      else { const id = newId('a'), na = {id, codici: [x.code], codice: '', descrizione: '', marca: marcaDaEan(x.code), categoria: '', giacenza: 0, sospesoQta: x.n, daAbbinare: true, creato: when.toISOString()};
        articoli.push(na); fb.setDoc(fb.doc(fb.db, 'articoli', id), na).catch(() => {}); }
      n++; return; }
    const prima = stockOf(a), d = x.n - prima, pend = qtaOf(a) - stockOf(a); if (!d) return;
    a.giacenza = x.n + pend; n++;
    fb.updateDoc(fb.doc(fb.db, 'articoli', a.id), {giacenza: x.n + pend}).catch(() => {});
    const mid = newId('m');
    fb.setDoc(fb.doc(fb.db, 'movimenti', mid), {id: mid, articoloId: a.id, tipo: 'rettifica', qta: d, prima, dopo: x.n, motivo: 'conteggio', nota, chi: chiSono(), quando: when.toISOString()}).catch(() => {});
  });
  buildCodeMap(); inv = null; invSave();
  toast(n ? 'Inventario applicato: ' + plural(n, 'giacenza corretta', 'giacenze corrette') + '.' : 'Inventario chiuso: tutto corrispondeva.');
  mounted = null; render();
}

/* ---------- Magazzino fase 2: listini Somfy/BFT ---------- */
const FONTI = {prodotti: 'Listino prodotti', ricambi: 'Listino ricambi'};
const marcaOf = c => /^26/.test(c) ? 'BFT' : 'Somfy';
/* ricambi finiti nel listino prodotti: descrizione che inizia con la parola «SP» da sola (es. «SP SCHEDA LINX»),
   non «SP3500 MOTORE» né «SPIRA»; per sicurezza anche i codici che iniziano per SP */
const fonteOf = (c, d, f) => /^SP/.test(c) || /^\s*SP(?![A-Z0-9])/i.test(d || '') ? 'ricambi' : f;
function buildListino(){
  listMap = {}; listArr = [];
  const docs = listinoDocs.filter(d => Array.isArray(d.items)).sort((a, b) => (a.fonte === b.fonte ? (a.parte || 0) - (b.parte || 0) : a.fonte === 'prodotti' ? -1 : 1));
  docs.forEach(d => d.items.forEach(it => { const c = normCode(it.c); if (!c || listMap[c]) return;
    const o = {c, d: DESC_FIX.includes(c) && descRovinata(it.d) ? descSistemata(it.d) : String(it.d || ''), p: typeof it.p === 'number' ? it.p : null, m: it.m || marcaOf(c), f: fonteOf(c, it.d, d.fonte)}; listMap[c] = o; listArr.push(o); }));
  buildEanMap(listinoDocs);
}
const listPrice = a => { const L = a && a.codice ? listMap[normCode(a.codice)] : null; return L && L.p !== null ? L.p : null; };
const listInfo = f => listinoDocs.find(d => d.id === 'info-' + f);
/* lettore .xlsx essenziale (zip + xml) senza librerie esterne */
async function unzipEntries(buf){
  const dv = new DataView(buf), u8 = new Uint8Array(buf), dec = new TextDecoder();
  let eocd = -1; for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 70000); i--) { if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; } }
  if (eocd < 0) throw new Error('Il file non sembra un Excel .xlsx');
  const n = dv.getUint16(eocd + 10, true); let off = dv.getUint32(eocd + 16, true); const out = {};
  for (let k = 0; k < n; k++) {
    if (dv.getUint32(off, true) !== 0x02014b50) break;
    const method = dv.getUint16(off + 10, true), csize = dv.getUint32(off + 20, true), nl = dv.getUint16(off + 28, true), el = dv.getUint16(off + 30, true), cl = dv.getUint16(off + 32, true), lho = dv.getUint32(off + 42, true);
    const name = dec.decode(u8.subarray(off + 46, off + 46 + nl));
    out[name] = {method, csize, lho}; off += 46 + nl + el + cl;
  }
  out.__read = async name => { const e = out[name]; if (!e) return null;
    const ln = dv.getUint16(e.lho + 26, true), le = dv.getUint16(e.lho + 28, true), start = e.lho + 30 + ln + le, data = u8.subarray(start, start + e.csize);
    if (e.method === 0) return dec.decode(data);
    const ds = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return await new Response(ds).text(); };
  return out;
}
async function readXlsx(file){
  const z = await unzipEntries(await file.arrayBuffer()), P = new DOMParser();
  const xml = async n => { const t = await z.__read(n); return t ? P.parseFromString(t, 'application/xml') : null; };
  const ss = [], sx = await xml('xl/sharedStrings.xml');
  if (sx) [...sx.getElementsByTagName('si')].forEach(si => ss.push([...si.getElementsByTagName('t')].map(t => t.textContent).join('')));
  let sheet = 'xl/worksheets/sheet1.xml';
  try { const wb = await xml('xl/workbook.xml'), rel = await xml('xl/_rels/workbook.xml.rels');
    const first = wb.getElementsByTagName('sheet')[0], rid = first && (first.getAttribute('r:id') || first.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id'));
    const r = rel && [...rel.getElementsByTagName('Relationship')].find(x => x.getAttribute('Id') === rid);
    if (r) { const tg = r.getAttribute('Target'); sheet = tg.startsWith('/') ? tg.slice(1) : 'xl/' + tg.replace(/^\.\//, ''); }
  } catch(e){}
  const sh = await xml(sheet); if (!sh) throw new Error('Foglio non trovato nel file');
  const colIdx = ref => { const m = /^([A-Z]+)/.exec(ref || ''); if (!m) return -1; let n = 0; for (const ch of m[1]) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };
  return [...sh.getElementsByTagName('row')].map(row => { const arr = [];
    [...row.getElementsByTagName('c')].forEach((c, i) => { const t = c.getAttribute('t'), v = c.getElementsByTagName('v')[0], ix = colIdx(c.getAttribute('r')); let val = null;
      if (t === 's') val = v ? ss[Number(v.textContent)] : ''; else if (t === 'inlineStr') val = [...c.getElementsByTagName('t')].map(x => x.textContent).join('');
      else if (t === 'str' || t === 'e') val = v ? v.textContent : ''; else if (t === 'b') val = v ? v.textContent === '1' : false;
      else if (v) { const num = Number(v.textContent); val = isFinite(num) ? num : v.textContent; }
      arr[ix >= 0 ? ix : i] = val; });
    return arr; });
}
function readCsv(text){
  const sep = (text.split('\n')[0].match(/;/g) || []).length > (text.split('\n')[0].match(/,/g) || []).length ? ';' : ',';
  return text.split(/\r?\n/).filter(l => l.trim()).map(l => { const out = []; let cur = '', q = false;
    for (const ch of l) { if (ch === '"') q = !q; else if (ch === sep && !q) { out.push(cur); cur = ''; } else cur += ch; } out.push(cur);
    return out.map(x => { const t = x.trim(); const n = Number(t.replace(/\./g, '').replace(',', '.')); return t && /^-?[\d.,]+$/.test(t) && isFinite(n) ? n : t; }); });
}
const cellStr = v => v === null || v === undefined ? '' : typeof v === 'number' ? (Number.isInteger(v) ? String(v) : String(v)) : String(v).replace(/ /g, ' ').replace(/\s+/g, ' ').trim();
function parseListino(rows){
  let h = -1, ci = -1, di = -1, pi = -1;
  for (let r = 0; r < Math.min(15, rows.length); r++) {
    const row = (rows[r] || []).map(x => cellStr(x).toLowerCase());
    const p = row.findIndex(x => /prezzo|price|listino|euro|€/.test(x)); if (p < 0) continue;
    const c = row.findIndex(x => /codice|prodotto|articolo|mdm|code|cod\./.test(x));
    const d = row.findIndex((x, i) => i !== c && /descr|nome|denominaz/.test(x));
    if (c >= 0) { h = r; ci = c; pi = p; di = d >= 0 ? d : [0, 1, 2].find(i => i !== c && i !== p); break; }
  }
  if (h < 0) throw new Error('Non trovo le colonne: servono codice, descrizione e prezzo.');
  const head = rows[h].map(cellStr), items = [], skip = [], seen = {};
  for (let r = h + 1; r < rows.length; r++) {
    const row = rows[r] || [], c = normCode(cellStr(row[ci])), d = cellStr(row[di]);
    const pr = typeof row[pi] === 'number' ? Math.round(row[pi] * 100) / 100 : (isFinite(Number(String(row[pi] || '').replace(',', '.'))) && String(row[pi] || '').trim() ? Math.round(Number(String(row[pi]).replace(',', '.')) * 100) / 100 : null);
    if (!c && !d) continue;
    if (!c || seen[c]) { skip.push(r + 1); continue; }
    seen[c] = 1; items.push([c, d.slice(0, 120), pr, marcaOf(c)]);
  }
  return {items, skip, cols: {codice: head[ci], descrizione: head[di], prezzo: head[pi]}};
}
const MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
function versioneDa(nome){ const n = String(nome).toLowerCase(), m = MESI.findIndex(x => n.includes(x)), y = (n.match(/20\d\d/) || [])[0];
  return m >= 0 && y ? MESI[m] + ' ' + y : new Date().toLocaleDateString('it-IT', {month: 'long', year: 'numeric'}); }
async function prepImport(file){
  try {
    const rows = /\.csv$/i.test(file.name) ? readCsv(await file.text()) : await readXlsx(file);
    const r = parseListino(rows);
    impPrev = Object.assign(r, {file: file.name, fonte: /ricamb/i.test(file.name) ? 'ricambi' : 'prodotti', versione: versioneDa(file.name), modo: 'aggiungi', marcaMan: false, marca: '', busy: false});
  } catch(e) { impPrev = {err: (e && e.message) || 'File non leggibile'}; }
  refreshMagazzino();
}
/* Import del listino (dal v82): «Aggiungi al listino» non cancella nulla (stesso codice = aggiornato), «Sostituisci» toglie solo gli articoli
   assenti dal file E delle marche presenti nel file. Si unisce dai documenti veri (listinoDocs), non da listArr che è già sistemato per lo schermo. */
const impDocs = f => listinoDocs.filter(d => d.fonte === f && !d.info && !d.ean && Array.isArray(d.items)).sort((a, b) => (Number(a.parte) || 0) - (Number(b.parte) || 0));
const impMarcaIt = it => it.m || marcaOf(normCode(it.c));
/* marca scritta a mano: se esiste già (anche con altre maiuscole) vale il nome già usato, così «bft» resta BFT */
function impMarcaMan(v){ v = String(v || '').replace(/\s+/g, ' ').trim().slice(0, 40); return v ? marcheNote().find(x => norm(x) === norm(v)) || v : ''; }
function impCalc(P){
  const f = P.fonte, g = f === 'prodotti' ? 'ricambi' : 'prodotti', sost = P.modo === 'sostituisci', man = P.marcaMan ? impMarcaMan(P.marca) : '';
  const file = P.items.map(x => ({c: x[0], d: x[1], p: x[2], m: man || x[3]})), byC = {}; file.forEach(x => { byC[x.c] = x; });
  const marche = new Set(file.map(x => norm(x.m))), visti = {}, agg = new Set(), cambi = {}, eliminati = [], items = [], altri = [];
  const aggiorna = it => { const n = byC[normCode(it.c)], prima = impMarcaIt(it);
    if (!agg.has(n.c) && prima !== n.m) { const k = prima + ' → ' + n.m; cambi[k] = (cambi[k] || 0) + 1; }
    agg.add(n.c);   // «Aggiungi» non cancella nulla: una casella vuota nel file non toglie il prezzo o la descrizione che c'erano
    return Object.assign({}, it, n, sost ? {} : {d: n.d || it.d || '', p: n.p === null && typeof it.p === 'number' ? it.p : n.p}); };
  impDocs(f).forEach(d => d.items.forEach(it => { const c = normCode(it.c); if (!c || visti[c]) return; visti[c] = 1;
    if (byC[c]) items.push(aggiorna(it));
    else if (sost && marche.has(norm(impMarcaIt(it)))) eliminati.push(it);
    else items.push(it); }));
  /* codice che sta nell'altro listino: si aggiorna là, altrimenti sarebbe doppio (e nascosto) */
  impDocs(g).forEach(d => { if (d.items.some(it => byC[normCode(it.c)])) altri.push(Object.assign({}, d, {items: d.items.map(it => byC[normCode(it.c)] ? aggiorna(it) : it)})); });
  const nuovi = file.filter(x => !agg.has(x.c)); nuovi.forEach(x => items.push(x));
  const tutti = new Set(items.map(x => normCode(x.c))); impDocs(g).forEach(d => d.items.forEach(it => { const c = normCode(it.c); if (c) tutti.add(c); }));
  return {file, items, altri, eliminati, cambi, nuovi: nuovi.length, aggiornati: agg.size, totale: items.length, tutti: tutti.size};
}
const impPerMarca = l => { const n = {}; l.forEach(x => { const m = impMarcaIt(x); n[m] = (n[m] || 0) + 1; }); return Object.keys(n).sort().map(m => m + ' ' + n[m]).join(' · '); };
/* il listino attuale è tutto in memoria? Se no l'import si ferma: unendo a metà si perderebbero articoli */
function impFermo(){
  if (!usingDb || !fb) return 'Serve la connessione all’archivio.';
  if (!lstLoaded) return 'Import fermato: il listino attuale non è ancora caricato. Attendi qualche secondo e riprova.';
  const manca = ['prodotti', 'ricambi'].some(f => { const i = listInfo(f); return i && impDocs(f).reduce((s, d) => s + d.items.length, 0) < (Number(i.n) || 0); });
  return manca ? 'Import fermato: il listino attuale non è caricato per intero. Ricarica la pagina e riprova.' : '';
}
async function doImport(){
  const P = impPrev; if (!P || P.err || P.busy || role !== 'titolare') return;
  if (P.marcaMan && !impMarcaMan(P.marca)) { toast('Scrivi la marca, oppure scegli «Automatica».'); const i = $('#impMarcaTx'); if (i) i.focus(); return; }
  if (!P.items.length) { toast('Nel file non ci sono articoli da importare.'); return; }
  const ferma = t => { P.busy = false; impDynUpd(); toast(t); };
  let stop = impFermo(); if (stop) { ferma(stop); return; }
  P.busy = true; impDynUpd();
  /* 2 letture: senza rete, o se un altro PC ha appena importato, la copia in memoria non è quella vera */
  try {
    const sn = await Promise.all(['prodotti', 'ricambi'].map(f => fb.getDoc(fb.doc(fb.db, 'listino', 'info-' + f))));
    if (daCache(...sn)) stop = 'Import fermato: serve la connessione a internet.';
    else if (sn.some((d, i) => { const a = d.exists() ? d.data() : null, b = listInfo(['prodotti', 'ricambi'][i]); return !a !== !b || (a && (a.importato || '') !== (b.importato || '')); })) stop = 'Import fermato: il listino in memoria non è aggiornato. Ricarica la pagina e riprova.';
  } catch(e) { stop = 'Import fermato: non riesco a leggere il listino attuale. Controlla la connessione e riprova.'; }
  if (impPrev !== P) return;   // annullato nel frattempo
  stop = stop || impFermo(); if (stop) { ferma(stop); return; }
  const f = P.fonte, U = impCalc(P), CH = 800, parts = Math.ceil(U.items.length / CH);
  if (U.eliminati.length && !confirm(`ATTENZIONE: verranno eliminati ${plural(U.eliminati.length, 'articolo', 'articoli')} dal ${FONTI[f].toLowerCase()}, perché non sono nel file.\n\nMarche: ${impPerMarca(U.eliminati)}\n\nTotale finale: ${U.totale} articoli. Continuare?`)) { ferma('Import annullato: non è cambiato nulla.'); return; }
  try {   // tutto insieme: o si salva tutto o niente
    const b = fb.writeBatch(fb.db), ref = id => fb.doc(fb.db, 'listino', id);
    for (let i = 0; i < parts; i++) b.set(ref(f + '-' + (i + 1)), {id: f + '-' + (i + 1), fonte: f, parte: i + 1, items: U.items.slice(i * CH, (i + 1) * CH)});
    impDocs(f).forEach(d => { if (Number(d.parte) > parts) b.delete(ref(d.id)); });
    U.altri.forEach(d => b.set(ref(d.id), d));
    b.set(ref('info-' + f), {id: 'info-' + f, fonte: f, info: true, n: U.totale, versione: P.versione, file: P.file, importato: new Date().toISOString(), chi: chiSono()});
    await b.commit();
  } catch(e) { ferma('Import non riuscito: ' + ((e && e.code) || 'errore') + '. Non è cambiato nulla, riprova.'); return; }
  if (impPrev === P) impPrev = null;
  toast(`${FONTI[f]}: ${U.nuovi} nuovi, ${U.aggiornati} aggiornati, ${U.eliminati.length} eliminati · totale ${U.totale}.`);
  setTimeout(() => { const n = autoAbbina(); if (n) toast(n + ' codici da abbinare riconosciuti dal listino.'); refreshMagazzino(); }, 300);
}
/* anteprima: i campi restano fermi mentre si scrive, si ridisegna solo #impDyn (esempi, conteggi e tasto) */
function impLeggi(){
  const P = impPrev; if (!P || P.err || !$('#impDyn')) return;
  P.modo = $('#impModo').value; P.fonte = $('#impFonte').value; P.marcaMan = $('#impMarcaSel').value === 'mano'; P.marca = $('#impMarcaTx').value;
  const v = $('#impVer').value.trim(); if (v) P.versione = v.slice(0, 40);
  $('#impMarcaBox').hidden = !P.marcaMan; impDynUpd();
}
function impDynUpd(){ const d = $('#impDyn'); if (d && impPrev && !impPrev.err) d.innerHTML = impDynHtml(impPrev); }
function impDynHtml(P){
  const stop = impFermo(), U = impCalc(P), noMarca = P.marcaMan && !impMarcaMan(P.marca), np = P.items.filter(x => x[2] === null).length, cambi = Object.keys(U.cambi);
  return `<p>${P.items.length} articoli nel file${noMarca ? '' : ' · ' + esc(impPerMarca(U.file))}${np ? ` · <span class="warnx">${np} senza prezzo</span>` : ''}${P.skip.length ? ` · ${P.skip.length} righe saltate (codice vuoto o ripetuto)` : ''}</p>
    <div class="tbl-wrap"><table class="tbl"><tr><th>Codice</th><th>Descrizione</th><th>Marca</th><th>Prezzo</th></tr>${U.file.slice(0, 5).map(x => `<tr><td>${esc(x.c)}</td><td>${esc(x.d)}</td><td>${noMarca ? '—' : esc(x.m)}</td><td>${x.p === null ? '—' : esc(fmtEur(x.p))}</td></tr>`).join('')}</table></div>
    ${stop ? `<div class="notice bad"><span>${esc(stop)}</span></div>` : noMarca ? '<p class="warnx">Scrivi la marca per vedere cosa cambia.</p>'
      : `<p id="impConti"><b>${U.nuovi}</b> nuovi · <b>${U.aggiornati}</b> aggiornati · ${U.eliminati.length ? `<span class="warnx"><b>${U.eliminati.length}</b> eliminati (${esc(impPerMarca(U.eliminati))})</span>` : '<b>0</b> eliminati'} · totale finale <b>${U.totale}</b></p>
      ${U.tutti !== U.totale ? `<p class="muted">Totale del ${FONTI[P.fonte].toLowerCase()}. Prodotti e ricambi insieme: ${U.tutti} articoli.</p>` : ''}
      ${cambi.length ? `<p class="warnx" id="impCambi">Attenzione, articoli che cambiano marca: ${cambi.map(k => esc(k) + ' (' + U.cambi[k] + ')').join(', ')}. Controlla la scelta «Marca».</p>` : ''}`}
    <p class="muted">Gli articoli in magazzino e le giacenze non cambiano.</p>
    <div class="form-actions"><button class="btn primary" data-act="imp-ok"${P.busy ? ' disabled' : ''}>${ic('check', 16)}${P.busy ? 'Importo…' : `Importa ${P.items.length} articoli`}</button><button class="btn" data-act="imp-cancel"${P.busy ? ' disabled' : ''}>Annulla</button></div>`;
}
/* codici EAN da Excel/CSV (due colonne: codice articolo, EAN): salvati in listino/ean-N (ufficio) e catalogo/ean-N (lavoratori, senza prezzi).
   Dal v55 l'import INGLOBA: i codici già importati restano, quelli del file si aggiungono (stesso EAN = vince il file nuovo). */
let eanPrev = null;
/* coppie {e, c} già importate (dai documenti listino/ean-N già in memoria) */
function eanEsistenti(){
  const out = [], seen = {};
  listinoDocs.filter(d => d.ean && !d.info && Array.isArray(d.coppie)).sort((a, b) => (Number(a.parte) || 0) - (Number(b.parte) || 0))
    .forEach(d => d.coppie.forEach(x => { const e = normCode(x.e), c = normCode(x.c); if (e && c && !seen[e]) { seen[e] = 1; out.push({e, c}); } }));
  return out;
}
/* unione: vecchi + nuovi; conta nuovi, aggiornati (EAN già presente con un altro codice) e uguali */
function eanUnisci(vecchi, nuovi){
  const idx = {}, items = vecchi.map(x => ({e: x.e, c: x.c})); items.forEach((x, i) => { idx[x.e] = i; });
  let nNuovi = 0, nAgg = 0, nUguali = 0;
  nuovi.forEach(x => { const i = idx[x.e];
    if (i === undefined) { idx[x.e] = items.length; items.push({e: x.e, c: x.c}); nNuovi++; }
    else if (items[i].c !== x.c) { items[i] = {e: x.e, c: x.c}; nAgg++; }
    else nUguali++; });
  return {items, nNuovi, nAgg, nUguali, nPrima: vecchi.length};
}
function parseEan(rows){
  let h = -1, ci = -1, ei = -1;
  for (let r = 0; r < Math.min(15, rows.length); r++) {
    const row = (rows[r] || []).map(x => cellStr(x).toLowerCase());
    const e = row.findIndex(x => /ean|gtin|barcode|bar code|codice a barre/.test(x)); if (e < 0) continue;
    const c = row.findIndex((x, i) => i !== e && /codice|articolo|cod\.|code|prodotto|mdm/.test(x));
    if (c >= 0) { h = r; ci = c; ei = e; break; }
  }
  if (h < 0) {   // senza intestazioni: la colonna EAN è quella con i numeri da 8-14 cifre
    const cnt = []; rows.slice(0, 30).forEach(row => (row || []).forEach((v, i) => { if (isBarcode(normCode(cellStr(v)))) cnt[i] = (cnt[i] || 0) + 1; }));
    ei = cnt.reduce((b, n, i) => (n || 0) > (cnt[b] || 0) ? i : b, 0);
    if (!cnt[ei]) throw new Error('Non trovo le colonne: servono codice articolo ed EAN.');
    ci = ei === 0 ? 1 : 0; h = -1;
  }
  const head = h >= 0 ? rows[h].map(cellStr) : [], items = [], seen = {}; let skip = 0;
  for (let r = h + 1; r < rows.length; r++) {
    const row = rows[r] || [], c = normCode(cellStr(row[ci])), e = normCode(cellStr(row[ei]));
    if (!c && !e) continue;
    if (!c || !isBarcode(e) || seen[e]) { skip++; continue; }
    seen[e] = 1; items.push({e, c: c.slice(0, 40)});
  }
  if (!items.length) throw new Error('Nessun codice EAN valido trovato nel file.');
  return {items, skip, cols: {codice: head[ci] || 'colonna ' + (ci + 1), ean: head[ei] || 'colonna ' + (ei + 1)}};
}
async function prepEan(file){
  try { const rows = /\.csv$/i.test(file.name) ? readCsv(await file.text()) : await readXlsx(file);
    eanPrev = Object.assign(parseEan(rows), {file: file.name}); }
  catch(e) { eanPrev = {err: (e && e.message) || 'File non leggibile'}; }
  refreshMagazzino();
}
async function doImportEan(){
  const P = eanPrev; if (!P || P.err || role !== 'titolare') return;
  if (!lstLoaded) { toast('Attendi: sto ancora caricando i listini e i codici già importati.'); return; }
  const info = listInfo('ean'), vecchi = eanEsistenti();
  /* sicurezza: se risultano codici importati ma non sono in memoria, non riscrivere (si perderebbero) */
  if (info && Number(info.n) > 0 && !vecchi.length) { toast('Non riesco a leggere i codici EAN già importati: import fermato per non perderli. Ricarica la pagina e riprova.'); return; }
  const U = eanUnisci(vecchi, P.items), tutti = U.items;
  const CH = 2000, parts = Math.ceil(tutti.length / CH), now = new Date().toISOString();
  const oldL = listinoDocs.filter(d => d.ean && !d.info).map(d => Number(d.parte) || 0);
  const oldN = Math.max(0, Number(info && info.parti) || 0, ...oldL);
  try {
    for (const col of ['listino', 'catalogo']) {
      for (let i = 0; i < parts; i++) await fb.setDoc(fb.doc(fb.db, col, 'ean-' + (i + 1)), {id: 'ean-' + (i + 1), fonte: 'ean', ean: true, parte: i + 1, coppie: tutti.slice(i * CH, (i + 1) * CH)});
      for (let i = parts + 1; i <= oldN; i++) await fb.deleteDoc(fb.doc(fb.db, col, 'ean-' + i));
    }
    await fb.setDoc(fb.doc(fb.db, 'catalogo', 'info-ean'), {id: 'info-ean', fonte: 'ean', info: true, n: tutti.length, parti: parts, quando: now});
    await fb.setDoc(fb.doc(fb.db, 'listino', 'info-ean'), {id: 'info-ean', fonte: 'ean', info: true, n: tutti.length, parti: parts, file: P.file, importato: now, chi: chiSono()});
  } catch(e) { toast('Import non riuscito: ' + ((e && e.code) || 'errore') + '. Riprova.'); return; }
  eanPrev = null; eanMap = {}; tutti.forEach(x => { eanMap[x.e] = x.c; });
  const n = autoAbbina();
  toast(`Codici EAN: ${U.nNuovi} aggiunti${U.nAgg ? `, ${U.nAgg} aggiornati` : ''}${U.nUguali ? `, ${U.nUguali} già presenti` : ''} · totale ${tutti.length}` + (n ? ': ' + plural(n, 'codice in sospeso abbinato', 'codici in sospeso abbinati') + ' da solo.' : '.'));
  refreshMagazzino();
}
function abbinaA(a, L, extra){   // collega un codice "da abbinare" a una voce di listino (o ai dati scritti a mano): i pezzi in sospeso diventano carico
  const s0 = sospOf(a), old = qtaOf(a), cod = a.codici || [];
  const ex = L ? articoli.find(x => x.id !== a.id && !x.daAbbinare && normCode(x.codice) === L.c) : null;
  const k = ex ? ppcOf(ex) : ppcDesc(L ? L.d : extra && extra.descrizione), q = s0 * k;   // in sospeso ci sono gli spari: per una bustina valgono N pezzi l'uno
  let tid, mq;
  if (ex) {   // c'è già in magazzino: unisco codici e pezzi
    const cc = (ex.codici || []).concat(cod).filter((c, i, arr) => arr.indexOf(c) === i); mq = q + old;
    ex.codici = cc; ex.giacenza = qtaOf(ex) + mq;
    fb.updateDoc(fb.doc(fb.db, 'articoli', ex.id), {codici: cc, giacenza: fb.increment(mq)}).catch(() => {});
    articoli = articoli.filter(x => x.id !== a.id); fb.deleteDoc(fb.doc(fb.db, 'articoli', a.id)).catch(() => {});
    tid = ex.id;
  } else {
    const patch = Object.assign(L ? {codice: L.c, descrizione: L.d, marca: L.m, categoria: L.f === 'ricambi' ? 'Ricambi' : (a.categoria || '')} : Object.assign({}, extra), {daAbbinare: false});
    Object.assign(a, patch); a.giacenza = old + q; delete a.sospesoQta; mq = q;
    fb.updateDoc(fb.doc(fb.db, 'articoli', a.id), Object.assign({}, patch, {giacenza: fb.increment(q), sospesoQta: fb.deleteField()})).catch(() => toast('Abbinamento non salvato.'));
    tid = a.id;
  }
  const mid = mq ? movCarico(tid, mq, cod[0] || '', (ex && old ? 'Unito da codice ' : 'Abbinato il codice ') + cod.join(', ') + (k > 1 && s0 ? ' · ' + buTxt(s0) + ' x' + k : '')) : '';
  buildCodeMap(); carRelink(a.id, tid, mid, mq, k);
  return tid;
}
function autoAbbina(){ let n = 0; daAbbinare().slice().forEach(a => { const L = (a.codici || []).map(c => listMap[normCode(c)] || listMap[eanMap[normCode(c)] || '']).find(Boolean); if (L) { abbinaA(a, L); n++; } }); return n; }
function catSearch(q, max){
  q = norm(String(q || '').trim()); if (!q) return [];
  const words = q.split(/\s+/), out = [];
  for (const L of listArr) { const hay = norm(L.c + ' ' + L.d + ' ' + L.m); if (words.every(w => hay.includes(w))) { out.push(L); if (out.length >= max) break; } }
  return out;
}
/* ---------- Listini: finestra in alto (tasto blu «Listini Somfy / BFT», dal v56) ed «Elimina importati» ---------- */
let lstOpen = false, lstDel = null;
const LST_DEL_LAB = {ean: 'Codici EAN', ricambi: 'Listino ricambi', prodotti: 'Listino prodotti'};
const LST_DEL_TXT = {ean: 'La pistola non riconosce più i codici importati da Excel. Quelli abbinati a mano agli articoli restano.',
  ricambi: 'Spariscono descrizioni e prezzi di listino dei ricambi (anche in Ordine BFT e pre-fattura) finché non lo reimporti.',
  prodotti: 'Spariscono descrizioni e prezzi di listino dei prodotti (anche in Ordine BFT e pre-fattura) finché non lo reimporti.'};
function lstRender(){
  let ov = $('#lstOv');
  if (!lstOpen) { if (ov) ov.remove(); if (!bft.open) document.body.style.overflow = ''; return; }
  if (!ov) { ov = document.createElement('div'); ov.id = 'lstOv'; ov.className = 'lst-ov'; document.body.appendChild(ov); }
  const tit = role === 'titolare';
  ov.innerHTML = `<div class="lst-win" role="dialog" aria-modal="true" aria-labelledby="lstTitle">
    <header class="lst-hd"><h2 id="lstTitle">${ic('filetext', 19)}Listini Somfy / BFT</h2><button type="button" class="lst-x" data-act="lst-close" aria-label="Chiudi">${ic('x', 18)}</button></header>
    <div class="lst-body"><p class="muted" style="margin:0 0 10px">Prezzi e descrizioni degli articoli e codici a barre. Ogni anno reimporti i listini nuovi.</p>
      <div id="catInfo">${catInfoHtml()}</div>
      ${tit ? `<div class="btnrow lst-acts"><label class="btn lst">${ic('scan', 16)}Importa codici EAN<input type="file" id="eanFile" accept=".xlsx,.csv" hidden></label>
        <label class="btn">${ic('download', 16)}Importa listino (Excel)<input type="file" id="impFile" accept=".xlsx,.csv" hidden></label>
        <button type="button" class="btn lst-delbtn" data-act="lst-del">${ic('trash', 16)}Elimina importati…</button></div>` : ''}
      <div id="lstDelBox">${lstDelHtml()}</div></div></div>`;
  document.body.style.overflow = 'hidden';
}
function lstOpenWin(){ if (!canWrite) return; ensureMagData(); lstOpen = true; lstRender(); const x = $('#lstOv .lst-x'); if (x) x.focus(); }
function lstClose(){ lstOpen = false; lstDel = null; impPrev = null; eanPrev = null; lstRender(); const b = $('#lstOpenBtn'); if (b) b.focus(); }
function lstDelHtml(){
  const D = lstDel; if (!D) return '';
  const keys = ['ean', 'ricambi', 'prodotti'], n = k => { const i = listInfo(k); return i ? Number(i.n) || 0 : 0; };
  const righe = keys.map(k => { const i = listInfo(k);
    return `<label class="lst-chk${i ? '' : ' lst-na'}"><input type="checkbox" data-lstdel="${k}"${D[k] ? ' checked' : ''}${i && !D.busy ? '' : ' disabled'}><span><strong>${LST_DEL_LAB[k]}</strong> · ${i ? (k === 'ean' ? plural(n(k), 'codice', 'codici') : plural(n(k), 'articolo', 'articoli')) : 'non importato'}<small>${LST_DEL_TXT[k]}</small></span></label>`; }).join('');
  return `<div class="lst-delwrap" role="group" aria-labelledby="lstDelT"><h3 id="lstDelT">${ic('trash', 17)}Elimina dati importati</h3><p style="margin:0 0 8px">Scegli cosa cancellare.</p>${righe}
    <p class="lst-safe">Non si toccano: articoli in magazzino, giacenze, movimenti, carichi e scarichi, interventi.</p>
    <label class="field" style="margin:0"><span>Per confermare scrivi ELIMINA</span><input type="text" id="lstDelTxt" value="${esc(D.txt || '')}" autocomplete="off" autocapitalize="characters" spellcheck="false"${D.busy ? ' disabled' : ''}></label>
    <div class="form-actions"><button type="button" class="btn" data-act="lst-del-x"${D.busy ? ' disabled' : ''}>Annulla</button><button type="button" class="btn lst-delok" id="lstDelOk" data-act="lst-del-ok"${lstDelPronto() ? '' : ' disabled'}>${ic('trash', 16)}${D.busy ? 'Elimino…' : 'Elimina'}</button></div></div>`;
}
const lstDelPronto = () => !!(lstDel && !lstDel.busy && ['ean', 'ricambi', 'prodotti'].some(k => lstDel[k]) && String(lstDel.txt || '').trim().toUpperCase() === 'ELIMINA');
function lstDelRender(){ const b = $('#lstDelBox'); if (b) b.innerHTML = lstDelHtml(); }
function lstDelStart(){ if (role !== 'titolare') return; lstDel = {ean: !!listInfo('ean'), ricambi: false, prodotti: false, txt: '', busy: false}; lstDelRender(); const b = $('#lstDelBox'), w = $('#lstOv .lst-body'); if (b && w) w.scrollTop = Math.max(0, b.offsetTop - w.offsetTop - 8); }
async function lstDoDel(){
  const D = lstDel; if (!lstDelPronto() || role !== 'titolare') return;
  if (!usingDb || !fb) { toast('Serve la connessione all’archivio.'); return; }
  const cosa = ['ean', 'ricambi', 'prodotti'].filter(k => D[k]);
  D.busy = true; lstDelRender();
  const del = (col, id) => fb.deleteDoc(fb.doc(fb.db, col, id));
  try {
    for (const f of cosa) {
      if (f === 'ean') {
        const info = listInfo('ean'), n = Math.max(0, Number(info && info.parti) || 0, ...listinoDocs.filter(d => d.ean && !d.info).map(d => Number(d.parte) || 0));
        for (const col of ['listino', 'catalogo']) { for (let i = 1; i <= n; i++) await del(col, 'ean-' + i); await del(col, 'info-ean'); }
        eanMap = {};
      } else {
        const docs = listinoDocs.filter(d => d.fonte === f && !d.ean), n = Math.max(0, ...docs.map(d => Number(d.parte) || 0));
        for (const d of docs) await del('listino', d.id);
        await del('listino', 'info-' + f);
        const ci = catDocs.find(d => d.id === 'info-' + f), cn = Math.max(n, Number(ci && ci.parti) || 0);
        for (let i = 1; i <= cn; i++) await del('catalogo', f + '-' + i);
        await del('catalogo', 'info-' + f);
        catDocs = catDocs.filter(d => d.fonte !== f);
      }
    }
  } catch(e) { D.busy = false; lstDelRender(); toast('Eliminazione non riuscita: ' + ((e && e.code) || 'errore') + '. Riprova.'); return; }
  lstDel = null; lstDelRender();
  toast('Eliminati: ' + cosa.map(k => LST_DEL_LAB[k]).join(', ') + '.');
  refreshMagazzino();
}
function catInfoHtml(){
  const line = f => { const i = listInfo(f); return `<div class="row"><div class="row-main"><strong>${FONTI[f]}</strong><small>${i ? `${i.n} articoli · ${esc(i.versione)} · importato ${esc(whenTxt(i.importato))}` : 'Non ancora importato'}</small></div></div>`; };
  const ie = listInfo('ean');
  let h = `<div class="rows">${line('prodotti')}${line('ricambi')}<div class="row"><div class="row-main"><strong>Codici EAN (codici a barre)</strong><small>${ie ? `${ie.n} codici · ${esc(ie.file || '')} · importati ${esc(whenTxt(ie.importato))}` : 'Non ancora importati: la pistola impara i codici quando li abbini al carico'}</small></div></div></div>`;
  if (eanPrev) {
    if (eanPrev.err) h += `<div class="notice" style="margin-top:10px"><span>${esc(eanPrev.err)}</span><button class="btn small" data-act="ean-cancel">Chiudi</button></div>`;
    else { const P = eanPrev, inL = P.items.filter(x => listMap[x.c]).length;
      h += `<div class="imprev"><h4>Codici EAN: controlla prima di importare</h4><p><b>${esc(P.file)}</b></p>
        <p>${P.items.length} codici · ${inL} trovati nei listini${P.items.length - inL ? ` · <span class="warnx">${P.items.length - inL} con codice articolo non nei listini</span>` : ''}${P.skip ? ` · ${P.skip} righe saltate (EAN non valido o ripetuto)` : ''}</p>
        <p class="muted">Colonne usate: codice articolo «${esc(P.cols.codice)}», EAN «${esc(P.cols.ean)}». I codici già abbinati a mano in magazzino restano come sono.</p>
        <div class="tbl-wrap"><table class="tbl"><tr><th>EAN</th><th>Codice articolo</th><th>Descrizione</th></tr>${P.items.slice(0, 5).map(x => `<tr><td>${esc(x.e)}</td><td>${esc(x.c)}</td><td>${esc((listMap[x.c] || {}).d || '—')}</td></tr>`).join('')}</table></div>
        ${(() => { const U = eanUnisci(eanEsistenti(), P.items); return `<p><b>${U.nNuovi} nuovi</b>${U.nAgg ? ` · <span class="warnx">${U.nAgg} aggiornati (EAN già presente con un altro codice articolo: vale quello del file)</span>` : ''}${U.nUguali ? ` · ${U.nUguali} già presenti` : ''} · totale dopo l'import: <b>${U.items.length}</b></p>${U.nPrima ? `<p class="muted">I ${U.nPrima} codici EAN importati prima restano: quelli del file si aggiungono.</p>` : ''}`; })()}
        <div class="form-actions"><button class="btn primary" data-act="ean-ok">${ic('check', 16)}Importa ${P.items.length} codici</button><button class="btn" data-act="ean-cancel">Annulla</button></div></div>`; }
  }
  if (impPrev) {
    if (impPrev.err) h += `<div class="notice" style="margin-top:10px"><span>${esc(impPrev.err)}</span><button class="btn small" data-act="imp-cancel">Chiudi</button></div>`;
    else { const P = impPrev;
      h += `<div class="imprev"><h4>Controlla prima di importare</h4>
        <p><b>${esc(P.file)}</b></p>
        <p class="muted">Colonne usate: codice «${esc(P.cols.codice)}», descrizione «${esc(P.cols.descrizione)}», prezzo «${esc(P.cols.prezzo)}».</p>
        <div class="fgrid"><label class="field"><span>Modalità</span><select id="impModo">${opts([['aggiungi', 'Aggiungi al listino'], ['sostituisci', 'Sostituisci']], P.modo)}</select><small class="muted">Aggiungi: non cancella nulla, stesso codice = aggiornato. Sostituisci: elimina solo gli articoli che mancano nel file, delle marche presenti nel file.</small></label>
          <label class="field"><span>Marca</span><select id="impMarcaSel">${opts([['auto', 'Automatica'], ['mano', 'Scritta a mano']], P.marcaMan ? 'mano' : 'auto')}</select><small class="muted">Automatica: dal codice (26… = BFT, gli altri Somfy).</small></label>
          <label class="field span2" id="impMarcaBox"${P.marcaMan ? '' : ' hidden'}><span>Nome della marca (vale per tutto il file)</span><input id="impMarcaTx" value="${esc(P.marca)}" maxlength="40" autocomplete="off" placeholder="Es. CCE"></label>
          <label class="field"><span>È il</span><select id="impFonte">${opts([['prodotti', 'Listino prodotti'], ['ricambi', 'Listino ricambi']], P.fonte)}</select></label>
          <label class="field"><span>Versione</span><input id="impVer" value="${esc(P.versione)}" maxlength="40"></label></div>
        <div id="impDyn">${impDynHtml(P)}</div></div>`; }
  }
  return h;
}
function catResHtml(){
  if (!listArr.length) return `<p class="muted">${role === 'titolare' ? 'Importa i listini Somfy/BFT da Inventario → Listini per avere il catalogo.' : 'Il titolare non ha ancora importato i listini.'}</p>`;
  const l = catSearch(catQ, 60);
  if (!catQ.trim()) return `<p class="muted">${listArr.length} articoli nei listini. Cerca per codice o descrizione (es. «deimos 600», «2609184», «sonesse»).</p>`;
  if (!l.length) return '<p class="muted">Nessun articolo trovato.</p>';
  const stockBy = {}; articoli.forEach(a => { if (a.codice) stockBy[normCode(a.codice)] = a; });
  return `<div class="artlist">` + l.map(L => { const a = stockBy[L.c], k = a ? ppcOf(a) : ppcDesc(L.d);
    return `<div class="catrow"><div class="art-main"><strong>${esc(L.d)}</strong><small>${esc(L.c)} · ${esc(L.m)}${L.f === 'ricambi' ? ' · ricambio' : ''}${L.p !== null ? ' · listino ' + esc(fmtEur(L.p)) + (k > 1 ? ' a bustina (' + esc(fmtEur(prezzoPz(L.p, k))) + ' al pezzo)' : '') : ''}${k > 1 ? ' · bustina x' + k : ''}</small></div>
      <div class="cat-act">${a ? `<button class="linkbtn" data-act="art-open" data-id="${esc(a.id)}">In magazzino: ${esc(pzBu(stockOf(a), k))}</button>` : '<small class="muted">Non in magazzino</small>'}
      ${catLoad === L.c ? `<span class="catload"><input type="number" id="catQta" min="1" max="9999" value="1" inputmode="numeric" aria-label="${k > 1 ? 'Bustine' : 'Pezzi'}">${k > 1 ? '<small class="muted">bustine</small>' : ''}<button class="btn small primary" data-act="cat-ok" data-code="${esc(L.c)}">Carica</button><button class="btn small ghost" data-act="cat-x">×</button></span>`
        : `<button class="btn small" data-act="cat-load" data-code="${esc(L.c)}">${ic('plus', 14)}${k > 1 ? 'Carica bustine' : 'Carica pezzi'}</button>`}</div></div>`; }).join('') + `</div>${l.length >= 60 ? '<p class="muted">Mostro i primi 60: affina la ricerca.</p>' : ''}`;
}
function catalogoHtml(){
  return `<section class="panel"><div class="split"><h2 class="panel-title" style="margin:0">Listini Somfy / BFT</h2>
      ${role === 'titolare' ? `<label class="btn">${ic('download', 16)}Importa Excel<input type="file" id="impFile" accept=".xlsx,.csv" hidden></label>` : ''}</div>
      <div id="catInfo" style="margin-top:10px">${catInfoHtml()}</div></section>
    <section class="panel"><label class="field" style="margin:0"><span>Cerca nel catalogo</span><input type="search" id="catQ" value="${esc(catQ)}" placeholder="Codice o descrizione"></label>
      <p class="muted" style="margin:8px 0 0;font-size:14px">Per i pezzi senza codice a barre: cercali qui e usa «Carica pezzi».</p>
      <div id="catRes" style="margin-top:12px">${catResHtml()}</div></section>`;
}
function catCarica(code, qtaRaw){
  const L = listMap[code], conf = Math.max(1, Math.min(9999, parseInt(qtaRaw, 10) || 1)); if (!L) return;
  let a = articoli.find(x => normCode(x.codice) === code);
  const qta = conf * (a ? ppcOf(a) : ppcDesc(L.d));   // bustine → pezzi
  if (!a) { const id = newId('a'); a = {id, codici: [], codice: L.c, descrizione: L.d, marca: L.m, categoria: L.f === 'ricambi' ? 'Ricambi' : '', giacenza: qta, daAbbinare: false, creato: new Date().toISOString()};
    articoli.push(a); buildCodeMap(); fb.setDoc(fb.doc(fb.db, 'articoli', id), a).catch(() => toast('Non sono riuscito a salvare.')); }
  else { a.giacenza = qtaOf(a) + qta; fb.updateDoc(fb.doc(fb.db, 'articoli', a.id), {giacenza: fb.increment(qta)}).catch(() => {}); }
  const mid = newId('m'); fb.setDoc(fb.doc(fb.db, 'movimenti', mid), {id: mid, articoloId: a.id, tipo: 'carico', qta, nota: 'dal catalogo', chi: chiSono(), quando: new Date().toISOString()}).catch(() => {});
  catLoad = ''; toast('+' + qta + ' ' + L.d + ' · ora ' + stockOf(a) + ' pz'); refreshMagazzino();
}
function artListinoHtml(a){
  if (!a.daAbbinare) { const L = a.codice ? listMap[normCode(a.codice)] : null, k = ppcOf(a);
    return L ? `<p class="muted" style="margin:0 0 10px">Dal ${FONTI[L.f].toLowerCase()}: <b>${esc(L.c)}</b>${L.p !== null ? (k > 1 ? ' · prezzo di listino <b>' + esc(fmtEur(L.p)) + '</b> a bustina da ' + k + ' = <b>' + esc(fmtEur(prezzoPz(L.p, k))) + '</b> al pezzo' : ' · prezzo di listino <b>' + esc(fmtEur(L.p)) + '</b>') : ' · <b>senza prezzo</b>'}</p>` : ''; }
  if (!listArr.length) return '';
  const res = catSearch(abbQ, 12);
  return `<div class="abbbox"><h4>Abbina al listino</h4><label class="field" style="margin:0"><span>Cerca l’articolo (codice o descrizione)</span><input type="search" id="abbQ" value="${esc(abbQ)}" placeholder="es. deimos 600"></label>
    <div id="abbRes">${res.map(L => `<button class="abbrow" data-act="abb-pick" data-code="${esc(L.c)}"><span><strong>${esc(L.d)}</strong><small>${esc(L.c)} · ${esc(L.m)}${L.p !== null ? ' · ' + esc(fmtEur(L.p)) : ''}</small></span><span class="btn small">Abbina</span></button>`).join('')}</div></div>`;
}

/* ---------- Fase 3: materiale usato negli interventi ---------- */
function buildCatW(){
  catArr = []; const seen = {};
  catDocs.filter(d => Array.isArray(d.items)).sort((a, b) => (a.fonte === b.fonte ? (a.parte || 0) - (b.parte || 0) : a.fonte === 'prodotti' ? -1 : 1))
    .forEach(d => d.items.forEach(it => { const c = normCode(it.c); if (c && !seen[c]) { seen[c] = 1; catArr.push({c, d: DESC_FIX.includes(c) && descRovinata(it.d) ? descSistemata(it.d) : String(it.d || ''), m: it.m || marcaOf(c), f: fonteOf(c, it.d, d.fonte)}); } }));
  if (!canWrite) buildEanMap(catDocs);
}
async function writeCatalogo(f, items){
  const CH = 1500, parts = Math.ceil(items.length / CH);
  for (let i = 0; i < parts; i++) await fb.setDoc(fb.doc(fb.db, 'catalogo', f + '-' + (i + 1)), {id: f + '-' + (i + 1), fonte: f, parte: i + 1, items: items.slice(i * CH, (i + 1) * CH)});
  const old = catDocs.find(d => d.id === 'info-' + f), oldParts = Math.max(Number(old && old.parti) || 0, ...catDocs.filter(d => d.fonte === f && !d.info).map(d => Number(d.parte) || 0));
  for (let i = parts + 1; i <= oldParts; i++) await fb.deleteDoc(fb.doc(fb.db, 'catalogo', f + '-' + i));
  const info = {id: 'info-' + f, fonte: f, info: true, n: items.length, parti: parts, quando: new Date().toISOString()};
  await fb.setDoc(fb.doc(fb.db, 'catalogo', 'info-' + f), info);
  catDocs = catDocs.filter(d => d.id !== info.id && !(d.fonte === f && !d.info)).concat([info]);
}
let catSyncing = false, lstLoaded = false, catLoaded = false;
async function ensureCatalogo(){   // il titolare tiene allineato il catalogo dei lavoratori con i listini già importati
  if (catSyncing || role !== 'titolare' || !usingDb || !lstLoaded || !catLoaded) return;
  /* un import può cambiare tutti e due i cataloghi (codici «SP» nei ricambi, codici che stanno nell'altro listino): conta l'ultimo dei due */
  const ultimo = ['prodotti', 'ricambi'].map(f => (listInfo(f) || {}).importato || '').sort()[1];
  for (const f of ['prodotti', 'ricambi']) {
    const li = listInfo(f); if (!li) continue;
    const ci = catDocs.find(d => d.id === 'info-' + f);
    if (ci && ci.quando >= ultimo) continue;
    const items = listArr.filter(L => L.f === f).map(L => ({c: L.c, d: L.d, m: L.m}));
    if (!items.length) continue;
    catSyncing = true; try { await writeCatalogo(f, items); } catch(e){} catSyncing = false;
  }
}
/* voci cercabili: articoli in magazzino (con descrizione) + catalogo */
const artFonte = a => { const L = listMap[normCode(a.codice)]; return L ? L.f : (a.categoria === 'Ricambi' ? 'ricambi' : 'prodotti'); };
function matCerca(q, max, f){
  { const e = normCode(q); if (isBarcode(e) && eanMap[e]) q = eanMap[e]; }   // EAN scritto o letto: cerco il suo codice articolo
  q = norm(String(q || '').trim()); if (!q) return [];
  const words = q.split(/\s+/), out = [], seen = {};
  const hit = h => words.every(w => h.includes(w));
  articoli.filter(a => a.descrizione && (!f || artFonte(a) === f)).forEach(a => { if (out.length < max && hit(norm([a.descrizione, a.codice, a.marca].concat(a.codici || []).join(' ')))) { out.push({key: 'a:' + a.id, articoloId: a.id, codice: a.codice || (a.codici || [])[0] || '', d: a.descrizione, m: a.marca || ''}); if (a.codice) seen[normCode(a.codice)] = 1; } });
  const src = canWrite && listArr.length ? listArr : catArr;
  for (const L of src) { if (out.length >= max) break; if (seen[L.c] || (f && L.f !== f)) continue; if (hit(norm(L.c + ' ' + L.d + ' ' + L.m))) out.push({key: 'c:' + L.c, articoloId: '', codice: L.c, d: L.d, m: L.m}); }
  return out;
}
function matDaCodice(raw){   // codice letto dalla fotocamera -> voce
  const code = normCode(raw); if (!code) return null;
  const ce = eanMap[code] || '', aid = codeMap[code] || (ce && codeMap[ce]); const a = aid ? artById(aid) : null;
  if (a && (a.descrizione || a.codice)) return {key: 'a:' + a.id, articoloId: a.id, codice: a.codice || code, d: artNome(a), m: a.marca || ''};
  const L = (canWrite ? listMap[code] || (ce && listMap[ce]) : null) || catArr.find(x => x.c === code || (ce && x.c === ce));
  return L ? {key: 'c:' + L.c, articoloId: '', codice: L.c, d: L.d, m: L.m} : null;
}
const matSort = l => l.slice().sort((a, b) => String(a.creato) < String(b.creato) ? -1 : 1);
const matOf = jobId => (role === 'lavoratore' ? matW : matD)[jobId] || [];
function matSubWorker(){
  if (!usingDb || role !== 'lavoratore' || !myWorkerId) return;
  const key = myWorkerId + '|' + date; if (key === matKeyW) return;
  if (matUnsubW) { try { matUnsubW(); } catch(e){} }
  matKeyW = key; matW = {};
  matUnsubW = fb.onSnapshot(fb.query(fb.collection(fb.db, 'materiali'), fb.where('workerId', '==', myWorkerId), fb.where('giorno', '==', date)), snap => {
    const m = {}; snap.docs.forEach(d => { const x = d.data(); (m[x.jobId] = m[x.jobId] || []).push(x); });
    Object.keys(m).forEach(k => { m[k] = matSort(m[k]); }); matW = m; render(); }, fbSnapErr);
}
function matSubDetail(id){
  id = (id && usingDb && canWrite) ? id : '';
  if (id === matKeyD) return;
  if (matUnsubD) { try { matUnsubD(); } catch(e){} matUnsubD = null; }
  matKeyD = id; matD = {};
  if (!id) return;
  matUnsubD = fb.onSnapshot(fb.query(fb.collection(fb.db, 'materiali'), fb.where('jobId', '==', id)), snap => {
    matD = {[id]: matSort(snap.docs.map(d => d.data()))}; if (detailId === id) renderDetail(); else render(); }, fbSnapErr);
}
function matAdd(j, voce, qta, seriale){
  if (!usingDb || !j || !voce) return;
  qta = Math.max(1, Math.min(999, parseInt(qta, 10) || 1));
  const id = newId('u');
  const doc = {id, jobId: j.id, workerId: j.workerId || '', clienteId: j.clienteId || '', giorno: j.data, codice: normCode(voce.codice), articoloId: voce.articoloId || '',
    descrizione: String(voce.d || '').slice(0, 160), marca: voce.m || '', qta, seriale: String(seriale || '').trim().slice(0, 60), creato: new Date().toISOString(),
    da: role === 'lavoratore' ? 'lavoratore' : 'ufficio', applicato: 0, rev: 0, pend: true, aperto: true, verificato: false, annullato: false, preFatturaId: '', prezzo: null};
  if (role !== 'lavoratore') Object.assign(doc, matAutore());
  const box = role === 'lavoratore' ? matW : matD; (box[j.id] = box[j.id] || []).push(doc);
  if (canWrite) materiali.push(doc);
  fb.setDoc(fb.doc(fb.db, 'materiali', id), doc).catch(e => toast(e && e.code === 'permission-denied' ? 'Non posso registrare il materiale: permesso negato.' : 'Materiale non salvato. Riprova.'));
  toast('Registrato: ' + qta + ' × ' + doc.descrizione);
}
function matRemove(m){
  if (!m || m.annullato) return;
  if (m.motoreId) motRelease(m);
  const patch = role === 'lavoratore' ? {annullato: true, pend: true} : Object.assign({annullato: true, pend: true, rev: (Number(m.rev) || 0) + 1}, matAutore());
  Object.assign(m, patch);
  fb.updateDoc(fb.doc(fb.db, 'materiali', m.id), patch).catch(() => toast('Non sono riuscito a togliere il materiale.'));
  render();
}
/* intervento eliminato (v73): il suo materiale non in pre-fattura viene annullato (matConsolida rimette i pezzi in magazzino) e i
   motori smontati tornano disponibili. Restituisce la funzione che rimette tutto com'era («Annulla»). matSyncWorker non li ricrea:
   le righe restano in matSyncK dell'intervento. */
function jobMatAnnulla(jobId){
  if (!canWrite || !usingDb || !fb) return () => {};
  const visti = new Set(), l = materiali.concat(matD[jobId] || []).filter(m => m && m.jobId === jobId && !m.annullato && !m.preFatturaId && !visti.has(m.id) && visti.add(m.id));
  const mots = [];
  l.forEach(m => {
    if (m.motoreId) mots.push(motRelease(m));
    const patch = Object.assign({annullato: true, pend: true, rev: (Number(m.rev) || 0) + 1}, matAutore());
    Object.assign(m, patch);
    fb.updateDoc(fb.doc(fb.db, 'materiali', m.id), patch).catch(err => saveErr('materiali/' + m.id, err));
  });
  if (l.length) setTimeout(matConsolida, 0);
  return () => {
    l.forEach(m => {
      const patch = Object.assign({annullato: false, pend: true, aperto: true}, matAutore());
      Object.assign(m, patch); if (!materiali.some(x => x.id === m.id)) materiali.push(m);
      fb.updateDoc(fb.doc(fb.db, 'materiali', m.id), Object.assign({}, patch, {rev: fb.increment(1)})).catch(err => saveErr('materiali/' + m.id, err));
    });
    /* prima deve essere finita la liberazione (può aver dovuto leggere il motore), poi torna «usato» com'era */
    mots.forEach(p => p.then(mo => { if (!mo) return; motStorico(mo, 'Intervento ripristinato: di nuovo usato'); const i = motori.findIndex(x => x.id === mo.id); if (i >= 0) motori[i] = mo; motWrite(mo); render(); }));
    if (l.length) setTimeout(matConsolida, 400);
  };
}
/* chi ha cambiato il materiale (ufficio/titolare): finisce nel movimento di magazzino, anche se lo scarico lo applica un altro dispositivo */
const matAutore = () => ({modDa: chiSono() || 'ufficio', modRuolo: role || ''});
const movChi = m => m.modDa ? {chi: m.modDa + ' (' + (ROLE_LABEL[m.modRuolo] || m.modRuolo || 'Ufficio') + ')', ruolo: m.modRuolo || ''}
  : m.da === 'lavoratore' ? {chi: 'Lavoratore' + ((workers.find(w => w.id === m.workerId) || {}).nome ? ': ' + workers.find(w => w.id === m.workerId).nome : ''), ruolo: 'lavoratore'}
  : {chi: (chiSono() || 'ufficio') + ' (' + (ROLE_LABEL[role] || 'Ufficio') + ')', ruolo: role || ''};
function matSetQta(m, v){
  v = parseInt(v, 10); if (!m || !isFinite(v) || v < 1 || v > 999 || v === Number(m.qta)) return;
  const patch = Object.assign({qta: v, pend: true, rev: (Number(m.rev) || 0) + 1}, matAutore()); Object.assign(m, patch);
  fb.updateDoc(fb.doc(fb.db, 'materiali', m.id), patch).catch(() => toast('Quantità non salvata.'));
}
function matVerifica(jobId){
  const j = jobs.find(x => x.id === jobId), list = matOf(jobId).filter(m => !m.verificato && !m.preFatturaId);
  list.forEach(m => { const patch = {verificato: true, rev: (Number(m.rev) || 0) + 1};
    if (j && stOf(j) === 'non_fatto' && !m.pend) patch.aperto = false;   // non fatto: scaricato ma non da pre-fatturare
    Object.assign(m, patch); fb.updateDoc(fb.doc(fb.db, 'materiali', m.id), patch).catch(() => {}); });
  toast(list.length ? 'Materiale verificato.' : 'Niente da verificare.'); render();
}
/* scarico dal magazzino: lo applica il gestionale dell'ufficio, una sola volta per ogni modifica */
async function matConsolida(){
  if (!canWrite || !usingDb || !matLoaded || !artLoaded) return;
  for (const m of materiali.filter(x => x.pend && !matBusy[x.id + '|' + x.rev])) {
    const k = m.id + '|' + m.rev; matBusy[k] = true;
    const target = matTarget(m), delta = target - (Number(m.applicato) || 0);
    if (m.motoreId) {   // motore smontato: pezzo singolo, non è un articolo del magazzino
      const patch = {applicato: target, pend: false, rev: (Number(m.rev) || 0) + 1}; if (m.annullato && !m.preFatturaId) patch.aperto = false;
      try { await fb.updateDoc(fb.doc(fb.db, 'materiali', m.id), patch); } catch(e){}
      continue;
    }
    let a = m.articoloId ? artById(m.articoloId) : null;
    if (!a && m.codice) a = articoli.find(x => normCode(x.codice) === normCode(m.codice)) || (codeMap[normCode(m.codice)] ? artById(codeMap[normCode(m.codice)]) : null);
    const b = fb.writeBatch(fb.db);
    let aid = a ? a.id : '';
    if (!a && delta !== 0) {   // usato un pezzo mai caricato: lo creo (andrà sotto zero e si vede in rosso)
      aid = newId('a'); const L = listMap[normCode(m.codice)];
      const na = {id: aid, codici: [], codice: normCode(m.codice), descrizione: (L && L.d) || m.descrizione || '', marca: (L && L.m) || m.marca || '', categoria: L && L.f === 'ricambi' ? 'Ricambi' : '', giacenza: -delta, daAbbinare: false, creato: new Date().toISOString()};
      b.set(fb.doc(fb.db, 'articoli', aid), na);
    } else if (a && delta !== 0) b.update(fb.doc(fb.db, 'articoli', aid), {giacenza: fb.increment(-delta)});
    const patch = {applicato: target, pend: false, rev: (Number(m.rev) || 0) + 1};
    if (aid && m.articoloId !== aid) patch.articoloId = aid;
    if (m.prezzo === null || m.prezzo === undefined) { const L = listMap[normCode(m.codice)]; if (L && L.p !== null) patch.prezzo = prezzoPz(L.p, a ? ppcOf(a) : ppcDesc(L.d)); }   // prezzo AL PEZZO fissato al primo scarico (bustina: ÷ N)
    if (m.annullato && !m.preFatturaId) patch.aperto = false;
    { const jj = anyJob(m.jobId); if (m.verificato && jj && !jj.rip && stOf(jj) === 'non_fatto') patch.aperto = false; }
    b.update(fb.doc(fb.db, 'materiali', m.id), patch);
    if (delta !== 0) { const mid = newId('m'); b.set(fb.doc(fb.db, 'movimenti', mid), {id: mid, articoloId: aid, tipo: 'scarico', qta: -delta, nota: (anyJob(m.jobId) || {}).cliente || '', jobId: m.jobId, chi: movChi(m).chi, ruolo: movChi(m).ruolo, quando: new Date().toISOString()}); }
    try { await b.commit(); } catch(e) { /* già applicato da un altro dispositivo dell'ufficio */ }
  }
}
/* prezzo al pezzo del materiale. Bustina «SP xN»: prezzo di listino ÷ N. Prima del v58 per le bustine si fissava il prezzo
   della bustina intera: se il prezzo salvato è proprio quello del listino (e non è ancora in pre-fattura) lo divido per N */
const matPrezzo = m => { const L = listMap[normCode(m.codice)], n = m.motoreId ? 1 : ppcCod(m.codice);
  if (m.prezzo !== null && m.prezzo !== undefined) { const p = Number(m.prezzo); return n > 1 && !m.preFatturaId && L && L.p === p ? prezzoPz(p, n) : p; }
  return L && L.p !== null && L.p !== undefined ? prezzoPz(L.p, n) : null; };
const matBillable = jobId => materiali.filter(m => m.jobId === jobId && !m.annullato && !m.preFatturaId);
const matDaVerificare = () => materiali.filter(m => !m.annullato && !m.verificato && !m.preFatturaId);
function matRowHtml(m, opt){
  const pr = opt.prezzi ? matPrezzo(m) : null;
  return `<div class="matrow${m.annullato ? ' gone' : ''}"><span class="mat-main"><strong>${opt.editQ ? '' : esc(m.qta) + ' × '}${esc(m.descrizione || m.codice)}</strong>
      <small>${[m.motoreId ? 'Motore smontato riutilizzato' : m.codice, m.seriale && !m.motoreId ? 'S/N ' + m.seriale : '', opt.prezzi ? (pr === null ? 'prezzo da listino mancante' : fmtEur(pr) + ' cad.') : ''].filter(Boolean).map(esc).join(' · ')}${opt.tag && !m.verificato ? ' <span class="tag late">Da verificare</span>' : ''}</small></span>
    ${opt.editQ ? `<input type="number" class="matq" data-matqta="${esc(m.id)}" min="1" max="999" value="${esc(m.qta)}" aria-label="Quantità">` : ''}
    ${opt.del ? `<button class="icon-btn small" data-act="mat-del" data-mid="${esc(m.id)}" data-job="${esc(m.jobId)}" aria-label="Togli">${ic('x', 16)}</button>` : ''}</div>`;
}
function matPanelHtml(j){
  const st = wMat[j.id]; if (!st) return '';
  const res = st.pick ? [] : matCerca(st.q, 8);
  if (st.pick) {
    return `<div class="matadd"><div class="matsel"><strong>${esc(st.pick.d)}</strong><small>${esc(st.pick.codice)}${st.pick.m ? ' · ' + esc(st.pick.m) : ''}</small></div>
      <div class="matqrow"><button class="btn" data-act="mat-q" data-id="${esc(j.id)}" data-d="-1" aria-label="Meno">−</button><b class="matqv">${st.qta}</b><button class="btn" data-act="mat-q" data-id="${esc(j.id)}" data-d="1" aria-label="Più">+</button><span class="muted">pezzi</span></div>
      <label class="field" style="margin:0"><span>Numero di serie (motori e centraline, facoltativo)</span><input data-matser="${esc(j.id)}" maxlength="60" value="${esc(st.ser || '')}" autocomplete="off"></label>
      <div class="job-actions"><button class="btn primary" data-act="mat-ok" data-id="${esc(j.id)}">${ic('check', 16)}Registra</button><button class="btn" data-act="mat-back" data-id="${esc(j.id)}">Cambia articolo</button><button class="btn ghost" data-act="mat-close" data-id="${esc(j.id)}">Annulla</button></div></div>`;
  }
  return `<div class="matadd"><div class="matsearch"><label class="field" style="margin:0;flex:1"><span>Cerca il materiale (nome o codice)</span><input type="search" data-matq="${esc(j.id)}" value="${esc(st.q || '')}" placeholder="Nome, codice o sparo della pistola" autocomplete="off"></label>
      ${'BarcodeDetector' in window ? `<button class="btn" data-act="mat-cam" data-id="${esc(j.id)}">${ic('scan', 16)}Inquadra codice</button>` : ''}</div>
    <small class="muted">Puoi anche sparare il codice con la pistola: ogni sparo aggiunge un pezzo.</small>
    <div class="matres" data-matres="${esc(j.id)}">${matResHtml(j.id, res, st.q)}</div>
    <div class="job-actions"><button class="btn ghost" data-act="mat-close" data-id="${esc(j.id)}">Chiudi</button></div></div>`;
}
function matResHtml(jid, res, q){
  if (!String(q || '').trim()) return '<p class="muted" style="margin:0">Scrivi almeno una parola, oppure inquadra il codice a barre.</p>';
  if (!res.length) return '<p class="muted" style="margin:0">Nessun articolo trovato.</p>';
  return res.map(v => `<button class="abbrow" data-act="mat-pick" data-id="${esc(jid)}" data-key="${esc(v.key)}"><span><strong>${esc(v.d)}</strong><small>${esc(v.codice)}${v.m ? ' · ' + esc(v.m) : ''}</small></span><span class="btn small">Scegli</span></button>`).join('');
}
function matStripWorker(j){
  const l = matOf(j.id).filter(m => !m.annullato), open = !isClosed(stOf(j));
  return `<div class="fotobox matbox"><span class="fl">Materiale usato${l.length ? ' (' + l.length + ')' : ''}</span>
    ${l.map(m => matRowHtml(m, {del: open && !m.verificato})).join('')}
    ${wMat[j.id] ? matPanelHtml(j) : `<button class="btn ph-add" data-act="mat-open" data-id="${esc(j.id)}">${ic('plus', 16)}Aggiungi materiale</button>`}</div>`;
}
function matStripOffice(j){
  const l = matOf(j.id).filter(m => !m.annullato), st = stOf(j);
  const locked = l.some(m => m.preFatturaId) || !!j.preFatturaId;
  const canAdd = (j.rip ? j.stato === 'fatto' : (st === 'fatto' || st === 'da_completare')) && !locked;
  const pend = matLines(j).filter(x => !matSynced(j).includes(x.k));
  const tot = l.reduce((s, m) => s + (Number(m.qta) || 0) * (matPrezzo(m) || 0), 0);
  return `<div class="fotobox matbox" id="matBox"><span class="fl">Materiale usato${l.length ? ' (' + l.length + ')' : ''}${l.length ? ' · ' + esc(fmtEur(tot)) : ''}</span>
    ${pend.length ? `<div class="notice" style="margin:4px 0 8px"><span>Indicato da chi lavora${jobChiuso(j) ? ' (lo sto registrando nel magazzino)' : ': si registra e si scarica dal magazzino alla chiusura'}: ${pend.map(x => esc((Number(x.q) || 1) + ' × ' + (x.d || x.c))).join(', ')}</span></div>` : ''}
    ${l.map(m => matRowHtml(m, {prezzi: true, editQ: !locked && !m.motoreId, del: !locked})).join('')}
    ${locked ? '<small class="muted">Già in pre-fattura: non modificabile.</small>'
      : canAdd ? (wMat[j.id] ? matPanelHtml(j) : motPickFor === j.id ? motPickHtml(j) : `<div class="job-actions"><button class="btn small ph-add" data-act="mat-open" data-id="${esc(j.id)}">${ic('plus', 14)}Aggiungi materiale usato</button><button class="btn small" data-act="mot-pick" data-id="${esc(j.id)}">${ic('motor', 14)}Motore smontato</button></div>`)
      : `<small class="muted">${st === 'non_fatto' && !j.rip ? 'Intervento non fatto: niente materiale da pre-fatturare.' : j.rip ? 'Il materiale si modifica quando la riparazione è «Riparato e provato».' : 'L’ufficio modifica il materiale quando l’intervento è «Fatto» o «Da completare».'}</small>`}</div>`;
}
/* ---------- Motori smontati (solo titolare e ufficio): pezzi singoli caricati a mano, riusati negli interventi ----------
   raccolta motoriSmontati: marca, modello, matricola, provenienza (cliente / intervento), data, prezzo, note,
   stato disponibile | usato, usatoJobId/usatoMatId/usatoCliente/usatoIl, storico [{quando, cosa, chi}] */
let motori = [], motLoaded = false, motDraft = null, motFlt = 'disponibile', motQ = '', motPickFor = '';
function ensureMotori(){
  if (!usingDb || !canWrite || !fb) return;
  sectionSub('mag-motori', fb.collection(fb.db, 'motoriSmontati'), s => { motori = s.docs.map(d => d.data()); motLoaded = true; render(); });
}
const motNome = mo => [mo.marca, mo.modello].filter(Boolean).join(' ') + (mo.matricola ? ' (matr. ' + mo.matricola + ')' : '');
const motWrite = mo => { mo.agg = new Date().toISOString(); return fb.setDoc(fb.doc(fb.db, 'motoriSmontati', mo.id), cleanObj(mo)).catch(e => toast(e && e.code === 'permission-denied' ? 'Il database non permette di salvare il motore: vanno aggiornate le regole.' : 'Motore non salvato. Riprova.')); };
const motStorico = (mo, cosa) => { mo.storico = (Array.isArray(mo.storico) ? mo.storico : []).concat([{quando: new Date().toISOString(), cosa: String(cosa).slice(0, 200), chi: chiSono()}]).slice(-50); };
function motPickHtml(j){
  const l = motori.filter(mo => mo.stato !== 'usato').sort((a, b) => motNome(a).localeCompare(motNome(b)));
  return `<div class="matadd"><strong>Scegli il motore smontato da usare</strong>
    ${!motLoaded ? '<p class="muted" style="margin:0">Carico i motori…</p>' : l.length ? l.map(mo => `<button class="abbrow" data-act="mot-use" data-id="${esc(j.id)}" data-mid="${esc(mo.id)}"><span><strong>${esc(motNome(mo))}</strong><small>${esc([mo.provCliente ? 'da ' + mo.provCliente : '', mo.data ? dmy(mo.data) : '', mo.prezzo ? fmtEur(mo.prezzo) : 'prezzo non indicato'].filter(Boolean).join(' · '))}</small></span><span class="btn small">Usa</span></button>`).join('')
      : '<p class="muted" style="margin:0">Nessun motore smontato disponibile. Si caricano da Magazzino → Motori smontati.</p>'}
    <div class="job-actions"><button class="btn ghost" data-act="mot-pick-x" data-id="${esc(j.id)}">Annulla</button></div></div>`;
}
function motUse(j, mo){
  if (!j || !mo || mo.stato === 'usato' || !usingDb) return;
  const id = newId('u'), now = new Date().toISOString();
  const doc = {id, jobId: j.id, workerId: j.workerId || '', clienteId: j.clienteId || '', giorno: j.data || '', codice: 'MOTORE-SMONTATO', articoloId: '',
    descrizione: ('Motore smontato ' + motNome(mo)).slice(0, 160), marca: String(mo.marca || '').slice(0, 60), qta: 1, seriale: String(mo.matricola || '').slice(0, 60), creato: now,
    da: 'ufficio', applicato: 0, rev: 0, pend: true, aperto: true, verificato: true, annullato: false, preFatturaId: '', prezzo: Number(mo.prezzo) > 0 ? round2(mo.prezzo) : null, motoreId: mo.id, ...matAutore()};
  (matD[j.id] = matD[j.id] || []).push(doc); materiali.push(doc);
  fb.setDoc(fb.doc(fb.db, 'materiali', id), doc).catch(e => toast(e && e.code === 'permission-denied' ? 'Non posso registrare il motore nel materiale: vanno aggiornate le regole.' : 'Materiale non salvato. Riprova.'));
  Object.assign(mo, {stato: 'usato', usatoJobId: j.id, usatoMatId: id, usatoCliente: String(j.cliente || '').slice(0, 120), usatoIl: now, usatoDove: jobTitolo(j).slice(0, 160)});
  motStorico(mo, 'Usato: ' + jobTitolo(j) + ' – ' + (j.cliente || '') + (j.data ? ' del ' + dmy(j.data) : ''));
  motWrite(mo); motPickFor = ''; render(); renderDetail(); toast('Motore aggiunto al materiale: ' + motNome(mo));
}
/* materiale tolto dall'intervento: il motore torna disponibile. Se la pagina Motori smontati non è mai stata aperta il motore
   non è in memoria: si legge quel solo documento (v74). Restituisce la promessa del motore com'era prima (null = niente da liberare). */
function motRelease(m){
  const j = anyJob(m.jobId), mo = motori.find(x => x.id === m.motoreId);   // j subito: dopo la lettura l'intervento può essere già eliminato
  if (mo || motLoaded || !usingDb || !fb) return Promise.resolve(motLibera(mo, m, j));
  return fb.getDoc(fb.doc(fb.db, 'motoriSmontati', m.motoreId)).then(s => motLibera(motori.find(x => x.id === m.motoreId) || (s.exists() ? s.data() : null), m, j))
    .catch(e => { saveErr('motoriSmontati/' + m.motoreId, e); return null; });
}
function motLibera(mo, m, j){
  if (!mo || mo.usatoMatId !== m.id) return null;
  const prima = Object.assign({}, mo, {storico: (mo.storico || []).slice()});
  Object.assign(mo, {stato: 'disponibile', usatoJobId: '', usatoMatId: '', usatoCliente: '', usatoIl: '', usatoDove: ''});
  motStorico(mo, 'Tolto da: ' + (j ? jobTitolo(j) + ' – ' + (j.cliente || '') : 'intervento') + ': di nuovo disponibile');
  motWrite(mo); return prima;
}
function motFormHtml(){
  const d = motDraft, f = (id, lb, v, ex) => `<label class="field"><span>${lb}</span><input id="${id}" value="${esc(v || '')}" autocomplete="off"${ex || ''}></label>`;
  return `<section class="panel"><h2 class="panel-title">${d.id ? 'Modifica motore' : 'Nuovo motore smontato'}</h2><div class="fgrid">
    ${f('motMarca', 'Marca', d.marca, ' maxlength="60" placeholder="Es. BFT"')}${f('motModello', 'Modello', d.modello, ' maxlength="80" placeholder="Es. Ares 1500"')}
    ${f('motMatr', 'Matricola (facoltativa)', d.matricola, ' maxlength="60"')}${f('motData', 'Smontato il', d.data, ' type="date"')}
    ${f('motCli', 'Cliente da cui proviene', d.provCliente, ' maxlength="120"')}${f('motInt', 'Intervento di provenienza (facoltativo)', d.provIntervento, ' maxlength="120" placeholder="Es. sostituzione del 12/12, R-2026-010"')}
    ${f('motPrezzo', 'Prezzo (€, IVA esclusa)', d.prezzo ? String(d.prezzo) : '', ' type="number" step="0.01" min="0" inputmode="decimal"')}</div>
    <label class="field"><span>Note (facoltative)</span><textarea id="motNote" maxlength="500" rows="2">${esc(d.note || '')}</textarea></label>
    <div class="job-actions"><button class="btn primary" data-act="mot-save">${ic('check', 16)}Salva</button><button class="btn ghost" data-act="mot-cancel">Annulla</button></div></section>`;
}
function motListHtml(){
  if (!motLoaded) return '<p class="muted">Carico i motori…</p>';
  const q = norm(motQ.trim());
  const l = motori.filter(mo => (motFlt === 'usato' ? mo.stato === 'usato' : mo.stato !== 'usato') && (!q || norm([mo.marca, mo.modello, mo.matricola, mo.provCliente, mo.provIntervento, mo.usatoCliente, mo.note].join(' ')).includes(q)))
    .sort((a, b) => motFlt === 'usato' ? String(b.usatoIl || '').localeCompare(String(a.usatoIl || '')) : String(b.data || '').localeCompare(String(a.data || '')));
  if (!l.length) return `<p class="muted">${motFlt === 'usato' ? 'Nessun motore ancora riutilizzato.' : 'Nessun motore smontato disponibile.'}</p>`;
  return `<div class="rows">${l.map(mo => { const usato = mo.stato === 'usato', st = Array.isArray(mo.storico) ? mo.storico : [];
    return `<div class="row ${usato ? 'st-fatto' : ''}"><div class="row-main"><strong>${esc(motNome(mo) || 'Motore')}</strong> <span class="stat st-${usato ? 'fatto' : 'da_fare'}">${usato ? 'Usato' : 'Disponibile'}</span>
      <small>${esc([mo.provCliente ? 'Da ' + mo.provCliente : '', mo.provIntervento, mo.data ? 'smontato il ' + dmy(mo.data) : '', mo.prezzo ? fmtEur(mo.prezzo) : 'prezzo non indicato'].filter(Boolean).join(' · '))}</small>
      ${usato ? `<small><b>Finito in:</b> ${esc([mo.usatoDove, mo.usatoCliente, mo.usatoIl ? whenTxt(mo.usatoIl) : ''].filter(Boolean).join(' · '))}</small>` : ''}
      ${mo.note ? `<small>${esc(mo.note)}</small>` : ''}
      ${st.length ? `<details><summary class="muted">Storico (${st.length})</summary>${st.slice().reverse().map(h => `<small style="display:block">${esc(whenTxt(h.quando))}: ${esc(h.cosa)}</small>`).join('')}</details>` : ''}</div>
      <div class="acts">${usato && mo.usatoJobId && jobs.some(x => x.id === mo.usatoJobId) ? `<button class="btn small" data-act="open-job" data-id="${esc(mo.usatoJobId)}">Apri intervento</button>` : ''}
        <button class="btn small" data-act="mot-edit" data-id="${esc(mo.id)}">${ic('edit', 14)}Modifica</button>
        ${usato ? '' : `<button class="icon-btn small" data-act="mot-del" data-id="${esc(mo.id)}" aria-label="Elimina">${ic('trash', 16)}</button>`}</div></div>`; }).join('')}</div>`;
}
function motSave(){
  const d = motDraft; if (!d || !usingDb) return;
  const v = id => String(($('#' + id) || {}).value || '').trim();
  const marca = v('motMarca').slice(0, 60), modello = v('motModello').slice(0, 80);
  if (!marca && !modello) { toast('Scrivi almeno la marca o il modello.'); return; }
  const pr = parseFloat(v('motPrezzo').replace(',', '.'));
  let mo = d.id ? motori.find(x => x.id === d.id) : null;
  const dati = {marca, modello, matricola: v('motMatr').slice(0, 60), data: /^\d{4}-\d{2}-\d{2}$/.test(v('motData')) ? v('motData') : '', provCliente: v('motCli').slice(0, 120),
    provIntervento: v('motInt').slice(0, 120), prezzo: isFinite(pr) && pr > 0 ? round2(pr) : 0, note: v('motNote').slice(0, 500)};
  if (!mo) { mo = Object.assign({id: newId('ms'), stato: 'disponibile', creato: new Date().toISOString(), storico: []}, dati); motStorico(mo, 'Caricato in magazzino' + (dati.provCliente ? ' (da ' + dati.provCliente + ')' : '')); motori.push(mo); }
  else { Object.assign(mo, dati); motStorico(mo, 'Scheda modificata'); }
  motWrite(mo); motDraft = null; mounted = null; render(); toast('Motore salvato: ' + motNome(mo));
}
function matQuick(jid, raw){
  const j = anyJob(jid), st = wMat[jid]; if (!j || !st) return;
  let v = matDaCodice(raw);
  if (!v) { const r = matCerca(raw, 2); if (r.length === 1) v = r[0]; }
  if (!v) { toast('Codice ' + String(raw).trim() + ' non trovato: cercalo per nome.'); return; }
  const same = matOf(jid).find(m => !m.annullato && !m.seriale && normCode(m.codice) === normCode(v.codice));
  if (same) { matSetQta(same, (Number(same.qta) || 0) + 1); toast('+1 ' + (same.descrizione || same.codice) + ' (ora ' + same.qta + ')'); }
  else matAdd(j, v, 1, '');
  st.q = ''; st.pick = null; renderDetail();
  setTimeout(() => { const i = document.querySelector('input[data-matq="' + jid + '"]'); if (i) { i.value = ''; i.focus(); } }, 0);
}
/* ---- materiale usato indicato da chi lavora (interventi e motori in laboratorio) ----
   Le righe stanno nell'intervento stesso (campo matUsato: codice, descrizione, quantità; MAI prezzi), così il lavoratore
   non legge la raccolta "materiali" (che ha i prezzi). Con l'intervento chiuso, il gestionale dell'ufficio trasforma ogni riga
   in un documento "materiali" con id fisso (w<intervento>_<riga>): lo scarico dal magazzino lo fa poi matConsolida, una volta sola.
   Le righe già registrate finiscono in matSyncK e non vengono più rilette. */
const MAT_MAX = 40;
let wmS = {};   // ricerca del materiale aperta, per intervento: {q, f}
const anyJob = id => jobs.find(x => x.id === id) || rips.find(x => x.id === id) || cens.find(x => x.id === id) || null;
const matLines = j => Array.isArray(j && j.matUsato) ? j.matUsato : [];
const matSynced = j => Array.isArray(j && j.matSyncK) ? j.matSyncK : [];
const jobChiuso = j => j.rip ? (j.stato === 'fatto' || j.stato === 'non_fatto') : isClosed(stOf(j));
const wMatOpen = j => !!j && !jobChiuso(j) && !j.consegnato && !j.preFatturaId;
/* catalogo senza prezzi per i lavoratori (raccolta "catalogo", scritta dal titolare dai listini): letto solo quando serve,
   tenuto sul telefono e riscaricato solo se il titolare ha reimportato i listini (2 letture di controllo) */
const CAT_LS = 'effebi-catalogo';
let catBusy = null;
function catEnsure(){
  if (canWrite || catLoaded || !usingDb || !fb) return Promise.resolve();
  if (catBusy) return catBusy;
  catBusy = (async () => {
    let cache = null; try { cache = JSON.parse(localStorage.getItem(CAT_LS) || 'null'); } catch(e){}
    try {
      const infos = await Promise.all(['prodotti', 'ricambi', 'ean'].map(f => fb.getDoc(fb.doc(fb.db, 'catalogo', 'info-' + f)).then(d => d.exists() ? d.data() : null)));
      const sig = infos.map(i => i ? i.quando : '').join('|');
      if (cache && cache.sig === sig && Array.isArray(cache.docs)) catDocs = cache.docs;
      else if (!infos.some(Boolean)) catDocs = [];
      else { const sn = await fb.getDocs(fb.collection(fb.db, 'catalogo')); catDocs = sn.docs.map(d => d.data()).filter(d => !d.info);
        try { localStorage.setItem(CAT_LS, JSON.stringify({sig, docs: catDocs})); } catch(e){} }
    } catch(e) { logErr('Catalogo: ' + ((e && (e.code || e.message)) || e), 'materiale'); if (cache && Array.isArray(cache.docs)) catDocs = cache.docs; }
    buildCatW(); catLoaded = true; render();
  })().finally(() => { catBusy = null; });
  return catBusy;
}
/* titolare: tiene il catalogo dei lavoratori allineato ai listini importati (legge solo i 2 documenti info) */
async function catSyncTit(){
  if (role !== 'titolare' || catSyncing || !usingDb || !lstLoaded) return;
  if (!catLoaded) {
    try { const sn = await Promise.all(['prodotti', 'ricambi'].map(f => fb.getDoc(fb.doc(fb.db, 'catalogo', 'info-' + f))));
      catDocs = sn.filter(d => d.exists()).map(d => d.data()); catLoaded = true; } catch(e) { return; }
  }
  ensureCatalogo();
}
function wMatResHtml(jid){
  const st = wmS[jid]; if (!st) return '';
  if (!canWrite && !catLoaded) return '<p class="muted" style="margin:0">Carico il catalogo…</p>';
  if (!canWrite && !catArr.length) return '<p class="muted" style="margin:0">Il catalogo non è ancora pronto: avvisa l’ufficio e scrivi il materiale nella nota.</p>';
  if (!String(st.q || '').trim()) return '<p class="muted" style="margin:0">Scrivi una parola o un codice: compaiono i suggerimenti.</p>';
  const res = matCerca(st.q, 10, st.f || '');
  if (!res.length) return '<p class="muted" style="margin:0">Nessun articolo trovato.</p>';
  return res.map(v => `<button class="abbrow" data-act="wm-pick" data-id="${esc(jid)}" data-key="${esc(v.key)}"><span><strong>${esc(v.d)}</strong><small>${esc(v.codice)}${v.m ? ' · ' + esc(v.m) : ''}</small></span><span class="btn small">${ic('plus', 14)}Aggiungi</span></button>`).join('');
}
/* riquadro "Materiale usato" di chi lavora: niente prezzi */
function wMatHtml(j){
  const id = esc(j.id), l = matLines(j), done = matSynced(j), open = wMatOpen(j), st = wmS[j.id];
  const rows = l.map(x => { const lock = !open || done.includes(x.k);
    return `<div class="matrow"><span class="mat-main"><strong>${esc(x.d || x.c)}</strong><small>${esc(x.c)}${x.m ? ' · ' + esc(x.m) : ''}</small></span>
      ${lock ? `<b class="matqv">${esc(x.q)} pz</b>` : `<span class="matqrow"><button class="btn small" data-act="wm-q" data-id="${id}" data-k="${esc(x.k)}" data-d="-1" aria-label="Meno">−</button><b class="matqv">${esc(x.q)}</b><button class="btn small" data-act="wm-q" data-id="${id}" data-k="${esc(x.k)}" data-d="1" aria-label="Più">+</button></span>
        <button class="icon-btn small" data-act="wm-del" data-id="${id}" data-k="${esc(x.k)}" aria-label="Togli">${ic('x', 16)}</button>`}</div>`; }).join('');
  const seg = st ? `<div class="seg" role="group" aria-label="Tipo di materiale">${[['', 'Tutto'], ['ricambi', 'Ricambi'], ['prodotti', 'Prodotti']].map(([v, lb]) => `<button type="button" data-act="wm-f" data-id="${id}" data-f="${v}" aria-pressed="${(st.f || '') === v}">${lb}</button>`).join('')}</div>` : '';
  const add = !open ? '' : l.length >= MAT_MAX ? '<small class="muted">Numero massimo di righe raggiunto.</small>'
    : st ? `<div class="matadd">${seg}<label class="field" style="margin:0"><span>Cerca il materiale (nome o codice)</span><input type="search" data-wmatq="${id}" value="${esc(st.q || '')}" placeholder="Es. fotocellula, scheda, codice…" autocomplete="off"></label>
        <div class="matres" data-wmatres="${id}">${wMatResHtml(j.id)}</div>
        <div class="job-actions"><button class="btn ghost" data-act="wm-close" data-id="${id}">Chiudi la ricerca</button></div></div>`
    : `<button class="btn ph-add" data-act="wm-open" data-id="${id}">${ic('plus', 16)}Aggiungi materiale</button>`;
  return `<div class="fotobox matbox"><span class="fl">Materiale usato${l.length ? ' (' + l.length + ')' : ''}${open ? ' <small class="muted">facoltativo</small>' : ''}</span>
    ${rows || (open ? '' : '<small class="muted">Nessun materiale indicato.</small>')}${add}
    ${open && l.length ? '<small class="muted">Dopo la chiusura non si modifica più.</small>' : ''}</div>`;
}
function wMatSave(j, list){ j.matUsato = list; if (j.rip) ripWrite(j); else persist('interventi', j); render(); }
function wMatAdd(j, v){
  if (!wMatOpen(j)) return;
  const l = matLines(j).slice(), done = matSynced(j), c = normCode(v.codice);
  const i = l.findIndex(x => x.c === c && !done.includes(x.k));
  if (i >= 0) l[i] = Object.assign({}, l[i], {q: Math.min(999, (Number(l[i].q) || 0) + 1)});
  else {
    if (l.length >= MAT_MAX) { toast('Numero massimo di righe raggiunto.'); return; }
    const r = {k: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), c, d: String(v.d || '').slice(0, 120), m: String(v.m || '').slice(0, 30), q: 1};
    if (v.articoloId) r.a = v.articoloId;
    l.push(r);
  }
  wMatSave(j, l); toast('Aggiunto: ' + (v.d || c) + (i >= 0 ? ' (ora ' + l[i].q + ')' : ''));
}
function wMatQ(j, k, d){ if (!wMatOpen(j) || matSynced(j).includes(k)) return; wMatSave(j, matLines(j).map(x => x.k === k ? Object.assign({}, x, {q: Math.max(1, Math.min(999, (Number(x.q) || 0) + d))}) : x)); }
function wMatDel(j, k){ if (!wMatOpen(j) || matSynced(j).includes(k)) return; wMatSave(j, matLines(j).filter(x => x.k !== k)); }
/* dopo un ridisegno, rimette il cursore nella casella di ricerca del materiale */
function wmFocusKeep(o){
  const a = document.activeElement; if (!o || !a || !o.contains(a) || !a.dataset || a.dataset.wmatq === undefined) return () => {};
  const id = a.dataset.wmatq, s = a.selectionStart;
  return () => { const n = o.querySelector('input[data-wmatq="' + id + '"]'); if (n) { n.focus({preventScroll: true}); try { n.setSelectionRange(s, s); } catch(e){} } };
}
/* ufficio: righe del lavoratore di interventi chiusi -> documenti "materiali" (poi scarico dal magazzino in matConsolida) */
let matSyncBusy = {};
function matSyncWorker(){
  if (!canWrite || !usingDb || !fb || !matLoaded) return;
  jobs.concat(rips, cens).forEach(j => {
    const l = matLines(j), done = matSynced(j);
    const nuove = l.filter(x => x && x.k && !done.includes(x.k) && Number(x.q) >= 1);
    if (!nuove.length || !jobChiuso(j) || matSyncBusy[j.id + '|' + nuove.map(x => x.k).join(',')]) return;
    matSyncBusy[j.id + '|' + nuove.map(x => x.k).join(',')] = true;
    const b = fb.writeBatch(fb.db), now = new Date().toISOString();
    nuove.forEach(x => {
      const id = ('w' + j.id + '_' + x.k).replace(/[^\w-]/g, '').slice(0, 120);
      if (materiali.some(m => m.id === id)) return;
      const doc = {id, jobId: j.id, workerId: j.workerId || '', clienteId: j.clienteId || '', giorno: j.data || '', codice: normCode(x.c), articoloId: x.a || '',
        descrizione: String(x.d || '').slice(0, 160), marca: x.m || '', qta: Math.max(1, Math.min(999, parseInt(x.q, 10) || 1)), seriale: '', creato: now,
        da: 'lavoratore', applicato: 0, rev: 0, pend: true, aperto: true, verificato: false, annullato: false, preFatturaId: '', prezzo: null};
      materiali.push(doc); b.set(fb.doc(fb.db, 'materiali', id), doc);
    });
    j.matSyncK = done.concat(nuove.map(x => x.k));
    b.commit().then(() => { if (j.rip) ripWrite(j); else persist('interventi', j); ensureMagData(); setTimeout(matConsolida, 0); })
      .catch(e => { logErr('Materiale del lavoratore: ' + ((e && (e.code || e.message)) || e), 'registrazione'); });
  });
}
/* lettura del codice a barre con la fotocamera del telefono */
let camStream = null, camTimer = null;
function camStop(){ if (camTimer) { clearTimeout(camTimer); camTimer = null; } if (camStream) { camStream.getTracks().forEach(t => t.stop()); camStream = null; } const o = $('#camOverlay'); if (o) o.remove(); }
async function camScan(onCode){
  if (!('BarcodeDetector' in window) || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { toast('Questo telefono non legge i codici dalla fotocamera: cerca per nome o codice.'); return; }
  let det; try { det = new BarcodeDetector({formats: ['ean_13', 'ean_8', 'code_128', 'code_39', 'upc_a', 'upc_e', 'itf', 'qr_code', 'data_matrix']}); } catch(e) { try { det = new BarcodeDetector(); } catch(x) { toast('Lettura codici non disponibile: cerca per nome o codice.'); return; } }
  const o = document.createElement('div'); o.id = 'camOverlay'; o.className = 'camoverlay';
  o.innerHTML = `<video playsinline muted></video><div class="camframe"></div><p>Inquadra il codice a barre</p><button class="btn" data-act="cam-x">Chiudi</button>`;
  document.body.appendChild(o);
  try { camStream = await navigator.mediaDevices.getUserMedia({video: {facingMode: 'environment'}, audio: false}); }
  catch(e) { camStop(); toast('Fotocamera non disponibile: consenti l’accesso o cerca per nome.'); return; }
  const v = o.querySelector('video'); v.srcObject = camStream; try { await v.play(); } catch(e){}
  const loop = async () => {
    if (!camStream) return;
    try { const r = await det.detect(v); if (r && r.length && r[0].rawValue) { const code = r[0].rawValue; camStop(); beep(true); onCode(code); return; } } catch(e){}
    camTimer = setTimeout(loop, 180);
  };
  loop();
}
/* storico per cliente (materiale installato) */
let storicoUnsub = null, stoAdd = null, stoCid = null, stoRows = [];
const stoNewState = () => ({q: '', pick: null, free: false, desc: '', cod: '', qta: 1, ser: '', nota: '', data: ''});
function stoResHtml(){
  const st = stoAdd; if (!st) return '';
  if (!String(st.q || '').trim()) return '<p class="muted" style="margin:0">Scrivi almeno una parola del nome o del codice.</p>';
  const res = matCerca(st.q, 8);
  return res.length ? res.map(v => `<button class="abbrow" data-act="sto-pick" data-key="${esc(v.key)}"><span><strong>${esc(v.d)}</strong><small>${esc(v.codice)}${v.m ? ' · ' + esc(v.m) : ''}</small></span><span class="btn small">Scegli</span></button>`).join('')
    : '<p class="muted" style="margin:0">Nessun articolo trovato nel catalogo: puoi scriverlo a mano.</p>';
}
function stoPanelHtml(){
  const st = stoAdd;
  if (st.pick || st.free) {
    const head = st.pick ? `<div class="matsel"><strong>${esc(st.pick.d)}</strong><small>${esc(st.pick.codice)}${st.pick.m ? ' · ' + esc(st.pick.m) : ''}</small></div>`
      : `<label class="field" style="margin:0"><span>Descrizione del materiale</span><input id="stoDesc" maxlength="160" value="${esc(st.desc)}" placeholder="Es. motore FAAC 740, fotocellule, lampeggiante" autocomplete="off"></label>
         <label class="field" style="margin:0"><span>Codice (facoltativo)</span><input id="stoCod" maxlength="40" value="${esc(st.cod)}" autocomplete="off"></label>`;
    return `<div class="matadd">${head}
      <div class="matqrow"><button class="btn" data-act="sto-q" data-d="-1" aria-label="Meno">−</button><b class="matqv">${st.qta}</b><button class="btn" data-act="sto-q" data-d="1" aria-label="Più">+</button><span class="muted">pezzi</span></div>
      <label class="field" style="margin:0"><span>Numero di serie (facoltativo)</span><input id="stoSer" maxlength="60" value="${esc(st.ser)}" autocomplete="off"></label>
      <label class="field" style="margin:0"><span>Dove è installato / note (facoltativo)</span><input id="stoNote" maxlength="160" value="${esc(st.nota)}" placeholder="Es. cancello principale" autocomplete="off"></label>
      <label class="field" style="margin:0"><span>Installato il (facoltativo)</span><input id="stoData" type="date" value="${esc(st.data)}"></label>
      <div class="job-actions"><button class="btn primary" data-act="sto-ok">${ic('check', 16)}Salva</button><button class="btn" data-act="sto-back">${st.pick ? 'Cambia articolo' : 'Cerca nel catalogo'}</button><button class="btn ghost" data-act="sto-cancel">Annulla</button></div></div>`;
  }
  return `<div class="matadd"><label class="field" style="margin:0"><span>Cerca il materiale (nome o codice)</span><input id="stoQ" type="search" value="${esc(st.q)}" placeholder="Nome o codice" autocomplete="off"></label>
    <div class="matres" id="stoRes">${stoResHtml()}</div>
    <div class="job-actions"><button class="btn" data-act="sto-free">Non lo trovo: lo scrivo a mano</button><button class="btn ghost" data-act="sto-cancel">Annulla</button></div></div>`;
}
function stoRender(){
  const c = clienteById(stoCid), o = $('#stoOverlay'); if (!c || !o) return;
  const a = document.activeElement, fid = a && a.id && o.contains(a) ? a.id : '', fs = fid ? a.selectionStart : null;
  const man = (c.matInst || []).map(x => Object.assign({manuale: true}, x));
  const rows = stoRows.filter(m => !m.annullato).concat(man).sort((x, y) => String(x.giorno) < String(y.giorno) ? 1 : -1);
  o.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="Materiale installato"><div class="sheet-head"><div><p class="eyebrow">Materiale installato</p><h2>${esc(nomeCliente(c))}</h2></div>
      <button class="icon-btn" data-act="sto-x" aria-label="Chiudi">${ic('x', 20)}</button></div>
    ${canWrite ? (stoAdd ? stoPanelHtml() : `<button class="btn small ph-add" data-act="sto-add">${ic('plus', 14)}Aggiungi materiale già installato</button>`) : ''}
    ${rows.length ? `<div class="rows">${rows.map(m => { const j = jobs.find(x => x.id === m.jobId);
      return `<div class="row"><div class="row-main"><strong>${esc(m.qta)} × ${esc(m.descrizione || m.codice)}</strong><small>${[m.giorno ? dmy(m.giorno) : 'data non indicata', m.codice, m.seriale ? 'S/N ' + m.seriale : '', m.nota, j ? (j.tipo || 'Intervento') : (m.manuale ? 'inserito a mano' : '')].filter(Boolean).map(esc).join(' · ')}</small></div>
        ${m.manuale && canWrite ? `<button class="icon-btn small" data-act="sto-del" data-mid="${esc(m.id)}" aria-label="Togli">${ic('x', 16)}</button>` : ''}</div>`; }).join('')}</div>`
      : '<p class="muted">Nessun materiale registrato per questo cliente.</p>'}</div>`;
  o.hidden = false;
  if (fid) { const n = document.getElementById(fid); if (n) { n.focus(); try { if (fs !== null && fs !== undefined) n.setSelectionRange(fs, fs); } catch(e){} } }
}
function stoSave(){
  const st = stoAdd, c = clienteById(stoCid); if (!st || !c || !usingDb) return;
  const v = st.pick || null, desc = String(v ? v.d : st.desc).trim();
  if (!desc) { toast('Scrivi che materiale è.'); return; }
  /* il materiale già presente dal cliente sta nella scheda del cliente: non tocca magazzino né pre-fatture */
  const e = {id: newId('u'), descrizione: desc.slice(0, 160), codice: normCode(v ? v.codice : st.cod).slice(0, 40), marca: String(v ? (v.m || '') : '').slice(0, 60), qta: Math.max(1, Math.min(999, st.qta)),
    seriale: String(st.ser || '').trim().slice(0, 60), nota: String(st.nota || '').trim().slice(0, 160), giorno: /^\d{4}-\d{2}-\d{2}$/.test(st.data) ? st.data : '', creato: new Date().toISOString()};
  if ((c.matInst || []).length >= 300) { toast('Ci sono già troppi materiali inseriti a mano per questo cliente.'); return; }
  const prev = c.matInst; c.matInst = (prev || []).concat([e]);
  cliScriviCampi(c, ['matInst']).then(() => toast('Aggiunto: ' + e.qta + ' × ' + e.descrizione))
    .catch(err => { c.matInst = prev; stoRender(); toast(err && err.code === 'permission-denied' ? 'Non posso salvare il materiale: permesso negato.' : 'Materiale non salvato. Riprova.'); });
  stoAdd = null; stoRender();
}
function openStorico(cid){
  const c = clienteById(cid); if (!c) return;
  if (storicoUnsub) { try { storicoUnsub(); } catch(e){} }
  let o = $('#stoOverlay'); if (!o) { o = document.createElement('div'); o.id = 'stoOverlay'; o.className = 'overlay'; document.body.appendChild(o); }
  stoCid = cid; stoAdd = null; stoRows = []; stoRender();
  storicoUnsub = fb.onSnapshot(fb.query(fb.collection(fb.db, 'materiali'), fb.where('clienteId', '==', cid)), s => { stoRows = s.docs.map(d => d.data()); stoRender(); }, fbSnapErr);
}

/* ---------- Stampe del magazzino: costruttori dell'HTML (A4, bianco e nero, stile del modello approvato) ---------- */
const STP_CSS = `@page{size:A4;margin:12mm 12mm 16mm;@bottom-right{content:counter(page) "/" counter(pages);font:9pt Arial,Helvetica,sans-serif}@bottom-left{content:"EFFEBI S.R.L. · %T%";font:8pt Arial,Helvetica,sans-serif;color:#444}}
*{box-sizing:border-box}body{font-family:Arial,Helvetica,sans-serif;color:#000;font-size:11.5pt;margin:0;line-height:1.3}
.hd{display:flex;justify-content:space-between;align-items:center;gap:6mm;border-bottom:2.5pt solid #000;padding-bottom:3mm;margin-bottom:2.5mm}
.hd b{font-size:12pt;letter-spacing:.04em;white-space:nowrap}.hd .t{font-size:19pt;font-weight:700;text-align:right}
.meta{display:flex;justify-content:space-between;gap:6mm;font-size:9.5pt;margin-bottom:5mm}.meta span:first-child{font-weight:700}.meta span:last-child{white-space:nowrap}
table{width:100%;border-collapse:collapse}thead{display:table-header-group}tr{page-break-inside:avoid;break-inside:avoid}
th{text-align:left;white-space:nowrap;font-size:9pt;font-weight:700;text-transform:uppercase;letter-spacing:.04em;background:#e6e6e6;border-top:1pt solid #000;border-bottom:1pt solid #000;padding:2.2mm 2mm;-webkit-print-color-adjust:exact;print-color-adjust:exact}
td{border-bottom:.6pt solid #bbb;padding:2.8mm 2mm;vertical-align:middle}
tr.z td{background:#f3f3f3}tbody.keep{break-inside:avoid;page-break-inside:avoid}
td,th{-webkit-print-color-adjust:exact;print-color-adjust:exact}
.n{text-align:right;white-space:nowrap}.mono{font-family:'Courier New',monospace;font-size:10pt;color:#333;white-space:nowrap}
td.d{font-weight:700}
.grp{break-after:avoid;page-break-after:avoid}.cont{table-layout:fixed}.grp td{background:#d9d9d9!important;font-weight:700;font-size:11pt;border-top:1.2pt solid #000;border-bottom:1.2pt solid #000;padding:2mm}
.tall td{height:11.5mm;padding:1.5mm 2mm}.box{border:1.2pt solid #000;height:9mm;background:#fff}
.tot td{font-weight:700;font-size:13pt;border-top:2pt solid #000;border-bottom:2pt solid #000;background:#fff!important;padding:3.5mm 2mm}
.foot{display:flex;gap:10mm;margin-top:8mm;page-break-inside:avoid;break-inside:avoid}.foot span{flex:1;border-bottom:1pt solid #000;min-height:11mm;font-size:10pt}
.sub{font-size:9pt;color:#333;font-weight:400}.hi{font-weight:700;font-size:14pt}
.tag{display:inline-block;border:1pt solid #000;padding:0 1.5mm;font-size:8.5pt;font-weight:700;text-transform:uppercase;margin-left:2mm;font-style:normal}
.sosp td{font-style:italic}
.note{font-size:9.5pt;margin-top:3mm}.info{display:flex;flex-wrap:wrap;gap:3mm 6mm;border:1pt solid #000;padding:3mm;margin-bottom:5mm;font-size:11pt}
h3{font-size:13pt;margin:7mm 0 2mm;break-after:avoid;page-break-after:avoid}.vuoto{font-size:11pt;padding:4mm 0}
.lastblock{page-break-inside:avoid;break-inside:avoid}`;
const STP_NUM = new Intl.NumberFormat('it-IT', {minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: 'always'});
const stpEur = n => n === null || n === undefined || !isFinite(n) ? '—' : STP_NUM.format(Math.round(n * 100) / 100) + ' €';
const stpData = d => { const x = d instanceof Date ? d : new Date(d); return isNaN(x) ? '' : x.toLocaleDateString('it-IT', {day: '2-digit', month: '2-digit', year: 'numeric'}); };
const stpOra = d => { const x = d instanceof Date ? d : new Date(d); return isNaN(x) ? '' : x.toLocaleTimeString('it-IT', {hour: '2-digit', minute: '2-digit'}); };
const stpQuando = d => (stpData(d) + ' ' + stpOra(d)).trim();
const stpUtente = e => String(e || '').split('@')[0];
/* pagina completa: o = {titolo, filtri, utente, quando} */
function stpDoc(o, body){
  return `<!doctype html><html lang="it"><head><meta charset="utf-8"><title>${esc(o.titolo)}</title><style>${STP_CSS.replace('%T%', String(o.titolo).replace(/["\\<>]/g, ''))}</style></head><body>
<div class="hd"><b>EFFEBI S.R.L.</b><span class="t">${esc(o.titolo)}</span></div>
<div class="meta"><span>${esc(o.filtri || '')}</span><span>Stampato il ${esc(stpQuando(o.quando || new Date()))}${o.utente ? ' · ' + esc(stpUtente(o.utente)) : ''}</span></div>
${body}</body></html>`;
}
const stpCod = c => `<td class="mono">${esc(c || '—')}</td>`;
const stpTr = (i, cls) => `<tr class="${[i % 2 ? 'z' : '', cls || ''].join(' ').trim()}">`;   // righe alternate grigio chiarissimo
/* l'ultima riga e quella dei totali stanno insieme: il totale non finisce mai da solo su una pagina */
const stpBody = (rows, tot) => `<tbody>${rows.slice(0, -1).join('')}</tbody><tbody class="keep">${rows.slice(-1).join('')}${tot}</tbody>`;
const stpDesc = (d, sub) => `<td class="d">${esc(d)}${sub ? `<div class="sub">${sub}</div>` : ''}</td>`;

/* 1. Giacenze. o.righe = [{codice, nome, marca, pz, min, prezzo}], o.prezzi, o.sospesi (codici da abbinare esclusi) */
function stpGiacenzeHtml(o){
  const P = !!o.prezzi, r = o.righe;
  let pz = 0, val = 0, senza = 0;
  const rows = r.map((x, i) => { pz += x.pz; let v = null;
    if (P) { if (x.prezzo === null || x.prezzo === undefined) senza++; else { v = Math.max(0, x.pz) * x.prezzo; val += v; } }
    return `${stpTr(i)}${stpCod(x.codice)}${stpDesc(x.nome, x.bu ? esc(x.bu) : '')}<td>${esc(x.marca || '')}</td><td class="n">${x.pz}</td><td class="n">${x.min || '—'}</td>${P ? `<td class="n">${stpEur(x.prezzo)}</td><td class="n">${v === null ? '—' : stpEur(v)}</td>` : ''}</tr>`; });
  const body = r.length ? `<table><thead><tr><th>Codice</th><th>Descrizione</th><th>Marca</th><th class="n">Pezzi</th><th class="n">Minimo</th>${P ? '<th class="n">Prezzo listino al pezzo</th><th class="n">Valore</th>' : ''}</tr></thead>${stpBody(rows, `<tr class="tot"><td></td><td>Totale: ${plural(r.length, 'articolo', 'articoli')} · ${plural(pz, 'pezzo', 'pezzi')}</td><td></td><td class="n">${pz}</td><td></td>${P ? `<td></td><td class="n">${stpEur(val)}</td>` : ''}</tr>`)}</table>`
    : '<p class="vuoto">Nessun articolo corrisponde ai filtri.</p>';
  const note = [P ? (senza ? plural(senza, 'articolo senza prezzo di listino', 'articoli senza prezzo di listino') + ' (segnati «—», non inclusi nel valore).' : 'Tutti gli articoli hanno il prezzo di listino.') : '',
    P ? 'Valore = pezzi × prezzo di listino al pezzo, IVA esclusa (bustine: prezzo della bustina ÷ pezzi); gli articoli a zero o sotto zero valgono 0.' : '',
    o.sospesi ? plural(o.sospesi, 'codice da abbinare non incluso', 'codici da abbinare non inclusi') + ' (pezzi in sospeso, non ancora in giacenza).' : ''].filter(Boolean);
  return stpDoc(Object.assign({titolo: 'Giacenze di magazzino'}, o), body + (note.length ? `<p class="note">${note.map(esc).join('<br>')}</p>` : ''));
}

/* 2. Foglio di conteggio. o.gruppi = [{nome, righe: [{codice, nome, pz}]}], o.cieco = nasconde «A sistema» */
function stpConteggioHtml(o){
  const S = !o.cieco, nc = S ? 5 : 4, n = o.gruppi.reduce((s, g) => s + g.righe.length, 0);
  const col = `<colgroup><col style="width:24mm"><col>${S ? '<col style="width:20mm">' : ''}<col style="width:26mm"><col style="width:${S ? 36 : 45}mm"></colgroup>`;
  const grp = g => `<tr class="grp"><td colspan="${nc}">${esc(g.nome)}</td></tr>`;
  const riga = (x, i) => `${stpTr(i, 'tall')}${stpCod(x.codice)}${stpDesc(x.nome)}${S ? `<td class="n">${x.pz}</td>` : ''}<td><div class="box"></div></td><td></td></tr>`;
  const fine = `<p class="note">${plural(n, 'articolo', 'articoli')} da contare. Scrivi nella casella i pezzi trovati; nelle note eventuali pezzi rotti o fuori posto.</p><div class="foot"><span>Contato da:</span><span>Data:</span><span>Firma:</span></div>`;
  if (!n) return stpDoc(Object.assign({titolo: 'Foglio di conteggio inventario'}, o), '<p class="vuoto">Nessun articolo corrisponde ai filtri.</p>' + fine);
  // l'ultima riga (con il nome del suo gruppo se è da sola) sta in un blocco che non si spezza insieme alle firme: niente pagina con le sole firme
  const gs = o.gruppi.filter(g => g.righe.length), ug = gs[gs.length - 1], last = ug.righe[ug.righe.length - 1], solo = ug.righe.length === 1;
  const main = gs.map(g => g === ug ? (solo ? '' : grp(g) + g.righe.slice(0, -1).map(riga).join('')) : grp(g) + g.righe.map(riga).join('')).join('');
  const head = `<thead><tr><th>Codice</th><th>Descrizione</th>${S ? '<th class="n">A sistema</th>' : ''}<th>Contati</th><th>Note</th></tr></thead>`;
  const body = (main ? `<table class="cont">${col}${head}<tbody>${main}</tbody></table>` : '')
    + `<div class="lastblock"><table class="cont">${col}${main ? '' : head}<tbody>${solo ? grp(ug) : ''}${riga(last, ug.righe.length - 1)}</tbody></table>${fine}</div>`;
  return stpDoc(Object.assign({titolo: 'Foglio di conteggio inventario'}, o), body);
}

/* 3. Sotto scorta. o.bft = [{codice, nome, fonte, disp, min, prop, conf}], o.altre = idem con marca */
function stpScortaHtml(o){
  const tab = (l, marca) => l.length ? `<table><thead><tr><th>Codice</th><th>Descrizione</th>${marca ? '<th>Marca</th>' : ''}<th class="n">Disponibili</th><th class="n">Minimo</th><th class="n">Da ordinare</th></tr></thead><tbody>${l.map((x, i) => `${stpTr(i)}${stpCod(x.codice)}${stpDesc(x.nome, x.fonte ? esc(x.fonte) : '')}${marca ? `<td>${esc(x.marca || '—')}</td>` : ''}<td class="n">${x.disp}</td><td class="n">${x.min}</td><td class="n hi">${x.prop}${x.conf ? ' <span class="sub">(riordino fisso)</span>' : ''}</td></tr>`).join('')}</tbody></table>` : '<p class="vuoto">Nessuno.</p>';
  const body = (o.soloAltre ? '' : `<h3 style="margin-top:2mm">BFT (${o.bft.length}) · da ordinare a BFT</h3>${tab(o.bft, false)}`)
    + (o.soloBft ? '' : `<h3>Altre marche (${o.altre.length}) · non si ordinano a BFT</h3>${tab(o.altre, true)}`)
    + '<p class="note">Da ordinare = «Quantità da riordinare» se impostata (riordino fisso), altrimenti i pezzi che mancano per tornare al minimo (almeno 1). Stessa regola dell’Ordine BFT.</p>';
  return stpDoc(Object.assign({titolo: 'Sotto scorta · da ordinare'}, o), body);
}

/* 4. Carico. o.righe = [{codice, nome, pz, sosp, ean, prezzo}], o.bolla, o.data, o.chi, o.chiuso */
function stpCaricoHtml(o){
  const P = !!o.prezzi; let pz = 0, val = 0, senza = 0;
  const rows = o.righe.map((x, i) => { pz += x.pz; let v = null;
    if (P && !x.sosp) { if (x.prezzo === null || x.prezzo === undefined) senza++; else { v = x.pz * x.prezzo; val += v; } }
    return `${stpTr(i, x.sosp ? 'sosp' : '')}${stpCod(x.codice)}<td class="d">${esc(x.nome)}${x.sosp ? '<span class="tag">da abbinare</span>' : ''}${x.ean ? `<div class="sub mono">EAN ${esc(x.ean)}</div>` : ''}</td><td class="n">${x.pz}</td>${P ? `<td class="n">${x.sosp ? '—' : stpEur(x.prezzo)}</td><td class="n">${v === null ? '—' : stpEur(v)}</td>` : ''}</tr>`; });
  const ns = o.righe.filter(x => x.sosp).length;
  const info = `<div class="info"><span><b>Bolla:</b> ${esc(o.bolla || 'non indicata')}</span><span><b>${o.chiuso ? 'Carico del' : 'Aperto il'}:</b> ${esc(stpQuando(o.data))}</span><span><b>Caricato da:</b> ${esc(stpUtente(o.chi) || '—')}</span><span><b>Da abbinare:</b> ${ns}</span></div>`;
  const body = o.righe.length ? `<table><thead><tr><th>Codice</th><th>Descrizione</th><th class="n">Pezzi</th>${P ? '<th class="n">Prezzo listino al pezzo</th><th class="n">Valore</th>' : ''}</tr></thead>${stpBody(rows, `<tr class="tot"><td></td><td>Totale: ${plural(o.righe.length, 'riga', 'righe')}</td><td class="n">${pz}</td>${P ? `<td></td><td class="n">${stpEur(val)}</td>` : ''}</tr>`)}</table>` : '<p class="vuoto">Il carico è vuoto.</p>';
  const note = [ns ? plural(ns, 'codice da abbinare', 'codici da abbinare') + ': pezzi in sospeso, non ancora in giacenza' + (P ? ' e non inclusi nel valore' : '') + '.' : '',
    P && senza ? plural(senza, 'articolo senza prezzo di listino', 'articoli senza prezzo di listino') + ' (non inclusi nel valore).' : '', P ? 'Prezzi di listino, IVA esclusa.' : ''].filter(Boolean);
  return stpDoc(Object.assign({titolo: 'Carico merci'}, o), info + body + (note.length ? `<p class="note">${note.map(esc).join('<br>')}</p>` : '') + '<div class="foot"><span>Controllato da:</span><span>Firma:</span></div>');
}

/* 4b. Scarico. o.righe = [{codice, nome, pz, prezzo}], o.motivo, o.rif, o.nota, o.data, o.chi, o.chiuso */
function stpScaricoHtml(o){
  const P = !!o.prezzi; let pz = 0, val = 0, senza = 0;
  const rows = o.righe.map((x, i) => { pz += x.pz; let v = null;
    if (P) { if (x.prezzo === null || x.prezzo === undefined) senza++; else { v = x.pz * x.prezzo; val += v; } }
    return `${stpTr(i)}${stpCod(x.codice)}${stpDesc(x.nome)}<td class="n">${x.pz}</td>${P ? `<td class="n">${stpEur(x.prezzo)}</td><td class="n">${v === null ? '—' : stpEur(v)}</td>` : ''}</tr>`; });
  const info = `<div class="info"><span><b>Motivo:</b> ${esc(o.motivo || '—')}</span><span><b>Riferimento:</b> ${esc(o.rif || 'non indicato')}</span>${o.nota ? `<span><b>Nota:</b> ${esc(o.nota)}</span>` : ''}<span><b>${o.chiuso ? 'Scarico del' : 'Aperto il'}:</b> ${esc(stpQuando(o.data))}</span><span><b>Scaricato da:</b> ${esc(stpUtente(o.chi) || '—')}</span></div>`;
  const body = o.righe.length ? `<table><thead><tr><th>Codice</th><th>Descrizione</th><th class="n">Pezzi</th>${P ? '<th class="n">Prezzo listino al pezzo</th><th class="n">Valore</th>' : ''}</tr></thead>${stpBody(rows, `<tr class="tot"><td></td><td>Totale: ${plural(o.righe.length, 'riga', 'righe')}</td><td class="n">${pz}</td>${P ? `<td></td><td class="n">${stpEur(val)}</td>` : ''}</tr>`)}</table>` : '<p class="vuoto">Lo scarico è vuoto.</p>';
  const note = ['Pezzi tolti dal magazzino.', P && senza ? plural(senza, 'articolo senza prezzo di listino', 'articoli senza prezzo di listino') + ' (non inclusi nel valore).' : '', P ? 'Prezzi di listino, IVA esclusa.' : ''].filter(Boolean);
  return stpDoc(Object.assign({titolo: 'Scarico merci'}, o), info + body + `<p class="note">${note.map(esc).join(' ')}</p>` + '<div class="foot"><span>Consegnato da:</span><span>Ricevuto da (firma):</span></div>');
}

/* movimenti: tipo, pezzi, dettaglio */
function stpMovDett(m){
  const mot = Object.fromEntries(MOTIVI_RETT.concat([['bustine', 'Rettifica inventario (bustine)']]));
  if (m.tipo === 'rettifica') return [(m.prima !== undefined ? m.prima + ' → ' + m.dopo + ' pz' : ''), mot[m.motivo] || m.motivo || '', m.nota || ''].filter(Boolean).join(' · ');
  if (m.tipo === 'scarico') return movScaTxt(m);   // motivo e riferimento (Scarico merci) oppure cliente dell'intervento
  return m.nota || '';
}
const stpQta = q => (q > 0 ? '+' : '') + q;

/* 5. Movimenti di un articolo. o.art = {codice, nome, marca, pz}, o.mov (dal più recente), o.tot (tutti quelli registrati) */
function stpMovArtHtml(o){
  const a = o.art, l = o.mov;
  const info = `<div class="info"><span><b>${esc(a.nome)}</b></span><span><b>Codice:</b> <span class="mono">${esc(a.codice || '—')}</span></span>${a.marca ? `<span><b>Marca:</b> ${esc(a.marca)}</span>` : ''}<span><b>Giacenza adesso:</b> ${a.pz} pz</span></div>`;
  const body = l.length ? `<table><thead><tr><th>Data</th><th>Tipo</th><th class="n">Pezzi</th><th>Dettaglio</th><th>Chi</th></tr></thead><tbody>${l.map((m, i) => `${stpTr(i)}<td style="white-space:nowrap">${esc(stpQuando(m.quando))}</td><td class="d">${esc(movTipoLab(m))}</td><td class="n hi">${stpQta(Number(m.qta) || 0)}</td><td>${esc(stpMovDett(m))}</td><td>${esc(stpUtente(m.chi))}</td></tr>`).join('')}</tbody></table>`
    : '<p class="vuoto">Nessun movimento registrato.</p>';
  const nota = o.tot > l.length ? `Ultimi ${l.length} movimenti di ${o.tot} (gli stessi mostrati nella scheda).` : plural(l.length, 'movimento', 'movimenti') + '.';
  return stpDoc(Object.assign({titolo: 'Movimenti dell’articolo', filtri: nota}, o), info + body);
}

/* 6. Movimenti per periodo. o.mov = [{quando, tipo, qta, nota, motivo, prima, dopo, chi, art: {codice, nome}}] in ordine di tempo */
function stpMovPeriodoHtml(o){
  const giorni = [], perGiorno = {};
  o.mov.forEach(m => { const g = stpData(m.quando); if (!perGiorno[g]) { perGiorno[g] = []; giorni.push(g); } perGiorno[g].push(m); });
  const rows = giorni.map(g => `<tr class="grp"><td colspan="5">${esc(new Date(perGiorno[g][0].quando).toLocaleDateString('it-IT', {weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'}))} · ${plural(perGiorno[g].length, 'movimento', 'movimenti')}</td></tr>`
    + perGiorno[g].map((m, i) => `${stpTr(i)}<td class="mono">${esc(stpOra(m.quando))}</td>${stpDesc(m.art.nome, m.art.codice ? `<span class="mono">${esc(m.art.codice)}</span>` : '')}<td>${esc(movTipoLab(m))}</td><td class="n hi">${stpQta(Number(m.qta) || 0)}</td><td>${esc(stpMovDett(m))}${m.chi ? `<div class="sub">${esc(stpUtente(m.chi))}</div>` : ''}</td></tr>`).join('')).join('');
  const tot = {}, ord = [];
  o.mov.forEach(m => { const k = m.art.k; if (!tot[k]) { tot[k] = {art: m.art, e: 0, u: 0, c: 0}; ord.push(k); } const t = tot[k], q = Number(m.qta) || 0;
    if (m.tipo === 'carico') t.e += q; else if (m.tipo === 'scarico') t.u += q; else t.c += q; });
  const tl = ord.map(k => tot[k]).sort((a, b) => a.art.nome.localeCompare(b.art.nome));
  const body = o.mov.length ? `<table><thead><tr><th>Ora</th><th>Articolo</th><th>Tipo</th><th class="n">Pezzi</th><th>Dettaglio · chi</th></tr></thead><tbody>${rows}</tbody></table>
<h3>Totali per articolo nel periodo</h3><table><thead><tr><th>Codice</th><th>Descrizione</th><th class="n">Entrate</th><th class="n">Uscite</th><th class="n">Correzioni</th><th class="n">Totale</th></tr></thead><tbody>${tl.map((t, i) => `${stpTr(i)}${stpCod(t.art.codice)}${stpDesc(t.art.nome)}<td class="n">${t.e ? stpQta(t.e) : '—'}</td><td class="n">${t.u ? stpQta(t.u) : '—'}</td><td class="n">${t.c ? stpQta(t.c) : '—'}</td><td class="n hi">${stpQta(t.e + t.u + t.c)}</td></tr>`).join('')}</tbody></table>`
    : '<p class="vuoto">Nessun movimento nel periodo.</p>';
  return stpDoc(Object.assign({titolo: 'Movimenti di magazzino'}, o), body);
}

/* 7. Motori smontati. o.righe = [{nome, matricola, prov, data, note, prezzo, usato, dove}], o.prezzi, o.usati */
function stpMotoriHtml(o){
  const P = !!o.prezzi, U = !!o.usati; let val = 0, senza = 0;
  const rows = o.righe.map((x, i) => { if (P && !x.usato) { if (x.prezzo > 0) val += x.prezzo; else senza++; }
    return `${stpTr(i)}${stpDesc(x.nome || 'Motore', [x.prov ? 'Da ' + esc(x.prov) : '', x.data ? 'smontato il ' + esc(x.data) : ''].filter(Boolean).join(' · '))}<td class="mono">${esc(x.matricola || '—')}</td><td>${esc(x.note || '')}${U && x.usato ? `<div class="sub"><b>Usato:</b> ${esc(x.dove || '')}</div>` : ''}</td>${U ? `<td>${x.usato ? 'Usato' : 'Disponibile'}</td>` : ''}${P ? `<td class="n">${x.prezzo > 0 ? stpEur(x.prezzo) : '—'}</td>` : ''}</tr>`; });
  const disp = o.righe.filter(x => !x.usato).length;
  const body = o.righe.length ? `<table><thead><tr><th>Motore</th><th>Matricola</th><th>Note</th>${U ? '<th>Stato</th>' : ''}${P ? '<th class="n">Prezzo</th>' : ''}</tr></thead>${stpBody(rows, `<tr class="tot"><td>Disponibili: ${disp}${U ? ' · usati: ' + (o.righe.length - disp) : ''}</td><td></td><td></td>${U ? '<td></td>' : ''}${P ? `<td class="n">${stpEur(val)}</td>` : ''}</tr>`)}</table>` : '<p class="vuoto">Nessun motore corrisponde ai filtri.</p>';
  const note = P ? [senza ? plural(senza, 'motore disponibile senza prezzo', 'motori disponibili senza prezzo') + '.' : '', 'Totale = somma dei prezzi dei motori disponibili, IVA esclusa.'].filter(Boolean) : [];
  return stpDoc(Object.assign({titolo: 'Motori smontati'}, o), body + (note.length ? `<p class="note">${note.map(esc).join('<br>')}</p>` : ''));
}

/* ---------- Stampe del magazzino: dati, finestra delle opzioni, stampa (solo titolare e ufficio; nessuna lettura in più tranne «Movimenti per periodo») ---------- */
const MAG_FLT = [['', 'Tutti gli articoli'], ['zero', 'A zero o sotto zero'], ['basso', 'Sotto scorta'], ['noean', 'Senza codice a barre'], ['noprezzo', 'Senza prezzo'], ['bustina', 'In bustina']];
let stp = null, stpUltima = '';   // stp = finestra aperta {k, ...opzioni}; stpUltima = ultimo HTML stampato (per i test)
const STP_MAX = 2000, STP_GIORNI = 92;
function stpStampa(html){ stpUltima = html; printHtml(html); }
/* articoli che si vedono in Inventario con i filtri di adesso (ricerca, marca, «Mostra»), senza il limite dei 300 */
function magFiltrati(){
  const q = norm(magQ.trim());
  let l = articoli.filter(a => !a.daAbbinare);
  if (magFlt === 'zero') l = l.filter(a => stockOf(a) <= 0);
  if (magFlt === 'basso') l = l.filter(sottoScorta);
  if (magFlt === 'noean') l = l.filter(a => !conBarcode(a));
  if (magFlt === 'noprezzo') l = l.filter(a => listPrice(a) === null);
  if (magFlt === 'bustina') l = l.filter(a => ppcOf(a) > 1);
  if (magMarca) l = l.filter(a => artMarca(a) === magMarca);
  if (q) l = l.filter(a => norm([a.descrizione, a.codice, a.marca, a.categoria].concat(a.codici || []).join(' ')).includes(q));
  return l.slice().sort((x, y) => artNome(x).localeCompare(artNome(y)));
}
function stpFiltri(extra, noFlt){
  const f = [noFlt ? '' : magFlt ? (MAG_FLT.find(x => x[0] === magFlt) || [])[1] || '' : '', magMarca ? 'Marca: ' + magMarca : '', magQ.trim() ? 'Ricerca: «' + magQ.trim() + '»' : ''].filter(Boolean);
  return (f.length ? f : [noFlt ? 'Tutte le marche' : 'Tutti gli articoli']).concat(extra || []).filter(Boolean).join(' · ');
}
const stpFonte = a => { const L = a.codice ? listMap[normCode(a.codice)] : null; return L ? ((L.f || 'prodotti') === 'ricambi' ? 'Ricambi' : 'Prodotti') : 'Senza listino'; };
const stpCodiceArt = a => a.codice || (a.codici || [])[0] || '';
const stpBase = () => ({utente: chiSono(), quando: new Date()});

function stpGiacenze(o){
  const l = magFiltrati().map(a => ({codice: stpCodiceArt(a), nome: artNome(a), marca: artMarca(a), pz: stockOf(a), min: minOf(a), prezzo: prezzoPz(listPrice(a), ppcOf(a)), bu: ppcOf(a) > 1 ? 'bustina x' + ppcOf(a) + (stockOf(a) > 0 ? ' · ' + pzBu(stockOf(a), ppcOf(a)).replace(/^\S+ pz /, '') : '') : ''}));
  if (o.ord === 'codice') l.sort((x, y) => (!x.codice - !y.codice) || String(x.codice).localeCompare(String(y.codice), 'it', {numeric: true}) || x.nome.localeCompare(y.nome));   // senza codice in fondo
  return stpGiacenzeHtml(Object.assign(stpBase(), {righe: l, prezzi: !!o.prezzi, sospesi: daAbbinare().length,
    filtri: stpFiltri([o.ord === 'codice' ? 'ordinati per codice' : 'ordinati per descrizione', o.prezzi ? 'con prezzi' : ''])}));
}
function stpConteggio(o){
  const g = {}; magFiltrati().forEach(a => { const k = (artMarca(a) || 'Altra marca') + ' · ' + stpFonte(a); (g[k] = g[k] || []).push({codice: stpCodiceArt(a), nome: artNome(a), pz: stockOf(a)}); });
  const gruppi = Object.keys(g).sort((a, b) => a.localeCompare(b)).map(nome => ({nome, righe: g[nome]}));
  return stpConteggioHtml(Object.assign(stpBase(), {gruppi, cieco: !!o.cieco, filtri: stpFiltri([o.cieco ? 'conteggio alla cieca (giacenza nascosta)' : ''])}));
}
function stpScorta(){
  const q = norm(magQ.trim());
  let l = sottoScortaList();
  if (magMarca) l = l.filter(a => artMarca(a) === magMarca);
  if (q) l = l.filter(a => norm([a.descrizione, a.codice, a.marca, a.categoria].concat(a.codici || []).join(' ')).includes(q));
  const isBft = a => { const L = a.codice ? listMap[normCode(a.codice)] : null; return (L ? L.m : a.marca) === 'BFT'; };   // come l'Ordine BFT (bftBassi)
  const riga = a => ({codice: stpCodiceArt(a), nome: artNome(a), marca: artMarca(a), fonte: stpFonte(a) === 'Senza listino' ? '' : stpFonte(a), disp: stockOf(a), min: minOf(a), prop: riordinoProp(a), conf: rioOf(a) > 0});
  l = l.slice().sort((x, y) => artNome(x).localeCompare(artNome(y)));
  return stpScortaHtml(Object.assign(stpBase(), {bft: l.filter(isBft).map(riga), altre: l.filter(a => !isBft(a)).map(riga), soloBft: magMarca === 'BFT', soloAltre: !!magMarca && magMarca !== 'BFT',
    filtri: stpFiltri(['Sotto scorta'], true)}));
}
function stpCaricoDoc(id){ return id === 'aperto' ? (car ? Object.assign({}, car, {righe: carRighe()}) : null) : (Array.isArray(carPrev) ? carPrev.find(c => c.id === id) : null); }
function stpCarico(o){
  const c = stpCaricoDoc(o.id); if (!c) return '';
  const righe = carGroups(c.righe || []).map(x => { const a = artById(x.aid), r = x.last;
    if (x.sosp) return {codice: x.code || '', nome: 'Codice da abbinare', pz: x.qta, sosp: true, prezzo: null};
    const cod = (a && a.codice) || r.cod || '';
    return {codice: cod, nome: a ? artNome(a) : r.nome || 'Articolo', pz: x.qta, ean: x.code && normCode(x.code) !== normCode(cod) ? x.code : '', prezzo: a ? prezzoPz(listPrice(a), ppcOf(a)) : null}; })
    .sort((x, y) => (!!x.sosp - !!y.sosp) || x.nome.localeCompare(y.nome));   // i codici da abbinare in fondo
  const chiuso = !!c.chiuso;
  return stpCaricoHtml(Object.assign(stpBase(), {righe, prezzi: !!o.prezzi, bolla: c.bolla || '', data: chiuso ? c.chiuso : c.aperto, chi: chiuso ? (c.chiusoDa || c.chi) : c.chi, chiuso,
    filtri: [chiuso ? 'Carico chiuso il ' + stpData(c.chiuso) : 'Carico aperto (non ancora chiuso)', o.prezzi ? 'con prezzi' : ''].filter(Boolean).join(' · ')}));
}
function stpScarico(o){
  const c = o.id === 'aperto' ? sca : (Array.isArray(scaPrev) ? scaPrev.find(x => x.id === o.id) : null); if (!c) return '';
  const righe = carGroups(c.righe || []).map(x => { const a = artById(x.aid), r = x.last;
    return {codice: (a && a.codice) || r.cod || '', nome: a ? artNome(a) : r.nome || 'Articolo', pz: x.qta, prezzo: a ? prezzoPz(listPrice(a), ppcOf(a)) : null}; })
    .sort((x, y) => x.nome.localeCompare(y.nome));
  const chiuso = !!c.chiusoS;
  return stpScaricoHtml(Object.assign(stpBase(), {righe, prezzi: !!o.prezzi, motivo: scaMotLab(c.motivo), rif: c.rif || '', nota: c.nota || '', data: chiuso ? c.chiusoS : c.aperto, chi: chiuso ? (c.chiusoDa || c.chi) : c.chi, chiuso,
    filtri: [chiuso ? 'Scarico chiuso il ' + stpData(c.chiusoS) : 'Scarico aperto (non ancora chiuso)', o.prezzi ? 'con prezzi' : ''].filter(Boolean).join(' · ')}));
}
const stpJobTxt = m => { const j = m.jobId ? anyJob(m.jobId) : null; return j ? jobTitolo(j) + (j.data ? ' del ' + dmy(j.data) : '') : ''; };
function stpMovArt(){
  const a = artId ? artById(artId) : null; if (!a) return '';
  const l = artMov.slice(0, 50).map(m => Object.assign({}, m, {lavoro: m.tipo === 'scarico' ? stpJobTxt(m) : ''}));   // gli stessi della scheda
  return stpMovArtHtml(Object.assign(stpBase(), {art: {codice: stpCodiceArt(a), nome: artNome(a), marca: artMarca(a), pz: stockOf(a)}, mov: l, tot: artMov.length}));
}
function stpMotori(o){
  const q = norm(motQ.trim());
  const l = motori.filter(mo => (o.usati || mo.stato !== 'usato') && (!q || norm([mo.marca, mo.modello, mo.matricola, mo.provCliente, mo.provIntervento, mo.usatoCliente, mo.note].join(' ')).includes(q)))
    .sort((a, b) => ((a.stato === 'usato') - (b.stato === 'usato')) || motNome(a).localeCompare(motNome(b)));
  const righe = l.map(mo => ({nome: [mo.marca, mo.modello].filter(Boolean).join(' '), matricola: mo.matricola || '', prov: [mo.provCliente, mo.provIntervento].filter(Boolean).join(' · '), data: mo.data ? dmy(mo.data) : '',
    note: mo.note || '', prezzo: Number(mo.prezzo) || 0, usato: mo.stato === 'usato', dove: [mo.usatoDove, mo.usatoCliente, mo.usatoIl ? stpData(mo.usatoIl) : ''].filter(Boolean).join(' · ')}));
  return stpMotoriHtml(Object.assign(stpBase(), {righe, prezzi: !!o.prezzi, usati: !!o.usati,
    filtri: [o.usati ? 'Disponibili e usati' : 'Solo disponibili', motQ.trim() ? 'Ricerca: «' + motQ.trim() + '»' : '', o.prezzi ? 'con prezzi' : ''].filter(Boolean).join(' · ')}));
}
/* Movimenti per periodo: legge «movimenti» per data. Prima conta (1 lettura ogni 1.000), poi legge (1 per movimento) solo se ≤ 2.000 */
function stpPerRange(o){
  if (!/^\d{4}-\d{2}-\d{2}$/.test(o.da || '') || !/^\d{4}-\d{2}-\d{2}$/.test(o.a || '')) return {err: 'Scegli le due date.'};
  const d1 = new Date(o.da + 'T00:00:00'), d2 = new Date(o.a + 'T00:00:00'); d2.setDate(d2.getDate() + 1);
  if (d2 <= d1) return {err: 'La data «dal» deve venire prima di «al».'};
  if ((d2 - d1) / 864e5 > STP_GIORNI) return {err: 'Al massimo 3 mesi alla volta: restringi il periodo.'};
  return {da: d1.toISOString(), a: d2.toISOString()};
}
const stpPerQuery = (r, n) => fb.query(fb.collection(fb.db, 'movimenti'), fb.where('quando', '>=', r.da), fb.where('quando', '<', r.a), fb.orderBy('quando'), ...(n ? [fb.limit(n)] : []));
async function stpPerConta(){
  const s0 = stp, r = stpPerRange(stp); stp.n = null; stp.msg = r.err || '';
  if (r.err || !usingDb || !fb) { stpRender(); return; }
  stp.busy = true; stpRender();
  try { const s = await fb.getCountFromServer(stpPerQuery(r)); if (stp !== s0) return;   // finestra chiusa durante il conteggio (v74)
    stp.n = s.data().count || 0; stp.chiave = stp.da + '|' + stp.a;
    stp.msg = stp.n > STP_MAX ? stp.n + ' movimenti: troppi (massimo ' + STP_MAX + '). Restringi il periodo.' : stp.n ? '' : 'Nessun movimento nel periodo.'; }
  catch(e) { logErr('Movimenti per periodo (conteggio): ' + ((e && (e.code || e.message)) || e), 'lettura'); if (stp !== s0) return; stp.msg = 'Non riesco a contare i movimenti. Riprova.'; }
  stp.busy = false; stpRender();
}
async function stpPerStampa(){
  const s0 = stp, r = stpPerRange(stp); if (r.err || !stp.n || stp.n > STP_MAX || stp.chiave !== stp.da + '|' + stp.a) return;
  stp.busy = true; stpRender();
  try {
    const s = await fb.getDocs(stpPerQuery(r, STP_MAX)); if (stp !== s0) return;   // chiusa durante la lettura: niente stampa
    const mov = s.docs.map(d => d.data()).sort((x, y) => String(x.quando).localeCompare(String(y.quando))).map(m => { const a = artById(m.articoloId);
      return Object.assign({}, m, {lavoro: m.tipo === 'scarico' ? stpJobTxt(m) : '', art: {k: m.articoloId || '', codice: a ? stpCodiceArt(a) : '', nome: a ? artNome(a) : 'Articolo eliminato'}}); });
    stpStampa(stpMovPeriodoHtml(Object.assign(stpBase(), {mov, filtri: 'Dal ' + dmy(stp.da) + ' al ' + dmy(stp.a) + ' · ' + plural(mov.length, 'movimento', 'movimenti')})));
    stp = null;
  } catch(e) { logErr('Movimenti per periodo: ' + ((e && (e.code || e.message)) || e), 'lettura'); if (stp !== s0) return; stp.busy = false; stp.msg = 'Non riesco a leggere i movimenti. Riprova.'; }
  stpRender();
}
/* finestra delle opzioni */
const STP_TIT = {giac: 'Stampa giacenze', cont: 'Foglio di conteggio', carico: 'Stampa carico', scarico: 'Stampa scarico', mot: 'Stampa motori smontati', per: 'Movimenti per periodo'};
function stpOpen(k, id){
  if (!canWrite) return;
  if (k === 'scorta') { stpStampa(stpScorta()); return; }
  if (k === 'movart') { stpStampa(stpMovArt()); return; }
  const oggi = todayISO();
  stp = {k, id: id || '', prezzi: false, ord: 'descrizione', cieco: false, usati: false, da: oggi.slice(0, 8) + '01', a: oggi, n: null, msg: '', busy: false};
  stpRender();
}
function stpGo(){
  if (!stp) return;
  if (stp.k === 'per') { stpPerStampa(); return; }
  const h = stp.k === 'giac' ? stpGiacenze(stp) : stp.k === 'cont' ? stpConteggio(stp) : stp.k === 'carico' ? stpCarico(stp) : stp.k === 'scarico' ? stpScarico(stp) : stp.k === 'mot' ? stpMotori(stp) : '';
  if (!h) { toast('Niente da stampare.'); return; }
  stp = null; stpRender(); stpStampa(h);
}
function stpRender(){
  let o = $('#stpOverlay');
  if (!stp) { if (o) { o.hidden = true; o.innerHTML = ''; } return; }
  if (!o) { o = document.createElement('div'); o.id = 'stpOverlay'; o.className = 'overlay'; document.body.appendChild(o); }
  const s = stp, chk = (k, t) => `<label class="field check"><input type="checkbox" data-stp="${k}"${s[k] ? ' checked' : ''}><span>${t}</span></label>`;
  let body = '';
  if (s.k === 'giac') body = `<label class="field"><span>Ordina per</span><select data-stp="ord">${opts([['descrizione', 'Descrizione'], ['codice', 'Codice articolo']], s.ord)}</select></label>${chk('prezzi', 'Con prezzi (prezzo di listino e valore del magazzino)')}`;
  else if (s.k === 'cont') body = chk('cieco', 'Nascondi la colonna «A sistema» (conteggio alla cieca)');
  else if (s.k === 'carico') body = chk('prezzi', 'Con prezzi (valore della merce entrata)');
  else if (s.k === 'scarico') body = chk('prezzi', 'Con prezzi (valore della merce uscita)');
  else if (s.k === 'mot') body = chk('usati', 'Anche i motori già usati') + chk('prezzi', 'Con prezzi');
  else if (s.k === 'per') body = `<div class="fgrid"><label class="field"><span>Dal</span><input type="date" data-stp="da" value="${esc(s.da)}"></label><label class="field"><span>Al</span><input type="date" data-stp="a" value="${esc(s.a)}"></label></div>
    <p class="muted" style="margin:4px 0 0">Massimo 3 mesi alla volta. Prima conto i movimenti, poi li stampo raggruppati per giorno.</p>
    ${s.n !== null && s.n <= STP_MAX && s.n > 0 ? `<p class="notice" style="margin:10px 0 0" id="stpN"><span><b>${plural(s.n, 'movimento', 'movimenti')}</b> nel periodo.</span></p>` : ''}`;
  const filt = s.k === 'giac' || s.k === 'cont' ? `<p class="muted" style="margin:0 0 8px">Stampo quello che vedi: ${esc(stpFiltri())}.</p>` : '';
  const pronto = s.k !== 'per' || (s.n > 0 && s.n <= STP_MAX && s.chiave === s.da + '|' + s.a);
  o.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(STP_TIT[s.k] || 'Stampa')}"><div class="sheet-head"><div><p class="eyebrow">Magazzino</p><h2>${esc(STP_TIT[s.k] || 'Stampa')}</h2></div><button class="icon-btn" data-act="stp-x" aria-label="Chiudi">${ic('x', 20)}</button></div>
    ${filt}${body}${s.msg ? `<p class="warnx" id="stpMsg" style="margin:10px 0 0">${esc(s.msg)}</p>` : ''}
    <div class="form-actions">${s.k === 'per' && !pronto ? `<button class="btn primary" data-act="stp-conta"${s.busy ? ' disabled' : ''}>${s.busy ? 'Conto…' : 'Conta i movimenti'}</button>` : `<button class="btn primary" data-act="stp-go"${s.busy ? ' disabled' : ''}>${ic('printer', 16)}${s.busy ? 'Preparo…' : 'Stampa'}</button>`}<button class="btn ghost" data-act="stp-x">Annulla</button></div>
    <p class="muted" style="margin:8px 0 0">Si apre la finestra di stampa: da lì puoi anche «Salva come PDF».</p></div>`;
  o.hidden = false;
}
function stpSet(el){
  if (!stp) return; const k = el.dataset.stp;
  stp[k] = el.type === 'checkbox' ? el.checked : el.value;
  if (k === 'da' || k === 'a') { stp.n = null; stp.msg = ''; }
  stpRender();
}
