// Your own worlds: a world someone made (usually with their own AI, from the world kit) runs here, walled off from the ride.
//
// The world is drawn in a sandboxed frame underneath the ride's own picture. The frame has no address of its own, so it cannot
// read anything the ride keeps in the browser (settings, the Strava key, the trainer), cannot open windows or move the page,
// and its own rules let it fetch nothing from the internet but the 3D library. The ride tells it, each frame, only where the
// rider is on the road, which way they are looking and how fast they are going. The ride keeps everything else: the trainer,
// the riding, workouts, laps and numbers, and it draws the handlebars and any other riders over the top.
//
// A world is a folder: world.js (the code) and whatever pictures, models and other files it uses. It never leaves the
// rider's computer: the ride keeps a copy in the browser (my-worlds.js) and hands the files to the frame.

export const KIT_VERSION = 1;
const THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.160.0/';
const MAX_ROUTE = 20000;

// The frame's own page: its rules, the 3D library, and the small piece of code that loads the world and gives it the kit.
// (Kept as text and handed over as srcdoc, so it has no address of its own: the browser treats it as a stranger to the ride.)
const FRAME = `<!doctype html><html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' blob: ${THREE_URL}; style-src 'unsafe-inline'; img-src blob: data:; media-src blob: data:; connect-src blob: data:; font-src blob: data:; worker-src blob:">
<style>html,body{margin:0;height:100%;overflow:hidden;background:#000}canvas{display:block;width:100vw;height:100vh}</style>
<script type="importmap">{"imports":{"three":"${THREE_URL}build/three.module.js","three/addons/":"${THREE_URL}examples/jsm/"}}<\/script>
</head><body><script type="module">
const say = m => parent.postMessage(m, '*');
const where = s => { const m = /blob:[^\\s)]+?:(\\d+):(\\d+)/.exec(String(s || '')); return m ? ' (line ' + m[1] + ')' : ''; };
addEventListener('error', e => say({ t: 'error', message: String(e.message || e.error || 'Something went wrong') + (e.lineno ? ' (line ' + e.lineno + ')' : '') }));
addEventListener('unhandledrejection', e => { const r = e.reason; say({ t: 'error', message: String(r && r.message || r) + where(r && r.stack) }); });
const three = import('three');                     // started now, waited for when needed: the files may arrive first
let THREE = null, files = {}, urls = {}, world = null, frame = null, renderFn = null, built = false;
const each = [], cues = [];
const blob = (name, text) => URL.createObjectURL(new Blob([text], { type: 'text/javascript' }));
// world.js may import its own other files with ./name.js: each is given its own blob address, written in before it loads
const js = (name, seen = []) => {
  if (urls[name]) return urls[name];
  if (seen.includes(name)) throw new Error(name + ' imports itself in a loop');
  const dir = name.includes('/') ? name.slice(0, name.lastIndexOf('/') + 1) : '';
  const text = new TextDecoder().decode(files[name].buf).replace(/(from\\s*|import\\s*\\(\\s*|import\\s+)(['"])\\.\\/([\\w\\-./]+\\.js)\\2/g, (all, a, q, p) => {
    const f = (dir + p).replace(/(^|\\/)\\.\\//g, '$1'); return files[f] ? a + q + js(f, [...seen, name]) + q : all; });
  return urls[name] = blob(name, text);
};
const fileUrl = name => { name = String(name).replace(/^\\.?\\//, ''); const f = files[name]; if (!f) return null; return urls[name] || (urls[name] = URL.createObjectURL(new Blob([f.buf], { type: f.type }))); };
addEventListener('message', async e => {
  if (e.source !== parent) return;
  const m = e.data;
  THREE = THREE || await three;
  if (m.t === 'files') {
    files = m.files; urls = {};
    if (!files['world.js']) { say({ t: 'error', message: 'There is no world.js in this folder.' }); return; }
    world = await import(js('world.js'));
    const route = Array.isArray(world.route) ? world.route.map(p => Array.isArray(p) ? p.map(Number) : [Number(p.x), Number(p.y), Number(p.z)]) : null;
    let journey = null; try { journey = world.journey ? JSON.parse(JSON.stringify(world.journey)) : null; } catch (e) {}
    say({ t: 'hello', name: String(world.name || ''), route, look: world.look || null, journey });
  }
  if (m.t === 'init') build(m);
  if (m.t === 'frame') frame = m;
  if (m.t === 'cue') for (const fn of cues) { try { fn(m.name); } catch (e) {} }      // a story asks for a sight, by name
});
const pose = () => ({ p: new THREE.Vector3(), t: new THREE.Vector3(), r: new THREE.Vector3() });
async function build(m) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75)); renderer.setSize(innerWidth, innerHeight); document.body.append(renderer.domElement);
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(m.fov, innerWidth / innerHeight, 0.1, 20000);
  addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });
  const P = m.road, N = P.length / 3, LEN = m.length, pt = i => { i = ((i % N) + N) % N; return new THREE.Vector3(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); };
  const points = Array.from({ length: N }, (_, i) => pt(i)), tang = points.map((_, i) => pt(i + 1).sub(pt(i - 1)).normalize());
  const at = (s, out = pose()) => { const f = (((s % LEN) + LEN) % LEN) / LEN * N, i = Math.floor(f) % N, j = (i + 1) % N, k = f - Math.floor(f);
    out.p.lerpVectors(points[i], points[j], k); out.t.lerpVectors(tang[i], tang[j], k).normalize(); out.r.set(-out.t.z, 0, out.t.x).normalize(); return out; };
  const CELL = 64, grid = new Map(), key = (x, z) => Math.floor(x / CELL) * 65536 + Math.floor(z / CELL);
  points.forEach((p, i) => { const k = key(p.x, p.z); (grid.get(k) || grid.set(k, []).get(k)).push(i); });
  const near = (x, z) => { let best = 1e18, bi = 0; for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) for (const i of grid.get(key(x + dx * CELL, z + dz * CELL)) || []) { const d = (points[i].x - x) ** 2 + (points[i].z - z) ** 2; if (d < best) { best = d; bi = i; } }
    if (best === 1e18) for (let i = 0; i < N; i += 4) { const d = (points[i].x - x) ** 2 + (points[i].z - z) ** 2; if (d < best) { best = d; bi = i; } }
    const p = points[bi], t = tang[bi], side = Math.sign((x - p.x) * -t.z + (z - p.z) * t.x) || 1; return { d: Math.sqrt(best), s: bi / N * LEN, y: p.y, side }; };
  const state = { s: +m.s || 0, lap: 0, speed: 0, time: 0, dt: 0, gradient: 0 };      // s: where the rider begins (a journey picks up where the last ride stopped)
  const kit = { THREE, scene, camera, renderer, state, version: ${KIT_VERSION},
    road: { points, length: LEN, at, near, lane: m.lane, width: 7 },
    file: fileUrl,
    texture: (name, o = {}) => { const u = fileUrl(name); if (!u) throw new Error('No file called ' + name + ' in the world folder'); const t = new THREE.TextureLoader().load(u);
      if (o.srgb !== false) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; if (o.repeat) t.repeat.set(...[].concat(o.repeat, o.repeat).slice(0, 2)); t.anisotropy = 8; return t; },
    onFrame: fn => each.push(fn), onCue: fn => cues.push(fn), setRender: fn => { renderFn = fn; },
    random: seed => { let a = (seed >>> 0) || 1; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; },
    light: look => say({ t: 'look', look }) };
  if (typeof world.default !== 'function') throw new Error('world.js needs an "export default function" that builds the world');
  await world.default(kit);
  built = true; say({ t: 'built' });
  let last = performance.now(), fv = 0;
  const tick = now => {
    requestAnimationFrame(tick);
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (frame) { camera.position.fromArray(frame.p); camera.quaternion.fromArray(frame.q); if (frame.fov !== fv) { fv = camera.fov = frame.fov; camera.updateProjectionMatrix(); }
      Object.assign(state, { s: frame.s, lap: frame.lap, speed: frame.v, time: frame.time, gradient: frame.grade }); }
    state.dt = dt;
    for (const fn of each.slice()) { try { fn(state, dt); } catch (e) { each.splice(each.indexOf(fn), 1); say({ t: 'error', message: 'In onFrame: ' + String(e && e.message || e) + where(e && e.stack) }); } }
    try { renderFn ? renderFn(dt) : renderer.render(scene, camera); } catch (e) { if (renderFn) { renderFn = null; say({ t: 'error', message: 'In setRender: ' + String(e && e.message || e) + where(e && e.stack) }); } }
  };
  requestAnimationFrame(tick);
}
<\/script></body></html>`;

