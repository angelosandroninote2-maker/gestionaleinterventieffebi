/* Base: icone, utilità, stato, logica smart, indirizzi, salvataggio, tema, link utili, componenti, menu, rendering (va caricato per primo). */
'use strict';

/* false: pagina pubblicata in Claude. true: versione da ospitare sul proprio sito (suggerimenti di indirizzo Geoapify). */
const STANDALONE = true;
const LOGO_MARK = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAGAAAABgCAMAAADVRocKAAAASFBMVEX///////7+///+/v79/f38+/v15eby0dLEr7DBcnTdOT7aERc3LzAZFhfbDhXaDhXZDxXZDhXZDhTZDhPaChDXCRDXAQRsCQzJMz6DAAAEz0lEQVR42u1Y26KrKAylA3ipLVGo/f9PnVxAUaHtmbHzMs3utgQCy8QsglXqJz/5yU/+P2Lb86Qx1hijdwD9tf9Mkt31ehUtNa78IWmVMlrvfTjRha5tlNmHSLfP53N+niLzc2j3CBej+uewCDg37IW65PNeHkOzC5HWxl4fA4zj6FEQALANAN5jB/aOpGIHDgQYgEZ5HKQJIxuJ7eSHZ68OAKpFF3BdmGgZRxAk8YshnQxsRl30l1qwTEEXtgCYVhSk+Sx5hHYHoNEJ25wodh8ipVXbnyi7EGl1sap9nijt3gN6yo/hLBmHPYAx5MHgOUnpEgInKf4DBE9tyh0Zx34HbIUNB6nPpz6cXQPApE4mwQX+9hBkLsiihEqAaTFZmWDA+SqAWQFkIs0Iflpm0DqoEdfw45mDdDNk5yC3qgBgkqp2HhKBiJ8wyY1OGeFcHKKGy4ylI02EsQJQINrzoDw/o+MRQP/1J1WneWdgD0w2XyWakd3ue0Tjze5Eog3lNJ0HzmkgQtEX8Qgk9WDNwpUFvHtDRjefUrbAAy1MpqyW6TInTlg5ui6D+YjVJzjhYCDkkAwLTNaRaJz5E28NRCS8YIUa0RnkxTSm2ibZThZc1sZpIrpQWaMC56faVgHBuUD3EhYBanvsDfQP/MG2oy4ubSET2WFQHgUAyqKRN6EQZvygcJPaIfZTc+bRqKQrWnk2DWI3F57B5fLdikZpev1mRdP2PyDaXKlOJxBNGzkYRfrQVg+JM0u94rEQLWiA92s+paVyUK0HeNCLABmxgL/4yOWFFUJzFwlMt4B0h7XgQCqfRwCpB3JyHJk4Pq1HhWQal2K6lGCuMGQ4ciefG+FNTQZOYwwAcYUTWnj0CCUhlhE/PI3HQh4Z86jVZB6WwAdhzexj7Wefpok707nAS5+fucluT3wtlcxvHx2FaNcka+tPJJv17Yp2KPrmUiWasG38txUtqwcgeS8ntXSAzOjmXF5/QuKAY17I7GOaXmJF82m9jD1ryYx5w/xdAEKsrI5IVwWIJztZbDzcXaZT9kI2tgwuJ9MRTYbi8X2WEOH71ggxNCDFEPjdDbN8nJILfBVDPrAuB0mk9OiPPOC96LR3tHkqEE01J77tH4+Oxx8XThV8BJorP+5J1pi1Yek7b9nYL6qJwzZv858uANCWpxmFdiYG0RGM+3XsoVfSOCyGizEtI336AFCNkF4uVe9XC20PvxRlAFriIK4vAWOvtYwZjgCN2TU2StkkOhbH4w9STLT+tkqvuo+1JtM6BGFdFfai230VXCTTbi+19p6rhvUiQH8GwL19DXCLB7OOF0lav9H2Y+2iUQy6MgA+NgZYGd7db/d+o3UVbV1Q+ksAOgF0KSEE4CONF+TmKwC99cBuPLCbe95q5jMPlmcQs03ncd5pRrRoqT57Brss6lSeKf1rrbnfD3o1RP8EYJOmvX0NsAvKNmCV8H0SopMecssulXmgi2mqLb8eLhrv0JY9KKVpHYBfofZEI2OuPjr5Y3nzF4AS0Zr3AF2UNgHoGkC/WPKC8rv7e4DtZnfwgMuWfbnZvXkGOcCtBGDeAdR2U1PxgGuuPfhTAyBmN2UmG912q7Sq4Wus+aw1EcDoZmNpM8Vixlnu/clPfvKTn5wofwPWLf22poJ/3QAAAABJRU5ErkJggg==';
const LOGO_BIG = 'data:image/png;base64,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';

