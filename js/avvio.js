/* Avvio: menu laterale e barra in basso, partenza dell'app, app installabile (va caricato per ultimo). */
'use strict';
/* Babbo Natale nel menu laterale (v81): a tempo, sparisce da solo il 6 gennaio 2027 alle 23:59 */
const NATALE_FINE = new Date(2027, 0, 6, 23, 59).getTime();
const nataleOn = () => Date.now() < NATALE_FINE;
const BABBO_NATALE = `<span class="sb-natale" role="img" aria-label="Buon Natale"></span>`;   // v83: immagine 3D fatta con Blender (babbo-natale.webp)
/* ---------- menu laterale (computer) e barra in basso (telefono) ---------- */
/* Il menu originale #menu resta la fonte: qui lo si ricopia in due forme. */
const SHELL_GROUPS = [
  ['Giornata', ['oggi', 'fur-open', 'panoramica', 'carica', 'assegna']],
  ['Officina', ['riparazioni', 'rip-open', 'centraline', 'impianti', 'muletti']],
  ['Ufficio', ['anagrafica', 'codici', 'prefat', 'magazzino']],
  ['Gestione', ['lavoratori', 'utenti', 'manuali', 'man-open', 'controllo']]
];
const TAB_LABEL = {panoramica: 'Oggi', carica: 'Carica', assegna: 'Assegna', archivio: 'Cerca', oggi: 'Interventi', 'man-open': 'Manuali', 'rip-open': 'Motori', 'fur-open': 'Furgone'};
const shellKey = b => b.dataset.view || b.dataset.act;
let moreOpen = false;
function shellIni(){
  if (myNome) { const p = myNome.split(/\s+/); return (p.length > 1 ? p[0][0] + p[p.length - 1][0] : p[0].slice(0, 2)).toUpperCase(); }
  const e = (me && me.email) || '';
  const parts = e.split('@')[0].split(/[._\-\s]+/).filter(Boolean);
  const t = parts.length > 1 ? parts[0][0] + parts[1][0] : (parts[0] || '?').replace(/\d+/g, '').slice(0, 2);
  return (t || '?').toUpperCase();
}
function shellCopy(b, opts){
  const n = document.createElement('button');
  n.type = 'button';
  for (const k in b.dataset) n.dataset[k] = b.dataset[k];
  n.setAttribute('aria-selected', b.getAttribute('aria-selected') === 'true' ? 'true' : 'false');
  const svg = b.querySelector('svg'), pill = b.querySelector('.pill');
  const label = [...b.childNodes].filter(x => x.nodeType === 3).map(x => x.textContent).join('').trim();
  if (opts === 'tab') {
    const k = shellKey(b);
    const s = svg ? svg.outerHTML.replace(/width="\d+" height="\d+"/, 'width="22" height="22"') : '';
    n.innerHTML = (k === 'carica' ? `<span class="cir">${s}</span>` : s) + `<span class="tbt">${esc(TAB_LABEL[k] || label)}</span>` + (pill && k !== 'carica' ? `<span class="tb-n${pill.classList.contains('warn') ? ' warn' : ''}">${esc(pill.textContent)}</span>` : '');
    if (k === 'carica') n.classList.add('tb-plus');
  } else {
    n.innerHTML = (svg ? svg.outerHTML : '') + `<span>${esc(label)}</span>` + [...b.querySelectorAll('.pill')].map(x => x.outerHTML).join('');
  }
  return n;
}
function shellGroups(btns, skip){
  const used = new Set(skip || []), out = [];
  SHELL_GROUPS.forEach(([g, keys]) => {
    const l = keys.map(k => btns.find(b => shellKey(b) === k)).filter(b => b && !used.has(shellKey(b)));
    l.forEach(b => used.add(shellKey(b)));
    if (l.length) out.push([g, l]);
  });
  const rest = btns.filter(b => !used.has(shellKey(b)));
  if (rest.length) out.push(['Altro', rest]);
  return out;
}
function shellSync(){
  const menu = $('#menu'); if (!menu) return;
  const btns = [...menu.querySelectorAll('button')];
  const on = btns.length > 0;
  document.body.classList.toggle('shell', on);
  const av = $('#avatarBtn'); if (av) av.hidden = !on;
  let side = $('#side'), tab = $('#tabbar');
  if (!on) { if (side) side.innerHTML = ''; if (tab) tab.innerHTML = ''; moreClose(); return; }
  if (!side) { side = document.createElement('aside'); side.id = 'side'; side.setAttribute('aria-label', 'Menu principale'); document.body.appendChild(side); }
  if (!tab) { tab = document.createElement('nav'); tab.id = 'tabbar'; tab.setAttribute('aria-label', 'Menu rapido'); document.body.appendChild(tab); }
  const hasFind = btns.some(b => shellKey(b) === 'archivio');
  const hs = $('#hsearch'); if (hs) hs.hidden = !hasFind;
  const ini = shellIni(), rl = ROLE_LABEL[role] || '';
  $('#avatarIni').textContent = ini;
  const sy = $('#sync'); $('#avatarDot').dataset.s = sy ? sy.dataset.s : '';
  // computer: menu laterale con gruppi (il Finder è la barra di ricerca)
  const nav = document.createElement('nav');
  shellGroups(btns.filter(b => !hasFind || shellKey(b) !== 'archivio')).forEach(([g, l]) => {
    const h = document.createElement('h6'); h.textContent = g; nav.appendChild(h);
    l.forEach(b => nav.appendChild(shellCopy(b)));
  });
  side.innerHTML = `<div class="sb-brand"><img alt="" src="${LOGO_MARK}"><div><b>EFFEBI</b><small>Gestionale</small></div>${nataleOn() ? BABBO_NATALE : ''}</div>`;
  side.appendChild(nav);
  side.insertAdjacentHTML('beforeend', `<div class="sb-foot"><span class="shav">${esc(ini)}</span><div class="who">${myNome ? `<span class="who-n">${esc(myNome)}</span>` : esc(rl)}<small>${esc(myNome ? rl : chiSono())}</small></div><button data-act="logout" title="Esci">${ic('logout', 15)}Esci</button></div>`);
  // telefono: 4 voci principali + Altro
  const pick = hasFind ? ['panoramica', 'assegna', 'carica', 'archivio'] : btns.map(shellKey).slice(0, 4);
  const main = pick.map(k => btns.find(b => shellKey(b) === k)).filter(Boolean);
  if (main.length < 2) main.splice(0, main.length, ...btns.slice(0, 4));
  if (main.length > 4) main.length = 4;
  tab.innerHTML = '';
  main.forEach(b => tab.appendChild(shellCopy(b, 'tab')));
  const keys = new Set(main.map(shellKey));
  const otherSel = btns.some(b => !keys.has(shellKey(b)) && b.getAttribute('aria-selected') === 'true');
  tab.insertAdjacentHTML('beforeend', `<button type="button" data-act="shell-more" aria-selected="${otherSel}">${ic('more', 22)}<span class="tbt">Altro</span></button>`);
  if (moreOpen) moreRender();
}
function moreRender(){
  let o = $('#moresheet');
  if (!o) { o = document.createElement('div'); o.id = 'moresheet'; o.className = 'moresheet'; document.body.appendChild(o);
    o.addEventListener('click', e => { if (e.target === o || e.target.closest('[data-act]')) setTimeout(moreClose, 0); }); }
  const btns = [...$('#menu').querySelectorAll('button')];
  const tabKeys = new Set([...document.querySelectorAll('#tabbar button')].map(b => b.dataset.view || b.dataset.act));
  const inst = $('#installBtn'), dark = document.documentElement.dataset.theme === 'dark';
  o.innerHTML = `<div class="sh" role="dialog" aria-modal="true" aria-label="Altre voci"><div class="grab"></div>
    <div class="prof"><span class="shav">${esc(shellIni())}</span><div class="who"><b>${esc(myNome || ROLE_LABEL[role] || '')}</b><small>${myNome ? esc(ROLE_LABEL[role] || '') + ' · ' : ''}${esc({online: 'Online', local: 'Senza rete'}[($('#sync') || {dataset: {}}).dataset.s] || 'Collegamento…')}${myNome ? '' : ' · ' + esc(chiSono())}</small></div>
    <div class="acts">${inst && !inst.hidden ? '<button class="btn small" data-act="shell-install">Installa app</button>' : ''}<button class="btn small" data-act="theme">${ic(dark ? 'sun' : 'moon', 16)}${dark ? 'Tema chiaro' : 'Tema scuro'}</button><button class="btn small" data-act="lettura">${ic('bookopen', 16)}Lettura: ${READ_NOMI[readLevel()]}</button><button class="btn small" data-act="logout">${ic('logout', 16)}Esci</button></div></div></div>`;
  const sh = o.firstElementChild;
  shellGroups(btns, [...tabKeys]).forEach(([g, l]) => {
    sh.insertAdjacentHTML('beforeend', `<h6>${esc(g)}</h6>`);
    const grid = document.createElement('div'); grid.className = 'g';
    l.forEach(b => grid.appendChild(shellCopy(b)));
    sh.appendChild(grid);
  });
  o.hidden = false;
}
function moreClose(){ moreOpen = false; const o = $('#moresheet'); if (o) o.hidden = true; }
document.addEventListener('click', e => {
  const t = e.target.closest('[data-act]'); if (!t) return;
  if (t.dataset.act === 'shell-more') { moreOpen = true; moreRender(); }
  else if (t.dataset.act === 'shell-install') { const b = $('#installBtn'); if (b) b.click(); }
  if (t.closest('#tabbar') && t.dataset.view === 'archivio') setTimeout(() => { const q = document.querySelector('[data-flt="q"]'); if (q) q.focus(); }, 60);
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && moreOpen) moreClose();
  if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K')) { const i = $('#hsearchIn'); if (i && !$('#hsearch').hidden && i.offsetParent) { e.preventDefault(); i.focus(); i.select(); } }
});
(() => {
  const i = $('#hsearchIn'); if (!i) return;
  $('#hsearch').querySelector('.hs-ic').innerHTML = ic('search', 18);
  i.addEventListener('input', () => {
    flt.q = i.value;
    if (view !== 'archivio') { go('archivio'); i.focus(); }
    else { const q = document.querySelector('[data-flt="q"]'); if (q) q.value = i.value; refreshArchivio(); }
  });
  i.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); if (view !== 'archivio') go('archivio'); } });
  new MutationObserver(() => { clearTimeout(shellSync.t); shellSync.t = setTimeout(shellSync, 0); })
    .observe($('#menu'), {childList: true, subtree: true, attributes: true, attributeFilter: ['aria-selected']});
  new MutationObserver(() => { const d = $('#avatarDot'), s = $('#sync'); if (d && s) d.dataset.s = s.dataset.s; })
    .observe($('#sync'), {attributes: true, childList: true, characterData: true, subtree: true});
})();

