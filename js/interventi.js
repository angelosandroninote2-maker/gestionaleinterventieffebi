/* Interventi: Panoramica, Assegna, invio WhatsApp, scheda di dettaglio, Carica lavori, Lavoratori, Archivio/Finder. */
'use strict';
/* ---------- Panoramica ---------- */
function jobCards(day, ctx){
  return `<div class="jcards">` + day.map(j => {
    const w = workerDi(j, ctx.wById), st = stOf(j);
    return `<button type="button" class="jcard ${cls(w)} st-${st}" data-act="open-job" data-id="${esc(j.id)}">
      <span class="jc-top"><span>${esc(fasciaLabel(j))}</span><span class="stat st-${st}">${STATI[st]}</span></span>
      <strong>${esc(j.cliente)}</strong> ${tagsOf(j)}
      <span class="jc-tipo">${esc(j.tipo || 'Intervento')}${j.durata ? ` <span class="durtag">${esc(fmtDur(j.durata))}</span>` : ''}</span>
      ${j.via ? `<span class="jc-via">${esc(j.via)}</span>` : ''}
      <span class="jc-w">${w ? `<i class="dotw"></i>${esc(w.nome)}` : `<span class="jc-un">${ic('alert', 14)}Da assegnare</span>`}</span></button>`;
  }).join('') + `</div>`;
}
function jobTable(day, ctx){
  if (!day.length) return '<p class="muted">Nessun intervento in programma per questa data.</p>';
  day = day.slice().sort(byDaFare);
  return `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Fascia</th><th>Cliente</th><th>Intervento</th><th>Indirizzo</th><th>Lavoratore</th><th>Stato</th></tr></thead><tbody>` +
    day.map(j => {
      const w = workerDi(j, ctx.wById), st = stOf(j);
      return `<tr class="st-${st}"><td class="nowrap">${esc(fasciaLabel(j))}</td>
        <td><button class="linkbtn" data-act="open-job" data-id="${esc(j.id)}">${esc(j.cliente)}</button> ${tagsOf(j)}</td>
        <td><span>${esc(j.tipo || (j.durata ? '' : '—'))}</span>${j.durata ? ` <span class="durtag">${esc(fmtDur(j.durata))}</span>` : ''}</td>
        <td>${esc(j.via)}</td>
        <td>${w ? `<span class="wtag ${cls(w)}"><i class="dotw"></i>${esc(w.nome)}</span>` : '<span class="muted">Da assegnare</span>'}</td>
        <td><span class="stat st-${st}">${STATI[st]}</span></td></tr>`;
    }).join('') + `</tbody></table></div>` + jobCards(day, ctx);
}
function viewDaProgrammare(){
  const list = jobs.filter(j => !j.data && !isClosed(stOf(j))).sort((a,b) => (b.creato || '').localeCompare(a.creato || ''));
  const ctx = {wById: workerMap()};
  let h = pageHead('Da programmare');
  h += `<section class=\"panel\"><div class=\"split\"><div><h2 class=\"panel-title\" style=\"margin:0\">Interventi senza data</h2><p class=\"muted\">Gli interventi appena creati restano qui finché non scegli il giorno di esecuzione.</p></div>${canWrite ? `<button class=\"btn small primary\" data-act=\"go\" data-view=\"carica\">${ic('plus',16)}Nuovo intervento</button>` : ''}</div>${list.length ? `<div class=\"rows\">${list.map(j => jobRow(j, ctx, false)).join('')}</div>` : `<div class=\"empty\"><h3>Nessun intervento da programmare</h3><p>Gli interventi creati senza data compariranno qui.</p>${canWrite ? `<button class=\"btn primary\" data-act=\"go\" data-view=\"carica\">${ic('plus',16)}Carica un intervento</button>` : ''}</div>`}</section>`;
  return h;
}
function viewPanoramica(){
  const wById = workerMap();
  const day = dayJobs(date);
  // Il contatore 'Da assegnare' comprende tutte le assistenze aperte senza lavoratore,
  // indipendentemente dalla data programmata; le assistenze senza data non entrano nel calendario.
  const un = jobs.filter(j => !wById[j.workerId] && stOf(j) === 'da_fare');
  const ctx = {wById, day};
  const n = day.length;
  const f = day.filter(j => stOf(j) === 'fatto').length;
  const c = day.filter(j => stOf(j) === 'in_corso').length;
  let h = pageHead('Panoramica');
  if (nataleOn()) h = h.replace('class="pagehead', 'class="pagehead con-natale').replace('</p></div>', () => '</p>' + BABBO_NATALE + '</div>');   // v81, solo telefono
  h += `<div class="kpis">${kpi('Interventi del giorno', n, '', false, 'calendar', 'all')}${kpi('Da assegnare', un.length, un.length ? 'Richiede attenzione' : 'Tutti assegnati', un.length > 0, 'userplus', un.length ? 'warn' : 'ok')}${kpi('In corso', c, '', false, 'clock', 'run')}${kpi('Completati', f, n ? Math.round(f / n * 100) + '% della giornata' : '', false, 'check', 'ok')}</div>`;
  const lm = localMig();
  if (lm) h += `<div class="notice"><span>Ho trovato dati salvati solo su questo dispositivo (${plural((lm.jobs || []).length, 'intervento', 'interventi')}, ${plural((lm.workers || []).length, 'lavoratore', 'lavoratori')}). Vuoi importarli nell’archivio online?</span><div class="zone-actions"><button class="btn small primary" data-act="migra-locale">Importa nell’archivio online</button><button class="btn small ghost" data-act="migra-ignora">Non ora</button></div></div>`;
  if (canWrite && !workers.length) {
    h += `<div class="notice"><span>Non ci sono ancora lavoratori inseriti.</span><button class="btn small" data-act="go" data-view="lavoratori">${ic('plus', 16)}Aggiungi lavoratore</button></div>`;
  }
  const al = [];
  if (un.length) al.push(['warn', 'users', `${plural(un.length, 'intervento da assegnare', 'interventi da assegnare')}`, 'Assegna']);
  const urg = day.filter(j => isUrg(j) && !isClosed(stOf(j))).length;
  const nfd = day.filter(j => stOf(j) === 'non_fatto').length;
  if (canWrite) { const mm = impManutList();   // manutenzioni degli impianti di tutti i clienti (dal v68)
    if (mm.length) al.push([mm.some(m => m.scad) ? 'bad' : 'warn', 'gate', `${plural(mm.length, 'manutenzione impianti scaduta o entro 30 giorni', 'manutenzioni impianti scadute o entro 30 giorni')}`, 'Impianti', 'impianti', 'ipa-manut']);
    const ns = jobs.filter(impInstSenza).length; if (ns) al.push(['warn', 'gate', `${plural(ns, 'installazione fatta senza impianto', 'installazioni fatte senza impianto')}`, 'Finder', 'archivio', 'ipa-senza']); }
  if (canWrite) { const dc = jobs.filter(j => daRiprogr(stOf(j)) && j.data <= todayISO()).length; if (dc) al.push(['warn', 'calendar', `${plural(dc, 'intervento da completare o non fatto', 'interventi da completare o non fatti')} da riprogrammare`, 'Vedi', 'archivio', 'open-riprogr-finder']);
    const rv = rimEvento(); if (rv) al.push(['warn', 'calendar', rv.title, 'Rimanda', 'archivio', 'rim-apri']); }
  if (nfd) al.push(['bad', 'alert', `${plural(nfd, 'intervento non fatto', 'interventi non fatti')} in questa giornata`, 'Vedi', 'archivio']);
  if (urg) al.push(['bad', 'zap', `${plural(urg, 'intervento urgente aperto', 'interventi urgenti aperti')}`, 'Vedi']);
  workers.filter(isActive).forEach(w => { const m = loadOf(w, day); if (m > capOf(w)) al.push(['warn', 'alert', `${esc(w.nome)}: ${esc(fmtDur(m))} in programma, oltre le 8 ore`, 'Riequilibra']); });
  if (canWrite) { const fm = fattiDaMandare(); if (fm.length) al.push(['warn', 'check', `${plural(fm.length, 'intervento fatto non ancora mandato', 'interventi fatti non ancora mandati')} in pre-fatturazione`, 'Finder', 'archivio']); }
  if (canWrite) { const nb = billable(); if (nb.length) al.push(['warn', 'check', `${plural(nb.length, 'intervento fatto da pre-fatturare', 'interventi fatti da pre-fatturare')} (${fmtEur(nb.reduce((a, j) => a + importoOf(j), 0))})`, 'Pre-fatturazione', 'prefat']); }
  if (canWrite && artLoaded) { const ns = sottoScortaList().length; if (ns) al.push(['bad', 'box', `${plural(ns, 'articolo sotto scorta', 'articoli sotto scorta')} in magazzino`, 'Vedi', 'magazzino', 'mag-basso']); }   // solo dati già in memoria
  if (role === 'titolare' && pendingUsers() > 0) al.push(['warn', 'users', `${plural(pendingUsers(), 'persona in attesa', 'persone in attesa')} di abilitazione`, 'Utenti', 'utenti']);
  const alertsHtml = al.length
    ? `<div class="alerts">` + al.map(a => `<div class="alert ${a[0]}"><div class="ico">${ic(a[1], 18)}</div><div class="msg">${a[2]}</div><button class="btn small" data-act="${a[5] || 'go'}" data-view="${a[4] || 'assegna'}">${a[3]}</button></div>`).join('') + `</div>`
    : `<div class="alert ok"><div class="ico">${ic('check', 18)}</div><div class="msg">Nessuna anomalia rilevata.</div></div>`;
  const rel = sortedWorkers().filter(w => isActive(w) || day.some(j => j.workerId === w.id));
  const loadHtml = rel.length
    ? `<div class="lines">` + rel.map(w => {
        const l = day.filter(j => j.workerId === w.id);
        return `<div class="wl ${cls(w)}"><div class="av">${esc(initials(w.nome))}</div>
          <div><strong>${esc(w.nome)}</strong>${isActive(w) ? '' : '<span class="tag paused">In pausa</span>'} <span class="muted">· ${plural(l.length, 'intervento', 'interventi')}</span></div>
          <div>${loadBlock(w, day)}</div></div>`;
      }).join('') + `</div>`
    : '<p class="muted">Nessun lavoratore inserito.</p>';
  h += `<div class="dash">
    <section class="panel"><div class="split"><h2 class="panel-title" style="margin:0">Programma della giornata</h2>
      ${canWrite ? `<button class="btn small" data-act="go" data-view="carica">${ic('plus', 16)}Carica lavori</button>` : ''}</div>
      ${n ? `<div style="margin-bottom:14px"><div class="split" style="margin-bottom:6px"><span class="muted">Avanzamento</span><span class="muted">${f} di ${n} completati</span></div>${progress(f, c, n)}</div>` : ''}
      ${jobTable(day, ctx)}</section>
    <div class="stack">
      <section class="panel"><h2 class="panel-title">Avvisi</h2>${alertsHtml}</section>
      <section class="panel"><h2 class="panel-title">Carico dei lavoratori</h2>${loadHtml}</section>
    </div></div>`;
  return h;
}

/* ---------- Assegna ---------- */
const laneAdd = w => (canWrite && isActive(w)) ? `<button class="btn small" data-act="wz-open" data-w="${esc(w.id)}">${ic('plus', 16)}Aggiungi lavori</button>` : '';
function fjob(j){
  return `<div class="fjob st-${stOf(j)}" role="button" tabindex="0" data-act="open-job" data-id="${esc(j.id)}"${canWrite ? ' draggable="true"' : ''}>
    <b>${esc(j.tipo || 'Intervento')}${j.durata ? ' <span>· ' + esc(fmtDur(j.durata)) + '</span>' : ''}</b>
    <span>${esc(j.cliente)}</span><small>${esc(j.via)}</small>${j.priorita === 'urgentissimo' ? '<em>MOLTO URGENTE</em>' : j.priorita === 'urgente' ? '<em class="u1">Urgente</em>' : ''}</div>`;
}
function viewFasce(lanesW, day){
  let h = `<div class="fx"><div class="fx-in">
    <div class="fx-row head"><div class="fx-label"><span class="muted" style="font-size:12.5px">Lavoratore</span></div>
      <div class="fx-h">Mattina</div><div class="fx-h">Pomeriggio</div></div>`;
  lanesW.forEach(w => {
    const list = day.filter(j => j.workerId === w.id);
    const cell = f => {
      const l = list.filter(j => fasciaOf(j) === f).sort(byDaFare);
      const mins = l.reduce((s, j) => s + durOf(j), 0);
      return `<div class="fx-cell" data-drop="${esc(w.id)}" data-fascia="${f}" data-nome="${f === 'mattina' ? 'Mattina' : 'Pomeriggio'}">${mins ? `<div class="fx-sum">${esc(fmtDur(mins))}</div>` : ''}${l.map(fjob).join('') || '<span class="fx-empty">—</span>'}</div>`;
    };
    const nof = list.filter(j => !fasciaOf(j)).sort(byDaFare);
    const add = laneAdd(w);
    h += `<div class="fx-row ${cls(w)}"><div class="fx-label" data-drop="${esc(w.id)}">
        <div class="tl-id"><div class="av sm" aria-hidden="true">${esc(initials(w.nome))}</div>
          <div><b>${esc(w.nome)}${isActive(w) ? '' : '<span class="tag paused">In pausa</span>'}</b><small>${plural(list.length, 'intervento', 'interventi')}</small></div></div>
        ${loadBlock(w, day)}
        ${nof.length ? `<div class="untimed" title="Senza fascia oraria">${nof.map(j => `<button class="uchip" data-act="open-job" data-id="${esc(j.id)}">${esc(j.cliente)}</button>`).join('')}</div>` : ''}
        ${add ? `<div style="margin-top:8px">${add}</div>` : ''}</div>
      ${cell('mattina')}${cell('pomeriggio')}</div>`;
  });
  return h + '</div></div>';
}
function viewElenco(lanesW, day){
  return `<div class="lanes">` + lanesW.map(w => {
    const l = day.filter(j => j.workerId === w.id).sort(byDaFare);
    let body = '', last = null;
    l.forEach(j => {
      const f = gruppoLab(j), st = stOf(j);
      if (f !== last) { body += `<div class="fgroup">${esc(f)}</div>`; last = f; }
      body += `<div class="arow st-${st}" data-id="${esc(j.id)}"${canWrite ? ' draggable="true"' : ''}>
        <button class="amain" data-act="open-job" data-id="${esc(j.id)}"><strong>${esc(j.tipo || 'Intervento')}${j.durata ? ' · ' + esc(fmtDur(j.durata)) : ''}</strong> ${tagsOf(j)}<small>${esc(j.cliente)} · ${esc(j.via)}</small></button>
        ${canWrite ? `<button class="chip" data-act="stato" data-id="${esc(j.id)}" aria-label="Stato: ${STATI[st]}. Tocca per cambiare">${STATI[st]}</button>` : `<span class="chip">${STATI[st]}</span>`}</div>`;
    });
    return `<section class="lane ${cls(w)}" data-drop="${esc(w.id)}">
      <div class="lane-head"><div class="av" aria-hidden="true">${esc(initials(w.nome))}</div>
        <div class="lane-id"><h3>${esc(w.nome)}${isActive(w) ? '' : '<span class="tag paused">In pausa</span>'}</h3>
          <span class="sub">${plural(l.length, 'intervento', 'interventi')}</span></div>
        <div class="zone-actions">${w.telefono ? `<a class="btn small" href="tel:${esc(digits(w.telefono))}" aria-label="Chiama ${esc(w.nome)}">${ic('phone', 16)}</a>` : ''}
          ${w.telefono && l.length ? `<a class="btn small" data-act="wa-sent" data-w="${esc(w.id)}" data-sig="${esc(waSig(l))}" href="${esc(waHref(w, l))}" target="_blank" rel="noopener">${ic('chat', 16)}Invia giornata</a>` : ''}
          ${laneAdd(w)}</div></div>
      <div class="lane-load">${loadBlock(w, day)}</div>
      ${body || '<p class="zone-empty">Nessun intervento assegnato.</p>'}
    </section>`;
  }).join('') + '</div>';
}

