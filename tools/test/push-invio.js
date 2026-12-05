// Programmino che spedisce il promemoria ad app chiusa (tools/push/invia.mjs), con un finto Firestore e un finto invio. Solo Node.
const path=require('path'); const ok=(n,c,x)=>console.log(c?'PASS':'FAIL',n,c?'':(x||''));
function fintoDb(docs){
  const col=name=>({ _f:null,
    where(f,op,v){ const c=col(name); c._f={f,op,v}; return c; },
    async get(){ const out=[]; for(const k in docs){ if(!k.startsWith(name+'/')) continue; const d=docs[k], f=this._f;
      if(f&&f.op==='array-contains'&&!(d[f.f]||[]).includes(f.v)) continue; if(f&&f.op==='in'&&!f.v.includes(d[f.f])) continue;
      out.push({id:k.slice(name.length+1),data:()=>d}); } return {docs:out}; },
    doc(id){ const k=name+'/'+id; return {async get(){return {exists:k in docs,data:()=>docs[k]};}, async set(v){docs[k]=v;}, async delete(){delete docs[k];}}; } });
  return {collection:col};
}
const J=(id,data,fascia,workerId,o)=>Object.assign({id,data,fascia,cliente:'C'+id,workerId,stato:'da_fare'},o);
const base=()=>({
 'pushTokens/A':{token:'tA',uid:'u1',ruolo:'ufficio',ore:[16]}, 'pushTokens/B':{token:'tB',uid:'u2',ruolo:'titolare',ore:[17]},
 'pushTokens/L':{token:'tL',uid:'u3',ruolo:'lavoratore',ore:[16]}, 'pushTokens/D':{token:'tMORTO',uid:'u4',ruolo:'titolare',ore:[16,18]},
 'utenti/u1':{ruolo:'ufficio'},'utenti/u2':{ruolo:'titolare'},'utenti/u3':{ruolo:'lavoratore'},'utenti/u4':{ruolo:'titolare'},
 'interventi/a1':J('a1','2026-12-04','mattina','w1'),'interventi/a2':J('a2','2026-12-04','mattina','w1'),'interventi/a3':J('a3','2026-12-04','mattina',''),
 'interventi/a4':J('a4','2026-12-04','pomeriggio','w1'),'interventi/a5':J('a5','2026-12-04','pomeriggio','w1'),'interventi/a6':J('a6','2026-12-04','','w1'),
 'interventi/x1':J('x1','2026-12-04','mattina','w1',{stato:'fatto'}),'interventi/x2':J('x2','2026-12-04','mattina','w1',{rip:true}),
 'interventi/b1':J('b1','2026-12-05','mattina','w1'),'interventi/c1':J('c1','2026-12-07','mattina','w1'),'interventi/c2':J('c2','2026-12-07','pomeriggio','')});
