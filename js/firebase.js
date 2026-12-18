/* Archivio online: suggerimenti di indirizzo Geoapify e Firebase (accesso, ruoli, sincronizzazione, copie locali). */
'use strict';
/* ---------- suggerimenti di indirizzo Geoapify (dati OpenStreetMap) ---------- */
/* 1) Incolla qui la tua chiave API di Geoapify (registrazione gratuita, senza carta): https://myprojects.geoapify.com */
const GEOAPIFY_API_KEY = 'INSERISCI_QUI_LA_TUA_CHIAVE';
/* 2) Facoltativo: dai la precedenza alla tua zona di lavoro. Esempio: {lat: 45.4642, lng: 9.19}. Lascia null per tutta Italia. */
const ZONA_DI_LAVORO = null;

let gSeq = 0, gTimer = null, gBroken = false, gAbort = null;
const gKeyOk = () => /^[A-Za-z0-9]{16,64}$/.test(GEOAPIFY_API_KEY);
const gEnabled = () => gKeyOk() && !gBroken;
const gNote = t => { const n = $('#gNote'); if (n) n.textContent = t || ''; };
function gStatus(){
  if (!gKeyOk()) gNote('Suggerimenti Geoapify non attivi: manca la chiave nel file. Funzionano i suggerimenti dagli indirizzi già usati.');
  else if (gBroken) gNote('Suggerimenti Geoapify non disponibili: controlla la chiave e i siti consentiti.');
  else gNote('');
}
function gText(x){
  return String(x.formatted || [x.address_line1, x.address_line2].filter(Boolean).join(', ')).replace(/,\s*Italia$/, '').trim();
}
/* se hai scritto il numero civico ma l'indirizzo trovato è solo la via, il numero viene mantenuto */
function gRow(x, civico){
  let text = gText(x);
  if (civico && !x.housenumber && x.result_type === 'street' && x.address_line1 && x.address_line2) {
    text = x.address_line1 + ' ' + civico + ', ' + String(x.address_line2).replace(/,\s*Italia$/, '');
  }
  return text ? {text, maps: genMapsLink(text), kind: 'remote', meta: 'Geoapify'} : null;
}
function gQuery(text){
  clearTimeout(gTimer);
  if (gAbort) { try { gAbort.abort(); } catch(e){} gAbort = null; }
  if (!gEnabled()) return;
  const t = String(text || '').trim();
  if (t.length < 3) { acRemote = []; acRemoteFor = ''; return; }
  const seq = ++gSeq;
  gTimer = setTimeout(async () => {
    try {
      const p = new URLSearchParams({text: t, lang: 'it', filter: 'countrycode:it', limit: '6', apiKey: GEOAPIFY_API_KEY});
      if (ZONA_DI_LAVORO) p.set('bias', 'proximity:' + ZONA_DI_LAVORO.lng + ',' + ZONA_DI_LAVORO.lat);
      gAbort = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const r = await fetch('https://api.geoapify.com/v1/geocode/autocomplete?' + p.toString(), gAbort ? {signal: gAbort.signal} : {});
      if (seq !== gSeq) return;
      if (r.status === 401 || r.status === 403) { gBroken = true; gStatus(); return; }
      if (r.status === 429) { gNote('Limite giornaliero di Geoapify raggiunto: restano i suggerimenti dagli indirizzi già usati.'); return; }
      if (!r.ok) return;
      const data = await r.json();
      if (seq !== gSeq) return;
      const m = t.split(',')[0].trim().match(/\s(\d{1,4}[A-Za-z]?)$/);
      const rows = Array.isArray(data.results) ? data.results : (data.features || []).map(f => f.properties || {});
      const seen = new Set();
      acRemote = rows.map(x => gRow(x, m ? m[1] : '')).filter(x => { if (!x) return false; const k = norm(x.text); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 5);
      acRemoteFor = text;
      gNote('');
      const via = $('#fVia');
      if (via && document.activeElement === via && via.value === text) acRender();
    } catch(err) { /* rete assente o richiesta annullata: restano i suggerimenti locali */ }
  }, 250);
}
addrHook = {query: gQuery, status: gStatus,
  attribution: 'Suggerimenti da <a href="https://www.geoapify.com/" target="_blank" rel="noopener">Geoapify</a> · © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>'};

/* ---------- archivio online (Firebase): accesso, ruoli e sincronizzazione ---------- */
const FIREBASE_CONFIG = {
  apiKey: "AIzaSyDVEypEq-LrQ1KmyNGto4MndtGLN0jUtbA",
  authDomain: "gestionale-48987.firebaseapp.com",
  projectId: "gestionale-48987",
  storageBucket: "gestionale-48987.firebasestorage.app",
  messagingSenderId: "340515761170",
  appId: "1:340515761170:web:5849f039b7307bbf85bccb"
};
const FB_BASE = 'https://www.gstatic.com/firebasejs/12.7.0/';
const ROLE_LABEL = {titolare: 'Titolare', ufficio: 'Ufficio', lavoratore: 'Lavoratore', disattivato: 'Disattivato', '': 'In attesa'};
const FATT_KEYS = ['importo', 'noteFatt', 'preFatturaId', 'prefat'];
const W_KEYS = ['stato', 'noteLavoratore', 'causale', 'inizioIl', 'esitoIl', 'esitoDa', 'firmaIl', 'firmaNome', 'firmaRuolo', 'matUsato'];
const sameVal = (a, b) => a === b || (!!a && !!b && typeof a === 'object' && JSON.stringify(a) === JSON.stringify(b));
let srvSnap = {};   // ultima versione dall'archivio dei campi che contano (per confronti e notifiche)
function takeSnap(s){ srvSnap = {}; s.docs.forEach(d => { const x = d.data(), o = {workerId: x.workerId || ''}; W_KEYS.forEach(k => { o[k] = x[k]; }); srvSnap[d.id] = o; }); }
let fb = null, authState = 'loading', role = '', myWorkerId = '', me = null, fbErr = '', loginMode = 'login', migHidden = false;
let unsubs = [], ownUnsub = null, utenti = [], rawJobs = [], fattMap = {}, subsTok = 0, cliDel = null;
/* ---- copia locale (IndexedDB) di clienti e fatturazione: all'apertura si scaricano solo i documenti cambiati.
   Ogni scrittura mette "agg" = ora del server; una volta a settimana si riscarica tutto per sicurezza. ---- */
const CACHE_FULL_DAYS = 7, CACHE_MARGIN = 5 * 60000;
let idbP = null;
function idb(){
  if (!idbP) idbP = new Promise(res => { try { const r = indexedDB.open('effebi-cache', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => res(r.result); r.onerror = () => res(null); } catch(e){ res(null); } });
  return idbP;
}
async function cacheGet(k){ const d = await idb(); if (!d) return null; return new Promise(res => { try { const q = d.transaction('kv').objectStore('kv').get(k); q.onsuccess = () => res(q.result || null); q.onerror = () => res(null); } catch(e){ res(null); } }); }
async function cacheSet(k, v){ const d = await idb(); if (!d) return; try { d.transaction('kv', 'readwrite').objectStore('kv').put(v, k); } catch(e){} }
const cacheKey = n => n + '|' + FIREBASE_CONFIG.projectId;
const aggMs = x => x && typeof x.toMillis === 'function' ? x.toMillis() : (typeof x === 'number' ? x : 0);
const plainDoc = d => { const o = d.data(); if (o.agg !== undefined) o.agg = aggMs(o.agg); return o; };
async function cachedLoad(name){
  const c = await cacheGet(cacheKey(name));
  return c && c.docs && c.full && Date.now() - c.full < CACHE_FULL_DAYS * 864e5 ? c : null;
}
function cacheSave(name, list, ts, full){ const o = {}; list.forEach(x => { if (x && x.id) o[x.id] = x; }); cacheSet(cacheKey(name), {docs: o, ts, full}); }
const sinceQ = (name, ts) => fb.query(fb.collection(fb.db, name), fb.where('agg', '>', fb.Timestamp.fromMillis(Math.max(0, ts - CACHE_MARGIN))));
let cliCacheMeta = null, cliSaveT = null;
function clientiCacheSave(){ if (!cliCacheMeta || !clientiCompleti) return; const meta = cliCacheMeta, list = clientiCompleti; clearTimeout(cliSaveT); cliSaveT = setTimeout(() => cacheSave('clienti', list, meta.ts, meta.full), 1500); }
async function fattLoad(tok){
  const c = await cachedLoad('fatturazione'); if (tok !== subsTok || !usingDb) return;
  const m = new Map(); let ts = 0, full = Date.now();
  if (c) { Object.values(c.docs).forEach(x => m.set(x.id, x)); ts = c.ts || 0; full = c.full; }
  else {
    let s = null; try { s = await fb.getDocs(fb.collection(fb.db, 'fatturazione')); } catch(e){ fbSnapErr(e); }
    if (!s || tok !== subsTok || !usingDb) return;
    s.docs.forEach(d => { const x = plainDoc(d); m.set(x.id, x); ts = Math.max(ts, x.agg || 0); });
  }
  const apply = () => { fattMap = {}; m.forEach((x, k) => { if (!x.eliminato) fattMap[k] = x; }); rebuildJobs(); if (fetchMissingBillable) fetchMissingBillable(); render(); };
  apply(); cacheSave('fatturazione', m, ts, full);
  let saveT = null;
  unsubs.push(fb.onSnapshot(sinceQ('fatturazione', ts), s => {
    if (tok !== subsTok) return;
    let ch = false;
    s.docs.forEach(d => { const x = plainDoc(d); const o = m.get(x.id); if (!o || JSON.stringify(o) !== JSON.stringify(x)) { m.set(x.id, x); ch = true; } if (x.agg) ts = Math.max(ts, x.agg); });
    if (!ch) return;
    apply(); clearTimeout(saveT); saveT = setTimeout(() => cacheSave('fatturazione', m, ts, full), 2000);
  }, fbSnapErr));
}
/* Interventi in ufficio: copia locale sul dispositivo (come clienti e fatturazione).
   Alla riapertura si scaricano solo gli interventi cambiati («agg» più recente), non tutti.
   Scaricamento completo una volta al giorno: tiene in ordine anche quanto salvato da dispositivi non aggiornati. */
const JOB_FULL_MS = 864e5;
/* sempre tenuti anche se vecchi: aperti e da riprogrammare (non fatto / da completare: altrimenti dopo 60 giorni sparivano anche dall'avviso) */
const JOB_APERTI = ['da_fare', 'in_corso', 'non_fatto', 'da_completare'];
const jobKeep = (x, cut) => !!x && ((x.data || '') >= cut || JOB_APERTI.includes(x.stato) || x.mul === true || x.rip === true);
async function jobsLoad(tok, cut, jobSets, merge){
  const col = fb.collection(fb.db, 'interventi'), m = new Map();
  let ts = 0, full = Date.now(), c = await cacheGet(cacheKey('interventi'));
  if (tok !== subsTok || !usingDb) return;
  if (c && c.docs && c.full && Date.now() - c.full < JOB_FULL_MS) { Object.values(c.docs).forEach(x => m.set(x.id, x)); ts = c.ts || 0; full = c.full; LET.jobCache = true; }
  else {
    const t0 = Date.now();
    const qs = [fb.query(col, fb.where('data', '>=', cut)), fb.query(col, fb.where('stato', 'in', JOB_APERTI)), fb.query(col, fb.where('mul', '==', true)), fb.query(col, fb.where('rip', '==', true))];
    let res; try { res = await Promise.all(qs.map(q => fb.getDocs(q))); } catch(e) { fbSnapErr(e); return; }
    if (tok !== subsTok || !usingDb) return;
    res.forEach(sn => sn.docs.forEach(d => { const x = plainDoc(d); m.set(x.id, x); }));
    ts = t0; full = t0; LET.jobCache = false;
  }
  LET.jobFull = full;
  let saveT = null;
  const apply = changed => {
    jobSets.recent = new Map(); jobSets.open = new Map(); jobSets.muletti = new Map(); jobSets.riparazioni = new Map();
    m.forEach((x, k) => { if (jobKeep(x, cut)) jobSets.recent.set(k, x); });
    merge({docs: changed.map(x => ({data: () => x})), metadata: {fromCache: false}});
    clearTimeout(saveT); saveT = setTimeout(() => { const keep = []; m.forEach(x => { if (jobKeep(x, cut)) keep.push(x); }); cacheSave('interventi', keep, ts, full); }, 2000);
  };
  apply([...m.values()]);
  unsubs.push(fb.onSnapshot(sinceQ('interventi', ts), sn => {
    if (tok !== subsTok) return;
    const ch = [];
    sn.docs.forEach(d => { const x = plainDoc(d); if (x.agg) ts = Math.max(ts, x.agg); const o = m.get(x.id); if (!o || JSON.stringify(o) !== JSON.stringify(x)) { m.set(x.id, x); ch.push(x); } });
    if (ch.length) apply(ch);
  }, fbSnapErr));
  unsubs.push(fb.onSnapshot(fb.doc(fb.db, 'impostazioni', 'interventiEliminati'), sn => {
    if (tok !== subsTok) return;
    jobDel = (sn.exists() && sn.data().ids) || [];
    let ch = false; jobDel.forEach(id => { if (m.delete(id)) ch = true; });
    if (ch) apply([]);
  }, fbSnapErr));
}
let archiveJobs = new Map(), archiveRanges = new Set(), archiveLoading = false, archiveLoadedCount = 0;
let fetchMissingBillable = () => {};

const cleanObj = o => JSON.parse(JSON.stringify(o));
async function fbWrite(coll, item){
  const {doc, setDoc, updateDoc} = fb;
  if (coll === 'interventi') {
    if (role === 'lavoratore') {
      const prev = srvSnap[item.id] || {}, patch = {};
      W_KEYS.forEach(k => { const v = item[k]; if (v !== undefined && !sameVal(v, prev[k])) patch[k] = v; });
      if (Object.keys(patch).length) { patch.agg = fb.serverTimestamp(); await updateDoc(doc(fb.db, 'interventi', item.id), patch); }
      return;
    }
    if (item.workerId && (srvSnap[item.id] || {}).workerId !== item.workerId) item.assegnatoIl = new Date().toISOString();
    const base = cleanObj(item), fat = {};
    FATT_KEYS.forEach(k => { if (k in base) { fat[k] = base[k]; delete base[k]; } });
    base.agg = fb.serverTimestamp();   // copia locale degli interventi: si scaricano solo i cambiati
    await setDoc(doc(fb.db, 'interventi', item.id), base);
    if (Object.keys(fat).length) await setDoc(doc(fb.db, 'fatturazione', item.id), Object.assign({id: item.id}, fat, {agg: fb.serverTimestamp()}));
    return;
  }
  const o = cleanObj(item); if (coll === 'clienti') o.agg = fb.serverTimestamp();
  await setDoc(doc(fb.db, coll, item.id), o);
}
/* interventi eliminati: elenco (ultimi 1500) letto dalle copie locali per togliere quelli spariti */
let jobDel = [];
function jobDelNote(id){ jobDel = jobDel.filter(x => x !== id).concat([id]).slice(-1500); fb.setDoc(fb.doc(fb.db, 'impostazioni', 'interventiEliminati'), {id: 'interventiEliminati', ids: jobDel}).catch(() => {}); }
/* «Annulla» dopo l'eliminazione: l'intervento torna e va tolto dall'elenco degli eliminati, altrimenti le copie locali lo nascondono */
function jobUndelNote(id){ if (!jobDel.includes(id)) return; jobDel = jobDel.filter(x => x !== id); fb.setDoc(fb.doc(fb.db, 'impostazioni', 'interventiEliminati'), {id: 'interventiEliminati', ids: jobDel}).catch(() => {}); }
async function fbRemove(coll, id){
  await fb.deleteDoc(fb.doc(fb.db, coll, id));
  if (coll === 'interventi') {
    await fb.setDoc(fb.doc(fb.db, 'fatturazione', id), {id, eliminato: true, agg: fb.serverTimestamp()});
    jobDelNote(id);
  }
}
async function purgeFoto(jobId){
  if (!usingDb || !canWrite || jobs.some(j => j.id === jobId)) return;
  try { const sn = await fb.getDocs(fb.query(fb.collection(fb.db, 'foto'), fb.where('jobId', '==', jobId))); await Promise.all(sn.docs.map(d => fb.deleteDoc(fb.doc(fb.db, 'foto', d.id)))); } catch(e){}
}
function rebuildJobs(){
  rawJobs.forEach(x => { if (!x.rip) return; const f = fattMap[x.id]; if (f) FATT_KEYS.forEach(k => { if (f[k] !== undefined) x[k] = f[k]; }); });
  rips = rawJobs.filter(x => x.rip && x.cat !== 'c');
  cens = rawJobs.filter(x => x.rip && x.cat === 'c');
  muls = rawJobs.filter(x => x.mul);
  jobs = rawJobs.filter(x => !x.rip && !x.mul).map(j => {
    if (j.automazione) { const an = autoNorm(j.automazione); if (an && an !== j.automazione) j = Object.assign({}, j, {automazione: an}); }
    if (j.automazione2) { const an = autoNorm(j.automazione2); if (an && an !== j.automazione2) j = Object.assign({}, j, {automazione2: an}); }
    const f = fattMap[j.id];
    if (!f) return j;
    const o = Object.assign({}, j);
    FATT_KEYS.forEach(k => { if (f[k] !== undefined) o[k] = f[k]; });
    return o;
  });
}
// Listener lazy per sezione: un solo listener per chiave, attivato quando serve.
const sectionSubs = {};
function sectionSub(key, ref, fn){
  if (sectionSubs[key]) return;
  sectionSubs[key] = fb.onSnapshot(ref, fn, fbSnapErr);
}
function stopSection(key){
  if (sectionSubs[key]) { try { sectionSubs[key](); } catch(e){} delete sectionSubs[key]; }
}
function stopLazySections(keep, all){
  // i dati del magazzino (mag-*) una volta caricati restano attivi fino all'uscita: servono anche a scheda intervento e pre-fatture
  Object.keys(sectionSubs).forEach(k => { if (!keep.includes(k) && (all || !k.startsWith('mag-'))) stopSection(k); });
}
/* Articoli e listino: caricati la prima volta che servono (magazzino, pre-fatturazione, materiale usato, scarico) */
function ensureMagData(){
  if (!usingDb || !canWrite || !fb) return;
  const col = n => fb.collection(fb.db, n);
  sectionSub('mag-articoli', col('articoli'), s => { articoli = s.docs.map(d => d.data()); buildCodeMap(); const prima = !artLoaded; artLoaded = true; setTimeout(matConsolida, 0); if (prima) setTimeout(descFixArticoli, 0); render(); if (buOpen) buRender(); });
  sectionSub('mag-listino', col('listino'), s => { listinoDocs = s.docs.map(d => d.data()); buildListino(); lstLoaded = true; render(); setTimeout(catSyncTit, 0); });
}
function activateLazySection(v){
  if (!usingDb || !canWrite) return;
  const col = n => fb.collection(fb.db, n);
  if (v === 'magazzino') {
    ensureMagData();
    stopLazySections([]);
  } else if (v === 'prefat') {
    ensureMagData();
    sectionSub('prefat-prefatture', col('prefatture'), s => { prefatture = s.docs.map(d => d.data()); render(); });
    sectionSub('prefat-impostazioni', col('impostazioni'), s => { azienda = s.docs.map(d => d.data()).find(x => x.id === 'azienda') || {}; render(); });
    stopLazySections(['prefat-prefatture','prefat-impostazioni']);
  } else if (v === 'utenti' && role === 'titolare') {
    sectionSub('utenti-lista', col('utenti'), s => { utenti = s.docs.map(d => Object.assign({uid: d.id}, d.data())); pendingUsersCount = utenti.filter(u => !u.ruolo).length; render(); });
    stopLazySections(['utenti-lista']);
  } else stopLazySections([]);
}

function stopSubs(){
  subsTok++; cliCacheMeta = null; bftKill();
  stopLazySections([], true);
  fotoStop(); srvSnap = {}; notifToggle(false);
  unsubs.forEach(u => { try { u(); } catch(e){} });
  unsubs = []; usingDb = false;
  archiveJobs = new Map(); archiveRanges = new Set(); archiveLoading = false; archiveLoadedCount = 0;
  materiali = []; matLoaded = artLoaded = lstLoaded = catLoaded = false; matBusy = {}; matW = {}; matD = {}; wMat = {}; catDocs = []; catArr = [];
  if (matUnsubW) { try { matUnsubW(); } catch(e){} } if (matUnsubD) { try { matUnsubD(); } catch(e){} } matUnsubW = matUnsubD = null; matKeyW = matKeyD = '';
  articoli = []; codeMap = {}; car = null; carLoaded = false; carQ = []; carPrev = null; fly = null; sca = null; scaLoaded = false; scaPrev = null; scaConf = null; scaFly = null; eanMap = {}; eanPrev = null; lstOpen = false; lstDel = null; { const o = document.getElementById('lstOv'); if (o) o.remove(); } listinoDocs = []; listMap = {}; listArr = []; impPrev = null; artId = null; if (artMovUnsub) { try { artMovUnsub(); } catch(e){} artMovUnsub = null; artMovKey = ''; }
  workers = []; jobs = []; rips = []; cens = []; muls = []; rawJobs = []; fattMap = {}; tipi = []; clienti = []; clientiCompleti = null; anaPageClientes = []; anaPageCursor = null; anaPageLoading = false; anaPageHasMore = true; prefatture = []; azienda = {}; utenti = []; pendingUsersCount = 0; clientiLoaded = false; clientiLoading = false;
}
function fbSnapErr(err){
  logErr('Archivio: ' + ((err && (err.code || err.message)) || err), 'lettura');
  if (err && err.code === 'permission-denied') toast('Permesso negato dall’archivio: controlla il ruolo assegnato.');
  setSync('local');
}
/* Telefono del lavoratore: prima leggeva TUTTI i propri interventi di sempre a ogni apertura.
   Ora: ultimi LAV_GIORNI giorni e futuri + quelli ancora aperti + riparazioni/muletti affidati a lui.
   Le prime due richiedono gli indici composti (workerId+data, workerId+stato) nella console Firebase:
   finché mancano si torna alla lettura completa, così l'app funziona comunque. */
const LAV_GIORNI = 14;
function workerSubs(tok, sub, sync){
  const col = fb.collection(fb.db, 'interventi'), wid = myWorkerId, sets = [new Map(), new Map(), new Map(), new Map()];
  const da = new Date(); da.setDate(da.getDate() - LAV_GIORNI); const daIso = da.toISOString().slice(0, 10);
  let caduto = false; const off = [];
  const merge = s => {
    const m = new Map(); sets.forEach(x => x.forEach((v, k) => m.set(k, v)));
    rawJobs = Array.from(m.values());
    srvSnap = {}; rawJobs.forEach(x => { const o = {workerId: x.workerId || ''}; W_KEYS.forEach(k => { o[k] = x[k]; }); srvSnap[x.id] = o; });
    setTimeout(notifyCheck, 0); rebuildJobs(); pickInitialDate(); sync(s); render();
  };
  const tutto = e => {   // indice mancante (o altro errore): lettura completa come prima
    if (caduto || tok !== subsTok) return; caduto = true;
    logErr('Interventi del lavoratore: indice mancante, uso la lettura completa (' + ((e && (e.code || e.message)) || e) + ')', 'letture');
    off.forEach(u => { try { u(); } catch(x){} });
    sub(fb.query(col, fb.where('workerId', '==', wid)), s => { rawJobs = s.docs.map(d => d.data()); takeSnap(s); setTimeout(notifyCheck, 0); rebuildJobs(); pickInitialDate(); sync(s); render(); });
  };
  const qs = [fb.query(col, fb.where('workerId', '==', wid), fb.where('data', '>=', daIso)),
    fb.query(col, fb.where('workerId', '==', wid), fb.where('stato', 'in', ['da_fare', 'in_corso'])),
    fb.query(col, fb.where('workerId', '==', wid), fb.where('rip', '==', true)),
    fb.query(col, fb.where('workerId', '==', wid), fb.where('mul', '==', true))];
  qs.forEach((q, i) => { const u = fb.onSnapshot(q, s => { if (caduto || tok !== subsTok) return; sets[i] = new Map(s.docs.map(d => [d.id, d.data()])); merge(s); }, tutto); off.push(u); unsubs.push(u); });
}
/* giorni di interventi tenuti aggiornati in ufficio: ogni riapertura dell'app li rilegge tutti (era 180: ~1.300 letture) */
const JOB_GIORNI = 60;
function startSubs(){
  stopSubs();
  usingDb = true; const tok = ++subsTok;
  canWrite = role === 'titolare' || role === 'ufficio';
  const col = n => fb.collection(fb.db, n);
  const sync = s => setSync(s.metadata && s.metadata.fromCache && !navigator.onLine ? 'local' : 'online');
  const sub = (ref, fn) => unsubs.push(fb.onSnapshot(ref, fn, fbSnapErr));
  const list = (n, fn) => sub(col(n), s => { fn(s); render(); });
  if (canWrite) {
    list('lavoratori', s => { workers = s.docs.map(d => d.data()); sync(s); });
    // Ufficio: interventi degli ultimi JOB_GIORNI giorni + interventi ancora aperti (i più vecchi: Finder → «Cerca anche nello storico»).
    // Le due query vengono unite per ID; lo storico non viene cancellato dal database.
    const cutoff = new Date(); cutoff.setDate(cutoff.getDate() - JOB_GIORNI);
    const cutoffIso = cutoff.toISOString().slice(0, 10);
    const jobSets = {recent: new Map(), open: new Map(), muletti: new Map(), riparazioni: new Map()};
    const mergeOfficeJobs = snap => {
      snap.docs.forEach(d => { const x = d.data(); docSig[x.id] = (x.workerId || '') + '|' + x.data; });
      const merged = new Map(archiveJobs);
      jobSets.recent.forEach((v, k) => merged.set(k, v));
      jobSets.open.forEach((v, k) => merged.set(k, v));
      jobSets.muletti.forEach((v, k) => merged.set(k, v));
      jobSets.riparazioni.forEach((v, k) => merged.set(k, v));
      rawJobs = Array.from(merged.values());
      // Ricostruisci lo snapshot notifiche sull'unione, non su una singola query.
      srvSnap = {}; rawJobs.forEach(x => { const o = {workerId: x.workerId || ''}; W_KEYS.forEach(k => { o[k] = x[k]; }); srvSnap[x.id] = o; });
      rebuildJobs(); pickInitialDate(); sync(snap); setTimeout(notifyCheck, 0); render(); setTimeout(fetchMissingBillable, 0); setTimeout(matSyncWorker, 0);
    };
    jobsLoad(tok, cutoffIso, jobSets, mergeOfficeJobs);
    // Interventi fuori dai JOB_GIORNI giorni ma ancora da pre-fatturare: letti uno per uno, solo quelli.
    const billFetched = new Set();
    fetchMissingBillable = () => {
      const have = new Set(rawJobs.map(x => x.id));
      const ids = Object.keys(fattMap).filter(id => fattMap[id] && fattMap[id].prefat === true && !fattMap[id].preFatturaId && !have.has(id) && !billFetched.has(id));
      if (!ids.length) return;
      ids.forEach(id => billFetched.add(id));
      Promise.all(ids.map(id => fb.getDoc(fb.doc(fb.db, 'interventi', id)).then(d => d.exists() ? d.data() : null).catch(() => null))).then(list => {
        let n = 0; list.forEach(x => { if (x && x.id) { archiveJobs.set(x.id, x); n++; } });
        if (n) mergeOfficeJobs({docs: [], metadata: {}});
      });
    };
    fattLoad(tok);
    // Materiale usato ancora aperto: pochi documenti, serve a scheda intervento, PDF e pre-fatture.
    sectionSub('mag-materiali', fb.query(col('materiali'), fb.where('aperto', '==', true)), s => { materiali = s.docs.map(d => d.data()); matLoaded = true; if (materiali.some(m => m.pend)) ensureMagData(); setTimeout(matConsolida, 0); setTimeout(matSyncWorker, 0); render(); });
    // Condomini: pochi documenti, servono all'avviso manutenzioni della Panoramica.
    // Condomini per l'avviso manutenzioni: vengono dall'anagrafica in copia locale. Prima si rileggevano tutti i condomini
    // a ogni apertura (~1.300 letture); ora l'anagrafica si scarica intera al massimo una volta a settimana, poi solo i cambiati.
    ensureClientiLoaded();
    list('tipi', s => { tipi = s.docs.map(d => d.data()); });
    // Dati azienda: un solo documento caricato all'avvio.
    fb.getDoc(fb.doc(fb.db, 'impostazioni', 'azienda')).then(s => { azienda = s.exists() ? s.data() : {}; render(); }).catch(fbSnapErr);
    if (role === 'titolare') fb.getCountFromServer(fb.query(col('utenti'), fb.where('ruolo', '==', ''))).then(s => { pendingUsersCount = s.data().count || 0; render(); }).catch(() => { pendingUsersCount = 0; });
    // Clienti: caricamento su richiesta, non listener globale permanente.
    // Dati pesanti/di sezione caricati solo all'apertura della sezione.
    // Articoli, materiali aperti e listino: Magazzino. Prefatture e azienda: Pre-fatturazione. Utenti: Titolare.
  } else {
    workerSubs(tok, sub, sync);
    sub(fb.doc(fb.db, 'lavoratori', myWorkerId), s => { workers = s.exists() ? [s.data()] : []; render(); });
    avvisiW = []; unsubs.push(fb.onSnapshot(fb.doc(fb.db, 'avvisi', myWorkerId), s => { avvisiW = s.exists() ? (s.data().lista || []) : []; setTimeout(notifyCheck, 0); updateBell(); },
      e => logErr('Avvisi del lavoratore: ' + ((e && (e.code || e.message)) || e), 'letture')));
  }
  nlRemote = null; nlOff = false;
  unsubs.push(fb.onSnapshot(fb.doc(fb.db, 'notifLette', me.uid), s => { nlRemote = s.exists() ? s.data() : null; updateBell(); }, () => { nlOff = true; updateBell(); }));
}
function onAuth(user){
  if (ownUnsub) { ownUnsub(); ownUnsub = null; }
  stopSubs(); role = ''; myWorkerId = '';
  if (!user) { me = null; authState = 'out'; loginMode = 'login'; view = 'panoramica'; mounted = null; detailId = null; assSub = 'giornata'; setSync('pending'); render(); return; }
  me = user; authState = 'loading'; render();
  const ref = fb.doc(fb.db, 'utenti', user.uid);
  ownUnsub = fb.onSnapshot(ref, snap => {
    if (!snap.exists()) {
      fb.setDoc(ref, {email: user.email || '', ruolo: '', creato: todayISO()}).catch(() => { authState = 'error'; fbErr = 'Non riesco a registrare l’account.'; render(); });
      return;
    }
    const d = snap.data(), r = d.ruolo || '', w = d.workerId || '';
    if (r === 'titolare' || r === 'ufficio' || (r === 'lavoratore' && w)) {
      if (authState !== 'ready' || role !== r || myWorkerId !== w) { role = r; myWorkerId = w; authState = 'ready'; startSubs(); activateLazySection(view); render(); apriGiornoDaLink(); setTimeout(() => pushSync(), 4000); }
    } else {
      stopSubs(); role = ''; authState = r === 'disattivato' ? 'disabled' : (r === 'lavoratore' ? 'nolink' : 'pending'); render();
    }
  }, err => { authState = 'error'; fbErr = 'Non riesco a leggere il tuo profilo (' + ((err && err.code) || 'errore') + ').'; render(); });
}
async function bootFirebase(){
  setSync('pending');
  try {
    const [a, au, fs] = await Promise.all([import(FB_BASE + 'firebase-app.js'), import(FB_BASE + 'firebase-auth.js'), import(FB_BASE + 'firebase-firestore.js')]);
    fb = Object.assign({}, a, au, fs);
    letWrap();
    const app = fb.app = fb.initializeApp(FIREBASE_CONFIG);
    fb.auth = fb.getAuth(app);
    try { fb.db = fb.initializeFirestore(app, {localCache: fb.persistentLocalCache({tabManager: fb.persistentMultipleTabManager()})}); }
    catch(e) { fb.db = fb.getFirestore(app); }
    fb.onAuthStateChanged(fb.auth, onAuth);
  } catch(e) {
    authState = 'error'; fbErr = 'Non riesco a collegarmi all’archivio online. Controlla la connessione e riprova.'; render();
  }
}
window.addEventListener('online', () => { if (usingDb) setSync('online'); });
window.addEventListener('offline', () => { if (usingDb) setSync('local'); });

/* ---- schermate di accesso ---- */
function authMsg(e){
  const c = (e && e.code) || '';
  if (/invalid-credential|wrong-password|user-not-found|invalid-login/.test(c)) return 'Email o password non corrette.';
  if (/email-already-in-use/.test(c)) return 'Esiste già un account con questa email: prova ad accedere.';
  if (/weak-password/.test(c)) return 'La password deve avere almeno 6 caratteri.';
  if (/invalid-email/.test(c)) return 'L’indirizzo email non sembra valido.';
  if (/too-many-requests/.test(c)) return 'Troppi tentativi: riprova tra qualche minuto.';
  if (/network/.test(c)) return 'Nessuna connessione: riprova.';
  if (/operation-not-allowed/.test(c)) return 'L’accesso con email e password non è attivo nel progetto.';
  if (/unauthorized-domain/.test(c)) return 'Questo indirizzo non è tra i domini autorizzati del progetto.';
  return 'Operazione non riuscita (' + (c || 'errore') + ').';
}
function gateCard(inner){ return `<div class="gate"><section class="panel gate-card"><div class="gate-brand"><img class="gate-logo" alt="Effebi" src="${LOGO_BIG}"><div><h2><span class="b1">EFFEBI</span> Gestionale</h2><p class="muted" style="margin:0">Interventi, magazzino e pre-fatture</p></div></div>${inner}</section></div>`; }
function loginHtml(){
  const m = loginMode;
  const title = m === 'signup' ? 'Crea il tuo account' : m === 'reset' ? 'Recupera la password' : 'Accedi per continuare';
  return gateCard(`<p class="muted" style="margin-bottom:14px">${title}</p>
    <form id="loginForm" data-mode="${m}">
      <label class="field"><span>Email</span><input type="email" name="email" required autocomplete="email" inputmode="email"></label>
      ${m === 'reset' ? '' : `<label class="field"><span>Password</span><input type="password" name="password" required minlength="6" autocomplete="${m === 'signup' ? 'new-password' : 'current-password'}"></label>`}
      <p class="wz-warn" id="loginErr" role="alert" style="margin:0 0 10px"></p><p class="muted" id="loginInfo" style="margin:0 0 10px"></p>
      <button class="btn primary" type="submit" style="width:100%">${m === 'signup' ? 'Crea account' : m === 'reset' ? 'Invia il link per la nuova password' : 'Accedi'}</button>
    </form>
    <div class="gate-links">
      ${m !== 'login' ? '<button class="linkbtn" data-act="login-mode" data-mode="login">Accedi</button>' : ''}
      ${m !== 'signup' ? '<button class="linkbtn" data-act="login-mode" data-mode="signup">Non hai un account? Registrati</button>' : ''}
      ${m === 'login' ? '<button class="linkbtn" data-act="login-mode" data-mode="reset">Password dimenticata?</button>' : ''}
    </div>`);
}
function gateHtml(){
  const out = '<div style="margin-top:14px"><button class="btn" data-act="logout">Esci</button></div>';
  if (authState === 'loading') return gateCard('<p class="muted">Collegamento in corso…</p>');
  if (authState === 'error') return gateCard(`<p class="wz-warn" role="alert">${esc(fbErr)}</p><div style="margin-top:14px"><button class="btn primary" data-act="fb-retry">Riprova</button></div>`);
  if (authState === 'out') return loginHtml();
  if (authState === 'pending') return gateCard(`<h3 style="font-size:18px;margin-bottom:6px">Account creato</h3><p class="muted">Per entrare, il titolare deve abilitare il tuo accesso e assegnarti un ruolo. Avvisalo: appena lo fa, questa pagina si aggiorna da sola.</p><p class="muted" style="margin-top:8px">Accesso con: <b>${esc(me && me.email || '')}</b></p>${out}`);
  if (authState === 'nolink') return gateCard(`<h3 style="font-size:18px;margin-bottom:6px">Quasi pronto</h3><p class="muted">Il tuo ruolo è lavoratore, ma il titolare deve ancora collegarti al tuo nome nell’elenco dei lavoratori.</p>${out}`);
  if (authState === 'disabled') return gateCard(`<h3 style="font-size:18px;margin-bottom:6px">Accesso disattivato</h3><p class="muted">Il titolare ha disattivato questo accesso.</p>${out}`);
  return '';
}
function gateRender(){
  const lo = $('#logoutBtn'); if (lo) lo.hidden = !me;
  updateBell();
  if (authState === 'ready') {
    if (role === 'lavoratore') { renderWorkerApp(); return true; }
    return false;
  }
  $('#menu').innerHTML = ''; $('#overlay').hidden = true;
  $('#app').innerHTML = gateHtml();
  return true;
}
async function doAuth(f){
  const mode = f.dataset.mode, fd = new FormData(f), email = String(fd.get('email') || '').trim(), pw = String(fd.get('password') || '');
  const err = $('#loginErr'), info = $('#loginInfo'), btn = f.querySelector('button[type=submit]');
  if (err) err.textContent = ''; if (info) info.textContent = ''; if (btn) btn.disabled = true;
  try {
    if (mode === 'signup') await fb.createUserWithEmailAndPassword(fb.auth, email, pw);
    else if (mode === 'reset') { await fb.sendPasswordResetEmail(fb.auth, email); if (info) info.textContent = 'Se l’email è registrata, riceverai un messaggio per scegliere una nuova password.'; }
    else await fb.signInWithEmailAndPassword(fb.auth, email, pw);
  } catch(e) { if (err) err.textContent = authMsg(e); }
  finally { if (btn) btn.disabled = false; }
}

/* ---- foto dei lavori (compresse, salvate nell'archivio) ---- */
const sortFoto = a => a.sort((x, y) => String(x.creato) < String(y.creato) ? -1 : 1);
function fotoOf(jobId){ return (role === 'lavoratore' ? fotoW : fotoD)[jobId] || []; }
function fotoStop(){
  if (fotoUnsubW) { try { fotoUnsubW(); } catch(e){} } if (fotoUnsubD) { try { fotoUnsubD(); } catch(e){} }
  fotoUnsubW = fotoUnsubD = null; fotoKeyW = fotoKeyD = ''; fotoW = {}; fotoD = {};
}
function fotoSubWorker(){
  if (!usingDb || role !== 'lavoratore' || !myWorkerId) return;
  const key = myWorkerId + '|' + date; if (key === fotoKeyW) return;
  if (fotoUnsubW) { try { fotoUnsubW(); } catch(e){} }
  fotoKeyW = key; fotoW = {};
  fotoUnsubW = fb.onSnapshot(fb.query(fb.collection(fb.db, 'foto'), fb.where('workerId', '==', myWorkerId), fb.where('giorno', '==', date)), snap => {
    const m = {}; snap.docs.forEach(d => { const f = d.data(); (m[f.jobId] = m[f.jobId] || []).push(f); });
    Object.keys(m).forEach(k => sortFoto(m[k])); fotoW = m; render();
  }, fbSnapErr);
}
function fotoSubDetail(id){
  id = (id && usingDb && canWrite) ? id : '';
  if (id === fotoKeyD) return;
  if (fotoUnsubD) { try { fotoUnsubD(); } catch(e){} fotoUnsubD = null; }
  fotoKeyD = id; fotoD = {};
  if (!id) return;
  fotoUnsubD = fb.onSnapshot(fb.query(fb.collection(fb.db, 'foto'), fb.where('jobId', '==', id)), snap => {
    fotoD = {[id]: sortFoto(snap.docs.map(d => d.data()))}; renderDetail();
  }, fbSnapErr);
}
function fotoStrip(j, opt){
  const l = fotoOf(j.id).filter(f => !f.doc);
  if (!l.length && !opt.add) return '';
  const thumbs = l.map(f => `<div class="ph"><button class="ph-img" data-act="foto-open" aria-label="Apri la foto"><img src="${f.data}" alt="Foto del lavoro"></button>${opt.del ? `<button class="ph-x" data-act="foto-del" data-fid="${esc(f.id)}" aria-label="Elimina la foto">${ic('x', 14)}</button>` : ''}</div>`).join('');
  const add = opt.add && l.length < MAX_FOTO ? `<label class="btn ph-add">${ic('plus', 16)}Aggiungi foto<input type="file" accept="image/*" multiple hidden data-fotoin="${esc(j.id)}"></label>` : '';
  return `<div class="fotobox"><span class="fl">Foto del lavoro${l.length ? ' (' + l.length + ')' : ''}</span>${thumbs ? `<div class="phs">${thumbs}</div>` : ''}${add}</div>`;
}
async function compressImage(file){
  let bmp;
  try { bmp = await createImageBitmap(file, {imageOrientation: 'from-image'}); }
  catch(e) { bmp = await new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = URL.createObjectURL(file); }); }
  const w0 = bmp.width || bmp.naturalWidth, h0 = bmp.height || bmp.naturalHeight;
  let max = 1280, q = 0.72, out = null;
  for (let k = 0; k < 5; k++) {
    const sc = Math.min(1, max / Math.max(w0, h0)), w = Math.max(1, Math.round(w0 * sc)), h = Math.max(1, Math.round(h0 * sc));
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.drawImage(bmp, 0, 0, w, h);
    const url = c.toDataURL('image/jpeg', q);
    out = {data: url, w, h};
    if (url.length < 650000) break;
    max = Math.round(max * 0.8); q = Math.max(0.5, q - 0.06);
  }
  if (bmp.close) { try { bmp.close(); } catch(e){} }
  return out;
}
async function addFoto(jobId, files){
  const j = jobs.find(x => x.id === jobId);
  if (!j || !usingDb || !files.length) return;
  const room = Math.max(0, MAX_FOTO - fotoOf(jobId).filter(f => !f.doc).length);
  const list = files.filter(f => !f.type || /^image\//.test(f.type)).slice(0, room);
  if (!list.length) { toast('Hai raggiunto il massimo di ' + MAX_FOTO + ' foto per questo intervento.'); return; }
  toast(list.length === 1 ? 'Carico la foto…' : 'Carico ' + list.length + ' foto…');
  let ok = 0, denied = false;
  for (const f of list) {
    try {
      const img = await compressImage(f);
      const id = 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      fb.setDoc(fb.doc(fb.db, 'foto', id), {id, jobId, workerId: j.workerId || '', giorno: j.data, creato: new Date().toISOString(), w: img.w, h: img.h, data: img.data})
        .catch(e => { if (e && e.code === 'permission-denied') toast('Non posso salvare la foto: permesso negato.'); else toast('Una foto non è stata salvata. Riprova.'); });
      ok++;
    } catch(e) { /* file non leggibile */ }
  }
  if (!denied) toast(ok === list.length ? (ok === 1 ? 'Foto salvata.' : ok + ' foto salvate.') : 'Alcune foto non si sono potute leggere. Riprova.');
}
function delFoto(fid){ fb.deleteDoc(fb.doc(fb.db, 'foto', fid)).catch(() => toast('Non sono riuscito a eliminare la foto.')); }
/* ---- documenti allegati ai lavori (preventivi, PDF...): salvati come le foto, max ~700 KB l'uno ---- */
const MAX_DOC = 700000, MAX_DOCS = 10;
const DOC_EXT = {pdf: 'application/pdf', doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', odt: 'application/vnd.oasis.opendocument.text', txt: 'text/plain'};
const docsOf = jobId => fotoOf(jobId).filter(f => f.doc);
const docSize = n => { n = Number(n) || 0; return n >= 1048576 ? (n / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; };
function docStrip(j, opt){
  const l = docsOf(j.id);
  if (!l.length && !opt.add) return '';
  const rows = l.map(f => `<div class="matrow"><span class="mat-main"><strong>${esc(f.nome || 'Documento')}</strong><small>${esc(docSize(f.size))}</small></span>
    <span style="display:flex;gap:6px;align-items:center"><button class="btn small" data-act="doc-open" data-fid="${esc(f.id)}" data-job="${esc(j.id)}">Apri</button>${opt.del ? `<button class="icon-btn small" data-act="doc-del" data-fid="${esc(f.id)}" aria-label="Elimina il documento">${ic('x', 16)}</button>` : ''}</span></div>`).join('');
  const add = opt.add && l.length < MAX_DOCS ? `<label class="btn small ph-add">${ic('plus', 14)}Allega documento<input type="file" accept="application/pdf,image/*,.pdf,.doc,.docx,.xls,.xlsx,.odt,.txt" multiple hidden data-docin="${esc(j.id)}"></label>` : '';
  return `<div class="fotobox"><span class="fl">Documenti${l.length ? ' (' + l.length + ')' : ''}</span>${rows}${add}</div>`;
}
const readDataUrl = f => new Promise((ok, ko) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = ko; r.readAsDataURL(f); });
async function addDocs(jobId, files){
  const j = jobs.find(x => x.id === jobId);
  if (!j || !usingDb || !canWrite || !files.length) return;
  const room = Math.max(0, MAX_DOCS - docsOf(jobId).length);
  if (!room) { toast('Hai raggiunto il massimo di ' + MAX_DOCS + ' documenti per questo intervento.'); return; }
  let ok = 0;
  for (const f of files.slice(0, room)) {
    try {
      const ext = (String(f.name).split('.').pop() || '').toLowerCase();
      let nome = String(f.name || 'Documento'), mime = '', data = '', size = f.size;
      if (/^image\//.test(f.type || '')) {
        const img = await compressImage(f); data = img.data; mime = 'image/jpeg'; nome = nome.replace(/\.[^.]+$/, '') + '.jpg'; size = Math.round(data.length * 0.75);
      } else if (DOC_EXT[ext]) {
        if (f.size > MAX_DOC) { toast('«' + nome + '» pesa troppo: massimo 700 KB. Riducilo o dividilo in più file.'); continue; }
        mime = DOC_EXT[ext]; data = (await readDataUrl(f)).replace(/^data:[^;,]*/, 'data:' + mime);
      } else { toast('«' + nome + '»: formato non ammesso (PDF, immagini, Word, Excel, testo).'); continue; }
      if (data.length > 1000000) { toast('«' + nome + '» pesa troppo: massimo 700 KB.'); continue; }
      const id = 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      fb.setDoc(fb.doc(fb.db, 'foto', id), {id, jobId, workerId: j.workerId || '', giorno: j.data, creato: new Date().toISOString(), doc: true, nome: nome.slice(0, 120), mime, size, data})
        .catch(e => toast(e && e.code === 'permission-denied' ? 'Non posso salvare il documento: permesso negato.' : 'Un documento non è stato salvato. Riprova.'));
      ok++;
    } catch(e) { toast('Non sono riuscito a leggere «' + f.name + '».'); }
  }
  if (ok) toast(ok === 1 ? 'Documento allegato.' : ok + ' documenti allegati.');
}
function openDoc(jobId, fid){
  const f = docsOf(jobId).find(x => x.id === fid); if (!f || !f.data) return;
  try {
    const i = f.data.indexOf(','), mime = (/^data:([^;,]+)/.exec(f.data) || [])[1] || f.mime || 'application/octet-stream', bin = atob(f.data.slice(i + 1)), u8 = new Uint8Array(bin.length);
    for (let k = 0; k < bin.length; k++) u8[k] = bin.charCodeAt(k);
    const url = URL.createObjectURL(new Blob([u8], {type: mime}));
    if (mime === 'application/pdf' || /^image\//.test(mime) || mime === 'text/plain') { const w = window.open(url, '_blank'); if (!w) location.href = url; }
    else { const a = document.createElement('a'); a.href = url; a.download = f.nome || 'documento'; document.body.appendChild(a); a.click(); a.remove(); }
    setTimeout(() => URL.revokeObjectURL(url), 120000);
  } catch(e) { toast('Non riesco ad aprire il documento.'); }
}
/* se l'intervento cambia giorno o lavoratore, i suoi documenti lo seguono (il lavoratore li vede nel giorno giusto) */
let docSig = {};
function docsFollow(j){
  if (!usingDb || !canWrite || !fb || !j || !j.id) return;
  const s = (j.workerId || '') + '|' + j.data; if (docSig[j.id] === undefined || docSig[j.id] === s) return; docSig[j.id] = s;
  fb.getDocs(fb.query(fb.collection(fb.db, 'foto'), fb.where('jobId', '==', j.id))).then(sn => sn.docs.forEach(d => { const x = d.data();
    if (x.doc && ((x.workerId || '') !== (j.workerId || '') || x.giorno !== j.data)) docMove(x, {workerId: j.workerId || '', giorno: j.data}); })).catch(e => logErr('Documenti allegati: lettura non riuscita (' + ((e && (e.code || e.message)) || e) + ')', 'documenti'));
}
/* le regole dell'archivio possono vietare di modificare una foto/documento: in quel caso si crea la copia aggiornata e poi si toglie la vecchia */
async function docMove(x, patch){
  try { await fb.updateDoc(fb.doc(fb.db, 'foto', x.id), patch); return; }
  catch(e){ if (!e || e.code !== 'permission-denied') { logErr('Documento allegato non aggiornato: ' + ((e && (e.code || e.message)) || e), 'documenti'); return; } }
  const nid = newId('f');
  try { await fb.setDoc(fb.doc(fb.db, 'foto', nid), Object.assign({}, x, patch, {id: nid})); }
  catch(e){ logErr('Documento allegato non spostato (copia non riuscita): ' + ((e && (e.code || e.message)) || e), 'documenti'); return; }
  try { await fb.deleteDoc(fb.doc(fb.db, 'foto', x.id)); }
  catch(e){ logErr('Documento allegato: copia fatta, vecchia versione non tolta (' + ((e && (e.code || e.message)) || e) + ')', 'documenti'); }
}
function showLightbox(src){
  let lb = document.getElementById('lightbox');
  if (!lb) { lb = document.createElement('div'); lb.id = 'lightbox'; lb.className = 'lightbox'; lb.addEventListener('click', () => { lb.hidden = true; lb.innerHTML = ''; }); document.body.appendChild(lb); }
  lb.innerHTML = '<img alt="Foto del lavoro"><button class="icon-btn" aria-label="Chiudi">' + ic('x', 22) + '</button>' + (canWrite ? '<button type="button" class="lb-print">' + ic('filetext', 18) + 'Stampa foto</button>' : '');
  lb.firstChild.src = src; lb.hidden = false;
  const pb = lb.querySelector('.lb-print'); if (pb) pb.addEventListener('click', e => { e.stopPropagation(); printPhoto(src); });
}

/* ---- finestra "Chiudi intervento" (Fatto): nota, firma del cliente facoltativa, promemoria foto ---- */
let closeId = null, sigInk = false, firmaCache = {}, closeMode = '';
const ORE_CHIPS = [0.5, 1, 1.5, 2, 2.5, 3, 4], PERS_CHIPS = [1, 2, 3, 4];
const DC_QUICK = ['Manca il materiale', 'Ordinare il ricambio', 'Serve un’altra persona', 'Lavoro lungo: continuo un altro giorno', 'Serve preventivo per il cliente'];
const NOTE_QUICK = ['Impianto funzionante', 'Da ricontrollare', 'Serve preventivo', 'Materiale da ordinare', 'Cliente avvisato'];
const NF_QUICK = ['Cliente assente', 'Manca il materiale', 'Accesso impossibile', 'Rimandato dal cliente', 'Serve un secondo intervento'];
const persKey = () => 'gestionale-pers-' + (me ? me.uid : '');
function oreSuggest(j){
  if (!j.inizioIl) return null;
  const h = (Date.now() - Date.parse(j.inizioIl)) / 3600000;
  if (!(h > 0.1 && h < 10)) return null;
  return Math.min(8, Math.max(0.5, Math.round(h * 2) / 2));
}
function qPick(kind, v){
  const inp = $(kind === 'ore' ? '#closeOre' : '#closePers'); if (!inp) return;
  inp.value = v ? String(v) : '';
  document.querySelectorAll('.qc[data-q="' + kind + '"]').forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.v) === Number(v))));
  const s = document.querySelector('.qsel[data-q="' + kind + '"]');
  if (s) { const inChips = !!document.querySelector('.qc[data-q="' + kind + '"][data-v="' + v + '"]'); s.value = inChips ? '' : String(v || ''); s.classList.toggle('on', !!v && !inChips); }
  if (kind === 'ore') { const hi = $('#oreHint'); if (hi && hi.dataset.auto) { hi.textContent = 'Scelto da te.'; delete hi.dataset.auto; } }
}
function firmaGet(jobId){
  if (firmaCache[jobId] !== undefined) return Promise.resolve(firmaCache[jobId]);
  if (!usingDb || !fb || !canWrite) return Promise.resolve(null);
  return fb.getDoc(fb.doc(fb.db, 'firme', jobId)).then(d => { firmaCache[jobId] = d.exists() ? d.data() : null; return firmaCache[jobId]; }).catch(() => null);
}
function openClose(id, mode){
  const j = jobs.find(x => x.id === id); if (!j) return;
  if (role === 'lavoratore') { cpOpen(id, mode); return; }   // lavoratore: procedura a passi (js/chiusura.js)
  const dc = mode === 'dc';
  if (isClosed(stOf(j)) && role !== 'titolare') { toast('Intervento già chiuso: solo il titolare può modificarlo.'); return; }
  closeId = id; sigInk = false; closeMode = dc ? 'dc' : '';
  let o = $('#closeOverlay'); if (!o) { o = document.createElement('div'); o.id = 'closeOverlay'; o.className = 'overlay'; document.body.appendChild(o); }
  const worker = role === 'lavoratore', noteLocked = worker && !!j.noteLavoratore, nf = usingDb && !fotoOf(id).filter(f => !f.doc).length && worker;
  const hh = hoursOf(j) || {}, sug = hh.ore ? null : (worker ? oreSuggest(j) : null), ore0 = hh.ore || sug || '';
  let pers0 = hh.pers || ''; if (!pers0 && worker) { const p = Number(lsGet(persKey())); if (PERS_OPTS.includes(p)) pers0 = p; }
  const chips = (kind, list, cur, fmt) => list.map(v => `<button type="button" class="qc" data-act="q-pick" data-q="${kind}" data-v="${v}" aria-pressed="${Number(cur) === v}">${fmt(v)}</button>`).join('');
  const more = (kind, all, chipList, cur, fmt) => { const off = cur && !chipList.includes(Number(cur)); return `<select class="qsel${off ? ' on' : ''}" data-q="${kind}" aria-label="Altro"><option value="">Altro…</option>${all.filter(v => !chipList.includes(v)).map(v => `<option value="${v}"${off && Number(cur) === v ? ' selected' : ''}>${fmt(v)}</option>`).join('')}</select>`; };
  const fOre = v => v < 1 ? '30 min' : Number.isInteger(v) ? v + ' h' : Math.floor(v) + 'h 30', fPers = v => String(v);
  const req = worker ? '<small>obbligatorio</small>' : '';
  o.innerHTML = `<div class="sheet closesheet" role="dialog" aria-modal="true" aria-label="Chiudi intervento">
    <div class="sheet-head"><div><p class="eyebrow">${dc ? 'Da completare: bisogna tornare' : 'Chiudi intervento'}</p><h2>${esc(j.cliente)}</h2><p class="muted" style="margin:2px 0 0">${esc(j.tipo || 'Intervento')}</p></div>
      <button class="icon-btn" data-act="close-x" aria-label="Annulla">${ic('x', 20)}</button></div>
    <div class="cstep"><span class="cl"><i>1</i>Quanto è durato? ${req}</span>
      <div class="qchips">${chips('ore', ORE_CHIPS, ore0, fOre)}${more('ore', ORE_OPTS, ORE_CHIPS, ore0, fmtOre)}</div>
      ${sug ? `<p class="chint" id="oreHint" data-auto="1">Proposto in base a quando hai premuto «In corso». Cambialo se serve.</p>` : ''}
      <input type="hidden" id="closeOre" value="${esc(String(ore0))}"></div>
    <div class="cstep"><span class="cl"><i>2</i>Quante persone eravate? ${req}</span>
      <div class="qchips">${chips('pers', PERS_CHIPS, pers0, fPers)}${more('pers', PERS_OPTS, PERS_CHIPS, pers0, v => v + ' persone')}</div>
      <input type="hidden" id="closePers" value="${esc(String(pers0))}"></div>
    <div class="cstep"><span class="cl"><i>3</i>${dc ? 'Cosa manca? Perché bisogna tornare?' : 'Nota per l’ufficio'} <small>${dc ? 'obbligatorio' : 'facoltativa'}${worker && !noteLocked ? ', poi non si modifica' : ''}</small></span>
    ${noteLocked ? `<div class="wnote-sent"><span class="fl">Già inviata</span><p>${esc(j.noteLavoratore)}</p></div>`
      : `<div class="qchips">${(dc ? DC_QUICK : NOTE_QUICK).map(t => `<button type="button" class="qc sm" data-act="q-note" data-t="${esc(t)}">+ ${esc(t)}</button>`).join('')}</div>
      <textarea id="closeNote" maxlength="500" rows="3" placeholder="Scrivi o tocca una frase qui sopra…">${esc(worker ? '' : (j.noteLavoratore || ''))}</textarea>`}</div>
    <div class="cstep sigbox"><div class="split"><span class="cl"><i>4</i>Firma del cliente <small>facoltativa</small></span><button class="btn small ghost" type="button" data-act="sig-clear">Cancella</button></div>
      <canvas id="sigPad" width="600" height="220" aria-label="Riquadro per la firma"></canvas>
      <p class="chint" id="sigHint">Fai firmare il cliente qui sopra con il dito. Se non firma, chiudi lo stesso.</p>
      <div class="fgrid"><label class="field" style="margin:0"><span>Nome di chi firma</span><input id="sigNome" maxlength="80" autocomplete="off"></label>
        <label class="field" style="margin:0"><span>Ruolo (facoltativo)</span><input id="sigRuolo" maxlength="60" placeholder="Es. proprietario, amministratore" autocomplete="off"></label></div></div>
    ${worker ? `<p class="chint">${matLines(j).length ? 'Materiale indicato: ' + esc(plural(matLines(j).length, 'articolo', 'articoli')) + '.' : 'Nessun materiale indicato: se ne hai usato, aggiungilo dalla scheda prima di chiudere.'}</p>` : ''}
    ${nf ? `<div class="notice" id="closeFotoN"><span>Nessuna foto del lavoro.</span><button class="btn small" type="button" data-act="close-foto">${ic('plus', 14)}Aggiungi foto</button></div>` : ''}
    <small class="muted" style="display:block;margin-top:4px">Dopo la conferma l’intervento risulta «${dc ? 'Da completare' : 'Fatto'}»${dc ? ': l’ufficio lo riprogramma per un altro giorno' : ''}${worker ? ' e non potrai più cambiarlo' : ''}.</small>
    <div class="form-actions closeacts"><button class="btn ${dc ? 'warn' : 'primary'}" data-act="close-ok" id="closeOk">${ic(dc ? 'calendar' : 'check', 18)}${dc ? 'Conferma: da completare' : 'Chiudi intervento'}</button>
      <button class="btn ghost" data-act="close-x">Annulla</button></div></div>`;
  o.hidden = false;
  sigSetup($('#sigPad'));
}
function sigSetup(c){
  if (!c) return;
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
  x.strokeStyle = '#111'; x.lineWidth = 3.2; x.lineCap = 'round'; x.lineJoin = 'round';
  let draw = false, last = null;
  const pos = e => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) * c.width / r.width, (e.clientY - r.top) * c.height / r.height]; };
  c.addEventListener('pointerdown', e => { draw = true; last = pos(e); try { c.setPointerCapture(e.pointerId); } catch(_){} x.beginPath(); x.arc(last[0], last[1], 1.4, 0, 6.3); x.fillStyle = '#111'; x.fill(); sigInk = true; e.preventDefault(); });
  c.addEventListener('pointermove', e => { if (!draw) return; const p2 = pos(e); x.beginPath(); x.moveTo(last[0], last[1]); x.lineTo(p2[0], p2[1]); x.stroke(); last = p2; sigInk = true; e.preventDefault(); });
  const end = () => { draw = false; last = null; const h = $('#sigHint'); if (h && sigInk) h.textContent = 'Firma acquisita. Scrivi sotto il nome di chi ha firmato.'; };
  c.addEventListener('pointerup', end); c.addEventListener('pointercancel', end); c.addEventListener('pointerleave', end);
}
function closeHide(){ const o = $('#closeOverlay'); if (o) { o.hidden = true; o.innerHTML = ''; } closeId = null; sigInk = false; closeMode = ''; }
async function confirmClose(withSig){
  const j = jobs.find(x => x.id === closeId); if (!j) { closeHide(); return; }
  const id = j.id, worker = role === 'lavoratore';
  const ne = $('#closeNote'), note = ne ? ne.value.trim().slice(0, 500) : null;
  const nome = String(($('#sigNome') || {}).value || '').trim().slice(0, 80), ruolo = String(($('#sigRuolo') || {}).value || '').trim().slice(0, 60);
  const c = $('#sigPad');
  if (withSig && !sigInk) { toast('Il riquadro della firma è vuoto: fai firmare il cliente oppure premi «Salta firma».'); return; }
  const ore = Number(($('#closeOre') || {}).value) || 0, pers = Number(($('#closePers') || {}).value) || 0;
  if (worker && (!ore || !pers)) { toast(!ore ? 'Indica quanto è durato il lavoro.' : 'Indica quante persone eravate.'); const s = document.querySelector('.cstep'); if (s) s.scrollIntoView({behavior: 'smooth', block: 'center'}); return; }
  const dc = closeMode === 'dc';
  if (dc && !(note && note.length >= 3) && !(j.noteLavoratore && j.noteLavoratore.length >= 3)) { toast('Scrivi cosa manca o perché bisogna tornare.'); const n = $('#closeNote'); if (n) n.focus(); return; }
  if (worker && pers) lsSet(persKey(), String(pers));
  const wasFatto = stOf(j) === (dc ? 'da_completare' : 'fatto');
  if (ore && pers) j.causale = hoursPack(ore, pers);
  if (note !== null) { if (worker) { if (note && !j.noteLavoratore) j.noteLavoratore = note; } else j.noteLavoratore = note; }
  if (withSig && c && usingDb) {
    const now = new Date().toISOString(), dataUrl = c.toDataURL('image/jpeg', 0.85);
    const fdoc = {id, jobId: id, workerId: j.workerId || '', giorno: j.data, nome, ruolo, quando: now, da: worker ? 'lavoratore' : 'ufficio', w: c.width, h: c.height, data: dataUrl};
    firmaCache[id] = fdoc;
    fb.setDoc(fb.doc(fb.db, 'firme', id), fdoc).catch(e => toast(e && e.code === 'permission-denied' ? 'Firma non salvata: permesso negato.' : 'Firma non salvata. Riprova.'));
    j.firmaIl = now; j.firmaNome = nome; j.firmaRuolo = ruolo;
  }
  closeHide();
  if (worker) wOpenId = null;
  if (wasFatto) { persist('interventi', j); render(); } else { setStato(id, dc ? 'da_completare' : 'fatto'); if (worker) render(); }
  toast(dc ? 'Segnato «Da completare»: l’ufficio lo riprogramma.' : withSig ? 'Intervento chiuso con la firma del cliente.' : 'Intervento chiuso.');
}

