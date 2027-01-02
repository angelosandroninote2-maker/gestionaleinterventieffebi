/* Parco impianti (v68): ogni automazione è una scheda impianto DENTRO il cliente (clienti.impianti, copia locale: zero letture in più).
   Pagina «Impianti» in Officina, scheda laterale, modulo unico (pagina, Anagrafica, Carica lavori), riassunto copiato nell'intervento
   per il lavoratore, proposte dalla scheda dell'intervento, ultimi interventi e manutenzioni aggiornati da soli. */
'use strict';
/* ---------- costanti (facili da cambiare) ---------- */
const IMP_DAL = '2026-12-20';          // le proposte valgono solo per gli interventi creati da questo giorno (v68) in poi
const IMP_PASSO = 30, IMP_MAX = 50, IMP_MAX_FOTO = 12;
const IMP_ACC = [['fot', 'Fotocellule'], ['lam', 'Lampeggiante'], ['cos', 'Coste'], ['ric', 'Ricevente'], ['sel', 'Selettore']];
const IMP_STATI = {attivo: 'Attivo', sostituito: 'Sostituito', dismesso: 'Dismesso'};
const IMP_MANUT = [['', 'Nessun contratto'], ['trimestrale', 'Trimestrale'], ['semestrale', 'Semestrale'], ['annuale', 'Annuale']];
const IMP_MESI = {trimestrale: 3, semestrale: 6, annuale: 12};
/* vecchi valori dei condomini (prima del v68) → voci di AUTOMAZIONI */
const IMP_VECCHI = {scorrevole: 'CANCELLO SCORREVOLE', battente: 'CANCELLO AD ANTE BATTENTE', sbarra: 'SBARRA', basculante: 'PORTONE SEZIONALE', pedonale: 'CANCELLO', tapparelle: 'TAPPARELLA', altro: ''};
/* riconoscimento di motore e centrale nel materiale usato (parole nella descrizione, maiuscole e senza accenti) */
const IMP_PAROLE_MOTORE = ['MOTORE', 'MOTORIDUTTORE', 'ATTUATORE', 'KIT', 'DEIMOS', 'ARES', 'ICARO', 'PHOBOS', 'IXENGO', 'ELIXO'];
const IMP_PAROLE_CENTRALE = ['CENTRALE', 'CENTRALINA', 'QUADRO', 'SCHEDA', 'THALIA', 'ALCOR'];
/* accessori riconosciuti nel materiale (v69): si aggiungono da soli all'impianto, mai tolti. Il telecomando NON è un accessorio dell'impianto. */
const IMP_ACC_PAROLE = {
  fot: ['FOTOCELLUL', 'FOTOCELL', 'COPPIA FOTO'],
  lam: ['LAMPEGG'],
  cos: ['COSTA', 'COSTE', 'BORDO SENSIB'],
  ric: ['RICEVENTE', 'RICEVITORE'],
  sel: ['SELETTORE', 'TASTIERA', 'CHIAVE']
};
const IMP_ACC_NO = ['TELECOMAND'];
/* mai motore/centrale: tutti gli accessori (così «KIT FOTOCELLULE» resta un accessorio) + telecomandi e minuteria */
const IMP_PAROLE_NO = [].concat(...Object.values(IMP_ACC_PAROLE), IMP_ACC_NO, ['BATTERI', 'CREMAGLIERA', 'STAFFA']);
const IMP_CHIP = [['', 'Tutti i tipi'], ['scor', 'Scorrevoli'], ['batt', 'Battenti'], ['sbar', 'Sbarre'], ['serr', 'Serrande/Portoni'], ['altri', 'Altri']];
const impChipOk = (k, tipo) => { const t = String(tipo || '');
  const m = {scor: /SCORREVOL/, batt: /ANTE|BATTENT/, sbar: /SBARR/, serr: /SERRANDA|PORTONE|BASCULANT|PORTA RAPIDA/};
  if (!k) return true; if (k === 'altri') return !Object.values(m).some(r => r.test(t)); return m[k].test(t); };

/* ---------- dati ---------- */
function impTipoNorm(v){
  const s = String(v == null ? '' : v).trim();
  if (Object.prototype.hasOwnProperty.call(IMP_VECCHI, s.toLowerCase())) return IMP_VECCHI[s.toLowerCase()];
  return autoNorm(s);
}
const impCache = new WeakMap();
/* copia «pulita» di un impianto salvato (tipo convertito, stato, liste): NON va modificata, è condivisa */
function impPulito(i){
  if (!i || typeof i !== 'object') return null;
  let o = impCache.get(i); if (o) return o;
  o = Object.assign({}, i, {tipo: impTipoNorm(i.tipo), stato: IMP_STATI[i.stato] ? i.stato : 'attivo', daNoi: !!i.daNoi,
    acc: Array.isArray(i.acc) ? i.acc.filter(a => IMP_ACC.some(x => x[0] === a)) : [],
    comp: Array.isArray(i.comp) ? i.comp.slice(0, 20) : [], ultimi: Array.isArray(i.ultimi) ? i.ultimi.slice(0, 5) : []});
  o.accMod = impAccModPulito(i.accMod, o.acc);
  impCache.set(i, o); return o;
}
/* modello degli accessori (v70): {fot: 'BFT THEA A15', …}, solo chiavi di IMP_ACC, solo testi non vuoti (max 80), solo accessori presenti */
function impAccModPulito(m, acc){
  const out = {};
  if (!m || typeof m !== 'object') return out;
  IMP_ACC.forEach(([k]) => { const v = typeof m[k] === 'string' ? m[k].trim().slice(0, 80) : ''; if (v && (acc || []).includes(k)) out[k] = v; });
  return out;
}
/* tutti gli impianti dai clienti in memoria, ognuno con il suo cliente */
function impTutti(){
  const out = [];
  clienti.forEach(c => { if (Array.isArray(c.impianti)) c.impianti.forEach(i => { const p = impPulito(i); if (p && p.id) out.push({imp: p, c}); }); });
  return out;
}
function impById(id){
  if (!id) return null;
  for (const c of clienti) { if (!Array.isArray(c.impianti)) continue; const i = c.impianti.find(x => x && x.id === id); if (i) return {imp: impPulito(i), c}; }
  return null;
}
const impDelCliente = cid => { const c = clienteById(cid); return c && Array.isArray(c.impianti) ? c.impianti.map(impPulito).filter(i => i && i.id) : []; };
const impNome = imp => [imp.tipo || 'Impianto', imp.posizione].filter(Boolean).join(' – ');
const impMotore = imp => imp.motD || imp.marca || '';
const impEtichetta = imp => [imp.codice, impNome(imp)].filter(Boolean).join(' · ');
const impMeseAnno = d => { const m = /^(\d{4})-(\d{2})/.exec(d || ''); return m ? m[2] + '/' + m[1] : ''; };
const impVia = (imp, c) => imp.via || (c ? indirizzoCliente(c) : '');
const impMapsHref = (imp, c) => { const m = String(imp.maps || '').trim(); if (/^https?:\/\//i.test(m)) return m; const q = m || impVia(imp, c); return q ? genMapsLink(q) : ''; };
const impCod = n => 'IMP-' + String(n).padStart(5, '0');
const impCodNum = s => { const m = /^IMP-(\d+)$/.exec(s || ''); return m ? Number(m[1]) : 0; };
const impDataOk = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '') ? s : '';
function impAddMesi(d, n){
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d || ''); if (!m) return '';
  const x = new Date(+m[1], +m[2] - 1 + n, 1), ult = new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate();
  x.setDate(Math.min(+m[3], ult)); return iso(x);
}
/* prossima manutenzione: quella scritta a mano vince, altrimenti ultima + 3/6/12 mesi */
function impProssima(imp){
  if (!imp) return '';
  if (impDataOk(imp.prossima)) return imp.prossima;
  const n = IMP_MESI[imp.manut];
  return n && impDataOk(imp.ultima) ? impAddMesi(imp.ultima, n) : '';
}
/* manutenzioni scadute o entro 30 giorni (impianti attivi), dalla più vecchia */
function impManutList(){
  const oggi = todayISO(), tra30 = iso(new Date(Date.now() + 30 * 864e5));
  return impTutti().filter(r => r.imp.stato === 'attivo').map(r => Object.assign({p: impProssima(r.imp)}, r)).filter(r => r.p && r.p <= tra30)
    .map(r => Object.assign(r, {scad: r.p < oggi})).sort((a, b) => a.p < b.p ? -1 : a.p > b.p ? 1 : 0);
}
function impBadge(){ if (!canWrite) return ''; const n = impManutList().filter(r => r.scad).length; return n ? `<span class="pill bad" title="Manutenzioni scadute">${n}</span>` : ''; }
/* riassunto copiato nell'intervento (il lavoratore non legge i clienti). Mai prezzi, mai garanzia. */
function impRiass(imp){
  if (!imp) return null;
  const r = {c: imp.codice || '', n: impNome(imp), m: impMotore(imp), i: impMeseAnno(imp.installato), s: imp.seriale || '', t: String(imp.note || '').slice(0, 200),
    ce: String(imp.centralina || '').slice(0, 80), a: impAccTesto(imp).slice(0, 300),
    u: (imp.ultimi || []).slice(0, 3).map(u => ({d: u.data || '', t: u.tipo || '', n: u.nota || ''}))};
  Object.keys(r).forEach(k => { if (r[k] === '' || (Array.isArray(r[k]) && !r[k].length)) delete r[k]; });
  return r;
}
/* accessori con il modello (v70), nell'ordine Fotocellule, Lampeggiante, Coste, Ricevente, Selettore, poi «altro» */
function impAccVoci(imp, sep){
  const m = impAccModPulito(imp.accMod, imp.acc);
  return IMP_ACC.filter(([k]) => (imp.acc || []).includes(k)).map(([k, l]) => m[k] ? l + sep + m[k] : l)
    .concat(String(imp.accAltro || '').trim() ? [String(imp.accAltro).trim()] : []);
}
/* testo per il lavoratore (campo «a»): voci separate da virgole come prima del v70 (così i riassunti già scritti non cambiano
   e non partono scritture); le virgole DENTRO un modello diventano spazi, così le etichette restano giuste. */
