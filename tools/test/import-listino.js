// Import dei listini (v82): «Aggiungi al listino» / «Sostituisci», marca a mano, conteggi, conferma, catalogo dei lavoratori,
// marche nuove nei filtri, Ordine BFT solo BFT. Solo dati finti (mock-firebase.js), mai il database vero.
// Uso: python -m http.server 8080 (dalla radice), poi node tools/test/import-listino.js http://localhost:8080/index.html
const puppeteer=require('./cdp.js'); const {APP,AUTH,FS}=require('./mock-firebase.js');
const w=ms=>new Promise(r=>setTimeout(r,ms)); let fails=0; const ok=(n,c,x)=>{ if(!c) fails++; console.log(c?'PASS':'FAIL',n,c?'':(x===undefined?'':x)); };
const Q='2026-12-01T10:00:00.000Z', CH=800;
// 1985 prodotti: 1000 BFT (26…) + 985 Somfy (1…); 3 ricambi
const P0=[]; for(let i=0;i<1000;i++) P0.push({c:'26'+(10000+i),d:'BFT ART '+i,p:10+i,m:'BFT'}); for(let i=0;i<985;i++) P0.push({c:'1'+(200000+i),d:'SOMFY ART '+i,p:20+i,m:'Somfy'});
const R0=[{c:'2690001',d:'SP SCHEDA A',p:5,m:'BFT'},{c:'2690002',d:'SP SCHEDA B',p:6,m:'BFT'},{c:'2690003',d:'INGRANAGGIO C',p:7,m:'BFT'}];
const CCE=[]; for(let i=0;i<270;i++) CCE.push(['CCE'+(1000+i),i===5?'SP MOLLA CCE':'CCE ART '+i,30+i]);
function base(){ const D={}; const put=(col,f,items,ch,info)=>{ let n=0; for(let i=0;i<items.length;i+=ch){n++; D[`${col}/${f}-${n}`]={id:`${f}-${n}`,fonte:f,parte:n,items:items.slice(i,i+ch)};} D[`${col}/info-${f}`]=Object.assign({id:'info-'+f,fonte:f,info:true,n:items.length},info(n)); };
 const li=()=>({importato:Q,versione:'luglio 2026'}), ci=n=>({parti:n,quando:'2026-12-02T10:00:00.000Z'}), nop=l=>l.map(x=>({c:x.c,d:x.d,m:x.m}));
 put('listino','prodotti',P0,CH,li); put('listino','ricambi',R0,CH,li); put('catalogo','prodotti',nop(P0),1500,ci); put('catalogo','ricambi',nop(R0),1500,ci);
 D['listino/ean-1']={id:'ean-1',fonte:'ean',ean:true,parte:1,coppie:[{e:'8027908000017',c:'2610000'}]}; D['listino/info-ean']={id:'info-ean',fonte:'ean',info:true,n:1,parti:1,importato:Q};
 D['articoli/a1']={id:'a1',codice:'2610000',codici:[],descrizione:'BFT ART 0',marca:'BFT',giacenza:7};
 D['articoli/a2']={id:'a2',codice:'CCE1000',codici:[],descrizione:'CCE ART 0',marca:'CCE',giacenza:3,scortaMin:5};
 return D; }
const T={email:'t@esempio.it',ruolo:'titolare'};
async function open(b,docs,utente){const p=await (await b.createBrowserContext()).newPage(); p.errs=[]; p.dlg=[]; p.si=true; p.on('pageerror',e=>p.errs.push(e.message)); p.on('dialog',d=>{p.dlg.push(d.message()); p.si?d.accept():d.dismiss();});
 await p.setViewport({width:1366,height:1000});
 await p.evaluateOnNewDocument((D,u)=>{window.__mock={docs:D,user:{uid:'u1',email:u.email}}; window.__mock.docs['utenti/u1']=u;},docs,utente||T);
 await p.setBypassServiceWorker(true); await p.setRequestInterception(true);
 p.on('request',r=>{const u=r.url();const m=/firebase-(app|auth|firestore)\.js/.exec(u); if(m) r.respond({status:200,contentType:'application/javascript',headers:{'access-control-allow-origin':'*'},body:{app:APP,auth:AUTH,firestore:FS}[m[1]]}); else if(/^http:\/\/localhost/.test(u)) r.continue(); else r.abort();});
 await p.goto(process.argv[2]||'http://localhost:8080/index.html'); await w(2500); return p;}
