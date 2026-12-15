// Piccolo sostituto di puppeteer: pilota Chrome direttamente (Chrome DevTools Protocol), senza installare nulla.
// Richiede Node 22+ (WebSocket e fetch già inclusi). Chrome: variabile CHROME, altrimenti il percorso di sistema.
// Offre solo quello che usano i test: launch → createBrowserContext → newPage, e sulla pagina
// on('pageerror'|'dialog'|'request'), setRequestInterception, setBypassServiceWorker, evaluateOnNewDocument,
// goto, evaluate, setViewport, screenshot, pdf, setContent, close.
const {spawn} = require('child_process'); const fs = require('fs'); const os = require('os'); const path = require('path');
const w = ms => new Promise(r => setTimeout(r, ms));
function chromePath(p){
  if (p) return p;
  if (process.env.CHROME) return process.env.CHROME;
  if (process.platform === 'win32') {
    const c = [process.env['PROGRAMFILES'], process.env['PROGRAMFILES(X86)'], process.env.LOCALAPPDATA].filter(Boolean).map(d => path.join(d, 'Google', 'Chrome', 'Application', 'chrome.exe'));
    const f = c.find(x => fs.existsSync(x)); if (f) return f;
    const e = path.join(process.env['PROGRAMFILES(X86)'] || 'C:\\Program Files (x86)', 'Microsoft', 'Edge', 'Application', 'msedge.exe'); if (fs.existsSync(e)) return e;
  }
  if (process.platform === 'darwin') return '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  return 'google-chrome';
}
function rpc(ws){
  let seq = 0; const pend = new Map(), subs = [];
  ws.onmessage = m => { const x = JSON.parse(m.data);
    if (x.id && pend.has(x.id)) { const p = pend.get(x.id); pend.delete(x.id); x.error ? p.rej(new Error(x.error.message)) : p.res(x.result || {}); return; }
    if (x.method) subs.forEach(f => f(x.method, x.params || {})); };
  return {send: (method, params = {}) => new Promise((res, rej) => { const id = ++seq; pend.set(id, {res, rej}); ws.send(JSON.stringify({id, method, params})); }), on: f => subs.push(f)};
}
async function launch(o = {}){
  const port = 9400 + Math.floor(Math.random() * 500), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cdp-'));
  const ch = spawn(chromePath(o.executablePath), ['--headless=new', '--no-sandbox', '--remote-debugging-port=' + port, '--user-data-dir=' + dir, '--no-first-run', 'about:blank'], {stdio: 'ignore'});
  const base = 'http://127.0.0.1:' + port;
  let ver = null; for (let i = 0; i < 75 && !ver; i++) { await w(200); try { ver = await (await fetch(base + '/json/version')).json(); } catch(e){} }
  if (!ver) { ch.kill(); throw new Error('Chrome non si avvia: imposta la variabile CHROME con il percorso di chrome.exe'); }
  const bws = new WebSocket(ver.webSocketDebuggerUrl); await new Promise(r => bws.onopen = r); const B = rpc(bws);
  async function newPage(browserContextId){
    const {targetId} = await B.send('Target.createTarget', Object.assign({url: 'about:blank'}, browserContextId ? {browserContextId} : {}));
    let t = null; for (let i = 0; i < 50 && !t; i++) { const l = await (await fetch(base + '/json/list')).json(); t = l.find(x => x.id === targetId); if (!t) await w(100); }
    const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r); const P = rpc(ws);
    const hand = {pageerror: [], dialog: [], request: []}; let loaded = null;
    P.on((m, p) => {
      if (m === 'Runtime.exceptionThrown') { const d = p.exceptionDetails || {}; const msg = d.exception ? (d.exception.description || '').split('\n')[0] : d.text; hand.pageerror.forEach(f => f({message: msg})); }
      if (m === 'Page.javascriptDialogOpening') { const d = {message: () => p.message, accept: () => P.send('Page.handleJavaScriptDialog', {accept: true}), dismiss: () => P.send('Page.handleJavaScriptDialog', {accept: false})};
        if (hand.dialog.length) hand.dialog.forEach(f => f(d)); else d.dismiss(); }
      if (m === 'Page.loadEventFired' && loaded) { loaded(); loaded = null; }
      if (m === 'Fetch.requestPaused') { const id = p.requestId;
        const r = {url: () => p.request.url, method: () => p.request.method,
          respond: x => P.send('Fetch.fulfillRequest', {requestId: id, responseCode: x.status || 200,
            responseHeaders: Object.entries(Object.assign({'content-type': x.contentType || 'text/plain'}, x.headers || {})).map(([name, value]) => ({name, value: String(value)})),
            body: Buffer.from(x.body || '').toString('base64')}),
          continue: () => P.send('Fetch.continueRequest', {requestId: id}), abort: () => P.send('Fetch.failRequest', {requestId: id, errorReason: 'BlockedByClient'})};
        if (hand.request.length) hand.request.forEach(f => f(r)); else r.continue(); }
    });
    await P.send('Page.enable'); await P.send('Runtime.enable'); await P.send('Network.enable');
    return {
      on: (ev, f) => { (hand[ev] = hand[ev] || []).push(f); },
      setRequestInterception: on => on ? P.send('Fetch.enable', {patterns: [{urlPattern: '*'}]}) : P.send('Fetch.disable'),
      setBypassServiceWorker: b => P.send('Network.setBypassServiceWorker', {bypass: !!b}),
      evaluateOnNewDocument: (fn, ...a) => P.send('Page.addScriptToEvaluateOnNewDocument', {source: typeof fn === 'function' ? '(' + fn + ')(...' + JSON.stringify(a) + ')' : String(fn)}),
      setViewport: v => P.send('Emulation.setDeviceMetricsOverride', {width: v.width, height: v.height, deviceScaleFactor: v.deviceScaleFactor || 1, mobile: !!v.isMobile}),
      goto: async url => { const p = new Promise(r => { loaded = r; }); await P.send('Page.navigate', {url}); await Promise.race([p, w(30000)]); },
      evaluate: async (fn, ...a) => {
        const expression = typeof fn === 'function' ? '(' + fn + ')(...' + JSON.stringify(a) + ')' : String(fn);
        const r = await P.send('Runtime.evaluate', {expression, awaitPromise: true, returnByValue: true});
        if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text);
        return r.result ? r.result.value : undefined;
      },
      screenshot: async o => { const r = await P.send('Page.captureScreenshot', {format: 'png'}); const b = Buffer.from(r.data, 'base64');
        if (o && o.path) { fs.mkdirSync(path.dirname(o.path), {recursive: true}); fs.writeFileSync(o.path, b); } return b; },
      pdf: async o => { const r = await P.send('Page.printToPDF', {preferCSSPageSize: true, printBackground: true}); const b = Buffer.from(r.data, 'base64');
        if (o && o.path) { fs.mkdirSync(path.dirname(o.path), {recursive: true}); fs.writeFileSync(o.path, b); } return b; },
      setContent: async html => { const {frameTree} = await P.send('Page.getFrameTree'); await P.send('Page.setDocumentContent', {frameId: frameTree.frame.id, html}); await w(150); },
      close: async () => { try { ws.close(); } catch(e){} await B.send('Target.closeTarget', {targetId}).catch(() => {}); }
    };
  }
  return {
    createBrowserContext: async () => { const {browserContextId} = await B.send('Target.createBrowserContext'); return {newPage: () => newPage(browserContextId)}; },
    newPage: () => newPage(),
    close: async () => { try { bws.close(); } catch(e){} ch.kill(); await w(300); try { fs.rmSync(dir, {recursive: true, force: true}); } catch(e){} }
  };
}
module.exports = {launch};
