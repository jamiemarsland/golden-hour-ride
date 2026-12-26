// The downhill challenge: a world for Golden Hour Ride, made with the world kit (version 1).
// A start by a loch, a climb with hairpins to a high pass, then about 6.5 km down: hairpins on the open mountainside, fast bends
// through a dark pinewood, and a run along a glen to the line. Built from the Highland journey's world, on a road of its own.
// Photo-scanned textures of stone, bark, tarmac and grass are in the textures folder (CC0, Poly Haven).
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { Water } from 'three/addons/objects/Water.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const name = 'Downhill challenge';

const SUN = new THREE.Vector3(-0.78, 0.085, 0.62).normalize();          // low in the west-south-west: over the sea at the end of the road
export const look = { sun: SUN.toArray(), sunColour: '#ffb27a', sunStrength: 0.85, sky: '#b9b4cc', ground: '#5a4838', fog: '#b8a2a8', fogDensity: 0.0003, sounds: 'pines' };

/* ---------- noise that comes out the same in JavaScript and in the shaders, so plants grow where the ground says they should ---------- */
const mix32 = x => { x = (x ^ (x >>> 16)) >>> 0; x = Math.imul(x, 0x7feb352d) >>> 0; x = (x ^ (x >>> 15)) >>> 0; x = Math.imul(x, 0x846ca68b) >>> 0; return (x ^ (x >>> 16)) >>> 0; };
const h2 = (x, y) => mix32((Math.imul(x | 0, 1597334677) ^ Math.imul(y | 0, 3812015801)) >>> 0) / 4294967295;
const vnoise = (x, y) => { const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = h2(ix, iy), b = h2(ix + 1, iy), c = h2(ix, iy + 1), d = h2(ix + 1, iy + 1); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; };
const fbm = (x, y, o = 4) => { let s = 0, a = 0.5, f = 1; for (let i = 0; i < o; i++) { s += a * vnoise(x * f, y * f); f *= 2.03; a *= 0.5; } return s / (1 - Math.pow(0.5, o)); };
// where heather and bracken grow (the shader below asks the same questions, so the plants and the ground agree)
const heatherAt = (x, z) => THREE.MathUtils.smoothstep(fbm(x / 70 + 3.1, z / 70 + 3.1), 0.48, 0.64);
const brackenAt = (x, z) => THREE.MathUtils.smoothstep(fbm(x / 45 + 17, z / 45 + 17), 0.56, 0.70) * (1 - heatherAt(x, z));
const strawAt = (x, z) => THREE.MathUtils.smoothstep(fbm(x / 22, z / 22), 0.3, 0.7);
const GLSL_NOISE = /* glsl */`
  uint mix32(uint x) { x ^= x >> 16; x *= 0x7feb352du; x ^= x >> 15; x *= 0x846ca68bu; x ^= x >> 16; return x; }
  float h2(int x, int y) { return float(mix32(uint(x) * 1597334677u ^ uint(y) * 3812015801u)) / 4294967295.0; }
  float vnoise(vec2 p) { vec2 i = floor(p), f = p - i, u = f * f * (3.0 - 2.0 * f); int x = int(i.x), y = int(i.y);
    float a = h2(x, y), b = h2(x + 1, y), c = h2(x, y + 1), d = h2(x + 1, y + 1); return a + (b - a) * u.x + (c - a) * u.y + (a - b - c + d) * u.x * u.y; }
  float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * vnoise(p); p *= 2.03; a *= 0.5; } return s / 0.9375; }
  // the land's colours in late autumn: olive and straw-coloured moor grass, dark heather, rusty bracken, grey rock, shingle, snow.
  // hgt is the height above the loch; level is 1 on level ground
  vec3 landColour(vec2 p, float hgt, float level) {
    float heather = smoothstep(0.48, 0.64, fbm(p / 70.0 + 3.1)), bracken = smoothstep(0.56, 0.70, fbm(p / 45.0 + 17.0)) * (1.0 - heather);
    vec3 grass = mix(vec3(0.085, 0.10, 0.035), vec3(0.20, 0.15, 0.065), smoothstep(0.3, 0.7, fbm(p / 22.0)));
    vec3 heath = mix(vec3(0.055, 0.04, 0.032), vec3(0.12, 0.07, 0.085), fbm(p / 6.0 + 4.0));
    vec3 c = mix(grass, heath, heather);
    c = mix(c, vec3(0.13, 0.09, 0.05), bracken * 0.7);
    float d1 = vnoise(p * 0.9), d2 = vnoise(p * 4.3 + 7.0);
    c *= (0.8 + 0.4 * d1) * (0.88 + 0.24 * d2);                                                           // tussocks and hollows, close up
    c = mix(c, mix(vec3(0.16, 0.15, 0.14), vec3(0.30, 0.29, 0.26), vnoise(p / 3.0)), smoothstep(0.86, 0.66, level));      // rock where it is steep
    c = mix(c, vec3(0.17, 0.155, 0.13) * (0.8 + 0.3 * vnoise(p * 2.0)), smoothstep(2.2, 0.8, hgt));                       // a shingle shore
    c = mix(c, vec3(0.80, 0.82, 0.88), smoothstep(640.0, 700.0, hgt + 80.0 * fbm(p / 160.0)) * smoothstep(0.5, 0.8, level)); // snow on the tops
    return c;
  }
`;

/* ---------- the road: a loch, the climb, the pass, and the long way down ---------- */
// heading in radians on the map (0 east, π/2 south); water on the left (-1) or right (1); zone picks the look of the land.
// pins: [from, length] of switchbacks within the stage; twist: how bendy the road is; ease: how the height changes along the stage
const STAGES = [
  { name: 'Loch na Creige', note: 'The start, by the loch', len: 1600, zone: 0, y: [14, 26], h: [0.0, -0.25], wet: -1 },
  { name: 'The climb', note: 'Up to Bealach an Fhuarain', len: 5400, zone: 1, y: [26, 430], h: [-0.45, -0.75], pins: [3000, 2200], ease: 'pow' },
  { name: 'Bealach an Fhuarain', note: 'The summit. Now down', len: 350, zone: 2, y: [430, 426], h: [-0.55, -0.15] },
  { name: 'The descent', note: 'Steering is everything', len: 3400, zone: 1, y: [426, 190], h: [0.0, 0.35], pins: [450, 1500], twist: 1 },
  { name: 'Coille Dhubh', note: 'Fast through the pinewood', len: 3200, zone: 3, y: [190, 58], h: [0.45, 0.85], twist: 0.85, ease: 'cos' },
  { name: 'Gleann na Crìche', note: 'The run to the line', len: 1400, zone: 4, y: [58, 46], h: [0.95, 1.1], river: 1, twist: 0.35 }];
const STEP = 5.5, TOTAL = STAGES.reduce((a, s) => a + s.len, 0), STARTS = STAGES.reduce((a, s, i) => (a.push(i ? a[i - 1] + STAGES[i - 1].len : 0), a), []);
const stageOf = s => { let i = 0; while (i < STAGES.length - 1 && s >= STARTS[i + 1]) i++; return i; };
const ROUTE = (() => {
  const rnd = (() => { let a = 20261225; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; })();
  const wav = Array.from({ length: 6 }, () => [800 + rnd() * 2600, rnd() * 6.28]), tw = Array.from({ length: 3 }, (_, i) => [[300, 190, 130][i] * (0.85 + rnd() * 0.3), rnd() * 6.28]);
  const meander = s => wav.reduce((a, [l, p], i) => a + Math.sin(s / l * 6.283 + p) / (i + 1.5), 0);
  const twisty = s => tw.reduce((a, [l, p], i) => a + Math.sin(s / l * 6.283 + p) * [0.6, 0.42, 0.25][i], 0);       // bends close together, for the descent
  const pts = []; let x = -21000, z = 3000, th = STAGES[0].h[0], legSign = 1, legLeft = 0, turning = 0;
  const hy = s => { const i = stageOf(s), st = STAGES[i], t = (s - STARTS[i]) / st.len;
    const e = st.ease === 'pow' ? Math.pow(t, 1.25) : st.ease === 'cos' ? 0.5 - 0.5 * Math.cos(t * Math.PI) : t;
    const y = st.y[0] + (st.y[1] - st.y[0]) * e, roll = st.zone === 2 ? 5 : st.zone === 1 ? 3 : 4;
    return y + roll * (Math.sin(s / 1900 + 1.3) * 0.6 + Math.sin(s / 730 + 0.4) * 0.4) * Math.min(1, (s - STARTS[i]) / 600, (STARTS[i] + st.len - s) / 600); };
  for (let s = 0; s <= TOTAL; s += STEP) {
    const i = stageOf(s), st = STAGES[i], t = (s - STARTS[i]) / st.len, nx = STAGES[i + 1], blend = nx ? THREE.MathUtils.smoothstep(s, STARTS[i] + st.len - 500, STARTS[i] + st.len + 500) : 0;
    let base = st.h[0] + (st.h[1] - st.h[0]) * t; if (nx) base += (nx.h[0] - base) * blend;
    const inPins = st.pins && s > STARTS[i] + st.pins[0] && s < STARTS[i] + st.pins[0] + st.pins[1], tws = st.twist || 0;
    let want = base + meander(s) * 0.24 + twisty(s) * tws * Math.min(1, (s - STARTS[i]) / 300);
    if (inPins) {                                     // switchbacks: legs across the slope, joined by tight bends
      if (turning > 0) { th += legSign * -2.5 * STEP / 46; turning -= STEP; if (turning <= 0) { legSign = -legSign; legLeft = 150 + rnd() * 80; } }
      else { want = base + legSign * 1.25; th += Math.max(-0.03, Math.min(0.03, want - th)); legLeft -= STEP; if (legLeft <= 0) turning = 46; }
    } else { legLeft = legLeft || 120; const r = tws ? 0.1 : 0.006; th += Math.max(-r, Math.min(r, (want - th) * (tws ? 0.3 : 0.08))); }
    pts.push([x, hy(s), z]); x += Math.cos(th) * STEP; z += Math.sin(th) * STEP; }
  for (let k = 0; k < 3; k++) for (let i = 1; i < pts.length - 1; i++) pts[i][1] = (pts[i - 1][1] + pts[i][1] * 2 + pts[i + 1][1]) / 4;      // no kinks in the climbs
  return pts; })();
export const route = ROUTE;
export const journey = { name: 'Downhill challenge', stages: STAGES.map((s, i) => ({ at: Math.round(STARTS[i] * (ROUTE.length - 1) * STEP / TOTAL), name: s.name, note: s.note, water: s.wet ? (s.wet < 0 ? 'left' : 'right') : s.river ? (s.river > 0 ? 'river-right' : 'river-left') : '' })) };   // water: for the map

