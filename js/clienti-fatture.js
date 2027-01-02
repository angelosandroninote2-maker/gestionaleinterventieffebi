/* Clienti e fatture: importi, clienti e dati azienda, PDF della pre-fattura, Anagrafica, Pre-fatturazione. */
'use strict';
/* ---------- importi, clienti e dati azienda ---------- */
const round2 = n => Math.round((Number(n) || 0) * 100) / 100;
const NUM2 = new Intl.NumberFormat('it-IT', {minimumFractionDigits: 2, maximumFractionDigits: 2});
const fmtNum = n => NUM2.format(round2(n));
const fmtEur = n => fmtNum(n) + ' €';
const prezzoOf = nome => {
  const t = getTipi().find(x => x.nome === nome);
  if (!t) return 0;
  if (t.prezzo !== undefined && t.prezzo !== '' && t.prezzo !== null) return round2(t.prezzo);
  const d = TIPI_DEFAULT.find(x => x.id === t.id);
  return d ? d.prezzo : 0;
};
const importoOf = j => (j.importo !== undefined && j.importo !== null && j.importo !== '') ? round2(j.importo) : prezzoOf(j.tipo);
const isSoc = c => !!c && (c.tipo === 'azienda' || c.tipo === 'condominio');
const nomeCliente = c => !c ? '' : (isSoc(c) ? (c.ragione || '') : [c.nome, c.cognome].filter(Boolean).join(' '));
const TIPO_LABEL = {privato: 'Privato', azienda: 'Azienda', condominio: 'Condominio'};
const tipoLabel = c => TIPO_LABEL[(c && c.tipo) || 'privato'] || 'Privato';
const intestazioneCondo = c => (c.intestazione || '').trim() || (c.ragione || '') + (c.ammNome ? ' c/o ' + c.ammNome : '');
/* amministratori già usati negli altri condomini (per non riscriverli) */
function amministratori(){
  const m = new Map();
  clienti.filter(c => c.tipo === 'condominio' && c.ammNome).forEach(c => { const k = norm(c.ammNome); const o = m.get(k) || {nome: c.ammNome, n: 0}; o.n++;
    ['ammTel', 'ammCell', 'ammEmail', 'ammPec', 'ammIndirizzo'].forEach(f => { if (c[f] && !o[f]) o[f] = c[f]; }); m.set(k, o); });
  return [...m.values()].sort((a, b) => a.nome.localeCompare(b.nome));
}
const oggiISO = () => todayISO();
function manutStato(c){   // impianto attivo con la manutenzione più vicina (tutti i tipi di cliente; prossima = impProssima in js/impianti.js)
  const l = (c.impianti || []).map(impPulito).filter(i => i && i.stato === 'attivo' && impProssima(i)).map(i => ({i, p: impProssima(i)})).sort((a, b) => a.p < b.p ? -1 : 1);
  if (!l.length) return null;
  const d = l[0].p, oggi = oggiISO(), tra30 = iso(new Date(Date.now() + 30 * 864e5));
  return {data: d, imp: l[0].i, scaduta: d < oggi, vicina: d >= oggi && d <= tra30};
}
const clienteById = id => clienti.find(c => c.id === id) || null;
/* nome → cliente: senza maiuscole, accenti e spazi doppi («Mario  Rossi» = «mario rossi») */
const nomeNorm = s => norm(String(s == null ? '' : s)).replace(/\s+/g, ' ').trim();
const clienteByName = name => { const k = nomeNorm(name); return k ? (clienti.find(c => nomeNorm(nomeCliente(c)) === k) || null) : null; };
function indirizzoCliente(c){
  const loc = [c.cap, c.citta].filter(Boolean).join(' ') + (c.prov ? ' (' + c.prov + ')' : '');
  return [c.via, loc].filter(x => x && String(x).trim()).join(', ');
}
const billable = () => jobs.filter(j => stOf(j) === 'fatto' && !j.preFatturaId && j.prefat === true).concat(rips.concat(cens).filter(r => r.stato === 'fatto' && !r.preFatturaId && r.prefat === true));
const fattiDaMandare = () => jobs.filter(j => stOf(j) === 'fatto' && !j.preFatturaId && j.prefat !== true);
function setPrefat(id, on){
  const j = jobs.find(x => x.id === id); if (!j || !canWrite) return;
  if (on && stOf(j) !== 'fatto') { toast('Si possono mandare in pre-fatturazione solo gli interventi «Fatto».'); return; }
  if (j.preFatturaId) { toast('È già in una pre-fattura.'); return; }
  j.prefat = !!on; persist('interventi', j); render();
  toast(on ? 'Mandato in Pre-fatturazione.' : 'Tolto dalla Pre-fatturazione.', on ? 'Apri' : '', on ? () => go('prefat') : null);
}
const slug = s => norm(String(s || '')).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'cliente';
/* controlli "morbidi" sui dati fiscali: avvisano, non bloccano */
function pivaOk(v){
  if (!/^\d{11}$/.test(v)) return false;
  let s = 0;
  for (let i = 0; i < 10; i++) { let n = +v[i]; if (i % 2 === 1) { n *= 2; if (n > 9) n -= 9; } s += n; }
  return (10 - s % 10) % 10 === +v[10];
}
const cfOk = v => /^[A-Z]{6}\d{2}[A-Z]\d{2}[A-Z]\d{3}[A-Z]$/i.test(v) || /^\d{11}$/.test(v);
const mailOk = v => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
function clienteWarnings(o){
  const w = [];
  if (o.piva && !pivaOk(o.piva)) w.push('la partita IVA non risulta valida (11 cifre)');
  if (o.cf && !cfOk(o.cf)) w.push('il codice fiscale non ha il formato atteso');
  if (o.tipo === 'condominio' && o.cf && /^\d{11}$/.test(o.cf) && !pivaOk(o.cf)) w.push('il codice fiscale del condominio non risulta valido');
  if (o.ammPec && !mailOk(o.ammPec)) w.push('la PEC dell’amministratore non sembra valida');
  if (o.sdi && !/^[A-Z0-9]{7}$/i.test(o.sdi)) w.push('il codice destinatario ha 7 caratteri');
  if (o.pec && !mailOk(o.pec)) w.push('la PEC non sembra un indirizzo email');
  if (o.email && !mailOk(o.email)) w.push('l’email non sembra valida');
  return w;
}
function linkJobsByName(c){
  const k = nomeNorm(nomeCliente(c));
  let n = 0;
  if (!k) return 0;
  jobs.forEach(j => { if (!j.clienteId && nomeNorm(j.cliente) === k) { j.clienteId = c.id; persist('interventi', j); n++; } });
  return n;
}
function clientiOptions(){
  return clienti.slice().sort((a, b) => nomeCliente(a).localeCompare(nomeCliente(b)))
    .map(c => `<option value="${esc(nomeCliente(c))}" label="${tipoLabel(c)}"></option>`).join('');
}
function updateClienteLink(autofill){
  const inp = $('#fCliente'), hint = $('#cliHint'), f = $('#jobForm');
  if (!inp || !hint) return;
  impJobSel();   // tendine «Impianto del cliente» (js/impianti.js)
  { const aw = $('#ammWrap'); if (aw) aw.style.display = (/condomin/i.test(inp.value) || (clienteByName(inp.value) || {}).tipo === 'condominio') ? '' : 'none'; }
  if (!inp.value.trim()) { hint.textContent = ''; cliNuovoRender(); return; }
  const c = clienteByName(inp.value);
  if (c) {
    hint.textContent = tipoLabel(c) + ' in anagrafica' + (c.piva ? ' · P.IVA ' + c.piva : (c.cf ? ' · C.F. ' + c.cf : '')) + (c.tipo === 'condominio' && c.ammNome ? ' · Amm. ' + c.ammNome : '');
    if (autofill && f) {
      const tel = f.elements.telefono;
      const tc = c.tipo === 'condominio' ? (c.refTel || c.ammCell || c.ammTel) : c.telefono;
      if (tel && !tel.value.trim() && tc) tel.value = tc;
      { const am = f.elements.amministratore; if (am && !am.value.trim() && c.tipo === 'condominio' && c.ammNome) am.value = c.ammNome; }
      if (c.tipo === 'condominio') { const de = f.elements.descrizione; const info = [c.refNome ? 'Referente in loco: ' + c.refNome + (c.refTel ? ' ' + c.refTel : '') : '', c.accesso ? 'Accesso: ' + c.accesso : '', c.noteTecnico || ''].filter(Boolean).join('\n');
        if (de && !de.value.trim() && info) de.value = info; }
      const via = $('#fVia'), ind = indirizzoCliente(c);
      if (via && !via.value.trim() && ind) { via.value = ind; scheduleMaps(true); }
    }
  } else hint.textContent = cliNuovoOk() ? 'Non è in anagrafica.' : 'Non è in anagrafica: potrai inserirlo dal menu Anagrafica.';
  cliNuovoRender();
}
/* ---------- Carica lavori (v69): il cliente nuovo finisce anche in Anagrafica ---------- */
const CLI_PAROLE_AZ = ['SRL', 'SPA', 'SNC', 'SAS', 'SRLS', 'SOC', 'COOP', 'DITTA', 'SOCIETA'];
/* tipo proposto dal nome: {tipo, perche} (testo maiuscolo, senza accenti e senza punti: «S.r.l.» = SRL) */
function cliTipoProposto(nome){
  const u = ' ' + norm(nome).toUpperCase().replace(/\./g, '').replace(/[^A-Z0-9]+/g, ' ').trim() + ' ';
  if (u.includes('CONDOMINIO') || u.includes('CONDOM') || u.includes(' COND ')) return {tipo: 'condominio', perche: 'nel nome c’è «' + (u.includes('CONDOMINIO') ? 'CONDOMINIO' : u.includes('CONDOM') ? 'CONDOM' : 'COND') + '»'};
  const w = CLI_PAROLE_AZ.find(x => u.includes(' ' + x + ' '));
  if (w) return {tipo: 'azienda', perche: 'nel nome c’è «' + w + '»'};
  return {tipo: 'privato', perche: 'nel nome non c’è SRL, SPA, CONDOMINIO…'};
}
/* cliente già in anagrafica con un nome simile (al massimo 1, il più simile; solo con almeno 3 caratteri) */
function cliSimile(nome){
  const q = nomeNorm(nome); if (q.length < 3) return null;
  const qw = q.split(' ').filter(x => x.length >= 3);
  let best = null, bs = 0;
  clienti.forEach(c => {
    const n = nomeNorm(nomeCliente(c)); if (!n || n === q) return;
    let s = 0;
    if (n.length >= 3 && (n.includes(q) || q.includes(n))) s = 0.6 + 0.4 * Math.min(n.length, q.length) / Math.max(n.length, q.length);
    else if (qw.length) { const nw = n.split(' ').filter(x => x.length >= 3), com = qw.filter(x => nw.includes(x)).length; s = com ? com / Math.max(qw.length, nw.length) : 0; }
    if (s > bs) { bs = s; best = c; }
  });
  return bs >= 0.5 ? best : null;
}
/* il riquadro si mostra solo a titolare/ufficio, con l'anagrafica caricata (altrimenti si creerebbero doppioni) e un nome che non c'è */
function cliNuovoOk(){
  const inp = $('#fCliente');
  return !!inp && canWrite && (!usingDb || clientiLoaded) && !!inp.value.trim() && !clienteByName(inp.value);
}
function cliNuovoRender(){
  const box = $('#cliNuovo'), inp = $('#fCliente'); if (!box || !inp) return;
  if (!cliNuovoOk()) { box.hidden = true; box.innerHTML = ''; return; }
  const was = box.querySelector('input[name="cliAdd"]'), add = was ? was.checked : true, man = box.dataset.man === '1';
  const pr = cliTipoProposto(inp.value), tipo = man ? (box.querySelector('input[name="cliTipo"]') || {}).value || pr.tipo : pr.tipo;
  const sim = cliSimile(inp.value);
  box.innerHTML = `<label class="check cli-add"><input type="checkbox" name="cliAdd"${add ? ' checked' : ''}><span>Aggiungi anche in Anagrafica</span></label>
    <div class="cli-tipi" role="group" aria-label="Tipo di cliente">${['privato', 'azienda', 'condominio'].map(t => `<button type="button" class="lab-pill" data-act="cli-nuovo-tipo" data-t="${t}" aria-pressed="${t === tipo}">${TIPO_LABEL[t]}</button>`).join('')}</div>
    <input type="hidden" name="cliTipo" value="${tipo}">
    <small class="muted">${man ? 'Tipo scelto da te.' : 'Proposto in automatico: ' + esc(TIPO_LABEL[pr.tipo]) + ' (' + esc(pr.perche) + ').'}</small>
    ${sim ? `<p class="cli-simile">Forse è: <b>${esc(nomeCliente(sim))}</b> (già in anagrafica) <button type="button" class="btn small" data-act="cli-usa-simile" data-nome="${esc(nomeCliente(sim))}">Usa questo</button></p>` : ''}`;
  box.hidden = false;
}
function cliNuovoTipo(t){
  const box = $('#cliNuovo'); if (!box || !TIPO_LABEL[t]) return;
  box.dataset.man = '1'; const h = box.querySelector('input[name="cliTipo"]'); if (h) h.value = t;
  cliNuovoRender();
}
function cliUsaSimile(nome){
  const inp = $('#fCliente'); if (!inp || !nome) return;
  inp.value = nome; updateClienteLink(true);
}
/* «Via Roma 12, 63100 Ascoli Piceno (AP)» → via, cap, citta, prov; altrimenti tutto in via */
function cliDividiVia(v){
  v = String(v || '').trim();
  const m = /^(.*?),\s*(\d{5})\s+([^,()]+?)\s*(?:\(([A-Za-z]{2})\))?\s*$/.exec(v);
  return m && m[1].trim() ? {via: m[1].trim(), cap: m[2], citta: m[3].trim(), prov: (m[4] || '').toUpperCase()} : {via: v, cap: '', citta: '', prov: ''};
}
/* crea il cliente scritto in Carica lavori (o ritrova quello che c'è già). Scrittura come saveCliente (fbWrite mette agg), memoria e copia
   locale aggiornate subito; se la scrittura non riesce il cliente sparisce e gli interventi tornano senza clienteId. */