/* sotto-menu: giornata lavorativa / crea nuova giornata lavorativa */
function assSubnav(){
  const b = (sub, icon, label) => `<button role="tab" data-act="ass-sub" data-sub="${sub}" aria-selected="${assSub === sub}">${ic(icon, 16)}${label}</button>`;
  return `<div class="subnav" role="tablist" aria-label="Sezioni di Assegna">${b('giornata', 'timeline', 'Giornata lavorativa')}${canWrite ? b('nuova', 'plus', 'Crea nuova giornata lavorativa') : ''}</div>`;
}
function viewGiornata(){
  const wById = workerMap();
  const day = dayJobs(date);
  const un = unassignedOf(day, wById);
  const act = sortedWorkers().filter(isActive);
  const lanesW = act.concat(sortedWorkers().filter(w => !isActive(w) && day.some(j => j.workerId === w.id)));
  const avg = act.length ? Math.round(act.reduce((s, w) => s + pctOf(w, day), 0) / act.length) : 0;
  let h = `<div class="statline"><span><b>${day.length}</b>${day.length === 1 ? 'intervento' : 'interventi'}</span><span><b>${day.length - un.length}</b>assegnati</span>
    <span class="${un.length ? 'warnx' : ''}"><b>${un.length}</b>da assegnare</span><span><b>${avg}%</b>carico medio</span></div>`;
  h += `<div class="toolbar"><div class="seg" role="group" aria-label="Modalità di visualizzazione">
      <button data-act="ass-mode" data-mode="fasce" aria-pressed="${assMode === 'fasce'}">${ic('grid', 16)}Fasce</button>
      <button data-act="ass-mode" data-mode="elenco" aria-pressed="${assMode === 'elenco'}">${ic('list', 16)}Elenco</button></div></div>`;
  if (un.length) {
    h += `<div class="notice"><div><strong>${plural(un.length, 'lavoro non ancora assegnato', 'lavori non ancora assegnati')}</strong> in questa giornata
      <div class="untimed">${un.map(j => `<button class="uchip" data-act="open-job" data-id="${esc(j.id)}">${esc(j.cliente)}</button>`).join('')}</div></div>
      ${canWrite ? `<div class="zone-actions"><button class="btn small primary" data-act="wz-open">${ic('plus', 16)}Crea giornata</button>
        ${act.length ? `<button class="btn small" data-act="auto">${ic('sparkles', 16)}Assegna in automatico</button>` : ''}</div>` : ''}</div>`;
  }
  if (!lanesW.length) {
    return h + `<div class="empty"><h3>Nessun lavoratore in servizio</h3><p>Inserisci i lavoratori per vedere il carico e assegnare i lavori.</p>
      ${canWrite ? `<button class="btn primary" data-act="go" data-view="lavoratori">${ic('plus', 16)}Aggiungi lavoratore</button>` : ''}</div>`;
  }
  return h + sendPanel(lanesW, day) + (assMode === 'fasce' ? viewFasce(lanesW, day) : viewElenco(lanesW, day));
}
/* ---------- invio della giornata ai lavoratori (WhatsApp, un tocco ciascuno) ---------- */
const WA_KEY = 'gestionale-wa-sent-v1';
function waSig(l){ return l.slice().sort(byFascia).map(j => [j.id, fasciaOf(j), j.tipo, j.via, j.durata, j.descrizione].join('~')).join('|'); }
function waSentGet(){ try { return JSON.parse(localStorage.getItem(WA_KEY) || '{}'); } catch(e){ return {}; } }
function waSentSet(k, v){ const m = waSentGet(); m[k] = v; try { localStorage.setItem(WA_KEY, JSON.stringify(m)); } catch(e){} }
function sendPanel(lanesW, day){
  if (!canWrite) return '';
  const rows = lanesW.map(w => ({w, l: day.filter(j => j.workerId === w.id).sort(byFascia)})).filter(r => r.l.length);
  if (!rows.length) return '';
  const m = waSentGet();
  let sentN = 0;
  const body = rows.map(({w, l}) => {
    const sig = waSig(l), prev = m[date + '|' + w.id];
    const st = !w.telefono ? 'nophone' : prev === sig ? 'sent' : prev ? 'changed' : 'todo';
    if (st === 'sent') sentN++;
    const tag = {sent: '<span class="tag type">Inviata</span>', changed: '<span class="tag late">Cambiata dopo l’invio</span>', todo: '<span class="tag paused">Da inviare</span>', nophone: '<span class="tag late">Manca il telefono</span>'}[st];
    const btn = st === 'nophone' ? `<button class="btn small" data-act="go" data-view="lavoratori">Aggiungi numero</button>`
      : `<a class="btn small${st === 'sent' ? '' : ' wa'}" data-act="wa-sent" data-w="${esc(w.id)}" data-sig="${esc(sig)}" href="${esc(waHref(w, l))}" target="_blank" rel="noopener">${ic('chat', 16)}${st === 'sent' ? 'Invia di nuovo' : st === 'changed' ? 'Reinvia' : 'Invia su WhatsApp'}</a>`;
    return `<div class="row"><div class="row-main"><strong>${esc(w.nome)}</strong> ${tag}<small>${plural(l.length, 'intervento', 'interventi')}</small></div>${btn}</div>`;
  }).join('');
  return `<div class="panel sendbox"><h2 class="panel-title">Invia la giornata ai lavoratori</h2>
    <p class="muted" style="margin:0 0 8px">Un tocco per lavoratore: si apre WhatsApp con il messaggio già pronto (fasce, tipo, durata, indirizzo e mappa). ${sentN} di ${rows.length} inviate.</p>
    <div class="rows">${body}</div></div>`;
}

/* crea nuova giornata lavorativa: lavoratore + giornata + lavori da selezionare */
function wzCands(){
  const wById = workerMap();
  return jobs.filter(j => !wById[j.workerId] && !isClosed(stOf(j)) && (wzOther || j.data === wzDate))
    .sort((a, b) => (a.data === wzDate ? 0 : 1) - (b.data === wzDate ? 0 : 1) || a.data.localeCompare(b.data) || byFascia(a, b));
}
function wzCalc(){
  const w = workers.find(x => x.id === wzWorker) || null;
  const sel = jobs.filter(j => wzSel.has(j.id));
  const existing = w ? jobs.filter(j => j.data === wzDate && j.workerId === w.id) : [];
  const cap = w ? capOf(w) : 480;
  const mins = existing.concat(sel).reduce((s, j) => s + durOf(j), 0);
  return {w, sel, existing, mins, cap, pct: Math.round(mins / cap * 100), moved: sel.filter(j => j.data !== wzDate).length};
}
function wzSummaryHtml(){
  const c = wzCalc();
  const n = c.sel.length;
  let notes = '';
  if (c.w && c.mins > c.cap) notes += `<p class="wz-warn">${ic('alert', 14)}Il carico supera le 8 ore della giornata.</p>`;
  if (c.moved) notes += `<p class="wz-warn">${ic('clock', 14)}${plural(c.moved, 'lavoro verrà spostato', 'lavori verranno spostati')} al ${esc(fmtShort(wzDate))}.</p>`;
  const ready = !!c.w && n > 0;
  return `<div class="wz-sum"><strong>${n ? plural(n, 'lavoro selezionato', 'lavori selezionati') : 'Nessun lavoro selezionato'}</strong>${c.w ? ` · carico ${esc(fmtDur(c.mins) || '0 h')} / ${esc(fmtDur(c.cap))} (${c.pct}%)` : ''}${notes}</div>
    <div class="zone-actions"><button class="btn" data-act="wz-cancel">Annulla</button>
    <button class="btn primary" data-act="wz-create"${ready ? '' : ' disabled'}>${ic('check', 18)}Crea giornata</button></div>`;
}
function pitemHtml(j){
  const on = wzSel.has(j.id);
  return `<label class="pitem${on ? ' sel' : ''}"><input type="checkbox" data-act="wz-sel" data-id="${esc(j.id)}"${on ? ' checked' : ''}>
    <div class="pmain"><div class="t"><strong>${esc(j.cliente)}</strong><span class="muted">${esc(fasciaLabel(j))}</span>${tagsOf(j)}</div>
      <small>${subline(j)}</small>
      ${j.data !== wzDate ? `<small class="moved">Previsto il ${esc(fmtShort(j.data))}: verrà spostato</small>` : ''}</div></label>`;
}
function viewNuova(){
  const act = sortedWorkers().filter(isActive);
  const wById = workerMap();
  if (wzWorker && !act.some(w => w.id === wzWorker)) wzWorker = '';
  const cands = wzCands();
  const ids = new Set(cands.map(j => j.id));
  wzSel = new Set([...wzSel].filter(id => ids.has(id)));
  const pool = jobs.filter(j => !wById[j.workerId] && !isClosed(stOf(j)));
  const others = pool.filter(j => j.data !== wzDate).length;
  const c = wzCalc();
  if (!act.length) {
    return `<section class="panel"><h2 class="page-title">Crea nuova giornata lavorativa</h2><div class="empty"><h3>Nessun lavoratore in servizio</h3>
      <p>Per creare una giornata serve almeno un lavoratore.</p><button class="btn primary" data-act="go" data-view="lavoratori">${ic('plus', 16)}Aggiungi lavoratore</button></div></section>`;
  }
  let ctxHtml;
  if (!c.w) ctxHtml = '<p class="muted" style="margin-bottom:14px">Scegli il lavoratore per vedere i lavori già assegnati nella giornata.</p>';
  else {
    ctxHtml = `<div class="wzctx ${cls(c.w)}"><div class="av" aria-hidden="true">${esc(initials(c.w.nome))}</div>
      <div style="flex:1;min-width:0"><strong>${esc(c.w.nome)}</strong><small>${c.existing.length ? plural(c.existing.length, 'lavoro già assegnato', 'lavori già assegnati') : 'Nessun lavoro ancora assegnato'} il ${esc(fmtShort(wzDate))}</small>
      ${c.existing.slice().sort(byFascia).map(j => `<div class="mini"><span>${esc(fasciaLabel(j))}</span><span>${esc(j.tipo || 'Intervento')} · ${esc(j.cliente)}</span></div>`).join('')}</div></div>`;
  }
  let list;
  if (!pool.length) {
    list = `<div class="empty"><h3>Non ci sono lavori da assegnare</h3><p>I lavori si caricano dal menu «Carica lavori»: appena inseriti compariranno qui.</p>
      <button class="btn primary" data-act="go" data-view="carica">${ic('plus', 16)}Vai a Carica lavori</button></div>`;
  } else if (!cands.length) {
    list = `<p class="muted" style="margin-bottom:14px">Nessun lavoro da assegnare per ${esc(fmtShort(wzDate))}.${others && !wzOther ? ' Attiva l’opzione qui sopra per vedere quelli di altre date.' : ''}</p>`;
  } else list = `<div class="pick">${cands.map(pitemHtml).join('')}</div>`;
  return `<section class="panel wz"><h2 class="page-title">Crea nuova giornata lavorativa</h2>
    <div class="fgrid">
      <label class="field"><span>Lavoratore</span><select id="wzWorker"><option value="">Scegli il lavoratore…</option>
        ${act.map(w => `<option value="${esc(w.id)}"${w.id === wzWorker ? ' selected' : ''}>${esc(w.nome)}</option>`).join('')}</select></label>
      <label class="field"><span>Giornata lavorativa</span><input type="date" id="wzDate" required value="${esc(wzDate)}"></label>
    </div>
    ${ctxHtml}
    ${pool.length ? `<div class="split"><h3 style="font-size:16px">Lavori da assegnare${cands.length ? ' (' + cands.length + ')' : ''}</h3>
      <div class="zone-actions"><button class="btn small ghost" data-act="wz-all">Seleziona tutti</button><button class="btn small ghost" data-act="wz-none">Deseleziona</button></div></div>
      ${others || wzOther ? `<label class="field check"><input type="checkbox" data-act="wz-other"${wzOther ? ' checked' : ''}><span>Mostra anche ${plural(others, 'lavoro', 'lavori')} da assegnare di altre date</span></label>` : ''}` : ''}
    ${list}
    ${pool.length ? `<div class="wz-bar" id="wzSummary">${wzSummaryHtml()}</div>` : ''}</section>`;
}
function openWizard(workerId){
  assSub = 'nuova'; view = 'assegna'; mounted = null; detailId = null;
  wzDate = date; wzWorker = workerId || ''; wzSel = new Set(); wzOther = false;
  render(); window.scrollTo(0, 0);
}
function wzCreate(){
  const c = wzCalc();
  if (!c.w || !c.sel.length) return;
  const prev = c.sel.map(j => ({id: j.id, workerId: j.workerId, data: j.data}));
  const w = c.w, n = c.sel.length, d = wzDate;
  c.sel.forEach(j => { j.workerId = w.id; j.data = d; persist('interventi', j); });
  date = d; datePicked = true; assSub = 'giornata'; wzSel = new Set(); wzWorker = ''; mounted = null;
  render(); window.scrollTo(0, 0);
  toast(`Giornata creata: ${plural(n, 'lavoro assegnato', 'lavori assegnati')} a ${w.nome} per ${fmtShort(d)}.`, 'Annulla', () => {
    prev.forEach(p => { const j = jobs.find(x => x.id === p.id); if (j) { j.workerId = p.workerId; j.data = p.data; persist('interventi', j); } });
    render();
  });
}
function viewAssegna(){
  if (!canWrite) assSub = 'giornata';
  const head = assSub === 'nuova'
    ? `<div class="pagehead"><div><h2>Assegnazione</h2><p class="sub">Pianifica il lavoro dei collaboratori</p></div></div>`
    : pageHead('Assegnazione');
  return head + assSubnav() + (assSub === 'nuova' ? viewNuova() : viewGiornata());
}

