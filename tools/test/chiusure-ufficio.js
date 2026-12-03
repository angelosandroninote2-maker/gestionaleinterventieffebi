// Notifica di chiusura quando chiude il titolare o l'ufficio: la ricevono gli altri, non chi ha chiuso.
const puppeteer=require('./cdp.js'); const {APP,AUTH,FS}=require('./mock-firebase.js');
const w=ms=>new Promise(r=>setTimeout(r,ms)); const ok=(n,c,x)=>console.log(c?'PASS':'FAIL',n,c?'':(x||''));
const oggi=new Date().toISOString().slice(0,10), ora=new Date(Date.now()-3600e3).toISOString(), vecchio=new Date(Date.now()-10*864e5).toISOString();
const J=(id,o)=>Object.assign({id,data:oggi,fascia:'mattina',cliente:'Cliente '+id,via:'Via '+id,durata:60,tipo:'Riparazione',workerId:'w1',stato:'da_fare'},o);
const D={'lavoratori/w1':{id:'w1',nome:'Mario Rossi',attivo:true,colore:0},'impostazioni/azienda':{id:'azienda',ragione:'Effebi'},
 'interventi/t1':J('t1',{stato:'fatto',esitoDa:'titolare',esitoUid:'uT',esitoIl:ora}),
 'interventi/u1':J('u1',{stato:'non_fatto',causale:'Cliente assente',esitoDa:'ufficio',esitoUid:'uU',esitoIl:ora}),
 'interventi/o1':J('o1',{stato:'fatto',esitoDa:'ufficio',esitoIl:ora}),            // vecchio formato senza esitoUid: nessuna notifica
 'interventi/v1':J('v1',{stato:'fatto',esitoDa:'titolare',esitoUid:'uT',esitoIl:vecchio}), // più di 7 giorni fa
 'interventi/n1':J('n1',{})};
async function open(b,uid,ruolo){const p=await (await b.createBrowserContext()).newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
 await p.setViewport({width:1366,height:860});
 await p.evaluateOnNewDocument((D,uid,ruolo)=>{window.__mock={docs:JSON.parse(JSON.stringify(D)),user:{uid,email:uid+'@esempio.it'}}; window.__mock.docs['utenti/'+uid]={email:uid+'@esempio.it',ruolo};},D,uid,ruolo);
 await p.setBypassServiceWorker(true); await p.setRequestInterception(true);
 p.on('request',r=>{const u=r.url();const m=/firebase-(app|auth|firestore)\.js/.exec(u); if(m) r.respond({status:200,contentType:'application/javascript',headers:{'access-control-allow-origin':'*'},body:{app:APP,auth:AUTH,firestore:FS}[m[1]]}); else if(/localhost/.test(u)) r.continue(); else r.abort();});
 await p.goto(process.argv[2]||'http://localhost:8080/index.html'); await w(3000); p.errs=errs; return p;}
const titoli=async p=>{await p.evaluate(()=>{const pn=document.getElementById('npanel'); if(!pn||pn.hidden) document.getElementById('bellBtn').click();}); await w(250);
 return p.evaluate(()=>[...document.querySelectorAll('.np-item')].map(e=>e.querySelector('strong').textContent+' | '+e.querySelector('.np-txt>span').textContent));};
(async()=>{const b=await puppeteer.launch();
 let p=await open(b,'uU','ufficio'), t=await titoli(p);
 ok('ufficio: riceve «Titolare: intervento fatto»', t.some(x=>/^Titolare: intervento fatto \| Riparazione · Cliente t1 · Mario Rossi/.test(x)), JSON.stringify(t));
 ok('ufficio: non riceve la chiusura fatta da sé', !t.some(x=>/Cliente u1/.test(x)), JSON.stringify(t));
 ok('nessuna notifica per chiusure vecchie o senza autore', !t.some(x=>/Cliente (o1|v1)/.test(x)), JSON.stringify(t));
 // l'ufficio chiude n1: si salva chi ha chiuso
 await p.evaluate(()=>{const x=document.createElement('button'); x.dataset.act='set-stato'; x.dataset.st='non_fatto'; x.dataset.id='n1'; document.body.appendChild(x); x.click();}); await w(600);
 ok('chiusura dall’ufficio salva esitoDa e esitoUid', await p.evaluate(()=>{const d=__mock.docs['interventi/n1']; return d.stato==='non_fatto'&&d.esitoDa==='ufficio'&&d.esitoUid==='uU'&&!!d.esitoIl;}));
 ok('nessun errore JavaScript (ufficio)', !p.errs.length, JSON.stringify(p.errs));
 p=await open(b,'uT','titolare'); t=await titoli(p);
 ok('titolare: riceve «Ufficio: intervento NON fatto» con il motivo', t.some(x=>/^Ufficio: intervento NON fatto \|.*Cliente u1.*Motivo: Cliente assente/.test(x)), JSON.stringify(t));
 ok('titolare: non riceve la propria chiusura', !t.some(x=>/Cliente t1/.test(x)), JSON.stringify(t));
 await p.evaluate(()=>{const x=document.createElement('button'); x.dataset.act='set-stato'; x.dataset.st='non_fatto'; x.dataset.id='n1'; document.body.appendChild(x); x.click();}); await w(600);
 ok('chiusura dal titolare salva esitoDa=titolare', await p.evaluate(()=>{const d=__mock.docs['interventi/n1']; return d.esitoDa==='titolare'&&d.esitoUid==='uT';}));
 ok('nessun errore JavaScript (titolare)', !p.errs.length, JSON.stringify(p.errs));
 await b.close(); process.exit(0);})().catch(e=>{console.error(e);process.exit(1);});
