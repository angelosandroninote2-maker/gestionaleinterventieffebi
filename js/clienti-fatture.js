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
function manutStato(c){   // impianto con la manutenzione più vicina
  const l = (c.impianti || []).filter(i => i.prossima).sort((a, b) => a.prossima < b.prossima ? -1 : 1);
  if (!l.length) return null;
  const d = l[0].prossima, oggi = oggiISO(), tra30 = iso(new Date(Date.now() + 30 * 864e5));
  return {data: d, imp: l[0], scaduta: d < oggi, vicina: d >= oggi && d <= tra30};
}
const clienteById = id => clienti.find(c => c.id === id) || null;
const clienteByName = name => { const k = norm(String(name || '').trim()); return k ? (clienti.find(c => norm(nomeCliente(c)) === k) || null) : null; };
function indirizzoCliente(c){
  const loc = [c.cap, c.citta].filter(Boolean).join(' ') + (c.prov ? ' (' + c.prov + ')' : '');
  return [c.via, loc].filter(x => x && String(x).trim()).join(', ');
}
const billable = () => jobs.filter(j => stOf(j) === 'fatto' && !j.preFatturaId && j.prefat === true).concat(rips.filter(r => r.stato === 'fatto' && !r.preFatturaId && r.prefat === true));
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
  const k = norm(nomeCliente(c));
  let n = 0;
  jobs.forEach(j => { if (!j.clienteId && norm(j.cliente) === k) { j.clienteId = c.id; persist('interventi', j); n++; } });
  return n;
}
function clientiOptions(){
  return clienti.slice().sort((a, b) => nomeCliente(a).localeCompare(nomeCliente(b)))
    .map(c => `<option value="${esc(nomeCliente(c))}" label="${tipoLabel(c)}"></option>`).join('');
}
function updateClienteLink(autofill){
  const inp = $('#fCliente'), hint = $('#cliHint'), f = $('#jobForm');
  if (!inp || !hint) return;
  { const aw = $('#ammWrap'); if (aw) aw.style.display = (/condomin/i.test(inp.value) || (clienteByName(inp.value) || {}).tipo === 'condominio') ? '' : 'none'; }
  if (!inp.value.trim()) { hint.textContent = ''; return; }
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
  } else hint.textContent = 'Non è in anagrafica: potrai inserirlo dal menu Anagrafica.';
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