function cliCreaDaLavoro(o){
  o = o || {};
  const nome = String(o.nome || '').trim().replace(/\s+/g, ' ');
  if (!nome || !canWrite) return null;
  const gia = clienteByName(nome); if (gia) return gia;
  if (usingDb && !clientiLoaded) { toast('Anagrafica non ancora caricata: cliente non aggiunto.'); return null; }
  const tipo = TIPO_LABEL[o.tipo] ? o.tipo : cliTipoProposto(nome).tipo, ind = cliDividiVia(o.via), tel = String(o.telefono || '').trim();
  const base = {id: uid(), tipo, telefono: tel, via: ind.via, cap: ind.cap, citta: ind.citta, prov: ind.prov};
  if (tipo === 'privato') Object.assign(base, {nome, cognome: ''});   // nome intero in un solo campo (nomeCliente unisce nome e cognome)
  else Object.assign(base, {ragione: nome});
  if (tipo === 'condominio') base.refTel = tel;
  const c = cleanCliente(base); if (!c) return null;
  clienti.unshift(c);
  if (clientiCompleti && clientiCompleti !== clienti) clientiCompleti.unshift(c);
  clientiCacheSave();
  if (usingDb && fb) fbWrite('clienti', c).catch(e => {
    clienti = clienti.filter(x => x.id !== c.id); if (clientiCompleti) clientiCompleti = clientiCompleti.filter(x => x.id !== c.id); clientiCacheSave();
    jobs.forEach(j => { if (j.clienteId === c.id) { j.clienteId = ''; delete j.impiantoId; delete j.imp; delete j.impiantoId2; delete j.imp2; persist('interventi', j); } });
    logErr('Cliente da Carica lavori non salvato: ' + ((e && (e.code || e.message)) || e), 'clienti');
    render(); toast('Cliente non salvato in Anagrafica, l’intervento sì.');
  });
  return c;
}

