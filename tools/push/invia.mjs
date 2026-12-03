// Spedisce il promemoria "appuntamenti di domani" ai dispositivi registrati (pushTokens) che hanno scelto l'ora attuale.
// Lo lancia ogni giorno .github/workflows/promemoria.yml. Serve il segreto FIREBASE_SA (chiave dell'account di servizio).
// MODO: (vuoto) = orario programmato · "prova" = notifica di prova a tutti · "promemoria" = promemoria vero a tutti, subito.
import {componi, romaDi} from './testo.mjs';

export async function esegui({db, inviaMulti, ora = new Date(), schedule = '', modo = '', log = console.log}){
  const roma = romaDi(ora);
  let oraRoma = roma.ora;
  // l'orologio di GitHub può partire in ritardo: conta l'ora per cui era programmato, non quella in cui parte
  const mh = /^\s*\d+\s+(\d+)\s/.exec(schedule || '');
  if (mh) { const t = new Date(ora); t.setUTCHours(Number(mh[1]), 0, 0, 0); oraRoma = romaDi(t).ora; }
  const tutti = modo === 'prova' || modo === 'promemoria';
  if (!tutti && ![15, 16, 17, 18].includes(oraRoma)) { log('Ora di Roma ' + oraRoma + ': niente da spedire.'); return {inviati: 0}; }
  const chiave = roma.giorno + '-' + oraRoma;
  if (!tutti) {
    const s = await db.collection('impostazioni').doc('pushInviati').get();
    if (s.exists && (s.data().fatti || []).includes(chiave)) { log('Già spedito per ' + chiave + '.'); return {inviati: 0}; }
  }
  const q = tutti ? db.collection('pushTokens') : db.collection('pushTokens').where('ore', 'array-contains', oraRoma);
  const ufficio = r => r === 'titolare' || r === 'ufficio';
  const tutti0 = (await q.get()).docs.map(d => ({id: d.id, ...d.data()})).filter(t => t.token && ufficio(t.ruolo));
  // ruolo vero dell'utente (una lettura per persona): chi è stato disattivato o cambiato di ruolo non riceve più nulla
  const ruoli = {};
  for (const u of new Set(tutti0.map(t => t.uid))) { const s = await db.collection('utenti').doc(String(u || '-')).get(); ruoli[u] = s.exists ? (s.data().ruolo || '') : ''; }
  const tk = tutti0.filter(t => ufficio(ruoli[t.uid]));
  for (const t of tutti0) if (!ufficio(ruoli[t.uid])) { log('Tolto ' + t.id + ': utente non più titolare/ufficio.'); await db.collection('pushTokens').doc(t.id).delete(); }
  if (!tk.length) { log('Nessun dispositivo registrato per le ' + oraRoma + '.'); return {inviati: 0}; }
  let msg;
  if (modo === 'prova') msg = {title: 'Prova notifica ✓', body: 'Funziona: il promemoria arriverà anche con il gestionale chiuso.', tag: 'prova-' + roma.giorno, giorno: ''};
  else {
    const giorni = componi([], roma.giorno).giorni;
    const jobs = (await db.collection('interventi').where('data', 'in', giorni).get()).docs.map(d => d.data());
    msg = componi(jobs, roma.giorno);
  }
  const data = {title: msg.title, body: msg.body, tag: msg.tag, giorno: msg.giorno || ''};
  const ris = await inviaMulti(tk.map(t => t.token), data);
  let ok = 0; const via = [];
  ris.forEach((r, i) => { if (r.success) ok++; else { const c = (r.error && r.error.code) || '';
    log('Non spedito a ' + tk[i].id + ': ' + c);
    if (/registration-token-not-registered|invalid-registration-token|invalid-argument/.test(c)) via.push(tk[i].id); } });
  for (const id of via) await db.collection('pushTokens').doc(id).delete();
  if (!tutti) {
    const ref = db.collection('impostazioni').doc('pushInviati'), s = await ref.get();
    const fatti = ((s.exists && s.data().fatti) || []).filter(k => k >= roma.giorno).concat(chiave);
    await ref.set({fatti});
  }
  log('«' + data.title + '» — ' + data.body + ' → spedito a ' + ok + ' dispositivi su ' + tk.length + (via.length ? ' (tolti ' + via.length + ' non più validi)' : '') + '.');
  return {inviati: ok, data};
}

// avvio reale (su GitHub)
if (import.meta.url === 'file://' + process.argv[1]) {
  const sa = process.env.FIREBASE_SA;
  if (!sa) { console.error('Manca il segreto FIREBASE_SA su GitHub (Settings → Secrets and variables → Actions).'); process.exit(1); }
  const {initializeApp, cert} = await import('firebase-admin/app');
  const {getFirestore} = await import('firebase-admin/firestore');
  const {getMessaging} = await import('firebase-admin/messaging');
  initializeApp({credential: cert(JSON.parse(sa))});
  const db = getFirestore(), fcm = getMessaging();
  const inviaMulti = async (tokens, data) => {
    const out = [];
    for (let i = 0; i < tokens.length; i += 500) {
      const r = await fcm.sendEachForMulticast({tokens: tokens.slice(i, i + 500), data, webpush: {headers: {Urgency: 'high', TTL: '21600'}}});
      out.push(...r.responses);
    }
    return out;
  };
  await esegui({db, inviaMulti, schedule: process.env.SCHEDULE || '', modo: process.env.MODO || ''});
}
