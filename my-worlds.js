// Your worlds: the worlds a rider has opened from their own computer. They are kept in this browser (IndexedDB) and nowhere else.
// Each is a folder with world.js and its files (see the world kit). In Chrome and Edge the ride can also watch the folder while you
// ride, and load the world again whenever a file in it changes, so a world can be tried and changed in turn without stopping.

const DB = 'golden-hour-ride-worlds', SKIP = /(^|\/)(\.|node_modules\/|__MACOSX\/)/, KEEP = /\.(js|mjs|json|png|jpe?g|webp|avif|gif|svg|glb|gltf|bin|ktx2|hdr|exr|txt|csv|wav|mp3|ogg)$/i;
const MAX_FILES = 300, MAX_BYTES = 80 * 1024 * 1024;
const TYPES = { js: 'text/javascript', mjs: 'text/javascript', json: 'application/json', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', avif: 'image/avif', gif: 'image/gif', svg: 'image/svg+xml',
  glb: 'model/gltf-binary', gltf: 'model/gltf+json', bin: 'application/octet-stream', ktx2: 'image/ktx2', hdr: 'application/octet-stream', exr: 'application/octet-stream', txt: 'text/plain', csv: 'text/csv', wav: 'audio/wav', mp3: 'audio/mpeg', ogg: 'audio/ogg' };
const typeOf = n => TYPES[n.split('.').pop().toLowerCase()] || 'application/octet-stream';