/* ---------- scheda di dettaglio ---------- */
function renderDetail(){
  const ov = $('#overlay'), sh = $('#sheet');
  const j = detailId ? jobs.find(x => x.id === detailId) : null;
  fotoSubDetail(j ? j.id : ''); matSubDetail(j ? j.id : (ripMatId && ((view === 'riparazioni' && rips.some(r => r.id === ripMatId)) || (view === 'centraline' && cens.some(r => r.id === ripMatId))) ? ripMatId : ''));
  if (j && j.firmaIl && firmaCache[j.id] === undefined) firmaGet(j.id).then(() => { if (detailId === j.id) renderDetail(); });
  if (!j) { detailId = null; ov.hidden = true; sh.innerHTML = ''; return; }
  const wById = workerMap();
  const w = workerDi(j, wById);
  const day = dayJobs(j.data);
  const href = mapsHref(j);
  const st = stOf(j);
  const fa = fasciaOf(j);
  const locked = !!j.preFatturaId;
  const pfn = locked ? ((prefatture.find(p => p.id === j.preFatturaId) || {}).numero || '') : '';
  const closing = canWrite && st === 'fatto' ? `
    <div class="closebox"><h4>Chiusura intervento</h4>
      ${manodOf(j) ? `<p style="margin:0 0 8px"><b>Manodopera per la pre-fattura:</b> ${esc(manodTxt(manodOf(j)))} = <b>${esc(fmtEur(manodOf(j).importo))}</b><br><small class="muted">Con le ore di lavoro si usa la manodopera al posto dell’importo del tipo di intervento. Il costo orario si cambia in Pre-fatturazione → Dati della tua azienda.</small></p>`
        : `<label class="field"><span>Importo per la pre-fattura (€, IVA esclusa)</span><input type="number" id="dImporto" data-id="${esc(j.id)}" step="0.01" min="0" inputmode="decimal" value="${esc(String(importoOf(j)))}"${locked ? ' disabled' : ''}></label>${hoursOf(j) && !costoOra() ? '<small class="muted" style="display:block;margin:-6px 0 8px">Ci sono le ore di lavoro: imposta il costo orario in Pre-fatturazione → Dati della tua azienda per calcolare la manodopera.</small>' : ''}`}
      <label class="field"><span>Nota sulla riga della pre-fattura (facoltativa)</span><input id="dNoteF" data-id="${esc(j.id)}" maxlength="160" value="${esc(j.noteFatt || '')}"${locked ? ' disabled' : ''}></label>
      <p class="muted" style="font-size:14px">${locked ? 'Già inserito nella pre-fattura ' + esc(pfn) + '.' : j.prefat ? 'In pre-fatturazione: lo trovi nella pagina Pre-fatturazione.' : 'Non ancora mandato in pre-fatturazione: usa l’icona verde in alto.'}</p></div>` : '';
  const wasHidden = ov.hidden;
  const fa0 = document.activeElement, fk = fa0 && sh.contains(fa0) && fa0.dataset ? ['matq', 'matser', 'matqta'].find(k => fa0.dataset[k] !== undefined) : '';
  const fkeep = fk ? {k: fk, v: fa0.dataset[fk], val: fa0.value, s: fa0.selectionStart} : null;
  const nkeep = fa0 && fa0.id === 'dNoteL' && sh.contains(fa0) ? {val: fa0.value, s: fa0.selectionStart} : null;
  const pfState = locked ? 'done' : j.prefat ? 'in' : st === 'fatto' ? 'ok' : 'no';
  const pfTitle = {done: 'Già in pre-fattura ' + pfn, in: 'In pre-fatturazione: tocca per toglierlo', ok: 'Manda in pre-fatturazione', no: 'Solo gli interventi «Fatto» vanno in pre-fatturazione'}[pfState];
  const heads = canWrite ? `<div class="sheet-tools">
        <button class="tool-btn green${pfState === 'in' || pfState === 'done' ? ' on' : ''}" data-act="job-prefat" data-id="${esc(j.id)}" title="${esc(pfTitle)}" aria-label="${esc(pfTitle)}"${pfState === 'no' || pfState === 'done' ? ' disabled' : ''}>${ic(pfState === 'in' || pfState === 'done' ? 'check' : 'filetext', 18)}<span>${pfState === 'done' ? 'Pre-fatturato' : pfState === 'in' ? 'In pre-fatture' : 'Pre-fatture'}</span></button>
        <button class="tool-btn red" data-act="job-pdf" data-id="${esc(j.id)}" title="Genera il rapporto di intervento (PDF)" aria-label="Genera il rapporto di intervento (PDF)">${ic('download', 18)}<span>Genera PDF</span></button>
        <label class="pdf-prezzi" title="Il rapporto per il cliente è senza prezzi. Spunta solo se ti serve con i prezzi."><input type="checkbox" data-act="pdf-prezzi"${pdfPrezzi ? ' checked' : ''}><span>Includi prezzi</span></label></div>` : '';
  sh.innerHTML = `<div class="sheet-head"><div><p class="eyebrow">${j.data ? esc(fmtShort(j.data)) : 'Da programmare'} · ${esc(fasciaLabel(j))}</p><h2>${esc(j.cliente)}</h2></div>
      <button class="icon-btn" id="sheetClose" data-act="close-detail" aria-label="Chiudi">${ic('x', 20)}</button></div>
    ${heads}
    <div class="tags">${tagsOf(j) || '<span class="tag">Normale</span>'}<span class="stat st-${st}">${STATI[st]}</span></div>
    <dl class="info">
      <div><dt>Intervento</dt><dd>${esc(tipoText(j) || 'Non indicato')}</dd></div>
      ${j.automazione || j.impiantoId ? `<div><dt>Impianto</dt><dd>${j.impiantoId && canWrite ? `<button class="linkbtn" data-act="ipa-apri" data-id="${esc(j.impiantoId)}">${esc([(j.imp || {}).c, j.automazione || (j.imp || {}).n].filter(Boolean).join(' · ') || 'Apri la scheda impianto')}</button>` : esc(j.automazione)}</dd></div>` : ''}
      ${j.automazione2 || j.impiantoId2 ? `<div><dt>Impianto 2</dt><dd>${j.impiantoId2 && canWrite ? `<button class="linkbtn" data-act="ipa-apri" data-id="${esc(j.impiantoId2)}">${esc([(j.imp2 || {}).c, j.automazione2 || (j.imp2 || {}).n].filter(Boolean).join(' · ') || 'Apri la scheda impianto')}</button>` : esc(j.automazione2)}</dd></div>` : ''}
      ${j.amministratore ? `<div><dt>Amministratore</dt><dd>${esc(j.amministratore)}</dd></div>` : ''}
      <div><dt>Indirizzo</dt><dd>${esc(j.via)}</dd></div>
      ${j.telefono ? `<div><dt>Telefono</dt><dd>${esc(j.telefono)}</dd></div>` : ''}
      ${j.descrizione ? `<div><dt>Lavoro</dt><dd>${esc(j.descrizione)}</dd></div>` : ''}
      ${isClosed(st) && j.esitoIl ? `<div><dt>Esito</dt><dd>${STATI[st]} · ${esc(whenTxt(j.esitoIl))}${j.esitoDa === 'lavoratore' ? ' (dal lavoratore)' : j.esitoDa === 'titolare' ? ' (dal titolare)' : ''}</dd></div>` : ''}
      ${st === 'non_fatto' && j.causale ? `<div><dt>Motivo (non fatto)</dt><dd>${esc(j.causale)}</dd></div>` : ''}${st === 'da_completare' && hoursOf(j) ? `<div><dt>Ore (primo giorno)</dt><dd>${esc(hoursTxt(hoursOf(j)))}</dd></div>` : ''}
      ${giornateOf(j).length ? `<div><dt>Giornate di lavoro precedenti</dt><dd>${giornateHtml(j)}</dd></div>` : ''}
      ${st === 'fatto' ? (canWrite ? `<div><dt>${giornateOf(j).length ? 'Ore dell’ultima giornata' : 'Ore di lavoro'}</dt><dd><div class="fgrid"><select id="dOre" data-hrs="1" data-id="${esc(j.id)}" aria-label="Ore di lavoro">${oreOpts((hoursOf(j) || {}).ore)}</select><select id="dPers" data-hrs="1" data-id="${esc(j.id)}" aria-label="Persone al lavoro">${persOpts((hoursOf(j) || {}).pers)}</select></div>${hoursOf(j) ? `<small class="muted">${esc(hoursTxt(hoursOf(j)))}</small>` : ''}</dd></div>` : (hoursOf(j) ? `<div><dt>Ore di lavoro</dt><dd>${esc(hoursTxt(hoursOf(j)))}</dd></div>` : '')) : ''}
      ${j.firmaIl ? `<div><dt>Firma del cliente</dt><dd>${esc([j.firmaNome, j.firmaRuolo].filter(Boolean).join(' – ') || 'Firmato')} · ${esc(whenTxt(j.firmaIl))}${firmaCache[j.id] && firmaCache[j.id].data ? `<br><img class="sigimg" alt="Firma del cliente" src="${firmaCache[j.id].data}">` : ''}</dd></div>` : ''}
      ${j.notePrec ? `<div><dt>Note dei giorni precedenti</dt><dd style="white-space:pre-wrap">${esc(j.notePrec)}</dd></div>` : ''}
      ${j.noteLavoratore && !canWrite ? `<div><dt>Nota del lavoratore</dt><dd>${esc(j.noteLavoratore)}</dd></div>` : ''}
      <div><dt>Lavoratore</dt><dd>${w ? esc(w.nome) : 'Da assegnare'}</dd></div>
    </dl>
    ${canWrite ? `<label class="field"><span>Nota del lavoratore${j.noteLavoratore ? '' : ' (non ancora inviata)'} · modificabile da ufficio e titolare</span><textarea id="dNoteL" data-id="${esc(j.id)}" maxlength="500">${esc(j.noteLavoratore || '')}</textarea></label>` : ''}
    ${usingDb ? fotoStrip(j, {add: false, del: canWrite}) : ''}
    ${usingDb ? docStrip(j, {add: canWrite, del: canWrite}) : ''}
    ${usingDb && canWrite ? matStripOffice(j) : ''}
    <div class="job-actions">
      ${telBtns(j.telefono, 'btn', 16)}
      ${href ? `<a class="btn" href="${esc(href)}" target="_blank" rel="noopener">${ic('pin', 16)}Apri mappa</a>` : ''}</div>
    ${canWrite ? `
    <div class="field"><span>Fascia oraria</span><div class="seg wide" role="group">
      ${FASCE.map(([v, l]) => `<button data-act="set-fascia" data-id="${esc(j.id)}" data-f="${v}" aria-pressed="${v === fa}">${l}</button>`).join('')}</div></div>
    <div class="field"><span>Stato</span><div class="seg wide" role="group">
      ${Object.keys(STATI).map(k => `<button data-act="set-stato" data-id="${esc(j.id)}" data-st="${k}" aria-pressed="${k === st}"${isClosed(st) && role !== 'titolare' && k !== st && !(daRiprogr(st) && k === 'da_fare') ? ' disabled' : ''}>${STATI[k]}</button>`).join('')}</div>
      ${isClosed(st) && role !== 'titolare' ? (daRiprogr(st) ? '<small class="muted">Per tornare: premi «Riprogramma» e scegli il nuovo giorno (torna «Da fare» con le note di oggi).</small>' : '<small class="muted">Intervento chiuso: solo il titolare può riaprirlo.</small>') : ''}</div>
    ${closing}
    ${impPropHtml(j)}
    <label class="field"><span>Assegnato a</span><select data-act="assegna-d" data-id="${esc(j.id)}">
      <option value="">Da assegnare</option>${w && w.eliminato ? `<option value="${esc(w.id)}" selected>${esc(w.nome)}</option>` : ''}
      ${sortedWorkers().filter(x => isActive(x) || x.id === j.workerId).map(x => `<option value="${esc(x.id)}"${x.id === j.workerId ? ' selected' : ''}>${esc(x.nome)} (${esc(fmtDur(loadOf(x, day)) || 'libero')})</option>`).join('')}</select></label>
    <div class="form-actions"><button class="btn" data-act="edit-job" data-id="${esc(j.id)}">${ic('edit', 16)}Modifica intervento</button>${daRiprogr(st) ? `<button class="btn primary" data-act="edit-job" data-riprogr="1" data-id="${esc(j.id)}">${ic('calendar', 16)}Riprogramma</button>` : `<button class="btn" data-act="dup-job" data-id="${esc(j.id)}">${ic('copy', 16)}Continua un altro giorno</button>`}</div>` : ''}`;
  ov.hidden = false;
  if (nkeep) { const n = $('#dNoteL'); if (n) { n.value = nkeep.val; n.focus({preventScroll: true}); try { n.setSelectionRange(nkeep.s, nkeep.s); } catch(e){} } }
  else if (fkeep) { const n = sh.querySelector('[data-' + fkeep.k + '="' + fkeep.v + '"]'); if (n) { n.value = fkeep.val; n.focus({preventScroll: true}); try { n.setSelectionRange(fkeep.s, fkeep.s); } catch(e){} } }
  else if (wasHidden) { const c = $('#sheetClose'); if (c) c.focus({preventScroll:true}); }
}

