/* Chiusura dell'intervento per il lavoratore: procedura a passi, una domanda per schermata (dal v52).
   Passo 1 materiale (SÌ/NO + ricerca), 2 ore e persone, 3 nota e firma, 4 controlla e conferma.
   Tutto resta in memoria (variabile cp) e si scrive UNA volta alla conferma: intervento (stato, causale,
   noteLavoratore, matUsato, agg tramite setStato → persist → fbWrite) + la firma in "firme" come prima.
   Titolare e ufficio continuano a usare la finestra di openClose. */
'use strict';

/* ---------- Chiusura a passi del lavoratore ---------- */
let cp = null;            // {id, dc, step, mat (null/true/false), righe, q, f, ore, pers, oreAuto, note, sig, sigNome, sigRuolo, ask, done}
let cpPopIgnore = 0;      // popstate provocati da noi (history.back alla chiusura)
const CP_STEPS = 4;

function cpOpen(id, mode){
  const j = jobs.find(x => x.id === id); if (!j) return;
  if (isClosed(stOf(j))) { toast('Intervento già chiuso: per modifiche contatta l’ufficio.'); return; }
  const hh = hoursOf(j) || {}, sug = hh.ore ? null : oreSuggest(j);
  let pers = hh.pers || ''; if (!pers) { const p = Number(lsGet(persKey())); if (PERS_OPTS.includes(p)) pers = p; }
  const righe = matLines(j).map(x => Object.assign({}, x)), done = matSynced(j);
  cp = {id, dc: mode === 'dc', step: 1, mat: righe.some(x => !done.includes(x.k)) ? true : null, righe, q: '', f: '',
    ore: hh.ore || sug || '', oreAuto: !!sug, pers, note: '', sig: null, sigNome: '', sigRuolo: '', ask: null, done: false, dir: 0};
  if (cp.mat) catEnsure();
  try { history.pushState({cp: 1}, ''); } catch(e){}
  cpRender();
}
const cpJob = () => cp ? jobs.find(x => x.id === cp.id) || null : null;
const cpDirty = () => !!cp && (cp.step > 1 || cp.mat !== null || cp.righe.length !== matLines(cpJob() || {}).length);
const cpLocked = k => matSynced(cpJob() || {}).includes(k);
const cpFOre = v => v < 1 ? '30 min' : Number.isInteger(v) ? v + ' h' : Math.floor(v) + 'h 30';