/* ---------- avvio ---------- */
$('#mark').innerHTML = '<img alt="" src="' + LOGO_MARK + '">';
$('#bellIc').innerHTML = ic('bell', 20);
let savedTheme = null;
try { savedTheme = localStorage.getItem(THEME_KEY); } catch(e){}
applyTheme(savedTheme);
applyRead();
invLoad();
render();
bootFirebase();

/* ---------- app installabile (Android) ---------- */
(() => {
  let ev = null; const b = document.getElementById('installBtn'); if (!b) return;
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); ev = e; b.hidden = false; });
  b.addEventListener('click', async () => { if (!ev) return; b.hidden = true; ev.prompt(); try { await ev.userChoice; } catch(e){} ev = null; });
  window.addEventListener('appinstalled', () => { b.hidden = true; ev = null; });
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => {}); });
  }
})();

/* app lasciata aperta di notte (v73): se si stava guardando «oggi» e il giorno è cambiato, si passa al nuovo oggi. Non durante
   una chiusura a passi, con un modulo o una scheda aperta, mentre si scrive, né se era stato scelto un altro giorno. */
let oggiVisto = todayISO();
function giornoNuovo(){
  const t = todayISO(); if (t === oggiVisto) return;
  if (date !== oggiVisto) { oggiVisto = t; return; }   // si guardava un altro giorno: resta quello
  const a = document.activeElement;
  if (cp || closeId || wOpenId || furSheet || impFormD || rimOpen || stp || editingJobId || draftJob || cliFormOpen || (view === 'carica' && $('#jobForm')) ||
      (a && /^(SELECT|INPUT|TEXTAREA)$/.test(a.tagName) && a.id !== 'ripSearch' && a.id !== 'cenSearch')) return;   // si riprova al prossimo controllo
  oggiVisto = t; date = t;
  render();
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') giornoNuovo(); });
window.addEventListener('focus', giornoNuovo);
window.addEventListener('pageshow', giornoNuovo);

/* aggiorna ritardi e linea dell'ora ogni minuto, senza disturbare chi sta scrivendo */
setInterval(() => {
  giornoNuovo();
  if (!nataleOn()) document.querySelectorAll('.sb-natale').forEach(e => e.remove());
  const a = document.activeElement;
  if (a && /^(SELECT|INPUT|TEXTAREA)$/.test(a.tagName)) return;
  if (detailId) return;
  if (authState === 'ready' && (view === 'panoramica' || view === 'assegna')) render();
}, 60000);