/* ---------- icone ---------- */
const ICONS = {
  key:'<path d="m15.5 7.5 2.3 2.3a1 1 0 0 0 1.4 0l2.1-2.1a1 1 0 0 0 0-1.4L19 4"/><path d="m21 2-9.6 9.6"/><circle cx="7.5" cy="15.5" r="5.5"/>',
  gauge:'<path d="m12 14 4-4"/><path d="M3.34 19a10 10 0 1 1 17.32 0"/>',
  home:'<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  clipadd:'<rect width="8" height="4" x="8" y="2" rx="1" ry="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M9 14h6"/><path d="M12 17v-6"/>',
  usercheck:'<path d="m16 11 2 2 4-4"/><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/>',
  motor:'<rect x="2" y="4" width="15" height="12" rx="2"/><path d="M7 4v12M12 4v12M17 10h5M6 16v4M13 16v4M3 20h13"/>',
  board:'<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M11 9h4a2 2 0 0 0 2-2V3"/><circle cx="9" cy="9" r="2"/><path d="M7 21v-4a2 2 0 0 1 2-2h4"/><circle cx="15" cy="15" r="2"/>',
  forklift:'<path d="M12 12H5a2 2 0 0 0-2 2v5"/><path d="M15 19h7"/><path d="M16 19V2"/><path d="M6 12V7a2 2 0 0 1 2-2h2.172a2 2 0 0 1 1.414.586l3.828 3.828A2 2 0 0 1 16 10.828"/><path d="M7 19h4"/><circle cx="13" cy="19" r="2"/><circle cx="5" cy="19" r="2"/>',
  bookuser:'<path d="M15 13a3 3 0 1 0-6 0"/><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H19a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H6.5a1 1 0 0 1 0-5H20"/><circle cx="12" cy="8" r="2"/>',
  receipt:'<path d="M15.828 14.829a4 4 0 0 1-5.656 0 4 4 0 0 1 0-5.657 4 4 0 0 1 5.656 0"/><path d="M4 3a1 1 0 0 1 1-1 1.3 1.3 0 0 1 .7.2l.933.6a1.3 1.3 0 0 0 1.4 0l.934-.6a1.3 1.3 0 0 1 1.4 0l.933.6a1.3 1.3 0 0 0 1.4 0l.933-.6a1.3 1.3 0 0 1 1.4 0l.934.6a1.3 1.3 0 0 0 1.4 0l.933-.6A1.3 1.3 0 0 1 19 2a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1 1.3 1.3 0 0 1-.7-.2l-.933-.6a1.3 1.3 0 0 0-1.4 0l-.934.6a1.3 1.3 0 0 1-1.4 0l-.933-.6a1.3 1.3 0 0 0-1.4 0l-.933.6a1.3 1.3 0 0 1-1.4 0l-.934-.6a1.3 1.3 0 0 0-1.4 0l-.933.6a1.3 1.3 0 0 1-.7.2 1 1 0 0 1-1-1z"/><path d="M8 12h5"/>',
  package:'<path d="M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z"/><path d="M12 22V12"/><polyline points="3.29 7 12 12 20.71 7"/><path d="m7.5 4.27 9 5.15"/>',
  hardhat:'<path d="M10 10V5a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v5"/><path d="M14 6a6 6 0 0 1 6 6v3"/><path d="M4 15v-3a6 6 0 0 1 6-6"/><rect x="2" y="15" width="20" height="4" rx="1"/>',
  userkey:'<path d="M20 11v6"/><path d="M20 13h2"/><path d="M3 21v-2a4 4 0 0 1 4-4h6a4 4 0 0 1 2.072.578"/><circle cx="10" cy="7" r="4"/><circle cx="20" cy="19" r="2"/>',
  van:'<path d="M13 6v5a1 1 0 0 0 1 1h6.102a1 1 0 0 1 .712.298l.898.91a1 1 0 0 1 .288.702V17a1 1 0 0 1-1 1h-3"/><path d="M5 18H3a1 1 0 0 1-1-1V8a2 2 0 0 1 2-2h12c1.1 0 2.1.8 2.4 1.8l1.176 4.2"/><path d="M9 18h5"/><circle cx="16" cy="18" r="2"/><circle cx="7" cy="18" r="2"/>',
  bookopen:'<path d="M12 5v16"/><path d="M16 13h2"/><path d="M16 9h2"/><path d="M20.001 19A2 2 0 0 0 22 17V5a2 2 0 0 0-1.999-2L16 3.002A5 5 0 0 0 12 5a5 5 0 0 0-4-2H4a2 2 0 0 0-2 2v12a2 2 0 0 0 1.999 2H8a5 5 0 0 1 4 2 5 5 0 0 1 4-2z"/><path d="M6 13h2"/><path d="M6 9h2"/>',
  wrench:'<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.106-3.105c.32-.322.863-.22.983.218a6 6 0 0 1-8.259 7.057l-7.91 7.91a1 1 0 0 1-2.999-3l7.91-7.91a6 6 0 0 1 7.057-8.259c.438.12.54.662.219.984z"/>',
  calendar:'<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4M16 2v4"/>',
  userplus:'<circle cx="9" cy="8" r="4"/><path d="M2 21c0-4 3-6 7-6s7 2 7 6M19 8v6M16 11h6"/>',
  more:'<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
  logout:'<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  phone:'<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/>',
  pin:'<path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0z"/><circle cx="12" cy="10" r="3"/>',
  clock:'<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  check:'<path d="M20 6 9 17l-5-5"/>',
  zap:'<path d="M13 2 3 14h9l-1 8 10-12h-9z"/>',
  users:'<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/>',
  chat:'<path d="M21 11.5a8.4 8.4 0 0 1-12.2 7.5L3 21l2-5.6A8.4 8.4 0 1 1 21 11.5z"/>',
  edit:'<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  trash:'<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>',
  eye:'<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon:'<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
  sparkles:'<path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
  alert:'<path d="M12 9v4M12 17h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/>',
  copy:'<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  download:'<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
  left:'<path d="m15 18-6-6 6-6"/>',
  right:'<path d="m9 18 6-6-6-6"/>',
  x:'<path d="M18 6 6 18M6 6l12 12"/>',
  box:'<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="M3 8l9 5 9-5M12 13v8"/>',
  boxout:'<path d="M21 10V8l-9-5-9 5v8l9 5 3-1.7"/><path d="M3 8l9 5 9-5M12 13v8M17 17h5M19.5 14.5 22 17l-2.5 2.5"/>',
  scan:'<path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2M7 8v8M10 8v8M13 8v8M17 8v8"/>',
  bell:'<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
  grid:'<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  timeline:'<path d="M3 6h10M7 12h14M3 18h8"/>',
  list:'<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  archive:'<rect x="2" y="3" width="20" height="5" rx="1"/><path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8M10 12h4"/>',
  search:'<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  contact:'<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="11" r="2.5"/><path d="M5.5 17a4 4 0 0 1 7 0M15 9h3M15 13h3"/>',
  printer:'<path d="M6 9V3h12v6"/><rect x="6" y="14" width="12" height="7"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/>',
  filetext:'<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>',
  condo:'<path d="M3 21h18M5 21V4h9v17M14 9h5v12M8 7.5h3M8 11h3M8 14.5h3M16.5 12.5h0M16.5 16h0"/>',
  building:'<rect x="4" y="3" width="16" height="18" rx="1"/><path d="M9 7h2M13 7h2M9 11h2M13 11h2M9 15h2M13 15h2"/>',
  user:'<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  gate:'<path d="M3 21V8M21 21V8M3 11h18M3 18h18M9 11v7M15 11v7"/><path d="M9.5 5.5a3.5 3.5 0 0 1 5 0M7 3a7 7 0 0 1 10 0"/>'
};
const ic = (n, s) => { s = s || 18; return `<svg class="ic" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n] || ''}</svg>`; };

/* ---------- utilità ---------- */
const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const pad = n => String(n).padStart(2, '0');
const iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const parseISO = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const shift = (s, n) => { const d = parseISO(s); d.setDate(d.getDate() + n); return iso(d); };
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const todayISO = () => iso(new Date());
const fmtLong = s => !/^\d{4}-\d{2}-\d{2}$/.test(s || '') ? 'Da programmare' : cap(parseISO(s).toLocaleDateString('it-IT', {weekday:'long', day:'numeric', month:'long', year:'numeric'}));
const fmtShort = s => !/^\d{4}-\d{2}-\d{2}$/.test(s || '') ? 'Da programmare' : parseISO(s).toLocaleDateString('it-IT', {weekday:'short', day:'numeric', month:'short'});
const fmtCreated = s => { const d = s ? new Date(s) : null; return d && !Number.isNaN(d.getTime()) ? d.toLocaleString('it-IT', {day:'2-digit', month:'2-digit', year:'numeric', hour:'2-digit', minute:'2-digit'}) : ''; };
const digits = p => String(p || '').replace(/[^\d+]/g, '');
const initials = n => String(n).trim().split(/\s+/).slice(0, 2).map(w => w.charAt(0).toUpperCase()).join('') || '?';
const plural = (n, one, many) => n + ' ' + (n === 1 ? one : many);
const fmtDur = m => { m = Number(m) || 0; if (!m) return ''; const h = Math.floor(m / 60), r = m % 60; return (h ? h + ' h' : '') + (r ? (h ? ' ' : '') + r + ' min' : ''); };
const toMin = t => { const p = String(t).split(':').map(Number); return p[0] * 60 + (p[1] || 0); };
const fmtMin = m => pad(Math.floor(m / 60)) + ':' + pad(m % 60);
const nowMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
const STATI = {da_fare:'Da fare', in_corso:'In corso', fatto:'Fatto', da_completare:'Da completare', non_fatto:'Non fatto'};
const NEXT = {da_fare:'in_corso', in_corso:'fatto', fatto:'da_fare', da_completare:'da_fare', non_fatto:'da_fare'};
const isClosed = st => st === 'fatto' || st === 'non_fatto' || st === 'da_completare';
/* «Da completare» (lavoro iniziato, bisogna tornare) e «Non fatto»: li riprogramma l'ufficio, che li rimette «Da fare» */
const daRiprogr = st => st === 'non_fatto' || st === 'da_completare';
const hhmm = s => { const d = new Date(s); return isNaN(d) ? '' : d.toLocaleTimeString('it-IT', {hour: '2-digit', minute: '2-digit'}); };
const whenTxt = s => { const d = new Date(s); if (isNaN(d)) return ''; const t = new Date(); const y = new Date(t.getTime() - 864e5);
  const same = (a, b) => a.toDateString() === b.toDateString();
  return (same(d, t) ? 'oggi' : same(d, y) ? 'ieri' : d.toLocaleDateString('it-IT', {day: 'numeric', month: 'short'})) + ' alle ' + hhmm(s); };
const stOf = j => STATI[j.stato] ? j.stato : 'da_fare';
const isActive = w => w.attivo !== false;
const durOf = j => Number(j.durata) || 60;
/* fasce orarie al posto degli orari */
const FASCE = [['', 'Non indicata'], ['mattina', 'Mattina'], ['pomeriggio', 'Pomeriggio']];
const FASCIA_LABEL = {mattina: 'Mattina', pomeriggio: 'Pomeriggio'};
const FASCIA_ORD = {mattina: 1, pomeriggio: 2, '': 3};
function fasciaOf(j){
  if (j.fascia === 'mattina' || j.fascia === 'pomeriggio') return j.fascia;
  if (j.ora && /^\d{1,2}:\d{2}$/.test(String(j.ora))) return toMin(j.ora) < 13 * 60 ? 'mattina' : 'pomeriggio';
  return '';
}
const fasciaLabel = j => FASCIA_LABEL[fasciaOf(j)] || 'Senza fascia';
const byFascia = (a, b) => FASCIA_ORD[fasciaOf(a)] - FASCIA_ORD[fasciaOf(b)] || (a.cliente || '').localeCompare(b.cliente || '');
const byOra = byFascia;
const tipoText = j => j.tipo ? j.tipo + (j.durata ? ' · ' + fmtDur(j.durata) : '') : (j.durata ? fmtDur(j.durata) : '');
function colorOf(w){
  if (!w) return -1;
  if (Number.isInteger(w.colore)) return ((w.colore % 8) + 8) % 8;
  let h = 0; for (const c of String(w.id)) h = (h * 31 + c.charCodeAt(0)) | 0;
  return Math.abs(h) % 8;
}
const cls = w => w ? 'c' + colorOf(w) : 'c-none';
/* giornata di lavoro standard: 8 ore di capacità per ogni lavoratore */
const DAY_CAP = 480;
const capOf = () => DAY_CAP;

