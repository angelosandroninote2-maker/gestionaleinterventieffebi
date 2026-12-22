// Simulazione dei bug trovati il 22/12/2026 (v71): prima delle correzioni i casi T… danno FAIL, dopo devono dare PASS.
// Uso: python -m http.server 8080 (dalla radice), poi node tools/test/simulazione-bug.js http://localhost:8080/index.html [T1,T6b]
const pup=require('./cdp.js'); let {APP,AUTH,FS}=require('./mock-firebase.js'); const URL0=process.argv[2]||'http://localhost:8080/index.html';
// finto Firebase esteso: modo offline (come SDK vero) e regola delle firme (v73): aggiornamento permesso all'ufficio e al lavoratore assegnato finché l'intervento non è chiuso
FS=FS.replace('export const setDoc = (r, v, opt) => {',`const off=()=>{ if(!M.offline) return later(); setTimeout(M.touch,0); return new Promise(()=>{}); };
export const setDoc = (r, v, opt) => { if(r.c==='firme'&&M.docs['firme/'+r.id]&&(()=>{const u=M.docs['utenti/u1']||{},j=M.docs['interventi/'+r.id]||{};return u.ruolo==='lavoratore'&&(j.workerId!==u.workerId||['fatto','non_fatto','da_completare'].includes(j.stato));})()){ M.negate=(M.negate||0)+1; return Promise.reject({code:'permission-denied'}); } (M.calls=M.calls||[]).push([r.c+'/'+r.id,clone(v)]); if(M.offline){put(r.c+'/'+r.id,v,opt&&opt.merge); return off();}`)
 .replace('export const updateDoc = (r, v) => {',`export const updateDoc = (r, v) => { (M.calls=M.calls||[]).push([r.c+'/'+r.id,clone(v)]); if(M.offline){put(r.c+'/'+r.id,v,true); return off();}`)
 .replace("export const getDocs = q => { const r = run(q);","export const getDocs = q => { let r = run(q); if(M.offRead){ r=r.filter(d=>(M.inCache||[]).includes(d.id)); return Promise.resolve(Object.assign(snapQ(r),{metadata:{fromCache:true}})); }");
const w=ms=>new Promise(r=>setTimeout(r,ms)); const pad=n=>String(n).padStart(2,'0');
const day=k=>{const d=new Date();d.setDate(d.getDate()+k);return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());};
const J=(id,o)=>['interventi/'+id,Object.assign({id,data:day(0),fascia:'mattina',cliente:'Cliente '+id,via:'Via '+id+' 1, Roma',durata:60,tipo:'Riparazione',workerId:'w1',stato:'da_fare',creato:new Date().toISOString(),agg:Date.now()-864e5},o)];
const base=x=>Object.fromEntries([['lavoratori/w1',{id:'w1',nome:'Mario Rossi',attivo:true,colore:0,telefono:'3331234567'}],['impostazioni/azienda',{id:'azienda',ragione:'Effebi',costoOra:30}],
 ['catalogo/prodotti-1',{id:'prodotti-1',fonte:'prodotti',parte:1,items:[{c:'D111',d:'FOTOCELLULA A15',m:'BFT'},{c:'M500',d:'TELECOMANDO B2',m:'BFT'}]}],['catalogo/info-prodotti',{id:'info-prodotti',fonte:'prodotti',info:true,n:2,parti:1,quando:'x'}],...x]);
let b; async function open(u,D,extra,pre){const p=await(await b.createBrowserContext()).newPage();p.errs=[];p.on('pageerror',e=>p.errs.push(e.message));p.on('dialog',d=>d.accept());
 await p.setViewport({width:u==='lavoratore'?390:1366,height:850}); 
 await p.evaluateOnNewDocument((D,u,x)=>{window.__mock=Object.assign({docs:D,user:{uid:'u1',email:'x@x.it'}},x);D['utenti/u1']={email:'x@x.it',ruolo:u,workerId:u==='lavoratore'?'w1':''};},D,u,extra||{}); if(pre) await p.evaluateOnNewDocument(pre);
 await p.setBypassServiceWorker(true);await p.setRequestInterception(true);
 p.on('request',r=>{const U=r.url(),m=/firebase-(app|auth|firestore)\.js/.exec(U);if(m)r.respond({contentType:'application/javascript',headers:{'access-control-allow-origin':'*'},body:{app:APP,auth:AUTH,firestore:FS}[m[1]]});else if(/localhost/.test(U))r.continue();else r.abort();});
 await p.goto(URL0);await w(2500);return p;}