function cpChips(kind, list, all, cur, fmt, fmtAll){
  const off = cur && !list.includes(Number(cur));
  return `<div class="cp-chips">${list.map(v => `<button type="button" class="cp-chip" data-act="cp-${kind}" data-v="${v}" aria-pressed="${Number(cur) === v}">${fmt(v)}</button>`).join('')}
    <select class="cp-chip cp-sel${off ? ' on' : ''}" data-cpsel="${kind}" aria-label="Altro"><option value="">Altro…</option>${all.filter(v => !list.includes(v)).map(v => `<option value="${v}"${off && Number(cur) === v ? ' selected' : ''}>${fmtAll(v)}</option>`).join('')}</select></div>`;
}
function cpResHtml(){
  if (!cp || !cp.mat) return '';
  if (!canWrite && !catLoaded) return '<p class="cp-hint">Carico il catalogo…</p>';
  if (!canWrite && !catArr.length) return '<p class="cp-hint">Il catalogo non è ancora pronto: avvisa l’ufficio e scrivi il materiale nella nota.</p>';
  if (!String(cp.q || '').trim()) return '<p class="cp-hint">Scrivi una parola o un codice: compaiono i suggerimenti.</p>';
  const res = matCerca(cp.q, 10, cp.f || '');
  if (!res.length) return '<p class="cp-hint">Nessun articolo trovato.</p>';
  return res.map(v => `<button type="button" class="cp-res" data-act="cp-pick" data-key="${esc(v.key)}"><span><strong>${esc(v.d)}</strong><small>${esc(v.codice)}${v.m ? ' · ' + esc(v.m) : ''}</small></span><em>${ic('plus', 16)}Aggiungi</em></button>`).join('');
}
function cpRigheHtml(){
  if (!cp.righe.length) return '';
  return `<p class="cp-lbl">Aggiunti (${cp.righe.length})</p>` + cp.righe.map(x => {
    const lock = cpLocked(x.k);
    return `<div class="cp-mat"><span class="cp-mat-t"><strong>${esc(x.d || x.c)}</strong><small>${esc(x.c)}${x.m ? ' · ' + esc(x.m) : ''}${lock ? ' · già registrato' : ''}</small>${ppcDesc(x.d) > 1 ? `<small class="cp-bu">Bustina da ${ppcDesc(x.d)}: segna i <b>pezzi singoli</b> che hai montato</small>` : ''}</span>
      ${lock ? `<b class="cp-qv">${esc(x.q)} pz</b>` : `<span class="cp-qty"><button type="button" data-act="cp-q" data-k="${esc(x.k)}" data-d="-1" aria-label="Meno">−</button><b class="cp-qv">${esc(x.q)}</b><button type="button" data-act="cp-q" data-k="${esc(x.k)}" data-d="1" aria-label="Più">+</button>
        <button type="button" class="cp-del" data-act="cp-del" data-k="${esc(x.k)}" aria-label="Togli">${ic('x', 18)}</button></span>`}</div>`; }).join('');
}
function cpStepHtml(j){
  const s = cp.step;
  if (s === 1) {
    const yn = `<div class="cp-yn"><button type="button" class="cp-big yes" data-act="cp-yes" aria-pressed="${cp.mat === true}">SÌ</button><button type="button" class="cp-big no" data-act="cp-no" aria-pressed="${cp.mat === false}">NO</button></div>`;
    const seg = `<div class="cp-seg" role="group" aria-label="Tipo di materiale">${[['', 'Tutto'], ['ricambi', 'Ricambi'], ['prodotti', 'Prodotti']].map(([v, lb]) => `<button type="button" data-act="cp-f" data-f="${v}" aria-pressed="${(cp.f || '') === v}">${lb}</button>`).join('')}</div>`;
    const add = !cp.mat ? '' : cp.righe.length >= MAT_MAX ? '<p class="cp-hint">Numero massimo di righe raggiunto.</p>'
      : `<div class="cp-search">${seg}<label class="cp-field"><span>Cerca il materiale (nome o codice)</span><input type="search" id="cpQ" value="${esc(cp.q)}" placeholder="Es. fotocellula, scheda, codice…" autocomplete="off" enterkeyhint="search"></label>
        <div class="cp-reslist" id="cpRes">${cpResHtml()}</div></div>`;
    return `<h3 class="cp-q">Hai usato materiale?</h3>${yn}
      ${cp.mat === null ? '<p class="cp-hint">Ricambi, fotocellule, schede, motori… anche un solo pezzo.</p>' : ''}
      ${cp.mat ? add + cpRigheHtml() : cp.righe.length ? cpRigheHtml() : ''}`;
  }
  if (s === 2) {
    return `<h3 class="cp-q">Quanto è durato?</h3>
      ${cpChips('ore', ORE_CHIPS, ORE_OPTS, cp.ore, cpFOre, fmtOre)}
      ${cp.oreAuto ? '<p class="cp-hint">Proposto in base a quando hai premuto «In corso». Cambialo se serve.</p>' : ''}
      <h3 class="cp-q cp-q2">Quante persone eravate?</h3>
      ${cpChips('pers', PERS_CHIPS, PERS_OPTS, cp.pers, v => String(v), v => v + ' persone')}`;
  }
  if (s === 3) {
    const locked = !!j.noteLavoratore, nf = usingDb && !fotoOf(j.id).filter(f => !f.doc).length;
    return `<h3 class="cp-q">${cp.dc ? 'Cosa manca? Perché bisogna tornare?' : 'Nota per l’ufficio'} <small>${cp.dc && !locked ? '(obbligatoria)' : '(facoltativa)'}</small></h3>
      ${locked ? `<div class="wnote-sent"><span class="fl">Già inviata</span><p>${esc(j.noteLavoratore)}</p></div>`
        : `<div class="cp-chips cp-phr">${(cp.dc ? DC_QUICK : NOTE_QUICK).map(t => `<button type="button" class="cp-phrase" data-act="cp-phr" data-t="${esc(t)}">+ ${esc(t)}</button>`).join('')}</div>
        <textarea id="cpNote" class="cp-ta" maxlength="500" rows="3" placeholder="${cp.dc ? 'Scrivi qui cosa manca e perché bisogna tornare' : 'Scrivi qui materiale sostituito e descrizione manutenzione svolta'}">${esc(cp.note)}</textarea>
        <p class="cp-hint">Dopo la chiusura la nota non si modifica più.</p>`}
      <div class="cp-sighead"><h3 class="cp-q cp-q2">Firma del cliente <small>(facoltativa)</small></h3><button type="button" class="cp-link" data-act="cp-sig-clear">Cancella</button></div>
      <canvas id="sigPad" class="cp-sig" width="600" height="260" aria-label="Riquadro per la firma"></canvas>
      <p class="cp-hint" id="sigHint">${cp.sig ? 'Firma acquisita. Scrivi sotto il nome di chi ha firmato.' : 'Fai firmare il cliente qui sopra con il dito. Se non firma, vai avanti lo stesso.'}</p>
      <label class="cp-field"><span>Nome di chi firma</span><input id="cpSigNome" maxlength="80" autocomplete="off" value="${esc(cp.sigNome)}"></label>
      <label class="cp-field"><span>Ruolo (facoltativo)</span><input id="cpSigRuolo" maxlength="60" autocomplete="off" placeholder="Es. proprietario, amministratore" value="${esc(cp.sigRuolo)}"></label>
      <div class="cp-foto notice" id="cpFotoN"${nf ? '' : ' hidden'}><span>Nessuna foto del lavoro.</span><button class="btn small" type="button" data-act="cp-foto">${ic('plus', 14)}Aggiungi foto</button></div>`;
  }
  const mat = cp.righe.length ? cp.righe.map(x => `${esc(x.d || x.c)} × ${esc(x.q)}`).join('<br>') : 'Nessuno';
  const nota = j.noteLavoratore ? esc(j.noteLavoratore) + ' <small>(già inviata)</small>' : cp.note.trim() ? esc(cp.note.trim()) : 'Nessuna';
  const sum = (n, lb, v) => `<button type="button" class="cp-sum" data-act="cp-goto" data-s="${n}"><span>${lb}</span><b>${v}</b><i>Cambia ›</i></button>`;
  return `<h3 class="cp-q">Controlla e conferma</h3>
    ${sum(1, 'Materiale', mat)}
    ${sum(2, 'Durata e persone', esc(hoursTxt({ore: Number(cp.ore), pers: Number(cp.pers)})))}
    ${sum(3, cp.dc ? 'Cosa manca' : 'Nota', nota)}
    ${sum(3, 'Firma del cliente', cp.sig ? 'Sì' + (cp.sigNome.trim() ? ' – ' + esc(cp.sigNome.trim()) : '') : 'No')}
    <p class="cp-warn">Dopo la conferma non potrai più cambiarlo.</p>`;
}
function cpRender(){
  let o = $('#cpOverlay');
  if (!cp) { if (o) { o.hidden = true; o.innerHTML = ''; } document.documentElement.classList.remove('cp-on'); return; }
  const j = cpJob(); if (!j) { cpEnd(); return; }
  if (!o) { o = document.createElement('div'); o.id = 'cpOverlay'; o.className = 'cp-ov'; document.body.appendChild(o); }
  document.documentElement.classList.add('cp-on');
  if (cp.done) {
    o.innerHTML = `<div class="cp-page cp-fine${cp.dc ? ' dc' : ''}" role="status"><div class="cp-tick">${ic(cp.dc ? 'calendar' : 'check', 64)}</div><h2>${cp.dc ? 'Segnato: da completare' : 'Intervento chiuso'}</h2></div>`;
    o.hidden = false; return;
  }
  const bar = Array.from({length: CP_STEPS}, (_, i) => `<span${i < cp.step ? ' class="on"' : ''}></span>`).join('');
  const last = cp.step === CP_STEPS;
  const main = last ? `<button type="button" class="cp-next ${cp.dc ? 'dc' : 'ok'}" data-act="cp-ok">${ic(cp.dc ? 'calendar' : 'check', 22)}${cp.dc ? 'Conferma: da completare' : 'Chiudi intervento'}</button>`
    : `<button type="button" class="cp-next" data-act="cp-next">Avanti ›</button>`;
  const anim = cp.dir ? (cp.dir > 0 ? ' cp-fwd' : ' cp-bwd') : ''; cp.dir = 0;
  o.innerHTML = `<div class="cp-page" role="dialog" aria-modal="true" aria-label="${cp.dc ? 'Da completare' : 'Chiudi intervento'}">
    <div class="cp-head"><div class="cp-tit"><p>${cp.dc ? 'Da completare' : 'Chiudi intervento'}</p><h2>${esc(j.cliente)}</h2></div>
      <button type="button" class="cp-x" data-act="cp-x" aria-label="Esci">${ic('x', 24)}</button></div>
    <div class="cp-prog" aria-hidden="true">${bar}</div><p class="cp-pl">Passo ${cp.step} di ${CP_STEPS}</p>
    <div class="cp-body" id="cpBody"><div class="cp-step${anim}" data-step="${cp.step}">${cpStepHtml(j)}</div></div>
    <div class="cp-foot">${main}<button type="button" class="cp-back" data-act="cp-back">‹ Indietro</button></div>
    ${cp.ask ? `<div class="cp-ask" role="alertdialog" aria-modal="true"><div><p>${esc(cp.ask.t)}</p><div class="cp-askb"><button type="button" class="cp-big yes" data-act="cp-ask-yes">${esc(cp.ask.y)}</button><button type="button" class="cp-big no" data-act="cp-ask-no">${esc(cp.ask.n)}</button></div></div></div>` : ''}
  </div>`;
  o.hidden = false;
  if (cp.step === 3) cpSigInit();
  cpKb();
}
/* ridisegno dell'app (ascoltatori di Firebase, catalogo caricato): si aggiornano solo i pezzi vivi del passo, niente perdite */
function cpSync(){
  if (!cp || cp.done) return;
  const j = cpJob();
  if (!j) { cpEnd(); return; }
  if (isClosed(stOf(j))) { cpEnd(); toast('L’intervento è già stato chiuso.'); return; }
  if (cp.step === 1) { const r = $('#cpRes'); if (r) r.innerHTML = cpResHtml(); }
  if (cp.step === 3) { const n = $('#cpFotoN'); if (n) n.hidden = !(usingDb && !fotoOf(j.id).filter(f => !f.doc).length); }
}
/* ridisegno del passo con il cursore rimesso dov'era (ricerca, nota, nome) */
function cpRedraw(){
  const a = document.activeElement, fid = a && a.id && /^cp/.test(a.id) ? a.id : '', fs = fid ? a.selectionStart : null;
  const b = $('#cpBody'), sc = b ? b.scrollTop : 0;
  cpRender();
  const nb = $('#cpBody'); if (nb) nb.scrollTop = sc;
  if (fid) { const n = document.getElementById(fid); if (n) { n.focus({preventScroll: true}); try { if (fs !== null) n.setSelectionRange(fs, fs); } catch(e){} } }
}
function cpSigInit(){
  const c = $('#sigPad'); if (!c) return;
  sigSetup(c); sigInk = !!cp.sig;
  if (cp.sig) { const im = new Image(); im.onload = () => { const x = c.getContext('2d'); x.drawImage(im, 0, 0, c.width, c.height); }; im.src = cp.sig; }
  const save = () => { if (cp && sigInk) cp.sig = c.toDataURL('image/jpeg', 0.85); };
  c.addEventListener('pointerup', save); c.addEventListener('pointercancel', save);
}
function cpGo(step, dir){ if (!cp) return; cp.step = Math.max(1, Math.min(CP_STEPS, step)); cp.dir = dir; cpRender(); const b = $('#cpBody'); if (b) b.scrollTop = 0; }
function cpNext(){
  if (!cp) return; const j = cpJob(); if (!j) return;
  if (cp.step === 1) {
    if (cp.mat === null) { toast('Rispondi SÌ o NO.'); return; }
    if (cp.mat && !cp.righe.length) { cpAsk('Non hai aggiunto materiale. Continuare senza?', 'Sì', 'No', () => { cp.mat = false; cpGo(2, 1); }); return; }
  }
  if (cp.step === 2) { if (!Number(cp.ore)) { toast('Indica quanto è durato il lavoro.'); return; } if (!Number(cp.pers)) { toast('Indica quante persone eravate.'); return; } }
  if (cp.step === 3) {
    if (cp.dc && !(j.noteLavoratore && j.noteLavoratore.length >= 3) && cp.note.trim().length < 3) { toast('Scrivi cosa manca o perché bisogna tornare.'); const n = $('#cpNote'); if (n) n.focus(); return; }
  }
  cpGo(cp.step + 1, 1);
}
function cpAsk(t, y, n, fn){ cp.ask = {t, y, n, fn}; cpRedraw(); }
/* «‹ Indietro», tasto Indietro di Android: passo precedente; al passo 1 esce */
function cpBack(){
  if (!cp || cp.done) return;
  if (cp.ask) { cp.ask = null; cpRedraw(); return; }
  if (cp.step > 1) { cpGo(cp.step - 1, -1); return; }
  cpExit();
}
function cpExit(){
  if (!cp) return;
  if (cpDirty()) { cpAsk('Uscire? Quello che hai inserito non viene salvato.', 'Esci', 'Resta', cpEnd); return; }
  cpEnd();
}
/* chiude la procedura e toglie la voce aggiunta alla cronologia */
function cpEnd(){
  const was = !!cp; cp = null; cpRender();
  if (was && history.state && history.state.cp) { cpPopIgnore++; try { history.back(); } catch(e){ cpPopIgnore--; } }
}
window.addEventListener('popstate', () => {
  if (cpPopIgnore) { cpPopIgnore--; return; }
  if (!cp || cp.done) return;
  const wasStep = cp.step, hadAsk = !!cp.ask;
  cpBack();
  if (cp && (cp.step !== wasStep || hadAsk || cp.ask)) { try { history.pushState({cp: 1}, ''); } catch(e){} }
});
function cpMatAdd(v){
  const done = matSynced(cpJob() || {}), c = normCode(v.codice), l = cp.righe;
  const i = l.findIndex(x => x.c === c && !done.includes(x.k));
  if (i >= 0) l[i] = Object.assign({}, l[i], {q: Math.min(999, (Number(l[i].q) || 0) + 1)});
  else {
    if (l.length >= MAT_MAX) { toast('Numero massimo di righe raggiunto.'); return; }
    const r = {k: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), c, d: String(v.d || '').slice(0, 120), m: String(v.m || '').slice(0, 30), q: 1};
    if (v.articoloId) r.a = v.articoloId;
    l.push(r);
  }
  cp.q = ''; cpRedraw();
  const n = $('#cpQ'); if (n) { n.value = ''; n.focus({preventScroll: true}); }
  toast('Aggiunto: ' + (v.d || c) + (i >= 0 ? ' (ora ' + l[i].q + ')' : ''));
}
/* conferma: una sola scrittura dell'intervento (+ la firma, se c'è) */
function cpConfirm(){
  if (!cp || cp.done) return;
  const j = cpJob(); if (!j) { cpEnd(); return; }
  if (isClosed(stOf(j))) { cpEnd(); toast('L’intervento è già stato chiuso.'); return; }
  const ore = Number(cp.ore) || 0, pers = Number(cp.pers) || 0;
  if (!ore || !pers) { cpGo(2, -1); toast(!ore ? 'Indica quanto è durato il lavoro.' : 'Indica quante persone eravate.'); return; }
  if (cp.dc && !(j.noteLavoratore && j.noteLavoratore.length >= 3) && cp.note.trim().length < 3) { cpGo(3, -1); toast('Scrivi cosa manca o perché bisogna tornare.'); return; }
  lsSet(persKey(), String(pers));
  const id = j.id, dc = cp.dc;
  j.causale = hoursPack(ore, pers);
  const note = cp.note.trim().slice(0, 500); if (note && !j.noteLavoratore) j.noteLavoratore = note;
  const righe = cp.mat === false ? cp.righe.filter(x => cpLocked(x.k)) : cp.righe;
  if (!sameVal(righe, matLines(j)) && (righe.length || matLines(j).length)) j.matUsato = righe.map(x => Object.assign({}, x));
  furAddJob(j, righe);   // Il mio furgone (js/furgone.js): il materiale usato va nella lista da ricaricare, una volta sola
  if (cp.sig && usingDb) {
    const now = new Date().toISOString(), nome = cp.sigNome.trim().slice(0, 80), ruolo = cp.sigRuolo.trim().slice(0, 60);
    const fdoc = {id, jobId: id, workerId: j.workerId || '', giorno: j.data, nome, ruolo, quando: now, da: 'lavoratore', w: 600, h: 260, data: cp.sig};
    firmaCache[id] = fdoc;
    fb.setDoc(fb.doc(fb.db, 'firme', id), fdoc).catch(e => toast(e && e.code === 'permission-denied' ? 'Firma non salvata: permesso negato.' : 'Firma non salvata. Riprova.'));
    j.firmaIl = now; j.firmaNome = nome; j.firmaRuolo = ruolo;
  }
  cp.done = true; cpRender();
  setStato(id, dc ? 'da_completare' : 'fatto');   // stato + esitoIl + esitoDa, poi persist: un unico aggiornamento con agg
  setTimeout(() => { if (!cp || !cp.done) return; wOpenId = null; cpEnd(); render(); if (dc) toast('Segnato «Da completare»: l’ufficio lo riprogramma.'); }, 1500);   // «Fatto»: basta la schermata verde, niente toast doppione
}
/* tastiera aperta: la pagina si adatta allo spazio visibile, la barra di «Avanti» si nasconde */
function cpKb(){
  const o = $('#cpOverlay'), vv = window.visualViewport; if (!o || !cp || !vv) return;
  const kb = window.innerHeight - vv.height > 140;
  o.classList.toggle('cp-kb', kb);
  o.style.height = kb ? vv.height + 'px' : ''; o.style.top = kb ? vv.offsetTop + 'px' : '';
  const a = document.activeElement;
  if (kb && a && o.contains(a) && /INPUT|TEXTAREA/.test(a.tagName)) setTimeout(() => { try { a.scrollIntoView({block: a.id === 'cpQ' ? 'start' : 'center'}); } catch(e){} }, 60);
}
if (window.visualViewport) { window.visualViewport.addEventListener('resize', cpKb); window.visualViewport.addEventListener('scroll', cpKb); }

