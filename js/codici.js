/* Codici RH (v86): un codice per cliente (clienti.codRH), pagina «Codici» dell'ufficio. Il lavoratore non legge i clienti:
   il codice si copia nell'intervento (interventi.codRH), come il riassunto dell'impianto. Nessuna lettura in più. */
'use strict';
/* ---------- codici RH ---------- */
const RH_PASSO = 30, RH_MAX = 40;
let rhQ = '', rhLim = RH_PASSO, rhEd = null;   // rhEd = {id, v}: cliente che si sta modificando nella riga
const rhPulito = v => String(v == null ? '' : v).trim().slice(0, RH_MAX);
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
function rhReset(){ rhQ = ''; rhLim = RH_PASSO; rhEd = null; }
function rhLista(){
  const q = anaNorm(rhQ), qc = q.replace(/ /g, '');
  return clienti.filter(c => { const cod = rhPulito(c.codRH); return q ? anaMatch(c, q) || (!!cod && anaNorm(cod).replace(/ /g, '').includes(qc)) : !!cod; })
    .sort((a, b) => anaColl.compare(nomeCliente(a), nomeCliente(b)));
}
function rhRiga(c){
  const id = esc(c.id), cod = rhPulito(c.codRH), nome = esc(nomeCliente(c)), ind = [c.via, c.citta].filter(Boolean).join(', ');
  const ed = rhEd && rhEd.id === c.id;
  return `<div class="rh-row${ed ? ' ed' : ''}"><div class="rh-n"><strong>${nome}</strong>${ind ? `<small>${esc(ind)}</small>` : ''}</div>
    ${ed ? `<input id="rhIn" class="rh-in" maxlength="${RH_MAX}" value="${esc(rhEd.v)}" aria-label="Codice RH di ${nome}" placeholder="Codice RH" autocomplete="off" autocapitalize="characters" spellcheck="false" enterkeyhint="done">
      <span class="rh-b"><button type="button" class="btn primary" data-act="rh-salva">${ic('check', 16)}Salva</button><button type="button" class="btn" data-act="rh-annulla">Annulla</button></span>`
    : `${cod ? `<span class="rh-cod">${esc(cod)}</span>` : ''}<span class="rh-b"><button type="button" class="btn" data-act="rh-mod" data-id="${id}" aria-label="${cod ? 'Modifica il codice di ' : 'Aggiungi il codice di '}${nome}">${ic(cod ? 'edit' : 'plus', 16)}${cod ? 'Modifica' : 'Aggiungi codice'}</button></span>`}</div>`;
}
function rhListHtml(){
  if (usingDb && !clientiLoaded) return '<div class="empty"><h3>Caricamento clienti…</h3></div>';
  const l = rhLista(), n = Math.min(l.length, rhLim), q = rhQ.trim();
  if (!l.length) return `<div class="empty"><h3>${q ? 'Nessun cliente trovato' : 'Nessun codice inserito'}</h3><p>${q ? 'Prova con meno parole.' : 'Cerca un cliente qui sopra e premi «Aggiungi codice».'}</p></div>`;
  return `<section class="panel rh-list">${l.slice(0, n).map(rhRiga).join('')}</section>
    ${n < l.length ? `<div class="morebar"><small class="muted">Mostrati ${n} di ${l.length}</small><button type="button" class="btn small" data-act="rh-piu">Mostra altri ${Math.min(RH_PASSO, l.length - n)}</button></div>` : ''}`;
}
function mountCodici(){
  $('#app').innerHTML = `<div class="pagehead"><div><h2>Codici</h2><p class="sub">Codici RH dei clienti. L’operaio vede solo quello dell’intervento che gli assegni</p></div></div>
    <label class="ana-search rh-search">${ic('search', 24)}<input type="search" id="rhQ" value="${esc(rhQ)}" placeholder="Cerca condominio o persona…" aria-label="Cerca cliente o codice" autocomplete="off"></label>
    <div id="rhList"></div>`;
}
/* ridisegna solo l'elenco; il campo del codice conserva fuoco e cursore */
function refreshCodici(){
  const el = $('#rhList'); if (!el) return;
  const a = document.activeElement, s = a && a.id === 'rhIn' ? [a.selectionStart, a.selectionEnd] : null;
  el.innerHTML = rhListHtml();
  const n = s && $('#rhIn'); if (n) { n.focus({preventScroll: true}); try { n.setSelectionRange(s[0], s[1]); } catch(e){} }
}
function rhFine(){
  if (!rhEd) return;
  const c = clienteById(rhEd.id), v = rhPulito(rhEd.v), prima = c ? rhPulito(c.codRH) : '';
  if (c && prima && !v && !confirm('Togliere il codice RH di «' + nomeCliente(c) + '»?')) return;
  if (!rhSalva(rhEd.id, v)) return;
  rhEd = null; refreshCodici();
  if (v !== prima) toast(v ? 'Codice salvato.' : 'Codice tolto.');
}
function rhClick(t){
  if (!canWrite) return;
  switch (t.dataset.act) {
    case 'rh-mod': { const c = clienteById(t.dataset.id); if (!c) break; rhEd = {id: c.id, v: rhPulito(c.codRH)}; refreshCodici(); const i = $('#rhIn'); if (i) { i.focus(); i.select(); } break; }
    case 'rh-salva': rhFine(); break;
    case 'rh-annulla': rhEd = null; refreshCodici(); break;
    case 'rh-piu': rhLim += RH_PASSO; refreshCodici(); break;
  }
}
function rhInput(t){
  if (t.id === 'rhQ') { rhQ = t.value; rhLim = RH_PASSO; rhEd = null; refreshCodici(); return true; }
  if (t.id === 'rhIn') { if (rhEd) rhEd.v = t.value; return true; }
  return false;
}
document.addEventListener('keydown', e => {
  if (!e.target || e.target.id !== 'rhIn') return;
  if (e.key === 'Enter') { e.preventDefault(); rhFine(); }
  else if (e.key === 'Escape') { e.preventDefault(); rhEd = null; refreshCodici(); }
});