export default async function build(kit) {
  const { scene, camera, renderer, road } = kit, rand = kit.random(1979);
  const { lerp, smoothstep: ss, clamp } = THREE.MathUtils, time = { value: 0 }, V = (x, y, z) => new THREE.Vector3(x, y, z);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.toneMappingExposure = 1.2;
  camera.far = 32000; camera.updateProjectionMatrix();
  const NEAR = 1; camera.layers.enable(NEAR);           // small things near the road go on their own layer, which the water's reflection leaves out
  const WATER = 0, sunAng = Math.atan2(SUN.z, SUN.x);

  /* ---------- our own view of the route, for distances (the kit's road has the game's closing stretch in it too) ---------- */
  const RN = ROUTE.length, RX = new Float32Array(RN), RZ = new Float32Array(RN), RY = new Float32Array(RN), RS = new Float32Array(RN);
  ROUTE.forEach(([x, y, z], i) => { RX[i] = x; RY[i] = y; RZ[i] = z; RS[i] = i ? RS[i - 1] + Math.hypot(x - RX[i - 1], z - RZ[i - 1]) : 0; });
  const MYLEN = RS[RN - 1], FIN = road.near(RX[RN - 1], RZ[RN - 1]).s, K = MYLEN / FIN;      // the game's metres and ours differ by a hair
  const zoneAt = sMine => stageOf(sMine * TOTAL / MYLEN);
  // zone settings, blended across the ends of the stages so nothing changes at a line
  const ZP = [
    { amp: 430, rl: 0, rr: 70, wetL: 1, wetR: 0, shore: 16, lochW: 950, D2: 70, heath: 0.3, lush: 0.2, sand: 0.4, forest: 0.1 },      // the sea loch
    { amp: 260, rl: 30, rr: 30, wetL: 0, wetR: 0, shore: 0, lochW: 0, D2: 26, heath: 0.6, lush: 0, sand: 0, forest: 0 },            // the climb
    { amp: 140, rl: 14, rr: 14, wetL: 0, wetR: 0, shore: 0, lochW: 0, D2: 140, heath: 1, lush: 0, sand: 0, forest: 0 },            // the moor
    { amp: 320, rl: 50, rr: 50, wetL: 0, wetR: 0, shore: 0, lochW: 0, D2: 70, heath: 0.2, lush: 0.1, sand: 0, forest: 1 },          // the pinewood
    { amp: 520, rl: 170, rr: 120, wetL: 0, wetR: 0, shore: 0, lochW: 0, D2: 60, heath: 0.3, lush: 0.6, sand: 0, forest: 0.3 },      // the glen
    { amp: 170, rl: 0, rr: 45, wetL: 1, wetR: 0, shore: 30, lochW: 1e6, D2: 70, heath: 0.1, lush: 1, sand: 1, forest: 0 },          // the coast
    { amp: 150, rl: 0, rr: 30, wetL: 1, wetR: 0, shore: 6, lochW: 1e6, D2: 40, heath: 0, lush: 0.6, sand: 0.3, forest: 0 }];       // the harbour
  const zp = sMine => { const t = sMine * TOTAL / MYLEN, i = stageOf(t), a = ZP[STAGES[i].zone], end = STARTS[i] + STAGES[i].len, st = STARTS[i];
    let j = -1, w = 0; if (i < STAGES.length - 1 && t > end - 1200) { j = i + 1; w = ss(t, end - 1200, end + 1200); } else if (i > 0 && t < st + 1200) { j = i - 1; w = 1 - ss(t, st - 1200, st + 1200); }
    if (j < 0 || w <= 0) return a; const b = ZP[STAGES[j].zone], o = {}; for (const k in a) o[k] = a[k] + (b[k] - a[k]) * w; return o; };
  // switchbacks: for each point, the points of the other legs within 220 m (by a grid of the route), so a search along the road finds them too
  const LEG = new Map(); { const C = 110, grid = new Map(), key = (x, z) => Math.floor(x / C) * 100003 + Math.floor(z / C);
    for (let i = 0; i < RN; i += 2) { const k = key(RX[i], RZ[i]); (grid.get(k) || grid.set(k, []).get(k)).push(i); }
    for (let i = 0; i < RN; i += 4) { const found = []; for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) for (const j of grid.get(key(RX[i] + a * C, RZ[i] + b * C)) || [])
        if (Math.abs(j - i) > 120 && (RX[j] - RX[i]) ** 2 + (RZ[j] - RZ[i]) ** 2 < 220 * 220 && !found.some(f => Math.abs(f - j) < 100)) found.push(j);
      if (found.length) LEG.set(i >> 2, found); } }
  const legsOf = i => LEG.get(i >> 2) || LEG.get((i >> 2) - 1) || LEG.get((i >> 2) + 1) || null;
  // the nearest point of the route, searching along it from a guess (fast, since the guess is close), and along any switchback legs beside it
  const nearAt = (x, z, guess, span = 150) => { let bi = guess, bd = 1e18;
    const scan = (g, sp) => { const lo = Math.max(0, g - sp), hi = Math.min(RN - 1, g + sp); for (let i = lo; i <= hi; i += 2) { const d = (RX[i] - x) ** 2 + (RZ[i] - z) ** 2; if (d < bd) { bd = d; bi = i; } } };
    scan(guess, span); for (let pass = 0; pass < 2; pass++) { const L = legsOf(bi); if (!L) break; const was = bi; for (const j of L) scan(j, 70); if (bi === was) break; }
    for (let i = Math.max(0, bi - 2); i <= Math.min(RN - 1, bi + 2); i++) { const d = (RX[i] - x) ** 2 + (RZ[i] - z) ** 2; if (d < bd) { bd = d; bi = i; } }
    const j = Math.min(RN - 1, bi + 1), i0 = j === bi ? bi - 1 : bi, ax = RX[j] - RX[i0], az = RZ[j] - RZ[i0], L = ax * ax + az * az || 1;
    const t = clamp(((x - RX[i0]) * ax + (z - RZ[i0]) * az) / L, 0, 1), px = RX[i0] + ax * t, pz = RZ[i0] + az * t, d = Math.hypot(x - px, z - pz);
    return { i: bi, d, y: RY[i0] + (RY[j] - RY[i0]) * t, s: RS[i0] + (RS[j] - RS[i0]) * t, side: Math.sign((x - px) * -az + (z - pz) * ax) || 1 }; };

  /* ---------- the land far and wide: a coarse map of where the road is, then hills, mountains, the loch and the sea from it ---------- */
  const G = 200, GX0 = -34000, GZ0 = -17000, GW = 360, GH = 285, gi = (i, j) => j * GW + i;
  const gIdx = new Int32Array(GW * GH).fill(-1), gD = new Float32Array(GW * GH).fill(1e9);
  const cx = i => GX0 + (i + 0.5) * G, cz = j => GZ0 + (j + 0.5) * G;
  for (let k = 0; k < RN; k++) { const i = Math.floor((RX[k] - GX0) / G), j = Math.floor((RZ[k] - GZ0) / G), c = gi(i, j), d = Math.hypot(cx(i) - RX[k], cz(j) - RZ[k]); if (d < gD[c]) { gD[c] = d; gIdx[c] = k; } }
  const relax = (i, j, ni, nj) => { if (ni < 0 || nj < 0 || ni >= GW || nj >= GH) return; const k = gIdx[gi(ni, nj)]; if (k < 0) return; const c = gi(i, j), d = Math.hypot(cx(i) - RX[k], cz(j) - RZ[k]); if (d < gD[c]) { gD[c] = d; gIdx[c] = k; } };
  for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) { relax(i, j, i - 1, j); relax(i, j, i - 1, j - 1); relax(i, j, i, j - 1); relax(i, j, i + 1, j - 1); }
  for (let j = GH - 1; j >= 0; j--) for (let i = GW - 1; i >= 0; i--) { relax(i, j, i + 1, j); relax(i, j, i + 1, j + 1); relax(i, j, i, j + 1); relax(i, j, i - 1, j + 1); }
  const ridged = (x, z) => { let s = 0, a = 0.5, f = 1; for (let i = 0; i < 5; i++) { s += a * (1 - Math.abs(vnoise(x * f, z * f) * 2 - 1)) ** 2; f *= 2.1; a *= 0.5; } return s; };
  // the shape of the land to one side of the road, at a distance d: rising hills, or down to water (and a far shore across a loch)
  // (heights relative to the road)
  const sideShape = (z, side, d, roadY, x, zz) => {
    const wet = side < 0 ? z.wetL : z.wetR, rise = (side < 0 ? z.rl : z.rr) * ss(d, 30, 520) * (0.6 + 0.6 * fbm(x / 900, zz / 900 + 3, 3));
    if (wet <= 0.01) return { h: rise, water: false, wet: 0 };
    const shore = z.shore + 26 * fbm(x / 300, zz / 300 + 9, 3), down = lerp(roadY - 0.95, -9 - 22 * ss(d, shore + 150, shore + 1500), ss(d, 9, shore + 32)), across = -6 + Math.max(0, d - z.lochW) * 0.22;
    return { h: lerp(rise, Math.max(down, across) - roadY, wet), water: wet > 0.5, wet }; };
  const gH = new Float32Array(GW * GH), gZ = new Float32Array(GW * GH * 4), gA = new Float32Array(GW * GH);
  for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) { const c = gi(i, j), k = gIdx[c]; if (k < 0) continue; const x = cx(i), z = cz(j), n = nearAt(x, z, k, 6), q = zp(n.s), sh = sideShape(q, n.side, n.d, n.y, x, z);
    gA[c] = q.amp * ss(n.d, 400, 3200) * (sh.wet > 0 ? 1 - sh.wet * (1 - ss(n.d, q.lochW, q.lochW + 1200)) : 1); gH[c] = n.y + sh.h + gA[c] * ridged(x / 3000, z / 3000);
    gZ[c * 4] = q.heath; gZ[c * 4 + 1] = q.lush; gZ[c * 4 + 2] = q.sand; gZ[c * 4 + 3] = q.forest; }
  const blur = (a, n, stride = 1, passes = 2) => { const t = new Float32Array(a.length); for (let p = 0; p < passes; p++) {
    for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) for (let c = 0; c < stride; c++) { let s = 0, w = 0; for (let k = -n; k <= n; k++) { const ii = clamp(i + k, 0, GW - 1); s += a[gi(ii, j) * stride + c]; w++; } t[gi(i, j) * stride + c] = s / w; }
    for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) for (let c = 0; c < stride; c++) { let s = 0, w = 0; for (let k = -n; k <= n; k++) { const jj = clamp(j + k, 0, GH - 1); s += t[gi(i, jj) * stride + c]; w++; } a[gi(i, j) * stride + c] = s / w; } } };
  blur(gH, 1, 1, 2); blur(gZ, 2, 4, 1); blur(gA, 2, 1, 1);
  const bil = (a, x, z, stride = 1, c = 0) => { const fx = clamp((x - GX0) / G - 0.5, 0, GW - 1.001), fz = clamp((z - GZ0) / G - 0.5, 0, GH - 1.001), i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
    const A = a[gi(i, j) * stride + c], B = a[gi(i + 1, j) * stride + c], C = a[gi(i, j + 1) * stride + c], D = a[gi(i + 1, j + 1) * stride + c]; return A + (B - A) * u + (C - A) * v + (A - B - C + D) * u * v; };
  const guessAt = (x, z) => { const i = clamp(Math.floor((x - GX0) / G), 0, GW - 1), j = clamp(Math.floor((z - GZ0) / G), 0, GH - 1); return { k: gIdx[gi(i, j)], d: gD[gi(i, j)] }; };
  const hFar = (x, z) => { const a = bil(gA, x, z); return bil(gH, x, z) + a * 0.32 * (ridged(x / 700 + 5, z / 700) - 0.42) + (fbm(x / 160, z / 160, 3) - 0.5) * 14; };      // (finer ridges on the mountains)
  // near the road: the road's own heights, smoothed over the bends around it (so switchbacks stacked up a slope sit in one hillside)
  const idw = (x, z, k) => { let s = 0, w = 0; const sum = (g, sp) => { const lo = Math.max(0, g - sp), hi = Math.min(RN - 1, g + sp);
      for (let i = lo; i <= hi; i += 3) { const d2 = (RX[i] - x) ** 2 + (RZ[i] - z) ** 2; if (d2 > 90000) continue; const wt = 1 / (d2 + 900); s += RY[i] * wt; w += wt; } };
    sum(k, 120); const L = legsOf(k); if (L) for (const j of L) sum(j, 60); return w ? s / w : RY[k]; };
  const height = (x, z, guess) => {
    const g = guess === undefined ? guessAt(x, z) : { k: guess, d: 0 }; if (g.k < 0 || g.d > 1100) return hFar(x, z);
    const n = nearAt(x, z, g.k), d = n.d; if (d > 800) return hFar(x, z);
    const q = zp(n.s), bed = n.y - 0.95, bump = (fbm(x / 70, z / 70) - 0.5) * 5, sh = sideShape(q, n.side, d, n.y, x, z);
    let near = sh.water ? n.y + sh.h + bump * (1 - ss(d, 12, q.shore + 40)) * ss(d, 12, 30) : lerp(idw(x, z, n.i) - 0.6, n.y - 0.6, sh.wet) + sh.h + bump * ss(d, 12, 40);
    if (STAGES[zoneAt(n.s)].river && n.side > 0) near = Math.min(near, lerp(near, n.y - 4.6, ss(d, 16, 23) * (1 - ss(d, 38, 48))));      // the river's channel in the glen
    const h = sh.water ? lerp(bed, near, ss(d, 12, 13)) : lerp(bed, near, ss(d, 12, q.D2));
    return lerp(h, hFar(x, z), ss(d, 380, 820)); };
  const TAR = 3.0, VERGE = 5.8, BANK = 8.5;
  const vergeY = (roadY, d) => roadY - 0.03 - 0.92 * ss(d, TAR, BANK);
  // height of the ground under a point: the verge near the road, the built tiles (fast) further off, or worked out afresh
  let tileH = null;
  const groundY = (x, z, n) => { n = n || nearAt(x, z, guessAt(x, z).k); if (n.d < BANK) return vergeY(n.y, n.d); const t = tileH && tileH(x, z); return t === null || t === undefined ? height(x, z, n.i) : t; };

  /* ---------- the evening air: warm towards the sun, cool and blue-violet away from it, thicker low down over the water ---------- */
  // (this world has its own copy of three.js, so changing how fog is drawn here changes nothing in the game itself)
  const S2 = new THREE.Vector2(SUN.x, SUN.z).normalize(), f = v => v.toFixed(4);
  THREE.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\n varying float vFogDepth; varying vec3 vFogDir;\n#endif';
  THREE.ShaderChunk.fog_vertex = '#ifdef USE_FOG\n vFogDepth = -mvPosition.z; vFogDir = transpose(mat3(viewMatrix)) * mvPosition.xyz;\n#endif';
  THREE.ShaderChunk.fog_pars_fragment = '#ifdef USE_FOG\n uniform vec3 fogColor; varying float vFogDepth; varying vec3 vFogDir;\n #ifdef FOG_EXP2\n uniform float fogDensity;\n #else\n uniform float fogNear; uniform float fogFar;\n #endif\n#endif';
  THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
    float fDist = length(vFogDir), hc = max(cameraPosition.y - (${f(WATER)}), 0.0), he = max(hc + vFogDir.y, 0.0), dh = he - hc, H = 90.0;
    float low = abs(dh) > 0.5 ? H * (exp(-hc / H) - exp(-he / H)) / dh : exp(-hc / H);                // how much of the way runs through the low haze
    #ifdef FOG_EXP2
      float fOD = fogDensity * fDist * (0.55 + 2.2 * low);
    #else
      float fOD = 0.0004 * fDist;
    #endif
    float fogFactor = 1.0 - exp(-fOD * fOD * 0.5 - fOD * 0.5);
    vec2 fd = normalize(vFogDir.xz + 1e-4); float toward = max(dot(fd, vec2(${f(S2.x)}, ${f(S2.y)})), 0.0);
    vec3 fc = mix(vec3(0.42, 0.42, 0.62), vec3(1.25, 0.82, 0.62), pow(toward, 2.5));                 // blue-violet hills, a rose-gold glow towards the sun
    fc = mix(fc, vec3(1.9, 1.15, 0.72), pow(toward, 14.0));
    gl_FragColor.rgb = mix(gl_FragColor.rgb, fc * fogColor * 2.2, fogFactor);
  #endif`;

  /* ---------- light ---------- */
  const sun = new THREE.DirectionalLight(look.sunColour, 4.2);
  sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.5;
  Object.assign(sun.shadow.camera, { left: -120, right: 120, top: 120, bottom: -120, near: 1, far: 1600 });
  const fill = new THREE.HemisphereLight('#aab0c8', '#5a4630', 1.55);
  scene.add(sun, sun.target, fill);
  scene.fog = new THREE.FogExp2(look.fog, look.fogDensity);

  /* ---------- the sky: a sunset, and a deck of high cloud lit from below ---------- */
  const sky = new Sky(); sky.scale.setScalar(14000); scene.add(sky);
  sky.material.uniforms.turbidity.value = 6; sky.material.uniforms.rayleigh.value = 2.2; sky.material.uniforms.mieCoefficient.value = 0.006;
  sky.material.uniforms.mieDirectionalG.value = 0.88; sky.material.uniforms.sunPosition.value.copy(SUN);
  const clouds = new THREE.Mesh(new THREE.PlaneGeometry(30000, 30000).rotateX(Math.PI / 2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide,
    uniforms: { uTime: time, uSun: { value: SUN }, uCam: { value: new THREE.Vector3() }, uDim: { value: 1 } },
    vertexShader: `varying vec3 vP; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: GLSL_NOISE + `uniform float uTime, uDim; uniform vec3 uSun, uCam; varying vec3 vP;
      void main(){
        vec2 p = vP.xz / vec2(2600.0, 900.0) + vec2(uTime * 0.004, 0.0);                       // long streaks, drifting
        float n = fbm(p) * 0.65 + fbm(p * 3.1 + 7.0) * 0.35, a = smoothstep(0.52, 0.8, n);
        vec3 dir = normalize(vP - uCam); float toward = max(dot(normalize(vec3(dir.x, 0.0, dir.z)), normalize(vec3(uSun.x, 0.0, uSun.z))), 0.0);
        float lit = smoothstep(0.6, 0.85, n);
        vec3 c = mix(vec3(0.36, 0.30, 0.44), vec3(1.05, 0.58, 0.48), 0.25 + 0.75 * pow(toward, 2.0));    // violet away from the sun, rose and gold towards it
        c = mix(c, vec3(1.3, 0.85, 0.5), pow(toward, 6.0) * (1.0 - lit) * 0.9);                            // gilded edges near the sun
        float far = length(vP.xz - uCam.xz); a *= smoothstep(14000.0, 5000.0, far) * 0.85;
        c = mix(vec3(0.03, 0.034, 0.06), c, uDim);                                                          // greyer and darker as the light goes
        gl_FragColor = vec4(c, a);
      }` }));
  clouds.position.y = 1500; clouds.renderOrder = -1; scene.add(clouds);

  /* ---------- little helpers for pictures drawn in code ---------- */
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
  const texture = (c, colour = true) => { const t = new THREE.CanvasTexture(c); if (colour) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
  const normalsFrom = (c, strength) => {        // a bump picture (light is high) into a normal map, for relief
    const g = c.getContext('2d'), { width: W, height: H } = c, src = g.getImageData(0, 0, W, H).data, [o, og] = canvas(W, H), img = og.createImageData(W, H), d = img.data;
    const at = (x, y) => src[(((y + H) % H) * W + ((x + W) % W)) * 4] / 255;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const dx = (at(x + 1, y) - at(x - 1, y)) * strength, dy = (at(x, y + 1) - at(x, y - 1)) * strength, l = Math.hypot(dx, dy, 1), i = (y * W + x) * 4;
      d[i] = (-dx / l * 0.5 + 0.5) * 255; d[i + 1] = (dy / l * 0.5 + 0.5) * 255; d[i + 2] = (1 / l * 0.5 + 0.5) * 255; d[i + 3] = 255; }
    og.putImageData(img, 0, 0); return texture(o, false); };
  const rgb = (r, g, b) => `rgb(${r | 0},${g | 0},${b | 0})`, mixc = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  const pose = { p: V(0, 0, 0), t: V(0, 0, 0), r: V(0, 0, 0) };
  // photo-scanned textures from the textures folder (Poly Haven, CC0). With world.js on its own, the world falls back to patterns drawn in code
  const photo = (name, repeat, srgb = true) => { try { const t = kit.texture('textures/' + name + '.jpg', { repeat, srgb }); t.anisotropy = 8; return t; } catch { return null; } };
  const tex = { ground: photo('ground', 1), road: photo('road', 1), roadN: photo('road-normal', 1, false), wall: photo('wall', 1), wallN: photo('wall-normal', 1, false),
    rock: photo('rock', 2), rockN: photo('rock-normal', 2, false), bark: photo('bark', 1), barkN: photo('bark-normal', 1, false) };
  // a ribbon that follows the road: for each step along it, a row of points across, each [offset across the road, height]
  const ribbon = (from, to, step, across, uvOf) => { const P = [], U = [], I = [], cols = across.length, rows = Math.ceil((to - from) / step);
    for (let i = 0; i <= rows; i++) { const s = Math.min(to, from + i * step); road.at(((s % road.length) + road.length) % road.length, pose);
      across.forEach(([off, y], j) => { P.push(pose.p.x + pose.r.x * off, y(pose.p, off, s), pose.p.z + pose.r.z * off); U.push(...uvOf(off, s, j)); });
      if (i < rows) for (let j = 0; j + 1 < cols; j++) { const a = i * cols + j, b = a + cols; I.push(a, b, a + 1, a + 1, b, b + 1); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); return upright(g); };
  const upright = g => { if (g.attributes.normal.getY(0) < 0) { const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) [ix[i + 1], ix[i + 2]] = [ix[i + 2], ix[i + 1]]; g.computeVertexNormals(); } return g; };
  // card plants and leaves are lit as part of a mass, from the normals we give them, on both faces (no dark backs)
  const noFlip = sh => sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize(vNormal);');


  /* ---------- the ground: near tiles built around the rider, and one coarse sheet for everything further off ---------- */
  const RSWAP = 1000;                                   // near tiles to here, the coarse sheet beyond
  const landMat = (key, mode) => { const m = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 }), verge = mode === 'verge', zone = mode !== 'verge';
    m.onBeforeCompile = sh => {
      sh.uniforms.uWater = { value: WATER }; if (tex.ground) sh.uniforms.uDetail = { value: tex.ground };
      sh.vertexShader = (zone ? 'attribute vec4 aZ; varying vec4 vZ;\n' : '') + 'varying vec3 vWP; varying vec3 vWN;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vWP = (modelMatrix * vec4(transformed, 1.0)).xyz; vWN = normalize(mat3(modelMatrix) * objectNormal);' + (zone ? ' vZ = aZ;' : ''));
      sh.fragmentShader = (tex.ground ? '#define DETAIL\nuniform sampler2D uDetail;\n' : '') + (zone ? 'varying vec4 vZ;\n' : '') + 'uniform float uWater; varying vec3 vWP; varying vec3 vWN;\n' + GLSL_NOISE + sh.fragmentShader
        .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n' + (mode === 'far' ? ` if (distance(vWP.xz, cameraPosition.xz) < ${RSWAP.toFixed(1)}) discard;` : mode === 'tile' ? ` if (distance(vWP.xz, cameraPosition.xz) > ${RSWAP.toFixed(1)}) discard;` : ''))
        .replace('#include <color_fragment>', `#include <color_fragment>
          float lev = normalize(vWN).y, hg = vWP.y - uWater, dist = distance(vWP, cameraPosition);
          diffuseColor.rgb = landColour(vWP.xz, hg, lev);
          ${zone ? `
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.05, 0.035, 0.03), vec3(0.11, 0.06, 0.08), fbm(vWP.xz / 5.0)), vZ.x * 0.35 * smoothstep(0.6, 0.85, lev));      // more heather on the moor
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.07, 0.12, 0.03) * (0.8 + 0.4 * vnoise(vWP.xz * 0.7)), vZ.y * 0.45 * smoothstep(0.6, 0.85, lev));      // green glens and machair
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.045, 0.04, 0.022) * (0.8 + 0.4 * vnoise(vWP.xz * 1.3)), vZ.w * 0.55);                                 // needles and moss under the pines
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.025, 0.042, 0.022), vZ.w * smoothstep(500.0, 1400.0, dist) * smoothstep(0.55, 0.8, lev));             // far off, a forest is a dark canopy
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.36, 0.24) * (0.85 + 0.3 * vnoise(vWP.xz * 3.0)), vZ.z * smoothstep(3.2, 0.6, hg) * smoothstep(0.7, 0.9, lev));   // sand at the water's edge` : ''}
          #ifdef DETAIL
            vec3 d1 = texture2D(uDetail, vWP.xz / 2.2).rgb, d2 = texture2D(uDetail, vWP.xz / 8.3 + 0.37).rgb;      // two scales, so it does not repeat
            float dl = dot(mix(d1, d2, 0.4), vec3(0.2126, 0.7152, 0.0722)) / 0.0488, near = smoothstep(260.0, 40.0, dist);
            diffuseColor.rgb *= mix(1.0, clamp(dl, 0.5, 1.6), 0.45 * near);
          #endif
          ${verge ? 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.085, 0.10, 0.035) * (0.75 + 0.5 * vnoise(vWP.xz * 1.3)), 0.7 * (1.0 - vUv.x));' : ''}`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, 0.45, smoothstep(1.6, 0.4, vWP.y - uWater));');
      if (verge) { sh.vertexShader = 'varying vec2 vUv;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n vUv = uv;'); sh.fragmentShader = 'varying vec2 vUv;\n' + sh.fragmentShader; }
    };
    m.customProgramCacheKey = () => key + (tex.ground ? '+d' : ''); return m; };
  const tileMat = landMat('j-tile', 'tile'), farMat = landMat('j-far', 'far'), vergeMat = landMat('j-verge', 'verge');
  { const n = 0, FX0 = -36000, FZ0 = -19000, FS = 200, FW = 376, FH = 300, P = new Float32Array(FW * FH * 3), Z = new Float32Array(FW * FH * 4), I = [];       // the coarse sheet
    for (let j = 0; j < FH; j++) for (let i = 0; i < FW; i++) { const x = FX0 + i * FS, z = FZ0 + j * FS, k = j * FW + i, edge = Math.min(i, FW - 1 - i, j, FH - 1 - j) * FS; P[k * 3] = x; P[k * 3 + 1] = lerp(-150, hFar(x, z), ss(edge, 500, 9000));      // (the sheet sinks into the sea at its edges, so it never ends in a cliff)
      P[k * 3 + 1] += 0; P[k * 3 + 2] = z; for (let c = 0; c < 4; c++) Z[k * 4 + c] = bil(gZ, x, z, 4, c);
      if (i < FW - 1 && j < FH - 1) I.push(k, k + FW, k + 1, k + 1, k + FW, k + FW + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('aZ', new THREE.BufferAttribute(Z, 4)); g.setIndex(I); g.computeVertexNormals();
    const far = new THREE.Mesh(g, farMat); far.frustumCulled = false; scene.add(far); window.__far = far; }
  const TILE = 240, TS = 60, TSTEP = TILE / TS, tiles = new Map(), tkey = (i, j) => (i + 1000) * 10000 + (j + 1000), tdec = kk => [Math.floor(kk / 10000) - 1000, kk % 10000 - 1000];
  const makeTile = (ti, tj) => {
    const x0 = ti * TILE, z0 = tj * TILE, n1 = TS + 1, nb = TS + 3, H = new Float32Array(nb * nb);
    let last = -1; for (let jj = 0; jj < nb; jj++) for (let ii = 0; ii < nb; ii++) { const x = x0 + (ii - 1) * TSTEP, z = z0 + (jj - 1) * TSTEP, g = guessAt(x, z);
      if (g.k >= 0 && g.d < 1100 && last >= 0 && Math.abs(last - g.k) < 120) g.k = last;       // (a better guess: the neighbour's answer)
      H[jj * nb + ii] = g.k < 0 || g.d > 1100 ? hFar(x, z) : height(x, z, g.k); last = g.k; }
    const P = new Float32Array(n1 * n1 * 3), N = new Float32Array(n1 * n1 * 3), Z = new Float32Array(n1 * n1 * 4), I = [], hs = new Float32Array(n1 * n1);
    for (let j = 0; j < n1; j++) for (let i = 0; i < n1; i++) { const k = j * n1 + i, h = H[(j + 1) * nb + i + 1], x = x0 + i * TSTEP, z = z0 + j * TSTEP; hs[k] = h;
      P[k * 3] = x; P[k * 3 + 1] = h; P[k * 3 + 2] = z;
      const nx = H[(j + 1) * nb + i] - H[(j + 1) * nb + i + 2], nz = H[j * nb + i + 1] - H[(j + 2) * nb + i + 1], l = Math.hypot(nx, 2 * TSTEP, nz); N[k * 3] = nx / l; N[k * 3 + 1] = 2 * TSTEP / l; N[k * 3 + 2] = nz / l;
      for (let c = 0; c < 4; c++) Z[k * 4 + c] = bil(gZ, x, z, 4, c);
      if (i < TS && j < TS) I.push(k, k + n1, k + 1, k + 1, k + n1, k + n1 + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('aZ', new THREE.BufferAttribute(Z, 4)); g.setIndex(I);
    const m = new THREE.Mesh(g, tileMat); m.receiveShadow = true; scene.add(m);
    return { mesh: m, x0, z0, hs, n1 }; };
  tileH = (x, z) => { const ti = Math.floor(x / TILE), tj = Math.floor(z / TILE), t = tiles.get(tkey(ti, tj)); if (!t || !t.hs) return null;
    const fx = (x - t.x0) / TSTEP, fz = (z - t.z0) / TSTEP, i = Math.min(TS - 1, Math.floor(fx)), j = Math.min(TS - 1, Math.floor(fz)), u = fx - i, v = fz - j, n1 = t.n1, A = t.hs[j * n1 + i], B = t.hs[j * n1 + i + 1], C = t.hs[(j + 1) * n1 + i], D = t.hs[(j + 1) * n1 + i + 1];
    return u + v < 1 ? A + (B - A) * u + (C - A) * v : D + (C - D) * (1 - u) + (B - D) * (1 - v); };      // (matching the triangles as drawn)
  const dropMesh = m => { if (!m) return; scene.remove(m); if (m.isInstancedMesh) m.dispose(); if (m.geometry && !m.geometry.userData.shared) m.geometry.dispose(); };

  /* ---------- the sea, the loch and the harbour: they mirror the sky and catch the sun ---------- */
  const WAVES = Array.from({ length: 48 }, () => { const a = rand() * Math.PI * 2, f = 2 + rand() * 22; return [Math.round(Math.cos(a) * f), Math.round(Math.sin(a) * f), rand() * 6.28]; });
  const W = 256, wn = new Uint8Array(W * W * 4), hgt = (x, y) => {                                    // a ripple pattern that tiles, for the water's surface
    let s = 0; for (const [fx, fy, ph] of WAVES) s += Math.sin((x * fx + y * fy) / W * Math.PI * 2 + ph) / Math.hypot(fx, fy); return s; };
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) { const dx = hgt(x + 1, y) - hgt(x - 1, y), dy = hgt(x, y + 1) - hgt(x, y - 1), v = V(-dx * 1.2, -dy * 1.2, 1).normalize(), i = (y * W + x) * 4;
    wn[i] = (v.x * 0.5 + 0.5) * 255; wn[i + 1] = (v.y * 0.5 + 0.5) * 255; wn[i + 2] = (v.z * 0.5 + 0.5) * 255; wn[i + 3] = 255; }
  const normals = new THREE.DataTexture(wn, W, W); normals.wrapS = normals.wrapT = THREE.RepeatWrapping; normals.needsUpdate = true;
  const water = new Water(new THREE.PlaneGeometry(40000, 40000), { textureWidth: 1024, textureHeight: 1024, waterNormals: normals, sunDirection: SUN.clone(),
    sunColor: 0xffc49a, waterColor: 0x1e2a33, distortionScale: 0.22, fog: true, alpha: 1 });
  water.rotation.x = -Math.PI / 2; water.position.set(0, WATER, 0); water.material.uniforms.size.value = 0.07;      // a calm evening: long, slow swells, so the loch mirrors the sky and the mountains
  scene.add(water);

  /* ---------- the road: a narrow country road, patched grey tarmac with ragged edges and no lines ---------- */
  const [rc, rg] = canvas(512, 1024);                       // 6 m across, 12 m along
  rg.fillStyle = rgb(104, 102, 99); rg.fillRect(0, 0, 512, 1024);
  for (let i = 0; i < 60; i++) { const x = rand() * 512, y = rand() * 1024, w = 30 + rand() * 160, h = 40 + rand() * 260, v = rand() < 0.5 ? 80 : 118;     // patches, old and newer
    rg.fillStyle = `rgba(${v},${v - 1},${v - 3},${0.25 + rand() * 0.35})`; rg.fillRect(x - w / 2, y, w, h); rg.fillRect(x - w / 2, y - 1024, w, h); }
  for (let i = 0; i < 70000; i++) { const v = 70 + rand() * 80; rg.fillStyle = `rgba(${v},${v - 1},${v - 2},${0.35 + rand() * 0.5})`; rg.fillRect(rand() * 512, rand() * 1024, 1 + rand() * 1.5, 1 + rand() * 1.5); }   // stones in the tarmac
  for (const x of [150, 362]) { const gr = rg.createLinearGradient(x - 50, 0, x + 50, 0); gr.addColorStop(0, 'rgba(120,118,116,0)'); gr.addColorStop(0.5, 'rgba(120,118,116,0.13)'); gr.addColorStop(1, 'rgba(120,118,116,0)'); rg.fillStyle = gr; rg.fillRect(x - 50, 0, 100, 1024); }   // polished where the wheels run
  rg.strokeStyle = 'rgba(30,29,28,0.55)'; rg.lineWidth = 1.3;
  for (let i = 0; i < 26; i++) { let x = rand() < 0.5 ? 20 + rand() * 60 : 432 + rand() * 60, y = rand() * 1024; rg.beginPath(); rg.moveTo(x, y); for (let k = 0; k < 12; k++) { x += (rand() - 0.5) * 14; y += 6 + rand() * 14; rg.lineTo(x, y); } rg.stroke(); }   // cracks near the edges
  const rimg = rg.getImageData(0, 0, 512, 1024);                                // ragged edges, where the tarmac breaks up into the verge
  for (let y = 0; y < 1024; y++) { const e1 = 6 + 22 * fbm(y / 40, 1.5, 3) + 6 * vnoise(y / 4, 9), e2 = 6 + 22 * fbm(y / 40, 7.5, 3) + 6 * vnoise(y / 4, 3);
    for (let x = 0; x < 512; x++) { const e = Math.min(x - e1, 511 - x - e2), i = (y * 512 + x) * 4; if (e < 0) rimg.data[i + 3] = 0; else if (e < 14) { const k = 0.82 + 0.18 * e / 14; rimg.data[i] *= k; rimg.data[i + 1] *= k; rimg.data[i + 2] *= k; } } }
  rg.putImageData(rimg, 0, 0);
  const tarTex = texture(rc); tarTex.wrapS = THREE.ClampToEdgeWrapping; tarTex.anisotropy = 16;
  const tarmacMat = new THREE.MeshStandardMaterial({ map: tarTex, roughness: 0.86, alphaTest: 0.5, alphaToCoverage: true, polygonOffset: true, polygonOffsetFactor: -2 });
  if (tex.road) { tarmacMat.normalMap = tex.roadN; tarmacMat.normalScale.set(0.8, 0.8); tex.roadN.repeat.set(2, 4); }      // the photo is 3 m square: twice across the road, four times along 12 m
  tarmacMat.onBeforeCompile = sh => {                  // so the patches do not repeat: slow changes of shade along the road
    if (tex.road) sh.uniforms.uPhoto = { value: tex.road };
    sh.vertexShader = 'varying vec3 vWP;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vWP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = (tex.road ? '#define PHOTO\nuniform sampler2D uPhoto;\n' : '') + 'varying vec3 vWP;\n' + GLSL_NOISE + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      diffuseColor.rgb *= 0.82 + 0.3 * fbm(vWP.xz / 9.0);
      #ifdef PHOTO
        diffuseColor.rgb *= texture2D(uPhoto, vMapUv * vec2(2.0, 4.0)).rgb / 0.1007 * 0.75;
      #endif`); };
  tarmacMat.customProgramCacheKey = () => 'loch-tarmac' + (tex.road ? '+p' : '');

  /* ---------- plants: moor grass, heather and bracken, drawn as tufts on crossed cards, swaying ---------- */
  // four tufts side by side in one picture: green moor grass, straw-coloured moor grass in seed, heather, bracken
  const [pc, pg] = canvas(2048, 512), CELLW = 512;
  const strand = (x0, y0, x1, y1, bend, w, c0, c1) => { const gr = pg.createLinearGradient(x0, y0, x1, y1); gr.addColorStop(0, c0); gr.addColorStop(1, c1); pg.fillStyle = gr;
    const mx = (x0 + x1) / 2 + bend, my = (y0 + y1) / 2; pg.beginPath(); pg.moveTo(x0 - w * 0.45, y0); pg.quadraticCurveTo(mx - w * 0.9, my, x1, y1); pg.quadraticCurveTo(mx + w * 0.9, my, x0 + w * 0.45, y0); pg.fill(); };      // thin at the foot, fullest in the middle
  for (const [cell, tips, seeds] of [[0, [[118, 124, 60], [150, 140, 78], [96, 108, 52]], 0], [1, [[196, 160, 98], [214, 178, 118], [170, 128, 76]], 1]]) {
    const ox = cell * CELLW;
    for (let i = 0; i < 320; i++) { const x0 = ox + 256 + (rand() - 0.5) * 300, h = 140 + rand() * 330, lean = (rand() - 0.5) * 2, x1 = clamp(x0 + lean * h * 0.55, ox + 8, ox + 504), tip = tips[(rand() * 3) | 0], k = 0.8 + rand() * 0.35;
      strand(x0, 512, x1, 512 - h * (1 - Math.abs(lean) * 0.25), lean * 40, 2.6 + rand() * 3.2, rgb(66, 62, 38), rgb(tip[0] * k, tip[1] * k, tip[2] * k));
      if (seeds && rand() < 0.25) { pg.fillStyle = rgb(120 * k, 92 * k, 62 * k); for (let j = 0; j < 7; j++) { pg.beginPath(); pg.ellipse(x1 + (rand() - 0.5) * 8, 512 - h * (1 - Math.abs(lean) * 0.25) + j * 7, 2.2, 5, lean, 0, 7); pg.fill(); } } } }
  pg.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 2600; i++) { const x = rand() * 2 * CELLW, y = 512 - Math.pow(rand(), 1.6) * 70; pg.fillRect(x, y, 2 + rand() * 6, 3 + rand() * 10); }
  pg.globalCompositeOperation = 'source-over';
  { const ox = 2 * CELLW;                                                                           // heather: a dark, rounded bush with a little faded purple
    pg.strokeStyle = rgb(40, 30, 24); pg.lineWidth = 3; for (let i = 0; i < 40; i++) { const x = ox + 256 + (rand() - 0.5) * 300; pg.beginPath(); pg.moveTo(ox + 256 + (rand() - 0.5) * 60, 512); pg.quadraticCurveTo(x, 420, x + (rand() - 0.5) * 80, 300 - rand() * 120); pg.stroke(); }
    for (let i = 0; i < 9000; i++) { const a = rand() * Math.PI, r = Math.sqrt(rand()), x = ox + 256 + Math.cos(a) * r * 235, y = 512 - Math.sin(a) * r * 300 * (0.75 + 0.35 * vnoise(x / 40, 3)), t = 1 - y / 512;
      const c = rand() < 0.16 * t ? [132, 92, 112] : rand() < 0.5 ? [64, 48, 38] : [74, 70, 44], k = 0.55 + 0.6 * t + rand() * 0.25;
      pg.fillStyle = rgb(c[0] * k, c[1] * k, c[2] * k); pg.fillRect(x, y, 2 + rand() * 3, 2 + rand() * 4); } }
  { const ox = 3 * CELLW;                                                                           // bracken: arching fronds, rust and copper
    for (let i = 0; i < 9; i++) { const a = (rand() - 0.5) * 2.2, L = 260 + rand() * 200, bx = ox + 256 + (rand() - 0.5) * 60, col = [[136, 92, 56], [124, 84, 52], [110, 82, 58]][(rand() * 3) | 0], k = 0.75 + rand() * 0.4;
      const pt = t => [bx + Math.sin(a) * t * L * 0.75 + Math.sin(a) * t * t * L * 0.25, 512 - Math.cos(a * 0.6) * (Math.sin(t * 2.3) / Math.sin(2.3)) * L * 0.85];
      pg.strokeStyle = rgb(100 * k, 52 * k, 24 * k); pg.lineWidth = 3; pg.beginPath(); for (let t = 0; t <= 1; t += 0.05) pg.lineTo(...pt(t)); pg.stroke();
      for (let t = 0.22; t < 0.98; t += 0.045) { const [x, y] = pt(t), [x2, y2] = pt(t + 0.01), ang = Math.atan2(y2 - y, x2 - x), len = 70 * Math.sin((1 - t) * 2.2) * (0.8 + rand() * 0.3) + 8;
        for (const sd of [-1, 1]) { const ex = x + Math.cos(ang + sd * 1.2) * len, ey = y + Math.sin(ang + sd * 1.2) * len + len * 0.25; strand(x, y, ex, ey, sd * 6, 4.5, rgb(col[0] * k * 0.8, col[1] * k * 0.8, col[2] * k * 0.8), rgb(col[0] * k * 1.1, col[1] * k * 1.1, col[2] * k)); } } } }
  const plantTex = texture(pc); plantTex.wrapS = plantTex.wrapT = THREE.ClampToEdgeWrapping;
  const cards = (cell, planes = 3) => { const parts = []; for (let k = 0; k < planes; k++) { const p = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0).rotateY(k / planes * Math.PI), uv = p.attributes.uv, nn = p.attributes.normal;
      for (let i = 0; i < uv.count; i++) { uv.setX(i, (cell + 0.01 + uv.getX(i) * 0.98) / 4); nn.setXYZ(i, 0, 1, 0); } parts.push(p); } return mergeGeometries(parts); };

  /* ---------- real grass along the verges: branched blades built from geometry, where the rider looks most; the cards take over further off ---------- */
  const bRand = kit.random(4242), sunUpU = { value: 1 };
  const backlit = (sh, k) => {                          // grass glows when the low sun is behind it
    sh.uniforms.uSunDir = { value: SUN }; sh.uniforms.uSunCol = { value: sun.color }; sh.uniforms.uSunUp = sunUpU;
    sh.vertexShader = 'varying vec3 vBW;\n' + sh.vertexShader.replace('#include <project_vertex>', 'vBW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;\n#include <project_vertex>');
    sh.fragmentShader = 'uniform vec3 uSunDir, uSunCol; uniform float uSunUp; varying vec3 vBW;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { vec3 vd = normalize(vBW - cameraPosition); totalEmissiveRadiance += diffuseColor.rgb * uSunCol * pow(max(dot(vd, normalize(uSunDir)), 0.0), 5.0) * ${k} * uSunUp; }`); };
  const bladeVariant = (n, hMin, hMax, straw) => {
    const P = [], C = [], Nn = [], I = [];
    const strip = (path, base, tip) => { const s0 = P.length / 3;
      path.forEach(({ p, s, w, f }, i) => { const t = i / (path.length - 1), c = base.map((v, j) => v + (tip[j] - v) * Math.pow(t, 0.7));
        P.push(p.x - s.x * w, p.y - s.y * w, p.z - s.z * w, p.x + s.x * w, p.y + s.y * w, p.z + s.z * w); C.push(...c, ...c);
        const nn = f.clone().multiplyScalar(0.45).add(UP).normalize(); Nn.push(nn.x, nn.y, nn.z, nn.x, nn.y, nn.z);
        if (i) { const a = s0 + (i - 1) * 2; I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }); };
    const blade = (b, a, h, lean, droop, w0, segs, twist) => { const dir = V(Math.cos(a), 0, Math.sin(a)), path = [];
      for (let i = 0; i <= segs; i++) { const t = i / segs, p = b.clone().addScaledVector(dir, lean * h * Math.pow(t, 1.7)); p.y += h * (t - droop * t * t * t);
        const tw = twist * t, s = V(-dir.z * Math.cos(tw), Math.sin(tw) * 0.3, dir.x * Math.cos(tw)).normalize(), tan = dir.clone().multiplyScalar(lean * 1.7 * Math.pow(Math.max(t, 0.05), 0.7)).add(V(0, 1 - 3 * droop * t * t, 0)).normalize();
        path.push({ p, s, w: w0 * Math.pow(1 - t * 0.97, 0.75), f: new THREE.Vector3().crossVectors(tan, s).normalize().multiplyScalar(1) }); }
      path.forEach(q => { if (q.f.y < 0) q.f.negate(); }); return path; };
    const tips = straw ? [[0.32, 0.23, 0.09], [0.26, 0.19, 0.08], [0.20, 0.17, 0.07]] : [[0.11, 0.13, 0.04], [0.15, 0.16, 0.05], [0.24, 0.19, 0.08]];
    for (let k = 0; k < n; k++) {
      const r = Math.sqrt(bRand()) * 0.17, ra = bRand() * 6.283, b = V(Math.cos(ra) * r, 0, Math.sin(ra) * r), a = ra + (bRand() - 0.5) * 1.6, h = hMin + bRand() * (hMax - hMin);
      const tip = tips[(bRand() * 3) | 0], base = [0.035, 0.038, 0.014], w0 = 0.006 + bRand() * 0.005;
      const main = blade(b, a, h, 0.15 + bRand() * 0.35, 0.08 + bRand() * 0.25, w0, 3, (bRand() - 0.5) * 1.5); strip(main, base, tip);
      for (let j = 0, nb = (bRand() * 2.6) | 0; j < nb; j++) {          // leaves branching off the stem
        const t0 = 0.2 + bRand() * 0.4, at = main[Math.round(t0 * 3)].p, la = a + (bRand() < 0.5 ? -1 : 1) * (0.5 + bRand() * 0.9), lh = h * (0.4 + bRand() * 0.35);
        const leaf = blade(at.clone(), la, lh, 0.5 + bRand() * 0.5, 0.25 + bRand() * 0.35, w0 * 0.85, 2, (bRand() - 0.5) * 1.2);
        strip(leaf, base.map((v, i) => v + (tip[i] - v) * t0), tip); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3)); g.setIndex(I); return g; };
  const plantMat = (key, bend, verge) => { const m = new THREE.MeshStandardMaterial({ map: plantTex, alphaTest: 0.45, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.92 });
    m.onBeforeCompile = sh => {
      sh.uniforms.uTime = time;
      sh.vertexShader = 'uniform float uTime; varying float vH;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        vec3 base = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz; vH = position.y;
        float gust = 0.55 + 0.45 * sin(uTime * 0.6 + base.x * 0.018 + base.z * 0.011);
        float w = sin(uTime * 1.9 + base.x * 0.35 + base.z * 0.27) * 0.5 + sin(uTime * 3.1 + base.z * 0.5) * 0.25;
        transformed.xz += vec2(w, w * 0.6) * gust * ${bend} * position.y * position.y;
        transformed.y *= smoothstep(185.0, 130.0, distance(base, cameraPosition))${verge ? ' * smoothstep(28.0, 44.0, distance(base, cameraPosition))' : ''};      // far off, the plants sink into the ground rather than vanish (and verge cards give way to real blades close by)`);
      sh.fragmentShader = 'varying float vH;\n' + noFlip(sh).replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb *= mix(0.62, 1.0, smoothstep(0.0, 0.5, vH));');   // darker down in the tuft
      if (key === 'loch-grass' || key === 'loch-straw' || verge) backlit(sh, '0.6');
    }; m.customProgramCacheKey = () => key; return m; };
  const kinds = { grass: [cards(0), plantMat('loch-grass', 0.16)], straw: [cards(1), plantMat('loch-straw', 0.2)], heather: [cards(2), plantMat('loch-heather', 0.03)], bracken: [cards(3), plantMat('loch-bracken', 0.08)], vgrass: [cards(0), plantMat('loch-vgrass', 0.16, true)], vstraw: [cards(1), plantMat('loch-vstraw', 0.2, true)] };
  const mx = new THREE.Matrix4(), q = new THREE.Quaternion(), UP = V(0, 1, 0), sc = V(1, 1, 1), at = V(0, 0, 0), tint = new THREE.Color();
  const bladeKinds = [[13, 0.2, 0.5, false], [11, 0.25, 0.6, false], [15, 0.15, 0.38, false], [12, 0.3, 0.7, true], [10, 0.25, 0.55, true], [14, 0.18, 0.45, false]].map(v => bladeVariant(...v));
  const bladeMat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.8 });
  bladeMat.onBeforeCompile = sh => {
    sh.uniforms.uTime = time;
    sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec3 base = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
      float gust = 0.55 + 0.45 * sin(uTime * 0.6 + base.x * 0.018 + base.z * 0.011);
      float w = sin(uTime * 1.9 + base.x * 0.35 + base.z * 0.27 + position.x * 9.0) * 0.5 + sin(uTime * 3.4 + base.z * 0.5 + position.z * 11.0) * 0.25;
      transformed.xz += vec2(w, w * 0.6) * gust * 0.5 * position.y * position.y;
      transformed.y *= smoothstep(46.0, 30.0, distance(base, cameraPosition));`);      // further off, the cards have it
    sh.fragmentShader = noFlip(sh); backlit(sh, '0.9'); };
  bladeMat.customProgramCacheKey = () => 'loch-blades';

  /* ---------- trees: groves of Scots pine, and birches turning gold ---------- */
  const leafTex = pine => { const [c, g] = canvas(512, 512);
    // an irregular clump, not a disc: tufts inside a lumpy outline, lighter on top
    const blobs = Array.from({ length: 7 }, () => [256 + (rand() - 0.5) * 230, 256 + (rand() - 0.5) * (pine ? 120 : 220), 80 + rand() * 70]);
    const inside = (x, y) => pine && blobs.some(([bx, by, r]) => Math.hypot(x - bx, (y - by) * (pine ? 1.5 : 1)) < r);
    for (let i = 0; i < (pine ? 1400 : 0); i++) { const x = 30 + rand() * 452, y = 30 + rand() * 452; if (!inside(x, y)) continue;
      const t = 1 - y / 512, l = 95 + 140 * t * rand() + 40 * rand(); g.save(); g.translate(x, y);
      if (pine) { g.strokeStyle = rgb(l * 0.85, l, l * 0.8); g.lineWidth = 1.6; g.rotate(rand() * Math.PI * 2); for (let j = 0; j < 9; j++) { g.rotate(0.7); g.beginPath(); g.moveTo(0, 0); g.lineTo(9 + rand() * 9, rand() * 3); g.stroke(); } }
      g.restore(); }
    if (!pine) for (let i = 0; i < 90; i++) { let x = 60 + rand() * 392, y = 40 + rand() * 200, vx = (rand() - 0.5) * 3, vy = 0.5 + rand();        // birch: drooping twigs hung with small leaves
      for (let j = 0; j < 40 && y < 490; j++) { x += vx; y += vy * 4; vy += 0.06; const l = 110 + 130 * (1 - y / 512) * rand() + 30 * rand();
        g.fillStyle = rgb(l, l * 0.96, l * 0.84); g.beginPath(); g.ellipse(x + (rand() - 0.5) * 10, y, 3.5 + rand() * 2.5, 2.2 + rand() * 1.2, rand() * 3, 0, 7); g.fill(); } }
    const t = texture(c); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t; };
  // a crown: clumps of cards at many angles around their centres, each lit as if it were part of a rounded mass
  const crown = (clumps, size, cardsPer) => { const parts = [];
    for (const [cx, cy, cz, rx, ry] of clumps) for (let k = 0; k < cardsPer; k++) {
      const p = new THREE.PlaneGeometry(size * rx, size * ry); p.rotateX((rand() - 0.5) * 2.2); p.rotateY(rand() * Math.PI); p.rotateZ((rand() - 0.5) * 0.6);
      p.translate(cx + (rand() - 0.5) * rx * 0.7, cy + (rand() - 0.5) * ry * 0.6, cz + (rand() - 0.5) * rx * 0.7);
      const pp = p.attributes.position, nrm = p.attributes.normal;
      for (let i = 0; i < pp.count; i++) { const v = V(pp.getX(i) - cx, (pp.getY(i) - cy) * 1.2 + ry * 0.6, pp.getZ(i) - cz).normalize(); nrm.setXYZ(i, v.x, v.y, v.z); }
      parts.push(p); }
    return mergeGeometries(parts); };
  const tube = (a, b, r0, r1, seg, colour) => { const len = a.distanceTo(b), t = new THREE.CylinderGeometry(r1, r0, len, seg, 1, true).translate(0, len / 2, 0);
    t.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, b.clone().sub(a).normalize())).translate(a.x, a.y, a.z);
    t.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: t.attributes.position.count }, (_, i) => colour(t.attributes.position.getY(i))).flat(), 3)); return t; };
  const swayTree = (mat, key, cards) => { mat.onBeforeCompile = sh => { sh.uniforms.uTime = time; sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec3 b = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz; float k = max(position.y - 3.0, 0.0) * 0.01;
      transformed.x += sin(uTime * 0.9 + b.x * 0.05) * k; transformed.z += sin(uTime * 0.7 + b.z * 0.05) * k * 0.7;`);
      if (cards) sh.fragmentShader = noFlip(sh); }; mat.customProgramCacheKey = () => key; return mat; };
  const leafMat = (map, key) => { const m = swayTree(new THREE.MeshStandardMaterial({ map, alphaTest: 0.5, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.85 }), key, true);
    m.userData.depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: 0.5 }); return m; };
  // a Scots pine: a bare trunk, grey below and salmon-orange above, branches out to flat-topped clumps of needles
  const pineShape = () => { const H = 12 + rand() * 6, lean = V((rand() - 0.5) * 0.7, 0, (rand() - 0.5) * 0.7), wood = [], clumps = [];
    const bark = y => { const t = ss(y / H, 0.35, 0.6); return [lerp(0.16, 0.42, t), lerp(0.13, 0.2, t), lerp(0.11, 0.12, t)]; };
    const top = V(lean.x, H, lean.z), stemAt = y => V(lean.x * y / H * (y / H), y, lean.z * y / H * (y / H));
    for (let j = 0; j < 6; j++) wood.push(tube(stemAt(j / 6 * H), stemAt((j + 1) / 6 * H), lerp(0.3, 0.08, j / 6), lerp(0.3, 0.08, (j + 1) / 6), 7, bark));
    const n = 5 + ((rand() * 4) | 0); for (let j = 0; j < n; j++) { const y = H * (0.5 + 0.46 * j / n + (rand() - 0.5) * 0.06), a = rand() * Math.PI * 2, r = j === n - 1 ? 0.3 : 1.4 + rand() * 2.6 * (1 - j / n * 0.5);
      const from = stemAt(y - 0.6), to = V(from.x + Math.cos(a) * r, y + 0.4, from.z + Math.sin(a) * r); wood.push(tube(from, to, 0.08, 0.04, 3, bark));
      clumps.push([to.x, to.y + 0.35, to.z, 1.9 + rand() * 1.6, 0.7 + rand() * 0.4]); }
    clumps.push([top.x, top.y + 0.2, top.z, 1.8, 0.8]);
    return [mergeGeometries(wood), crown(clumps, 2.4, 11)]; };
  // a birch: slender, white with dark marks, black and fissured at the foot, a loose crown of small leaves
  const birchShape = () => { const H = 8 + rand() * 4, wood = [], clumps = [], stems = rand() < 0.35 ? 2 : 1;
    for (let k = 0; k < stems; k++) { const lx = (rand() - 0.5) * 1.2 + (k ? 0.8 : 0), lz = (rand() - 0.5) * 1.2;
      const bark = y => { const band = vnoise(y * 2.7 + k * 9, 4.1) > 0.7 ? 0.2 : 1, foot = ss(y, 0.2, 1.4); return [lerp(0.08, 0.78, foot) * band, lerp(0.07, 0.76, foot) * band, lerp(0.06, 0.72, foot) * band]; };
      const pt = y => V(lx * (y / H) ** 1.5, y, lz * (y / H) ** 1.5); for (let j = 0; j < 8; j++) wood.push(tube(pt(j / 8 * H), pt((j + 1) / 8 * H), lerp(0.16, 0.04, j / 8), lerp(0.16, 0.04, (j + 1) / 8), 6, bark));
      for (let j = 0; j < 9; j++) { const y = H * (0.35 + 0.62 * j / 9), p = pt(y), a = rand() * Math.PI * 2, r = (0.9 + rand() * 1.6) * (1 - 0.45 * j / 9); clumps.push([p.x + Math.cos(a) * r, y + 0.3, p.z + Math.sin(a) * r, 1.3 + rand() * 0.7, 1.4 + rand() * 0.8]); } }
    return [mergeGeometries(wood), crown(clumps, 1.8, 8)]; };
  const pines = [pineShape(), pineShape(), pineShape(), pineShape()], birches = [birchShape(), birchShape(), birchShape()];
  const barkMat = swayTree(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), 'loch-bark', false);
  const pineBark = tex.bark ? swayTree(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, map: tex.bark, normalMap: tex.barkN, color: new THREE.Color(1.7, 1.7, 1.7) }), 'loch-bark-photo', false) : barkMat;
  if (tex.bark) { tex.bark.repeat.set(1, 2); tex.barkN.repeat.set(1, 2); }
  const pineLeaf = leafMat(leafTex(true), 'loch-leaf-pine'), birchLeaf = leafMat(leafTex(false), 'loch-leaf-birch');

  /* ---------- dry-stone dykes along the road: a picture of stones laid in courses, with relief, and cope stones set on edge on top ---------- */
  const [sc1, sg] = canvas(1024, 352), [hc1, hg] = canvas(1024, 352);    // 3 m along, 1.03 m high
  sg.fillStyle = rgb(38, 34, 30); sg.fillRect(0, 0, 1024, 352); hg.fillStyle = '#000'; hg.fillRect(0, 0, 1024, 352);
  hg.filter = 'blur(2px)';
  // flat slabs laid in courses, big at the foot and smaller up top, with small pinning stones in the gaps
  const slab = (cx, cy, w, h, tone) => { const c = [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]], pts = [];
    c.forEach(([x, y], j) => { const [nx, ny] = c[(j + 1) % 4], cut = Math.min(w, h) * (0.15 + rand() * 0.3);       // corners knocked off at odd angles
      pts.push([x + Math.sign(nx - x) * cut * rand() + (rand() - 0.5) * 3, y + Math.sign(ny - y) * cut * rand() + (rand() - 0.5) * 3], [nx - Math.sign(nx - x) * cut * (0.5 + rand() * 0.5), ny - Math.sign(ny - y) * cut * (0.5 + rand() * 0.5)]); });
    for (const ox of [0, -1024, 1024]) for (const [g, fill] of [[sg, rgb(...tone)], [hg, `rgb(${150 + rand() * 90 | 0},0,0)`]]) {
      g.fillStyle = fill; g.beginPath(); pts.forEach(([px, py], j) => g[j ? 'lineTo' : 'moveTo'](cx + ox + px, cy + py)); g.closePath(); g.fill(); } };
  const tones = [[92, 93, 94], [78, 79, 80], [104, 102, 98], [68, 68, 70], [96, 90, 84], [84, 88, 90], [58, 58, 60]];
  for (let y = 352; y > 0;) { const ch = (y > 230 ? 34 : y > 120 ? 26 : 20) + rand() * 16; let x = rand() * -100;
    while (x < 1024) { const w = ch * (1.0 + rand() * 3.4), t = tones[(rand() * tones.length) | 0], k = 0.8 + rand() * 0.35;
      const sh = ch * (0.55 + rand() * 0.45); slab(x + w / 2, y - sh / 2 - rand() * (ch - sh), w - 3, sh - 2, t.map(v => v * k));
      if (sh < ch * 0.8) slab(x + w / 2 + (rand() - 0.5) * w * 0.3, y - ch + (ch - sh) / 2, w * (0.3 + rand() * 0.4), ch - sh - 2, tones[(rand() * tones.length) | 0].map(v => v * 0.85));
      if (rand() < 0.35) slab(x + w + 2, y - ch * (0.25 + rand() * 0.5), 8 + rand() * 10, 6 + rand() * 6, t.map(v => v * 0.8));
      x += w + 2 + rand() * 5; }
    y -= ch + 1; }
  hg.filter = 'none';
  for (let i = 0; i < 1400; i++) { const x = rand() * 1024, y = rand() * 352, r = 1 + rand() * (rand() < 0.1 ? 9 : 3.5), c = rand() < 0.75 ? [170, 175, 150] : rand() < 0.5 ? [196, 150, 70] : [70, 72, 50];   // lichens and moss
    sg.fillStyle = `rgba(${c},${0.18 + rand() * 0.35})`; sg.beginPath(); sg.arc(x, y, r, 0, 7); sg.fill(); }
  const stoneTex = texture(sc1), stoneNorm = normalsFrom(hc1, 5); stoneTex.wrapT = stoneNorm.wrapT = THREE.ClampToEdgeWrapping;
  const stoneMat = tex.wall ? new THREE.MeshStandardMaterial({ map: tex.wall, normalMap: tex.wallN, normalScale: new THREE.Vector2(1.1, 1.1), roughness: 0.95, side: THREE.DoubleSide })
    : new THREE.MeshStandardMaterial({ map: stoneTex, normalMap: stoneNorm, normalScale: new THREE.Vector2(0.6, 0.6), roughness: 0.95, side: THREE.DoubleSide });
  if (tex.wall) { tex.wall.repeat.set(1.5, 0.52); tex.wallN.repeat.set(1.5, 0.52);       // the photo is 2 m square; the wall's pictures run 3 m along and 1.03 m up
    stoneMat.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      float sl = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722)); diffuseColor.rgb = mix(vec3(sl), diffuseColor.rgb, 0.3) * vec3(0.98, 1.0, 1.05) * 1.25;`); };      // greyer, like Highland stone
    stoneMat.customProgramCacheKey = () => 'loch-wall-photo'; }
  const copeMat = new THREE.MeshStandardMaterial({ color: '#8c8a86', roughness: 0.95, flatShading: true });
  const copeGeo = new THREE.BoxGeometry(0.42, 1, 0.13, 3, 3, 1).translate(0, 0.5, 0), cpos = copeGeo.attributes.position;      // rough slabs: a box with its corners knocked about
  for (let i = 0; i < cpos.count; i++) { const x = cpos.getX(i), y = cpos.getY(i), z = cpos.getZ(i), j = k => h2(Math.round(x * 100) + k, Math.round(y * 100) * 7 + Math.round(z * 100) * 13) - 0.5;
    cpos.setXYZ(i, x + j(1) * 0.05, y + j(2) * 0.16 - (y > 0.9 ? Math.abs(x) * 0.5 : 0), z + j(3) * 0.03); }
  copeGeo.deleteAttribute('uv'); copeGeo.computeVertexNormals();

  /* ---------- poles, signs, boulders and houses: the pieces, put in place along the road below ---------- */
  const poleGeo = mergeGeometries([new THREE.CylinderGeometry(0.11, 0.15, 9, 8).translate(0, 4.2, 0), new THREE.BoxGeometry(1.5, 0.12, 0.12).translate(0, 8.2, 0),
    new THREE.CylinderGeometry(0.035, 0.035, 0.18, 6).translate(-0.6, 8.35, 0), new THREE.CylinderGeometry(0.035, 0.035, 0.18, 6).translate(0.6, 8.35, 0)]);
  const [dc, dg] = canvas(256, 256); dg.translate(128, 128); dg.rotate(Math.PI / 4);
  dg.fillStyle = '#eeeae0'; dg.fillRect(-84, -84, 168, 168); dg.strokeStyle = '#1d1d1d'; dg.lineWidth = 4; dg.strokeRect(-76, -76, 152, 152);
  dg.rotate(-Math.PI / 4); dg.fillStyle = '#1a1a1a'; dg.font = 'bold 30px sans-serif'; dg.textAlign = 'center'; dg.fillText('Passing', 0, -4); dg.fillText('Place', 0, 28);
  const signTex = texture(dc); signTex.wrapS = signTex.wrapT = THREE.ClampToEdgeWrapping;
  const signFace = new THREE.PlaneGeometry(0.9, 0.9).translate(0, 1.85, 0.06), signPost = new THREE.BoxGeometry(0.08, 2.2, 0.08).translate(0, 1.1, 0);
  const rock = new THREE.IcosahedronGeometry(1, 2), rp2 = rock.attributes.position;
  for (let i = 0; i < rp2.count; i++) { const v = V(rp2.getX(i), rp2.getY(i), rp2.getZ(i)), k = 0.75 + 0.4 * fbm(v.x * 1.5 + 5, v.z * 1.5 + v.y * 2, 3); rp2.setXYZ(i, v.x * k, Math.max(v.y * k * 0.6, -0.3), v.z * k); } rock.computeVertexNormals();
  const rockTex = texture(sc1); rockTex.repeat.set(0.3, 0.3);
  const house = (() => { const walls = new THREE.BoxGeometry(9, 4.2, 5).translate(0, 2.1, 0), roof = new THREE.CylinderGeometry(0.01, 3.9, 2.6, 4, 1).rotateY(Math.PI / 4).scale(1.68, 1, 0.94).translate(0, 5.5, 0),
    chim = new THREE.BoxGeometry(0.8, 1.6, 0.8).translate(4.1, 6.2, 0), chim2 = new THREE.BoxGeometry(0.8, 1.6, 0.8).translate(-4.1, 6.2, 0), door = new THREE.BoxGeometry(1.0, 2.0, 0.1).translate(0, 1.0, 2.52);
    const paint = (g, r, gg, b) => { g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: g.attributes.position.count }, () => [r, gg, b]).flat(), 3)); return g.toNonIndexed(); };
    return mergeGeometries([paint(walls, 0.86, 0.84, 0.79), paint(roof, 0.16, 0.17, 0.2), paint(chim, 0.8, 0.78, 0.73), paint(chim2, 0.8, 0.78, 0.73), paint(door, 0.25, 0.12, 0.1)].map(g => { g.deleteAttribute('uv'); return g; })); })();
  const lamp = new THREE.PlaneGeometry(0.9, 1.1);

  /* ---------- along the road, built in pieces of 200 m just ahead of the rider and cleared behind ---------- */
  [rock, house, lamp, poleGeo, signFace, signPost, copeGeo, ...bladeKinds, ...Object.values(kinds).map(k => k[0]), ...pines.flat(), ...birches.flat()].forEach(g => { g.userData.shared = true; });
  const HARB = STAGES[STAGES.length - 1].zone === 6;
  const SEGL = 200, segs = new Map(), plantsAt = new Map(), treeTiles = new Map();
  const H32 = (a, b = 0) => h2(Math.floor(a), b * 7919 + 13);                       // a fixed random number for a place along the road
  const zoneS = s => STAGES[zoneAt(Math.max(0, s) * K)].zone;
  const zpS = s => zp(Math.max(0, s) * K);
  const landSide = s => { const q = zpS(s); return q.wetL > 0.5 ? 1 : q.wetR > 0.5 ? -1 : (H32(s / 900, 3) < 0.5 ? -1 : 1); };
  const litMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(4.5, 2.6, 1.1), toneMapped: false }), lit = { material: litMat };
  const houseMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
  const poleMat = new THREE.MeshStandardMaterial({ color: '#4a3a2e', roughness: 0.85 }), wireMat = new THREE.LineBasicMaterial({ color: '#2b2420' });
  const signMat = new THREE.MeshStandardMaterial({ map: signTex, alphaTest: 0.5, roughness: 0.6 }), postMat = new THREE.MeshStandardMaterial({ color: '#8a8a86', roughness: 0.6 });
  const rockMat = new THREE.MeshStandardMaterial(tex.rock ? { roughness: 0.95, map: tex.rock, normalMap: tex.rockN } : { roughness: 0.95, map: rockTex, normalMap: stoneNorm, normalScale: new THREE.Vector2(0.4, 0.4) });
  const riverMat = new THREE.MeshStandardMaterial({ color: '#16222a', roughness: 0.07, metalness: 0.55 });
  riverMat.onBeforeCompile = sh => { sh.uniforms.uTime = time; sh.vertexShader = 'varying vec3 vRW;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vRW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = 'uniform float uTime; varying vec3 vRW;\n' + GLSL_NOISE + sh.fragmentShader.replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
      { vec2 p = vRW.xz * 0.35 + vec2(uTime * 0.6, uTime * 0.2); float e = 0.05; float a = fbm(p), b = fbm(p + vec2(e, 0.0)), c = fbm(p + vec2(0.0, e));
        normal = normalize(normal + (viewMatrix * vec4((a - b) * 3.0, 0.0, (a - c) * 3.0, 0.0)).xyz); }`); };      // the river runs, glinting
  riverMat.customProgramCacheKey = () => 'j-river';
  // snow poles on the pass: tall, banded orange and black, to show the road's edge under snow
  const snowPole = (() => { const g = new THREE.CylinderGeometry(0.035, 0.04, 2.6, 6, 6).translate(0, 1.3, 0), p = g.attributes.position, c = [];
    for (let i = 0; i < p.count; i++) { const y = p.getY(i), band = y > 1.7 ? (Math.floor((y - 1.7) / 0.22) % 2 ? [0.9, 0.35, 0.05] : [0.04, 0.04, 0.04]) : [0.08, 0.08, 0.08]; c.push(...band); }
    g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.userData.shared = true; return g; })();
  const snowPoleMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 });
  // a sign naming each stage, as you come to it
  const stageSign = (() => { const made = new Map(); return i => { if (made.has(i)) return made.get(i);
    const [c, g] = canvas(512, 160); g.fillStyle = '#1f3d2c'; g.fillRect(0, 0, 512, 160); g.strokeStyle = '#e9e4d6'; g.lineWidth = 6; g.strokeRect(8, 8, 496, 144);
    g.fillStyle = '#f1ece0'; g.textAlign = 'center'; g.font = '600 50px sans-serif'; g.fillText(STAGES[i].name, 256, 78, 470); g.font = '26px sans-serif'; g.globalAlpha = 0.8; g.fillText(STAGES[i].note, 256, 122, 470);
    const t = texture(c); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 }); made.set(i, m); return m; }; })();
  // red boards with white chevrons on the outside of the tight bends, and banners over the road at the summit and the finish
  const chevron = dir => { const [c, g] = canvas(256, 160); g.fillStyle = '#b81d1d'; g.fillRect(0, 0, 256, 160); g.fillStyle = '#f4f1ea';
    for (const x0 of [40, 110, 180]) { g.beginPath(); const a = dir > 0 ? [x0 - 22, x0 + 22] : [x0 + 22, x0 - 22]; g.moveTo(a[0], 22); g.lineTo(a[1], 80); g.lineTo(a[0], 138); g.lineTo(a[0] + (dir > 0 ? 22 : -22), 138); g.lineTo(a[1] + (dir > 0 ? 22 : -22), 80); g.lineTo(a[0] + (dir > 0 ? 22 : -22), 22); g.closePath(); g.fill(); }
    const t = texture(c); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return new THREE.MeshStandardMaterial({ map: t, roughness: 0.5 }); };
  const chevMat = { 1: chevron(1), [-1]: chevron(-1) }, chevGeo = new THREE.PlaneGeometry(0.95, 0.6).translate(0, 1.15, 0.03), chevPost = new THREE.BoxGeometry(0.06, 1.2, 0.06).translate(0, 0.6, 0);
  chevGeo.userData.shared = chevPost.userData.shared = true;
  const bends = (() => { const out = [], A = { p: V(0, 0, 0), t: V(0, 0, 0), r: V(0, 0, 0) }, B = { p: V(0, 0, 0), t: V(0, 0, 0), r: V(0, 0, 0) };    // where the road bends tighter than 45 m, and which way
    for (let s = 8; s < FIN - 8; s += 4) { road.at(s - 7, A); road.at(s + 7, B); const turn = A.r.x * (B.t.x - A.t.x) + A.r.z * (B.t.z - A.t.z), ang = Math.acos(clamp(A.t.x * B.t.x + A.t.z * B.t.z, -1, 1));
      if (ang / 14 > 1 / 45) out.push([s, turn > 0 ? 1 : -1]); } return out; })();
  const banner = (text, sub, col) => { const [c, g] = canvas(1024, 160); g.fillStyle = col; g.fillRect(0, 0, 1024, 160); g.fillStyle = '#fff'; g.textAlign = 'center';
    g.font = '700 74px sans-serif'; g.fillText(text, 512, sub ? 82 : 104, 980); if (sub) { g.font = '34px sans-serif'; g.globalAlpha = 0.85; g.fillText(sub, 512, 132, 980); }
    const t = texture(c); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.8, side: THREE.DoubleSide }), W = 2 * TAR + 2.4;
    const grp = new THREE.Group(), cloth = new THREE.Mesh(new THREE.PlaneGeometry(W, W * 160 / 1024), m); cloth.position.y = 4.1; grp.add(cloth);
    for (const x of [-W / 2, W / 2]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 4.9, 8).translate(0, 2.45, 0), postMat); p.position.x = x; grp.add(p); }
    grp.traverse(o => { if (o.isMesh) { o.castShadow = true; o.layers.set(NEAR); } }); return grp; };
  const SUMMIT = STARTS[2] / K, BANNERS = [[SUMMIT, () => banner(STAGES[2].name, Math.round(STAGES[2].y[0]) + ' m', '#1f3d2c')], [FIN - 40, () => banner('FINISH', '', '#9a1c1c')]];
  const pastel = [[0.88, 0.86, 0.8], [0.9, 0.84, 0.66], [0.72, 0.8, 0.86], [0.88, 0.72, 0.72], [0.86, 0.86, 0.62], [0.78, 0.84, 0.74], [0.92, 0.9, 0.86]];
  const P2 = { p: V(0, 0, 0), t: V(0, 0, 0), r: V(0, 0, 0) };
  const place = (s, off, out = V(0, 0, 0)) => { road.at(s, P2); return out.set(P2.p.x + P2.r.x * off, 0, P2.p.z + P2.r.z * off); };
  const yaw = () => Math.atan2(P2.t.x, P2.t.z);
  const inst = (geo, mat, list, opts = {}) => { if (!list.length) return null; const im = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((it, i) => { im.setMatrixAt(i, it.m); if (it.c) im.setColorAt(i, it.c); }); im.computeBoundingSphere();
    im.castShadow = opts.cast !== false; im.receiveShadow = true; if (opts.near) im.layers.set(NEAR); scene.add(im); return im; };
  const M4 = (x, y, z, a, sx = 1, sy = sx, sz = sx, rx = 0, rz = 0) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, a, rz, 'YXZ')), V(sx, sy, sz));
  const wallOn = (s, side) => { const z = zoneS(s), p = [0.5, 0.86, 0.9, 1.1, 0.55, 0.47, 0.6][z]; return fbm(s / 260, side > 0 ? 9.1 : 3.3) > p; };
  const buildSeg = k => {
    const s0 = k * SEGL, s1 = Math.min(FIN, s0 + SEGL), out = []; if (s0 >= FIN || s1 <= 0) return out;
    const z = zoneS(s0 + 100), q = zpS(s0 + 100), quay = HARB && s1 > FIN - 520;
    // the tarmac and the verges
    const tm = new THREE.Mesh(ribbon(s0, s1, 1.5, [-TAR, 0, TAR].map(o => [o, p => p.y + 0.04]), (off, s) => [(off + TAR) / (2 * TAR), s / 12]), tarmacMat); tm.receiveShadow = true; tm.layers.set(NEAR); scene.add(tm); out.push(tm);
    const vergeAcross = [TAR - 0.25, TAR, 3.5, 4.1, 4.8, 5.4, 6.1, 6.9, 7.7, BANK, BANK + 1.2];
    for (const side of [-1, 1]) { if (quay && side < 0) continue;
      const vm = new THREE.Mesh(ribbon(s0, s1, 1.5, vergeAcross.map(o => [side * o, (p, off) => o > BANK ? p.y - 1.4 : vergeY(p.y, Math.abs(off))]), off => [clamp((Math.abs(off) - TAR) / (BANK - TAR), 0, 1), 0]), vergeMat); vm.receiveShadow = true; scene.add(vm); out.push(vm); }
    if (quay) {                                        // the quay: paving to the edge, then a stone wall down into the harbour
      const a = Math.max(s0, FIN - 520), top = new THREE.Mesh(ribbon(a, s1, 1.5, [-(TAR - 0.25), -7.5].map(o => [o, p => p.y - 0.02]), (off, s) => [s / 3, off / 3]), stoneMat), face = new THREE.Mesh(ribbon(a, s1, 1.5, [[-7.5, 0], [-7.5, 1]].map(([o, w]) => [o, p => w ? -1.2 : p.y - 0.02]), (off, s, j) => [s / 3, j ? 0 : 3.6 / 1.03]), stoneMat);
      for (const m of [top, face]) { m.material = stoneMat; m.castShadow = m.receiveShadow = true; m.layers.set(NEAR); scene.add(m); out.push(m); } }
    // dry-stone walls, where the zone has them
    const wallParts = [], copes = [];
    for (const side of [-1, 1]) { if (q.wetL > 0.5 && side < 0 && z !== 0) continue; if (quay && side < 0) continue;
      let from = null; for (let s = s0; s <= s1; s += 1) { const on = wallOn(s, side) && s < FIN - 30 && (z !== 6 || s < FIN - 1800);
        if (on && from === null) from = s; if ((!on || s >= s1) && from !== null) { const to = s; if (to - from >= 6) {
          const off = t => side * (VERGE + 0.6 + 0.5 * fbm(t / 40, 5)), base = (p, o) => groundY(p.x + P2.r.x * o, p.z + P2.r.z * o) - 0.15, WH = 1.12;
          const strip = (oa, ha, ob, hb, va, vb) => { const P = [], U = [], I = [], rows = Math.max(1, Math.ceil((to - from) / 0.75));
            for (let i = 0; i <= rows; i++) { const t = Math.min(to, from + i * 0.75); road.at(t, P2); const o = off(t), y0 = base(P2.p, o);
              for (const [oo, hh, vv] of [[oa, ha, va], [ob, hb, vb]]) { const w = o + oo * side; P.push(P2.p.x + P2.r.x * w, y0 + hh, P2.p.z + P2.r.z * w); U.push(t / 3, vv); }
              if (i < rows) { const a = i * 2; I.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } }
            const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); return g; };
          const flip = g => { const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) [ix[i + 1], ix[i + 2]] = [ix[i + 2], ix[i + 1]]; return g; };
          const nearF = strip(-0.33, -0.1, -0.2, WH, 0, WH / 1.03), farF = strip(0.33, -0.1, 0.2, WH, 0, WH / 1.03), topF = strip(-0.2, WH, 0.2, WH, 0.2, 0.62);
          for (const g of side > 0 ? [flip(nearF), farF, flip(topF)] : [nearF, flip(farF), topF]) { g.computeVertexNormals(); wallParts.push(g.toNonIndexed()); }
          for (let t = from + 0.3; t < to - 0.3; t += 0.085 + H32(t * 50, 2) * 0.05) { road.at(t, P2); const o = off(t), y0 = base(P2.p, o), r = H32(t * 77, 5);
            copes.push({ m: M4(P2.p.x + P2.r.x * o, y0 + WH - 0.05, P2.p.z + P2.r.z * o, yaw() + (r - 0.5) * 0.2, 0.85 + r * 0.3, 0.15 + r * 0.1, 0.8 + H32(t * 91, 6) * 0.8, 0.18 + (r - 0.5) * 0.25), c: tint.setRGB(0.42 + r * 0.38, 0.42 + r * 0.38, (0.42 + r * 0.38) * 1.02).clone() }); } }
          from = null; } } }
    if (wallParts.length) { const w = new THREE.Mesh(mergeGeometries(wallParts), stoneMat); w.castShadow = w.receiveShadow = true; w.layers.set(NEAR); scene.add(w); out.push(w); }
    out.push(inst(copeGeo, copeMat, copes, { near: true }));
    // telegraph poles on the land side; each piece wires its own poles to the next one along
    if (z === 0 || z === 4 || z === 5 || (z === 6 && s0 < FIN - 1500) || (z === 1 && s0 < (STARTS[1] + 2500) / K)) {
      const ps = []; for (let j = Math.ceil(s0 / 55); j * 55 < s1 + 55; j++) { const s = j * 55 + (H32(j, 8) - 0.5) * 10, side = landSide(s), o = side * (VERGE + 2.6), p = place(s, o), y = groundY(p.x, p.z);
        if (y < 1) { ps.push(null); continue; } ps.push({ s, m: M4(p.x, y - 0.8, p.z, yaw() + Math.PI / 2, 1, 1, 1, (H32(j, 9) - 0.5) * 0.06) }); }
      out.push(inst(poleGeo, poleMat, ps.filter(p => p && p.s >= s0 && p.s < s1)));
      const wire = []; for (let i = 0; i + 1 < ps.length; i++) { const a = ps[i], b = ps[i + 1]; if (!a || !b || a.s < s0 || a.s >= s1) continue;
        for (const xo of [-0.6, 0.6]) { const p0 = V(xo, 8.45, 0).applyMatrix4(a.m), p1 = V(xo, 8.45, 0).applyMatrix4(b.m), sag = 0.5 + p0.distanceTo(p1) * 0.008;
          for (let k2 = 0; k2 < 12; k2++) for (const t of [k2 / 12, (k2 + 1) / 12]) { const p = p0.clone().lerp(p1, t); p.y -= sag * 4 * t * (1 - t); wire.push(p.x, p.y, p.z); } } }
      if (wire.length) { const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wire, 3)); const l = new THREE.LineSegments(wg, wireMat); scene.add(l); out.push(l); } }
    // snow poles over the pass and the moor
    if (z === 1 || z === 2) { const sp = []; for (let j = Math.ceil(s0 / 36); j * 36 < s1; j++) { if (z === 1 && j * 36 < (STARTS[1] + 3500) / K) continue;
        for (const side of [-1, 1]) { const p = place(j * 36, side * 4.7); sp.push({ m: M4(p.x, groundY(p.x, p.z) - 0.25, p.z, 0, 1, 1, 1, (H32(j, side + 20) - 0.5) * 0.08) }); } }
      out.push(inst(snowPole, snowPoleMat, sp, { near: true })); }
    // passing places, and a sign at the start of each stage
    const sg = []; for (let j = Math.ceil(s0 / 330); j * 330 < s1; j++) { const s = j * 330 + H32(j, 11) * 90; if (s >= s1 || z === 6) continue; const p = place(s, -(TAR + 1.7)); sg.push({ m: M4(p.x, groundY(p.x, p.z) - 0.1, p.z, Math.atan2(-P2.t.x, -P2.t.z)) }); }
    out.push(inst(signFace, signMat, sg, { near: true })); out.push(inst(signPost, postMat, sg, { near: true }));
    STAGES.forEach((st, i) => { const s = STARTS[i] / K + 40; if (i === 0 || s < s0 || s >= s1) return; const side = landSide(s), p = place(s, side * (TAR + 2.4)), y = groundY(p.x, p.z), a = Math.atan2(-P2.t.x, -P2.t.z);
      const board = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.75).translate(0, 2.0, 0.06), stageSign(i)), posts = new THREE.Mesh(mergeGeometries([new THREE.BoxGeometry(0.08, 2.4, 0.08).translate(-0.9, 1.2, 0), new THREE.BoxGeometry(0.08, 2.4, 0.08).translate(0.9, 1.2, 0)]), postMat);
      for (const m of [board, posts]) { m.position.set(p.x, y - 0.1, p.z); m.rotation.y = a; m.castShadow = true; m.layers.set(NEAR); scene.add(m); out.push(m); } });
    const cv = []; let lastC = -99; for (const [s, dir] of bends) { if (s < s0 || s >= s1 || s - lastC < 9) continue; lastC = s; const p = place(s, -dir * (TAR + 1.7)), y = groundY(p.x, p.z);
      cv.push({ m: M4(p.x, y - 0.05, p.z, Math.atan2(-P2.t.x, -P2.t.z)), dir }); }
    for (const d of [1, -1]) { const l = cv.filter(c => c.dir === d); out.push(inst(chevGeo, chevMat[d], l, { near: true })); out.push(inst(chevPost, postMat, l, { near: true })); }
    for (const [s, make] of BANNERS) if (s >= s0 && s < s1) { const b = make(); road.at(s, P2); b.position.set(P2.p.x, P2.p.y, P2.p.z); b.rotation.y = Math.atan2(-P2.t.x, -P2.t.z); /* facing the riders coming up to it */ scene.add(b); out.push(b); }
    // boulders by the road
    const rk = []; const nR = [16, 34, 40, 10, 18, 22, 4][z]; for (let j = 0; j < nR; j++) { const s = s0 + H32(k * 97 + j, 30) * SEGL, side = H32(k * 97 + j, 31) < 0.5 ? -1 : 1, o = side * (10 + Math.pow(H32(k * 97 + j, 32), 1.5) * 60), p = place(s, o), y = groundY(p.x, p.z), sz = 0.25 + Math.pow(H32(k * 97 + j, 33), 2.5) * 1.6;
      if (y < -0.5) continue; const v = 0.6 + H32(k * 97 + j, 34) * 0.35; rk.push({ m: M4(p.x, y - sz * 0.15, p.z, H32(k * 97 + j, 35) * 6, sz), c: tint.setRGB(v, v * 0.98, v * 0.94).clone() }); }
    out.push(inst(rock, rockMat, rk));
    // crofts here and there, and the houses of Port Ròn along the last stretch
    const hs = [], ls = [];
    const addHouse = (x, y, zz, a, col, sc2 = 1) => { const m = M4(x, y - 0.3, zz, a, sc2); hs.push({ m, c: new THREE.Color(...col) }); for (const wx of [-2.4, 2.4]) ls.push({ m: m.clone().multiply(new THREE.Matrix4().makeTranslation(wx, 2.1, 2.52)) }); };
    if ((z === 0 || z === 4 || z === 5) && H32(k, 40) < 0.16) { const s = s0 + H32(k, 41) * SEGL, side = landSide(s), o = side * (28 + H32(k, 42) * 45), p = place(s, o), y = groundY(p.x, p.z);
      if (y > 1.5) addHouse(p.x, y, p.z, Math.atan2(-P2.r.x * side, -P2.r.z * side), [0.86, 0.84, 0.79]); }
    if (z === 6) for (let s = Math.max(s0, FIN - 1700); s < s1 - 4 && s < FIN - 40; s += 12 + H32(s, 43) * 4) { for (const side of s > FIN - 520 ? [1] : [1, -1]) { if (side < 0 && H32(s, 44) < 0.45) continue;
      const o = side * (11.5 + H32(s, 45) * 2), p = place(s, o), y = groundY(p.x, p.z); if (y < 1.2) continue; addHouse(p.x, y, p.z, Math.atan2(-P2.r.x * side, -P2.r.z * side), pastel[Math.floor(H32(s, 46 + side) * pastel.length)], 0.92 + H32(s, 47) * 0.2); } }
    out.push(inst(house, houseMat, hs)); out.push(inst(lamp, litMat, ls, { cast: false }));
    // the river in the glen, on the right below the road
    if (STAGES[zoneAt((s0 + 100) * K)].river) { const rv = new THREE.Mesh(ribbon(s0, s1, 3, [21, 25, 31, 37, 41].map(o => [o, p => p.y - 3.2]), (off, s) => [off, s]), riverMat); rv.receiveShadow = true; scene.add(rv); out.push(rv); }
    // the harbour's end: lamps along the quay, boats at their moorings, and the end of the road
    if (HARB && s1 > FIN - 520) { const lamps = [], glows = [], boats = [];
      for (let s = Math.max(s0, FIN - 500); s < s1 && s < FIN; s += 26) { const p = place(s, -6.8); lamps.push({ m: M4(p.x, P2.p.y - 0.05, p.z, 0) }); glows.push({ m: M4(p.x, P2.p.y + 4.25, p.z, 0, 0.55) }); }
      out.push(inst(lampPost, postMat, lamps, { near: true })); out.push(inst(glowBall, glowMat, glows, { cast: false }));
      for (let i = 0; i < 6; i++) { const s = FIN - 480 + i * 75 + H32(i, 50) * 30; if (s < s0 || s >= s1) continue; const p = place(s, -(15 + H32(i, 51) * 22));
        const b = boatMesh(); b.scale.setScalar(0.32 + H32(i, 52) * 0.12); b.children.forEach(c => { if (c.material && c.material.isShaderMaterial) c.visible = false; }); b.position.set(p.x, 0.12, p.z); b.rotation.y = yaw() + (H32(i, 53) - 0.5) * 0.6; b.userData.lights(0.6); scene.add(b); out.push(b); boatsBob.push(b); } }
    return out.filter(Boolean); };
  const lampPost = mergeGeometries([new THREE.CylinderGeometry(0.06, 0.09, 4.2, 8).translate(0, 2.1, 0), new THREE.BoxGeometry(0.34, 0.5, 0.34).translate(0, 4.25, 0)]); lampPost.userData.shared = true;
  const glowBall = new THREE.SphereGeometry(0.4, 10, 8); glowBall.userData.shared = true;
  const harbourGlow = { value: 0.3 }, glowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 2.1, 1.0), toneMapped: false }), boatsBob = [];
  // the plants by the road, in pieces of 50 m close to the rider
  const PCH = 50;
  const buildPlants = c => {
    const s0 = c * PCH, out = []; if (s0 >= FIN - 10 || s0 < 0) return out; const z = zoneS(s0 + 25);
    const wHeath = [0.9, 1.4, 1.9, 0.5, 0.7, 0.25, 0.1][z], wBrack = [0.85, 0.5, 0.3, 1.4, 1.1, 0.2, 0.1][z], wStraw = [1, 1.2, 1.1, 0.6, 0.7, 0.5, 0.5][z], dens = [1, 0.8, 0.9, 0.6, 0.9, 0.85, 0.35][z];
    const lists = { grass: [], straw: [], heather: [], bracken: [], vgrass: [], vstraw: [] }, pr = kit.random(c * 7 + 11);
    const put = (kind, x, y, zz, k) => lists[kind].push([x, y, zz, k, pr() * Math.PI * 2]);
    const N1 = Math.round(10000 * dens * PCH / 60);
    for (let i = 0; i < N1; i++) { const s = s0 + pr() * PCH, side = pr() < 0.5 ? -1 : 1, off = TAR + 0.1 + Math.pow(pr(), 1.9) * 70; road.at(s, P2);
      const x = P2.p.x + P2.r.x * side * off + (pr() - 0.5) * 1.5, zz = P2.p.z + P2.r.z * side * off + (pr() - 0.5) * 1.5, d = Math.abs(off);
      const y = d < BANK ? vergeY(P2.p.y, d) : (tileH(x, zz) ?? height(x, zz)); if (y < WATER + 1.2) continue;
      if (z === 6 && d > 9) continue;
      const heather = clamp(heatherAt(x, zz) * wHeath, 0, 1), bracken = clamp(brackenAt(x, zz) * wBrack, 0, 1), r = pr(), verge = d < VERGE - 0.3;
      const kind = verge ? (pr() < 0.75 ? 'vgrass' : 'vstraw') : r < heather * 0.9 ? 'heather' : r < heather * 0.9 + bracken * 0.85 ? 'bracken' : pr() < clamp(strawAt(x, zz) * wStraw, 0, 1) * 0.9 + 0.05 ? 'straw' : 'grass';
      const big = kind === 'bracken' ? 0.9 + pr() * 0.5 : kind === 'heather' ? 0.45 + pr() * 0.35 : verge ? 0.3 + pr() * 0.3 * ss(d, TAR, VERGE) : 0.6 + pr() * 0.6;
      put(kind, x, y - 0.13 * big, zz, big); }
    for (let i = 0; i < Math.round(3300 * PCH / 60); i++) { const s = s0 + pr() * PCH, side = pr() < 0.5 ? -1 : 1, off = TAR + 0.05 + pr() * (VERGE + 1.5 - TAR); road.at(s, P2);
      const k2 = 0.28 + pr() * 0.22; put(pr() < 0.8 ? 'grass' : 'straw', P2.p.x + P2.r.x * side * off, vergeY(P2.p.y, off) - 0.13 * k2, P2.p.z + P2.r.z * side * off, k2); }
    for (const [kind, list] of Object.entries(lists)) { if (!list.length) continue; const im = new THREE.InstancedMesh(kinds[kind][0], kinds[kind][1], list.length);
      list.forEach(([x, y, zz, k2, a], i) => { im.setMatrixAt(i, mx.compose(at.set(x, y, zz), q.setFromAxisAngle(UP, a), sc.set(k2 * (kind === 'heather' ? 1.6 : 1.4), k2, k2 * (kind === 'heather' ? 1.6 : 1.4))));
        const v = 0.78 + pr() * 0.4; im.setColorAt(i, tint.setRGB(v * (0.95 + pr() * 0.1), v, v * (0.92 + pr() * 0.1))); });
      im.computeBoundingSphere(); im.receiveShadow = true; im.castShadow = kind === 'bracken' || kind === 'heather'; im.layers.set(NEAR); scene.add(im); out.push(im); }
    // real blades along the verges
    const bl = bladeKinds.map(() => []); if (z !== 6) for (let i = 0; i < Math.round(2600 * PCH / 25); i++) { const s = s0 + pr() * PCH, side = pr() < 0.5 ? -1 : 1, off = TAR + 0.05 + Math.pow(pr(), 1.3) * (VERGE + 2 - TAR); road.at(s, P2);
      const x = P2.p.x + P2.r.x * side * off, zz = P2.p.z + P2.r.z * side * off, y = off < BANK ? vergeY(P2.p.y, off) : (tileH(x, zz) ?? height(x, zz)); if (y < WATER + 1.2) continue;
      let v = (pr() * 6) | 0; if (pr() < strawAt(x, zz) * 0.7 * wStraw) v = 3 + ((pr() * 2) | 0); bl[v].push([x, y - 0.02, zz, 0.8 + pr() * 0.5 * ss(off, TAR, VERGE + 1), pr() * 6.283]); }
    const blades = [];
    bl.forEach((list, v) => { if (!list.length) return; const im = new THREE.InstancedMesh(bladeKinds[v], bladeMat, list.length);
      list.forEach(([x, y, zz, k2, a], i) => { im.setMatrixAt(i, mx.compose(at.set(x, y, zz), q.setFromAxisAngle(UP, a), sc.set(k2, k2 * (0.85 + pr() * 0.3), k2))); const cc = 0.8 + pr() * 0.4; im.setColorAt(i, tint.setRGB(cc, cc, cc * (0.95 + pr() * 0.1))); });
      im.computeBoundingSphere(); im.receiveShadow = true; im.layers.set(NEAR); scene.add(im); out.push(im); blades.push(im); });
    return { list: out, blades, centre: road.at(s0 + PCH / 2).p.clone() }; };
  // trees, on the tiles near the rider: a pinewood, birches in the glen and by the water, a few lone pines on the moor
  const treeMats = { pine: [pineBark, pineLeaf], birch: [barkMat, birchLeaf] };
  const buildTrees = (ti, tj) => {
    const x0 = ti * TILE, z0 = tj * TILE, tr = kit.random(ti * 7919 + tj * 104729 + 5), lists = new Map(), out = [];
    const g = guessAt(x0 + TILE / 2, z0 + TILE / 2); if (g.k < 0 || g.d > 1300) return out;
    const n0 = nearAt(x0 + TILE / 2, z0 + TILE / 2, g.k), z = STAGES[zoneAt(n0.s)].zone;
    const per = [2400, 5200, 9000, 260, 1300, 9000, 2600][z], count = Math.round(TILE * TILE / per);
    for (let i = 0; i < count; i++) { const x = x0 + tr() * TILE, zz = z0 + tr() * TILE, n = nearAt(x, zz, n0.i, 260); if (n.d < 9 || (n.d < 30 && tr() < 0.5)) continue;
      const grove = fbm(x / 240 + 8, zz / 240, 3); if (z !== 3 && grove < 0.48) continue; if (z === 3 && grove < 0.3) continue;
      const y = tileH(x, zz) ?? height(x, zz, n.i); if (y < 1.5) continue;
      const birch = z === 4 || z === 6 ? tr() < 0.75 : z === 0 ? (y < 14 ? tr() < 0.7 : tr() < 0.3) : z === 3 ? tr() < 0.08 : tr() < 0.15;
      const shapes = birch ? birches : pines, v = (tr() * shapes.length) | 0, key = (birch ? 'b' : 'p') + v;
      if (!lists.has(key)) lists.set(key, []); lists.get(key).push([x, y, zz, 0.75 + tr() * 0.5, tr() * 6.283, (tr() * (birch ? 5 : 4)) | 0, 0.9 + tr() * 0.2]); }
    const recs = [];
    for (const [key, list] of lists) { const birch = key[0] === 'b', [wood, leaves] = (birch ? birches : pines)[+key.slice(1)], [bark, leaf] = treeMats[birch ? 'birch' : 'pine'], cols = birch ? birchCols : pineCols;
      for (const [geom, mat] of [[wood, bark], [leaves, leaf]]) { const im = new THREE.InstancedMesh(geom, mat, list.length);
        list.forEach(([x, y, zz, k2, a, c, ky], i) => { im.setMatrixAt(i, mx.compose(at.set(x, y - 0.25, zz), q.setFromAxisAngle(UP, a), sc.set(k2, k2 * ky, k2))); if (mat === leaf) im.setColorAt(i, tint.copy(cols[c]));
          if (mat === bark) recs.push({ x, y, z: zz, k: k2, ky, a, c, birch, v: +key.slice(1), wood: im, i }); else recs[recs.length - list.length + i].leaf = im; });
        if (mat.userData.depth) im.customDepthMaterial = mat.userData.depth; im.computeBoundingSphere(); im.castShadow = true; im.receiveShadow = true; scene.add(im); out.push(im); } }
    out.recs = recs; return out; };
  const pineCols = ['#3c5632', '#46603a', '#34502f', '#4d6440'].map(c => new THREE.Color(c)), birchCols = ['#c9a23c', '#b9922f', '#a89a44', '#d4ad4a', '#8f8e3e'].map(c => new THREE.Color(c));

  /* ---------- close up, the trees are TreeGen's (github.com/SamG-Coder/ProcThreeTree, MIT): grown from its Scots Pine and
     Silver Birch recipes, reduced to about 6,000 triangles each and stored in trees/. Within NEAR_R of the rider they take the
     place of the simple trees above, which are hidden there; further off the simple trees stand as before. ---------- */
  const NEAR_R = 140, NEAR_MAX = 420, near = { kinds: null, set: new Set(), wait: 0 }, zero = new THREE.Matrix4().makeScale(0, 0, 0);
  const growKind = async (name, birch) => {
    const buf = await (await fetch(kit.file('trees/' + name + '.bin'))).arrayBuffer(), hl = new DataView(buf).getUint32(0, true);
    const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl))); let o = 4 + ((hl + 3) & ~3);
    const take = (T, n) => { o = (o + 3) & ~3; const a = new T(buf, o, n); o += a.byteLength; return a; };
    const geoms = head.parts.map(pt => { const pos = take(Uint16Array, pt.n * 3), nrm = take(Int8Array, pt.n * 4), uv = take(Float32Array, pt.n * 2), col = take(Uint8Array, pt.n * 4), idx = take(Uint16Array, pt.i);
      const P = new Float32Array(pt.n * 3); for (let i = 0; i < pt.n; i++) for (let k = 0; k < 3; k++) P[i * 3 + k] = pt.lo[k] + pos[i * 3 + k] / 65535 * pt.sz[k];
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(nrm, 4), 3, 0, true));
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(col, 4), 3, 0, true)); g.setIndex(new THREE.BufferAttribute(idx, 1));
      g.computeBoundingSphere(); return g; });
    const pic = (f, srgb) => { const t = kit.texture('trees/' + name + '-' + f, { srgb }); t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
    const bark = swayTree(new THREE.MeshStandardMaterial({ vertexColors: true, map: pic('bark.jpg'), normalMap: pic('bark-normal.jpg', false), roughness: 0.95 }), 'tg-bark', false);
    const lmap = pic('leaf.png'); lmap.wrapS = lmap.wrapT = THREE.ClampToEdgeWrapping;
    const leaf = swayTree(new THREE.MeshStandardMaterial({ vertexColors: true, map: lmap, normalMap: pic('leaf-normal.jpg', false), alphaTest: 0.43, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.8, color: new THREE.Color(1, 1, 1).multiplyScalar(TG_LEAF) }), 'tg-leaf', true);
    leaf.userData.depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: lmap, alphaTest: 0.43 });
    return [[geoms[0], bark], [geoms[1], leaf]].map(([g, m]) => { const im = new THREE.InstancedMesh(g, m, NEAR_MAX); im.count = 0; im.frustumCulled = false; im.castShadow = im.receiveShadow = true;
      if (m.userData.depth) im.customDepthMaterial = m.userData.depth; if (m === leaf) im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(NEAR_MAX * 3).fill(1), 3); scene.add(im); return im; }); };
  const TG_LEAF = 1.6;
  Promise.all([['pine-0'], ['pine-1'], ['pine-2'], ['birch-0', 1], ['birch-1', 1]].map(([n, b]) => growKind(n, b))).then(k => { near.kinds = { pine: k.slice(0, 3), birch: k.slice(3) }; }).catch(err => console.warn('TreeGen trees did not load:', err));
  const pineTG = ['#f2f6ee', '#e6eee0', '#dde8d8', '#f8f8f0'].map(c => new THREE.Color(c)), birchTG = ['#ffffff', '#f4ead8', '#ffefd0', '#efe6cc', '#e8e2c8'].map(c => new THREE.Color(c));
  const nearStep = dt => {
    if (!near.kinds || (near.wait -= dt) > 0) return; near.wait = 0.2;
    const cx = camera.position.x, cz = camera.position.z, want = [];
    for (const list of treeTiles.values()) for (const r of list.recs || []) { const d = Math.hypot(r.x - cx, r.z - cz); if (d < (near.set.has(r) ? NEAR_R + 15 : NEAR_R)) want.push([d, r]); }
    want.sort((a, b) => a[0] - b[0]); if (want.length > NEAR_MAX) want.length = NEAR_MAX;
    const now = new Set(want.map(w => w[1])), dirty = new Set();
    for (const r of near.set) if (!now.has(r)) { mx.compose(at.set(r.x, r.y - 0.25, r.z), q.setFromAxisAngle(UP, r.a), sc.set(r.k, r.k * r.ky, r.k)); r.wood.setMatrixAt(r.i, mx); r.leaf.setMatrixAt(r.i, mx); dirty.add(r.wood).add(r.leaf); }
    for (const r of now) if (!near.set.has(r)) { r.wood.setMatrixAt(r.i, zero); r.leaf.setMatrixAt(r.i, zero); dirty.add(r.wood).add(r.leaf); }
    for (const im of dirty) im.instanceMatrix.needsUpdate = true;
    near.set = now;
    for (const ks of [near.kinds.pine, near.kinds.birch]) for (const [w, l] of ks) w.count = l.count = 0;
    for (const r of now) { const ks = r.birch ? near.kinds.birch : near.kinds.pine, [w, l] = ks[r.v % ks.length], n = w.count++; l.count++;
      const s = r.k * (r.birch ? 0.85 : 0.95); mx.compose(at.set(r.x, r.y - 0.15, r.z), q.setFromAxisAngle(UP, r.a), sc.set(s, s * r.ky, s)); w.setMatrixAt(n, mx); l.setMatrixAt(n, mx); l.setColorAt(n, (r.birch ? birchTG : pineTG)[r.c % (r.birch ? 5 : 4)]); }
    for (const ks of [near.kinds.pine, near.kinds.birch]) for (const [w, l] of ks) { w.instanceMatrix.needsUpdate = l.instanceMatrix.needsUpdate = true; if (l.instanceColor) l.instanceColor.needsUpdate = true; }
  };

  /* ---------- the streaming: what should exist near the rider, built a little at a time ---------- */
  const R_TILE = 1250, R_TREE = 700, SEG_AHEAD = 1700, SEG_BEHIND = 300, PL_AHEAD = 320, PL_BEHIND = 120;
  const plantChunks = new Map();
  const stream = (budget, st) => {
    const t0 = performance.now(), cxp = camera.position.x, czp = camera.position.z, s = st.s, todo = [];
    // what is wanted, nearest first
    const ti0 = Math.floor((cxp - R_TILE) / TILE), ti1 = Math.floor((cxp + R_TILE) / TILE), tj0 = Math.floor((czp - R_TILE) / TILE), tj1 = Math.floor((czp + R_TILE) / TILE);
    for (let i = ti0; i <= ti1; i++) for (let j = tj0; j <= tj1; j++) { const d = Math.hypot((i + 0.5) * TILE - cxp, (j + 0.5) * TILE - czp), kk = tkey(i, j);
      if (d < R_TILE && !tiles.has(kk)) todo.push([d * 0.5, () => tiles.set(kk, makeTile(i, j))]);
      if (d < R_TREE && tiles.has(kk) && !treeTiles.has(kk)) todo.push([d + 150, () => treeTiles.set(kk, buildTrees(i, j))]); }
    for (let k = Math.floor((s - SEG_BEHIND) / SEGL); k * SEGL < s + SEG_AHEAD; k++) if (!segs.has(k) && k >= 0 && k * SEGL < FIN) todo.push([Math.abs(k * SEGL + 100 - s) * 0.6 + 40, () => segs.set(k, buildSeg(k))]);
    for (let c = Math.floor((s - PL_BEHIND) / PCH); c * PCH < s + PL_AHEAD; c++) if (!plantChunks.has(c) && c >= 0 && c * PCH < FIN) todo.push([Math.abs(c * PCH + 25 - s) + 60, () => plantChunks.set(c, buildPlants(c))]);
    todo.sort((a, b) => a[0] - b[0]); if (todo.length && todo[0][0] < RSWAP * 0.5) budget = Math.max(budget, 14);      // ground missing close by: catch up quickly
    for (const [, job] of todo) { if (performance.now() - t0 > budget) break; job(); }
    // what is no longer needed
    for (const [kk, t] of tiles) { const [i, j] = tdec(kk); if (Math.hypot((i + 0.5) * TILE - cxp, (j + 0.5) * TILE - czp) > R_TILE + 250) { dropMesh(t.mesh); tiles.delete(kk); } }
    for (const [kk, list] of treeTiles) { const [i, j] = tdec(kk); if (Math.hypot((i + 0.5) * TILE - cxp, (j + 0.5) * TILE - czp) > R_TREE + 200) { list.forEach(dropMesh); treeTiles.delete(kk); } }
    for (const [k, list] of segs) if (k * SEGL + SEGL < s - SEG_BEHIND - 200 || k * SEGL > s + SEG_AHEAD + 400) { list.forEach(m => { dropMesh(m); const b = boatsBob.indexOf(m); if (b >= 0) boatsBob.splice(b, 1); }); segs.delete(k); }
    for (const [c, ch] of plantChunks) if (c * PCH + PCH < s - PL_BEHIND - 60 || c * PCH > s + PL_AHEAD + 150) { ch.list.forEach(dropMesh); plantChunks.delete(c); }
    return todo.length; };

  /* ---------- the evening passes: on a long ride the sun goes down, the lamps come on and the first stars come out ---------- */
  // ride time in minutes → how the light is. It holds at the blue hour after about an hour: riding in the dark is no fun
  const EVE = [
    { m: 0, elev: 4.9, sun: '#ffb27a', si: 4.2, sky: '#aab0c8', gnd: '#5a4630', hi: 1.55, exp: 1.2, fog: '#b8a2a8', lamps: 0.6, stars: 0, cloud: 1 },
    { m: 20, elev: 2.6, sun: '#ff9d5e', si: 3.7, sky: '#a8a8c4', gnd: '#56432f', hi: 1.4, exp: 1.25, fog: '#b49aa2', lamps: 0.8, stars: 0, cloud: 1 },
    { m: 35, elev: 0.5, sun: '#ff7c42', si: 2.4, sky: '#9a98bc', gnd: '#4c3c30', hi: 1.15, exp: 1.35, fog: '#a88c9a', lamps: 1.4, stars: 0, cloud: 0.95 },
    { m: 48, elev: -2.6, sun: '#ff6a3c', si: 0, sky: '#7a88c0', gnd: '#34303a', hi: 1.35, exp: 1.35, fog: '#6a6c8c', lamps: 2.4, stars: 0.4, cloud: 0.35 },
    { m: 62, elev: -5.5, sun: '#ff6a3c', si: 0, sky: '#5f73b8', gnd: '#2a2c3a', hi: 1.5, exp: 1.45, fog: '#3c4466', lamps: 3.2, stars: 1, cloud: 0.12 }];
  const AZ = new THREE.Vector2(SUN.x, SUN.z).normalize(), DEG = Math.PI / 180, ca = new THREE.Color(), cb = new THREE.Color();
  const lightDir = V(0, 0, 0), litBase = new THREE.Color(4.5, 2.6, 1.1);
  const eveAt = min => { let i = 0; while (i < EVE.length - 2 && min > EVE[i + 1].m) i++; const a = EVE[i], b = EVE[i + 1], t = clamp((min - a.m) / (b.m - a.m), 0, 1), k = t * t * (3 - 2 * t);
    const o = {}; for (const key of Object.keys(a)) o[key] = typeof a[key] === 'number' ? lerp(a[key], b[key], k) : '#' + ca.set(a[key]).lerp(cb.set(b[key]), k).getHexString(); return o; };
  // the first stars, high in the sky away from the sunset
  const starGeo = new THREE.BufferGeometry(), sp3 = [], sb = [];
  for (let i = 0; i < 2600; i++) { const u = rand(), v = 0.04 + Math.pow(rand(), 0.7) * 0.96, a = u * Math.PI * 2, r = Math.sqrt(1 - v * v);
    sp3.push(Math.cos(a) * r * 11000, v * 11000, Math.sin(a) * r * 11000); sb.push(Math.pow(rand(), 3) * 0.9 + 0.1, rand() * 6.28); }
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(sp3, 3)); starGeo.setAttribute('b', new THREE.Float32BufferAttribute(sb, 2));
  const stars = new THREE.Points(starGeo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending,
    uniforms: { uOn: { value: 0 }, uTime: time, uSun: { value: SUN } },
    vertexShader: `attribute vec2 b; uniform float uOn, uTime; uniform vec3 uSun; varying float vA;
      void main(){ vec3 d = normalize(position); float away = 1.0 - smoothstep(0.2, 0.85, dot(normalize(d.xz + 1e-4), normalize(uSun.xz)) * (1.0 - d.y));       // none in the glow of the sunset
        vA = uOn * b.x * away * smoothstep(0.03, 0.2, d.y) * (0.75 + 0.25 * sin(uTime * (1.5 + b.y) + b.y * 7.0));
        gl_PointSize = 1.2 + 1.6 * b.x; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying float vA; void main(){ vec2 q = gl_PointCoord - 0.5; gl_FragColor = vec4(vec3(1.0, 0.96, 0.9) * vA * 2.5 * smoothstep(0.5, 0.0, length(q)), 1.0); }` }));
  stars.renderOrder = -2; stars.frustumCulled = false; scene.add(stars);
  // after the sun has gone: deep blue overhead, an orange afterglow low where it set, the blue-violet of the Earth's shadow opposite
  const dusk = new THREE.Mesh(new THREE.SphereGeometry(13000, 48, 24), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.BackSide, fog: false,
    uniforms: { uNight: { value: 0 }, uGlow: { value: 1 }, uAz: { value: AZ } },
    vertexShader: `varying vec3 vD; void main(){ vD = (modelMatrix * vec4(position, 1.0)).xyz - cameraPosition; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform float uNight, uGlow; uniform vec2 uAz; varying vec3 vD;
      void main(){ vec3 d = normalize(vD); float h = max(d.y, 0.0), toward = dot(normalize(d.xz + 1e-4), uAz);
        vec3 c = mix(mix(vec3(0.10, 0.09, 0.17), vec3(0.16, 0.12, 0.16), smoothstep(-0.2, 1.0, toward)), vec3(0.014, 0.024, 0.07), smoothstep(0.0, 0.55, h));
        c += vec3(0.9, 0.36, 0.12) * pow(max(toward, 0.0), 2.5) * exp(-h * 9.0) * uGlow;                          // the afterglow
        c += vec3(0.5, 0.22, 0.28) * pow(max(toward, 0.0), 1.2) * exp(-h * 4.0) * uGlow * 0.35;
        gl_FragColor = vec4(c, uNight); }` }));
  dusk.renderOrder = -3; dusk.frustumCulled = false; scene.add(dusk);
  const villageLights = { material: { uniforms: { uOn: harbourGlow } } };      // (here: the lamps along the quay at Port Ròn)
  let lastLook = -1e9, eveMin = -1;
  const evening = st => {
    const min = st.time / 60; if (Math.abs(min - eveMin) < 0.02) return; eveMin = min;
    const e = eveAt(min), el = e.elev * DEG, lel = Math.max(e.elev, 2.5) * DEG;
    SUN.set(AZ.x * Math.cos(el), Math.sin(el), AZ.y * Math.cos(el));
    lightDir.set(AZ.x * Math.cos(lel), Math.sin(lel), AZ.y * Math.cos(lel));      // (the light itself never comes from below the land)
    sky.material.uniforms.sunPosition.value.copy(SUN); water.material.uniforms.sunDirection.value.copy(SUN);
    water.material.uniforms.sunColor.value.set(e.sun).multiplyScalar(clamp(e.si / 4.2, 0, 1));
    sun.color.set(e.sun); sun.intensity = e.si * showerDim; fill.color.set(e.sky); fill.groundColor.set(e.gnd); fill.intensity = e.hi;
    renderer.toneMappingExposure = e.exp; scene.fog.color.set(e.fog);
    lit.material.color.copy(litBase).multiplyScalar(e.lamps); stars.material.uniforms.uOn.value = e.stars; villageLights.material.uniforms.uOn.value = clamp((e.lamps - 0.9) / 1.6, 0, 1.4);
    clouds.material.uniforms.uDim.value = e.cloud; sunUp = ss(e.elev, -0.6, 1.2); sunUpU.value = sunUp * e.si / 4.2;
    dusk.material.uniforms.uNight.value = ss(-e.elev, -0.4, 3.2); dusk.material.uniforms.uGlow.value = 1 - ss(-e.elev, 2.0, 7.0);
    if (st.time - lastLook > 3 || st.time < lastLook) { lastLook = st.time;      // and tell the game, so the handlebars and other riders are lit the same
      kit.light({ ...look, sun: lightDir.toArray(), sunColour: e.sun, sunStrength: Math.max(0.15, e.si / 4.2 * 0.85), sky: e.sky, ground: e.gnd, fog: e.fog }); } };
  let sunUp = 1, showerDim = 1;

  /* ---------- rare moments: things you might see once on a ride, and not again for a while ---------- */
  const flyer = (span, body, neck, colour, tip) => {           // a big bird: body, neck and head, and two wings that beat
    const g = new THREE.Group(), mat = new THREE.MeshStandardMaterial({ color: colour, roughness: 0.9, side: THREE.DoubleSide }), dark = new THREE.MeshStandardMaterial({ color: tip, roughness: 0.9, side: THREE.DoubleSide });
    const b = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 6).scale(body * 0.18, body * 0.18, body * 0.5), mat); g.add(b);
    const n = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, neck, 5).rotateX(Math.PI / 2).translate(0, 0.02, body * 0.45 + neck / 2), mat); g.add(n);
    const h = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 5).scale(1, 1, 1.5).translate(0, 0.03, body * 0.45 + neck + 0.04), mat); g.add(h);
    const wings = [-1, 1].map(sd => { const pivot = new THREE.Group(), shape = new THREE.Shape();
      shape.moveTo(0, -body * 0.2); shape.lineTo(span * 0.28, -body * 0.15); shape.lineTo(span * 0.5, -body * 0.35); shape.lineTo(span * 0.47, body * 0.05); shape.lineTo(span * 0.2, body * 0.22); shape.lineTo(0, body * 0.2);
      const w = new THREE.Mesh(new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2), mat), t = new THREE.Mesh(new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2).scale(0.45, 1, 0.85).translate(span * 0.28, 0.002, 0), dark);
      if (sd < 0) { w.scale.x = -1; t.scale.x = -1; t.position.x = -t.position.x; } pivot.add(w, t); g.add(pivot); return pivot; });
    g.userData.flap = (ph, amp) => { const a = Math.sin(ph) * amp; wings[0].rotation.z = -a; wings[1].rotation.z = a; };
    return g; };
  const deerMesh = stag => {                                          // a red deer: you see it side on, crossing the road ahead
    const g = new THREE.Group(), coat = new THREE.MeshStandardMaterial({ color: stag ? '#4e3020' : '#5e3e28', roughness: 0.95 }), pale = new THREE.MeshStandardMaterial({ color: '#c9b597', roughness: 0.95 });
    const k = stag ? 1.12 : 1, body = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8).scale(0.21 * k, 0.25 * k, 0.7 * k).translate(0, 1.08 * k, 0), coat); g.add(body);
    g.add(new THREE.Mesh(new THREE.SphereGeometry(0.1 * k, 8, 6).scale(1, 1.2, 0.5).translate(0, 1.08 * k, -0.67 * k), pale));       // the pale rump
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.08 * k, 0.15 * k, 0.72 * k, 7).rotateX(0.5).translate(0, 1.45 * k, 0.66 * k), coat); g.add(neck);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.1 * k, 8, 6).scale(0.85, 0.9, 2.1).rotateX(0.55).translate(0, 1.76 * k, 0.88 * k), coat); g.add(head);
    for (const sd of [-1, 1]) g.add(new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.16, 5).rotateZ(sd * 0.6).translate(sd * 0.08, 1.9 * k, 0.8 * k), coat));      // ears
    if (stag) for (const sd of [-1, 1]) { const ant = new THREE.Group(); ant.position.set(sd * 0.05, 1.88 * k, 0.82 * k);
      const beam = [[0, 0, 0], [sd * 0.18, 0.32, -0.12], [sd * 0.3, 0.62, -0.22], [sd * 0.34, 0.85, -0.18]], mat = new THREE.MeshStandardMaterial({ color: '#8a7458', roughness: 0.8 });
      for (let i = 0; i + 1 < beam.length; i++) { const a = V(...beam[i]), b = V(...beam[i + 1]), m = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.026, a.distanceTo(b), 4), mat); m.position.copy(a).add(b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(UP, b.clone().sub(a).normalize()); ant.add(m);
        const tine = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.018, 0.2, 4), mat); tine.position.copy(b).add(V(0, 0.05, 0.08)); tine.rotation.x = 0.9; ant.add(tine); }
      g.add(ant); }
    const legs = [[0.15, 0.48], [-0.15, 0.48], [0.15, -0.5], [-0.15, -0.5]].map(([x, z]) => { const p = new THREE.Group(); p.position.set(x * k, 0.95 * k, z * k);
      const up = new THREE.Mesh(new THREE.CylinderGeometry(0.045 * k, 0.07 * k, 0.5 * k, 5).translate(0, -0.25 * k, 0), coat), low = new THREE.Group(); low.position.y = -0.5 * k;
      low.add(new THREE.Mesh(new THREE.CylinderGeometry(0.025 * k, 0.04 * k, 0.48 * k, 5).translate(0, -0.24 * k, 0), coat)); up.add(low); p.add(up); g.add(p); return [p, low]; });
    g.userData.run = (ph, gait) => legs.forEach(([p, low], i) => { const o = ph + (i < 2 ? 0 : Math.PI) + (i % 2) * 0.4; p.rotation.x = Math.sin(o) * 0.75 * gait; low.rotation.x = Math.max(0, -Math.cos(o)) * 1.1 * gait; });
    g.traverse(m => { if (m.isMesh) m.castShadow = true; }); return g; };
  const boatMesh = () => {                                            // a small car ferry, its lights on as it gets dark
    const g = new THREE.Group(), hull = new THREE.BoxGeometry(9, 2.4, 30, 1, 1, 4), hp = hull.attributes.position;
    for (let i = 0; i < hp.count; i++) { const z = hp.getZ(i); if (z > 10) hp.setX(i, hp.getX(i) * (1 - (z - 10) / 22)); }
    hull.computeVertexNormals(); g.add(new THREE.Mesh(hull.translate(0, 0.6, 0), new THREE.MeshStandardMaterial({ color: '#1c1d22', roughness: 0.6 })));
    g.add(new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.6, 28).translate(0, 2.0, -0.5), new THREE.MeshStandardMaterial({ color: '#b23a2a', roughness: 0.7 })));
    g.add(new THREE.Mesh(new THREE.BoxGeometry(6, 3.2, 8).translate(0, 4, -5), new THREE.MeshStandardMaterial({ color: '#e9e6df', roughness: 0.6 })));
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.8, 2.6, 10).translate(0, 6.8, -7), new THREE.MeshStandardMaterial({ color: '#111', roughness: 0.6 })));
    const win = new THREE.Mesh(new THREE.BoxGeometry(6.1, 0.7, 6).translate(0, 4.6, -4.6), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.2, 0.2, 0.2), toneMapped: false })); g.add(win);
    const mast = new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 6).translate(0, 9.6, -5), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.2, 0.2, 0.2), toneMapped: false })); g.add(mast);
    g.userData.lights = on => { win.material.color.setRGB(0.2 + 3.2 * on, 0.2 + 2.1 * on, 0.2 + 0.9 * on); mast.material.color.setRGB(0.2 + 6 * on, 0.2 + 6 * on, 0.2 + 5 * on); };
    const wake = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, -0.5), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: time },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: GLSL_NOISE + `uniform float uTime; varying vec2 vUv; void main(){ float along = vUv.y, across = abs(vUv.x - 0.5) * 2.0, edge = along * 0.85 + 0.15;
        float v = smoothstep(edge, edge - 0.18, across) * smoothstep(edge - 0.55, edge - 0.2, across) + smoothstep(0.35, 0.0, across) * 0.6 * (1.0 - along);
        float foam = vnoise(vec2(vUv.x * 40.0, vUv.y * 160.0 + uTime * 3.0)); gl_FragColor = vec4(vec3(0.85, 0.85, 0.88), v * foam * (1.0 - along) * 0.55); }` }));
    wake.scale.set(70, 1, 260); wake.position.set(0, -0.08, -14); g.add(wake); g.scale.setScalar(1.7); return g; };
  // rain over the loch, and a rainbow where the low sun lights it, centred on the point straight away from the sun
  const curtainMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, uniforms: { uTime: time, uOn: { value: 0 }, uLit: { value: 1 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: GLSL_NOISE + `uniform float uTime, uOn, uLit; varying vec2 vUv;
      void main(){ float streak = vnoise(vec2(vUv.x * 260.0 + vUv.y * 9.0, vUv.y * 3.0 + uTime * 0.6)), body = fbm(vec2(vUv.x * 5.0 + uTime * 0.01, vUv.y * 1.5));
        float a = smoothstep(0.35, 0.75, body) * (0.55 + 0.45 * streak) * smoothstep(1.0, 0.55, vUv.y) * smoothstep(0.0, 0.08, vUv.y) * smoothstep(0.0, 0.25, vUv.x) * smoothstep(1.0, 0.75, vUv.x);
        gl_FragColor = vec4(vec3(0.42, 0.44, 0.52) * uLit, a * 0.55 * uOn); }` });
  const curtain = new THREE.Mesh(new THREE.PlaneGeometry(2600, 1100), curtainMat); curtain.visible = false; scene.add(curtain);
  const bow = new THREE.Mesh(new THREE.SphereGeometry(1500, 64, 32), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.BackSide, fog: false, blending: THREE.AdditiveBlending,
    uniforms: { uSun: { value: SUN }, uOn: { value: 0 }, uRain: { value: new THREE.Vector2(1, 0) } },
    vertexShader: `varying vec3 vD; void main(){ vD = (modelMatrix * vec4(position, 1.0)).xyz - cameraPosition; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform vec3 uSun; uniform float uOn; uniform vec2 uRain; varying vec3 vD;
      vec3 band(float x){ return clamp(vec3(abs(x * 6.0 - 3.0) - 1.0, 2.0 - abs(x * 6.0 - 2.0), 2.0 - abs(x * 6.0 - 4.0)), 0.0, 1.0); }      // red to violet
      void main(){ vec3 d = normalize(vD); float ang = degrees(acos(clamp(dot(d, -normalize(uSun)), -1.0, 1.0)));
        float p = (42.4 - ang) / 1.9, s = (ang - 50.2) / 3.0;
        vec3 c = band(clamp(p, 0.0, 1.0) * 0.8) * smoothstep(0.0, 0.1, p) * smoothstep(1.0, 0.85, p)
               + band(clamp(s, 0.0, 1.0) * 0.8) * smoothstep(0.0, 0.15, s) * smoothstep(1.0, 0.8, s) * 0.3;          // and a faint second bow outside, its colours the other way round
        c += vec3(0.08) * smoothstep(42.0, 38.0, ang) * smoothstep(30.0, 38.0, ang);                                   // the sky inside the bow is a little brighter
        float inRain = smoothstep(0.55, 0.9, dot(normalize(d.xz), uRain)), sky = smoothstep(-0.01, 0.04, d.y);
        gl_FragColor = vec4(c * uOn * inRain * sky * 0.55, 1.0); }` }));
  bow.visible = false; bow.frustumCulled = false; bow.renderOrder = 2; scene.add(bow);

  const M = { active: [], done: new Set(), next: (3 + rand() * 3) * 60, last: 0 };
  const ahead = (st, d) => road.at(st.s + d);
  const shoreAhead = st => { const river = STAGES[zoneAt(st.s * K)].river, wq = zpS(st.s); if (!river && wq.wetL < 0.5) return null; const sd = river ? 1 : -1;      // herons by the loch, the sea, and the river in the glen
    for (let d = Math.max(50, st.speed * 7); d < 140; d += 10) { const q = ahead(st, d), o = river ? 30 : 9 + rand() * 6, x = q.p.x + q.r.x * o * sd, z = q.p.z + q.r.z * o * sd, y = river ? q.p.y - 3.1 : height(x, z);
      if (river || (y > WATER + 0.5 && height(q.p.x + q.r.x * (o + 60) * sd, q.p.z + q.r.z * (o + 60) * sd) < y)) return { x, z, y, out: V(q.r.x * sd, 0, q.r.z * sd) }; } return null; };
  const moments = {
    deer: { can: () => true, start(st) {                                     // a stag and two hinds cross the road ahead, from the hill down to the shore
      const q = ahead(st, Math.max(55, st.speed * 9.5) + rand() * 12), herd = [deerMesh(true), deerMesh(false), deerMesh(false)];
      herd.forEach((d, i) => { d.userData.lag = i * (0.35 + rand() * 0.3); d.userData.off = (i - 1) * 2.5 + (rand() - 0.5) * 2; d.scale.setScalar(0.95 + rand() * 0.1); scene.add(d); });
      return { t: 0, q: { p: q.p.clone(), r: q.r.clone(), t: q.t.clone() }, herd, step(dt) { this.t += dt; let alive = false;
        for (const d of this.herd) { const t = this.t - d.userData.lag, run = t < 2.2 ? t / 2.2 * 0.4 : t < 3.2 ? 0.4 + (t - 2.2) * 0.03 : 0.43 + (t - 3.2) / 2.8 * 0.57;       // trot in, stop on the road for a look, then bound away
          const o = lerp(45, -55, clamp(run, 0, 1)), x = this.q.p.x + this.q.r.x * o + this.q.t.x * d.userData.off, z = this.q.p.z + this.q.r.z * o + this.q.t.z * d.userData.off;
          d.position.set(x, groundY(x, z) + (t > 3.2 ? Math.abs(Math.sin(t * 6.5)) * 0.3 : 0), z); d.rotation.y = Math.atan2(-this.q.r.x, -this.q.r.z);
          d.userData.run(t * (t > 3.2 ? 13 : 8), t > 2.2 && t < 3.2 ? 0.05 : 1); d.visible = t > 0 && run < 1; if (run < 1) alive = true; }
        if (!alive) this.herd.forEach(d => scene.remove(d)); return alive; } }; } },
    heron: { can: st => !!shoreAhead(st), start(st) {                        // a heron on the shore lifts off as you come by, and flies slowly away over the water
      const s = shoreAhead(st), h = flyer(1.8, 0.95, 0.42, '#8e939b', '#2e3036'); h.position.set(s.x, s.y + 0.85, s.z); h.rotation.y = Math.atan2(s.out.x, s.out.z) + 2.2; scene.add(h);
      const legs = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.9, 4).translate(0, -0.45, 0), new THREE.MeshStandardMaterial({ color: '#4a4436' })); h.add(legs);
      return { t: 0, h, heron: h, s, up: -1, step(dt) { this.t += dt; const dCam = Math.hypot(camera.position.x - h.position.x, camera.position.z - h.position.z);
        if (this.up < 0) { h.userData.flap(0, 0); h.children.forEach((c, i) => { if (i >= 3 && c !== legs) c.visible = false; }); if (dCam < 30 || this.t > 25) { this.up = 0; h.children.forEach(c => { c.visible = true; }); } return true; }
        this.up += dt; const u = this.up, dir = this.s.out; h.rotation.y += (Math.atan2(dir.x, dir.z) - h.rotation.y) * Math.min(1, dt * 1.5);
        h.position.addScaledVector(dir, dt * Math.min(8, 1.5 + u * 2.2)); h.position.y += dt * (u < 2.5 ? 1.8 : u < 12 ? 0.5 : -0.2); legs.rotation.x = Math.min(1.4, u);
        h.userData.flap(u * 4.2, 0.75); if (u > 40) { scene.remove(h); return false; } return true; } }; } },
    ferry: { can: st => { const q = zpS(st.s); return q.wetL > 0.5 || q.wetR > 0.5; }, start(st) {      // a boat goes by, out on the water, slowly
      const q = zpS(st.s), side = q.wetL > 0.5 ? -1 : 1, off = side * (q.lochW < 2000 ? 380 + rand() * 380 : 650 + rand() * 650), dir = rand() < 0.5 ? 1 : -1, s0 = st.s + (dir > 0 ? -900 : 2400), b = boatMesh(), fp = { p: V(0, 0, 0), t: V(0, 0, 0), r: V(0, 0, 0) };
      road.at(s0 + 1200, fp); if (height(fp.p.x + fp.r.x * off, fp.p.z + fp.r.z * off) > -2) return { step: () => false };
      scene.add(b);
      return { t: 0, b, ferry: b, step(dt) { this.t += dt; road.at(s0 + dir * this.t * 7, fp); b.position.set(fp.p.x + fp.r.x * off, WATER + 0.15 + Math.sin(this.t * 0.7) * 0.12, fp.p.z + fp.r.z * off); b.rotation.y = Math.atan2(fp.t.x * dir, fp.t.z * dir); b.userData.lights(clamp((eveMin - 25) / 25, 0, 1));
        if (this.t > 420) { scene.remove(b); return false; } return true; } }; } },
    rainbow: { can: () => SUN.y > 0.012, start() {                         // a shower passes over the far shore; with the sun low behind you, a rainbow stands in it
      const away = V(-SUN.x, 0, -SUN.z).normalize(), side = V(-away.z, 0, away.x), off = (rand() - 0.5) * 0.8;
      const dir = away.clone().addScaledVector(side, off).normalize(); curtain.visible = bow.visible = true; bow.material.uniforms.uRain.value.set(dir.x, dir.z);
      return { t: 0, dir, side, step(dt) { this.t += dt; const T = 150, k = ss(this.t, 0, 25) * (1 - ss(this.t, T - 30, T));
        curtain.position.set(camera.position.x + this.dir.x * 2600 + this.side.x * (this.t - 75) * 4, WATER + 480, camera.position.z + this.dir.z * 2600 + this.side.z * (this.t - 75) * 4);
        curtain.lookAt(camera.position.x, WATER + 480, camera.position.z); curtainMat.uniforms.uOn.value = k; curtainMat.uniforms.uLit.value = 0.25 + 0.75 * sunUp; bow.position.copy(camera.position);
        bow.material.uniforms.uOn.value = k * ss(SUN.y, 0.0, 0.03); showerDim = 1 - 0.12 * k;
        if (this.t > T) { curtain.visible = bow.visible = false; showerDim = 1; return false; } return true; } }; } },
    geese: { can: () => SUN.y < 0.01, start(st) {                           // a skein of geese going over, low, in a long ragged V
      const n = 11 + ((rand() * 9) | 0), birds = [], q = ahead(st, 0), cross = rand() < 0.5 ? 1 : -1, dir = V(q.r.x * cross, 0, q.r.z * cross), side = V(-dir.z, 0, dir.x);      // across the sky ahead of you
      const start = V(camera.position.x, camera.position.y + 30 + rand() * 20, camera.position.z).addScaledVector(q.t, 160 + st.speed * 20 + rand() * 80).addScaledVector(dir, -420);
      for (let i = 0; i < n; i++) { const g = flyer(1.6, 0.85, 0.32, '#3d3a36', '#24221f'), arm = i === 0 ? 0 : Math.ceil(i / 2), sd = i % 2 ? 1 : -1; g.userData.o = V(0, (rand() - 0.5) * 2, 0).addScaledVector(dir, -arm * 4.5 + (rand() - 0.5)).addScaledVector(side, sd * arm * 3.2); g.userData.ph = rand() * 6; g.rotation.y = Math.atan2(dir.x, dir.z); scene.add(g); birds.push(g); }
      return { t: 0, birds, geese: birds, step(dt) { this.t += dt; for (const g of this.birds) { g.position.copy(start).addScaledVector(dir, this.t * 17).add(g.userData.o); g.userData.flap(this.t * 6 + g.userData.ph, 0.6); }
        if (this.t > 80) { this.birds.forEach(g => scene.remove(g)); return false; } return true; } }; } } };
  const startMoment = (name, st) => { const m = moments[name]; if (!m || !m.can(st)) return false; M.active.push(m.start(st)); M.done.add(name); return true; };
  const momentsStep = (st, dt) => {
    if (st.time < M.last - 5) { M.active.forEach(a => a.step(1e4)); M.active = []; M.done.clear(); M.next = st.time + (3 + rand() * 3) * 60; }      // a new ride
    M.last = st.time;
    if (st.time > M.next) { const names = Object.keys(moments).filter(n => !M.done.has(n) && moments[n].can(st)); if (!names.length && M.done.size) M.done.clear();
      M.next = st.time + (names.length ? 4 + rand() * 5 : 1.5) * 60; if (names.length) startMoment(names[(rand() * names.length) | 0], st); }
    M.active = M.active.filter(a => a.step(dt)); };
  const aimAt = v => { const f = camera.getWorldDirection(V(0, 0, 0)), yaw = Math.atan2(f.x * v.z - f.z * v.x, f.x * v.x + f.z * v.z); return [-yaw / DEG, Math.atan2(v.y, Math.hypot(v.x, v.z)) / DEG]; };
  window.__loch = { moment: name => startMoment(name, kit.state), M,          // (for testing)
    aim: what => { if (what === 'antisun') return aimAt(V(-SUN.x, 0.25, -SUN.z)); const a = M.active.find(m => m[what]); const o = a && (a[what].position || a[what][0].position); return o ? aimAt(o.clone().sub(camera.position)) : null; } };

  /* ---------- the picture: a soft glow on the brightest things, a gentle grade, a vignette and a little grain ---------- */
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(innerWidth, innerHeight, { type: THREE.HalfFloatType, samples: 4 }));
  composer.addPass(new RenderPass(scene, camera));
  // light shafts: the bright sky round the sun is smeared out from the sun across the picture, so trees, walls and hills cut dark rays through it
  const shafts = new ShaderPass({ uniforms: { tDiffuse: { value: null }, uSun: { value: new THREE.Vector2(0.5, 0.5) }, uOn: { value: 0 }, uAspect: { value: innerWidth / innerHeight } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 uSun; uniform float uOn, uAspect; varying vec2 vUv;
      void main(){ vec4 c = texture2D(tDiffuse, vUv); if (uOn < 0.002) { gl_FragColor = c; return; }
        vec2 d = (uSun - vUv) / 60.0, p = vUv + d * fract(sin(dot(vUv, vec2(12.9898, 78.233))) * 43758.5453);       // (a random start along each ray hides the steps)
        vec3 acc = vec3(0.0); float w = 1.0;
        for (int i = 0; i < 60; i++) { p += d; vec3 s = texture2D(tDiffuse, clamp(p, 0.001, 0.999)).rgb; vec2 q = p - uSun; q.x *= uAspect;
          acc += s * smoothstep(SHAFT_LO, SHAFT_HI, dot(s, vec3(0.2126, 0.7152, 0.0722))) * smoothstep(0.5, 0.0, length(q)) * w; w *= 0.97; }
        gl_FragColor = vec4(c.rgb + acc / 60.0 * uOn * SHAFT_K, c.a); }`, defines: { SHAFT_LO: '20.0', SHAFT_HI: '80.0', SHAFT_K: '0.9' } });
  composer.addPass(shafts);
  const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.22, 0.6, 0.95); composer.addPass(bloom);
  const grade = new ShaderPass({ uniforms: { tDiffuse: { value: null }, uTime: time, uAspect: { value: innerWidth / innerHeight } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime, uAspect; varying vec2 vUv;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main(){ vec4 c = texture2D(tDiffuse, vUv); vec2 q = vUv - 0.5; q.x *= uAspect;
        float l = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
        c.rgb = mix(c.rgb * vec3(0.96, 0.98, 1.04), c.rgb * vec3(1.05, 1.0, 0.93), smoothstep(0.03, 0.5, l));        // cool shadows, warm light
        c.rgb = mix(vec3(l), c.rgb, 0.92);                                                                          // a touch less saturated, like film
        c.rgb *= 1.0 - 0.3 * smoothstep(0.35, 1.0, length(q));                                                      // a gentle vignette
        c.rgb += (hash(vUv * 900.0 + fract(uTime * 7.0)) - 0.5) * 0.02 * (1.0 - l);                                // and grain in the shadows
        gl_FragColor = c; }` });
  composer.addPass(grade); composer.addPass(new OutputPass());
  addEventListener('resize', () => { composer.setSize(innerWidth, innerHeight); bloom.setSize(innerWidth, innerHeight); grade.uniforms.uAspect.value = shafts.uniforms.uAspect.value = innerWidth / innerHeight; });
  kit.setRender(dt => composer.render(dt));


  /* ---------- each frame ---------- */
  // first, build what is around the place the ride begins, so the world is there when the loading screen lifts
  { road.at(kit.state.s || 0, pose); camera.position.set(pose.p.x, pose.p.y + 1.5, pose.p.z); for (let i = 0; i < 400; i++) if (!stream(1e9, kit.state)) break; }
  let clock = 0;
  kit.onFrame((state, dt) => {
    clock += dt; time.value = clock; sky.position.copy(camera.position);
    evening(state); momentsStep(state, dt); dusk.position.copy(camera.position); stars.position.copy(camera.position);
    sun.target.position.copy(camera.position); sun.position.copy(camera.position).addScaledVector(lightDir, 700);
    water.position.x = camera.position.x; water.position.z = camera.position.z; water.material.uniforms.time.value = clock * 0.15;
    const sp = sunScreen.copy(camera.position).addScaledVector(SUN, 1000).project(camera), lk = camera.getWorldDirection(sunLook).dot(SUN);       // where the sun is on screen
    shafts.uniforms.uSun.value.set(sp.x * 0.5 + 0.5, sp.y * 0.5 + 0.5); shafts.uniforms.uOn.value = sunUp * ss(lk, 0.15, 0.6) * ss(1.6, 1.0, Math.max(Math.abs(sp.x), Math.abs(sp.y)));
    clouds.material.uniforms.uCam.value.copy(camera.position); clouds.position.x = camera.position.x; clouds.position.z = camera.position.z;
    glowMat.color.setRGB(3.2, 2.1, 1.0).multiplyScalar(0.15 + harbourGlow.value);
    boatsBob.forEach((b, i) => { b.position.y = 0.12 + Math.sin(clock * 0.8 + i * 1.7) * 0.07; b.rotation.z = Math.sin(clock * 0.6 + i) * 0.03; });
    stream(4, state); nearStep(dt);
  });
  const sunScreen = V(0, 0, 0), sunLook = V(0, 0, 0);
  window.__dbg = { scene, water, sky, clouds, tiles, height, hFar, nearAt, guessAt, zp, curtain, bow, camera };      // (for testing)
}