const num = v => typeof v === 'number' && Number.isFinite(v);
const colour = (v, d) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : d;
const clip = (v, n) => String(v ?? '').replace(/[\u0000-\u001f]/g, ' ').slice(0, n);

// build: the ride's side of it. files: { 'world.js': { type, buf }, ... }. Gives back what the ride asks of any world of its own:
// road (a route, or null for the ride's own), then setRoad once the road is made, step and render each frame, and resize.
export async function build({ THREE, scene, camera, renderer, files, onError, onLook }) {
  const box = document.createElement('iframe');
  box.setAttribute('sandbox', 'allow-scripts');          // and nothing else: no same origin, no forms, no pop-ups, no moving the page
  box.setAttribute('referrerpolicy', 'no-referrer'); box.setAttribute('aria-hidden', 'true'); box.tabIndex = -1;
  box.allow = "camera 'none'; microphone 'none'; geolocation 'none'; bluetooth 'none'; usb 'none'; serial 'none'; hid 'none'; clipboard-read 'none'; clipboard-write 'none'; payment 'none'";
  box.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;border:0;pointer-events:none;z-index:-1';      // under everything, the ride's see-through picture and its buttons on top
  document.body.prepend(box);
  document.body.style.background = 'transparent';      // (the page's own dark background stays behind it, on the html)
  const me = { road: null, route: null, journey: null, name: '', look: null, busy: true, view: NaN, looked: false, box, error: null, built: false };
  let hello = null, ready = () => {}, helloed = null, init = null;
  addEventListener('message', e => {
    if (e.source !== box.contentWindow) return;
    const m = e.data; if (!m || typeof m !== 'object') return;
    if (m.t === 'hello' && !hello) {
      hello = m; me.name = clip(m.name, 40) || me.name;
      const r = Array.isArray(m.route) && m.route.length >= 8 && m.route.length <= MAX_ROUTE && m.route.every(p => Array.isArray(p) && p.length === 3 && p.every(num) && Math.abs(p[0]) < 3e4 && Math.abs(p[2]) < 3e4 && Math.abs(p[1]) < 9000) ? m.route : null;
      if (m.route && !r) onError('The route in world.js was not used: it needs 8 or more points, each [x, height, z] in metres, within 30 km of the middle. The ride uses its own road instead.');
      me.route = r; setLook(m.look);
      const j = m.journey; me.journey = r && j && typeof j === 'object' && Array.isArray(j.stages) ? { name: clip(j.name, 60), stages: j.stages.slice(0, 40).filter(x => x && num(x.at) && x.at >= 0).map(x => ({ at: +x.at, name: clip(x.name, 50), note: clip(x.note, 120), water: ['left', 'right', 'river-left', 'river-right'].includes(x.water) ? x.water : '' })) } : null;      // a journey: a long road ridden over several days
      ready();
    }
    if (m.t === 'look') setLook(m.look);
    if (m.t === 'built') { me.busy = false; me.built = true; calm(false); }
    if (m.t === 'error') { me.error = clip(m.message, 1500); me.busy = false; onError(me.error); if (!me.built) calm(true); if (!hello) ready(); }
  });
  // how the world is lit, so the handlebars and other riders look as if they belong in it
  const setLook = look => { if (!look || typeof look !== 'object') return; me.look = {
    sun: Array.isArray(look.sun) && look.sun.length === 3 && look.sun.every(num) ? look.sun : null, sunColour: colour(look.sunColour, '#ffffff'), sunStrength: num(look.sunStrength) ? Math.max(0, Math.min(3, look.sunStrength)) : 1,
    sky: colour(look.sky, '#a9b8ee'), ground: colour(look.ground, '#6b563a'), fog: colour(look.fog, null), fogDensity: num(look.fogDensity) ? Math.max(0, Math.min(0.05, look.fogDensity)) : 0,
    sounds: ['birds', 'pines', 'sea', 'winter', 'none'].includes(look.sounds) ? look.sounds : null };
    if (onLook) onLook(me.look); };
  // a world that failed before it drew anything: a quiet evening sky instead of a black screen, while the ride carries on
  const calm = on => { box.style.visibility = on ? 'hidden' : ''; document.documentElement.style.background = on ? 'linear-gradient(#3a4a63, #8a6a5a 55%, #2a2622 56%, #121110)' : ''; };
  const send = (m, move) => box.contentWindow.postMessage(m, '*', move);
  // load the frame afresh and hand it the world's files; it answers with the world's name, its route if it has one, and its light
  const start = async files => {
    hello = null; me.error = null; me.busy = true; me.built = false; helloed = new Promise(r => { ready = r; });
    const loaded = new Promise(r => box.addEventListener('load', r, { once: true })); box.srcdoc = FRAME; await loaded;
    const copy = {}; for (const [k, f] of Object.entries(files)) copy[k] = { type: f.type, buf: f.buf.slice(0) };
    send({ t: 'files', files: copy });
    await Promise.race([helloed, new Promise(r => setTimeout(r, 20000))]);
    if (!hello && !me.error) { me.error = 'world.js did not load within 20 seconds.'; me.busy = false; onError(me.error); }
  };
  await start(files);
  me.road = me.route;
  // a changed world, while riding: load it again in place. If its route has changed the ride has to start again, and says so.
  me.reload = async files => {
    const was = JSON.stringify(me.road); await start(files);
    if (hello && JSON.stringify(me.route) !== was) return 'route';
    if (init && hello && !me.error) send({ ...init, road: init.road.slice(0) });
    return me.error ? 'error' : 'ok';
  };

  const q = new THREE.Quaternion(), p = new THREE.Vector3();
  me.setRoad = (P, LEN, lane, start = 0) => { const a = new Float32Array(P.length * 3); P.forEach((v, i) => { a[i * 3] = v.x; a[i * 3 + 1] = v.y; a[i * 3 + 2] = v.z; });
    init = { t: 'init', road: a, length: LEN, lane, fov: camera.fov, s: +start || 0 }; if (hello && !me.error) send({ ...init, road: a.slice(0) }); else me.busy = false; };
  me.step = (dt, lap, v, s, time, grade) => { camera.updateMatrixWorld(); camera.getWorldPosition(p); camera.getWorldQuaternion(q);
    send({ t: 'frame', p: [p.x, p.y, p.z], q: [q.x, q.y, q.z, q.w], fov: camera.fov, s, lap, v, time, grade }); };
  me.cue = name => send({ t: 'cue', name: String(name) });
  me.render = () => { renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(scene, camera); };
  me.resize = () => {};
  me.remove = () => box.remove();
  return me;
}
