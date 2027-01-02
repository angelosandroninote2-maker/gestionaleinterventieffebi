/* Laboratorio: pagine Motori e Centraline dell'ufficio (gruppi, scheda laterale, «Avvisa in fila», nuova riparazione a 3 passi, Non riparabili, Storico, lettura del foglio A4 con la pistola). */
'use strict';
/* ---------- laboratorio (motori e centraline) ----------
   Stesso codice per tutti e due: k = 'rip' (motori, elenco rips) oppure 'cen' (centraline, elenco cens).
   Nessun campo nuovo nel database: i gruppi si ricavano da stato, avvisatoIl, consegnato. Nessuna lettura in più. */
const LAB = {
  rip: {view: 'riparazioni', sid: 'rip', pref: 'R', cat: '', idp: 'r', titolo: 'Motori', tanti: 'motori', mod: 'Modello del motore', ph: 'Es. BFT Ares 1500',
    chi: 'Di chi è il motore?', che: 'Che motore è?', ripara: 'Ripara i motori', nessunoT: 'Nessun motore in riparazione', nessunoS: 'Nessun motore consegnato',
    torna: '‹ Torna ai motori', manca: 'Scrivi il modello del motore.', list: () => rips, worker: () => ripWorker(), flag: 'ripara', wa: r => ripWaText(r), num: () => ripNum()},
  cen: {view: 'centraline', sid: 'cen', pref: 'C', cat: 'c', idp: 'c', titolo: 'Centraline', tanti: 'centraline', mod: 'Modello della centralina', ph: 'Es. BFT Thalia',
    chi: 'Di chi è la centralina?', che: 'Che centralina è?', ripara: 'Ripara le centraline', nessunoT: 'Nessuna centralina in riparazione', nessunoS: 'Nessuna centralina consegnata',
    torna: '‹ Torna alle centraline', manca: 'Scrivi il modello della centralina.', list: () => cens, worker: () => cenWorker(), flag: 'riparaC', wa: r => cenWaText(r), num: () => cenNum()}
};
const LAB_VIS = {c: 5, r: 5, t: 15, s: 30, n: 30}, LAB_PIU = {c: 20, r: 20, t: 30, s: 30, n: 30};
const LAB_RE = /^[RC]-\d{4}-\d{3,}$/i;
const labStato = () => ({q: '', choose: null, wChg: false, flt: 'tutti', storico: false, nonrip: false, more: Object.assign({}, LAB_VIS), pan: null, anim: false, fila: null});
const labS = {rip: labStato(), cen: labStato()};
const labK = () => view === 'riparazioni' ? 'rip' : view === 'centraline' ? 'cen' : null;
const labDraft = k => k === 'cen' ? cenDraft : ripDraft;
function labSetDraft(k, d){ if (k === 'cen') cenDraft = d; else ripDraft = d; }
const labVuota = () => ({id: '', num: '', q: '', cliente: '', clienteId: '', telefono: '', free: false, cn: '', tel: '', modello: '', matricola: '', difetto: '', accessori: '', data: ripToday(), stato: 'ricevuto', nota: '', passo: 1});
/* giorni passati da una data (YYYY-MM-DD o data e ora ISO), contati sul calendario di oggi */
function labGg(s){
  if (!s) return 0;
  const d = /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(s + 'T00:00:00') : new Date(s); if (isNaN(d)) return 0;
  d.setHours(0, 0, 0, 0); const t = new Date(); t.setHours(0, 0, 0, 0);
  return Math.max(0, Math.round((t - d) / 864e5));
}
const labDm = s => { if (!s) return ''; const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(s) ? s + 'T00:00:00' : s); return isNaN(d) ? '' : String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0'); };
const labCerca = r => norm([r.num, r.cliente, r.modello, r.matricola].join(' '));
/* i cinque gruppi (n = non riparabili ancora in casa, v86), già filtrati dalla ricerca (q mancante = ricerca della pagina; '' = tutti) */
function labGruppi(k, q){
  const s = norm(String(q === undefined ? labS[k].q : q).trim());
  const g = {c: [], r: [], t: [], s: [], n: []};
  LAB[k].list().forEach(r => {
    if (s && labCerca(r).indexOf(s) < 0) return;
    if (r.consegnato) g.s.push(r);
    else if (r.stato === 'non_fatto') g.n.push(r);
    else if (r.stato === 'fatto') (r.avvisatoIl ? g.r : g.c).push(r);
    else g.t.push(r);
  });
  const by = (f, desc) => (a, b) => { const x = String(a[f] || ''), y = String(b[f] || ''); return (desc ? y.localeCompare(x) : x.localeCompare(y)) || String(a.num || '').localeCompare(String(b.num || '')); };
  g.c.sort(by('esitoIl')); g.r.sort(by('avvisatoIl')); g.t.sort(by('data')); g.s.sort(by('consegnaIl', true));
  { const e = by('esitoIl'); g.n.sort((a, b) => (a.avvisatoIl ? 1 : 0) - (b.avvisatoIl ? 1 : 0) || e(a, b)); }   // prima i clienti da avvisare
  return g;
}
const ripGruppi = q => labGruppi('rip', q);
const labFermo = r => labGg(r.data) >= 10;
const labGgCls = n => n >= 10 ? 'red' : n >= 7 ? 'yel' : 'grey';
const labGgTxt = n => n === 0 ? 'oggi' : n === 1 ? '1 g' : n + ' gg';
const labFaTxt = n => n === 0 ? 'oggi' : n === 1 ? 'ieri' : n + ' gg fa';
const labMarca = (r, m) => new RegExp(m, 'i').test(r.modello || '');
/* ---------- pagina ---------- */
function viewLab(k){
  const C = LAB[k], S = labS[k], tutti = labGruppi(k, ''), casa = tutti.c.length + tutti.r.length + tutti.t.length + tutti.n.length, dentro = S.storico || S.nonrip;
  document.body.classList.toggle('lab-lock', !!(S.pan || S.fila));
  const h = `<div class="lab" data-k="${k}">
  <div class="pagehead lab-head"><div><h2>${C.titolo}</h2><p class="sub">Laboratorio · ${casa} ${C.tanti} in casa</p></div>
    <div class="lab-tools">${dentro ? '' : `<button type="button" class="btn lab-nr" data-act="lab-nonrip" data-on="1">${ic('archive', 16)}Non riparabili (${tutti.n.length}) ›</button>`}<button type="button" class="lab-link lab-sto" data-act="${S.nonrip ? 'lab-nonrip' : 'lab-storico'}" data-on="${dentro ? 0 : 1}">${dentro ? C.torna : 'Storico ›'}</button>
      <label class="lab-q"><span class="sr-only">Cerca</span>${ic('search', 16)}<input id="${C.sid}Search" type="search" value="${esc(S.q)}" placeholder="Cerca o spara il codice del foglio A4…" autocomplete="off" enterkeyhint="search"></label>
      <button class="btn primary" data-act="lab-new">${ic('plus', 16)}Nuova riparazione</button></div></div>
  <div id="${C.sid}List">${labListHtml(k)}</div>
  ${S.storico ? '' : labFootHtml(k)}
  </div>${labPanHtml(k)}${labFilaHtml(k)}`;
  S.anim = false;
  return h;
}
function viewRiparazioni(){ return viewLab('rip'); }
function viewCentraline(){ return viewLab('cen'); }
/* contenitore aggiornato anche mentre si scrive nella ricerca (il campo non perde il fuoco) */
function labListHtml(k){
  const S = labS[k], g = labGruppi(k);
  if (S.storico) return labStoricoHtml(k, g);
  if (S.nonrip) return labNonripHtml(k, g);
  const C = LAB[k], wk = C.worker(), vecchi = g.r.filter(r => labGg(r.avvisatoIl) >= 7).length, fermi = g.t.filter(labFermo).length;
  const kp = (cls, act, x, n, l, sub, extra) => `<button type="button" class="lab-k ${cls}" data-act="${act}" ${x}${extra || ''}><span class="lab-kn">${n}</span><span class="lab-kl">${l}</span>${sub ? `<small>${sub}</small>` : ''}</button>`;
  return `<div class="lab-kpis">
    ${kp('ok', 'lab-goto', 'data-g="c"', g.c.length, 'Da chiamare', '')}
    ${kp('warn', 'lab-goto', 'data-g="r"', g.r.length, 'Da ritirare', vecchi ? 'di cui ' + vecchi + ' da oltre 7 gg' : '')}
    ${kp('', 'lab-goto', 'data-g="t"', g.t.length, 'In riparazione' + (wk ? ' da ' + esc(wk.nome) : ''), '')}
    ${kp('bad', 'lab-flt', 'data-f="fermi"', fermi, 'Fermi da oltre 10 gg', '', ` aria-pressed="${S.flt === 'fermi'}"`)}
  </div>
  <div class="lab-cols"><div class="lab-left">${labBoxC(k, g.c)}${labBoxR(k, g.r)}</div>${labBoxT(k, g.t)}</div>`;
}
const labPiu = (g, n, tot) => tot > n ? `<button type="button" class="lab-link lab-piu" data-act="lab-more" data-g="${g}">Mostra altri ${Math.min(LAB_PIU[g], tot - n)}</button>` : '';
const labNum = r => `<span class="mono">${esc(r.num || '')}</span>`;
function labRiga(r, stato, azione, motivo){
  return `<div class="lab-row"><button type="button" class="lab-rm" data-act="lab-open" data-id="${esc(r.id)}"><strong>${esc(r.modello)} · ${esc(r.cliente)}</strong><small>${labNum(r)} · ${stato}</small>${motivo ? `<small class="lab-mot">${esc(motivo)}</small>` : ''}</button>
    ${azione}<button type="button" class="icon-btn lab-dots" data-act="lab-open" data-id="${esc(r.id)}" aria-label="Altre azioni">${ic('more', 18)}</button></div>`;
}
/* riga «Da chiamare»: solo le ore (niente totale: nella lista sarebbe parziale, quello completo è nella scheda) */
const labOre = v => { v = Number(v) || 0; if (!v) return ''; const h = Math.floor(v), m = Math.round((v - h) * 60); return h ? h + 'h' + (m ? ' ' + m : '') : m + ' min'; };
function labStatoC(r){ const o = labOre((hoursOf(r) || {}).ore); return `<span class="lab-t ok">Riparato${o ? ' · ' + o : ''}</span>`; }
function labAzioneC(r){
  if (waNum(r.telefono)) return `<button type="button" class="btn small lab-wa" data-act="lab-wa" data-id="${esc(r.id)}">${ic('chat', 15)}WhatsApp</button>`;
  const t = telList(r.telefono)[0];
  if (t) return `<a class="btn small lab-call" href="tel:${esc(digits(t))}">${ic('phone', 15)}Chiama</a>`;
  return `<button type="button" class="btn small" data-act="lab-avv" data-id="${esc(r.id)}">Segna avvisato</button>`;
}
function labBoxC(k, l){
  const S = labS[k], n = S.more.c, wa = l.filter(r => waNum(r.telefono)).length;
  return `<section class="panel lab-box" id="lab-g-c" aria-labelledby="lab-h-c"><div class="lab-bh"><h3 id="lab-h-c">Da chiamare · ${l.length}</h3>${wa >= 2 ? `<button type="button" class="lab-link" data-act="lab-fila">Avvisa in fila ›</button>` : ''}</div>
    ${l.length ? l.slice(0, n).map(r => labRiga(r, labStatoC(r), labAzioneC(r))).join('') + labPiu('c', n, l.length) : '<p class="lab-vuoto">Nessun cliente da chiamare</p>'}</section>`;
}
const labBtnCons = r => `<button type="button" class="btn small lab-cons" data-act="lab-cons" data-id="${esc(r.id)}">${ic('check', 15)}Consegnato</button>`;
function labBoxR(k, l){
  const S = labS[k], n = S.more.r;
  return `<section class="panel lab-box" id="lab-g-r" aria-labelledby="lab-h-r"><div class="lab-bh"><h3 id="lab-h-r">Da ritirare · ${l.length} <span>· i più vecchi prima</span></h3></div>
    ${l.length ? l.slice(0, n).map(r => { const d = labGg(r.avvisatoIl);
      return labRiga(r, `<span class="lab-t ${d >= 7 ? 'bad' : 'warn'}">avvisato ${labFaTxt(d)}</span>`, labBtnCons(r)); }).join('') + labPiu('r', n, l.length)
      : '<p class="lab-vuoto">Nessun ritiro in attesa</p>'}</section>`;
}
function labBoxT(k, all){
  const C = LAB[k], S = labS[k], cnt = {fermi: all.filter(labFermo).length, bft: all.filter(r => labMarca(r, 'bft')).length, somfy: all.filter(r => labMarca(r, 'somfy')).length};
  const l = S.flt === 'fermi' ? all.filter(labFermo) : S.flt === 'bft' ? all.filter(r => labMarca(r, 'bft')) : S.flt === 'somfy' ? all.filter(r => labMarca(r, 'somfy')) : all;
  const n = S.more.t, pill = (f, t) => `<button type="button" class="lab-pill" data-act="lab-flt" data-f="${f}" aria-pressed="${S.flt === f}">${t}</button>`;
  return `<section class="panel lab-box lab-right" id="lab-g-t" aria-labelledby="lab-h-t"><div class="lab-bh"><h3 id="lab-h-t">In riparazione · ${all.length}</h3>
      <div class="lab-pills" role="group" aria-label="Filtro">${pill('tutti', 'Tutti')}${pill('fermi', 'Fermi (' + cnt.fermi + ')')}${pill('bft', 'BFT (' + cnt.bft + ')')}${pill('somfy', 'Somfy (' + cnt.somfy + ')')}</div></div>
    ${l.length ? `<div class="lab-tbl"><div class="lab-th" aria-hidden="true"><span>Fermo da ▾</span><span>${k === 'cen' ? 'Centralina' : 'Motore'}</span><span>Cliente</span><span>Difetto</span><span>N°</span></div>
      ${l.slice(0, n).map(r => { const d = labGg(r.data);
        return `<button type="button" class="lab-tr" data-act="lab-open" data-id="${esc(r.id)}"><span class="lab-gg ${labGgCls(d)}">${labGgTxt(d)}</span><strong class="lab-tm">${esc(r.modello)}</strong><span class="lab-tc">${esc(r.cliente)}</span><span class="lab-td">${esc(r.difetto || '—')}</span><span class="lab-tn mono">${esc(r.num || '')}</span></button>`; }).join('')}</div>${labPiu('t', n, l.length)}`
      : `<p class="lab-vuoto">${S.q || S.flt !== 'tutti' ? 'Nessun risultato con questo filtro' : C.nessunoT}</p>`}</section>`;
}
function labStoricoHtml(k, g){
  const C = LAB[k], S = labS[k], l = g.s, n = S.more.s;
  return `<section class="panel lab-box lab-storico" aria-labelledby="lab-h-s"><div class="lab-bh"><h3 id="lab-h-s">Storico · ${l.length} consegnat${k === 'cen' ? 'e' : 'i'}</h3><button type="button" class="lab-link" data-act="lab-storico" data-on="0">${C.torna}</button></div>
    ${l.length ? l.slice(0, n).map(r => labRiga(r, `<span class="lab-t">consegnato il ${esc(labDm(r.consegnaIl) || '—')}</span>`, '')).join('') + labPiu('s', n, l.length) : `<p class="lab-vuoto">${C.nessunoS}</p>`}</section>`;
}
/* cartella «Non riparabili» (v86): ancora in casa, prima i clienti da avvisare */
function labNonripHtml(k, g){
  const S = labS[k], l = g.n, n = S.more.n, av = l.filter(r => !r.avvisatoIl).length;
  return `<section class="panel lab-box lab-storico lab-nonrip" aria-labelledby="lab-h-n"><div class="lab-bh"><h3 id="lab-h-n">Non riparabili · ${l.length} <span>· ${av} da avvisare</span></h3></div>
    ${l.length ? l.slice(0, n).map(r => labRiga(r, r.avvisatoIl ? `<span class="lab-t lab-avv">avvisato ${labFaTxt(labGg(r.avvisatoIl))}</span>` : '<span class="lab-t bad">da avvisare</span>', r.avvisatoIl ? labBtnCons(r) : labAzioneC(r), r.noteLavoratore)).join('') + labPiu('n', n, l.length)
      : `<p class="lab-vuoto">${S.q ? 'Nessun risultato con questa ricerca' : k === 'cen' ? 'Nessuna centralina non riparabile' : 'Nessun motore non riparabile'}</p>`}</section>`;
}
function labFootHtml(k){
  const C = LAB[k], S = labS[k], wk = C.worker(), act = workers.filter(w => w.attivo !== false), cur = S.choose === null ? (wk ? wk.id : '') : S.choose;
  const sel = act.length ? `<label class="lab-wsel"><span class="sr-only">Lavoratore</span><select id="${C.sid}Wsel"><option value="">— nessuno —</option>${act.map(w => `<option value="${esc(w.id)}"${cur === w.id ? ' selected' : ''}>${esc(w.nome)}</option>`).join('')}</select></label><button type="button" class="btn small" data-act="lab-setw">Salva</button>`
    : '<span>Prima inserisci i lavoratori.</span>';
  if (!wk) return `<div class="lab-foot warn" role="note"><span>${C.ripara}: <b>nessuno</b>. Finché non lo scegli, nessun lavoratore vede le riparazioni.</span>${sel}</div>`;
  return `<div class="lab-foot"><span>${C.ripara}: <b>${esc(wk.nome)}</b> ·</span>${S.wChg ? sel : '<button type="button" class="lab-link" data-act="lab-wchg">cambia</button>'}</div>`;
}
/* ---------- scheda laterale (riparazione aperta, modifica, nuova a 3 passi) ---------- */
const labRec = (k, id) => LAB[k].list().find(r => r.id === id) || null;
function labPanHtml(k){
  const S = labS[k]; if (!S.pan) return '';
  const d = labDraft(k), nuova = S.pan.nuova, r = nuova ? null : labRec(k, S.pan.id);
  if (!nuova && !r) { S.pan = null; return ''; }
  const body = nuova ? labNuovaHtml(k) : d && d.id === r.id ? labModHtml(k, r) : labSchedaHtml(k, r);
  return `<div class="lab-ov" id="labPan"><div class="lab-pan${S.anim ? ' lab-in' : ''}" role="dialog" aria-modal="true" aria-labelledby="labPanT">${body}</div></div>`;
}
const labX = '<button type="button" class="icon-btn lab-x" data-act="lab-close" aria-label="Chiudi">' + ic('x', 20) + '</button>';
function labPassi(r){
  const nr = r.stato === 'non_fatto', esito = r.stato === 'fatto' || nr;
  const p = [['Ricevuto', true, r.data], [nr ? 'Non riparato' : 'Riparato', esito, esito ? r.esitoIl : ''], ['Cliente avvisato', esito && (!!r.avvisatoIl || !!r.consegnato), r.avvisatoIl], ['Consegnato', !!r.consegnato, r.consegnato ? r.consegnaIl : '']];
  const cur = p.findIndex(x => !x[1]);
  return `<ol class="lab-steps">${p.map((x, i) => `<li class="${x[1] ? 'done' : ''}${i === cur ? ' cur' : ''}${i === 1 && nr ? ' nr' : ''}"${i === cur ? ' aria-current="step"' : ''}><span class="lab-sd" aria-hidden="true">${x[1] ? '✓' : i + 1}</span><span class="lab-sl">${x[0]}</span>${x[1] && x[2] ? `<small>${esc(labDm(x[2]))}</small>` : ''}</li>`).join('')}</ol>`;
}
function labProssimo(k, r){
  const C = LAB[k], id = esc(r.id);
  if (r.consegnato) return `<div class="lab-next"><button type="button" class="btn small" data-act="lab-unc" data-id="${id}">Annulla consegna</button></div>`;
  if (r.stato !== 'fatto' && r.stato !== 'non_fatto') { const w = C.worker(); return `<p class="lab-next lab-wait">${ic('clock', 16)}Lo segna chi ripara${w ? ' (' + esc(w.nome) + ')' : ''}</p>`; }
  if (r.avvisatoIl) return `<div class="lab-next"><button type="button" class="btn lab-big lab-cons" data-act="lab-cons" data-id="${id}">${ic('check', 18)}Consegnato</button></div>`;
  if (waNum(r.telefono)) return `<div class="lab-next"><button type="button" class="btn lab-big lab-wa" data-act="lab-wa" data-id="${id}">${ic('chat', 18)}Avvisa su WhatsApp</button></div>`;
  const t = telList(r.telefono)[0];
  if (t) return `<div class="lab-next"><a class="btn lab-big lab-call" href="tel:${esc(digits(t))}">${ic('phone', 18)}Chiama</a></div>`;
  return `<div class="lab-next"><button type="button" class="btn lab-big" data-act="lab-avv" data-id="${id}">Segna avvisato</button><small class="muted">Nessun telefono: avvisa il cliente in un altro modo.</small></div>`;
}
function labSchedaHtml(k, r){
  const s = ripState(r), id = esc(r.id), li = (t, v) => v ? `<div class="lab-li"><span>${t}</span><b>${esc(v)}</b></div>` : '';
  const pf = r.preFatturaId ? `<span class="tag type">Pre-fatturato ${esc(((prefatture.find(p => p.id === r.preFatturaId) || {}).numero) || '')}</span>` : r.prefat ? '<span class="tag type">In pre-fatturazione</span>' : '';
  const esito = r.stato === 'fatto' || r.stato === 'non_fatto';
  return `<div class="lab-ph"><div><p class="eyebrow">${esc(r.num || '')} · entrat${k === 'cen' ? 'a' : 'o'} il ${esc(dmy(r.data))}</p><h2 id="labPanT">${esc(r.modello)}</h2><span class="stat ${ripCls(s)}">${RIP_ST[s]}</span> ${pf}</div>${labX}</div>
  <div class="lab-pb">
    ${labPassi(r)}
    ${labProssimo(k, r)}
    <section class="lab-sec"><h3>Cliente e ${k === 'cen' ? 'centralina' : 'motore'}</h3>
      ${li('Cliente', r.cliente)}${r.telefono ? `<div class="lab-li"><span>Telefono</span><b>${esc(r.telefono)}</b></div><div class="job-actions lab-tel">${telBtns(r.telefono, 'btn small', 14)}</div>` : ''}
      ${li('Difetto', r.difetto)}${li('Accessori', r.accessori)}${li('Matricola', r.matricola)}${li('Eseguito', r.noteLavoratore)}
      ${r.avvisatoIl ? `<p class="muted lab-small">Cliente avvisato il ${esc(new Date(r.avvisatoIl).toLocaleString('it-IT', {dateStyle: 'short', timeStyle: 'short'}))}</p>` : ''}</section>
    <section class="lab-sec"><h3>Ricambi, ore e pre-fattura</h3>${ripMatHtml(r)}</section>
    <div class="lab-foot2">
      <button type="button" class="btn small" data-act="lab-label" data-id="${id}">${ic('printer', 15)}Stampa foglio A4</button>
      <button type="button" class="btn small" data-act="lab-edit" data-id="${id}">${ic('edit', 15)}Modifica</button>
      ${esito && !r.consegnato ? (r.avvisatoIl ? `<button type="button" class="btn small" data-act="lab-unavv" data-id="${id}">Togli «avvisato»</button>` : `<button type="button" class="btn small" data-act="lab-avv" data-id="${id}">Segna avvisato</button>`) : ''}
      <button type="button" class="icon-btn lab-del" data-act="lab-del" data-id="${id}" aria-label="Elimina">${ic('trash', 17)}</button>
    </div>
  </div>`;
}
/* parti del modulo (stessi id di prima: ripQc, ripMod… / cenQc, cenMod…) */
function labCliRes(k){
  const d = labDraft(k), q = norm((d.q || '').trim());
  if (q.length < 2) return '<p class="muted" style="margin:0">Scrivi almeno 2 lettere del nome.</p>';
  const l = clienti.filter(c => norm(nomeCliente(c) + ' ' + (c.citta || '')).indexOf(q) >= 0).slice(0, 8);
  return l.length ? l.map(c => `<button type="button" class="abbrow" data-act="lab-pickc" data-cid="${esc(c.id)}"><span><strong>${esc(nomeCliente(c))}</strong><small>${esc([c.citta, c.telefono].filter(Boolean).join(' · '))}</small></span><span class="btn small">Scegli</span></button>`).join('')
    : '<p class="muted" style="margin:0">Nessun cliente trovato: puoi scrivere il nome a mano.</p>';
}
function labCliHtml(k){
  const d = labDraft(k), p = LAB[k].sid;
  if (d.cliente) return `<div class="matsel"><strong>${esc(d.cliente)}</strong><small>${esc(d.telefono || '')}</small></div><div class="job-actions"><button type="button" class="btn small" data-act="lab-nocli">Cambia cliente</button></div>`;
  if (d.free) return `<label class="field"><span>Nome del cliente</span><input id="${p}Cn" maxlength="120" value="${esc(d.cn)}" autocomplete="off"></label>
    <label class="field"><span>Telefono (facoltativo)</span><input id="${p}Tel" maxlength="40" value="${esc(d.tel)}" autocomplete="off" inputmode="tel"></label>
    <div class="job-actions"><button type="button" class="btn small" data-act="lab-search">Cerca in anagrafica</button></div>`;
  return `<label class="field"><span>Cliente</span><input id="${p}Qc" type="search" value="${esc(d.q)}" placeholder="Cerca per nome" autocomplete="off"></label><div id="${p}Cres">${labCliRes(k)}</div>
    <div class="job-actions"><button type="button" class="btn small" data-act="lab-free">Cliente non in anagrafica: scrivo il nome</button></div>`;
}
function labMotHtml(k){
  const d = labDraft(k), C = LAB[k], p = C.sid;
  return `<label class="field"><span>${C.mod}</span><input id="${p}Mod" maxlength="120" value="${esc(d.modello)}" placeholder="${C.ph}" autocomplete="off"></label>
    <label class="field"><span>Matricola (facoltativa)</span><input id="${p}Mat" maxlength="60" value="${esc(d.matricola)}" autocomplete="off"></label>`;
}
function labDifHtml(k){
  const d = labDraft(k), p = LAB[k].sid;
  return `<label class="field"><span>Difetto dichiarato</span><textarea id="${p}Dif" maxlength="500" rows="3">${esc(d.difetto)}</textarea></label>
    <label class="field"><span>Accessori consegnati (facoltativo)</span><input id="${p}Acc" maxlength="200" value="${esc(d.accessori)}" placeholder="Es. scheda, trasformatore, telecomando" autocomplete="off"></label>
    <label class="field"><span>Data di ingresso</span><input id="${p}Dat" type="date" value="${esc(d.data)}"></label>`;
}
function labNuovaHtml(k){
  const C = LAB[k], d = labDraft(k); if (!d) return '';
  const P = [C.chi, C.che, 'Che difetto ha?'], n = d.passo || 1;
  return `<div class="lab-ph"><div><p class="eyebrow">Nuova riparazione · passo ${n} di 3</p><h2 id="labPanT">${P[n - 1]}</h2></div>${labX}</div>
  <ol class="lab-steps lab-steps3">${P.map((t, i) => `<li class="${i + 1 < n ? 'done' : ''}${i + 1 === n ? ' cur' : ''}"${i + 1 === n ? ' aria-current="step"' : ''}><span class="lab-sd" aria-hidden="true">${i + 1 < n ? '✓' : i + 1}</span><span class="lab-sl">${['Cliente', k === 'cen' ? 'Centralina' : 'Motore', 'Difetto'][i]}</span></li>`).join('')}</ol>
  <div class="lab-pb">${n === 1 ? labCliHtml(k) : n === 2 ? labMotHtml(k) : labDifHtml(k)}</div>
  <div class="lab-pf">${n > 1 ? `<button type="button" class="btn" data-act="lab-prev">${ic('left', 16)}Indietro</button>` : '<span></span>'}
    ${n < 3 ? `<button type="button" class="btn primary" data-act="lab-next">Avanti ${ic('right', 16)}</button>`
      : `<span class="lab-pfr"><button type="button" class="btn" data-act="lab-save">${ic('check', 16)}Salva</button><button type="button" class="btn primary" data-act="lab-save" data-print="1">${ic('printer', 16)}Salva e stampa foglio A4</button></span>`}</div>`;
}
function labModHtml(k, r){
  const d = labDraft(k), p = LAB[k].sid;
  return `<div class="lab-ph"><div><p class="eyebrow">${esc(r.num || '')}</p><h2 id="labPanT">Modifica</h2></div>${labX}</div>
  <div class="lab-pb">${labCliHtml(k)}${labMotHtml(k)}${labDifHtml(k)}
    <label class="field"><span>Stato</span><select id="${p}St">${['ricevuto', 'riparato', 'non_riparato'].map(s => `<option value="${s}"${d.stato === s ? ' selected' : ''}>${RIP_ST[s]}</option>`).join('')}</select></label>
    <label class="field"><span>Nota: cosa è stato fatto</span><textarea id="${p}Not" maxlength="500" rows="3">${esc(d.nota)}</textarea></label></div>
  <div class="lab-pf"><button type="button" class="btn ghost" data-act="lab-uneedit">Annulla</button><button type="button" class="btn primary" data-act="lab-save">${ic('check', 16)}Salva</button></div>`;
}
/* ---------- «Avvisa in fila»: un messaggio per tocco, niente invio automatico ---------- */
function labFilaHtml(k){
  const S = labS[k], f = S.fila; if (!f) return '';
  while (f.i < f.ids.length && !labFilaOk(k, f.ids[f.i])) f.i++;
  const fine = f.fine || f.i >= f.ids.length;
  let body;
  if (fine) {
    const voce = labGruppi(k).c.filter(r => !waNum(r.telefono)).length;
    body = `<p class="lab-fc">Fatto</p><h3 id="labFilaT">${plural(f.fatti, 'messaggio aperto', 'messaggi aperti')}</h3>
      <p>${voce ? `Restano da chiamare a voce: <b>${voce}</b> (senza cellulare).` : 'Nessun cliente da chiamare a voce.'}${f.saltati ? ` Saltati: <b>${f.saltati}</b>.` : ''}</p>
      <div class="lab-facts"><button type="button" class="btn primary" data-act="lab-fclose">Chiudi</button></div>`;
  } else {
    const r = labRec(k, f.ids[f.i]);
    body = `<p class="lab-fc">${f.i + 1} di ${f.ids.length}</p><h3 id="labFilaT">${esc(r.cliente)}</h3><p>${esc(r.modello)} · ${r.stato === 'non_fatto' ? '<span class="lab-t bad">Non riparabile</span>' : '<span class="lab-t ok">Riparato</span>'}</p>
      <button type="button" class="btn lab-big lab-wa" data-act="lab-fwa">${ic('chat', 18)}Apri WhatsApp</button>
      <div class="lab-facts"><button type="button" class="btn" data-act="lab-fskip">Salta</button><button type="button" class="btn ghost" data-act="lab-fend">Fine</button></div>`;
  }
  return `<div class="lab-ov lab-fov" id="labFila"><div class="lab-fila" role="dialog" aria-modal="true" aria-labelledby="labFilaT">${body}</div></div>`;
}
const labFilaOk = (k, id) => { const r = labRec(k, id); return !!r && !r.consegnato && (r.stato === 'fatto' || r.stato === 'non_fatto') && !r.avvisatoIl && !!waNum(r.telefono); };
/* ---------- Indietro di Android: una voce nella cronologia finché è aperta la scheda o la fila ---------- */
let labHist = 0, labPopIgn = 0, labPend = false;
function labPush(){ if (labHist) return; labHist = 1; if (labPopIgn) { labPend = true; return; } try { history.pushState({lab: 1}, ''); } catch(e){} }
function labUnpush(){
  if (!labHist) return; labHist = 0;
  if (labPend) { labPend = false; return; }
  if (history.state && history.state.lab) { labPopIgn++; try { history.back(); } catch(e){ labPopIgn--; } }
}
window.addEventListener('popstate', () => {
  if (labPopIgn) { labPopIgn--; if (!labPopIgn && labPend) { labPend = false; try { history.pushState({lab: 1}, ''); } catch(e){} } return; }
  if (!labHist) return; labHist = 0;
  const k = labK(); if (!k) return;
  const S = labS[k];
  if (S.fila) { S.fila = null; if (S.pan) labPush(); render(); return; }
  if (S.pan) labChiudi(k, true);
});
/* ---------- azioni ---------- */
function labFocusQ(k){
  if (!window.matchMedia || !matchMedia('(pointer:fine)').matches || innerWidth < 900) return;   // solo dal computer: sul telefono aprirebbe la tastiera
  const S = labS[k]; if (S.pan || S.fila) return;
  const a = document.activeElement, id = LAB[k].sid + 'Search';
  if (a && a !== document.body && a.id !== id && a.matches && a.matches('input,textarea,select,[contenteditable="true"]')) return;
  const i = document.getElementById(id); if (i && a !== i) i.focus({preventScroll: true});
}
function labFocus(sel){ setTimeout(() => { const e = document.querySelector(sel); if (e) e.focus({preventScroll: true}); }, 0); }
/* chiamata da go(): cambiando pagina si chiude tutto */
function labReset(){
  ['rip', 'cen'].forEach(k => { const S = labS[k]; S.pan = null; S.fila = null; S.wChg = false; S.choose = null; S.nonrip = false; });
  ripDraft = null; cenDraft = null; ripMatId = '';
  document.body.classList.remove('lab-lock');
  labUnpush();
}
function labDopoGo(v){ const k = v === 'riparazioni' ? 'rip' : v === 'centraline' ? 'cen' : null; if (k) labFocusQ(k); }
function labApri(k, id){
  const S = labS[k]; S.fila = null; S.pan = {id}; S.anim = true; labSetDraft(k, null);
  ripMatId = id; ensureMagData(); labPush(); render(); labFocus('#labPan .lab-x');
}
function labNuova(k){
  const S = labS[k]; S.fila = null; S.pan = {nuova: true}; S.anim = true; labSetDraft(k, labVuota());
  ripMatId = ''; labPush(); render(); labFocus('#' + LAB[k].sid + 'Qc');
}
function labChiudi(k, daPop){
  const S = labS[k]; S.pan = null; labSetDraft(k, null); ripMatId = '';
  if (!daPop) labUnpush();
  render(); labFocusQ(k);
}
function labFilaChiudi(k){ labS[k].fila = null; labUnpush(); render(); labFocusQ(k); }
function labWa(k, r){
  const n = waNum(r.telefono); if (!n) { toast('Questo numero non sembra un cellulare: WhatsApp non funziona. Chiama il cliente.'); return false; }
  const url = 'https://wa.me/' + n + '?text=' + encodeURIComponent(LAB[k].wa(r));
  const w = window.open(url, '_blank'); if (w) { try { w.opener = null; } catch(e){} } else location.href = url;
  r.avvisatoIl = new Date().toISOString(); ripWrite(r); return true;
}
function labSalva(k, stampa){
  const C = LAB[k], d = labDraft(k); if (!d) return;
  const cli = (d.cliente || d.cn || '').trim();
  if (!cli) { toast('Scegli il cliente o scrivi il nome.'); if (!d.id) { d.passo = 1; render(); } return; }
  if (!String(d.modello).trim()) { toast(C.manca); if (!d.id) { d.passo = 2; render(); labFocus('#' + C.sid + 'Mod'); } return; }
  if (d.id && d.stato === 'non_riparato' && String(d.nota || '').trim().length < 3) { toast('Scrivi perché non è stato riparato.'); return; }
  const now = new Date().toISOString(); let r = d.id ? labRec(k, d.id) : null;
  if (!r) { r = {id: newId(C.idp), rip: true, num: C.num(), ingressoIl: now, workerId: (C.worker() || {}).id || '', stato: 'da_fare'}; if (C.cat) r.cat = C.cat; rawJobs.push(r); }
  Object.assign(r, {data: /^\d{4}-\d{2}-\d{2}$/.test(d.data) ? d.data : ripToday(), cliente: cli.slice(0, 120), clienteId: d.cliente ? d.clienteId : (r.clienteId || ''), telefono: String(d.cliente ? d.telefono : d.tel).trim().slice(0, 40),
    modello: String(d.modello).trim().slice(0, 120), matricola: String(d.matricola).trim().slice(0, 60), difetto: String(d.difetto).trim().slice(0, 500), accessori: String(d.accessori).trim().slice(0, 200)});
  if (d.id) {
    const ns = {ricevuto: 'da_fare', riparato: 'fatto', non_riparato: 'non_fatto'}[d.stato] || 'da_fare';
    if (ns !== r.stato) { r.stato = ns; if (ns !== 'da_fare') { r.esitoIl = now; r.esitoDa = 'ufficio'; } }
    r.noteLavoratore = String(d.nota || '').trim().slice(0, 500); if (ns === 'non_fatto') r.causale = r.noteLavoratore.slice(0, 300);
  }
  labSetDraft(k, null); rebuildJobs(); ripWrite(r);
  labS[k].pan = {id: r.id}; ripMatId = r.id; labPush(); render();
  if (d.id) toast('Riparazione salvata: ' + r.num);
  else if (stampa) { toast('Riparazione salvata: ' + r.num); ripLabel(r); }
  else toast('Riparazione salvata: ' + r.num, 'Stampa foglio A4', () => ripLabel(r));
}
function labScan(k, txt){
  const v = txt.trim().toUpperCase(), tk = v[0] === 'C' ? 'cen' : 'rip';
  const r = LAB[tk].list().find(x => String(x.num || '').toUpperCase() === v);
  if (!r) { toast('Nessuna riparazione con numero ' + v); const i = document.getElementById(LAB[k].sid + 'Search'); if (i) i.select(); return; }
  labS[k].q = ''; labS[tk].q = ''; labS[tk].storico = false; labS[k].nonrip = false; labS[tk].nonrip = false;
  if (tk !== k) go(LAB[tk].view);
  labApri(tk, r.id);
}
function labClick(t){
  const k = labK(); if (!k) return;
  const C = LAB[k], S = labS[k], a = t.dataset.act, id = t.dataset.id, r = id ? labRec(k, id) : null, d = labDraft(k);
  switch (a) {
    case 'lab-new': labNuova(k); break;
    case 'lab-open': if (r) labApri(k, r.id); break;
    case 'lab-close': labChiudi(k); break;
    case 'lab-goto': {
      S.storico = false; if (t.dataset.g === 't') S.flt = 'tutti'; render();
      const e = document.getElementById('lab-g-' + t.dataset.g); if (e) e.scrollIntoView({behavior: 'smooth', block: 'start'}); break;
    }
    case 'lab-flt': {
      const f = t.dataset.f; S.flt = S.flt === f && f !== 'tutti' ? 'tutti' : f; S.more.t = LAB_VIS.t; render();
      if (t.classList.contains('lab-k')) { const e = document.getElementById('lab-g-t'); if (e) e.scrollIntoView({behavior: 'smooth', block: 'start'}); } break;
    }
    case 'lab-more': { const g = t.dataset.g; S.more[g] += LAB_PIU[g]; const l = $('#' + C.sid + 'List'); if (l) l.innerHTML = labListHtml(k); break; }
    case 'lab-nonrip': S.nonrip = t.dataset.on === '1'; S.storico = false; S.more.n = LAB_VIS.n; render(); window.scrollTo(0, 0); break;
    case 'lab-storico': S.storico = t.dataset.on === '1'; S.nonrip = false; S.more.s = LAB_VIS.s; render(); window.scrollTo(0, 0); break;
    case 'lab-wa': if (r && labWa(k, r)) { render(); toast('Messaggio aperto: ' + r.cliente + (r.stato === 'non_fatto' ? ' resta tra i «Non riparabili».' : ' è tra «Da ritirare».')); } break;
    case 'lab-avv': if (r) { r.avvisatoIl = new Date().toISOString(); ripWrite(r); render(); toast('Segnato avvisato: ' + r.cliente + '.'); } break;
    case 'lab-unavv': if (r) { r.avvisatoIl = ''; ripWrite(r); render(); toast(r.stato === 'non_fatto' ? 'Tolto «avvisato»: resta tra i «Non riparabili».' : 'Tolto «avvisato»: torna tra «Da chiamare».'); } break;
    case 'lab-cons': if (r) { r.consegnato = true; r.consegnaIl = new Date().toISOString(); ripWrite(r); render(); toast('Consegnato: ' + r.num + '.', 'Annulla', () => { r.consegnato = false; ripWrite(r); render(); }); } break;
    case 'lab-unc': if (r) { r.consegnato = false; ripWrite(r); render(); toast('Consegna annullata.'); } break;
    case 'lab-label': if (r) ripLabel(r); break;
    case 'lab-edit': if (r) { labSetDraft(k, {id: r.id, num: r.num, q: '', cliente: r.cliente, clienteId: r.clienteId || '', telefono: r.telefono || '', free: false, cn: '', tel: '', modello: r.modello, matricola: r.matricola || '', difetto: r.difetto || '', accessori: r.accessori || '', data: r.data, stato: r.stato === 'fatto' ? 'riparato' : r.stato === 'non_fatto' ? 'non_riparato' : 'ricevuto', nota: r.noteLavoratore || ''}); render(); const p = $('#labPan .lab-pan'); if (p) p.scrollTop = 0; } break;
    case 'lab-uneedit': labSetDraft(k, null); render(); break;
    case 'lab-del': if (r) toast('Eliminare ' + r.num + ' (' + r.modello + ')?', 'Elimina', () => { rawJobs = rawJobs.filter(x => x.id !== r.id); rebuildJobs(); if (S.pan && S.pan.id === r.id) labChiudi(k); else render(); fbRemove('interventi', r.id).catch(() => toast('Non sono riuscito a eliminare la riparazione.')); }); break;
    case 'lab-save': labSalva(k, t.dataset.print === '1'); break;
    case 'lab-next': if (d) {
      if (d.passo === 1 && !(d.cliente || d.cn || '').trim()) { toast('Scegli il cliente o scrivi il nome.'); break; }
      if (d.passo === 2 && !String(d.modello).trim()) { toast(C.manca); labFocus('#' + C.sid + 'Mod'); break; }
      d.passo = Math.min(3, (d.passo || 1) + 1); render(); labFocus('#' + C.sid + (d.passo === 2 ? 'Mod' : 'Dif')); } break;
    case 'lab-prev': if (d) { d.passo = Math.max(1, (d.passo || 1) - 1); render(); } break;
    case 'lab-pickc': { const c = clienti.find(x => x.id === t.dataset.cid); if (c && d) { d.cliente = nomeCliente(c); d.clienteId = c.id; d.telefono = c.telefono || ''; d.q = ''; if (!d.id) { d.passo = 2; render(); labFocus('#' + C.sid + 'Mod'); } else render(); } break; }
    case 'lab-nocli': if (d) { d.cliente = ''; d.clienteId = ''; d.telefono = ''; render(); labFocus('#' + C.sid + 'Qc'); } break;
    case 'lab-free': if (d) { d.free = true; render(); labFocus('#' + C.sid + 'Cn'); } break;
    case 'lab-search': if (d) { d.free = false; render(); labFocus('#' + C.sid + 'Qc'); } break;
    case 'lab-wchg': S.wChg = true; render(); labFocus('#' + C.sid + 'Wsel'); break;
    case 'lab-setw': {
      const wk = C.worker(), val = S.choose === null ? (wk ? wk.id : '') : S.choose, fl = C.flag;
      workers.forEach(w => { const want = !!val && w.id === val; if (!!w[fl] !== want) { w[fl] = want; persist('lavoratori', w); } });
      if (val) C.list().filter(x => !x.consegnato && x.workerId !== val).forEach(x => { x.workerId = val; ripWrite(x); });
      S.choose = null; S.wChg = false; render(); toast(val ? 'Salvato: ora le riparazioni le vede quel lavoratore.' : 'Nessun lavoratore addetto alle riparazioni.'); break;
    }
    case 'lab-fila': {
      const ids = labGruppi(k).c.filter(x => waNum(x.telefono)).map(x => x.id); if (!ids.length) break;
      S.fila = {ids, i: 0, fatti: 0, saltati: 0, fine: false}; labPush(); render(); labFocus('#labFila [data-act="lab-fwa"]'); break;
    }
    case 'lab-fwa': { const f = S.fila; if (!f) break; const x = labRec(k, f.ids[f.i]); if (x && labWa(k, x)) f.fatti++; f.i++; render(); labFocus('#labFila [data-act="lab-fwa"],#labFila [data-act="lab-fclose"]'); break; }
    case 'lab-fskip': { const f = S.fila; if (!f) break; f.saltati++; f.i++; render(); labFocus('#labFila [data-act="lab-fwa"],#labFila [data-act="lab-fclose"]'); break; }
    case 'lab-fend': if (S.fila) { S.fila.fine = true; render(); labFocus('#labFila [data-act="lab-fclose"]'); } break;
    case 'lab-fclose': labFilaChiudi(k); break;
  }
}
/* campi: ricerca (aggiorna solo l'elenco), modulo della riparazione, chi ripara */
const LAB_CAMPI = {Qc: 'q', Cn: 'cn', Tel: 'tel', Mod: 'modello', Mat: 'matricola', Dif: 'difetto', Acc: 'accessori', Dat: 'data', St: 'stato', Not: 'nota'};
function labInput(t){
  const m = /^(rip|cen)([A-Z][A-Za-z]*)$/.exec(t.id || ''); if (!m) return false;
  const k = m[1], f = m[2], d = labDraft(k);
  if (LAB_CAMPI[f]) { if (d) { d[LAB_CAMPI[f]] = t.value; if (f === 'Qc') { const r = document.getElementById(k + 'Cres'); if (r) r.innerHTML = labCliRes(k); } } return true; }
  if (f === 'Search') { labS[k].q = t.value; labS[k].more = Object.assign({}, LAB_VIS); const l = document.getElementById(k + 'List'); if (l) l.innerHTML = labListHtml(k); return true; }
  if (f === 'Wsel') { labS[k].choose = t.value; return true; }
  return false;
}
/* pistola: scrive il numero del foglio A4 e preme Invio → si apre la scheda. Esc chiude la fila o la scheda. */
document.addEventListener('keydown', e => {
  const k = labK(); if (!k) return;
  if (e.key === 'Enter' && e.target && e.target.id === LAB[k].sid + 'Search') { const v = e.target.value.trim(); if (LAB_RE.test(v)) { e.preventDefault(); labScan(k, v); } return; }
  if (e.key === 'Escape') { const S = labS[k]; if (S.fila) { e.preventDefault(); labFilaChiudi(k); } else if (S.pan) { e.preventDefault(); labChiudi(k); } }
});