/* ---------- PDF della pre-fattura (generatore integrato, nessuna libreria esterna) ---------- */
const PDF_W = 595.28, PDF_H = 841.89;
const HW = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];
const HWB = [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584];
const CP1252 = {'€':0x80,'‚':0x82,'ƒ':0x83,'„':0x84,'…':0x85,'†':0x86,'‡':0x87,'ˆ':0x88,'‰':0x89,'Š':0x8A,'‹':0x8B,'Œ':0x8C,'Ž':0x8E,'‘':0x91,'’':0x92,'“':0x93,'”':0x94,'•':0x95,'–':0x96,'—':0x97,'˜':0x98,'™':0x99,'š':0x9A,'›':0x9B,'œ':0x9C,'ž':0x9E,'Ÿ':0x9F};
function pdfEnc(str){
  let out = '';
  for (const ch of String(str == null ? '' : str)) {
    const c = ch.codePointAt(0);
    if (CP1252[ch] !== undefined) out += String.fromCharCode(CP1252[ch]);
    else if (c === 0xA0) out += ' ';
    else if ((c >= 32 && c < 127) || (c >= 0xA1 && c <= 0xFF)) out += ch;
    else if (c === 9 || c === 10 || c === 13) out += ' ';
    else out += '?';
  }
  return out;
}
function pdfCharW(code, bold){
  const t = bold ? HWB : HW;
  if (code >= 32 && code <= 126) return t[code - 32];
  if (code === 0x80 || code === 0x96) return 556;
  if (code === 0x97) return 1000;
  if (code === 0x92 || code === 0x91) return bold ? 278 : 222;
  if (code === 0xB0) return 400;
  if (bold && ((code >= 0xF1 && code <= 0xF6) || (code >= 0xF9 && code <= 0xFC))) return 611;
  if (code === 0x93 || code === 0x94) return 333;
  if (code === 0x95) return 350;
  if (code === 0xB7) return 278;
  if (code >= 0xC0 && code <= 0xC5) return bold ? 722 : 667;
  if (code >= 0xC8 && code <= 0xCB) return 667;
  if (code >= 0xCC && code <= 0xCF) return 278;
  if (code >= 0xD2 && code <= 0xD6) return 778;
  if (code >= 0xD9 && code <= 0xDC) return 722;
  if (code === 0xC7) return 722;
  if (code === 0xE7) return bold ? 556 : 500;
  if (code === 0xEC || code === 0xED || code === 0xEE || code === 0xEF) return 278;
  return 556;
}
function pdfWidth(str, size, bold){
  const s = pdfEnc(str); let w = 0;
  for (let i = 0; i < s.length; i++) w += pdfCharW(s.charCodeAt(i), bold);
  return w * size / 1000;
}
function pdfWrap(str, maxW, size, bold){
  const out = [];
  String(str == null ? '' : str).split('\n').forEach(par => {
    let line = '';
    par.split(/\s+/).filter(Boolean).forEach(word => {
      let w = word;
      while (pdfWidth(w, size, bold) > maxW) {
        let k = w.length; while (k > 1 && pdfWidth(w.slice(0, k), size, bold) > maxW) k--;
        if (line) { out.push(line); line = ''; }
        out.push(w.slice(0, k)); w = w.slice(k);
      }
      const t = line ? line + ' ' + w : w;
      if (pdfWidth(t, size, bold) <= maxW) line = t; else { if (line) out.push(line); line = w; }
    });
    out.push(line);
  });
  return out.length ? out : [''];
}
function pdfBuilder(){
  const pages = [], images = [];
  let cur = null;
  const f2 = n => (Math.round(n * 100) / 100).toFixed(2);
  const esc = s => s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
  const col = c => (c || [0, 0, 0]).map(v => f2(v)).join(' ');
  const api = {
    page(){ cur = []; pages.push(cur); return pages.length; },
    get count(){ return pages.length; },
    __goto(n){ cur = pages[n - 1]; },
    text(x, y, str, size, o){
      o = o || {};
      let xx = x; const w = pdfWidth(str, size, o.bold);
      if (o.align === 'right') xx = x - w; else if (o.align === 'center') xx = x - w / 2;
      cur.push(`BT /${o.bold ? 'F2' : 'F1'} ${f2(size)} Tf ${col(o.color)} rg ${f2(xx)} ${f2(PDF_H - y)} Td (${esc(pdfEnc(str))}) Tj ET`);
    },
    line(x1, y1, x2, y2, w, color){ cur.push(`${col(color)} RG ${f2(w || 0.5)} w ${f2(x1)} ${f2(PDF_H - y1)} m ${f2(x2)} ${f2(PDF_H - y2)} l S`); },
    image(x, y, w, h, bin, pw, ph){   // bin: byte JPEG come stringa (1 carattere per byte)
      const n = images.push({bin, pw, ph});
      cur.push(`q ${f2(w)} 0 0 ${f2(h)} ${f2(x)} ${f2(PDF_H - y - h)} cm /Im${n} Do Q`);
    },
    rect(x, y, w, h, fill, stroke){
      cur.push(`${fill ? col(fill) + ' rg ' : ''}${stroke ? col(stroke) + ' RG 0.6 w ' : ''}${f2(x)} ${f2(PDF_H - y - h)} ${f2(w)} ${f2(h)} re ${fill && stroke ? 'B' : fill ? 'f' : 'S'}`);
    },
    build(title){
      const objs = [];
      objs[1] = '<< /Type /Catalog /Pages 2 0 R >>';
      const kids = pages.map((_, i) => (5 + i * 2) + ' 0 R').join(' ');
      objs[2] = `<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`;
      objs[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
      objs[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';
      const imgBase = 5 + pages.length * 2;
      const xobj = images.length ? ` /XObject << ${images.map((_, k) => `/Im${k + 1} ${imgBase + k} 0 R`).join(' ')} >>` : '';
      images.forEach((im, k) => { objs[imgBase + k] = `<< /Type /XObject /Subtype /Image /Width ${im.pw} /Height ${im.ph} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${im.bin.length} >>\nstream\n${im.bin}\nendstream`; });
      pages.forEach((ops, i) => {
        const pn = 5 + i * 2, cn = pn + 1;
        const stream = ops.join('\n');
        objs[pn] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${f2(PDF_W)} ${f2(PDF_H)}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >>${xobj} >> /Contents ${cn} 0 R >>`;
        objs[cn] = `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`;
      });
      const infoN = objs.length;
      objs[infoN] = `<< /Title (${esc(pdfEnc(title || 'Pre-fattura'))}) /Producer (Effebi Gestionale) >>`;
      let out = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n';
      const offs = [];
      for (let n = 1; n < objs.length; n++) { offs[n] = out.length; out += n + ' 0 obj\n' + objs[n] + '\nendobj\n'; }
      const xref = out.length;
      out += 'xref\n0 ' + objs.length + '\n0000000000 65535 f \n';
      for (let n = 1; n < objs.length; n++) out += String(offs[n]).padStart(10, '0') + ' 00000 n \n';
      out += `trailer\n<< /Size ${objs.length} /Root 1 0 R /Info ${infoN} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
      const bytes = new Uint8Array(out.length);
      for (let i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 0xFF;
      return bytes;
    }
  };
  return api;
}

function buildPrefatturaPdf(pf, az){
  az = az || {};
  const d = pf.destinatario || {};
  const L = 48, R = PDF_W - 48, W = R - L, GREY = [0.42, 0.45, 0.5], DARK = [0.08, 0.1, 0.15], LIGHT = [0.95, 0.96, 0.97];
  const doc = pdfBuilder();
  const colData = L + 6, colDesc = L + 66, descW = 262, colQ = R - 118, colP = R - 62, colI = R - 6;
  const eur = n => fmtNum(n) + ' €';
  const dmy = s => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); return m ? m[3] + '/' + m[2] + '/' + m[1] : (s || ''); };
  const tableHead = y => {
    doc.rect(L, y, W, 20, LIGHT);
    doc.text(colData, y + 13.5, 'Data', 8.5, {bold: true, color: GREY});
    doc.text(colDesc, y + 13.5, 'Descrizione', 8.5, {bold: true, color: GREY});
    doc.text(colQ, y + 13.5, 'Q.tà', 8.5, {bold: true, color: GREY, align: 'right'});
    doc.text(colP, y + 13.5, 'Prezzo', 8.5, {bold: true, color: GREY, align: 'right'});
    doc.text(colI, y + 13.5, 'Importo', 8.5, {bold: true, color: GREY, align: 'right'});
    return y + 20;
  };
  doc.page();
  /* intestazione: dati dell'azienda a sinistra, titolo a destra */
  let y = 54;
  const aziendaNome = (az.ragione || '').trim();
  doc.text(L, y, aziendaNome || 'Intestazione non compilata', 15, {bold: true, color: aziendaNome ? DARK : GREY});
  y += 16;
  const aLines = [az.indirizzo, [az.piva ? 'P.IVA ' + az.piva : '', az.cf ? 'C.F. ' + az.cf : ''].filter(Boolean).join('  ·  '), [az.telefono, az.email].filter(Boolean).join('  ·  ')].filter(x => x && String(x).trim());
  if (!aLines.length && !aziendaNome) aLines.push('Compila i dati dell’azienda nella pagina Pre-fatturazione.');
  aLines.forEach(t => { doc.text(L, y, t, 9, {color: GREY}); y += 12; });
  doc.text(R, 54, 'PRE-FATTURA', 20, {bold: true, align: 'right', color: DARK});
  doc.text(R, 72, 'N. ' + pf.numero, 11, {bold: true, align: 'right'});
  doc.text(R, 86, 'Data: ' + dmy(pf.data), 10, {align: 'right', color: GREY});
  y = Math.max(y, 98) + 10;
  doc.line(L, y, R, y, 0.8, [0.8, 0.82, 0.86]);
  y += 16;
  /* destinatario */
  const nomeD = d.tipo === 'condominio' ? intestazioneCondo(d) : d.tipo === 'azienda' ? (d.ragione || '') : [d.nome, d.cognome].filter(Boolean).join(' ');
  const indirizzo = [d.via, [d.cap, d.citta].filter(Boolean).join(' ') + (d.prov ? ' (' + d.prov + ')' : '')].filter(x => x && String(x).trim()).join(', ');
  const fisc = [d.piva ? 'P.IVA ' + d.piva : '', d.cf ? 'C.F. ' + d.cf : ''].filter(Boolean).join('  ·  ');
  const sdi = (d.tipo === 'azienda' || d.tipo === 'condominio') ? [d.sdi ? 'Codice destinatario: ' + d.sdi : '', d.pec ? 'PEC: ' + d.pec : ''].filter(Boolean).join('  ·  ') : (d.pec ? 'PEC: ' + d.pec : '');
  const contatti = [d.telefono, d.email].filter(Boolean).join('  ·  ');
  const dLines = [indirizzo, fisc, sdi, d.tipo === 'azienda' && d.referente ? 'Referente: ' + d.referente : '', contatti].filter(x => x && String(x).trim());
  const nameLines = pdfWrap(nomeD || '—', W - 24, 12, true);
  const boxH = 34 + (nameLines.length - 1) * 14 + dLines.length * 12 + 6;
  doc.rect(L, y, W, boxH, LIGHT);
  doc.text(L + 12, y + 16, 'DESTINATARIO', 8, {bold: true, color: GREY});
  nameLines.forEach((t, i) => doc.text(L + 12, y + 32 + i * 14, t, 12, {bold: true}));
  dLines.forEach((t, i) => doc.text(L + 12, y + 46 + (nameLines.length - 1) * 14 + i * 12, t, 9, {color: [0.2, 0.22, 0.28]}));
  y += boxH + 22;
  /* tabella righe */
  y = tableHead(y);
  const bottom = PDF_H - 150;
  (pf.righe || []).forEach(r => {
    const l1 = pdfWrap(r.descrizione || 'Intervento', descW, 10, true);
    const l2 = r.dettaglio ? pdfWrap(r.dettaglio, descW, 8.5, false) : [];
    const h = 10 + l1.length * 12 + l2.length * 11 + 4;
    if (y + h > bottom) { doc.page(); y = 54; doc.text(L, y, 'Pre-fattura ' + pf.numero + ' (continua)', 10, {bold: true, color: GREY}); y = tableHead(y + 14); }
    if (!r.materialeId) doc.text(colData, y + 14, dmy(r.data), 9);
    l1.forEach((t, i) => doc.text(colDesc, y + 14 + i * 12, t, 10, {bold: true}));
    l2.forEach((t, i) => doc.text(colDesc, y + 14 + l1.length * 12 + i * 11, t, 8.5, {color: GREY}));
    doc.text(colQ, y + 14, String(r.qta == null ? 1 : r.qta).replace('.', ','), 9.5, {align: 'right'});
    doc.text(colP, y + 14, eur(r.prezzo), 9.5, {align: 'right'});
    doc.text(colI, y + 14, eur(r.importo), 9.5, {align: 'right', bold: true});
    y += h;
    doc.line(L, y, R, y, 0.4, [0.86, 0.88, 0.91]);
  });
  /* totali */
  if (y + 96 > PDF_H - 70) { doc.page(); y = 54; }
  y += 18;
  const tx = R - 210, tvx = R - 6;
  doc.text(tx, y, 'Imponibile', 10, {color: GREY}); doc.text(tvx, y, eur(pf.imponibile), 10, {align: 'right'}); y += 16;
  doc.text(tx, y, Number(pf.iva) > 0 ? 'IVA ' + pf.iva + '%' : 'IVA (esente / fuori campo)', 10, {color: GREY}); doc.text(tvx, y, eur(pf.ivaImporto), 10, {align: 'right'}); y += 8;
  doc.line(tx, y, R, y, 0.8, [0.7, 0.72, 0.78]); y += 17;
  doc.text(tx, y, 'TOTALE', 12, {bold: true}); doc.text(tvx, y, eur(pf.totale), 13, {align: 'right', bold: true}); y += 26;
  if (Number(pf.ritenuta) > 0) {
    doc.text(tx, y - 6, 'Ritenuta d’acconto 4%', 10, {color: GREY}); doc.text(tvx, y - 6, '- ' + eur(pf.ritenuta), 10, {align: 'right'}); y += 12;
    doc.text(tx, y - 4, 'NETTO A PAGARE', 11, {bold: true}); doc.text(tvx, y - 4, eur(pf.netto), 12, {align: 'right', bold: true}); y += 22;
  }
  /* note e pagamento */
  const notes = [];
  if (pf.note) notes.push(pf.note);
  if (az.pagamento) notes.push(az.pagamento);
  if (az.iban) notes.push('IBAN: ' + az.iban);
  if (notes.length) {
    if (y + 20 + notes.length * 24 > PDF_H - 60) { doc.page(); y = 54; }
    doc.text(L, y, 'NOTE E PAGAMENTO', 8, {bold: true, color: GREY}); y += 13;
    notes.forEach(n => pdfWrap(n, W, 9, false).forEach(t => { doc.text(L, y, t, 9); y += 12; }));
  }
  /* piè di pagina su ogni pagina */
  const total = doc.count;
  for (let i = 1; i <= total; i++) {
    doc.__goto(i);
    doc.line(L, PDF_H - 52, R, PDF_H - 52, 0.4, [0.8, 0.82, 0.86]);
    doc.text(L, PDF_H - 38, 'Documento di pre-fatturazione, non valido ai fini fiscali. La fattura elettronica viene emessa separatamente.', 7.5, {color: GREY});
    doc.text(R, PDF_H - 38, 'Pagina ' + i + ' di ' + total, 7.5, {align: 'right', color: GREY});
  }
  return doc.build('Pre-fattura ' + pf.numero);
}

/* quantità del materiale nel rapporto: «2 pz», «1 bustina (25 pz)» */
const matQtaTxt = m => { const q = Number(m.qta) || 0, k = m.motoreId ? 1 : ppcCod(m.codice); return k > 1 && q && q % k === 0 ? buTxt(q / k) + ' (' + q + ' pz)' : q + ' pz'; };
/* rapporto di intervento. Dal v58 SENZA prezzi (né unitari, né totali): prezzi solo se prezzi = true («Includi prezzi», titolare/ufficio) */
function buildJobPdf(j, mats, az, firma, prezzi){
  az = az || {};
  const L = 48, R = PDF_W - 48, W = R - L, GREY = [0.42, 0.42, 0.45], DARK = [0.08, 0.08, 0.09], LIGHT = [0.96, 0.96, 0.97], RED = [0.85, 0.05, 0.08];
  const doc = pdfBuilder(); doc.page();
  const eur = n => fmtNum(n) + ' €';
  const dmy = s => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); return m ? m[3] + '/' + m[2] + '/' + m[1] : (s || ''); };
  const abs = t => { const d = new Date(t); return isNaN(d) ? '' : d.toLocaleDateString('it-IT') + ' ore ' + hhmm(t); };
  const bottom = PDF_H - 70;
  let y = 54;
  const need = h => { if (y + h > bottom) { doc.page(); y = 54; doc.text(L, y, 'Rapporto di intervento (continua)', 10, {bold: true, color: GREY}); y += 18; } };
  /* intestazione */
  doc.rect(L, 36, W, 4, RED);
  const aziendaNome = (az.ragione || '').trim();
  doc.text(L, y + 8, aziendaNome || 'Effebi', 15, {bold: true, color: DARK}); y += 24;
  [az.indirizzo, [az.piva ? 'P.IVA ' + az.piva : '', az.cf ? 'C.F. ' + az.cf : ''].filter(Boolean).join('  ·  '), [az.telefono, az.email].filter(Boolean).join('  ·  ')]
    .filter(x => x && String(x).trim()).forEach(t => { doc.text(L, y, t, 9, {color: GREY}); y += 12; });
  doc.text(R, 62, 'RAPPORTO DI INTERVENTO', 16, {bold: true, align: 'right', color: DARK});
  doc.text(R, 80, 'Data intervento: ' + dmy(j.data), 10, {align: 'right', color: GREY});
  doc.text(R, 94, 'Stampato il ' + new Date().toLocaleDateString('it-IT'), 8.5, {align: 'right', color: GREY});
  y = Math.max(y, 104) + 8; doc.line(L, y, R, y, 0.8, [0.82, 0.82, 0.85]); y += 18;
  /* cliente */
  const c = (j.clienteId && clienteById(j.clienteId)) || null;
  const cLines = [j.via, c ? [c.tipo === 'azienda' && c.piva ? 'P.IVA ' + c.piva : '', c.cf ? 'C.F. ' + c.cf : ''].filter(Boolean).join('  ·  ') : '', c && c.tipo === 'condominio' && c.ammNome ? 'Amministratore: ' + c.ammNome + (c.ammCell || c.ammTel ? ' · ' + (c.ammCell || c.ammTel) : '') : '', [j.telefono || (c && c.telefono), c && c.email].filter(Boolean).join('  ·  ')].filter(x => x && String(x).trim());
  const boxH = 36 + cLines.length * 12;
  doc.rect(L, y, W, boxH, LIGHT);
  doc.text(L + 12, y + 16, 'CLIENTE', 8, {bold: true, color: GREY});
  doc.text(L + 12, y + 31, (c ? nomeCliente(c) : j.cliente) || '—', 12, {bold: true});
  cLines.forEach((t, i) => doc.text(L + 12, y + 45 + i * 12, t, 9, {color: [0.2, 0.2, 0.24]}));
  y += boxH + 18;
  /* dati del lavoro */
  const w = workerDi(j, workerMap()), st = stOf(j);
  const rows = [['Intervento', tipoText(j) || j.tipo || '—'], ['Fascia oraria', fasciaLabel(j)], ['Lavoratore', w ? w.nome : 'Non assegnato'],
    ['Esito', STATI[st] + (j.esitoIl ? ' · ' + abs(j.esitoIl) : '')]];
  if (j.automazione) rows.splice(1, 0, ['Impianto', j.automazione]);
  if (j.automazione2) rows.splice(j.automazione ? 2 : 1, 0, ['Impianto 2', j.automazione2]);
  if (j.amministratore) rows.splice(1 + (j.automazione ? 1 : 0) + (j.automazione2 ? 1 : 0), 0, ['Amministratore', j.amministratore]);
  if (isUrg(j)) rows.push(['Urgenza', PRIO[j.priorita]]);
  if (j.inizioIl) rows.push(['Iniziato', abs(j.inizioIl)]);
  { const gl = giorniLavoro(j), hh = st === 'fatto' ? hoursOf(j) : null;
    if (gl.length > 1) { gl.forEach(g => rows.push(['Giornata del ' + (g.data ? dmy(g.data) : '—'), fmtOre(g.ore) + ' × ' + g.pers + (g.pers === 1 ? ' persona' : ' persone') + ' = ' + fmtOre(g.oreTot)]));
      rows.push(['Totale ore di lavoro', fmtOre(round2(gl.reduce((a, g) => a + g.oreTot, 0))) + ' (ore × persone, ' + plural(gl.length, 'giornata', 'giornate') + ')']); }
    else if (hh) rows.push(['Ore di lavoro', fmtOre(hh.ore)], ['Persone al lavoro', String(hh.pers)]); }
  if (st === 'non_fatto' && j.causale) rows.push(['Motivo (non fatto)', j.causale]);
  if (j.descrizione) rows.push(['Lavoro richiesto', j.descrizione]);
  if (j.notePrec) rows.push(['Note dei giorni precedenti', j.notePrec]);
  if (j.noteLavoratore) rows.push(['Nota del lavoratore', j.noteLavoratore]);
  doc.text(L, y, 'DATI DEL LAVORO', 8, {bold: true, color: GREY}); y += 8;
  rows.forEach(([k, v]) => { const lines = pdfWrap(String(v), W - 150, 10, false); need(lines.length * 13 + 10);
    doc.text(L, y + 13, k, 9, {bold: true, color: GREY}); lines.forEach((t, i) => doc.text(L + 140, y + 13 + i * 13, t, 10)); y += lines.length * 13 + 8;
    doc.line(L, y, R, y, 0.3, [0.9, 0.9, 0.92]); });
  y += 18;
  /* senza prezzi: solo il materiale (descrizione, codice, quantità); ore e persone sono già nei dati del lavoro */
  if (!prezzi) { const ml = (mats || []).filter(m => !m.annullato);
    if (ml.length) {
      const cC = R - 150, cQ = R;
      need(48); doc.text(L, y, 'MATERIALE USATO', 8, {bold: true, color: GREY}); y += 8;
      doc.rect(L, y, W, 18, LIGHT); doc.text(L + 6, y + 12.5, 'Descrizione', 8.5, {bold: true, color: GREY});
      doc.text(cC, y + 12.5, 'Codice', 8.5, {bold: true, color: GREY}); doc.text(cQ - 6, y + 12.5, 'Quantità', 8.5, {bold: true, color: GREY, align: 'right'}); y += 18;
      ml.forEach(m => { const d = (m.descrizione || m.codice || '') + (m.seriale && !m.motoreId ? ' – S/N ' + m.seriale : '') + (m.motoreId ? ' (motore smontato riutilizzato)' : ''), lines = pdfWrap(String(d), cC - L - 16, 9.5, false); need(lines.length * 12 + 8);
        lines.forEach((t, i) => doc.text(L + 6, y + 13 + i * 12, t, 9.5));
        doc.text(cC, y + 13, m.motoreId ? '' : String(m.codice || ''), 9.5); doc.text(cQ - 6, y + 13, matQtaTxt(m), 9.5, {align: 'right', bold: true});
        y += lines.length * 12 + 6; doc.line(L, y, R, y, 0.3, [0.9, 0.9, 0.92]); });
      y += 8;
    }
  }
  /* materiale e manodopera con i prezzi: solo con «Includi prezzi» (titolare e ufficio) */
  else { const mo = manodOf(j), voci = [];
    if (mo) mo.giorni.forEach(g => voci.push({d: 'Manodopera' + (mo.giorni.length > 1 ? ' del ' + (g.data ? dmy(g.data) : '—') : '') + ': ' + fmtOre(g.ore) + (g.pers > 1 ? ' × ' + g.pers + ' persone' : '') + ' (ore)', q: g.oreTot, p: mo.costo, i: g.importo}));
    else if (st === 'fatto' && importoOf(j) > 0) voci.push({d: tipoText(j) || j.tipo || 'Intervento', q: 1, p: importoOf(j), i: importoOf(j)});
    (mats || []).filter(m => !m.annullato).forEach(m => { const pr = matPrezzo(m), q = Number(m.qta) || 0, qt = matQtaTxt(m); voci.push({d: (m.descrizione || m.codice) + (m.codice && !m.motoreId ? ' – cod. ' + m.codice : '') + (m.seriale && !m.motoreId ? ' – S/N ' + m.seriale : '') + (/bustin/.test(qt) ? ' – ' + qt + ', prezzo al pezzo' : ''), q, p: pr, i: pr === null ? null : round2(pr * q)}); });
    if (voci.length) {
      const cQ = R - 170, cP = R - 90, cI = R;
      need(48); doc.text(L, y, 'MATERIALE E MANODOPERA', 8, {bold: true, color: GREY}); y += 8;
      doc.rect(L, y, W, 18, LIGHT); doc.text(L + 6, y + 12.5, 'Descrizione', 8.5, {bold: true, color: GREY});
      doc.text(cQ, y + 12.5, 'Q.tà', 8.5, {bold: true, color: GREY, align: 'right'}); doc.text(cP, y + 12.5, 'Prezzo', 8.5, {bold: true, color: GREY, align: 'right'}); doc.text(cI - 6, y + 12.5, 'Importo', 8.5, {bold: true, color: GREY, align: 'right'}); y += 18;
      let tot = 0, manca = false;
      voci.forEach(v => { const lines = pdfWrap(String(v.d), cQ - L - 50, 9.5, false); need(lines.length * 12 + 8);
        lines.forEach((t, i) => doc.text(L + 6, y + 13 + i * 12, t, 9.5));
        doc.text(cQ, y + 13, String(v.q).replace('.', ','), 9.5, {align: 'right'}); doc.text(cP, y + 13, v.p === null ? '—' : eur(v.p), 9.5, {align: 'right'});
        doc.text(cI - 6, y + 13, v.i === null ? 'prezzo mancante' : eur(v.i), 9.5, {align: 'right', bold: v.i !== null});
        if (v.i === null) manca = true; else tot += v.i;
        y += lines.length * 12 + 6; doc.line(L, y, R, y, 0.3, [0.9, 0.9, 0.92]); });
      need(24); y += 16; doc.text(cI - 6, y, 'Totale (IVA esclusa): ' + eur(round2(tot)) + (manca ? ' (alcuni prezzi mancano)' : ''), 10.5, {bold: true, align: 'right'}); y += 14;
    }
  }
  y += 10;
  /* firme */
  need(70);
  doc.line(L, y + 40, L + 200, y + 40, 0.5, [0.6, 0.6, 0.64]); doc.text(L, y + 54, 'Firma del tecnico', 8.5, {color: GREY});
  if (firma && firma.bin) { const fw = 180, fh = Math.min(60, fw * firma.ph / firma.pw); doc.image(R - 190, y + 38 - fh, fw, fh, firma.bin, firma.pw, firma.ph); }
  doc.line(R - 200, y + 40, R, y + 40, 0.5, [0.6, 0.6, 0.64]); doc.text(R - 200, y + 54, 'Firma del cliente', 8.5, {color: GREY});
  if (firma && (firma.nome || firma.quando)) doc.text(R - 200, y + 66, [firma.nome, firma.ruolo].filter(Boolean).join(' – ') + (firma.quando ? '  ·  ' + new Date(firma.quando).toLocaleDateString('it-IT') : ''), 8.5, {color: DARK});
  const total = doc.count;
  for (let i = 1; i <= total; i++) { doc.__goto(i); doc.line(L, PDF_H - 52, R, PDF_H - 52, 0.4, [0.82, 0.82, 0.85]);
    doc.text(L, PDF_H - 38, 'Rapporto di intervento – documento non fiscale.', 7.5, {color: GREY}); doc.text(R, PDF_H - 38, 'Pagina ' + i + ' di ' + total, 7.5, {align: 'right', color: GREY}); }
  return doc.build('Rapporto di intervento ' + (j.cliente || ''));
}
let pdfPrezzi = false;   // «Includi prezzi» nel rapporto: spenta di default, solo titolare/ufficio, non ricordata
async function jobPdf(id){
  const j = jobs.find(x => x.id === id); if (!j) return;
  const conPrezzi = canWrite && pdfPrezzi;
  if (j.clienteId && !clienteById(j.clienteId) && usingDb && fb && canWrite) { try { const cd = await fb.getDoc(fb.doc(fb.db, 'clienti', j.clienteId)); if (cd.exists() && !clienteById(j.clienteId)) clienti.push(cd.data()); } catch(e){} }
  let mats = [];
  if (usingDb && fb && canWrite) { try { const sn = await fb.getDocs(fb.query(fb.collection(fb.db, 'materiali'), fb.where('jobId', '==', id))); mats = sn.docs.map(d => d.data()).filter(m => !m.annullato); } catch(e) { mats = matOf(id).filter(m => !m.annullato); } }
  const fd = j.firmaIl ? await firmaGet(id) : null;
  let firma = null;
  if (fd && fd.data) { try { firma = {bin: atob(String(fd.data).split(',')[1] || ''), pw: fd.w || 600, ph: fd.h || 200, nome: fd.nome, ruolo: fd.ruolo, quando: fd.quando}; } catch(e){} }
  const bytes = buildJobPdf(j, mats, azienda, firma, conPrezzi);
  await saveFile('Intervento_' + j.data + '_' + slug(j.cliente || 'cliente') + '.pdf', bytes, 'application/pdf');
  if (pdfPrezzi) { pdfPrezzi = false; document.querySelectorAll('input[data-act="pdf-prezzi"]').forEach(x => { x.checked = false; }); }   // torna spenta
  toast(conPrezzi ? 'Rapporto generato CON i prezzi (solo per uso interno).' : 'Rapporto di intervento generato (senza prezzi).');
}


/* ---------- Anagrafica clienti (privati e aziende) ---------- */
function condoFormHtml(v, editing){
  const inp = (name, label, o) => { o = o || {};
    return `<label class="field${o.span ? ' span2' : ''}"><span>${label}</span><input name="${name}"${o.type ? ` type="${o.type}"` : ''}${o.req ? ' required' : ''}${o.mode ? ` inputmode="${o.mode}"` : ''}${o.max ? ` maxlength="${o.max}"` : ''}${o.list ? ` list="${o.list}"` : ''}${o.ph ? ` placeholder="${esc(o.ph)}"` : ''} value="${esc(v[name] || '')}"></label>`; };
  const amm = amministratori();
  return `<form id="clienteForm" data-id="${editing ? esc(v.id) : ''}" data-tipo="condominio" autocomplete="off">
    <h2 class="page-title">${editing ? 'Modifica condominio' : 'Nuovo condominio'}</h2>
    <h3 class="fsec">${ic('condo', 18)}Dati del condominio</h3>
    <div class="fgrid">${inp('ragione', 'Denominazione', {req: true, span: true, ph: 'Es. Condominio Via Roma 12'})}
      ${inp('cf', 'Codice fiscale del condominio', {mode: 'numeric', max: 16, ph: '11 cifre, di solito inizia con 9'})}${inp('scale', 'Scale / palazzine', {ph: 'Es. Scala A, B, C'})}${rhCampoHtml(v)}
      ${inp('via', 'Indirizzo dello stabile: via e numero', {span: true})}${inp('cap', 'CAP', {mode: 'numeric', max: 5})}${inp('citta', 'Città')}${inp('prov', 'Provincia (sigla)', {max: 2})}</div>
    <h3 class="fsec">${ic('user', 18)}Amministratore</h3>
    <datalist id="ammList">${amm.map(a => `<option value="${esc(a.nome)}" label="${plural(a.n, 'condominio', 'condomini')}"></option>`).join('')}</datalist>
    <div class="fgrid">${inp('ammNome', 'Nome o studio', {span: true, list: 'ammList', ph: amm.length ? 'Scrivi o scegli un amministratore già inserito' : ''})}
      ${inp('ammTel', 'Telefono', {type: 'tel', mode: 'tel'})}${inp('ammCell', 'Cellulare', {type: 'tel', mode: 'tel'})}${inp('ammEmail', 'Email', {type: 'email'})}${inp('ammPec', 'PEC', {type: 'email'})}
      ${inp('ammIndirizzo', 'Indirizzo dello studio (se diverso)', {span: true})}</div>
    <p class="muted" id="ammHint" style="margin:-4px 0 10px;font-size:14px"></p>
    <h3 class="fsec">${ic('pin', 18)}Sul posto (per i tecnici)</h3>
    <div class="fgrid">${inp('refNome', 'Referente in loco (portiere, consigliere)')}${inp('refTel', 'Telefono del referente', {type: 'tel', mode: 'tel'})}
      ${inp('accesso', 'Accesso: chiavi, telecomandi, codici, orari', {span: true})}
      <label class="field span2"><span>Note per il tecnico</span><textarea name="noteTecnico" placeholder="Es. cancello carrabile sul retro, quadro elettrico in garage">${esc(v.noteTecnico || '')}</textarea></label></div>
    <h3 class="fsec">${ic('gate', 18)}Impianti</h3>
    <p class="muted" style="font-size:14px;margin:0 0 10px">Gli impianti (cancelli, sbarre, serrande…) con le manutenzioni si gestiscono nella sezione «Impianti» del menu Officina, oppure dalla scheda del cliente qui in Anagrafica (riquadro «Impianti» → «Nuovo impianto»).</p>
    <h3 class="fsec">${ic('filetext', 18)}Fatturazione</h3>
    <div class="fgrid">${inp('intestazione', 'Intestazione in fattura', {span: true, ph: 'Se vuota: «Denominazione c/o Amministratore»'})}
      ${inp('sdi', 'Codice destinatario (SDI)', {max: 7})}${inp('pec', 'PEC del condominio', {type: 'email'})}
      <label class="field"><span>Aliquota IVA predefinita</span><select name="ivaDef">${opts([['22', 'IVA 22%'], ['10', 'IVA 10% (manutenzione su edifici residenziali)']], String(v.ivaDef || 22))}</select></label>
      <label class="check field" style="align-self:end"><input type="checkbox" name="ritenuta"${v.ritenuta ? ' checked' : ''}><span>Applica ritenuta d’acconto 4%</span></label></div>
    <p class="muted" style="font-size:14px;margin:0 0 10px">Ritenuta e IVA al 10% dipendono dal tipo di lavoro: falle confermare dal commercialista.</p>
    <label class="field"><span>Note</span><textarea name="note">${esc(v.note || '')}</textarea></label>
    <p class="wz-warn" id="cliWarn" style="margin:0 0 10px"></p>
    <div class="form-actions">
      <button class="btn primary" type="submit">${ic('check', 18)}${editing ? 'Salva modifiche' : 'Salva condominio'}</button>
      <button class="btn" type="button" data-act="ana-cancel">Annulla</button>
      ${editing ? `<button class="btn danger" type="button" data-act="ana-del" data-id="${esc(v.id)}">${ic('trash', 16)}Elimina</button>` : ''}
    </div></form>`;
}
function clienteFormHtml(v, tipo, editing){
  v = v || {};
  if (tipo === 'condominio') return condoFormHtml(v, editing);
  const az = tipo === 'azienda';
  const inp = (name, label, o) => {
    o = o || {};
    return `<label class="field${o.span ? ' span2' : ''}"><span>${label}</span><input name="${name}"${o.type ? ` type="${o.type}"` : ''}${o.req ? ' required' : ''}${o.mode ? ` inputmode="${o.mode}"` : ''}${o.max ? ` maxlength="${o.max}"` : ''} value="${esc(v[name] || '')}"></label>`;
  };
  const top = az
    ? inp('ragione', 'Ragione sociale', {req: true, span: true}) + inp('piva', 'Partita IVA', {req: true, mode: 'numeric', max: 11}) + inp('cf', 'Codice fiscale (se diverso)', {max: 16}) +
      inp('sdi', 'Codice destinatario (SDI)', {max: 7}) + inp('pec', 'PEC', {type: 'email'}) + inp('referente', 'Referente') +
      inp('telefono', 'Telefono (più numeri: separali con " / ")', {type: 'tel', mode: 'tel'}) + inp('email', 'Email', {type: 'email'})
    : inp('nome', 'Nome', {req: true}) + inp('cognome', 'Cognome', {req: true}) + inp('cf', 'Codice fiscale', {max: 16}) +
      inp('telefono', 'Telefono (più numeri: separali con " / ")', {type: 'tel', mode: 'tel'}) + inp('email', 'Email', {type: 'email'});
  return `<form id="clienteForm" data-id="${editing ? esc(v.id) : ''}" data-tipo="${tipo}" autocomplete="off">
    <h2 class="page-title">${editing ? (az ? 'Modifica azienda' : 'Modifica cliente privato') : (az ? 'Nuova azienda' : 'Nuovo cliente privato')}</h2>
    <div class="fgrid">${top}
      ${inp('via', az ? 'Sede: via e numero' : 'Indirizzo: via e numero', {span: true})}
      ${inp('cap', 'CAP', {mode: 'numeric', max: 5})}${inp('citta', 'Città')}${inp('prov', 'Provincia (sigla)', {max: 2})}${rhCampoHtml(v)}
      <label class="field span2"><span>Note</span><textarea name="note">${esc(v.note || '')}</textarea></label>
    </div>
    <p class="wz-warn" id="cliWarn" style="margin:0 0 10px"></p>
    <div class="form-actions">
      <button class="btn primary" type="submit">${ic('check', 18)}${editing ? 'Salva modifiche' : 'Salva cliente'}</button>
      <button class="btn" type="button" data-act="ana-cancel">Annulla</button>
      ${editing ? `<button class="btn danger" type="button" data-act="ana-del" data-id="${esc(v.id)}">${ic('trash', 16)}Elimina</button>` : ''}
    </div></form>`;
}
function clienteFromForm(f){
  const fd = new FormData(f), g = k => String(fd.get(k) || '').trim();
  if (f.dataset.tipo === 'condominio') {
    return {id: f.dataset.id || uid(), tipo: 'condominio', ragione: g('ragione'), cf: g('cf').toUpperCase().replace(/\s/g, ''), scale: g('scale'),
      via: g('via'), cap: g('cap').replace(/\D/g, '').slice(0, 5), citta: g('citta'), prov: g('prov').toUpperCase().slice(0, 2),
      ammNome: g('ammNome'), ammTel: g('ammTel'), ammCell: g('ammCell'), ammEmail: g('ammEmail'), ammPec: g('ammPec'), ammIndirizzo: g('ammIndirizzo'),
      refNome: g('refNome'), refTel: g('refTel'), accesso: g('accesso'), noteTecnico: g('noteTecnico'),
      intestazione: g('intestazione'), sdi: g('sdi').toUpperCase().replace(/\s/g, ''), pec: g('pec'), ivaDef: Number(g('ivaDef')) === 10 ? 10 : 22, ritenuta: fd.get('ritenuta') === 'on',
      telefono: g('refTel') || g('ammCell') || g('ammTel'), email: g('ammEmail'), codRH: rhPulito(g('codRH')), note: g('note')};
  }
  return {
    id: f.dataset.id || uid(), tipo: f.dataset.tipo === 'azienda' ? 'azienda' : 'privato',
    nome: g('nome'), cognome: g('cognome'), ragione: g('ragione'),
    piva: g('piva').replace(/\s/g, ''), cf: g('cf').toUpperCase().replace(/\s/g, ''), sdi: g('sdi').toUpperCase().replace(/\s/g, ''),
    pec: g('pec'), referente: g('referente'), telefono: g('telefono'), email: g('email'),
    via: g('via'), cap: g('cap').replace(/\D/g, '').slice(0, 5), citta: g('citta'), prov: g('prov').toUpperCase().slice(0, 2), codRH: rhPulito(g('codRH')), note: g('note')
  };
}
/* solo i campi che il modulo mostra davvero (gli altri restano quelli della scheda) */
function formCampi(f){
  const o = clienteFromForm(f);
  Object.keys(o).forEach(k => { if (!['id', 'tipo', 'impianti', 'telefono', 'email'].includes(k) && !(f.elements && f.elements[k])) delete o[k]; });
  return o;
}
function cliWarnLive(f){
  const el = $('#cliWarn'); if (!el) return;
  const w = clienteWarnings(clienteFromForm(f));
  el.textContent = w.length ? 'Controlla: ' + w.join('; ') + '.' : '';
}
function mountAnagrafica(){
  const edit = editingClienteId ? clienteById(editingClienteId) : null;
  if (editingClienteId && !edit) editingClienteId = null;
  const draft = edit && cliTipoDraft && cliTipoDraft.id === edit.id ? cliTipoDraft : null;   // tipo cambiato nella modifica (dati già scritti tenuti)
  const tipo = draft ? draft.tipo : edit ? anaTipo(edit) : (anaTab === 'tutti' ? anaNewTipo : anaTab);
  const cambioTipo = edit ? `<div class="ana-tipo" role="group" aria-label="Tipo di cliente"><span>Tipo:</span>${[['privato', 'Privato'], ['azienda', 'Azienda'], ['condominio', 'Condominio']].map(([k, l]) => `<button type="button" class="qc" data-act="ana-tipo" data-tipo="${k}" aria-pressed="${tipo === k}">${l}</button>`).join('')}<small class="muted">Cambiando tipo i dati già scritti restano.</small></div>` : '';
  const form = canWrite && cliFormOpen ? `<section class="panel" id="cliFormPanel">${cambioTipo}${clienteFormHtml(draft ? draft.data : edit || cliPrefill, tipo, !!edit)}</section>` : '';
  const chip = (t, label, id) => `<button role="tab" data-act="ana-tab" data-tab="${t}" aria-selected="${anaTab === t}">${label} <b id="${id}"></b></button>`;
  const nuovo = !canWrite ? '' : anaTab === 'tutti'
    ? `<details class="ana-new"><summary class="btn primary">${ic('plus', 18)}Nuovo cliente</summary><div class="ana-dd">
        <button data-act="ana-new" data-tipo="privato">${ic('user', 16)}Privato</button><button data-act="ana-new" data-tipo="azienda">${ic('building', 16)}Azienda</button><button data-act="ana-new" data-tipo="condominio">${ic('condo', 16)}Condominio</button></div></details>`
    : `<button class="btn primary" data-act="ana-new" data-tipo="${anaTab}">${ic('plus', 18)}${anaTab === 'azienda' ? 'Nuova azienda' : anaTab === 'condominio' ? 'Nuovo condominio' : 'Nuovo cliente privato'}</button>`;
  $('#app').innerHTML = `<div class="pagehead"><div><h2>Anagrafica clienti</h2><p class="sub">Privati, aziende e condomini, da usare nei lavori e nelle pre-fatture</p></div><span class="btnrow" style="align-self:flex-start">${canWrite && usingDb ? `<button class="btn" data-act="ana-agg" title="Scarica solo i clienti cambiati da altri dispositivi">${ic('download', 17)}Aggiorna</button>` : ''}<span id="anaDopBtn"></span>${nuovo}</span></div>
    ${form}
    ${canWrite && anaDoppiOpen ? `<section class="panel" id="anaDoppi">${cliDoppiHtml()}</section>` : ''}
    <label class="ana-search">${ic('search', 18)}<input type="search" id="anaQ" value="${esc(anaQ)}" placeholder="Cerca: nome, ragione sociale, P.IVA / C.F., città, telefono" aria-label="Cerca cliente" autocomplete="off"></label>
    <div class="ana-chips" role="tablist" aria-label="Tipo di cliente">${chip('tutti', 'Tutti', 'anaCntT')}${chip('privato', 'Privati', 'anaCntP')}${chip('azienda', 'Aziende', 'anaCntA')}${chip('condominio', 'Condomini', 'anaCntC')}
      <select id="anaCity" class="ana-city" aria-label="Filtra per città"></select></div>
    <div id="anaList"></div>`;
}
const rhCardHtml = c => { const l = rhCodici(c.codRH); return l.length ? `<p class="meta"><b>${l.length > 1 ? 'Codici' : 'Codice'} RH:</b> ${l.map(x => `${x.n ? esc(x.n) + ' ' : ''}<span class="mono">${esc(x.c)}</span>`).join(' · ')}</p>` : ''; };
function condoCard(c, nj){
  const ind = indirizzoCliente(c), ms = manutStato(c), sameAmm = c.ammNome ? clienti.filter(x => x.tipo === 'condominio' && norm(x.ammNome || '') === norm(c.ammNome)).length : 0;
  return `<article class="worker c2">
    <div class="head"><div class="av" aria-hidden="true">${ic('condo', 18)}</div>
      <div><h3>${esc(c.ragione || '')}</h3><p class="meta">${c.cf ? 'C.F. ' + esc(c.cf) : 'Codice fiscale non inserito'}${c.scale ? ' · ' + esc(c.scale) : ''}</p></div></div>
    ${ind ? `<p class="meta">${esc(ind)}</p>` : ''}
    ${rhCardHtml(c)}
    ${c.ammNome ? `<p class="meta"><b>Amministratore:</b> ${esc(c.ammNome)}${c.ammCell || c.ammTel ? ' · ' + esc(c.ammCell || c.ammTel) : ''}${sameAmm > 1 ? ` · <button class="linkbtn" data-act="amm-filter" data-name="${esc(c.ammNome)}">${sameAmm} condomini</button>` : ''}</p>` : ''}
    ${c.refNome || c.refTel ? `<p class="meta"><b>Sul posto:</b> ${esc([c.refNome, c.refTel].filter(Boolean).join(' · '))}</p>` : ''}
    <p class="meta">${plural((c.impianti || []).length, 'impianto', 'impianti')} · ${plural(nj.length, 'intervento', 'interventi')}${c.ritenuta ? ' · ritenuta 4%' : ''}${Number(c.ivaDef) === 10 ? ' · IVA 10%' : ''}</p>
    ${ms ? `<p class="meta ${ms.scaduta ? 'warnx' : ''}">${ms.scaduta ? 'Manutenzione scaduta il ' : 'Prossima manutenzione: '}${esc(dmy(ms.data))}${ms.imp.posizione ? ' (' + esc(ms.imp.posizione) + ')' : ''}</p>` : ''}
    ${impCardHtml(c)}
    <div class="acts">
      ${c.ammCell || c.ammTel ? `<a class="btn small" href="tel:${esc(digits(c.ammCell || c.ammTel))}">${ic('phone', 16)}Amministratore</a>` : ''}
      ${c.refTel ? `<a class="btn small ghost" href="tel:${esc(digits(c.refTel))}">${ic('phone', 16)}Referente</a>` : ''}
      ${canWrite ? `<button class="btn small ghost" data-act="ana-edit" data-id="${esc(c.id)}">${ic('edit', 16)}Modifica</button>` : ''}
      ${canWrite && usingDb ? `<button class="btn small ghost" data-act="sto-open" data-id="${esc(c.id)}">${ic('box', 16)}Materiale installato</button>` : ''}</div></article>`;
}
function cliCard(c){
  const nj = jobs.filter(j => j.clienteId === c.id);
  if (c.tipo === 'condominio') return condoCard(c, nj);
  const da = nj.filter(j => stOf(j) === 'fatto' && !j.preFatturaId && j.prefat === true);
  const sum = da.reduce((s, j) => s + importoOf(j), 0);
  const ind = indirizzoCliente(c);
  return `<article class="worker ${c.tipo === 'azienda' ? 'c3' : 'c0'}">
    <div class="head"><div class="av" aria-hidden="true">${ic(c.tipo === 'azienda' ? 'building' : 'user', 18)}</div>
      <div><h3>${esc(nomeCliente(c))}</h3><p class="meta">${c.tipo === 'azienda' ? 'P.IVA ' + esc(c.piva || '—') : (c.cf ? 'C.F. ' + esc(c.cf) : 'Privato')}${c.tipo === 'azienda' && c.referente ? ' · ' + esc(c.referente) : ''}</p></div></div>
    ${ind ? `<p class="meta">${esc(ind)}</p>` : ''}
    ${rhCardHtml(c)}
    ${c.telefono || c.email ? `<p class="meta">${[c.telefono, c.email].filter(Boolean).map(esc).join(' · ')}</p>` : ''}
    <p class="meta">${plural((c.impianti || []).length, 'impianto', 'impianti')} · ${plural(nj.length, 'intervento', 'interventi')}${da.length ? ' · ' + esc(fmtEur(sum)) + ' da pre-fatturare' : ''}</p>
    ${(() => { const ms = manutStato(c); return ms ? `<p class="meta ${ms.scaduta ? 'warnx' : ''}">${ms.scaduta ? 'Manutenzione scaduta il ' : 'Prossima manutenzione: '}${esc(dmy(ms.data))}${ms.imp.posizione ? ' (' + esc(ms.imp.posizione) + ')' : ''}</p>` : ''; })()}
    ${impCardHtml(c)}
    <div class="acts">
      ${telBtns(c.telefono, 'btn small', 16)}
      ${canWrite ? `<button class="btn small ghost" data-act="ana-edit" data-id="${esc(c.id)}">${ic('edit', 16)}Modifica</button>` : ''}
      ${canWrite && usingDb ? `<button class="btn small ghost" data-act="sto-open" data-id="${esc(c.id)}">${ic('box', 16)}Materiale installato</button>` : ''}</div></article>`;
}
const anaTipo = c => c.tipo === 'azienda' || c.tipo === 'condominio' ? c.tipo : 'privato';
const anaIni = c => { const w = nomeCliente(c).replace(/^(condominio|condom\.?|cond\.?|studio|hotel|ditta)\s+/i, '').split(/\s+/).filter(Boolean); return ((w[0] || '?')[0] + (w[1] ? w[1][0] : '')).toUpperCase(); };
function anaRow(c){
  const t = anaTipo(c), ms = manutStato(c);
  const tel = t === 'condominio' ? (c.ammCell || c.ammTel || c.telefono || '') : (c.telefono || '');
  const n1 = telList(tel)[0] || '';
  const sub = [{privato: 'Privato', azienda: 'Azienda', condominio: 'Condominio'}[t], t === 'condominio' ? c.ammNome : t === 'azienda' ? c.referente : ''].filter(Boolean).map(esc).join(' · ');
  const warn = ms && (ms.scaduta || ms.vicina) ? `<span class="ana-warn">${ms.scaduta ? 'Manutenzione scaduta' : 'Manutenzione vicina'}</span>` : '';
  const open = anaOpen === c.id;
  return `<div class="ana-item${open ? ' open' : ''}"><div class="ana-row">
    <button class="ana-main" data-act="ana-open" data-id="${esc(c.id)}" aria-expanded="${open}"><span class="ana-av t-${t}" aria-hidden="true">${esc(anaIni(c))}</span>
      <span class="ana-n"><b>${esc(nomeCliente(c))}</b><small>${sub}${c.citta ? `<span class="ana-mc"> · ${esc(c.citta)}</span>` : ''}${warn}</small></span>
      <span class="ana-c">${esc([c.via, c.citta].filter(Boolean).join(', '))}</span><span class="ana-t">${esc(n1)}</span></button>
    ${n1 ? `<a class="ana-call" href="tel:${esc(digits(n1))}" aria-label="Chiama ${esc(nomeCliente(c))}">${ic('phone', 17)}</a>` : '<span class="ana-call off" aria-hidden="true"></span>'}</div>
    ${open ? `<div class="ana-det">${cliCard(c)}</div>` : ''}</div>`;
}
/* Anagrafica veloce (dal v58): i clienti sono già tutti in memoria (copia locale, letti da Firebase una volta per sessione e poi solo
   i cambiati); ricerca e filtri lavorano su TUTTI, l'elenco ne disegna ANA_PASSO per volta («Mostra altri 30» / «Tutti»). */
const ANA_PASSO = 30;
const anaNorm = s => norm(String(s == null ? '' : s)).replace(/\s+/g, ' ').trim();   // senza maiuscole, accenti e spazi doppi
const anaHay = new WeakMap();   // testo di ricerca già pronto per ogni cliente (si ricalcola quando il cliente cambia oggetto)
const anaTesto = c => { let h = anaHay.get(c); if (h === undefined) {
  const tel = [c.telefono, c.ammTel, c.ammCell, c.refTel].filter(Boolean).join(' ');
  h = anaNorm([nomeCliente(c), c.ragione, c.nome, c.cognome, c.piva, c.cf, c.citta, c.via, c.email, c.ammNome, c.refNome, c.referente, tel].filter(Boolean).join(' ')) + ' ' + tel.replace(/\D/g, ' ').replace(/\s+/g, '') + ' ' + tel.replace(/\D+/g, ' ');
  anaHay.set(c, h); } return h; };
const anaColl = new Intl.Collator('it', {sensitivity: 'base'});
function anaMatch(c, q){
  if (!q) return true; const h = anaTesto(c);
  return q.split(' ').every(w => h.includes(w) || (/^\d[\d ]*$/.test(w) && h.includes(w.replace(/\D/g, ''))));
}
function anaLista(){
  const q = anaNorm(anaQ);
  return clienti.filter(c => (anaTab === 'tutti' || anaTipo(c) === anaTab) && (!anaCity || (c.citta || '').trim() === anaCity) && anaMatch(c, q))
    .sort((x, y) => anaColl.compare(nomeCliente(x), nomeCliente(y)));
}
function refreshAnagrafica(){
  const loading = usingDb && !clientiLoaded;
  const cnt = {tutti: clienti.length, privato: 0, azienda: 0, condominio: 0};
  clienti.forEach(c => { cnt[anaTipo(c)]++; });
  const f = n => n.toLocaleString('it-IT');
  [['anaCntT', 'tutti'], ['anaCntP', 'privato'], ['anaCntA', 'azienda'], ['anaCntC', 'condominio']].forEach(([id, k]) => { const e = $('#' + id); if (e) e.textContent = loading ? '…' : f(cnt[k]); });
  const sel = $('#anaCity');
  if (sel) {
    const m = {}; clienti.forEach(c => { if (anaTab !== 'tutti' && anaTipo(c) !== anaTab) return; const k = (c.citta || '').trim(); if (k) m[k] = (m[k] || 0) + 1; });
    const cities = Object.keys(m).sort((a, b) => m[b] - m[a] || a.localeCompare(b)).slice(0, 60);
    if (anaCity && !m[anaCity]) anaCity = '';
    sel.innerHTML = `<option value="">Città: tutte</option>` + cities.map(k => `<option value="${esc(k)}"${k === anaCity ? ' selected' : ''}>${esc(k)} (${m[k]})</option>`).join('');
  }
  { const b = $('#anaDopBtn'); if (b) { const nd = canWrite && !loading ? cliDoppi().length : 0; b.innerHTML = nd ? `<button class="btn" data-act="ana-doppi">${ic('alert', 17)}Possibili doppioni (${nd})</button>` : ''; } }
  { const d = $('#anaDoppi'); if (d) d.innerHTML = cliDoppiHtml(); }
  const el = $('#anaList'); if (!el) return;
  if (loading) { el.innerHTML = `<div class="empty"><h3>Caricamento clienti…</h3><p>La prima volta della settimana scarico l’anagrafica completa, poi solo i clienti cambiati.</p></div>`; return; }
  const list = anaLista(), n = Math.min(list.length, anaLim);
  const filtri = anaQ.trim() || anaCity || anaTab !== 'tutti';
  el.innerHTML = list.length
    ? `<div class="ana-list">${list.slice(0, n).map(anaRow).join('')}</div>
       <div class="morebar ana-more"><small class="muted">Mostrati ${f(n)} di ${f(list.length)}${filtri ? ' trovati' : ' clienti'}</small>${list.length > ANA_PASSO ? `<span class="btnrow">${n < list.length ? `<button type="button" class="btn small" data-act="ana-piu">Mostra altri ${Math.min(ANA_PASSO, list.length - n)}</button><button type="button" class="btn small ghost" data-act="ana-tutti">Tutti</button>` : `<button type="button" class="btn small ghost" data-act="ana-meno">Mostra meno</button>`}</span>` : ''}</div>`
    : `<div class="empty"><h3>${filtri ? 'Nessun cliente trovato' : 'Nessun cliente in anagrafica'}</h3><p>${filtri ? 'Prova con meno parole o togli i filtri.' : canWrite ? 'Usa il pulsante in alto per aggiungerne uno.' : ''}</p></div>`;
}
/* ricerca con attesa di ~250 ms (si scrive senza ridisegnare a ogni lettera) */
let anaQT = 0;
function anaCerca(v){ anaQ = v; clearTimeout(anaQT); anaQT = setTimeout(() => { anaLim = ANA_PASSO; anaOpen = null; refreshAnagrafica(); }, 250); }
/* «Aggiorna»: scarica solo i clienti cambiati da altri dispositivi (copia locale) */
function anaAggiorna(){ if (!usingDb || clientiLoading) return; clientiLoaded = false; ensureClientiLoaded(); refreshAnagrafica(); toast('Aggiorno l’anagrafica: scarico solo i clienti cambiati.'); }

/* ---------- Possibili doppioni (titolare/ufficio): stessa P.IVA, stesso codice fiscale o stesso nome e indirizzo. «Unisci» tiene
   una scheda, ci copia i dati mancanti delle altre, sposta su di lei gli interventi collegati (anche quelli vecchi) e cancella le altre ---------- */
let anaDoppiOpen = false, anaUnisci = null;   // anaUnisci = {k, keep, armed}
function cliDoppi(){
  const grp = {}, put = (k, why, c) => { if (!k) return; (grp[k] = grp[k] || {k, why, l: []}).l.push(c); };
  clienti.forEach(c => {
    const pi = String(c.piva || '').replace(/\D/g, ''), cf = String(c.cf || '').trim().toUpperCase();
    if (pi.length === 11 && !/^0+$/.test(pi)) put('p' + pi, 'stessa P.IVA ' + pi, c);
    if (cf.length === 16 || (cf.length === 11 && cf !== pi)) put('c' + cf, 'stesso codice fiscale ' + cf, c);
    const n = anaNorm(nomeCliente(c)), v = anaNorm(c.via);
    if (n && v) put('n' + n + '|' + v, 'stesso nome e indirizzo', c);
  });
  const seen = new Set();
  return Object.values(grp).filter(g => g.l.length > 1).filter(g => { const k = g.l.map(c => c.id).sort().join(','); if (seen.has(k)) return false; seen.add(k); g.k = k; return true; });
}
const cliPeso = c => Object.keys(c).filter(k => c[k] !== '' && c[k] !== null && c[k] !== undefined && !(Array.isArray(c[k]) && !c[k].length)).length + jobs.filter(j => j.clienteId === c.id).length * 3;
function cliDoppiHtml(){
  const gs = cliDoppi();
  if (!gs.length) return `<div class="split"><h3 class="panel-title" style="margin:0">Possibili doppioni</h3><button class="btn small ghost" data-act="ana-doppi">Chiudi</button></div><p class="muted">Nessun doppione trovato.</p>`;
  return `<div class="split"><h3 class="panel-title" style="margin:0">Possibili doppioni (${gs.length})</h3><button class="btn small ghost" data-act="ana-doppi">Chiudi</button></div>
    <p class="muted" style="margin:6px 0 10px">Scegli la scheda da tenere e premi «Unisci»: i dati che mancano li prendo dalle altre, gli interventi collegati passano alla scheda tenuta (anche quelli vecchi), le altre schede si cancellano. Le pre-fatture già fatte non cambiano. Se non sono lo stesso cliente lascia stare.</p>`
    + gs.map(g => { const keep = anaUnisci && anaUnisci.k === g.k ? anaUnisci.keep : g.l.slice().sort((a, b) => cliPeso(b) - cliPeso(a))[0].id, armed = anaUnisci && anaUnisci.k === g.k && anaUnisci.armed;
      return `<div class="dop-g"><b>${esc(g.why)}</b>${g.l.map(c => { const nj = jobs.filter(j => j.clienteId === c.id).length;
        return `<label class="dop-c${c.id === keep ? ' keep' : ''}"><input type="radio" name="dop-${esc(g.k)}" data-act="dop-keep" data-k="${esc(g.k)}" data-id="${esc(c.id)}"${c.id === keep ? ' checked' : ''}><span><strong>${esc(nomeCliente(c) || '(senza nome)')}</strong> <small class="muted">${esc(tipoLabel(c))}</small><small>${esc([indirizzoCliente(c), c.piva ? 'P.IVA ' + c.piva : '', c.cf ? 'C.F. ' + c.cf : '', c.telefono].filter(Boolean).join(' · '))}</small><small>${plural(nj, 'intervento recente', 'interventi recenti')}${c.id === keep ? ' · <b>da tenere</b>' : ''}</small></span></label>`; }).join('')}
        <div class="form-actions"><button class="btn ${armed ? 'danger' : 'primary'}" data-act="dop-unisci" data-k="${esc(g.k)}">${armed ? 'Tocca ancora per unire' : 'Unisci in quella da tenere'}</button></div></div>`; }).join('');
}
async function cliUnisci(k){
  const g = cliDoppi().find(x => x.k === k); if (!g || !canWrite) return;
  const keepId = anaUnisci && anaUnisci.k === k ? anaUnisci.keep : g.l.slice().sort((a, b) => cliPeso(b) - cliPeso(a))[0].id;
  const keep = clienteById(keepId), altri = g.l.filter(c => c.id !== keepId); if (!keep || !altri.length) return;
  anaUnisci = null;
  const m = Object.assign({}, keep), codRH = rhCodici(keep.codRH);
  altri.forEach(o => { Object.keys(o).forEach(f => { if (['id', 'agg', 'tipo'].includes(f)) return; const v = o[f];
    if (f === 'impianti' || f === 'matInst') { if (Array.isArray(v) && v.length) { const ids = new Set((m[f] || []).map(x => x && x.id)); m[f] = (m[f] || []).concat(v.filter(x => !x || !x.id || !ids.has(x.id))); } return; }
    if (f === 'codRH') { codRH.push(...rhCodici(v)); return; }   // codici di tutte le schede, senza doppioni (v87)
    if (f === 'note' && v && m.note && !String(m.note).includes(v)) { m.note = m.note + ' / ' + v; return; }
    if ((m[f] === undefined || m[f] === null || m[f] === '') && v !== undefined && v !== null && v !== '') m[f] = v; }); });
  if (codRH.length) { m.codRH = rhTesto(codRH); const piu = rhUnici(codRH).slice(RH_N);   // oltre il massimo: nelle note
    if (piu.length) m.note = (m.note ? m.note + ' / ' : '') + 'Altri codici RH: ' + piu.map(rhRigaTesto).join(', '); }
  const i = clienti.findIndex(x => x.id === keepId); if (i >= 0) clienti[i] = m;
  if (clientiCompleti) { const ci = clientiCompleti.findIndex(x => x.id === keepId); if (ci >= 0) clientiCompleti[ci] = m; }
  persist('clienti', m);
  /* interventi in memoria: cambio solo il collegamento (il nome scritto nell'intervento resta com'era) */
  const ids = new Set(altri.map(c => c.id)); let n = 0;
  jobs.forEach(j => { if (ids.has(j.clienteId)) { j.clienteId = keepId; persist('interventi', j); n++; } });
  rhAggiornaJobs(keepId);   // codici RH presi dalle altre schede
  rips.concat(cens).forEach(j => { if (ids.has(j.clienteId)) { j.clienteId = keepId; n++; if (usingDb && fb) fb.updateDoc(fb.doc(fb.db, 'interventi', j.id), {clienteId: keepId, agg: fb.serverTimestamp()}).catch(() => {}); } });
  /* interventi vecchi non in memoria: li cerco per clienteId (1 lettura per intervento trovato) */
  if (usingDb && fb) for (const o of altri) { try { const sn = await fb.getDocs(fb.query(fb.collection(fb.db, 'interventi'), fb.where('clienteId', '==', o.id)));
      for (const d of sn.docs) { if (jobs.some(j => j.id === d.id) || rips.some(j => j.id === d.id) || cens.some(j => j.id === d.id)) continue; await fb.updateDoc(fb.doc(fb.db, 'interventi', d.id), {clienteId: keepId, agg: fb.serverTimestamp()}); n++; } } catch(e) { logErr('Unisci clienti: interventi vecchi non spostati (' + ((e && e.code) || 'errore') + ')', 'cliUnisci'); } }
  altri.forEach(o => deleteCliente(o.id, true));
  clientiCacheSave(); mounted = null; render();
  toast('Unite ' + (altri.length + 1) + ' schede in «' + nomeCliente(m) + '»' + (n ? ': ' + plural(n, 'intervento spostato', 'interventi spostati') + '.' : '.'));
}
function saveCliente(f){
  const pv = f.dataset.id ? clienti.find(x => x.id === f.dataset.id) : null;
  if (f.dataset.id && !pv) { toast('Questo cliente non c’è più (eliminato da un altro dispositivo?): niente salvato.'); return; }
  { const er = rhErrore(new FormData(f).get('codRH')); if (er) { toast(er); return; } }
  /* modifica: parto dalla scheda di prima, così i campi che il modulo non mostra (codice gestionale, impianti, materiale installato, campi
     dell'altro tipo) non si perdono; il modulo sovrascrive solo quello che mostra */
  const fc = formCampi(f), c = Object.assign({}, pv || {}, fc);
  /* valori con cui il modulo era stato aperto (copia del modulo riportata ai valori iniziali): si scrivono solo i campi cambiati qui (v72) */
  let orig = null; if (pv) { try { const f0 = f.cloneNode(true); f0.reset(); orig = formCampi(f0); } catch(e){ orig = null; } }
  const nome = nomeCliente(c);
  if (!nome) { toast('Inserisci il nome del cliente.'); return; }
  if (clienti.some(x => x.id !== c.id && nomeNorm(nomeCliente(x)) === nomeNorm(nome))) { toast('Esiste già un cliente con questo nome: cercalo nell’elenco.'); return; }
  { const pi = String(c.piva || '').replace(/\D/g, ''), cf = String(c.cf || '').toUpperCase();
    const d = clienti.find(x => x.id !== c.id && ((pi.length === 11 && String(x.piva || '').replace(/\D/g, '') === pi) || (cf.length >= 11 && String(x.cf || '').toUpperCase() === cf)));
    if (d) { toast('Esiste già «' + nomeCliente(d) + '» con ' + (pi.length === 11 && String(d.piva || '').replace(/\D/g, '') === pi ? 'la stessa partita IVA' : 'lo stesso codice fiscale') + ': niente salvato.'); return; } }
  const nuovo = !pv;
  { const i = clienti.findIndex(x => x.id === c.id); if (i >= 0) clienti[i] = c; else clienti.unshift(c); }
  if (clientiCompleti && clientiCompleti !== clienti) { const ci = clientiCompleti.findIndex(x => x.id === c.id); if (ci >= 0) clientiCompleti[ci] = c; else clientiCompleti.unshift(c); }
  if (!pv) persist('clienti', c);
  else {   // solo i campi cambiati nel modulo (se è cambiato il tipo o non so com'era il modulo: quelli diversi dalla scheda di prima)
    const tutti = !orig || (pv.tipo || 'privato') !== c.tipo;
    const keys = Object.keys(c).filter(k => k !== 'id' && k !== 'agg' && (tutti ? !sameVal(c[k], pv[k]) : (k in fc && !sameVal(fc[k], orig[k]))));
    cliScriviCampi(c, keys).catch(e => saveErr('clienti/' + c.id, e));
  }
  clientiCacheSave();
  const n = linkJobsByName(c);
  if (rhPulito(pv && pv.codRH) !== rhPulito(c.codRH)) rhAggiornaJobs(c.id);
  /* nome cambiato: lo aggiorno solo negli interventi ancora da fare (quelli chiusi o già in pre-fattura restano com'erano) */
  if (pv && nomeCliente(pv) !== nome) jobs.forEach(j => { if (j.clienteId === c.id && j.cliente !== nome && !isClosed(stOf(j)) && !j.preFatturaId) { j.cliente = nome; persist('interventi', j); } });
  const w = clienteWarnings(c);
  cliFormOpen = false; editingClienteId = null; cliPrefill = null; cliTipoDraft = null; mounted = null; if (anaTab !== 'tutti') anaTab = anaTipo(c); anaOpen = c.id; render();
  const AF = ['ammTel', 'ammCell', 'ammEmail', 'ammPec', 'ammIndirizzo'];
  const altri = c.tipo === 'condominio' && c.ammNome ? clienti.filter(x => x.id !== c.id && x.tipo === 'condominio' && norm(x.ammNome || '') === norm(c.ammNome) && AF.some(k => (x[k] || '') !== (c[k] || ''))) : [];
  const msg = (nuovo ? 'Cliente salvato.' : 'Cliente aggiornato.') + (n ? ` Collegati ${plural(n, 'lavoro', 'lavori')}.` : '') + (w.length ? ' Controlla: ' + w.join('; ') + '.' : '');
  if (altri.length) toast(msg + ` Aggiornare i contatti dell’amministratore anche in ${plural(altri.length, 'altro condominio', 'altri condomini')}?`, 'Aggiorna', () => {
    altri.forEach(x => { AF.forEach(k => { x[k] = c[k] || ''; }); x.email = x.ammEmail; if (!x.refTel) x.telefono = x.ammCell || x.ammTel; cliScriviCampi(x, AF.concat(['email', 'telefono'])).catch(e => saveErr('clienti/' + x.id, e)); }); render(); toast('Contatti aggiornati.'); });
  else toast(msg);
}
function deleteCliente(id, muto){   // muto: usato da «Unisci» (niente ridisegno né messaggio)
  const c = clienteById(id); if (!c) return;
  clienti = clienti.filter(x => x.id !== id);
  if (clientiCompleti) clientiCompleti = clientiCompleti.filter(x => x.id !== id);
  unpersist('clienti', id); clientiCacheSave();
  if (usingDb && fb) enqueue('impostazioni/clientiEliminati', async () => {
    // elenco non ancora letto su questo dispositivo: lo leggo prima, così non si perdono le eliminazioni precedenti
    if (cliDel === null) { const dd = await fb.getDoc(fb.doc(fb.db, 'impostazioni', 'clientiEliminati')); cliDel = dd.exists() ? (dd.data().ids || []) : []; }
    const ids = cliDel.filter(x => x !== id).concat([id]).slice(-1500); cliDel = ids;
    await fb.setDoc(fb.doc(fb.db, 'impostazioni', 'clientiEliminati'), {id: 'clientiEliminati', ids});
  });
  jobs.forEach(j => { if (j.clienteId === id) { j.clienteId = ''; persist('interventi', j); } });
  if (muto) return;
  cliFormOpen = false; editingClienteId = null; cliTipoDraft = null; anaOpen = null; mounted = null; render();
  toast('Cliente eliminato. Le pre-fatture già create restano invariate.');
}
let cliTipoDraft = null;   // {id, tipo, data}: tipo cambiato durante la modifica, con i dati già scritti nel modulo
function anaCambiaTipo(tipo){
  const f = $('#clienteForm'), edit = editingClienteId ? clienteById(editingClienteId) : null; if (!f || !edit || !['privato', 'azienda', 'condominio'].includes(tipo)) return;
  const d = Object.assign({}, edit, cliTipoDraft && cliTipoDraft.id === edit.id ? cliTipoDraft.data : {}, formCampi(f), {id: edit.id, tipo});
  if (tipo !== 'privato' && !String(d.ragione || '').trim()) d.ragione = [d.nome, d.cognome].filter(Boolean).join(' ');   // il nome non si perde
  if (tipo === 'privato' && !String(d.nome || '').trim() && !String(d.cognome || '').trim()) { const p = String(d.ragione || '').trim().split(/\s+/); d.nome = p[0] || ''; d.cognome = p.slice(1).join(' '); }
  cliTipoDraft = {id: edit.id, tipo, data: d}; mounted = null; render();
}
function openClienteForm(tipo, prefill){
  anaTab = tipo; cliFormOpen = true; editingClienteId = null; cliPrefill = prefill || null;
  view = 'anagrafica'; mounted = null; detailId = null; render(); window.scrollTo(0, 0);
}

/* ---------- Pre-fatturazione ---------- */
const dmy = s => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); return m ? m[3] + '/' + m[2] + '/' + m[1] : (s || ''); };
const IVA_OPTS = [[22, 'IVA 22%'], [10, 'IVA 10%'], [4, 'IVA 4%'], [0, 'Senza IVA (esente / fuori campo)']];
const nomeDest = p => nomeCliente(p.destinatario || {}) || '—';
function pfGroups(){
  const map = new Map();
  billable().forEach(j => {
    const c = (j.clienteId && clienteById(j.clienteId)) || clienteByName(j.cliente);
    const key = c ? c.id : 'n:' + norm(j.cliente);
    if (!map.has(key)) map.set(key, {key, cliente: c, nome: c ? nomeCliente(c) : j.cliente, jobs: []});
    map.get(key).jobs.push(j);
  });
  return Array.from(map.values()).map(g => { g.jobs.sort((a, b) => a.data.localeCompare(b.data) || byFascia(a, b)); return g; })
    .sort((a, b) => a.nome.localeCompare(b.nome));
}
/* manodopera: ore × persone × costo orario (Dati azienda). Se ci sono le ore e il costo orario, prende il posto dell'importo del tipo di intervento */
const costoOra = () => { const v = Number(azienda && azienda.costoOra); return isFinite(v) && v > 0 ? v : 0; };
/* giornate di lavoro: quelle già chiuse dello stesso intervento riprogrammato (campo giornate: {data, ore, pers, w}) + quella attuale (causale ORE=x;PERS=y) */
const giornateOf = j => Array.isArray(j && j.giornate) ? j.giornate.filter(g => g && Number(g.ore) > 0 && Number(g.pers) > 0) : [];
const giorniLavoro = j => { const l = giornateOf(j).map(g => ({data: g.data || '', ore: Number(g.ore), pers: Number(g.pers), prec: true})); const h = hoursOf(j);
  if (h) l.push({data: j.data || '', ore: h.ore, pers: h.pers}); l.forEach(g => { g.oreTot = round2(g.ore * g.pers); }); return l; };