const impAccTesto = imp => { const m = impAccModPulito(imp.accMod, imp.acc);
  return impAccVoci(Object.assign({}, imp, {accMod: Object.keys(m).reduce((o, k) => { o[k] = m[k].replace(/\s*,\s*/g, ' ').trim(); return o; }, {})}), ' · ').join(', '); };
const impAccEtichette = a => String(a || '').split(',').map(x => x.trim()).filter(Boolean);
/* confronto dei riassunti senza badare all'ordine dei campi (Firestore non lo conserva) */
const impSig = o => JSON.stringify(o == null ? null : o, (k, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.keys(v).sort().reduce((a, x) => { a[x] = v[x]; return a; }, {}) : v);
/* allineamento (v69, all'avvio dell'ufficio con impSyncChiusi): riassunti degli interventi APERTI ricalcolati dalla copia locale,
   scritti solo se cambiano. Nessuna lettura in più. */
function impAllineaAperti(){
  if (!canWrite) return 0;
  let n = 0;
  jobs.forEach(j => {
    if (!j || j.rip || j.mul || isClosed(stOf(j))) return;
    let ch = false;
    [['impiantoId', 'imp'], ['impiantoId2', 'imp2']].forEach(([k, s]) => {
      if (!j[k]) return; const r = impById(j[k]); if (!r) return;
      const x = impRiass(r.imp); if (impSig(j[s]) !== impSig(x)) { j[s] = x; ch = true; }
    });
    if (rhCambia(j)) ch = true;   // codice RH del cliente (v86), anche senza impianto
    if (ch) { persist('interventi', j); n++; }
  });
  return n;
}
/* riassunti di un intervento ricalcolati dalla copia locale (se l'impianto non si trova, resta quello di prima) */
function impRiassAgg(j){
  if (!canWrite || !j || j.rip || j.mul) return;
  [['impiantoId', 'imp'], ['impiantoId2', 'imp2']].forEach(([k, s]) => {
    if (!j[k]) { delete j[s]; return; }
    const r = impById(j[k]); if (r) j[s] = impRiass(r.imp);
  });
}
/* impianto modificato: aggiorna il riassunto degli interventi APERTI collegati (solo quelli in memoria) */
function impAggiornaJobs(id){
  const r = impById(id); if (!r) return;
  const s = impRiass(r.imp), js = impSig(s);
  jobs.forEach(j => {
    if (isClosed(stOf(j))) return;
    let ch = false;
    if (j.impiantoId === id && impSig(j.imp) !== js) { j.imp = s; ch = true; }
    if (j.impiantoId2 === id && impSig(j.imp2) !== js) { j.imp2 = s; ch = true; }
    if (ch) persist('interventi', j);
  });
}
/* codici IMP-00001 dal contatore impostazioni/contatoreImpianti {n} (transazione: due uffici non prendono lo stesso numero) */
async function impNuoviCodici(n){
  if (!n) return [];
  if (!usingDb || !fb) { const max = impTutti().reduce((m, r) => Math.max(m, impCodNum(r.imp.codice)), 0); return Array.from({length: n}, (_, k) => impCod(max + k + 1)); }
  try {
    return await fb.runTransaction(fb.db, async tx => {
      const ref = fb.doc(fb.db, 'impostazioni', 'contatoreImpianti'), s = await tx.get(ref);
      const cur = s.exists() ? (Number(s.data().n) || 0) : 0;
      tx.set(ref, {id: 'contatoreImpianti', n: cur + n});
      return Array.from({length: n}, (_, k) => impCod(cur + k + 1));
    });
  } catch(e) { logErr('Codice impianto: ' + ((e && (e.code || e.message)) || e), 'impianti'); return null; }
}
async function impNuovoCodice(){ const l = await impNuoviCodici(1); return l && l.length ? l[0] : ''; }
/* salva un impianto: scrittura dei soli impianti del cliente (+ agg, v72). Gli impianti del cliente senza codice lo ricevono adesso.
   La memoria si aggiorna subito; se il salvataggio non riesce si torna a com'era. */
async function impSalva(cid, imp){
  const c = clienteById(cid); if (!c) { toast('Cliente non trovato in anagrafica.'); return null; }
  const da = (Array.isArray(c.impianti) ? c.impianti : []).filter(x => x && x.id !== imp.id && !x.codice).length + (imp.codice ? 0 : 1);
  const cods = da ? (await impNuoviCodici(da)) || [] : [];
  if (da && !cods.length) toast('Codice dell’impianto non assegnato (serve la connessione): lo assegno al prossimo salvataggio.');
  const prev = Array.isArray(c.impianti) ? c.impianti : [];
  const list = prev.map(x => Object.assign({}, impPulito(x) || x));
  const nuovo = Object.assign({}, imp), i = list.findIndex(x => x.id === nuovo.id);
  if (i >= 0) list[i] = nuovo; else { if (list.length >= IMP_MAX) { toast('Questo cliente ha già ' + IMP_MAX + ' impianti: non posso aggiungerne altri.'); return null; } list.push(nuovo); }
  list.forEach(x => { if (!x.codice && cods.length) x.codice = cods.shift(); });
  c.impianti = list; clientiCacheSave();
  if (usingDb && fb) cliScriviCampi(c, ['impianti']).catch(e => {   // solo gli impianti: gli altri campi del cliente non si toccano (v72)
    if (c.impianti === list) { c.impianti = prev; clientiCacheSave(); }
    render(); toast(e && e.code === 'permission-denied' ? 'Impianto non salvato: permesso negato.' : 'Non sono riuscito a salvare l’impianto. Riprova.');
  });
  impAggiornaJobs(nuovo.id);
  return impPulito(nuovo);
}
/* ultimi interventi chiusi dell'impianto, il più recente primo, massimo 5 */
function impUltimiCon(l, j){
  const nota = String(j.noteLavoratore || j.descrizione || '').split('\n')[0].slice(0, 80);
  const out = (l || []).filter(u => u && u.jobId !== j.id).concat([{jobId: j.id, data: j.data || '', tipo: j.tipo || '', nota}]);
  return out.sort((a, b) => String(b.data).localeCompare(String(a.data))).slice(0, 5);
}
const impChiusoOk = j => !!j && !j.rip && !j.mul && isClosed(stOf(j)) && stOf(j) !== 'non_fatto';
const impManutJob = j => /manutenzion/i.test(j.tipo || '') && stOf(j) === 'fatto' && impDataOk(j.data);
/* interventi chiusi con impianto → «ultimi», manutenzione e (v69) componenti dal materiale. Una sola scrittura per cliente, e solo se
   qualcosa cambia davvero. Il materiale di un lavoro si guarda una volta sola: quando il lavoro entra negli «ultimi» dell'impianto. */
function impSyncChiusi(){
  if (!canWrite || (usingDb && !clientiLoaded)) return;
  impAllineaAperti();
  const perC = new Map();
  jobs.forEach(j => {
    if (!impChiusoOk(j)) return;
    [j.impiantoId, j.impiantoId2].filter(Boolean).forEach(id => {
      const r = impById(id); if (!r) return;
      let e = perC.get(r.c.id); if (!e) { e = {c: r.c, imp: {}}; perC.set(r.c.id, e); }
      const cur = e.imp[id] || (e.imp[id] = Object.assign({}, r.imp));
      if (!(cur.ultimi || []).some(u => u.jobId === j.id)) { cur.ultimi = impUltimiCon(cur.ultimi, j); if (id === j.impiantoId) impMatApplica(cur, j); }
      if (impManutJob(j) && (cur.ultima || '') < j.data) { cur.ultima = j.data; const n = IMP_MESI[cur.manut]; cur.prossima = n ? impAddMesi(j.data, n) : ''; }
    });
  });
  perC.forEach(e => {
    const c = e.c, prev = Array.isArray(c.impianti) ? c.impianti : [];
    let ch = false;
    const list = prev.map(x => { const p = impPulito(x), n = p && e.imp[p.id]; if (!n) return x;
      if (impSig(n) === impSig(p)) return x;
      ch = true; return n; });
    if (!ch) return;
    c.impianti = list; clientiCacheSave();
    Object.keys(e.imp).forEach(impAggiornaJobs);
    if (usingDb && fb) cliScriviCampi(c, ['impianti']).catch(err => { if (c.impianti === list) c.impianti = prev; logErr('Impianti: ultimi interventi non salvati (' + ((err && (err.code || err.message)) || err) + ')', 'impianti'); });
  });
}
/* installazioni fatte (dal v68) ancora senza impianto: avviso in Panoramica e filtro del Finder */
const impInstSenza = j => canWrite && !!j && !j.rip && !j.mul && stOf(j) === 'fatto' && /installazion/i.test(j.tipo || '') && !j.impiantoId && String(j.creato || '') >= IMP_DAL;
/* Finder: impianti con codice/matricola/posizione che contengono il testo */
function impFltIds(q){
  const s = norm(String(q || '').trim()); if (!s) return null;
  return new Set(impTutti().filter(r => norm([r.imp.codice, r.imp.seriale, r.imp.posizione].join(' ')).includes(s)).map(r => r.imp.id));
}
/* materiale dell'intervento: riconosce motore e centrale */
function impClassifica(d){
  const u = norm(d).toUpperCase();
  if (!u || IMP_PAROLE_NO.some(p => u.includes(p))) return '';
  if (IMP_PAROLE_CENTRALE.some(p => u.includes(p))) return 'centrale';
  if (IMP_PAROLE_MOTORE.some(p => u.includes(p))) return 'motore';
  return '';
}
function impMatTrova(j){
  const righe = matLines(j).map(x => ({c: x.c || '', d: x.d || ''})).concat(matOf(j.id).filter(m => !m.annullato && !m.motoreId).map(m => ({c: m.codice || '', d: m.descrizione || ''})));
  const out = {};
  righe.forEach(x => { const k = impClassifica(x.d); if (k && !out[k]) out[k] = x; });
  return out;
}
const impTxtMat = x => [x.d, x.c ? '(' + x.c + ')' : ''].filter(Boolean).join(' ');
/* accessori nel materiale dell'intervento (chiavi di IMP_ACC), telecomandi esclusi */
function impAccTrova(j){
  const righe = matLines(j).map(x => x.d || '').concat(matOf(j.id).filter(m => !m.annullato && !m.motoreId).map(m => m.descrizione || ''));
  const out = new Set();
  righe.forEach(d => { const u = norm(d).toUpperCase(); if (!u || IMP_ACC_NO.some(p => u.includes(p))) return;
    Object.keys(IMP_ACC_PAROLE).forEach(k => { if (IMP_ACC_PAROLE[k].some(p => u.includes(p))) out.add(k); }); });
  return IMP_ACC.map(x => x[0]).filter(k => out.has(k));
}
/* come impAccTrova, ma con la riga di materiale che ha fatto riconoscere ogni accessorio (v70): {fot: {d, c}, …} (la prima trovata) */
function impAccTrovaRighe(j){
  const righe = matLines(j).map(x => ({d: x.d || '', c: x.c || ''})).concat(matOf(j.id).filter(m => !m.annullato && !m.motoreId).map(m => ({d: m.descrizione || '', c: m.codice || ''})));
  const out = {};
  righe.forEach(x => { const u = norm(x.d).toUpperCase(); if (!u || IMP_ACC_NO.some(p => u.includes(p))) return;
    Object.keys(IMP_ACC_PAROLE).forEach(k => { if (!out[k] && IMP_ACC_PAROLE[k].some(p => u.includes(p))) out[k] = x; }); });
  return out;
}
/* modello degli accessori dal materiale: scritto solo dove manca (come la centralina) */
function impAccModDaJob(cur, j){
  const r = impAccTrovaRighe(j), m = Object.assign({}, cur.accMod && typeof cur.accMod === 'object' ? cur.accMod : {});
  let ch = false;
  Object.keys(r).forEach(k => { if ((cur.acc || []).includes(k) && !String(m[k] || '').trim()) { const t = impTxtMat(r[k]).slice(0, 80); if (t) { m[k] = t; ch = true; } } });
  if (ch) cur.accMod = impAccModPulito(m, cur.acc);
}
/* materiale di un lavoro chiuso → impianto (v69): accessori aggiunti (mai tolti); motore e centralina solo se il campo è vuoto
   (se è pieno e diverso resta la proposta «Aggiorna impianto?» da confermare in ufficio) */
function impMatApplica(cur, j){
  const acc = impAccTrova(j);
  if (acc.some(k => !(cur.acc || []).includes(k))) cur.acc = IMP_ACC.map(x => x[0]).filter(k => (cur.acc || []).includes(k) || acc.includes(k));
  impAccModDaJob(cur, j);
  const t = impMatTrova(j);
  if (t.motore && !cur.motC && !cur.motD && !cur.marca) { cur.motC = t.motore.c || ''; cur.motD = t.motore.d || t.motore.c || ''; }
  if (t.centrale && !String(cur.centralina || '').trim()) cur.centralina = impTxtMat(t.centrale).slice(0, 120);
}
/* differenze tra il materiale del lavoro e l'impianto registrato */
function impCambi(j, imp){
  const t = impMatTrova(j), out = [], fatto = k => (imp.comp || []).some(x => x.jobId === j.id && x.cosa === k);
  if (t.motore && !fatto('motore')) {
    const same = imp.motC && t.motore.c ? normCode(imp.motC) === normCode(t.motore.c) : norm(impMotore(imp)) === norm(t.motore.d);
    if (!same) out.push({cosa: 'motore', vecchio: [impMotore(imp), imp.motC ? '(' + imp.motC + ')' : ''].filter(Boolean).join(' ') || '—', nuovo: impTxtMat(t.motore), x: t.motore});
  }
  if (t.centrale && !fatto('centrale')) {
    const reg = norm(imp.centralina || ''), same = !!reg && (reg === norm(t.centrale.d) || (!!t.centrale.c && reg.includes(norm(t.centrale.c))));
    if (!same) out.push({cosa: 'centrale', vecchio: imp.centralina || '—', nuovo: impTxtMat(t.centrale), x: t.centrale});
  }
  return out;
}

/* ---------- stato della pagina ---------- */
const impS = {q: '', tipo: '', tutti: false, manut: false, lim: IMP_PASSO, pan: null, anim: false};
const impSto = {};            // id impianto → {stato, jobs, foto, targhe}: letto solo all'apertura della scheda
let impFormD = null;          // modulo aperto: {where: 'pan'|'ov', id, cid, imp, dal, slot, jobId, foto}
let impOv = null;             // finestra sopra le altre pagine: {mode: 'form'|'collega', ...}
const impNoProp = new Set();  // proposte «Aggiorna impianto?» scartate (solo in questa sessione)
function impReset(){ impS.manut = false; impS.pan = null; impFormD = null; impOvClose(); document.body.classList.remove('lab-lock'); }

function impLista(){
  const q = norm(impS.q.trim());
  if (impS.manut) return impManutList().filter(r => !q || norm(impCercaTxt(r)).includes(q));
  return impTutti().filter(r => (impS.tutti || r.imp.stato === 'attivo') && impChipOk(impS.tipo, r.imp.tipo) && (!q || q.split(/\s+/).every(w => norm(impCercaTxt(r)).includes(w))))
    .sort((a, b) => anaColl.compare(nomeCliente(a.c), nomeCliente(b.c)) || String(a.imp.codice || '').localeCompare(String(b.imp.codice || '')));
}
const impCercaTxt = r => [r.imp.codice, nomeCliente(r.c), impVia(r.imp, r.c), r.imp.seriale, r.imp.motD, r.imp.motC, r.imp.marca, r.imp.posizione, r.imp.tipo, r.imp.centralina, Object.values(r.imp.accMod || {}).join(' '), r.imp.accAltro].join(' ');
const impStCls = s => s === 'attivo' ? 'st-fatto' : s === 'dismesso' ? 'st-non_fatto' : 'st-da_completare';

/* ---------- pagina ---------- */
function viewImpianti(){
  document.body.classList.toggle('lab-lock', !!impS.pan);
  const loading = usingDb && !clientiLoaded, tutti = impTutti(), att = tutti.filter(r => r.imp.stato === 'attivo').length, nm = impManutList().length;
  const chip = (act, attr, on, label) => `<button type="button" class="lab-pill" data-act="${act}" ${attr} aria-pressed="${on}">${label}</button>`;
  const h = `<div class="imp-page">
  <div class="pagehead lab-head"><div><h2>Impianti</h2><p class="sub">Officina · ${loading ? 'caricamento…' : plural(att, 'impianto attivo', 'impianti attivi')}</p></div>
    <div class="lab-tools"><label class="lab-q"><span class="sr-only">Cerca impianto</span>${ic('search', 16)}<input id="impSearch" type="search" value="${esc(impS.q)}" placeholder="Codice, cliente, indirizzo, matricola, motore…" autocomplete="off"></label>
      <button class="btn primary" data-act="ipa-nuovo">${ic('plus', 16)}Nuovo impianto</button></div></div>
  <div class="imp-chips">
    <div class="lab-pills" role="group" aria-label="Tipo">${IMP_CHIP.map(([k, l]) => chip('ipa-tipo', `data-k="${k}"`, !impS.manut && impS.tipo === k, l)).join('')}</div>
    <div class="lab-pills" role="group" aria-label="Stato">${chip('ipa-stato', 'data-k="att"', !impS.manut && !impS.tutti, 'Attivi')}${chip('ipa-stato', 'data-k="tutti"', !impS.manut && impS.tutti, 'Tutti')}</div>
    ${chip('ipa-manut', '', impS.manut, '⏰ Manutenzioni in scadenza (' + nm + ')')}</div>
  <div id="impList">${loading ? '<div class="empty"><h3>Caricamento clienti…</h3><p>Gli impianti stanno dentro l’anagrafica: appena è pronta li vedi qui.</p></div>' : impListHtml()}</div>
  </div>${impPanHtml()}`;
  impS.anim = false;
  return h;
}
function impListHtml(){
  const list = impLista(), n = Math.min(list.length, impS.lim);
  if (!list.length) return `<div class="empty"><h3>${impS.manut ? 'Nessuna manutenzione in scadenza' : impTutti().length ? 'Nessun impianto trovato' : 'Nessun impianto ancora'}</h3><p>${impS.manut ? 'Qui compaiono le manutenzioni scadute o entro 30 giorni.' : impTutti().length ? 'Prova con meno parole o cambia i filtri.' : 'Premi «Nuovo impianto» o crealo da un intervento di installazione.'}</p></div>`;
  const more = `<div class="morebar"><small class="muted">Mostrati ${n} di ${list.length}</small>${list.length > IMP_PASSO ? `<span class="btnrow">${n < list.length ? `<button type="button" class="btn small" data-act="ipa-piu">Mostra altri ${Math.min(IMP_PASSO, list.length - n)}</button><button type="button" class="btn small ghost" data-act="ipa-tuttirighe">Tutti</button>` : `<button type="button" class="btn small ghost" data-act="ipa-meno">Mostra meno</button>`}</span>` : ''}</div>`;
  if (impS.manut) return `<div class="tbl-wrap"><table class="tbl imp-tbl"><thead><tr><th>Prossima</th><th>Impianto</th><th>Cliente</th><th>Indirizzo</th><th></th></tr></thead><tbody>` +
    list.slice(0, n).map(r => `<tr class="imp-tr" data-act="ipa-apri" data-id="${esc(r.imp.id)}"><td class="nowrap"><span class="tag ${r.scad ? 'late' : 'urgent'}">${r.scad ? 'Scaduta ' : ''}${esc(dmy(r.p))}</span></td>
      <td><b>${esc(r.imp.codice || '—')}</b> ${esc(impNome(r.imp))}</td><td>${esc(nomeCliente(r.c))}</td><td>${esc(impVia(r.imp, r.c))}</td>
      <td><button type="button" class="btn small" data-act="ipa-manlav" data-id="${esc(r.imp.id)}">${ic('plus', 14)}Crea lavoro</button></td></tr>`).join('') + `</tbody></table></div>` + more;
  return `<div class="tbl-wrap"><table class="tbl imp-tbl"><thead><tr><th>Codice</th><th>Impianto</th><th>Cliente</th><th>Indirizzo</th><th>Motore</th><th>Stato</th></tr></thead><tbody>` +
    list.slice(0, n).map(r => `<tr class="imp-tr" data-act="ipa-apri" data-id="${esc(r.imp.id)}"><td class="nowrap"><button type="button" class="linkbtn" data-act="ipa-apri" data-id="${esc(r.imp.id)}">${esc(r.imp.codice || '—')}</button></td>
      <td>${esc(impNome(r.imp))}</td><td>${esc(nomeCliente(r.c))}</td><td>${esc(impVia(r.imp, r.c))}</td><td>${esc(impMotore(r.imp) || '—')}</td>
      <td><span class="stat ${impStCls(r.imp.stato)}">${IMP_STATI[r.imp.stato]}</span></td></tr>`).join('') + `</tbody></table></div>` + more;
}
const impX = '<button type="button" class="icon-btn lab-x" data-act="ipa-chiudi" aria-label="Chiudi">' + ic('x', 20) + '</button>';
function impPanHtml(){
  const P = impS.pan; if (!P) return '';
  let body;
  if (P.mod) { if (!impFormD) { impS.pan = null; return ''; } body = impModHtml(); }
  else {
    const r = impById(P.id);
    if (!r) { if (usingDb && !clientiLoaded) body = `<div class="lab-ph"><div><h2 id="impPanT">Caricamento…</h2></div>${impX}</div>`; else { impS.pan = null; return ''; } }
    else body = impSchedaHtml(r.imp, r.c);
  }
  return `<div class="lab-ov imp-ov" id="impPan"><div class="lab-pan${impS.anim ? ' lab-in' : ''}" role="dialog" aria-modal="true" aria-labelledby="impPanT">${body}</div></div>`;
}
function impSchedaHtml(imp, c){
  const id = esc(imp.id), via = impVia(imp, c), href = impMapsHref(imp, c), st = impSto[imp.id];
  const li = (t, v) => `<div class="lab-li"><span>${t}</span><b>${v}</b></div>`;
  const acc = impAccVoci(imp, ' — ');
  const pros = impProssima(imp), scad = pros && pros < todayISO();
  const ph = f => `<div class="ph"><button class="ph-img" data-act="foto-open" aria-label="Apri la foto"><img src="${f.data}" alt="Foto dell’impianto"></button>${f.impiantoId ? `<button class="ph-x" data-act="ipa-fdel" data-fid="${esc(f.id)}" data-id="${id}" aria-label="Elimina la foto">${ic('x', 14)}</button>` : ''}</div>`;
  const foto = st ? st.foto.concat(st.targhe) : [];
  const wById = workerMap();
  const sto = !usingDb ? '<p class="muted lab-small">Lo storico si legge dall’archivio online.</p>' : !st || st.stato === 'load' ? '<p class="muted lab-small">Carico lo storico…</p>' : st.stato === 'err' ? `<p class="muted lab-small">Storico non letto. <button type="button" class="linkbtn" data-act="ipa-ricarica" data-id="${id}">Riprova</button></p>`
    : st.jobs.length ? `<div class="imp-sto">${st.jobs.map(j => `<button type="button" class="imp-sr" data-act="ipa-job" data-id="${esc(j.id)}" data-imp="${id}"><b>${esc(j.data ? dmy(j.data) : 'Da programmare')}</b><span>${esc(j.tipo || 'Intervento')} · ${esc((workerDi(j, wById) || {}).nome || 'Da assegnare')} · ${esc(STATI[stOf(j)])}</span>${(j.noteLavoratore || j.descrizione) ? `<small>${esc(String(j.noteLavoratore || j.descrizione).split('\n')[0].slice(0, 120))}</small>` : ''}</button>`).join('')}</div>`
    : '<p class="muted lab-small">Nessun intervento collegato a questo impianto.</p>';
  return `<div class="lab-ph"><div><p class="eyebrow">${esc(imp.codice || 'Codice non ancora assegnato')}</p><h2 id="impPanT">${esc(impNome(imp))}</h2><span class="stat ${impStCls(imp.stato)}">${IMP_STATI[imp.stato]}</span></div>${impX}</div>
  <div class="lab-pb">
    <div class="imp-acts"><button type="button" class="btn" data-act="ipa-mod" data-id="${id}">${ic('edit', 16)}Modifica</button><button type="button" class="btn primary" data-act="ipa-lavoro" data-id="${id}">${ic('plus', 16)}Nuovo intervento</button></div>
    <section class="lab-sec"><h3>Dati dell’impianto</h3>
      ${li('Cliente', `<button type="button" class="linkbtn" data-act="ipa-cliente" data-cid="${esc(c.id)}">${esc(nomeCliente(c))}</button>`)}
      ${li('Indirizzo', esc(via || '—') + (href ? ` · <a href="${esc(href)}" target="_blank" rel="noopener">Maps</a>` : '') + (!imp.via && via ? ' <small class="muted">(del cliente)</small>' : ''))}
      ${li('Motore', esc(impMotore(imp) || '—') + (imp.motC ? ` <small class="muted">${esc(imp.motC)}</small>` : '') + (imp.motD && imp.marca && imp.marca !== imp.motD ? ` <small class="muted">· ${esc(imp.marca)}</small>` : ''))}
      ${li('Centralina', esc(imp.centralina || '—'))}${li('Matricola', esc(imp.seriale || '—'))}
      ${li('Installato il', imp.installato ? esc(dmy(imp.installato)) : '—')}${li('Installato da noi', imp.daNoi ? 'Sì' : 'No')}
      ${li('Accessori', acc.length ? `<span class="imp-accv">${acc.map(x => `<span>${esc(x)}</span>`).join('')}</span>` : '—')}
      ${imp.note ? `<div class="imp-note">${esc(imp.note)}</div>` : ''}</section>
    <section class="lab-sec"><h3>Manutenzione</h3>
      ${li('Contratto', esc((IMP_MANUT.find(x => x[0] === (imp.manut || '')) || IMP_MANUT[0])[1]) + (imp.importo ? ' · ' + esc(imp.importo) + ' €' : ''))}
      ${li('Ultima', imp.ultima ? esc(dmy(imp.ultima)) : '—')}
      ${li('Prossima', pros ? `<span class="${scad ? 'warnx' : ''}">${scad ? 'Scaduta il ' : ''}${esc(dmy(pros))}</span>` : '—')}
      ${pros ? `<button type="button" class="btn small" data-act="ipa-manlav" data-id="${id}">${ic('plus', 14)}Crea lavoro di manutenzione</button>` : ''}</section>
    <section class="lab-sec"><h3>Foto${foto.length ? ' (' + foto.length + ')' : ''}</h3>
      ${foto.length ? `<div class="phs">${foto.map(ph).join('')}</div>` : (st && st.stato === 'ok' ? '<p class="muted lab-small">Nessuna foto.</p>' : '')}
      ${usingDb && (!st || st.foto.length < IMP_MAX_FOTO) ? `<label class="btn small ph-add">${ic('plus', 14)}Aggiungi foto<input type="file" accept="image/*" multiple hidden data-impfoto="${id}"></label>` : ''}
      ${st && st.targhe.length ? '<p class="muted lab-small">Comprese le foto della targhetta fatte dai lavoratori.</p>' : ''}</section>
    ${imp.comp.length ? `<section class="lab-sec"><h3>Componenti sostituiti</h3>${imp.comp.map(x => `<div class="lab-li"><span>${esc(dmy(x.data))} · ${x.cosa === 'centrale' ? 'Centrale' : 'Motore'}</span><b>${esc(x.vecchio || '—')} → ${esc(x.nuovo || '—')}</b></div>`).join('')}</section>` : ''}
    <section class="lab-sec"><h3>Storico interventi</h3>${sto}</section>
  </div>`;
}
function impModHtml(){
  const d = impFormD, c = clienteById(d.cid);
  return `<div class="lab-ph"><div><p class="eyebrow">${d.id ? esc(d.imp.codice || 'Impianto') : 'Nuovo impianto'}</p><h2 id="impPanT">${d.id ? 'Modifica impianto' : 'Nuovo impianto'}</h2></div>${impX}</div>
  <div class="lab-pb">${impFormHtml(d.imp, c, {fisso: !!c, foto: d.foto})}</div>`;
}
/* modulo unico (pagina Impianti, Anagrafica, Carica lavori, proposte dalla scheda dell'intervento). Matricola facoltativa, niente garanzia. */
function impFormHtml(imp, c, o){
  imp = imp || {}; o = o || {};
  const v = k => esc(imp[k] == null ? '' : imp[k]);
  const tipi = IMPIANTI_CARICA.concat(imp.tipo && !IMPIANTI_CARICA.includes(imp.tipo) ? [imp.tipo] : []);
  const auto = !imp.maps || imp.maps === genMapsLink(imp.via || '');
  const vie = addressBook().sort((a, b) => b.count - a.count).slice(0, 80).map(e => e.via);
  if (c && indirizzoCliente(c)) vie.unshift(indirizzoCliente(c));
  const acc = Array.isArray(imp.acc) ? imp.acc : [], am = impAccModPulito(imp.accMod, acc);
  const pr = impProssima(Object.assign({}, imp, {prossima: ''}));
  return `<form id="impForm" autocomplete="off">
    <div class="fgrid">
      ${o.fisso && c ? `<div class="field span2"><span class="lbl">Cliente</span><b class="imp-cli">${esc(nomeCliente(c))}</b><input type="hidden" name="cliente" value="${esc(nomeCliente(c))}"></div>`
        : `<div class="field span2"><label class="lbl" for="impCli">Cliente (già in anagrafica)</label><input id="impCli" name="cliente" list="impCliList" required autocomplete="off" placeholder="Nome o ragione sociale" value="${esc(c ? nomeCliente(c) : '')}"><datalist id="impCliList">${clientiOptions()}</datalist></div>`}
      <label class="field"><span>Tipo di impianto</span><select name="tipo">${opts([['', '— scegli —']].concat(tipi.map(a => [a, a])), imp.tipo || '')}</select></label>
      <label class="field"><span>Nome breve / posizione</span><input name="posizione" maxlength="80" placeholder="Es. Ingresso carrabile" value="${v('posizione')}"></label>
      <div class="field span2"><label class="lbl" for="impVia">Indirizzo dell’impianto</label><input id="impVia" name="via" list="impViaList" maxlength="200" autocapitalize="words" placeholder="${esc(c && indirizzoCliente(c) ? indirizzoCliente(c) : 'Via e città')}" value="${v('via')}">
        <datalist id="impViaList">${[...new Set(vie)].map(x => `<option value="${esc(x)}"></option>`).join('')}</datalist><small>Vuoto = indirizzo del cliente.</small></div>
      <div class="field span2"><label class="lbl" for="impMaps">Link Google Maps o coordinate GPS</label><input id="impMaps" name="maps" maxlength="500" data-auto="${auto ? 1 : 0}" placeholder="Si compila da solo dalla via" value="${v('maps')}"><small id="impMapsHint">${impMapsHint(imp.maps, auto)}</small></div>
      <div class="field span2"><span class="lbl">Motore (dal catalogo)</span>
        <input type="hidden" name="motC" id="impMotC" value="${v('motC')}"><input type="hidden" name="motD" id="impMotD" value="${v('motD')}">
        <div id="impMotSel">${impMotSelHtml(imp.motC, imp.motD)}</div>
        <input id="impMotQ" type="search" placeholder="Cerca nel catalogo: codice o nome (es. Deimos)" autocomplete="off"><div id="impMotRes" class="imp-res"></div></div>
      <label class="field"><span>Marca e modello (testo libero)</span><input name="marca" maxlength="120" value="${v('marca')}"></label>
      <label class="field"><span>Centralina</span><input name="centralina" maxlength="120" value="${v('centralina')}"></label>
      <label class="field"><span>Matricola (facoltativa)</span><input name="seriale" maxlength="60" value="${v('seriale')}"></label>
      <label class="field"><span>Installato il</span><input type="date" name="installato" value="${v('installato')}"></label>
      <label class="field"><span>Stato</span><select name="stato">${opts(Object.entries(IMP_STATI), imp.stato || 'attivo')}</select></label>
      <label class="field check imp-danoi"><input type="checkbox" name="daNoi"${imp.daNoi ? ' checked' : ''}><span>Installato da noi</span></label>
      <fieldset class="field span2 imp-acc"><legend class="lbl">Accessori</legend><div class="imp-accl">${IMP_ACC.map(([k, l]) => `<div class="imp-accr"><label class="check"><input type="checkbox" name="acc" value="${k}"${acc.includes(k) ? ' checked' : ''}><span>${l}</span></label><input class="imp-accm" name="accMod_${k}" maxlength="80" list="impAccL_${k}" placeholder="Modello (facoltativo)" aria-label="Modello: ${l}" value="${esc(am[k] || '')}"><datalist id="impAccL_${k}">${impAccSugg(k).map(x => `<option value="${esc(x)}"></option>`).join('')}</datalist></div>`).join('')}</div>
        <input name="accAltro" maxlength="120" placeholder="Altro (es. tastiera a codice)" aria-label="Altri accessori" value="${v('accAltro')}"></fieldset>
      <label class="field span2"><span>Note tecniche (massimo 300 caratteri)</span><textarea name="note" maxlength="300" rows="3">${v('note')}</textarea></label>
      <h3 class="fsec span2">${ic('calendar', 18)}Manutenzione</h3>
      <label class="field"><span>Contratto di manutenzione</span><select name="manut">${opts(IMP_MANUT, imp.manut || '')}</select></label>
      <label class="field"><span>Importo contratto (€)</span><input name="importo" inputmode="decimal" maxlength="20" value="${v('importo')}"></label>
      <label class="field"><span>Ultima manutenzione</span><input type="date" name="ultima" value="${v('ultima')}"></label>
      <label class="field"><span>Prossima manutenzione</span><input type="date" name="prossima" value="${v('prossima')}"><small>Vuota = calcolata dall’ultima${pr ? ' (' + esc(dmy(pr)) + ')' : ''}.</small></label>
      ${o.foto && o.foto.length ? `<fieldset class="field span2"><legend class="lbl">Foto del lavoro da tenere anche nell’impianto</legend><div class="phs imp-fsel">${o.foto.map(f => `<label class="imp-fs"><input type="checkbox" name="foto" value="${esc(f.id)}"><img src="${f.data}" alt="Foto del lavoro"></label>`).join('')}</div></fieldset>` : ''}
    </div>
    <div class="form-actions"><button class="btn primary" type="submit">${ic('check', 18)}Salva impianto</button><button class="btn" type="button" data-act="ipa-annulla">Annulla</button></div></form>`;
}
/* suggerimenti per il modello di un accessorio (v70): articoli e listino già in memoria (zero letture), telecomandi esclusi */
function impAccSugg(k, max){
  max = max || 60;
  const par = IMP_ACC_PAROLE[k] || [], out = [], seen = new Set();
  const ok = d => { const u = norm(d || '').toUpperCase(); return !!u && !IMP_ACC_NO.some(p => u.includes(p)) && par.some(p => u.includes(p)); };
  const add = (d, c) => { if (out.length >= max || !ok(d)) return; const t = impTxtMat({d, c}).slice(0, 80), key = c ? normCode(c) : norm(d); if (seen.has(key)) return; seen.add(key); out.push(t); };
  articoli.forEach(a => { if (a.descrizione && !a.daAbbinare) add(a.descrizione, a.codice || ''); });
  const src = canWrite && listArr.length ? listArr : catArr;
  for (const L of src) { if (out.length >= max) break; add(L.d, L.c); }
  return out;
}
function impMapsHint(m, auto){
  m = String(m || '').trim();
  if (!m) return 'Si compila da solo mentre scrivi la via. Vuoto = posizione dell’indirizzo.';
  const href = /^https?:\/\//i.test(m) ? m : genMapsLink(m);
  return (auto ? 'Link creato dalla via. ' : 'Link o coordinate inseriti da te. ') + `<a href="${esc(href)}" target="_blank" rel="noopener">Verifica su Google Maps</a>`;
}
const impMotSelHtml = (c, d) => c || d ? `<span class="imp-motsel">${esc(d || c)}${c && d ? ` <small>${esc(c)}</small>` : ''}<button type="button" class="icon-btn small" data-act="ipa-motx" aria-label="Togli il motore">${ic('x', 14)}</button></span>` : '<small class="muted">Nessun motore scelto dal catalogo.</small>';
function impMotResHtml(q){
  q = String(q || '').trim(); if (!q) return '';
  const l = matCerca(q, 8);
  if (!l.length) return `<p class="muted lab-small">${listArr.length || catArr.length || articoli.length ? 'Niente nel catalogo: scrivi marca e modello qui sotto.' : 'Catalogo in caricamento…'}</p>`;
  return l.map(x => `<button type="button" class="imp-ri" data-act="ipa-mot" data-c="${esc(x.codice)}" data-d="${esc(x.d)}"><b>${esc(x.d)}</b><small>${esc([x.codice, x.m].filter(Boolean).join(' · '))}</small></button>`).join('');
}
/* valori del modulo conservati quando la pagina si ridisegna (arriva un dato nuovo mentre si scrive) */
function impFormKeep(){
  const f = document.querySelector('#app #impForm'); if (!f) return () => {};
  const vals = [...f.elements].filter(e => e.name || e.id).map(e => ({k: e.name, id: e.id, v: e.value, c: e.checked, t: e.type}));
  const mq = ($('#impMotQ') || {}).value || '';
  return () => { const g = document.querySelector('#app #impForm'); if (!g) return;
    vals.forEach(x => { const els = x.id ? [document.getElementById(x.id)] : [...g.querySelectorAll('[name="' + x.k + '"]')].filter(e => e.type !== 'checkbox' || e.value === x.v);
      els.forEach(e => { if (!e) return; if (e.type === 'checkbox') e.checked = x.c; else e.value = x.v; }); });
    const s = $('#impMotSel'); if (s) s.innerHTML = impMotSelHtml(($('#impMotC') || {}).value, ($('#impMotD') || {}).value);
    if (mq) { const r = $('#impMotRes'); if (r) r.innerHTML = impMotResHtml(mq); } };
}
/* campi del modulo mentre si scrive (chiamata dall'ascoltatore input di js/eventi.js) */
function impInput(t){
  if (!t || !t.id) return false;
  if (t.id === 'impSearch') { impS.q = t.value; impS.lim = IMP_PASSO; const l = $('#impList'); if (l) l.innerHTML = impListHtml(); return true; }
  if (t.id === 'impVia') { const m = $('#impMaps'); if (m && m.dataset.auto === '1') { const x = t.value.trim(); m.value = x.length >= 6 ? genMapsLink(x) : ''; const h = $('#impMapsHint'); if (h) h.innerHTML = impMapsHint(m.value, true); } return true; }
  if (t.id === 'impMaps') { t.dataset.auto = t.value.trim() ? '0' : '1'; const h = $('#impMapsHint'); if (h) h.innerHTML = impMapsHint(t.value, t.dataset.auto === '1'); return true; }
  if (t.id === 'impMotQ') { const r = $('#impMotRes'); if (r) r.innerHTML = impMotResHtml(t.value); return true; }
  return false;
}
async function impSalvaForm(f){
  const d = impFormD; if (!d) return;
  const fd = new FormData(f), g = (k, n) => String(fd.get(k) || '').trim().slice(0, n || 120);
  const c = d.id ? clienteById(d.cid) : clienteByName(g('cliente', 160));
  if (!c) { toast('Scegli un cliente già in anagrafica (se manca, aggiungilo prima da Anagrafica).'); return; }
  const old = d.id ? impById(d.id) : null;
  if (d.id && !old) { toast('Questo impianto non c’è più (eliminato da un altro dispositivo?): niente salvato.'); return; }
  const base = old ? Object.assign({}, old.imp) : Object.assign({}, d.imp || {}, {id: 'i' + uid(), creato: new Date().toISOString(), comp: [], ultimi: []});
  delete base.foto;
  const via = g('via', 200), mp = g('maps', 500);
  const imp = Object.assign(base, {tipo: autoNorm(g('tipo')), posizione: g('posizione', 80), via, maps: mp || (via ? genMapsLink(via) : ''),
    motC: g('motC', 40), motD: g('motD', 160), marca: g('marca'), centralina: g('centralina'), seriale: g('seriale', 60), installato: impDataOk(g('installato', 10)),
    daNoi: fd.get('daNoi') === 'on', stato: IMP_STATI[g('stato')] ? g('stato') : 'attivo', acc: fd.getAll('acc').map(String).filter(a => IMP_ACC.some(x => x[0] === a)),
    accAltro: g('accAltro'), note: g('note', 300), manut: IMP_MESI[g('manut')] ? g('manut') : '', ultima: impDataOk(g('ultima', 10)), prossima: impDataOk(g('prossima', 10)), importo: g('importo', 20)});
  imp.accMod = impAccModPulito(IMP_ACC.reduce((o, [k]) => { o[k] = g('accMod_' + k, 80); return o; }, {}), imp.acc);
  if (!imp.tipo && !imp.posizione && !imp.motD && !imp.marca) { toast('Scegli almeno il tipo di impianto o scrivi il nome breve.'); return; }
  const j = d.jobId ? jobs.find(x => x.id === d.jobId) : null;
  if (j && impChiusoOk(j)) { imp.ultimi = impUltimiCon(imp.ultimi, j); if (impManutJob(j) && (imp.ultima || '') < j.data) imp.ultima = j.data; }
  const fotoSel = fd.getAll('foto').map(String);
  const btn = f.querySelector('button[type=submit]'); if (btn) btn.disabled = true;
  const salvato = await impSalva(c.id, imp);
  if (btn) btn.disabled = false;
  if (!salvato) return;
  if (j) {   // creato da un intervento: lo collego subito
    const k = d.slot === 2 ? 'impiantoId2' : 'impiantoId'; j[k] = salvato.id; j[d.slot === 2 ? 'imp2' : 'imp'] = impRiass(salvato); persist('interventi', j);
    if (fotoSel.length) impCopiaFoto(salvato.id, c.id, fotoOf(j.id).filter(x => fotoSel.includes(x.id)));
  }
  const nuovo = !d.id;
  if (d.where === 'pan') { impFormD = null; impS.pan = {id: salvato.id}; impCaricaSto(salvato.id); render(); }
  else {
    const dal = d.dal, slot = d.slot; impOvClose();
    if (dal === 'carica') { impJobSel(); const s = document.getElementById(slot === 2 ? 'fImp2' : 'fImp'); if (s) { s.value = salvato.id; s.dataset.prev = salvato.id; impJobFill({imp: salvato, c}, slot); } }
    render();
  }
  toast((nuovo ? 'Impianto creato' : 'Impianto salvato') + (salvato.codice ? ': ' + salvato.codice : '') + '.');
}
/* ---------- foto dell'impianto (raccolta foto con impiantoId, senza jobId): lette solo all'apertura della scheda ---------- */
async function impCaricaSto(id, forza){
  if (!usingDb || !fb || !id) return;
  if (impSto[id] && !forza && impSto[id].stato !== 'err') return;
  const st = impSto[id] = {stato: 'load', jobs: [], foto: [], targhe: []};
  try {
    const col = fb.collection(fb.db, 'interventi');
    const [a, b] = await Promise.all([fb.getDocs(fb.query(col, fb.where('impiantoId', '==', id))), fb.getDocs(fb.query(col, fb.where('impiantoId2', '==', id)))]);
    const m = new Map(); a.docs.concat(b.docs).forEach(x => { const o = x.data(); if (o && o.id) m.set(o.id, o); });
    st.jobs = [...m.values()].sort((x, y) => String(y.data || '').localeCompare(String(x.data || '')) || String(y.creato || '').localeCompare(String(x.creato || '')));
    const fc = fb.collection(fb.db, 'foto');
    const fi = await fb.getDocs(fb.query(fc, fb.where('impiantoId', '==', id)));
    st.foto = sortFoto(fi.docs.map(x => x.data()));
    const ids = st.jobs.map(x => x.id).slice(0, 30);
    if (ids.length) { try { const ft = await fb.getDocs(fb.query(fc, fb.where('jobId', 'in', ids), fb.where('targa', '==', true))); st.targhe = sortFoto(ft.docs.map(x => x.data())); }
      catch(e) { logErr('Foto targhette: ' + ((e && (e.code || e.message)) || e), 'impianti'); } }
    st.stato = 'ok';
  } catch(e) { st.stato = 'err'; logErr('Storico impianto: ' + ((e && (e.code || e.message)) || e), 'impianti'); }
  if (impSto[id] === st && view === 'impianti') render();
}
async function impAddFoto(iid, files){
  const r = impById(iid); if (!r || !usingDb || !files.length) return;
  const st = impSto[iid] || (impSto[iid] = {stato: 'ok', jobs: [], foto: [], targhe: []});
  const list = files.filter(f => !f.type || /^image\//.test(f.type)).slice(0, Math.max(0, IMP_MAX_FOTO - st.foto.length));
  if (!list.length) { toast('Hai raggiunto il massimo di ' + IMP_MAX_FOTO + ' foto per questo impianto.'); return; }
  toast(list.length === 1 ? 'Carico la foto…' : 'Carico ' + list.length + ' foto…');
  let ok = 0;
  for (const f of list) {
    try {
      const img = await compressImage(f), id = 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      const doc = {id, impiantoId: iid, clienteId: r.c.id, creato: new Date().toISOString(), w: img.w, h: img.h, data: img.data};
      st.foto.push(doc); ok++;
      fb.setDoc(fb.doc(fb.db, 'foto', id), doc).catch(() => { st.foto = st.foto.filter(x => x.id !== id); render(); toast('Una foto non è stata salvata. Riprova.'); });
    } catch(e) { /* file non leggibile */ }
  }
  render(); toast(ok === list.length ? (ok === 1 ? 'Foto salvata.' : ok + ' foto salvate.') : 'Alcune foto non si sono potute leggere.');
}
/* foto scelte di un lavoro copiate nell'impianto (documento nuovo, il lavoro tiene le sue) */
function impCopiaFoto(iid, cid, list){
  if (!usingDb || !fb || !list.length) return;
  const st = impSto[iid];
  list.forEach(f => { const id = 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const doc = {id, impiantoId: iid, clienteId: cid, creato: new Date().toISOString(), w: f.w || 0, h: f.h || 0, data: f.data};
    if (st) st.foto.push(doc);
    fb.setDoc(fb.doc(fb.db, 'foto', id), doc).catch(() => toast('Una foto non è stata copiata nell’impianto.')); });
}

/* ---------- finestra sopra le altre pagine (#impOv in document.body, come #lstOv dei listini) ---------- */
function impOvOpen(o){
  impOv = o;
  impFormD = o.mode === 'collega' ? null : {where: 'ov', id: o.id || '', cid: o.cid, imp: o.imp || {}, dal: o.dal, slot: o.slot || 1, jobId: o.jobId || '', foto: o.foto || []};
  if (impFormD) ensureMagData();
  impOvRender();
  setTimeout(() => { const e = document.querySelector('#impOv select, #impOv button.imp-link'); if (e) e.focus({preventScroll: true}); }, 0);
}
function impOvClose(){ impOv = null; if (impFormD && impFormD.where === 'ov') impFormD = null; const o = document.getElementById('impOv'); if (o) o.remove(); }
function impOvRender(){
  let o = document.getElementById('impOv');
  if (!impOv) { if (o) o.remove(); return; }
  if (!o) { o = document.createElement('div'); o.id = 'impOv'; o.className = 'overlay imp-ovw'; document.body.appendChild(o); }
  const c = clienteById(impOv.cid), j = impOv.jobId ? jobs.find(x => x.id === impOv.jobId) : null;
  let body;
  if (impOv.mode === 'collega') {
    const l = impDelCliente(impOv.cid);
    body = `<p class="muted">Scegli l’impianto di <b>${esc(c ? nomeCliente(c) : '')}</b> su cui è stato fatto questo lavoro, oppure creane uno nuovo.</p>
      ${l.length ? `<div class="imp-sto">${l.map(i => `<button type="button" class="imp-sr imp-link" data-act="ipa-link" data-iid="${esc(i.id)}"><b>${esc(i.codice || '—')}</b><span>${esc(impNome(i))}${i.stato !== 'attivo' ? ' · ' + IMP_STATI[i.stato] : ''}</span><small>${esc(impVia(i, c))}</small></button>`).join('')}</div>` : '<p class="muted">Questo cliente non ha ancora impianti.</p>'}
      <div class="form-actions"><button type="button" class="btn primary" data-act="ipa-collnuovo">${ic('plus', 16)}Crea un impianto nuovo</button><button type="button" class="btn" data-act="ipa-annulla">Annulla</button></div>`;
  } else body = impFormHtml(impFormD.imp, c, {fisso: !!c, foto: impFormD.foto});
  const tit = impOv.mode === 'collega' ? 'Collega o crea impianto' : impFormD.id ? 'Modifica impianto' : j && impOv.dal === 'job' ? 'Crea impianto da questo lavoro' : 'Nuovo impianto';
  o.innerHTML = `<div class="sheet imp-sheet" role="dialog" aria-modal="true" aria-label="${esc(tit)}"><div class="sheet-head"><div><p class="eyebrow">${j ? esc(j.cliente) + ' · ' + esc(j.data ? dmy(j.data) : '') : 'Impianti'}</p><h2>${esc(tit)}</h2></div>
    <button class="icon-btn" data-act="ipa-annulla" aria-label="Chiudi">${ic('x', 20)}</button></div>${body}</div>`;
  o.hidden = false;
}
/* proposte nella scheda dell'intervento (ufficio, interventi «Fatto» creati dal v68, mai motori/centraline/muletti). Sempre da confermare. */
function impPropHtml(j){
  if (!canWrite || !j || j.rip || j.mul || stOf(j) !== 'fatto' || String(j.creato || '') < IMP_DAL) return '';
  const c = j.clienteId ? clienteById(j.clienteId) : null, inst = /installazion/i.test(j.tipo || ''), id = esc(j.id);
  if (!c) return inst && !j.impiantoId ? '<div class="imp-prop"><b>Impianto da registrare</b><p class="muted">Il cliente non è in anagrafica: aggiungilo in Anagrafica, poi potrai creare l’impianto da qui.</p></div>' : '';
  let h = '';
  if (!j.impiantoId) {
    if (inst) h += `<div class="imp-prop"><b>${ic('zap', 16)}Crea impianto da questo lavoro</b><p class="muted">Installazione fatta: registra l’impianto (${esc(j.automazione || 'tipo da scegliere')}) con i dati del lavoro, del materiale e le foto. Controlli tutto prima di salvare.</p>
      <div class="btnrow"><button type="button" class="btn primary small" data-act="ipa-dajob" data-id="${id}" data-slot="1">${ic('plus', 14)}Crea impianto</button><button type="button" class="btn small ghost" data-act="ipa-collega" data-id="${id}">Collega a uno esistente</button></div></div>`;
    else h += `<div class="imp-prop sm"><button type="button" class="btn small ghost" data-act="ipa-collega" data-id="${id}">${ic('zap', 14)}Collega o crea impianto</button></div>`;
  }
  if (inst && j.automazione2 && !j.impiantoId2 && j.impiantoId) h += `<div class="imp-prop"><b>${ic('zap', 16)}Secondo impianto (${esc(j.automazione2)})</b><div class="btnrow"><button type="button" class="btn primary small" data-act="ipa-dajob" data-id="${id}" data-slot="2">${ic('plus', 14)}Crea il secondo impianto</button></div></div>`;
  if (j.impiantoId && !impNoProp.has(j.id)) {
    const r = impById(j.impiantoId), ch = r ? impCambi(j, r.imp) : [];
    if (ch.length) h += `<div class="imp-prop"><b>${ic('wrench', 16)}Aggiorna impianto ${esc(r.imp.codice || '')}?</b><p class="muted">Nel materiale del lavoro c’è un componente diverso da quello registrato:</p>
      ${ch.map(x => `<p class="imp-ch"><span>${x.cosa === 'centrale' ? 'Centrale' : 'Motore'}</span> ${esc(x.vecchio)} → <b>${esc(x.nuovo)}</b></p>`).join('')}
      <div class="btnrow"><button type="button" class="btn primary small" data-act="ipa-agg" data-id="${id}">${ic('check', 14)}Sì, aggiorna</button><button type="button" class="btn small ghost" data-act="ipa-noagg" data-id="${id}">No</button></div></div>`;
  }
  return h;
}
/* dati proposti per l'impianto creato da un'installazione */
function impDaJob(j, slot){
  const t = impMatTrova(j), c = clienteById(j.clienteId), via = String(j.via || '').trim();
  const o = {tipo: impTipoNorm(slot === 2 ? j.automazione2 : j.automazione), via: c && norm(via) === norm(indirizzoCliente(c)) ? '' : via, maps: c && norm(via) === norm(indirizzoCliente(c)) ? '' : (j.maps || ''),
    installato: impDataOk(j.data), daNoi: true, stato: 'attivo', motC: slot === 2 ? '' : (t.motore ? t.motore.c : ''), motD: slot === 2 ? '' : (t.motore ? t.motore.d : ''), centralina: slot === 2 ? '' : (t.centrale ? impTxtMat(t.centrale) : ''), acc: slot === 2 ? [] : impAccTrova(j), accMod: {}};
  if (slot !== 2) impAccModDaJob(o, j);
  return o;
}
async function impAggDaJob(j){
  const r = impById(j.impiantoId); if (!r) return;
  const ch = impCambi(j, r.imp); if (!ch.length) return;
  const imp = Object.assign({}, r.imp), oggi = j.data || todayISO();
  ch.forEach(x => {
    imp.comp = [{data: oggi, cosa: x.cosa, vecchio: x.vecchio === '—' ? '' : x.vecchio, nuovo: x.nuovo, jobId: j.id}].concat(imp.comp || []).slice(0, 20);
    if (x.cosa === 'motore') { imp.motC = x.x.c || ''; imp.motD = x.x.d || x.x.c || ''; } else imp.centralina = impTxtMat(x.x);
  });
  const ok = await impSalva(r.c.id, imp);
  if (ok) { render(); toast('Impianto ' + (ok.codice || '') + ' aggiornato.'); }
}
function impLinkJob(jobId, slot, iid){
  const j = jobs.find(x => x.id === jobId), r = impById(iid); if (!j || !r) return;
  j[slot === 2 ? 'impiantoId2' : 'impiantoId'] = iid; j[slot === 2 ? 'imp2' : 'imp'] = impRiass(r.imp);
  persist('interventi', j); impOvClose(); impSyncChiusi(); render();
  toast('Intervento collegato a ' + (r.imp.codice || 'impianto') + '.');
}

/* ---------- Carica lavori: tendine degli impianti del cliente ---------- */
function impJobSel(){
  if (!$('#jobForm')) return;
  const c = clienteByName(($('#fCliente') || {}).value || '');
  [['fImp', 'impWrap'], ['fImp2', 'impWrap2']].forEach(([sid, wid]) => {
    const s = document.getElementById(sid), w = document.getElementById(wid); if (!s || !w) return;
    const cur = s.dataset.done ? s.value : (s.dataset.cur || '');
    if (!c && cliNuovoOk()) {   // v69: cliente non ancora in anagrafica → solo «Nuovo impianto» (crea prima il cliente) e «Nessuno»
      const html = opts([['__new', '➕ Nuovo impianto'], ['', 'Nessuno']], '');
      if (s.dataset.sig !== html) { s.innerHTML = html; s.dataset.sig = html; s.value = ''; }
      s.dataset.done = '1'; s.dataset.prev = ''; w.hidden = false; return;
    }
    if (!c) { w.hidden = true; if (s.dataset.done) { s.innerHTML = '<option value="">Nessuno</option>'; s.dataset.sig = ''; } return; }
    const l = impDelCliente(c.id).filter(i => i.stato === 'attivo' || i.id === cur);
    const html = opts(l.map(i => [i.id, impEtichetta(i) + (i.stato !== 'attivo' ? ' (' + IMP_STATI[i.stato] + ')' : '')]).concat([['__new', '➕ Nuovo impianto'], ['', 'Nessuno']]), l.some(i => i.id === cur) ? cur : '');
    if (s.dataset.sig !== html) { s.innerHTML = html; s.dataset.sig = html; s.value = l.some(i => i.id === cur) ? cur : ''; }
    s.dataset.done = '1'; s.dataset.prev = s.value; w.hidden = false;
  });
}
function impJobPick(s){
  const slot = s.id === 'fImp2' ? 2 : 1, f = $('#jobForm');
  if (s.value === '__new') {
    s.value = s.dataset.prev || '';
    let c = clienteByName(($('#fCliente') || {}).value || '');
    if (!c && f && cliNuovoOk()) {   // v69: prima il cliente in anagrafica, poi il modulo dell'impianto
      const fd = new FormData(f);
      c = cliCreaDaLavoro({nome: String(fd.get('cliente') || ''), tipo: String(fd.get('cliTipo') || ''), telefono: String(fd.get('telefono') || '').trim(), via: String(fd.get('via') || '').trim()});
      if (c) { const dl = $('#clientiList'); if (dl) dl.innerHTML = clientiOptions(); updateClienteLink(false); toast('Cliente aggiunto in Anagrafica.'); }
    }
    if (!c || !f) return;
    const via = slot === 1 ? String(($('#fVia') || {}).value || '').trim() : '', mp = slot === 1 ? String(($('#fMaps') || {}).value || '').trim() : '';
    const same = norm(via) === norm(indirizzoCliente(c));
    impOvOpen({mode: 'form', dal: 'carica', slot, cid: c.id, imp: {tipo: autoNorm(f.elements[slot === 2 ? 'automazione2' : 'automazione'].value), via: same ? '' : via, maps: same ? '' : mp, stato: 'attivo'}});
    return;
  }
  s.dataset.prev = s.value;
  const r = s.value ? impById(s.value) : null; if (r) impJobFill(r, slot);
}
function impJobFill(r, slot){
  const f = $('#jobForm'); if (!f || !r) return;
  const imp = r.imp, via = impVia(imp, r.c), a = f.elements[slot === 2 ? 'automazione2' : 'automazione'];
  if (a && imp.tipo && [...a.options].some(o => o.value === imp.tipo)) a.value = imp.tipo;
  if (slot !== 1) return;
  const fv = $('#fVia');
  if (fv && via) { fv.value = via; pickedVia = via; }
  if (mapsAuto) setMaps(imp.maps || genMapsLink(via)); else updateMapsHint();
}
/* id dell'impianto scelto nel modulo dell'intervento: deve essere del cliente collegato */
function impFormId(v, cl, old){
  if (usingDb && !clientiLoaded) return old || '';   // tendina non ancora pronta: resta com'era
  v = String(v || ''); if (!v || v === '__new' || !cl) return '';
  const r = impById(v); return r && r.c.id === cl.id ? v : '';
}
/* nuovo intervento compilato da un impianto (scheda o «Crea lavoro» delle manutenzioni) */
function impNuovoLavoro(id, manut){
  const r = impById(id); if (!r) return;
  const {imp, c} = r, tp = manut ? getTipi().find(t => /manutenzion/i.test(t.nome)) : null, via = impVia(imp, c);
  const tel = c.tipo === 'condominio' ? (c.refTel || c.ammCell || c.ammTel || '') : (c.telefono || '');
  go('carica');
  draftJob = {cliente: nomeCliente(c), clienteId: c.id, impiantoId: imp.id, via, maps: imp.maps || genMapsLink(via), automazione: imp.tipo || '', tipo: tp ? tp.nome : '', durata: tp ? tp.durata : '', telefono: tel,
    amministratore: c.tipo === 'condominio' ? (c.ammNome || '') : '', descrizione: manut ? 'Manutenzione ' + (imp.codice || '') + ' – ' + impNome(imp) : ''};
  mounted = null; render(); window.scrollTo(0, 0);
  toast(manut && !tp ? 'Lavoro compilato: scegli il tipo di intervento (non c’è un tipo «Manutenzione»).' : 'Lavoro compilato dall’impianto: controlla e salva.');
}
/* apre la pagina Impianti con la scheda */
function impApri(id){
  if (view !== 'impianti') go('impianti');
  impS.pan = {id}; impS.anim = true; impFormD = null; impCaricaSto(id); render();
}
function impApriNuovo(cid){
  if (view !== 'impianti') go('impianti');
  impFormD = {where: 'pan', id: '', cid: cid || '', imp: {stato: 'attivo'}}; impS.pan = {mod: true}; impS.anim = true; ensureMagData(); render();
  setTimeout(() => { const e = document.querySelector('#impPan select, #impCli'); if (e) e.focus({preventScroll: true}); }, 0);
}
function impChiudi(){
  if (impS.pan && impS.pan.mod && impFormD && impFormD.id) { impS.pan = {id: impFormD.id}; impFormD = null; render(); return; }
  impS.pan = null; impFormD = null; render();
}
function impEsc(){ if (impOv) { impOvClose(); return true; } if (detailId) return false; if (view === 'impianti' && impS.pan) { impChiudi(); return true; } return false; }
/* intervento dello storico: se non è tra quelli in memoria lo aggiungo (come «Cerca anche nello storico») */
function impApriJob(jid, iid){
  if (!jobs.some(j => j.id === jid)) { const x = ((impSto[iid] || {}).jobs || []).find(j => j.id === jid); if (!x) return; archiveJobs.set(x.id, x); rawJobs = rawJobs.filter(y => y.id !== x.id).concat([x]); rebuildJobs(); }
  detailId = jid; ensureMagData(); renderDetail();
}
/* sezione «Impianti» nella card del cliente (Anagrafica, tutti i tipi) */
function impCardHtml(c){
  const l = impDelCliente(c.id);
  return `<div class="imp-card"><p class="meta"><b>Impianti:</b> ${l.length ? plural(l.length, 'impianto', 'impianti') : 'nessuno'}</p>
    ${l.length ? `<div class="imp-cl">${l.slice(0, 6).map(i => `<button type="button" class="imp-chip${i.stato !== 'attivo' ? ' off' : ''}" data-act="ipa-apri" data-id="${esc(i.id)}"><b>${esc(i.codice || '—')}</b> ${esc(impNome(i))}</button>`).join('')}${l.length > 6 ? `<span class="muted">e altri ${l.length - 6}</span>` : ''}</div>` : ''}
    ${canWrite ? `<button type="button" class="btn small ghost" data-act="ipa-nuovo" data-cid="${esc(c.id)}">${ic('plus', 14)}Nuovo impianto</button>` : ''}</div>`;
}
/* ---------- worker: riquadro dell'impianto (sola lettura, testo grande) ---------- */
function impBoxW(s, titolo){
  if (!s || typeof s !== 'object') return '';
  const r1 = [s.m ? 'Motore ' + s.m : '', s.i ? 'installato ' + s.i : ''].filter(Boolean).join(' – ');
  return `<div class="imp-wbox"><p class="imp-wt">${titolo}${s.c ? ` <span>${esc(s.c)}</span>` : ''}</p><p class="imp-wn">${esc(s.n || '')}</p>
    ${r1 ? `<p>${esc(r1)}</p>` : ''}${s.ce ? `<p>Centralina ${esc(s.ce)}</p>` : ''}
    ${s.a ? `<p class="imp-wacc">Accessori: ${impAccEtichette(s.a).map(x => `<span class="imp-wtag">${esc(x)}</span>`).join('')}</p>` : ''}${s.s ? `<p>Matricola ${esc(s.s)}</p>` : ''}${s.t ? `<p class="imp-wnote">${esc(s.t)}</p>` : ''}
    ${Array.isArray(s.u) && s.u.length ? `<p class="imp-wt imp-wu">Ultimi interventi</p><ul>${s.u.map(u => `<li>${esc([u.d ? dmy(u.d) : '', u.t, u.n].filter(Boolean).join(' · '))}</li>`).join('')}</ul>` : ''}</div>`;
}
function impWorkerHtml(j){
  if (!j || (!j.imp && !j.imp2 && !j.impiantoId && !j.impiantoId2)) return '';
  return impBoxW(j.imp, 'IMPIANTO') + impBoxW(j.imp2, 'IMPIANTO 2') +
    (usingDb ? `<label class="btn imp-targa">📷 Aggiungi foto targhetta<input type="file" accept="image/*" capture="environment" hidden data-targain="${esc(j.id)}"></label>` : '');
}

/* ---------- azioni (data-act="ipa-…", chiamata da js/eventi.js) ---------- */
function impClick(t){
  const a = t.dataset.act, id = t.dataset.id;
  switch (a) {
    case 'ipa-apri': impApri(id); break;
    case 'ipa-chiudi': impChiudi(); break;
    case 'ipa-nuovo': impApriNuovo(t.dataset.cid || ''); break;
    case 'ipa-mod': { const r = impById(id); if (!r) break; impFormD = {where: 'pan', id, cid: r.c.id, imp: Object.assign({}, r.imp)}; impS.pan = {mod: true}; ensureMagData(); render(); const p = $('#impPan .lab-pan'); if (p) p.scrollTop = 0; break; }
    case 'ipa-annulla': if (impFormD && impFormD.where === 'pan') impChiudi(); else impOvClose(); break;
    case 'ipa-lavoro': impNuovoLavoro(id, false); break;
    case 'ipa-manlav': impNuovoLavoro(id, true); break;
    case 'ipa-cliente': { const c = clienteById(t.dataset.cid); if (!c) break; go('anagrafica'); anaQ = nomeCliente(c); anaOpen = c.id; mounted = null; render(); break; }
    case 'ipa-tipo': impS.tipo = t.dataset.k || ''; impS.manut = false; impS.lim = IMP_PASSO; render(); break;
    case 'ipa-stato': impS.tutti = t.dataset.k === 'tutti'; impS.manut = false; impS.lim = IMP_PASSO; render(); break;
    case 'ipa-manut': if (view !== 'impianti') go('impianti'); impS.manut = view === 'impianti' && t.closest('.imp-chips') ? !impS.manut : true; impS.lim = IMP_PASSO; render(); break;
    case 'ipa-piu': impS.lim += IMP_PASSO; { const l = $('#impList'); if (l) l.innerHTML = impListHtml(); } break;
    case 'ipa-tuttirighe': impS.lim = 1e9; { const l = $('#impList'); if (l) l.innerHTML = impListHtml(); } break;
    case 'ipa-meno': impS.lim = IMP_PASSO; { const l = $('#impList'); if (l) { l.innerHTML = impListHtml(); l.scrollIntoView({block: 'start'}); } } break;
    case 'ipa-ricarica': impCaricaSto(id, true); render(); break;
    case 'ipa-job': impApriJob(id, t.dataset.imp); break;
    case 'ipa-fdel': { const fid = t.dataset.fid, iid = id; toast('Eliminare questa foto dell’impianto?', 'Elimina', () => { const st = impSto[iid]; if (st) st.foto = st.foto.filter(x => x.id !== fid); delFoto(fid); render(); }); break; }
    case 'ipa-mot': { const c = $('#impMotC'), d = $('#impMotD'); if (c) c.value = t.dataset.c || ''; if (d) d.value = t.dataset.d || ''; const s = $('#impMotSel'); if (s) s.innerHTML = impMotSelHtml(t.dataset.c, t.dataset.d);
      const q = $('#impMotQ'); if (q) q.value = ''; const r = $('#impMotRes'); if (r) r.innerHTML = ''; const m = document.querySelector('#impForm [name="marca"]'); if (m && !m.value.trim()) m.value = t.dataset.d || ''; break; }
    case 'ipa-motx': { const c = $('#impMotC'), d = $('#impMotD'); if (c) c.value = ''; if (d) d.value = ''; const s = $('#impMotSel'); if (s) s.innerHTML = impMotSelHtml('', ''); break; }
    case 'ipa-dajob': { const j = jobs.find(x => x.id === id); if (!j) break; const slot = Number(t.dataset.slot) === 2 ? 2 : 1; impOvOpen({mode: 'form', dal: 'job', jobId: j.id, slot, cid: j.clienteId, imp: impDaJob(j, slot), foto: fotoOf(j.id).filter(f => !f.doc && f.data)}); break; }
    case 'ipa-collega': { const j = jobs.find(x => x.id === id); if (!j || !j.clienteId) break; impOvOpen({mode: 'collega', dal: 'job', jobId: j.id, slot: 1, cid: j.clienteId}); break; }
    case 'ipa-collnuovo': { const j = impOv && jobs.find(x => x.id === impOv.jobId); if (!j) break; impOvOpen({mode: 'form', dal: 'job', jobId: j.id, slot: 1, cid: j.clienteId, imp: Object.assign(impDaJob(j, 1), /installazion/i.test(j.tipo || '') ? {} : {installato: '', daNoi: false, motC: '', motD: '', centralina: ''})}); break; }
    case 'ipa-link': if (impOv) impLinkJob(impOv.jobId, impOv.slot || 1, t.dataset.iid); break;
    case 'ipa-agg': { const j = jobs.find(x => x.id === id); if (j) impAggDaJob(j); break; }
    case 'ipa-noagg': impNoProp.add(id); renderDetail(); break;
    case 'ipa-senza': Object.assign(flt, {q: '', da: '', a: '', stato: 'senza_imp', w: '', automazione: '', urgenza: '', imp: ''}); go('archivio'); break;
  }
}
