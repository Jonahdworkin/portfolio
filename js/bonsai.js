/* ==========================================================================
   About — the cherry tree, standing against the page

   The page is a wall. The tree (sakura.js) grips its stone in a shallow tray on a
   ledge, and one tall window throws light across it, so its shadow falls on the
   wall and across the name. The drawing lies over the page and lines up with it
   exactly: a petal that misses the ledge falls on down the page, past the words,
   and may come to rest on the top edge of a photograph.

   Mono no aware: a petal is red only while it is falling.

   One unit is the height of the stone, more or less; U is how many pixels that is.
   ========================================================================== */
import * as THREE from "../assets/vendor/three.module.min.js";
import { quarry, tools, ROCK, ROCK_PARS, ROCK_LIGHT } from "./stones.js?v=5";
import { grow, PARS as TREE_PARS, MATTER, LIGHT } from "./sakura.js?v=3";

const clamp = (a, b, v) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t, V = (x, y, z) => new THREE.Vector3(x, y, z);
const seeded = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const h3 = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
function noise3(x, y, z) { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), s = (t) => t * t * (3 - 2 * t), u = s(x - i), v = s(y - j), w = s(z - k), c = (a, b, d) => h3(i + a, j + b, k + d); return mix(mix(mix(c(0, 0, 0), c(1, 0, 0), u), mix(c(0, 1, 0), c(1, 1, 0), u), v), mix(mix(c(0, 0, 1), c(1, 0, 1), u), mix(c(0, 1, 1), c(1, 1, 1), u), v), w) * 2 - 1; }

const PALE = [0.90, 0.70, 0.745], RED = [0.46, 0.030, 0.038];
const SUN = V(-0.60, 0.40, 0.69).normalize(), BASE = -0.30, FAR = 1.12; // where the light comes from; the ledge; how far the tree stands from the wall

