// Testo del promemoria "appuntamenti di domani": stessa regola del gestionale (promEvento / promGiorni in index.html).
const CHIUSI = new Set(['fatto', 'non_fatto', 'da_completare']);
const pad = n => String(n).padStart(2, '0');
const parse = g => { const [y, m, d] = g.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d, 12)); };
const iso = dt => dt.getUTCFullYear() + '-' + pad(dt.getUTCMonth() + 1) + '-' + pad(dt.getUTCDate());
const shift = (g, n) => { const dt = parse(g); dt.setUTCDate(dt.getUTCDate() + n); return iso(dt); };
const cap = s => s ? s[0].toUpperCase() + s.slice(1) : s;
const toMin = s => { const [h, m] = String(s).split(':').map(Number); return h * 60 + m; };
export function fasciaOf(j){
  if (j.fascia === 'mattina' || j.fascia === 'pomeriggio') return j.fascia;
  if (j.ora && /^\d{1,2}:\d{2}$/.test(String(j.ora))) return toMin(j.ora) < 13 * 60 ? 'mattina' : 'pomeriggio';
  return '';
}
/* domani; se è sabato o domenica si arriva fino al primo giorno feriale */
export function giorniDa(oggi){
  const out = []; let d = oggi;
  for (let i = 0; i < 4; i++) { d = shift(d, 1); out.push(d); const w = parse(d).getUTCDay(); if (w !== 0 && w !== 6) break; }
  return out;
}
/* data e ora di Roma di un istante */
export function romaDi(dt){
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23'})
    .formatToParts(dt).map(x => [x.type, x.value]));
  return {giorno: p.year + '-' + p.month + '-' + p.day, ora: Number(p.hour)};
}
export function componi(jobs, oggi){
  const giorni = giorniDa(oggi);
  const nomeG = g => parse(g).toLocaleDateString('it-IT', {weekday: 'long', day: 'numeric', timeZone: 'UTC'});
  const conta = g => { const l = jobs.filter(j => j.data === g && !j.rip && !j.mul && !CHIUSI.has(j.stato || 'da_fare'));
    return {g, n: l.length, m: l.filter(j => fasciaOf(j) === 'mattina').length, p: l.filter(j => fasciaOf(j) === 'pomeriggio').length, a: l.filter(j => !j.workerId).length}; };
  const dati = giorni.map(conta).filter((x, i, a) => x.n || i === a.length - 1);
  const tot = dati.reduce((s, x) => s + x.n, 0);
  const riga = x => { if (!x.n) return 'nessun appuntamento'; const s = x.n - x.m - x.p, parti = [];
    if (x.m) parti.push('mattina ' + x.m); if (x.p) parti.push('pomeriggio ' + x.p); if (s) parti.push('senza fascia ' + s);
    return parti.join(' · ') + (x.a ? ' · ⚠ ' + x.a + ' da assegnare' : ''); };
  const soloDomani = dati.length === 1 && dati[0].g === giorni[0];
  const quando = soloDomani ? 'domani, ' + nomeG(dati[0].g) : dati.map(x => nomeG(x.g)).join(' e ');
  return {giorni, giorno: dati[0].g, tag: 'promemoria-' + oggi,
    title: tot ? 'Appuntamenti di ' + quando + ': ' + tot : 'Nessun appuntamento ' + (soloDomani ? 'domani' : quando),
    body: dati.length === 1 ? cap(riga(dati[0])) : dati.map(x => cap(nomeG(x.g)) + ': ' + riga(x)).join(' — ')};
}

/* «Rimanda i non fatti»: interventi di oggi ancora da fare (uguale a rimTesto in index.html, che però conta anche i giorni scorsi) */
export function componiRimanda(jobs, oggi){
  const o = jobs.filter(j => j.data === oggi && (j.stato || 'da_fare') === 'da_fare' && !j.rip && !j.mul)
    .sort((a, b) => (a.cliente || '').localeCompare(b.cliente || ''));
  if (!o.length) return null;
  const nomi = o.slice(0, 3).map(j => j.cliente || j.tipo || 'Intervento'), resto = o.length - nomi.length;
  return {title: o.length === 1 ? '1 intervento di oggi ancora da fare' : o.length + ' interventi di oggi ancora da fare',
    body: nomi.join(', ') + (resto > 0 ? ' e altri ' + resto : '') + ' — tocca per rimandarli in «Da programmare»',
    tag: 'rimanda-' + oggi, apri: 'rimanda', giorno: ''};
}
