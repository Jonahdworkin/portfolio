/* ==========================================================================
   About — the earphones

   A pair of white wired earphones, put down on the page. The cord has fallen into
   one loose circle, near enough an ensō. Nothing moves until you take hold of it:
   pick up a bud, the plug or any part of the cord and the rest is dragged along
   behind, and it stays however you leave it. While it lies still nothing is drawn.

   One unit is the radius of the circle; U is how many pixels that is. x runs right,
   y runs up the page, z comes out of it towards you.
   ========================================================================== */
import * as THREE from "../assets/vendor/three.module.min.js";

const clamp = (a, b, v) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t, V = (x, y, z) => new THREE.Vector3(x, y, z);
const smooth = (a, b, v) => { const t = clamp(0, 1, (v - a) / (b - a)); return t * t * (3 - 2 * t); };

const SEG = 0.055, THICK = 0.0165, BUD = 0.40, PLUG = 0.30; // spacing of the cord's points, its radius, and the two stiff ends

/* ---- where it lies to begin with ---- */
const MAIN = [[-0.98, -1.13], [-0.70, -1.05], [-0.22, -1.05], [0.38, -0.95], [0.84, -0.56], [1.01, -0.02], [0.86, 0.54], [0.42, 0.91], [-0.14, 0.99], [-0.66, 0.77], [-0.96, 0.31], [-0.95, -0.22], [-0.69, -0.63], [-0.27, -0.79], [0.10, -0.70]];
const LEFT = [[0.10, -0.70], [0.31, -0.56], [0.36, -0.34], [0.22, -0.18], [0.03, -0.10]], LEFT_TO = [-0.33, 0.05];
const RIGHT = [[0.10, -0.70], [0.38, -0.66], [0.62, -0.42], [0.62, -0.12], [0.47, 0.08]], RIGHT_TO = [0.25, 0.42];

function even(points) { // the same curve, with its points an even distance apart
  const c = new THREE.CatmullRomCurve3(points.map(([x, y]) => V(x, y, 0)), false, "centripetal"); c.arcLengthDivisions = 600;
  return c.getSpacedPoints(Math.round(c.getLength() / SEG)).map((p) => [p.x, p.y]);
}

/* ---- the shape of a bud, as a distance, then as a skin over it ----
   The cord goes in at the origin; the stem runs up y; the ear side faces +x and up. */
