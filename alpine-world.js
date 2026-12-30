// The Alpine Pass: a gravel loop over a mountain in October, at first light. Along a valley still in shade, up eight numbered hairpins
// into the sun, over the top where the first snow lies, and down the open mountainside to the chalets.
// alpine.html rides it by itself; the game can ride it too: both call build(), place the camera, then step() and render().
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// build({ winter: true }) is the same pass on a winter evening: deep snow, blue dusk, lamps, and a village by the start (alpine-village.js).
// build({ fine: true }): the hill above the last bends is carved much finer by tools/carve-hill.py, and has scree, rock, stones and scrub on it.
export async function build({ scene, camera, renderer, winter = false, fine = false, open = false }) {
// build({ open: true }) is how the autumn ride is now, above the treeline, and always has the finer hill (?theme=alpine-pass&woods is how it was before). No tree stands near the track; there are
// boulders instead, and the woods are only seen far below, in the mist.
const OPEN = open && !winter;
const WINTER = winter, FINE = (fine || open) && !winter ? await (async () => {
  const at = f => new URL('assets/fine/' + f, import.meta.url).href, [info, buf, img] = await Promise.all([fetch(at('hill.json')).then(r => r.json()), fetch(at('hill.bin')).then(r => r.arrayBuffer()), new THREE.ImageLoader().loadAsync(at('hill-cover.jpg'))]);
  const a = new Uint16Array(buf), [nx, nz] = info.n, C = 768, cv = document.createElement('canvas'); cv.width = cv.height = C; const x2 = cv.getContext('2d', { willReadFrequently: true }); x2.drawImage(img, 0, 0, C, C); const cov = x2.getImageData(0, 0, C, C).data;
  const ease = t => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); }, S = info.size[0];
  return { ...info, at, S, img, inside: (x, z) => x > info.x0 && z > info.z0 && x < info.x0 + S && z < info.z0 + S,
    // how far the carving moves the hill up or down here, easing to nothing at the edge of the map
    move(x, z) { const u = x - info.x0, v = z - info.z0, e = Math.min(u, v, S - u, S - v); if (e <= 0) return 0; const fx = Math.min(nx - 1.001, u / info.step), fz = Math.min(nz - 1.001, v / info.step), i = fx | 0, j = fz | 0, p = fx - i, q = fz - j, k = j * nx + i;
      return (info.lo + ((a[k] * (1 - p) + a[k + 1] * p) * (1 - q) + (a[k + nx] * (1 - p) + a[k + nx + 1] * p) * q) / 65535 * (info.hi - info.lo)) * ease((e - 5) / 45); },
    // what lies here: [bare rock, loose stones, where water runs], each 0 to 1
    cover(x, z) { const i = Math.min(C - 1, Math.max(0, (x - info.x0) / S * C | 0)), j = Math.min(C - 1, Math.max(0, (z - info.z0) / S * C | 0)), k = (j * C + i) * 4; return [cov[k] / 255, cov[k + 1] / 255, cov[k + 2] / 255]; } };
})() : null;
let seed = 11;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const V3 = THREE.Vector3;
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const hash = (x, y) => { const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n); };
function vnoise(x, y) { const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  return mix(mix(hash(ix, iy), hash(ix + 1, iy), ux), mix(hash(ix, iy + 1), hash(ix + 1, iy + 1), ux), uy); }
const fbm = (x, y, o) => { let s = 0, a = 0.5, f = 1, n = 0; for (let i = 0; i < o; i++) { s += a * vnoise(x * f, y * f); n += a; a *= 0.5; f *= 2.03; } return s / n; };
const ridged = (x, y, o) => { let s = 0, a = 0.5, f = 1, n = 0; for (let i = 0; i < o; i++) { s += a * (1 - Math.abs(vnoise(x * f, y * f) * 2 - 1)) ** 2; n += a; a *= 0.5; f *= 2.1; } return s / n; };


/* ---------- the loop ----------
   About eight kilometres, ridden anticlockwise from the chalets. West along the valley floor; up eight numbered hairpins; out onto
   the open mountainside and round into the sun; a long drag above the trees to the top of the pass, with a hut, a cross and the first
   snow; then down through the larches and the pines in four great sweeps, and back along the valley to the chalets. */
const BENDS = 8, RAD = 12.5, FLAT = 3.5, ALT = 1860;       // ALT: how high the valley floor is above the sea
const R = (() => {
  const P = [[560, 250], [470, 262], [380, 236], [290, 214], [200, 216], [120, 204], [40, 176]], hair = [];       // the way in, through the meadows
  const ends = [-78, 118, -96, 92, -70, 128, -88, 104], skew = [13, 10, 14, 9, 12, 11, 14, 10];                   // where each bend sits, and how far each leg drifts uphill
  let z = 150, x = 40;
  for (let b = 0; b < BENDS; b++) {
    const ex = ends[b], dir = Math.sign(ex - x), z2 = z - skew[b], L = ex - x;
    for (const t of b ? [0.22, 0.5, 0.78] : [0.3, 0.6]) P.push([x + L * t, mix(z, z2, t) + Math.sin(t * Math.PI) * (b % 2 ? 3 : -3)]);
    for (let a = 0; a <= 4; a++) { const th = a / 4 * Math.PI; P.push([ex + dir * Math.sin(th) * RAD, z2 - RAD + Math.cos(th) * RAD]); }
    hair.push([ex + dir * RAD, z2 - RAD]); x = ex; z = z2 - RAD * 2;
  }
  P.push([40, z - 12], [-30, z - 20], [-110, z - 24], [-190, z - 34]);
  const last = [-270, z - 40], top = [490, -430]; P.push(last,
    [-335, -203], [-382, -234], [-396, -274], [-366, -310], [-300, -326], [-200, -330], [-80, -346], [40, -352], [170, -378], [300, -392], [400, -416], top,          // round the shoulder and up the long drag
    [580, -424], [700, -398], [840, -392], [980, -366], [1100, -352], [1178, -330], [1214, -292], [1190, -254], [1120, -238], [1000, -238], [880, -216], [760, -212], [640, -186], [520, -180],
    [420, -164], [362, -132], [350, -92], [384, -60], [460, -52], [580, -56], [700, -34], [840, -32], [980, -6], [1100, -2], [1184, 22], [1220, 62], [1196, 102],
    [1120, 118], [1010, 112], [900, 136], [790, 138], [718, 158], [690, 190], [712, 222], [770, 232]);                                                               // down through the woods
  // the last bend swings out to the east and comes home along the valley
  P.push([850, 226], [920, 238], [936, 268], [900, 290], [820, 284], [730, 268], [640, 252]);
  const curve = new THREE.CatmullRomCurve3(P.map(([x, z]) => new V3(x, 0, z)), true, 'centripetal', 0.5), N = Math.round(curve.getLength()), pts = curve.getSpacedPoints(N); pts.pop(); const n = pts.length;
  const X = new Float32Array(n), Z = new Float32Array(n), Y = new Float32Array(n), S = new Float32Array(n), TX = new Float32Array(n), TZ = new Float32Array(n), K = new Float32Array(n);
  let s = 0; for (let i = 0; i < n; i++) { X[i] = pts[i].x; Z[i] = pts[i].z; if (i) s += Math.hypot(X[i] - X[i - 1], Z[i] - Z[i - 1]); S[i] = s; }
  const LEN = s + Math.hypot(X[0] - X[n - 1], Z[0] - Z[n - 1]), near = ([x, z]) => { let b = 0, bd = 1e18; for (let i = 0; i < n; i++) { const d = (X[i] - x) ** 2 + (Z[i] - z) ** 2; if (d < bd) { bd = d; b = i; } } return b; };
  const hi = hair.map(near), s0 = S[hi[0]] - 130, iLast = near(last), iTop = near(top);
  let y = 6; for (let i = 0; i <= iLast; i++) {                                              // 3 per cent in the valley, 8.5 on the legs, easing to 5 round each bend
    let g = mix(0.03, 0.085, sstep(s0 - 60, s0 + 40, S[i])); for (const h of hi) g = mix(g, 0.05, sstep(34, 18, Math.abs(S[i] - S[h])));
    if (i) y += g * (S[i] - S[i - 1]); Y[i] = y; }
  const key = [[iLast, y], [iTop, 291], [near([1214, -292]), 224], [near([350, -92]), 141], [near([1220, 62]), 74], [near([690, 190]), 33], [near([936, 268]), 13], [near([640, 252]), 6.5], [n, 6]];      // from there, even slopes between these heights
  for (let k = 0; k < key.length - 1; k++) { const [a, ya] = key[k], [b, yb] = key[k + 1], sb = b === n ? LEN : S[b]; for (let i = a; i < b; i++) Y[i] = mix(ya, yb, (S[i] - S[a]) / (sb - S[a])); }
  for (let p = 0; p < 12; p++) { const o = Float32Array.from(Y); for (let i = 0; i < n; i++) Y[i] = (o[(i + n - 8) % n] + o[(i + n - 4) % n] + o[i] + o[(i + 4) % n] + o[(i + 8) % n]) / 5; }          // and the changes of slope eased
  for (let i = 0; i < n; i++) { const a = (i + 1) % n, b = (i + n - 1) % n, dx = X[a] - X[b], dz = Z[a] - Z[b], l = Math.hypot(dx, dz); TX[i] = dx / l; TZ[i] = dz / l; }
  for (let i = 0; i < n; i++) { const a = (i + 4) % n, b = (i + n - 4) % n; K[i] = (TX[b] * TZ[a] - TZ[b] * TX[a]) / 8; }       // how sharply it turns: plus to the right
  const at = s => { s = ((s % LEN) + LEN) % LEN; let lo = 0, hi = n - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (S[m] <= s) lo = m; else hi = m - 1; }
    const a = lo, b = (lo + 1) % n, t = (s - S[a]) / ((b ? S[b] : LEN) - S[a]);
    return { x: mix(X[a], X[b], t), y: mix(Y[a], Y[b], t), z: mix(Z[a], Z[b], t), tx: mix(TX[a], TX[b], t), tz: mix(TZ[a], TZ[b], t), k: mix(K[a], K[b], t), i: a }; };
  return { n, X, Y, Z, S, TX, TZ, K, LEN, at, hair: hi.map(i => S[i]), view: S[iTop], up: S[iLast], home: S[near([936, 268])] };
})();
const frameAt = s => { const p = R.at(s); return { p: new V3(p.x, p.y, p.z), r: new V3(-p.tz, 0, p.tx), t: new V3(p.tx, 0, p.tz), k: p.k }; };

/* ---------- the land ----------
   On stacked bends "the nearest bit of road" changes suddenly from one leg to the next, and the ground would jump with it. So every
   stretch of road near a spot pulls the bare hill up or down to meet it, the closer the harder: right at a road the ground meets it, and between two legs
   it runs smoothly from one to the other. */
const BASE = [[-1400, 830], [-900, 560], [-560, 366], [-430, 291], [-330, 248], [-150, 170], [150, 34], [235, 4], [300, 1]];       // the bare hillside: height at each distance north or south
const PROF = z => { if (z <= BASE[0][0]) return BASE[0][1]; for (let i = 1; i < BASE.length; i++) if (z < BASE[i][0]) { const [a, ya] = BASE[i - 1], [b, yb] = BASE[i]; return mix(ya, yb, (z - a) / (b - a)); } return 1; };
function natural(x, z) {
  const n = fbm(x / 170 + 3, z / 170 + 8, 5), out = Math.max(sstep(-120, -700, x), sstep(1200, 1900, x));
  let h = (PROF(z - 14) + PROF(z) + PROF(z + 14)) / 3 + (n - 0.5) * mix(16, 60, out) * sstep(260, 40, z);
  h += out * (fbm(x / 260, 4, 2) - 0.5) * 60 * sstep(260, 100, z);
  h += sstep(-520, -1150, z) * (ridged(x / 420, z / 420, 5) - 0.35) * 260;
  return mix(h, 1 + (n - 0.5) * 5, sstep(240, 330, z));
}
// worked out once on a fine grid; everything planted on the hill reads its height from there
const FX = [-500, 1330], FZ = [-540, 400], STEP = 1.5, GX = Math.round((FX[1] - FX[0]) / STEP) + 1, GZ = Math.round((FZ[1] - FZ[0]) / STEP) + 1, GH = new Float32Array(GX * GZ), GD = new Float32Array(GX * GZ);
const rough = (x, z) => (fbm(x / 7, z / 7, 4) - 0.5) * 2.6 + (fbm(x / 34 + 5, z / 34, 4) - 0.5) * 7;
{
  const sw = new Float32Array(GX * GZ), sy = new Float32Array(GX * GZ), im = new Int32Array(GX * GZ).fill(-1), RR = 90, cr = Math.ceil(RR / STEP); GD.fill(1e18);
  for (let i = 0; i < R.n; i += 3) { const off = R.Y[i] - natural(R.X[i], R.Z[i]), ci = Math.round((R.X[i] - FX[0]) / STEP), cj = Math.round((R.Z[i] - FZ[0]) / STEP);      // how far the road sits above or below the bare hill
    for (let j = Math.max(0, cj - cr); j <= Math.min(GZ - 1, cj + cr); j++) for (let a = Math.max(0, ci - cr); a <= Math.min(GX - 1, ci + cr); a++) { const dx = R.X[i] - FX[0] - a * STEP, dz = R.Z[i] - FZ[0] - j * STEP, d2 = dx * dx + dz * dz; if (d2 > RR * RR) continue; const k = j * GX + a;
      if (d2 < GD[k]) { GD[k] = d2; im[k] = i; } const d = Math.max(0, Math.sqrt(d2) - FLAT) + 0.5, w = 1 / (d * d * d) * sstep(8100, 3600, d2); sw[k] += w; sy[k] += w * off; } }
  const tp = frameAt(R.view), hut = tp.p.clone().addScaledVector(tp.r, -12), onTop = (x, z) => { const a = (x - hut.x) * tp.t.x + (z - hut.z) * tp.t.z, b = (x - hut.x) * tp.r.x + (z - hut.z) * tp.r.z; return Math.hypot(Math.max(0, Math.abs(a + 12) - 34), b); };
  for (let j = 0, k = 0; j < GZ; j++) for (let i = 0; i < GX; i++, k++) { const x = FX[0] + i * STEP, z = FZ[0] + j * STEP, nat = natural(x, z); if (im[k] < 0) { GH[k] = nat + rough(x, z); GD[k] = 999; continue; }
    let q = im[k], dm = 1e18; for (let m = im[k] - 3; m <= im[k] + 3; m++) { const b = (m + R.n) % R.n, d2 = (R.X[b] - x) ** 2 + (R.Z[b] - z) ** 2; if (d2 < dm) { dm = d2; q = b; } }
    const d = Math.sqrt(dm), ry = R.Y[q]; let h = nat + sy[k] / (sw[k] + 1.5e-4); GD[k] = d;
    if (d < FLAT) h = ry - 0.3;
    else { const e = d - FLAT; h += rough(x, z) * sstep(0.5, 7, e) * sstep(0, 12, e); h = mix(ry - 0.02, h, sstep(0, 3, e));
      const fall = sstep(0.4, 2.5, ry - h) * sstep(0.2, 1.4, e); h -= 2.6 * fall * Math.exp(-e / 7);                 // below the road the ground drops away, so the stone wall holding it up shows
      h = mix(Math.min(h, ry - 0.1 + Math.max(0, d - 22) * 0.1), h, sstep(11, 30, onTop(x, z))); }                       // a terrace at the top, for the hut and the cross
    GH[k] = h; }
}
// The village: a street from 200 m before the start line to 165 m after it, level from front to back, with a stream in a stone channel on the
// left of the street that comes down from the hill and passes under a bridge at CROSS.
const VIL = { from: -200, to: 165, cross: 62, half: 3, inner: -6.2, outer: -12.2, deep: 2.1 };
const roadSD = (x, z) => { let b = 0, bd = 1e18; for (let s = VIL.from - 60; s <= VIL.to + 60; s += 2) { const i = ((Math.round(s) % R.n) + R.n) % R.n, d = (R.X[i] - x) ** 2 + (R.Z[i] - z) ** 2; if (d < bd) { bd = d; b = i; } }
  const at0 = b; for (let k = -2; k <= 2; k++) { const i = (at0 + k + R.n) % R.n, d = (R.X[i] - x) ** 2 + (R.Z[i] - z) ** 2; if (d < bd) { bd = d; b = i; } } const s = R.S[b] > R.LEN / 2 ? R.S[b] - R.LEN : R.S[b]; return [s + (x - R.X[b]) * R.TX[b] + (z - R.Z[b]) * R.TZ[b], (x - R.X[b]) * -R.TZ[b] + (z - R.Z[b]) * R.TX[b], R.Y[b]]; };
const inChannel = (s, d, m) => (s > VIL.from + 10 - m && s < VIL.cross + VIL.half + m && d > VIL.outer - m && d < VIL.inner + m) || (Math.abs(s - VIL.cross) < VIL.half + m && d > VIL.outer - m && d < 34 + m);
if (WINTER) for (let j = 0, k = 0; j < GZ; j++) for (let i = 0; i < GX; i++, k++) { const x = FX[0] + i * STEP, z = FZ[0] + j * STEP; if (x < 250 || x > 880 || z < 140 || z > 345) continue; const [s, d, ry] = roadSD(x, z);
    const w = sstep(VIL.from - 30, VIL.from - 5, s) * sstep(VIL.to + 32, VIL.to + 5, s) * sstep(34, 19, d) * sstep(-46, -32, d); if (w <= 0) continue; if (Math.abs(d) > FLAT) GH[k] = mix(GH[k], ry - 0.06, w); if (inChannel(s, d, 1.3)) GH[k] = Math.min(GH[k], ry - VIL.deep - 0.6); }
if (FINE) for (let j = 0, k = 0; j < GZ; j++) for (let i = 0; i < GX; i++, k++) GH[k] += FINE.move(FX[0] + i * STEP, FZ[0] + j * STEP);
const look2 = (A, x, z) => { const fx = (x - FX[0]) / STEP, fz = (z - FZ[0]) / STEP; if (fx < 0 || fz < 0 || fx >= GX - 1 || fz >= GZ - 1) return null; const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, k = j * GX + i;
  return mix(mix(A[k], A[k + 1], u), mix(A[k + GX], A[k + GX + 1], u), v); };
const H = (x, z) => { const h = look2(GH, x, z); return h === null ? natural(x, z) + rough(x, z) + (FINE ? FINE.move(x, z) : 0) : h; };
const roadD = (x, z) => { const d = look2(GD, x, z); return d === null ? 999 : d; };
const slopeAt = (x, z) => Math.hypot(H(x + 1.5, z) - H(x - 1.5, z), H(x, z + 1.5) - H(x, z - 1.5)) / 3;

