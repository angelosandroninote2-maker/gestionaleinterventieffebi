# Effebi Gestionale — note per Claude Code

Rispondi sempre in italiano, in modo semplice (l'utente non è programmatore). Prima di modifiche grafiche importanti proponi un'anteprima.

## Struttura
- App divisa in più file (dal v48; prima era tutto in `index.html`), nessuna libreria, nessun build. PWA con `manifest.webmanifest` e `sw.js` (network-first).
- Script **classici** (non moduli) caricati in fondo a `index.html` in quest'ordine: le `function`/`let`/`const` di primo livello sono condivise tra tutti i file. Il codice eseguito subito al caricamento (fuori dalle funzioni) può usare solo cose dei file precedenti; le chiamate di avvio stanno in `js/avvio.js`, sempre l'ultimo. Ogni file inizia con `'use strict';`. Non usare nomi di primo livello già del browser (`top`, `location`, `open`…).

| File | Cosa contiene (sezioni `/* ---------- … ---------- */`) |
|---|---|
| `index.html` | solo la pagina: head, intestazione, menu `#menu`, `#app`, overlay, `<link>` e `<script src>` |
| `css/base.css` | primo blocco di stile (colori, impaginazione, componenti) |
| `css/grafica.css` | ex `<style id="gfx">`: menu laterale, barra in basso, ritocchi grafici |
| `js/base.js` | `STANDALONE`, loghi, icone `ICONS`/`ic`, utilità (`$`, `esc`, `iso`, `todayISO`…), stato, logica smart, indirizzi (`addrHook`), salvataggio (`logErr`, `enqueue`), tema, link utili, componenti, menu, rendering (`render`, `toast`) |
| `js/interventi.js` | Panoramica, Assegna, invio WhatsApp, scheda di dettaglio (`renderDetail`), Carica lavori (`AUTOMAZIONI`), Lavoratori, Archivio/Finder |
| `js/clienti-fatture.js` | importi, clienti e dati azienda, PDF della pre-fattura (`pdfBuilder`) e rapporto di intervento (`buildJobPdf`), Anagrafica, Pre-fatturazione (`manodOf`, `baseOf`, `giorniLavoro`, `manodRighe`) |
| `js/ordine-bft.js` | Ordine BFT (`bftOpen`, `bftRef`, `buildBftPdf`) |
| `js/magazzino.js` | Magazzino, Carico merci (`scanCode`, `riconosci`, `flyHtml`, `abbinaA`), Inventario, listini Somfy/BFT, materiale usato (`matSyncWorker`, `matConsolida`, `matAutore`), motori smontati (`motUse`, `motRelease`) |
| `js/notifiche.js` | centro notifiche, promemoria (`notifEvents`, `promEvento`), «Rimanda i non fatti» (`rimRender`, `rimApplica`), notifiche ad app chiusa (`pushSync`) |
| `js/eventi.js` | ascoltatori di click/change/input/submit/tasti/trascinamento di tutta l'app (`data-act`) |
| `js/firebase.js` | suggerimenti Geoapify + archivio online: `bootFirebase`, ruoli, `jobsLoad`, `cachedLoad`, `fattLoad`, `workerSubs`, `fbWrite`, chiusura lavoratore (`openClose`, `confirmClose`), riparazioni/muletti, `ensureMagData` |
| `js/controllo.js` | Letture dell'archivio (`LET`, `letWrap`, `letFlush`) e Controllo e pulizia (`ctlAvvia`) |
| `js/avvio.js` | menu laterale e barra in basso (`shellSync`), avvio (`applyTheme`, `render()`, `bootFirebase()`), app installabile, aggiornamento ogni minuto |

- Dove mettere le mani: magazzino → `js/magazzino.js`; Ordine BFT → `js/ordine-bft.js`; anagrafica/pre-fattura → `js/clienti-fatture.js`; schermate degli interventi → `js/interventi.js`; un pulsante che non risponde → `js/eventi.js` (+ la funzione nel file della sezione); Firebase, letture, lavoratore → `js/firebase.js`; grafica → `css/`. Per trovare una funzione: cerca `function nome` o `const nome =` in `js/`.
- Online su GitHub Pages: https://angelosandroninote2-maker.github.io/gestionaleinterventieffebi/
- Database: Firebase (progetto `gestionale-48987`, Firestore eur3), SDK modulare v12.7.0 caricato con `import()` dentro `bootFirebase()` → oggetto globale `fb`.
- Le regole di Firestore NON sono nel repo: le incolla l'utente nella console Firebase. Se una modifica richiede regole nuove, preparale e spiegagli dove incollarle.

## Regola fissa a ogni modifica
1. Modifica il file giusto (vedi tabella in «Struttura»).
2. Alza di uno `const VERSION = 'vN'` in `sw.js` (altrimenti i telefoni non si aggiornano). Se crei un file nuovo (css/js) aggiungilo a `SHELL_FILES` in `sw.js` (altrimenti senza campo l'app non si apre) e, se è uno script, al punto giusto dell'ordine in `index.html`.
3. Commit con messaggio in italiano e push su `main`.

## Ruoli (campo `utenti/{uid}.ruolo`)
- `titolare`: tutto (unico che riapre interventi chiusi).
- `ufficio`: carica, assegna, anagrafica, pre-fatturazione, magazzino.
- `lavoratore` (con `workerId`): vede solo i propri interventi; può cambiare solo stato, noteLavoratore, causale, inizioIl, esitoIl, esitoDa, firma*, matUsato (vedi `W_KEYS`). Non vede mai prezzi, costo orario, totali, magazzino, motori smontati. Aggiungere campi scritti dal lavoratore richiede di cambiare le regole.

## Dati principali
- `interventi`: data (YYYY-MM-DD o vuota = "Da programmare"), fascia, cliente/clienteId, via, tipo, durata, stato (da_fare/in_corso/fatto/da_completare/non_fatto; `da_completare` = lavoro iniziato, bisogna tornare: ore in `causale`, cosa manca in `noteLavoratore`; non_fatto e da_completare li riprogramma l'ufficio con «Riprogramma» → torna da_fare e da assegnare, note in notePrec, vedi `daRiprogr`), priorita (= urgenza: normale/urgente/urgentissimo, mostrate come Normale/Urgente/Molto urgente, vedi `PRIO`; mancante = normale), automazione e automazione2 (tipo impianto e "Tipo di impianto 2" facoltativo, MAIUSCOLO, lista `AUTOMAZIONI`, normalizzati con `autoNorm`, vedi `impiantiOf`), noteLavoratore, causale (per i "fatto" contiene `ORE=x;PERS=y`), notePrec (note dei giorni precedenti, vedi `notePrecDi`). `rip:true` = motori/centraline, `mul:true` = muletti.
- Materiale e ore (dal v45): il lavoratore indica il materiale in `interventi.matUsato` (righe {k, c, d, m, q}, MAI prezzi, max 40, anche nelle riparazioni `rip`), cercando nel `catalogo` senza prezzi (`catEnsure`, copia in localStorage; lo scrive il titolare dai listini con `catSyncTit`/`ensureCatalogo`). A intervento chiuso il gestionale dell'ufficio (`matSyncWorker`) crea i `materiali` con id fisso `w<intervento>_<k>` e segna le righe in `matSyncK`; lo scarico dal magazzino resta `matConsolida` (rev/applicato, niente doppioni). Ore: `causale` `ORE=x;PERS=y` (rip: PERS=1). Manodopera = ore × persone × `azienda.costoOra` (`manodOf`/`baseOf`): se ci sono ore e costo orario PRENDE IL POSTO dell'importo del tipo (scelta dell'utente). Lavoro su più giornate (dal v46): alla riprogrammazione (`saveJob`, `rimApplica`) `giornataArchivia` sposta ore/persone della giornata chiusa in `interventi.giornate` [{data, ore, pers, w}]; la manodopera somma tutte le giornate (`giorniLavoro`), una riga per giornata in pre-fattura (`manodRighe`) e nel PDF; ufficio/titolare le correggono in scheda (`giornateHtml`, select `data-gio`). Movimenti di magazzino: `chi`/`ruolo` di chi ha fatto la modifica (`matAutore` → `modDa`/`modRuolo` sul materiale, `movChi`). Riparazioni motori in pre-fatturazione con `prefat` (pannello «Ricambi, ore e pre-fattura» in Motori, `ripMatHtml`).
- `motoriSmontati` (solo ufficio/titolare, Magazzino → Motori smontati): pezzi singoli; «Motore smontato» nel materiale dell'intervento (`motUse`) crea un `materiali` con `motoreId` (nessun movimento di magazzino) e segna il motore `usato` con `storico`; togliendolo torna disponibile (`motRelease`).
- `fatturazione/{idIntervento}`: importo, prefat, preFatturaId, noteFatt (separati dagli interventi per i permessi; vale anche per le riparazioni `rip`).
- `clienti`, `prefatture`, `articoli`, `listino`, `materiali`, `movimenti`, `foto`, `firme`, `tipi`, `impostazioni` (doc `azienda`, `clientiEliminati`), `notifLette`, `lavoratori`, `utenti`, `catalogo`, `pushTokens`, `avvisi` (avvisi per il lavoratore, doc = workerId), `carichi` (dal v47).
- Carico merci (dal v47): `scanCode` → `riconosci` (codici a barre in `articoli.codici`/`codeMap`, poi EAN importati `eanMap`, poi listino). Codice sconosciuto = articolo `daAbbinare:true` con `giacenza:0` e i pezzi in `sospesoQta` (NON in giacenza, NON tra le giacenze dell'Inventario, solo l'avviso «N codici da abbinare» + «Abbina ora»); riquadro giallo di abbinamento `fly` (`flyHtml`, modi scan/cerca/inv, `queue` per «Abbina ora»); `abbinaA` trasforma i pezzi in sospeso in movimento `carico`. Prefissi EAN → marca in `EAN_PREF` (3660849 Somfy, 8027908 BFT). «Questo carico» = doc `carichi/aperto` (righe {s,t,code,aid,qta,mid,sosp,sh,nome,cod,man,nuovo}, `bolla`), «Chiudi carico» → `carichi/c…` con `chiuso`, `tot`; «Carichi precedenti» = 20 letture solo a richiesta. Codici EAN da Excel: `listino/ean-N` + `listino/info-ean` (ufficio) e `catalogo/ean-N` + `catalogo/info-ean` (lavoratori), campo `coppie` [{e, c}]; usati anche da `invScan`, `matDaCodice`, `matCerca`; quelli abbinati a mano (`codici`) hanno la precedenza.
- Scorta minima (dal v49): campi `articoli.scortaMin` e `articoli.riordinoQta` (pezzi, 0/mancante = nessun controllo; solo titolare/ufficio). Sotto scorta = `scortaMin` > 0 e `stockOf` ≤ minimo (`sottoScorta`, `sottoScortaList`); quantità proposta `riordinoProp`. Scheda articolo, Inventario → «Imposta scorte» (`scoMode`, `scoSave`), filtro «Sotto scorta» e Marca, pallino rosso sul Magazzino, riga in Panoramica solo con `artLoaded`. Nell'Ordine BFT pillola «Sotto scorta» (`bft.basso`, `bftBassi`, `bftAddAll`): solo articoli BFT.
- Stampe del magazzino (dal v50, fondo di `js/magazzino.js`, `stp…`): giacenze, foglio di conteggio, sotto scorta, carico (aperto e precedenti), movimenti di un articolo, movimenti per periodo, motori smontati. HTML A4 con `stpDoc`/`STP_CSS`, stampa con `printHtml` (`stpStampa`, ultimo HTML in `stpUltima`), finestra delle opzioni `stp`/`stpRender`. Seguono i filtri dell'Inventario (`magFiltrati`). «Con prezzi» per titolare e ufficio. Nessuna lettura in più tranne «Movimenti per periodo» (prima conteggio, poi `movimenti` con `quando` tra le date, massimo 3 mesi e 2.000).
- Ordine BFT (popup del Magazzino, `bftOpen`), diviso in Ricambi e Prodotti (`bft.tipo`, `bftRef`): `ordineBft` (doc `bozza`, `impostazioni`, `contatore` per i ricambi; gli stessi con `-prodotti` per i prodotti) e `ordiniFornitore` (storico, campo `tipo`). PDF con `buildBftPdf`.

## Letture Firebase (piano Spark: 50.000 letture/giorno) — ATTENZIONE
- Clienti e fatturazione sono in copia locale IndexedDB (`cachedLoad`, `fattLoad`, `ensureClientiLoaded`): si scaricano solo i documenti con `agg` (serverTimestamp) più recente; riscarico completo ogni 7 giorni. Ogni scrittura su `clienti` e `fatturazione` deve impostare `agg`; le eliminazioni dei clienti vanno in `impostazioni/clientiEliminati`, quelle di fatturazione come `{eliminato:true}`.
- Ufficio: interventi ultimi 60 giorni (`JOB_GIORNI`, prima 180) + aperti e da riprogrammare (`JOB_APERTI`: da_fare, in_corso, non_fatto, da_completare, dal v43) + mul + rip, in **copia locale** (`jobsLoad`, dal v30): scaricamento completo una volta al giorno, poi solo i cambiati (`agg`). Ogni scrittura su `interventi` deve impostare `agg` (anche il lavoratore: regole aggiornate); le eliminazioni vanno in `impostazioni/interventiEliminati` (`jobDelNote`), e un ripristino («Annulla») deve toglierle da lì (`jobUndelNote`), altrimenti le copie locali lo nascondono. sezioni pesanti caricate solo all'apertura (`activateLazySection`, `sectionSub`, `ensureMagData`).
- Lavoratore (`workerSubs`, dal v33): ultimi `LAV_GIORNI` (14) giorni e futuri + aperti + rip/mul affidati a lui. Richiede gli indici composti `interventi` (workerId, data) e (workerId, stato): se mancano si torna alla lettura completa (errore nel registro di Controllo del telefono).
- Non aggiungere listener su intere collezioni grandi né `getDocs` completi senza motivo.

## Flussi utili
- Notifiche di chiusura: dal lavoratore (`esitoDa:'lavoratore'`) e, dal v40, da titolare/ufficio (`esitoDa` titolare/ufficio + `esitoUid`: la ricevono gli altri, non chi ha chiuso).
- Promemoria appuntamenti di domani (titolare/ufficio): orari scelti nella campanella (`promOre`, `promEvento`, `promGiorni`), calcolato in `notifEvents` senza letture. Anche ad app chiusa (dal v41): `pushSync` registra il dispositivo in `pushTokens` (con «Esci» `pushStop` lo toglie; l'invio controlla anche il ruolo vero in `utenti`), l'orologio `.github/workflows/promemoria.yml` + `tools/push/invia.mjs` (segreto `FIREBASE_SA`) spedisce; se cambi la regola dei giorni o il testo, cambiala anche in `tools/push/testo.mjs`.
- «Rimanda i non fatti» (dal v44, titolare/ufficio): orari 17–20 nella campanella (`rimOre`), avviso `rimEvento`, elenco `rimRender`, `rimApplica` → «Da programmare» senza lavoratore + `avvisi/{workerId}`; ad app chiusa campo `rim` in `pushTokens` e lavoro `rimanda` in `tools/push/invia.mjs`.
- Chiusura lavoratore: `openClose` / `confirmClose` (ore e persone obbligatorie a pulsanti, nota con frasi rapide, firma facoltativa). "Non fatto": `wStatoHtml` con motivi rapidi `NF_QUICK`.
- Lavoro non finito: «Continua un altro giorno» (`dup-job`) e lo spostamento di data in `saveJob` portano le note in `notePrec`.
- PDF rapporto di intervento: `buildJobPdf` (dal v45 con tabella materiale e manodopera con i prezzi; lo generano solo titolare e ufficio). Pre-fattura: funzione dedicata più sopra.
- Il menu `#menu` è la fonte; barra laterale e barra in basso sono copie (`shellSync`).

## Test
In `tools/test/`, tutti con il finto Firebase (`mock-firebase.js`) e **senza installare nulla** (Node 22+ e Chrome): `cdp.js` pilota Chrome direttamente e sostituisce puppeteer.
Uso: dalla radice del repo `python -m http.server 8080`, poi per esempio `node tools/test/ordine-bft.js http://localhost:8080/index.html` (se Chrome non viene trovato: variabile `CHROME` con il percorso di chrome.exe).
Test: `rimanda.js`, `push-app.js`, `push-invio.js` (solo Node, senza server), `chiusure-ufficio.js`, `promemoria.js`, `ordine-bft.js` (anche `RUOLO=ufficio|lavoratore`), `lavoratore.js`, `da-completare.js`, `controllo.js`, `documenti-sposta.js`, `letture.js`, `materiale-lavoratore.js`, `note-precedenti.js`, `sposta-data.js`, `correzioni-dic.js`, `carico-merci.js`, `riordino.js`, `stampe-magazzino.js`. Per `ordine-bft.js`, `controllo.js` e `documenti-sposta.js` serve la variabile `CHROME` con il percorso di chrome.exe. Lanciali tutti dopo ogni modifica e leggi le righe PASS/FAIL (un test che si blocca con un errore NON è superato).

## Altri documenti
- `docs/STORIA_E_DECISIONI.md`: cosa è stato fatto, decisioni prese, proposte in sospeso. Leggilo prima di lavori importanti.
- `docs/firestore.rules`: copia di riferimento delle regole (la versione vera è nella console Firebase).
- `tools/test/`: finto Firebase e test (vedi sezione Test).
- Non inventare: se un dato (prezzi, regole pubblicate, scelte dell'utente) non è nei file, chiedi.