/* ---------- stato ---------- */
let exWorkers = [];   // lavoratori eliminati (v74): solo id, nome e colore, per sapere chi ha fatto gli interventi già chiusi
let workers = [], jobs = [], tipi = [], clienti = [], prefatture = [], azienda = {};
let view = 'panoramica', mounted = null;
let articoli = [], codeMap = {};            // magazzino: articoli e codice a barre -> articolo
let magTab = 'carico', magQ = '', magFlt = '', inv = null, artId = null, artMov = [], artMovUnsub = null, artMovKey = '';

let materiali = [], matLoaded = false, artLoaded = false, matBusy = {};   // ufficio: materiale aperto (da scaricare/verificare/pre-fatturare)
let matW = {}, matUnsubW = null, matKeyW = '', matD = {}, matUnsubD = null, matKeyD = '', wMat = {};
let catDocs = [], catArr = [];                                         // catalogo senza prezzi (per i lavoratori)
let listinoDocs = [], listMap = {}, listArr = [], catQ = '', catLoad = '', impPrev = null, abbQ = '';                           // spari di questa sessione (per annullare)
const MOTIVI_RETT = [['conteggio', 'Conteggio sbagliato'], ['rotto', 'Pezzo rotto'], ['reso', 'Reso al fornitore'], ['garanzia', 'Sostituzione in garanzia'], ['altro', 'Altro']];
let assMode = (window.innerWidth >= 900) ? 'fasce' : 'elenco';
let date = todayISO();
let datePicked = false;
let canWrite = true;
let usingDb = false, dbh = null;
let detailId = null;
let anaTab = 'tutti', anaQ = '', anaCity = '', anaLim = 30, anaOpen = null, anaNewTipo = 'privato', cliFormOpen = false, editingClienteId = null, cliPrefill = null;
let anaPageClientes = [], anaPageCursor = null, anaPageLoading = false, anaPageHasMore = true, anaPageError = '';
const ANA_PAGE_SIZE = 50;
let clientiLoaded = false, clientiLoading = false, clientiCompleti = null;
let pfOff = new Set(), pfIva = {};
let assSub = 'giornata';
let fotoW = {}, fotoD = {};              // foto per intervento: del lavoratore (giorno visto) e del dettaglio aperto
let fotoUnsubW = null, fotoKeyW = '', fotoUnsubD = null, fotoKeyD = '';
const MAX_FOTO = 8;
const APP_URL = location.origin + location.pathname.replace(/[^\/]*$/, '');
let wzWorker = '', wzDate = todayISO(), wzOther = false, wzSel = new Set();
let editingJobId = null, draftJob = null, editingWorkerId = null;
let riprogrId = null;   // intervento aperto con «Riprogramma» (v73): al salvataggio torna «Da fare» anche se la data non cambia
const flt = {q:'', da:'', a:'', stato:'', w:'', automazione:'', urgenza:'', imp:''};

const workerMap = () => Object.fromEntries(workers.map(w => [w.id, w]));
/* lavoratori letti dall'archivio: quelli con eliminato:true (v74) non sono più in elenco, resta solo il nome */
function workersSet(l){ exWorkers = l.filter(w => w && w.eliminato); workers = l.filter(w => w && !w.eliminato); }
const exWorkerOf = id => id ? exWorkers.find(w => w.id === id) : undefined;
/* chi ha l'intervento: se è già chiuso vale anche un lavoratore eliminato */
const workerDi = (j, wById) => wById[j.workerId] || (isClosed(stOf(j)) ? exWorkerOf(j.workerId) : undefined);
const dayJobs = d => jobs.filter(j => j.data === d).sort(byOra);
const unassignedOf = (list, wById) => list.filter(j => !wById[j.workerId]);
const sortedWorkers = () => workers.slice().sort((a, b) => a.nome.localeCompare(b.nome));
const loadOf = (w, day) => day.filter(j => j.workerId === w.id).reduce((s, j) => s + durOf(j), 0);
const pctOf = (w, day) => Math.round(loadOf(w, day) / capOf(w) * 100);

/* apre in automatico il giorno di lavoro che ha interventi */
function pickInitialDate(){
  if (datePicked || !jobs.length) return;
  datePicked = true;
  const t = todayISO();
  if (jobs.some(j => j.data === t)) return;
  const dates = [...new Set(jobs.map(j => j.data))].sort();
  date = dates.find(d => d > t) || dates[dates.length - 1];
}

/* ---------- logica "smart" ---------- */

/* tipi di intervento: ognuno ha la sua durata */
const TIPI_DEFAULT = [
  {id: 't-sopralluogo', nome: 'Sopralluogo', durata: 30, prezzo: 50},
  {id: 't-motore-cancello', nome: 'Installazione motore cancello', durata: 120, prezzo: 400},
  {id: 't-sbarra', nome: 'Installazione sbarra', durata: 120, prezzo: 400},
  {id: 't-riparazione', nome: 'Riparazione', durata: 60, prezzo: 200}
];
const DUR_CHOICES = [15, 30, 45, 60, 90, 120, 150, 180, 240, 300, 360, 480];
const getTipi = () => tipi.length ? tipi : TIPI_DEFAULT;
function ensureTipiSeeded(){
  if (tipi.length) return;
  tipi = TIPI_DEFAULT.map(t => Object.assign({}, t));
  tipi.forEach(t => persist('tipi', t));
}
const fasciaLoad = (w, day, f) => day.filter(j => j.workerId === w.id && fasciaOf(j) === f).reduce((s, j) => s + durOf(j), 0);
function suggest(j, day){
  const act = workers.filter(isActive);
  if (!act.length) return null;
  const f = fasciaOf(j);
  const score = w => loadOf(w, day) / capOf(w) + (f ? fasciaLoad(w, day, f) / (capOf(w) / 2) : 0);
  const best = act.slice().sort((a, b) => score(a) - score(b) || a.nome.localeCompare(b.nome))[0];
  return {w: best};
}
function autoAssign(){
  const wById = workerMap();
  const day = dayJobs(date);
  const un = unassignedOf(day, wById).filter(j => !workerDi(j, wById)).sort((a, b) => prioRank(b) - prioRank(a) || byFascia(a, b));
  if (!un.length || !workers.some(isActive)) return;
  un.forEach(j => { const s = suggest(j, day); if (!s) return; j.workerId = s.w.id; persist('interventi', j); });
  render();
  toast(plural(un.length, 'intervento assegnato', 'interventi assegnati') + '.');
}