/* ---------- renderer, camera, light: first light in October, the sun just over the mountains to the east ---------- */
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.25)); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.9;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
// The sun has not reached the valley yet: below a wavering line on the hillside everything is in the shadow of the mountains behind.
const SHADE_Y = WINTER ? -900 : 62;
THREE.ShaderChunk.lights_fragment_begin = THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', `getDirectionalLightInfo( directionalLight, directLight );
  { vec3 wq = -vViewPosition - viewMatrix[3].xyz; vec3 wp = vec3(dot(viewMatrix[0].xyz, wq), dot(viewMatrix[1].xyz, wq), dot(viewMatrix[2].xyz, wq));
    float ln = ${SHADE_Y.toFixed(1)} + 9. * sin(wp.x * .011 + 1.) + 5. * sin(wp.x * .031) + .05 * wp.z; directLight.color *= smoothstep(ln - 5., ln + 5., wp.y); }`);
const SUN = (WINTER ? new V3(0.5, 0.42, 0.75) : new V3(0.84, 0.19, 0.5)).normalize(), sunV = { value: new V3() }, sunAmt = { value: 1 };     // sunV: the sun's direction as the camera sees it, for light through leaves
const sun = new THREE.DirectionalLight(WINTER ? new THREE.Color(0.42, 0.58, 1.0) : new THREE.Color(1.0, 0.63, 0.34), WINTER ? 0.5 : 6.2)      // (in the winter dusk, only the last cold light of the sky)
; sun.castShadow = true;
Object.assign(sun.shadow.camera, { left: -90, right: 90, top: 90, bottom: -90, near: 1, far: 900 }); sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.05;
scene.add(sun, sun.target);
const hemi = WINTER ? new THREE.HemisphereLight(new THREE.Color(0.24, 0.37, 0.72), new THREE.Color(0.15, 0.2, 0.36), 1.15) : new THREE.HemisphereLight(new THREE.Color(0.52, 0.6, 0.92), new THREE.Color(0.36, 0.28, 0.22), 1.75); scene.add(hemi);
// On the winter evening there are dozens of lamps. The nearest sixteen are real lights, so each must be cheap: soft light on rough things
// only, worked out in a line, and the full sum with highlights kept for the water and the glass (LAMP_GLOSS).
if (WINTER) THREE.ShaderChunk.lights_fragment_begin = THREE.ShaderChunk.lights_fragment_begin.replace('RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );', `
		#ifdef LAMP_GLOSS
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
		#else
		reflectedLight.directDiffuse += saturate( dot( geometryNormal, directLight.direction ) * .78 + .22 ) * directLight.color * RECIPROCAL_PI * material.diffuseColor;
		#endif`);

/* ---------- the sky: deep blue above, rose low down, gold towards the sun, with high thin clouds lit from below ---------- */
// Cloudy noise in six layers colours almost everything here. It is worked out once, on a square that repeats without a seam, and looked up:
// working it out afresh for every pixel took half the time of each frame.
const tN = (() => { const N = 1024, P = 32, A = new Float32Array(N * N); let amp = 0.5;
  for (let o = 0, per = P; o < 6; o++, per *= 2, amp *= 0.5) { const L = new Float32Array(per * per); for (let i = 0; i < L.length; i++) L[i] = rnd(); const st = per / N;
    for (let y = 0, k = 0; y < N; y++) { const fy = y * st, j = Math.floor(fy), g = fy - j, v = g * g * (3 - 2 * g), j0 = (j % per) * per, j1 = ((j + 1) % per) * per; for (let x = 0; x < N; x++, k++) { const fx = x * st, i = Math.floor(fx), f = fx - i, u = f * f * (3 - 2 * f), i0 = i % per, i1 = (i + 1) % per; A[k] += amp * mix(mix(L[j0 + i0], L[j0 + i1], u), mix(L[j1 + i0], L[j1 + i1], u), v); } } }
  const H = new Uint16Array(N * N); for (let i = 0; i < H.length; i++) H[i] = THREE.DataUtils.toHalfFloat(A[i]);
  const t = new THREE.DataTexture(H, N, N, THREE.RedFormat, THREE.HalfFloatType); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return { value: t }; })();
const NOISE_GL = `
  float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float vn(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3. - 2. * f);
    return mix(mix(h21(i), h21(i + vec2(1, 0)), u.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), u.x), u.y); }
  uniform sampler2D tN; float fbm(vec2 p){ return texture2D(tN, p / 32.).r; }`;
// colours shared by several materials: the turf, so the ground and the blades standing on it agree, and the sky, so the puddles reflect it
const GROUND_GL = `
  vec3 turfTint(vec2 w){ float k = fbm(w / 9.) * .55 + fbm(w / 60.) * .45; vec3 c = mix(mix(vec3(.085, .1, .03), vec3(.17, .145, .05), smoothstep(.3, .5, k)), vec3(.3, .2, .075), smoothstep(.48, .68, k));
    return mix(c, mix(vec3(.2, .045, .022), vec3(.34, .12, .035), fbm(w / 3.)), .8 * smoothstep(.605, .68, fbm(w / 24. + 50.) * .8 + fbm(w / 4. + 9.) * .2)); }                         // bilberry, gone red for the autumn, in drifts
  // how thick the grass stands, and what a stand of it looks like from a little way off: the ground wears this wherever no blades are drawn,
  // so no edge shows where the drawn blades stop (they are only drawn near the rider, and the edge would ride along with the bike)
  float stand(vec2 w){ float l = fbm(w / 7.); return clamp((.35 + 1.1 * smoothstep(.25, .7, l)) * smoothstep(.05, .3, l + .12), 0., 1.); }
  vec3 meadow(vec2 w){ return mix(turfTint(w) * 1.5, vec3(.44, .31, .12), .3); }
  float snowAt(vec2 w, float y){ ${WINTER ? 'return 1.;' : ''} return smoothstep(.535, .575, fbm(w / 26. + 9.) * .72 + fbm(w / 5.) * .28 + (y - 272.) * .0013); }
  vec3 turf(vec2 w, sampler2D tx, float far){ float a = dot(texture2D(tx, w / 1.9).rgb, vec3(.3, .55, .15)), b = dot(texture2D(tx, w / 11.).rgb, vec3(.3, .55, .15)); return turfTint(w) * (.25 + 3.1 * mix(a, b, .35 + .4 * far)); }
  ${WINTER ? `vec3 skyCol(vec3 d, vec3 sn){ float y = max(d.y, 0.), w = pow(max(dot(normalize(vec3(d.x, 0., d.z)), vec3(-.94, 0., .34)), 0.), 3.);      // blue hour: the last pale light low in the west, over the big peak
    vec3 c = mix(mix(vec3(.12, .2, .37), vec3(.26, .31, .45), w), vec3(.06, .12, .28), smoothstep(0., .3, y)); return mix(c, vec3(.022, .05, .16), smoothstep(.2, .95, y)); }` : `vec3 skyCol(vec3 d, vec3 sn){ float y = max(d.y, 0.), s = max(dot(d, sn), 0.), w = pow(s, 2.5);
    vec3 c = mix(mix(vec3(.78, .56, .6), vec3(1.45, .82, .42), w), mix(vec3(.4, .46, .7), vec3(1.0, .7, .5), w), smoothstep(0., .2, y)); c = mix(c, vec3(.1, .19, .46), smoothstep(.12, .75, y) * (1. - .3 * w));
    return c + vec3(2., 1.05, .45) * (pow(s, 60.) * .7 + pow(s, 9.) * .13); }`}`;
// Snow up close, on the winter evening. Three things make it snow and not white paint: long low ripples the wind has carved, single crystals
// that flash as you pass and go dark again, and loose snow streaming over the ground in ribbons. (The idea of building it up in layers, and
// the crystals and ribbons in particular, come from the snow study in github.com/dxu/wobble-fx, MIT; these are far lighter versions of them.)
const uWind = { value: 0 }, uBlow = { value: 0 };         // how hard it blows here, and how far the air has travelled
const SNOW_GL = WINTER ? `
  uniform float uWind, uBlow; const vec2 WAY = vec2(.916, .401);
  vec2 downwind(vec2 w){ return vec2(dot(w, WAY), dot(w, vec2(-WAY.y, WAY.x))); }
  float ribbon(vec2 w){ vec2 q = downwind(w); q.x -= uBlow; float bend = (fbm(vec2(q.x * .11, q.y * .16)) - .5) * 5.;
    float l = fbm(vec2(q.x * .09, (q.y + bend) * .8)) * .65 + fbm(vec2(q.x * .24 + 9., (q.y + bend) * 2.3)) * .35; return smoothstep(.5, .66, l); }
  float carved(vec2 w){ vec2 q = downwind(w); q.x += (fbm(w * .5) - .5) * 1.6; return fbm(vec2(q.x * 1.7, q.y * .42)) * .75 + fbm(vec2(q.x * 5., q.y * 1.3) + 5.) * .25; }
  vec2 carve(vec2 w){ float e = .07, a = carved(w); return vec2(a - carved(w + vec2(e, 0.)), a - carved(w + vec2(0., e))) / e; }
  vec3 dice(ivec3 p){ uvec3 v = uvec3(p) * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return vec3(v >> 8u) / 16777216.; }
  // each crystal sits in a square of its own, and the squares double in size with distance, so the flashes are as far apart on the screen near and far
  float crystals(vec2 w, vec3 vd, mat2 px, float s, float k){ vec2 q = w / s, id = floor(q); vec3 r = dice(ivec3(id, k));
    vec2 o = px * ((fract(q) - .2 - .6 * r.xy) * s), t2 = fract(r.xy * 61.7); float turn = sin(dot(vd, vec3(t2, r.z) - .5) * 260. + r.z * 400.);
    return exp(-dot(o, o) * 1.7) * smoothstep(.88, 1., turn) * (.1 + .5 * r.z + 5. * pow(fract(r.z * 37.3), 9.)); }
  float glints(vec3 w, vec3 cam){ vec3 v = w - cam; float d = length(v); if (d > 45.) return 0.; mat2 J = mat2(dFdx(w.xz), dFdy(w.xz)); if (abs(determinant(J)) < 1e-9) return 0.; J = inverse(J);
    float l = log2(max(d, 1.5) / 1.5), k = floor(l), f = l - k, s = .036 * exp2(k); v /= d; return (crystals(w.xz, v, J, s, k) * (1. - f) + crystals(w.xz, v, J, s * 2., k + 1.) * f) * smoothstep(45., 22., d); }` : '';
// after the light has been added up: the crystals flash with whatever light falls on them, and the blowing snow catches it too
const snowLit = (amt, blow = 1) => WINTER ? `{ float sn_ = ${amt}; vec3 li = reflectedLight.directDiffuse, sk = reflectedLight.indirectDiffuse; if (sn_ > .02) { outgoingLight += glints(vW, cameraPosition) * sn_ * (li * 11. + sk * 2.6);
    ${blow ? 'float dd = length(vW - cameraPosition), rb = uWind > .02 && dd < 90. ? ribbon(vW.xz) * uWind * smoothstep(90., 40., dd) : 0.; outgoingLight += rb * (li * .5 + sk * .55 + vec3(.012, .018, .032));' : ''} } }
  #include <opaque_fragment>` : '#include <opaque_fragment>';