const giornoTxt = g => (g.data ? dmy(g.data) : 'senza data') + ': ' + fmtOre(g.ore) + ' × ' + g.pers + (g.pers === 1 ? ' persona' : ' persone');
/* scheda intervento (ufficio/titolare): ore e persone di ogni giornata precedente, correggibili finché non è in pre-fattura */
function giornateHtml(j){
  const lock = !canWrite || !!j.preFatturaId, gl = giornateOf(j), h = hoursOf(j), tot = round2(giorniLavoro(j).reduce((a, g) => a + g.oreTot, 0));
  return gl.map((g, i) => `<div class="giorno" style="margin:0 0 6px"><b>${esc(g.data ? dmy(g.data) : 'Giorno senza data')}</b>${lock ? ' · ' + esc(fmtOre(g.ore) + ' × ' + g.pers + (Number(g.pers) === 1 ? ' persona' : ' persone')) :
      `<div class="fgrid"><select data-gio="${i}" data-gk="ore" data-id="${esc(j.id)}" aria-label="Ore del ${esc(dmy(g.data))}">${oreOpts(Number(g.ore))}</select><select data-gio="${i}" data-gk="pers" data-id="${esc(j.id)}" aria-label="Persone del ${esc(dmy(g.data))}">${persOpts(Number(g.pers))}</select></div>`}</div>`).join('')
    + `<small class="muted">${h ? 'Ultima giornata (' + esc(dmy(j.data) || '—') + '): ' + esc(hoursTxt(h)) : 'Ultima giornata: ore non ancora indicate'} · <b>Totale ${esc(fmtOre(tot))}</b> di lavoro (ore × persone, tutte le giornate)</small>`;
}
/* riprogrammazione di un lavoro non finito: le ore della giornata chiusa passano in "giornate" (contano nella manodopera) */
function giornataArchivia(old, j){
  const h = hoursOf(old); if (!h || stOf(old) === 'fatto') return;
  const g = {data: old.data || '', ore: h.ore, pers: h.pers}; if (old.workerId) g.w = old.workerId;
  const prev = giornateOf(old);
  j.giornate = prev.some(x => x.data === g.data && Number(x.ore) === g.ore && Number(x.pers) === g.pers) ? prev : prev.concat([g]).slice(-30);
}
const manodOf = j => { if (!j || (j.rip ? j.stato !== 'fatto' : stOf(j) !== 'fatto')) return null; const c = costoOra(), giorni = giorniLavoro(j);
  if (!giorni.length || !c) return null; giorni.forEach(g => { g.importo = round2(g.oreTot * c); });
  const g0 = giorni[giorni.length - 1], oreTot = round2(giorni.reduce((a, g) => a + g.oreTot, 0));
  return {giorni, ore: g0.ore, pers: g0.pers, oreTot, costo: c, importo: round2(giorni.reduce((a, g) => a + g.importo, 0))}; };