const magaz=async p=>{ await p.evaluate(()=>{const e=document.createElement('button'); e.dataset.act='go'; e.dataset.view='magazzino'; document.body.appendChild(e); e.click(); e.remove();}); await w(1000); await p.evaluate(()=>lstOpenWin()); await w(300); };
const click=(p,s)=>p.evaluate(s=>{const e=document.querySelector(s); if(!e) return false; e.click(); return true;},s);
const carica=async(p,righe,nome)=>{ const csv='codice;descrizione;prezzo\n'+righe.map(r=>r.map(x=>x===null?'':x).join(';')).join('\n'); await p.evaluate((c,n)=>prepImport(new File([c],n)),csv,nome||'listino.csv'); await w(200); };
const sel=(p,s,v)=>p.evaluate((s,v)=>{const e=document.querySelector(s); e.value=v; e.dispatchEvent(new Event('change',{bubbles:true}));},s,v);
const scrivi=(p,s,v)=>p.evaluate((s,v)=>{const e=document.querySelector(s); e.focus(); e.value=v; e.dispatchEvent(new Event('input',{bubbles:true}));},s,v);
const conti=p=>p.evaluate(()=>((document.querySelector('#impConti')||{}).textContent||'').replace(/\s+/g,' ').trim());
const importa=async p=>{ await click(p,'[data-act="imp-ok"]'); await w(900); };
const st=p=>p.evaluate(()=>{const D=__mock.docs, it=(c,f)=>Object.keys(D).filter(k=>k.startsWith(c+'/'+f+'-')).flatMap(k=>D[k].items||[]), by=l=>{const o={}; l.forEach(x=>{o[x.m]=(o[x.m]||0)+1;}); return JSON.stringify(o,Object.keys(o).sort());}; const l=it('listino','prodotti');
 return {n:l.length, uniq:new Set(l.map(x=>x.c)).size, by:by(l), info:D['listino/info-prodotti'].n, ric:it('listino','ricambi').length, catP:it('catalogo','prodotti').length, catR:it('catalogo','ricambi').length, catPrezzi:it('catalogo','prodotti').concat(it('catalogo','ricambi')).some(x=>'p' in x), arr:listArr.length};});