/* ---------- Carica lavori ---------- */
function opts(list, cur){ return list.map(([v, l]) => `<option value="${esc(v)}"${String(v) === String(cur) ? ' selected' : ''}>${esc(l)}</option>`).join(''); }
function durOpts(cur){
  const l = DUR_CHOICES.slice(); cur = Number(cur) || 0;
  if (cur && !l.includes(cur)) { l.push(cur); l.sort((a, b) => a - b); }
  return l.map(m => `<option value="${m}"${cur === m ? ' selected' : ''}>${esc(fmtDur(m))}</option>`).join('');
}
function tipoOptions(sel){
  const list = getTipi();
  let h = '<option value="">Scegli il tipo di intervento…</option>' +
    list.map(t => `<option value="${esc(t.nome)}"${t.nome === sel ? ' selected' : ''}>${esc(t.nome)} · ${esc(fmtDur(t.durata))}</option>`).join('');
  if (sel && !list.some(t => t.nome === sel)) h += `<option value="${esc(sel)}" selected>${esc(sel)} (non più in elenco)</option>`;
  return h;
}
function tipoDurText(name, fallback){
  const t = getTipi().find(x => x.nome === name);
  const d = t ? t.durata : fallback;
  if (!d) return 'La durata si imposta in automatico dal tipo di intervento.';
  return 'Durata prevista: ' + fmtDur(d) + (t ? ' (dal tipo di intervento)' : '') + (t && canWrite ? ' · Importo: ' + fmtEur(prezzoOf(t.nome)) : '');
}
function tipiPanelInner(){
  const list = getTipi();
  return `<summary>${ic('list', 20)}Tipi di intervento, durate e prezzi</summary>
    <div class="inner"><p class="muted" style="margin-bottom:12px">Ogni tipo ha la sua durata e il suo prezzo fisso (IVA esclusa). La durata si imposta in automatico quando lo scegli nel lavoro, il prezzo diventa l’importo quando chiudi l’intervento. Le modifiche valgono per i nuovi lavori.</p>
    <div class="tipi">${list.map(t => `<div class="tipo-row">
      <input aria-label="Nome del tipo" data-tf="nome" data-id="${esc(t.id)}" value="${esc(t.nome)}">
      <select aria-label="Durata" data-tf="durata" data-id="${esc(t.id)}">${durOpts(t.durata)}</select>
      <input aria-label="Prezzo in euro" type="number" min="0" step="1" inputmode="decimal" data-tf="prezzo" data-id="${esc(t.id)}" value="${esc(String(prezzoOf(t.nome)))}">
      <button class="btn small danger" data-act="tipo-del" data-id="${esc(t.id)}" aria-label="Elimina ${esc(t.nome)}">${ic('trash', 16)}</button></div>`).join('')}</div>
    <div class="tipo-row add"><input id="newTipoNome" aria-label="Nome del nuovo tipo" placeholder="Nuovo tipo, es. Manutenzione">
      <select id="newTipoDur" aria-label="Durata del nuovo tipo">${durOpts(60)}</select>
      <input id="newTipoPrezzo" aria-label="Prezzo del nuovo tipo in euro" type="number" min="0" step="1" inputmode="decimal" placeholder="€">
      <button class="btn small primary" data-act="tipo-add">${ic('plus', 16)}Aggiungi</button></div></div>`;
}
function tipoAdd(){
  const n = $('#newTipoNome'), d = $('#newTipoDur'), p = $('#newTipoPrezzo');
  const nome = n ? n.value.trim().slice(0, 80) : '';
  if (!nome) { toast('Scrivi il nome del nuovo tipo.'); return; }
  if (tipoNameTaken(nome, '')) { toast('Esiste già un tipo con questo nome.'); return; }
  ensureTipiSeeded();
  const t = {id: uid(), nome, durata: Number(d && d.value) || 60, prezzo: Math.max(0, round2(p && p.value))};
  tipi.push(t); persist('tipi', t);
  refreshTipiUi(true);
  toast('Tipo aggiunto.');
}
function tipoEdit(id, field, value){
  const cur = getTipi().find(x => x.id === id);
  if (!cur) return;
  if (field === 'nome') {
    const nome = String(value || '').trim().slice(0, 80);
    if (!nome) { toast('Il nome non può essere vuoto.'); refreshTipiUi(true); return; }
    if (tipoNameTaken(nome, id)) { toast('Esiste già un tipo con questo nome.'); refreshTipiUi(true); return; }
    ensureTipiSeeded();
    const t = tipi.find(x => x.id === id); t.nome = nome; persist('tipi', t);
  } else if (field === 'prezzo') {
    ensureTipiSeeded();
    const t = tipi.find(x => x.id === id); t.prezzo = Math.max(0, round2(value)); persist('tipi', t);
  } else {
    ensureTipiSeeded();
    const t = tipi.find(x => x.id === id); t.durata = Number(value) || t.durata; persist('tipi', t);
  }
  refreshTipiUi(true);
}
function updateTipoDur(){
  const s = $('#fTipo'), n = $('#tipoDur'), f = $('#jobForm');
  if (s && n) n.textContent = tipoDurText(s.value, f ? Number(f.dataset.olddur) || 0 : 0);
}
/* ---- tipo di automazione, foglio "intervento da fare" da stampare, assegnazione rapida dal Finder ---- */
const AUTOMAZIONI = ['Cancello', 'Cancello scorrevole', 'Scorrevoli contrapposti', 'Cancello ad ante battente', 'Cancello ad ante interrato', 'Sbarra', 'Sbarre contrapposte', 'Porta automatica', 'Porta rapida', 'Portone Sezionale', 'Serranda', 'Serranda avvolgibile', 'Serranda Basculante', 'Tapparella', 'Allarme', 'TV.cc.', 'Portone o serranda'].map(a => a.toUpperCase());
const autoNorm = v => { const u = String(v || '').trim().toUpperCase(); return AUTOMAZIONI.includes(u) ? u : ''; };
const IMPIANTI_CARICA = AUTOMAZIONI.filter(a => a !== 'PORTONE O SERRANDA');
function printJobOrder(j){
  const w = workerDi(j, workerMap());
  const row = (k, v, big) => v ? `<tr><th>${k}</th><td${big ? ' class="big"' : ''}>${esc(v)}</td></tr>` : '';
  const h = `<!doctype html><html lang="it"><head><meta charset="utf-8"><title>Intervento da fare</title><style>@page{size:A4;margin:0}*{box-sizing:border-box}body{margin:0;padding:15mm;font-family:Arial,Helvetica,sans-serif;color:#000;font-size:12pt}.hd{display:flex;justify-content:space-between;align-items:baseline;border-bottom:2pt solid #000;padding-bottom:3mm;margin-bottom:5mm;font-size:14pt}.dt{font-size:20pt;font-weight:700;margin:0 0 1mm}.fa{font-size:14pt;margin:0 0 6mm}.ur{display:inline-block;border:2pt solid #000;padding:0 3mm;margin-left:4mm;font-size:14pt}table{width:100%;border-collapse:collapse;margin-bottom:6mm}tr{border-bottom:.5pt solid #999}th{width:42mm;text-align:left;vertical-align:top;padding:2mm 3mm 2mm 0;font-size:10pt;text-transform:uppercase;letter-spacing:.04em;color:#333}td{padding:2mm 0;white-space:pre-wrap;word-break:break-word}.big{font-size:14pt;font-weight:700}.l{font-size:10pt;text-transform:uppercase;letter-spacing:.05em;margin:0 0 2mm}.box{height:42mm;border:.8pt solid #000;margin-bottom:8mm}.f{display:flex;gap:10mm}.f span{flex:1;border-bottom:.8pt solid #000;padding-bottom:1mm;min-height:9mm}</style></head><body>
    <div class="hd"><b>EFFEBI S.R.L.</b><span>Intervento da fare</span></div>
    <p class="dt">${esc(j.data ? fmtLong(j.data) : fmtCreated(j.creato || new Date().toISOString()))}${j.priorita === 'urgentissimo' ? '<span class="ur">MOLTO URGENTE</span>' : j.priorita === 'urgente' ? '<span class="ur">URGENTE</span>' : ''}</p><p class="fa">${esc(j.data ? fasciaLabel(j) : 'Creato alle ' + (j.creato ? hhmm(j.creato) : hhmm(new Date().toISOString())))}</p>
    <table>${row('Cliente', j.cliente, true)}${row('Amministratore', j.amministratore)}${row('Indirizzo', j.via)}${row('Telefono', j.telefono)}${row('Intervento', tipoText(j))}${row('Impianto', j.automazione)}${row('Impianto 2', j.automazione2)}${row('Lavoratore', w ? w.nome : 'Da assegnare')}${row('Lavoro da fare', j.descrizione)}</table>
    <p class="l">Note e materiale usato</p><div class="box"></div>
    <div class="f"><span>Ore di lavoro:</span><span>Persone:</span><span>Firma del cliente:</span></div></body></html>`;
  printHtml(h);
}
let qaId = null;
function qaRender(){
  let o = $('#qaOverlay');
  const j = qaId ? jobs.find(x => x.id === qaId) : null;
  if (!j) { qaId = null; if (o) { o.hidden = true; o.innerHTML = ''; } return; }
  if (!o) { o = document.createElement('div'); o.id = 'qaOverlay'; o.className = 'overlay'; document.body.appendChild(o); }
  const fa = fasciaOf(j);
  o.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="Assegna intervento"><div class="sheet-head"><div><p class="eyebrow">Assegna intervento</p><h2>${esc(j.cliente)}</h2></div><button class="icon-btn" data-act="qa-close" aria-label="Chiudi">${ic('x', 20)}</button></div>
    <p class="muted" style="margin:0 0 10px">${esc(j.via || '')}${j.tipo ? ' · ' + esc(j.tipo) : ''}</p>
    <form id="qaForm" data-id="${esc(j.id)}"><div class="fgrid">
      <label class="field"><span>Lavoratore</span><select name="w">${opts([['', '— da assegnare —']].concat(sortedWorkers().map(w => [w.id, w.nome])), j.workerId || '')}</select></label>
      <label class="field"><span>Data</span><input type="date" name="data" value="${esc(j.data)}" required></label>
      <fieldset class="field fascia"><legend class="lbl">Fascia oraria</legend><div class="seg wide">${FASCE.map(([val, lab]) => `<label><input type="radio" name="fascia" value="${val}"${fa === val ? ' checked' : ''}><span>${lab}</span></label>`).join('')}</div></fieldset></div>
      <div class="form-actions"><button class="btn primary" type="submit">${ic('check', 18)}Assegna</button><button class="btn" type="button" data-act="qa-close">Annulla</button></div></form></div>`;
  o.hidden = false;
}
function qaSave(f){
  const j = jobs.find(x => x.id === f.dataset.id); if (!j) { qaId = null; qaRender(); return; }
  const fd = new FormData(f), w = String(fd.get('w') || ''), d = String(fd.get('data') || ''), fa = String(fd.get('fascia') || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) { toast('Scegli la data.'); return; }
  j.data = d; j.workerId = w;
  if (fa !== fasciaOf(j)) { j.fascia = fa === 'mattina' || fa === 'pomeriggio' ? fa : ''; j.ora = ''; }
  persist('interventi', j); qaId = null; qaRender(); render();
  toast(w ? 'Assegnato a ' + ((workerMap()[w] || {}).nome || '') + ' per ' + fmtLong(d) + '.' : 'Assegnazione tolta.');
}
function jobFormHtml(v, editing){
  v = v || {};
  const fa = fasciaOf(v);
  return `<form id="jobForm" data-id="${editing ? esc(v.id) : ''}" data-olddur="${esc(v.durata || '')}" autocomplete="off">
    <h2 class="page-title">${editing ? 'Modifica intervento' : 'Carica un lavoro da fare'}</h2>
    ${editing ? '<p class="edit-banner">Stai modificando un intervento già caricato.</p>' : `
    <details class="smart"><summary>${ic('sparkles', 20)}Compila da un messaggio del cliente</summary>
      <div class="inner"><label class="field"><span>Incolla qui il testo (WhatsApp, SMS, email)</span>
        <textarea id="smartText" placeholder="Es. Mario Rossi, via Garibaldi 12 Milano, 333 1234567, domani mattina, sopralluogo, urgente"></textarea>
        <small>Riconosco nome, via, telefono, data, fascia oraria, tipo di intervento, urgenza e link di Google Maps. Controlla sempre i campi prima di salvare.</small></label>
      <button class="btn small" type="button" data-act="smart-fill">${ic('sparkles', 16)}Compila i campi</button></div></details>`}
    <div class="fgrid cols3">
      <label class="field"><span>Data intervento (facoltativa)</span><input type="date" name="data" id="fData" value="${esc(v.data || '')}"></label>
      <fieldset class="field fascia"><legend class="lbl">Fascia oraria</legend><div class="seg wide">
        ${FASCE.map(([val, lab]) => `<label><input type="radio" name="fascia" value="${val}"${fa === val ? ' checked' : ''}><span>${lab}</span></label>`).join('')}</div></fieldset>
      <label class="field"><span>Urgenza</span><select name="priorita">${opts(Object.entries(PRIO), v.priorita || 'normale')}</select></label>
      <div class="field"><label class="lbl" for="fCliente">Cliente</label>
        <input id="fCliente" name="cliente" list="clientiList" required autocomplete="off" placeholder="Nome o ragione sociale" value="${esc(v.cliente || '')}">
        <datalist id="clientiList">${clientiOptions()}</datalist><small id="cliHint"></small><div id="cliNuovo" class="cli-nuovo" hidden></div></div>
      <label class="field" id="impWrap" hidden><span>Impianto del cliente</span><select name="impiantoId" id="fImp" data-cur="${esc(v.impiantoId || '')}"><option value="">Nessuno</option></select></label>
      <label class="field"><span>Telefono cliente (più numeri: separali con " / ")</span><input type="tel" inputmode="tel" name="telefono" placeholder="Es. 333 1234567 / 0736 41670" value="${esc(v.telefono || '')}"></label>
      <div class="field"><label class="lbl" for="fTipo">Tipo di intervento</label>
        <select id="fTipo" name="tipo" required>${tipoOptions(v.tipo || '')}</select>
        <small id="tipoDur">${esc(tipoDurText(v.tipo || '', Number(v.durata) || 0))}</small></div>
      <label class="field"><span>Tipo di impianto</span><select name="automazione">${opts([['', '— scegli —']].concat(IMPIANTI_CARICA.concat(v.automazione && !IMPIANTI_CARICA.includes(v.automazione) && AUTOMAZIONI.includes(v.automazione) ? [v.automazione] : []).map(a => [a, a])), v.automazione || '')}</select></label>
      <label class="field"><span>Tipo di impianto 2</span><select name="automazione2">${opts([['', 'Nessuno']].concat(IMPIANTI_CARICA.concat(v.automazione2 && !IMPIANTI_CARICA.includes(v.automazione2) && AUTOMAZIONI.includes(v.automazione2) ? [v.automazione2] : []).map(a => [a, a])), v.automazione2 || '')}</select></label>
      <label class="field" id="impWrap2" hidden><span>Impianto 2 del cliente</span><select name="impiantoId2" id="fImp2" data-cur="${esc(v.impiantoId2 || '')}"><option value="">Nessuno</option></select></label>
      <label class="field span2" id="ammWrap" style="display:none"><span>Nome amministratore</span><input name="amministratore" maxlength="120" autocomplete="off" placeholder="Nome dell’amministratore di condominio" value="${esc(v.amministratore || '')}"></label>
      <div class="field span2"><label class="lbl" for="fVia">Via e città</label>
        <div class="ac"><input id="fVia" name="via" required role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="acList" autocomplete="off" autocapitalize="words" placeholder="Inizia a scrivere: Via Roma 12, Milano" value="${esc(v.via || '')}">
          <div class="ac-list" id="acList" role="listbox" aria-label="Suggerimenti indirizzo" hidden></div></div><small id="gNote"></small></div>
      <div class="field span2"><label class="lbl" for="fMaps">Link Google Maps o coordinate GPS</label>
        <input id="fMaps" name="maps" placeholder="Si compila da solo mentre scrivi la via" value="${esc(v.maps || '')}">
        <small id="mapsHint"></small></div>
      <label class="field span2"><span>Lavoro da fare</span><textarea name="descrizione">${esc(v.descrizione || '')}</textarea></label>
      ${v.notePrec ? `<label class="field span2"><span>Note dei giorni precedenti (lavoro non finito)</span><textarea name="notePrec" rows="3" maxlength="3000">${esc(v.notePrec)}</textarea></label>` : ''}
    </div>
    <div class="form-actions">
      ${editing
        ? `<button class="btn primary" type="submit" data-mode="save">${ic('check', 18)}Salva modifiche</button>
           <button class="btn" type="submit" data-mode="print">${ic('filetext', 16)}Salva e stampa</button>
           <button class="btn" type="button" data-act="cancel-edit-job">Annulla modifica</button>
           <button class="btn danger" type="button" data-act="del-job" data-id="${esc(v.id)}">${ic('trash', 16)}Elimina</button>`
        : `<button class="btn primary" type="submit" data-mode="another">${ic('plus', 18)}Salva e aggiungi un altro</button>
           <button class="btn" type="submit" data-mode="print">${ic('filetext', 16)}Salva e stampa</button>
           <button class="btn" type="submit" data-mode="assign">Salva e vai ad Assegna</button>`}
    </div></form>`;
}
function refreshTipiUi(force){
  const p = $('#tipiPanel');
  if (p && (force || !(document.activeElement && p.contains && p.contains(document.activeElement)))) p.innerHTML = tipiPanelInner();
  const sel = $('#fTipo');
  if (sel) { const cur = sel.value; sel.innerHTML = tipoOptions(cur); sel.value = cur; updateTipoDur(); }
}
function tipoNameTaken(name, exceptId){
  const k = norm(name.trim());
  return getTipi().some(t => t.id !== exceptId && norm(t.nome) === k);
}
function tipoDel(id){
  ensureTipiSeeded();
  tipi = tipi.filter(x => x.id !== id);
  unpersist('tipi', id);
  refreshTipiUi(true);
  toast('Tipo eliminato.');
}
function mountCarica(){
  const j = editingJobId ? jobs.find(x => x.id === editingJobId) : draftJob;
  if (editingJobId && !j) editingJobId = null;
  $('#app').innerHTML = `<section class="panel" id="formPanel">${jobFormHtml(j, !!editingJobId)}</section>
    <section class="panel" id="listPanel"></section>
    <details class="panel smart-panel" id="tipiPanel">${tipiPanelInner()}</details>`;
  acClose();
  mapsAuto = !j || !j.maps || j.maps === genMapsLink(j.via);
  pickedVia = ''; acRemote = []; acRemoteFor = '';
  updateMapsHint();
  updateClienteLink(false);
  if (addrHook) addrHook.status();
}
function refreshCarica(){
  const wById = workerMap();
  const day = dayJobs(date);
  const ctx = {wById, day};
  const un = unassignedOf(day, wById).length;
  $('#listPanel').innerHTML = `${pageHead('Lavori caricati', true)}
    ${day.length
      ? `<p class="muted" style="margin-bottom:12px">${plural(day.length, 'intervento', 'interventi')}, ${un} da assegnare.</p><div class="rows">${day.map(j => jobRow(j, ctx, false)).join('')}</div>`
      : '<p class="muted">Nessun intervento caricato per questa data.</p>'}`;
  refreshTipiUi(false);
  const dl = $('#clientiList'); if (dl) dl.innerHTML = clientiOptions();
  impJobSel();   // tendine degli impianti (si riempiono anche quando l'anagrafica finisce di caricare)
}
function smartFill(){
  const ta = $('#smartText'), f = $('#jobForm');
  if (!ta || !f) return;
  if (!ta.value.trim()) { toast('Incolla prima il testo del messaggio.'); return; }
  const r = parseText(ta.value);
  const found = [];
  const set = (name, val, label) => {
    const el = f.elements[name];
    if (el && val != null && val !== '') { el.value = val; if (label) found.push(label); }
  };
  set('cliente', r.cliente, 'nome'); set('via', r.via, 'via'); set('telefono', r.telefono, 'telefono');
  set('maps', r.maps, 'mappa'); set('data', r.data, 'data'); set('priorita', r.priorita, 'urgenza'); set('descrizione', r.descrizione, '');
  if (r.fascia && f.elements.fascia) { f.elements.fascia.value = r.fascia; found.push('fascia oraria'); }
  if (r.tipo) { set('tipo', r.tipo, 'tipo'); updateTipoDur(); }
  updateClienteLink(true);
  if (r.maps) mapsAuto = false; else scheduleMaps(true);
  updateMapsHint(); acClose();
  toast(found.length ? 'Compilati: ' + found.join(', ') + '. Controlla e correggi.' : 'Non ho riconosciuto dati: compila a mano.');
}
function notePrecDi(j){   // note dei giorni precedenti + quelle del giorno di j
  const wn = (workerDi(j, workerMap()) || {}).nome || '', hh = hoursOf(j);
  const parts = [stOf(j) === 'da_completare' ? 'Da completare' : '', j.noteLavoratore, stOf(j) === 'non_fatto' && j.causale ? 'Non fatto: ' + j.causale : '', hh ? 'Ore: ' + hoursTxt(hh) : ''].filter(Boolean);
  const riga = parts.length ? (j.data ? fmtShort(j.data) : 'Giorno precedente') + (wn ? ' – ' + wn : '') + ': ' + parts.join(' · ') : '';
  return [j.notePrec, riga].filter(Boolean).join('\n').slice(-3000);
}
function saveJob(f, mode){
  const fd = new FormData(f);
  if (mode === 'assign' && !String(fd.get('data') || '').trim()) { toast('Per assegnare l’intervento, scegli prima una data.'); return; }
  const old = jobs.find(x => x.id === f.dataset.id);
  const tipoName = String(fd.get('tipo') || '').trim();
  const tp = getTipi().find(t => t.nome === tipoName);
  const durata = tp ? tp.durata : (old && old.tipo === tipoName ? (old.durata || '') : '');
  const fa = fd.get('fascia');
  const cliente = String(fd.get('cliente')).trim();
  const via = String(fd.get('via')).trim();
  let cl = clienteByName(cliente), cliNuovo = false;
  if (!cl && cliente && fd.get('cliAdd') === 'on') {   // v69: cliente nuovo aggiunto anche in Anagrafica
    cl = cliCreaDaLavoro({nome: cliente, tipo: String(fd.get('cliTipo') || ''), telefono: String(fd.get('telefono') || '').trim(), via});
    cliNuovo = !!cl;
  }
  const j = Object.assign({}, old || {}, {
    id: f.dataset.id || uid(),
    creato: old ? (old.creato || '') : new Date().toISOString(),
    data: String(fd.get('data') || ''), fascia: fa === 'mattina' || fa === 'pomeriggio' ? fa : '', ora: '',
    cliente: cl ? nomeCliente(cl) : cliente, clienteId: cl ? cl.id : '', via,
    telefono: String(fd.get('telefono')).trim(), maps: String(fd.get('maps')).trim() || genMapsLink(via),
    descrizione: String(fd.get('descrizione')).trim(), tipo: tipoName, durata,
    priorita: PRIO[fd.get('priorita')] ? fd.get('priorita') : 'normale',
    automazione: autoNorm(fd.get('automazione')), automazione2: autoNorm(fd.get('automazione2')),
    amministratore: ($('#ammWrap') && $('#ammWrap').style.display !== 'none') ? String(fd.get('amministratore') || '').trim().slice(0, 120) : '',
    workerId: old ? (old.workerId || '') : '', stato: old ? old.stato : 'da_fare',
    impiantoId: impFormId(fd.get('impiantoId'), cl, old && old.impiantoId), impiantoId2: impFormId(fd.get('impiantoId2'), cl, old && old.impiantoId2),
    notePrec: fd.has('notePrec') ? String(fd.get('notePrec') || '').trim().slice(0, 3000) : (old ? (old.notePrec || '') : '')
  });
  const riprogr = !!old && riprogrId === old.id && daRiprogr(stOf(old));   // v73: pulsante «Riprogramma», anche lasciando lo stesso giorno
  if (old && (riprogr || (old.data && j.data !== old.data && stOf(old) !== 'fatto' && (old.noteLavoratore || old.causale || daRiprogr(stOf(old)))))) {
    // intervento spostato a un altro giorno: le note del lavoratore passano nelle note dei giorni precedenti
    const np = notePrecDi(old); if (np && !String(j.notePrec || '').includes(np.split('\n').pop())) j.notePrec = np;
    if (daRiprogr(stOf(old)) && canWrite) j.workerId = '';   // riprogrammato (da completare / non fatto): torna «Da assegnare» nel nuovo giorno
    if (role === 'titolare' || canWrite || !daRiprogr(stOf(old))) { giornataArchivia(old, j); riprogrAzzera(j); }
  }
  if (!j.notePrec) delete j.notePrec;
  if (old && (old.clienteId || '') !== (j.clienteId || '')) delete j.codRH;   // cliente cambiato: mai il codice di quello di prima
  rhAgg(j);
  impRiassAgg(j); if (!j.impiantoId) delete j.impiantoId; if (!j.impiantoId2) delete j.impiantoId2;   // riassunto dell'impianto per il lavoratore
  const i = jobs.findIndex(x => x.id === j.id);
  if (i >= 0) jobs[i] = j; else jobs.push(j);
  persist('interventi', j);
  if (mode === 'print') printJobOrder(j);
  if (j.data) { date = j.data; datePicked = true; } editingJobId = null; riprogrId = null; draftJob = null; mounted = null;
  if (mode === 'assign' && j.data) { assSub = 'nuova'; view = 'assegna'; wzDate = j.data; wzWorker = ''; wzSel = new Set(); wzOther = false; }
  render();
  toast(cliNuovo ? 'Intervento salvato e cliente aggiunto in Anagrafica.' : i >= 0 ? 'Modifiche salvate.' : 'Intervento salvato.');
  if (view === 'carica') { const c = $('#jobForm input[name="cliente"]'); if (c) c.focus({preventScroll:true}); }
}

/* ---------- Lavoratori ---------- */
function workerFormHtml(v, editing){
  v = v || {};
  const used = new Set(workers.map(colorOf));
  let free = 0; while (free < 8 && used.has(free)) free++;
  const cur = Number.isInteger(v.colore) ? v.colore : (editing ? colorOf(v) : (free < 8 ? free : workers.length % 8));
  return `<form id="workerForm" data-id="${editing ? esc(v.id) : ''}" autocomplete="off">
    <h2 class="page-title">${editing ? 'Modifica lavoratore' : 'Aggiungi un lavoratore'}</h2>
    ${editing ? '<p class="edit-banner">Stai modificando un lavoratore già inserito.</p>' : ''}
    <div class="fgrid">
      <label class="field"><span>Nome e cognome</span><input name="nome" required value="${esc(v.nome || '')}"></label>
      <label class="field"><span>Telefono</span><input type="tel" inputmode="tel" name="telefono" required value="${esc(v.telefono || '')}"></label>
      <fieldset class="swatches"><legend>Colore nel planner</legend><div>
        ${[0, 1, 2, 3, 4, 5, 6, 7].map(i => `<label class="sw c${i}"><input type="radio" name="colore" value="${i}"${i === cur ? ' checked' : ''} aria-label="Colore ${i + 1}"><span></span></label>`).join('')}</div></fieldset>
      <label class="field check span2"><input type="checkbox" name="attivo"${v.attivo === false ? '' : ' checked'}><span>In servizio (compare tra i lavoratori assegnabili)</span></label>
    </div>
    <div class="form-actions">
      <button class="btn primary" type="submit">${ic(editing ? 'check' : 'plus', 18)}${editing ? 'Salva modifiche' : 'Aggiungi lavoratore'}</button>
      ${editing ? `<button class="btn" type="button" data-act="cancel-edit-worker">Annulla modifica</button>
        <button class="btn danger" type="button" data-act="del-worker" data-id="${esc(v.id)}">${ic('trash', 16)}Elimina</button>` : ''}
    </div></form>`;
}
function mountLavoratori(){
  const w = editingWorkerId ? workers.find(x => x.id === editingWorkerId) : null;
  if (editingWorkerId && !w) editingWorkerId = null;
  $('#app').innerHTML = (canWrite ? `<section class="panel" id="formPanel">${workerFormHtml(w, !!editingWorkerId)}</section>` : '') + `<section id="listPanel"></section>`;
}
function refreshLavoratori(){
  const el = $('#listPanel');
  if (!workers.length) {
    el.innerHTML = `<div class="empty"><h3>Nessun lavoratore inserito</h3><p>${canWrite ? 'Compila il modulo qui sopra per aggiungere il primo lavoratore.' : 'Non ci sono ancora lavoratori.'}</p></div>`;
    return;
  }
  const day = dayJobs(date);
  el.innerHTML = `<div class="split"><h2 class="page-title" style="margin:0">Elenco lavoratori</h2><span class="muted">Carico di ${esc(fmtShort(date))}</span></div>
    <div class="workers">` + sortedWorkers().map(w => {
    const l = day.filter(j => j.workerId === w.id);
    return `<article class="worker ${cls(w)}${isActive(w) ? '' : ' paused'}">
      <div class="head"><div class="av" aria-hidden="true">${esc(initials(w.nome))}</div>
        <div><h3>${esc(w.nome)}${isActive(w) ? '' : '<span class="tag paused">In pausa</span>'}</h3>
        <p class="meta">${esc(w.telefono || 'telefono non inserito')}</p></div></div>
      <div>${loadBlock(w, day)}</div>
      <p class="meta">${plural(l.length, 'intervento', 'interventi')} il ${esc(fmtShort(date))}</p>
      <div class="acts">
        ${w.telefono ? `<a class="btn small" href="tel:${esc(digits(w.telefono))}">${ic('phone', 16)}Chiama</a>` : ''}
        ${canWrite ? `<button class="btn small ghost" data-act="edit-worker" data-id="${esc(w.id)}">${ic('edit', 16)}Modifica</button>
          <button class="btn small ghost" data-act="toggle-worker" data-id="${esc(w.id)}">${isActive(w) ? 'Metti in pausa' : 'Rimetti in servizio'}</button>` : ''}
      </div></article>`;
  }).join('') + '</div>';
}
function saveWorker(f){
  const fd = new FormData(f);
  const col = parseInt(fd.get('colore'), 10);
  const w = {id: f.dataset.id || uid(), nome: String(fd.get('nome')).trim(), telefono: String(fd.get('telefono')).trim(),
    attivo: fd.get('attivo') === 'on', colore: Number.isInteger(col) ? col : 0};
  const i = workers.findIndex(x => x.id === w.id);
  w.manuali = i >= 0 && workers[i].manuali ? workers[i].manuali : manList(); w.ripara = i >= 0 ? !!workers[i].ripara : false; w.riparaC = i >= 0 ? !!workers[i].riparaC : false;
  if (i >= 0) workers[i] = w; else workers.push(w);
  persist('lavoratori', w);
  editingWorkerId = null; mounted = null; render();
  toast(i >= 0 ? 'Modifiche salvate.' : 'Lavoratore aggiunto.');
}
function removeJob(id){ jobs = jobs.filter(j => j.id !== id); unpersist('interventi', id); }
function removeWorker(id){
  /* v74: il documento non si cancella, restano solo id, nome e colore con eliminato:true: gli interventi già chiusi (anche quelli
     dello storico, non in memoria) continuano a dire chi li ha fatti. Si staccano solo quelli aperti. */
  const w = workers.find(x => x.id === id); if (!w) return;
  const ex = {id, nome: w.nome, colore: colorOf(w), attivo: false, eliminato: true};
  workers = workers.filter(x => x.id !== id); exWorkers = exWorkers.filter(x => x.id !== id).concat([ex]);
  persist('lavoratori', ex);
  jobs.forEach(j => { if (j.workerId === id && !isClosed(stOf(j))) { j.workerId = ''; persist('interventi', j); } });
}


/* ---------- Archivio ---------- */
function filtered(){
  const wById = workerMap();
  const q = flt.q.trim().toLowerCase(), impSet = impFltIds(flt.imp);
  return jobs.filter(j =>
    (!impSet || impSet.has(j.impiantoId) || impSet.has(j.impiantoId2)) &&
    (!flt.da || j.data >= flt.da) && (!flt.a || (j.data && j.data <= flt.a)) &&
    (!flt.stato || stOf(j) === flt.stato || (flt.stato === 'ritardo' && ritardoGiorni(j) > 0) || (flt.stato === 'senza_imp' && impInstSenza(j)) || (flt.stato === 'da_riprogr' && daRiprogr(stOf(j))) || (flt.stato === 'da_inviare' && stOf(j) === 'fatto' && !j.preFatturaId && j.prefat !== true)) &&
    (!flt.w || (flt.w === '_none' ? !workerDi(j, wById) : j.workerId === flt.w)) &&
    (!flt.automazione || (() => { const a = impiantiOf(j).join(' ').toLowerCase(), t = String(j.tipo || '').toLowerCase(), d = String(j.descrizione || '').toLowerCase(); const v = flt.automazione; if (v === 'ante') return a.includes('ante'); if (v === 'scorrevole') return a.includes('scorrevol'); if (v === 'serranda') return a.includes('serranda') || a.includes('portone o serranda'); if (v === 'sbarra') return a.includes('sbarr'); if (v === 'porta') return a.includes('porta automatica'); if (v === 'rapida') return a.includes('porta rapida'); if (v === 'tapparella') return a.includes('tapparell'); if (v === 'portone') return a.includes('portone') || a.includes('portone o serranda'); if (v === 'cancello') return a.includes('cancello') || a.includes('scorrevol'); if (v === 'allarme') return a.includes('allarme') || t.includes('allarme') || d.includes('allarme'); if (v === 'tvcc') return a.includes('tv.cc') || t.includes('tv.cc') || t.includes('tvcc') || d.includes('tv.cc') || d.includes('tvcc'); return true; })()) &&
    (!flt.urgenza || (flt.urgenza === 'normale' ? prioRank(j) === 0 : flt.urgenza === 'urg' ? prioRank(j) > 0 : j.priorita === flt.urgenza)) &&
    (!q || [j.cliente, j.via, j.telefono, j.descrizione, j.tipo, j.automazione, j.automazione2].join(' ').toLowerCase().includes(q))
  ).sort(flt.stato === 'ritardo' ? (a, b) => ritardoGiorni(b) - ritardoGiorni(a) || String(a.creato).localeCompare(String(b.creato)) : (a, b) => b.data.localeCompare(a.data) || byOra(a, b));
}
function mountArchivio(){
  $('#app').innerHTML = `<section class="panel"><h2 class="page-title">Finder interventi</h2>
    <div class="fgrid cols3">
      <label class="field span2"><span>Cerca (cliente, via, telefono, lavoro)</span><input type="search" data-flt="q" value="${esc(flt.q)}"></label>
      <label class="field"><span>Stato</span><select data-flt="stato">${opts([['', 'Tutti'], ['da_fare', 'Da fare'], ['ritardo', `⏱ In ritardo (oltre ${GIORNI_RITARDO} gg)`], ['in_corso', 'In corso'], ['fatto', 'Fatto'], ['da_completare', 'Da completare'], ['non_fatto', 'Non fatto'], ['da_riprogr', 'Da riprogrammare (da completare + non fatti)'], ['da_inviare', 'Fatti da mandare in pre-fatturazione'], ['senza_imp', 'Installazioni fatte senza impianto']], flt.stato)}</select></label>
      <label class="field"><span>Dal</span><input type="date" data-flt="da" value="${esc(flt.da)}"></label>
      <label class="field"><span>Al</span><input type="date" data-flt="a" value="${esc(flt.a)}"></label>
      <label class="field"><span>Lavoratore</span><select data-flt="w" id="fltW"></select></label>
      <label class="field"><span>Automazione / impianto</span><select data-flt="automazione">${opts([['', 'Tutti'], ['cancello', 'CANCELLO (TUTTI)'], ['ante', 'CANCELLO AD ANTE'], ['scorrevole', 'CANCELLO SCORREVOLE'], ['serranda', 'SERRANDA'], ['sbarra', 'SBARRA / SBARRE'], ['porta', 'PORTA AUTOMATICA'], ['rapida', 'PORTA RAPIDA'], ['tapparella', 'TAPPARELLA'], ['portone', 'PORTONE'], ['allarme', 'ALLARME'], ['tvcc', 'TV.CC']], flt.automazione)}</select></label>
      <label class="field"><span>Urgenza</span><select data-flt="urgenza">${opts([['', 'Tutte'], ['normale', 'Normale'], ['urg', 'Urgenti (urgente + molto urgente)'], ['urgente', 'Urgente'], ['urgentissimo', 'Molto urgente']], flt.urgenza)}</select></label>
      ${canWrite ? `<label class="field"><span>Impianto o matricola</span><input type="search" data-flt="imp" value="${esc(flt.imp)}" placeholder="Es. IMP-00012 o matricola"><small>Per lo storico completo apri la scheda impianto.</small></label>` : ''}
    </div>
    <div class="form-actions"><button class="btn small ghost" data-act="clear-filters">Azzera filtri</button>
      ${usingDb && canWrite ? `<button class="btn small" data-act="load-archive" ${archiveLoading ? 'disabled' : ''}>${ic('search', 16)}${archiveLoading ? 'Caricamento storico…' : 'Cerca anche nello storico'}</button>` : ''}
      <button class="btn small" data-act="export">${ic('download', 16)}Esporta in CSV</button>
      ${canWrite ? `<button class="btn small" data-act="export-json">${ic('download', 16)}Copia dati (JSON)</button>` : ''}
      ${canWrite ? `<button class="btn small" data-act="import-json">${ic('plus', 16)}Importa copia dati</button><input type="file" id="importFile" accept=".json,application/json" hidden>` : ''}</div>
    <p class="muted" id="archiveStatus">${archiveLoadedCount ? `Storico caricato su richiesta: ${archiveLoadedCount} documenti. La ricerca include anche gli interventi vecchi.` : 'La ricerca normale usa gli interventi già caricati. Premi “Cerca anche nello storico” per recuperare interventi di anni precedenti; puoi impostare le date per limitare la ricerca e le letture.'}</p></section>
    <section class="panel" id="listPanel"></section>`;
}
function refreshArchivio(){
  const sel = $('#fltW');
  if (sel) sel.innerHTML = opts([['', 'Tutti'], ['_none', 'Da assegnare']].concat(sortedWorkers().map(w => [w.id, w.nome])), flt.w);
  const ctx = {wById: workerMap(), conf: null, day: []};
  const list = filtered();
  const shown = list.slice(0, 200);
  $('#listPanel').innerHTML = `<div class="split"><strong>${plural(list.length, 'intervento trovato', 'interventi trovati')}</strong>${list.length > 200 ? '<span class="muted">Mostrati i primi 200: restringi la ricerca.</span>' : ''}</div>
    ${list.length ? `<div class="rows">${shown.map(j => jobRow(j, ctx, true)).join('')}</div>` : '<p class="muted">Nessun intervento corrisponde ai filtri.</p>'}`;
}
async function loadArchive(){
  if (!usingDb || !canWrite || archiveLoading) return;
  const from = flt.da || '', to = flt.a || '';
  const key = `${from}|${to}`;
  if (archiveRanges.has(key)) { toast('Questo intervallo di storico è già stato caricato.'); return; }
  archiveLoading = true; mounted = null; render();
  try {
    const base = fb.collection(fb.db, 'interventi');
    const constraints = [];
    if (from) constraints.push(fb.where('data', '>=', from));
    if (to) constraints.push(fb.where('data', '<=', to));
    const pageSize = 400;
    let cursor = null, loaded = 0;
    while (true) {
      const pageConstraints = constraints.slice();
      if (cursor) pageConstraints.push(fb.startAfter(cursor));
      pageConstraints.push(fb.limit(pageSize));
      const snap = await fb.getDocs(fb.query(base, ...pageConstraints));
      if (!snap.docs.length) break;
      snap.docs.forEach(d => archiveJobs.set(d.id, d.data()));
      loaded += snap.docs.length;
      cursor = snap.docs[snap.docs.length - 1];
      if (snap.docs.length < pageSize) break;
    }
    archiveRanges.add(key); archiveLoadedCount = archiveJobs.size;
    const merged = new Map(rawJobs.map(x => [x.id, x]));
    archiveJobs.forEach((v, k) => merged.set(k, v));
    rawJobs = Array.from(merged.values());
    rebuildJobs();
    refreshArchivio();
    toast(`Storico caricato: ${loaded} documenti letti. Ora puoi cercare anche gli interventi vecchi.`);
  } catch (err) {
    console.error('Caricamento storico', err);
    toast(err && err.code === 'permission-denied' ? 'Non hai i permessi per leggere lo storico.' : 'Caricamento storico non riuscito. Riprova.');
  } finally {
    archiveLoading = false;
    if (view === 'archivio') render();
  }
}
function csvCell(v){
  let s = String(v == null ? '' : v);
  if (/^[=@]|^[+\-](?!\d)/.test(s)) s = "'" + s;
  return '"' + s.replace(/"/g, '""') + '"';
}
async function saveFile(filename, text, mime){
  let d = null;
  try { if (window.claude && window.claude.use) d = await window.claude.use('downloads'); } catch(e){}
  if (d) {
    try { await d.save({filename, data: text}); return true; }
    catch(err){ if (!err || err.code !== 'declined') toast('Esportazione non riuscita.'); return false; }
  }
  if (STANDALONE) {
    const url = URL.createObjectURL(new Blob([text], {type: mime}));
    const a = document.createElement('a');
    a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    return true;
  }
  toast('Esportazione non disponibile in questa vista.');
  return false;
}
async function exportCsv(){
  const list = filtered();
  if (!list.length) { toast('Nessun intervento da esportare.'); return; }
  const wById = workerMap();
  const head = ['Data', 'Fascia oraria', 'Cliente', 'Via', 'Telefono', 'Maps', 'Tipo di intervento', 'Automazione', 'Amministratore', 'Urgenza', 'Durata (min)', 'Lavoro', 'Lavoratore', 'Stato'].concat(canWrite ? ['Importo (€)', 'Pre-fattura'] : []);
  const rows = list.map(j => [j.data, FASCIA_LABEL[fasciaOf(j)] || '', j.cliente, j.via, j.telefono, j.maps, j.tipo, j.automazione || '', j.amministratore || '', j.priorita || 'normale', j.durata,
    j.descrizione, (workerDi(j, wById) || {}).nome || '', STATI[stOf(j)]].concat(canWrite ? [
    stOf(j) === 'fatto' ? fmtNum(importoOf(j)) : '', ((prefatture.find(p => p.id === j.preFatturaId) || {}).numero) || ''] : []));
  const csv = '\uFEFF' + [head].concat(rows).map(r => r.map(csvCell).join(';')).join('\r\n');
  await saveFile('interventi-' + todayISO() + '.csv', csv, 'text/csv;charset=utf-8');
}
async function exportJson(){
  if (!canWrite) return;
  if (usingDb && !confirm('La copia dati completa leggerà tutti i documenti di tutte le sezioni dal database Firebase. Potrebbe consumare molte letture. Vuoi continuare?')) return;
  let data = {lavoratori:workers, interventi:rawJobs, fatturazione:Object.values(fattMap), riparazioni:rips.concat(cens), muletti:muls, tipi, clienti, prefatture, azienda};
  if (usingDb) {
    // notifLette è personale (ognuno legge solo la sua) e utenti la legge solo il titolare: non entrano nella copia di chi non può leggerle
    const collections = ['lavoratori','interventi','fatturazione','tipi','clienti','prefatture','impostazioni','articoli','materiali','listino','movimenti','foto','motoriSmontati','ordineBft','ordiniFornitore','carichi','firme'].concat(role === 'titolare' ? ['utenti'] : []);
    const res = await Promise.allSettled(collections.map(async name => { const snap = await fb.getDocs(fb.collection(fb.db, name)); return [name, snap.docs.map(d => Object.assign({id:d.id}, d.data()))]; }));
    const mancanti = [];
    res.forEach((r, i) => { if (r.status === 'fulfilled') data[r.value[0]] = r.value[1]; else mancanti.push(collections[i]); });
    if (mancanti.length === collections.length) { toast('Copia non riuscita: non sono riuscito a leggere i dati. Controlla la connessione e riprova.'); return; }
    data.azienda = (data.impostazioni || []).find(x => x.id === 'azienda') || azienda;
    if (mancanti.length) { data.nonCopiate = mancanti; toast('Copia salvata, tranne: ' + mancanti.join(', ') + '.'); }
  }
  const payload = JSON.stringify({app:'gestionale-interventi', versione:4, esportato:new Date().toISOString(), ...data}, null, 1);
  await saveFile('copia-dati-completa-' + todayISO() + '.json', payload, 'application/json');
}
/* copia dati (v72): i campi che la pulizia non controlla uno per uno vengono comunque tenuti (testi, numeri, sì/no, elenchi),
   così l'importazione non perde ore, materiale, firme, esito, giornate, modelli degli accessori, costo orario… */
function tieniAltri(dst, src, salta){
  if (!dst || !src || typeof src !== 'object') return dst;
  Object.keys(src).forEach(k => {
    if (k === 'agg' || k in dst || (salta && salta.includes(k))) return;
    const v = src[k];
    if (typeof v === 'string') dst[k] = v.slice(0, 5000);
    else if ((typeof v === 'number' && isFinite(v)) || typeof v === 'boolean') dst[k] = v;
    else if (v && typeof v === 'object') { try { const t = JSON.stringify(v); if (t.length < 200000) dst[k] = JSON.parse(t); } catch(e){} }
  });
  return dst;
}
function cleanTipo(o){
  if (!o || typeof o !== 'object') return null;
  const id = str(o.id, 60).replace(/[^\w-]/g, ''), nome = str(o.nome, 80).trim(), d = Number(o.durata) || 0;
  if (!(id && nome && d > 0 && d <= 1440)) return null;
  const t = {id, nome, durata: d};
  if (o.prezzo !== undefined && o.prezzo !== '' && isFinite(Number(o.prezzo))) t.prezzo = Math.max(0, round2(o.prezzo));
  return t;
}
function cleanCliente(o){
  if (!o || typeof o !== 'object') return null;
  const id = str(o.id, 60).replace(/[^\w-]/g, '');
  const c = {id, tipo: o.tipo === 'azienda' || o.tipo === 'condominio' ? o.tipo : 'privato', nome: str(o.nome, 80), cognome: str(o.cognome, 80), ragione: str(o.ragione, 120),
    piva: str(o.piva, 11), cf: str(o.cf, 16), sdi: str(o.sdi, 7), pec: str(o.pec, 120), referente: str(o.referente, 80), telefono: str(o.telefono, 40),
    email: str(o.email, 120), via: str(o.via, 200), cap: str(o.cap, 5), citta: str(o.citta, 80), prov: str(o.prov, 2), note: str(o.note, 500)};
  { const v = rhPulito(o.codRH); if (v) c.codRH = v; }
  if (c.tipo === 'condominio') {
    ['scale', 'ammNome', 'ammTel', 'ammCell', 'ammEmail', 'ammPec', 'ammIndirizzo', 'refNome', 'refTel', 'accesso', 'noteTecnico', 'intestazione'].forEach(k => { c[k] = str(o[k], 200); });
    c.ivaDef = Number(o.ivaDef) === 10 ? 10 : 22; c.ritenuta = !!o.ritenuta;
  }
  /* impianti (dal v68 per tutti i tipi di cliente): campi vecchi + nuovi, tipo convertito ai valori di AUTOMAZIONI, garanzia solo conservata */
  if (Array.isArray(o.impianti) || c.tipo === 'condominio') c.impianti = (Array.isArray(o.impianti) ? o.impianti : []).slice(0, 50).filter(i => i && typeof i === 'object').map(i => { const r = {id: str(i.id, 40).replace(/[^\w-]/g, '') || uid()};
      ['tipo', 'posizione', 'marca', 'centralina', 'seriale', 'installato', 'garanzia', 'manut', 'ultima', 'prossima', 'importo'].forEach(k => { r[k] = str(i[k], 120); });
      r.tipo = impTipoNorm(r.tipo); r.posizione = r.posizione.slice(0, 80); r.seriale = r.seriale.slice(0, 60);
      r.codice = str(i.codice, 12); r.via = str(i.via, 200); r.maps = str(i.maps, 500); r.motC = str(i.motC, 40); r.motD = str(i.motD, 160);
      r.acc = Array.isArray(i.acc) ? i.acc.map(String).filter(a => IMP_ACC.some(x => x[0] === a)) : []; r.accAltro = str(i.accAltro, 120); r.daNoi = !!i.daNoi;
      r.stato = IMP_STATI[i.stato] ? i.stato : 'attivo'; r.note = str(i.note, 300); r.creato = str(i.creato, 30);
      r.comp = Array.isArray(i.comp) ? i.comp.slice(0, 20).filter(x => x && typeof x === 'object').map(x => ({data: str(x.data, 10), cosa: x.cosa === 'centrale' ? 'centrale' : 'motore', vecchio: str(x.vecchio, 160), nuovo: str(x.nuovo, 160), jobId: str(x.jobId, 60)})) : [];
      r.ultimi = Array.isArray(i.ultimi) ? i.ultimi.slice(0, 5).filter(x => x && typeof x === 'object').map(x => ({jobId: str(x.jobId, 60), data: str(x.data, 10), tipo: str(x.tipo, 80), nota: str(x.nota, 80)})) : [];
      return tieniAltri(r, i); });   // accMod (modello degli accessori) e campi futuri
  if (Array.isArray(o.matInst)) c.matInst = o.matInst.slice(0, 300).map(x => ({id: str(x && x.id, 40).replace(/[^\w-]/g, '') || uid(), descrizione: str(x && x.descrizione, 160), codice: str(x && x.codice, 40), marca: str(x && x.marca, 60), qta: Math.max(1, Math.min(999, parseInt(x && x.qta, 10) || 1)), seriale: str(x && x.seriale, 60), nota: str(x && x.nota, 160), giorno: str(x && x.giorno, 10), creato: str(x && x.creato, 30)}));
  tieniAltri(c, o);   // codice gestionale e altri campi della scheda
  return id && nomeCliente(c) ? c : null;
}
function cleanAzienda(o){
  if (!o || typeof o !== 'object') return null;
  const g = (k, n) => str(o[k], n || 200);
  return tieniAltri({id: 'azienda', ragione: g('ragione'), piva: g('piva', 20), cf: g('cf', 20), telefono: g('telefono', 40), email: g('email'), indirizzo: g('indirizzo'), iban: g('iban', 40), pagamento: g('pagamento')}, o);   // costoOra e altri
}
function cleanPre(o){
  if (!o || typeof o !== 'object') return null;
  const id = str(o.id, 60).replace(/[^\w-]/g, '');
  const dest = cleanCliente(Object.assign({}, o.destinatario || {}, {id: 'x'}));
  if (!id || !dest || !Array.isArray(o.righe)) return null;
  const righe = o.righe.map(r => r && typeof r === 'object' ? tieniAltri({jobId: str(r.jobId, 60).replace(/[^\w-]/g, ''), data: str(r.data, 10), descrizione: str(r.descrizione, 120), dettaglio: str(r.dettaglio, 300),
    qta: Number(r.qta) > 0 ? Number(r.qta) : 1, prezzo: round2(r.prezzo), importo: round2(r.importo)}, r) : null).filter(Boolean);   // materialeId, ore…
  if (!righe.length) return null;
  const anno = parseInt(o.anno, 10) || new Date().getFullYear(), prog = parseInt(o.prog, 10) || 1;
  return tieniAltri({id, numero: str(o.numero, 30) || ('PF-' + anno + '-' + String(prog).padStart(3, '0')), anno, prog, data: str(o.data, 10), clienteId: str(o.clienteId, 60).replace(/[^\w-]/g, ''),
    destinatario: dest, righe, iva: Number(o.iva) >= 0 ? Number(o.iva) : 22, imponibile: round2(o.imponibile), ivaImporto: round2(o.ivaImporto), totale: round2(o.totale),
    stato: o.stato === 'fatturata' ? 'fatturata' : 'pre', note: str(o.note, 500)}, o);   // ritenuta, netto e altri
}
function cleanJob(o){
  if (!o || typeof o !== 'object') return null;
  const id = str(o.id, 60).replace(/[^\w-]/g, ''), data = str(o.data, 10), cliente = str(o.cliente).trim(), via = str(o.via, 300).trim();
  if (!id || (data && !/^\d{4}-\d{2}-\d{2}$/.test(data)) || !cliente || !via) return null;   // data vuota = «Da programmare»
  let fascia = o.fascia === 'mattina' || o.fascia === 'pomeriggio' ? o.fascia : '';
  if (!fascia) fascia = fasciaOf({ora: str(o.ora, 5)});
  const dur = Number(o.durata) || 0;
  const j = {id, data, fascia, cliente, via, telefono: str(o.telefono, 40), maps: str(o.maps, 500), descrizione: str(o.descrizione, 2000), tipo: str(o.tipo, 80),
    priorita: PRIO[o.priorita] ? o.priorita : 'normale', durata: dur > 0 && dur <= 1440 ? dur : '',
    workerId: str(o.workerId, 60).replace(/[^\w-]/g, ''), stato: STATI[o.stato] ? o.stato : 'da_fare',
    clienteId: str(o.clienteId, 60).replace(/[^\w-]/g, ''), noteFatt: str(o.noteFatt, 160), automazione: autoNorm(o.automazione), automazione2: autoNorm(o.automazione2), notePrec: str(o.notePrec, 3000), amministratore: str(o.amministratore, 120), preFatturaId: str(o.preFatturaId, 60).replace(/[^\w-]/g, '')};
  /* impianto collegato (dal v68) e riassunto per il lavoratore: senza questi la copia li perderebbe */
  ['impiantoId', 'impiantoId2'].forEach(k => { const v = str(o[k], 40).replace(/[^\w-]/g, ''); if (v) j[k] = v; });
  ['imp', 'imp2'].forEach(k => { const x = o[k]; if (!x || typeof x !== 'object') return; const r = {};
    [['c', 12], ['n', 200], ['m', 160], ['i', 7], ['s', 60], ['t', 200], ['ce', 80], ['a', 300]].forEach(([f, n]) => { if (x[f]) r[f] = str(x[f], n); });
    if (Array.isArray(x.u)) r.u = x.u.slice(0, 3).filter(u => u && typeof u === 'object').map(u => ({d: str(u.d, 10), t: str(u.t, 80), n: str(u.n, 80)}));
    j[k] = r; });
  if (o.importo !== undefined && o.importo !== '' && o.importo !== null && isFinite(Number(o.importo))) j.importo = Math.max(0, round2(o.importo));
  return tieniAltri(j, o, ['rip', 'mul']);   // noteLavoratore, causale (ore), matUsato, matSyncK, giornate, esito…, firma…, creato, assegnatoIl, prefat…
}
async function importJson(file){
  if (!file || !canWrite) return;
  let data;
  try { data = JSON.parse(await file.text()); } catch(e){ toast('File non valido.'); return; }
  importData(data);
}
function importData(data){
  if (!canWrite) return;
  const arr = k => data && Array.isArray(data[k]) ? data[k] : [];
  const ws = arr('lavoratori'), ts = arr('tipi'), cs = arr('clienti'), ps = arr('prefatture');
  /* nella copia completa «interventi» contiene anche motori/centraline (rip) e muletti (mul): vanno alla loro pulizia, non a cleanJob (v72) */
  const tuttiJ = arr('interventi'), js = tuttiJ.filter(o => o && !o.rip && !o.mul);
  const unici = l => { const m = new Map(); l.forEach(o => { if (o && o.id) m.set(o.id, o); }); return [...m.values()]; };
  const rs = unici(arr('riparazioni').concat(tuttiJ.filter(o => o && o.rip))), ms = unici(arr('muletti').concat(tuttiJ.filter(o => o && o.mul)));
  if (!data || data.app !== 'gestionale-interventi' || (!ws.length && !js.length && !cs.length && !rs.length && !ms.length)) { toast('Questo file non è una copia dati del gestionale.'); return; }
  /* fatturazione separata dagli interventi: importo, prefat, preFatturaId e noteFatt tornano sull'intervento (fbWrite li riscrive in fatturazione) */
  const fatt = {}; arr('fatturazione').forEach(f => { if (f && f.id && !f.eliminato) fatt[f.id] = f; });
  const conF = o => { const f = fatt[o && o.id]; if (!f) return o; const x = Object.assign({}, o); FATT_KEYS.forEach(k => { if (f[k] !== undefined) x[k] = f[k]; }); return x; };
  /* conferma: quanti documenti già presenti verranno sostituiti con la versione del file */
  const ha = (l, o) => !!o && l.some(x => x.id === o.id);
  const sov = {interventi: js.filter(o => ha(jobs, o)).length + rs.concat(ms).filter(o => ha(rawJobs, o)).length, clienti: cs.filter(o => ha(clienti, o)).length,
    lavoratori: ws.filter(o => ha(workers, o)).length, 'pre-fatture': ps.filter(o => ha(prefatture, o)).length, tipi: ts.filter(o => ha(tipi, o)).length};
  const nSov = Object.values(sov).reduce((a, b) => a + b, 0), nTot = js.length + rs.length + ms.length + cs.length + ws.length + ps.length + ts.length;
  const det = Object.keys(sov).filter(k => sov[k]).map(k => sov[k] + ' ' + k).join(', ');
  if (!confirm('Importo ' + nTot + ' documenti dalla copia.\n' + (nSov ? 'ATTENZIONE: ' + nSov + ' sono già presenti e verranno SOVRASCRITTI con la versione del file (' + det + '). Le modifiche fatte dopo la copia andranno perse.' : 'Nessun documento già presente verrà sovrascritto.') + '\n\nContinuare?')) return false;
  let nw = 0, nj = 0, nc = 0;
  ws.forEach(o => { const w = cleanWorker(o); if (!w) return;
    if (w.eliminato) { workers = workers.filter(x => x.id !== w.id); exWorkers = exWorkers.filter(x => x.id !== w.id).concat([w]); persist('lavoratori', w); return; }   // eliminato: resta solo il nome
    { const ow = workers.find(x => x.id === w.id); w.manuali = (Array.isArray(o.manuali) ? o.manuali.map(manClean).filter(Boolean) : (ow && ow.manuali)) || manList(); w.ripara = ow ? !!ow.ripara : !!o.ripara; w.riparaC = ow ? !!ow.riparaC : !!o.riparaC; } const i = workers.findIndex(x => x.id === w.id); if (i >= 0) workers[i] = w; else workers.push(w); persist('lavoratori', w); nw++; });
  js.forEach(o => { const j = cleanJob(conF(o)); if (!j) return; const i = jobs.findIndex(x => x.id === j.id); if (i >= 0) jobs[i] = j; else jobs.push(j); const ri = rawJobs.findIndex(x => x.id === j.id); if (ri >= 0) rawJobs[ri] = j; else rawJobs.push(j); persist('interventi', j); nj++; });
  rs.forEach(o => { const src = conF(o), r = cleanRip(src); if (!r) return; tieniAltri(r, src); const i = rawJobs.findIndex(x => x.id === r.id); if (i >= 0) rawJobs[i] = r; else rawJobs.push(r); persist('interventi', r); });
  ms.forEach(o => { const m = cleanMul(o); if (!m) return; const i = rawJobs.findIndex(x => x.id === m.id); if (i >= 0) rawJobs[i] = m; else rawJobs.push(m); persist('interventi', m); });
  rebuildJobs();
  cs.forEach(o => { const c = cleanCliente(o); if (!c) return; const i = clienti.findIndex(x => x.id === c.id); if (i >= 0) clienti[i] = c; else clienti.push(c); if (clientiCompleti && clientiCompleti !== clienti) { const ci = clientiCompleti.findIndex(x => x.id === c.id); if (ci >= 0) clientiCompleti[ci] = c; else clientiCompleti.push(c); } persist('clienti', c); nc++; });
  if (cs.length) clientiCacheSave();
  ps.forEach(o => { const p = cleanPre(o); if (!p) return; const i = prefatture.findIndex(x => x.id === p.id); if (i >= 0) prefatture[i] = p; else prefatture.push(p); persist('prefatture', p); });
  if (ts.length) { ensureTipiSeeded(); ts.forEach(o => { const t = cleanTipo(o); if (!t) return; const i = tipi.findIndex(x => x.id === t.id); if (i >= 0) tipi[i] = t; else if (!tipoNameTaken(t.nome, '')) tipi.push(t); else return; persist('tipi', t); }); }
  const az = data && data.azienda ? cleanAzienda(data.azienda) : null;
  if (az && az.ragione && !(azienda.ragione || '').trim()) { azienda = az; persist('impostazioni', az); }
  datePicked = false; pickInitialDate(); mounted = null; render();
  toast(`Importati ${plural(nw, 'lavoratore', 'lavoratori')}, ${plural(nj, 'intervento', 'interventi')} e ${plural(nc, 'cliente', 'clienti')}.`);
  return true;   // importazione partita (migraLocale segna «gest-migrato» solo in questo caso)
}
/* copia di sicurezza: esporta e importa tutti i dati */
const str = (v, n) => String(v == null ? '' : v).slice(0, n || 200);
function cleanWorker(o){
  if (!o || typeof o !== 'object') return null;
  const id = str(o.id, 60).replace(/[^\w-]/g, ''), nome = str(o.nome).trim();
  if (!id || !nome) return null;
  const col = parseInt(o.colore, 10);
  return tieniAltri({id, nome, telefono: str(o.telefono, 40), attivo: o.attivo !== false, colore: Number.isInteger(col) ? ((col % 8) + 8) % 8 : 0}, o, ['manuali', 'ripara', 'riparaC']);
}

/* Anagrafica (dal v58): nessuna lettura a pagine. I clienti sono quelli della copia locale (ensureClientiLoaded: una volta per
   sessione, poi solo i cambiati); l'elenco ne mostra 30 per volta (refreshAnagrafica). */
function resetAnaPages(){
  anaLim = ANA_PASSO; anaDoppiOpen = false; anaUnisci = null; cliTipoDraft = null;
  if (usingDb && !clientiLoaded) ensureClientiLoaded();
}
/* Clienti caricati una sola volta quando altre sezioni ne hanno bisogno; poi (v72) un ascolto dei soli clienti cambiati (come la
   fatturazione) e dell'elenco degli eliminati: così un altro PC non lavora su una copia vecchia e non cancella le modifiche degli altri.
   forza = scaricamento completo (dopo un'apertura senza rete). */
let cliOff = [];
function cliMemSet(x){   // cliente arrivato dall'archivio: sostituito in memoria (elenco e copia completa)
  [clienti, clientiCompleti].forEach(L => { if (!L) return; const i = L.findIndex(y => y.id === x.id); if (i >= 0) L[i] = x; else L.unshift(x); });
}
function cliMemDel(id){
  let ch = false;
  if (clienti.some(x => x.id === id)) { clienti = clienti.filter(x => x.id !== id); ch = true; }
  if (clientiCompleti && clientiCompleti.some(x => x.id === id)) { clientiCompleti = clientiCompleti.filter(x => x.id !== id); ch = true; }
  return ch;
}
function cliRidisegna(){ if (view === 'anagrafica') refreshAnagrafica(); else render(); }
function ensureClientiLoaded(forza){
  if (!usingDb || clientiLoading || (clientiLoaded && !forza)) return;
  clientiLoading = true;
  const tok = subsTok;
  (async () => {
    const c = await cacheRaw('clienti'), m = new Map(); let ts = 0, full = Date.now(), salva = true;
    if (tok !== subsTok || !usingDb) return;
    if (c && c.full && Date.now() - c.full < CACHE_FULL_DAYS * 864e5 && !forza) {
      Object.values(c.docs).forEach(x => m.set(x.id, x)); ts = c.ts || 0; full = c.full;
      const s = await fb.getDocs(sinceQ('clienti', ts)), dc = daCache(s);
      s.docs.forEach(d => { const x = plainDoc(d); m.set(x.id, x); if (!dc) ts = Math.max(ts, x.agg || 0); });
    } else {
      const s = await fb.getDocs(fb.collection(fb.db, 'clienti'));
      if (daCache(s)) {   // senza rete: copia scaduta (se c'è) + quello che c'è in cache; niente salvataggio, si riprova con la rete
        salva = false; if (c) { Object.values(c.docs).forEach(x => m.set(x.id, x)); ts = c.ts || 0; full = c.full; } else full = 0;
        s.docs.forEach(d => { const x = plainDoc(d); m.set(x.id, x); });
        riprovaConRete(tok, () => ensureClientiLoaded(true));
      } else s.docs.forEach(d => { const x = plainDoc(d); m.set(x.id, x); ts = Math.max(ts, x.agg || 0); });
    }
    if (tok !== subsTok || !usingDb) return;
    (cliDel || []).forEach(id => m.delete(id));
    clienti = Array.from(m.values());
    clientiCompleti = clienti.slice(); clientiLoaded = true; clientiLoading = false;
    cliCacheMeta = full ? {ts, full} : null; if (salva) cacheSave('clienti', clientiCompleti, ts, full);
    offAll(cliOff);
    /* clienti cambiati da altri dispositivi (o da questo): letti solo quelli. Il modulo aperto non viene ridisegnato. */
    const u1 = fb.onSnapshot(sinceQ('clienti', ts), sn => {
      if (tok !== subsTok) return;
      let ch = false;
      sn.docs.forEach(d => { const x = plainDoc(d); if (x.agg) ts = Math.max(ts, x.agg); if ((cliDel || []).includes(x.id)) return;
        const o = (clientiCompleti || clienti).find(y => y.id === x.id); if (o && JSON.stringify(o) === JSON.stringify(x)) return;
        cliMemSet(x); ch = true; });
      if (!ch) return;
      if (cliCacheMeta) cliCacheMeta.ts = Math.max(cliCacheMeta.ts || 0, ts);
      clientiCacheSave(); cliRidisegna(); setTimeout(impSyncChiusi, 0);
    }, fbSnapErr);
    /* elenco dei clienti eliminati (serve anche per non perdere le eliminazioni precedenti alla prossima) */
    const u2 = fb.onSnapshot(fb.doc(fb.db, 'impostazioni', 'clientiEliminati'), sn => {
      if (tok !== subsTok) return;
      cliDel = (sn.exists() && sn.data().ids) || [];
      let ch = false; cliDel.forEach(id => { if (cliMemDel(id)) ch = true; });
      if (ch) { clientiCacheSave(); cliRidisegna(); }
    }, fbSnapErr);
    cliOff.push(u1, u2); unsubs.push(u1, u2);
    cliRidisegna();
    setTimeout(impSyncChiusi, 0);   // impianti: ultimi interventi e manutenzioni (serve l'anagrafica)
  })().catch(e => { clientiLoading = false; fbSnapErr(e); toast('Impossibile caricare l’anagrafica clienti.'); });
}

