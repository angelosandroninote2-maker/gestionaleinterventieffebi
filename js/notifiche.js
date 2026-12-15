/* Centro notifiche: campanella, promemoria di domani, «Rimanda i non fatti». */
'use strict';
/* ---------- centro notifiche ---------- */
const lsGet = k => { try { return localStorage.getItem(k) || ''; } catch(e){ return ''; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch(e){} };
let notifOpen = false;
/* promemoria appuntamenti del giorno dopo (titolare e ufficio): orari scelti su questo dispositivo, nessuna lettura in più */
const PROM_KEY = 'effebi-promemoria-ore', PROM_ORE = [15, 16, 17, 18];
function promOre(){ try { const v = JSON.parse(lsGet(PROM_KEY) || 'null'); if (Array.isArray(v)) return v.filter(h => PROM_ORE.includes(h)).sort((a, b) => a - b); } catch(e){} return [16]; }
function promToggle(h){ const o = new Set(promOre()); o.has(h) ? o.delete(h) : o.add(h); lsSet(PROM_KEY, JSON.stringify([...o].sort((a, b) => a - b))); if (notifOpen) renderNotif(); updateBell(); pushSync(); }
/* «Rimanda i non fatti» (titolare e ufficio): all'orario scelto avviso con gli interventi ancora «da fare» di oggi (e dei giorni passati);
   con un tocco vanno in «Da programmare» senza lavoratore, con una nota, e il lavoratore riceve un avviso (avvisi/{workerId}) */
const RIM_KEY = 'effebi-rimanda-ore', RIM_ORE = [17, 18, 19, 20];
function rimOre(){ try { const v = JSON.parse(lsGet(RIM_KEY) || 'null'); if (Array.isArray(v)) return v.filter(h => RIM_ORE.includes(h)).sort((a, b) => a - b); } catch(e){} return [18]; }
function rimToggle(h){ const o = new Set(rimOre()); o.has(h) ? o.delete(h) : o.add(h); lsSet(RIM_KEY, JSON.stringify([...o].sort((a, b) => a - b))); if (notifOpen) renderNotif(); updateBell(); pushSync(); }
function rimLista(){ const oggi = todayISO(); return jobs.filter(j => j.data && j.data <= oggi && stOf(j) === 'da_fare' && !j.rip && !j.mul)
  .sort((a, b) => (b.data || '').localeCompare(a.data || '') || (a.cliente || '').localeCompare(b.cliente || '')); }
/* testo dell'avviso: conta solo quelli di oggi (uguale a tools/push/testo.mjs, componiRimanda) */
function rimTesto(l){
  const oggi = todayISO(), o = l.filter(j => j.data === oggi), n = o.length, prima = l.length - n;
  if (!l.length) return null;
  const nomi = (n ? o : l).slice(0, 3).map(j => j.cliente || j.tipo || 'Intervento');
  const resto = (n ? n : l.length) - nomi.length;
  return {title: n ? (n === 1 ? '1 intervento di oggi ancora da fare' : n + ' interventi di oggi ancora da fare') : plural(prima, 'intervento dei giorni scorsi ancora da fare', 'interventi dei giorni scorsi ancora da fare'),
    body: nomi.join(', ') + (resto > 0 ? ' e altri ' + resto : '') + (n && prima ? ' (+ ' + prima + ' dei giorni scorsi)' : '') + ' — tocca per rimandarli in «Da programmare»'};
}
function rimEvento(){
  if (role === 'lavoratore') return null;
  const now = new Date(), h = rimOre().filter(x => now.getHours() >= x).pop();
  if (h === undefined) return null;
  const tx = rimTesto(rimLista()); if (!tx) return null;
  const oggi = todayISO();
  return {id: 'r-' + oggi + '-' + h, t: new Date(now.getFullYear(), now.getMonth(), now.getDate(), h).toISOString(), kind: 'rimanda', rim: 1, tag: 'rimanda-' + oggi, title: tx.title, body: tx.body};
}
let rimOpen = false, rimSel = null;
function rimApri(){ if (role === 'lavoratore') return; notifToggle(false); rimOpen = true; rimSel = new Set(rimLista().map(j => j.id)); rimRender(); }
function rimRender(){
  let o = $('#rimOverlay');
  if (!rimOpen) { if (o) { o.hidden = true; o.innerHTML = ''; } return; }
  if (!o) { o = document.createElement('div'); o.id = 'rimOverlay'; o.className = 'overlay'; document.body.appendChild(o); }
  const l = rimLista(), oggi = todayISO(), wm = workerMap(), n = l.filter(j => rimSel.has(j.id)).length;
  const riga = j => { const w = wm[j.workerId];
    return `<label class="rim-row"><input type="checkbox" data-act="rim-sel" data-id="${esc(j.id)}"${rimSel.has(j.id) ? ' checked' : ''}>
      <span class="rim-txt"><strong>${esc(j.cliente || 'Senza cliente')}</strong><span>${esc([j.via, j.tipo].filter(Boolean).join(' · '))}</span>
      <span class="rim-meta">${j.data !== oggi ? `<em>${esc(fmtShort(j.data))}</em> · ` : ''}${esc(fasciaLabel(j))} · ${w ? esc(w.nome) : '<b>da assegnare</b>'}</span></span></label>`; };
  const oggiL = l.filter(j => j.data === oggi), primaL = l.filter(j => j.data !== oggi);
  o.innerHTML = `<div class="sheet rim-sheet" role="dialog" aria-modal="true" aria-label="Rimanda i non fatti"><div class="sheet-head"><div><p class="eyebrow">Interventi ancora da fare</p><h2>Rimanda i non fatti</h2></div><button class="icon-btn" data-act="rim-close" aria-label="Chiudi">${ic('x', 20)}</button></div>
    ${l.length ? `<p class="muted rim-info">Quelli spuntati vanno in <b>«Da programmare»</b> (senza data e senza lavoratore), con una nota. Il lavoratore riceve un avviso.<br><b>Togli la spunta</b> a quelli fatti ma non ancora chiusi nell'app. Gli interventi «in corso» non sono in elenco.</p>
    <div class="rim-all"><button class="btn small" data-act="rim-tutti" data-v="1">Seleziona tutti</button><button class="btn small" data-act="rim-tutti" data-v="0">Nessuno</button></div>
    ${oggiL.length ? `<h3 class="rim-h">Oggi · ${oggiL.length}</h3>${oggiL.map(riga).join('')}` : ''}
    ${primaL.length ? `<h3 class="rim-h">Giorni scorsi · ${primaL.length}</h3>${primaL.map(riga).join('')}` : ''}
    <div class="form-actions"><button class="btn primary" data-act="rim-ok"${n ? '' : ' disabled'}>${ic('calendar', 18)}Rimanda ${n ? '(' + n + ')' : ''}</button><button class="btn" data-act="rim-close">Annulla</button></div>`
    : `<p class="muted rim-info">Nessun intervento «da fare» rimasto per oggi o i giorni scorsi. 👍</p><div class="form-actions"><button class="btn" data-act="rim-close">Chiudi</button></div>`}</div>`;
  o.hidden = false;
}
async function rimApplica(){
  const oggi = todayISO(), wm = workerMap(), l = rimLista().filter(j => rimSel.has(j.id)), quando = new Date().toISOString();
  if (!l.length) return;
  const perW = {};
  l.forEach(j => {
    const w = wm[j.workerId], wid = j.workerId || '', giorno = j.data;
    const pre = fmtShort(giorno) + (w ? ' – ' + w.nome : '') + ': ', cosa = 'non fatto in tempo, rimandato dall’ufficio';
    const np = notePrecDi(j), ult = np.split('\n').pop();
    j.notePrec = (ult.startsWith(pre) ? np + ' · ' + cosa : [np, pre + cosa].filter(Boolean).join('\n')).slice(-3000);
    giornataArchivia(Object.assign({}, j), j); j.data = ''; j.workerId = ''; j.stato = 'da_fare';
    ['noteLavoratore', 'causale', 'inizioIl', 'esitoIl', 'esitoDa', 'esitoUid'].forEach(k => { j[k] = ''; });
    persist('interventi', j);
    if (wid) (perW[wid] = perW[wid] || []).push({id: j.id, il: quando, testo: (j.tipo || 'Intervento') + ' · ' + (j.cliente || '') + ' (era per ' + fmtShort(giorno) + ')'});
  });
  if (usingDb && fb) Object.keys(perW).forEach(wid => enqueue('avvisi/' + wid, async () => {
    const ref = fb.doc(fb.db, 'avvisi', wid), d = await fb.getDoc(ref), lim = new Date(Date.now() - 14 * 864e5).toISOString();
    const lista = ((d.exists() && d.data().lista) || []).filter(a => a && a.il >= lim).concat(perW[wid]).slice(-40);
    await fb.setDoc(ref, {lista, agg: fb.serverTimestamp()});
  }));
  rimOpen = false; rimSel = null; rimRender(); render();
  toast(plural(l.length, 'intervento rimandato', 'interventi rimandati') + ' in «Da programmare».');
}
/* avvisi per il lavoratore (interventi rimandati dall'ufficio): un solo documento ascoltato */
let avvisiW = [];
/* notifiche anche ad app chiusa (Firebase Cloud Messaging): il dispositivo si registra in pushTokens/{id}
   con gli orari scelti; le spedisce ogni giorno l'orologio di GitHub (.github/workflows/promemoria.yml, tools/push/invia.mjs) */
const VAPID = 'BDTMu7pGajb_hGAk9qECXmXEZOgevoJSgtj22zQQ7M4SCBCXHLVJg6DO92MmpUjPQtfdQ3b8gkeF7B2oikX69iQ';
const PUSH_KEY = 'effebi-push';
let pushStato = '', pushBusy = null;
async function pushHash(t){ const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)); return [...new Uint8Array(b)].slice(0, 16).map(x => x.toString(16).padStart(2, '0')).join(''); }
function pushReg(){
  if (!('serviceWorker' in navigator)) return Promise.resolve(null);
  return Promise.race([navigator.serviceWorker.ready, new Promise(r => setTimeout(() => r(null), 8000))]).catch(() => null);
}
function pushSync(forza){
  if (pushBusy) return pushBusy;
  pushBusy = pushSync1(forza).finally(() => { pushBusy = null; if (notifOpen) renderNotif(); });
  return pushBusy;
}
async function pushSync1(forza){
  if (role === 'lavoratore' || !usingDb || !me || !fb || !fb.app) return;
  if (!('Notification' in window)) { pushStato = 'nonsupportato'; return; }
  if (Notification.permission !== 'granted') { pushStato = Notification.permission === 'denied' ? 'negato' : ''; return; }
  let prev = {}; try { prev = JSON.parse(lsGet(PUSH_KEY) || '{}') || {}; } catch(e){}
  const ore = promOre(), rim = rimOre(), giorno = todayISO();
  try {
    const m = await import(FB_BASE + 'firebase-messaging.js');
    if (!(await m.isSupported())) { pushStato = 'nonsupportato'; return; }
    const reg = await pushReg(); if (!reg) { pushStato = 'errore'; logErr('Notifiche ad app chiusa: service worker non pronto', 'pushSync'); return; }
    const token = await m.getToken(m.getMessaging(fb.app), {vapidKey: VAPID, serviceWorkerRegistration: reg});
    if (!token) { pushStato = 'errore'; return; }
    const id = await pushHash(token);
    if (!forza && prev.id === id && prev.uid === me.uid && JSON.stringify(prev.ore) === JSON.stringify(ore) && JSON.stringify(prev.rim) === JSON.stringify(rim) && prev.il === giorno) { pushStato = 'attivo'; return; }
    if (prev.id && prev.id !== id) { try { await fb.deleteDoc(fb.doc(fb.db, 'pushTokens', prev.id)); } catch(e){} }
    await fb.setDoc(fb.doc(fb.db, 'pushTokens', id), {token, uid: me.uid, ruolo: role, ore, rim, agg: fb.serverTimestamp()});
    lsSet(PUSH_KEY, JSON.stringify({id, uid: me.uid, ore, rim, il: giorno}));
    pushStato = 'attivo';
  } catch(e) { pushStato = 'errore'; logErr('Notifiche ad app chiusa: ' + ((e && (e.code || e.message)) || e), 'pushSync'); }
}
/* «Esci»: questo dispositivo non deve più ricevere i promemoria ad app chiusa (senza campo non blocca l'uscita più di 4 secondi) */
async function pushStop(){
  let prev = {}; try { prev = JSON.parse(lsGet(PUSH_KEY) || '{}') || {}; } catch(e){}
  if (!prev.id || !usingDb || !fb || role === 'lavoratore') return;
  try { await Promise.race([fb.deleteDoc(fb.doc(fb.db, 'pushTokens', prev.id)), new Promise((_, no) => setTimeout(() => no(new Error('tempo scaduto')), 4000))]);
    lsSet(PUSH_KEY, '{}'); pushStato = ''; }
  catch(e) { logErr('Notifiche ad app chiusa: dispositivo non tolto all’uscita (' + ((e && (e.code || e.message)) || e) + ')', 'pushStop'); }
}
function pushRiga(){
  const t = {attivo: '✓ Arriva anche con il gestionale chiuso, su questo dispositivo.',
    nonsupportato: 'Con il gestionale chiuso non arriva su questo browser (su iPhone: aggiungi l’app alla schermata Home).',
    negato: 'Notifiche bloccate nelle impostazioni del browser: arriva solo con il gestionale aperto.',
    errore: 'Con il gestionale chiuso non è ancora attivo: riprova più tardi (dettagli in Controllo).'}[pushStato];
  return t || 'Premi «Attiva notifiche» per riceverlo anche con il gestionale chiuso.';
}
/* apertura da una notifica: ?giorno=AAAA-MM-GG apre Assegna su quel giorno */
function apriGiorno(g){ if (role === 'lavoratore' || !/^\d{4}-\d{2}-\d{2}$/.test(g || '')) return; notifToggle(false); setDate(g); go('assegna'); }
function apriGiornoDaLink(){
  let g = '', a = ''; try { const u = new URLSearchParams(location.search); g = u.get('giorno') || ''; a = u.get('apri') || ''; } catch(e){}
  if (!g && !a) return; try { history.replaceState(null, '', location.pathname); } catch(e){}
  if (a === 'rimanda') rimApri(); else apriGiorno(g);
}
if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', ev => { const d = ev.data || {}; if (d.tipo === 'apri-giorno' && authState === 'ready') apriGiorno(d.giorno); if (d.tipo === 'apri-rimanda' && authState === 'ready') rimApri(); });
/* giorni da ricordare: domani; se è sabato o domenica si arriva fino al primo giorno feriale (venerdì → sabato, domenica, lunedì) */
function promGiorni(oggi){
  const out = []; let d = oggi;
  for (let i = 0; i < 4; i++) { d = shift(d, 1); out.push(d); const w = parseISO(d).getDay(); if (w !== 0 && w !== 6) break; }
  return out;
}
function promEvento(){
  if (role === 'lavoratore') return null;
  const ore = promOre(), now = new Date(), h = ore.filter(x => now.getHours() >= x).pop();
  if (h === undefined) return null;
  const oggi = todayISO(), giorni = promGiorni(oggi);
  const conta = g => { const l = jobs.filter(j => j.data === g && !isClosed(stOf(j)));
    return {g, n: l.length, m: l.filter(j => fasciaOf(j) === 'mattina').length, p: l.filter(j => fasciaOf(j) === 'pomeriggio').length, a: l.filter(j => !j.workerId).length}; };
  const dati = giorni.map(conta).filter((x, i, a) => x.n || i === a.length - 1);
  const tot = dati.reduce((s, x) => s + x.n, 0), nomeG = g => parseISO(g).toLocaleDateString('it-IT', {weekday: 'long', day: 'numeric'});
  const riga = x => { if (!x.n) return 'nessun appuntamento'; const s = x.n - x.m - x.p, parti = [];
    if (x.m) parti.push('mattina ' + x.m); if (x.p) parti.push('pomeriggio ' + x.p); if (s) parti.push('senza fascia ' + s);
    return parti.join(' · ') + (x.a ? ' · ⚠ ' + x.a + ' da assegnare' : ''); };
  const quando = dati.length === 1 && dati[0].g === giorni[0] ? 'domani, ' + nomeG(dati[0].g) : dati.map(x => nomeG(x.g)).join(' e ');
  const t = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h).toISOString();
  return {id: 'p-' + oggi + '-' + h, t, kind: 'remind', day: dati[0].g, tag: 'promemoria-' + oggi,
    title: tot ? 'Appuntamenti di ' + quando + ': ' + tot : 'Nessun appuntamento ' + (dati.length === 1 && dati[0].g === giorni[0] ? 'domani' : quando),
    body: dati.length === 1 ? cap(riga(dati[0])) : dati.map(x => cap(nomeG(x.g)) + ': ' + riga(x)).join(' — ')};
}
function notifEvents(){
  if (authState !== 'ready') return [];
  const ev = [], wById = workerMap(), now = Date.now(), since = now - 7 * 864e5, ok = t => t && Date.parse(t) > since;
  const what = j => (j.tipo || 'Intervento') + ' · ' + (j.cliente || '');
  if (role === 'lavoratore') {
    jobs.forEach(j => { if (ok(j.assegnatoIl)) ev.push({id: 'a-' + j.id + '-' + j.assegnatoIl, t: j.assegnatoIl, kind: 'assign', job: j.id,
      title: 'Nuovo intervento assegnato', body: what(j) + ' · ' + fmtShort(j.data) + (fasciaOf(j) ? ', ' + fasciaLabel(j).toLowerCase() : '')}); });
    avvisiW.forEach(a => { if (a && ok(a.il)) ev.push({id: 'v-' + a.id + '-' + a.il, t: a.il, kind: 'rimandato', job: '', title: 'Intervento rimandato dall’ufficio', body: String(a.testo || '') + ' — non è più nella tua lista'}); });
  } else {
    jobs.forEach(j => {
      const w = wById[j.workerId], wn = w ? w.nome : 'Lavoratore', st = stOf(j);
      if (ok(j.inizioIl)) ev.push({id: 's-' + j.id + '-' + j.inizioIl, t: j.inizioIl, kind: 'start', job: j.id, title: wn + ' ha iniziato', body: what(j)});
      if (isClosed(st) && j.esitoDa === 'lavoratore' && ok(j.esitoIl)) ev.push({id: 'e-' + j.id + '-' + j.esitoIl, t: j.esitoIl, kind: st, job: j.id,
        title: st === 'fatto' ? wn + ': intervento fatto' : st === 'da_completare' ? wn + ': intervento DA COMPLETARE (bisogna tornare)' : wn + ': intervento NON fatto', body: what(j) + (st === 'non_fatto' && j.causale ? ' — Motivo: ' + j.causale : '')});
      /* chiuso da titolare o ufficio: lo sanno gli altri (titolare ↔ ufficio), non chi l'ha chiuso */
      if (isClosed(st) && (j.esitoDa === 'titolare' || j.esitoDa === 'ufficio') && j.esitoUid && me && j.esitoUid !== me.uid && ok(j.esitoIl)) {
        const chi = j.esitoDa === 'titolare' ? 'Titolare' : 'Ufficio';
        ev.push({id: 'e-' + j.id + '-' + j.esitoIl, t: j.esitoIl, kind: st, job: j.id,
          title: chi + ': ' + (st === 'fatto' ? 'intervento fatto' : st === 'da_completare' ? 'intervento DA COMPLETARE' : 'intervento NON fatto'),
          body: what(j) + (w ? ' · ' + wn : '') + (st === 'non_fatto' && j.causale ? ' — Motivo: ' + j.causale : '')});
      }
      if (st === 'in_corso' && j.inizioIl) { const due = Date.parse(j.inizioIl) + durOf(j) * 90000;
        if (due < now && due > since) ev.push({id: 'l-' + j.id + '-' + j.inizioIl, t: new Date(due).toISOString(), kind: 'late', job: j.id,
          title: 'In corso da più del previsto', body: wn + ' · ' + what(j) + ' (previsto ' + fmtDur(durOf(j)) + ')'}); }
    });
    const pr = promEvento(); if (pr) ev.push(pr);
    const rv = rimEvento(); if (rv) ev.push(rv);
  }
  return ev.sort((a, b) => a.t < b.t ? 1 : -1).slice(0, 60);
}
const seenKey = () => 'gestionale-notif-seen-' + (me ? me.uid : '');
/* letto / non letto: salvato sull'utente online (notifLette/{uid}) e in copia su questo dispositivo */
let nlRemote = null, nlOff = false, nlTimer = null;
const nlKey = () => 'gestionale-notif-lette-' + (me ? me.uid : '');
function nlState(){
  let loc = null; try { loc = JSON.parse(lsGet(nlKey()) || 'null'); } catch(e){}
  const a = nlRemote || {}, b = loc || {fino: lsGet(seenKey()), ids: []};
  const fa = String(a.fino || ''), fb2 = String(b.fino || '');
  return {fino: fa > fb2 ? fa : fb2, ids: new Set([].concat(a.ids || [], b.ids || []))};
}
const isLetta = (e, st) => e.t <= st.fino || st.ids.has(e.id);
function nlSave(st){
  const live = new Set(notifEvents().map(e => e.id));
  const o = {fino: st.fino, ids: [...st.ids].filter(i => live.has(i)).slice(-300), agg: new Date().toISOString()};
  lsSet(nlKey(), JSON.stringify(o));
  nlRemote = Object.assign({}, nlRemote || {}, o);
  if (nlOff || !usingDb || !me) return;
  clearTimeout(nlTimer);
  nlTimer = setTimeout(() => { fb.setDoc(fb.doc(fb.db, 'notifLette', me.uid), o).catch(err => { if (err && err.code === 'permission-denied') { nlOff = true; if (notifOpen) renderNotif(); } }); }, 600);
}
function nlMark(ids){ const st = nlState(); ids.forEach(i => i && st.ids.add(i)); nlSave(st); updateBell(); }
function nlMarkAll(){ const st = nlState(), ev = notifEvents(), now = new Date().toISOString(), top = ev.length && ev[0].t > now ? ev[0].t : now; st.fino = top; st.ids = new Set(); nlSave(st); updateBell(); }
function updateBell(){
  const b = $('#bellBtn'); if (!b) return;
  b.hidden = authState !== 'ready';
  if (b.hidden) return;
  const st = nlState(), n = notifEvents().filter(e => !isLetta(e, st)).length;
  const badge = $('#bellN'); badge.hidden = !n; badge.textContent = n > 9 ? '9+' : String(n);
  b.setAttribute('aria-label', n ? 'Notifiche: ' + n + ' nuove' : 'Notifiche');
  if (notifOpen) renderNotif();
}
function notifToggle(force){
  notifOpen = force === undefined ? !notifOpen : !!force;
  let p = $('#npanel');
  if (!p) { if (!notifOpen) return; p = document.createElement('div'); p.id = 'npanel'; p.className = 'npanel'; document.body.appendChild(p); }
  p.hidden = !notifOpen;
  if (notifOpen) renderNotif();
}
function renderNotif(){
  const p = $('#npanel'); if (!p) return;
  const ev = notifEvents(), st = nlState();
  const can = 'Notification' in window, perm = can ? Notification.permission : 'unsupported';
  const icoOf = {rimanda: 'calendar', rimandato: 'calendar', remind: 'calendar', assign: 'plus', start: 'clock', fatto: 'check', da_completare: 'calendar', non_fatto: 'x', late: 'alert'};
  const n = ev.filter(e => !isLetta(e, st)).length;
  const oggi = new Date().toDateString(), ieri = new Date(Date.now() - 864e5).toDateString();
  const grp = t => { const d = new Date(t).toDateString(); return d === oggi ? 'Oggi' : d === ieri ? 'Ieri' : 'Questa settimana'; };
  let last = '', list = '';
  ev.forEach(e => { const g = grp(e.t); if (g !== last) { list += `<div class="np-sec">${g}</div>`; last = g; }
    const u = !isLetta(e, st);
    list += `<button class="np-item k-${e.kind} ${u ? 'unread' : 'read'}" data-act="notif-go" data-id="${esc(e.job || '')}"${e.day ? ` data-day="${esc(e.day)}"` : ''}${e.rim ? ' data-rim="1"' : ''} data-nid="${esc(e.id)}"${u ? ' aria-label="Non letta: ' + esc(e.title) + '"' : ''}>
        <span class="np-ico">${ic(icoOf[e.kind] || 'alert', 16)}</span><span class="np-txt"><strong>${esc(e.title)}</strong><span>${esc(e.body)}</span><small>${esc(whenTxt(e.t))}</small></span></button>`; });
  p.innerHTML = `<div class="np-head"><h2>Notifiche${n ? `<span class="np-count">${n > 99 ? '99+' : n} ${n === 1 ? 'nuova' : 'nuove'}</span>` : ''}</h2><button class="icon-btn" data-act="notif-close" aria-label="Chiudi">${ic('x', 20)}</button></div>
    ${ev.length ? `<div class="np-tools"><span>${n ? 'Tocca una notifica per aprirla e segnarla come letta' : 'Nessuna notifica da leggere'}</span><button class="np-all" data-act="notif-all"${n ? '' : ' disabled'}>${ic('check', 15)}Segna tutte come lette</button></div>` : ''}
    ${can && perm !== 'granted' ? `<div class="np-perm">${perm === 'denied' ? 'Le notifiche sul telefono sono bloccate: riattivale dalle impostazioni del browser per questo sito.' : 'Ricevi gli avvisi anche come notifiche del telefono.'}
      ${perm !== 'denied' ? `<button class="btn small primary" data-act="notif-perm">Attiva notifiche</button>` : ''}</div>` : ''}
    ${role !== 'lavoratore' ? (() => { const o = promOre(); return `<div class="np-prom"><span>${ic('calendar', 15)}Promemoria appuntamenti di domani alle</span><div class="np-ore">${PROM_ORE.map(h => `<button class="${o.includes(h) ? 'on' : ''}" data-act="prom-ora" data-h="${h}" aria-pressed="${o.includes(h)}">${h}:00</button>`).join('')}</div><small>${o.length ? 'Puoi sceglierne più di uno. Vale per questo dispositivo.' : 'Promemoria spento: tocca un orario per attivarlo.'}</small>${o.length ? `<small class="np-push ${pushStato === 'attivo' ? 'ok' : ''}">${esc(pushRiga())}</small>` : ''}</div>`; })() : ''}
    ${role !== 'lavoratore' ? (() => { const o = rimOre(); return `<div class="np-prom"><span>${ic('calendar', 15)}Interventi di oggi non fatti: avviso alle</span><div class="np-ore">${RIM_ORE.map(h => `<button class="${o.includes(h) ? 'on' : ''}" data-act="rim-ora" data-h="${h}" aria-pressed="${o.includes(h)}">${h}:00</button>`).join('')}</div><small>${o.length ? 'Dall’avviso li rimandi in «Da programmare» con un tocco.' : 'Avviso spento.'} <button class="linkbtn" data-act="rim-apri">Apri ora l’elenco</button></small></div>`; })() : ''}
    ${ev.length ? `<div class="np-list">${list}</div><div class="np-foot">${nlOff ? '<i class="loc"></i>Letto e non letto salvati solo su questo dispositivo' : '<i></i>Letto e non letto allineati su computer e telefono'}</div>`
      : `<p class="muted" style="padding:16px">${role === 'lavoratore' ? 'Qui trovi gli interventi che ti vengono assegnati.' : 'Qui trovi gli interventi iniziati, chiusi o non fatti dai lavoratori e quelli in ritardo.'}</p>`}`;
}
async function notifAskPerm(){
  try { await Notification.requestPermission(); } catch(e){}
  renderNotif();
  if ('Notification' in window && Notification.permission === 'granted') { sysNotify({id: 'test', title: 'Notifiche attive', body: 'Riceverai qui gli avvisi del gestionale.'}); pushSync(true); }
}
async function sysNotify(e){
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const opt = {body: e.body, tag: e.tag || e.id, icon: 'icon-192.png', badge: 'icon-192.png', data: {url: APP_URL}};
  try { const reg = navigator.serviceWorker && await navigator.serviceWorker.getRegistration(); if (reg) { await reg.showNotification(e.title, opt); return; } } catch(x){}
  try { new Notification(e.title, opt); } catch(x){}
}
function notifyCheck(){
  if (!me || authState !== 'ready') { updateBell(); return; }
  const key = 'gestionale-notif-sys-' + me.uid, last = lsGet(key), ev = notifEvents();
  if (!last) { lsSet(key, ev.length ? ev[0].t : new Date().toISOString()); updateBell(); return; }
  const fresh = ev.filter(e => e.t > last && Date.now() - Date.parse(e.t) < 6 * 3600e3).reverse();
  if (fresh.length) {
    lsSet(key, fresh[fresh.length - 1].t);
    if (document.visibilityState === 'visible') { const e = fresh[fresh.length - 1]; toast(e.title + ': ' + e.body); }
    else fresh.slice(-5).forEach(sysNotify);
  }
  updateBell();
}
setInterval(() => { if (authState === 'ready') notifyCheck(); }, 60000);
document.addEventListener('focusin', scanStateUpd); document.addEventListener('focusout', () => setTimeout(scanStateUpd, 0));
document.addEventListener('keydown', e => { if (e.key === 'Escape' && artId) { artId = null; renderArt(); }
  if (e.key === 'Enter' && e.target && e.target.id === 'catQta') { e.preventDefault(); catCarica(catLoad, e.target.value); }
  if (e.target && e.target.id === 'flyQ') flyKey(e);
  if (e.target && e.target.id === 'scaQ') scaKey(e);
  if (e.key === 'Enter' && e.target && (e.target.id === 'scaRif' || e.target.id === 'scaNota')) { e.preventDefault(); scaCampi(); const i = $('#scaIn'); if (i) i.focus(); }
  if (e.key === 'Enter' && e.target && (e.target.id === 'flyD' || e.target.id === 'flyC')) { e.preventDefault(); flyNuovo(); }
  if (e.key === 'Enter' && e.target && e.target.id === 'carBolla') { e.preventDefault(); e.target.blur(); flyBack(); }
  if (e.key === 'Enter' && e.target && e.target.dataset && e.target.dataset.matq) { e.preventDefault(); matQuick(e.target.dataset.matq, e.target.value); } });
document.addEventListener('click', e => { if (notifOpen && !e.target.closest('#npanel') && !e.target.closest('#bellBtn')) notifToggle(false); }, true);