const manodRighe = (j, m) => m.giorni.map((g, i) => ({jobId: j.id, data: g.data || j.data, descrizione: jobTitolo(j) + ' – manodopera' + (m.giorni.length > 1 ? ' del ' + (g.data ? dmy(g.data) : 'giorno senza data') : ''),
  dettaglio: [i === 0 ? j.via : '', fmtOre(g.ore) + (g.pers > 1 ? ' × ' + g.pers + ' persone' : '') + ' (ore)', i === m.giorni.length - 1 ? j.noteFatt : ''].filter(Boolean).join(' – '), qta: g.oreTot, prezzo: m.costo, importo: g.importo, ore: true}));
const baseOf = j => { const m = manodOf(j); return m ? m.importo : j.rip ? round2(Number(j.importo) || 0) : importoOf(j); };
const manodTxt = m => m.giorni && m.giorni.length > 1 ? plural(m.giorni.length, 'giornata', 'giornate') + ' (' + m.giorni.map(g => (g.data ? dmy(g.data).slice(0, 5) : '—') + ' ' + fmtOre(g.ore) + (g.pers > 1 ? ' × ' + g.pers : '')).join(' + ') + ') = ' + fmtOre(m.oreTot) + ' × ' + fmtEur(m.costo) + '/ora'
  : fmtOre(m.ore) + (m.pers > 1 ? ' × ' + m.pers + ' persone = ' + fmtOre(m.oreTot) : '') + ' × ' + fmtEur(m.costo) + '/ora';