/* compilazione automatica da un messaggio incollato */
function parseText(raw){
  const out = {};
  let s = String(raw || '').replace(/\r/g, '');
  const today = new Date();
  let m = s.match(/https?:\/\/(?:www\.)?(?:google\.[a-z.]+\/maps|maps\.app\.goo\.gl|goo\.gl\/maps|maps\.google\.[a-z.]+)\S*/i);
  if (m) { out.maps = m[0].replace(/[).,;]+$/, ''); s = s.replace(m[0], ' '); }
  m = s.match(/(-?\d{1,2}\.\d{3,})\s*,\s*(-?\d{1,3}\.\d{3,})/);
  if (m) { if (!out.maps) out.maps = m[1] + ', ' + m[2]; s = s.replace(m[0], ' '); }
  m = s.match(/\b(oggi|domani|dopodomani)\b/i);
  if (m) { out.data = shift(todayISO(), {oggi:0, domani:1, dopodomani:2}[m[1].toLowerCase()]); s = s.replace(m[0], ' '); }
  else {
    m = s.match(/\b(\d{1,2})[\/\-](\d{1,2})(?:[\/\-](\d{2,4}))?\b/) || s.match(/\b(\d{1,2})\.(\d{1,2})\.(\d{2,4})\b/);
    if (m) {
      const dd = +m[1], mm = +m[2]; let yy = m[3] ? +m[3] : today.getFullYear(); if (yy < 100) yy += 2000;
      if (dd >= 1 && dd <= 31 && mm >= 1 && mm <= 12) { out.data = yy + '-' + pad(mm) + '-' + pad(dd); s = s.replace(m[0], ' '); }
    }
  }
  /* fascia oraria: dalle parole mattina/pomeriggio oppure da un orario */
  if (/\w*mattin\w*/i.test(s)) { out.fascia = 'mattina'; s = s.replace(/\w*mattin\w*/ig, ' '); }
  else if (/\w*pomerigg\w*/i.test(s)) { out.fascia = 'pomeriggio'; s = s.replace(/\w*pomerigg\w*/ig, ' '); }
  m = s.match(/\b(?:alle(?:\s+ore)?|ore|h)\s*(\d{1,2})(?:\s*[:.h]\s*(\d{2}))?\b/i);
  let hh = null, mi = 0;
  if (m) { hh = +m[1]; mi = m[2] ? +m[2] : 0; }
  else { m = s.match(/\b([01]?\d|2[0-3])[:h]([0-5]\d)\b/); if (m) { hh = +m[1]; mi = +m[2]; } }
  if (m && hh !== null && hh <= 23 && mi <= 59) { if (!out.fascia) out.fascia = hh < 13 ? 'mattina' : 'pomeriggio'; s = s.replace(m[0], ' '); }
  const phones = s.match(/(?:\+|00)?\d[\d\s().\-]{6,}\d/g) || [];
  for (const p of phones) {
    const n = p.replace(/\D/g, '');
    if (n.length >= 8 && n.length <= 13) { out.telefono = p.trim().replace(/\s+/g, ' '); s = s.replace(p, ' '); break; }
  }
  if (/urgentissim|molto urgent|chiamat\w* pi[uù] volte/i.test(s)) { out.priorita = 'urgentissimo'; s = s.replace(/\bmolto urgent\w*/ig, ' ').replace(/\burgent\w*/ig, ' ').replace(/\bchiamat\w* pi[uù] volte/ig, ' '); }
  else if (/urgent/i.test(s)) { out.priorita = 'urgente'; s = s.replace(/\burgent\w*/ig, ' '); }
  m = s.match(/\b(?:via|viale|piazza|piazzale|corso|largo|vicolo|strada|contrada|località)\s+[^\n]+/i);
  if (m) {
    let v = m[0].split(/\s[-–]\s/)[0].replace(/\s{2,}/g, ' ');
    v = v.replace(/(?:[\s,;.\-–]|\b(?:il|alle|ore|del|dal|per|e)\b)+$/i, '').trim();
    out.via = v; s = s.replace(m[0], ' ');
  }
  m = s.match(/(?:[Cc]liente|[Nn]ome|[Ss]ignor[ae]?|[Ss]ig\.ra|[Ss]ig\.)\s*[:\-]?\s*([A-ZÀ-Ý][\p{L}'’]+(?:\s+[A-ZÀ-Ý][\p{L}'’]+){0,2})/u);
  if (m) out.cliente = m[1].trim();
  else {
    /* nome da solo su una riga, oppure primo pezzo prima della virgola (es. "Mario Rossi, via Roma 3…") */
    const line = s.split(/[\n,;]/).map(x => x.trim()).find(x => /^[A-ZÀ-Ý][\p{L}'’]+(?:\s+[A-ZÀ-Ý][\p{L}'’]+){0,3}$/u.test(x));
    if (line) out.cliente = line;
  }
  /* tipo di intervento: se il messaggio contiene il nome di un tipo (es. "sopralluogo") */
  const nr = norm(raw);
  const tp = getTipi().slice().sort((a, b) => b.nome.length - a.nome.length).find(t => nr.includes(norm(t.nome)));
  if (tp) out.tipo = tp.nome;
  const t = String(raw || '').trim();
  if (t) out.descrizione = t.slice(0, 800);
  return out;
}

/* ---------- indirizzi: suggerimenti e link Google Maps automatico ---------- */
const CITIES = ['Agrigento','Alessandria','Ancona','Aosta','Arezzo','Ascoli Piceno','Asti','Avellino','Bari','Barletta','Belluno','Benevento','Bergamo','Biella','Bologna','Bolzano','Brescia','Brindisi','Busto Arsizio','Cagliari','Caltanissetta','Campobasso','Caserta','Catania','Catanzaro','Cesena','Chieti','Cinisello Balsamo','Como','Cosenza','Cremona','Crotone','Cuneo','Enna','Ferrara','Firenze','Foggia','Forlì','Frosinone','Genova','Gorizia','Grosseto','Imperia','Isernia','L\'Aquila','La Spezia','Latina','Lecce','Lecco','Legnano','Livorno','Lodi','Lucca','Macerata','Mantova','Massa','Matera','Messina','Milano','Modena','Monza','Napoli','Novara','Nuoro','Oristano','Padova','Palermo','Parma','Pavia','Perugia','Pesaro','Pescara','Piacenza','Pisa','Pistoia','Pordenone','Potenza','Prato','Ragusa','Ravenna','Reggio Calabria','Reggio Emilia','Rho','Rieti','Rimini','Roma','Rovigo','Salerno','Sassari','Savona','Sesto San Giovanni','Siena','Siracusa','Sondrio','Taranto','Teramo','Terni','Torino','Trapani','Trento','Treviso','Trieste','Udine','Varese','Venezia','Verbania','Vercelli','Verona','Vibo Valentia','Vicenza','Viterbo'];
const STREET_TYPES = ['Via','Viale','Piazza','Piazzale','Corso','Largo','Vicolo','Strada','Contrada','Località','Lungomare','Lungotevere','Borgo','Salita','Traversa','Circonvallazione'];
const normChar = c => { const n = c.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); return n.length === 1 ? n : (c.toLowerCase().charAt(0) || c); };
const norm = s => String(s == null ? '' : s).split('').map(normChar).join('');
const genMapsLink = a => { a = String(a || '').trim(); return a ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(a) : ''; };
let mapsAuto = true, mapsTimer = null, acItems = [], acActive = -1;
let addrHook = null, acRemote = [], acRemoteFor = '', pickedVia = '';