function buildJobPdf(j, mats, az, firma){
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
  const w = workers.find(x => x.id === j.workerId), st = stOf(j);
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
  /* materiale e manodopera con i prezzi (il PDF lo generano solo titolare e ufficio) */
  { const mo = manodOf(j), voci = [];
    if (mo) mo.giorni.forEach(g => voci.push({d: 'Manodopera' + (mo.giorni.length > 1 ? ' del ' + (g.data ? dmy(g.data) : '—') : '') + ': ' + fmtOre(g.ore) + (g.pers > 1 ? ' × ' + g.pers + ' persone' : '') + ' (ore)', q: g.oreTot, p: mo.costo, i: g.importo}));
    else if (st === 'fatto' && importoOf(j) > 0) voci.push({d: tipoText(j) || j.tipo || 'Intervento', q: 1, p: importoOf(j), i: importoOf(j)});
    (mats || []).filter(m => !m.annullato).forEach(m => { const pr = matPrezzo(m), q = Number(m.qta) || 0; voci.push({d: (m.descrizione || m.codice) + (m.codice && !m.motoreId ? ' – cod. ' + m.codice : '') + (m.seriale && !m.motoreId ? ' – S/N ' + m.seriale : ''), q, p: pr, i: pr === null ? null : round2(pr * q)}); });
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
async function jobPdf(id){
  const j = jobs.find(x => x.id === id); if (!j) return;
  if (j.clienteId && !clienteById(j.clienteId) && usingDb && fb && canWrite) { try { const cd = await fb.getDoc(fb.doc(fb.db, 'clienti', j.clienteId)); if (cd.exists() && !clienteById(j.clienteId)) clienti.push(cd.data()); } catch(e){} }
  let mats = [];
  if (usingDb && fb && canWrite) { try { const sn = await fb.getDocs(fb.query(fb.collection(fb.db, 'materiali'), fb.where('jobId', '==', id))); mats = sn.docs.map(d => d.data()).filter(m => !m.annullato); } catch(e) { mats = matOf(id).filter(m => !m.annullato); } }
  const fd = j.firmaIl ? await firmaGet(id) : null;
  let firma = null;
  if (fd && fd.data) { try { firma = {bin: atob(String(fd.data).split(',')[1] || ''), pw: fd.w || 600, ph: fd.h || 200, nome: fd.nome, ruolo: fd.ruolo, quando: fd.quando}; } catch(e){} }
  const bytes = buildJobPdf(j, mats, azienda, firma);
  await saveFile('Intervento_' + j.data + '_' + slug(j.cliente || 'cliente') + '.pdf', bytes, 'application/pdf');
  toast('PDF del lavoro generato.');
}


/* ---------- Anagrafica clienti (privati e aziende) ---------- */
function impRowHtml(i){
  i = i || {};
  const f = (k, label, o) => `<label class="field${o && o.span ? ' span2' : ''}"><span>${label}</span><input data-imp="${k}"${o && o.type ? ` type="${o.type}"` : ''} value="${esc(i[k] || '')}"></label>`;
  const tipi = [['', 'Scegli…'], ['scorrevole', 'Cancello scorrevole'], ['battente', 'Cancello a battente'], ['sbarra', 'Sbarra'], ['basculante', 'Basculante / sezionale'], ['pedonale', 'Cancello pedonale'], ['tapparelle', 'Tapparelle / tende'], ['altro', 'Altro']];
  const per = [['', 'Nessun contratto'], ['trimestrale', 'Trimestrale'], ['semestrale', 'Semestrale'], ['annuale', 'Annuale']];
  return `<div class="imp-row" data-iid="${esc(i.id || uid())}"><div class="fgrid">
    <label class="field"><span>Impianto</span><select data-imp="tipo">${opts(tipi, i.tipo || '')}</select></label>${f('posizione', 'Dove (es. ingresso carrabile)')}
    ${f('marca', 'Marca e modello motore')}${f('centralina', 'Centralina')}${f('seriale', 'Numero di serie')}${f('installato', 'Installato il', {type: 'date'})}${f('garanzia', 'Garanzia fino al', {type: 'date'})}
    <label class="field"><span>Manutenzione</span><select data-imp="manut">${opts(per, i.manut || '')}</select></label>${f('ultima', 'Ultima manutenzione', {type: 'date'})}${f('prossima', 'Prossima manutenzione', {type: 'date'})}${f('importo', 'Importo contratto (€)')}
    </div><button class="btn small danger" type="button" data-act="imp-del">${ic('trash', 14)}Togli impianto</button></div>`;
}
function condoFormHtml(v, editing){
  const inp = (name, label, o) => { o = o || {};
    return `<label class="field${o.span ? ' span2' : ''}"><span>${label}</span><input name="${name}"${o.type ? ` type="${o.type}"` : ''}${o.req ? ' required' : ''}${o.mode ? ` inputmode="${o.mode}"` : ''}${o.max ? ` maxlength="${o.max}"` : ''}${o.list ? ` list="${o.list}"` : ''}${o.ph ? ` placeholder="${esc(o.ph)}"` : ''} value="${esc(v[name] || '')}"></label>`; };
  const amm = amministratori();
  return `<form id="clienteForm" data-id="${editing ? esc(v.id) : ''}" data-tipo="condominio" autocomplete="off">
    <h2 class="page-title">${editing ? 'Modifica condominio' : 'Nuovo condominio'}</h2>
    <h3 class="fsec">${ic('condo', 18)}Dati del condominio</h3>
    <div class="fgrid">${inp('ragione', 'Denominazione', {req: true, span: true, ph: 'Es. Condominio Via Roma 12'})}
      ${inp('cf', 'Codice fiscale del condominio', {mode: 'numeric', max: 16, ph: '11 cifre, di solito inizia con 9'})}${inp('scale', 'Scale / palazzine', {ph: 'Es. Scala A, B, C'})}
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
    <h3 class="fsec">${ic('zap', 18)}Impianti installati</h3>
    <div id="impList">${(v.impianti || []).map(impRowHtml).join('')}</div>
    <button class="btn small" type="button" data-act="imp-add">${ic('plus', 14)}Aggiungi impianto</button>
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
      ${inp('cap', 'CAP', {mode: 'numeric', max: 5})}${inp('citta', 'Città')}${inp('prov', 'Provincia (sigla)', {max: 2})}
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
    const impianti = [...f.querySelectorAll('.imp-row')].map(r => { const o = {id: r.dataset.iid}; r.querySelectorAll('[data-imp]').forEach(x => { o[x.dataset.imp] = String(x.value || '').trim().slice(0, 120); }); return o; })
      .filter(o => o.tipo || o.marca || o.seriale || o.prossima || o.posizione);
    return {id: f.dataset.id || uid(), tipo: 'condominio', ragione: g('ragione'), cf: g('cf').toUpperCase().replace(/\s/g, ''), scale: g('scale'),
      via: g('via'), cap: g('cap').replace(/\D/g, '').slice(0, 5), citta: g('citta'), prov: g('prov').toUpperCase().slice(0, 2),
      ammNome: g('ammNome'), ammTel: g('ammTel'), ammCell: g('ammCell'), ammEmail: g('ammEmail'), ammPec: g('ammPec'), ammIndirizzo: g('ammIndirizzo'),
      refNome: g('refNome'), refTel: g('refTel'), accesso: g('accesso'), noteTecnico: g('noteTecnico'), impianti,
      intestazione: g('intestazione'), sdi: g('sdi').toUpperCase().replace(/\s/g, ''), pec: g('pec'), ivaDef: Number(g('ivaDef')) === 10 ? 10 : 22, ritenuta: fd.get('ritenuta') === 'on',
      telefono: g('refTel') || g('ammCell') || g('ammTel'), email: g('ammEmail'), note: g('note')};
  }
  return {
    id: f.dataset.id || uid(), tipo: f.dataset.tipo === 'azienda' ? 'azienda' : 'privato',
    nome: g('nome'), cognome: g('cognome'), ragione: g('ragione'),
    piva: g('piva').replace(/\s/g, ''), cf: g('cf').toUpperCase().replace(/\s/g, ''), sdi: g('sdi').toUpperCase().replace(/\s/g, ''),
    pec: g('pec'), referente: g('referente'), telefono: g('telefono'), email: g('email'),
    via: g('via'), cap: g('cap').replace(/\D/g, '').slice(0, 5), citta: g('citta'), prov: g('prov').toUpperCase().slice(0, 2), note: g('note')
  };
}
function cliWarnLive(f){
  const el = $('#cliWarn'); if (!el) return;
  const w = clienteWarnings(clienteFromForm(f));
  el.textContent = w.length ? 'Controlla: ' + w.join('; ') + '.' : '';
}
function mountAnagrafica(){
  const edit = editingClienteId ? clienteById(editingClienteId) : null;
  if (editingClienteId && !edit) editingClienteId = null;
  const tipo = edit ? edit.tipo : (anaTab === 'tutti' ? anaNewTipo : anaTab);
  const form = canWrite && cliFormOpen ? `<section class="panel" id="cliFormPanel">${clienteFormHtml(edit || cliPrefill, tipo, !!edit)}</section>` : '';
  const chip = (t, label, id) => `<button role="tab" data-act="ana-tab" data-tab="${t}" aria-selected="${anaTab === t}">${label} <b id="${id}"></b></button>`;
  const nuovo = !canWrite ? '' : anaTab === 'tutti'
    ? `<details class="ana-new"><summary class="btn primary">${ic('plus', 18)}Nuovo cliente</summary><div class="ana-dd">
        <button data-act="ana-new" data-tipo="privato">${ic('user', 16)}Privato</button><button data-act="ana-new" data-tipo="azienda">${ic('building', 16)}Azienda</button><button data-act="ana-new" data-tipo="condominio">${ic('condo', 16)}Condominio</button></div></details>`
    : `<button class="btn primary" data-act="ana-new" data-tipo="${anaTab}">${ic('plus', 18)}${anaTab === 'azienda' ? 'Nuova azienda' : anaTab === 'condominio' ? 'Nuovo condominio' : 'Nuovo cliente privato'}</button>`;
  $('#app').innerHTML = `<div class="pagehead"><div><h2>Anagrafica clienti</h2><p class="sub">Privati, aziende e condomini, da usare nei lavori e nelle pre-fatture</p></div>${nuovo}</div>
    ${form}
    <label class="ana-search">${ic('search', 18)}<input type="search" id="anaQ" value="${esc(anaQ)}" placeholder="Cerca nei clienti caricati…" aria-label="Cerca cliente" autocomplete="off"></label>
    <div class="ana-chips" role="tablist" aria-label="Tipo di cliente">${chip('tutti', 'Tutti', 'anaCntT')}${chip('privato', 'Privati', 'anaCntP')}${chip('azienda', 'Aziende', 'anaCntA')}${chip('condominio', 'Condomini', 'anaCntC')}
      <select id="anaCity" class="ana-city" aria-label="Filtra per città"></select></div>
    <div id="anaList"></div>`;
}
function condoCard(c, nj){
  const ind = indirizzoCliente(c), ms = manutStato(c), sameAmm = c.ammNome ? clienti.filter(x => x.tipo === 'condominio' && norm(x.ammNome || '') === norm(c.ammNome)).length : 0;
  return `<article class="worker c2">
    <div class="head"><div class="av" aria-hidden="true">${ic('condo', 18)}</div>
      <div><h3>${esc(c.ragione || '')}</h3><p class="meta">${c.cf ? 'C.F. ' + esc(c.cf) : 'Codice fiscale non inserito'}${c.scale ? ' · ' + esc(c.scale) : ''}</p></div></div>
    ${ind ? `<p class="meta">${esc(ind)}</p>` : ''}
    ${c.ammNome ? `<p class="meta"><b>Amministratore:</b> ${esc(c.ammNome)}${c.ammCell || c.ammTel ? ' · ' + esc(c.ammCell || c.ammTel) : ''}${sameAmm > 1 ? ` · <button class="linkbtn" data-act="amm-filter" data-name="${esc(c.ammNome)}">${sameAmm} condomini</button>` : ''}</p>` : ''}
    ${c.refNome || c.refTel ? `<p class="meta"><b>Sul posto:</b> ${esc([c.refNome, c.refTel].filter(Boolean).join(' · '))}</p>` : ''}
    <p class="meta">${plural((c.impianti || []).length, 'impianto', 'impianti')} · ${plural(nj.length, 'intervento', 'interventi')}${c.ritenuta ? ' · ritenuta 4%' : ''}${Number(c.ivaDef) === 10 ? ' · IVA 10%' : ''}</p>
    ${ms ? `<p class="meta ${ms.scaduta ? 'warnx' : ''}">${ms.scaduta ? 'Manutenzione scaduta il ' : 'Prossima manutenzione: '}${esc(dmy(ms.data))}${ms.imp.posizione ? ' (' + esc(ms.imp.posizione) + ')' : ''}</p>` : ''}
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
    ${c.telefono || c.email ? `<p class="meta">${[c.telefono, c.email].filter(Boolean).map(esc).join(' · ')}</p>` : ''}
    <p class="meta">${plural(nj.length, 'intervento', 'interventi')}${da.length ? ' · ' + esc(fmtEur(sum)) + ' da pre-fatturare' : ''}</p>
    <div class="acts">
      ${telBtns(c.telefono, 'btn small', 16)}
      ${canWrite ? `<button class="btn small ghost" data-act="ana-edit" data-id="${esc(c.id)}">${ic('edit', 16)}Modifica</button>` : ''}
      ${canWrite && usingDb ? `<button class="btn small ghost" data-act="sto-open" data-id="${esc(c.id)}">${ic('box', 16)}Materiale installato</button>` : ''}</div></article>`;
}
const anaTipo = c => c.tipo === 'azienda' || c.tipo === 'condominio' ? c.tipo : 'privato';
const anaIni = c => { const w = nomeCliente(c).replace(/^(condominio|condom\.?|cond\.?|studio|hotel|ditta)\s+/i, '').split(/\s+/).filter(Boolean); return ((w[0] || '?')[0] + (w[1] ? w[1][0] : '')).toUpperCase(); };
function anaRow(c){
  const t = anaTipo(c), ms = t === 'condominio' ? manutStato(c) : null;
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
function refreshAnagrafica(){
  const source = usingDb ? anaPageClientes : clienti;
  const cnt = {tutti: source.length, privato: 0, azienda: 0, condominio: 0};
  source.forEach(c => { cnt[anaTipo(c)]++; });
  const f = n => n.toLocaleString('it-IT');
  [['anaCntT', 'tutti'], ['anaCntP', 'privato'], ['anaCntA', 'azienda'], ['anaCntC', 'condominio']].forEach(([id, k]) => { const e = $('#' + id); if (e) e.textContent = f(cnt[k]); });
  const base = source.filter(c => anaTab === 'tutti' || anaTipo(c) === anaTab);
  const sel = $('#anaCity');
  if (sel) {
    const m = {}; base.forEach(c => { const k = (c.citta || '').trim(); if (k) m[k] = (m[k] || 0) + 1; });
    const cities = Object.keys(m).sort((a, b) => m[b] - m[a] || a.localeCompare(b)).slice(0, 60);
    if (anaCity && !m[anaCity]) anaCity = '';
    sel.innerHTML = `<option value="">Città: tutte</option>` + cities.map(k => `<option value="${esc(k)}"${k === anaCity ? ' selected' : ''}>${esc(k)} (${m[k]})</option>`).join('');
  }
  const q = norm(anaQ.trim());
  const list = base.filter(c => (!anaCity || (c.citta || '').trim() === anaCity) &&
    (!q || norm([nomeCliente(c), c.piva, c.cf, c.telefono, c.email, c.citta, c.via, c.ammNome, c.refNome, c.referente].join(' ')).includes(q)))
    .sort((x, y) => nomeCliente(x).localeCompare(nomeCliente(y)));
  const el = $('#anaList'); if (!el) return;
  el.innerHTML = list.length
    ? `<div class="ana-list">${list.map(anaRow).join('')}</div>
       <div class="ana-more">${anaPageLoading ? 'Caricamento…' : anaPageError ? esc(anaPageError) : `${f(anaPageClientes.length)} clienti caricati${anaPageHasMore ? ` <button class="btn small" data-act="ana-more">Carica altri 50</button>` : ' · Fine elenco'}`}</div>`
    : `<div class="empty"><h3>${anaPageLoading ? 'Caricamento clienti…' : source.length && (q || anaCity) ? 'Nessun risultato nella pagina caricata' : (anaTab === 'azienda' ? 'Nessuna azienda nella pagina caricata' : anaTab === 'condominio' ? 'Nessun condominio nella pagina caricata' : anaTab === 'privato' ? 'Nessun cliente privato nella pagina caricata' : 'Nessun cliente nella pagina caricata')}</h3>
        <p>${anaPageHasMore && (q || anaCity) ? 'La ricerca e i filtri si applicano ai clienti caricati. Carica altre pagine per ampliare i risultati.' : canWrite ? 'Usa il pulsante in alto per aggiungerne uno.' : 'Non ci sono clienti in questa pagina.'}</p>${anaPageHasMore ? `<button class="btn small" data-act="ana-more">Carica altri 50</button>` : ''}</div>`;
}
function saveCliente(f){
  const c = clienteFromForm(f);
  { const pv = clienti.find(x => x.id === c.id); if (pv && pv.matInst) c.matInst = pv.matInst; }
  const nome = nomeCliente(c);
  if (!nome) { toast('Inserisci il nome del cliente.'); return; }
  if (clienti.some(x => x.id !== c.id && norm(nomeCliente(x)) === norm(nome))) { toast('Esiste già un cliente con questo nome.'); return; }
  const i = clienti.findIndex(x => x.id === c.id);
  if (i >= 0) clienti[i] = c; else if (!usingDb) clienti.push(c);
  const ai = anaPageClientes.findIndex(x => x.id === c.id); if (ai >= 0) anaPageClientes[ai] = c; else anaPageClientes.unshift(c);
  if (clientiCompleti) { const ci = clientiCompleti.findIndex(x => x.id === c.id); if (ci >= 0) clientiCompleti[ci] = c; else clientiCompleti.unshift(c); }
  const cli = clienti.findIndex(x => x.id === c.id); if (cli >= 0) clienti[cli] = c; else clienti.unshift(c);
  persist('clienti', c); clientiCacheSave();
  const n = linkJobsByName(c);
  jobs.forEach(j => { if (j.clienteId === c.id && j.cliente !== nome) { j.cliente = nome; persist('interventi', j); } });
  const w = clienteWarnings(c);
  cliFormOpen = false; editingClienteId = null; cliPrefill = null; mounted = null; if (anaTab !== 'tutti') anaTab = anaTipo(c); anaOpen = c.id; render();
  const AF = ['ammTel', 'ammCell', 'ammEmail', 'ammPec', 'ammIndirizzo'];
  const altri = c.tipo === 'condominio' && c.ammNome ? clienti.filter(x => x.id !== c.id && x.tipo === 'condominio' && norm(x.ammNome || '') === norm(c.ammNome) && AF.some(k => (x[k] || '') !== (c[k] || ''))) : [];
  const msg = (i >= 0 ? 'Cliente aggiornato.' : 'Cliente salvato.') + (n ? ` Collegati ${plural(n, 'lavoro', 'lavori')}.` : '') + (w.length ? ' Controlla: ' + w.join('; ') + '.' : '');
  if (altri.length) toast(msg + ` Aggiornare i contatti dell’amministratore anche in ${plural(altri.length, 'altro condominio', 'altri condomini')}?`, 'Aggiorna', () => {
    altri.forEach(x => { AF.forEach(k => { x[k] = c[k] || ''; }); x.email = x.ammEmail; if (!x.refTel) x.telefono = x.ammCell || x.ammTel; persist('clienti', x); }); render(); toast('Contatti aggiornati.'); });
  else toast(msg);
}
function deleteCliente(id){
  const c = clienteById(id); if (!c) return;
  clienti = clienti.filter(x => x.id !== id);
  if (clientiCompleti) clientiCompleti = clientiCompleti.filter(x => x.id !== id);
  anaPageClientes = anaPageClientes.filter(x => x.id !== id);
  unpersist('clienti', id); clientiCacheSave();
  if (usingDb && fb) enqueue('impostazioni/clientiEliminati', async () => {
    // elenco non ancora letto su questo dispositivo: lo leggo prima, così non si perdono le eliminazioni precedenti
    if (cliDel === null) { const dd = await fb.getDoc(fb.doc(fb.db, 'impostazioni', 'clientiEliminati')); cliDel = dd.exists() ? (dd.data().ids || []) : []; }
    const ids = cliDel.filter(x => x !== id).concat([id]).slice(-1500); cliDel = ids;
    await fb.setDoc(fb.doc(fb.db, 'impostazioni', 'clientiEliminati'), {id: 'clientiEliminati', ids});
  });
  jobs.forEach(j => { if (j.clienteId === id) { j.clienteId = ''; persist('interventi', j); } });
  cliFormOpen = false; editingClienteId = null; mounted = null; render();
  toast('Cliente eliminato. Le pre-fatture già create restano invariate.');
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
  return `<section class="panel pfgroup">
    <div class="split"><div><h3>${esc(g.nome)}</h3><div class="tags">${c ? `<span class="tag type">${tipoLabel(c)}</span><span class="muted">${esc(c.piva ? 'P.IVA ' + c.piva : (c.cf ? 'C.F. ' + c.cf : ''))}</span>` : '<span class="tag urgent">Non in anagrafica</span>'}</div></div>
      <div class="pf-total">${esc(fmtEur(t.imponibile))}<small>imponibile</small></div></div>
    ${c ? '' : `<div class="notice"><span>Per creare la pre-fattura servono i dati del cliente.</span><div class="zone-actions">
      <button class="btn small primary" data-act="pf-newcli" data-tipo="privato" data-name="${esc(g.nome)}">Crea come privato</button>
      <button class="btn small" data-act="pf-newcli" data-tipo="azienda" data-name="${esc(g.nome)}">Crea come azienda</button></div></div>`}
    <div class="pf-rows">${g.jobs.map(j => `<label class="pf-row"><input type="checkbox" data-act="pf-sel" data-id="${esc(j.id)}"${pfOff.has(j.id) ? '' : ' checked'}>
      <div class="pf-main"><strong>${esc(jobTitolo(j))}</strong> ${j.rip ? '' : tagsOf(j)}<small>${esc([dmy(j.data), j.via, j.rip ? '' : impiantiOf(j).join(' + '), manodOf(j) ? 'Manodopera ' + manodTxt(manodOf(j)) : '', j.noteFatt].filter(Boolean).join(' · '))}</small></div>
      <div class="pf-imp">${baseOf(j) === 0 ? '<span class="tag late">Importo mancante</span>' : ''}${esc(fmtEur(baseOf(j)))}</div></label>
      <div class="pf-mats">${matBillable(j.id).map(m => { const pr = matPrezzo(m); return `<div class="pf-mat"><span>${esc(m.qta)} × ${esc(m.descrizione || m.codice)} <small class="muted">${esc(m.codice)}</small>${pr === null ? ' <span class="tag late">Prezzo mancante</span>' : ''}</span><span>${esc(fmtEur((Number(m.qta) || 0) * (pr || 0)))}</span></div>`; }).join('')}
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
  if (usingDb) fb.getDocs(fb.query(fb.collection(fb.db, 'materiali'), fb.where('preFatturaId', '==', id))).then(sn => sn.docs.forEach(d => { const m = d.data();
    fb.updateDoc(fb.doc(fb.db, 'materiali', m.id), {preFatturaId: '', aperto: true, rev: (Number(m.rev) || 0) + 1}).catch(() => {}); })).catch(() => {});
  render();
  toast(`Pre-fattura ${p.numero} annullata: gli interventi sono di nuovo da pre-fatturare.`);
}