const jobTitolo = j => j.rip ? 'Riparazione ' + (j.cat === 'c' ? 'centralina' : 'motore') + ' ' + (j.num || '') + ' – ' + (j.modello || '') + (j.matricola ? ' (matr. ' + j.matricola + ')' : '') : (j.tipo || 'Intervento');
const jobTot = j => baseOf(j) + matBillable(j.id).reduce((s, m) => s + (Number(m.qta) || 0) * (matPrezzo(m) || 0), 0);
function pfTotals(sel, iva, rit){
  const imponibile = round2(sel.reduce((s, j) => s + jobTot(j), 0));
  if (rit) { const ivaImporto = round2(imponibile * iva / 100), ritenuta = round2(imponibile * 0.04), totale = round2(imponibile + ivaImporto);
    return {imponibile, ivaImporto, totale, ritenuta, netto: round2(totale - ritenuta)}; }
  const ivaImporto = round2(imponibile * iva / 100);
  return {imponibile, ivaImporto, totale: round2(imponibile + ivaImporto)};
}
function pfGroupHtml(g){
  const sel = g.jobs.filter(j => !pfOff.has(j.id));
  const iva = pfIva[g.key] !== undefined ? pfIva[g.key] : (g.cliente && Number(g.cliente.ivaDef) === 10 ? 10 : 22);
  const rit = !!(g.cliente && g.cliente.tipo === 'condominio' && g.cliente.ritenuta);
  const t = pfTotals(sel, iva, rit);
  const c = g.cliente;
  const senzaPr = sel.reduce((l, j) => l.concat(matBillable(j.id).filter(m => matPrezzo(m) === null)), []);   // avviso, non blocca
  return `<section class="panel pfgroup">
    <div class="split"><div><h3>${esc(g.nome)}</h3><div class="tags">${c ? `<span class="tag type">${tipoLabel(c)}</span><span class="muted">${esc(c.piva ? 'P.IVA ' + c.piva : (c.cf ? 'C.F. ' + c.cf : ''))}</span>` : '<span class="tag urgent">Non in anagrafica</span>'}</div></div>
      <div class="pf-total">${esc(fmtEur(t.imponibile))}<small>imponibile</small></div></div>
    ${c ? '' : `<div class="notice"><span>Per creare la pre-fattura servono i dati del cliente.</span><div class="zone-actions">
      <button class="btn small primary" data-act="pf-newcli" data-tipo="privato" data-name="${esc(g.nome)}">Crea come privato</button>
      <button class="btn small" data-act="pf-newcli" data-tipo="azienda" data-name="${esc(g.nome)}">Crea come azienda</button></div></div>`}
    ${senzaPr.length ? `<div class="notice pf-noprice"><span><b>${plural(senzaPr.length, 'materiale senza prezzo', 'materiali senza prezzo')}</b>: ${senzaPr.map(m => esc((m.descrizione || m.codice) + (m.codice ? ' (cod. ' + m.codice + ')' : ''))).join(', ')}. Nella pre-fattura vale 0 €: controlla il prezzo prima di mandarla. Puoi crearla lo stesso.</span></div>` : ''}
    <div class="pf-rows">${g.jobs.map(j => `<label class="pf-row"><input type="checkbox" data-act="pf-sel" data-id="${esc(j.id)}"${pfOff.has(j.id) ? '' : ' checked'}>
      <div class="pf-main"><strong>${esc(jobTitolo(j))}</strong> ${j.rip ? '' : tagsOf(j)}<small>${esc([dmy(j.data), j.via, j.rip ? '' : impiantiOf(j).join(' + '), manodOf(j) ? 'Manodopera ' + manodTxt(manodOf(j)) : '', j.noteFatt].filter(Boolean).join(' · '))}</small></div>
      <div class="pf-imp">${baseOf(j) === 0 ? '<span class="tag late">Importo mancante</span>' : ''}${esc(fmtEur(baseOf(j)))}</div></label>
      <div class="pf-mats">${matBillable(j.id).map(m => { const pr = matPrezzo(m); return `<div class="pf-mat"><span>${esc(/bustin/.test(matQtaTxt(m)) ? matQtaTxt(m) + ' ×' : m.qta + ' ×')} ${esc(m.descrizione || m.codice)}${pr !== null && ppcCod(m.codice) > 1 && !m.motoreId ? ' <small class="muted">' + esc(fmtEur(pr)) + ' al pezzo</small>' : ''} <small class="muted">${esc(m.codice)}</small>${pr === null ? ' <span class="tag late">Prezzo mancante</span>' : ''}</span><span>${esc(fmtEur((Number(m.qta) || 0) * (pr || 0)))}</span></div>`; }).join('')}
        <div class="pf-acts"><button class="btn small ghost pf-addmat" data-act="pf-mat" data-id="${esc(j.id)}">${ic('plus', 14)}${matBillable(j.id).length ? 'Modifica materiale' : 'Materiale usato'}</button>
        <button class="btn small ghost" data-act="pf-unsend" data-id="${esc(j.id)}">Togli dalla pre-fatturazione</button></div></div>`).join('')}</div>
    <div class="pf-foot">
      <label class="field" style="margin:0"><span>Aliquota IVA</span><select data-act="pf-iva" data-key="${esc(g.key)}">${IVA_OPTS.map(([v, l]) => `<option value="${v}"${v === iva ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
      <div class="pf-sum"><span>Imponibile ${esc(fmtEur(t.imponibile))}</span><span>IVA ${esc(fmtEur(t.ivaImporto))}</span><strong>Totale ${esc(fmtEur(t.totale))}</strong>${rit ? `<span>Ritenuta 4% −${esc(fmtEur(t.ritenuta))}</span><strong>Netto a pagare ${esc(fmtEur(t.netto))}</strong>` : ''}</div>
      <button class="btn primary" data-act="pf-create" data-key="${esc(g.key)}"${sel.length && c ? '' : ' disabled'}>${ic('download', 18)}Crea pre-fattura (PDF)</button>
    </div></section>`;
}
function pfEmesseHtml(){
  const l = prefatture.slice().sort((a, b) => (b.anno - a.anno) || (b.prog - a.prog));
  if (!l.length) return '<p class="muted">Nessuna pre-fattura emessa.</p>';
  return `<div class="rows">` + l.map(p => `<div class="row ${p.stato === 'fatturata' ? 'st-fatto' : 'st-in_corso'}">
    <div class="row-time" style="min-width:104px;white-space:nowrap">${esc(p.numero)}</div>
    <div class="row-main"><strong>${esc(nomeDest(p))}</strong> <span class="stat st-${p.stato === 'fatturata' ? 'fatto' : 'in_corso'}">${p.stato === 'fatturata' ? 'Fatturata' : 'Pre-fattura'}</span>
      <small>${esc(dmy(p.data))} · ${plural((p.righe || []).length, 'intervento', 'interventi')} · Totale ${esc(fmtEur(p.totale))}</small></div>
    <div class="acts"><button class="btn small primary" data-act="pf-pdf" data-id="${esc(p.id)}">${ic('download', 16)}PDF</button>
      <button class="btn small" data-act="pf-fatt" data-id="${esc(p.id)}">${p.stato === 'fatturata' ? 'Riporta a pre-fattura' : 'Segna come fatturata'}</button>
      <button class="btn small danger" data-act="pf-del" data-id="${esc(p.id)}">${ic('trash', 16)}Annulla</button></div></div>`).join('') + `</div>`;
}
function pfMainHtml(){
  const groups = pfGroups();
  const nJobs = groups.reduce((s, g) => s + g.jobs.length, 0);
  const tot = groups.reduce((s, g) => s + g.jobs.reduce((x, j) => x + jobTot(j), 0), 0);
  let h = `<div class="pagehead"><div><h2>Pre-fatturazione</h2><p class="sub">Gli interventi segnati come «Fatto», pronti per il documento</p></div></div>
    <div class="statline"><span><b>${nJobs}</b>da pre-fatturare</span><span><b>${esc(fmtEur(tot))}</b>imponibile</span><span><b>${prefatture.length}</b>pre-fatture emesse</span></div>`;
  if (!(azienda.ragione || '').trim()) {
    h += `<div class="notice"><span>Compila i dati della tua azienda: compaiono nell’intestazione del PDF.</span><button class="btn small" data-act="pf-az-open">Compila ora</button></div>`;
  }
  h += groups.length ? groups.map(pfGroupHtml).join('')
    : `<div class="empty"><h3>Nessun intervento da pre-fatturare</h3><p>Apri un intervento «Fatto» dalla Panoramica o dal Finder e premi l’icona verde: arriva qui con l’importo del suo tipo di intervento.</p></div>`;
  return h + `<h2 class="page-title" style="margin:8px 0 12px">Pre-fatture emesse</h2><div class="panel">${pfEmesseHtml()}</div>`;
}
function aziendaPanelInner(){
  const a = azienda || {};
  const f = (name, label, ph, span) => `<label class="field${span ? ' span2' : ''}"><span>${label}</span><input name="${name}" placeholder="${esc(ph || '')}" value="${esc(a[name] || '')}"></label>`;
  return `<summary>${ic('building', 20)}Dati della tua azienda (intestazione del PDF)</summary>
    <div class="inner"><form id="aziendaForm" autocomplete="off"><div class="fgrid">
      ${f('ragione', 'Ragione sociale')}${f('piva', 'Partita IVA')}${f('cf', 'Codice fiscale')}${f('telefono', 'Telefono')}${f('email', 'Email')}
      ${f('indirizzo', 'Indirizzo completo', 'Via, CAP, città', true)}${f('iban', 'IBAN')}${f('pagamento', 'Condizioni di pagamento', 'Es. Bonifico bancario a 30 giorni', true)}
      <label class="field"><span>Costo orario della manodopera (€ all’ora, IVA esclusa)</span><input name="costoOra" type="number" step="0.01" min="0" inputmode="decimal" placeholder="Es. 35" value="${esc(a.costoOra ? String(a.costoOra) : '')}"></label>
    </div><div class="form-actions"><button class="btn primary" type="submit">${ic('check', 18)}Salva dati azienda</button></div></form></div>`;
}
function mountPrefat(){
  $('#app').innerHTML = `<div id="pfMain"></div><details class="panel smart-panel" id="pfAzienda">${aziendaPanelInner()}</details>`;
}
function refreshPrefat(){
  const m = $('#pfMain'); if (m) m.innerHTML = pfMainHtml();
  const a = $('#pfAzienda');
  if (a && !(document.activeElement && a.contains && a.contains(document.activeElement))) a.innerHTML = aziendaPanelInner();
}
function saveAzienda(f){
  const fd = new FormData(f), g = k => String(fd.get(k) || '').trim().slice(0, 200);
  const co = parseFloat(g('costoOra').replace(',', '.'));
  azienda = {id: 'azienda', ragione: g('ragione'), piva: g('piva'), cf: g('cf'), telefono: g('telefono'), email: g('email'), indirizzo: g('indirizzo'), iban: g('iban'), pagamento: g('pagamento'), costoOra: isFinite(co) && co > 0 ? round2(co) : 0};
  persist('impostazioni', azienda);
  refreshPrefat();
  toast('Dati azienda salvati.');
}
async function pfDownload(id){
  const p = prefatture.find(x => x.id === id); if (!p) return;
  const bytes = buildPrefatturaPdf(p, azienda);
  await saveFile(p.numero + '_' + slug(nomeDest(p)) + '.pdf', bytes, 'application/pdf');
}
function pfCreate(key){
  const g = pfGroups().find(x => x.key === key);
  if (!g || !g.cliente) return;
  const sel = g.jobs.filter(j => !pfOff.has(j.id));
  if (!sel.length) return;
  const anno = new Date().getFullYear();
  const prog = prefatture.filter(p => p.anno === anno).reduce((m, p) => Math.max(m, p.prog || 0), 0) + 1;
  const c = g.cliente;
  const iva = pfIva[key] !== undefined ? pfIva[key] : (Number(c.ivaDef) === 10 ? 10 : 22);
  const rit = c.tipo === 'condominio' && !!c.ritenuta;
  const t = pfTotals(sel, iva, rit);
  const pf = {
    id: uid(), numero: 'PF-' + anno + '-' + String(prog).padStart(3, '0'), anno, prog, data: todayISO(), clienteId: c.id,
    destinatario: Object.assign({}, c),
    righe: sel.flatMap(j => (manodOf(j) ? manodRighe(j, manodOf(j))
        : [{jobId: j.id, data: j.data, descrizione: jobTitolo(j), dettaglio: [j.via, j.noteFatt].filter(Boolean).join(' – '), qta: 1, prezzo: baseOf(j), importo: baseOf(j)}])
      .concat(matBillable(j.id).map(m => { const pr = matPrezzo(m) || 0, q = Number(m.qta) || 0;
        return {jobId: j.id, data: j.data, descrizione: m.descrizione || m.codice, dettaglio: m.motoreId ? 'Motore smontato riutilizzato' : ['Cod. ' + m.codice, m.seriale ? 'S/N ' + m.seriale : ''].filter(Boolean).join(' – '), qta: q, prezzo: round2(pr), importo: round2(pr * q), materialeId: m.id}; }))),
    iva, imponibile: t.imponibile, ivaImporto: t.ivaImporto, totale: t.totale, stato: 'pre', note: '',
    ritenuta: rit ? t.ritenuta : 0, netto: rit ? t.netto : t.totale
  };
  prefatture.push(pf); persist('prefatture', pf);
  sel.forEach(j => { j.preFatturaId = pf.id; j.clienteId = c.id; if (j.rip) ripWrite(j); else persist('interventi', j);
    matBillable(j.id).forEach(m => { const patch = {preFatturaId: pf.id, aperto: false, verificato: true, clienteId: c.id, rev: (Number(m.rev) || 0) + 1};
      if (m.prezzo === null || m.prezzo === undefined) patch.prezzo = matPrezzo(m); Object.assign(m, patch);
      if (usingDb) fb.updateDoc(fb.doc(fb.db, 'materiali', m.id), patch).catch(() => {}); }); });
  render();
  toast(`Pre-fattura ${pf.numero} creata: ${fmtEur(pf.totale)}.`, 'Scarica PDF', () => pfDownload(pf.id));
  pfDownload(pf.id);
}
function pfDelete(id){
  const p = prefatture.find(x => x.id === id); if (!p) return;
  prefatture = prefatture.filter(x => x.id !== id);
  unpersist('prefatture', id);
  jobs.forEach(j => { if (j.preFatturaId === id) { j.preFatturaId = ''; persist('interventi', j); } });
  rips.concat(cens).forEach(r => { if (r.preFatturaId === id) { r.preFatturaId = ''; ripWrite(r); } });
  /* v73: anche gli interventi non in memoria (chiusi da più di 60 giorni): si liberano dalla fatturazione, poi si rileggono */
  const inMem = new Set(jobs.concat(rips, cens).map(x => x.id));
  Object.keys(fattMap).filter(k => fattMap[k] && fattMap[k].preFatturaId === id && !inMem.has(k)).forEach(k => {
    fattMap[k] = Object.assign({}, fattMap[k], {preFatturaId: ''});
    if (usingDb) fb.updateDoc(fb.doc(fb.db, 'fatturazione', k), {preFatturaId: '', agg: fb.serverTimestamp()}).catch(err => saveErr('fatturazione/' + k, err));
  });
  if (usingDb && typeof fetchMissingBillable === 'function') fetchMissingBillable();
  if (usingDb) fb.getDocs(fb.query(fb.collection(fb.db, 'materiali'), fb.where('preFatturaId', '==', id))).then(sn => sn.docs.forEach(d => { const m = d.data();
    fb.updateDoc(fb.doc(fb.db, 'materiali', m.id), {preFatturaId: '', aperto: true, rev: (Number(m.rev) || 0) + 1}).catch(() => {}); })).catch(() => {});
  render();
  toast(`Pre-fattura ${p.numero} annullata: gli interventi sono di nuovo da pre-fatturare.`);
}

