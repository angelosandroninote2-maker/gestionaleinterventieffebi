/* Eventi: gestione di tocchi, pulsanti, campi e moduli di tutta l'app. */
'use strict';
/* ---------- eventi ---------- */
/* scheda vuota di una riparazione (motore o centralina) */
const ripVuota = () => ({id: '', num: '', q: '', cliente: '', clienteId: '', telefono: '', free: false, cn: '', tel: '', modello: '', matricola: '', difetto: '', accessori: '', data: ripToday(), stato: 'ricevuto', nota: ''});
/* tasto rosso «+ Nuovo» nell'intestazione (titolare e ufficio) */
function nuovoToggle(on){
  const m = $('#nuovoMenu'), b = $('#nuovoBtn'); if (!m || !b) return;
  const show = on === undefined ? m.hidden : on;
  m.hidden = !show; b.setAttribute('aria-expanded', String(show));
}
function nuovoDa(k){
  if (!canWrite) return;
  if (k === 'lavoro') go('carica');
  else if (k === 'cliente') { go('anagrafica'); anaNewTipo = 'privato'; cliFormOpen = true; editingClienteId = null; cliPrefill = null; mounted = null; render(); }
  else if (k === 'motore') { go('riparazioni'); ripDraft = ripVuota(); render(); const i = $('#ripQc'); if (i) i.focus(); }
  else if (k === 'centralina') { go('centraline'); cenDraft = ripVuota(); render(); const i = $('#cenQc'); if (i) i.focus(); }
}
document.addEventListener('click', e => {
  if (!e.target.closest('#nuovoWrap')) nuovoToggle(false);
  if (e.target.id === 'overlay') { detailId = null; renderDetail(); return; }
  if (e.target.id === 'lstOv') { lstClose(); return; }
  if (e.target.id === 'buOv') { buClose(); return; }
  const t = e.target.closest('[data-act]'); if (!t) return;
  const id = t.dataset.id;
  switch (t.dataset.act) {
    case 'go': go(t.dataset.view); break;
    case 'pano-mode': panoSetMode(t.dataset.mode); break;
    case 'pano-finder': panoFinder(t.dataset.k); break;
    case 'pano-new': panoNuovo(t.dataset.fascia); break;
    case 'pano-liberi': panoLiberi = !panoLiberi; render(); break;
    case 'pano-maps': break;   // link a Google Maps dentro la scheda: si apre il link, non la scheda
    case 'nuovo-menu': nuovoToggle(); break;
    case 'nuovo': nuovoToggle(false); nuovoDa(t.dataset.k); break;
    case 'open-riprogr-finder': flt.q = ''; flt.da = ''; flt.a = ''; flt.stato = 'da_riprogr'; flt.w = ''; flt.automazione = ''; flt.urgenza = ''; go('archivio'); break;
    case 'open-unassigned-finder': flt.q = ''; flt.da = ''; flt.a = ''; flt.stato = 'da_fare'; flt.w = '_none'; flt.automazione = ''; flt.urgenza = ''; go('archivio'); break;
    case 'prev': setDate(shift(date, -1)); break;
    case 'next': setDate(shift(date, 1)); break;
    case 'oggi': setDate(todayISO()); break;
    case 'theme': toggleTheme(); break;
    case 'lettura': toggleRead(); break;
    case 'qa-open': qaId = t.dataset.id; qaRender(); break;
    case 'qa-close': qaId = null; qaRender(); break;
    case 'ass-mode': assMode = t.dataset.mode; render(); break;
    case 'set-fascia': { const j = jobs.find(x => x.id === id); if (j && canWrite) { j.fascia = t.dataset.f; j.ora = ''; persist('interventi', j); render(); } break; }
    case 'tipo-add': tipoAdd(); break;
    case 'ana-tab': anaTab = t.dataset.tab; anaLim = ANA_PASSO; cliTipoDraft = null; anaOpen = null; cliFormOpen = false; editingClienteId = null; cliPrefill = null; mounted = null; render(); break;
    case 'ana-open': anaOpen = anaOpen === id ? null : id; refreshAnagrafica(); break;
    case 'ana-piu': anaLim += ANA_PASSO; refreshAnagrafica(); break;
    case 'ana-tutti': anaLim = 1e9; refreshAnagrafica(); break;
    case 'ana-meno': anaLim = ANA_PASSO; refreshAnagrafica(); { const l = $('#anaList'); if (l) l.scrollIntoView({block: 'start'}); } break;
    case 'ana-agg': anaAggiorna(); break;
    case 'ana-tipo': anaCambiaTipo(t.dataset.tipo); break;
    case 'ana-doppi': anaDoppiOpen = !anaDoppiOpen; anaUnisci = null; mounted = null; render(); if (anaDoppiOpen) { const d = $('#anaDoppi'); if (d) d.scrollIntoView({block: 'start'}); } break;
    case 'dop-keep': anaUnisci = {k: t.dataset.k, keep: t.dataset.id, armed: false}; refreshAnagrafica(); break;
    case 'dop-unisci': if (anaUnisci && anaUnisci.k === t.dataset.k && anaUnisci.armed) cliUnisci(t.dataset.k); else { const g = cliDoppi().find(x => x.k === t.dataset.k); if (g) { anaUnisci = {k: g.k, keep: anaUnisci && anaUnisci.k === g.k ? anaUnisci.keep : g.l.slice().sort((a, b) => cliPeso(b) - cliPeso(a))[0].id, armed: true}; refreshAnagrafica(); } } break;
    case 'imp-add': { const l = $('#impList'); if (l) { l.insertAdjacentHTML('beforeend', impRowHtml({})); const r = l.lastElementChild; const s0 = r && r.querySelector('select'); if (s0) s0.focus(); } break; }
    case 'imp-del': { const r = t.closest('.imp-row'); if (r) r.remove(); break; }
    case 'amm-filter': anaQ = t.dataset.name || ''; anaLim = ANA_PASSO; mounted = null; render(); break;
    case 'ana-new': anaNewTipo = t.dataset.tipo || (anaTab === 'tutti' ? 'privato' : anaTab); cliFormOpen = true; editingClienteId = null; cliPrefill = null; mounted = null; render(); break;
    case 'ana-edit': cliFormOpen = true; editingClienteId = id; cliPrefill = null; cliTipoDraft = null; mounted = null; render(); window.scrollTo(0, 0); break;
    case 'ana-cancel': cliFormOpen = false; editingClienteId = null; cliPrefill = null; cliTipoDraft = null; mounted = null; render(); break;
    case 'ana-del':
      if (t.dataset.armed !== '1') { t.dataset.armed = '1'; t.textContent = 'Tocca ancora per eliminare'; } else deleteCliente(id);
      break;
    case 'pf-newcli': {
      const parts = String(t.dataset.name || '').trim().split(/\s+/);
      const j0 = jobs.find(x => norm(x.cliente) === norm(t.dataset.name));
      const base = {telefono: j0 ? j0.telefono : '', via: ''};
      openClienteForm(t.dataset.tipo, t.dataset.tipo === 'azienda' ? Object.assign(base, {ragione: t.dataset.name}) : Object.assign(base, {nome: parts[0] || '', cognome: parts.slice(1).join(' ')}));
      break;
    }
    case 'logout': if (fb) pushStop().then(() => fb.signOut(fb.auth)); break;
    case 'login-mode': loginMode = t.dataset.mode; render(); break;
    case 'fb-retry': location.reload(); break;
    case 'mul-wopen': mulWOpen = true; render(); break;
    case 'mul-wclose': mulWOpen = false; render(); break;
    case 'mul-save': {
      if (!mulDirty && mulDoc()) { toast('Nessuna modifica da salvare.'); break; }
      const doc = mulDoc() || {id: 'muletti', mul: true};
      doc.noteLavoratore = String(mulDirty ? mulTxt : mulSaved()).replace(/\s+$/, '').slice(0, 2000); delete doc.testo; delete doc.aggiornatoIl;
      doc.esitoIl = new Date().toISOString(); doc.esitoDa = 'ufficio'; doc.workerId = (ripWorker() || {}).id || '';
      if (!mulDoc()) rawJobs.push(doc);
      mulDirty = false; rebuildJobs(); mulWrite(doc); render(); toast('Lista salvata.'); break;
    }
    case 'mul-wsave': {
      const d = mulDoc(); if (!d) break;
      if (!mulWDirty) { toast('Nessuna modifica da salvare.'); break; }
      d.noteLavoratore = String(mulWTxt).replace(/\s+$/, '').slice(0, 2000); d.esitoIl = new Date().toISOString(); d.esitoDa = 'lavoratore';
      mulWDirty = false; mulWrite(d); render(); toast('Lista salvata.'); break;
    }
    case 'rip-label': { const r = rips.find(x => x.id === t.dataset.id); if (r) ripLabel(r); break; }
    case 'rip-mat': { ripMatId = ripMatId === id ? '' : id; if (ripMatId) ensureMagData(); render(); break; }
    case 'rip-prefat': { const r = rips.find(x => x.id === id); if (!r || r.preFatturaId) break; if (r.stato !== 'fatto') { toast('Va in pre-fatturazione solo una riparazione «Riparato e provato».'); break; }
      r.prefat = !r.prefat; ripWrite(r); render(); toast(r.prefat ? 'Mandata in Pre-fatturazione.' : 'Tolta dalla Pre-fatturazione.', r.prefat ? 'Apri' : '', r.prefat ? () => go('prefat') : null); break; }
    case 'rip-wa': {
      const r = rips.find(x => x.id === t.dataset.id); if (!r) break;
      const n = waNum(r.telefono); if (!n) { toast('Questo numero non sembra un cellulare: WhatsApp non funziona. Chiama il cliente.'); break; }
      const url = 'https://wa.me/' + n + '?text=' + encodeURIComponent(ripWaText(r));
      const w = window.open(url, '_blank', 'noopener'); if (!w) location.href = url;
      r.avvisatoIl = new Date().toISOString(); ripWrite(r); render(); break;
    }
    case 'rip-tab': ripTab = t.dataset.tab; render(); break;
    case 'rip-new': ripDraft = ripVuota(); render(); { const i = $('#ripQc'); if (i) i.focus(); } break;
    case 'rip-cancel': ripDraft = null; render(); break;
    case 'rip-pickc': { const c = clienti.find(x => x.id === t.dataset.cid); if (c && ripDraft) { ripDraft.cliente = nomeCliente(c); ripDraft.clienteId = c.id; ripDraft.telefono = c.telefono || ''; ripDraft.q = ''; render(); } break; }
    case 'rip-nocli': if (ripDraft) { ripDraft.cliente = ''; ripDraft.clienteId = ''; ripDraft.telefono = ''; render(); } break;
    case 'rip-free': if (ripDraft) { ripDraft.free = true; render(); } break;
    case 'rip-search': if (ripDraft) { ripDraft.free = false; render(); } break;
    case 'rip-edit': { const r = rips.find(x => x.id === t.dataset.id); if (!r) break; ripDraft = {id: r.id, num: r.num, q: '', cliente: r.cliente, clienteId: r.clienteId || '', telefono: r.telefono || '', free: false, cn: '', tel: '', modello: r.modello, matricola: r.matricola || '', difetto: r.difetto || '', accessori: r.accessori || '', data: r.data, stato: r.stato === 'fatto' ? 'riparato' : r.stato === 'non_fatto' ? 'non_riparato' : 'ricevuto', nota: r.noteLavoratore || ''}; render(); window.scrollTo(0, 0); break; }
    case 'rip-save': {
      const d = ripDraft; if (!d) break;
      const cli = (d.cliente || d.cn || '').trim();
      if (!cli) { toast('Scegli il cliente o scrivi il nome.'); break; }
      if (!String(d.modello).trim()) { toast('Scrivi il modello del motore.'); break; }
      if (d.stato === 'non_riparato' && String(d.nota || '').trim().length < 3) { toast('Scrivi perché non è stato riparato.'); break; }
      const now = new Date().toISOString(); let r = d.id ? rips.find(x => x.id === d.id) : null;
      if (!r) { r = {id: newId('r'), rip: true, num: ripNum(), ingressoIl: now, workerId: (ripWorker() || {}).id || '', stato: 'da_fare'}; rawJobs.push(r); }
      Object.assign(r, {data: /^\d{4}-\d{2}-\d{2}$/.test(d.data) ? d.data : ripToday(), cliente: cli.slice(0, 120), clienteId: d.cliente ? d.clienteId : (r.clienteId || ''), telefono: String(d.cliente ? d.telefono : d.tel).trim().slice(0, 40),
        modello: String(d.modello).trim().slice(0, 120), matricola: String(d.matricola).trim().slice(0, 60), difetto: String(d.difetto).trim().slice(0, 500), accessori: String(d.accessori).trim().slice(0, 200)});
      if (d.id) {
        const ns = {ricevuto: 'da_fare', riparato: 'fatto', non_riparato: 'non_fatto'}[d.stato] || 'da_fare';
        if (ns !== r.stato) { r.stato = ns; if (ns !== 'da_fare') { r.esitoIl = now; r.esitoDa = 'ufficio'; } }
        r.noteLavoratore = String(d.nota || '').trim().slice(0, 500); if (ns === 'non_fatto') r.causale = r.noteLavoratore.slice(0, 300);
      }
      ripDraft = null; rebuildJobs(); ripWrite(r); render(); if (d.id) toast('Riparazione salvata: ' + r.num); else toast('Riparazione salvata: ' + r.num, 'Stampa foglio A4', () => ripLabel(r)); break;
    }
    case 'rip-cons': case 'rip-unc': { const r = rips.find(x => x.id === t.dataset.id); if (!r) break; if (t.dataset.act === 'rip-cons') { r.consegnato = true; r.consegnaIl = new Date().toISOString(); } else { r.consegnato = false; } ripWrite(r); render(); break; }
    case 'rip-del': { const r = rips.find(x => x.id === t.dataset.id); if (r) toast('Eliminare ' + r.num + ' (' + r.modello + ')?', 'Elimina', () => { rawJobs = rawJobs.filter(x => x.id !== r.id); rebuildJobs(); render(); fbRemove('interventi', r.id).catch(() => toast('Non sono riuscito a eliminare la riparazione.')); }); break; }
    case 'rip-setw': {
      const val = ripChoose === null ? (ripWorker() ? ripWorker().id : '') : ripChoose;
      workers.forEach(w => { const want = !!val && w.id === val; if (!!w.ripara !== want) { w.ripara = want; persist('lavoratori', w); } });
      if (val) rips.filter(r => !r.consegnato && r.workerId !== val).forEach(r => { r.workerId = val; ripWrite(r); });
      { const md = mulDoc(); if (md && (md.workerId || '') !== (val || '')) { md.workerId = val || ''; mulWrite(md); } }
      ripChoose = null; render(); toast(val ? 'Salvato: ora le riparazioni le vede quel lavoratore.' : 'Nessun lavoratore addetto alle riparazioni.'); break;
    }
    case 'rip-open': ripWOpen = true; ripWId = null; ripWTab = 'da'; render(); break;
    case 'rip-wclose': ripWOpen = false; ripWId = null; render(); break;
    case 'rip-wtab': ripWTab = t.dataset.tab; render(); break;
    case 'rip-wback': ripWId = null; render(); break;
    case 'rip-wopen': { const r = rips.find(x => x.id === t.dataset.id); if (r) { ripWId = r.id; ripNote = r.noteLavoratore || ''; ripOre = (hoursOf(r) || {}).ore || ''; render(); } break; }
    case 'rip-ore': ripOre = Number(t.dataset.v) || ''; render(); break;
    case 'rip-wok': case 'rip-wno': case 'rip-wsave': case 'rip-wre': {
      const r = rips.find(x => x.id === ripWId); if (!r || r.consegnato) break;
      const a = t.dataset.act, nota = String(ripNote || '').trim().slice(0, 500), now = new Date().toISOString();
      if (a === 'rip-wno' && nota.length < 3) { toast('Scrivi perché non è stato riparato.'); break; }
      if (a === 'rip-wok' && !ripOre) { toast('Indica quante ore ci sono volute.'); break; }
      r.noteLavoratore = nota;
      if ((a === 'rip-wok' || a === 'rip-wsave') && ripOre && r.stato === 'da_fare') r.causale = hoursPack(ripOre, 1);
      if (a === 'rip-wok') { r.stato = 'fatto'; r.esitoIl = now; r.esitoDa = 'lavoratore'; }
      if (a === 'rip-wno') { r.stato = 'non_fatto'; r.causale = nota.slice(0, 300); r.esitoIl = now; r.esitoDa = 'lavoratore'; }
      if (a === 'rip-wre') r.stato = 'da_fare';
      ripWrite(r); if (a !== 'rip-wsave') ripWId = null; render();
      toast(a === 'rip-wok' ? 'Segnato: riparato e provato.' : a === 'rip-wno' ? 'Segnato: non riparato.' : a === 'rip-wre' ? 'Rimesso da riparare.' : 'Nota salvata.'); break;
    }
    case 'dist-run': distRun(); break;
    case 'cen-label': { const r = cens.find(x => x.id === t.dataset.id); if (r) ripLabel(r); break; }
    case 'cen-wa': {
      const r = cens.find(x => x.id === t.dataset.id); if (!r) break;
      const n = waNum(r.telefono); if (!n) { toast('Questo numero non sembra un cellulare: WhatsApp non funziona. Chiama il cliente.'); break; }
      const url = 'https://wa.me/' + n + '?text=' + encodeURIComponent(cenWaText(r));
      const w = window.open(url, '_blank', 'noopener'); if (!w) location.href = url;
      r.avvisatoIl = new Date().toISOString(); ripWrite(r); render(); break;
    }
    case 'cen-tab': cenTab = t.dataset.tab; render(); break;
    case 'cen-new': cenDraft = ripVuota(); render(); { const i = $('#cenQc'); if (i) i.focus(); } break;
    case 'cen-cancel': cenDraft = null; render(); break;
    case 'cen-pickc': { const c = clienti.find(x => x.id === t.dataset.cid); if (c && cenDraft) { cenDraft.cliente = nomeCliente(c); cenDraft.clienteId = c.id; cenDraft.telefono = c.telefono || ''; cenDraft.q = ''; render(); } break; }
    case 'cen-nocli': if (cenDraft) { cenDraft.cliente = ''; cenDraft.clienteId = ''; cenDraft.telefono = ''; render(); } break;
    case 'cen-free': if (cenDraft) { cenDraft.free = true; render(); } break;
    case 'cen-search': if (cenDraft) { cenDraft.free = false; render(); } break;
    case 'cen-edit': { const r = cens.find(x => x.id === t.dataset.id); if (!r) break; cenDraft = {id: r.id, num: r.num, q: '', cliente: r.cliente, clienteId: r.clienteId || '', telefono: r.telefono || '', free: false, cn: '', tel: '', modello: r.modello, matricola: r.matricola || '', difetto: r.difetto || '', accessori: r.accessori || '', data: r.data, stato: r.stato === 'fatto' ? 'riparato' : r.stato === 'non_fatto' ? 'non_riparato' : 'ricevuto', nota: r.noteLavoratore || ''}; render(); window.scrollTo(0, 0); break; }
    case 'cen-save': {
      const d = cenDraft; if (!d) break;
      const cli = (d.cliente || d.cn || '').trim();
      if (!cli) { toast('Scegli il cliente o scrivi il nome.'); break; }
      if (!String(d.modello).trim()) { toast('Scrivi il modello della centralina.'); break; }
      if (d.stato === 'non_riparato' && String(d.nota || '').trim().length < 3) { toast('Scrivi perché non è stato riparato.'); break; }
      const now = new Date().toISOString(); let r = d.id ? cens.find(x => x.id === d.id) : null;
      if (!r) { r = {id: newId('c'), rip: true, cat: 'c', num: cenNum(), ingressoIl: now, workerId: (cenWorker() || {}).id || '', stato: 'da_fare'}; rawJobs.push(r); }
      Object.assign(r, {data: /^\d{4}-\d{2}-\d{2}$/.test(d.data) ? d.data : ripToday(), cliente: cli.slice(0, 120), clienteId: d.cliente ? d.clienteId : (r.clienteId || ''), telefono: String(d.cliente ? d.telefono : d.tel).trim().slice(0, 40),
        modello: String(d.modello).trim().slice(0, 120), matricola: String(d.matricola).trim().slice(0, 60), difetto: String(d.difetto).trim().slice(0, 500), accessori: String(d.accessori).trim().slice(0, 200)});
      if (d.id) {
        const ns = {ricevuto: 'da_fare', riparato: 'fatto', non_riparato: 'non_fatto'}[d.stato] || 'da_fare';
        if (ns !== r.stato) { r.stato = ns; if (ns !== 'da_fare') { r.esitoIl = now; r.esitoDa = 'ufficio'; } }
        r.noteLavoratore = String(d.nota || '').trim().slice(0, 500); if (ns === 'non_fatto') r.causale = r.noteLavoratore.slice(0, 300);
      }
      cenDraft = null; rebuildJobs(); ripWrite(r); render(); if (d.id) toast('Riparazione salvata: ' + r.num); else toast('Riparazione salvata: ' + r.num, 'Stampa foglio A4', () => ripLabel(r)); break;
    }
    case 'cen-cons': case 'cen-unc': { const r = cens.find(x => x.id === t.dataset.id); if (!r) break; if (t.dataset.act === 'cen-cons') { r.consegnato = true; r.consegnaIl = new Date().toISOString(); } else { r.consegnato = false; } ripWrite(r); render(); break; }
    case 'cen-del': { const r = cens.find(x => x.id === t.dataset.id); if (r) toast('Eliminare ' + r.num + ' (' + r.modello + ')?', 'Elimina', () => { rawJobs = rawJobs.filter(x => x.id !== r.id); rebuildJobs(); render(); fbRemove('interventi', r.id).catch(() => toast('Non sono riuscito a eliminare la riparazione.')); }); break; }
    case 'cen-setw': {
      const val = cenChoose === null ? (cenWorker() ? cenWorker().id : '') : cenChoose;
      workers.forEach(w => { const want = !!val && w.id === val; if (!!w.riparaC !== want) { w.riparaC = want; persist('lavoratori', w); } });
      if (val) cens.filter(r => !r.consegnato && r.workerId !== val).forEach(r => { r.workerId = val; ripWrite(r); });
      cenChoose = null; render(); toast(val ? 'Salvato: ora le riparazioni le vede quel lavoratore.' : 'Nessun lavoratore addetto alle riparazioni.'); break;
    }
    case 'cen-open': cenWOpen = true; cenWId = null; cenWTab = 'da'; render(); break;
    case 'cen-wclose': cenWOpen = false; cenWId = null; render(); break;
    case 'cen-wtab': cenWTab = t.dataset.tab; render(); break;
    case 'cen-wback': cenWId = null; render(); break;
    case 'cen-wopen': { const r = cens.find(x => x.id === t.dataset.id); if (r) { cenWId = r.id; cenNote = r.noteLavoratore || ''; render(); } break; }
    case 'cen-wok': case 'cen-wno': case 'cen-wsave': case 'cen-wre': {
      const r = cens.find(x => x.id === cenWId); if (!r || r.consegnato) break;
      const a = t.dataset.act, nota = String(cenNote || '').trim().slice(0, 500), now = new Date().toISOString();
      if (a === 'cen-wno' && nota.length < 3) { toast('Scrivi perché non è stato riparato.'); break; }
      r.noteLavoratore = nota;
      if (a === 'cen-wok') { r.stato = 'fatto'; r.esitoIl = now; r.esitoDa = 'lavoratore'; }
      if (a === 'cen-wno') { r.stato = 'non_fatto'; r.causale = nota.slice(0, 300); r.esitoIl = now; r.esitoDa = 'lavoratore'; }
      if (a === 'cen-wre') r.stato = 'da_fare';
      ripWrite(r); if (a !== 'cen-wsave') cenWId = null; render();
      toast(a === 'cen-wok' ? 'Segnato: riparato e provato.' : a === 'cen-wno' ? 'Segnato: non riparato.' : a === 'cen-wre' ? 'Rimesso da riparare.' : 'Nota salvata.'); break;
    }
    case 'man-open': manOpen = true; manQ = ''; manRender(); break;
    case 'man-close': manOpen = false; manRender(); break;
    case 'man-add': {
      const ti = manDraft.t.trim(), u = manDraft.u.trim();
      if (!ti) { toast('Scrivi il titolo.'); break; }
      if (!manUrlOk(u)) { toast('Il link deve iniziare con https://'); break; }
      if (!workers.length) { toast('Prima inserisci i lavoratori.'); break; }
      const l = manList();
      if (l.some(x => x.u === u)) { toast('Questo link è già nell’elenco.'); break; }
      if (l.length >= MAN_MAX) { toast('Hai raggiunto il massimo di ' + MAN_MAX + ' manuali.'); break; }
      const c = manDraft.c.trim().slice(0, 40); manDraft.t = manDraft.u = manDraft.c = '';
      manSave(l.concat([{id: uid(), t: ti.slice(0, 120), u, c}])); toast('Manuale aggiunto.'); break;
    }
    case 'man-bulk': {
      if (!workers.length) { toast('Prima inserisci i lavoratori.'); break; }
      const l = manList(), seen = new Set(l.map(x => x.u)); let n = 0, bad = 0;
      String(manDraft.b).split(/\r?\n/).forEach(r => { r = r.trim(); if (!r) return; const m = /^(https?:\/\/\S+)\s+(.+)$/i.exec(r); if (!m || !manUrlOk(m[1])) { bad++; return; } if (seen.has(m[1]) || l.length >= MAN_MAX) return; seen.add(m[1]); l.push({id: uid(), t: m[2].trim().slice(0, 120), u: m[1], c: ''}); n++; });
      if (!n) { toast(bad ? 'Nessuna riga valida: scrivi il link, uno spazio e il titolo.' : 'Nessun manuale nuovo.'); break; }
      manDraft.b = ''; manSave(l); toast(n + (n === 1 ? ' manuale aggiunto' : ' manuali aggiunti') + (bad ? ' (' + bad + ' righe non valide saltate)' : '') + '.'); break;
    }
    case 'man-del': { const m = manList().find(x => x.id === t.dataset.id); if (m) toast('Togliere «' + m.t + '»?', 'Togli', () => manSave(manList().filter(x => x.id !== m.id))); break; }
    case 'w-open': wOpenId = id; render(); break;
    case 'w-close': wOpenId = null; render(); break;
    case 'w-stato': setStato(id, t.dataset.st); break;
    case 'w-note': {
      const j = jobs.find(x => x.id === id), n = document.querySelector('textarea[data-wnote][data-id="' + id + '"]'), v = n ? n.value.trim().slice(0, 500) : '';
      if (!j || j.noteLavoratore) break;
      if (!v) { toast('Scrivi prima la nota.'); if (n) n.focus(); break; }
      if (t.dataset.armed !== '1') { t.dataset.armed = '1'; t.textContent = 'Tocca ancora per inviare (non si potrà modificare)'; break; }
      j.noteLavoratore = v; persist('interventi', j); render(); toast('Nota inviata all’ufficio.'); break;
    }
    case 'w-fatto': openClose(id); break;
    case 'w-dc': openClose(id, 'dc'); break;
    case 'close-ok': confirmClose(sigInk); break;
    case 'close-skip': confirmClose(false); break;
    case 'q-pick': qPick(t.dataset.q, Number(t.dataset.v)); break;
    case 'q-note': { const n = $('#closeNote'); if (!n) break; const cur = n.value.replace(/[\s.;,]+$/, ''); n.value = (cur ? cur + '. ' : '') + t.dataset.t; n.focus({preventScroll: true}); break; }
    case 'nf-chip': { const n = document.querySelector('textarea[data-causale][data-id="' + id + '"]'); if (!n) break; const cur = n.value.replace(/[\s.;,]+$/, ''); n.value = (cur ? cur + '. ' : '') + t.dataset.t; n.focus({preventScroll: true}); break; }
    case 'close-x': closeHide(); break;
    case 'sig-clear': { const c = $('#sigPad'); if (c) { const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); } sigInk = false; const h = $('#sigHint'); if (h) h.textContent = 'Fai firmare il cliente qui sopra con il dito.'; break; }
    case 'close-foto': { const i = document.querySelector('input[data-fotoin="' + closeId + '"]'); if (i) i.click(); break; }
    case 'w-nf-open': wNF[id] = true; render(); { const n = document.querySelector('textarea[data-causale][data-id="' + id + '"]'); if (n) n.focus(); } break;
    case 'w-nf-cancel': delete wNF[id]; render(); break;
    case 'w-nf-ok': {
      const n = document.querySelector('textarea[data-causale][data-id="' + id + '"]'), why = n ? n.value.trim() : '';
      if (why.length < 3) { toast('Scrivi il motivo per cui non è stato fatto.'); if (n) n.focus(); break; }
      delete wNF[id]; setStato(id, 'non_fatto', why); wOpenId = null; render(); toast('Segnato come non fatto. L’ufficio riceve l’avviso.');
      break;
    }
    case 'mag-tab': magTab = t.dataset.tab; motDraft = null; mounted = null; render(); break;
    case 'mot-new': motDraft = {id: '', marca: '', modello: '', matricola: '', data: todayISO(), provCliente: '', provIntervento: '', prezzo: 0, note: ''}; mounted = null; render(); { const i = $('#motMarca'); if (i) i.focus(); } break;
    case 'mot-edit': { const mo = motori.find(x => x.id === id); if (mo) { motDraft = Object.assign({}, mo); mounted = null; render(); window.scrollTo(0, 0); } break; }
    case 'mot-cancel': motDraft = null; mounted = null; render(); break;
    case 'mot-save': motSave(); break;
    case 'mot-del': { const mo = motori.find(x => x.id === id); if (mo && mo.stato !== 'usato') toast('Eliminare ' + motNome(mo) + '?', 'Elimina', () => { motori = motori.filter(x => x.id !== mo.id); render(); fb.deleteDoc(fb.doc(fb.db, 'motoriSmontati', mo.id)).catch(() => toast('Non sono riuscito a eliminare il motore.')); }); break; }
    case 'mot-pick': ensureMotori(); delete wMat[id]; motPickFor = id; render(); renderDetail(); break;
    case 'mot-pick-x': motPickFor = ''; render(); renderDetail(); break;
    case 'mot-use': { const j = anyJob(id), mo = motori.find(x => x.id === t.dataset.mid); if (j && mo) motUse(j, mo); break; }
    case 'bft-open': bftOpen(); break;
    case 'bft-basso': bftOpen({basso: true}); break;
    case 'mag-basso': if (view !== 'magazzino') go('magazzino'); magTab = 'inventario'; magFlt = 'basso'; magQ = ''; magMarca = ''; scoMode = false; artId = null; mounted = null; render(); window.scrollTo(0, 0); break;
    case 'sco-start': scoMode = true; mounted = null; render(); setTimeout(() => { const i = document.querySelector('#scoList input[data-sco]'); if (i && matchMedia('(pointer:fine)').matches) i.focus(); }, 0); break;
    case 'sco-fine': { const f = document.activeElement; if (f && f.dataset && f.dataset.sco) scoSave(f); scoMode = false; mounted = null; render(); break; }
    case 'imp-ok': { const f = $('#impFonte'), v = $('#impVer'); if (impPrev && f) impPrev.fonte = f.value; if (impPrev && v && v.value.trim()) impPrev.versione = v.value.trim().slice(0, 40); doImport(); break; }
    case 'imp-cancel': impPrev = null; refreshMagazzino(); break;
    case 'cat-load': catLoad = t.dataset.code; refreshMagazzino(); { const q = $('#catQta'); if (q) { q.focus(); q.select(); } } break;
    case 'cat-x': catLoad = ''; refreshMagazzino(); break;
    case 'cat-ok': catCarica(t.dataset.code, ($('#catQta') || {}).value); break;
    case 'abb-pick': { const a = artById(artId), L = listMap[t.dataset.code]; if (!a || !L) break;
      const nid = abbinaA(a, L); abbQ = ''; artId = nid; const ov = $('#artOverlay'); if (ov) ov.innerHTML = ''; renderArt(); refreshMagazzino();
      toast('Abbinato a «' + L.d + '».'); break; }
    case 'scan-focus': { const i = $('#scanIn') || $('#scaIn'); if (i) i.focus(); scanStateUpd(); break; }
    case 'sca-mot': scaMotivo(t.dataset.k); break;
    case 'sca-conf-ok': scaConfOk(); break;
    case 'sca-conf-x': scaConfNo(); break;
    case 'sca-pick': scaPick(id); break;
    case 'sca-fly-x': scaFly = null; scaRender(); scaFocus(); break;
    case 'sca-undo': scaUndo(id); break;
    case 'sca-close': if (t.dataset.armed !== '1') { t.dataset.armed = '1'; t.textContent = 'Tocca ancora per chiudere lo scarico'; break; } scaChiudi(); break;
    case 'sca-prev': scaPrevLoad(); break;
    case 'fly-pick': flyPick(listMap[t.dataset.code]); break;
    case 'fly-new': if (fly) { fly.nuovo = true; flyRender(true); } break;
    case 'fly-new-x': if (fly) { fly.nuovo = false; flyRender(true); } break;
    case 'fly-new-ok': flyNuovo(); break;
    case 'fly-later': flyLater(); break;
    case 'fly-keep': flyKeep(); break;
    case 'car-abb': { const a = artById(id); if (a && a.daAbbinare) { fly = {mode: 'scan', aid: a.id, code: (a.codici || [])[0] || '', q: '', sel: 0}; flyRender(true); const b = $('#flyBox'); if (b && b.scrollIntoView) b.scrollIntoView({block: 'nearest'}); } break; }
    case 'car-undo': carUndo(id); flyBack(); break;
    case 'car-close': if (t.dataset.armed !== '1') { t.dataset.armed = '1'; t.textContent = 'Tocca ancora per chiudere il carico'; break; } carChiudi(); break;
    case 'car-prev': carPrevLoad(); break;
    case 'stp-open': stpOpen(t.dataset.k, id); break;
    case 'stp-x': stp = null; stpRender(); break;
    case 'stp-go': stpGo(); break;
    case 'stp-conta': stpPerConta(); break;
    case 'abb-coda': fly = {mode: 'scan', queue: true, skip: []}; flyNext(); break;
    case 'abb-vecchi': if (t.dataset.armed !== '1') { t.dataset.armed = '1'; t.textContent = 'Tocca ancora per confermare'; break; } abbVecchiSposta(); break;
    case 'inv-abb': if (inv) { const c = t.dataset.code, p = codeMap[c] ? artById(codeMap[c]) : null; fly = {mode: 'inv', code: c, qta: inv.counts['c:' + c] || 1, aid: p && p.daAbbinare ? p.id : '', q: '', sel: 0}; flyRender(true); } break;
    case 'ean-ok': doImportEan(); break;
    case 'lst-open': lstOpenWin(); break;
    case 'lst-close': lstClose(); break;
    case 'bu-open': buOpenWin(); break;
    case 'bu-close': buClose(); break;
    case 'bu-tutti': buTutti = !!t.checked; buRender(); break;
    case 'bu-pezzi': buScegli(id, 'pezzi'); break;
    case 'bu-bustine': buScegli(id, 'bustine'); break;
    case 'bu-mano': buMano = id; buRender(); setTimeout(() => { const i = $('#buManoQ'); if (i) { i.focus(); i.select(); } }, 0); break;
    case 'bu-mano-x': buMano = ''; buRender(); break;
    case 'lst-del': lstDelStart(); break;
    case 'lst-del-x': lstDel = null; lstDelRender(); break;
    case 'lst-del-ok': lstDoDel(); break;
    case 'ean-cancel': eanPrev = null; refreshMagazzino(); break;
    case 'art-open': artId = id; abbQ = ''; artBarOn = false; { const ov = $('#artOverlay'); if (ov) ov.innerHTML = ''; } renderArt(); break;
    case 'art-close': artId = null; artBarOn = false; renderArt(); { const i = $('#scanIn'); if (i) i.focus(); } break;
    case 'rett-open': openRett(); break;
    case 'art-bar': artBarOpen(true); break;
    case 'art-bar-x': artBarOpen(false); break;
    case 'rett-cancel': { const b = $('#rettBox'); if (b) { b.hidden = true; b.innerHTML = ''; } break; }
    case 'rett-ok': doRett(); break;
    case 'art-del': {
      const a = artById(id); if (!a || role !== 'titolare') break;
      if (t.dataset.armed !== '1') { t.dataset.armed = '1'; t.textContent = 'Tocca ancora per eliminare'; break; }
      articoli = articoli.filter(x => x.id !== id); buildCodeMap(); artId = null; renderArt(); refreshMagazzino();
      fb.deleteDoc(fb.doc(fb.db, 'articoli', id)).catch(() => toast('Non sono riuscito a eliminare l’articolo.'));
      toast('Articolo eliminato.'); break;
    }
    case 'wm-open': wmS[id] = {q: '', f: ''}; catEnsure(); render(); { const i = document.querySelector('input[data-wmatq="' + id + '"]'); if (i) i.focus(); } break;
    case 'wm-close': delete wmS[id]; render(); break;
    case 'wm-f': { const st = wmS[id]; if (st) { st.f = t.dataset.f || ''; render(); const i = document.querySelector('input[data-wmatq="' + id + '"]'); if (i && st.q) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } } break; }
    case 'wm-pick': { const st = wmS[id], j = anyJob(id); if (!st || !j) break; const v = matCerca(st.q, 40, st.f || '').find(x => x.key === t.dataset.key); if (v) { st.q = ''; wMatAdd(j, v); } break; }
    case 'wm-q': { const j = anyJob(id); if (j) wMatQ(j, t.dataset.k, Number(t.dataset.d) || 0); break; }
    case 'wm-del': { const j = anyJob(id), x = j && matLines(j).find(r => r.k === t.dataset.k); if (x) toast('Togliere «' + (x.d || x.c) + '»?', 'Togli', () => wMatDel(j, x.k)); break; }
    case 'mat-open': ensureMagData(); motPickFor = ''; wMat[id] = {q: '', pick: null, qta: 1, ser: ''}; render(); renderDetail(); { const i = document.querySelector('input[data-matq="' + id + '"]'); if (i) i.focus(); } break;
    case 'mat-close': delete wMat[id]; render(); renderDetail(); break;
    case 'mat-back': if (wMat[id]) { wMat[id].pick = null; render(); renderDetail(); } break;
    case 'mat-pick': { const st = wMat[id]; if (!st) break; const v = matCerca(st.q, 40).find(x => x.key === t.dataset.key); if (v) { st.pick = v; st.qta = 1; render(); renderDetail(); } break; }
    case 'mat-q': { const st = wMat[id]; if (st) { st.qta = Math.max(1, Math.min(999, st.qta + Number(t.dataset.d))); render(); renderDetail(); } break; }
    case 'mat-ok': { const st = wMat[id], j = anyJob(id); if (st && st.pick && j) { matAdd(j, st.pick, st.qta, st.ser); delete wMat[id]; render(); renderDetail(); } break; }
    case 'mat-del': { const m = matOf(t.dataset.job).find(x => x.id === t.dataset.mid); if (m) toast('Togliere «' + (m.descrizione || m.codice) + '»?', 'Togli', () => { matRemove(m); renderDetail(); }); break; }
    case 'pf-mat': if ((anyJob(id) || {}).rip) { ensureMagData(); ripMatId = id; ripTab = ripState(anyJob(id)); view = 'riparazioni'; mounted = null; render(); window.scrollTo(0, 0); break; }
      ensureMagData(); detailId = id; wMat[id] = wMat[id] || {q: '', pick: null, qta: 1, ser: ''}; renderDetail();
      setTimeout(() => { const b = $('#matBox'); if (b) b.scrollIntoView({block: 'center'}); const i = document.querySelector('input[data-matq="' + id + '"]'); if (i) i.focus(); }, 60); break;
    case 'job-prefat': { const j = jobs.find(x => x.id === id); if (j) setPrefat(id, !j.prefat); break; }
    case 'pf-unsend': { const r = rips.find(x => x.id === id); if (r) { if (!r.preFatturaId) { r.prefat = false; ripWrite(r); render(); toast('Tolta dalla Pre-fatturazione.'); } } else setPrefat(id, false); break; }
    case 'job-pdf': jobPdf(id); break;
    case 'pdf-prezzi': pdfPrezzi = !!t.checked; break;
    case 'mag-flt': magFlt = t.dataset.f; magLim = MAG_PASSO; mounted = null; render(); break;
    case 'mag-piu': magLim += MAG_PASSO; refreshMagazzino(); break;
    case 'mag-tutti': magLim = 100000; refreshMagazzino(); break;
    case 'mag-meno': magLim = MAG_PASSO; refreshMagazzino(); { const a = $('#artList'); if (a) a.scrollIntoView({block: 'start'}); } break;
    case 'car-tutti': carTutti = !carTutti; { const cl = $('#carList'); if (cl) cl.innerHTML = carListHtml(); } break;
    case 'inv-start': inv = {start: new Date().toISOString(), counts: {}}; invSave(); mounted = null; render(); break;
    case 'inv-cancel': if (t.dataset.armed !== '1') { t.dataset.armed = '1'; t.textContent = 'Tocca ancora per annullare'; break; } inv = null; invSave(); mounted = null; render(); break;
    case 'inv-apply': if (t.dataset.armed !== '1') { t.dataset.armed = '1'; t.textContent = 'Tocca ancora per confermare'; break; } invApply(); break;
    case 'inv-d': if (inv) { const k = t.dataset.k; inv.counts[k] = Math.max(0, (inv.counts[k] || 0) + Number(t.dataset.d)); invSave(); const il = $('#invList'); if (il) il.innerHTML = invListHtml(); } break;
    case 'mat-cam': { const jid = id; camScan(code => { const st = wMat[jid]; if (!st) return; const v = matDaCodice(code);
        if (v) { st.pick = v; st.qta = 1; } else { st.q = code; toast('Codice ' + code + ' non riconosciuto: cercalo per nome.'); } render(); renderDetail(); }); break; }
    case 'cam-x': camStop(); break;
    case 'sto-open': openStorico(id); break;
    case 'sto-add': stoAdd = stoNewState(); stoRender(); { const i = $('#stoQ'); if (i) i.focus(); } break;
    case 'sto-cancel': stoAdd = null; stoRender(); break;
    case 'sto-pick': { if (!stoAdd) break; const v = matCerca(stoAdd.q, 40).find(x => x.key === t.dataset.key); if (v) { stoAdd.pick = v; stoAdd.free = false; stoAdd.qta = 1; stoRender(); } break; }
    case 'sto-free': if (stoAdd) { stoAdd.free = true; stoAdd.pick = null; stoRender(); { const i = $('#stoDesc'); if (i) i.focus(); } } break;
    case 'sto-back': if (stoAdd) { stoAdd.pick = null; stoAdd.free = false; stoRender(); } break;
    case 'sto-q': if (stoAdd) { stoAdd.qta = Math.max(1, Math.min(999, stoAdd.qta + Number(t.dataset.d))); stoRender(); } break;
    case 'sto-ok': stoSave(); break;
    case 'sto-del': { const c = clienteById(stoCid), m = c && (c.matInst || []).find(x => x.id === t.dataset.mid); if (m) toast('Togliere «' + (m.descrizione || m.codice) + '»?', 'Togli', () => { const prev = c.matInst; c.matInst = prev.filter(x => x.id !== m.id); stoRender(); fbWrite('clienti', c).catch(() => { c.matInst = prev; stoRender(); toast('Non sono riuscito a togliere il materiale.'); }); }); break; }
    case 'sto-x': { stoAdd = null; if (storicoUnsub) { try { storicoUnsub(); } catch(e){} storicoUnsub = null; } const o = $('#stoOverlay'); if (o) o.hidden = true; break; }
    case 'notif': notifToggle(); break;
    case 'notif-close': notifToggle(false); break;
    case 'notif-perm': notifAskPerm(); break;
    case 'notif-all': nlMarkAll(); break;
    case 'prom-ora': promToggle(+t.dataset.h); break;
    case 'rim-ora': rimToggle(+t.dataset.h); break;
    case 'rim-apri': rimApri(); break;
    case 'rim-close': rimOpen = false; rimRender(); break;
    case 'rim-sel': if (rimSel) { t.checked ? rimSel.add(t.dataset.id) : rimSel.delete(t.dataset.id); rimRender(); } break;
    case 'rim-tutti': if (rimSel) { rimSel = new Set(t.dataset.v === '1' ? rimLista().map(j => j.id) : []); rimRender(); } break;
    case 'rim-ok': rimApplica(); break;
    case 'notif-go': {
      if (t.dataset.nid) nlMark([t.dataset.nid]);
      notifToggle(false);
      if (t.dataset.day) { setDate(t.dataset.day); go('assegna'); break; }
      if (t.dataset.rim) { rimApri(); break; }
      const j = jobs.find(x => x.id === id);
      if (!j) break;
      if (role === 'lavoratore') { setDate(j.data); setTimeout(() => { const c = document.querySelector('.w-job[data-id="' + id + '"]'); if (c) c.scrollIntoView({block: 'center'}); }, 80); }
      else { detailId = id; renderDetail(); }
      break;
    }
    case 'doc-open': openDoc(t.dataset.job, t.dataset.fid); break;
    case 'doc-del': { const fid = t.dataset.fid; toast('Eliminare questo documento?', 'Elimina', () => fb.deleteDoc(fb.doc(fb.db, 'foto', fid)).catch(() => toast('Non sono riuscito a eliminare il documento.'))); break; }
    case 'foto-open': { const im = t.querySelector('img'); if (im) showLightbox(im.src); break; }
    case 'foto-del': { const fid = t.dataset.fid; toast('Eliminare questa foto?', 'Elimina', () => delFoto(fid)); break; }
    case 'wa-sent': waSentSet(date + '|' + t.dataset.w, t.dataset.sig); setTimeout(render, 500); break;
    case 'migra-locale': migraLocale(); break;
    case 'migra-ignora': migHidden = true; render(); break;
    case 'pf-create': pfCreate(t.dataset.key); break;
    case 'pf-pdf': pfDownload(id); break;
    case 'pf-fatt': { const p = prefatture.find(x => x.id === id); if (p) { p.stato = p.stato === 'fatturata' ? 'pre' : 'fatturata'; persist('prefatture', p); render(); } break; }
    case 'pf-del':
      if (t.dataset.armed !== '1') { t.dataset.armed = '1'; t.textContent = 'Conferma?'; } else pfDelete(id);
      break;
    case 'pf-az-open': { const a = $('#pfAzienda'); if (a) { a.open = true; a.scrollIntoView({behavior: 'smooth'}); } break; }
    case 'tipo-del':
      if (t.dataset.armed !== '1') { t.dataset.armed = '1'; t.textContent = 'Conferma?'; } else tipoDel(id);
      break;
    case 'ass-sub': if (t.dataset.sub === 'nuova') openWizard(''); else { assSub = 'giornata'; wzSel = new Set(); render(); } break;
    case 'wz-open': if (canWrite) openWizard(t.dataset.w || ''); break;
    case 'wz-cancel': assSub = 'giornata'; wzSel = new Set(); render(); break;
    case 'wz-all': wzCands().forEach(j => wzSel.add(j.id)); render(); break;
    case 'wz-none': wzSel = new Set(); render(); break;
    case 'wz-create': wzCreate(); break;
    case 'open-job': detailId = id; if (canWrite) ensureMagData(); renderDetail(); break;
    case 'close-detail': detailId = null; renderDetail(); break;
    case 'stato': { const j = jobs.find(x => x.id === id); if (j) { const nx = NEXT[stOf(j)]; if (nx === 'fatto') openClose(id); else setStato(id, nx); } break; }
    case 'set-stato': if (t.dataset.st === 'fatto') { const j = jobs.find(x => x.id === id); if (j && stOf(j) !== 'fatto') { openClose(id); break; } } setStato(id, t.dataset.st); break;
    case 'auto': autoAssign(); break;
    case 'apply-suggest': assign(id, t.dataset.w); break;
    case 'smart-fill': smartFill(); break;
    case 'toast-act': { const fn = toastFn; toastFn = null; $('#toast').hidden = true; if (fn) fn(); break; }
    case 'edit-job': if (canWrite) { detailId = null; editingJobId = id; draftJob = null; view = 'carica'; mounted = null; render(); window.scrollTo(0, 0); } break;
    case 'dup-job': {
      const j = jobs.find(x => x.id === id); if (!j) break;
      const np = notePrecDi(j);
      draftJob = Object.assign({}, j, {id: '', data: shift(j.data, 1), stato: 'da_fare', workerId: '', notePrec: np});
      detailId = null; editingJobId = null; view = 'carica'; mounted = null; render(); window.scrollTo(0, 0);
      toast(draftJob.notePrec ? 'Copia pronta con le note dei giorni precedenti: controlla la data e salva.' : 'Copia pronta: controlla la data e salva.'); break;
    }
    case 'cancel-edit-job': editingJobId = null; draftJob = null; mounted = null; render(); break;
    case 'del-job': {
      const jd = jobs.find(x => x.id === id);
      if (jd && jd.preFatturaId) { toast('È già in una pre-fattura (' + (((prefatture.find(p => p.id === jd.preFatturaId) || {}).numero) || '') + '): annulla prima la pre-fattura.'); break; }
      if (t.dataset.armed !== '1') { t.dataset.armed = '1'; t.textContent = 'Tocca ancora per eliminare'; }
      else {
        const copy = jobs.find(x => x.id === id);
        removeJob(id); editingJobId = null; mounted = null; render();
        let undone = false;
        toast('Intervento eliminato.', 'Annulla', () => { undone = true; if (copy) { jobs.push(copy); persist('interventi', copy); if (usingDb) enqueue('interventi/' + id, async () => jobUndelNote(id)); render(); } });
        setTimeout(() => { if (!undone) purgeFoto(id); }, 7600);
      }
      break;
    }
    case 'edit-worker': editingWorkerId = id; view = 'lavoratori'; mounted = null; render(); window.scrollTo(0, 0); break;
    case 'cancel-edit-worker': editingWorkerId = null; mounted = null; render(); break;
    case 'toggle-worker': {
      const w = workers.find(x => x.id === id); if (!w) break;
      w.attivo = !isActive(w); persist('lavoratori', w); render(); break;
    }
    case 'del-worker':
      if (t.dataset.armed !== '1') { t.dataset.armed = '1'; t.textContent = 'Tocca ancora per eliminare'; }
      else { removeWorker(id); editingWorkerId = null; mounted = null; render(); toast('Lavoratore eliminato.'); }
      break;
    case 'clear-filters': Object.assign(flt, {q:'', da:'', a:'', stato:'', w:'', automazione:'', urgenza:''}); mounted = null; render(); break;
    case 'load-archive': loadArchive(); break;
    case 'export': exportCsv(); break;
    case 'export-json': exportJson(); break;
    case 'import-json': { const f = $('#importFile'); if (f) f.click(); break; }
  }
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.dataset && t.dataset.stp) { stpSet(t); return; }
  if (t.dataset && t.dataset.flt) { flt[t.dataset.flt] = t.value; refreshArchivio(); return; }
  if (t.id === 'dateInput') setDate(t.value);
  else if (t.id === 'magFlt') { magFlt = t.value; magLim = MAG_PASSO; refreshMagazzino(); }
  else if (t.id === 'magMarca') { magMarca = t.value; magLim = MAG_PASSO; refreshMagazzino(); }
  else if (t.dataset && t.dataset.sco) scoSave(t);
  else if (t.id === 'motFlt') { motFlt = t.value; refreshMagazzino(); }
  else if (t.dataset && t.dataset.matqta) { const m = matOf(detailId).find(x => x.id === t.dataset.matqta); if (m) { matSetQta(m, t.value); renderDetail(); } }
  else if (t.classList && t.classList.contains('qsel')) qPick(t.dataset.q, Number(t.value) || 0);
  else if (t.id === 'dNoteL') { const j = jobs.find(x => x.id === t.dataset.id); if (j && canWrite) { j.noteLavoratore = t.value.trim().slice(0, 500); persist('interventi', j); toast('Nota aggiornata.'); } }
  else if (t.form && t.form.id === 'clienteForm' && t.name === 'ammNome') {
    const a = amministratori().find(x => norm(x.nome) === norm(t.value)), h = $('#ammHint');
    if (a) { ['ammTel', 'ammCell', 'ammEmail', 'ammPec', 'ammIndirizzo'].forEach(k => { const e = t.form.elements[k]; if (e && !e.value.trim() && a[k]) e.value = a[k]; });
      if (h) h.textContent = 'Amministratore già presente in ' + plural(a.n, 'altro condominio', 'altri condomini') + ': contatti compilati.'; }
    else if (h) h.textContent = '';
  }
  else if (t.id === 'impFile') { const f = t.files && t.files[0]; t.value = ''; if (f) prepImport(f); }
  else if (t.id === 'eanFile') { const f = t.files && t.files[0]; t.value = ''; if (f) prepEan(f); }
  else if (t.dataset && t.dataset.lstdel && lstDel) { lstDel[t.dataset.lstdel] = t.checked; lstDelRender(); }
  else if (t.id === 'scaRif' || t.id === 'scaNota') scaCampi();
  else if (t.id === 'carBolla') { const v = t.value.trim().slice(0, 120); if (car && v !== (car.bolla || '')) { car.bolla = v; carSave(); } }
  else if (t.id === 'wzWorker') { wzWorker = t.value; render(); }
  else if (t.id === 'wzDate') { if (t.value) { wzDate = t.value; render(); } }
  else if (t.id === 'fVia') scheduleMaps(true);
  else if (t.matches && t.matches('select[data-act="u-ruolo"]')) setUserRole(t.dataset.uid, t.value);
  else if (t.matches && t.matches('select[data-act="u-worker"]')) setUserWorker(t.dataset.uid, t.value);
  else if (t.dataset && t.dataset.gio !== undefined && t.dataset.gk) {
    const j = jobs.find(x => x.id === t.dataset.id), i = Number(t.dataset.gio), v = Number(t.value) || 0;
    if (j && canWrite && !j.preFatturaId && v > 0) { const gl = giornateOf(j).map(g => Object.assign({}, g)); if (gl[i]) { gl[i][t.dataset.gk === 'pers' ? 'pers' : 'ore'] = v; j.giornate = gl; persist('interventi', j); render(); toast('Ore della giornata del ' + dmy(gl[i].data) + ' corrette.'); } }
  }
  else if (t.dataset && t.dataset.ripore) { ripOre = Number(t.value) || ''; render(); }
  else if (t.dataset && t.dataset.riphrs) { const r = anyJob(t.dataset.id), v = Number(t.value) || 0; if (r && r.rip && canWrite && !r.preFatturaId) { r.causale = v ? hoursPack(v, 1) : ''; ripWrite(r); render(); toast(v ? 'Ore salvate.' : 'Ore tolte.'); } }
  else if (t.dataset && t.dataset.hrs) {
    const j = jobs.find(x => x.id === t.dataset.id), o = document.getElementById('dOre'), pp = document.getElementById('dPers');
    if (j && canWrite && stOf(j) === 'fatto' && o && pp) { const ore = Number(o.value) || 0, pers = Number(pp.value) || 0; if (ore && pers) { j.causale = hoursPack(ore, pers); persist('interventi', j); render(); toast('Ore di lavoro salvate.'); } }
  }
  else if (t.dataset && t.dataset.docin) { const fl = Array.from(t.files || []); const jid = t.dataset.docin; t.value = ''; addDocs(jid, fl); }
  else if (t.dataset && t.dataset.fotoin) { const fl = Array.from(t.files || []); const jid = t.dataset.fotoin; t.value = ''; addFoto(jid, fl); }
  else if (t.id === 'fTipo') updateTipoDur();
  else if (t.id === 'fCliente') updateClienteLink(true);
  else if (t.id === 'dImporto') {
    const j = jobs.find(x => x.id === t.dataset.id), v = parseFloat(String(t.value).replace(',', '.'));
    if (j && !j.preFatturaId && isFinite(v) && v >= 0) { j.importo = round2(v); persist('interventi', j); render(); } else toast('Inserisci un importo valido.');
  }
  else if (t.id === 'dNoteF') { const j = jobs.find(x => x.id === t.dataset.id); if (j && !j.preFatturaId) { j.noteFatt = t.value.trim().slice(0, 160); persist('interventi', j); } }
  else if (t.matches && t.matches('input[data-act="pf-sel"]')) { if (t.checked) pfOff.delete(t.dataset.id); else pfOff.add(t.dataset.id); refreshPrefat(); }
  else if (t.matches && t.matches('select[data-act="pf-iva"]')) { pfIva[t.dataset.key] = Number(t.value); refreshPrefat(); }
  else if (t.dataset && t.dataset.tf) tipoEdit(t.dataset.id, t.dataset.tf, t.value);
  else if (t.id === 'importFile') { importJson(t.files && t.files[0]); t.value = ''; }
  else if (t.matches && t.matches('input[data-act="wz-sel"]')) {
    if (t.checked) wzSel.add(t.dataset.id); else wzSel.delete(t.dataset.id);
    const row = t.closest('.pitem'); if (row) row.classList.toggle('sel', t.checked);
    const s = $('#wzSummary'); if (s) s.innerHTML = wzSummaryHtml();
  }
  else if (t.matches && t.matches('input[data-act="wz-other"]')) { wzOther = t.checked; render(); }
  else if (t.matches && t.matches('select[data-act="assegna-d"]')) assign(t.dataset.id, t.value);
});
/* se il menu è comunque più largo dello schermo, la rotellina del mouse lo fa scorrere di lato */
document.addEventListener('wheel', e => { const m = e.target && e.target.closest ? e.target.closest('nav.menu') : null; if (!m || m.scrollWidth <= m.clientWidth || !e.deltaY) return; m.scrollLeft += e.deltaY; e.preventDefault(); }, {passive: false});
document.addEventListener('input', e => {
  const t = e.target;
  if (t.dataset && t.dataset.flt) { flt[t.dataset.flt] = t.value; refreshArchivio(); return; }
  if (t.id === 'fCliente') { updateClienteLink(e.inputType === 'insertReplacementText'); return; }
  if (t.id === 'lstDelTxt' && lstDel) { lstDel.txt = t.value; const b = $('#lstDelOk'); if (b) b.disabled = !lstDelPronto(); return; }
  if (t.id === 'anaQ') { anaCerca(t.value); return; }
  if (t.id === 'anaCity') { anaCity = t.value; anaLim = ANA_PASSO; anaOpen = null; refreshAnagrafica(); return; }
  if (t.id === 'magQ') { magQ = t.value; magLim = MAG_PASSO; refreshMagazzino(); return; }
  if (t.id === 'motQ') { motQ = t.value; refreshMagazzino(); return; }
  if (t.dataset && t.dataset.wmatq) { const st = wmS[t.dataset.wmatq]; if (st) { st.q = t.value; const r = document.querySelector('[data-wmatres="' + t.dataset.wmatq + '"]'); if (r) r.innerHTML = wMatResHtml(t.dataset.wmatq); } return; }
  if (t.dataset && t.dataset.matq) { const st = wMat[t.dataset.matq]; if (st) { st.q = t.value; const r = document.querySelector('[data-matres="' + t.dataset.matq + '"]'); if (r) r.innerHTML = matResHtml(t.dataset.matq, matCerca(st.q, 8), st.q); } return; }
  if (t.dataset && t.dataset.matser) { const st = wMat[t.dataset.matser]; if (st) st.ser = t.value; return; }
  if (t.id === 'mulTesto') { mulTxt = t.value; mulDirty = true; return; }
  if (t.id === 'mulWtesto') { mulWTxt = t.value; mulWDirty = true; return; }
  if (t.id && /^rip[A-Za-z]+$/.test(t.id)) {
    const mp = {ripQc: 'q', ripCn: 'cn', ripTel: 'tel', ripMod: 'modello', ripMat: 'matricola', ripDif: 'difetto', ripAcc: 'accessori', ripDat: 'data', ripSt: 'stato', ripNot: 'nota'};
    if (mp[t.id] && ripDraft) { ripDraft[mp[t.id]] = t.value; if (t.id === 'ripQc') { const r = $('#ripCres'); if (r) r.innerHTML = ripCliRes(); } return; }
    if (t.id === 'ripSearch') { ripQ = t.value; const l = $('#ripList'); if (l) l.innerHTML = ripListHtml(); return; }
    if (t.id === 'ripWsel') { ripChoose = t.value; return; }
    if (t.id === 'ripWnote') { ripNote = t.value; return; }
  }
  if (t.id && /^cen[A-Za-z]+$/.test(t.id)) {
    const mp = {cenQc: 'q', cenCn: 'cn', cenTel: 'tel', cenMod: 'modello', cenMat: 'matricola', cenDif: 'difetto', cenAcc: 'accessori', cenDat: 'data', cenSt: 'stato', cenNot: 'nota'};
    if (mp[t.id] && cenDraft) { cenDraft[mp[t.id]] = t.value; if (t.id === 'cenQc') { const r = $('#cenCres'); if (r) r.innerHTML = cenCliRes(); } return; }
    if (t.id === 'cenSearch') { cenQ = t.value; const l = $('#cenList'); if (l) l.innerHTML = cenListHtml(); return; }
    if (t.id === 'cenWsel') { cenChoose = t.value; return; }
    if (t.id === 'cenWnote') { cenNote = t.value; return; }
  }
  if (t.id && /^man[TUCB]$/.test(t.id)) { manDraft[{manT: 't', manU: 'u', manC: 'c', manB: 'b'}[t.id]] = t.value; return; }
  if (t.id === 'manQ') { manQ = t.value; const r = $('#manRes'); if (r) r.innerHTML = manResHtml(); return; }
  if (stoAdd && t.id && /^sto(Q|Desc|Cod|Ser|Note|Data)$/.test(t.id)) { stoAdd[{stoQ: 'q', stoDesc: 'desc', stoCod: 'cod', stoSer: 'ser', stoNote: 'nota', stoData: 'data'}[t.id]] = t.value; if (t.id === 'stoQ') { const r = $('#stoRes'); if (r) r.innerHTML = stoResHtml(); } return; }
  if (t.id === 'catQ') { catQ = t.value; catLoad = ''; const r = $('#catRes'); if (r) r.innerHTML = catResHtml(); return; }
  if (t.id === 'scaQ') { if (scaFly) { scaFly.q = t.value; scaFly.sel = 0; const r = $('#scaRes'); if (r) r.innerHTML = scaFlyResHtml(); } return; }
  if (t.id === 'flyQ') { if (fly) { fly.q = t.value; fly.sel = 0; const r = $('#flyRes'); if (r) r.innerHTML = flyResHtml(); } return; }
  if (t.id === 'abbQ') { abbQ = t.value; const a = artById(artId); const r = $('#abbRes'); if (a && r) { const tmp = document.createElement('div'); tmp.innerHTML = artListinoHtml(a); const nr = tmp.querySelector('#abbRes'); r.innerHTML = nr ? nr.innerHTML : ''; } return; }
  if (t.form && t.form.id === 'clienteForm') { cliWarnLive(t.form); return; }
  if (t.id === 'fVia') { acRefresh(); if (mapsAuto) scheduleMaps(false); return; }
  if (t.id === 'fMaps') { mapsAuto = t.value.trim() === ''; updateMapsHint(); return; }
  const k = t.dataset && t.dataset.flt;
  if (k) { flt[k] = t.value; refreshArchivio(); }
});
document.addEventListener('click', e => {
  const it = e.target.closest && e.target.closest('.ac-item');
  if (it) acPick(Number(it.dataset.i));
});
document.addEventListener('mousedown', e => { if (e.target.closest && e.target.closest('.ac-item')) e.preventDefault(); });
document.addEventListener('focusin', e => { if (acItems.length && !(e.target.closest && e.target.closest('.ac'))) acClose(); });
document.addEventListener('submit', e => {
  e.preventDefault();
  const f = e.target;
  if (f.id === 'jobForm') saveJob(f, (e.submitter && e.submitter.dataset.mode) || 'another');
  else if (f.id === 'qaForm') qaSave(f);
  else if (f.id === 'workerForm') saveWorker(f);
  else if (f.id === 'clienteForm') saveCliente(f);
  else if (f.id === 'loginForm') doAuth(f);
  else if (f.id === 'scaForm') { const i = $('#scaIn'), q = $('#scaQta'); const v = i ? i.value : ''; if (i) i.value = ''; scaCode(v, q ? q.value : 1); if (q) q.value = 1; if (scaFly) scaFocus(); else if (i && !(document.activeElement && document.activeElement.id === 'scaNota')) i.focus(); scanStateUpd(); }
  else if (f.id === 'scanForm') { const i = $('#scanIn'), q = $('#scanQta'); const v = i ? i.value : ''; if (i) i.value = ''; scanCode(v, q ? q.value : 1); if (q) q.value = 1; if (fly) flyFocus(); else if (i) i.focus(); }
  else if (f.id === 'artForm') saveArt(f);
  else if (f.dataset && f.dataset.bumano) { const i = $('#buManoQ'); buScegli(f.dataset.bumano, 'mano', i ? i.value : ''); }
  else if (f.id === 'artBarForm') { const i = $('#artBarIn'); const v = i ? i.value : ''; if (i) { i.value = ''; i.focus(); } artBarSave(v); }
  else if (f.id === 'invForm') { const i = $('#invIn'), q = $('#invQta'); const v = i ? i.value : ''; if (i) i.value = ''; invScan(v, q ? q.value : 1); if (q) q.value = 1; if (fly) flyFocus(); else if (i) i.focus(); }
  else if (f.id === 'aziendaForm') saveAzienda(f);
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') nuovoToggle(false);
  if (e.target && e.target.id === 'fVia' && acItems.length) {
    if (e.key === 'ArrowDown') { e.preventDefault(); acMove(1); return; }
    if (e.key === 'ArrowUp') { e.preventDefault(); acMove(-1); return; }
    if (e.key === 'Enter' && acActive >= 0) { e.preventDefault(); acPick(acActive); return; }
    if (e.key === 'Escape') { e.preventDefault(); acClose(); return; }
    if (e.key === 'Tab') acClose();
  }
  if (e.key === 'Enter' && e.target.dataset && e.target.dataset.sco) { e.preventDefault(); scoNext(e.target); return; }
  if (e.key === 'Escape' && stp) { stp = null; stpRender(); return; }
  if (e.key === 'Escape' && buOpen) { buClose(); return; }
  if (e.key === 'Escape' && lstOpen) { lstClose(); return; }
  if (e.key === 'Escape' && detailId) { detailId = null; renderDetail(); return; }
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('[role="button"][data-act]')) { e.preventDefault(); e.target.click(); }
});

/* trascinamento (computer): sposta un intervento su un lavoratore */
document.addEventListener('dragstart', e => {
  const c = e.target.closest && e.target.closest('[draggable="true"][data-id]');
  if (c) { e.dataTransfer.setData('text/plain', c.dataset.id); e.dataTransfer.effectAllowed = 'move'; }
});
document.addEventListener('dragover', e => {
  const z = e.target.closest && e.target.closest('[data-drop]');
  if (z && canWrite) { e.preventDefault(); z.classList.add('over'); }
});
document.addEventListener('dragleave', e => {
  const z = e.target.closest && e.target.closest('[data-drop]');
  if (z && !z.contains(e.relatedTarget)) z.classList.remove('over');
});
document.addEventListener('drop', e => {
  const z = e.target.closest && e.target.closest('[data-drop]');
  if (!z || !canWrite) return;
  e.preventDefault(); z.classList.remove('over');
  const id = e.dataTransfer.getData('text/plain');
  if (id) assign(id, z.dataset.drop, z.dataset.fascia);
});