const fintoInvio=sped=>async(tokens,data)=>{ sped.push({tokens,data}); return tokens.map(t=>t==='tMORTO'?{success:false,error:{code:'messaging/registration-token-not-registered'}}:{success:true}); };
(async()=>{
 const {esegui}=await import(require('url').pathToFileURL(path.resolve(__dirname,'../push/invia.mjs')).href); const log=()=>{};
 let docs=base(), sped=[];
 let r=await esegui({db:fintoDb(docs),inviaMulti:fintoInvio(sped),ora:new Date('2026-12-03T15:01:00Z'),schedule:'1 15 * * *',log});
 ok('giovedì 16:00 (ora solare): solo i dispositivi di titolare/ufficio con le 16', sped.length===1 && sped[0].tokens.join()==='tA,tMORTO', JSON.stringify(sped.map(s=>s.tokens)));
 ok('stesso testo del gestionale', r.data.title==='Appuntamenti di domani, venerdì 4: 6' && r.data.body==='Mattina 3 · pomeriggio 2 · senza fascia 1 · ⚠ 1 da assegnare', JSON.stringify(r.data));
 ok('tocco apre il giorno giusto, stessa etichetta della notifica in-app', r.data.giorno==='2026-12-04' && r.data.tag==='promemoria-2026-12-03');
 ok('dispositivo non più valido tolto', !('pushTokens/D' in docs) && 'pushTokens/A' in docs && r.inviati===1);
 sped=[]; r=await esegui({db:fintoDb(docs),inviaMulti:fintoInvio(sped),ora:new Date('2026-12-03T15:40:00Z'),schedule:'1 15 * * *',log});
 ok('non spedisce due volte la stessa ora', sped.length===0);
 docs=base(); sped=[]; await esegui({db:fintoDb(docs),inviaMulti:fintoInvio(sped),ora:new Date('2026-12-03T16:55:00Z'),schedule:'1 15 * * *',log});
 ok('orologio in ritardo di quasi due ore: conta comunque le 16', sped.length===1 && sped[0].tokens.includes('tA'));
 docs=base(); sped=[]; await esegui({db:fintoDb(docs),inviaMulti:fintoInvio(sped),ora:new Date('2026-12-03T13:01:00Z'),schedule:'1 13 * * *',log});
 ok('in inverno il giro delle 13 UTC (14 a Roma) non spedisce', sped.length===0);
 docs=base(); docs['pushTokens/A'].ore=[15]; sped=[]; await esegui({db:fintoDb(docs),inviaMulti:fintoInvio(sped),ora:new Date('2026-07-02T13:01:00Z'),schedule:'1 13 * * *',log});
 ok('d’estate il giro delle 13 UTC sono le 15 a Roma', sped.length===1 && sped[0].tokens.join()==='tA');
 docs=base(); sped=[]; r=await esegui({db:fintoDb(docs),inviaMulti:fintoInvio(sped),ora:new Date('2026-12-04T15:01:00Z'),schedule:'1 15 * * *',log});
 ok('venerdì: sabato e lunedì', r.data.title==='Appuntamenti di sabato 5 e lunedì 7: 3' && r.data.giorno==='2026-12-05', r.data.title);
 docs=base(); sped=[]; r=await esegui({db:fintoDb(docs),inviaMulti:fintoInvio(sped),ora:new Date('2026-12-03T09:00:00Z'),modo:'prova',log});
 ok('prova a mano: a tutti i dispositivi di titolare/ufficio', sped.length===1 && sped[0].tokens.join()==='tA,tB,tMORTO' && /Prova notifica/.test(r.data.title), JSON.stringify(sped[0]&&sped[0].tokens));
 docs=base(); docs['utenti/u1']={ruolo:'disattivato'}; sped=[]; await esegui({db:fintoDb(docs),inviaMulti:fintoInvio(sped),ora:new Date('2026-12-03T15:01:00Z'),schedule:'1 15 * * *',log});
 ok('utente disattivato: non riceve più e il suo dispositivo viene tolto', sped.length===1 && sped[0].tokens.join()==='tMORTO' && !('pushTokens/A' in docs), JSON.stringify(sped.map(s=>s.tokens)));
 // «Rimanda i non fatti» (campo rim, 17–20)
 docs=base(); docs['pushTokens/A'].rim=[18]; docs['pushTokens/B'].ore=[18]; sped=[];
 await esegui({db:fintoDb(docs),inviaMulti:fintoInvio(sped),ora:new Date('2026-12-04T17:01:00Z'),schedule:'1 17 * * *',log});
 const rm=sped.find(x=>x.data.tag.startsWith('rimanda-')), pm=sped.find(x=>x.data.tag.startsWith('promemoria-'));
 ok('venerdì 18:00: promemoria a chi ha scelto le 18, «rimanda» a chi l’ha scelto', sped.length===2 && rm && rm.tokens.join()==='tA' && pm && pm.tokens.join()==='tB,tMORTO', JSON.stringify(sped.map(x=>[x.data.tag,x.tokens])));
 ok('testo «rimanda»: interventi di oggi ancora da fare (non i fatti, non le riparazioni)', rm && rm.data.title==='6 interventi di oggi ancora da fare' && rm.data.body==='Ca1, Ca2, Ca3 e altri 3 — tocca per rimandarli in «Da programmare»' && rm.data.apri==='rimanda', JSON.stringify(rm&&rm.data));
 sped=[]; await esegui({db:fintoDb(docs),inviaMulti:fintoInvio(sped),ora:new Date('2026-12-04T17:30:00Z'),schedule:'1 17 * * *',log});
 ok('«rimanda» non spedito due volte nello stesso giro', sped.length===0);
 docs=base(); docs['pushTokens/A'].rim=[18]; ['a1','a2','a3','a4','a5','a6'].forEach(k=>docs['interventi/'+k].stato='fatto'); sped=[];
 await esegui({db:fintoDb(docs),inviaMulti:fintoInvio(sped),ora:new Date('2026-12-04T17:01:00Z'),schedule:'1 17 * * *',log});
 ok('tutti fatti: nessun avviso «rimanda»', !sped.some(x=>x.data.tag.startsWith('rimanda-')));
 docs=base(); docs['pushTokens/A'].rim=[20]; sped=[];
 await esegui({db:fintoDb(docs),inviaMulti:fintoInvio(sped),ora:new Date('2026-12-04T18:01:00Z'),schedule:'1 18 * * *',log});
 ok('inverno: il giro delle 18 UTC sono le 19 (nessuno ha le 19)', sped.length===0);
 await esegui({db:fintoDb(docs),inviaMulti:fintoInvio(sped),ora:new Date('2026-12-04T19:01:00Z'),schedule:'1 19 * * *',log});
 ok('inverno: il giro delle 19 UTC sono le 20', sped.length===1 && sped[0].tokens.join()==='tA');
 docs=base(); sped=[]; await esegui({db:fintoDb(docs),inviaMulti:fintoInvio(sped),ora:new Date('2026-12-04T10:00:00Z'),modo:'rimanda',log});
 ok('«rimanda» a mano: a tutti', sped.length===1 && sped[0].tokens.join()==='tA,tB,tMORTO' && sped[0].data.apri==='rimanda');
 process.exit(0);
})().catch(e=>{console.error(e);process.exit(1);});