const click=(p,s)=>p.evaluate(s=>{const e=document.querySelector(s);if(!e)return false;e.click();return true;},s);
async function chiudi(p,id,act,mat,nota,firma){ await click(p,`[data-act="w-open"][data-id="${id}"]`);await w(200);await click(p,`[data-act="${act}"][data-id="${id}"]`);await w(300);
 if(mat.length){await click(p,'[data-act="cp-yes"]');await w(400);for(const c of mat){await p.evaluate(c=>{const e=document.querySelector('#cpQ');e.value=c;e.dispatchEvent(new Event('input',{bubbles:true}));},c);await w(200);await click(p,'[data-act="cp-pick"]');await w(200);}await click(p,'[data-act="cp-next"]');}else await click(p,'[data-act="cp-no"]');
 await w(200);await click(p,'[data-act="cp-ore"][data-v="1"]');await click(p,'[data-act="cp-pers"][data-v="1"]');await click(p,'[data-act="cp-next"]');await w(200);
 if(nota)await p.evaluate(n=>{const e=document.querySelector('#cpNote');if(e){e.value=n;e.dispatchEvent(new Event('input',{bubbles:true}));}},nota);
 if(firma)await p.evaluate(f=>{cp.sig='data:image/jpeg;base64,'+f;cp.sigNome=f;},firma);
 await click(p,'[data-act="cp-next"]');await w(200);await click(p,'[data-act="cp-ok"]');await w(1900);}
let fails=0;
// risultato atteso DOPO le correzioni (chiave = inizio del titolo)
const OK={
 'T1 ':o=>o.in_archivio==='fatto', 'T2/T3':o=>o.furgone_dopo_giorno2.includes('M500')&&o.firma_salvata==='SECONDA',
 'T11':o=>o.stesso_giorno[0]==='da_fare'&&!o.altro_giorno.firmaIl, 'T4 ':o=>o.dopo_fascia.archivio==='NOTA CORRETTA', 'T4b':o=>o.dopo_nota.schermo==='NOTA CORRETTA'&&o.dopo_fascia==='NOTA CORRETTA',
 'T5':o=>!Object.keys(o.persi).some(k=>/^(interventi\/a|fatturazione)/.test(k)), 'T6 ':o=>o.impianti.length===1&&o.telefono==='999', 'T6b':o=>o.telefono==='NUOVO TEL'&&o.nota_impianto==='CODICE CANCELLO'&&o.ultimi===1,
 'T7':o=>o.interventi_tornata_la_rete===3&&o.clienti_tornata_la_rete===2, 'T8':o=>!o.intervento.preFatturaId, 'T9':o=>o.giorno_mostrato===o.oggi_vero,
 'T10 ':o=>o.dopo_eliminazione===5&&o.materiale_ancora_aperto===0, 'T10b':o=>o.dopo_annulla===3&&o.materiale_annullato===false&&o.intervento,
 'T10c':o=>o.motori_mai_aperti&&o.dopo_eliminazione==='disponibile/'&&o.dopo_annulla==='usato/u1m'&&o.intervento&&o.letture_motori===1,
 'T10d':o=>o.motori_mai_aperti&&o.motore==='disponibile/'&&o.materiale_annullato&&o.letture_motori===1,
 'C4':o=>o.errori.length===0&&o.stampe===0,
 'A6':o=>o.ritenuta===9.76&&o.netto===234.24&&o.materialeId==='m1'&&o.ore===true, 'A7':o=>o.dopo_annulla===null&&o.riquadro_resta&&o.dopo_ok==='1',
 'B1c':o=>o.furgone.includes('M500')&&!o.furgone_q_D111_doppio, 'T12':o=>!o.some(x=>/SENZA/.test(x)), 'T15':o=>o.workerId==='w1'&&o.aperto===''&&o.in_elenco===0&&o.nome_scheda==='Mario Rossi'&&o.nome_finder&&o.dopo_automatico==='w1'&&o.dopo_ricarica==='Mario Rossi'&&o.riaperto==='', 'T16':o=>/FINITO OGGI/.test(o.nota), 'T17':o=>o.scheda_aperta};