const HEAD = V(-0.012, 0.385, 0.012), FACE = V(0.70, 0.20, 0.69).normalize(), MOUTH = HEAD.clone().addScaledVector(FACE, 0.158);
function bud(x, y, z) {
  const join = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
  const limb = (ax, ay, az, bx, by, bz, r1, r2) => { const ux = bx - ax, uy = by - ay, uz = bz - az, px = x - ax, py = y - ay, pz = z - az, t = clamp(0, 1, (px * ux + py * uy + pz * uz) / (ux * ux + uy * uy + uz * uz)); return Math.hypot(px - ux * t, py - uy * t, pz - uz * t) - mix(r1, r2, t); };
  const ex = (x - HEAD.x) / 0.128, ey = (y - HEAD.y) / 0.142, ez = (z - HEAD.z) / 0.118, k = Math.hypot(ex, ey, ez), head = (k - 1) * 0.122;
  const stem = limb(0, 0.012, -0.055, -0.010, 0.33, -0.022, 0.036, 0.050);
  let nose = limb(HEAD.x, HEAD.y, HEAD.z, MOUTH.x + FACE.x * 0.06, MOUTH.y + FACE.y * 0.06, MOUTH.z + FACE.z * 0.06, 0.108, 0.082);
  const cut = (x - MOUTH.x) * FACE.x + (y - MOUTH.y) * FACE.y + (z - MOUTH.z) * FACE.z; nose = -join(-nose, -cut, 0.035);
  return join(join(head, stem, 0.075), nose, 0.045);
}
function skin(f, lo, hi, cell) { // naive surface nets
  const n = [0, 1, 2].map((i) => Math.ceil((hi[i] - lo[i]) / cell) + 1), [A, B, C] = n, at = (i, j, k) => i + A * (j + B * k), d = new Float32Array(A * B * C), id = new Int32Array(A * B * C).fill(-1), pos = [], nor = [], idx = [];
  for (let k = 0; k < C; k++) for (let j = 0; j < B; j++) for (let i = 0; i < A; i++) d[at(i, j, k)] = f(lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell);
  const edges = []; for (let a = 0; a < 8; a++) for (const b of [1, 2, 4]) if (!(a & b)) edges.push([a, a | b]);
  for (let k = 0; k < C - 1; k++) for (let j = 0; j < B - 1; j++) for (let i = 0; i < A - 1; i++) {
    const v = []; let inside = 0; for (let c = 0; c < 8; c++) { v[c] = d[at(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))]; if (v[c] < 0) inside++; }
    if (!inside || inside === 8) continue;
    let x = 0, y = 0, z = 0, m = 0; for (const [a, b] of edges) if (v[a] < 0 !== v[b] < 0) { const t = v[a] / (v[a] - v[b]); x += mix(a & 1, b & 1, t); y += mix((a >> 1) & 1, (b >> 1) & 1, t); z += mix(a >> 2, b >> 2, t); m++; }
    x = lo[0] + (i + x / m) * cell; y = lo[1] + (j + y / m) * cell; z = lo[2] + (k + z / m) * cell; const e = 0.004, g = V(f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)).normalize(), off = f(x, y, z);
    id[at(i, j, k)] = pos.length / 3; pos.push(x - g.x * off, y - g.y * off, z - g.z * off); nor.push(g.x, g.y, g.z);
  }
  const step = [1, A, A * B];
  for (let k = 1; k < C - 1; k++) for (let j = 1; j < B - 1; j++) for (let i = 1; i < A - 1; i++) { const o = at(i, j, k); for (let ax = 0; ax < 3; ax++) {
    const a = d[o] < 0, b = d[o + step[ax]] < 0; if (a === b) continue; const u = step[(ax + 1) % 3], w = step[(ax + 2) % 3], q = [id[o - u - w], id[o - w], id[o], id[o - u]]; if (q.some((s) => s < 0)) continue;
    if (a) idx.push(q[0], q[1], q[2], q[0], q[2], q[3]); else idx.push(q[0], q[2], q[1], q[0], q[3], q[2]); } }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
}