/* tocchi, campi e scelte della procedura */
document.addEventListener('click', e => {
  if (!cp) return;
  const t = e.target.closest && e.target.closest('[data-act^="cp-"]'); if (!t) return;
  switch (t.dataset.act) {
    case 'cp-yes': if (cp.mat !== true) { cp.mat = true; catEnsure(); cpRedraw(); setTimeout(() => { const n = $('#cpQ'); if (n) n.focus(); }, 0); } break;
    case 'cp-no': {
      const libere = cp.righe.filter(x => !cpLocked(x.k));
      if (libere.length) { cpAsk('Hai aggiunto ' + plural(libere.length, 'articolo', 'articoli') + '. Toglierli e dire che non hai usato materiale?', 'Sì, togli', 'No', () => { cp.righe = cp.righe.filter(x => cpLocked(x.k)); cp.mat = false; cp.ask = null; cpGo(2, 1); }); break; }
      cp.mat = false; cpGo(2, 1); break;
    }
    case 'cp-f': cp.f = t.dataset.f || ''; cpRedraw(); break;
    case 'cp-pick': { const v = matCerca(cp.q, 40, cp.f || '').find(x => x.key === t.dataset.key); if (v) cpMatAdd(v); break; }
    case 'cp-q': { const k = t.dataset.k, d = Number(t.dataset.d) || 0; if (cpLocked(k)) break; cp.righe = cp.righe.map(x => x.k === k ? Object.assign({}, x, {q: Math.max(1, Math.min(999, (Number(x.q) || 0) + d))}) : x); cpRedraw(); break; }
    case 'cp-del': { const x = cp.righe.find(r => r.k === t.dataset.k); if (!x || cpLocked(x.k)) break; cpAsk('Togliere «' + (x.d || x.c) + '»?', 'Togli', 'No', () => { cp.righe = cp.righe.filter(r => r.k !== x.k); cp.ask = null; cpRedraw(); }); break; }
    case 'cp-ore': cp.ore = Number(t.dataset.v); cp.oreAuto = false; cpRedraw(); break;
    case 'cp-pers': cp.pers = Number(t.dataset.v); cpRedraw(); break;
    case 'cp-phr': { const n = $('#cpNote'); const cur = cp.note.replace(/[\s.;,]+$/, ''); cp.note = (cur ? cur + '. ' : '') + t.dataset.t; if (n) { n.value = cp.note; } break; }
    case 'cp-sig-clear': { const c = $('#sigPad'); if (c) { const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); } sigInk = false; cp.sig = null; const h = $('#sigHint'); if (h) h.textContent = 'Fai firmare il cliente qui sopra con il dito. Se non firma, vai avanti lo stesso.'; break; }
    case 'cp-foto': { const i = document.querySelector('input[data-fotoin="' + cp.id + '"]'); if (i) i.click(); else toast('Aggiungi le foto dalla scheda dell’intervento.'); break; }
    case 'cp-goto': cpGo(Number(t.dataset.s) || 1, -1); break;
    case 'cp-next': cpNext(); break;
    case 'cp-back': cpBack(); break;
    case 'cp-x': cpExit(); break;
    case 'cp-ok': cpConfirm(); break;
    case 'cp-ask-yes': { const fn = cp.ask && cp.ask.fn; cp.ask = null; if (fn) fn(); if (cp && !cp.done) cpRedraw(); break; }
    case 'cp-ask-no': cp.ask = null; cpRedraw(); break;
  }
});
document.addEventListener('input', e => {
  if (!cp) return; const t = e.target;
  if (t.id === 'cpQ') { cp.q = t.value; const r = $('#cpRes'); if (r) r.innerHTML = cpResHtml(); }
  else if (t.id === 'cpNote') cp.note = t.value;
  else if (t.id === 'cpSigNome') cp.sigNome = t.value;
  else if (t.id === 'cpSigRuolo') cp.sigRuolo = t.value;
});
document.addEventListener('change', e => {
  if (!cp) return; const t = e.target;
  if (t.dataset && t.dataset.cpsel) { const v = Number(t.value) || 0; if (!v) return; if (t.dataset.cpsel === 'ore') { cp.ore = v; cp.oreAuto = false; } else cp.pers = v; cpRedraw(); }
});
document.addEventListener('keydown', e => { if (cp && e.key === 'Escape') { e.preventDefault(); cpBack(); } });
document.addEventListener('focusin', () => { if (cp) setTimeout(cpKb, 250); });