const snowU = { uWind, uBlow };
const skyU = { tN, uSun: { value: SUN }, uTime: { value: 0 } };
const sky = new THREE.Mesh(new THREE.SphereGeometry(12000, 48, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: skyU,
  vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); vec4 p = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * p; gl_Position.z = gl_Position.w; }`,
  fragmentShader: `uniform vec3 uSun; uniform float uTime; varying vec3 vD; ${NOISE_GL}${GROUND_GL}
    void main(){ vec3 d = normalize(vD); float y = max(d.y, 0.), s = max(dot(d, uSun), 0.);
      vec3 c = skyCol(d, uSun)${WINTER ? '' : ' + vec3(70., 46., 26.) * smoothstep(.99955, .99975, s)'};
      vec2 p = d.xz / (d.y + .12) * 1.1 + vec2(uTime * .002, 0.); vec2 q = p * vec2(.55, 1.5) + fbm(p * 1.3) * .9;       // wisps, drawn out by the wind
      float m = smoothstep(.52, .86, fbm(q)) * smoothstep(.04, .22, d.y) * .75;
${WINTER ? 'c = mix(c, vec3(.17, .25, .43) * (.5 + fbm(q * 2.)), m * .55);' : `c = mix(c, mix(vec3(1.0, .66, .62), vec3(2.6, 1.5, .75), pow(s, 2.)) * (.6 + .6 * fbm(q * 2.)), m * .85);`}
      gl_FragColor = vec4(c, 1.); }` })); sky.frustumCulled = false; scene.add(sky);

/* ---------- textures ---------- */
const loader = new THREE.TextureLoader(), MAX_ANISO = renderer.capabilities.getMaxAnisotropy();
const tex = (url, srgb = true, rep = 1) => { let tries = 0; const t = loader.load(url, undefined, undefined, function again() { if (tries++ < 4) setTimeout(() => loader.load(url, n => { t.image = n.image; t.needsUpdate = true; }, undefined, again), 300 * tries); }); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = MAX_ANISO; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.repeat.set(rep, rep); return t; };
const T = { grass: tex('assets/leafy_grass_diff_2k.jpg'), rock: tex('assets/rock_face_03_diff_1k.jpg'),
  gravel: tex('assets/gravel_ground_01_diff_1k.jpg'), bark: tex('assets/bark_brown_02_diff_1k.jpg') };
const canvas2d = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
const ctex = c => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = MAX_ANISO; return t; };


/* ---------- the hillside ---------- */
const fineU = {}; let FINE_GL = '', FINE_MAP = '', FINE_NOR = '';
if (FINE) {
  const pic = (f, srgb, own) => { const t = tex('assets/fine/' + f, srgb); if (own) { t.flipY = false; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; } return { value: t }; };
  Object.assign(fineU, { tShape: pic('hill-shape.jpg', false, true), tCover: pic('hill-cover.jpg', false, true), tScree: pic('scree.jpg', true), tScreeN: pic('scree-n.jpg', false), tEarth: pic('earth.jpg', true), tEarthN: pic('earth-n.jpg', false), tRockN: pic('rock-n.jpg', false) });
  FINE_GL = `uniform sampler2D tShape, tCover, tScree, tScreeN, tEarth, tEarthN, tRockN; float fW; vec3 fN;
    float lumi(vec3 c){ return dot(c, vec3(.35, .45, .2)); } vec3 un(vec4 t){ return t.xyz * 2. - 1.; }\n`;
  // Every spot on the carved hill knows which way it faces to within half a metre (tShape) and what lies on it (tCover). Four scanned surfaces
  // are laid over that: turf, earth and grit, scree, and rock. Where two meet, the taller stones of one stand up through the other.
  FINE_MAP = `{ vec2 hu = (vW.xz - vec2(${FINE.x0.toFixed(1)}, ${FINE.z0.toFixed(1)})) / ${FINE.S.toFixed(1)}; vec2 he = min(hu, 1. - hu) * ${FINE.S.toFixed(1)}; fW = smoothstep(5., 50., min(he.x, he.y)); fN = vWN;
    if (fW > 0.) {
      vec3 sh = texture2D(tShape, hu).rgb, cv = texture2D(tCover, hu).rgb; vec2 hn = sh.rg * 2. - 1.; vec3 N = vec3(hn.x, sqrt(max(.02, 1. - dot(hn, hn))), hn.y); float hol = sh.b, sl = 1. - N.y, nearK = smoothstep(260., 25., dist);
      vec3 w3 = pow(abs(N), vec3(4.)); w3 /= w3.x + w3.y + w3.z;
      // rock: two sizes, from the three sides; tilted a little so its beds dip across the hill
      vec3 rp = vec3(vW.x, vW.y + vW.x * .16, vW.z) + (nM - .5) * 6.;
      vec3 r1 = texture2D(tRock, rp.zy / 5.).rgb * w3.x + texture2D(tRock, rp.xz / 5.).rgb * w3.y + texture2D(tRock, rp.xy / 5.).rgb * w3.z, r2 = texture2D(tRock, rp.zy / 27.).rgb * w3.x + texture2D(tRock, rp.xz / 27.).rgb * w3.y + texture2D(tRock, rp.xy / 27.).rgb * w3.z;
      float hr = lumi(r1); vec3 rk3 = pow(mix(vec3(hr), r1, .3) * 1.5, vec3(1.35)) * (.2 + 2.3 * lumi(r2)) * mix(vec3(.9, .95, 1.05), vec3(1.06, 1., .9), smoothstep(.42, .62, fbm(vec2(rp.y * .35, nM * 9.)))) * 1.15;
      rk3 = mix(rk3, vec3(.17, .165, .06) * (.6 + hr), smoothstep(.58, .74, fbm(vW.xz / 2.2 + vW.y * .3)) * .55 * smoothstep(.75, .35, sl));                         // lichen and moss on the easier faces
      // scree: laid twice at different sizes and turns, so no pattern shows
      mat2 tn = mat2(.8, .6, -.6, .8); vec2 s1 = vW.xz / 2.3, s2 = tn * vW.xz / 6.1; float sw = smoothstep(.38, .62, fbm(vW.xz * .22 + 3.)); vec3 sa = texture2D(tScree, s1).rgb, sb = texture2D(tScree, s2).rgb, sc = mix(sa, sb, sw); float hs = lumi(sc);
      sc = pow(mix(vec3(hs), sc, .5), vec3(1.25)) * mix(.72, 1.1, nS) * mix(vec3(.96, .98, 1.), vec3(1.12, .98, .82), nM); sc = mix(sc, vec3(.17, .16, .145) * (.6 + .8 * nS), smoothstep(60., 260., dist) * .7);
      // earth with grit in it, and turf worn through to it on steep and dry ground
      vec3 ea = texture2D(tEarth, vW.xz / 2.7).rgb; float he2 = lumi(ea); ea *= vec3(1.1, .98, .82);
      vec3 gr = grass * (.8 + .5 * nF) * mix(1.12, .7, smoothstep(.45, .8, hol));
      float worn = smoothstep(.46, .66, nF * .45 + nS * .35 + sl * .9 + cv.b * .25 + (he2 - .3) * .5); vec3 g2 = mix(gr, ea, worn * .85);
      float mS = smoothstep(.34, .6, cv.g + (hs - .33) * .9 + (nF - .5) * .55 + (nS - .5) * .3), mR = smoothstep(.36, .56, cv.r + (hr - .33) * .7 + (nS - .5) * .45);
      vec3 f = mix(g2, sc, mS); f = mix(f, rk3, mR);
      f *= mix(1.18, .5, smoothstep(.42, .95, hol));                                          // hollows and gullies are darker, edges a little paler
      float fs = snowAt(vW.xz, vW.y + (hol - .5) * 70.) * smoothstep(165., 215., vW.y) * smoothstep(.5, .3, sl - (hol - .5) * .35 + (hs - .33) * .3) * (1. - .9 * mR * smoothstep(.18, .34, sl)); f = mix(f, vec3(.8, .85, .95) * (.86 + .28 * nF), fs); glK *= mix(1., (1. - mS) * (1. - mR) * (1. - fs) * (1. - worn * .85), fW);
      // which way each stone and crack faces
      vec3 dS = mix(un(texture2D(tScreeN, s1)), un(texture2D(tScreeN, s2)) , sw), dE = un(texture2D(tEarthN, vW.xz / 2.7)), dZ = un(texture2D(tRockN, rp.zy / 5.)), dX = un(texture2D(tRockN, rp.xy / 5.)), dY = un(texture2D(tRockN, rp.xz / 5.)); vec2 qs = mix(dS.xy, dS.xy * tn, sw);
      vec3 bump = mix(vec3(dE.x, 0., dE.y) * (.35 + .6 * worn), vec3(qs.x, 0., qs.y) * 1.15, mS), dB = un(texture2D(tRockN, rp.zy / 21.)), dC = un(texture2D(tRockN, rp.xy / 21.)), rb = vec3(0., dB.y, dB.x) * w3.x * 1.2 + vec3(dC.x, dC.y, 0.) * w3.z * 1.2 + vec3(0., dZ.y, dZ.x) * w3.x + vec3(dX.x, dX.y, 0.) * w3.z + vec3(dY.x, 0., dY.y) * w3.y; bump = mix(bump * nearK, rb * 1.3 * mix(.55, 1., nearK), mR) * (1. - fs * .85);
      fN = normalize(mix(vWN, normalize(N + bump), fW)); c = mix(c, f, fW); rkM *= 1. - fW; } }\n`;
  FINE_NOR = 'if (fW > 0.) normal = normalize((viewMatrix * vec4(fN, 0.)).xyz);\n'; }
const groundMat = new THREE.MeshStandardMaterial({ roughness: 1 });
groundMat.onBeforeCompile = s => {
  Object.assign(s.uniforms, { tN, tGrass: { value: T.grass }, tRock: { value: T.rock }, tGravel: { value: T.gravel }, uSunV: sunV, uSunAmt: sunAmt }, snowU, fineU);
  s.vertexShader = 'varying vec3 vW, vWN;\n' + s.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>\n vW = (modelMatrix * vec4(transformed, 1.)).xyz; vWN = normalize(mat3(modelMatrix) * objectNormal);');
  s.fragmentShader = 'uniform sampler2D tGrass, tRock, tGravel; uniform vec3 uSunV; uniform float uSunAmt; varying vec3 vW, vWN; float rkM, glK; vec3 bW, glC; float snK; float rl(vec2 u){ return dot(texture2D(tRock, u / 8.).rgb, vec3(.33)) + .6 * dot(texture2D(tRock, u / 31.).rgb, vec3(.33)); }\n' + NOISE_GL + GROUND_GL + SNOW_GL + FINE_GL + '\n' + s.fragmentShader.replace('#include <map_fragment>', `
    float slope = 1. - vWN.y, nM = fbm(vW.xz / 60.), nS = fbm(vW.xz / 9.), nF = fbm(vW.xz / 1.7), dist = length(vW - cameraPosition), far = smoothstep(150., 500., dist), up = smoothstep(170., 290., vW.y + (nM - .5) * 60.);
    float st_ = stand(vW.xz), tx_ = .55 + 1.5 * dot(texture2D(tGrass, vW.xz / 5.3).rgb, vec3(.3, .55, .15)) + .5 * (nF - .5); vec3 grass = turf(vW.xz, tGrass, .5) * mix(1., mix(.72, 1., smoothstep(10., 32., dist)), st_);
    grass = mix(grass, meadow(vW.xz) * tx_ * 1., st_ * smoothstep(8., 30., dist)); grass = mix(grass, turfTint(vW.xz) * (.75 + .6 * nS), far * .4);
    vec3 dirt = texture2D(tGravel, vW.xz / 3.).rgb * vec3(.62, .54, .44);
    vec3 bw = pow(abs(vWN), vec3(4.)); bw /= bw.x + bw.y + bw.z;
    vec3 rock = (texture2D(tRock, vW.zy / 8.).rgb * bw.x + texture2D(tRock, vW.xz / 8.).rgb * bw.y + texture2D(tRock, vW.xy / 8.).rgb * bw.z);
    rock = mix(rock, (texture2D(tRock, vW.zy / 31.).rgb * bw.x + texture2D(tRock, vW.xz / 31.).rgb * bw.y + texture2D(tRock, vW.xy / 31.).rgb * bw.z), .45); rock = pow(mix(vec3(dot(rock, vec3(.4, .4, .2))), rock, .24) * 1.5, vec3(1.45)) * vec3(.95, .95, .98) * (.7 + .6 * fbm(vec2(vW.y * .9 + nS * 3., nM * 8.)));
    vec3 c = mix(grass, dirt, smoothstep(.6, .72, nS + up * .05) * .6);
    vec3 woods = mix(vec3(.03, .045, .025), vec3(.3, .17, .035), smoothstep(.56, .64, fbm(vW.xz / 70. + 4.))) * (.6 + .9 * nS);
    c = mix(c, woods, far * smoothstep(.4, .52, nM + .1) * (1. - smoothstep(170., 240., vW.y)) * smoothstep(8., 30., vW.y));
    c = mix(c, rock, smoothstep(.17, .27, slope + (nS - .5) * .26 + (nF - .5) * .08 + up * .04));
    c = mix(c, rock * vec3(1.05, 1.03, 1.), smoothstep(290., 460., vW.y + (nM - .5) * 200.) * .85);
    float sn = snowAt(vW.xz, vW.y) * ${WINTER ? 'smoothstep(.5, .33, slope + (nF - .5) * .12)' : 'smoothstep(.42, .26, slope)'}; c = mix(c, vec3(.8, .85, .95) * (.86 + .28 * nF), sn);
    snK = sn; float rk = smoothstep(.17, .27, slope + (nS - .5) * .26 + (nF - .5) * .08 + up * .04); rkM = rk * (1. - sn) * smoothstep(90., 12., dist); bW = bw;
    glC = meadow(vW.xz) * tx_; glK = st_ * smoothstep(8., 30., dist) * (1. - far) * (1. - sn) * (1. - rk) * (1. - .6 * smoothstep(.6, .72, nS + up * .05));
    ${FINE_MAP}    diffuseColor.rgb *= c;`).replace('#include <emissivemap_fragment>', WINTER ? '#include <emissivemap_fragment>' : `{ float bk = max(dot(normalize(-vViewPosition), uSunV), 0.); totalEmissiveRadiance += glC * glK * .8 * vec3(2.6, 1.6, .7) * uSunAmt * (pow(bk, 5.) * 1.1 + .2 * bk); }      // a stand of grass lights up with the sun behind it`).replace('#include <normal_fragment_maps>', `${FINE_NOR}if (rkM > .01) { // cracks and ledges in the rock, drawn with light
      float e = .03, a0 = rl(vW.zy), b0 = rl(vW.xy); vec3 gr = bW.x * vec3(0., rl(vW.zy + vec2(0., e)) - a0, rl(vW.zy + vec2(e, 0.)) - a0) + bW.z * vec3(rl(vW.xy + vec2(e, 0.)) - b0, rl(vW.xy + vec2(0., e)) - b0, 0.);
      vec3 wn = inverseTransformDirection(normal, viewMatrix); normal = normalize((viewMatrix * vec4(normalize(wn - gr * 5. * rkM), 0.)).xyz); }
      ${WINTER ? `{ float dn = length(vW - cameraPosition), k = snK * smoothstep(70., 25., dn); if (k > .01) { vec2 g = carve(vW.xz) * k * .3; normal = normalize(normal + (viewMatrix * vec4(g.x, 0., g.y, 0.)).xyz); } }` : ''}`).replace('#include <opaque_fragment>', snowLit('snK')); };
const axis = (lo, hi, step, min, max) => { const a = []; for (let v = lo; v <= hi + 1e-6; v += step) a.push(v); let st = step, v = lo; while (v > min) { st *= 1.045; v -= st; a.unshift(v); } st = step; v = a[a.length - 1]; while (v < max) { st *= 1.045; v += st; a.push(v); } return a; };
{ const xs = axis(FX[0], FX[1], STEP, -7500, 7500), zs = FINE ? axis(FZ[0], FZ[1], STEP, -541, 7500).filter(z => z >= FZ[0]) : axis(FZ[0], FZ[1], STEP, -1900, 7500); if (FINE) { const up = []; for (let z = FZ[0] - 2.5; z > -1180; z -= 2.5) up.unshift(z); for (let z = up[0], d = 3; z > -1900;) { d *= 1.1; z -= d; up.unshift(z); } zs.unshift(...up); } const NX = xs.length, NZ = zs.length, pos = new Float32Array(NX * NZ * 3), nor = new Float32Array(NX * NZ * 3); let k = 0;
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++, k += 3) { pos[k] = xs[i]; pos[k + 1] = H(xs[i], zs[j]); pos[k + 2] = zs[j]; }
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const a = j * NX + i, l = i ? a - 1 : a, rr = i < NX - 1 ? a + 1 : a, u = j ? a - NX : a, d = j < NZ - 1 ? a + NX : a; let gx = (pos[rr * 3 + 1] - pos[l * 3 + 1]) / (pos[rr * 3] - pos[l * 3]), gz = (pos[d * 3 + 1] - pos[u * 3 + 1]) / (pos[d * 3 + 2] - pos[u * 3 + 2]);
    const rd = roadD(pos[a * 3], pos[a * 3 + 2]), f = rd < 5.6 ? 1 - sstep(5.6, 3.7, rd) : 1; gx *= f; gz *= f; const m = Math.hypot(gx, 1, gz); nor[a * 3] = -gx / m; nor[a * 3 + 1] = 1 / m; nor[a * 3 + 2] = -gz / m; }                  // eased to flat beside the track, so the two meet without a line
  const pA = new THREE.BufferAttribute(pos, 3), nA = new THREE.BufferAttribute(nor, 3), TL = 120;
  for (let tj = 0; tj < NZ - 1; tj += TL) for (let ti = 0; ti < NX - 1; ti += TL) { const ie = Math.min(NX - 1, ti + TL), je = Math.min(NZ - 1, tj + TL), idx = new Uint32Array((ie - ti) * (je - tj) * 6), bx = new THREE.Box3(), v = new V3(); let k = 0;
    for (let j = tj; j < je; j++) for (let i = ti; i < ie; i++) { const a = j * NX + i, b = a + 1, c = a + NX, d = c + 1, ya = pos[a * 3 + 1], yb = pos[b * 3 + 1], yc = pos[c * 3 + 1], yd = pos[d * 3 + 1]; bx.expandByPoint(v.set(pos[a * 3], ya, pos[a * 3 + 2])); bx.expandByPoint(v.set(pos[d * 3], yd, pos[d * 3 + 2]));
      if (Math.abs(yb - yc) <= Math.abs(ya - yd)) { idx[k++] = a; idx[k++] = c; idx[k++] = b; idx[k++] = b; idx[k++] = c; idx[k++] = d; } else { idx[k++] = a; idx[k++] = c; idx[k++] = d; idx[k++] = a; idx[k++] = d; idx[k++] = b; } }                // each square is split along its more level diagonal, so cuttings run clean
    const g = new THREE.BufferGeometry(); g.setAttribute('position', pA); g.setAttribute('normal', nA); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.boundingSphere = bx.getBoundingSphere(new THREE.Sphere()); g.boundingBox = bx;
    const land = new THREE.Mesh(g, groundMat); land.receiveShadow = land.castShadow = true; scene.add(land); } }

/* ---------- the big mountains: one carved by running water (tools/make-mountain.mjs), turned and stretched to make the ranges ---------- */
{ const buf = await (await fetch(new URL('assets/alp.bin?v=1', import.meta.url))).arrayBuffer(), N = 512, hs = new Uint16Array(buf, 0, N * N), cv = new Uint8Array(buf, N * N * 2);
  const mat = new THREE.MeshStandardMaterial({ roughness: 1, side: THREE.DoubleSide });
  mat.onBeforeCompile = s => { s.uniforms.tN = tN; s.uniforms.tRock = { value: T.rock };
    s.vertexShader = 'attribute float aSun, aCurve; varying float vSunl, vCv; varying vec3 vW, vWN;\n' + s.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>\n vSunl = aSun; vCv = aCurve; vW = (modelMatrix * vec4(transformed, 1.)).xyz; vWN = objectNormal;');
    s.fragmentShader = 'uniform sampler2D tRock; varying float vSunl, vCv; varying vec3 vW, vWN;\n' + NOISE_GL + '\n' + s.fragmentShader
      .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace('directLight.color *= smoothstep(ln - 5., ln + 5., wp.y);', 'directLight.color *= vSunl;'))
      .replace('#include <normal_fragment_maps>', `{ // small ribs and cracks the mesh is too coarse to carry
        vec2 q = vW.xz / 46. + vW.y / 90.; float e = .12, n0 = fbm(q), nx = fbm(q + vec2(e, 0.)), nz = fbm(q + vec2(0., e));
        vec3 wn = normalize(vWN + vec3(n0 - nx, 0., n0 - nz) / e * .34); normal = normalize((viewMatrix * vec4(wn, 0.)).xyz); }`)
      .replace('#include <map_fragment>', `
        vec3 wN = normalize(vWN); float sl = 1. - wN.y, nB = fbm(vW.xz / 420.), nM = fbm(vW.xz / 90.), nS = fbm(vW.xz / 24. + vW.y / 30.), y = vW.y + (nB - .5) * 420. + (nM - .5) * 120.;
        float strat = fbm(vec2(vW.y / 26. + nB * 6., nB * 3.));
        vec3 rock = mix(vec3(.13, .125, .13), vec3(.25, .22, .195), strat) * (.62 + .75 * nS) * (.9 + .25 * texture2D(tRock, vW.xy / 60. + vW.z / 80.).r);
        vec3 scree = vec3(.27, .255, .24) * (.8 + .4 * nS), turf = mix(vec3(.13, .135, .045), vec3(.3, .2, .08), nM) * (.7 + .6 * nS), woods = mix(vec3(.028, .042, .025), vec3(.26, .15, .035), smoothstep(.56, .66, nM)) * (.55 + 1. * nS);
        vec3 c = mix(rock, scree, smoothstep(.3, .16, sl) * .8);
        c = mix(c, turf, smoothstep(820., 520., y) * smoothstep(.44, .24, sl));
        c = mix(c, woods, smoothstep(470., 320., y) * smoothstep(.52, .36, sl) * smoothstep(.3, .42, nM));
        // snow lies where it is high and not too steep, runs down in the gullies, and is blown off the ridges
        float lie = smoothstep(${WINTER ? '-200., 420.' : '700., 1200.'}, y + vCv * 520.) * smoothstep(.7, .44, sl - vCv * .42 + (nS - .5) * .34 + (nM - .5) * .2);
        c = mix(c, vec3(.93, .95, 1.), clamp(lie, 0., 1.));
        diffuseColor.rgb *= c * (1. - .3 * clamp(vCv, 0., 1.) * (1. - lie));`); };
  const range = (cx, cz, size, high, turn, sx, stride, sink = 0) => {
    const M = Math.floor((N - 1) / stride) + 1, pos = new Float32Array(M * M * 3), hh = new Float32Array(M * M), cur = new Float32Array(M * M), sunl = new Float32Array(M * M), c = Math.cos(turn), sn = Math.sin(turn), cell = size / (M - 1);
    for (let j = 0, k = 0; j < M; j++) for (let i = 0; i < M; i++, k++) { const q = j * stride * N + i * stride, u = (i / (M - 1) - 0.5) * size * sx, v = (j / (M - 1) - 0.5) * size; hh[k] = hs[q] / 65535 * high - sink; cur[k] = (cv[q] - 128) / 60;
      pos[k * 3] = cx + u * c - v * sn; pos[k * 3 + 1] = hh[k]; pos[k * 3 + 2] = cz + u * sn + v * c; }
    // the mountain's own shadow: from each spot, walk towards the sun and see whether a ridge is in the way
    const lx = SUN.x * c + SUN.z * sn, lz = -SUN.x * sn + SUN.z * c, l = Math.hypot(lx, lz), rise = SUN.y / Math.hypot(SUN.x, SUN.z), ux = lx / l / sx, uz = lz / l;
    for (let j = 0, k = 0; j < M; j++) for (let i = 0; i < M; i++, k++) { let worst = 9; for (let t = 3; t < 150 / stride; t *= 1.09) { const a = i + ux * t, b = j + uz * t; if (a < 0 || b < 0 || a >= M - 1 || b >= M - 1) break; const p = a | 0, q = b | 0, f = a - p, g = b - q, o = q * M + p;
        const hq = (hh[o] * (1 - f) + hh[o + 1] * f) * (1 - g) + (hh[o + M] * (1 - f) + hh[o + M + 1] * f) * g; worst = Math.min(worst, (hh[k] + t * cell * rise - hq) / (t * cell) * 8 + 0.7); if (worst < 0) break; }
      sunl[k] = Math.max(0, Math.min(1, worst)); }
    const idx = new Uint32Array((M - 1) * (M - 1) * 6); let k = 0; for (let j = 0; j < M - 1; j++) for (let i = 0; i < M - 1; i++) { const a = j * M + i, b = a + 1, d = a + M, e = d + 1; idx[k++] = a; idx[k++] = d; idx[k++] = b; idx[k++] = b; idx[k++] = d; idx[k++] = e; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aSun', new THREE.BufferAttribute(sunl, 1)); g.setAttribute('aCurve', new THREE.BufferAttribute(cur, 1)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeVertexNormals();
    scene.add(new THREE.Mesh(g, mat)); };
  //      where          size  height turn  stretch detail
  range(-3650, 330,      5200, 1950, 0.5,  1,    1, 12);          // the big one, straight ahead on every westward leg
  range(-2300, 5000,     6200, 1750, 2.4,  1.2,  2, 14);          // the south side of the valley
  range(2500, 5600,      6400, 1500, 4.1,  1.3,  2, 14);
  range(5600, 1500,      6000, 1500, 1.2,  1,    3, 14);          // the way out, to the east
  range(700, -5000,      5600, 2100, 5.3,  1.2,  2, 60);          // behind the hairpins
  range(-7600, -2600,    6500, 2100, 3.3,  1,    3, 14);
}

/* ---------- the track: gravel, two ruts worn by tractors, a strip of grass down the middle ---------- */
const strip = i => sstep(0.36, 0.56, vnoise(R.S[i] * 0.06, 2.5) * 0.65 + vnoise(R.S[i] * 0.31, 8.5) * 0.35) * (1 - 0.6 * sstep(0.03, 0.07, Math.abs(R.K[i])));      // how much grass has survived between the wheels
{
  const SX = [-3.7, -3.2, -2.7, -2.2, -1.8, -1.5, -1.25, -1.05, -0.85, -0.65, -0.45, -0.22, 0, 0.22, 0.45, 0.65, 0.85, 1.05, 1.25, 1.5, 1.8, 2.2, 2.7, 3.2, 3.7], pos = [], uv = [], mid = [], idx = [], n = SX.length;
  for (let i = 0; i <= R.n; i++) { const w = i % R.n, x = R.X[w], z = R.Z[w], y = R.Y[w] + 0.03, rx = -R.TZ[w], rz = R.TX[w], dist = i === R.n ? R.LEN : R.S[w], g = strip(w);
    for (const s of SX) { const a = Math.abs(s), rut = Math.exp(-(((a - 0.85) / 0.26) ** 2)) * (0.05 + 0.07 * vnoise(dist * 0.11, s > 0 ? 3 : 9)), hump = 0.05 * Math.exp(-((s / 0.3) ** 2)), side = a > 2 ? (a > 3.5 ? -0.36 : 0.07 * Math.sin((a - 2) * 2.1)) : 0;
      pos.push(x + rx * s, y - rut + hump + side + (vnoise(s * 1.4 + 3, dist * 0.45) - 0.5) * 0.07 + (vnoise(s * 3.1, dist * 1.4) - 0.5) * 0.025, z + rz * s); uv.push(s, dist); mid.push(g); }
    if (i) { const b = (i - 1) * n; for (let k = 0; k < n - 1; k++) idx.push(b + k, b + k + 1, b + k + n, b + k + 1, b + k + n + 1, b + k + n); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aMid', new THREE.Float32BufferAttribute(mid, 1)); g.setIndex(idx); g.computeVertexNormals();
  if (WINTER) { const ax = []; for (let i = 0; i <= R.n; i++) { const w = i % R.n; for (let k = 0; k < n; k++) ax.push(-R.TZ[w], 0, R.TX[w]); } g.setAttribute('aAx', new THREE.Float32BufferAttribute(ax, 3)); }      // which way is right, for the boot prints
  { const N = g.attributes.normal; for (let i = 0; i < N.count; i++) if (Math.abs(uv[i * 2]) > 2.6) N.setXYZ(i, 0, 1, 0); }                  // the turf at the sides is lit like the hill it runs into
  const m = new THREE.MeshStandardMaterial({ roughness: 1 });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { tN, tG: { value: T.gravel }, tGrass: { value: T.grass }, uSunW: { value: SUN }, uAmt: sunAmt }, snowU);
    s.vertexShader = (WINTER ? 'attribute vec3 aAx; varying vec3 vAx;\n' : '') + 'attribute float aMid; varying vec2 vR; varying float vMid; varying vec3 vW;\n' + s.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>\n' + (WINTER ? ' vAx = aAx;' : '') + ' vR = uv; vMid = aMid; vW = (modelMatrix * vec4(transformed, 1.)).xyz;');
    s.fragmentShader = 'uniform sampler2D tG, tGrass; uniform vec3 uSunW; uniform float uAmt; varying vec2 vR; varying float vMid; varying vec3 vW; vec2 gN; float gWet, gPud, snK = 1.;\n' + NOISE_GL + GROUND_GL + SNOW_GL + '\nfloat lum(vec3 c){ return dot(c, vec3(.35, .45, .2)); }\n' + (WINTER ? `varying vec3 vAx; vec2 gBoot = vec2(0.);
      float boots(vec2 p){ float sd0 = sign(p.x), ph = sd0 * 1.9, st = .68, id = floor((p.y + ph) / st), sd = mod(id, 2.) * 2. - 1., on = smoothstep(.47, .53, fbm(vec2(p.y * .045 + sd0 * 7., 3.)));
        vec2 o = vec2(p.x - sd0 * 1.95 - .32 * sin(p.y * .09 + ph) - sd * .12 - (h21(vec2(id, 3. + sd0)) - .5) * .09, mod(p.y + ph, st) - st * .5 - (h21(vec2(id, 7. + sd0)) - .5) * .1); o.y *= sd0; o.x -= o.y * sd * .16;
        float ball = smoothstep(1.12, .8, length((o - vec2(0., .05)) / vec2(.054 - .012 * smoothstep(.02, -.06, o.y), .108))), heel = smoothstep(1.15, .8, length((o + vec2(0., .108)) / vec2(.041, .058))); return max(ball, heel) * on * (.75 + .25 * h21(vec2(id, 5.))); }
      ` : '') + s.fragmentShader.replace('#include <map_fragment>', `
      vec2 p = vR, q = vW.xz; float a = abs(p.x), n1 = fbm(p * vec2(1.6, .6)), n2 = fbm(p * vec2(6., 4.) + 7.), dist = length(vW - cameraPosition);
      // the gravel is a photograph, laid twice at different sizes and turns so the eye finds no pattern; its light and dark also give the bumps
      vec2 u1 = q / 1.5, u2 = mat2(.8, .6, -.6, .8) * q / 3.7; float sw = smoothstep(.35, .65, fbm(q * .35));
      vec3 g1 = texture2D(tG, u1).rgb, g2 = texture2D(tG, u2).rgb, gv = mix(g1, g2, sw); float l0 = lum(gv);
      vec2 e = vec2(1. / 700., 0.); float lx = mix(lum(texture2D(tG, u1 + e.xy).rgb), lum(texture2D(tG, u2 + e.xy).rgb), sw), lz = mix(lum(texture2D(tG, u1 + e.yx).rgb), lum(texture2D(tG, u2 + e.yx).rgb), sw);
      gN = vec2(l0 - lx, l0 - lz) * 4.5 * smoothstep(45., 5., dist);
      vec3 c = mix(vec3(l0), gv, .55); c = pow(c * 1.55, vec3(1.35)) * vec3(.9, .86, .8);
      float rut = exp(-pow((a - .85 + (n2 - .5) * .12) / .27, 2.));
      c *= mix(vec3(1.), vec3(.74, .68, .6), smoothstep(.42, .66, fbm(p * vec2(.9, .16) + 3.)));                              // browner where the earth comes through
      c *= 1. + .16 * rut;                                                                                                  // packed and pale where the wheels run
      // the hollows in the ruts hold the night's rain
      float low = fbm(vec2(p.y * .16, sign(p.x) * 5. + 2.)) + (n1 - .5) * .22; gWet = smoothstep(.54, .66, low) * smoothstep(.15, .75, rut); gPud = smoothstep(.665, .69, low - (l0 - .3) * .12) * smoothstep(.5, .72, rut);
      c *= 1. - .48 * gWet;
      // turf: bare earth first, then grass, with a ragged edge that follows the stones
      float mid = vMid * smoothstep(.5, .16, a + (n2 - .5) * .45), edge = smoothstep(1.2, 2., a + (n1 - .5) * 1.1 + (n2 - .5) * .5), t = max(mid, edge) + (l0 - .32) * -.5;
      c = mix(c, vec3(.085, .06, .038) * (.5 + 2. * l0), smoothstep(.18, .42, t) * .85);
      float gt = smoothstep(.42, .6, t); c = mix(c, turf(q, tGrass, 0.), gt); gN *= 1. - .6 * gt; gWet *= 1. - gt; gPud *= 1. - smoothstep(.2, .4, t);
      float sn = snowAt(q, vW.y) * smoothstep(.14, .36, t + (n1 - .5) * .3); c = mix(c, vec3(.8, .85, .95) * (.85 + .3 * n2), sn); gPud *= 1. - sn;
      ${WINTER ? `{ // trodden and driven snow: two darker ruts pressed to ice, grit showing through, and a line of boot prints each side
        float press = max(rut, .6 * smoothstep(2.1, 1.1, a)) * (.6 + .8 * n1), grit = smoothstep(.56, .74, n1 * .6 + l0 * .9) * press;
        vec3 sw2 = vec3(.8, .85, .95) * (.8 + .3 * n2) * (1. - .3 * press); c = mix(sw2, c * .55, clamp(grit * .75, 0., .8));
        // boot prints: a ball and a heel pressed into the snow, left and right, toes a little out; lines of them wander along the edges and peter out
        float near = smoothstep(15., 7., dist), pr = 0.; if (near > 0. && a > .9) { float o = .012; pr = boots(p) * near; gBoot = vec2(boots(p + vec2(o, 0.)) * near - pr, boots(p + vec2(0., o)) * near - pr) / o; }
        c *= 1. - .2 * pr; c = mix(c, c * vec3(.62, .6, .6), smoothstep(.5, .72, fbm(p * vec2(1.1, .55) + 60.)) * smoothstep(2.6, 1.2, a) * .7); gN *= .5; gWet = press * .55; gPud = 0.; snK = clamp(1. - press * .75 - grit, .08, 1.); gN += carve(q) * .22 * snK * smoothstep(40., 12., dist); }` : 'c = mix(c, vec3(.018, .016, .014), gPud * .85);'}
      diffuseColor.rgb *= c;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(.96, .55, gWet), .04, gPud);')
      .replace('#include <normal_fragment_maps>', `vec3 wN = inverseTransformDirection(normal, viewMatrix); ${WINTER ? 'wN += (vAx * gBoot.x + vec3(vAx.z, 0., -vAx.x) * gBoot.y) * .035;' : ''} wN = normalize(mix(wN + vec3(gN.x, 0., gN.y), vec3(0., 1., 0.), gPud)); normal = normalize((viewMatrix * vec4(wN, 0.)).xyz);`)
      .replace('#include <emissivemap_fragment>', `{ vec3 vd = normalize(vW - cameraPosition), rd = reflect(vd, vec3(0., 1., 0.)); float fr = .04 + .96 * pow(1. - max(-vd.y, 0.), 5.);
        totalEmissiveRadiance += gPud * fr * skyCol(rd, uSunW) * .85; }`).replace('#include <opaque_fragment>', snowLit('mix(.35, 1., snK)')); };
  const road = new THREE.Mesh(g, m); road.receiveShadow = true; scene.add(road);
}