export async function createBonsai({ canvas, reduced, small, night, ticker, layout, onProgress = () => {} }) {
  const breath = () => new Promise((r) => setTimeout(r, 0));
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "high-performance" });
  renderer.setClearColor(0, 0); renderer.toneMapping = THREE.NoToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(), rig = new THREE.Group(); scene.add(rig); camera.matrixAutoUpdate = true;
  const U_ = { uNight: { value: 1 }, uInv: { value: new THREE.Matrix4() }, uGrain: { value: null }, uKey: { value: SUN }, uKeyC: { value: new THREE.Color() }, uGlow: { value: 1 } };

  /* ---- one grain for everything rough, drawn once ---- */
  { const n = small ? 512 : 1024, t = new THREE.WebGLRenderTarget(n, n, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, depthBuffer: false });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, vertexShader: "varying vec2 vU; void main(){ vU = uv; gl_Position = vec4(position.xy, 0., 1.); }", fragmentShader: `varying vec2 vU;
      float h1(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y)*q.z); }
      float vn(vec2 p, float n){ vec2 i = floor(p), f = fract(p); f = f*f*(3. - 2.*f); vec2 a = mod(i, n), b = mod(i + 1., n); return mix(mix(h1(a), h1(vec2(b.x, a.y)), f.x), mix(h1(vec2(a.x, b.y)), h1(b), f.x), f.y); }
      float fbm(vec2 p, float n){ float s = 0., a = .5; for (int i = 0; i < 5; i++) { s += a*vn(p, n); p *= 2.; n *= 2.; a *= .5; } return s/.97; }
      void main(){ gl_FragColor = vec4(fbm(vU*4., 4.), fbm(vU*24., 24.), fbm(vU*9., 9.), h1(floor(vU*1024.))); }` })); quad.frustumCulled = false;
    const s = new THREE.Scene(); s.add(quad); renderer.setRenderTarget(t); renderer.render(s, camera); renderer.setRenderTarget(null); quad.geometry.dispose(); quad.material.dispose(); t.texture.anisotropy = 4; U_.uGrain.value = t.texture; }

  /* ---- what things are made of ---- */
  const KIND = {
    rock: ROCK + ' diffuseColor.rgb *= mix(.50, .62, uNight); ', ...MATTER,
    // the tray: unglazed clay fired nearly black, a little iron in it, worn paler along the lip
    clay: `{ vec4 c = tri(vW*1.6, wn_), e = tri(vW*9., wn_); float lip = smoothstep(-.030, .012, vW.y); vec3 col = mix(vec3(.022,.020,.021), vec3(.060,.046,.040), clamp(c.r*1.5 - .35, 0., 1.)); col = mix(col, vec3(.115,.090,.076), lip*.55*c.g); diffuseColor.rgb = col*(.75 + .5*e.g); gRough = .46 + .22*c.b - .08*lip; gBump = e.g*.0035 + c.b*.004; gOcc = mix(.45, 1., smoothstep(-.30, -.12, vW.y)); }`,
    // moss, thick by the stone and thin over grit at the edge
    moss: `{ vec4 a = tri(vW*.8, wn_), c = tri(vW*3.1, wn_), e = tri(vW*13., wn_); float m = smoothstep(.40, .56, a.r*.6 + c.r*.4 + .10 - .16*smoothstep(.55, 1.15, length(vW.xz*vec2(1., 1.5))));
      vec3 grit = mix(vec3(.045,.036,.030), vec3(.20,.165,.135), e.g*e.a), green = mix(vec3(.020,.032,.009), vec3(.125,.155,.040), clamp(e.g*1.1 + c.b*.5 - .45, 0., 1.)); diffuseColor.rgb = mix(grit, green, m); gRough = .92; gBump = (e.g*.020 + c.r*.030)*(.4 + m); gOcc = mix(.25, 1., smoothstep(.46, .95, length(vW.xz*vec2(1.02, 1.32))))*(.6 + .4*e.g); }`,
  };
  const PARS = { ...TREE_PARS, rock: ROCK_PARS };
  function matter(params, kind, own = {}) {
    const m = new THREE.MeshStandardMaterial(params); m.customProgramCacheKey = () => "bonsai-" + kind; const flat = kind === "bloom" || kind === "petal";
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uNight: U_.uNight, uInv: U_.uInv, uGrain: U_.uGrain }, own);
      if (kind === "rock") s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vObj;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvObj = position;");
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vW, vWN; uniform mat4 uInv;").replace("#include <project_vertex>", `#include <project_vertex>
        { vec4 w_ = vec4(transformed, 1.); vec3 n_ = objectNormal;
        #ifdef USE_INSTANCING
          w_ = instanceMatrix*w_; n_ = mat3(instanceMatrix)*n_;
        #endif
          vW = (uInv*(modelMatrix*w_)).xyz; vWN = mat3(modelMatrix)*n_; }`);
      s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
        varying vec3 vW, vWN; uniform sampler2D uGrain; uniform float uNight; float caustic(){ return 1.; }
        vec4 tri(vec3 p, vec3 n){ vec3 b = pow(abs(n), vec3(4.)); b /= b.x + b.y + b.z; return texture2D(uGrain, p.zy)*b.x + texture2D(uGrain, p.xz)*b.y + texture2D(uGrain, p.xy)*b.z; }
        float gRough, gBump, gOcc; ${PARS[kind] || ""}`)
        .replace("void main() {", "void main() { " + (kind === "rock" || kind === "bark" ? "if (vW.y < -.10) discard; " : "") + "vec3 wn_ = normalize(vWN); gOcc = 1.; gBump = 0.; gRough = .5;")
        .replace("#include <color_fragment>", "#include <color_fragment>\n" + KIND[kind])
        .replace("#include <roughnessmap_fragment>", "float roughnessFactor = gRough;")
        .replace("#include <normal_fragment_maps>", flat ? "" : kind === "rock" ? "normal = normalize((viewMatrix*vec4(gRock, 0.)).xyz);" : `
          { vec3 dx_ = dFdx(-vViewPosition), dy_ = dFdy(-vViewPosition); vec3 r1 = cross(dy_, normal), r2 = cross(normal, dx_); float det = dot(dx_, r1);
            vec3 gr = sign(det)*(dFdx(gBump)*r1 + dFdy(gBump)*r2); normal = normalize(abs(det)*normal - gr); }`)
        .replace("#include <lights_fragment_begin>", "#include <lights_fragment_begin>\n" + (kind === "rock" ? ROCK_LIGHT : TREE_PARS[kind] ? LIGHT : ""))
        .replace("#include <aomap_fragment>", "reflectedLight.indirectDiffuse *= gOcc; reflectedLight.indirectSpecular *= gOcc; reflectedLight.directDiffuse *= mix(gOcc, 1., .6);");
    };
    return m;
  }

  /* ---- light: a window up to the left, and what the room gives back ---- */
  const sun = new THREE.DirectionalLight(0xffffff, 3); sun.castShadow = true; sun.shadow.mapSize.setScalar(small ? 1024 : 2048); sun.shadow.radius = small ? 2.5 : 4; sun.shadow.bias = -0.0012; sun.shadow.normalBias = 0.03;
  Object.assign(sun.shadow.camera, { left: -3.1, right: 3.1, top: 3.1, bottom: -3.1, near: 1, far: 16 }); scene.add(sun, sun.target);
  const pm = new THREE.PMREMGenerator(renderer), rooms = {};
  const room = (n) => { if (rooms[n]) return rooms[n]; const s = new THREE.Scene(); s.add(new THREE.Mesh(new THREE.SphereGeometry(10, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { uN: { value: n }, uL: { value: SUN } }, vertexShader: "varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.); }",
    fragmentShader: `varying vec3 vD; uniform float uN; uniform vec3 uL; void main(){ vec3 d = normalize(vD); vec3 c = mix(mix(vec3(.50,.48,.45), vec3(.92,.92,.90), d.y*.5 + .5), mix(vec3(.018), vec3(.055,.060,.072), d.y*.5 + .5), uN);
      vec3 x = normalize(cross(uL, vec3(0., 1., 0.))), y = cross(x, uL); float f = dot(d, uL); if (f > 0.) { vec2 p = abs(vec2(dot(d, x), dot(d, y))/f); c += smoothstep(.05, -.05, max(p.x - .36, p.y - .62))*mix(vec3(7., 6.8, 6.4), vec3(5.2, 5.7, 6.5), uN); }
      c += smoothstep(.75, .98, dot(d, normalize(vec3(.9, .15, .35))))*mix(.6, .32, uN); gl_FragColor = vec4(c, 1.); }` }))); return (rooms[n] = pm.fromScene(s, 0.02, 0.1, 100).texture); };
  onProgress(0.2); await breath();

  /* ---- the stone, made slimmer so that the tree is the thing you look at ---- */
  const lean = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.05, 0.4, -0.04)), chisels = tools(), slim = [0.60, 0.70, 0.70];
  const q = quarry(renderer, chisels, { kind: 0, seed: 104, planes: 12, wear: 30, flat: 0.78, long: 1.24, detail: small ? 44 : 76, size: small ? 448 : 1024, key: SUN.clone().transformDirection(lean.clone().invert()) }); chisels.dispose();
  { const g = q.geometry, was = g.userData.inside; g.scale(...slim); g.userData.inside = (x, y, z) => was(x / slim[0], y / slim[1], z / slim[2]); q.dims.multiply(V(...slim)); }
  const blank = new THREE.DataTexture(new Uint8Array(4), 1, 1); blank.needsUpdate = true;
  const stone = new THREE.Mesh(q.geometry, matter({ color: 0xffffff }, "rock", { uName: { value: blank }, uCarve: { value: new THREE.Matrix4().makeScale(0.1, 0.1, 0.1).setPosition(9, 9, 0) }, uCarveN: { value: V(0, 0, 1) }, uHot: { value: 0 }, uRelief: { value: q.relief }, uSkin: { value: q.skin }, uDims: { value: q.dims }, uTurn: { value: new THREE.Matrix3().setFromMatrix4(lean) }, uKey: U_.uKey, uKeyC: U_.uKeyC }));
  stone.quaternion.setFromRotationMatrix(lean); stone.castShadow = stone.receiveShadow = true; rig.add(stone); onProgress(0.45); await breath();

  const tree = grow({ THREE, scene: rig, matter, stone, turn: lean, small, seeded, noise3, own: { uKey: U_.uKey, uKeyC: U_.uKeyC }, key: SUN, FLOOR: BASE }); rig.remove(tree.loose); onProgress(0.65); await breath();

  /* ---- the tray, and the moss in it ---- */
  { const pts = [[0, -0.255], [0.90, -0.255], [0.955, -0.235], [1.04, -0.13], [1.10, -0.02], [1.135, 0.004], [1.135, 0.022], [1.118, 0.030], [1.085, 0.028], [1.066, 0.012], [1.05, -0.06]].map(([x, y]) => new THREE.Vector2(x, y));
    const bowl = new THREE.Mesh(new THREE.LatheGeometry(new THREE.SplineCurve(pts).getPoints(60), small ? 72 : 128), matter({ color: 0xffffff, side: THREE.DoubleSide }, "clay")); bowl.scale.set(1.0, 1, 0.74); bowl.castShadow = bowl.receiveShadow = true; rig.add(bowl);
    for (const [x, z] of [[-0.58, 0.38], [0.58, 0.38], [-0.58, -0.38], [0.58, -0.38]]) { const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.11, 0.06, 28), bowl.material); foot.position.set(x, -0.272, z); foot.castShadow = foot.receiveShadow = true; rig.add(foot); }
    const g = new THREE.CircleGeometry(1.06, 96, 0, 6.28319), r = new THREE.RingGeometry(0.001, 1.062, small ? 72 : 120, small ? 16 : 30).rotateX(-Math.PI / 2), p = r.attributes.position; g.dispose();
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), d = Math.hypot(x, z) / 1.062; p.setY(i, -0.035 + 0.085 * (1 - d * d) + 0.045 * noise3(x * 3.2, 4, z * 3.2) * (1 - d) + 0.016 * noise3(x * 9, 1, z * 9)); }
    r.computeVertexNormals(); const moss = new THREE.Mesh(r, matter({ color: 0xffffff }, "moss")); moss.scale.set(1.0, 1, 0.74); moss.castShadow = false; moss.receiveShadow = true; rig.add(moss); }

  /* ---- the wall and the ledge. Nothing is drawn of them but light and shade ---- */
  const plain = (floor) => { const m = new THREE.ShadowMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation }); m.customProgramCacheKey = () => "bonsai-wall" + floor;
    m.onBeforeCompile = (s) => { Object.assign(s.uniforms, { uNight: U_.uNight, uInv: U_.uInv, uGlow: U_.uGlow });
      s.vertexShader = s.vertexShader.replace("void main() {", "varying vec3 vP; uniform mat4 uInv; void main() { vP = (uInv*modelMatrix*vec4(position, 1.)).xyz;");
      s.fragmentShader = s.fragmentShader.replace("void main() {", "varying vec3 vP; uniform float uNight, uGlow; float pane(vec2 p, vec2 h, float s){ vec2 q = abs(p) - h; return smoothstep(s, -s, q.x)*smoothstep(s, -s, q.y); }\nvoid main() {")
        .replace("#include <colorspace_fragment>", "").replace(/gl_FragColor = vec4\([^;]*;/, `float lit = getShadowMask(); vec2 p = vP.xy + vec2(${floor ? "vP.z*-.87, vP.z*.58" : "0."}); p.x += (p.y - 1.)*.16; p -= vec2(.95, .92); // the window, as it falls on the wall
          float win = pane(p, vec2(1.72, 1.40), .10)*(1. - .88*pane(p, vec2(.045, 2.), .035))*(1. - .88*pane(p - vec2(0., .32), vec2(3., .040), .035));
          float near = ${floor ? `exp(-dot(vP.xz*vec2(.62, .95), vP.xz*vec2(.62, .95))*1.1)` : `exp(-dot((vP.xy - vec2(.1, ${BASE}))*vec2(.55, 1.5), (vP.xy - vec2(.1, ${BASE}))*vec2(.55, 1.5)))`}; // the light the thing itself keeps from getting there
          float open = ${floor ? `smoothstep(${(2.3 - FAR).toFixed(2)}, ${(1.2 - FAR).toFixed(2)}, vP.z)` : "1."};
          float far = exp(-dot((vP.xy - vec2(.6, .9))*vec2(.30, .42), (vP.xy - vec2(.6, .9))*vec2(.30, .42))); far = smoothstep(.10, .70, far); // the shade round the window's light fades into the bare page
          float add = mix(.16, .085, uNight)*win*lit*open, dark = (1. - lit)*mix(.20, .46, uNight)*mix(.35, 1., win)*open + near*mix(${floor ? ".34, .62" : ".05, .18"}, uNight)*open + mix(.055, 0., uNight)*(1. - win)*far*open;
          add *= uGlow; dark *= uGlow; gl_FragColor = vec4(vec3(add*mix(1., .92, uNight), add*mix(.99, .96, uNight), add*mix(.95, 1., uNight)), clamp(add + dark*(1. - add), 0., 1.));`); };
    return m; };
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(9, 5.6).translate(0, BASE + 2.8, -FAR), plain(false)), ledge = new THREE.Mesh(new THREE.PlaneGeometry(9, 2.5).rotateX(-Math.PI / 2).translate(0, BASE, 1.25 - FAR), plain(true));
  for (const m of [wall, ledge]) { m.receiveShadow = true; m.renderOrder = -1; rig.add(m); }

  /* ---- the petals that let go. They belong to the page, not to the tree ---- */
  const MANY = small ? 46 : 84, rnd = Math.random, loose = new THREE.InstancedMesh(tree.petals(1, 0.7), matter({ color: 0xffffff, side: THREE.DoubleSide }, "petal", { uKey: U_.uKey, uKeyC: U_.uKeyC }), MANY), air = Array.from({ length: MANY }, () => ({ mode: "" }));
  loose.frustumCulled = false; loose.castShadow = true; scene.add(loose); const d = new THREE.Object3D(), tint = new THREE.Color(), at = V(0, 0, 0); for (let i = 0; i < MANY; i++) loose.setColorAt(i, tint.setRGB(...PALE));
  let W = 0, H = 0, U = 1, D = 9, L = null, scroll = 0, t = 0, wait = 1, gust = 0, dirty = true, odd = 0, frames = 0, ready = false;
  const EYE = 0.85; // you look down on it a little

  function put(p, more) { Object.assign(p, { vx: 0, vy: 0, vz: 0, a: rnd() * 6.28, b: rnd() * 6.28, spin: 1.4 + rnd() * 2.2, sway: rnd() * 6.28, red: 0, age: 0, life: 8 + rnd() * 8, fade: 1, size: 0.052 + rnd() * 0.020 }, more); }
  function letGo(low) { // from a blossom; or, further down the page, from the tree you have left above you
    const p = air.find((a) => !a.mode); if (!p) return;
    if (low) return put(p, { mode: "fall", red: 1, x: (rnd() * 1.1 - 0.05) * W / U, y: -(scroll / U) + 0.3, z: 0.25 + rnd() * 1.3, vy: -0.5 });
    const f = tree.flowers[Math.floor(rnd() * tree.flowers.length)]; at.copy(f).applyMatrix4(rig.matrixWorld); put(p, { mode: "fall", x: at.x, y: at.y, z: at.z, on: rnd() < 0.62 });
  }
  function petals(dt) {
    const breeze = 0.10 * Math.sin(t * 0.37) + 0.07 * Math.sin(t * 0.91 + 2) + gust, base = rig.position.y + BASE, away = scroll > H * 0.9; let live = false;
    if (!reduced && (wait -= dt * (1 + Math.abs(gust) * 12)) < 0) { wait = away ? 0.9 + rnd() * 1.1 : 0.55 + rnd() * 0.9; letGo(away); }
    air.forEach((p, i) => {
      if (p.mode && !reduced) {
        p.age += dt; const was = p.y;
        if (p.mode === "fall") {
          p.red = Math.min(1, p.red + dt * 3); p.sway += dt * p.spin; p.a += dt * p.spin * 0.9; p.b += dt * p.spin * 0.6;
          p.vx += (breeze * 1.5 + Math.sin(p.sway) * 0.42 - p.vx) * Math.min(1, dt * 2.2); p.vz += ((p.on ? 0 : 0.42 * (p.z < 2.2)) + Math.cos(p.sway * 0.8) * 0.22 - p.vz) * Math.min(1, dt * 2.2);
          p.x += p.vx * dt; p.z = clamp(0.08, 2.6, p.z + p.vz * dt); p.y -= (0.50 + 0.22 * Math.sin(p.sway * 1.7)) * dt;
          if (was > base && p.y <= base && p.z < 2.0 && Math.abs(p.x - rig.position.x) < 3.4) Object.assign(p, { mode: "rest", y: base + 0.012, b: 0.05, age: 0, life: 7 + rnd() * 9 }); // on the ledge
          else if (p.y < base) for (const r of L.edges) if (was >= -r.y / U && p.y < -r.y / U && p.x * U > r.x + 4 && p.x * U < r.x + r.w - 4 && !r.seen?.has(p) && rnd() < 0.4) { Object.assign(p, { mode: "rest", y: -r.y / U + 0.012, z: 0.05, b: 0.25, age: 0, life: 6 + rnd() * 8 }); break; } // on a photograph
          if (-p.y * U > scroll + H * 1.25 || -p.y * U < scroll - H * 1.2) p.mode = "";
        } else { p.red = Math.max(0, p.red - dt * 0.7); p.fade = clamp(0, 1, (p.life - p.age) / 1.5); if (p.age > p.life) p.mode = ""; }
      }
      const s = p.mode ? p.size * p.fade * L.k : 0; if (s) live = true; d.position.set(p.x || 0, p.y || 0, p.z || 0); d.rotation.set(p.b || 0, p.a || 0, (p.b || 0) * 0.7); d.scale.setScalar(s * (p.mode === "fall" ? 1.15 : 1.05)); d.updateMatrix(); loose.setMatrixAt(i, d.matrix);
      loose.setColorAt(i, tint.setRGB(mix(PALE[0], RED[0], p.red || 0), mix(PALE[1], RED[1], p.red || 0), mix(PALE[2], RED[2], p.red || 0)));
    });
    loose.instanceMatrix.needsUpdate = true; loose.instanceColor.needsUpdate = true; return live;
  }

  function resize() {
    W = canvas.clientWidth; H = canvas.clientHeight; let dpr = Math.min(window.devicePixelRatio || 1, 2); if (W * H * dpr * dpr > 5.2e6) dpr = Math.sqrt(5.2e6 / (W * H));
    renderer.setPixelRatio(dpr); renderer.setSize(W, H, false); L = layout(W, window.innerHeight); U = L.unit; L.k = L.petal || 1; D = (2.7 * H) / U;
    rig.position.set(L.x / U, -L.base / U - BASE, FAR); rig.updateMatrixWorld(true); U_.uInv.value.copy(rig.matrixWorld).invert(); sun.target.position.copy(rig.position).add(V(0.35, 0.8, -0.4)); sun.position.copy(sun.target.position).addScaledVector(SUN, 8);
    if (!ready) { ready = true; const n = reduced ? 16 : 12; for (let i = 0; i < n; i++) put(air[i], { mode: "rest", x: rig.position.x + (rnd() * 2 - 1) * 1.7, y: rig.position.y + BASE + 0.012, z: 0.2 + rnd() * 1.7, b: 0.05, life: reduced ? 1e9 : 4 + rnd() * 14 }); }
    dirty = true;
  }
  function recolor() {
    const n = night() ? 1 : 0; U_.uNight.value = n; sun.color.set(n ? "#e2e6f2" : "#fff0d8"); sun.intensity = n ? 1.75 : 3.0; sun.shadow.intensity = n ? 0.85 : 0.7; U_.uKeyC.value.set(n ? "#f1ebea" : "#fff1dc").multiplyScalar(n ? 2.6 : 2.2);
    scene.environment = room(n); scene.environmentIntensity = n ? 1.0 : 0.62; dirty = true;
  }
  function draw() {
    const cx = W / 2 / U, cy = -(scroll + H / 2) / U, near = 0.5, k = near / D, w = W / 2 / U, h = H / 2 / U; // the plane of the page always lands exactly on the page
    camera.position.set(cx, cy + EYE, D); camera.near = near; camera.far = D + 4; camera.projectionMatrix.makePerspective(-w * k, w * k, (h - EYE) * k, (-h - EYE) * k, near, camera.far, camera.coordinateSystem); camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    renderer.render(scene, camera); frames++;
  }
  function step(dt) {
    scroll = window.scrollY; const h = Math.min(dt, 0.034), seen = L.base + 0.4 * U > scroll; t += h; gust *= Math.exp(-h * 0.9); rig.visible = seen; { const g = clamp(0, 1, 1 - (scroll / H - 0.22) / 0.42); U_.uGlow.value = g * g * (3 - 2 * g); } // the light stays with the tree: it has gone before you are under the ledge
    if (!reduced && seen) { tree.step(h, { still: false }); if (odd++ % 2 === 0) renderer.shadowMap.needsUpdate = true; }
    const live = petals(h); if (reduced && !dirty && draw.at === scroll) return; if (!live && !seen && draw.at === scroll && !dirty && draw.live === live) return;
    if (dirty) { dirty = false; renderer.shadowMap.needsUpdate = true; } draw.at = scroll; draw.live = live; draw();
  }

  room(0); await breath(); room(1); recolor(); resize(); onProgress(0.8); await renderer.compileAsync(scene, camera); step(0.016); renderer.getContext().finish(); onProgress(1);
  ticker.add((time, ms) => step(ms / 1000)); window.addEventListener("resize", resize);
  return { S: { veil: 0 }, recolor, resize, shake: (k) => tree.shake(k), blow: (way) => { tree.blow(way); gust = way * 0.9; }, rig, tree, air, stats: () => ({ frames, U, calls: renderer.info.render.calls }), get unit() { return U; } };
}