export async function createCord({ canvas, hero, small, night, ticker, layout, onProgress = () => {} }) {
  const breath = () => new Promise((r) => setTimeout(r, 0));
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "high-performance" });
  renderer.setClearColor(0, 0); renderer.toneMapping = THREE.NoToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 20); camera.position.set(0, 0, 10);

  /* ---- light: a window up to the left, a wide soft sky, and the page giving some of it back ---- */
  const lamp = (x, y, z, soft) => { const l = new THREE.DirectionalLight(0xffffff, 1); l.position.set(x, y, z).multiplyScalar(6); l.castShadow = true; l.shadow.mapSize.setScalar(small ? 2048 : 4096); l.shadow.radius = soft; l.shadow.bias = -0.0006; l.shadow.normalBias = 0.004; scene.add(l, l.target); return l; };
  const sun = lamp(-0.52, 0.50, 0.70, small ? 2 : 3.5), sky = lamp(0.10, 0.16, 0.98, small ? 4 : 8), pm = new THREE.PMREMGenerator(renderer), rooms = [];
  const room = (n) => { const s = new THREE.Scene(); s.add(new THREE.Mesh(new THREE.SphereGeometry(10, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { uN: { value: n } }, vertexShader: "varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.); }",
    fragmentShader: `varying vec3 vD; uniform float uN; float box(vec3 d, vec3 l, vec2 h, float s){ vec3 x = normalize(cross(l, vec3(0., 0., 1.))), y = cross(x, l); float f = dot(d, l); if (f <= 0.) return 0.; vec2 p = abs(vec2(dot(d, x), dot(d, y))/f) - h; return smoothstep(s, -s, max(p.x, p.y)); }
      void main(){ vec3 d = normalize(vD); vec3 c = mix(mix(vec3(.50,.49,.47), vec3(.80,.80,.79), smoothstep(-.3, 1., d.z)), mix(vec3(.030), vec3(.17,.175,.19), smoothstep(-.4, 1., d.z)), uN);
      c *= mix(.62, 1., smoothstep(-.9, .7, dot(d, normalize(vec3(-.6, .6, .3))))); // the far side of the room is darker, so that a white thing has a shape
      c += box(d, normalize(vec3(-.55, .55, .62)), vec2(.34, .52), .04)*mix(vec3(4.2, 4.1, 3.9), vec3(4.4, 4.7, 5.2), uN); c += box(d, normalize(vec3(.8, -.45, .35)), vec2(.9, .22), .2)*mix(.35, .30, uN); gl_FragColor = vec4(c, 1.); }` }))); return pm.fromScene(s, 0.015, 0.1, 100).texture; };
  rooms[0] = room(0); await breath(); rooms[1] = room(1); onProgress(0.25); await breath();

  /* ---- what it is made of ---- */
  const shell = new THREE.MeshPhysicalMaterial({ color: "#f3f2ef", roughness: 0.30, clearcoat: 0.7, clearcoatRoughness: 0.09 }), rubber = new THREE.MeshStandardMaterial({ color: "#efeeea", roughness: 0.52 }), metal = new THREE.MeshStandardMaterial({ color: "#c9c8c6", roughness: 0.2, metalness: 1 }), dark = new THREE.MeshStandardMaterial({ color: "#1b1b1c", roughness: 0.5 });
  const mesh = (weave) => { const c = document.createElement("canvas"); c.width = c.height = 256; const x = c.getContext("2d"); x.fillStyle = weave ? "#77777a" : "#fff"; x.fillRect(0, 0, 256, 256); x.fillStyle = "#111112"; for (let j = -1; j < 24; j++) for (let i = -1; i < 24; i++) { x.beginPath(); x.arc((i + (j % 2 ? 0.5 : 0)) * 12, j * 10.4, 3.9, 0, 7); x.fill(); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  const grille = new THREE.MeshStandardMaterial({ map: mesh(true), roughness: 0.38, metalness: 0.6 });

  const body = skin(bud, [-0.19, -0.06, -0.16], [0.26, 0.58, 0.26], small ? 0.0125 : 0.009); onProgress(0.6); await breath();
  const turned = (pts, m, seg = 40) => new THREE.Mesh(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg), m); // turned round y
  const cast = (o) => { o.traverse((m) => { if (m.isMesh) m.castShadow = m.receiveShadow = true; }); return o; };
  const relief = () => { const p = []; for (let i = 0; i <= 10; i++) { const y = -0.105 + i * 0.0115, r = mix(THICK * 1.12, 0.027, i / 10); p.push([r, y], [r, y + 0.0070], [r - 0.0032, y + 0.0074], [r - 0.0032, y + 0.0112]); } return turned(p, rubber); }; // the ribbed sleeve where a cord goes in
  function makeBud(way) {
    const g = new THREE.Group(), inner = new THREE.Group(); inner.scale.x = way; g.add(inner); inner.add(new THREE.Mesh(body, shell));
    const face = new THREE.Mesh(new THREE.SphereGeometry(0.19, 40, 12, 0, Math.PI * 2, 0, 0.375), grille), uv = face.geometry.attributes.uv, p = face.geometry.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / 0.15 + 0.5, p.getZ(i) / 0.15 + 0.5);
    face.quaternion.setFromUnitVectors(V(0, 1, 0), FACE); face.position.copy(MOUTH).addScaledVector(FACE, -0.1815); inner.add(face);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.0705, 0.0055, 12, 56), rubber); ring.quaternion.setFromUnitVectors(V(0, 0, 1), FACE); ring.position.copy(MOUTH).addScaledVector(FACE, -0.0015); inner.add(ring);
    const vent = new THREE.Mesh(new THREE.CapsuleGeometry(0.0085, 0.040, 6, 14), dark), out = V(-0.46, 0.30, 0.83).normalize(); vent.scale.z = 0.4; vent.position.set(HEAD.x + out.x * 0.128, HEAD.y + out.y * 0.142, HEAD.z + out.z * 0.118); vent.up.set(-0.5, 0.85, 0); vent.lookAt(vent.position.clone().add(out)); inner.add(vent); // the slot in its back
    const r = relief(); r.position.set(0, 0.006, -0.055); g.add(r); scene.add(cast(g)); g.userData.rest = 0.118; return g;
  }
  const buds = [makeBud(-1), makeBud(1)];
  const plug = new THREE.Group(); { const r = relief(); r.position.y = 0.01; plug.add(r, turned([[0, 0], [0.036, 0], [0.043, 0.006], [0.045, 0.02], [0.045, 0.135], [0.043, 0.148], [0.034, 0.153], [0, 0.153]], shell), turned([[0.027, 0.15], [0.027, 0.166], [0.0205, 0.168], [0.0205, 0.212]], metal), turned([[0.0207, 0.212], [0.0207, 0.219]], dark), turned([[0.0205, 0.219], [0.0205, 0.244]], metal), turned([[0.0207, 0.244], [0.0207, 0.251]], dark), turned([[0.0205, 0.251], [0.0205, 0.270], [0.0140, 0.279], [0.0185, 0.291], [0.0150, 0.306], [0, 0.315]], metal)); scene.add(cast(plug)); }
  const split = turned([[0, -0.062], [0.019, -0.060], [0.026, -0.050], [0.030, 0.045], [0.028, 0.056], [0, 0.060]], shell); split.scale.z = 0.8; scene.add(cast(split));
  const page = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ transparent: true })); page.receiveShadow = true; scene.add(page);

  /* ---- the cord: points held a set distance apart, sliding on the page ---- */
  const X = [], Y = [], W = [], runs = [], ties = [];
  const add = (x, y, w = 1) => { X.push(x); Y.push(y); W.push(w); return X.length - 1; };
  const tie = (a, b, rest, min) => ties.push({ a, b, rest, min });
  function run(points, first) { // -> the indices along it
    const ids = first === undefined ? [] : [first]; even(points).forEach(([x, y], i) => { if (i || first === undefined) ids.push(add(x, y)); });
    for (let i = 1; i < ids.length; i++) tie(ids[i - 1], ids[i], Math.hypot(X[ids[i]] - X[ids[i - 1]], Y[ids[i]] - Y[ids[i - 1]]));
    for (let i = 2; i < ids.length; i++) tie(ids[i - 2], ids[i], SEG * 1.88, true);
    for (let i = 4; i < ids.length; i++) tie(ids[i - 4], ids[i], SEG * 3.55, true); // it will not fold over on itself
    runs.push(ids); return ids;
  }
  const stiff = (id, x, y, len, w, near) => { const d = Math.hypot(x - X[id], y - Y[id]), e = add(X[id] + (x - X[id]) / d * len, Y[id] + (y - Y[id]) / d * len, w); tie(id, e, len); tie(near, e, (len + SEG * 2) * 0.985, true); return e; };
  const main = run(MAIN), fork = main[main.length - 1], left = run(LEFT, fork), right = run(RIGHT, fork);
  for (const r of [left, right]) { tie(main[main.length - 2], r[1], SEG * 1.85, true); tie(main[main.length - 3], r[2], SEG * 3.5, true); } // nor kink where it divides
  const heads = [[left, LEFT_TO], [right, RIGHT_TO]].map(([r, to]) => stiff(r[r.length - 1], to[0], to[1], BUD, 0.35, r[r.length - 3])), tip = stiff(main[0], MAIN[0][0] * 2 - MAIN[1][0], MAIN[0][1] * 2 - MAIN[1][1], PLUG, 0.5, main[2]);
  tie(heads[0], heads[1], 0.34, true); // two buds cannot lie in the same place
  const N = X.length, PX = X.slice(), PY = Y.slice(), Z = new Float32Array(N), Zt = new Float32Array(N), order = new Float32Array(N), owner = new Int8Array(N);
  runs.forEach((r, k) => r.forEach((id, i) => { if (k && !i) return; order[id] = i + (k ? main.length : 0); owner[id] = k; })); heads.forEach((h, k) => { order[h] = main.length + [left, right][k].length + 5; owner[h] = k + 1; }); order[tip] = -6;
  const apart = (i, j) => { const same = owner[i] === owner[j] || !owner[i] || !owner[j]; return same ? Math.abs(order[i] - order[j]) : (order[i] + order[j]) - 2 * main.length; }; // how far it is from one to the other along the cord

  let L = null, U = 1, WW = 0, HH = 0, held = -1, hx = 0, hy = 0, lift = 0, awake = 0, dirty = true, frames = 0, owed = 0;
  function settle() { // one small step of time
    for (let i = 0; i < N; i++) { let vx = X[i] - PX[i], vy = Y[i] - PY[i]; const v = Math.hypot(vx, vy), k = v > 0 ? Math.max(0, v * 0.965 - 0.00045) / v : 0; vx *= k; vy *= k; PX[i] = X[i]; PY[i] = Y[i]; X[i] += vx; Y[i] += vy; } // the page holds on to it
    if (held >= 0) { const dx = hx - X[held], dy = hy - Y[held], d = Math.hypot(dx, dy), k = d > 0.07 ? 0.07 / d : 0.5; X[held] += dx * k; Y[held] += dy * k; }
    const n = ties.length;
    for (let it = 0; it < 26; it++) for (let q = 0; q < n; q++) {
      const t = ties[it & 1 ? n - 1 - q : q], dx = X[t.b] - X[t.a], dy = Y[t.b] - Y[t.a], d = Math.hypot(dx, dy) || 1e-6; if (t.min && d >= t.rest) continue;
      const wa = t.a === held ? 0.02 : W[t.a], wb = t.b === held ? 0.02 : W[t.b], k = (d - t.rest) / d / (wa + wb) * (t.min ? 0.35 : 1); X[t.a] += dx * k * wa; Y[t.a] += dy * k * wa; X[t.b] -= dx * k * wb; Y[t.b] -= dy * k * wb;
    }
    let most = 0; for (let i = 0; i < N; i++) { const m = i === heads[0] || i === heads[1] ? 0.2 : 0.05; X[i] = clamp(L.l + m, L.r - m, X[i]); Y[i] = clamp(L.b + m, L.t - m, Y[i]); const vx = X[i] - PX[i], vy = Y[i] - PY[i], v = Math.hypot(vx, vy); if (v > 0.09) { PX[i] = X[i] - vx / v * 0.09; PY[i] = Y[i] - vy / v * 0.09; } most = Math.max(most, v); }
    return most;
  }
  function heights() { // where it crosses itself, one goes over the other
    for (let i = 0; i < N; i++) { const isHead = i === heads[0] || i === heads[1], reach = isHead ? 0.13 : THICK * 2; let h = 0;
      for (let j = 0; j < N; j++) { if (j === heads[0] || j === heads[1] || !isHead && (order[j] > order[i] || order[j] === order[i] && j >= i) || apart(i, j) < 7) continue; const dx = X[i] - X[j], dy = Y[i] - Y[j], d2 = dx * dx + dy * dy; if (d2 > (reach + 0.12) ** 2) continue; h = Math.max(h, (Zt[j] + THICK * 2.05) * (1 - smooth(reach, reach + 0.12, Math.sqrt(d2)))); }
      Zt[i] = Math.min(h, THICK * 7); }
    for (const r of runs) for (let p = 0; p < 2; p++) for (let i = 1; i < r.length - 1; i++) Zt[r[i]] = Math.max(Zt[r[i]], (Zt[r[i - 1]] + Zt[r[i + 1]]) * 0.46);
  }

  /* ---- drawing it ---- */
  const ROUND = small ? 8 : 12, FINE = 3;
  const cords = runs.map((ids, k) => { const n = (ids.length - 1) * FINE + 1, g = new THREE.BufferGeometry(), idx = []; for (let i = 0; i < n - 1; i++) for (let j = 0; j < ROUND; j++) { const a = i * ROUND + j, b = i * ROUND + (j + 1) % ROUND; idx.push(a, b, a + ROUND, b, b + ROUND, a + ROUND); }
    g.setIndex(idx); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * ROUND * 3), 3)); g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(n * ROUND * 3), 3)); const m = new THREE.Mesh(g, rubber); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; scene.add(m); return { ids, n, g, r: k ? THICK * 0.80 : THICK, k }; });
  const cat = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t), T = V(0, 0, 0), S = V(0, 0, 0), O = V(0, 0, 0);
  const on = (a, b) => { const x = X[b] - X[a], y = Y[b] - Y[a], d = Math.hypot(x, y) || 1; return [X[a] + x / d * SEG, Y[a] + y / d * SEG]; }; // a step from a towards b
  function shape() {
    for (const c of cords) {
      const { ids, n, g, r, k } = c, pos = g.attributes.position.array, nor = g.attributes.normal.array, path = [], end = ids.length - 1;
      const [bx, by] = k ? [X[main[main.length - 2]], Y[main[main.length - 2]]] : on(ids[0], tip), [ex, ey] = k ? on(ids[end], heads[k - 1]) : [2 * X[ids[end]] - X[ids[end - 1]], 2 * Y[ids[end]] - Y[ids[end - 1]]]; // it goes straight into what it is fixed to
      const px = (i) => i < 0 ? bx : i > end ? ex : X[ids[i]], py = (i) => i < 0 ? by : i > end ? ey : Y[ids[i]], pz = (i) => Z[ids[clamp(0, end, i)]];
      const from = k ? THICK * 1.4 : 0.045, to = k ? 0.063 : THICK * 1.4; // it rises a little at the ends, into whatever it goes into
      for (let i = 0; i < n; i++) { const q = Math.min(Math.floor(i / FINE), end - 1), t = i / FINE - q, u = i / FINE; path.push([cat(px(q - 1), px(q), px(q + 1), px(q + 2), t), cat(py(q - 1), py(q), py(q + 1), py(q + 2), t), r + Math.max(0, cat(pz(q - 1), pz(q), pz(q + 1), pz(q + 2), t)) + (from - r) * (1 - smooth(0, 3.5, u)) + (to - r) * smooth(end - 3.5, end, u)]); }
      for (let i = 0; i < n; i++) { const a = path[Math.max(0, i - 1)], b = path[Math.min(n - 1, i + 1)], p = path[i]; T.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); S.set(-T.y, T.x, 0).normalize(); O.crossVectors(T, S);
        for (let j = 0; j < ROUND; j++) { const w = (j / ROUND) * Math.PI * 2, cs = Math.cos(w), sn = Math.sin(w), o = (i * ROUND + j) * 3, x = S.x * cs + O.x * sn, y = S.y * cs + O.y * sn, z = S.z * cs + O.z * sn; pos[o] = p[0] + x * r; pos[o + 1] = p[1] + y * r; pos[o + 2] = p[2] + z * r; nor[o] = x; nor[o + 1] = y; nor[o + 2] = z; } }
      g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true;
    }
    const lay = (o, a, b, z) => { o.position.set(X[a], Y[a], z); o.rotation.z = Math.atan2(Y[b] - Y[a], X[b] - X[a]) - Math.PI / 2; };
    [left, right].forEach((r, i) => { const base = r[r.length - 1]; lay(buds[i], base, heads[i], buds[i].userData.rest + Math.max(Z[base], Z[heads[i]])); });
    lay(plug, main[0], tip, 0.045 + Math.max(Z[main[0]], Z[tip])); lay(split, fork, main[main.length - 3], 0.024 + Z[fork]); split.rotation.z += Math.PI;
  }
  function draw() { renderer.render(scene, camera); frames++; }

  function raise(k) { // what you are holding comes up off the page, and the cord beside it
    let moving = false; for (let i = 0; i < N; i++) { const near = held >= 0 ? Math.max(0, 1 - (i === held ? 0 : apart(i, held)) / 9) : 0, want = Zt[i] + near * near * 0.10; if (Math.abs(want - Z[i]) > 0.0004) moving = true; Z[i] += (want - Z[i]) * k; } return moving;
  }
  function step(dt) {
    if (!awake && !dirty) return;
    if (awake) { owed = Math.min(owed + dt, 0.04); let most = 0; while (owed >= 1 / 120) { owed -= 1 / 120; most = Math.max(most, settle()); } heights(); const moving = raise(1 - Math.exp(-dt * 16)); if (held >= 0 || most > 0.0006 || moving) awake = 12; else awake--; shape(); }
    dirty = false; draw();
  }

  function resize() {
    WW = canvas.clientWidth; HH = canvas.clientHeight; if (!WW || !HH) return; let dpr = Math.min(window.devicePixelRatio || 1, 2); if (WW * HH * dpr * dpr > 7e6) dpr = Math.sqrt(7e6 / (WW * HH)); renderer.setPixelRatio(dpr); renderer.setSize(WW, HH, false);
    const at = layout(WW, HH); U = at.unit; L = { x: at.x, y: at.y, l: -at.x / U, r: (WW - at.x) / U, t: at.y / U, b: (at.y - HH) / U };
    Object.assign(camera, { left: L.l, right: L.r, top: L.t, bottom: L.b }); camera.updateProjectionMatrix();
    const cx = (L.l + L.r) / 2, cy = (L.t + L.b) / 2, far = Math.hypot(L.r - L.l, L.t - L.b) / 2 + 0.3; for (const l of [sun, sky]) { l.target.position.set(cx, cy, 0); l.position.copy(l.target.position).add(l === sun ? V(-2.5, 2.4, 4.9) : V(0.6, 0.96, 5.9)); Object.assign(l.shadow.camera, { left: -far, right: far, top: far, bottom: -far, near: 0.5, far: 14 }); l.shadow.camera.updateProjectionMatrix(); }
    awake = 12; dirty = true;
  }
  function recolor() {
    const n = night() ? 1 : 0; sun.color.set(n ? "#e6eaf4" : "#fff4e4"); sun.intensity = n ? 0.95 : 1.05; sky.intensity = n ? 0.25 : 0.55; sun.shadow.intensity = n ? 1 : 0.62; sky.shadow.intensity = n ? 0.8 : 0.5;
    scene.environment = rooms[n]; scene.environmentIntensity = n ? 0.95 : 0.72; page.material.opacity = n ? 0.62 : 0.34; dirty = true;
  }

  /* ---- taking hold of it ---- */
  const here = (e) => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left - L.x) / U, (L.y - (e.clientY - r.top)) / U]; };
  function reach(e, touch) { // the nearest part of it, if any is near enough
    const [x, y] = here(e); let best = -1, score = 1; const slack = (touch ? 22 : 12) / U;
    const test = (px, py, r, id) => { const d = Math.hypot(x - px, y - py) / (r + slack); if (d < score) { score = d; best = id; } };
    heads.forEach((h, i) => { const b = [left, right][i].at(-1); test(X[h], Y[h], 0.15, h); test((X[h] + X[b]) / 2, (Y[h] + Y[b]) / 2, 0.06, h); }); test(X[tip], Y[tip], 0.05, tip); test((X[tip] + X[main[0]]) / 2, (Y[tip] + Y[main[0]]) / 2, 0.05, tip);
    if (best < 0) for (const r of runs) for (const id of r) test(X[id], Y[id], THICK, id); return best;
  }
  let ox = 0, oy = 0, finger = null;
  const own = (e) => e.target.closest && e.target.closest("a, button");
  hero.addEventListener("pointerdown", (e) => { if (finger !== null || e.button || own(e)) return; const id = reach(e, e.pointerType === "touch"); if (id < 0) return; const [x, y] = here(e); held = id; finger = e.pointerId; ox = X[id] - x; oy = Y[id] - y; hx = X[id]; hy = Y[id]; awake = 12; hero.setPointerCapture(e.pointerId); hero.style.cursor = "grabbing"; });
  hero.addEventListener("pointermove", (e) => { if (e.pointerId === finger) { const [x, y] = here(e); hx = clamp(L.l, L.r, x + ox); hy = clamp(L.b, L.t, y + oy); } else if (e.pointerType !== "touch" && finger === null) hero.style.cursor = !own(e) && reach(e) >= 0 ? "grab" : ""; });
  const drop = (e) => { if (e.pointerId !== finger) return; finger = null; held = -1; awake = 12; hero.style.cursor = ""; };
  hero.addEventListener("pointerup", drop); hero.addEventListener("pointercancel", drop);
  hero.addEventListener("mousedown", (e) => { if (held >= 0) e.preventDefault(); }); // no selecting the sentence while you drag across it
  hero.addEventListener("touchstart", (e) => { if (L && !own(e) && e.touches.length === 1 && reach(e.touches[0], true) >= 0) e.preventDefault(); }, { passive: false }); // a finger on the cord moves the cord; anywhere else it scrolls

  recolor(); resize(); heights(); Z.set(Zt); shape(); onProgress(0.8); await renderer.compileAsync(scene, camera); draw(); renderer.getContext().finish(); onProgress(1);
  ticker.add((time, ms) => step(ms / 1000)); window.addEventListener("resize", resize);
  return { recolor, resize, at: (i) => [L.x + X[i] * U, L.y - Y[i] * U], heads, tip, main, stats: () => ({ frames, awake, N, U }) };
}