const LAMPS = [];                                         // every lamp on the winter evening: [x, y, z, strength]
const WALLON = {}, RAILS = [];                            // (for the winter evening) which metres of each side have a wall, and every top rail of the fences
const WALLED = [];                                        // spots with a wall on them, where no grass grows
/* ---------- stone walls: wherever the ground falls away, a wall holds the road up, with a low parapet along the top ---------- */
{ // the stones are drawn: rough courses of blocks, each a little different, with dark gaps between
  const [wc, wg] = canvas2d(512, 512), [, hb] = canvas2d(4, 4); void hb; wg.fillStyle = '#4b4740'; wg.fillRect(0, 0, 512, 512);
  for (let y = 0, row = 0; y < 512; row++) { const rh = row === 11 ? 512 - y : 34 + rnd() * 16; let x = -rnd() * 60; const x0 = x; while (x < 512 + x0) { const w = Math.min(34 + rnd() * 70, 512 + x0 - x + 4), l = 84 + rnd() * 58, warm = rnd() * 16;
      for (const o of [0, 512]) { wg.fillStyle = `rgb(${l + warm | 0},${l + warm * 0.5 | 0},${l - 6 | 0})`; wg.beginPath(); wg.roundRect(x + o + 1.5, y + 1.5, w - 3, rh - 3, 9); wg.fill(); wg.fillStyle = 'rgba(255,255,255,.06)'; wg.fillRect(x + o + 5, y + 3, w - 10, 3); wg.fillStyle = 'rgba(0,0,0,.2)'; wg.fillRect(x + o + 4, y + rh - 8, w - 8, 5); }
      x += w; } y += rh; if (row === 11) break; }
  for (let i = 0; i < 9000; i++) { wg.fillStyle = rnd() < 0.5 ? `rgba(0,0,0,${rnd() * 0.2})` : `rgba(255,250,235,${rnd() * 0.16})`; wg.fillRect(rnd() * 512, rnd() * 512, 1 + rnd() * 4, 1 + rnd() * 3); }
  for (let i = 0; i < 90; i++) { wg.fillStyle = `rgba(${90 + rnd() * 40},${100 + rnd() * 30},50,${rnd() * 0.22})`; wg.beginPath(); wg.ellipse(rnd() * 512, rnd() * 512, 5 + rnd() * 20, 4 + rnd() * 10, 0, 0, 6.3); wg.fill(); }
  const wt = ctex(wc); wt.wrapS = wt.wrapT = THREE.RepeatWrapping; const stone = new THREE.MeshStandardMaterial({ map: wt, bumpMap: wt, bumpScale: 4, color: 0xd8d0c4, roughness: 1, side: THREE.DoubleSide });
  const P = [], U = [], I = [], quad = (a, b, c, d, u0, u1, v0, v1) => { const k = P.length / 3; for (const p of [a, b, c, d]) P.push(p.x, p.y, p.z); U.push(u0, v0, u1, v0, u1, v1, u0, v1); I.push(k, k + 1, k + 2, k, k + 2, k + 3); };
  const s0 = i => i > R.LEN / 2 ? i - R.LEN : i, WALL_END = R.view + 260, IN = 3.05, OUT = 3.6;
  for (const sd of [-1, 1]) { const need = []; for (let i = 0; i <= R.LEN; i++) { const f = frameAt(i), y = H(f.p.x + f.r.x * sd * 7.5, f.p.z + f.r.z * sd * 7.5); need.push(i < WALL_END && f.p.y - y > 1.5 ? 1 : 0); }
    const on = need.map((_, i) => { let c = 0; for (let k = -5; k <= 5; k++) c += need[i + k] || 0; return c >= 5; });
    WALLON[sd] = on; for (let i = 0; i < R.LEN - 1; i++) { if (!on[i]) continue; const a = frameAt(i), b = frameAt(i + 1); WALLED.push([a.p.x + a.r.x * sd * 3.35, a.p.z + a.r.z * sd * 3.35]); if (WINTER && s0(i) > VIL.from - 20 && s0(i) < VIL.to + 10) continue; const pt = (f, d, y) => new V3(f.p.x + f.r.x * sd * d, f.p.y + y, f.p.z + f.r.z * sd * d);
      const gap = !WINTER && (i % 7) === 0 && on[i - 1] && on[i + 1], top = gap ? 0.06 : 0.36 + 0.08 * hash(i, sd);                                   // a gap every few metres lets the rain and snow off the road
      quad(pt(a, IN, -0.5), pt(b, IN, -0.5), pt(b, IN, top), pt(a, IN, top), i / 3, (i + 1) / 3, 0, (top + 0.5) / 3);
      quad(pt(a, OUT + 0.5, -6), pt(b, OUT + 0.5, -6), pt(b, OUT, top), pt(a, OUT, top), i / 3, (i + 1) / 3, 0, (top + 6) / 3);
      quad(pt(a, IN, top), pt(b, IN, top), pt(b, OUT, top), pt(a, OUT, top), i / 3, (i + 1) / 3, 0.02, 0.18);
      const prev = on[i - 1] ? (!WINTER && (i - 1) % 7 === 0 ? 0.06 : 0.36 + 0.08 * hash(i - 1, sd)) : -1; if (prev !== top) quad(pt(a, IN, -0.3), pt(a, OUT, -0.3), pt(a, OUT, Math.max(top, prev)), pt(a, IN, Math.max(top, prev)), 0, 0.2, 0, 0.3);
      if (!on[i + 1]) quad(pt(b, IN, -0.3), pt(b, OUT, -0.3), pt(b, OUT, top), pt(b, IN, top), 0, 0.2, 0, 0.3); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals();
  const m = new THREE.Mesh(g, stone); m.castShadow = m.receiveShadow = true; scene.add(m);

  // a numbered sign on the outside of each bend, counting down to the top, with the height above the sea
  const wood = new THREE.MeshStandardMaterial({ map: T.bark, color: 0x8a6a4c, roughness: 0.9 });
  R.hair.forEach((hs, b) => { const f = frameAt(hs), out = f.k > 0 ? -1 : 1, g = new THREE.Group(), [c, x] = canvas2d(512, 320);
    x.fillStyle = '#7a1f1a'; x.fillRect(0, 0, 512, 320); x.strokeStyle = '#f3ead6'; x.lineWidth = 9; x.strokeRect(16, 16, 480, 288); x.fillStyle = '#f6eedd'; x.textAlign = 'center';
    x.font = '700 170px Helvetica, Arial, sans-serif'; x.fillText(String(BENDS - b), 256, 190); x.font = '600 50px Helvetica, Arial, sans-serif'; x.fillText(`${Math.round(ALT + f.p.y)} m`, 256, 270);
    const board = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.94, 0.05), [wood, wood, wood, wood, new THREE.MeshStandardMaterial({ map: ctex(c), roughness: 0.6 }), wood]); board.position.y = 1.75; g.add(board);
    for (const sx of [-0.55, 0.55]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.6, 0.1), wood); p.position.set(sx, 0.9, -0.08); g.add(p); }
    const e = frameAt(hs - 24); g.position.copy(f.p).addScaledVector(f.r, out * 4.6); g.rotation.y = Math.atan2(e.p.x - g.position.x, e.p.z - g.position.z); g.traverse(o => { o.castShadow = o.receiveShadow = true; }); scene.add(g); });

  // chalets on the valley floor: white below, dark timber above, wide roofs
  const white = new THREE.MeshStandardMaterial({ color: 0xd9d2c4, roughness: 0.95 }), timber = new THREE.MeshStandardMaterial({ map: T.bark, color: 0x7a5236, roughness: 0.9 }), slate = new THREE.MeshStandardMaterial({ map: T.rock, color: 0x6d6a68, roughness: 0.9 }), pane = new THREE.MeshStandardMaterial({ color: 0x22262c, roughness: 0.25 }), glow = new THREE.MeshStandardMaterial({ color: 0x2a2018, emissive: new THREE.Color(1, 0.58, 0.24), emissiveIntensity: 1.5 });      // glow: somebody is up
  const box = (g, w, h, d, x, y, z, m) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.castShadow = b.receiveShadow = true; g.add(b); return b; };
  if (!WINTER) for (const [cx, cz, a, k] of [[330, 268, 0.3, 1], [352, 300, 1.5, 0.8], [250, 250, -0.2, 1.1], [215, 290, 1.2, 0.9], [150, 262, 0.1, 1], [60, 250, 0.5, 0.9], [100, 310, 1.4, 1.1], [-40, 280, 0.2, 1], [-120, 330, 0.9, 0.8], [-210, 300, 0.4, 1], [440, 320, 0.2, 1], [20, 350, 1.2, 0.9], [516, 300, 1.3, 1], [668, 290, 0.2, 1], [716, 312, 1.4, 0.9], [640, 326, 0.8, 0.9], [500, 226, 0.1, 0.9]]) {
    const g = new THREE.Group(); g.position.set(cx, Math.min(H(cx - 5, cz - 5), H(cx + 5, cz + 5), H(cx + 5, cz - 5), H(cx - 5, cz + 5)), cz); g.rotation.y = a; g.scale.setScalar(k); scene.add(g);
    box(g, 9, 4, 8, 0, 1.4, 0, white); box(g, 9.2, 2.6, 8.2, 0, 4.6, 0, timber); box(g, 9.8, 0.15, 1.2, 0, 3.5, 4.5, timber); box(g, 9.8, 0.8, 0.08, 0, 4.0, 5.05, timber);
    const gs = new THREE.Shape([new THREE.Vector2(-4.6, 5.9), new THREE.Vector2(4.6, 5.9), new THREE.Vector2(0, 8.3)]), gable = new THREE.Mesh(new THREE.ExtrudeGeometry(gs, { depth: 8.2, bevelEnabled: false }).translate(0, 0, -4.1), timber); gable.castShadow = true; g.add(gable);
    for (const q of [-1, 1]) { const r = box(g, 6.5, 0.28, 11, q * 2.75, 7.15, 0.5, slate); r.rotation.z = -q * 0.48; }
    box(g, 0.9, 2, 0.9, 2, 8.3, -2, white);
    for (const z of [4.02, 4.14]) for (const x of [-2.8, 0, 2.8]) box(g, 1.1, 1.2, 0.06, x, z < 4.1 ? 1.9 : 4.7, z, hash(cx + x, z * 9) > 0.62 ? glow : pane); }

  // wooden rails on the way down, where the ground falls away
  { const post = [], rail = [], m4 = new THREE.Matrix4(), q = new THREE.Quaternion();
    for (const sd of [-1, 1]) for (let i = WALL_END; i < R.home + 60; i += 2.6) { const f = frameAt(i), g = frameAt(i + 2.6), need = [f, g].every(f => f.p.y - H(f.p.x + f.r.x * sd * 8, f.p.z + f.r.z * sd * 8) > 1.3); if (!need) continue;
        const a = f.p.clone().addScaledVector(f.r, sd * 3.25), b = g.p.clone().addScaledVector(g.r, sd * 3.25), d = b.clone().sub(a), L = d.length(); q.setFromUnitVectors(new V3(0, 0, 1), d.clone().normalize());
        RAILS.push([a.x, a.y, a.z, b.x, b.y, b.z]); post.push(new THREE.Matrix4().compose(a.clone().add(new V3(0, 0.42, 0)), new THREE.Quaternion().setFromEuler(new THREE.Euler((rnd() - 0.5) * 0.1, rnd() * 3, (rnd() - 0.5) * 0.1)), new V3(0.13, 1.25, 0.13)));
        for (const h of [0.42, 0.82]) rail.push(new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5).add(new V3(0, h + (rnd() - 0.5) * 0.06, 0)), q, new V3(0.05, 0.11, L + 0.25))); }
    const wm = new THREE.MeshStandardMaterial({ map: T.bark, color: 0xe8dac4, roughness: 1 }); for (const [list, geo] of [[post, new THREE.CylinderGeometry(0.5, 0.55, 1, 7)], [rail, new THREE.BoxGeometry(1, 1, 1)]]) { const im = new THREE.InstancedMesh(geo, wm, list.length); list.forEach((m, i) => im.setMatrixAt(i, m)); im.castShadow = im.receiveShadow = true; im.frustumCulled = false; scene.add(im); } }

  // the top of the pass: a stone hut with a timber roof, a tall cross, a sign, a bench and a cairn
  { const f = frameAt(R.view), yaw = Math.atan2(f.r.x, f.r.z), g = new THREE.Group(), c = f.p.clone().addScaledVector(f.r, -15).addScaledVector(f.t, 8); g.position.set(c.x, H(c.x, c.z) - 0.1, c.z); g.rotation.y = yaw; scene.add(g);
    const st = new THREE.MeshStandardMaterial({ map: stone.map, bumpMap: stone.map, bumpScale: 3, color: 0xd2cabf, roughness: 1 }), lit = new THREE.MeshStandardMaterial({ color: 0x2a2018, emissive: new THREE.Color(1, 0.6, 0.26), emissiveIntensity: 1.6 }), red = new THREE.MeshStandardMaterial({ color: 0x7a2a1e, roughness: 0.8 });
    if (!WINTER) {                                           // (the winter evening has a bigger one, lit up, in alpine-village.js)
    box(g, 11, 3.2, 7, 0, 1.4, 0, st);
    const gs = new THREE.Shape([new THREE.Vector2(-3.5, 3), new THREE.Vector2(3.5, 3), new THREE.Vector2(0, 5.4)]), gable = new THREE.Mesh(new THREE.ExtrudeGeometry(gs, { depth: 11, bevelEnabled: false }).translate(0, 0, -5.5).rotateY(Math.PI / 2), timber); gable.castShadow = gable.receiveShadow = true; g.add(gable);
    for (const q of [-1, 1]) { const r = box(g, 12.4, 0.22, 5.1, 0, 4.3, q * 2.1, slate); r.rotation.x = q * 0.6; }
    box(g, 0.9, 2.2, 0.9, -3.2, 5.2, -1, st); box(g, 1.1, 2.1, 0.12, 0.6, 1.0, 3.52, timber);
    for (const x of [-3.4, 3.6]) { box(g, 1.0, 1.0, 0.1, x, 1.7, 3.5, lit); for (const q of [-1, 1]) box(g, 0.5, 1.1, 0.08, x + q * 0.78, 1.7, 3.56, red); }
    box(g, 2.4, 0.08, 0.45, -1.4, 0.5, 4.3, timber); for (const x of [-2.4, -0.4]) box(g, 0.08, 0.5, 0.4, x, 0.22, 4.3, timber);
    }
    const put = (a, d, o, ry = yaw) => { const p = f.p.clone().addScaledVector(f.t, a).addScaledVector(f.r, d); o.position.set(p.x, H(p.x, p.z) - 0.05, p.z); o.rotation.y = ry; scene.add(o); return o; };
    const cross = new THREE.Group(); box(cross, 0.26, 6.4, 0.26, 0, 3, 0, timber); box(cross, 2.7, 0.24, 0.24, 0, 4.9, 0, timber); put(-13, -11, cross);
    const cairn = new THREE.Group(); for (let i = 0; i < 26; i++) { const t = i / 26, r = (1 - t) * 0.75, a = i * 2.4, b = new THREE.Mesh(new THREE.DodecahedronGeometry(0.27 - t * 0.12, 0), slate); b.position.set(Math.cos(a) * r, t * 1.35, Math.sin(a) * r); b.rotation.set(i, i * 2, i); b.scale.y = 0.6; b.castShadow = b.receiveShadow = true; cairn.add(b); } put(-20, -8.5, cairn);
    const [sc, x] = canvas2d(768, 320); x.fillStyle = '#4b3220'; x.fillRect(0, 0, 768, 320); x.strokeStyle = '#d9c9a8'; x.lineWidth = 8; x.strokeRect(16, 16, 736, 288); x.fillStyle = '#f2e6c8'; x.textAlign = 'center'; x.font = '700 96px Georgia, serif'; x.fillText('ALPINE PASS', 384, 150); x.font = '500 64px Georgia, serif'; x.fillText(`${Math.round(ALT + f.p.y)} m`, 384, 248);
    const sign = new THREE.Group(), bd = new THREE.Mesh(new THREE.BoxGeometry(2.7, 1.12, 0.07), [timber, timber, timber, timber, new THREE.MeshStandardMaterial({ map: ctex(sc), roughness: 0.8 }), timber]); bd.position.y = 2.1; bd.castShadow = true; sign.add(bd); for (const q of [-1.15, 1.15]) box(sign, 0.13, 3, 0.13, q, 1.3, -0.1, timber); put(-6, -5.4, sign, Math.atan2(-f.t.x, -f.t.z) + 0.35); }

  // a white chapel among the chalets by the start
  if (!WINTER) { const g = new THREE.Group(); g.position.set(596, H(596, 284) - 0.3, 284); g.rotation.y = 0.25; scene.add(g);
    box(g, 6, 5, 10, 0, 2.3, 0, white); const gs = new THREE.Shape([new THREE.Vector2(-3, 4.7), new THREE.Vector2(3, 4.7), new THREE.Vector2(0, 8)]), gb = new THREE.Mesh(new THREE.ExtrudeGeometry(gs, { depth: 10, bevelEnabled: false }).translate(0, 0, -5), white); gb.castShadow = true; g.add(gb);
    for (const q of [-1, 1]) { const r = box(g, 4.9, 0.2, 11, q * 1.75, 6.3, 0, slate); r.rotation.z = -q * 0.84; }
    box(g, 2.8, 10, 2.8, 0, 4.8, -5.6, white); const sp = new THREE.Mesh(new THREE.ConeGeometry(2.35, 6, 4).rotateY(Math.PI / 4), slate); sp.position.set(0, 12.8, -5.6); sp.castShadow = true; g.add(sp); box(g, 0.1, 1.4, 0.1, 0, 16.3, -5.6, timber); box(g, 0.7, 0.1, 0.1, 0, 16.5, -5.6, timber);
    for (const z of [-2.5, 0.5, 3.4]) for (const q of [-1, 1]) box(g, 0.06, 1.9, 0.8, q * 3.01, 2.7, z, glow); for (const q of [-1, 1]) box(g, 0.06, 1.3, 0.8, q * 1.42, 7.9, -5.6, pane); }
}