function addressBook(){
  const map = new Map();
  jobs.forEach(j => {
    const via = String(j.via || '').trim();
    if (!via) return;
    const k = norm(via);
    const e = map.get(k) || {via, maps:'', count:0, last:''};
    e.count++;
    if ((j.data || '') >= e.last) { e.last = j.data || ''; e.via = via; }
    if (j.maps) e.maps = j.maps;
    map.set(k, e);
  });
  return Array.from(map.values());
}
function suggestAddress(raw){
  const text = String(raw || '');
  const q = norm(text.trim());
  if (q.length < 2) return [];
  const tokens = q.split(/[\s,]+/).filter(Boolean);
  const out = [];
  addressBook().forEach(e => {
    const n = norm(e.via);
    if (n === q || !tokens.every(t => n.includes(t))) return;
    out.push({text: e.via, maps: e.maps, kind: 'storico', score: (n.startsWith(q) ? 2000 : 0) + e.count * 10, meta: e.count > 1 ? 'usato ' + e.count + ' volte' : 'già usato'});
  });
  const ci = text.lastIndexOf(',');
  if (ci >= 0) {
    const head = text.slice(0, ci).trim(), tail = norm(text.slice(ci + 1).trim());
    if (head && tail) CITIES.filter(c => { const n = norm(c); return n.startsWith(tail) && n !== tail; }).slice(0, 5)
      .forEach(c => out.push({text: head + ', ' + c, maps: '', kind: 'città', score: 500, meta: 'città'}));
  } else if (!/\s/.test(text.trim())) {
    STREET_TYPES.filter(t => { const n = norm(t); return n.startsWith(q) && n !== q; })
      .forEach(t => out.push({text: t + ' ', maps: '', kind: 'tipo', score: 100, meta: 'tipo di strada'}));
  }
  return out.sort((a, b) => b.score - a.score).slice(0, 6);
}
function hl(text, tokens){
  const n = norm(text);
  const marks = new Array(text.length).fill(false);
  tokens.forEach(t => {
    if (!t) return;
    let i = n.indexOf(t);
    while (i >= 0) { for (let k = i; k < i + t.length; k++) marks[k] = true; i = n.indexOf(t, i + t.length); }
  });
  let out = '', open = false;
  for (let i = 0; i < text.length; i++) {
    if (marks[i] && !open) { out += '<b>'; open = true; }
    else if (!marks[i] && open) { out += '</b>'; open = false; }
    out += esc(text[i]);
  }
  return out + (open ? '</b>' : '');
}
function acClose(){
  const via = $('#fVia'), list = $('#acList');
  if (list) { list.hidden = true; list.innerHTML = ''; }
  if (via) { via.setAttribute('aria-expanded', 'false'); via.removeAttribute('aria-activedescendant'); }
  acItems = []; acActive = -1;
}
function acCompose(text){
  const local = suggestAddress(text);
  const remote = (addrHook && acRemoteFor === text) ? acRemote : [];
  if (!remote.length) return local;
  const hist = local.filter(s => s.kind === 'storico').slice(0, 3);
  const seen = new Set(hist.map(s => norm(s.text)));
  return hist.concat(remote.filter(s => !seen.has(norm(s.text)))).slice(0, 8);
}
function acRender(){
  const via = $('#fVia'), list = $('#acList');
  if (!via || !list) return;
  acItems = acCompose(via.value); acActive = -1;
  if (!acItems.length) { acClose(); return; }
  const tokens = norm(via.value).split(/[\s,]+/).filter(Boolean);
  list.innerHTML = acItems.map((s, i) => `<div class="ac-item" role="option" id="ac-${i}" data-i="${i}" aria-selected="false">${ic(s.kind === 'storico' ? 'clock' : 'pin', 16)}<span>${hl(s.text, tokens)}</span><small>${esc(s.meta)}</small></div>`).join('')
    + (addrHook && acItems.some(s => s.kind === 'remote') ? '<div class="ac-attr">' + addrHook.attribution + '</div>' : '');
  list.hidden = false;
  via.setAttribute('aria-expanded', 'true');
}
function acRefresh(){
  acRender();
  if (addrHook) addrHook.query(($('#fVia') || {}).value || '');
}
function acMove(d){
  if (!acItems.length) return;
  acActive = acActive < 0 ? (d > 0 ? 0 : acItems.length - 1) : (acActive + d + acItems.length) % acItems.length;
  document.querySelectorAll('.ac-item').forEach((el, i) => {
    el.setAttribute('aria-selected', i === acActive ? 'true' : 'false');
    if (i === acActive && el.scrollIntoView) el.scrollIntoView({block:'nearest'});
  });
  const via = $('#fVia'); if (via) via.setAttribute('aria-activedescendant', 'ac-' + acActive);
}
function setMaps(v){ const m = $('#fMaps'); if (m) m.value = v; updateMapsHint(); }
function updateMapsHint(){
  const h = $('#mapsHint'), m = $('#fMaps');
  if (!h || !m) return;
  const v = m.value.trim();
  if (!v) { h.textContent = 'Si compila da solo mentre scrivi la via. Puoi anche incollare un link o le coordinate GPS.'; return; }
  const href = /^https?:\/\//i.test(v) ? v : genMapsLink(v);
  h.innerHTML = (mapsAuto ? 'Link creato in automatico dalla via. ' : 'Link o coordinate inseriti da te. ') + `<a href="${esc(href)}" target="_blank" rel="noopener">Verifica su Google Maps</a>`;
}
function scheduleMaps(now){
  clearTimeout(mapsTimer);
  const run = () => {
    if (!mapsAuto) return;
    const via = $('#fVia'); if (!via) return;
    const v = via.value.trim();
    if (v && v === pickedVia) return;
    setMaps(v.length >= 6 && /\S+\s+\S+/.test(v) ? genMapsLink(v) : '');
  };
  if (now) run(); else mapsTimer = setTimeout(run, 450);
}
function acPick(i){
  const s = acItems[i], via = $('#fVia');
  if (!s || !via) return;
  via.value = s.text;
  if (s.kind === 'tipo') { acRefresh(); via.focus(); return; }
  acClose();
  clearTimeout(mapsTimer);
  pickedVia = s.text.trim();
  if (mapsAuto) setMaps(s.maps || genMapsLink(s.text)); else updateMapsHint();
  via.focus();
  if (s.kind === 'remote' && addrHook && addrHook.pick) {
    addrHook.pick(s).then(r => {
      if (!r || via.value.trim() !== s.text.trim()) return;
      via.value = r.via; pickedVia = r.via.trim();
      if (mapsAuto) setMaps(r.maps); else updateMapsHint();
    }).catch(() => {});
  }
}

/* ---------- salvataggio ---------- */
const LS = 'gestionale-interventi-v1';
function loadLocal(){
  try { const r = localStorage.getItem(LS); if (r) { const o = JSON.parse(r); workers = o.workers || []; jobs = o.jobs || []; tipi = o.tipi || []; clienti = o.clienti || []; prefatture = o.prefatture || []; azienda = o.azienda || {}; } } catch(e){}
}
function saveLocal(){ try { localStorage.setItem(LS, JSON.stringify({workers, jobs, tipi, clienti, prefatture, azienda})); } catch(e){} }
/* registro errori di questo dispositivo (ultimi 40), visibile in Controllo */
const ERR_KEY = 'effebi-errori';
function logErr(msg, where){
  try { const l = JSON.parse(localStorage.getItem(ERR_KEY) || '[]'), m = String(msg || 'Errore').slice(0, 300), q = new Date().toISOString(), u = l[l.length - 1];
    if (u && u.m === m) { u.n = (u.n || 1) + 1; u.q = q; } else l.push({q, m, w: String(where || '').slice(0, 120), n: 1});
    localStorage.setItem(ERR_KEY, JSON.stringify(l.slice(-40))); } catch(e){}
}
window.addEventListener('error', e => { if (e && e.message) logErr(e.message, String(e.filename || '').split('/').pop() + (e.lineno ? ':' + e.lineno : '')); });
window.addEventListener('unhandledrejection', e => { const r = e && e.reason; if (r && r.name === 'AbortError') return; logErr((r && (r.code || r.message)) || String(r), 'operazione in sospeso'); });
/* errore di salvataggio: nel registro + avviso */
function saveErr(key, err){ logErr('Salvataggio non riuscito (' + String(key).split('/')[0] + '): ' + ((err && (err.code || err.message)) || err), 'salvataggio'); toast('Salvataggio non riuscito. Riprova.'); }
/* catena per documento: SOLO per i casi che prima leggono e poi scrivono (avvisi, clientiEliminati).
   Le scritture normali (persist) partono subito: senza campo la promessa di Firestore resta in sospeso
   e una catena bloccherebbe le scritture successive (v72). L'ordine lo garantisce Firestore. */
const chains = new Map();
function enqueue(key, fn){
  const p = (chains.get(key) || Promise.resolve()).then(fn).catch(err => saveErr(key, err));
  chains.set(key, p);
}
function startDb(db){
  usingDb = true; dbh = db;
  setSync('online');
  db.collection('lavoratori').onSnapshot(s => { workersSet(s.docs.map(d => d.data())); render(); }, () => setSync('local'));
  db.collection('clienti').onSnapshot(s => { clienti = s.docs.map(d => d.data()); render(); }, () => setSync('local'));
  db.collection('prefatture').onSnapshot(s => { prefatture = s.docs.map(d => d.data()); render(); }, () => setSync('local'));
  db.collection('impostazioni').onSnapshot(s => { azienda = s.docs.map(d => d.data()).find(x => x.id === 'azienda') || {}; render(); }, () => setSync('local'));
  db.collection('tipi').onSnapshot(s => { tipi = s.docs.map(d => d.data()); render(); }, () => setSync('local'));
  db.collection('interventi').onSnapshot(s => { jobs = s.docs.map(d => d.data()); pickInitialDate(); render(); }, () => setSync('local'));
  (async () => {
    try {
      const u = await window.claude.use('user');
      if (u && typeof u.can === 'function') { const c = await u.can('data.write'); if (c === false) { canWrite = false; render(); } }
    } catch(e){}
  })();
}
async function bootDb(attempt){
  try {
    if (window.claude && typeof window.claude.use === 'function') {
      const db = await window.claude.use('db');
      if (db) { startDb(db); return; }
      setSync('local'); return;
    }
  } catch(e){}
  if (attempt < 8) setTimeout(() => bootDb(attempt + 1), 500); else setSync('local');
}

/* ---------- tema ---------- */
const THEME_KEY = 'gestionale-tema';
function effectiveTheme(){
  const a = document.documentElement.dataset.theme;
  if (a) return a;
  return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}