const out=(n,o)=>{const k=Object.keys(OK).find(k=>n.startsWith(k)),c=k&&OK[k](o);if(!c)fails++;console.log(c?'PASS':'FAIL',n,c?'':JSON.stringify(o));};
const S={
 async T1(){const p=await open('lavoratore',base([J('a',{})]));await p.evaluate(()=>{__mock.offline=true;__mock.calls=[];});
  await click(p,'[data-act="w-open"][data-id="a"]');await w(200);await click(p,'[data-act="w-stato"][data-st="in_corso"]');await w(300);await click(p,'[data-act="w-close"]');await chiudi(p,'a','w-fatto',['D111'],'tutto ok','AAA');
  out('T1 senza campo: In corso poi Fatto',await p.evaluate(()=>({schermo:jobs[0].stato,passate_a_firebase:__mock.calls.filter(c=>c[0].startsWith('interventi')).map(c=>c[1].stato),in_archivio:__mock.docs['interventi/a'].stato})));},
 async T23(){const p=await open('lavoratore',base([J('a',{stato:'in_corso'})]));await chiudi(p,'a','w-dc',['D111'],'manca pezzo','PRIMA');
  const f1=await p.evaluate(()=>__mock.docs['furgoni/w1'].righe.map(r=>r.chiave));
  // riprogramma dell'ufficio (stessi campi azzerati da saveJob)
  await p.evaluate(()=>{const j=__mock.docs['interventi/a'];j.giornate=[{data:j.data,ore:1,pers:1}];j.stato='da_fare';['noteLavoratore','causale','inizioIl','esitoIl','esitoDa','esitoUid'].forEach(k=>j[k]='');j.matSyncK=j.matUsato.map(x=>x.k);j.agg=Date.now();__mock.touch();});await w(400);
  await chiudi(p,'a','w-fatto',['M500'],'finito','SECONDA');
  out('T2/T3 lavoro in due giornate',await p.evaluate(f1=>({furgone_giorno1:f1,materiale_totale:__mock.docs['interventi/a'].matUsato.map(x=>x.c),furgone_dopo_giorno2:__mock.docs['furgoni/w1'].righe.map(r=>r.chiave),firmaNome_intervento:__mock.docs['interventi/a'].firmaNome,firma_salvata:__mock.docs['firme/a'].nome,rifiuti_firma:__mock.negate||0}),f1));},
 async T2u(){const p=await open('ufficio',base([J('a',{stato:'da_completare',causale:'ORE=1;PERS=1',noteLavoratore:'manca',firmaIl:'2026-12-20T10:00:00Z',firmaNome:'X'})]));
  await p.evaluate(()=>{detailId='a';renderDetail();});await w(200);await click(p,'#sheet .form-actions .btn.primary');await w(300);
  await p.evaluate(()=>document.querySelector('#jobForm button[data-mode="another"],#jobForm button[data-mode="save"]').click());await w(400);
  const same=await p.evaluate(()=>[jobs[0].stato,document.querySelector('#toast').innerText]);
  await p.evaluate(d=>{editingJobId='a';view='carica';mounted=null;render();document.querySelector('#fData').value=d;document.querySelector('#jobForm button[data-mode="save"]').click();},day(2));await w(400);
  out('T11 Riprogramma stesso giorno / altro giorno',{stesso_giorno:same,altro_giorno:await p.evaluate(()=>({stato:jobs[0].stato,firmaIl:jobs[0].firmaIl||'',firmaNome:jobs[0].firmaNome||''}))});},
 async T4(){const p=await open('titolare',base([J('v',{data:day(-100),stato:'fatto',noteLavoratore:'nota vecchia',agg:Date.now()-90*864e5})]));
  await p.evaluate(()=>go('archivio'));await w(300);await p.evaluate(()=>loadArchive());await w(500);
  await p.evaluate(()=>{detailId='v';renderDetail();const n=document.querySelector('#dNoteL');n.value='NOTA CORRETTA';n.dispatchEvent(new Event('change',{bubbles:true}));});await w(900);
  const a=await p.evaluate(()=>({archivio:__mock.docs['interventi/v'].noteLavoratore,schermo:jobs.find(j=>j.id==='v').noteLavoratore}));
  await p.evaluate(()=>{const s=document.querySelector('[data-act="set-fascia"][data-f="pomeriggio"]');s.click();});await w(700);
  out('T4 storico: correggo la nota e poi cambio la fascia',{dopo_nota:a,dopo_fascia:await p.evaluate(()=>({archivio:__mock.docs['interventi/v'].noteLavoratore}))});},
 async T4b(){const p=await open('titolare',base([J('v',{data:day(-100),stato:'fatto',noteLavoratore:'nota vecchia',agg:Date.now()-90*864e5}),['fatturazione/v',{id:'v',importo:200,agg:Date.now()-90*864e5}]]));
  await p.evaluate(()=>go('archivio'));await w(300);await p.evaluate(()=>loadArchive());await w(500);
  await p.evaluate(()=>{detailId='v';renderDetail();const n=document.querySelector('#dNoteL');n.value='NOTA CORRETTA';n.dispatchEvent(new Event('change',{bubbles:true}));});await w(900);
  const a=await p.evaluate(()=>({archivio:__mock.docs['interventi/v'].noteLavoratore,schermo:jobs.find(j=>j.id==='v').noteLavoratore}));
  await p.evaluate(()=>document.querySelector('[data-act="set-fascia"][data-f="pomeriggio"]').click());await w(700);
  out('T4b storico con importo: correggo nota, poi fascia',{dopo_nota:a,dopo_fascia:await p.evaluate(()=>__mock.docs['interventi/v'].noteLavoratore)});},
 async T6b(){const c={id:'c1',tipo:'privato',nome:'Anna',cognome:'Ricci',telefono:'1',impianti:[{id:'i1',codice:'IMP-00001',tipo:'SBARRA',stato:'attivo',acc:[],note:''}],agg:Date.now()-864e5};
  const p=await open('ufficio',base([J('a',{clienteId:'c1',cliente:'Anna Ricci',impiantoId:'i1'}),['clienti/c1',c]]));
  await p.evaluate(()=>{const d=__mock.docs['clienti/c1'];d.telefono='NUOVO TEL';d.impianti[0].note='CODICE CANCELLO';d.agg=Date.now();const j=__mock.docs['interventi/a'];Object.assign(j,{stato:'fatto',causale:'ORE=1;PERS=1',agg:Date.now()});__mock.touch();});await w(1500);
  out('T6b PC2 modifica il cliente; poi un lavoratore chiude: il PC1 scrive DA SOLO',await p.evaluate(()=>{const d=__mock.docs['clienti/c1'];return {telefono:d.telefono,nota_impianto:d.impianti[0].note,ultimi:d.impianti[0].ultimi.length};}));},
 async FUZZ(){for(const r of ['titolare','ufficio','lavoratore'])for(let seed=1;seed<=3;seed++){
  const X=[];const st=['da_fare','in_corso','fatto','da_completare','non_fatto'];for(let i=0;i<20;i++)X.push(J('j'+i,{data:i%6===5?'':day(i%5-2),stato:st[i%5],workerId:i%4?'w1':'',clienteId:i%3?'c1':'',tipo:['Riparazione','Installazione sbarra','Manutenzione'][i%3],causale:i%5===4?'assente':i%5>1?'ORE=1.5;PERS=2':'',matUsato:i%5===2?[{k:'k'+i,c:'D111',d:'FOTOCELLULA',q:1}]:[],impiantoId:i%3===1?'i1':''}));
  for(let i=0;i<4;i++)X.push(J('r'+i,{rip:true,cat:i%2?'c':'',num:(i%2?'C':'R')+'-2026-00'+i,modello:'ARES',difetto:'x',stato:i<2?'fatto':'da_fare',tipo:undefined}));
  X.push(['interventi/muletti',{id:'muletti',mul:true,noteLavoratore:'BFT',workerId:'w1',agg:1}],['clienti/c1',{id:'c1',tipo:'condominio',ragione:'Condominio Roma',ammNome:'Neri',impianti:[{id:'i1',codice:'IMP-00001',tipo:'SBARRA',manut:'annuale',ultima:day(-400)}],agg:1}],['clienti/c2',{id:'c2',tipo:'azienda',ragione:'Beta srl',agg:1}],['articoli/a1',{id:'a1',codice:'D111',descrizione:'FOTOCELLULA',codici:['8027908000001'],giacenza:5,scortaMin:9,marca:'BFT'}],['listino/p1',{id:'p1',fonte:'prodotti',items:[{c:'D111',d:'FOTOCELLULA',p:50}]}],['motoriSmontati/m1',{id:'m1',marca:'BFT',modello:'X',stato:'disponibile'}],['fatturazione/j2',{id:'j2',prefat:true,agg:1}],['tipi/t1',{id:'t1',nome:'Manutenzione',durata:60,prezzo:80}]);
  const D=base(X);D['lavoratori/w1'].ripara=true;D['lavoratori/w1'].riparaC=true;const p=await open(r,D);
  const res=await p.evaluate(async seed=>{let s=seed*7919;const rnd=n=>(s=(s*1103515245+12345)%2147483648)%n;window.print=()=>{};window.open=()=>null;saveFile=async()=>true;printHtml=()=>{};ripLabel=()=>{};const acts=new Set(),strani=new Set();const skip=/^(logout|fb-retry|import-json|dist-run|export-json|mat-cam|notif-perm)$/;
   const vis=e=>e.offsetParent!==null||e.getClientRects().length;
   for(let i=0;i<900;i++){const L=[...document.querySelectorAll('[data-act]')].filter(e=>vis(e)&&!e.disabled&&!skip.test(e.dataset.act)&&!(e.tagName==='A'&&e.href));if(!L.length)break;
    const nuovi=L.filter(e=>!acts.has(e.dataset.act));const e=nuovi.length&&rnd(3)?nuovi[rnd(nuovi.length)]:L[rnd(L.length)];acts.add(e.dataset.act);
    if(e.tagName==='SELECT'){e.selectedIndex=rnd(e.options.length);e.dispatchEvent(new Event('change',{bubbles:true}));}else e.click();
    if(i%4===0){const I=[...document.querySelectorAll('input[type=text],input[type=search],input:not([type]),textarea,input[type=number],input[type=date]')].filter(vis);if(I.length){const n=I[rnd(I.length)];n.value=n.type==='number'?'2':n.type==='date'?'2026-12-23':['a','foto',"D'Angelo <b>",'(','D111'][rnd(5)];n.dispatchEvent(new Event('input',{bubbles:true}));n.dispatchEvent(new Event('change',{bubbles:true}));}}
    if(i%15===0){const b=[...document.querySelectorAll('form button[type=submit]')].filter(vis);if(b.length)b[rnd(b.length)].click();}
    if(i%10===0){await new Promise(r=>setTimeout(r,25));const t=document.body.innerText;const m=t.match(/.{0,30}(undefined|\bNaN\b|\[object Object\]|Invalid Date).{0,20}/);if(m)strani.add(view+': '+m[0].replace(/\n/g,' '));}
   }return {azioni:acts.size,strani:[...strani].slice(0,6),reg:(JSON.parse(localStorage.getItem('effebi-errori')||'[]')).map(x=>x.m+' @'+x.w+' x'+x.n).slice(0,8)};},seed);
  if(p.errs.length||res.strani.length)fails++;console.log(p.errs.length||res.strani.length?'FAIL':'PASS','clic a caso',r,seed,'('+res.azioni+' comandi diversi)',JSON.stringify([...new Set(p.errs),...res.strani].slice(0,6)));}},
 async T5(){const full={stato:'fatto',noteLavoratore:'nota importante',causale:'ORE=2;PERS=2',matUsato:[{k:'k1',c:'D111',d:'FOTO',q:1}],matSyncK:['k1'],esitoIl:'2026-12-20T10:00:00Z',esitoDa:'lavoratore',giornate:[{data:day(-3),ore:3,pers:1}],firmaIl:'2026-12-20T10:00:00Z'};
  const D=base([J('a',full),J('np',{data:'',workerId:''}),J('r',{rip:true,num:'R-2026-001',modello:'ARES',stato:'da_fare',via:''}),
   ['fatturazione/a',{id:'a',importo:200,prefat:true,preFatturaId:'pf1',agg:Date.now()-864e5}],['prefatture/pf1',{id:'pf1',numero:'PF-2026-001',anno:2026,prog:1,data:day(0),clienteId:'c1',destinatario:{id:'c1',tipo:'privato',nome:'Anna'},righe:[{jobId:'a',data:day(0),descrizione:'x',qta:1,prezzo:200,importo:200}],iva:22,imponibile:200,ivaImporto:44,totale:244,stato:'pre'}],
   ['clienti/c1',{id:'c1',tipo:'privato',nome:'Anna',cognome:'',codGest:'123',impianti:[{id:'i1',codice:'IMP-00001',tipo:'SBARRA',acc:['fot'],accMod:{fot:'BFT THEA'},stato:'attivo'}],agg:Date.now()-864e5}],['articoli/a1',{id:'a1',codice:'D111',giacenza:5}],['motoriSmontati/m1',{id:'m1',marca:'BFT'}],['ordiniFornitore/o1',{id:'o1'}]]);
  const p=await open('titolare',D);
  out('T5 copia dati: esporta e reimporta subito',await p.evaluate(async()=>{let t='';saveFile=async(n,x)=>{t=x;return true;};const prima=JSON.parse(JSON.stringify(__mock.docs));await exportJson();const d=JSON.parse(t);importData(d);await new Promise(r=>setTimeout(r,1200));
   const diff={};Object.keys(prima).filter(k=>/^(interventi|fatturazione|clienti|impostazioni)/.test(k)).forEach(k=>{const a=prima[k],z=__mock.docs[k]||{};const l=Object.keys(a).filter(f=>f!=='agg'&&JSON.stringify(a[f])!==JSON.stringify(z[f])&&!(a[f]===''&&z[f]===undefined));if(l.length)diff[k]=l.map(f=>f+': '+JSON.stringify(a[f])+' → '+JSON.stringify(z[f]));});
   return {sezioni_nella_copia:Object.keys(d),persi:diff,colonne_non_copiate:[...new Set(Object.keys(prima).map(k=>k.split('/')[0]))].filter(c=>!d[c])};}));},
 async T6(){const c={id:'c1',tipo:'privato',nome:'Anna',cognome:'Ricci',telefono:'1',impianti:[],agg:Date.now()-864e5};
  const p=await open('ufficio',base([J('a',{clienteId:'c1',cliente:'Anna Ricci'}),['clienti/c1',c]]));await p.evaluate(()=>go('anagrafica'));await w(400);
  await p.evaluate(()=>{const d=__mock.docs['clienti/c1'];d.impianti=[{id:'i9',codice:'IMP-00009',tipo:'SBARRA',stato:'attivo'}];d.email='nuova@x.it';d.agg=Date.now();__mock.touch();});await w(500);
  await p.evaluate(()=>{cliFormOpen=true;editingClienteId='c1';mounted=null;render();const f=document.querySelector('#clienteForm');f.elements.telefono.value='999';f.querySelector('[type=submit]').click();});await w(600);
  out('T6 due PC: il PC2 aggiunge impianto+email, il PC1 poi cambia il telefono',await p.evaluate(()=>{const d=__mock.docs['clienti/c1'];return {telefono:d.telefono,impianti:d.impianti,email:d.email};}));},
 async T7(){const p=await open('ufficio',base([J('a',{}),J('b',{}),J('c',{}),['clienti/c1',{id:'c1',tipo:'privato',nome:'Uno',agg:Date.now()-9e8}],['clienti/c2',{id:'c2',tipo:'privato',nome:'Due',agg:Date.now()-8e8}]]),{offRead:true,inCache:['a','c2']});
  await w(2500);const off=await p.evaluate(()=>jobs.length);await p.evaluate(()=>{__mock.offRead=false;window.dispatchEvent(new Event('online'));__mock.touch();});await w(1500);
  const on=await p.evaluate(()=>[jobs.length,clienti.length]);
  await p.goto('about:blank');
  out('T7 apertura senza rete con copia scaduta (veri: 3 interventi, 2 clienti)',{interventi_offline:off,interventi_tornata_la_rete:on[0],clienti_tornata_la_rete:on[1]});},
 async T8(){const p=await open('titolare',base([J('v',{data:day(-100),stato:'fatto',agg:Date.now()-9e9}),['fatturazione/v',{id:'v',importo:200,prefat:true,preFatturaId:'pf1',agg:Date.now()-8e9}],['prefatture/pf1',{id:'pf1',numero:'PF-2026-001',anno:2026,prog:1,data:day(-90),clienteId:'c1',destinatario:{nome:'Anna',tipo:'privato'},righe:[{jobId:'v',importo:200}],totale:244,stato:'pre'}]]));
  await p.evaluate(()=>go('prefat'));await w(600);await p.evaluate(()=>pfDelete('pf1'));await w(800);
  out('T8 annullo pre-fattura di 3 mesi fa',await p.evaluate(()=>({messaggio:document.querySelector('#toast').innerText,prefattura:__mock.docs['prefatture/pf1']||'eliminata',intervento:__mock.docs['fatturazione/v'],da_prefatturare:billable().length})));},
 async T9(){for(const r of ['lavoratore','ufficio']){const p=await open(r,base([J('a',{}),J('b',{data:day(1)})]),{},'(()=>{const D=Date;window.__off=0;window.Date=class extends D{constructor(...a){if(a.length)super(...a);else super(D.now()+window.__off);}static now(){return D.now()+window.__off;}};})()');
  const a=await p.evaluate(()=>date);await p.evaluate(()=>{window.__off=864e5;document.dispatchEvent(new Event('visibilitychange'));window.dispatchEvent(new Event('focus'));window.dispatchEvent(new Event('pageshow'));__mock.docs['interventi/b'].agg=Date.now();__mock.docs['interventi/b'].durata=90;__mock.touch();render();});await w(600);
  out('T9 app lasciata aperta fino al giorno dopo ('+r+')',await p.evaluate(a=>({giorno_ieri:a,oggi_vero:todayISO(),giorno_mostrato:date}),a));}},
 async T10(){const p=await open('titolare',base([J('a',{stato:'fatto',matUsato:[{k:'k1',c:'D111',d:'FOTO',q:2}]}),['articoli/a1',{id:'a1',codice:'D111',descrizione:'FOTO',codici:[],giacenza:5}],['foto/f1',{id:'f1',jobId:'a',data:'x'}]]));await w(1500);
  const g1=await p.evaluate(()=>__mock.docs['articoli/a1'].giacenza);await p.evaluate(()=>{editingJobId='a';view='carica';mounted=null;render();});await click(p,'[data-act="del-job"]');await click(p,'[data-act="del-job"]');await w(1500);
  out('T10 elimino un intervento con 2 pezzi già scaricati',await p.evaluate(g1=>({giacenza_prima:5,dopo_scarico:g1,dopo_eliminazione:__mock.docs['articoli/a1'].giacenza,intervento:!!__mock.docs['interventi/a'],materiale_ancora_aperto:Object.values(__mock.docs).filter(d=>d.jobId==='a'&&d.aperto).length}),g1));},
 async T10b(){const p=await open('titolare',base([J('a',{stato:'fatto',matUsato:[{k:'k1',c:'D111',d:'FOTO',q:2}]}),['articoli/a1',{id:'a1',codice:'D111',descrizione:'FOTO',codici:[],giacenza:5}]]));await w(1500);
  await p.evaluate(()=>{editingJobId='a';view='carica';mounted=null;render();});await click(p,'[data-act="del-job"]');await click(p,'[data-act="del-job"]');await w(1200);await click(p,'#toast [data-act="toast-act"]');await w(1800);
  out('T10b elimino un intervento con materiale e poi premo «Annulla»',await p.evaluate(()=>({dopo_annulla:__mock.docs['articoli/a1'].giacenza,intervento:!!__mock.docs['interventi/a'],materiale_annullato:(Object.values(__mock.docs).find(d=>d.jobId==='a'&&'annullato' in d)||{}).annullato,doppioni:Object.values(__mock.docs).filter(d=>d.jobId==='a'&&'annullato' in d).length})));},
 // T10c/T10d: pagina «Motori smontati» mai aperta (motori vuoto in memoria)
 mot:[J('a',{stato:'fatto',causale:'ORE=1;PERS=1'}),['materiali/u1m',{id:'u1m',jobId:'a',workerId:'w1',giorno:day(0),codice:'MOTORE-SMONTATO',articoloId:'',descrizione:'Motore smontato BFT ARES',marca:'BFT',qta:1,creato:'2026-12-20T10:00:00Z',da:'ufficio',applicato:1,rev:1,pend:false,aperto:true,verificato:true,annullato:false,preFatturaId:'',prezzo:100,motoreId:'mo1'}],
  ['motoriSmontati/mo1',{id:'mo1',marca:'BFT',modello:'ARES',stato:'usato',usatoJobId:'a',usatoMatId:'u1m',usatoCliente:'Cliente a',storico:[]}]],
 async T10c(){const p=await open('titolare',base(JSON.parse(JSON.stringify(S.mot))));const st=()=>p.evaluate(()=>{const m=__mock.docs['motoriSmontati/mo1'];return m.stato+'/'+(m.usatoMatId||'');});
  const mai=await p.evaluate(()=>!motLoaded&&!motori.length);await p.evaluate(()=>{editingJobId='a';view='carica';mounted=null;render();});await click(p,'[data-act="del-job"]');await click(p,'[data-act="del-job"]');await w(800);const d=await st();
  await click(p,'#toast [data-act="toast-act"]');await w(1200);const u=await st();
  out('T10c elimino un intervento con motore smontato (pagina motori mai aperta), poi «Annulla»',await p.evaluate((mai,d,u)=>({motori_mai_aperti:mai&&!motLoaded,dopo_eliminazione:d,dopo_annulla:u,intervento:!!__mock.docs['interventi/a'],letture_motori:__mock.log.filter(x=>x[0].includes('motoriSmontati')).length}),mai,d,u));},
 async T10d(){const p=await open('titolare',base(JSON.parse(JSON.stringify(S.mot))));await p.evaluate(()=>{detailId='a';renderDetail();});await w(500);
  await click(p,'[data-act="mat-del"][data-mid="u1m"]');await w(200);await click(p,'#toast [data-act="toast-act"]');await w(900);
  out('T10d tolgo il motore smontato dalla scheda (pagina motori mai aperta)',await p.evaluate(()=>{const m=__mock.docs['motoriSmontati/mo1'];return {motori_mai_aperti:!motLoaded,motore:m.stato+'/'+(m.usatoMatId||''),materiale_annullato:__mock.docs['materiali/u1m'].annullato,letture_motori:__mock.log.filter(x=>x[0].includes('motoriSmontati')).length};}));},
 async C4(){const p=await open('titolare',base([['movimenti/m1',{id:'m1',articoloId:'a1',tipo:'carico',qta:1,quando:new Date().toISOString()}]]));
  const n=await p.evaluate(async()=>{const at=ms=>new Promise(r=>setTimeout(r,ms));let st=0;printHtml=()=>{st++;};window.__rej=[];window.addEventListener('unhandledrejection',e=>__rej.push(String(e.reason&&e.reason.message||e.reason)));
   const c=fb.getCountFromServer,g=fb.getDocs;fb.getCountFromServer=async q=>{await at(150);return c(q);};fb.getDocs=async q=>{await at(150);return g(q);};
   stpOpen('per');stpPerConta();stp=null;stpRender();await at(300);
   stpOpen('per');await stpPerConta();const contati=stp.n;stpPerStampa();stp=null;stpRender();await at(300);return {st,contati};});
  out('C4 movimenti per periodo: chiudo la finestra durante il conteggio e durante la lettura',{errori:p.errs.concat(await p.evaluate(()=>__rej)),stampe:n.st,contati:n.contati});},
 async A6(){const p=await open('titolare',base([]));
  out('A6 copia dati: pre-fattura con ritenuta, netto, materialeId e ore',await p.evaluate(()=>{const x=cleanPre({id:'pf1',numero:'PF-2026-001',anno:2026,prog:1,data:'2026-12-01',clienteId:'c1',destinatario:{tipo:'condominio',ragione:'Cond. Roma'},iva:22,imponibile:200,ivaImporto:44,totale:244,ritenuta:9.76,netto:234.24,
   righe:[{jobId:'a',descrizione:'Materiale',qta:1,prezzo:50,importo:50,materialeId:'m1'},{jobId:'a',descrizione:'Manodopera',qta:2,prezzo:30,importo:60,ore:true}]});return {ritenuta:x.ritenuta,netto:x.netto,materialeId:x.righe[0].materialeId,ore:x.righe[1].ore};}));},
 async A7(){const p=await open('titolare',base([]),{},`localStorage.setItem('gestionale-interventi-v1',JSON.stringify({jobs:[{id:'l1',data:'2026-12-01',cliente:'Locale',via:'Via 1',stato:'da_fare'}],workers:[],clienti:[]}));localStorage.removeItem('gest-migrato');`);
  const r=await p.evaluate(()=>{window.confirm=()=>false;migraLocale();const a=localStorage.getItem('gest-migrato'),resta=!!localMig();window.confirm=()=>true;migraLocale();return {dopo_annulla:a,riquadro_resta:resta,dopo_ok:localStorage.getItem('gest-migrato')};});
  out('A7 dati del browser: «Annulla» nella conferma non segna «già importato»',r);},
 async B1c(){const D=base([J('a',{stato:'in_corso',matUsato:[{k:'k1',c:'D111',d:'FOTOCELLULA A15',q:1}],matSyncK:['k1']}),['furgoni/w1',{righe:[{id:'f1',chiave:'D111',d:'FOTOCELLULA A15',q:1,auto:true,da:[{jobId:'a',cliente:'Cliente a'}]}],fatti:['a']}]]);
  const p=await open('lavoratore',D);await chiudi(p,'a','w-fatto',['M500'],'finito');
  out('B1c furgone salvato con la versione vecchia (fatti = solo intervento), seconda giornata',await p.evaluate(()=>{const r=__mock.docs['furgoni/w1'].righe;return {furgone:r.map(x=>x.chiave),furgone_q_D111_doppio:(r.find(x=>x.chiave==='D111')||{}).q>1,fatti:__mock.docs['furgoni/w1'].fatti};}));},
 async T12(){const p=await open('ufficio',base([J('a',{data:day(-5),stato:'fatto'}),J('np',{data:'',workerId:''})]));await p.evaluate(a=>{go('archivio');flt.a=a;refreshArchivio();},day(-1));await w(200);
  out('T12 Finder «Al ieri»',await p.evaluate(()=>filtered().map(j=>j.id+':'+(j.data||'SENZA DATA'))));},
 async T15(){const p=await open('titolare',base([J('a',{stato:'fatto',causale:'ORE=1;PERS=1'}),J('b',{}),['lavoratori/w2',{id:'w2',nome:'Luca Verdi',attivo:true,colore:1}]]));await p.evaluate(()=>removeWorker('w1'));await w(500);
  const r=await p.evaluate(async()=>{const at=ms=>new Promise(r=>setTimeout(r,ms)),o={stato:__mock.docs['interventi/a'].stato,workerId:__mock.docs['interventi/a'].workerId,aperto:__mock.docs['interventi/b'].workerId,in_elenco:workers.filter(x=>x.id==='w1').length};
   detailId='a';renderDetail();const s=document.querySelector('[data-act="assegna-d"]');o.nome_scheda=s.options[s.selectedIndex].text;detailId=null;renderDetail();
   go('archivio');flt.q='Cliente a';refreshArchivio();o.nome_finder=/Mario Rossi/.test(document.querySelector('#listPanel').innerText);flt.q='';autoAssign();await at(200);o.dopo_automatico=__mock.docs['interventi/a'].workerId;return o;});
  const D=await p.evaluate(()=>__mock.docs);const q=await open('titolare',D);
  Object.assign(r,await q.evaluate(async()=>{const n=(workerDi(jobs.find(j=>j.id==='a'),workerMap())||{}).nome;setStato('a','da_fare');await new Promise(r=>setTimeout(r,200));return {dopo_ricarica:n,riaperto:__mock.docs['interventi/a'].workerId};}));
  out('T15 elimino un lavoratore: interventi già fatti',r);},
 async T16(){const p=await open('titolare',base([J('a',{stato:'da_completare',causale:'ORE=1;PERS=1',noteLavoratore:'manca il pezzo'})]));await p.evaluate(()=>setStato('a','da_fare'));await w(300);
  const j=await p.evaluate(()=>__mock.docs['interventi/a']);const q=await open('lavoratore',base([['interventi/a',j]]));await chiudi(q,'a','w-fatto',[],'FINITO OGGI');
  out('T16 rimesso «Da fare» dal pulsante stato, poi il lavoratore chiude con nota nuova',await q.evaluate(()=>({nota:__mock.docs['interventi/a'].noteLavoratore,giornate:__mock.docs['interventi/a'].giornate||'nessuna'})));},
 async T17(){const p=await open('lavoratore',base([J('a',{data:day(1),assegnatoIl:new Date().toISOString()})]));await p.evaluate(()=>notifToggle(true));await w(200);const c=await click(p,'.np-item');await w(400);
  out('T17 lavoratore tocca la notifica',await p.evaluate(c=>({toccata:c,giorno:date,scheda_aperta:!!wOpenId}),c));},
};
(async()=>{b=await pup.launch();const k=process.argv[3]?process.argv[3].split(','):Object.keys(S).filter(n=>typeof S[n]==='function');for(const n of k){try{await S[n]();}catch(e){fails++;console.log('FAIL',n,e.message.slice(0,300));}}await b.close();console.log(fails?fails+' FAIL':'TUTTI PASS');process.exit(fails?1:0);})();