/* ---------- trees: spruces and golden larches ----------
   Each bough is a drooping frond, folded along its middle like a roof, and its picture is drawn twig by twig and needle by needle.
   Close to, a tree has some hundred and seventy boughs; further off, sixty; and far away it is a picture of itself that turns to face you. */
// (leaves and grass take one shadow sample instead of a soft-edged many: among needles and blades nobody can tell, and it is far quicker)
const leafFix = (m, glow, extra) => { m.onBeforeCompile = s => { s.uniforms.uSunV = sunV; s.uniforms.uSunAmt = sunAmt; s.uniforms.uGlow = { value: glow };
    s.fragmentShader = '#undef SHADOWMAP_TYPE_PCF_SOFT\nuniform vec3 uSunV; uniform float uGlow, uSunAmt;\n' + s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal), nonPerturbedNormal = normal;')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.specularColor *= .2; material.specularF90 = .15;')
      .replace('#include <alphatest_fragment>', 'diffuseColor.a = clamp((diffuseColor.a * (1. + .3 * max(0., log2(max(fwidth(vMapUv).x * 1024., 1.)))) - .42) / max(fwidth(diffuseColor.a), .02) + .5, 0., 1.); if (diffuseColor.a < .06) discard;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n { float bk = max(dot(normalize(-vViewPosition), uSunV), 0.); totalEmissiveRadiance += diffuseColor.rgb * vec3(1.9, 1.2, .55) * uGlow * uSunAmt * (pow(bk, 6.) + .25 * pow(bk, 2.)); }`); if (extra) extra(s); }; return m; };
function frond(dark, mid, light, loose, nt = 40, reach = 1) {                 // (in winter, with snow lying along the twigs)                 // one bough seen from above, pointing right
  const W = 1024, Hh = 512, [c, x] = canvas2d(W, Hh), tw = [];
  const twig = (x0, y0, a, L, w, lev, sh) => { const bend = (rnd() - 0.5) * 0.25, n = Math.max(3, L / 14 | 0); let px = x0, py = y0; const pts = [[px, py, a]];
    for (let i = 1; i <= n; i++) { const aa = a + bend * i / n; px += Math.cos(aa) * L / n; py += Math.sin(aa) * L / n; pts.push([px, py, aa]); }
    tw.push([pts, w, lev, sh]); return pts; };
  const main = twig(6, 256, 0, 985, 5, 0, 0.3);
  for (let k = 0; k < nt; k++) { if (rnd() < 0.08) continue; const t = 0.02 + (k + rnd() * 0.6) / nt * 0.95, sd = k % 2 ? 1 : -1, p = main[Math.min(main.length - 1, t * (main.length - 1) | 0)], env = Math.pow(1 - t, 0.72) * Math.min(1, 0.35 + t * 4.5), L = Math.min(250, (250 * env + 12) * reach * (0.45 + rnd() * 0.65)), a = p[2] + sd * (0.98 - 0.4 * t + (rnd() - 0.5) * 0.22), sh = 0.35 + rnd() * 0.65, pts = twig(p[0], p[1], a, L, 2.2, 1, sh);
    if (L > 44) for (let j = 1; j < pts.length - 1; j++) for (const s2 of [1, -1]) { if (rnd() < 0.3) continue; const q = pts[j], u = j / pts.length; twig(q[0], q[1], q[2] + s2 * (0.75 + rnd() * 0.3), (L * 0.24 * (1 - u) + 10) * (0.5 + rnd() * 0.7), 1.2, 2, sh * (0.8 + rnd() * 0.3)); } }
  x.lineCap = 'round';
  const needles = (pts, sh, pass) => { for (let i = 0; i < pts.length - 1; i++) { const [ax, ay, a] = pts[i], [bx, by] = pts[i + 1], L = Math.hypot(bx - ax, by - ay);
      for (let d = 0; d < L; d += pass ? 2.6 : 2.2) for (const sd of [1, -1]) { if (rnd() < loose) continue; const u = d / L, cx = mix(ax, bx, u), cy = mix(ay, by, u), an = a + sd * (0.55 + rnd() * 0.5), nl = (pass ? 6 : 8) + rnd() * 5, tip = (i + u) / pts.length, k = pass ? Math.min(1, sh * 0.55 + tip * 0.5 + rnd() * 0.25) : rnd() * 0.35 * sh, A = k < 0.5 ? dark : mid, B = k < 0.5 ? mid : light, f = k < 0.5 ? k * 2 : k * 2 - 1;
        x.strokeStyle = `rgb(${mix(A[0], B[0], f) | 0},${mix(A[1], B[1], f) | 0},${mix(A[2], B[2], f) | 0})`; x.lineWidth = pass ? 1.5 : 2.2; x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + Math.cos(an) * nl, cy + Math.sin(an) * nl); x.stroke(); } } };
  for (const lev of [2, 1, 0]) for (const [pts, , l, sh] of tw) if (l === lev) needles(pts, sh, 0);
  for (const [pts, w] of tw) { x.strokeStyle = 'rgb(52,38,26)'; x.lineWidth = w; x.beginPath(); pts.forEach((p, i) => i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1])); x.stroke(); }
  for (const lev of [2, 1]) for (const [pts, , l, sh] of tw) if (l === lev) needles(pts, sh, 1);
  if (WINTER) for (const [pts, , l, sh] of tw) for (let i = 1; i < pts.length; i++) { const u = i / pts.length; if (rnd() < (l === 0 ? 0.1 : 0.22)) continue; const r = (l === 0 ? 13 : l === 1 ? 15 : 8) * (0.55 + rnd() * 0.7) * (1 - 0.35 * u), b = 196 + rnd() * 48; x.fillStyle = `rgb(${b * 0.94 | 0},${b * 0.97 | 0},${Math.min(255, b * 1.04) | 0})`; x.beginPath(); x.ellipse(pts[i][0], pts[i][1], r * 1.5, r * 0.75, pts[i][2], 0, 6.3); x.fill(); }
  const im = x.getImageData(0, 0, W, Hh), d = im.data; for (let i = 0; i < d.length; i += 4) if (d[i + 3] < 8) { d[i] = mix(dark[0], mid[0], 0.5); d[i + 1] = mix(dark[1], mid[1], 0.5); d[i + 2] = mix(dark[2], mid[2], 0.5); }        // no black fringes
  const t = new THREE.DataTexture(new Uint8Array(d.buffer), W, Hh, THREE.RGBAFormat); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; t.needsUpdate = true; return t;
}
const shadeAll = (g, v) => { g.setAttribute('color', new THREE.Float32BufferAttribute(new Array(g.attributes.position.count * 3).fill(v), 3)); return g; };
function conifer(h, seedN, nb, segs, larch) {
  seed = seedN; const P = [], U = [], N = [], C = [], I = [], lop = [...Array(7)].map(() => 0.82 + rnd() * 0.36), wide = larch ? 0.19 : 0.17, from = larch ? 0.14 : 0.035;
  for (let k = 0; k < nb; k++) { const t = Math.pow((k + rnd() * 0.9) / nb, 0.92), y = h * mix(from, 0.985, t), az = k * 2.39996 + (rnd() - 0.5) * 0.9, sec = ((az % 6.283) / 6.283 * 7) | 0;
    const L = h * (wide * Math.pow(1 - t, larch ? 0.7 : 0.82) * (t < 0.08 ? 0.75 : 1) + 0.012) * lop[sec] * (0.5 + rnd() * 0.62) * (nb < 150 ? 1.12 : 1), ca = Math.cos(az), sa = Math.sin(az);
    const p = mix(larch ? 0.1 : -0.12, 0.75, Math.pow(t, 1.6)) + (rnd() - 0.5) * 0.42, dr = mix(larch ? 0.42 : 0.78, 0.2, t), fold = mix(larch ? 0.35 : 0.75, 0.3, t) + rnd() * 0.15, wd = (L * (larch ? 0.62 : 0.7) + h * 0.012) * (nb < 150 ? 1.45 : 1), roll = (rnd() - 0.5) * 0.9, b0 = P.length / 3, tone = 0.72 + rnd() * 0.5;
    for (let i = 0; i <= segs; i++) { const u = i / segs, r = L * u, yy = y + L * (p * u - dr * u * u + (larch ? 0.16 : 0.3) * u * u * u); 
      for (const s of [-1, 0, 1]) { const o = s * wd * 0.5, dn = -Math.abs(o) * fold + o * roll; P.push(ca * r - sa * o * 1, yy + dn, sa * r + ca * o); U.push(u, 0.5 + s * 0.5);
        const nx = ca * (0.35 + 0.6 * u) - sa * s * 0.45, nz = sa * (0.35 + 0.6 * u) + ca * s * 0.45, ny = 0.75, nl = Math.hypot(nx, ny, nz); N.push(nx / nl, ny / nl, nz / nl);
        const v = mix(larch ? 0.5 : 0.28, 1, Math.pow(u, 0.8)) * mix(0.72, 1, t) * (s ? 0.92 : 1) * tone; C.push(v, v, v); } }
    for (let i = 0; i < segs; i++) for (const j of [0, 1]) { const a = b0 + i * 3 + j; I.push(a, a + 3, a + 1, a + 1, a + 3, a + 4); } }
  const g = new THREE.BufferGeometry(); for (const [n, a, z] of [['position', P, 3], ['uv', U, 2], ['normal', N, 3], ['color', C, 3]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, z)); g.setIndex(I);
  return [g, shadeAll(new THREE.CylinderGeometry(h * 0.002, h * 0.0145, h, segs > 1 ? 9 : 5, 1).translate(0, h / 2, 0), larch ? 0.75 : 0.6)];
}
// lone farmhouses on the winter evening: [how far round, metres to the right of the track]. No trees grow on them or in front of them.
const STEADS = [[512, 13], [1782, -12], [2251, -14], [2820, 14], [4527, 14], [4607, 17], [5500, -15], [6404, 17], [6966, -15], [7008, -15], [7301, -16]], CLEAR = WINTER ? STEADS.flatMap(([s, d]) => { const f = frameAt(s); return [d * 0.6, d + Math.sign(d) * 5].map(q => [f.p.x + f.r.x * q, f.p.z + f.r.z * q]); }) : [];
const inVillage = (x, z) => { if (x < 250 || x > 880 || z < 150 || z > 340) return false; const [s, d] = roadSD(x, z); return s > VIL.from - 14 && s < VIL.to + 12 && d > -54 && d < 48; };
// In the autumn the trees are hung with real branches: twelve boughs of a scanned fir, each pictured from three sides
// (see assets/alpine-fir/CREDITS.txt). A bough is two or three crossed cards, so a whole tree is only a few hundred triangles.
const grown = WINTER ? null : await (async () => {
  const at = f => 'assets/alpine-fir/' + f, pic = (f, c) => new Promise((ok, no) => { const t = loader.load(at(f), () => ok(t), undefined, no); t.flipY = false; t.anisotropy = 8; if (c) t.colorSpace = THREE.SRGBColorSpace; });
  const [B, map, alphaMap] = await Promise.all([fetch(at('boughs.json')).then(r => r.json()), pic('boughs.jpg', true), pic('boughs-a.jpg')]);
  // one tree: h tall, wide at the foot, boughs hanging low down and reaching up near the top
  const tree = (h, sd, larch) => { seed = sd; const list = [], X = new V3(), Y = new V3(), Z = new V3(), V = new V3(), q = new V3(), lean = rnd() * 6.283, foot = h * (larch ? 0.13 : 0.05), wide = h * (larch ? 0.155 : 0.165); let y = foot, az = rnd() * 6.283;
    while (y < h * 0.985) { const t = (y - foot) / (h - foot), r = (wide * (1 - t) ** 0.95 + 0.42) * (0.68 + rnd() * 0.5) * (1 + 0.1 * Math.cos(az - lean)) * Math.min(1, 0.72 + t * 3);
      list.push({ y, az, r, el: mix(larch ? -0.12 : -0.42, 0.75, t ** 1.5) + (rnd() - 0.5) * 0.24, b: t > 0.72 ? [2, 5, 6, 10][rnd() * 4 | 0] : [0, 1, 3, 4, 7, 8, 9, 11][rnd() * 8 | 0], roll: (rnd() - 0.5) * 0.5, tone: 0.86 + rnd() * 0.28 }); az += 2.4 + (rnd() - 0.5) * 0.7; y += (larch ? 0.165 : 0.125) * (h / 22) * (1 - 0.5 * t) * (0.6 + rnd() * 0.8); }
    for (let i = 0; i < 3; i++) list.push({ y: h * (0.94 - i * 0.02), az: i * 2.1, r: h * 0.06, el: 1.45, b: [5, 10, 2][i], roll: i, tone: 1.1 });
    const make = sides => { const P = [], N = [], T2 = [], C = [], I = [];
      for (const o of list) { const e = B.b[o.b], k = o.r / e.len; X.set(Math.cos(o.az) * Math.cos(o.el), Math.sin(o.el), Math.sin(o.az) * Math.cos(o.el)); Y.set(0, 1, 0).addScaledVector(X, -X.y).normalize(); Z.crossVectors(X, Y); Y.applyAxisAngle(X, o.roll); Z.applyAxisAngle(X, o.roll);
        for (const j of sides) { const v = e.v[j], an = v.a * Math.PI / 180, n0 = P.length / 3; V.copy(Y).multiplyScalar(Math.sin(an)).addScaledVector(Z, Math.cos(an));
          for (const a of [0, 0.5, 1]) for (const c of [0, 1]) { const lx = (mix(v.x[0], v.x[1], a) - 0.2 * e.len) * k * 1.12, lv = mix(v.y[0], v.y[1], c) * k; q.set(0, o.y, 0).addScaledVector(X, lx).addScaledVector(V, lv); q.y -= a * a * o.r * (larch ? 0.05 : 0.1); P.push(q.x, q.y, q.z);
            const r = Math.hypot(q.x, q.z) || 1e-3, nx = q.x / r * 0.8, nz = q.z / r * 0.8, l = Math.hypot(nx, 0.6, nz), out = Math.min(1, r / (wide * (1 - (q.y - foot) / (h - foot)) + 0.5)), sh = (0.34 + 0.74 * Math.max(0, out) ** 1.1) * o.tone; N.push(nx / l, 0.6 / l, nz / l); C.push(sh, sh, sh);
            T2.push((v.t[0] + v.t[2] * a) / B.w, (v.t[1] + v.t[3] * (1 - c)) / B.h); }
          for (const m of [0, 2]) I.push(n0 + m, n0 + m + 2, n0 + m + 1, n0 + m + 1, n0 + m + 2, n0 + m + 3); } }
      const g = new THREE.BufferGeometry(); for (const [n, a, w] of [['position', P, 3], ['normal', N, 3], ['uv', T2, 2], ['color', C, 3]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, w)); g.setIndex(I); return g; };
    const trunk = n => shadeAll(new THREE.CylinderGeometry(h * 0.002, h * 0.0125, h * 0.95, n, 1).translate(0, h * 0.475, 0), larch ? 0.7 : 0.5);
    return { h, larch, hi: [make([0, 1, 2]), trunk(9)], lo: [make([1, 2]), trunk(5)], map, alphaMap }; };
  return [tree(22, 101, 0), tree(25, 202, 0), tree(19, 303, 0), tree(21, 404, 1), tree(17, 505, 1)];
})();
// grown needles: crisp close by; further off, where needles are finer than the picture's dots, the twigs thin out instead of swelling into lumps
const needleTone = larch => `{ float lu = dot(diffuseColor.rgb, vec3(.3, .55, .15)); diffuseColor.rgb = ${larch ? 'vec3(lu) * vec3(4.7, 2.75, .5)' : 'mix(vec3(lu), diffuseColor.rgb, .7) * vec3(1.5, 1.38, .95)'}; }`;
const needleLook = larch => s => { const old = s.fragmentShader; s.fragmentShader = old.replace('#include <alphamap_fragment>', 'diffuseColor.a *= texture2D(alphaMap, vAlphaMapUv, -1.).g;').replace(/diffuseColor\.a = clamp\(\(diffuseColor[^;]*;/, `{ float mip = log2(max(max(length(dFdx(vMapUv)), length(dFdy(vMapUv))) * 2048., 1.)), a0 = diffuseColor.a; diffuseColor.a = mix(clamp((a0 - .42) / max(fwidth(a0), .02) + .5, 0., 1.), smoothstep(.34, 1., a0) * .95, smoothstep(.6, 2.4, mip)); diffuseColor.rgb *= mix(1., mix(.5, 1.15, smoothstep(.3, .95, a0)), smoothstep(.3, 1.8, mip));
      ${needleTone(larch)} }`);
  if (s.fragmentShader === old) console.warn('needles: nothing to change'); };
const trees = (() => {
  const fm = (map, glow) => leafFix(new THREE.MeshStandardMaterial({ map, alphaTest: 0.4, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.9, vertexColors: true }), glow);
  const leafM = k => { const m = leafFix(new THREE.MeshStandardMaterial({ map: k.map, alphaMap: k.alphaMap, alphaTest: 0.4, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.9, vertexColors: true }), k.larch ? 0.6 : 0.4, needleLook(k.larch)); m.customProgramCacheKey = () => 'needles' + (k.larch || 0); return m; };
  const sprM = WINTER && fm(frond([17, 27, 20], [44, 62, 38], [112, 122, 66], 0.1, 44), 0.8);
  T.bark.repeat.set(1, 4); const bark = new THREE.MeshStandardMaterial({ map: T.bark, color: 0xd8c2b2, roughness: 1, vertexColors: true });
  const kinds = grown ? grown.map(k => ({ ...k, mat: leafM(k), bark, set: [] })) : [[22, 101, 0], [24, 202, 0], [20, 303, 0], [21, 404, 1], [18, 505, 1]].map(([h, sd, larch]) => ({ h, larch, hi: conifer(h, sd, larch ? 210 : 270, 3, larch), lo: conifer(h, sd + 7, larch ? 80 : 100, 1, larch), mat: sprM, bark, set: [] }));
  // a portrait of each tree, taken once from the side, for when it is far away
  const portrait = k => { const h = k.h, s2 = new THREE.Scene(), cam = new THREE.OrthographicCamera(-h * 0.25, h * 0.25, h * 1.02, -h * 0.02, -50, 50); s2.add(new THREE.AmbientLight(0xffffff, Math.PI));
    const fl = new THREE.MeshLambertMaterial({ map: k.mat.map, alphaMap: k.mat.alphaMap, color: k.mat.color, alphaTest: 0.35, side: THREE.DoubleSide, vertexColors: true }); if (!WINTER) { fl.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <alphatest_fragment>', '#include <alphatest_fragment>\n' + needleTone(k.larch)); }; fl.customProgramCacheKey = () => 'portrait' + (k.larch || 0); } s2.add(new THREE.Mesh(k.hi[0], fl), new THREE.Mesh(k.hi[1], new THREE.MeshLambertMaterial({ color: WINTER ? 0x2e2218 : 0x5a4a3c })));
    const rt = new THREE.WebGLRenderTarget(512, 1024, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 4 }), bg = k.larch ? 0x6b4414 : 0x141d12;
    renderer.setClearColor(bg, 0); renderer.setRenderTarget(rt); renderer.clear(); renderer.render(s2, cam); renderer.setRenderTarget(null); renderer.setClearColor(0, 1);
    const g = new THREE.PlaneGeometry(h * 0.5, h * 1.04).translate(0, h * 0.5, 0);
    return [g, leafFix(new THREE.MeshStandardMaterial({ map: rt.texture, alphaTest: 0.4, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 1 }), k.larch ? 0.7 : 0.45, s => {
      s.vertexShader = s.vertexShader.replace('#include <project_vertex>', `vec3 ip = instanceMatrix[3].xyz, fw = cameraPosition - ip; fw.y = 0.; fw = normalize(fw); vec3 rt = vec3(fw.z, 0., -fw.x);
        vec3 wq = ip + rt * position.x * length(instanceMatrix[0].xyz) + vec3(0., position.y * length(instanceMatrix[1].xyz), 0.); vec4 mvPosition = viewMatrix * vec4(wq, 1.); gl_Position = projectionMatrix * mvPosition;
        vNormal = normalize((viewMatrix * vec4(normalize(rt * (uv.x - .5) * 3.2 + vec3(0., .55, 0.) + fw * .55), 0.)).xyz);`); })]; };
  for (const k of kinds) k.far = portrait(k);
  // where they grow: woods on the lower slopes, thinning with height, larches more towards the top, and open ground between the bends
  seed = 77; const all = [], add = (x, y, z, s, lar) => { const ks = kinds.filter(k => !!k.larch === (lar && !WINTER)), k = ks[rnd() * ks.length | 0]; if (WINTER && (inVillage(x, z) || CLEAR.some(([a, b]) => Math.hypot(x - a, z - b) < 10.5))) return; const m = new THREE.Matrix4().compose(new V3(x, y - 0.25, z), new THREE.Quaternion().setFromEuler(new THREE.Euler((rnd() - 0.5) * 0.05, rnd() * 6.283, (rnd() - 0.5) * 0.05)), new V3(s, s * (0.9 + rnd() * 0.25), s)), v = 0.78 + rnd() * 0.4;
    k.set.push({ x, y, z, m: m.elements, c: lar ? [v * (0.95 + rnd() * 0.1), v * (0.9 + rnd() * 0.16), v * 0.9] : [v * (0.95 + rnd() * 0.15), v, v * 0.95] }); all.push(1); };
  if (!OPEN) for (let n = 0, c = 0; n < 300000 && c < 9000; n++) { const x = FX[0] + 5 + rnd() * (FX[1] - FX[0] - 10), z = FZ[0] + 5 + rnd() * (FZ[1] - FZ[0] - 10), d = roadD(x, z); if (d < 5.5 || d > 130 || [[596, 284]].some(([a, b]) => Math.hypot(x - a, z - b) < 14)) continue; const y = H(x, z), inside = Math.abs(x - 10) < 128 && z < 160;
    const grove = fbm(x / 38 + 9, z / 38 + 2, 3), low = 1 - sstep(105, 225, y), p = (inside ? 0.05 + 0.3 * sstep(0.5, 0.62, grove) : 0.15 + 0.85 * sstep(0.4, 0.56, grove)) * low * (z > 225 ? 0.35 : 1) * (d < 9 ? 0.35 : 1); if (rnd() > p || slopeAt(x, z) > 1.0) continue;
    c++; add(x, y, z, (0.5 + rnd() * 0.62) * mix(1, 0.62, sstep(100, 215, y)), fbm(x / 55 + 30, z / 55, 3) + sstep(20, 150, y) * 0.16 > 0.57); }
  for (let n = 0, c = 0; n < (OPEN ? 260000 : 160000) && c < 17000; n++) { const x = -1900 + rnd() * 4700, z = -560 + rnd() * 1960, d = roadD(x, z); if (d < 130) continue; const y = H(x, z); if (y > 235) continue;
    const grove = fbm(x / 110 + 9, z / 110 + 2, 4), p = (z > 240 ? sstep(0.5, 0.58, grove) * 0.9 + sstep(800, 1000, z) : sstep(0.34, 0.48, grove)) * (1 - sstep(OPEN ? 8 : 120, OPEN ? 30 : 230, y)); if (rnd() > p) continue; c++; add(x, y, z, 0.6 + rnd() * 0.55, fbm(x / 70 + 30, z / 70, 3) + sstep(20, 200, y) * 0.14 > 0.58); }
  const mk = (geo, mat, n, cast) => { const im = new THREE.InstancedMesh(geo, mat, n); im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.castShadow = cast; im.receiveShadow = cast; im.frustumCulled = false; scene.add(im); return im; };
  for (const k of kinds) { const n = k.set.length, a = Math.min(n, 260), b = Math.min(n, 1300); k.im = [[mk(k.hi[0], k.mat, a, true), mk(k.hi[1], k.bark, a, true)], [mk(k.lo[0], k.mat, b, true), mk(k.lo[1], k.bark, b, true)], [mk(k.far[0], k.far[1], n, false)]]; }
  const was = new V3(1e9, 0, 0), saw = new V3();
  return { sort(cam, look, above) { if (was.distanceToSquared(cam) < 9 && saw.dot(look) > 0.996) return; was.copy(cam); saw.copy(look); const fl = Math.hypot(look.x, look.z) || 1, fx = look.x / fl, fz = look.z / fl, wide = above || fl < 0.5 ? -2 : Math.cos(Math.min(3, Math.atan(Math.tan(camera.fov * Math.PI / 360) * camera.aspect) + 0.2));                       // every few metres, sort them by how far away they are
    for (const k of kinds) { const n = [0, 0, 0]; for (const t of k.set) { const d = (t.x - cam.x) ** 2 + (t.y - cam.y) ** 2 + (t.z - cam.z) ** 2; if (d > 2000) { const ax = t.x - cam.x, az = t.z - cam.z; if (ax * fx + az * fz < wide * Math.hypot(ax, az) - 8) continue; } let l = d < (WINTER ? 3600 : 1600) ? 0 : d < (WINTER ? 17000 : 9000) ? 1 : 2; while (l < 2 && n[l] >= k.im[l][0].count0) l++; for (const im of k.im[l]) { im.instanceMatrix.array.set(t.m, n[l] * 16); im.instanceColor.array.set(t.c, n[l] * 3); } n[l]++; }
      k.im.forEach((ims, l) => ims.forEach(im => { im.count = n[l]; im.instanceMatrix.needsUpdate = im.instanceColor.needsUpdate = true; })); } }, init() { for (const k of kinds) for (const ims of k.im) for (const im of ims) im.count0 = im.count; return this; } }.init();
})();

/* ---------- close to the track: every blade of grass, rusty shrubs, stones and boulders ----------
   The grass is two square patches that move along with you. Each clump keeps its place on the ground as the patch slides over it, and
   the graphics card plants it: it looks up the height of the hill, stays off the gravel and the rock, and bends it in the wind. */
const grass = WINTER ? { step() {} } : (() => {
  const dat = new Float32Array(GX * GZ * 2); for (let j = 0, k = 0; j < GZ; j++) for (let i = 0; i < GX; i++, k++) { dat[k * 2] = GH[k] + (GD[k] < FLAT ? (FINE ? 0.41 : 0.33) : 0); dat[k * 2 + 1] = GD[k]; }
  for (const [x, z] of WALLED) { const i0 = Math.round((x - FX[0]) / STEP), j0 = Math.round((z - FZ[0]) / STEP); for (let j = j0 - 1; j <= j0 + 1; j++) for (let i = i0 - 1; i <= i0 + 1; i++) if (i >= 0 && j >= 0 && i < GX && j < GZ && Math.hypot(FX[0] + i * STEP - x, FZ[0] + j * STEP - z) < 0.95) dat[(j * GX + i) * 2 + 1] = 1.62; }
  renderer.extensions.get('OES_texture_float_linear'); const tH = new THREE.DataTexture(dat, GX, GZ, THREE.RGFormat, THREE.FloatType); tH.minFilter = tH.magFilter = THREE.LinearFilter; tH.needsUpdate = true;
  const clump = (n, spread) => { const P = [], B = [], I = []; for (let b = 0; b < n; b++) { const a = rnd() * 6.283, r = Math.sqrt(rnd()) * spread, cx = Math.cos(a) * r, cz = Math.sin(a) * r, h = 0.5 + rnd() * 0.6, f = rnd() * 6.283, ln = 0.12 + rnd() * 0.5, w = 0.0085 + rnd() * 0.006, k = P.length / 3, dx = Math.cos(f), dz = Math.sin(f), tone = rnd();
      for (const [t, s] of [[0, -1], [0, 1], [0.5, -0.8], [0.5, 0.8], [1, 0]]) { const l = ln * t * t * h; P.push(cx + dx * l - dz * s * w, h * t * (1 - 0.25 * ln * t), cz + dz * l + dx * s * w); B.push(t, tone); } I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2, k + 2, k + 3, k + 4); }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(P.length / 3).fill([0, 1, 0]).flat(), 3)); g.setAttribute('aB', new THREE.Float32BufferAttribute(B, 2)); g.setIndex(I); return g; };
  const U = { uT: skyU.uTime, tH: { value: tH }, uC: { value: new V3() } };
  const mat = (tile, inner, size, fixed) => { const m = new THREE.MeshStandardMaterial({ roughness: 1, side: THREE.DoubleSide });
    m.onBeforeCompile = s => { Object.assign(s.uniforms, U, { tN, uSunV: sunV, uSunAmt: sunAmt, tGrass: { value: T.grass } }, FINE ? { tCover: fineU.tCover } : {});
      s.vertexShader = `attribute vec2 aB; attribute vec4 aI; uniform float uT; uniform sampler2D tH; uniform vec3 uC; varying vec3 vG; varying float vTip;${FINE ? 'uniform sampler2D tCover;' : ''}\n${NOISE_GL}${GROUND_GL}\n` + s.vertexShader.replace('#include <begin_vertex>', `
        vec2 w; float g, y; ${fixed ? `w = aI.xz; y = aI.y; g = smoothstep(42., 30., distance(w, uC.xz)) * (.45 + .5 * aI.w);` : `
        w = uC.xz + mod(aI.xy - uC.xz, ${tile.toFixed(1)}) - ${(tile / 2).toFixed(1)}; vec2 uv2 = (w - vec2(${FX[0].toFixed(1)}, ${FZ[0].toFixed(1)})) / ${STEP} + .5, tx = 1. / vec2(${GX.toFixed(1)}, ${GZ.toFixed(1)}); vec2 hd = texture2D(tH, uv2 * tx).xy; y = hd.x;
        float hx = texture2D(tH, (uv2 + vec2(1., 0.)) * tx).x - y, hz = texture2D(tH, (uv2 + vec2(0., 1.)) * tx).x - y, sl = length(vec2(hx, hz)) / ${STEP}, r = distance(w, uC.xz), nn = vn(w * 1.3) * .6 + vn(w * 4.1) * .4, lush = fbm(w / 7.);
        float off = hd.y + (nn - .5) * 1.5; g = smoothstep(1.3, 2., off) * ${FINE ? '(.72 + .28 * smoothstep(2., 4.2, off))' : '(.5 + .5 * smoothstep(2., 4.2, off))'} * smoothstep(.95, .62, sl) * smoothstep(0., -${(tile * 0.09).toFixed(1)}, r - ${(tile / 2).toFixed(1)} * mix(.42, 1., sqrt(fract(aI.z * 7.31)))) * ${inner > 0 ? `smoothstep(0., 2., r - ${inner.toFixed(1)} * 1.5 * fract(aI.w * 5.77))` : '1.'} * (.35 + 1.1 * smoothstep(.25, .7, lush)) * step(.12, lush + aI.w * .5) * mix(1., .25 + .5 * smoothstep(.42, .6, lush), smoothstep(170., 260., y)) * (1. - smoothstep(.2, .6, snowAt(w, y)));${FINE ? `{ vec2 hu = (w - vec2(${FINE.x0.toFixed(1)}, ${FINE.z0.toFixed(1)})) / ${FINE.S.toFixed(1)}; if (hu.x > 0. && hu.y > 0. && hu.x < 1. && hu.y < 1.) { vec3 cv = texture2D(tCover, hu).rgb; g *= smoothstep(.55, .2, max(cv.r, cv.g) + (nn - .5) * .5); } }` : ''}`}
        float sc = ${size.toFixed(2)} * g * (.6 + .8 * ${fixed ? 'fract(aI.w * 13.)' : 'aI.z'}), an = aI.w * 6.283, t = aB.x; vec2 p2 = mat2(cos(an), -sin(an), sin(an), cos(an)) * position.xz; float wb = (sin(uT * 2.1 + w.x * .5 + w.y * .31) * .5 + sin(uT * 3.7 + w.x * 1.7) * .25) * .1 * t * t;
        vec3 transformed = vec3(w.x + p2.x * mix(1., sc, .6) * step(.02, g) * 1.3 + wb * sc, y - .03 + position.y * sc, w.y + p2.y * mix(1., sc, .6) * step(.02, g) * 1.3);
        vec3 gc = turfTint(w); float dry = smoothstep(.35, .8, aB.y * .7 + fract(aI.w * 7.) * .5); vG = mix(gc * 1.5, vec3(.44, .31, .12), dry * .75) * (.75 + .5 * aB.y) * mix(.22, 1.25, t); vG = mix(vG, meadow(w) * mix(.6, 1.05, t), .55 * smoothstep(9., 30., distance(w, uC.xz))); vTip = t;${fixed ? '' : ` vNormal = normalize(normalMatrix * normalize(vec3(-hx / ${STEP}, 1., -hz / ${STEP})));      // lit by the slope it stands on, like the ground beside it`}`);
      s.fragmentShader = '#undef SHADOWMAP_TYPE_PCF_SOFT\nuniform vec3 uSunV; uniform float uSunAmt; varying vec3 vG; varying float vTip;\n' + s.fragmentShader.replace('#include <map_fragment>', 'diffuseColor.rgb = vG;').replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal), nonPerturbedNormal = normal;').replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.specularColor *= .3; material.specularF90 = .2;')
        .replace('#include <emissivemap_fragment>', `{ float bk = max(dot(normalize(-vViewPosition), uSunV), 0.); totalEmissiveRadiance += vG * vTip * vec3(2.6, 1.6, .7) * uSunAmt * (pow(bk, 5.) * 1.1 + .2 * bk); }`); }; m.customProgramCacheKey = () => `grass${tile}${fixed}`; return m; };
  seed = 5; const patch = (tile, count, inner, size, blades, spread) => { const g = clump(blades, spread), a = new Float32Array(count * 4); for (let i = 0; i < count; i++) { a[i * 4] = rnd() * tile; a[i * 4 + 1] = rnd() * tile; a[i * 4 + 2] = rnd(); a[i * 4 + 3] = rnd(); } g.setAttribute('aI', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = count; const m = new THREE.Mesh(g, mat(tile, inner, size, false)); m.frustumCulled = false; m.receiveShadow = true; scene.add(m); return m; };
  const meshes = [patch(22, 42000, -3, 0.34, 13, 0.11), patch(70, 50000, 7, 0.46, 7, 0.22), ...(FINE ? [patch(84, 9000, -3, 0.66, 34, 0.15)] : [])];                    // (and on the test hill, big tussocks)
  // the strip between the wheels, and the loose stones, in forty-metre lengths that are only drawn when you are near
  const sm = mat(1, 0, 0.3, true), pb = new THREE.IcosahedronGeometry(1, 1), pp = pb.attributes.position, parts = []; for (let i = 0; i < pp.count; i++) { const v = new V3().fromBufferAttribute(pp, i), k = 0.7 + 0.5 * vnoise(v.x * 2 + 4, v.z * 2 + v.y * 2 + 8); pp.setXYZ(i, v.x * k, v.y * k * 0.62, v.z * k); } pb.computeVertexNormals();
  const pm = new THREE.MeshStandardMaterial({ roughness: 0.95 }), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), col = new THREE.Color();
  for (let a = 0; a < R.n; a += 40) { const L = [], f = frameAt(a + 20); for (let k = 0; k < 2600; k++) { const i = (a + rnd() * 40 | 0) % R.n, v = strip(i); if (rnd() > v) continue; const u = rnd(), fr = frameAt(i + u), d = (rnd() + rnd() - 1) * 0.36; L.push(fr.p.x + fr.r.x * d, fr.p.y + 0.05, fr.p.z + fr.r.z * d, rnd()); }
    const group = new THREE.Group(); if (L.length) { const g = clump(6, 0.06); g.setAttribute('aI', new THREE.InstancedBufferAttribute(new Float32Array(L), 4)); g.instanceCount = L.length / 4; const m = new THREE.Mesh(g, sm); m.frustumCulled = false; m.receiveShadow = true; group.add(m); }
    const im = new THREE.InstancedMesh(pb, pm, 900); for (let k = 0; k < 900; k++) { const fr = frameAt(a + rnd() * 40), r = rnd(), sd = rnd() < 0.5 ? -1 : 1, d = sd * (r < 0.3 ? rnd() * 0.5 : r < 0.85 ? 1.15 + rnd() * rnd() * 1.6 : rnd() * 1.4), s = 0.008 + rnd() ** 6 * 0.04, l = 0.07 + rnd() * 0.14;
      im.setMatrixAt(k, m4.compose(new V3(fr.p.x + fr.r.x * d, fr.p.y + 0.02 + s * 0.2 - (Math.abs(Math.abs(d) - 0.85) < 0.3 ? 0.05 : 0), fr.p.z + fr.r.z * d), q.setFromEuler(new THREE.Euler(rnd(), rnd() * 6, rnd())), new V3(s * (0.8 + rnd() * 0.6), s, s))); im.setColorAt(k, col.setRGB(l * 1.06, l, l * 0.9)); }
    im.castShadow = im.receiveShadow = true; im.frustumCulled = false; group.add(im); group.userData.c = f.p; parts.push(group); scene.add(group); }
  let n = 0; const up = new V3(0, 1, 0);
  const spot = (a, b) => { const s = rnd() * R.LEN, f = frameAt(s), d = (rnd() < 0.5 ? -1 : 1) * (a + rnd() * (b - a)); return [f.p.x + f.r.x * d, f.p.z + f.r.z * d]; };
  // boulders that have come down the hill
  const rg = new THREE.IcosahedronGeometry(1, 4), rp = rg.attributes.position; for (let i = 0; i < rp.count; i++) { const v = new V3().fromBufferAttribute(rp, i), k = 0.62 + 0.55 * vnoise(v.x * 1.7 + 5, v.z * 1.7 + v.y * 2.3 + 9) + 0.2 * Math.abs(vnoise(v.x * 4 + 5, v.z * 4 + v.y * 5 + 9) - 0.5); rp.setXYZ(i, v.x * k, v.y * k * 0.75, v.z * k); } rg.computeVertexNormals();
  const rockMat = new THREE.MeshStandardMaterial({ map: T.rock, roughness: 0.95 }); rockMat.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(.4, .4, .2))), diffuseColor.rgb, .4) * 1.1;'); };
  const rocks = new THREE.InstancedMesh(rg, rockMat, 2200); n = 0; for (let k = 0; k < 24000 && n < 2200; k++) { const [x, z] = spot(4.5, 45), s = 0.18 + rnd() ** 4 * 2.4; if (roadD(x, z) < 3.8 + s || z > 190 || H(x, z) < 40 + rnd() * 160 || OPEN || (FINE && FINE.inside(x, z))) continue; rocks.setMatrixAt(n++, m4.compose(new V3(x, H(x, z) - s * 0.25, z), q.setFromEuler(new THREE.Euler(rnd(), rnd() * 6, rnd())), new V3(s, s, s))); }
  rocks.count = n; rocks.castShadow = rocks.receiveShadow = true; rocks.frustumCulled = false; scene.add(rocks);
  return { step(cam, ahead, above) { U.uC.value.copy(cam).addScaledVector(ahead, 0); for (const m of meshes) m.visible = !above; for (const p of parts) p.visible = !above && p.userData.c.distanceToSquared(cam) < 3600; } };
})();