function applyTheme(t){
  if (t) document.documentElement.dataset.theme = t;
  const dark = effectiveTheme() === 'dark', b = $('#themeBtn');
  b.innerHTML = ic(dark ? 'sun' : 'moon', 20) + `<span class="hb-t">${dark ? 'Chiaro' : 'Scuro'}</span>`;
  b.setAttribute('aria-label', 'Passa al tema ' + (dark ? 'chiaro' : 'scuro'));
}
/* ---- Modalità lettura: filtro caldo come la «luce notturna» dei telefoni (bianco → giallino). Spenta / leggera / media / forte, salvata sul dispositivo ---- */
const READ_KEY = 'effebi-lettura', READ_NOMI = ['spenta', 'leggera', 'media', 'forte'];
function readLevel(){ try { const v = Number(localStorage.getItem(READ_KEY)); return v >= 1 && v <= 3 ? v : 0; } catch(e){ return 0; } }
function applyRead(){
  const l = readLevel();
  let t = document.getElementById('readTint');
  if (!t) { t = document.createElement('div'); t.id = 'readTint'; t.className = 'read-tint'; t.setAttribute('aria-hidden', 'true'); document.body.appendChild(t); }
  t.dataset.l = String(l);
  const b = $('#readBtn'); if (b) { b.innerHTML = ic('bookopen', 20) + '<span class="hb-t">Lettura</span>' + (l ? '<span class="hb-dots" aria-hidden="true">' + [1, 2, 3].map(i => `<i${i <= l ? ' class="on"' : ''}></i>`).join('') + '</span>' : ''); b.setAttribute('aria-pressed', String(l > 0)); b.title = 'Modalità lettura: ' + READ_NOMI[l]; }
}
function toggleRead(){
  const l = (readLevel() + 1) % 4;
  try { localStorage.setItem(READ_KEY, String(l)); } catch(e){}
  applyRead(); toast('Modalità lettura: ' + READ_NOMI[l] + (l && l < 3 ? ' (tocca ancora per più calda)' : ''));
}
function toggleTheme(){
  const n = effectiveTheme() === 'dark' ? 'light' : 'dark';
  try { localStorage.setItem(THEME_KEY, n); } catch(e){}
  applyTheme(n);
}

