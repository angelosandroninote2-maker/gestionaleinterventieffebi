// Telefono del lavoratore: legge solo gli interventi recenti/futuri, quelli ancora aperti e riparazioni/muletti affidati a lui.
const puppeteer=require('./cdp.js'); const {APP,AUTH,FS}=require('./mock-firebase.js');
const w=ms=>new Promise(r=>setTimeout(r,ms)); const ok=(n,c,x)=>console.log(c?'PASS':'FAIL',n,c?'':(x||''));
const pad=n=>String(n).padStart(2,'0'); const day=k=>{const d=new Date(Date.now()-k*864e5);return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());};
const D={'utenti/u1':{email:'l@esempio.it',ruolo:'lavoratore',workerId:'w1'},'lavoratori/w1':{id:'w1',nome:'Mario Rossi',attivo:true,colore:0}};
for(let i=0;i<400;i++) D['interventi/v'+i]={id:'v'+i,data:day(30+i),cliente:'Vecchio'+i,via:'Via',durata:60,tipo:'Riparazione',workerId:'w1',stato:'fatto'};
D['interventi/oggi']={id:'oggi',data:day(0),cliente:'ClienteOggi',via:'Via Roma 1',durata:60,tipo:'Riparazione',workerId:'w1',stato:'da_fare'};
D['interventi/domani']={id:'domani',data:day(-1),cliente:'ClienteDomani',via:'Via',durata:60,tipo:'Riparazione',workerId:'w1',stato:'da_fare'};
D['interventi/aperto']={id:'aperto',data:day(40),cliente:'ApertoVecchio',via:'Via',durata:60,tipo:'Riparazione',workerId:'w1',stato:'in_corso'};
D['interventi/altro']={id:'altro',data:day(0),cliente:'DiUnAltro',via:'Via',durata:60,tipo:'Riparazione',workerId:'w2',stato:'da_fare'};
(async()=>{const b=await puppeteer.launch(); const p=await (await b.createBrowserContext()).newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
 await p.setViewport({width:390,height:844,isMobile:true});
 await p.evaluateOnNewDocument(D=>{window.__mock={docs:D,user:{uid:'u1',email:'l@esempio.it'}};},D); await p.setBypassServiceWorker(true); await p.setRequestInterception(true);
 p.on('request',r=>{const u=r.url();const m=/firebase-(app|auth|firestore)\.js/.exec(u); if(m) r.respond({status:200,contentType:'application/javascript',headers:{'access-control-allow-origin':'*'},body:{app:APP,auth:AUTH,firestore:FS}[m[1]]}); else if(/localhost/.test(u)) r.continue(); else r.abort();});
 await p.goto(process.argv[2]||'http://localhost:8080/index.html'); await w(3000);
 const reads=await p.evaluate(()=>__mock.reads); console.log('   letture all’apertura:',reads);
 ok('poche letture (prima: oltre 400)', reads<40, String(reads));
 const txt=await p.evaluate(()=>document.getElementById('app').innerText);
 ok('vede l’intervento di oggi', /ClienteOggi/.test(txt), txt.slice(0,200));
 ok('non vede quelli di un altro lavoratore', !/DiUnAltro/.test(txt));
 ok('nessun errore JavaScript', !errs.length, JSON.stringify(errs));
 // l'ufficio riassegna l'intervento di oggi a un altro lavoratore: deve sparire
 await p.evaluate(()=>{__mock.docs['interventi/oggi'].workerId='w2'; __mock.touch();}); await w(800);
 ok('intervento riassegnato a un altro: sparisce', !/ClienteOggi/.test(await p.evaluate(()=>document.getElementById('app').innerText)));
 await b.close(); process.exit(0);})().catch(e=>{console.error(e);process.exit(1);});