/* ---------- the test hill's stones and scrub: scanned rocks, thickest on the scree, and low wiry bushes on the turf between ---------- */
const litter = !FINE ? { step() {} } : await (async () => {
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js'), gl = new GLTFLoader(), [near, far, bush] = await Promise.all(['stones.glb', 'stones-far.glb', ...(OPEN ? [] : ['scrub.glb'])].map(f => gl.loadAsync(FINE.at(f))));
  const meshes = g => { const o = []; g.scene.updateMatrixWorld(true); for (const n of g.scene.children) { const L = []; n.traverse(m => { if (m.isMesh) L.push(m); }); if (L.length) o.push(L); } return o; };
  const nearK = meshes(near), farK = meshes(far), bushK = bush ? meshes(bush) : [], S = [], B = [], m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), e = new THREE.Euler(), up = new V3(0, 1, 0), nn = new V3(); seed = 909;
  const rockLook = m => { m = m.clone(); m.roughness = 1; m.metalness = 0; m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(.35, .45, .2))), diffuseColor.rgb, .45) * 1.55;'); }; return m; };
  const foot = (x, z) => H(x, z) + 0.38 * sstep(FLAT + 0.4, FLAT - 0.4, roadD(x, z));                 // (beside the track the turf lies on the track's own edge, a little above the hill)
  const lean = (x, z, k) => { nn.set(H(x - 1, z) - H(x + 1, z), 2, H(x, z - 1) - H(x, z + 1)).normalize().lerp(up, 1 - k).normalize(); return q2.setFromUnitVectors(up, nn); };
  // stones: a few great blocks, many small ones. They gather where the scree lies, below the crags, and where the hill meets the track
  const from = OPEN ? 0 : 1350, to = OPEN ? R.LEN : 4350, many = OPEN ? 2.4 : 1;
  // away from the carved hill nothing has been worked out about the ground, so stones lie in drifts, more of them higher up and on steeper ground
  const cover = (x, z) => { if (FINE.inside(x, z)) return FINE.cover(x, z); const y = H(x, z), sl = slopeAt(x, z); return [sstep(0.8, 1.15, sl), sstep(0.5, 0.64, fbm(x / 28 + 70, z / 28 + 12, 3)) * sstep(20, 100, y) * (0.45 + 0.55 * sstep(0.25, 0.6, sl)), 0]; };
  const skip = (x, z, d) => !FINE.inside(x, z) && (!OPEN || (z > 190 && d > 14));
  for (let n = 0; n < 420000 * many && S.length < 26000 * many; n++) { const f = frameAt(from + rnd() * (to - from)), sd = rnd() < 0.5 ? -1 : 1, d = 2.3 + rnd() ** 2.2 * 85, x = f.p.x + f.r.x * d * sd, z = f.p.z + f.r.z * d * sd; if (skip(x, z, d)) continue; const rd = roadD(x, z), [ro, sc, ru] = cover(x, z);
    const verge = sstep(9, 3, rd) * 0.42 * (OPEN ? mix(0.3, 1, sstep(12, 60, H(x, z))) : 1), p = Math.min(1, sc * 0.9 + ru * 0.12 + ro * 0.1 + verge + 0.05), clus = sstep(0.36, 0.62, fbm(x / 5 + 7, z / 5, 2)); if (rnd() > p * (0.25 + clus)) continue;
    let s = 0.05 + 0.1 * rnd() + rnd() ** 7 * 1.0 + (rnd() < 0.02 && rd > 8 ? 0.6 + rnd() ** 2 * 2.4 : 0); s = Math.min(s, Math.max(0.045, (rd - 2.3) * 0.36)); if (rd < 2.4 + s * 0.9) continue;
    const l = 0.72 + rnd() * 0.5, w = 0.95 + rnd() * 0.12; m4.compose(new V3(x, foot(x, z) - s * (0.08 + 0.14 * rnd()), z), lean(x, z, 0.8).clone().multiply(q.setFromEuler(e.set((rnd() - 0.5) * 0.9, rnd() * 6.283, (rnd() - 0.5) * 0.9))), new V3(s * (0.8 + rnd() * 0.5), s * (0.75 + rnd() * 0.5), s * (0.8 + rnd() * 0.5)));
    S.push({ x, y: H(x, z), z, s, k: rnd() * nearK.length | 0, m: m4.elements.slice(), c: [l * w, l, l / w] }); }
  for (let n = 0; !OPEN && n < 160000 && B.length < 5200; n++) { const f = frameAt(from + rnd() * (to - from)), sd = rnd() < 0.5 ? -1 : 1, d = 3.2 + rnd() ** 2 * 50, x = f.p.x + f.r.x * d * sd, z = f.p.z + f.r.z * d * sd; if (skip(x, z, d) || roadD(x, z) < 3.3) continue; const [ro, sc] = cover(x, z), y = H(x, z);
    if (rnd() > sstep(0.4, 0.56, fbm(x / 11 + 31, z / 11 + 4, 3)) * (1 - sc) * (1 - ro * 0.7) * (1 - 0.6 * sstep(230, 290, y))) continue; const s = 0.95 + rnd() * 1.15, l = 0.7 + rnd() * 0.5; m4.compose(new V3(x, foot(x, z) - 0.05, z), lean(x, z, 0.5).clone().multiply(q.setFromEuler(e.set(0, rnd() * 6.283, 0))), new V3(s * 1.5, s, s * 1.5)); const red = rnd() < 0.45;
    B.push({ x, y, z, s: 1, k: rnd() * bushK.length | 0, m: m4.elements.slice(), c: red ? [l * 1.5, l * 0.72, l * 0.4] : [l * 1.05, l * 1.1, l * 0.6] }); }
  const mk = (parts, look, n, cast) => parts.map(p => { const im = new THREE.InstancedMesh(p.geometry, look(p.material), n); im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.castShadow = cast; im.receiveShadow = true; im.frustumCulled = false; im.count = 0; scene.add(im); return im; });
  const bushLook = m => { m = m.clone(); m.transparent = false; m.alphaTest = 0.4; m.alphaToCoverage = true; m.side = THREE.DoubleSide; m.roughness = 1; m.metalness = 0; return m; };
  const nI = nearK.map(p => mk(p, rockLook, 260, true)), fI = farK.map(p => mk(p, rockLook, 2600, true)), bI = bushK.map(p => mk(p, bushLook, 260, true)), was = new V3(1e9, 0, 0);
  const fill = (ims, n, t) => { for (const im of ims) { im.instanceMatrix.array.set(t.m, n * 16); im.instanceColor.array.set(t.c, n * 3); } }, done = (sets, cnt) => sets.forEach((ims, k) => ims.forEach(im => { im.count = cnt[k]; im.instanceMatrix.needsUpdate = im.instanceColor.needsUpdate = true; }));
  console.info('test hill:', S.length, 'stones,', B.length, 'bushes');
  return { step(cam, above) { for (const g of [nI, fI, bI]) for (const ims of g) for (const im of ims) im.visible = !above; if (above || was.distanceToSquared(cam) < 4) return; was.copy(cam); const a = nI.map(() => 0), b = fI.map(() => 0), c = bI.map(() => 0);
    for (const t of S) { const d = Math.hypot(t.x - cam.x, t.y - cam.y, t.z - cam.z); if (d > 40 + t.s * 260) continue; if (d < 5 + t.s * 34 && a[t.k] < 260) fill(nI[t.k], a[t.k]++, t); else if (b[t.k] < 2600) fill(fI[t.k], b[t.k]++, t); }
    for (const t of B) { const d = Math.hypot(t.x - cam.x, t.y - cam.y, t.z - cam.z); if (d < 60 && c[t.k] < 260) fill(bI[t.k], c[t.k]++, t); } done(nI, a); done(fI, b); done(bI, c); } };
})();

