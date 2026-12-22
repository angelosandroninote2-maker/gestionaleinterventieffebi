/* Il mio furgone (v66): lista delle cose da ricaricare nel furgone, SOLO per il lavoratore e solo il suo.
   Documento furgoni/{workerId} = {righe: [{id, chiave, d, q, auto, da:[{jobId, cliente}]}], fatti: [«jobId|riga»…], aggiornato}.
   Righe automatiche: materiale indicato chiudendo un intervento (cpConfirm → furAddJob); righe a mano: descrizione + pezzi.
   Nessun prezzo, nessun movimento di magazzino: è solo un promemoria. */
'use strict';

/* ---------- Furgone del lavoratore ---------- */
const FUR_MAX = 80, FUR_FATTI = 200, FUR_DA = 10;
const FUR_FREQ = ['Nastro isolante', 'Fascette', 'Silicone', 'Tasselli', 'Viti', 'Guaina'];
let furW = {righe: [], fatti: []};   // stato del furgone (dal listener di furgoni/{myWorkerId})
let furPronto = false;               // primo snapshot arrivato: prima non si scrive (si rischierebbe di cancellare righe)
let furPend = [];                    // interventi chiusi prima che il furgone fosse letto: si aggiungono all'arrivo
let furOn = false;                   // pagina aperta
let furSheet = null;                 // null | 'add' | 'clear'
let furDraft = {d: '', q: 1};
let furHist = 0, furPopIgn = 0;

const furTxt = (s, n) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, n);
const furKey = d => furTxt(d, 200).toLowerCase();
const furQ = v => Math.max(1, Math.min(999, Math.round(Number(v)) || 1));
const furId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
function furNorm(x){
  const o = x && typeof x === 'object' ? x : {};
  const righe = (Array.isArray(o.righe) ? o.righe : []).filter(r => r && typeof r === 'object' && r.d).slice(0, FUR_MAX).map(r => {
    const n = {id: String(r.id || furId()).slice(0, 40), chiave: String(r.chiave || furKey(r.d)).slice(0, 220), d: furTxt(r.d, 80), q: furQ(r.q), auto: !!r.auto};
    if (n.auto) n.da = (Array.isArray(r.da) ? r.da : []).filter(Boolean).slice(0, FUR_DA).map(a => ({jobId: String(a.jobId || '').slice(0, 60), cliente: furTxt(a.cliente, 80)}));
    return n;
  });
  const fatti = (Array.isArray(o.fatti) ? o.fatti : []).map(String).slice(-FUR_FATTI);
  return {righe, fatti};
}
const furCount = () => furW.righe.length;

/* ---------- ascolto e salvataggio ---------- */
function furSub(){
  furW = {righe: [], fatti: []}; furPronto = false; furPend = []; furOn = false; furSheet = null; furHist = 0;
  if (role !== 'lavoratore' || !myWorkerId || !fb) return;
  unsubs.push(fb.onSnapshot(fb.doc(fb.db, 'furgoni', myWorkerId), s => {
    furW = furNorm(s.exists() ? s.data() : null);
    const prima = !furPronto; furPronto = true;
    if (prima && furPend.length) { const l = furPend; furPend = []; let ch = false; l.forEach(([j, r]) => { if (furUnisciJob(j, r)) ch = true; }); if (ch) furSave(); }
    render();
  }, e => { logErr('Furgone del lavoratore: ' + ((e && (e.code || e.message)) || e), 'letture'); if (e && e.code === 'permission-denied') furPronto = false; }));
}
function furSave(){
  furW.aggiornato = new Date().toISOString();
  if (!usingDb || !fb || !myWorkerId) return;
  const doc = {righe: furW.righe.map(r => Object.assign({}, r, r.da ? {da: r.da.map(a => Object.assign({}, a))} : {})), fatti: furW.fatti.slice(-FUR_FATTI), aggiornato: furW.aggiornato};
  fb.setDoc(fb.doc(fb.db, 'furgoni', myWorkerId), doc).catch(e => {
    toast(e && e.code === 'permission-denied' ? 'Furgone non salvato: permesso negato (regole Firestore da aggiornare)' : 'Furgone non salvato. Riprova.');
    logErr('Furgone non salvato: ' + ((e && (e.code || e.message)) || e), 'scritture');
  });
}

