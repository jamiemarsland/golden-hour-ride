// The snow in the Christmas valley, up close: long low ripples carved by the wind, single crystals that flash as you ride past, and loose snow
// streaming over the road in ribbons. The same treatment as the Alpine Pass on a winter evening (SNOW_GL in alpine-world.js), fitted to
// this valley's own ground, road and low sun. Building snow up in layers like this comes from github.com/dxu/wobble-fx (MIT).
export function valleySnow({ THREE, scene, uTime, meshH, nearRoad, col }) {
  const V3 = THREE.Vector3, uWind = { value: 0 }, uBlow = { value: 0 }, W = 30, WX = 0.916, WZ = 0.401;
  // cloudy noise in six layers, worked out once on a square that repeats without a seam
  const tN = (() => { const N = 512, A = new Float32Array(N * N); let amp = 0.5;
    for (let o = 0, per = 32; o < 5; o++, per *= 2, amp *= 0.5) { const L = Float32Array.from({ length: per * per }, Math.random), st = per / N;
      for (let y = 0, k = 0; y < N; y++) { const fy = y * st, j = Math.floor(fy), g = fy - j, v = g * g * (3 - 2 * g), a = (j % per) * per, b = ((j + 1) % per) * per;
        for (let x = 0; x < N; x++, k++) { const fx = x * st, i = Math.floor(fx), f = fx - i, u = f * f * (3 - 2 * f), i1 = (i + 1) % per, p = L[a + i % per], q = L[b + i % per]; A[k] += amp * ((p + (L[a + i1] - p) * u) * (1 - v) + (q + (L[b + i1] - q) * u) * v); } } }
    const t = new THREE.DataTexture(Uint16Array.from(A, THREE.DataUtils.toHalfFloat), N, N, THREE.RedFormat, THREE.HalfFloatType); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return { value: t }; })();
  const U = { tSnN: tN, uWind, uBlow };
  const RIBBON = `uniform sampler2D tSnN; uniform float uWind, uBlow; const vec2 WAY = vec2(.916, .401); float sfbm(vec2 p){ return texture2D(tSnN, p / 32.).r; }
    vec2 downwind(vec2 w){ return vec2(dot(w, WAY), dot(w, vec2(-WAY.y, WAY.x))); }
    float ribbon(vec2 w){ vec2 q = downwind(w); q.x -= uBlow; float bend = (sfbm(vec2(q.x * .11, q.y * .16)) - .5) * 5.;
      return smoothstep(.5, .66, sfbm(vec2(q.x * .09, (q.y + bend) * .8)) * .65 + sfbm(vec2(q.x * .24 + 9., (q.y + bend) * 2.3)) * .35); }`;
  const SURFACE = RIBBON + `
    float carved(vec2 w){ vec2 q = downwind(w); q.x += (sfbm(w * .5) - .5) * 1.6; return sfbm(vec2(q.x * 1.7, q.y * .42)) * .75 + sfbm(vec2(q.x * 5., q.y * 1.3) + 5.) * .25; }
    vec2 carve(vec2 w){ float e = .07, a = carved(w); return vec2(a - carved(w + vec2(e, 0.)), a - carved(w + vec2(0., e))) / e; }
    vec3 dice(ivec3 p){ uvec3 v = uvec3(p) * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return vec3(v >> 8u) / 16777216.; }
    float crystals(vec2 w, vec3 vd, mat2 px, float s, float k){ vec2 q = w / s, id = floor(q); vec3 r = dice(ivec3(id, k)); vec2 o = px * ((fract(q) - .2 - .6 * r.xy) * s), t2 = fract(r.xy * 61.7);
      return exp(-dot(o, o) * 1.7) * smoothstep(.88, 1., sin(dot(vd, vec3(t2, r.z) - .5) * 260. + r.z * 400.)) * (.1 + .5 * r.z + 5. * pow(fract(r.z * 37.3), 9.)); }
    float glints(vec3 w, vec3 cam){ vec3 v = w - cam; float d = length(v); if (d > 45.) return 0.; mat2 J = mat2(dFdx(w.xz), dFdy(w.xz)); if (abs(determinant(J)) < 1e-9) return 0.; J = inverse(J);
      float l = log2(max(d, 1.5) / 1.5), k = floor(l), f = l - k, s = .036 * exp2(k); v /= d; return (crystals(w.xz, v, J, s, k) * (1. - f) + crystals(w.xz, v, J, s * 2., k + 1.) * f) * smoothstep(45., 22., d); }`;
  let id = 0;
  // amt: how much snow lies at this spot, in GLSL; ripple: how deep the wind has carved it
  function cover(mat, amt, ripple) {
    const prev = mat.onBeforeCompile, key = 'valley-snow-' + id++; mat.customProgramCacheKey = () => key;
    mat.onBeforeCompile = (s, r) => { if (prev) prev(s, r); Object.assign(s.uniforms, U);
      s.vertexShader = 'varying vec3 vSf;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vSf = (modelMatrix * vec4(transformed, 1.)).xyz;');
      s.fragmentShader = 'varying vec3 vSf;\n' + SURFACE + '\n' + s.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        float sfD = length(vSf - cameraPosition), sfA = ${amt};
        { float k = sfA * smoothstep(70., 25., sfD); if (k > .01) { vec2 g = carve(vSf.xz) * k * ${ripple.toFixed(2)}; normal = normalize(normal + (viewMatrix * vec4(g.x, 0., g.y, 0.)).xyz); } }`)
        .replace('#include <opaque_fragment>', `{ vec3 li = reflectedLight.directDiffuse, sk = reflectedLight.indirectDiffuse; if (sfA > .02) outgoingLight += glints(vSf, cameraPosition) * sfA * (li * 14. + sk * 8.);
          if (sfD < 90.) { float rb = ribbon(vSf.xz) * uWind * smoothstep(90., 40., sfD); vec3 inc = (li + sk) / max(diffuseColor.rgb, vec3(.03)); outgoingLight = mix(outgoingLight, inc * vec3(.74, .78, .86), rb * .62); } }      // blown snow lies over tarmac and snow alike, lit by the light that falls there
        #include <opaque_fragment>`); };
    mat.needsUpdate = true;
  }
  // loose grains skipping downwind, bunched into the same ribbons
  const n = 6000, g = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1)), a = new Float32Array(n * 4), home = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { home[i * 3] = Math.random() * W; home[i * 3 + 1] = Math.random() * W; home[i * 3 + 2] = 0.9 + Math.random() * 0.5; a[i * 4 + 3] = Math.random(); }
  const at = new THREE.InstancedBufferAttribute(a, 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute('aP', at); g.instanceCount = n;
  const G = { ...U, uTime, uV: { value: new V3() }, uMid: { value: new THREE.Vector2() }, uCol: { value: col } };
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: G,
    vertexShader: `attribute vec4 aP; uniform float uTime; uniform vec3 uV; uniform vec2 uMid; varying vec2 vQ; varying float vA; ${RIBBON}
      void main(){ vQ = position.xy * 2.; float r = aP.w, r2 = fract(r * 91.7), low = -log(1. - .95 * r2);
        vec3 w = aP.xyz; w.y += .015 + low * .085 * (.35 + abs(sin(uTime * (4. + 5. * r) + r * 60.))) * (.5 + .7 * uWind);
        float d = distance(w, cameraPosition); vec2 e = abs(aP.xz - uMid) / ${(W / 2).toFixed(1)}; vA = step(fract(r * 13.3), ribbon(aP.xz) * uWind * 1.3) * smoothstep(1., .75, max(e.x, e.y)) * smoothstep(.7, 1.8, d) * (.5 + .5 * fract(r * 37.));
        if (vA <= .001) { gl_Position = vec4(2., 2., 2., 1.); return; }
        vec4 A = viewMatrix * vec4(w, 1.); vec3 vel = (viewMatrix * vec4(vec3(WAY.x, 0., WAY.y) * (3. + 5. * uWind) - uV, 0.)).xyz * .024; float sz = max(.0022 + .003 * r2, -A.z * .0007), len = length(vel.xy); vec2 dir = len > 1e-4 ? vel.xy / len : vec2(1., 0.);
        vA *= mix(1., .5, smoothstep(sz, sz * 20., len)); A.xy += dir * position.x * (len + sz * 2.) + vec2(-dir.y, dir.x) * position.y * sz * 2.2; gl_Position = projectionMatrix * A; }`,
    fragmentShader: `uniform vec3 uCol; varying vec2 vQ; varying float vA; void main(){ gl_FragColor = vec4(uCol, smoothstep(1., .15, dot(vQ, vQ)) * vA); }` }));
  m.frustumCulled = false; m.renderOrder = 3; scene.add(m); const fwd = new V3();
  // the road, its sloping shoulders, and the ground beyond
  const top = (x, z) => { const h = meshH(x, z), q = nearRoad(x, z); return q && q.d < 6.8 ? Math.max(h, q.y - 0.72 * Math.max(0, q.d - 3.5) / 3.3) : h; };
  return { cover, wind: uWind, step(dt, cam, speed, much) {
    const t = uTime.value, want = much * (0.62 + 0.38 * Math.sin(t * 0.43 + 1.3 * Math.sin(t * 0.17))); uWind.value += (want - uWind.value) * Math.min(1, dt * 1.2); uBlow.value += (3 + 5 * uWind.value) * dt;
    cam.getWorldDirection(fwd); G.uV.value.copy(fwd).multiplyScalar(speed); const l = Math.hypot(fwd.x, fwd.z) || 1, x0 = cam.position.x + fwd.x / l * 11 - W / 2, z0 = cam.position.z + fwd.z / l * 11 - W / 2; G.uMid.value.set(x0 + W / 2, z0 + W / 2);
    for (let i = 0, j = 0, h = 0; i < n; i++, j += 4, h += 3) { if (a[j + 3] * 13.3 % 1 > uWind.value * 1.3 + 0.02) continue;      // (these are not showing: the wind is too light)
      const go = uBlow.value * home[h + 2]; let x = (home[h] + go * WX - x0) % W, z = (home[h + 1] + go * WZ - z0) % W; if (x < 0) x += W; if (z < 0) z += W; x += x0; z += z0; a[j] = x; a[j + 2] = z; a[j + 1] = top(x, z); }
    at.needsUpdate = true; } };
}