const village = WINTER ? (await import('./alpine-village.js?v=3')).buildVillage({ THREE, scene, camera, renderer, R, frameAt, H, VIL, LAMPS, T, loader, canvas2d, ctex, vnoise, fbm, sstep, mix, hash, tN, NOISE_GL, GROUND_GL, time: skyU.uTime, WALLON, RAILS, STEADS, SNOW_GL, snowU, snowLit }) : null;

/* ---------- spindrift: loose grains skipping downwind, close to the ground, bunched into the same ribbons the ground shows ---------- */
const drift = WINTER ? (() => {
  const n = 9000, W = 30, g = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1)), a = new Float32Array(n * 4), home = new Float32Array(n * 3), wx = 0.916, wz = 0.401;
  for (let i = 0; i < n; i++) { home[i * 3] = Math.random() * W; home[i * 3 + 1] = Math.random() * W; home[i * 3 + 2] = 0.9 + Math.random() * 0.5; a[i * 4 + 3] = Math.random(); }
  const at = new THREE.InstancedBufferAttribute(a, 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute('aP', at); g.instanceCount = n;
  const lp = village.pool.map(() => new THREE.Vector4()), U = { tN, ...snowU, uT: skyU.uTime, uV: { value: new V3() }, uMid: { value: new THREE.Vector2() }, uL: { value: lp } };
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: U,
    vertexShader: `attribute vec4 aP; uniform float uT; uniform vec3 uV; uniform vec2 uMid; uniform vec4 uL[${lp.length}]; varying vec2 vQ; varying vec3 vC; varying float vA; ${NOISE_GL}${SNOW_GL.split('  // each crystal')[0]}
      void main(){ vQ = position.xy * 2.; float r = aP.w, r2 = fract(r * 91.7), low = -log(1. - .95 * r2), thick = ribbon(aP.xz);
        vec3 w = aP.xyz; w.y += .015 + low * .085 * (.35 + abs(sin(uT * (4. + 5. * r) + r * 60.))) * (.5 + .7 * uWind);
        float d = distance(w, cameraPosition); vec2 e = abs(aP.xz - uMid) / ${(W / 2).toFixed(1)}; vA = step(fract(r * 13.3), thick * uWind * 1.3) * smoothstep(1., .75, max(e.x, e.y)) * smoothstep(.7, 1.8, d) * (.5 + .5 * fract(r * 37.));
        if (vA <= .001) { gl_Position = vec4(2., 2., 2., 1.); return; }
        vC = vec3(.46, .56, .82); for (int i = 0; i < ${lp.length}; i++) { vec3 l = uL[i].xyz - w; float q = dot(l, l); vC += vec3(1., .53, .2) * uL[i].w * .3 / (q + 1.5) * smoothstep(576., 0., q); }
        vec4 A = viewMatrix * vec4(w, 1.); vec3 vel = (viewMatrix * vec4(vec3(WAY.x, 0., WAY.y) * (3. + 5. * uWind) - uV, 0.)).xyz * .024; float sz = max(.0022 + .003 * r2, -A.z * .0007), len = length(vel.xy); vec2 dir = len > 1e-4 ? vel.xy / len : vec2(1., 0.);
        vA *= mix(1., .5, smoothstep(sz, sz * 20., len)); A.xy += dir * position.x * (len + sz * 2.) + vec2(-dir.y, dir.x) * position.y * sz * 2.2; gl_Position = projectionMatrix * A; }`,
    fragmentShader: `varying vec2 vQ; varying vec3 vC; varying float vA; void main(){ gl_FragColor = vec4(vC, smoothstep(1., .15, dot(vQ, vQ)) * vA); }` }));
  m.frustumCulled = false; m.renderOrder = 4; scene.add(m); const fwd = new V3();
  return { step(dt, cam, speed) {
    // sheltered down in the village and the woods, blowing hard over the top, and always in gusts
    const t = skyU.uTime.value, gust = 0.62 + 0.38 * Math.sin(t * 0.43 + 1.3 * Math.sin(t * 0.17)), k = mix(0.16, 1, sstep(25, 215, cam.position.y)) * gust; uWind.value += (k - uWind.value) * Math.min(1, dt * 1.2); const v = 3 + 5 * uWind.value; uBlow.value += v * dt;
    cam.getWorldDirection(fwd); U.uV.value.copy(fwd).multiplyScalar(speed); const l = Math.hypot(fwd.x, fwd.z) || 1, mx = cam.position.x + fwd.x / l * 11, mz = cam.position.z + fwd.z / l * 11, x0 = mx - W / 2, z0 = mz - W / 2; U.uMid.value.set(mx, mz);
    for (let i = 0, j = 0, h = 0; i < n; i++, j += 4, h += 3) { const go = uBlow.value * home[h + 2]; let x = (home[h] + go * wx - x0) % W, z = (home[h + 1] + go * wz - z0) % W; if (x < 0) x += W; if (z < 0) z += W; x += x0; z += z0; a[j] = x; a[j + 2] = z; a[j + 1] = H(x, z) + 0.3 * sstep(4.4, 3.2, roadD(x, z)); }
    at.needsUpdate = true; village.pool.forEach((p, i) => lp[i].set(p.position.x, p.position.y, p.position.z, p.intensity)); } };
})() : null;