/* ---------- link utili ---------- */
function mapsHref(j){
  const m = (j.maps || '').trim();
  if (/^https?:\/\//i.test(m)) return m;
  const q = m || j.via || '';
  return q ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(q) : '';
}
function waHref(w, list){
  let n = digits(w.telefono);
  if (n.startsWith('+')) n = n.slice(1); else if (n.startsWith('00')) n = n.slice(2); else n = '39' + n;
  const out = ['Ciao ' + w.nome + ', ecco i tuoi interventi di ' + fmtLong(date) + ':', ''];
  let last = null, i = 0;
  list.slice().sort(byFasciaPrio).forEach(j => {
    const f = fasciaOf(j);
    if (f !== last) { out.push('*' + (FASCIA_LABEL[f] || 'Senza fascia oraria').toUpperCase() + '*'); last = f; }
    i++;
    const dur = fmtDur(j.durata);
    out.push(i + ') ' + (j.tipo || 'Intervento') + (dur ? ' (' + dur + ')' : '') + (j.priorita === 'urgentissimo' ? ' - MOLTO URGENTE' : j.priorita === 'urgente' ? ' - URGENTE' : ''));
    out.push('Cliente: ' + j.cliente);
    if (impiantiOf(j).length) out.push('Impianto: ' + impiantiOf(j).join(' + '));
    out.push(j.via);
    if (j.telefono) out.push('Tel: ' + j.telefono);
    out.push('Mappa: ' + mapsHref(j));
    if (j.descrizione) out.push(j.descrizione);
    out.push('');
  });
  out.push('Quando finisci segna "Fatto" nell’app e, se serve, aggiungi le foto: ' + APP_URL);
  return 'https://wa.me/' + n + '?text=' + encodeURIComponent(out.join('\n').trim());
}

/* ---------- codice a barre ---------- */
/* Code 128 (set B), senza librerie: per il numero pratica sul foglio A4 di motori e centraline (R-2026-014, C-2026-003).
   Ogni simbolo = 6 larghezze (barra, spazio, barra…) per 11 moduli; lo stop ne ha 7 (13 moduli). */
const C128 = ('212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 ' +
  '221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 ' +
  '231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 ' +
  '314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 ' +
  '111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 ' +
  '114131 311141 411131 211412 211214 211232 2331112').split(' ');
/* valori dei simboli: start B (104), i caratteri (codice − 32), il controllo (modulo 103), lo stop (106) */
function code128Val(t){
  const v = [104]; String(t).split('').forEach(c => { const n = c.charCodeAt(0); v.push(n >= 32 && n <= 126 ? n - 32 : 31); });
  let s = 104; for (let i = 1; i < v.length; i++) s += i * v[i];
  v.push(s % 103, 106); return v;
}
/* <svg> di rettangoli neri pieni; quiet = margine bianco in moduli (il resto del margine lo dà il foglio) */
function code128Svg(t, opt){
  const o = Object.assign({w: '60mm', h: '18mm', quiet: 0}, opt || {}), bars = []; let x = o.quiet;
  code128Val(t).forEach(n => C128[n].split('').forEach((d, i) => { const w = Number(d); if (i % 2 === 0) bars.push(`<rect x="${x}" y="0" width="${w}" height="100" fill="#000"/>`); x += w; }));
  return `<svg xmlns="http://www.w3.org/2000/svg" class="c128" width="${o.w}" height="${o.h}" viewBox="0 0 ${x + o.quiet} 100" preserveAspectRatio="none" shape-rendering="crispEdges" role="img" aria-label="Codice a barre ${esc(t)}"><rect width="${x + o.quiet}" height="100" fill="#fff"/>${bars.join('')}</svg>`;
}
/* ---------- componenti ---------- */
function dateBar(){
  return `<div class="datebar">
    <button class="btn" data-act="prev" aria-label="Giorno precedente">${ic('left')}</button>
    <input type="date" id="dateInput" value="${esc(date)}" aria-label="Data">
    <button class="btn" data-act="next" aria-label="Giorno successivo">${ic('right')}</button>
    <button class="btn" data-act="oggi">Oggi</button></div>`;
}
function pageHead(title, compact){
  return `<div class="pagehead${compact ? ' compact' : ''}"><div><h2>${title}</h2><p class="sub">${esc(fmtLong(date))}</p></div>${dateBar()}</div>`;
}
function progress(done, prog, total){
  if (!total) return '<div class="progress"></div>';
  return `<div class="progress" role="img" aria-label="${done} completati, ${prog} in corso, su ${total}"><i class="d" style="width:${done / total * 100}%"></i><i class="p" style="width:${prog / total * 100}%"></i></div>`;
}
function loadBlock(w, day){
  const mins = loadOf(w, day), cap = capOf(w), pct = Math.round(mins / cap * 100);
  return `<div class="loadline${mins > cap ? ' over' : ''}"><span>${esc(fmtDur(mins) || '0 h')} / ${esc(fmtDur(cap))}</span><em>${pct}%</em></div>
    <div class="meter ${cls(w)}${mins > cap ? ' over' : ''}" role="img" aria-label="Carico ${pct}%"><i style="width:${Math.min(100, pct)}%"></i></div>`;
}
function kpi(label, n, sub, alert, icon, tone){
  const action = label === 'Da assegnare' ? ' data-act=\"open-unassigned-finder\" role=\"button\" tabindex=\"0\" title=\"Apri Finder con gli interventi da fare\" style=\"cursor:pointer\"' : '';
  return `<div class=\"kpi${alert ? ' alert' : ''}${tone ? ' k-' + tone : ''}\"${action}>${icon ? `<span class=\"kic\">${ic(icon, 19)}</span>` : ''}<div class=\"l\">${label}</div><div class=\"n\">${n}</div>${sub ? `<div class=\"s\">${sub}</div>` : ''}</div>`;
}
const PRIO = {normale: 'Normale', urgente: 'Urgente', urgentissimo: 'Molto urgente'};
const prioRank = j => j.priorita === 'urgentissimo' ? 2 : j.priorita === 'urgente' ? 1 : 0;
const isUrg = j => prioRank(j) > 0;
/* stessa fascia: prima i più urgenti */
const byFasciaPrio = (a, b) => FASCIA_ORD[fasciaOf(a)] - FASCIA_ORD[fasciaOf(b)] || prioRank(b) - prioRank(a) || (a.cliente || '').localeCompare(b.cliente || '');
/* v78: prima quelli da fare (e in corso), poi da completare / non fatti, in fondo i fatti; dentro ogni gruppo l'ordine di sempre */
const chiusoRank = j => { const s = stOf(j); return s === 'fatto' ? 2 : isClosed(s) ? 1 : 0; };
const byDaFare = (a, b) => chiusoRank(a) - chiusoRank(b) || byFasciaPrio(a, b);
/* titoletto del gruppo negli elenchi del lavoratore: la fascia per quelli da fare, poi «Da completare / Non fatti» e «Fatti» */
const gruppoLab = j => ['', 'Da completare / Non fatti', 'Fatti'][chiusoRank(j)] || FASCIA_LABEL[fasciaOf(j)] || 'Senza fascia';
/* impianti dell'intervento (il secondo è facoltativo) */
const impiantiOf = j => [j.automazione, j.automazione2].filter(Boolean);
function tagsOf(j){
  return j.priorita === 'urgentissimo' ? `<span class="tag urgent xx">${ic('zap', 12)}Molto urgente</span>` : j.priorita === 'urgente' ? `<span class="tag urgent">${ic('zap', 12)}Urgente</span>` : '';
}
const subline = j => [tipoText(j), j.via].filter(Boolean).map(esc).join(' · ');
/* «In ritardo»: creato da più di GIORNI_RITARDO giorni e ancora da gestire
   (da fare, senza lavoratore, senza data). Restituisce i giorni di ritardo, 0 = non in ritardo.
   Solo titolare/ufficio; nessuna lettura in più. */
const GIORNI_RITARDO = 3;
function ritardoGiorni(j){
  if (!canWrite || !j || !j.creato || j.rip || j.mul) return 0;
  if (stOf(j) !== 'da_fare' || j.workerId || j.data) return 0;
  const c = new Date(j.creato);
  if (isNaN(c)) return 0;
  const oggi = new Date(), a = new Date(c.getFullYear(), c.getMonth(), c.getDate()), b = new Date(oggi.getFullYear(), oggi.getMonth(), oggi.getDate());
  const g = Math.round((b - a) / 86400000);
  return g > GIORNI_RITARDO ? g : 0;
}
const ritardoTag = g => g ? `<span class="tag late">⏱ In ritardo da ${g} gg</span>` : '';

/* riga compatta per Carica lavori e Archivio */
function jobRow(j, ctx, withDate){
  const w = workerDi(j, ctx.wById);
  const stato = stOf(j);
  const rit = ritardoGiorni(j);
  return `<div class="row ${cls(w)} st-${stato}${rit ? ' late' : ''}">
    <div class="row-time">${esc(fasciaLabel(j))}</div>
    <button class="row-main row-open" data-act="open-job" data-id="${esc(j.id)}" aria-label="Apri ${esc(j.cliente)}"><strong>${esc(j.cliente)}</strong> ${rit ? `<span class="row-tags">${ritardoTag(rit)}${tagsOf(j)}</span>` : tagsOf(j)}${[j.imp, j.imp2].filter(x => x && x.c).map(x => `<span class="tag imp-tag">${esc(x.c)}</span>`).join('')}
      <small>${subline(j)}</small>
      <small>${withDate ? esc(fmtShort(j.data)) + ' · ' : ''}<i class="dotw"></i>${w ? esc(w.nome) : 'Da assegnare'} · ${STATI[stato]}</small>${j.creato ? `<small>Creato il ${esc(fmtCreated(j.creato))}</small>` : ''}</button>
    ${canWrite ? `<div class="acts">
      ${withDate && !isClosed(stato) ? `<button class="btn small" data-act="qa-open" data-id="${esc(j.id)}">${ic('userplus', 16)}Assegna</button>` : ''}
      <button class="btn small" data-act="edit-job" data-id="${esc(j.id)}">${ic('edit', 16)}Modifica</button>
      <button class="btn small ghost" data-act="dup-job" data-id="${esc(j.id)}">${ic('copy', 16)}Duplica</button></div>` : ''}
  </div>`;
}

/* ---------- menu ---------- */
/* badge di Motori e Centraline: pezzi «In riparazione» (dal v78; prima i clienti da chiamare) */
function labBadge(k){ if (!canWrite) return ''; const n = labGruppi(k, '').t.length; return n ? `<span class="pill warn" title="In riparazione">${n}</span>` : ''; }
function renderMenu(){
  const wById = workerMap();
  const day = dayJobs(date);
  const un = unassignedOf(day, wById).length;
  const nb = canWrite ? billable().length : 0;
  const items = [
    ['panoramica', 'Panoramica', 'home', ''],
    ['carica', 'Carica lavori', 'clipadd', '', true],
    ['assegna', 'Assegna', 'usercheck', un ? `<span class="pill warn" title="Da assegnare">${un}</span>` : ''],
    ['lavoratori', 'Lavoratori', 'hardhat', ''],
    ['anagrafica', 'Anagrafica', 'bookuser', '', true],
    ['codici', 'Codici', 'key', '', true],
    ['magazzino', 'Magazzino', 'package', (daAbbinare().length ? `<span class="pill warn" title="Codici da abbinare">${daAbbinare().length}</span>` : '') + (sottoScortaList().length ? `<span class="pill bad" title="Articoli sotto scorta">${sottoScortaList().length}</span>` : ''), true],
    ['prefat', 'Pre-fatturazione', 'receipt', nb ? `<span class="pill warn" title="Interventi da pre-fatturare">${nb}</span>` : '', true],
    ['utenti', 'Utenti', 'userkey', (role === 'titolare' && pendingUsers()) ? `<span class="pill warn" title="In attesa di abilitazione">${pendingUsers()}</span>` : '', true],
    ['muletti', 'Muletti', 'forklift', '', true],
    ['riparazioni', 'Motori', 'motor', labBadge('rip'), true],
    ['centraline', 'Centraline', 'board', labBadge('cen'), true],
    ['impianti', 'Impianti', 'gate', impBadge(), true],
    ['manuali', 'Manuali', 'bookopen', '', true],
    ['archivio', 'Finder', 'search', ''],
    ['controllo', 'Controllo', 'gauge', (letOggi() || 0) >= LET_LIMITE * .6 ? `<span class="pill warn" title="Letture di oggi">${Math.round(letOggi() / LET_LIMITE * 100)}%</span>` : '', true]
  ];
  $('#menu').innerHTML = items.filter(i => (canWrite || !i[4]) && (i[0] !== 'da_programmare' || canWrite) && (i[0] !== 'utenti' || role === 'titolare')).map(i =>
    `<button role="tab" data-act="go" data-view="${i[0]}" aria-selected="${view === i[0]}">${ic(i[2], 18)}${i[1]}${i[3]}</button>`).join('');
}
var bftHold = false, bftHoldPend = false;   // popup Ordine BFT aperto: la pagina sotto è coperta e si ridisegna alla chiusura
function render(){
  if (bftHold) { bftHoldPend = true; bftHoldTick(); return; }
  if (gateRender()) return;
  if (!canWrite && (view === 'carica' || view === 'anagrafica' || view === 'codici' || view === 'prefat' || view === 'magazzino' || view === 'manuali' || view === 'riparazioni' || view === 'centraline' || view === 'impianti' || view === 'muletti')) view = 'panoramica';
  if (view === 'utenti' && role !== 'titolare') view = 'panoramica';
  if (view === 'controllo' && !canWrite) view = 'panoramica';
  if (view === 'da_programmare' && !canWrite) view = 'panoramica';
  renderMenu();
  if (view === 'carica') { if (mounted !== 'carica') { mountCarica(); mounted = 'carica'; } refreshCarica(); }
  else if (view === 'lavoratori') { if (mounted !== 'lavoratori') { mountLavoratori(); mounted = 'lavoratori'; } refreshLavoratori(); }
  else if (view === 'anagrafica') { if (mounted !== 'anagrafica') { mountAnagrafica(); mounted = 'anagrafica'; } refreshAnagrafica(); }
  else if (view === 'codici') { if (mounted !== 'codici') { mountCodici(); mounted = 'codici'; } refreshCodici(); }
  else if (view === 'magazzino') { if (mounted !== 'magazzino') { mountMagazzino(); mounted = 'magazzino'; } refreshMagazzino(); }
  else if (view === 'prefat') { if (mounted !== 'prefat') { mountPrefat(); mounted = 'prefat'; } refreshPrefat(); }
  else if (view === 'utenti') { mounted = null; const a = document.activeElement; if (a && a.dataset && a.dataset.act === 'u-nome') utentiSospeso = true; else $('#app').innerHTML = viewUtenti(); }
  else if (view === 'controllo') { mounted = null; $('#app').innerHTML = viewControllo(); }
  else if (view === 'muletti') { mounted = null; const a = document.activeElement, fid = a && a.id && /^mul[A-Za-z]+$/.test(a.id) ? a.id : '', fs = fid && a.type !== 'date' && a.type !== 'number' ? a.selectionStart : null; $('#app').innerHTML = viewMuletti(); if (fid) { const n = document.getElementById(fid); if (n) { n.focus({preventScroll: true}); try { if (fs !== null) n.setSelectionRange(fs, fs); } catch(e){} } } }
  else if (view === 'riparazioni' || view === 'centraline') {   // Motori e Centraline (js/laboratorio.js): fuoco, cursore e scorrimento della scheda restano dove erano
    mounted = null; const a = document.activeElement, fid = a && a.id && /^(rip|cen)[A-Za-z]+$/.test(a.id) ? a.id : '', fs = fid && /^(text|search|tel|)$/.test(a.type || '') || (a && a.tagName === 'TEXTAREA') ? a.selectionStart : null,
      mq = a && a.dataset && a.dataset.matq ? {id: a.dataset.matq, s: a.selectionStart} : null, op = $('#labPan .lab-pan'), sc = op ? op.scrollTop : 0;
    $('#app').innerHTML = view === 'riparazioni' ? viewRiparazioni() : viewCentraline();
    const np = $('#labPan .lab-pan'); if (np && op) np.scrollTop = sc;
    if (fid) { const n = document.getElementById(fid); if (n) { n.focus({preventScroll: true}); try { if (fs !== null) n.setSelectionRange(fs, fs); } catch(e){} } }
    if (mq) { const n = document.querySelector('input[data-matq="' + mq.id + '"]'); if (n) { n.focus({preventScroll: true}); try { n.setSelectionRange(mq.s, mq.s); } catch(e){} } } }
  else if (view === 'impianti') {   // Parco impianti (js/impianti.js): fuoco, cursore, scorrimento della scheda e campi del modulo restano dove erano
    mounted = null; const a = document.activeElement, fid = a && a.id && /^imp[A-Z][A-Za-z0-9]*$/.test(a.id) ? a.id : '', fs = fid && /^(text|search|tel|)$/.test(a.type || '') ? a.selectionStart : null,
      op = $('#impPan .lab-pan'), sc = op ? op.scrollTop : 0, keep = impFormKeep();
    $('#app').innerHTML = viewImpianti(); keep();
    const np = $('#impPan .lab-pan'); if (np && op) np.scrollTop = sc;
    if (fid) { const n = document.getElementById(fid); if (n) { n.focus({preventScroll: true}); try { if (fs !== null) n.setSelectionRange(fs, fs); } catch(e){} } } }
  else if (view === 'manuali') { mounted = null; const a = document.activeElement, fid = a && a.id && /^man[TUCBMNA]$/.test(a.id) ? a.id : '', fs = fid ? a.selectionStart : 0; $('#app').innerHTML = viewManuali(); if (fid) { const n = document.getElementById(fid); if (n) { n.focus({preventScroll: true}); try { n.setSelectionRange(fs, fs); } catch(e){} } } }
  else if (view === 'archivio') { if (mounted !== 'archivio') { mountArchivio(); mounted = 'archivio'; } refreshArchivio(); }
  else if (view === 'da_programmare') { mounted = null; $('#app').innerHTML = viewDaProgrammare(); }
  else { mounted = null; $('#app').innerHTML = view === 'assegna' ? viewAssegna() : viewPanoramica(); }
  renderDetail();
}
/* riprogrammazione (v73): torna «Da fare» e si svuotano note, ore, esito e firma della giornata chiusa (la firma del giorno dopo
   sostituisce quella vecchia: firmaCache azzerata). Le ore vanno prima in giornate con giornataArchivia. */
const RIPROGR_VUOTI = ['noteLavoratore', 'causale', 'inizioIl', 'esitoIl', 'esitoDa', 'esitoUid', 'firmaIl', 'firmaNome', 'firmaRuolo'];
function riprogrAzzera(j){
  j.stato = 'da_fare'; RIPROGR_VUOTI.forEach(k => { j[k] = ''; });
  if (typeof firmaCache !== 'undefined') delete firmaCache[j.id];
}
function setStato(id, st, causale){
  const j = jobs.find(x => x.id === id);
  if (!j || !STATI[st]) return;
  const cur = stOf(j);
  if (cur === st) return;
  if (usingDb && isClosed(cur) && role !== 'titolare' && !(canWrite && daRiprogr(cur) && st === 'da_fare')) { toast('Intervento già chiuso: solo il titolare può modificarlo.'); return; }
  if (st === 'non_fatto' && role === 'lavoratore' && String(causale || '').trim().length < 3) { toast('Scrivi il motivo per cui non è stato fatto.'); return; }
  const now = new Date().toISOString();
  if (st === 'da_fare' && daRiprogr(cur)) {   // v73: come «Riprogramma» (stesso giorno e stesso lavoratore): note in notePrec, ore in giornate
    const prima = Object.assign({}, j), np = notePrecDi(prima);
    if (np) j.notePrec = np;
    giornataArchivia(prima, j); riprogrAzzera(j); if (exWorkerOf(j.workerId)) j.workerId = '';   // lavoratore eliminato: torna da assegnare
    persist('interventi', j); render(); return;
  }
  j.stato = st;
  if (!isClosed(st) && exWorkerOf(j.workerId)) j.workerId = '';   // riaperto, ma il lavoratore è stato eliminato: torna da assegnare
  if (st === 'in_corso' && role === 'lavoratore') j.inizioIl = now;
  if (isClosed(st)) { j.esitoIl = now; j.esitoDa = role === 'lavoratore' ? 'lavoratore' : role === 'titolare' ? 'titolare' : 'ufficio';
    if (role !== 'lavoratore' && me) j.esitoUid = me.uid; }
  if (st === 'non_fatto' && causale !== undefined) j.causale = String(causale).trim().slice(0, 300);
  let msg = '';
  if (st === 'fatto' && canWrite && (j.importo === undefined || j.importo === null || j.importo === '')) {
    j.importo = prezzoOf(j.tipo);
    msg = 'Intervento chiuso. Quando è pronto, mandalo in pre-fatturazione con l’icona verde nella scheda.';
  }
  persist('interventi', j); render();
  if (msg) toast(msg);
}


/* ---------- rendering ---------- */
function go(v){
  view = v; mounted = null; detailId = null;
  if (['carica','prefat','riparazioni','centraline','muletti','impianti','codici'].includes(v)) ensureClientiLoaded();
  if (v === 'anagrafica') resetAnaPages();
  activateLazySection(v);
  if (v === 'carica') { editingJobId = null; riprogrId = null; draftJob = null; }
  if (v === 'lavoratori') editingWorkerId = null;
  if (v === 'assegna') assSub = 'giornata';
  if (v === 'controllo') ctlOpenView();
  if (v === 'magazzino') { magTab = 'carico'; artId = null; scoMode = false; }
  if (v === 'anagrafica') { cliFormOpen = false; editingClienteId = null; cliPrefill = null; }
  labReset();
  furReset();
  impReset();
  rhReset();
  render(); window.scrollTo(0, 0);
  labDopoGo(v);
}
function setDate(s){
  if (!s) return;
  date = s; datePicked = true; render();
  const fd = $('#fData');
  if (view === 'carica' && !editingJobId && fd) fd.value = date;
}
function assign(id, workerId, fascia){
  const j = jobs.find(x => x.id === id); if (!j) return;
  j.workerId = workerId;
  if (fascia === 'mattina' || fascia === 'pomeriggio') { j.fascia = fascia; j.ora = ''; }
  persist('interventi', j); render();
}
let toastT, toastFn = null;
function toast(msg, label, fn){
  const t = $('#toast');
  toastFn = fn || null;
  t.innerHTML = '<span>' + esc(msg) + '</span>' + (label ? `<button data-act="toast-act">${esc(label)}</button>` : '');
  t.hidden = false;
  clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; toastFn = null; }, label ? 7000 : 3500);
}

