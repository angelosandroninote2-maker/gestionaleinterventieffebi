// Spedisce il promemoria "appuntamenti di domani" ai dispositivi registrati (pushTokens) che hanno scelto l'ora attuale.
// Lo lancia ogni giorno .github/workflows/promemoria.yml. Serve il segreto FIREBASE_SA (chiave dell'account di servizio).
// MODO: (vuoto) = orario programmato · "prova" = notifica di prova a tutti · "promemoria" / "rimanda" = quell'avviso vero a tutti, subito.
import {componi, componiRimanda, romaDi} from './testo.mjs';

/* due avvisi: il promemoria di domani (campo «ore», 15–18) e «Rimanda i non fatti» (campo «rim», 17–20) */
const LAVORI = {
  promemoria: {campo: 'ore', orari: [15, 16, 17, 18], chiave: (g, h) => g + '-' + h,
    async messaggio(db, oggi){ const giorni = componi([], oggi).giorni;
      return componi((await db.collection('interventi').where('data', 'in', giorni).get()).docs.map(d => d.data()), oggi); }},
  rimanda: {campo: 'rim', orari: [17, 18, 19, 20], chiave: (g, h) => 'r-' + g + '-' + h,
    async messaggio(db, oggi){ return componiRimanda((await db.collection('interventi').where('data', '==', oggi).get()).docs.map(d => d.data()), oggi); }}
};
const ufficio = r => r === 'titolare' || r === 'ufficio';

export async function esegui({db, inviaMulti, ora = new Date(), schedule = '', modo = '', log = console.log}){
  const roma = romaDi(ora);
  let oraRoma = roma.ora;
  // l'orologio di GitHub può partire in ritardo: conta l'ora per cui era programmato, non quella in cui parte
  const mh = /^\s*\d+\s+(\d+)\s/.exec(schedule || '');
  if (mh) { const t = new Date(ora); t.setUTCHours(Number(mh[1]), 0, 0, 0); oraRoma = romaDi(t).ora; }
  const aMano = modo === 'prova' || modo in LAVORI;
  const daFare = aMano ? [modo] : Object.keys(LAVORI).filter(k => LAVORI[k].orari.includes(oraRoma));
  if (!daFare.length) { log('Ora di Roma ' + oraRoma + ': niente da spedire.'); return {inviati: 0}; }
  const ruoli = {};   // ruolo vero dell'utente (una lettura per persona): chi è disattivato o ha cambiato ruolo non riceve più nulla
  let primo = null, tot = 0;
  for (const nome of daFare) {
    const L = LAVORI[nome], chiave = L ? L.chiave(roma.giorno, oraRoma) : '';
    if (!aMano) {
      const s = await db.collection('impostazioni').doc('pushInviati').get();
      if (s.exists && (s.data().fatti || []).includes(chiave)) { log(nome + ': già spedito per ' + chiave + '.'); continue; }
    }
    const q = aMano ? db.collection('pushTokens') : db.collection('pushTokens').where(L.campo, 'array-contains', oraRoma);
    const tutti0 = (await q.get()).docs.map(d => ({id: d.id, ...d.data()})).filter(t => t.token && ufficio(t.ruolo));
    for (const u of new Set(tutti0.map(t => t.uid))) if (!(u in ruoli)) { const s = await db.collection('utenti').doc(String(u || '-')).get(); ruoli[u] = s.exists ? (s.data().ruolo || '') : ''; }
    const tk = tutti0.filter(t => ufficio(ruoli[t.uid]));
    for (const t of tutti0) if (!ufficio(ruoli[t.uid])) { log('Tolto ' + t.id + ': utente non più titolare/ufficio.'); await db.collection('pushTokens').doc(t.id).delete(); }
    let msg = null;
    if (tk.length) msg = nome === 'prova' ? {title: 'Prova notifica ✓', body: 'Funziona: il promemoria arriverà anche con il gestionale chiuso.', tag: 'prova-' + roma.giorno, giorno: ''}
      : await L.messaggio(db, roma.giorno);
    if (!tk.length) log(nome + ': nessun dispositivo registrato per le ' + oraRoma + '.');
    else if (!msg) log(nome + ': niente da segnalare.');
    else {
      const data = {title: msg.title, body: msg.body, tag: msg.tag, giorno: msg.giorno || '', apri: msg.apri || ''};
      const ris = await inviaMulti(tk.map(t => t.token), data);
      let ok = 0; const via = [];
      ris.forEach((r, i) => { if (r.success) ok++; else { const c = (r.error && r.error.code) || '';
        log('Non spedito a ' + tk[i].id + ': ' + c);
        if (/registration-token-not-registered|invalid-registration-token|invalid-argument/.test(c)) via.push(tk[i].id); } });
      for (const id of via) await db.collection('pushTokens').doc(id).delete();
      log(nome + ': «' + data.title + '» — ' + data.body + ' → spedito a ' + ok + ' dispositivi su ' + tk.length + (via.length ? ' (tolti ' + via.length + ' non più validi)' : '') + '.');
      tot += ok; if (!primo) primo = {inviati: ok, data};
    }
    if (!aMano) {   // segnato anche se non c'era niente da spedire: non si riprova nello stesso giro
      const ref = db.collection('impostazioni').doc('pushInviati'), s = await ref.get();
      const fatti = ((s.exists && s.data().fatti) || []).filter(k => k.replace(/^r-/, '') >= roma.giorno).concat(chiave);
      await ref.set({fatti});
    }
  }
  return primo ? Object.assign(primo, {totale: tot}) : {inviati: 0};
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