/* ---------- the film look: haze and rays, glow, and the lens ---------- */
const composer = new EffectComposer(renderer);
const size2 = renderer.getDrawingBufferSize(new THREE.Vector2()), film = new THREE.WebGLRenderTarget(size2.x, size2.y, { type: THREE.HalfFloatType, samples: 4 });
film.depthTexture = new THREE.DepthTexture(size2.x, size2.y, THREE.UnsignedIntType);
// Contact shadows and lit mist, worked out together at half size from the finished picture's depth and the sun's shadow map.
// Red: how open each spot is to the sky, so the foot of a wall, the inside of a tree and the roots of the grass go dark.
// Green: how much sunlit mist lies between here and there. It walks out along the line of sight and asks at each step whether the sun gets
// there or a tree is in the way, which is what makes shafts. Blue: the distance, so it can be enlarged without smudging over edges.
const half = new THREE.WebGLRenderTarget(size2.x >> 1, size2.y >> 1, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
const airMat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false,
  uniforms: { tDepth: { value: film.depthTexture }, tSun: { value: null }, uSunM: { value: new THREE.Matrix4() }, uInvProj: { value: new THREE.Matrix4() }, uProj: { value: new THREE.Matrix4() }, uCamWorld: { value: new THREE.Matrix4() }, uSun: { value: SUN }, uNear: { value: 0.3 }, uFar: { value: 16000 }, uRes: { value: new THREE.Vector2() }, uAO: { value: 1 }, uAir: { value: 1 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 1., 1.); }`,
  fragmentShader: `#include <packing>
    uniform sampler2D tDepth, tSun; uniform mat4 uSunM, uInvProj, uProj, uCamWorld; uniform vec3 uSun; uniform float uNear, uFar, uAO, uAir; uniform vec2 uRes; varying vec2 vUv;
    vec3 at(vec2 uv){ vec2 F = vec2(textureSize(tDepth, 0)); uv = (floor(uv * F + .25) + .5) / F;      // the middle of a pixel: on the line between two, rounding picks one or the other and smooth snow shows a grid
      float d = texture2D(tDepth, uv).x, z = -perspectiveDepthToViewZ(d, uNear, uFar); vec4 v = uInvProj * vec4(uv * 2. - 1., 1., 1.); vec3 q = v.xyz / v.w; return q * (z / -q.z); }
    void main(){
      vec3 P = at(vUv); float z = -P.z, n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))), open = 1., lit = 0.;
      if (uAO > 0. && z < 160. && z > .9) {
        vec2 e = 1. / uRes; vec3 l = P - at(vUv - vec2(e.x, 0.)), rr = at(vUv + vec2(e.x, 0.)) - P, b = P - at(vUv - vec2(0., e.y)), u = at(vUv + vec2(0., e.y)) - P;
        vec3 N = normalize(cross(abs(l.z) < abs(rr.z) ? l : rr, abs(b.z) < abs(u.z) ? b : u)); if (dot(N, P) > 0.) N = -N;
        float R = 1.1 + z * .03, px = R * uProj[1][1] * .5 / z, sum = 0.; px = min(px, .16);
        for (int i = 0; i < 12; i++) { float f = (float(i) + n) / 12., an = (float(i) * 2.39996 + n * 6.2832); vec2 o = vec2(cos(an) * uRes.y / uRes.x, sin(an)) * px * f * f + e * 1.5 * vec2(cos(an), sin(an));
          vec3 v = at(vUv + o) - P; float vv = dot(v, v), vn = dot(v, N) - .012 * z * .25 - .015; sum += max(vn, 0.) / (vv + .03 * R) * max(0., 1. - vv / (R * R)); }
        open = clamp(1.22 - sum / 12. * 2.1 * R, 0., 1.); open = mix(open, 1., smoothstep(90., 160., z));
      }
      if (uAir > 0.) {
        vec3 d = mat3(uCamWorld) * P, c0 = uCamWorld[3].xyz; float L = length(d), far = min(L, 85.); d /= L; float st = far / 22.;
        for (int i = 0; i < 22; i++) { float tt = (float(i) + n) * st; vec3 w = c0 + d * tt; vec4 sc = uSunM * vec4(w, 1.); float ln = ${SHADE_Y.toFixed(1)} + 9. * sin(w.x * .011 + 1.) + 5. * sin(w.x * .031) + .05 * w.z, v = smoothstep(ln - 5., ln + 5., w.y);
          if (v > 0. && sc.x > 0. && sc.x < 1. && sc.y > 0. && sc.y < 1.) v *= step(sc.z - .0012, unpackRGBAToDepth(texture2D(tSun, sc.xy)));
          lit += v * st; }
        lit = pow(lit / far, 2.) * (1. - exp(-far / 22.));
      }
      gl_FragColor = vec4(open, lit, min(z, 60000.), 1.);
    }` });
const airQuad = new FullScreenQuad(airMat);
const atmos = new ShaderPass({
  uniforms: { tScene: { value: film.texture }, tDepth: { value: film.depthTexture }, uInvProj: { value: new THREE.Matrix4() }, uCamWorld: { value: new THREE.Matrix4() }, uSun: { value: SUN }, uSunUV: { value: new THREE.Vector2() }, uSunOn: { value: 1 }, uNear: { value: camera.near }, uFar: { value: camera.far }, uRays: { value: 1 }, uCamY: { value: 0 }, uMist: { value: 1 }, tAir: { value: null }, uARes: { value: new THREE.Vector2() }, uAO: { value: 1 }, uAir: { value: 1 }, uHaze: { value: WINTER ? new V3(0.12, 0.19, 0.35) : new V3(0.46, 0.46, 0.62) }, uHazeSun: { value: WINTER ? new V3(0.15, 0.22, 0.38) : new V3(1.15, 0.68, 0.36) } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
  fragmentShader: `#include <packing>
    uniform sampler2D tScene, tDepth; uniform mat4 uInvProj, uCamWorld; uniform vec3 uSun; uniform vec2 uSunUV; uniform float uSunOn, uNear, uFar, uRays; uniform vec3 uHaze, uHazeSun; uniform float uCamY, uMist, uAO, uAir; uniform sampler2D tAir; uniform vec2 uARes; varying vec2 vUv;
    void main(){
      vec4 c = texture2D(tScene, vUv); float dp = texture2D(tDepth, vUv).x;
      if (!(dot(c.rgb, vec3(1.)) < 1e5)) c.rgb = vec3(0.); if (dp < 1.) c.rgb = min(c.rgb, vec3(14.));      // a lone glint off a wet stone can come out thousands of times too bright, and the glow would spread it into a square
      vec4 v = uInvProj * vec4(vUv * 2. - 1., 1., 1.); vec3 dv = v.xyz / v.w, dw = normalize(mat3(uCamWorld) * dv);
      float s = max(dot(dw, uSun), 0.);
      // the half-size pass, enlarged: an average of the sixteen around, counting only those at the same distance
      float zz = -perspectiveDepthToViewZ(dp, uNear, uFar); vec2 ar = vec2(0.); float aw = 0.; vec2 b0 = (floor(vUv * uARes - .5) + .5) / uARes;
      for (int i = -1; i < 3; i++) for (int j = -1; j < 3; j++) { vec3 a = texture2D(tAir, b0 + vec2(i, j) / uARes).rgb; float w = exp(-abs(a.b - zz) / (.04 * zz + .05)) + 1e-4; ar += a.rg * w; aw += w; } ar /= aw;
      { float sunny = smoothstep(.5, 2.2, dot(c.rgb, vec3(.3, .55, .15))); c.rgb *= mix(vec3(1.), mix(vec3(.16, .13, .15), vec3(1.), ar.r), uAO * (1. - .45 * sunny)); }        // in full sun the dark corners matter less
      if (dp < 1.) {                                                    // clear mountain air, blue with distance, that thickens with distance and glows towards the sun
        float z = -perspectiveDepthToViewZ(dp, uNear, uFar), dist = z * length(dv) / max(-dv.z, 1e-4);
        float amt = (1. - exp(-dist * ${WINTER ? '0.0011' : '0.00014'} * (.4 + .6 * uMist))) * ${WINTER ? '(0.3 + 0.7 * exp(-max(dw.y, 0.) * 5.))' : '(0.55 + 0.45 * exp(-max(dw.y, 0.) * 6.))'};
        // and mist lying on the valley floor: added up along the line of sight
        float y0 = uCamY, y1 = uCamY + dw.y * dist, k = 34., dy = y1 - y0, air = abs(dy) > .5 ? k * (exp(-max(y0, 0.) / k) - exp(-max(y1, 0.) / k)) / dy : exp(-max(y0, 0.) / k);
        float mist = 1. - exp(-max(dist - 60., 0.) * .0012 * uMist * max(air, 0.)); c.rgb = mix(c.rgb, mix(${WINTER ? 'uHaze' : 'vec3(.56, .54, .66)'}, uHazeSun, pow(s, 4.) * .85), mist * ${WINTER ? '.35' : '.9'});
        vec3 hz = mix(uHaze, uHazeSun, pow(s, 8.));
        c.rgb = mix(c.rgb, hz, clamp(amt, 0., .92));
        ${WINTER ? '//' : ''} c.rgb += vec3(1.2, 0.66, 0.28) * pow(s, 14.) * min(dist / 250., 1.) * .16 * mix(1., .25 + .9 * ar.g, uAir);     // the air between you and the sun is lit
      }
      { float g = .55, ph = (1. - g * g) / pow(1. + g * g - 2. * g * s, 1.5) * .085, th = (.4 + .75 * exp(-max(uCamY - 60., 0.) / 90.)) * (dp < 1. ? 1. : .1) * smoothstep(-.2, .75, s), b = ar.g / (1. + 2.6 * ar.g); c.rgb *= 1. - .22 * uAir * b * th; c.rgb += uAir * b * ph * th * vec3(2.35, 1.3, .6); }          // the sunlit mist itself, brightest looking towards the sun
      // rays: walk towards the sun on screen, counting the open sky along the way, so light falls between the trunks
      vec2 dlt = (vUv - uSunUV) / 32. * .85; vec2 p = vUv; float acc = 0., wt = 1.;
      for (int i = 0; i < 32; i++) { p -= dlt; float sk = step(.99999, texture2D(tDepth, p).x); vec3 sc = texture2D(tScene, p).rgb; acc += sk * wt * smoothstep(1.2, 4., dot(sc, vec3(.3, .55, .15))); wt *= .94; }
      c.rgb += vec3(1.0, 0.6, 0.3) * acc / 32. * .6 * uSunOn * uRays * smoothstep(0., .25, s + .1);
      gl_FragColor = c;
    }`
});
atmos.uniforms.tScene.value = film.texture; atmos.uniforms.tDepth.value = film.depthTexture; atmos.uniforms.tAir.value = half.texture; composer.addPass(atmos);
if (WINTER) { atmos.uniforms.uAir.value = 0; atmos.uniforms.uRays.value = 0; }
// the far background a touch out of focus, as through a camera; what is near stays sharp, and nothing near bleeds into it
const soft = new ShaderPass({ uniforms: { tDiffuse: { value: null }, tDepth: { value: film.depthTexture }, uPx: { value: new THREE.Vector2() }, uR: { value: +(new URLSearchParams(location.search).get('blur') ?? 1.3) }, uNear: { value: camera.near }, uFar: { value: camera.far } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
  fragmentShader: `#include <packing>
    uniform sampler2D tDiffuse, tDepth; uniform vec2 uPx; uniform float uR, uNear, uFar; varying vec2 vUv;
    float blurAt(vec2 u){ float z = -perspectiveDepthToViewZ(texture2D(tDepth, u).x, uNear, uFar); return smoothstep(18., 140., z); }
    void main(){ float k = blurAt(vUv); vec4 c = texture2D(tDiffuse, vUv); float w = 1.; if (k > .02) for (int i = 0; i < 9; i++) { float f = sqrt((float(i) + .5) / 9.), a = float(i) * 2.39996; vec2 u = vUv + vec2(cos(a), sin(a)) * f * uR * k * uPx; float g = blurAt(u); g = min(1., g / max(k, .01)); c.rgb += min(texture2D(tDiffuse, u).rgb, vec3(6.)) * g; w += g; } gl_FragColor = vec4(c.rgb / w, c.a); }` });
soft.uniforms.tDepth.value = film.depthTexture; soft.enabled = !WINTER && soft.uniforms.uR.value > 0; composer.addPass(soft);
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), WINTER ? 0.42 : 0.35, WINTER ? 0.75 : 0.6, WINTER ? 1.0 : 2.4); composer.addPass(bloom);
const lens = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uRes: { value: new THREE.Vector2(innerWidth, innerHeight) }, uOn: { value: 1 }, uTime: { value: 0 }, uSpeed: { value: 0 }, uSunUV: { value: new THREE.Vector2() }, uSunOn: { value: 1 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 uRes, uSunUV; uniform float uOn, uTime, uSpeed, uSunOn; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){
      vec2 uv = vUv, cc = uv - .5;
      // speed: the edges of the picture smear outwards a little, as the eye does on a fast descent
      // (a very slight smear at the very edges, and a hint of colour fringing in the corners, both taken from the same samples so they agree)
      vec3 c = vec3(0.); float k = uSpeed * .00035 * smoothstep(.3, .8, length(cc * vec2(1.6, 1.))), ab = uOn > .5 ? dot(cc, cc) * .0025 : 0.;
      for (int i = 0; i < 6; i++) { vec2 q = uv - cc * k * float(i); c += vec3(texture2D(tDiffuse, q - cc * ab).r, texture2D(tDiffuse, q).g, texture2D(tDiffuse, q + cc * ab).b); } c /= 6.;
      if (uOn > .5) {
        // a few soft ghosts of the sun, mirrored through the middle
        vec2 g = 1. - uSunUV; for (int i = 1; i <= 3; i++) { vec2 gp = mix(uSunUV, g, float(i) * .33); float r = length((uv - gp) * vec2(uRes.x / uRes.y, 1.)); c += vec3(0.5, 0.65, 1.) * .02 * smoothstep(.06 + .02 * float(i), .0, r) * uSunOn; }
        c *= 1. - .4 * smoothstep(.5, 1.1, length(cc * vec2(1.25, 1.)));                         // vignette
        c += (h(uv * uRes + uTime * 61.) - .5) * .016;                                               // grain
      }
      gl_FragColor = vec4(c, 1.);
    }`
});
composer.addPass(lens);
composer.addPass(new OutputPass());

/* ---------- each frame, called after the camera has been placed ---------- */
const look = new V3(), sunScr = new V3(), SL = new THREE.Matrix4().lookAt(SUN, new V3(), new V3(0, 1, 0)), SLi = SL.clone().invert(), tgt = new V3(); let expo = null;
function step(dt, lap = 0, speed = 0, above = false) {
  skyU.uTime.value += dt; camera.updateMatrixWorld(); camera.getWorldDirection(look); const y = camera.position.y - 1.5, lit = above ? 1 : sstep(SHADE_Y - 14, SHADE_Y + 16, y);
  if (village) { village.step(dt, camera, speed); drift.step(dt, camera, speed); } const want = WINTER ? 1.25 : above ? 1.5 : mix(1.4, 0.9, lit); expo = expo === null ? want : expo + (want - expo) * Math.min(1, dt * 1.5); renderer.toneMappingExposure = expo;               // the eye opens up in the shade of the valley
  // the shadow map follows along, moved in whole texels so the shadows don't shimmer
  tgt.copy(camera.position).addScaledVector(look, above ? 700 : 45).applyMatrix4(SLi); const tx = 180 / 2048; tgt.x = Math.round(tgt.x / tx) * tx; tgt.y = Math.round(tgt.y / tx) * tx; tgt.applyMatrix4(SL);
  sun.target.position.copy(tgt); sun.position.copy(tgt).addScaledVector(SUN, 350); sun.target.updateMatrixWorld();
  sunV.value.copy(SUN).transformDirection(camera.matrixWorldInverse); sunAmt.value = WINTER ? 0 : lit;
  sunScr.copy(camera.position).addScaledVector(SUN, 5000).project(camera); const on = sunScr.z < 1 ? sstep(1.4, 0.9, Math.max(Math.abs(sunScr.x), Math.abs(sunScr.y))) : 0, A = atmos.uniforms, E = lens.uniforms;
  A.uSunUV.value.set(sunScr.x * 0.5 + 0.5, sunScr.y * 0.5 + 0.5); E.uSunUV.value.copy(A.uSunUV.value); A.uSunOn.value = E.uSunOn.value = WINTER ? 0 : on;
  A.uInvProj.value.copy(camera.projectionMatrixInverse); A.uCamWorld.value.copy(camera.matrixWorld); A.uCamY.value = camera.position.y; A.uMist.value = above ? 0.12 : OPEN ? 1.7 : 1; A.uNear.value = camera.near; A.uFar.value = camera.far;
  E.uTime.value = performance.now() / 1000; E.uSpeed.value = above ? 0 : speed;
  sky.position.copy(camera.position); trees.sort(camera.position, look, above); grass.step(camera.position, look, above); litter.step(camera.position, above);
}
let beat = 0; renderer.shadowMap.autoUpdate = false;
const render = () => { pace(); if (WINTER || ++beat % 2) renderer.shadowMap.needsUpdate = true;      // the shadows are redrawn on every other picture
  renderer.setRenderTarget(film); renderer.render(scene, camera);
  const U = airMat.uniforms, A = atmos.uniforms; U.tSun.value = sun.shadow.map && sun.shadow.map.texture; U.uSunM.value.copy(sun.shadow.matrix); U.uInvProj.value.copy(camera.projectionMatrixInverse); U.uProj.value.copy(camera.projectionMatrix); U.uCamWorld.value.copy(camera.matrixWorld); U.uNear.value = camera.near; U.uFar.value = camera.far;
  U.uRes.value.set(half.width, half.height); A.uARes.value.set(half.width, half.height); U.uAO.value = A.uAO.value; U.uAir.value = A.uAir.value; renderer.setRenderTarget(half); airQuad.render(renderer); renderer.setRenderTarget(null); composer.render(); };
const softPx = () => soft.uniforms.uPx.value.set(innerHeight / innerWidth / 900, 1 / 900); softPx();      // (its size is a share of the picture's height, so it looks alike on every screen)
// when the computer can't keep up, draw a slightly smaller picture rather than a jerky one
let fine_ = 1, slow = 0, seen = 0, last = 0;
const pace = () => { const t = performance.now(), d = t - last; last = t; if (d > 250) { slow = seen = 0; return; } seen += d; slow++; if (seen < 2000) return; const ms = seen / slow; slow = seen = 0; if (ms > 19 && fine_ > 0.65) { fine_ = Math.max(0.65, fine_ - 0.12); resize(); } };
const resize = () => { renderer.setPixelRatio(Math.min(devicePixelRatio, 1.25) * fine_); renderer.setSize(innerWidth, innerHeight); composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(innerWidth, innerHeight); renderer.getDrawingBufferSize(size2); film.setSize(size2.x, size2.y); half.setSize(size2.x >> 1, size2.y >> 1); lens.uniforms.uRes.value.set(innerWidth, innerHeight); softPx(); };
// the track for the game to ride: a point every 4 m
const road = []; for (let i = 0; i < R.n; i += 4) road.push([R.X[i], R.Y[i] + 0.06, R.Z[i]]);
return { road, wind: uWind, fire: village && village.fire, LEN: R.LEN, view: R.view, hair: R.hair, air: atmos.uniforms, R, ALT, BENDS, H, lens, step, render, resize };
}
