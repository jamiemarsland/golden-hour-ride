// The starter world for Golden Hour Ride (world kit version 1).
// Rolling green hills under a late-afternoon sky, a grey road with a dashed centre line, and trees, all made in code.
// Copy this folder and change it. Everything it uses is described in KIT.md.
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';

export const name = 'Starter hills';

const SUN = new THREE.Vector3(0.55, 0.32, -0.77).normalize();      // where the light comes from: low, for long shadows
export const look = { sun: SUN.toArray(), sunColour: '#ffe0b8', sunStrength: 1, sky: '#b4c8ee', ground: '#5b6a3c', fog: '#c8d3dc', fogDensity: 0.00085, sounds: 'birds' };

export default async function build(kit) {
  const { scene, camera, renderer, road } = kit, rand = kit.random(7);
  renderer.toneMappingExposure = 0.8;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  camera.far = 12000; camera.updateProjectionMatrix();

  /* ---------- light and sky ---------- */
  const sun = new THREE.DirectionalLight(look.sunColour, 3.2);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.5;
  Object.assign(sun.shadow.camera, { left: -90, right: 90, top: 90, bottom: -90, near: 1, far: 600 });
  scene.add(sun, sun.target, new THREE.HemisphereLight(look.sky, look.ground, 1.5));
  const sky = new Sky(); sky.scale.setScalar(10000); scene.add(sky);
  sky.material.uniforms.turbidity.value = 4; sky.material.uniforms.rayleigh.value = 1.4;
  sky.material.uniforms.mieCoefficient.value = 0.006; sky.material.uniforms.mieDirectionalG.value = 0.8; sky.material.uniforms.sunPosition.value.copy(SUN);
  scene.fog = new THREE.FogExp2(look.fog, look.fogDensity);

  /* ---------- the ground: hills, which flatten to meet the road ---------- */
  // a smooth noise, so the hills have no seams
  const perm = Array.from({ length: 512 }, () => 0), base = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [base[i], base[j]] = [base[j], base[i]]; }
  for (let i = 0; i < 512; i++) perm[i] = base[i & 255];
  const grad = (h, x, y) => ((h & 1) ? -x : x) + ((h & 2) ? -y : y);
  const fade = t => t * t * t * (t * (t * 6 - 15) + 10);
  const noise = (x, y) => { const X = Math.floor(x) & 255, Y = Math.floor(y) & 255; x -= Math.floor(x); y -= Math.floor(y); const u = fade(x), v = fade(y), a = perm[X] + Y, b = perm[X + 1] + Y;
    return THREE.MathUtils.lerp(THREE.MathUtils.lerp(grad(perm[a], x, y), grad(perm[b], x - 1, y), u), THREE.MathUtils.lerp(grad(perm[a + 1], x, y - 1), grad(perm[b + 1], x - 1, y - 1), u), v); };
  const hills = (x, z) => 38 + 55 * noise(x / 900, z / 900) + 18 * noise(x / 260 + 7, z / 260) + 4 * noise(x / 60, z / 60 + 3);
  // near the road the ground is the road's height, a little lower; further off it rises or falls to the hills
  // (flat for 12 m each side, and a little below the road, so the ground never pokes through it on a bend)
  const ground = (x, z) => { const n = road.near(x, z), k = THREE.MathUtils.smoothstep(n.d, 12, 90); return THREE.MathUtils.lerp(n.y - 0.35, hills(x, z), k); };

  // one big sheet, fine near the middle where the road is, reaching 5 km out to the horizon
  const box = new THREE.Box3().setFromPoints(road.points), mid = box.getCenter(new THREE.Vector3()), reach = Math.max(box.max.x - box.min.x, box.max.z - box.min.z) / 2 + 5000;
  const n = 512, geo = new THREE.PlaneGeometry(1, 1, n, n).rotateX(-Math.PI / 2), pos = geo.attributes.position, col = [];
  const warp = u => Math.sign(u) * Math.pow(Math.abs(u), 2.2);             // more rows near the road, fewer far off
  const grass = new THREE.Color('#6f9440'), dry = new THREE.Color('#b0a860'), deep = new THREE.Color('#4c6a30'), c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = mid.x + warp(pos.getX(i) * 2) * reach, z = mid.z + warp(pos.getZ(i) * 2) * reach, y = ground(x, z);
    pos.setXYZ(i, x, y, z);
    c.copy(grass).lerp(dry, THREE.MathUtils.clamp(noise(x / 300 + 11, z / 300) * 1.4 + 0.3, 0, 1) * 0.6).lerp(deep, THREE.MathUtils.clamp(noise(x / 120, z / 120 + 5), 0, 1) * 0.5);
    col.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.computeVertexNormals();
  const land = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 })); land.receiveShadow = true; scene.add(land);

  /* ---------- the road: a ribbon straight from the road's own points ---------- */
  const W = road.width, rp = [], ruv = [], ri = [], pose = { p: new THREE.Vector3(), t: new THREE.Vector3(), r: new THREE.Vector3() }, steps = Math.ceil(road.length / 2);
  for (let i = 0; i <= steps; i++) {
    const s = i / steps * road.length; road.at(s, pose);
    for (const side of [-1, 1]) { const q = pose.p.clone().addScaledVector(pose.r, side * W / 2); rp.push(q.x, pose.p.y + 0.02, q.z); ruv.push(side < 0 ? 0 : 1, s / W); }
    if (i < steps) { const a = i * 2; ri.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }      // wound so the surface faces up
  }
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(rp, 3)); rg.setAttribute('uv', new THREE.Float32BufferAttribute(ruv, 2)); rg.setIndex(ri); rg.computeVertexNormals();
  // the surface: grey with grain, white edges and a dashed centre line, drawn on a small canvas
  const cv = document.createElement('canvas'); cv.width = 128; cv.height = 256; const g = cv.getContext('2d');
  g.fillStyle = '#55575a'; g.fillRect(0, 0, 128, 256);
  for (let i = 0; i < 2500; i++) { const v = 70 + rand() * 40; g.fillStyle = `rgb(${v},${v},${v + 3})`; g.fillRect(rand() * 128, rand() * 256, 1.5, 1.5); }
  g.fillStyle = '#e8e6df'; g.fillRect(4, 0, 3, 256); g.fillRect(121, 0, 3, 256); g.fillRect(62.5, 0, 3, 128);
  const tex = new THREE.CanvasTexture(cv); tex.wrapS = THREE.ClampToEdgeWrapping; tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(1, 1 / 2); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const tarmac = new THREE.Mesh(rg, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -2 })); tarmac.receiveShadow = true; scene.add(tarmac);

  /* ---------- trees: two shapes, many copies, kept off the road ---------- */
  const trunk = new THREE.CylinderGeometry(0.18, 0.28, 3, 6).translate(0, 1.5, 0), crown = new THREE.ConeGeometry(2.2, 7, 8).translate(0, 6, 0), round = new THREE.IcosahedronGeometry(2.8, 1).translate(0, 5, 0);
  const wood = new THREE.MeshStandardMaterial({ color: '#4a3826', roughness: 1 }), pine = new THREE.MeshStandardMaterial({ color: '#2f4a25', roughness: 0.9, flatShading: true }), leaf = new THREE.MeshStandardMaterial({ color: '#4d6a2a', roughness: 0.9, flatShading: true });
  const COUNT = 2600, spots = [];
  for (let tries = 0; spots.length < COUNT && tries < COUNT * 20; tries++) {
    const s = rand() * road.length, side = rand() < 0.5 ? -1 : 1, off = 10 + Math.pow(rand(), 1.6) * 900; road.at(s, pose);
    const x = pose.p.x + pose.r.x * side * off + (rand() - 0.5) * 40, z = pose.p.z + pose.r.z * side * off + (rand() - 0.5) * 40;
    if (road.near(x, z).d < 9 || noise(x / 220, z / 220 + 9) < -0.05) continue;           // never on the road, and in clumps and woods, not everywhere
    spots.push([x, ground(x, z), z, 0.7 + rand() * 0.7, rand() * Math.PI * 2, rand() < 0.65]);
  }
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), sc = new THREE.Vector3(), at = new THREE.Vector3();
  const pines = spots.filter(s => s[5]), others = spots.filter(s => !s[5]);
  for (const [list, top, mat] of [[pines, crown, pine], [others, round, leaf]]) {
    const t1 = new THREE.InstancedMesh(trunk, wood, list.length), t2 = new THREE.InstancedMesh(top, mat, list.length);
    list.forEach(([x, y, z, k, a], i) => { m.compose(at.set(x, y - 0.2, z), q.setFromAxisAngle(up, a), sc.set(k, k * (0.85 + (i % 7) * 0.05), k)); t1.setMatrixAt(i, m); t2.setMatrixAt(i, m); });
    for (const t of [t1, t2]) { t.castShadow = true; t.receiveShadow = true; scene.add(t); }
  }

  /* ---------- each frame: the sun's shadows follow the rider ---------- */
  kit.onFrame(() => {
    sun.target.position.copy(camera.position); sun.position.copy(camera.position).addScaledVector(SUN, 300);
  });
}