const foto=p=>p.evaluate(()=>JSON.stringify(Object.keys(__mock.docs).filter(k=>/^(listino|catalogo|articoli|movimenti)\//.test(k)).sort().map(k=>[k,__mock.docs[k]])));
const toastTx=p=>p.evaluate(()=>[...document.querySelectorAll('.toast,#toast')].map(x=>x.textContent).join(' '));
const S=(r)=>JSON.stringify(r);
(async()=>{const b=await puppeteer.launch(); try {
 let p=await open(b,base()); await magaz(p);
 const art0=await p.evaluate(()=>JSON.stringify([__mock.docs['articoli/a1'],__mock.docs['articoli/a2'],__mock.docs['listino/ean-1'],__mock.docs['listino/info-ean']]));
 // A) aggiungi CCE
 await carica(p,CCE,'cce.csv');
 ok('predefiniti: Aggiungi + Automatica', await p.evaluate(()=>document.querySelector('#impModo').value==='aggiungi'&&document.querySelector('#impMarcaSel').value==='auto'&&document.querySelector('#impMarcaBox').offsetParent===null));
 const f0=await foto(p);
 await sel(p,'#impMarcaSel','mano'); ok('marca a mano: campo visibile e conteggi in attesa', await p.evaluate(()=>document.querySelector('#impMarcaBox').offsetParent!==null&&!document.querySelector('#impConti')));
 await importa(p); ok('marca vuota: non importa', await foto(p)===f0);
 await scrivi(p,'#impMarcaTx','CCE'); await p.evaluate(()=>refreshMagazzino());
 ok('aggiornamento della pagina mentre si scrive: campo e fuoco restano', await p.evaluate(()=>document.activeElement.id==='impMarcaTx'&&document.activeElement.value==='CCE'));
 ok('anteprima 270 nuovi · 0 · 0 · 2255', await conti(p)==='270 nuovi · 0 aggiornati · 0 eliminati · totale finale 2255', await conti(p));
 await p.screenshot({path:'_test_screens/import-listino.png'});
 await importa(p); let s=await st(p);
 ok('1985 + 270 = 2255 (nessun doppione, info n = 2255)', s.n===2255&&s.uniq===2255&&s.info===2255&&s.by==='{"BFT":1000,"CCE":270,"Somfy":985}'&&s.ric===3, S(s));
 ok('nessuna conferma se non si elimina', p.dlg.length===0);
 ok('catalogo lavoratori allineato, senza prezzi, «SP MOLLA CCE» nei ricambi', s.catP===2254&&s.catR===4&&!s.catPrezzi, S(s));
 // B) ripetuto
 await carica(p,CCE,'cce.csv'); 
 ok('Automatica su articoli CCE: avviso di cambio marca', /CCE → Somfy \(270\)/.test(await p.evaluate(()=>(document.querySelector('#impCambi')||{}).textContent||'')));
 await sel(p,'#impMarcaSel','mano'); await scrivi(p,'#impMarcaTx','cce');
 ok('ripetuto: 0 nuovi · 270 aggiornati · 2255', await conti(p)==='0 nuovi · 270 aggiornati · 0 eliminati · totale finale 2255', await conti(p));
 await importa(p); s=await st(p); ok('ripetuto = 2255, «cce» diventa CCE', s.n===2255&&s.info===2255&&s.by==='{"BFT":1000,"CCE":270,"Somfy":985}', S(s));
 // aggiornamento prezzo; casella vuota non cancella
 await carica(p,[['2610000','BFT ART 0 NUOVO',99],['2610001','BFT ART 1',null]]); await importa(p);
 let x=await p.evaluate(()=>[listMap['2610000'],listMap['2610001']]); s=await st(p);
 ok('stesso codice = aggiornato; prezzo vuoto nel file non cancella quello di prima', x[0].p===99&&x[0].d==='BFT ART 0 NUOVO'&&x[1].p===11&&s.n===2255, S(x));
 // C) codice che sta nell'altro listino
 await carica(p,[['2690003','INGRANAGGIO C',77]]); ok('codice dei ricambi importato nei prodotti: aggiornato', /^0 nuovi · 1 aggiornati/.test(await conti(p)), await conti(p));
 await importa(p); s=await st(p); ok('aggiornato nel suo listino, niente doppione', s.n===2255&&s.ric===3&&await p.evaluate(()=>listMap['2690003'].p===77&&listMap['2690003'].f==='ricambi'), S(s));
 // D) sostituisci: file Somfy/BFT con 900 BFT e 985 Somfy
 const SB=P0.slice(0,900).concat(P0.slice(1000)).map(r=>[r.c,r.d,r.p]);
 await carica(p,SB,'listino 2027.csv'); await sel(p,'#impModo','sostituisci');
 ok('sostituisci: 100 eliminati (solo BFT), totale 2155', await conti(p)==='0 nuovi · 1885 aggiornati · 100 eliminati (BFT 100) · totale finale 2155', await conti(p));
 const f1=await foto(p), w1=await p.evaluate(()=>(__mock.wlog||[]).length); p.si=false; p.dlg.length=0; await importa(p);
 ok('conferma chiesta con quantità e marche', p.dlg.length===1&&/100 articoli/.test(p.dlg[0])&&/BFT 100/.test(p.dlg[0]), S(p.dlg));
 ok('conferma annullata = nessuna scrittura', await foto(p)===f1&&await p.evaluate(()=>(__mock.wlog||[]).length)===w1);
 ok('dopo l’annullo si può riprovare', await p.evaluate(()=>!document.querySelector('[data-act="imp-ok"]').disabled));
 p.si=true; await importa(p); s=await st(p);
 ok('sostituisci con file Somfy/BFT: i 270 CCE restano', s.n===2155&&s.info===2155&&s.by==='{"BFT":900,"CCE":270,"Somfy":985}'&&s.ric===3, S(s));
 ok('catalogo allineato dopo Sostituisci', s.catP===2154&&s.catR===4, S(s));
 // E) sostituisci solo CCE: meno parti
 await carica(p,CCE.slice(0,10),'cce.csv'); await sel(p,'#impModo','sostituisci'); await sel(p,'#impMarcaSel','mano'); await scrivi(p,'#impMarcaTx','CCE'); p.dlg.length=0; await importa(p); s=await st(p);
 ok('sostituisci CCE: eliminati solo 260 CCE', s.n===1895&&s.by==='{"BFT":900,"CCE":10,"Somfy":985}'&&/CCE 260/.test(p.dlg[0]||''), S(s));
 ok('articoli, giacenze e codici EAN intatti', await p.evaluate(()=>JSON.stringify([__mock.docs['articoli/a1'],__mock.docs['articoli/a2'],__mock.docs['listino/ean-1'],__mock.docs['listino/info-ean']]))===art0);
 // F) marche ovunque, ordine BFT solo BFT
 await p.evaluate(()=>{lstClose(); magTab='inventario'; mounted=null; render();}); await w(300);
 ok('filtro Marca con CCE', await p.evaluate(()=>[...document.querySelector('#magMarca').options].map(o=>o.value).join())===',BFT,Somfy,CCE');
 await sel(p,'#magMarca','CCE'); ok('filtro CCE: 1 articolo', await p.evaluate(()=>document.querySelectorAll('#artList .artrow').length)===1);
 await p.evaluate(()=>{artId='a2'; renderArt();}); ok('scheda articolo: marca CCE scelta', await p.evaluate(()=>document.querySelector('#artMarca').value)==='CCE');
 await p.evaluate(()=>{artId=null; renderArt(); bftOpen();}); await w(700);
 const bt=await p.evaluate(()=>{bft.tipo='prodotti'; const l=bftIndex(); return {m:[...new Set(l.map(x=>x.L.m))].join(), n:l.length, pill:document.querySelector('#bftPills').textContent, bassi:bftBassi('prodotti').length};});
 ok('ordine BFT: solo articoli BFT, CCE sotto scorta escluso', bt.m==='BFT'&&bt.n===900&&!/Somfy|CCE/.test(bt.pill)&&bt.bassi===0, S(bt));
 ok('nessun errore JavaScript', !p.errs.length, S(p.errs)); await p.close();
 // G) protezioni
 p=await open(b,base()); await magaz(p); await carica(p,CCE); let g=await foto(p);
 await p.evaluate(()=>{lstLoaded=false; impDynUpd();}); await importa(p); ok('listino non caricato: import fermato', await foto(p)===g&&/non è ancora caricato/.test(await p.evaluate(()=>document.querySelector('#impDyn').textContent)));
 await p.evaluate(()=>{lstLoaded=true; window.__l=listinoDocs; listinoDocs=listinoDocs.filter(d=>d.id!=='prodotti-2');}); await importa(p); ok('manca una parte del listino: import fermato', await foto(p)===g);
 await p.evaluate(()=>{listinoDocs=[];}); await importa(p); ok('memoria vuota ma archivio pieno: import fermato', await foto(p)===g);
 await p.evaluate(()=>{listinoDocs=__l; window.__gd=fb.getDoc; fb=Object.assign({},fb,{getDoc:async r=>{const d=await __gd(r); return {id:d.id,exists:d.exists,data:d.data,metadata:{fromCache:true}};}});}); await importa(p); ok('senza rete: import fermato', await foto(p)===g);
 await p.evaluate(()=>{fb=Object.assign({},fb,{getDoc:__gd,writeBatch:()=>({set(){},delete(){},commit:()=>Promise.reject({code:'unavailable'})})});}); await importa(p); ok('errore di salvataggio: niente a metà, tasto di nuovo attivo', await foto(p)===g&&await p.evaluate(()=>!!impPrev&&!impPrev.busy));
 ok('protezioni: nessun errore JavaScript', !p.errs.length, S(p.errs)); await p.close();
 // H) archivio vuoto: primo import
 p=await open(b,{}); await magaz(p); await carica(p,CCE); await sel(p,'#impMarcaSel','mano'); await scrivi(p,'#impMarcaTx','<b>X</b>'); await importa(p);
 ok('primo import senza listino: 270, marca scritta mostrata come testo', await p.evaluate(()=>__mock.docs['listino/info-prodotti'].n===270&&(catQ='cce art 7',catResHtml()).includes('&lt;b&gt;X')), S(p.errs)); await p.close();
 } finally { await b.close(); }
 console.log(fails?fails+' test FALLITI':'Tutti i test superati'); process.exit(fails?1:0);
})().catch(e=>{console.error('ERRORE',e); process.exit(1);});