/* ---------- unione delle righe ---------- */
function furMerge(r){
  const l = furW.righe, i = l.findIndex(x => x.chiave === r.chiave);
  if (i >= 0) {
    const x = Object.assign({}, l[i], {q: furQ((Number(l[i].q) || 0) + r.q)});
    if (r.da) { const da = (x.da || []).slice(); r.da.forEach(a => { if (a.cliente && !da.some(b => b.cliente === a.cliente) && da.length < FUR_DA) da.push(a); }); x.da = da; }
    l[i] = x; return true;
  }
  if (l.length >= FUR_MAX) return false;
  l.push(Object.assign({id: furId()}, r)); return true;
}
/* materiale di un intervento chiuso: ogni riga aggiunta UNA volta sola (v73: fatti = «intervento|riga», così il materiale della
   seconda giornata entra). Compatibilità: un vecchio «intervento» da solo in fatti vuol dire che le righe di allora sono già
   entrate; si riconoscono perché l'ufficio le ha già registrate (matSyncK), le altre sono nuove. */
const furRigaKey = (id, x) => id + '|' + String(x.k || x.c || x.d || '').slice(0, 60);
function furUnisciJob(j, righe){
  if (!j || !j.id) return false;
  const vecchio = furW.fatti.includes(j.id), sync = Array.isArray(j.matSyncK) ? j.matSyncK.map(String) : [];
  const nuove = (righe || []).filter(x => x && !furW.fatti.includes(furRigaKey(j.id, x)) && !(vecchio && (!sync.length || sync.includes(String(x.k)))));
  if (!nuove.length) return false;
  let pieno = false;
  nuove.forEach(x => {
    furW.fatti.push(furRigaKey(j.id, x));
    const q = Math.round(Number(x.q) || 0); if (q <= 0) return;
    const d = furTxt(x.d || x.c, 80); if (!d) return;
    const c = furTxt(x.c, 60);
    if (!furMerge({chiave: c ? c : furKey(d), d, q: furQ(q), auto: true, da: [{jobId: j.id, cliente: furTxt(j.cliente, 80)}]})) pieno = true;
  });
  if (furW.fatti.length > FUR_FATTI) furW.fatti = furW.fatti.slice(-FUR_FATTI);
  if (pieno) setTimeout(() => toast('Il furgone è pieno (' + FUR_MAX + ' righe): togli quelle già ricaricate.'), 1800);
  return true;
}
/* chiamata da cpConfirm (js/chiusura.js) prima di setStato */
function furAddJob(j, righe){
  if (role !== 'lavoratore' || !j || !j.id) return;
  const copia = (righe || []).map(x => Object.assign({}, x));
  if (!furPronto) { furPend = furPend.filter(p => p[0].id !== j.id); furPend.push([{id: j.id, cliente: j.cliente, matSyncK: (j.matSyncK || []).slice()}, copia]); return; }
  if (furUnisciJob(j, copia)) furSave();
}

/* ---------- apertura, chiusura, Indietro di Android ---------- */
function furOpen(){
  furOn = true; furSheet = null; wOpenId = null;
  if (!furHist) { furHist = 1; try { history.pushState({fur: 1}, ''); } catch(e){} }
  render(); window.scrollTo(0, 0);
}
function furUnpush(){
  if (!furHist) return; furHist = 0;
  if (history.state && history.state.fur) { furPopIgn++; try { history.back(); } catch(e){ furPopIgn--; } }
}
function furClose(){ furOn = false; furSheet = null; furUnpush(); render(); window.scrollTo(0, 0); }
/* chiamata da go(): cambiando pagina il furgone si chiude */
function furReset(){ if (!furOn && !furHist) return; furOn = false; furSheet = null; furUnpush(); }
window.addEventListener('popstate', () => {
  if (furPopIgn) { furPopIgn--; return; }
  if (!furHist) return;
  if (furSheet) { furSheet = null; furRender(); try { history.pushState({fur: 1}, ''); } catch(e){} return; }
  furHist = 0; furOn = false; render(); window.scrollTo(0, 0);
});