/* ---- vista del lavoratore ---- */
let wNF = {};   // interventi con il riquadro "Non fatto" aperto
function wStatoHtml(j, st){
  const id = esc(j.id);
  if (isClosed(st)) {
    return `<div class="esito esito-${st}"><strong>${ic(st === 'fatto' ? 'check' : st === 'da_completare' ? 'calendar' : 'x', 18)}${STATI[st]}</strong>${j.esitoIl ? `<span>${esc(whenTxt(j.esitoIl))}</span>` : ''}
      ${st === 'non_fatto' && j.causale ? `<p>Motivo: ${esc(j.causale)}</p>` : ''}${st === 'da_completare' && j.noteLavoratore ? `<p>Da fare la prossima volta: ${esc(j.noteLavoratore)}</p>` : ''}${(st === 'fatto' || st === 'da_completare') && hoursOf(j) ? `<p>Ore: ${esc(hoursTxt(hoursOf(j)))}</p>` : ''}${j.firmaIl ? `<p>Firmato dal cliente${j.firmaNome ? ': ' + esc(j.firmaNome) : ''}</p>` : ''}<small>Intervento chiuso. Per modifiche contatta l’ufficio.</small></div>`;
  }
  const seg = `<div class="seg wide" role="group" aria-label="Stato">${['da_fare', 'in_corso'].map(k => `<button data-act="w-stato" data-id="${id}" data-st="${k}" aria-pressed="${k === st}">${STATI[k]}</button>`).join('')}</div>`;
  if (wNF[j.id]) return seg + `<div class="nfbox"><label class="field" style="margin:0"><span>Perché non è stato fatto? (obbligatorio)</span>
      <textarea data-causale="1" data-id="${id}" maxlength="300" placeholder="Tocca un motivo o scrivilo…"></textarea></label>
      <div class="qchips">${NF_QUICK.map(t => `<button type="button" class="qc sm" data-act="nf-chip" data-id="${id}" data-t="${esc(t)}">+ ${esc(t)}</button>`).join('')}</div>
      <div class="job-actions"><button class="btn danger" data-act="w-nf-ok" data-id="${id}">Conferma: non fatto</button><button class="btn" data-act="w-nf-cancel" data-id="${id}">Annulla</button></div>
      <small class="muted">Dopo la conferma non potrai più cambiarlo.</small></div>`;
  return seg + `<div class="job-actions w-chiudi"><button class="btn w-fatto" data-act="w-fatto" data-id="${id}">${ic('check', 22)}Fatto</button><button class="btn warn" data-act="w-dc" data-id="${id}">${ic('calendar', 18)}Da completare</button><button class="btn danger" data-act="w-nf-open" data-id="${id}">${ic('x', 18)}Non fatto</button></div>`;
}
/* ---- ore di lavoro e persone: nel rapportino (chiusura "Fatto"). Salvate nel campo "causale", che per i lavori fatti non serve e che i lavoratori possono già scrivere ---- */
const ORE_OPTS = Array.from({length: 16}, (_, i) => (i + 1) / 2), PERS_OPTS = [1, 2, 3, 4, 5, 6, 7, 8];
const fmtOre = h => { const m = Math.round(Number(h) * 60), hh = Math.floor(m / 60), mm = m % 60; return (hh ? hh + ' h' : '') + (hh && mm ? ' ' : '') + (mm ? mm + ' min' : ''); };
const hoursOf = j => { const m = /^ORE=(\d+(?:\.\d)?);PERS=(\d+)$/.exec(String(j && j.causale || '')); return m ? {ore: Number(m[1]), pers: Number(m[2])} : null; };
const hoursPack = (ore, pers) => 'ORE=' + ore + ';PERS=' + pers;
const hoursTxt = h => fmtOre(h.ore) + ' · ' + h.pers + (h.pers === 1 ? ' persona' : ' persone') + (h.pers > 1 ? ' · ' + fmtOre(h.ore * h.pers) + ' totali' : '');
const oreOpts = cur => '<option value="">— scegli —</option>' + ORE_OPTS.map(h => `<option value="${h}"${Number(cur) === h ? ' selected' : ''}>${fmtOre(h)}</option>`).join('');
const persOpts = cur => '<option value="">— scegli —</option>' + PERS_OPTS.map(n => `<option value="${n}"${Number(cur) === n ? ' selected' : ''}>${n} ${n === 1 ? 'persona' : 'persone'}</option>`).join('');
/* ---- stampa di una foto su foglio A4 (dalla foto ingrandita) ---- */
async function printHtml(h){
  const f = document.createElement('iframe'); f.setAttribute('aria-hidden', 'true'); f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  document.body.appendChild(f);
  const d = f.contentDocument; d.open(); d.write(h); d.close();
  try { await Promise.all(Array.from(d.images).map(i => i.decode ? i.decode().catch(() => {}) : Promise.resolve())); } catch(e){}
  setTimeout(() => { try { f.contentWindow.focus(); f.contentWindow.print(); } catch(e) { toast('Non riesco ad aprire la stampa.'); } }, 200);
  setTimeout(() => f.remove(), 180000);
}
function printPhoto(src){
  printHtml(`<!doctype html><html lang="it"><head><meta charset="utf-8"><title>Foto</title><style>@page{size:A4;margin:0}*{box-sizing:border-box}html,body{margin:0}body{height:295mm;padding:12mm;display:flex;align-items:center;justify-content:center;overflow:hidden}img{max-width:100%;max-height:270mm;object-fit:contain}</style></head><body><img src="${esc(src)}" alt=""></body></html>`);
}
/* ---- muletti: lista libera dei motori riparati pronti da dare in cambio. Un solo documento 'interventi' (id 'muletti', mul:true), solo ufficio ---- */
let muls = [], mulTxt = '', mulDirty = false;
const mulDoc = () => muls.find(x => x.id === 'muletti') || muls[0] || null;
const mulSaved = () => { const d = mulDoc(); return d ? String(d.noteLavoratore != null ? d.noteLavoratore : (d.testo || '')) : ''; };
const mulLines = () => mulSaved().split(/\r?\n/).map(x => x.trim()).filter(Boolean);
const mulWrite = r => fbWrite('interventi', r).catch(e => toast(e && e.code === 'permission-denied' ? 'Il database non permette di salvare la lista.' : 'Lista non salvata. Riprova.'));
function cleanMul(o){ if (!o || typeof o !== 'object' || !o.mul) return null; return {id: 'muletti', mul: true, noteLavoratore: str(o.noteLavoratore != null ? o.noteLavoratore : o.testo, 2000), esitoIl: str(o.esitoIl || o.aggiornatoIl, 30), esitoDa: str(o.esitoDa, 12), workerId: str(o.workerId, 60)}; }
let mulWOpen = false, mulWTxt = '', mulWDirty = false;
const mulUpd = () => { const d = mulDoc(); return d && d.esitoIl ? 'Ultimo aggiornamento: ' + new Date(d.esitoIl).toLocaleString('it-IT', {dateStyle: 'short', timeStyle: 'short'}) + (d.esitoDa === 'lavoratore' ? ' (da chi ripara)' : d.esitoDa === 'ufficio' ? ' (dall’ufficio)' : '') : 'Lista vuota.'; };
function mulWRender(){
  let o = $('#mulOverlay');
  if (!mulWOpen || !(workers[0] && workers[0].ripara)) { mulWOpen = false; if (o) { o.hidden = true; o.innerHTML = ''; } return; }
  if (!o) { o = document.createElement('div'); o.id = 'mulOverlay'; o.className = 'overlay'; document.body.insertBefore(o, document.body.firstChild); }
  const was = !o.hidden, old = o.querySelector('.sheet'), sc = old ? old.scrollTop : 0, d = mulDoc(), val = mulWDirty ? mulWTxt : mulSaved();
  const a = document.activeElement, ft = a && a.id === 'mulWtesto', fs = ft ? a.selectionStart : 0, fe = ft ? a.selectionEnd : 0;
  o.classList.toggle('w-sheet-re', was);
  o.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="Motori muletto"><div class="sheet-head"><div><p class="eyebrow">Laboratorio</p><h2>Motori muletto</h2></div><button class="icon-btn" data-act="mul-wclose" aria-label="Chiudi">${ic('x', 20)}</button></div>
    ${d ? `<label class="field"><span>Un motore per riga (modello, quantità, note)</span><textarea id="mulWtesto" rows="12" maxlength="2000" placeholder="Es.&#10;BFT Ares 1500 ×3">${esc(val)}</textarea></label>
      <div class="job-actions"><button class="btn primary" data-act="mul-wsave">${ic('check', 16)}Salva la lista</button></div>
      <p class="muted">${mulWDirty ? 'Modifiche non ancora salvate.' : esc(mulUpd())}</p>`
      : '<p class="muted">La lista non è ancora stata creata: deve salvarla prima l’ufficio.</p>'}</div>`;
  o.hidden = false;
  const s = o.querySelector('.sheet'); if (s) s.scrollTop = sc;
  if (ft) { const n = $('#mulWtesto'); if (n) { n.focus({preventScroll: true}); try { n.setSelectionRange(fs, fe); } catch(e){} } }
}
function viewMuletti(){
  const val = mulDirty ? mulTxt : mulSaved();
  return `<div class="pagehead"><div><h2>Muletti</h2><p class="sub">Motori riparati pronti da dare in cambio</p></div></div>
  <div class="panel"><label class="field"><span>Scrivi un motore per riga (modello, quantità, note)</span><textarea id="mulTesto" rows="14" maxlength="2000" placeholder="Es.&#10;BFT Ares 1500 ×3&#10;BFT Eli 250 ×1 (scheda nuova)">${esc(val)}</textarea></label>
    <div class="job-actions"><button class="btn primary" data-act="mul-save">${ic('check', 16)}Salva la lista</button></div>
    <p class="muted">Questa lista la vede e la modifica anche chi ripara i motori.</p>
    <p class="muted">${mulDirty ? 'Modifiche non ancora salvate.' : esc(mulUpd())}</p></div>`;
}
/* ---- riparazioni motori (banco): salvate come documenti 'interventi' con rip:true, fuori dall'agenda ----
   stato: da_fare = Ricevuto · fatto = Riparato e provato · non_fatto = Non riparato · consegnato:true = Consegnato */
let ripMatId = '';
let rips = [], ripTab = 'ricevuto', ripQ = '', ripDraft = null, ripChoose = null, ripWOpen = false, ripWId = null, ripWTab = 'da', ripNote = '';
const RIP_ST = {ricevuto: 'Ricevuto', riparato: 'Riparato e provato', non_riparato: 'Non riparato', consegnato: 'Consegnato'};
const ripState = r => r.consegnato ? 'consegnato' : r.stato === 'fatto' ? 'riparato' : r.stato === 'non_fatto' ? 'non_riparato' : 'ricevuto';
const ripCls = s => s === 'riparato' || s === 'consegnato' ? 'st-fatto' : s === 'non_riparato' ? 'st-non_fatto' : 'st-da_fare';
const ripWorker = () => workers.find(w => w.ripara) || null;
const ripToday = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const ripWrite = r => fbWrite('interventi', r).catch(e => toast(e && e.code === 'permission-denied' ? 'Il database non permette di salvare la riparazione.' : 'Riparazione non salvata. Riprova.'));
function ripNum(){ const y = new Date().getFullYear(); let m = 0; rips.forEach(r => { const x = /^R-(\d{4})-(\d+)$/.exec(r.num || ''); if (x && Number(x[1]) === y) m = Math.max(m, Number(x[2])); }); return 'R-' + y + '-' + String(m + 1).padStart(3, '0'); }
function cleanRip(o){
  if (!o || typeof o !== 'object' || !o.rip) return null;
  const id = str(o.id, 60).replace(/[^\w-]/g, ''), cliente = str(o.cliente, 120).trim(), modello = str(o.modello, 120).trim();
  if (!id || !cliente || !modello) return null;
  const r = {id, rip: true, num: str(o.num, 20), data: /^\d{4}-\d{2}-\d{2}$/.test(o.data) ? o.data : ripToday(), ingressoIl: str(o.ingressoIl, 30), cliente, clienteId: str(o.clienteId, 60), telefono: str(o.telefono, 40), modello,
    matricola: str(o.matricola, 60), difetto: str(o.difetto, 500), accessori: str(o.accessori, 200), workerId: str(o.workerId, 60), stato: STATI[o.stato] ? o.stato : 'da_fare', noteLavoratore: str(o.noteLavoratore, 500), causale: str(o.causale, 300), esitoIl: str(o.esitoIl, 30), esitoDa: str(o.esitoDa, 12), avvisatoIl: str(o.avvisatoIl, 30)};
  if (o.cat === 'c') r.cat = 'c';
  if (o.consegnato) { r.consegnato = true; r.consegnaIl = str(o.consegnaIl, 30); }
  return r;
}
function ripCliRes(){
  const q = (ripDraft.q || '').trim().toLowerCase();
  if (q.length < 2) return '<p class="muted" style="margin:0">Scrivi almeno 2 lettere del nome.</p>';
  const l = clienti.filter(c => (nomeCliente(c) + ' ' + (c.citta || '')).toLowerCase().indexOf(q) >= 0).slice(0, 8);
  return l.length ? l.map(c => `<button class="abbrow" data-act="rip-pickc" data-cid="${esc(c.id)}"><span><strong>${esc(nomeCliente(c))}</strong><small>${esc([c.citta, c.telefono].filter(Boolean).join(' · '))}</small></span><span class="btn small">Scegli</span></button>`).join('')
    : '<p class="muted" style="margin:0">Nessun cliente trovato: puoi scrivere il nome a mano.</p>';
}
function ripFormHtml(){
  const d = ripDraft, edit = !!d.id;
  const cli = d.cliente ? `<div class="matsel"><strong>${esc(d.cliente)}</strong><small>${esc(d.telefono || '')}</small></div><div class="job-actions"><button class="btn small" data-act="rip-nocli">Cambia cliente</button></div>`
    : d.free ? `<label class="field"><span>Nome del cliente</span><input id="ripCn" maxlength="120" value="${esc(d.cn)}" autocomplete="off"></label>
        <label class="field"><span>Telefono (facoltativo)</span><input id="ripTel" maxlength="40" value="${esc(d.tel)}" autocomplete="off"></label>
        <div class="job-actions"><button class="btn small" data-act="rip-search">Cerca in anagrafica</button></div>`
    : `<label class="field"><span>Cliente</span><input id="ripQc" type="search" value="${esc(d.q)}" placeholder="Cerca per nome" autocomplete="off"></label><div id="ripCres">${ripCliRes()}</div>
        <div class="job-actions"><button class="btn small" data-act="rip-free">Cliente non in anagrafica: scrivo il nome</button></div>`;
  return `${cli}
    <label class="field"><span>Modello del motore</span><input id="ripMod" maxlength="120" value="${esc(d.modello)}" placeholder="Es. BFT Ares 1500" autocomplete="off"></label>
    <label class="field"><span>Matricola (facoltativa)</span><input id="ripMat" maxlength="60" value="${esc(d.matricola)}" autocomplete="off"></label>
    <label class="field"><span>Difetto dichiarato</span><textarea id="ripDif" maxlength="500" rows="3">${esc(d.difetto)}</textarea></label>
    <label class="field"><span>Accessori consegnati (facoltativo)</span><input id="ripAcc" maxlength="200" value="${esc(d.accessori)}" placeholder="Es. scheda, trasformatore, telecomando" autocomplete="off"></label>
    <label class="field"><span>Data di ingresso</span><input id="ripDat" type="date" value="${esc(d.data)}"></label>
    ${edit ? `<label class="field"><span>Stato</span><select id="ripSt">${['ricevuto', 'riparato', 'non_riparato'].map(k => `<option value="${k}"${d.stato === k ? ' selected' : ''}>${RIP_ST[k]}</option>`).join('')}</select></label>
    <label class="field"><span>Nota: cosa è stato fatto</span><textarea id="ripNot" maxlength="500" rows="3">${esc(d.nota)}</textarea></label>` : ''}
    <div class="job-actions"><button class="btn primary" data-act="rip-save">${ic('check', 16)}Salva</button><button class="btn ghost" data-act="rip-cancel">Annulla</button></div>`;
}
/* più numeri nello stesso campo: separati da " / ", ";", "," + spazio, " e " o a capo (il trattino e la barra dentro un numero, come 0736/41670, restano uniti) */
const telList = s => String(s || '').split(/\s+\/\s+|\s*[;\n]\s*|,\s+|\s+-\s+|\s+e\s+/i).map(x => x.trim()).filter(x => x.replace(/\D/g, '').length >= 6);
const telKind = n => { let d = String(n).replace(/[^\d+]/g, ''); if (d[0] === '+') d = d.slice(1); else if (d.indexOf('00') === 0) d = d.slice(2); if (d.indexOf('39') === 0 && d.length > 10) d = d.slice(2); return d[0] === '3' ? 'cell.' : d[0] === '0' ? 'fisso' : ''; };
function telBtns(s, cls, sz){
  const l = telList(s); if (!l.length) return '';
  return l.map(n => `<a class="${cls}" href="tel:${esc(digits(n))}">${ic('phone', sz)}${l.length > 1 ? esc(n) + (telKind(n) ? ' · ' + telKind(n) : '') : 'Chiama'}</a>`).join('');
}
const waNum = p => { for (const n of telList(p)) { const w = waOne(n); if (w) return w; } return ''; };
const waOne = p => { const d = String(p || '').replace(/[^\d+]/g, ''); if (d[0] === '+') return d.slice(1).replace(/\D/g, ''); if (d.indexOf('00') === 0) return d.slice(2); if (/^3\d{8,9}$/.test(d)) return '39' + d; if (/^39\d{9,10}$/.test(d)) return d; return ''; };
function ripWaText(r){
  const s = ripState(r), m = r.modello + (r.matricola ? ' (matr. ' + r.matricola + ')' : ''), az = 'EFFEBI S.R.L.', tel = azienda && azienda.telefono ? ' Per informazioni: ' + azienda.telefono + '.' : '';
  const corpo = s === 'non_riparato' ? `purtroppo il suo motore ${m} (pratica ${r.num}) non è riparabile. La preghiamo di contattarci per le alternative o per il ritiro.` : `il suo motore ${m} (pratica ${r.num}) è stato riparato e provato: può passare a ritirarlo.`;
  return `Buongiorno, ${corpo}${tel}${az ? '\n' + az : ''}`;
}
/* foglio A4 da attaccare al motore: numero, data, cliente, telefono, difetto, modello */
function ripLabel(r){
  const h = `<!doctype html><html lang="it"><head><meta charset="utf-8"><title>Riparazione ${esc(r.num)}</title><style>@page{size:A4;margin:0}*{box-sizing:border-box}body{margin:0;padding:15mm;font-family:Arial,Helvetica,sans-serif;color:#000}.n{display:flex;justify-content:space-between;font-size:20pt;font-weight:700;border-bottom:3pt solid #000;padding-bottom:4mm;margin-bottom:10mm}.l{font-size:12pt;text-transform:uppercase;letter-spacing:.06em;margin:0 0 2mm}.c{font-size:36pt;font-weight:700;line-height:1.1;margin-bottom:10mm;word-break:break-word}.t{font-size:32pt;font-weight:700;margin-bottom:10mm}.d{font-size:22pt;line-height:1.3;white-space:pre-wrap;word-break:break-word;margin-bottom:10mm}.m{font-size:16pt;border-top:1pt solid #000;padding-top:4mm}</style></head><body><div class="n"><span>${esc(r.num)}</span><span>${esc(dmy(r.data))}</span></div><p class="l">Cliente</p><div class="c">${esc(r.cliente)}</div><p class="l">Telefono</p><div class="t">${r.telefono ? esc(r.telefono) : '—'}</div><p class="l">Difetto</p><div class="d">${esc(r.difetto || '—')}</div><div class="m">${esc(r.modello)}${r.matricola ? ' · matr. ' + esc(r.matricola) : ''}</div></body></html>`;
  const f = document.createElement('iframe'); f.setAttribute('aria-hidden', 'true'); f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  document.body.appendChild(f);
  const d = f.contentDocument; d.open(); d.write(h); d.close();
  setTimeout(() => { try { f.contentWindow.focus(); f.contentWindow.print(); } catch(e) { toast('Non riesco ad aprire la stampa.'); } }, 250);
  setTimeout(() => f.remove(), 120000);
}
function ripCard(r){
  const s = ripState(r);
  return `<div class="panel" style="margin-bottom:10px"><div class="row" style="border:0;padding:0"><div class="row-main"><strong>${esc(r.modello)}${r.matricola ? ' · ' + esc(r.matricola) : ''}</strong><small>${esc(r.num)} · ${esc(r.cliente)} · dal ${esc(dmy(r.data))}</small></div><span class="stat ${ripCls(s)}">${RIP_ST[s]}</span></div>
    ${r.difetto ? `<p class="desc" style="margin:8px 0 0"><b>Difetto:</b> ${esc(r.difetto)}</p>` : ''}
    ${r.accessori ? `<p class="desc" style="margin:4px 0 0"><b>Accessori:</b> ${esc(r.accessori)}</p>` : ''}
    ${r.noteLavoratore ? `<p class="desc" style="margin:4px 0 0"><b>Eseguito:</b> ${esc(r.noteLavoratore)}</p>` : ''}
    ${hoursOf(r) && r.stato === 'fatto' ? `<p class="desc" style="margin:4px 0 0"><b>Ore:</b> ${esc(fmtOre(hoursOf(r).ore))}${matLines(r).length ? ' · <b>Ricambi indicati:</b> ' + esc(plural(matLines(r).length, 'riga', 'righe')) : ''}</p>` : ''}
    ${r.preFatturaId ? `<p style="margin:6px 0 0"><span class="tag type">Pre-fatturato ${esc(((prefatture.find(p => p.id === r.preFatturaId) || {}).numero) || '')}</span></p>` : r.prefat ? '<p style="margin:6px 0 0"><span class="tag type">In pre-fatturazione</span></p>' : ''}
    ${r.avvisatoIl ? `<p class="muted" style="margin:6px 0 0">WhatsApp aperto il ${esc(new Date(r.avvisatoIl).toLocaleString('it-IT', {dateStyle: 'short', timeStyle: 'short'}))}</p>` : ''}
    ${ripMatId === r.id ? ripMatHtml(r) : ''}
    <div class="job-actions">${telBtns(r.telefono, 'btn small', 14)}
      <button class="btn small${ripMatId === r.id ? ' primary' : ''}" data-act="rip-mat" data-id="${esc(r.id)}">${ic('box', 14)}Ricambi, ore e pre-fattura</button>
      ${s === 'riparato' || s === 'non_riparato' ? `<button class="btn small primary" data-act="rip-cons" data-id="${esc(r.id)}">${ic('check', 14)}Segna consegnato</button>` : ''}
      ${s === 'consegnato' ? `<button class="btn small" data-act="rip-unc" data-id="${esc(r.id)}">Annulla consegna</button>` : ''}
      <button class="btn small" data-act="rip-label" data-id="${esc(r.id)}">Stampa foglio A4</button>
      ${(s === 'riparato' || s === 'non_riparato') && r.telefono ? `<button class="btn small" data-act="rip-wa" data-id="${esc(r.id)}">Avvisa su WhatsApp</button>` : ''}
      <button class="btn small" data-act="rip-edit" data-id="${esc(r.id)}">${ic('edit', 14)}Modifica</button><button class="icon-btn small" data-act="rip-del" data-id="${esc(r.id)}" aria-label="Elimina">${ic('trash', 16)}</button></div></div>`;
}
/* ufficio: ricambi, ore, manodopera e invio in pre-fatturazione di una riparazione */
function ripMatHtml(r){
  const h = hoursOf(r), lock = !!r.preFatturaId, m = manodOf(r), fatto = r.stato === 'fatto';
  const tot = baseOf(r) + matOf(r.id).filter(x => !x.annullato).reduce((a, x) => a + (Number(x.qta) || 0) * (matPrezzo(x) || 0), 0);
  return `<div class="fotobox" style="margin-top:10px">
    <label class="field" style="margin:0 0 8px"><span>Ore di lavoro</span><select data-riphrs="1" data-id="${esc(r.id)}"${lock || r.stato === 'non_fatto' ? ' disabled' : ''}>${oreOpts(h && r.stato !== 'non_fatto' ? h.ore : '')}</select></label>
    ${m ? `<p style="margin:0 0 8px"><b>Manodopera:</b> ${esc(manodTxt(m))} = <b>${esc(fmtEur(m.importo))}</b></p>` : h && !costoOra() ? '<p class="muted" style="margin:0 0 8px">Imposta il costo orario in Pre-fatturazione → Dati della tua azienda per calcolare la manodopera.</p>' : ''}
    ${usingDb ? matStripOffice(r) : ''}
    <p style="margin:8px 0"><b>Totale riparazione (IVA esclusa): ${esc(fmtEur(tot))}</b></p>
    <div class="job-actions">${lock ? '<span class="muted">Già in pre-fattura.</span>' : fatto ? `<button class="btn small${r.prefat ? '' : ' primary'}" data-act="rip-prefat" data-id="${esc(r.id)}">${ic(r.prefat ? 'check' : 'filetext', 14)}${r.prefat ? 'In pre-fatturazione: togli' : 'Manda in pre-fatturazione'}</button>` : '<span class="muted">Va in pre-fatturazione quando è «Riparato e provato».</span>'}</div></div>`;
}
function ripListHtml(){
  const q = ripQ.trim().toLowerCase();
  const l = rips.filter(r => ripState(r) === ripTab && (!q || [r.num, r.cliente, r.modello, r.matricola].join(' ').toLowerCase().indexOf(q) >= 0))
    .sort((a, b) => ripTab === 'ricevuto' ? String(a.data + a.num).localeCompare(String(b.data + b.num)) : String(b.consegnaIl || b.esitoIl || b.data).localeCompare(String(a.consegnaIl || a.esitoIl || a.data)));
  return l.length ? l.slice(0, 100).map(ripCard).join('') + (l.length > 100 ? '<p class="muted">Mostro le prime 100: restringi la ricerca.</p>' : '') : '<p class="muted">Nessuna riparazione in questa categoria.</p>';
}
function viewRiparazioni(){
  const cn = {ricevuto: 0, riparato: 0, non_riparato: 0, consegnato: 0}; rips.forEach(r => { cn[ripState(r)]++; });
  const wk = ripWorker(), act = workers.filter(w => w.attivo !== false), cur = ripChoose === null ? (wk ? wk.id : '') : ripChoose;
  const tab = (k, l) => `<button class="btn small${ripTab === k ? ' primary' : ''}" data-act="rip-tab" data-tab="${k}">${l} (${cn[k]})</button>`;
  return `<div class="pagehead"><div><h2>Motori</h2><p class="sub">Motori in laboratorio</p></div><button class="btn primary" data-act="rip-new">${ic('plus', 16)}Nuova riparazione</button></div>
  ${ripDraft ? `<div class="panel"><h2 class="panel-title">${ripDraft.id ? 'Modifica ' + esc(ripDraft.num) : 'Nuova riparazione'}</h2>${ripFormHtml()}</div>` : ''}
  <div class="panel"><h2 class="panel-title">Chi ripara i motori</h2>${act.length ? `<label class="field"><span>Lavoratore</span><select id="ripWsel"><option value="">— nessuno —</option>${act.map(w => `<option value="${esc(w.id)}"${cur === w.id ? ' selected' : ''}>${esc(w.nome)}</option>`).join('')}</select></label>
    <div class="job-actions"><button class="btn" data-act="rip-setw">Salva</button></div>${wk ? '' : '<p class="muted">Finché non scegli chi ripara, nessun lavoratore vede le riparazioni.</p>'}` : '<p class="muted">Prima inserisci i lavoratori.</p>'}</div>
  <div class="job-actions" style="margin:10px 0">${tab('ricevuto', 'Ricevuti')}${tab('riparato', 'Riparati')}${tab('non_riparato', 'Non riparati')}${tab('consegnato', 'Consegnati')}</div>
  <label class="field"><span>Cerca</span><input id="ripSearch" type="search" value="${esc(ripQ)}" placeholder="Numero, cliente, modello o matricola" autocomplete="off"></label>
  <div id="ripList">${ripListHtml()}</div>`;
}
/* lato lavoratore: solo chi ha il flag "ripara" vede il pulsante Riparazioni */
function ripWListHtml(){
  const mine = rips.filter(r => !r.consegnato), by = (a, b) => String(a.data + a.num).localeCompare(String(b.data + b.num));
  const da = mine.filter(r => ripState(r) === 'ricevuto').sort(by), fatti = mine.filter(r => ripState(r) !== 'ricevuto').sort((a, b) => String(b.esitoIl || '').localeCompare(String(a.esitoIl || ''))).slice(0, 60);
  const l = ripWTab === 'da' ? da : fatti;
  const tb = (k, lb, n) => `<button class="btn small${ripWTab === k ? ' primary' : ''}" data-act="rip-wtab" data-tab="${k}">${lb} (${n})</button>`;
  return `<div class="job-actions" style="margin:0 0 10px">${tb('da', 'Da riparare', da.length)}${tb('fatti', 'Fatti', fatti.length)}</div>` +
    (l.length ? l.map(r => `<button type="button" class="w-row st-${stOf(r)}" data-act="rip-wopen" data-id="${esc(r.id)}"><span><strong>${esc(r.modello)}${r.matricola ? ' · ' + esc(r.matricola) : ''}</strong><small>${esc(r.num)} · ${esc(r.cliente)}</small></span>${ripWTab === 'fatti' ? `<span class="stat ${ripCls(ripState(r))}">${RIP_ST[ripState(r)]}</span>` : ''}<span class="w-go" aria-hidden="true">›</span></button>`).join('')
      : `<p class="muted">${ripWTab === 'da' ? 'Nessun motore da riparare.' : 'Ancora niente di fatto.'}</p>`);
}
function ripWDetailHtml(r){
  const s = ripState(r), li = (k, v) => v ? `<p class="line" style="margin:6px 0"><b>${k}:</b>&nbsp;${esc(v)}</p>` : '';
  return `<div class="sheet-head"><div><p class="eyebrow">${esc(r.num)} · ${RIP_ST[s]}</p><h2>${esc(r.modello)}</h2></div><button class="icon-btn" data-act="rip-wback" aria-label="Indietro">${ic('left', 20)}</button></div>
    ${li('Cliente', r.cliente)}${li('Matricola', r.matricola)}${li('In laboratorio dal', dmy(r.data))}${li('Difetto', r.difetto)}${li('Accessori', r.accessori)}
    ${r.consegnato ? '<p class="muted">Già consegnato.</p>' + wMatHtml(r) : `<label class="field"><span>Nota: cosa è stato fatto</span><textarea id="ripWnote" maxlength="500" rows="4" placeholder="Es. sostituita scheda, provato con pulsantiera">${esc(ripNote)}</textarea></label>
      ${ripOreHtml(r)}
      ${wMatHtml(r)}
      <div class="job-actions"><button class="btn primary" data-act="rip-wok">${ic('check', 16)}Riparato e provato</button><button class="btn" data-act="rip-wno">Non riparato</button></div>
      <div class="job-actions"><button class="btn small ghost" data-act="rip-wsave">Salva solo la nota</button>${s !== 'ricevuto' ? '<button class="btn small ghost" data-act="rip-wre">Rimetti da riparare</button>' : ''}</div>`}`;
}
/* ore di lavoro della riparazione (a passi di mezz'ora), salvate come per gli interventi: causale = ORE=x;PERS=1 */
let ripOre = '';
function ripOreHtml(r){
  const open = r.stato === 'da_fare', cur = open ? ripOre : ((hoursOf(r) || {}).ore || '');
  if (!open) return cur ? `<p class="line" style="margin:6px 0"><b>Ore di lavoro:</b>&nbsp;${esc(fmtOre(cur))}</p>` : '';
  const off = cur && !ORE_CHIPS.includes(Number(cur));
  return `<div class="cstep"><span class="cl">Ore di lavoro <small>obbligatorie per «Riparato e provato»</small></span>
    <div class="qchips">${ORE_CHIPS.map(v => `<button type="button" class="qc" data-act="rip-ore" data-v="${v}" aria-pressed="${Number(cur) === v}">${v < 1 ? '30 min' : Number.isInteger(v) ? v + ' h' : Math.floor(v) + 'h 30'}</button>`).join('')}
      <select class="qsel${off ? ' on' : ''}" data-ripore="1" aria-label="Altro"><option value="">Altro…</option>${ORE_OPTS.filter(v => !ORE_CHIPS.includes(v)).map(v => `<option value="${v}"${off && Number(cur) === v ? ' selected' : ''}>${fmtOre(v)}</option>`).join('')}</select></div></div>`;
}
function ripWRender(){
  let o = $('#ripOverlay');
  if (!ripWOpen || !(workers[0] && workers[0].ripara)) { ripWOpen = false; if (o) { o.hidden = true; o.innerHTML = ''; } return; }
  const r = ripWId ? rips.find(x => x.id === ripWId) : null; if (ripWId && !r) ripWId = null;
  if (!o) { o = document.createElement('div'); o.id = 'ripOverlay'; o.className = 'overlay'; document.body.insertBefore(o, document.body.firstChild); }
  const was = !o.hidden, old = o.querySelector('.sheet'), sc = old ? old.scrollTop : 0, a = document.activeElement, ft = a && a.id === 'ripWnote', fs = ft ? a.selectionStart : 0, fe = ft ? a.selectionEnd : 0;
  o.classList.toggle('w-sheet-re', was);
  const wmk = wmFocusKeep(o);
  o.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="Motori">${r ? ripWDetailHtml(r)
    : `<div class="sheet-head"><div><p class="eyebrow">Laboratorio</p><h2>Motori</h2></div><button class="icon-btn" data-act="rip-wclose" aria-label="Chiudi">${ic('x', 20)}</button></div>${ripWListHtml()}`}</div>`;
  o.hidden = false; wmk();
  const s = o.querySelector('.sheet'); if (s) s.scrollTop = sc;
  if (ft) { const n = $('#ripWnote'); if (n) { n.focus({preventScroll: true}); try { n.setSelectionRange(fs, fe); } catch(e){} } }
}
/* ---- centraline in riparazione: stesso modulo dei motori, dati separati (rip:true + cat:'c'), flag lavoratore riparaC ---- */
let cens = [], cenTab = 'ricevuto', cenQ = '', cenDraft = null, cenChoose = null, cenWOpen = false, cenWId = null, cenWTab = 'da', cenNote = '';
const cenWorker = () => workers.find(w => w.riparaC) || null;
function cenNum(){ const y = new Date().getFullYear(); let m = 0; cens.forEach(r => { const x = /^C-(\d{4})-(\d+)$/.exec(r.num || ''); if (x && Number(x[1]) === y) m = Math.max(m, Number(x[2])); }); return 'C-' + y + '-' + String(m + 1).padStart(3, '0'); }
function cenCliRes(){
  const q = (cenDraft.q || '').trim().toLowerCase();
  if (q.length < 2) return '<p class="muted" style="margin:0">Scrivi almeno 2 lettere del nome.</p>';
  const l = clienti.filter(c => (nomeCliente(c) + ' ' + (c.citta || '')).toLowerCase().indexOf(q) >= 0).slice(0, 8);
  return l.length ? l.map(c => `<button class="abbrow" data-act="cen-pickc" data-cid="${esc(c.id)}"><span><strong>${esc(nomeCliente(c))}</strong><small>${esc([c.citta, c.telefono].filter(Boolean).join(' · '))}</small></span><span class="btn small">Scegli</span></button>`).join('')
    : '<p class="muted" style="margin:0">Nessun cliente trovato: puoi scrivere il nome a mano.</p>';
}
function cenFormHtml(){
  const d = cenDraft, edit = !!d.id;
  const cli = d.cliente ? `<div class="matsel"><strong>${esc(d.cliente)}</strong><small>${esc(d.telefono || '')}</small></div><div class="job-actions"><button class="btn small" data-act="cen-nocli">Cambia cliente</button></div>`
    : d.free ? `<label class="field"><span>Nome del cliente</span><input id="cenCn" maxlength="120" value="${esc(d.cn)}" autocomplete="off"></label>
        <label class="field"><span>Telefono (facoltativo)</span><input id="cenTel" maxlength="40" value="${esc(d.tel)}" autocomplete="off"></label>
        <div class="job-actions"><button class="btn small" data-act="cen-search">Cerca in anagrafica</button></div>`
    : `<label class="field"><span>Cliente</span><input id="cenQc" type="search" value="${esc(d.q)}" placeholder="Cerca per nome" autocomplete="off"></label><div id="cenCres">${cenCliRes()}</div>
        <div class="job-actions"><button class="btn small" data-act="cen-free">Cliente non in anagrafica: scrivo il nome</button></div>`;
  return `${cli}
    <label class="field"><span>Modello della centralina</span><input id="cenMod" maxlength="120" value="${esc(d.modello)}" placeholder="Es. BFT Thalia" autocomplete="off"></label>
    <label class="field"><span>Matricola (facoltativa)</span><input id="cenMat" maxlength="60" value="${esc(d.matricola)}" autocomplete="off"></label>
    <label class="field"><span>Difetto dichiarato</span><textarea id="cenDif" maxlength="500" rows="3">${esc(d.difetto)}</textarea></label>
    <label class="field"><span>Accessori consegnati (facoltativo)</span><input id="cenAcc" maxlength="200" value="${esc(d.accessori)}" placeholder="Es. scheda, trasformatore, telecomando" autocomplete="off"></label>
    <label class="field"><span>Data di ingresso</span><input id="cenDat" type="date" value="${esc(d.data)}"></label>
    ${edit ? `<label class="field"><span>Stato</span><select id="cenSt">${['ricevuto', 'riparato', 'non_riparato'].map(k => `<option value="${k}"${d.stato === k ? ' selected' : ''}>${RIP_ST[k]}</option>`).join('')}</select></label>
    <label class="field"><span>Nota: cosa è stato fatto</span><textarea id="cenNot" maxlength="500" rows="3">${esc(d.nota)}</textarea></label>` : ''}
    <div class="job-actions"><button class="btn primary" data-act="cen-save">${ic('check', 16)}Salva</button><button class="btn ghost" data-act="cen-cancel">Annulla</button></div>`;
}
function cenWaText(r){
  const s = ripState(r), m = r.modello + (r.matricola ? ' (matr. ' + r.matricola + ')' : ''), az = 'EFFEBI S.R.L.', tel = azienda && azienda.telefono ? ' Per informazioni: ' + azienda.telefono + '.' : '';
  const corpo = s === 'non_riparato' ? `purtroppo la sua centralina ${m} (pratica ${r.num}) non è riparabile. La preghiamo di contattarci per le alternative o per il ritiro.` : `la sua centralina ${m} (pratica ${r.num}) è stata riparata e provata: può passare a ritirarla.`;
  return `Buongiorno, ${corpo}${tel}${az ? '\n' + az : ''}`;
}
function cenCard(r){
  const s = ripState(r);
  return `<div class="panel" style="margin-bottom:10px"><div class="row" style="border:0;padding:0"><div class="row-main"><strong>${esc(r.modello)}${r.matricola ? ' · ' + esc(r.matricola) : ''}</strong><small>${esc(r.num)} · ${esc(r.cliente)} · dal ${esc(dmy(r.data))}</small></div><span class="stat ${ripCls(s)}">${RIP_ST[s]}</span></div>
    ${r.difetto ? `<p class="desc" style="margin:8px 0 0"><b>Difetto:</b> ${esc(r.difetto)}</p>` : ''}
    ${r.accessori ? `<p class="desc" style="margin:4px 0 0"><b>Accessori:</b> ${esc(r.accessori)}</p>` : ''}
    ${r.noteLavoratore ? `<p class="desc" style="margin:4px 0 0"><b>Eseguito:</b> ${esc(r.noteLavoratore)}</p>` : ''}
    ${r.avvisatoIl ? `<p class="muted" style="margin:6px 0 0">WhatsApp aperto il ${esc(new Date(r.avvisatoIl).toLocaleString('it-IT', {dateStyle: 'short', timeStyle: 'short'}))}</p>` : ''}
    <div class="job-actions">${telBtns(r.telefono, 'btn small', 14)}
      ${s === 'riparato' || s === 'non_riparato' ? `<button class="btn small primary" data-act="cen-cons" data-id="${esc(r.id)}">${ic('check', 14)}Segna consegnato</button>` : ''}
      ${s === 'consegnato' ? `<button class="btn small" data-act="cen-unc" data-id="${esc(r.id)}">Annulla consegna</button>` : ''}
      <button class="btn small" data-act="cen-label" data-id="${esc(r.id)}">Stampa foglio A4</button>
      ${(s === 'riparato' || s === 'non_riparato') && r.telefono ? `<button class="btn small" data-act="cen-wa" data-id="${esc(r.id)}">Avvisa su WhatsApp</button>` : ''}
      <button class="btn small" data-act="cen-edit" data-id="${esc(r.id)}">${ic('edit', 14)}Modifica</button><button class="icon-btn small" data-act="cen-del" data-id="${esc(r.id)}" aria-label="Elimina">${ic('trash', 16)}</button></div></div>`;
}
function cenListHtml(){
  const q = cenQ.trim().toLowerCase();
  const l = cens.filter(r => ripState(r) === cenTab && (!q || [r.num, r.cliente, r.modello, r.matricola].join(' ').toLowerCase().indexOf(q) >= 0))
    .sort((a, b) => cenTab === 'ricevuto' ? String(a.data + a.num).localeCompare(String(b.data + b.num)) : String(b.consegnaIl || b.esitoIl || b.data).localeCompare(String(a.consegnaIl || a.esitoIl || a.data)));
  return l.length ? l.slice(0, 100).map(cenCard).join('') + (l.length > 100 ? '<p class="muted">Mostro le prime 100: restringi la ricerca.</p>' : '') : '<p class="muted">Nessuna riparazione in questa categoria.</p>';
}
function viewCentraline(){
  const cn = {ricevuto: 0, riparato: 0, non_riparato: 0, consegnato: 0}; cens.forEach(r => { cn[ripState(r)]++; });
  const wk = cenWorker(), act = workers.filter(w => w.attivo !== false), cur = cenChoose === null ? (wk ? wk.id : '') : cenChoose;
  const tab = (k, l) => `<button class="btn small${cenTab === k ? ' primary' : ''}" data-act="cen-tab" data-tab="${k}">${l} (${cn[k]})</button>`;
  return `<div class="pagehead"><div><h2>Centraline</h2><p class="sub">Centraline in laboratorio</p></div><button class="btn primary" data-act="cen-new">${ic('plus', 16)}Nuova riparazione</button></div>
  ${cenDraft ? `<div class="panel"><h2 class="panel-title">${cenDraft.id ? 'Modifica ' + esc(cenDraft.num) : 'Nuova riparazione'}</h2>${cenFormHtml()}</div>` : ''}
  <div class="panel"><h2 class="panel-title">Chi ripara le centraline</h2>${act.length ? `<label class="field"><span>Lavoratore</span><select id="cenWsel"><option value="">— nessuno —</option>${act.map(w => `<option value="${esc(w.id)}"${cur === w.id ? ' selected' : ''}>${esc(w.nome)}</option>`).join('')}</select></label>
    <div class="job-actions"><button class="btn" data-act="cen-setw">Salva</button></div>${wk ? '' : '<p class="muted">Finché non scegli chi ripara, nessun lavoratore vede le riparazioni.</p>'}` : '<p class="muted">Prima inserisci i lavoratori.</p>'}</div>
  <div class="job-actions" style="margin:10px 0">${tab('ricevuto', 'Ricevuti')}${tab('riparato', 'Riparati')}${tab('non_riparato', 'Non riparati')}${tab('consegnato', 'Consegnati')}</div>
  <label class="field"><span>Cerca</span><input id="cenSearch" type="search" value="${esc(cenQ)}" placeholder="Numero, cliente, modello o matricola" autocomplete="off"></label>
  <div id="cenList">${cenListHtml()}</div>`;
}
function cenWListHtml(){
  const mine = cens.filter(r => !r.consegnato), by = (a, b) => String(a.data + a.num).localeCompare(String(b.data + b.num));
  const da = mine.filter(r => ripState(r) === 'ricevuto').sort(by), fatti = mine.filter(r => ripState(r) !== 'ricevuto').sort((a, b) => String(b.esitoIl || '').localeCompare(String(a.esitoIl || ''))).slice(0, 60);
  const l = cenWTab === 'da' ? da : fatti;
  const tb = (k, lb, n) => `<button class="btn small${cenWTab === k ? ' primary' : ''}" data-act="cen-wtab" data-tab="${k}">${lb} (${n})</button>`;
  return `<div class="job-actions" style="margin:0 0 10px">${tb('da', 'Da riparare', da.length)}${tb('fatti', 'Fatti', fatti.length)}</div>` +
    (l.length ? l.map(r => `<button type="button" class="w-row st-${stOf(r)}" data-act="cen-wopen" data-id="${esc(r.id)}"><span><strong>${esc(r.modello)}${r.matricola ? ' · ' + esc(r.matricola) : ''}</strong><small>${esc(r.num)} · ${esc(r.cliente)}</small></span>${cenWTab === 'fatti' ? `<span class="stat ${ripCls(ripState(r))}">${RIP_ST[ripState(r)]}</span>` : ''}<span class="w-go" aria-hidden="true">›</span></button>`).join('')
      : `<p class="muted">${cenWTab === 'da' ? 'Nessuna centralina da riparare.' : 'Ancora niente di fatto.'}</p>`);
}
function cenWDetailHtml(r){
  const s = ripState(r), li = (k, v) => v ? `<p class="line" style="margin:6px 0"><b>${k}:</b>&nbsp;${esc(v)}</p>` : '';
  return `<div class="sheet-head"><div><p class="eyebrow">${esc(r.num)} · ${RIP_ST[s]}</p><h2>${esc(r.modello)}</h2></div><button class="icon-btn" data-act="cen-wback" aria-label="Indietro">${ic('left', 20)}</button></div>
    ${li('Cliente', r.cliente)}${li('Matricola', r.matricola)}${li('In laboratorio dal', dmy(r.data))}${li('Difetto', r.difetto)}${li('Accessori', r.accessori)}
    ${r.consegnato ? '<p class="muted">Già consegnato.</p>' : `<label class="field"><span>Nota: cosa è stato fatto</span><textarea id="cenWnote" maxlength="500" rows="4" placeholder="Es. sostituita scheda, provato con pulsantiera">${esc(cenNote)}</textarea></label>
      <div class="job-actions"><button class="btn primary" data-act="cen-wok">${ic('check', 16)}Riparato e provato</button><button class="btn" data-act="cen-wno">Non riparato</button></div>
      <div class="job-actions"><button class="btn small ghost" data-act="cen-wsave">Salva solo la nota</button>${s !== 'ricevuto' ? '<button class="btn small ghost" data-act="cen-wre">Rimetti da riparare</button>' : ''}</div>`}`;
}
function cenWRender(){
  let o = $('#cenOverlay');
  if (!cenWOpen || !(workers[0] && workers[0].riparaC)) { cenWOpen = false; if (o) { o.hidden = true; o.innerHTML = ''; } return; }
  const r = cenWId ? cens.find(x => x.id === cenWId) : null; if (cenWId && !r) cenWId = null;
  if (!o) { o = document.createElement('div'); o.id = 'cenOverlay'; o.className = 'overlay'; document.body.insertBefore(o, document.body.firstChild); }
  const was = !o.hidden, old = o.querySelector('.sheet'), sc = old ? old.scrollTop : 0, a = document.activeElement, ft = a && a.id === 'cenWnote', fs = ft ? a.selectionStart : 0, fe = ft ? a.selectionEnd : 0;
  o.classList.toggle('w-sheet-re', was);
  o.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="Centraline">${r ? cenWDetailHtml(r)
    : `<div class="sheet-head"><div><p class="eyebrow">Laboratorio</p><h2>Centraline</h2></div><button class="icon-btn" data-act="cen-wclose" aria-label="Chiudi">${ic('x', 20)}</button></div>${cenWListHtml()}`}</div>`;
  o.hidden = false;
  const s = o.querySelector('.sheet'); if (s) s.scrollTop = sc;
  if (ft) { const n = $('#cenWnote'); if (n) { n.focus({preventScroll: true}); try { n.setSelectionRange(fs, fe); } catch(e){} } }
}
/* ---- manuali di installazione (link a Google Drive): l'elenco è copiato nella scheda di ogni lavoratore, che già legge la propria ---- */
const MAN_MAX = 200;
let manDraft = {t: '', u: '', c: '', b: ''}, manQ = '', manOpen = false;
const manUrlOk = u => /^https?:\/\/[^\s<>"']{4,480}$/i.test(u);
function manClean(x){
  if (!x || typeof x !== 'object') return null;
  const u = String(x.u || '').trim(), ti = String(x.t || '').trim().slice(0, 120); if (!ti || !manUrlOk(u)) return null;
  return {id: str(x.id, 40).replace(/[^\w-]/g, '') || uid(), t: ti, u, c: String(x.c || '').trim().slice(0, 40)};
}
function manList(){ let best = []; workers.forEach(w => { const l = Array.isArray(w.manuali) ? w.manuali : []; if (l.length > best.length) best = l; }); return best.map(manClean).filter(Boolean); }
function manSave(list){ list = list.slice(0, MAN_MAX); workers.forEach(w => { w.manuali = list; persist('lavoratori', w); }); render(); }
const manSort = (a, b) => a.t.localeCompare(b.t, 'it');
function viewManuali(){
  const l = manList().sort(manSort);
  return `<div class="pagehead"><div><h2>Manuali</h2><p class="sub">I lavoratori li trovano nella finestra «Manuali» del loro telefono</p></div></div>
  ${workers.length ? '' : '<div class="panel"><p class="muted">Prima inserisci almeno un lavoratore (scheda Lavoratori): i manuali vengono salvati nelle loro schede.</p></div>'}
  <div class="panel"><h2 class="panel-title">Aggiungi un manuale</h2>
    <label class="field"><span>Titolo</span><input id="manT" maxlength="120" value="${esc(manDraft.t)}" placeholder="Es. FAAC 740 - installazione" autocomplete="off"></label>
    <label class="field"><span>Link di Google Drive</span><input id="manU" type="url" maxlength="480" value="${esc(manDraft.u)}" placeholder="https://drive.google.com/…" autocomplete="off"></label>
    <label class="field"><span>Categoria (facoltativa)</span><input id="manC" maxlength="40" value="${esc(manDraft.c)}" placeholder="Es. Motori, Sbarre" autocomplete="off"></label>
    <div class="job-actions"><button class="btn primary" data-act="man-add">${ic('plus', 16)}Aggiungi</button></div></div>
  <div class="panel"><h2 class="panel-title">Aggiungi più manuali insieme</h2>
    <label class="field"><span>Una riga per manuale: link, spazio, titolo</span><textarea id="manB" rows="5" placeholder="https://drive.google.com/file/d/… ALCOR N">${esc(manDraft.b)}</textarea></label>
    <div class="job-actions"><button class="btn" data-act="man-bulk">Aggiungi dall’elenco</button></div></div>
  <div class="panel"><h2 class="panel-title">Elenco (${l.length})</h2>${l.length ? '<div class="rows">' + l.map(x => `<div class="row"><div class="row-main"><strong>${esc(x.t)}</strong>${x.c ? `<small>${esc(x.c)}</small>` : ''}</div>
    <span style="display:flex;gap:6px;align-items:center"><a class="btn small" href="${esc(x.u)}" target="_blank" rel="noopener">Apri</a><button class="icon-btn small" data-act="man-del" data-id="${esc(x.id)}" aria-label="Togli il manuale">${ic('x', 16)}</button></span></div>`).join('') + '</div>' : '<p class="muted">Nessun manuale inserito.</p>'}</div>`;
}
function manResHtml(){
  const all = manList(), q = manQ.trim().toLowerCase();
  if (!all.length) return '<p class="muted">Nessun manuale disponibile. Li aggiunge l’ufficio.</p>';
  const l = all.filter(x => !q || (x.t + ' ' + x.c).toLowerCase().indexOf(q) >= 0).sort(manSort);
  return l.length ? l.map(x => `<a class="w-row" href="${esc(x.u)}" target="_blank" rel="noopener"><span><strong>${esc(x.t)}</strong>${x.c ? `<small>${esc(x.c)}</small>` : ''}</span><span class="w-go" aria-hidden="true">›</span></a>`).join('') : '<p class="muted">Nessun manuale corrisponde alla ricerca.</p>';
}
function manRender(){
  let o = $('#manOverlay');
  if (!manOpen) { if (o) { o.hidden = true; o.innerHTML = ''; } return; }
  if (!o) { o = document.createElement('div'); o.id = 'manOverlay'; o.className = 'overlay'; document.body.insertBefore(o, document.body.firstChild); }
  if (!o.hidden && $('#manRes')) { $('#manRes').innerHTML = manResHtml(); return; }
  o.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="Manuali"><div class="sheet-head"><div><p class="eyebrow">Manuali di installazione</p><h2>Manuali</h2></div><button class="icon-btn" data-act="man-close" aria-label="Chiudi">${ic('x', 20)}</button></div>
    <label class="field"><span>Cerca</span><input id="manQ" type="search" value="${esc(manQ)}" placeholder="Nome del prodotto" autocomplete="off"></label><div id="manRes">${manResHtml()}</div></div>`;
  o.hidden = false;
}
/* ---- distanze: quale intervento è più vicino a me (posizione del telefono + indirizzi dei lavori del giorno) ----
   indirizzi -> coordinate: Geoapify se la chiave è nel file, altrimenti Nominatim (OpenStreetMap); i risultati restano nella memoria del telefono.
   distanze e tempi in auto: OSRM (OpenStreetMap); se non risponde, distanza in linea d'aria. La posizione non viene salvata. */
let lastNet = 0, distMap = {}, distBusy = false, distKey = '', distMsg = '';
const nearKey = a => String(a || '').toLowerCase().replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
const geoGet = k => { try { return JSON.parse(localStorage.getItem('geo1:' + k) || 'null'); } catch(e) { return null; } };
const geoSet = (k, v) => { try { localStorage.setItem('geo1:' + k, JSON.stringify(v)); } catch(e){} };
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function geoFetch(q){
  if (gKeyOk()) {
    const p = new URLSearchParams({text: q, lang: 'it', filter: 'countrycode:it', limit: '1', apiKey: GEOAPIFY_API_KEY});
    const r = await fetch('https://api.geoapify.com/v1/geocode/search?' + p.toString()); if (!r.ok) return null;
    const d = await r.json(), f = d.features && d.features[0]; return f && f.properties ? {la: Number(f.properties.lat), lo: Number(f.properties.lon)} : null;
  }
  const p = new URLSearchParams({format: 'jsonv2', limit: '1', countrycodes: 'it', 'accept-language': 'it', q});
  const r = await fetch('https://nominatim.openstreetmap.org/search?' + p.toString()); if (!r.ok) return null;
  const d = await r.json(); return d && d[0] ? {la: Number(d[0].lat), lo: Number(d[0].lon)} : null;
}
async function geoNet(q){
  const w = lastNet + 1100 - Date.now(); if (w > 0) await sleep(w);
  try { return await geoFetch(q); } catch(e) { return null; } finally { lastNet = Date.now(); }
}
async function geoJob(j){
  const full = nearKey(j.via); if (!full) return null;
  const hit = geoGet(full); if (hit) return hit;
  let r = await geoNet(full), ap = false;
  if (!r) { const parts = String(j.via).split(',').map(x => x.trim()).filter(Boolean), city = nearKey(parts[parts.length - 1]).replace(/^\d{5}\s+/, ''); if (city && city !== full) { r = await geoNet(city); ap = !!r; } }
  if (!r || !isFinite(r.la) || !isFinite(r.lo)) return null;
  const v = {la: r.la, lo: r.lo, ap}; geoSet(full, v); return v;
}
const hav = (a, b) => { const rad = x => x * Math.PI / 180, dLa = rad(b.la - a.la), dLo = rad(b.lo - a.lo), s = Math.sin(dLa / 2) ** 2 + Math.cos(rad(a.la)) * Math.cos(rad(b.la)) * Math.sin(dLo / 2) ** 2; return 12742 * Math.asin(Math.sqrt(s)); };
async function roadDist(me, pts){
  try {
    const c = [me].concat(pts).map(p => p.lo.toFixed(5) + ',' + p.la.toFixed(5)).join(';'), ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 12000);
    const r = await fetch('https://router.project-osrm.org/table/v1/driving/' + c + '?sources=0&annotations=distance,duration', {signal: ctl.signal}); clearTimeout(to);
    if (!r.ok) return null; const d = await r.json(); if (d.code !== 'Ok' || !d.distances || !d.distances[0]) return null;
    return pts.map((_, i) => { const m = d.distances[0][i + 1], s = d.durations && d.durations[0] ? d.durations[0][i + 1] : null; return m == null ? null : {km: m / 1000, min: s == null ? null : Math.max(1, Math.round(s / 60))}; });
  } catch(e) { return null; }
}
const getPos = () => new Promise((ok, ko) => { if (!navigator.geolocation) { ko({code: 0}); return; } navigator.geolocation.getCurrentPosition(p => ok({la: p.coords.latitude, lo: p.coords.longitude}), ko, {enableHighAccuracy: true, timeout: 20000, maximumAge: 30000}); });
const fkm = k => (k < 10 ? k.toFixed(1) : String(Math.round(k))).replace('.', ',') + ' km';
const distAuto = () => { try { return localStorage.getItem('dist-auto') === '1'; } catch(e) { return false; } };
const distNearest = () => { const k = Object.keys(distMap); if (k.length < 2) return ''; return k.reduce((a, b) => distMap[b].km < distMap[a].km ? b : a); };
async function distRun(){
  if (distBusy) return; distBusy = true; distKey = date;
  const upd = m => { distMsg = m; render(); };
  try {
    const open = jobs.filter(j => j.data === date && !isClosed(stOf(j)));
    if (!open.length) { distMap = {}; return; }
    upd('Cerco la tua posizione…');
    let me; try { me = await getPos(); } catch(e) { distMap = {}; upd(e && e.code === 1 ? 'Posizione non consentita: attivala per questo sito nelle impostazioni del browser.' : 'Non riesco a leggere la posizione: controlla che il GPS sia acceso.'); return; }
    try { localStorage.setItem('dist-auto', '1'); } catch(e){}
    const found = [], miss = [];
    for (let i = 0; i < open.length; i++) { upd('Calcolo le distanze… (' + (i + 1) + ' di ' + open.length + ')'); const g = await geoJob(open[i]); if (g) found.push({j: open[i], g}); else miss.push(open[i]); }
    const road = found.length ? await roadDist(me, found.map(x => x.g)) : null, m = {};
    found.forEach((x, i) => { const rd = road && road[i]; m[x.j.id] = {km: rd ? rd.km : hav(me, x.g), min: rd ? rd.min : null, ap: !!x.g.ap}; });
    distMap = m;
    distMsg = 'Distanze da dove ti trovavi alle ' + new Date().toLocaleTimeString('it-IT', {hour: '2-digit', minute: '2-digit'}) + (road || !found.length ? '' : ' (in linea d’aria)') + (miss.length ? '. Indirizzo non trovato: ' + miss.map(j => j.cliente).join(', ') : '');
    render();
  } catch(e) { distMsg = 'Non sono riuscito a calcolare le distanze. Riprova tra poco.'; render(); }
  finally { distBusy = false; }
}
/* città ricavata dall'indirizzo ("Via X, 5, Città (AP)"): i lavoratori non vedono l'anagrafica */
function cittaOf(j){
  const parts = String(j.via || '').split(',').map(x => x.trim()).filter(Boolean); if (!parts.length) return '';
  let c = parts[parts.length - 1].replace(/\(\s*[A-Za-z]{2}\s*\)\s*$/, '').replace(/^\d{5}\s+/, '').trim();
  if (/^\d+\s*[a-z]?(\/\d+)?$/i.test(c)) return '';
  if (parts.length === 1 && /^(via|viale|v\.le|piazza|p\.zza|largo|corso|c\.?\s?da|contrada|strada|loc\.?|localit|vicolo|borgo)\b/i.test(c)) return '';
  return c;
}
/* via e numero civico: l'indirizzo senza la città */
function viaOf(j){
  const parts = String(j.via || '').split(',').map(x => x.trim()).filter(Boolean); if (!parts.length) return '';
  return cittaOf(j) ? parts.slice(0, -1).join(', ') : parts.join(', ');
}
function wRow(j){
  const st = stOf(j), c = cittaOf(j), sv = viaOf(j);
  return `<button type="button" class="w-row st-${st}" data-act="w-open" data-id="${esc(j.id)}"><span><strong>${esc(j.cliente)}</strong>${isUrg(j) && !isClosed(st) ? ' ' + tagsOf(j) : ''}${sv ? `<small>${esc(sv)}</small>` : ''}${c ? `<small>${esc(c)}</small>` : ''}</span>${distMap[j.id] ? `<span style="text-align:right;flex:none"><b>${distMap[j.id].ap ? '~' : ''}${fkm(distMap[j.id].km)}</b>${distMap[j.id].min != null ? `<small>${distMap[j.id].min} min</small>` : ''}${j.id === distNearest() ? '<small class="stat st-fatto">più vicino</small>' : ''}</span>` : ''}<span class="stat st-${st}">${STATI[st]}</span><span class="w-go" aria-hidden="true">›</span></button>`;
}
let wOpenId = null;
function wSheetHtml(j){
  const st = stOf(j), href = mapsHref(j);
  return `<div class="sheet" role="dialog" aria-modal="true" aria-label="Intervento">
    <div class="sheet-head"><div><p class="eyebrow">${esc(j.tipo || 'Intervento')}${j.durata ? ' · ' + esc(fmtDur(j.durata)) : ''}</p><h2>${esc(j.cliente)}</h2>${isUrg(j) ? `<div style="margin-top:6px">${tagsOf(j)}</div>` : ''}</div>
      <button class="icon-btn" data-act="w-close" aria-label="Chiudi">${ic('x', 20)}</button></div>
    ${wStatoHtml(j, st)}
    ${wMatOpen(j) ? '' : wMatHtml(j)}
    ${j.via ? `<p class="line" style="margin:12px 0 0">${ic('pin', 16)}<span>${esc(j.via)}</span></p>` : ''}
    ${j.automazione ? `<p class="line" style="margin:6px 0 0"><b>Impianto:</b>&nbsp;${esc(j.automazione)}</p>` : ''}
    ${j.automazione2 ? `<p class="line" style="margin:6px 0 0"><b>Impianto 2:</b>&nbsp;${esc(j.automazione2)}</p>` : ''}
    ${j.amministratore ? `<p class="line" style="margin:6px 0 0"><b>Amministratore:</b>&nbsp;${esc(j.amministratore)}</p>` : ''}
    ${j.descrizione ? `<p class="desc" style="margin:10px 0">${esc(j.descrizione)}</p>` : ''}
    ${j.notePrec ? `<div class="wnote-sent" style="margin:10px 0"><span class="fl">Note dei giorni precedenti</span><p>${esc(j.notePrec)}</p></div>` : ''}
    <div class="job-actions">${telBtns(j.telefono, 'btn', 16)}
      ${href ? `<a class="btn" href="${esc(href)}" target="_blank" rel="noopener">${ic('pin', 16)}Mappa</a>` : ''}</div>
    ${usingDb ? docStrip(j, {add: false, del: false}) : ''}
    ${usingDb ? fotoStrip(j, {add: true, del: true}) : ''}
  </div>`;
}
function wSheetRender(){
  let o = $('#wOverlay');
  const j = wOpenId ? jobs.find(x => x.id === wOpenId) : null;
  if (!j) { wOpenId = null; if (o) { o.hidden = true; o.innerHTML = ''; } return; }
  if (!o) { o = document.createElement('div'); o.id = 'wOverlay'; o.className = 'overlay'; document.body.insertBefore(o, document.body.firstChild); }
  const was = !o.hidden, old = o.querySelector('.sheet'), sc = old ? old.scrollTop : 0;
  const vals = {}; o.querySelectorAll('textarea').forEach(n => { vals[n.dataset.causale ? 'c' : 'n'] = n.value; });
  const a = document.activeElement, fk = a && o.contains(a) && a.tagName === 'TEXTAREA' ? (a.dataset.causale ? 'c' : 'n') : '', fs = fk ? a.selectionStart : 0, fe = fk ? a.selectionEnd : 0;
  o.classList.toggle('w-sheet-re', was);
  const wmk = wmFocusKeep(o);
  o.innerHTML = wSheetHtml(j); o.hidden = false; wmk();
  o.querySelectorAll('textarea').forEach(n => { const k = n.dataset.causale ? 'c' : 'n'; if (vals[k] !== undefined) n.value = vals[k]; });
  const s = o.querySelector('.sheet'); if (s) s.scrollTop = sc;
  if (fk) { const n = o.querySelector(fk === 'c' ? 'textarea[data-causale]' : 'textarea[data-wnote]'); if (n) { n.focus({preventScroll: true}); try { n.setSelectionRange(fs, fe); } catch(e){} } }
}
function wCard(j){
  const st = stOf(j), href = mapsHref(j);
  return `<article class="w-job st-${st}" data-id="${esc(j.id)}">
    <h3>${esc(j.tipo || 'Intervento')}${j.durata ? ` <span class="muted">· ${esc(fmtDur(j.durata))}</span>` : ''} ${tagsOf(j)}</h3>
    <p class="w-cli"><strong>${esc(j.cliente)}</strong></p>
    <p class="line">${ic('pin', 16)}<span>${esc(j.via)}</span></p>
    ${j.descrizione ? `<p class="desc">${esc(j.descrizione)}</p>` : ''}
    <div class="job-actions">${telBtns(j.telefono, 'btn', 16)}
      ${href ? `<a class="btn" href="${esc(href)}" target="_blank" rel="noopener">${ic('pin', 16)}Mappa</a>` : ''}</div>
    ${wStatoHtml(j, st)}
    ${usingDb ? fotoStrip(j, {add: true, del: true}) : ''}
    ${usingDb ? docStrip(j, {add: false, del: false}) : ''}
  </article>`;
}
function viewOggi(){
  const day = jobs.filter(j => j.data === date).sort(byFasciaPrio);
  const done = day.filter(j => stOf(j) === 'fatto').length;
  const w = workers[0];
  let h = `<div class="pagehead"><div><h2>${w ? 'Ciao ' + esc(String(w.nome).split(' ')[0]) : 'I tuoi interventi'}</h2><p class="sub">${esc(fmtLong(date))}</p></div>${dateBar()}</div>
    <div class="statline"><span><b>${day.length}</b>${day.length === 1 ? 'intervento' : 'interventi'}</span><span><b>${done}</b>completati</span></div>`;
  const haOpen = day.some(j => !isClosed(stOf(j)));
  if (haOpen) {
    h += `<div class="job-actions" style="margin:0 0 8px"><button class="btn small" data-act="dist-run">${ic('pin', 14)}${Object.keys(distMap).length ? 'Aggiorna distanze' : 'Mostra distanze da me'}</button></div>${distMsg ? `<p class="muted" style="margin:0 0 10px">${esc(distMsg)}</p>` : ''}`;
    if (distAuto() && !distBusy && distKey !== date) setTimeout(distRun, 0);
  }
  if (!day.length) return h + `<div class="empty"><h3>Nessun intervento per questa giornata</h3><p>Quando te ne assegnano uno, lo trovi qui.</p></div>`;
  let last = null;
  day.forEach(j => {
    const f = fasciaOf(j);
    if (f !== last) { h += `<div class="fgroup w-group">${esc(FASCIA_LABEL[f] || 'Senza fascia')}</div>`; last = f; }
    h += wRow(j);
  });
  return h;
}
function renderWorkerApp(){
  $('#menu').innerHTML = `<button role="tab" aria-selected="true" data-act="go" data-view="oggi">${ic('wrench', 18)}I miei interventi</button><button role="tab" aria-selected="false" data-act="man-open">${ic('bookopen', 18)}Manuali</button>${workers[0] && workers[0].ripara ? `<button role="tab" aria-selected="false" data-act="rip-open">${ic('engine', 18)}Motori${rips.filter(r => !r.consegnato && ripState(r) === 'ricevuto').length ? ' (' + rips.filter(r => !r.consegnato && ripState(r) === 'ricevuto').length + ')' : ''}</button>` : ''}${workers[0] && workers[0].riparaC ? `<button role="tab" aria-selected="false" data-act="cen-open">${ic('zap', 18)}Centraline${cens.filter(r => !r.consegnato && ripState(r) === 'ricevuto').length ? ' (' + cens.filter(r => !r.consegnato && ripState(r) === 'ricevuto').length + ')' : ''}</button>` : ''}${workers[0] && workers[0].ripara ? `<button role="tab" aria-selected="false" data-act="mul-wopen">${ic('forklift', 18)}Muletti</button>` : ''}`;
  $('#overlay').hidden = true;
  fotoSubWorker();
  const a = document.activeElement, kAttr = a && a.dataset ? (a.dataset.wnote ? 'wnote' : a.dataset.causale ? 'causale' : a.dataset.matq ? 'matq' : a.dataset.matser ? 'matser' : '') : '';
  const keep = kAttr ? {id: a.dataset.id, v: a.value, s: a.selectionStart, e: a.selectionEnd} : null;
  const cz = {}; document.querySelectorAll('textarea[data-causale]').forEach(n => { cz[n.dataset.id] = n.value; });
  $('#app').innerHTML = viewOggi();
  wSheetRender();
  cpSync();
  manRender();
  ripWRender();
  cenWRender();
  mulWRender();
  Object.keys(cz).forEach(k => { const n = document.querySelector('textarea[data-causale][data-id="' + k + '"]'); if (n) n.value = cz[k]; });
  if (keep) { const n = document.querySelector('textarea[data-' + kAttr + '][data-id="' + keep.id + '"]'); if (n) { n.value = keep.v; n.focus({preventScroll: true}); try { n.setSelectionRange(keep.s, keep.e); } catch(e){} } }
}

/* ---- gestione utenti (solo titolare) ---- */
let pendingUsersCount = 0;
const pendingUsers = () => pendingUsersCount;
function viewUtenti(){
  const list = utenti.slice().sort((a, b) => ((a.ruolo ? 1 : 0) - (b.ruolo ? 1 : 0)) || String(a.email || '').localeCompare(String(b.email || '')));
  const wopts = '<option value="">Scegli il lavoratore…</option>' + sortedWorkers().map(w => `<option value="__ID__">${esc(w.nome)}</option>`).join('');
  const roles = [['', 'In attesa'], ['titolare', 'Titolare'], ['ufficio', 'Ufficio'], ['lavoratore', 'Lavoratore'], ['disattivato', 'Disattivato']];
  return `<div class="pagehead"><div><h2>Utenti e permessi</h2><p class="sub">Chi può accedere e con quale ruolo</p></div></div>
    <div class="panel">${list.length ? `<div class="rows">` + list.map(u => {
      const self = me && u.uid === me.uid, r = u.ruolo || '';
      return `<div class="row ${r ? '' : 'st-in_corso'}"><div class="row-main"><strong>${esc(u.email || '—')}</strong>${self ? ' <span class="tag type">Tu</span>' : ''}${r ? '' : ' <span class="tag late">In attesa</span>'}
        <small>Registrato il ${esc(dmy(u.creato))}</small></div>
        <div class="user-ctl"><label class="field"><span>Ruolo</span><select data-act="u-ruolo" data-uid="${esc(u.uid)}"${self ? ' disabled' : ''}>${opts(roles, r)}</select></label>
        ${r === 'lavoratore' ? `<label class="field"><span>Collegato a</span><select data-act="u-worker" data-uid="${esc(u.uid)}">${sortedWorkers().length ? '<option value="">Scegli il lavoratore…</option>' + sortedWorkers().map(w => `<option value="${esc(w.id)}"${w.id === u.workerId ? ' selected' : ''}>${esc(w.nome)}</option>`).join('') : '<option value="">Prima inserisci i lavoratori</option>'}</select></label>` : ''}</div></div>`;
    }).join('') + `</div>` : '<p class="muted">Nessun utente registrato.</p>'}</div>
    <div class="panel"><h2 class="panel-title">Come funzionano i ruoli</h2>
      <p class="muted"><b>Titolare</b>: vede e fa tutto, compresa la gestione degli utenti. <b>Ufficio</b>: lavori, anagrafica e pre-fatture. <b>Lavoratore</b>: vede solo i propri interventi, cambia lo stato e lascia una nota; non vede prezzi né dati fiscali dei clienti. Chi si registra resta «in attesa» finché non gli assegni un ruolo.</p></div>`;
}
async function setUserRole(uid, ruolo){
  try {
    const patch = {ruolo};
    if (ruolo !== 'lavoratore') patch.workerId = '';
    await fb.updateDoc(fb.doc(fb.db, 'utenti', uid), patch);
    toast('Ruolo aggiornato.');
  } catch(e) { toast('Non sono riuscito a salvare il ruolo.'); }
}
async function setUserWorker(uid, workerId){
  try { await fb.updateDoc(fb.doc(fb.db, 'utenti', uid), {workerId}); toast('Collegamento salvato.'); }
  catch(e) { toast('Non sono riuscito a salvare il collegamento.'); }
}

/* ---- migrazione dei dati salvati nel browser ---- */
function localMig(){
  try {
    if (role !== 'titolare' || migHidden || localStorage.getItem('gest-migrato') === '1') return null;
    const o = JSON.parse(localStorage.getItem(LS) || 'null');
    return o && ((o.jobs || []).length + (o.workers || []).length + (o.clienti || []).length) ? o : null;
  } catch(e) { return null; }
}
function migraLocale(){
  const o = localMig(); if (!o) return;
  importData({app: 'gestionale-interventi', lavoratori: o.workers, interventi: o.jobs, tipi: o.tipi, clienti: o.clienti, prefatture: o.prefatture, azienda: o.azienda});
  try { localStorage.setItem('gest-migrato', '1'); } catch(e){}
  render();
}
function setSync(s){
  const el = $('#sync'); if (!el) return;
  const r = ROLE_LABEL[role] && role ? ' · ' + ROLE_LABEL[role] : '';
  el.dataset.s = s === 'online' ? 'online' : s === 'local' ? 'local' : 'pending';
  el.textContent = s === 'online' ? 'Online' + r : s === 'local' ? 'Senza rete: salvo appena torna' + r : (me ? 'Collegamento…' : 'Accesso');
  el.title = me && me.email ? me.email : '';
}
function persist(coll, item){ if (usingDb && coll === 'interventi') docsFollow(item); if (usingDb) enqueue(coll + '/' + item.id, () => fbWrite(coll, item)); }
function unpersist(coll, id){ if (usingDb) enqueue(coll + '/' + id, () => fbRemove(coll, id)); }