const open = () => new Promise((res, rej) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore('worlds', { keyPath: 'id' }); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const tx = async (mode, fn) => { const db = await open(); return new Promise((res, rej) => { const t = db.transaction('worlds', mode), s = t.objectStore('worlds'), out = fn(s); t.oncomplete = () => res(out && out.result !== undefined ? out.result : out); t.onerror = () => rej(t.error); }); };
export const list = () => tx('readonly', s => s.getAll());
export const get = id => tx('readonly', s => s.get(id));
const put = w => tx('readwrite', s => s.put(w));
const drop = id => tx('readwrite', s => s.delete(id));

// read a folder: by its handle (Chrome, Edge), or from the files a folder picker gave (the rest). Paths are kept from inside the folder.
async function fromHandle(dir) {
  const files = {}, stamp = []; let bytes = 0;
  const walk = async (h, path) => { for await (const [name, e] of h.entries()) { const p = path + name;
    if (SKIP.test(p + (e.kind === 'directory' ? '/' : ''))) continue;
    if (e.kind === 'directory') { await walk(e, p + '/'); continue; }
    if (!KEEP.test(name)) continue;
    const f = await e.getFile(); bytes += f.size; if (Object.keys(files).length >= MAX_FILES || bytes > MAX_BYTES) throw new Error('This folder is too big for a world: keep it under 300 files and 80 MB.');
    files[p] = { type: typeOf(name), buf: await f.arrayBuffer() }; stamp.push(p + ':' + f.lastModified + ':' + f.size); } };
  await walk(dir, '');
  return { files, stamp: stamp.sort().join('|') };
}
async function fromList(list) {
  const files = {}; let bytes = 0;
  for (const f of list) { const p = (f.webkitRelativePath || f.name).split('/').slice(f.webkitRelativePath ? 1 : 0).join('/');
    if (SKIP.test(p) || !KEEP.test(p)) continue; bytes += f.size;
    if (Object.keys(files).length >= MAX_FILES || bytes > MAX_BYTES) throw new Error('This folder is too big for a world: keep it under 300 files and 80 MB.');
    files[p] = { type: typeOf(p), buf: await f.arrayBuffer() }; }
  return { files, stamp: '' };
}
// the name a world gives itself, read from world.js without running it (it only ever runs in the sandbox)
const nameIn = files => { const t = new TextDecoder().decode(files['world.js'].buf), m = /export\s+const\s+name\s*=\s*(['"`])([^'"`\n]{1,40})\1/.exec(t); return m ? m[2] : ''; };
const save = async (folder, read, dir) => {
  if (!read.files['world.js']) throw new Error(`There is no world.js in “${folder}”. Choose the folder that has world.js in it.`);
  const all = await list(), had = all.find(w => w.folder === folder), id = had ? had.id : Math.random().toString(36).slice(2, 10);
  await put({ id, folder, name: nameIn(read.files) || folder, files: read.files, stamp: read.stamp, dir: dir || (had && had.dir) || null, added: had ? had.added : Date.now(), changed: Date.now() });
  return id;
};
export const canWatch = () => typeof showDirectoryPicker === 'function';

// the panel, under Course: the worlds you have, open another, and the kit for making one
export function panel({ toast, closeAll, current }) {
  const $ = id => document.getElementById(id), css = document.createElement('style');
  css.textContent = `
  #worlds { position: fixed; left: 50%; top: 50%; transform: translate(-50%, -50%); z-index: 6; width: min(460px, calc(100vw - 36px)); max-height: calc(100vh - 40px); overflow: auto; box-sizing: border-box; padding: 20px 22px 18px; border-radius: 18px;
    background: rgba(20,16,12,.92); border: 1px solid rgba(255,255,255,.3); backdrop-filter: blur(10px); color: #fff; font-size: 14px; line-height: 1.45; }
  #worlds[hidden], body:has(#loading) #worlds { display: none; } #worlds h3 { margin: 0 36px 6px 0; font-size: 20px; font-weight: 300; } #worlds > p { margin: 0 0 14px; opacity: .8; }
  #worlds button, #worlds a { font: inherit; color: inherit; } #worlds .x { position: absolute; top: 14px; right: 14px; width: 28px; height: 28px; border-radius: 50%; border: 1px solid rgba(255,255,255,.3); background: none; cursor: pointer; padding: 0; }
  #worlds ul { list-style: none; margin: 0 0 14px; padding: 0; } #worlds li { display: flex; align-items: center; gap: 10px; padding: 10px 0; border-top: 1px solid rgba(255,255,255,.12); }
  #worlds li div { flex: 1; min-width: 0; } #worlds li b { display: block; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } #worlds li small { font-size: 12px; opacity: .65; }
  #worlds .pill { border: 1px solid rgba(255,255,255,.35); border-radius: 999px; background: none; padding: 8px 15px; cursor: pointer; white-space: nowrap; text-decoration: none; display: inline-block; } #worlds .pill:hover { background: rgba(255,255,255,.14); }
  #worlds .gold { background: #ffcf8f; border-color: #ffcf8f; color: #2a1b0a; font-weight: 600; } #worlds .gold:hover { background: #ffdcae; } #worlds .quiet { border-color: transparent; opacity: .7; padding: 8px 8px; } #worlds .quiet:hover { opacity: 1; }
  #worlds .acts { display: flex; flex-wrap: wrap; gap: 8px; justify-content: space-between; align-items: center; padding-top: 12px; border-top: 1px solid rgba(255,255,255,.12); }
  #worlds .empty { padding: 12px 0 14px; border-top: 1px solid rgba(255,255,255,.12); opacity: .7; margin: 0; } #worlds .bad { color: #ffb38f; margin: 10px 0 0; } #worlds .on b::after { content: ' · riding now'; font-weight: 400; opacity: .7; }
  #worlds button:focus-visible, #worlds a:focus-visible { outline: 2px solid #ffcf8f; outline-offset: 2px; }
  #world-err { position: fixed; left: 50%; bottom: 96px; transform: translateX(-50%); z-index: 6; width: min(560px, calc(100vw - 36px)); box-sizing: border-box; padding: 14px 16px; border-radius: 14px; background: rgba(40,18,12,.92); border: 1px solid #ffb38f; color: #fff; font-size: 13px; line-height: 1.45; }
  #world-err[hidden] { display: none; } #world-err b { display: block; margin-bottom: 4px; } #world-err pre { margin: 6px 0 10px; white-space: pre-wrap; font: 12px/1.4 ui-monospace, Menlo, monospace; max-height: 120px; overflow: auto; opacity: .9; }
  #world-err button { font: inherit; color: #fff; background: none; border: 1px solid rgba(255,255,255,.4); border-radius: 999px; padding: 6px 13px; margin-right: 6px; cursor: pointer; }
  #world-watch { position: fixed; top: 52px; left: 18px; font-size: 11px; letter-spacing: .06em; opacity: .75; text-shadow: 0 1px 6px rgba(0,0,0,.6); pointer-events: none; transition: opacity .6s; } #world-watch[hidden] { display: none; }
  body.nocursor #world-watch, body.clean #world-watch, body:has(#loading) #world-watch { opacity: 0; }`;
  document.head.append(css);
  const el = document.createElement('div');
  el.innerHTML = `<div id="worlds" hidden role="dialog" aria-label="Your worlds"><h3>Your worlds</h3><button class="x" id="wd-x" aria-label="Close">✕</button>
    <p>Worlds made with the world kit, by you or your AI. They stay on this computer: nobody else can see them, and they cannot reach your trainer, your settings or anything else of yours.</p>
    <ul id="wd-list"></ul><p class="empty" id="wd-none">No worlds yet. Make one with the world kit, then open its folder here.</p>
    <div class="acts"><button class="pill gold" id="wd-open">Open a world folder</button><a class="pill quiet" id="wd-kit" href="world-kit/" target="_blank" rel="noopener">Get the world kit ↗</a></div>
    <p class="bad" id="wd-bad" role="alert" hidden></p><input type="file" id="wd-files" webkitdirectory multiple hidden></div>
    <div id="world-err" hidden role="alert"><b>Your world has a problem</b><span>The ride carries on without it. Ask your AI to fix this, then open the folder again.</span><pre id="we-text"></pre><button id="we-copy">Copy for your AI</button><button id="we-x">Close</button></div>
    <div id="world-watch" hidden></div>`;
  while (el.firstChild) document.body.append(el.firstChild);
  const bad = t => { $('wd-bad').hidden = !t; $('wd-bad').textContent = t || ''; };
  const draw = async () => {
    const all = (await list().catch(() => [])).sort((a, b) => b.changed - a.changed);
    $('wd-none').hidden = all.length > 0;
    $('wd-list').replaceChildren(...all.map(w => { const li = document.createElement('li'), d = document.createElement('div'), b = document.createElement('b'), s = document.createElement('small');
      b.textContent = w.name; const nf = Object.keys(w.files).length; s.textContent = `${nf} ${nf === 1 ? 'file' : 'files'} · from the folder “${w.folder}” · ${new Date(w.changed).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}`; d.append(b, s);
      const ride = document.createElement('button'); ride.className = 'pill'; ride.textContent = w.id === current ? 'Riding' : 'Ride'; ride.disabled = w.id === current; ride.onclick = () => go(w.id);
      const rm = document.createElement('button'); rm.className = 'pill quiet'; rm.textContent = 'Remove'; rm.setAttribute('aria-label', 'Remove ' + w.name);
      rm.onclick = async () => { if (!confirm(`Remove “${w.name}” from this browser? The folder on your computer stays as it is.`)) return; await drop(w.id); if (w.id === current) location.search = ''; else draw(); };
      if (w.id === current) li.className = 'on'; li.append(d, ride, rm); return li; }));
  };
  const show = on => { if (on) { closeAll(); draw(); bad(); } $('worlds').hidden = !on; };
  const go = id => { location.search = '?world=' + id; };
  $('wd-x').onclick = () => show(false); $('c').addEventListener('click', () => show(false));
  addEventListener('keydown', e => { if (e.key === 'Escape') show(false); });
  $('wd-open').onclick = async () => {
    bad();
    try {
      if (canWatch()) { const dir = await showDirectoryPicker({ id: 'ghr-world', mode: 'read' }); go(await save(dir.name, await fromHandle(dir), dir)); }
      else $('wd-files').click();
    } catch (e) { if (e && e.name !== 'AbortError') bad(e.message || String(e)); }
  };
  $('wd-files').onchange = async () => { const fs = [...$('wd-files').files]; if (!fs.length) return; try { go(await save((fs[0].webkitRelativePath || 'world').split('/')[0], await fromList(fs))); } catch (e) { bad(e.message || String(e)); } };
  // a problem in the world: shown with its words, ready to hand to whoever made it
  const err = msg => { $('we-text').textContent = msg; $('world-err').hidden = false; };
  $('we-x').onclick = () => { $('world-err').hidden = true; };
  $('we-copy').onclick = async () => { const t = `My Golden Hour Ride world (made with the world kit) stopped with this error:\n\n${$('we-text').textContent}\n\nPlease fix world.js.`; try { await navigator.clipboard.writeText(t); $('we-copy').textContent = 'Copied'; } catch { $('we-copy').textContent = 'Select the text and copy it'; } setTimeout(() => { $('we-copy').textContent = 'Copy for your AI'; }, 2500); };
  return { show, err };
}

// while riding one of your worlds: watch its folder, if the browser lets us, and hand back new files whenever something in it changes
export function watch(w, { changed, say }) {
  if (!w.dir || typeof w.dir.queryPermission !== 'function') return;
  const chip = document.getElementById('world-watch');
  let stamp = w.stamp, busy = false;
  const look = async () => {
    if (busy || document.hidden) return; busy = true;
    try { const read = await fromHandle(w.dir); if (read.stamp !== stamp) { stamp = read.stamp; await put({ ...w, files: read.files, stamp, name: nameIn(read.files) || w.name, changed: Date.now() }); changed(read.files); } }
    catch (e) { if (e.message && /too big|world\.js/.test(e.message)) say(e.message); }
    busy = false;
  };
  const begin = () => { chip.textContent = 'Watching “' + w.folder + '” for changes'; chip.hidden = false; setInterval(look, 1200); };
  w.dir.queryPermission({ mode: 'read' }).then(p => {
    if (p === 'granted') return begin();
    // after a reload the browser asks again: one click on the page is enough to say yes
    chip.textContent = 'Click anywhere to watch “' + w.folder + '” for changes'; chip.hidden = false;
    const ask = async () => { removeEventListener('pointerdown', ask); try { if (await w.dir.requestPermission({ mode: 'read' }) === 'granted') begin(); else chip.hidden = true; } catch { chip.hidden = true; } };
    addEventListener('pointerdown', ask);
  }).catch(() => {});
}