/* ---------- pagina ---------- */
const furSort = (a, b) => a.d.localeCompare(b.d, 'it');
function furRowHtml(r){
  const cli = r.auto ? [...new Set((r.da || []).map(a => a.cliente).filter(Boolean))].join(', ') : '';
  return `<div class="fur-row"><span class="fur-qta"><b>${esc(r.q)}</b><small>pz</small></span>
    <span class="fur-txt"><strong>${esc(r.d)}</strong>${r.auto ? (cli ? `<small>${esc(cli)}</small>` : '') : '<em class="fur-mano">a mano</em>'}</span>
    <button type="button" class="fur-del" data-act="fur-del" data-id="${esc(r.id)}" aria-label="Togli «${esc(r.d)}» dal furgone">${ic('x', 22)}</button></div>`;
}
function furPageHtml(){
  const n = furCount(), auto = furW.righe.filter(r => r.auto).sort(furSort), mano = furW.righe.filter(r => !r.auto).sort(furSort);
  const sub = !furPronto ? 'Carico il furgone…' : n ? 'Cose da ricaricare · ' + plural(n, 'riga', 'righe') : 'Niente da ricaricare';
  return `<div class="fur-page">
    <div class="fur-head"><button type="button" class="fur-back" data-act="fur-close" aria-label="Indietro">${ic('left', 26)}</button>
      <h2 class="fur-tit">${ic('van', 24)}Il mio furgone</h2>
      ${n ? `<button type="button" class="fur-clear" data-act="fur-clear">${ic('trash', 16)}Svuota tutto</button>` : ''}
      <p class="fur-sub">${esc(sub)}</p></div>
    <button type="button" class="fur-add" data-act="fur-add"${furPronto ? '' : ' disabled'}>${ic('plus', 22)}Aggiungi a mano</button>
    ${auto.length ? `<div class="fur-sec"><span>Usato negli interventi</span><span>Automatico</span></div><div class="fur-list">${auto.map(furRowHtml).join('')}</div>` : ''}
    ${mano.length ? `<div class="fur-sec"><span>Aggiunte a mano</span></div><div class="fur-list">${mano.map(furRowHtml).join('')}</div>` : ''}
    ${furPronto && !n ? `<div class="fur-vuoto">${ic('check', 34)}<p>Il furgone è a posto. Quando chiudi un intervento, il materiale usato compare qui.</p></div>` : ''}
  </div>`;
}
function furSheetHtml(){
  if (furSheet === 'add') {
    const okAdd = furTxt(furDraft.d, 80).length >= 2;
    return `<div class="fur-sheet" role="dialog" aria-modal="true" aria-labelledby="furAddT"><div class="fur-grab"></div>
      <h3 id="furAddT">Cosa manca nel furgone?</h3><p class="fur-hint">Scrivi la cosa o tocca una di quelle frequenti.</p>
      <label class="fur-field"><span>Cosa</span><input id="furCosa" maxlength="80" autocomplete="off" enterkeyhint="done" value="${esc(furDraft.d)}" placeholder="Es. silicone trasparente"></label>
      <div class="fur-chips">${FUR_FREQ.map(t => `<button type="button" class="fur-chip" data-act="fur-chip" data-t="${esc(t)}" aria-pressed="${furDraft.d === t}">${esc(t)}</button>`).join('')}</div>
      <p class="fur-lbl">Quanti</p>
      <div class="fur-step"><button type="button" data-act="fur-qty" data-d="-1" aria-label="Meno">−</button><b id="furQv">${esc(furDraft.q)}</b><button type="button" data-act="fur-qty" data-d="1" aria-label="Più">＋</button></div>
      <div class="fur-btns"><button type="button" class="fur-no" data-act="fur-add-no">Annulla</button><button type="button" class="fur-ok" id="furAddOk" data-act="fur-add-ok"${okAdd ? '' : ' disabled'}>Aggiungi</button></div></div>`;
  }
  if (furSheet === 'clear') {
    const n = furCount();
    return `<div class="fur-ask" role="alertdialog" aria-modal="true" aria-labelledby="furClrT"><span class="fur-askic">${ic('trash', 26)}</span>
      <h3 id="furClrT">Svuotare il furgone?</h3><p>Hai ricaricato tutto? Le ${n} ${n === 1 ? 'riga viene cancellata' : 'righe vengono cancellate'}. Non si può annullare.</p>
      <div class="fur-btns"><button type="button" class="fur-no" data-act="fur-clear-no">No</button><button type="button" class="fur-ok" data-act="fur-clear-ok">Sì, svuota</button></div></div>`;
  }
  return '';
}
/* finestre sopra la pagina (Aggiungi a mano, Svuota tutto); la pagina sta in #app (renderWorkerApp) */
function furRender(full){
  if (full && furOn && role === 'lavoratore') { const a = $('#app'); if (a) a.innerHTML = furPageHtml(); }
  let o = $('#furOv');
  if (!furOn || !furSheet) { if (o) { o.hidden = true; o.innerHTML = ''; o.dataset.k = ''; } return; }
  if (!o) { o = document.createElement('div'); o.id = 'furOv'; o.className = 'fur-ov'; document.body.appendChild(o); }
  if (!o.hidden && o.dataset.k === furSheet) { if (furSheet === 'add') furAddSync(); return; }   // già aperta: non perdere quello che si sta scrivendo
  o.innerHTML = furSheetHtml(); o.dataset.k = furSheet; o.hidden = false;
}
function furAddSync(){
  const b = $('#furAddOk'); if (b) b.disabled = furTxt(furDraft.d, 80).length < 2;
  const q = $('#furQv'); if (q) q.textContent = furDraft.q;
  document.querySelectorAll('#furOv .fur-chip').forEach(c => c.setAttribute('aria-pressed', String(c.dataset.t === furDraft.d)));
}

