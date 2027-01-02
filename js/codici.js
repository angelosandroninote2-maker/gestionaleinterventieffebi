/* Codici RH (v86; dal v87 più codici per cliente): testo in clienti.codRH, una riga per codice («Nome: codice» o solo «codice»), pagina «Codici» dell'ufficio. Il lavoratore non legge i clienti:
   il codice si copia nell'intervento (interventi.codRH), come il riassunto dell'impianto. Nessuna lettura in più. */
'use strict';
/* ---------- codici RH ---------- */
const RH_PASSO = 30, RH_MAX = 40, RH_NOME = 30, RH_N = 10;   // lunghezza del codice, lunghezza del nome, codici per cliente
let rhQ = '', rhLim = RH_PASSO, rhTutti = false, rhEd = null;   // rhEd = {id, l: [{n, c, o}], tolti}: cliente che si sta modificando nella riga (o = riga già salvata)
/* testo → elenco {n: nome, c: codice}: il nome è quello prima del primo «: »; le righe senza codice si saltano */
function rhCodici(testo){
  return String(testo == null ? '' : testo).split(/\r\n|\r|\n/).map(r => {
    r = r.trim() + ' '; const i = r.indexOf(': ');
    return i < 0 ? {n: '', c: r.trim()} : {n: r.slice(0, i).trim(), c: r.slice(i + 2).trim()};
  }).filter(x => x.c);
}
const rhRigaTesto = x => x.n ? x.n + ': ' + x.c : x.c;
/* elenco pulito, senza limite di numero: niente doppioni (un codice senza nome è un doppione se lo stesso codice c'è anche con il nome) */
function rhUnici(l){
  const p = l.map(x => {
    const n = String(x.n || '').replace(/[:\s]+/g, ' ').trim().slice(0, RH_NOME).trim();
    let c = String(x.c || '').replace(/[\r\n]+/g, ' ').trim().slice(0, RH_MAX).trim();
    if (!n) c = c.replace(/[:\s]+$/, '');   // «123:» senza nome si rileggerebbe come un nome
    return {n, c};
  }).filter(x => x.c);
  return p.filter((x, i) => x.n ? p.findIndex(y => y.c === x.c && y.n.toLowerCase() === x.n.toLowerCase()) === i
    : !p.some((y, k) => y.c === x.c && (y.n || k < i)));
}
const rhTesto = l => rhUnici(l).slice(0, RH_N).map(rhRigaTesto).join('\n');
const rhPulito = v => rhTesto(rhCodici(v));
/* modulo dell'Anagrafica: campo a più righe e controllo prima di salvare (senza, i codici in più sparirebbero in silenzio) */
const rhCampoHtml = v => `<label class="field span2"><span>Codici RH (uno per riga, es. Cancello: 12345)</span><textarea name="codRH" class="rh-ta" rows="2" autocomplete="off" spellcheck="false">${esc(v.codRH || '')}</textarea></label>`;
function rhErrore(testo){
  const l = rhCodici(testo);
  if (rhUnici(l).length > RH_N) return 'Troppi codici RH: al massimo ' + RH_N + ' per cliente.';
  if (l.some(x => x.c.length > RH_MAX)) return 'Codice RH troppo lungo: al massimo ' + RH_MAX + ' caratteri.';
  if (l.some(x => x.n.length > RH_NOME)) return 'Nome del codice RH troppo lungo: al massimo ' + RH_NOME + ' caratteri.';
  const r = String(testo || '').split(/\r\n|\r|\n/).find(r => r.trim() && !rhCodici(r).length);
  return r ? 'Codici RH: manca il codice dopo «' + r.trim() + '».' : '';
}
/* riquadro scuro del lavoratore: un codice senza nome come sempre, altrimenti l'elenco con i nomi. Nessun tasto copia */
function rhWorkerHtml(testo){
  if (!testo) return '';
  const l = rhCodici(testo);
  if (!l.length || (l.length === 1 && !l[0].n)) return `<div class="rh-wbox"><span>CODICE RH</span><b>${esc(l.length ? l[0].c : testo)}</b></div>`;
  return `<div class="rh-wbox"><span>CODICI RH</span>${l.map(x => `<div class="rh-wv">${x.n ? `<em>${esc(x.n)}</em>` : ''}<b>${esc(x.c)}</b></div>`).join('')}</div>`;
}
/* codice dell'intervento ricalcolato dalla copia locale dei clienti (cliente non in memoria: resta com'era) */
function rhAgg(j){
  if (!canWrite || !j || j.rip || j.mul) return;
  if (!j.clienteId) { delete j.codRH; return; }
  const c = clienteById(j.clienteId); if (!c) return;
  const v = rhPulito(c.codRH); if (v) j.codRH = v; else delete j.codRH;
}
/* come rhAgg, ma dice se il codice è cambiato */
function rhCambia(j){ const prima = j.codRH || ''; rhAgg(j); return (j.codRH || '') !== prima; }
/* codice cambiato: aggiorna gli interventi APERTI di quel cliente (solo quelli in memoria) */
function rhAggiornaJobs(cid){
  jobs.forEach(j => { if (j.clienteId === cid && !isClosed(stOf(j)) && rhCambia(j)) persist('interventi', j); });
}
/* salva il codice: memoria subito, poi il solo campo del cliente; se non riesce si torna a com'era */
function rhSalva(cid, v){
  const c = clienteById(cid); if (!c || !canWrite) { toast('Cliente non trovato in anagrafica.'); return false; }
  const prev = c.codRH; v = rhPulito(v); if (rhPulito(prev) === v) return true;
  c.codRH = v; clientiCacheSave();
  cliScriviCampi(c, ['codRH']).catch(e => {
    const x = clienteById(cid);
    if (x && rhPulito(x.codRH) === v) { if (prev === undefined) delete x.codRH; else x.codRH = prev; clientiCacheSave(); rhAggiornaJobs(cid); }
    logErr('Codice RH non salvato (' + ((e && (e.code || e.message)) || e) + ')', 'codici');
    if (view === 'codici') refreshCodici(); else render();
    toast(e && e.code === 'permission-denied' ? 'Codice non salvato: permesso negato.' : 'Non sono riuscito a salvare il codice. Riprova.');
  });
  rhAggiornaJobs(cid);
  return true;
}
/* ---------- pagina ---------- */
function rhReset(){ rhQ = ''; rhLim = RH_PASSO; rhTutti = false; rhEd = null; }
function rhLista(){
  const q = anaNorm(rhQ), qc = q.replace(/ /g, '');
  return clienti.filter(c => { const l = rhCodici(c.codRH); return q ? anaMatch(c, q) || l.some(x => anaNorm(x.n + ' ' + x.c).replace(/ /g, '').includes(qc)) : !!l.length; })
    .sort((a, b) => anaColl.compare(nomeCliente(a), nomeCliente(b)));
}
/* codici di una riga: nome piccolo e codice grande, uno sotto l'altro */
function rhCodHtml(l){
  if (!l.length) return '';
  const nomi = l.some(x => x.n);
  return `<div class="rh-cods${nomi ? '' : ' solo'}">${l.map(x => `${nomi ? `<span class="rh-cn">${esc(x.n)}</span>` : ''}<span class="rh-cod${x.c.length > 20 ? ' lungo' : ''}">${esc(x.c)}</span>`).join('')}</div>`;
}
function rhEdHtml(nome){
  const l = rhEd.l, at = 'autocomplete="off" spellcheck="false" enterkeyhint="done"';
  return `<div class="rh-ed">${l.map((x, i) => `<div class="rh-cp">
      <input id="rhN${i}" class="rh-in nm" data-i="${i}" data-k="n" maxlength="${RH_NOME}" value="${esc(x.n)}" aria-label="Nome del codice ${i + 1} di ${nome} (facoltativo)" placeholder="Nome, es. Cancello" ${at}>
      <input id="rhC${i}" class="rh-in" data-i="${i}" data-k="c" maxlength="${RH_MAX}" value="${esc(x.c)}" aria-label="Codice RH ${i + 1} di ${nome}" placeholder="Codice RH" autocapitalize="characters" ${at}>
      <button type="button" class="icon-btn rh-x" data-act="rh-via" data-i="${i}" aria-label="Togli il codice ${i + 1}">${ic('x', 18)}</button></div>`).join('')}
      ${l.length < RH_N ? `<button type="button" class="btn rh-piuc" data-act="rh-nuovo">${ic('plus', 16)}Aggiungi codice</button>` : `<small class="muted">Al massimo ${RH_N} codici per cliente.</small>`}</div>
      <span class="rh-b"><button type="button" class="btn primary" data-act="rh-salva">${ic('check', 16)}Salva</button><button type="button" class="btn" data-act="rh-annulla">Annulla</button></span>`;
}
function rhRiga(c){
  const id = esc(c.id), l = rhCodici(c.codRH), nome = esc(nomeCliente(c)), ind = [c.via, c.citta].filter(Boolean).join(', ');
  const ed = rhEd && rhEd.id === c.id, ha = l.length > 0;
  return `<div class="rh-row${ed ? ' ed' : ''}"><div class="rh-n"><strong>${nome}</strong>${ind ? `<small>${esc(ind)}</small>` : ''}</div>
    ${ed ? rhEdHtml(nome)
    : `${rhCodHtml(l)}<span class="rh-b"><button type="button" class="btn" data-act="rh-mod" data-id="${id}" aria-label="${ha ? 'Modifica i codici di ' : 'Aggiungi il codice di '}${nome}">${ic(ha ? 'edit' : 'plus', 16)}${ha ? 'Modifica' : 'Aggiungi codice'}</button></span>`}</div>`;
}
function rhListHtml(){
  if (usingDb && !clientiLoaded) return '<div class="empty"><h3>Caricamento clienti…</h3></div>';
  const q = rhQ.trim();
  if (!q && !rhTutti) {   // apertura: niente elenco finché non si scrive o non si preme il pulsante
    const tot = clienti.reduce((s, c) => s + rhCodici(c.codRH).length, 0);
    return `<section class="panel rh-start"><p>Scrivi il nome del condominio o della persona</p>${tot ? `<button type="button" class="btn" data-act="rh-tutti">Mostra tutti i codici (${tot})</button>` : ''}</section>`;
  }
  const l = rhLista(), n = Math.min(l.length, rhLim);
  if (!l.length) return `<div class="empty"><h3>${q ? 'Nessun cliente trovato' : 'Nessun codice inserito'}</h3><p>${q ? 'Prova con meno parole.' : 'Cerca un cliente qui sopra e premi «Aggiungi codice».'}</p></div>`;
  return `<section class="panel rh-list">${l.slice(0, n).map(rhRiga).join('')}</section>
    ${n < l.length ? `<div class="morebar"><small class="muted">Mostrati ${n} di ${l.length}</small><button type="button" class="btn small" data-act="rh-piu">Mostra altri ${Math.min(RH_PASSO, l.length - n)}</button></div>` : ''}`;
}
function mountCodici(){
  $('#app').innerHTML = `<div class="pagehead"><div><h2>Codici</h2><p class="sub">Codici RH dei clienti. L’operaio vede solo quello dell’intervento che gli assegni</p></div></div>
    <label class="ana-search rh-search">${ic('search', 24)}<input type="search" id="rhQ" value="${esc(rhQ)}" placeholder="Cerca condominio o persona…" aria-label="Cerca cliente o codice" autocomplete="off"></label>
    <div id="rhList"></div>`;
}
/* ridisegna solo l'elenco; il campo che si sta scrivendo conserva fuoco e cursore */
function refreshCodici(){
  const el = $('#rhList'); if (!el) return;
  const a = document.activeElement, s = a && a.classList.contains('rh-in') ? [a.id, a.selectionStart, a.selectionEnd] : null;
  el.innerHTML = rhListHtml();
  const n = s && $('#' + s[0]); if (n) { n.focus({preventScroll: true}); try { n.setSelectionRange(s[1], s[2]); } catch(e){} }
}
function rhFuoco(id, sel){ const i = $('#' + id); if (i) { i.focus(); if (sel && i.select) i.select(); } }
function rhFine(){
  if (!rhEd) return;
  const c = clienteById(rhEd.id), k = rhEd.l.findIndex(x => x.n.trim() && !x.c.trim());
  if (k >= 0) { toast('Manca il codice di «' + rhEd.l[k].n.trim() + '»: scrivilo, oppure togli la riga con la ✕.'); rhFuoco('rhC' + k); return; }
  const v = rhTesto(rhEd.l), righe = v.split('\n'), prima = c ? rhPulito(c.codRH) : '';
  const via = rhEd.tolti.concat(rhEd.l.filter(x => x.o && !x.c.trim()).map(x => x.o)).filter(o => !righe.includes(o));
  if (c && via.length && !confirm((via.length === 1 ? 'Togliere il codice RH «' : 'Togliere i codici RH «') + via.join('», «') + '» di «' + nomeCliente(c) + '»?')) return;
  if (!rhSalva(rhEd.id, v)) return;
  rhEd = null; refreshCodici();
  if (v !== prima) toast(!v ? 'Codice tolto.' : righe.length > 1 ? 'Codici salvati.' : 'Codice salvato.');
}
function rhClick(t){
  if (!canWrite) return;
  switch (t.dataset.act) {
    case 'rh-tutti': rhTutti = true; rhLim = RH_PASSO; refreshCodici(); break;
    case 'rh-mod': { const c = clienteById(t.dataset.id); if (!c) break;
      const l = rhCodici(rhPulito(c.codRH)).map(x => ({n: x.n, c: x.c, o: rhRigaTesto(x)}));
      rhEd = {id: c.id, l: l.length ? l : [{n: '', c: '', o: ''}], tolti: []}; refreshCodici(); rhFuoco('rhC0', true); break; }
    case 'rh-nuovo': if (rhEd && rhEd.l.length < RH_N) { rhEd.l.push({n: '', c: '', o: ''}); refreshCodici(); rhFuoco('rhN' + (rhEd.l.length - 1)); } break;
    case 'rh-via': { if (!rhEd) break; const x = rhEd.l.splice(Number(t.dataset.i), 1)[0]; if (x && x.o) rhEd.tolti.push(x.o);
      if (!rhEd.l.length) rhEd.l.push({n: '', c: '', o: ''}); refreshCodici(); const b = $('.rh-piuc'); if (b) b.focus(); break; }
    case 'rh-salva': rhFine(); break;
    case 'rh-annulla': rhEd = null; refreshCodici(); break;
    case 'rh-piu': rhLim += RH_PASSO; refreshCodici(); break;
  }
}
function rhInput(t){
  if (t.id === 'rhQ') { rhQ = t.value; rhLim = RH_PASSO; rhEd = null; refreshCodici(); return true; }
  if (t.classList && t.classList.contains('rh-in')) { const x = rhEd && rhEd.l[t.dataset.i]; if (x) x[t.dataset.k] = t.value; return true; }
  return false;
}
document.addEventListener('keydown', e => {
  if (!e.target || !e.target.classList || !e.target.classList.contains('rh-in')) return;
  if (e.key === 'Enter') { e.preventDefault(); rhFine(); }
  else if (e.key === 'Escape') { e.preventDefault(); rhEd = null; refreshCodici(); }
});