/* ---------- azioni ---------- */
function furAddOpen(){
  if (!furPronto) return;
  furDraft = {d: '', q: 1}; furSheet = 'add'; furRender();
  setTimeout(() => { const i = $('#furCosa'); if (i) i.focus(); }, 60);
}
function furSheetClose(){ furSheet = null; furRender(); }
function furChip(t){ furDraft.d = t; const i = $('#furCosa'); if (i) i.value = t; furAddSync(); }
function furQty(d){ furDraft.q = furQ(furDraft.q + d); furAddSync(); }
function furCosaInput(v){ furDraft.d = v; furAddSync(); }
function furAddOk(){
  const d = furTxt(furDraft.d, 80); if (d.length < 2) { toast('Scrivi cosa manca.'); return; }
  const q = furQ(furDraft.q);
  if (!furMerge({chiave: 'm:' + furKey(d), d, q, auto: false})) { toast('Il furgone è pieno (' + FUR_MAX + ' righe): togli quelle già ricaricate.'); return; }
  furSheet = null; furSave(); render(); toast('Aggiunto al furgone: ' + d + ' (' + q + ' pz)');
}
function furDel(id){
  const i = furW.righe.findIndex(r => r.id === id); if (i < 0) return;
  const r = furW.righe[i]; furW.righe.splice(i, 1); furSave(); render();
  toast('Tolto dal furgone', 'Annulla', () => {
    if (furW.righe.some(x => x.id === r.id)) return;
    const j = furW.righe.findIndex(x => x.chiave === r.chiave);
    if (j >= 0) { const x = furW.righe[j]; furW.righe[j] = Object.assign({}, x, {q: furQ(x.q + r.q), da: r.da || x.da ? [...(x.da || []), ...(r.da || []).filter(a => !(x.da || []).some(b => b.cliente === a.cliente))].slice(0, FUR_DA) : undefined}); if (!furW.righe[j].da) delete furW.righe[j].da; }
    else if (furW.righe.length < FUR_MAX) furW.righe.splice(Math.min(i, furW.righe.length), 0, r);
    else { toast('Il furgone è pieno: non posso rimettere la riga.'); return; }
    furSave(); render(); toast('Rimesso nel furgone.');
  });
  clearTimeout(toastT); toastT = setTimeout(() => { const t = $('#toast'); if (t) t.hidden = true; toastFn = null; }, 5000);   // «Annulla» per 5 secondi
}
function furClearAsk(){ if (!furCount()) return; furSheet = 'clear'; furRender(); }
function furClearOk(){ furW.righe = []; furSheet = null; furSave(); render(); toast('Furgone svuotato.'); }
