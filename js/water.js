/* ==========================================================================
   The water — 水, one self-contained block of it, and what it spills (three.js)

   A glass tank of clear water stands on the bare page: three stones with the
   projects' names cut into them, and a few koi. Drag to look round it. As you
   scroll its front wall cracks and gives way, the water pours out over the
   page, and the view tips until you look straight down. A ribbon of water runs
   on, opens into a pool wherever a project is waiting, and the koi go with it.

   All of the water is one shape, region(): the block, the pools and the ribbon
   between them. Outside that shape there is nothing but the page.

   Looking straight down, the water's surface and the page are the same plane:
   one page pixel is always 1/K of a metre of water, so anything in the page
   can be given a body in the water simply by measuring where it is.

   The three stones are made in stones.js, the koi in koi.js, the glass in glass.js.

   A frame:  ripples → caustics (light bent by the real surface) → pebbles,
   stones, koi and screens → the mirror image of what stands out of the water →
   the water over it all → glass and spray.
   ========================================================================== */
import * as THREE from "../assets/vendor/three.module.min.js";
import { PILE, RELIEF, COPY, BED_PARS, BED_VERTEX, BED_KIND, BED_LIGHT, makeBed } from "./bed.js?v=8";
import { koiBody, koiFins, SWIM, SKIN_PARS, SKIN, KINDS } from "./koi.js?v=11";
import { quarry, tools, ROCK, ROCK_PARS, ROCK_LIGHT } from "./stones.js?v=5";
import { DECK_PARS, DECK_VERTEX, DECK_KIND, DECK_METAL, DECK_LIGHT, DECK_SHINE, makePlayer } from "./player.js?v=5";
import { PANE, TANK, THROUGH, glazier } from "./glass.js?v=2";

const { Vector2: V2, Vector3: V3, Vector4: V4, Matrix4: M4 } = THREE;
const VIEW = 10;                    // the window is always ten metres of water tall
const FOV = 30, DIST = VIEW / 2 / Math.tan((FOV * Math.PI) / 360);
const BED = -0.95, FLOOR = -1.2;    // the ground's usual level, and the page the block stands on
const POOLS = Math.max(4, 1 + document.querySelectorAll("[data-pool]").length); // the block, and a pool for each project (or whatever a page marks data-pool)
const RIM = 0.13;                   // how far the glass stands above the water (how thick it is, and how it is seen through: glass.js)
const clamp = (a, b, v) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp(0, 1, (v - a) / (b - a)); return t * t * (3 - 2 * t); };
const seeded = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/* ---- noise, for shaping stones ---- */
const hash3 = (x, y, z) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177); h = Math.imul(h ^ (h >>> 13), 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function noise3(x, y, z) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), s = (t) => t * t * t * (t * (t * 6 - 15) + 10), u = s(x - X), v = s(y - Y), w = s(z - Z);
  const c = (i, j, k) => hash3(X + i, Y + j, Z + k);
  return mix(mix(mix(c(0, 0, 0), c(1, 0, 0), u), mix(c(0, 1, 0), c(1, 1, 0), u), v), mix(mix(c(0, 0, 1), c(1, 0, 1), u), mix(c(0, 1, 1), c(1, 1, 1), u), v), w) * 2 - 1;
}

// three.js gives each triangle its own three corners; share the ones that coincide (a sixth of the work, the same shape)
function welded(raw) {
  const p = raw.attributes.position, at = new Map(), pos = [], index = new Array(p.count), q = (v) => Math.round(v * 1e5);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = q(x) + "," + q(y) + "," + q(z);
    let j = at.get(k); if (j === undefined) { at.set(k, (j = pos.length / 3)); pos.push(x, y, z); }
    index[i] = j;
  }
  raw.dispose();
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(new Float32Array(pos.length), 3)); g.setIndex(index);
  return g;
}

/* A river stone: a rough block with its corners worn round by the water. The block is a
   handful of planes; the wear is how softly they meet. */
function stoneGeometry(seed, detail, { planes = 11, wear = 7, flat = 0.72, long = 1.15, rough = 0.05 } = {}) {
  const rnd = seeded(seed), faces = [];
  for (let i = 0; i < planes; i++) {
    const u = 1 - (2 * (i + 0.5)) / planes, a = i * 2.39996 + rnd() * 0.9, r = Math.sqrt(1 - u * u);
    faces.push([Math.cos(a) * r, u, Math.sin(a) * r, 0.84 + rnd() * 0.26]);
  }
  const off = rnd() * 50, dims = [long, flat, 1];
  const rad = (d) => {
    let s = 0;
    for (const [x, y, z, h] of faces) { const k = (d[0] * x + d[1] * y + d[2] * z) / h; if (k > 0) s += Math.pow(k, wear); }
    let r = Math.pow(s, -1 / wear);
    r *= 1 + rough * (noise3(d[0] * 1.7 + off, d[1] * 1.7, d[2] * 1.7) + 0.45 * noise3(d[0] * 4.1, d[1] * 4.1 + off, d[2] * 4.1) + 0.2 * noise3(d[0] * 9, d[1] * 9, d[2] * 9 + off));
    return r;
  };
  const at = (d) => { const r = rad(d); return [d[0] * r * dims[0], d[1] * r * dims[1], d[2] * r * dims[2]]; };
  const g = welded(new THREE.IcosahedronGeometry(1, detail)), p = g.attributes.position, n = g.attributes.normal, e = 0.012;
  const unit = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  for (let i = 0; i < p.count; i++) {
    const d = unit([p.getX(i), p.getY(i), p.getZ(i)]), t = unit(cross(d, Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), b = cross(d, t);
    const o = at(d), q = at(unit(d.map((x, k) => x + t[k] * e))), w = at(unit(d.map((x, k) => x + b[k] * e)));
    const m = unit(cross(q.map((x, k) => x - o[k]), w.map((x, k) => x - o[k])));
    p.setXYZ(i, ...o); n.setXYZ(i, ...m);
  }
  g.userData.inside = (x, y, z) => { const q = [x / dims[0], y / dims[1], z / dims[2]], l = Math.hypot(...q) || 1e-6; return l < rad(q.map((v) => v / l)); };
  return g;
}

/* ------------------------------------------------------------------------
   Shader parts shared between passes
   ------------------------------------------------------------------------ */
const SKY = /* glsl */ `
  uniform float uNight; uniform sampler2D uGrain; uniform vec3 uSun;
  // what the water reflects. By day a bright mist with trees fading into it; by night a dark wood and the moon.
  vec3 sky(vec3 d){
    float az = atan(d.x, -d.z), el = d.y;
    float leaf = texture2D(uGrain, vec2(az*.35, .13)).r*.55 + texture2D(uGrain, vec2(az*1.3, el*1.1 + .4)).g*.45;
    float far  = smoothstep(.05, -.05, el - (.10 + .34*leaf));
    float near = smoothstep(.045, -.045, el - (.02 + .40*texture2D(uGrain, vec2(az*.52 + .37, .71)).r*.8 + .10*texture2D(uGrain, vec2(az*2.3, el*2.1)).g));
    float cloud = texture2D(uGrain, d.xz/(abs(el) + .55)*.16 + .2).r;
    vec3 day = mix(vec3(.93,.93,.90), vec3(.70,.78,.86), smoothstep(.05,.95,el)) * (.92 + .26*cloud);
    day = mix(day, vec3(.66,.69,.67), far*.75); day = mix(day, vec3(.36,.40,.37), near*.75);
    day += vec3(1.,.95,.85)*pow(max(dot(d, uSun), 0.), 22.)*1.3;
    vec3 night = mix(vec3(.060,.066,.078), vec3(.018,.022,.030), smoothstep(.0,.8,el)) * (.75 + .6*cloud);
    float m = max(dot(d, normalize(vec3(-.16,.40,-.90))), 0.);
    night += vec3(.86,.92,1.)*(pow(m, 14.)*.12 + pow(m, 120.)*.38 + pow(m, 700.)*3.2);
    night = mix(night, vec3(.012,.014,.016), max(far*.7, near*.95)*(1. - smoothstep(.9,1.,m)*.6));
    return mix(day, night, uNight);
  }`;

// the shape of the water, from above. x: how far outside it a point is; y: how deep it is there
const REGION = /* glsl */ `
  uniform vec4 uPool[${POOLS}], uRib[${POOLS - 1}]; uniform float uFill[${POOLS}], uFront, uDrift; uniform vec4 uGap; uniform float uLow, uSettle;
  float smin(float a, float b, float k){ float h = max(k - abs(a - b), 0.)/k; return min(a, b) - h*h*k*.25; }
  float slab(vec2 p, vec4 b, float r){ vec2 q = abs(p - b.xy) - b.zw + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
  float course(vec4 r, float z){ float t = clamp((z - r.x)/(r.y - r.x), 0., 1.); return mix(r.z, r.w, t*t*(3. - 2.*t)) + .5*sin(t*6.2832)*(1. - .4*t); }
  // where the wall has gone (uGap: x, half its width, z, how open) the water falls from its own level to the page
  float topAt(vec2 p){ if (uGap.w*uLow <= 0.) return 0.; float dz = p.y - uGap.z;
    return -1.02*uLow*uGap.w*smoothstep(-.9, 1.3, dz)*mix(smoothstep(uGap.y + .3, uGap.y - .5, abs(p.x - uGap.x)), 1., smoothstep(-.02, .1, dz)); }
  vec2 region(vec2 p){
    float d = slab(p, uPool[0], .5); bool far = false; // far: something was left out, so all we know is that it is more than 2 away
    for (int i = 1; i < ${POOLS}; i++) { if (uFill[i] <= 0.) continue; if (abs(p.y - uPool[i].y) > uPool[i].w + 2.5) { far = true; continue; }
      vec2 e = p - vec2(uRib[i-1].w, uRib[i-1].y); float a = atan(e.x, e.y);
      float spread = length(e*vec2(1., 1.5)) - uFill[i]*(1. + .10*sin(a*5. + float(i)*2.) + .06*sin(a*11. + uDrift));
      d = min(d, -smin(-slab(p, uPool[i], .5), -spread, .3)); }
    float open_ = d;
    for (int i = 0; i < ${POOLS - 1}; i++) { vec4 r = uRib[i]; float fr = uFront; if (i == 0) fr += uGap.w*(1. - uSettle)*(.30*sin(p.x*2.3 + 1.) + .17*sin(p.x*5.9)); if (uFront <= r.x || r.y <= r.x) continue; if (p.y > r.y + 3.5 || p.y < r.x - (i == 0 ? uGap.y + 2.9 : 3.5)) { far = true; continue; }
      float z = clamp(p.y, r.x - .3, max(r.x - .3, min(r.y + .3, fr))), w = .30 + .07*sin(z*2.1 + float(i)*2. - uDrift*.6) + .05*sin(z*4.7 + uDrift);
      w += i == 0 ? uGap.y*uGap.w*exp(-pow(max(z - r.x, 0.)/mix(2.7, 1.25, uSettle), 1.5)) : .6*exp(-pow(max(z - r.x, 0.)/.7, 1.5)); // it leaves wide, and gathers
      float q = length(vec2(p.x - course(r, z), p.y - z)) - w*smoothstep(-.1, .8, fr - r.x + .2);
      if (uFront < r.y) q = smin(q, length((p - vec2(course(r, uFront), uFront - .1))*vec2(1., .85)) - .40*smoothstep(0., .8, uFront - r.x), .35);
      d = smin(d, q, .6); }
    return vec2(far ? min(d, 2.) : d, max(${FLOOR.toFixed(2)}, min(mix(-.20, ${FLOOR.toFixed(2)}, smoothstep(.10, -.30, open_)), topAt(p) - .18)));
  }`;

// the water's surface. uFlowMap: which way it runs (rg), how fast (b), how broken (a)
const SURFACE = /* glsl */ `
  uniform sampler2D uWaves, uFlowMap, uRipple; uniform vec4 uRiver, uField; uniform float uTime, uRun, uPour;
  vec4 flowAt(vec2 p){ return texture2D(uFlowMap, (p - uRiver.xy)/uRiver.zw); }
  // slope of the surface (xy), and how much it is broken white (z)
  vec3 surface(vec2 p, float soft){
    vec4 f = flowAt(p); vec2 v = f.rg; float sp = f.b*uPour;
    vec2 g = (texture2D(uWaves, p*.085 + uTime*vec2(.0105,.0065)).xy + texture2D(uWaves, p.yx*.13 - uTime*vec2(.009,.012)).yx*.8) * mix(.036, .038, uPour);
    // running water: the same waves carried along, in two takes that hide each other's restart
    float a = fract(uRun), b = fract(uRun + .5), w = abs(a*2. - 1.);
    vec2 fd = v*.30/(1. + length(v)*.45), q = p*vec2(.21,.135), dv = v*vec2(.21,.135)*2.4;
    vec4 s = mix(texture2D(uWaves, q - dv*(a-.5)), texture2D(uWaves, q - dv*(b-.5) + .37), w);
    vec4 s2 = mix(texture2D(uWaves, q*2.7 - dv*2.7*(a-.5) + .11), texture2D(uWaves, q*2.7 - dv*2.7*(b-.5) + .73), w);
    float run = sp*.055 + f.a*uPour*.15;
    g += (s.xy*vec2(1.2,.8) + s2.xy*.7*vec2(1.2,.7)) * run;
    vec2 u = (p - uField.xy)/uField.zw + .5;
    if (all(greaterThan(u, vec2(.004))) && all(lessThan(u, vec2(.996)))) {
      vec2 t = 1./vec2(textureSize(uRipple, 0)), k = .5/(t*uField.zw);
      g += vec2(texture2D(uRipple, u + vec2(t.x,0.)).r - texture2D(uRipple, u - vec2(t.x,0.)).r, texture2D(uRipple, u + vec2(0.,t.y)).r - texture2D(uRipple, u - vec2(0.,t.y)).r) * k;
    }
    vec2 k = p*vec2(.30,.24) + g*.35;
    float lace = mix(texture2D(uWaves, k - fd*(a-.5)).a, texture2D(uWaves, k - fd*(b-.5) + .29).a, w);
    float fine = mix(texture2D(uWaves, k*3.7 - fd*3.7*(a-.5)).a, texture2D(uWaves, k*3.7 - fd*3.7*(b-.5) + .61).a, w);
    float brk = clamp(f.a*min(uPour, 1.15), 0., 1.);
    float foam = smoothstep(1. - brk*.70, 1.46 - brk*.58, lace*.85 + fine*.62) * smoothstep(.06, .3, brk);
    return vec3(g*soft, foam);
  }`;

/* ---- light, taken apart. What never moves is drawn once as two pictures: its steady light, and what the sun adds, with
   the shadow of other still things kept in alpha. The net of light and the shadows of whatever does move go on afresh ---- */
const PCF = (() => { const c = THREE.ShaderChunk.shadowmap_pars_fragment, i = c.indexOf("float texture2DCompare"), end = "return mix( 1.0, shadow, shadowIntensity );"; return c.slice(i, c.indexOf("}", c.indexOf(end)) + 1); })();
const AGAIN = /* glsl */ `
  #include <packing>
  #ifndef SHADOWMAP_TYPE_PCF_SOFT
  #define SHADOWMAP_TYPE_PCF_SOFT
  #endif
  uniform sampler2D uMoving; uniform mat4 uShadowM; uniform float uShadeK, uMapSize;
  ${PCF}
  vec3 again(vec3 a, vec4 b, vec3 w){
    vec2 u = (w.xz - uField.xy)/uField.zw + .5, e = min(u, 1. - u); float in_ = smoothstep(0., .04, min(e.x, e.y)), c = mix(1., .80*texture2D(uCaustic, u).r + .10, in_*smoothstep(.0, .55, -w.y));
    float s = getShadow(uMoving, vec2(uMapSize), 1., -.0006, 3., uShadowM*vec4(w + vec3(0.,.05,0.), 1.));
    return a + b.rgb*c*mix(1., min(b.a, s), uShadeK); }`;

const QUAD_VS = `varying vec2 vU; void main(){ vU = uv; gl_Position = vec4(position.xy, 0., 1.); }`;

/* ========================================================================== */
export function createStream(env) {
  const { canvas, reduced } = env;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: "high-performance", stencil: false, depth: false });
  const gl = renderer.getContext();
  if (!gl.getExtension("EXT_color_buffer_float") && !gl.getExtension("EXT_color_buffer_half_float")) { renderer.dispose(); return null; }
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.autoClear = false;
  renderer.debug.onShaderError = (g, p, vs, fs) => { console.error("stream shader:", g.getProgramInfoLog(p), g.getShaderInfoLog(vs), g.getShaderInfoLog(fs)); };
  const small = env.small, HF = THREE.HalfFloatType;

  /* ---- full-screen passes ---- */
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), stage2 = new THREE.Scene();
  quad.frustumCulled = false; stage2.add(quad);
  const pass = (m, target) => { quad.material = m; renderer.setRenderTarget(target); renderer.render(stage2, flat); };
  const shader = (fragmentShader, uniforms, extra = {}) => new THREE.ShaderMaterial({ vertexShader: QUAD_VS, fragmentShader, uniforms, depthTest: false, depthWrite: false, ...extra });

  /* ---- two pictures made once: the shapes of waves, and a grain for everything rough ---- */
  const baked = (size, frag, type, uniforms = {}) => {
    const t = new THREE.WebGLRenderTarget(size, size, { type, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, depthBuffer: false });
    t.texture.anisotropy = 4;
    const m = shader(frag, uniforms);
    pass(m, t); m.dispose();
    t.texture.userData.target = t;
    return t.texture;
  };
  const TILE = /* glsl */ `varying vec2 vU;
    float h1(vec2 p){ p = fract(p*vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x*p.y); }
    vec2 h2(vec2 p){ return vec2(h1(p), h1(p + 17.17)); }
    float vn(vec2 p, float per){ vec2 i = floor(p), f = fract(p); f = f*f*f*(f*(f*6.-15.)+10.);
      return mix(mix(h1(mod(i,per)), h1(mod(i+vec2(1,0),per)), f.x), mix(h1(mod(i+vec2(0,1),per)), h1(mod(i+vec2(1,1),per)), f.x), f.y); }
    float fbm(vec2 p, float per){ float s = 0., a = .5; for (int i = 0; i < 6; i++) { s += a*vn(p, per); p = p*2. + per; per *= 2.; a *= .5; } return s/.984; }
    float cell(vec2 p, float per){ vec2 i = floor(p), f = fract(p); float a = 9., b = 9.;
      for (int y=-1;y<=1;y++) for (int x=-1;x<=1;x++) { vec2 o = vec2(x,y), q = o + h2(mod(i+o,per)) - f; float d = dot(q,q); if (d < a) { b = a; a = d; } else if (d < b) b = d; }
      return sqrt(b) - sqrt(a); }`;
  const uWaves = baked(512, TILE + /* glsl */ `
    void main(){ vec2 g = vec2(0.); float h = 0.;
      for (int i = 0; i < 34; i++) { float fi = float(i), a = h1(vec2(fi, 3.))*6.2832, r = 1.5 + 9.*pow(h1(vec2(fi, 9.)), 1.3);
        vec2 k = floor(vec2(cos(a), sin(a))*r + .5); float l = length(k); if (l < .5) continue;
        vec2 bend = .012*vec2(sin(6.2832*(vU.y*2. + .3)), sin(6.2832*(vU.x*2. + .7)));
        float ph = 6.2832*(dot(k, vU + bend) + h1(vec2(fi, 21.))), am = 1./pow(l, 1.15);
        float c = exp(sin(ph) - 1.); h += c*am; g += cos(ph)*c*am*k; }
      vec2 w = vU + .02*vec2(vn(vU*9., 9.), vn(vU*9. + 4., 9.));
      float lace = max(1. - cell(w*7., 7.)*3., 0.)*.6 + max(1. - cell(w*17., 17.)*3., 0.)*.4;
      gl_FragColor = vec4(g*.62, h, lace*.55 + fbm(vU*6., 6.)*.55); }`, HF);
  const uGrain = baked(small ? 512 : 1024, TILE + `void main(){ gl_FragColor = vec4(fbm(vU*4., 4.), fbm(vU*24. + 3., 24.), fbm(vU*9. + 7., 9.), h1(floor(vU*1024.))); }`, THREE.UnsignedByteType);

  // the gravel: drawn finely once, then kept as a plain picture with its slopes beside it (see bed.js)
  const pileSize = small ? 1024 : 2048, rawPile = { uPile: { value: baked(pileSize, TILE + PILE, HF) } };
  const uBedRelief = baked(pileSize, "varying vec2 vU;" + RELIEF, THREE.UnsignedByteType, rawPile), uPile = baked(pileSize, "varying vec2 vU;" + COPY, THREE.UnsignedByteType, rawPile);
  rawPile.uPile.value.userData.target.dispose(); uBedRelief.anisotropy = uPile.anisotropy = 8;

  /* ---- uniforms every pass shares ---- */
  const U = {
    uNight: { value: 1 }, uGrain: { value: uGrain }, uSun: { value: new V3(-0.52, 0.8, -0.42).normalize() }, uWaves: { value: uWaves },
    uFlowMap: { value: null }, uRipple: { value: null }, uCaustic: { value: null },
    uRiver: { value: new V4(0, 0, 1, 1) }, uField: { value: new V4(0, 0, 1, 1) },
    uTime: { value: 0 }, uRun: { value: 0 }, uPour: { value: 0 }, uClip: { value: 0 },
    uPool: { value: Array.from({ length: POOLS }, () => new V4(0, 0, -1, -1)) }, uRib: { value: Array.from({ length: POOLS - 1 }, () => new V4()) },
    uFill: { value: Array(POOLS).fill(0) }, uFront: { value: -99 }, uDrift: { value: 0 },
    uGap: { value: new V4(0, 1, 0, 0) }, uLow: { value: 1 }, uSettle: { value: 0 },
    uBake: { value: 0 }, uPaint: { value: 0 }, uStill: { value: null }, // see AGAIN
  };

  /* ---- the light: one sun (or moon), and the sky all around ---- */
  const scene = new THREE.Scene();
  const sun = new THREE.DirectionalLight(0xffffff, 3);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(small ? 1024 : 2048);
  sun.shadow.radius = 3; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.05;
  sun.layers.enableAll();
  scene.add(sun, sun.target);
  const pm = new THREE.PMREMGenerator(renderer), skies = {};
  function environment(night) {
    if (skies[night]) return skies[night];
    const s = new THREE.Scene(), was = U.uNight.value;
    const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: U, vertexShader: "varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }", fragmentShader: "varying vec3 vD;" + SKY + "void main(){ gl_FragColor = vec4(sky(normalize(vD)), 1.); }" });
    s.add(new THREE.Mesh(new THREE.SphereGeometry(10, 48, 32), m));
    U.uNight.value = night;
    skies[night] = pm.fromScene(s, 0.01, 0.1, 100).texture;
    U.uNight.value = was;
    return skies[night];
  }

  /* ------------------------------------------------------------------------
     Matter — everything solid is wet, and below the surface it is lit by
     whatever light the moving water lets through
     ------------------------------------------------------------------------ */
  const LIT = THREE.ShaderChunk.lights_fragment_begin.replace("getDirectionalLightInfo( directionalLight, directLight );", "getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= caustic()*gSun;")
    // still things and moving things each have a shadow map; a point is in shade if either says so
    .replace(/directLight\.color \*= \( directLight\.visible && receiveShadow \) \? getShadow\( directionalShadowMap[^;]*;/, `if (receiveShadow) { vec4 sc_ = vDirectionalShadowCoord[ i ]; vec2 sz_ = directionalLightShadow.shadowMapSize; float bi_ = directionalLightShadow.shadowBias, ra_ = directionalLightShadow.shadowRadius;
      gShade = getShadow( uStill, sz_, 1., bi_, ra_, sc_ ); if (uBake < .5) directLight.color *= mix(1., min(gShade, getShadow( directionalShadowMap[ i ], sz_, 1., bi_, ra_, sc_ )), directionalLightShadow.shadowIntensity); else directLight.color *= gFold > .5 ? mix(1., gShade, directionalLightShadow.shadowIntensity) : 1.; }`);
  if (!LIT.includes("uStill")) throw new Error("three.js changed how it writes shadows");
  const split = (light) => light.replace("mix(caustic(), 1.,", "mix(caustic(), uBake > 1.5 ? 0. : 1.,").replace("*gPress*gOcc;", "*gPress*gOcc*(uBake > 1.5 ? 0. : 1.);");
  const PARS = { ...BED_PARS, ...DECK_PARS, rock: ROCK_PARS, koi: SKIN_PARS, fin: SKIN_PARS, screen: "uniform float uFilm;", ...(env.tree ? env.tree.PARS : {}) }; // tree: what sakura.js brings (About)
  // three.js r169 leaves a video in screen colours when it lights a surface, which looks washed out; put it right
  const FILM = "{ vec3 e_ = texture2D(emissiveMap, vEmissiveMapUv).rgb; if (uFilm > .5) e_ = mix(e_/12.92, pow((e_ + .055)/1.055, vec3(2.4)), step(.04045, e_)); totalEmissiveRadiance *= e_; }";
  function matter(params, kind, own = {}) {
    const fish = kind === "koi" || kind === "fin";
    const m = new THREE.MeshStandardMaterial(params);
    m.customProgramCacheKey = () => "stream-" + kind;
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uCaustic: U.uCaustic, uField: U.uField, uGrain: U.uGrain, uClip: U.uClip, uNight: U.uNight, uPool: U.uPool, uRib: U.uRib, uFill: U.uFill, uFront: U.uFront, uDrift: U.uDrift, uGap: U.uGap, uLow: U.uLow, uSettle: U.uSettle, uSun: U.uSun, uBake: U.uBake, uPaint: U.uPaint, uStill: U.uStill, uPile: { value: uPile }, uBedRelief: { value: uBedRelief } }, own);
      const [pars_, set_] = BED_VERTEX[kind] || DECK_VERTEX[kind] || ["", ""];
      if (fish) s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vK; varying vec3 vO; varying float vPart;" + SWIM)
        .replace("#include <beginnormal_vertex>", "#include <beginnormal_vertex>\nvec3 swum_ = position; swim(swum_, objectNormal, uv); vK = uv; vO = position; vPart = aPart;").replace("#include <begin_vertex>", "vec3 transformed = swum_;");
      if (kind === "rock") s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vObj;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvObj = position;");
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vW, vWN; varying float vSeed;" + pars_).replace("#include <project_vertex>", `#include <project_vertex>
        { vec4 w_ = vec4(transformed, 1.); vec3 n_ = objectNormal; vSeed = 0.;
        #ifdef USE_INSTANCING
          w_ = instanceMatrix*w_; n_ = mat3(instanceMatrix)*n_; vSeed = fract(dot(instanceMatrix[3].xyz, vec3(7.13, 3.7, 11.9)));
        #endif
          vW = (modelMatrix*w_).xyz; vWN = mat3(modelMatrix)*n_; ${set_} }`);
      s.fragmentShader = s.fragmentShader.replace("#include <common>", /* glsl */ `#include <common>
        varying vec3 vW, vWN; varying float vSeed;
        uniform sampler2D uCaustic, uGrain; uniform vec4 uField; uniform float uClip, uNight;
        ${REGION}
        uniform float uBake, uPaint; uniform sampler2D uStill; float gShade = 1.; const float gFold = ${kind === "rock" ? "1." : "0."}; // gFold: its shadow is folded into its light
        float caustic(){ if (uBake > .5) return uBake > 1.5 ? 1. : 0.; vec2 u = (vW.xz - uField.xy)/uField.zw + .5; vec2 e = min(u, 1. - u); float in_ = smoothstep(0., .04, min(e.x, e.y));
          float c = texture2D(uCaustic, u).r; return mix(1., .80*c + .10, in_*smoothstep(.0, .55, -vW.y)); }
        vec4 tri(vec3 p, vec3 n){ vec3 b = pow(abs(n), vec3(4.)); b /= b.x + b.y + b.z; return texture2D(uGrain, p.zy)*b.x + texture2D(uGrain, p.xz)*b.y + texture2D(uGrain, p.xy)*b.z; }
        float gRough, gBump, gOcc, gSun; vec3 gSlope;
        ${PARS[kind] || ""}
        vec2 h22(vec2 p){ vec3 q = fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz)*q.zy); }
        `)
        .replace("void main() {", "void main() { if (uClip > .5 && vW.y < -.09 || uClip < -.5 && vW.y > .015) discard; " + (fish || kind === "petal" || kind === "sleeve" || kind === "wax" ? "" : "if (vW.y < .3 && uPaint < .5 && region(vW.xz).x > -.015) discard; ") + "vec3 wn_ = normalize(vWN); gOcc = 1.; gSun = 1.; gSlope = vec3(0.); gBump = 0.; gRough = .5;")
        .replace("#include <color_fragment>", "#include <color_fragment>\n" + KIND[kind])
        .replace("#include <roughnessmap_fragment>", "float roughnessFactor = gRough;")
        .replace("#include <metalnessmap_fragment>", DECK_METAL[kind] || "#include <metalnessmap_fragment>").replace("#include <lights_fragment_maps>", "#include <lights_fragment_maps>\n" + (DECK_SHINE[kind] || ""))
        .replace("#include <normal_fragment_maps>", kind === "screen" || kind === "body" || kind === "bloom" || kind === "petal" ? "" : kind === "rock" ? "normal = normalize((viewMatrix*vec4(gRock, 0.)).xyz);" : /* glsl */ `
          { vec3 dx_ = dFdx(-vViewPosition), dy_ = dFdy(-vViewPosition); vec3 r1 = cross(dy_, normal), r2 = cross(normal, dx_); float det = dot(dx_, r1);
            vec3 gr = sign(det)*(dFdx(gBump)*r1 + dFdy(gBump)*r2); normal = normalize(abs(det)*normal - gr); ${kind === "gravel" ? "normal = normalize(normal + (viewMatrix*vec4(gSlope, 0.)).xyz);" : ""} }`)
        .replace("#include <emissivemap_fragment>", fish ? `totalEmissiveRadiance += diffuseColor.rgb*mix(${kind === "fin" ? ".26, .13" : ".04, .09"}, uNight);` : kind === "screen" ? FILM : "#include <emissivemap_fragment>") // light through skin
        .replace("#include <lights_fragment_begin>", LIT + (kind === "rock" ? split(ROCK_LIGHT) : kind === "gravel" || kind === "pebble" ? split(BED_LIGHT) : DECK_LIGHT[kind] ? DECK_LIGHT[kind] : env.tree && env.tree.PARS[kind] ? env.tree.LIGHT : ""))
        .replace("#include <aomap_fragment>", "reflectedLight.indirectDiffuse *= gOcc; reflectedLight.indirectSpecular *= gOcc*mix(1., .25, smoothstep(.02, -.05, vW.y)); reflectedLight.directDiffuse *= mix(gOcc, 1., .6); if (uBake > 1.5) { reflectedLight.indirectDiffuse = reflectedLight.indirectSpecular = totalEmissiveRadiance = vec3(0.); }")
        .replace("#include <dithering_fragment>", "#include <dithering_fragment>\nif (uBake > 2.5) gl_FragColor = vec4(vW.y, 1., 0., 1.); else if (uBake > 1.5) gl_FragColor.a = gFold > .5 ? 1. : gShade;");
    };
    return m;
  }
  const KIND = {
    ...SKIN, ...BED_KIND, ...DECK_KIND,
    rock: ROCK, // the three stones (see stones.js)
    body: "gRough = .32; ",
    screen: "gRough = .12; ",
    ...(env.tree ? env.tree.MATTER : {}),
  };
  const pebbleM = matter({ color: 0xffffff }, "pebble"), gravelM = matter({ color: 0xffffff }, "gravel"), bodyM = matter({ color: 0x17171a, metalness: 0.4 }, "body"), paperM = matter({ color: 0xd8d5cc }, "body");

  /* ---- the ground, and everything lying on it (see bed.js) ---- */
  const bed = makeBed({ scene, small, seeded, noise3, stoneGeometry, gravelM, pebbleM, BED, FLOOR }), { boulders, groundAt } = bed; let beds = []; // groundAt(pool, x, z): how high the ground is there

  /* ---- stones that stand in the water ---- */
  const KEY = new V3(-0.80, 0.52, 0.30).normalize(), keyC = { value: new THREE.Color() }, LEAN = [0.4, -0.5, 1.1], chisels = tools(); // the low light, and how each stone is turned
  const HEWN = [
    { kind: 0, seed: 104, planes: 12, wear: 30, flat: 0.78, long: 1.24, detail: small ? 40 : 72, size: small ? 384 : 768 },
    { kind: 1, seed: 221, planes: 11, wear: 13, flat: 0.66, long: 1.2, detail: small ? 28 : 50, size: small ? 256 : 512 },
    { kind: 2, seed: 319, planes: 10, wear: 22, flat: 1.02, long: 1.02, detail: small ? 32 : 60, size: small ? 320 : 640 },
  ], cast = env.scene ? env.scene.cast : HEWN.map((_, k) => ({ stone: k })); // which stones this page has: { stone, name, pool, fine }
  const heroes = cast.map((c) => {
    const i = c.stone, spec = { ...HEWN[i], ...(c.fine ? { detail: small ? 44 : 76, size: small ? 448 : 1024 } : {}) }; // fine: one you see very large
    const turn = new M4().makeRotationFromEuler(new THREE.Euler(0.05, LEAN[i], 0.04 * (i - 1))), q = quarry(renderer, chisels, { ...spec, key: KEY.clone().transformDirection(turn.clone().invert()) });
    const own = { uName: { value: null }, uCarve: { value: new M4() }, uCarveN: { value: new V3(0, 0, 1) }, uHot: { value: 0 }, uRelief: { value: q.relief }, uSkin: { value: q.skin }, uDims: { value: q.dims }, uTurn: { value: new THREE.Matrix3().setFromMatrix4(turn) }, uKey: { value: KEY }, uKeyC: keyC };
    const m = new THREE.Mesh(q.geometry, matter({ color: 0xffffff }, "rock", own)); m.userData = { own, hot: 0, aspect: 1, k: i, pool: c.pool || 0 };
    m.castShadow = m.receiveShadow = true; m.layers.enable(1); m.visible = false; scene.add(m); return m;
  });
  chisels.dispose();
  const tree = env.tree ? env.tree.grow({ THREE, scene, matter, stone: heroes[0], turn: new M4().makeRotationFromEuler(new THREE.Euler(0.05, LEAN[heroes[0].userData.k], 0.04 * (heroes[0].userData.k - 1))), small, seeded, noise3, own: { uKey: { value: KEY }, uKeyC: keyC }, key: KEY, FLOOR }) : null;

  const settle = (o) => { if (!o.userData.still) { o.userData.still = true; o.userData.casts = o.castShadow; o.castShadow = false; } }; // it never moves: its shadow goes in the still map
  heroes.forEach(settle);

  /* ---- the names: lettering turned into the depth of a V-shaped cut ---- */
  function depthOf(lines) {
    const px = 190, pad = 34, lead = 1.02, c = document.createElement("canvas"), x = c.getContext("2d", { willReadFrequently: true }), font = `800 ${px}px "Shippori Mincho", "Times New Roman", serif`;
    x.font = font; if ("letterSpacing" in x) x.letterSpacing = "10px";
    const w = Math.ceil(Math.max(...lines.map((l) => x.measureText(l).width))) + pad * 2, h = Math.ceil(px * (0.80 + lead * (lines.length - 1))) + pad * 2;
    c.width = w; c.height = h; x.font = font; if ("letterSpacing" in x) x.letterSpacing = "10px"; x.textAlign = "center"; x.fillStyle = "#fff";
    lines.forEach((l, i) => x.fillText(l, w / 2 + 5, pad + px * (0.76 + i * lead)));
    const a = x.getImageData(0, 0, w, h).data, d = new Float32Array(w * h), far = 1e9;
    for (let i = 0; i < d.length; i++) { const v = a[i * 4 + 3] / 255; d[i] = v > 0.99 ? far : v; }
    const near = (i, j, k) => { if (d[j] + k < d[i]) d[i] = d[j] + k; }, q = Math.SQRT2; // how far each point is from the edge of its letter
    for (let y = 1; y < h - 1; y++) for (let i = y * w + 1; i < y * w + w - 1; i++) if (d[i] > 0) { near(i, i - 1, 1); near(i, i - w, 1); near(i, i - w - 1, q); near(i, i - w + 1, q); }
    for (let y = h - 2; y > 0; y--) for (let i = y * w + w - 2; i > y * w; i--) if (d[i] > 0) { near(i, i + 1, 1); near(i, i + w, 1); near(i, i + w + 1, q); near(i, i + w - 1, q); }
    const out = new Uint16Array(w * h), half = THREE.DataUtils.toHalfFloat, at = (i) => Math.min(1, d[i] / 13);
    for (let y = 1; y < h - 1; y++) for (let i = 1; i < w - 1; i++) { const k = y * w + i; out[(h - 1 - y) * w + i] = half((at(k) * 4 + (at(k - 1) + at(k + 1) + at(k - w) + at(k + w)) * 2 + at(k - w - 1) + at(k - w + 1) + at(k + w - 1) + at(k + w + 1)) / 16); }
    const t = new THREE.DataTexture(out, w, h, THREE.RedFormat, HF);
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.unpackAlignment = 2; t.needsUpdate = true;
    return [t, w / h];
  }
  function letter() {
    (env.names || []).forEach((n, i) => {
      const u = heroes[i].userData, [t, aspect] = depthOf(u.k === 2 ? n.toUpperCase().split(" ") : [n.toUpperCase()]);
      if (u.own.uName.value) u.own.uName.value.dispose();
      u.own.uName.value = t; u.aspect = aspect;
    });
  }
  // lay each name flat against the face of its stone that looks at you
  function carve() {
    heroes.forEach((m) => {
      const i = m.userData.k, down = m.userData.pool > 0, p0 = down ? 1.36 : PITCH(), eye = new V3(0, DIST * Math.sin(p0), DIST * Math.cos(p0) + (down ? m.position.z : 0)); // out in a pool you are looking straight down
      m.updateMatrixWorld();
      const r = m.scale.x, back = m.matrixWorld.clone().invert(), inside = m.geometry.userData.inside, l = new V3(), aim = m.position.clone().add(new V3(0, (down ? 0.5 : [0.36, 0.30, 0.42][i]) * r, 0));
      const view = eye.clone().sub(aim).normalize(), side = new V3(0, 1, 0).cross(view).normalize(), up = view.clone().cross(side);
      const strike = (a, b) => { const o = aim.clone().addScaledVector(side, a * r).addScaledVector(up, b * r); for (let t = 2 * r; t > -r; t -= 0.012 * r) { l.copy(o).addScaledVector(view, t).applyMatrix4(back); if (inside(l.x, l.y, l.z)) return o.addScaledVector(view, t); } return o; };
      const c = strike(0, 0), n = strike(0.42, 0).sub(strike(-0.42, 0)).cross(strike(0, 0.2).sub(strike(0, -0.2))).normalize().lerp(view, down ? 0.8 : 0.35).normalize();
      const X_ = (down ? side.clone().addScaledVector(n, -side.dot(n)) : new V3(0, 1, 0).cross(n)).normalize(), Y_ = n.clone().cross(X_), u = m.userData, w = (down ? [1.45, 1.15, 1.02] : [1.72, 1.28, 1.20])[i] * r, h = w / u.aspect;
      u.own.uCarveN.value.copy(n);
      u.own.uCarve.value.set(X_.x / w, X_.y / w, X_.z / w, 0.5 - c.dot(X_) / w, Y_.x / h, Y_.y / h, Y_.z / h, 0.5 - c.dot(Y_) / h, 0, 0, 0, 0, 0, 0, 0, 1);
    });
  }

  /* ---- screens: a phone's body and its lit glass, floating ---- */
  const phones = [];
  function roundedBox(w, h, d, r, b) {
    const s = new THREE.Shape(), x = w / 2 - b, y = h / 2 - b, q = r - b;
    s.moveTo(-x + q, -y); s.lineTo(x - q, -y); s.absarc(x - q, -y + q, q, -Math.PI / 2, 0); s.lineTo(x, y - q); s.absarc(x - q, y - q, q, 0, Math.PI / 2);
    s.lineTo(-x + q, y); s.absarc(-x + q, y - q, q, Math.PI / 2, Math.PI); s.lineTo(-x, -y + q); s.absarc(-x + q, -y + q, q, Math.PI, Math.PI * 1.5);
    const g = new THREE.ExtrudeGeometry(s, { depth: d - b * 2, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelSegments: 4, curveSegments: 10 });
    g.translate(0, 0, -d + b);
    return g;
  }
  function roundedShape(w, h, r) {
    const s = new THREE.Shape(), x = w / 2, y = h / 2;
    s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.absarc(x - r, -y + r, r, -Math.PI / 2, 0); s.lineTo(x, y - r); s.absarc(x - r, y - r, r, 0, Math.PI / 2);
    s.lineTo(-x + r, y); s.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI); s.lineTo(-x, -y + r); s.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5);
    return s;
  }
  function roundedFace(w, h, r) {
    const s = roundedShape(w, h, r);
    const g = new THREE.ShapeGeometry(s, 10), p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / h + 0.5);
    return g;
  }
  const loader = new THREE.TextureLoader();
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  (env.screens || []).forEach((s, i) => {
    let got; const here = new Promise((r) => (got = r)), map = loader.load(s.src, got, undefined, got);
    const uFilm = { value: 0 };
    map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = Math.min(8, maxAniso);
    const mat = matter({ color: 0x050505, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.9 }, "screen", { uFilm });
    const g = new THREE.Group();
    g.visible = false; scene.add(g);
    phones.push({ ...s, g, mat, uFilm, map, here, i, w: 0, y: -1.2, up: 0, seen: 0, seed: (i * 0.618) % 1, x: 0, z: 0, video: null });
  });

  /* ------------------------------------------------------------------------
     The water's course: the block, the ribbon that leaves it, the pools it
     fills, and how the water finds its way round every stone
     ------------------------------------------------------------------------ */
  let W = 1, H = 1, K = 1, wide = 16, tall = false, scale = 1, pools = [], ribs = [];
  const GAP = { x: 0, half: 1, z: 0 }; let rocks = [];
  const PITCH = () => (tall ? 0.72 : 0.46);
  const HERO = {
    wide: { pool: [0, -0.2, 5.3, 3.0], stones: [[-2.55, -0.55, 1.35], [0.72, 1.35, 0.80], [3.0, -1.25, 0.98]] },
    tall: { pool: [0, -0.4, 1.98, 3.5], stones: [[-0.72, -1.75, 0.88], [0.02, 1.75, 0.54], [0.95, 0.3, 0.62]] },
    ...(env.scene || {}), // stones: x, z, size. One that stands in a pool further down is placed from the middle of that pool
  };
  const along = (r, z) => { const t = clamp(0, 1, (z - r[0]) / (r[1] - r[0])); return mix(r[2], r[3], t * t * (3 - 2 * t)) + 0.5 * Math.sin(t * Math.PI * 2) * (1 - 0.4 * t); };
  function course() {
    const hero = HERO[tall ? "tall" : "wide"], obstacles = [];
    const toWorld = (r) => [(r.x + r.w / 2 - W / 2) / K, (r.y + r.h / 2 - H / 2) / K, r.w / 2 / K, r.h / 2 / K];
    pools = [hero.pool, ...env.pools().slice(0, POOLS - 1).map(toWorld)];
    const reach = Math.min(1.6, wide * 0.12);
    ribs = pools.slice(1).map((p, i) => [pools[i][1] + pools[i][3], p[1] - p[3], i ? (i % 2 ? -1 : 1) * reach * 0.7 : hero.gap ? hero.gap[0] : tall ? 1.0 : 2.3, !i && hero.land !== undefined ? hero.land : (i % 2 ? 1 : -1) * reach]); // the first leaves by the open water, clear of the stones
    U.uPool.value.forEach((v, i) => (pools[i] ? v.set(...pools[i]) : v.set(0, 0, -1, -1)));
    U.uRib.value.forEach((v, i) => (ribs[i] ? v.set(...ribs[i]) : v.set(0, 0, 0, 0)));
    GAP.x = ribs[0] ? ribs[0][2] : 0; GAP.half = hero.gap ? hero.gap[1] : tall ? 0.85 : 2.3; GAP.z = pools[0][1] + pools[0][3];
    glass.glaze(pools[0], GAP);

    const stand = hero.stones.map(([x, z, r], j) => { const n = heroes[j].userData.pool; return n ? [pools[n][0] + x, pools[n][1] + z, r] : [x, z, r]; });
    stand.forEach(([x, z, r], j) => {
      const m = heroes[j], i = m.userData.k;
      m.position.set(x, [-0.12, -0.1, 0.05][i] * r, z); m.scale.setScalar(r); m.rotation.set(0.05, LEAN[i], 0.04 * (i - 1)); m.visible = true;
      obstacles.push([x, z, r * 1.08]);
    });
    // the ground comes up to meet the underside of each stone; the middle one stands high, so it is propped on cobbles
    beds = bed.lay(pools, stand.map(([x, z, r], j) => { const { k, pool } = heroes[j].userData; return [x - pools[pool][0], z - pools[pool][1], r, heroes[j].position.y - r * [0.52, 0.52, 0.80][k], k === 1, pool]; }).concat(player ? [player.rock(tall, pools[0])] : []));
    beds.forEach(settle); sheets.measure();
    rocks = obstacles; carve(); stock();
    /* the flow: slow in the pools, quick down the ribbon, parted by each stone */
    const last = pools[pools.length - 1], nx = 128, z0 = -7, z1 = last[1] + last[3] + 3, nz = Math.min(1800, Math.round((z1 - z0) * 9)), w = wide + 3, data = new Uint16Array(nx * nz * 4), half = THREE.DataUtils.toHalfFloat;
    for (let j = 0; j < nz; j++) {
      const z = z0 + ((j + 0.5) / nz) * (z1 - z0), rib = ribs.find((r) => z > r[0] - 1.2 && z < r[1] + 1.8), near = obstacles.filter((o) => Math.abs(z - o[1]) < o[2] * 6 + 0.6);
      for (let i = 0; i < nx; i++) {
        const x = ((i + 0.5) / nx - 0.5) * w;
        let vx = 0, vz = 1, white = 0, quick = 0;
        if (rib) {
          const c = along(rib, z), off = Math.abs(x - c), past = z - rib[1], in_ = smooth(rib[0] - 1.2, rib[0] + 0.2, z) * (1 - smooth(0, 1.8, past));
          quick = in_ * Math.exp(-(off * off) / (0.35 + Math.max(0, past) * 0.6));
          vx += ((along(rib, z + 0.1) - along(rib, z - 0.1)) / 0.2) * quick;
          if (rib === ribs[0]) { const b = Math.exp(-Math.pow((x - GAP.x) / GAP.half, 2)) * smooth(-0.1, 0.4, z - GAP.z); quick = Math.max(quick, b * Math.exp(-Math.pow((z - GAP.z) / 1.6, 2))); white += 0.55 * b * Math.exp(-Math.pow((z - GAP.z - 0.7) / 0.9, 2)); }
          white += 0.20 * quick + 0.62 * Math.exp(-(off * off) / (0.10 + Math.max(0, past) * 0.35)) * Math.exp(-Math.pow((past - 0.28) / 0.5, 2)); // where it lands
        }
        for (const [ox, oz, r] of near) {
          const dx = x - ox, dz = z - oz, q = Math.max(dx * dx + dz * dz, r * r * 0.8), R = r * r;
          vx += (-2 * R * dx * dz) / (q * q); vz += (R * (dx * dx - dz * dz)) / (q * q);
        }
        const speed = 0.26 + 1.25 * quick, k = (j * nx + i) * 4;
        data[k] = half(clamp(-1.6, 1.6, vx) * speed); data[k + 1] = half(clamp(-0.3, 2.2, vz) * speed); data[k + 2] = half(speed * Math.min(1.6, Math.hypot(vx, vz))); data[k + 3] = half(clamp(0, 1, white));
      }
    }
    if (U.uFlowMap.value) U.uFlowMap.value.dispose();
    const t = new THREE.DataTexture(data, nx, nz, THREE.RGBAFormat, HF);
    t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
    U.uFlowMap.value = t;
    U.uRiver.value.set(-w / 2, z0, w, z1 - z0);
  }

  /* ------------------------------------------------------------------------
     Ripples: a patch of water around the view that really carries waves
     ------------------------------------------------------------------------ */
  const RIP = [420, 350]; // set to the shape of the window in resize(), so that a ring is round
  let rip = [0, 1].map(() => new THREE.WebGLRenderTarget(RIP[0], RIP[1], { type: HF, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false }));
  const DROPS = 8, drops = [];
  const ripM = shader(/* glsl */ `varying vec2 vU; uniform sampler2D uWas; uniform vec2 uMove, uTexel, uSize; uniform vec3 uPace; uniform vec4 uDrop[${DROPS}]; uniform vec2 uAt; ${REGION}
    void main(){ vec2 u = vU + uMove; vec4 c = texture2D(uWas, u);
      if (any(lessThan(u, vec2(0.))) || any(greaterThan(u, vec2(1.)))) c = vec4(0.);
      // r: how high, g: how fast it rises, b: is there water here. Waves come back off the glass and the banks, as they do
      vec4 e_ = texture2D(uWas, u + vec2(uTexel.x,0.)), w_ = texture2D(uWas, u - vec2(uTexel.x,0.)), n_ = texture2D(uWas, u + vec2(0.,uTexel.y)), s_ = texture2D(uWas, u - vec2(0.,uTexel.y));
      vec2 dx = (e_.rg - c.rg)*e_.b + (w_.rg - c.rg)*w_.b, dz = (n_.rg - c.rg)*n_.b + (s_.rg - c.rg)*s_.b, k = uPace.xy*uPace.xy;
      c.g += (dx.r*k.x + dz.r*k.y)*uPace.z + (dx.g*k.x + dz.g*k.y)*.0011*uPace.z; // uPace: one over the size of a cell, and the time gone by
      c.g *= exp(-1.1*uPace.z); c.r += c.g*uPace.z; c.r *= exp(-.25*uPace.z);
      vec2 p = uAt + (vU - .5)*uSize;
      for (int i = 0; i < ${DROPS}; i++) { float d = length(p - uDrop[i].xy)/uDrop[i].z; c.r += uDrop[i].w*exp(-d*d*3.)*(1. - d*d*3.); } // what is pushed down here comes up round it
      vec2 e = min(vU, 1. - vU); c.rg *= smoothstep(0., .03, min(e.x, e.y)*1. + .012);
      float wet = step(region(p).x, .02); c.rg *= wet;
      gl_FragColor = vec4(c.rg, wet, 1.); }`,
    { uPool: U.uPool, uRib: U.uRib, uFill: U.uFill, uFront: U.uFront, uDrift: U.uDrift, uGap: U.uGap, uLow: U.uLow, uSettle: U.uSettle, uWas: { value: null }, uMove: { value: new V2() }, uPace: { value: new V3() }, uTexel: { value: new V2(1 / RIP[0], 1 / RIP[1]) }, uSize: { value: new V2() }, uAt: { value: new V2() }, uDrop: { value: Array.from({ length: DROPS }, () => new V4(0, 0, 1, 0)) } });
  const drop = (x, z, r, h, wait = 0) => { if (!reduced && drops.length < 40) drops.push([x, z, r, h, S.t + wait]); };
  const ripple = (x, z, r, h, n) => { for (let k = 0; k < n; k++) drop(x, z, r * (1 + k * 0.12), h * Math.pow(-0.6, k), k * 0.17); }; // the water bobs a few times where it was struck: one ring inside another, each fainter

  /* ---- caustics: throw a net of light through the surface and see where it bunches up on the bed ---- */
  const caus = new THREE.WebGLRenderTarget(small ? 640 : 1152, small ? 560 : 1000, { type: HF, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
  U.uCaustic.value = caus.texture;
  const net = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, small ? 190 : 340, small ? 160 : 290), new THREE.ShaderMaterial({
    uniforms: U, depthTest: false, depthWrite: false, side: THREE.DoubleSide, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation,
    vertexShader: SURFACE + `varying vec2 vA, vB; void main(){ vec2 p = uField.xy + position.xy*uField.zw*1.03; vA = p; vec3 s = surface(p, 1.); vB = p + s.xy*1.15; gl_Position = vec4((vB - uField.xy)/uField.zw*2., 0., 1.); }`,
    fragmentShader: `varying vec2 vA, vB; void main(){ float a = abs(determinant(mat2(dFdx(vA), dFdy(vA)))), b = abs(determinant(mat2(dFdx(vB), dFdy(vB)))); float c = min(a/max(b, a*.04), 9.); gl_FragColor = vec4(vec3(c), 1.); }`,
  }));
  net.frustumCulled = false;
  const netScene = new THREE.Scene(); netScene.add(net);

  /* ------------------------------------------------------------------------
     The water
     ------------------------------------------------------------------------ */
  const cam = new THREE.PerspectiveCamera(FOV, 1, 1, 90), mirror = new THREE.PerspectiveCamera(FOV, 1, 1, 90), deepCam = new THREE.PerspectiveCamera(FOV, 1, 1, 90);
  mirror.layers.set(1);
  let under = null, image = null, well = null;
  const waterM = shader(/* glsl */ `varying vec2 vU;
    uniform sampler2D uScene, uDepth, uMirror, uCaustic; uniform mat4 uInv, uVP, uMirrorVP; uniform vec3 uEye, uBg; uniform float uMirrorOn, uVeil, uLeapA; uniform vec4 uLeap; uniform vec2 uRes;
    ${SKY} ${SURFACE} ${REGION}
    vec3 worldAt(vec2 u){ vec4 p = uInv*vec4(vec3(u, texture2D(uDepth, u).r)*2. - 1., 1.); return p.xyz/p.w; }
    vec3 ray(vec2 u){ vec4 p = uInv*vec4(u*2. - 1., 1., 1.); return normalize(p.xyz/p.w - uEye); }
    vec3 film(vec3 c){ // straight through the middle, rolled off at the top, so screens keep their colours
      vec3 x = max(c, 0.); x = mix(x, .72 + .28*(1. - exp(-(x - .72)/.28)), step(.72, x)); return pow(x, vec3(1./2.2)); }
    // the bare page, with the water's shadow on it and the light that gets through
    vec3 page(vec2 f){
      vec3 b = pow(uBg, vec3(2.2)); vec2 so = uSun.xz/uSun.y;
      float d = region(f + so*.75).x, under = smoothstep(.62, -.45, d), touch_ = smoothstep(.34, -.02, region(f).x);
      vec2 u = (f - uField.xy)/uField.zw + .5; vec2 e = min(u, 1. - u); float c = mix(1., texture2D(uCaustic, u).r, smoothstep(0., .05, min(e.x, e.y)));
      vec3 day = b*(1. - .30*under - .30*touch_) + vec3(1.,.96,.86)*under*max(c - .85, 0.)*.10;
      vec3 night = b*(1. - .45*touch_) + vec3(.62,.78,1.)*under*c*c*.011;
      vec2 l = f - uLeap.xy; l = vec2(l.x*uLeap.z + l.y*uLeap.w, l.y*uLeap.z - l.x*uLeap.w)/vec2(.62,.15); // a koi in the air
      return mix(day, night, uNight)*(1. - .34*uLeapA*smoothstep(1.35, .35, length(l))); }
    ${TANK(FLOOR, RIM)} ${THROUGH}
    vec3 look(vec2 vU){
      vec3 P = worldAt(vU), toP = P - uEye, rd = normalize(toP); float tP = length(toP), tW = -uEye.y/min(rd.y, -.001), tF = (${FLOOR.toFixed(2)} - uEye.y)/min(rd.y, -.001);
      bool solid = texture2D(uDepth, vU).r < .99999;
      vec3 c; bool bare = false;
      // the glass comes first, if it is in the way
      vec3 add = vec3(0.), thru = vec3(1.), gA, gD, gN; float tG; int kG = 0, past = 0; tG = 1e6; if (all(greaterThan(vU, uBox.xy - .01)) && all(lessThan(vU, uBox.zw + .01))) kG = meet(uEye, rd, tG, gN); bool inTank = kG > 0, sealed = uGap.w <= 0. && uBurst <= 0.;
      if (solid && tP < tG) kG = 0;
      if (kG == 1 && uBurst > 0. && gN.z > .99) { vec4 id; piece(uEye + rd*tG, id); if (id.a > .5) kG = 0; }
      if (kG == 1 || kG == 2) past = through(rd, kG, tG, gN, 2.*${Math.tan((FOV * Math.PI) / 360).toFixed(5)}*tG/uRes.y, add, thru, gA, gD);
      if (past == 2) return film(add);
      if (past == 1) { c = sealed || slab0(gA.xz - uPool[0].xy, uPool[0].zw, RR) < .01 ? wet(false, gA, gD) : vec3(0.); return film(add + thru*c); }
      // does this line of sight enter the water through the top, through a side, or not at all?
      vec3 S = uEye + rd*tW; vec2 g = region(S.xz); float px = 2.*${Math.tan((FOV * Math.PI) / 360).toFixed(5)}*tW/uRes.y, cover = 1.; bool top = g.x < px && topAt(S.xz) > -.004, side = false; float tH = tW;
      if (inTank && sealed) { top = slab0(S.xz - uPool[0].xy, uPool[0].zw, RR) < 0.; if (!top) tH = 1e6; }
      else if (top) cover = smoothstep(px, -px, g.x);
      else if (g.x > 1.7*length(rd.xz)/max(-rd.y, .001) + .06) tH = 1e6; // the page, well clear of any water
      else { float hs = max(length(rd.xz), .02); bool in_ = false;
        for (int i = 0; i < 60; i++) { float h = S.y - topAt(S.xz);
          if (g.x < .006 && h < .004 && S.y > g.y) { if (in_) top = true; else side = true; break; }
          if (g.x < .006) { in_ = true; tH += max(h, .010)*.8/(.75*hs - rd.y); } else { in_ = false; tH += max(g.x, .004)/hs*.9; }
          if (tH > tF) break; S = uEye + rd*tH; g = region(S.xz); }
        if (!top && !side) tH = 1e6; }
      if (solid && tP < tH) c = texture2D(uScene, vU).rgb;   // something standing out of the water
      else {
        vec3 floor_ = page((uEye + rd*tF).xz);
        if (!top && !side) { c = floor_; bare = true;
          if (inTank && kG != 2) { vec2 m; float t = leave((uEye + rd*tG).xz - uPool[0].xy, rd.xz, uPool[0].zw, RR, m); vec3 W = uEye + rd*(tG + t); // out over the water and through the far wall
            if (sealed || m.y < .99 || abs(W.x - uGap.x) > uGap.y) { vec3 n = vec3(m.x, 0., m.y), r = reflect(rd, -n); float F = fresnel(max(dot(rd, n), .02), 1./NG); F = 2.*F/(1. + F); bare = false;
              vec3 wr = sky(normalize(vec3(r.x, -r.y, r.z)))*.12 + mix(vec3(.10,.13,.12), vec3(.012,.018,.022), uNight); c = unfilm(floor_)*(1. - F)*exp(-GREEN*PN*1.5) + wr*F; } } }
        else {
          vec2 h_ = vec2(.012, 0.), out_ = vec2(0.); // which way is out: only asked near an edge
          if (side || g.x > -.7) { out_ = vec2(region(S.xz + h_).x - region(S.xz - h_).x, region(S.xz + h_.yx).x - region(S.xz - h_.yx).x); out_ /= max(length(out_), 1e-4); }
          float gushed = 0.; vec3 s = surface(S.xz, 1.), n; vec2 fall = vec2(topAt(S.xz + h_) - topAt(S.xz - h_), topAt(S.xz + h_.yx) - topAt(S.xz - h_.yx))/.024;
          if (uGap.w > 0.) { // where the wall was, the water comes out white
            float dz = S.z - uGap.z, run = S.z - S.y*1.5, side_ = smoothstep(uGap.y + .5, uGap.y - .2, abs(S.x - uGap.x)), steep = clamp(length(fall)*1.7 - .12, 0., 1.);
            float t1 = texture2D(uGrain, vec2(S.x*.62, run*.085 - uTime*.30)).r, t2 = texture2D(uGrain, vec2(S.x*1.9, run*.21 - uTime*.62)).r, t3 = texture2D(uGrain, vec2(S.x*5.2, run*.55 - uTime*1.1)).r;
            float thread = t1*.44 + t2*.34 + t3*.22, churn = side_*smoothstep(-.1, .55, dz)*smoothstep(3.1, .7, dz + (t1 - .5)*1.6)*(.55 + .45*(1. - uSettle)) + (1. - uSettle)*smoothstep(-.55, -.03, g.x)*step(0., dz)*.8;
            float lace_ = texture2D(uWaves, S.xz*.55 - vec2(0., uTime*.36) + t2*.10).a*.6 + texture2D(uWaves, S.xz*1.45 - vec2(0., uTime*.7) + t1*.12).a*.4;
            float white_ = max(steep*smoothstep(.60 - .20*steep, .74 - .10*steep, thread), clamp(churn, 0., 1.)*smoothstep(.62 - .42*churn, .95 - .38*churn, lace_*.72 + t2*.42));
            gushed = clamp(max(steep, churn), 0., 1.)*uGap.w; s.z = max(s.z, white_*uGap.w); s.xy += vec2(t2 - .5, t3 - .5)*mix(.35, 1., s.z)*gushed; }
          if (top) { float lip = exp(min(g.x, 0.)/(inTank && sealed ? .020 : .075)); n = normalize(vec3(-s.x - fall.x + out_.x*lip, 1., -s.y - fall.y + out_.y*lip)); } // held in at the edge by its own skin
          else { float up_ = exp(S.y/.075), wob = texture2D(uWaves, vec2(dot(S.xz, vec2(-out_.y, out_.x))*.12, S.y*.22 + uTime*.01)).x; n = normalize(vec3(out_.x, up_*1.2, out_.y) + vec3(-out_.y, .5, out_.x)*wob*.05); s.z = 0.; }
          float nv = clamp(dot(n, -rd), .02, 1.);
          // bent light: where what's inside appears through the surface
          vec3 r0 = top ? refract(rd, vec3(0,1,0), .75) : rd, r1 = refract(rd, n, .75);
          vec3 Q; if (top) { float deep = clamp(-P.y, 0., 1.2); Q = P + (r1/max(-r1.y,.2) - r0/max(-r0.y,.2))*deep*vec3(1.,0.,1.)*1.2; } else Q = S + r1*max(distance(P, S), .2);
          vec4 q = uVP*vec4(Q, 1.); vec2 u = clamp(q.xy/q.w*.5 + .5, vec2(.001), vec2(.999)); vec3 P2 = worldAt(u); bool in2 = texture2D(uDepth, u).r < .99999;
          if (in2 && P2.y > topAt(P2.xz) - .004) { u = vU; P2 = P; in2 = solid; }
          vec3 inside; float path; bool deep_ = top && slab0(S.xz - uPool[0].xy, uPool[0].zw, RR) < 0. && uWellOn > .5;
          if (deep_) { inside = vec3(0.); path = 0.; }
          else if (in2) { inside = texture2D(uScene, u).rgb; path = min(distance(P2, S), 6.) + max(-P2.y, 0.); }
          else { vec3 e = top ? r1 : rd; vec2 f = S.xz + e.xz*((S.y - g.y)/max(-e.y, .25)); inside = page(f)*mix(1.06, 1.5, uNight) + vec3(.010,.013,.017)*uNight; path = top ? -g.y*2. : 2.2; }
          vec3 body = mix(vec3(.125,.165,.160), vec3(.012,.019,.024), uNight), keep = exp(-path*mix(vec3(.21,.105,.12), vec3(.36,.20,.17), uNight));
          c = inside*keep + body*(1. - keep.g);
          if (deep_) c = wet(true, S, normalize(r1 + (rd - r0)*uTilt)); // in the tank the walls are part of what you see
          // the sky, and the stones, upside down
          float F = .02 + .98*pow(1. - nv, 5.); vec3 rr = reflect(rd, n); rr.y = abs(rr.y); vec3 up = sky(normalize(rr));
          if (top && uMirrorOn > .5) { vec4 m = uMirrorVP*vec4(S + vec3(-s.x, 0., -s.y)*1.7, 1.); vec4 im = texture2D(uMirror, clamp(m.xy/m.w*.5 + .5, .001, .999)); up = mix(up, im.rgb, im.a); }
          c = mix(c, up, F);
          float nh = max(dot(n, normalize(uSun - rd)), 0.); c += mix(vec3(1.,.96,.88)*2.4, vec3(.85,.92,1.)*1.1, uNight)*(pow(nh, 700.)*1.5 + pow(nh, 140.)*.07);
          float lit = .78 + .5*dot(s.xy, vec2(-.6,-.5)); c = mix(c, mix(vec3(.90,.905,.89), vec3(.36,.39,.43), uNight)*mix(lit, .5*lit + .62, gushed), s.z*mix(.8, .94, gushed)); // broken water
          if (top) c = mix(floor_, c, cover);
        }
      }
      if (past == 0 && kG == 1) { c = add + thru*(bare ? unfilm(c) : c); bare = false; }
      return bare ? pow(max(c, 0.), vec3(1./2.2)) : film(c); }
    void main(){
      vec2 e = .5/uRes; vec3 c = vec3(0.); int n = 1;
      if (all(greaterThan(vU, uBox.xy)) && all(lessThan(vU, uBox.zw))) { float me = part(ray(vU)); if (me == 2.) n = 4; else for (int i = 0; i < 4; i++) if (part(ray(vU + e*vec2(i < 2 ? -1.3 : 1.3, i == 1 || i == 3 ? 1.3 : -1.3))) != me) { n = 4; break; } }
      for (int i = 0; i < 4; i++) { if (i >= n) break; c += look(vU + e*(n == 1 ? vec2(0.) : i == 0 ? vec2(-.25,-.75) : i == 1 ? vec2(.75,-.25) : i == 2 ? vec2(-.75,.25) : vec2(.25,.75))); }
      c /= float(n);
      c = mix(c, uBg, uVeil);
      c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898,78.233)))*43758.5453) - .5)/255.;
      gl_FragColor = vec4(c, 1.);
    }`, { ...U, uScene: { value: null }, uDepth: { value: null }, uMirror: { value: null }, uInv: { value: new M4() }, uVP: { value: new M4() }, uMirrorVP: { value: new M4() }, uEye: { value: new V3() }, uBg: { value: new V3() }, uMirrorOn: { value: 0 }, uVeil: { value: 1 }, uLeap: { value: new V4(0, 0, 1, 0) }, uLeapA: { value: 0 }, uRes: { value: new V2() }, uTilt: { value: 0 }, uCrack: { value: 0 }, uBurst: { value: 0 }, uHit: { value: new V3() }, uPanes: { value: null }, uFront4: { value: new V4(0, 0, 1, 1) }, uWell: { value: null }, uWellDeep: { value: null }, uWellVP: { value: new M4() }, uWellOn: { value: 0 }, uBox: { value: new V4(0, 0, 1, 1) } });
  const X = waterM.uniforms;

  /* ------------------------------------------------------------------------
     Glass and spray — drawn over the water, hidden by whatever stands in front
     ------------------------------------------------------------------------ */
  const overlay = new THREE.Scene();
  const G = { uNight: U.uNight, uGrain: U.uGrain, uSun: U.uSun, uDepth: { value: null }, uRes: { value: new V2(1, 1) }, uEye: { value: new V3() }, uVeil: { value: 1 }, uBurst: { value: 0 }, uCrack: { value: 0 }, uHit: { value: new V3() }, uPx: { value: 1 } };
  G.uCrack = X.uCrack; G.uBurst = X.uBurst; G.uHit = X.uHit;
  const glass = glazier({ THREE, SKY, FLOOR, RIM, renderer, pass, shader, uniforms: G, seeded, small }); Object.assign(X, glass.own); overlay.add(glass.mesh);

  /* ---- the record player, and the records (see player.js) ---- */
  const player = env.deck ? makePlayer({ scene, overlay, G, FLOOR, matter, box: roundedBox, small, reduced, renderer, sound: env.sound, root: env.deck, view: { get S() { return S; }, get target() { return target; }, get koi() { return koi; } },
    water: { drop, splash: (...a) => splash(...a), crown: (...a) => crown(...a), fling: (...a) => fling(...a), level: (x, z) => level(x, z) } }) : null;

  const SPRAY = small ? 160 : 340, bead = { p: new Float32Array(SPRAY * 3), s: new Float32Array(SPRAY), v: new Float32Array(SPRAY * 3), next: 0, any: false };
  const beads = new THREE.Points(new THREE.BufferGeometry(), new THREE.ShaderMaterial({
    uniforms: G, transparent: true, depthTest: false, depthWrite: false,
    vertexShader: "attribute float aS; uniform float uPx; varying float vS; void main(){ vS = aS; gl_Position = projectionMatrix*viewMatrix*vec4(position, 1.); gl_PointSize = aS <= 0. ? 0. : max(1.6, aS*uPx/gl_Position.w); if (aS <= 0.) gl_Position = vec4(9.,9.,9.,1.); }",
    fragmentShader: /* glsl */ `uniform sampler2D uDepth; uniform vec2 uRes; uniform float uVeil, uNight; varying float vS;
      void main(){ if (texture2D(uDepth, gl_FragCoord.xy/uRes).r < gl_FragCoord.z) discard; vec2 q = gl_PointCoord*2. - 1.; float d = dot(q, q); if (d > 1.) discard; float z = sqrt(1. - d);
        float rim = pow(1. - z, 1.6), hi = smoothstep(.34, .05, length(q - vec2(-.34,-.40))), lo = smoothstep(.75, .1, length(q - vec2(.30,.42)));
        vec3 c = mix(vec3(.30,.41,.41), vec3(.16,.22,.27), uNight); c = mix(c, mix(vec3(.93,.97,.96), vec3(.42,.52,.60), uNight), lo*.7); c = mix(c, vec3(1.), hi);
        gl_FragColor = vec4(c, clamp(.24 + rim*.70 + hi + lo*.40, 0., 1.)*smoothstep(1., .82, d)*(1. - uVeil)); }`,
  }));
  beads.geometry.setAttribute("position", new THREE.BufferAttribute(bead.p, 3)); beads.geometry.setAttribute("aS", new THREE.BufferAttribute(bead.s, 1));
  beads.frustumCulled = false; beads.renderOrder = 1; overlay.add(beads);
  const fling = (x, y, z, vx, vy, vz, s) => { const i = bead.next; bead.next = (i + 1) % SPRAY; bead.p.set([x, y, z], i * 3); bead.v.set([vx, vy, vz], i * 3); bead.s[i] = s; bead.any = true; };
  function splash(x, z, dx, dz, power) {
    ripple(x, z, 0.24, 0.065 * power, 2);
    for (let i = 0; i < (small ? 22 : 46) * power; i++) { const a = Math.random() * 6.283, o = 0.3 + Math.random() * 1.0, r = 0.05 + Math.random() * 0.16; fling(x + Math.cos(a) * r + dx * (Math.random() - 0.5) * 0.4, 0.02, z + Math.sin(a) * r + dz * (Math.random() - 0.5) * 0.4, Math.cos(a) * o + dx * 0.7, (1.1 + Math.random() * 2.5) * Math.sqrt(power), Math.sin(a) * o + dz * 0.7, 0.026 + Math.pow(Math.random(), 3) * 0.06); }
  }
  function crown(x, z, dx, dz, hard) { // a body goes in: a ring of water is thrown up round it, mostly ahead
    splash(x, z, dx, dz, 0.35 * hard); ripple(x, z, 0.32, -0.068 * hard, 4);
    for (let i = 0, n = (small ? 34 : 80) * hard; i < n; i++) {
      const a = Math.random() * 6.283, c = Math.cos(a), s = Math.sin(a), ahead = 0.62 + 0.38 * (c * dx + s * dz), o = (0.55 + Math.random() * 0.75) * ahead, up = (0.5 + Math.random() * 2.7) * (0.55 + 0.45 * ahead) * hard;
      fling(x + c * 0.15, 0.02, z + s * 0.15, c * o + dx * 0.35, up, s * o + dz * 0.35, 0.028 + 0.080 * Math.pow(Math.random(), 2.6));
    }
  }
  function jet(x, z, hard) { // and where the hole closes behind it, a little of it is shot straight back up
    ripple(x, z, 0.26, 0.040 * hard, 2);
    for (let i = 0, n = (small ? 12 : 26) * hard; i < n; i++) { const a = Math.random() * 6.283, o = Math.random() * 0.22; fling(x, 0.02, z, Math.cos(a) * o, (1.2 + 2.2 * (i / n)) * hard, Math.sin(a) * o, 0.070 - 0.036 * (i / n)); }
  }
  function burstOut() { // the wall goes
    for (let i = 0; i < (small ? 70 : 170); i++) { const x = GAP.x + (Math.random() * 2 - 1) * GAP.half, c = 1 - Math.abs(x - GAP.x) / GAP.half; fling(x, -Math.random() * 0.9, GAP.z + 0.08, (x - GAP.x) * 0.6 + (Math.random() - 0.5) * 1.6, 0.4 + Math.random() * 2.6 + c * 1.2, 1.5 + Math.random() * 3.2 + c * 1.6, 0.02 + Math.pow(Math.random(), 3) * 0.085); }
    for (let i = 0; i < 5; i++) drop(GAP.x + (i - 2) * GAP.half * 0.4, GAP.z - 0.35, 0.6, -0.11);
  }
  function spray(dt) {
    if (!bead.any) return;
    bead.any = false; let marks = 0; const [cx, cz, hw, hh] = pools[0];
    for (let i = 0; i < SPRAY; i++) {
      if (bead.s[i] <= 0) continue;
      const k = i * 3; bead.v[k + 1] -= 7.5 * dt;
      for (let j = 0; j < 3; j++) bead.p[k + j] += bead.v[k + j] * dt;
      const x = bead.p[k], z = bead.p[k + 2], wet = Math.abs(x - cx) < hw && Math.abs(z - cz) < hh;
      if (bead.p[k + 1] < (wet || target.z > 6 ? 0 : FLOOR)) { if (wet && bead.s[i] > 0.06 && marks++ < 1) drop(x, z, 0.16, -0.05 * bead.s[i]); bead.s[i] = 0; } else bead.any = true;
    }
    beads.geometry.attributes.position.needsUpdate = beads.geometry.attributes.aS.needsUpdate = true;
  }

  /* ------------------------------------------------------------------------
     The koi. Each is a chain of seven soft spheres from nose to tail, and that
     whole chain keeps clear of the glass, the stones, the pebbles and the other
     koi. A leap is thrown like anything else: it drives up from below, leaves
     the water, and from then on only gravity moves it. The whole flight is
     worked out, and checked for a clear way, before the fish sets off.
     When the wall goes they ride the water down in single file to whichever
     pool you are looking at, and home again after.
     ------------------------------------------------------------------------ */
  const koi = [], lure = [0, 0, -99], GRAV = 7.5, HOLD = 0.12; // HOLD: the point along the body it bends and turns about
  // along the body · how thick there · both in fish lengths
  const SPINE = [[0.40, 0.050], [0.28, 0.088], [0.11, 0.100], [-0.08, 0.088], [-0.26, 0.058], [-0.42, 0.042], [-0.60, 0.040]];
  let nextLeap = 2.6, turnOf = 0, call = null;
  {
    const body = koiBody(small), fins = koiFins(small);
    KINDS.slice(0, small ? 4 : 5).forEach((k, i) => {
      const own = { uSwim: { value: new V4(i * 2, 1, 0, 0) }, uPaddle: { value: new V2(0, 0.2) }, uKoi: { value: new V3(k.kind, k.seed, 1) }, uHi: { value: new V3(...k.hi) }, uSkin: { value: new V3(...k.skin) } };
      const g = new THREE.Group(), b = new THREE.Mesh(body, matter({ color: 0xffffff, metalness: k.metal || 0 }, "koi", own)), f = new THREE.Mesh(fins, matter({ color: 0xffffff, transparent: true, side: THREE.DoubleSide }, "fin", own));
      const shade = (thin) => { const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }); m.customProgramCacheKey = () => "koi-shade" + thin;
        m.onBeforeCompile = (s) => { Object.assign(s.uniforms, own); s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\n" + SWIM).replace("#include <begin_vertex>", "vec3 transformed = position; vec3 n_ = vec3(0.,0.,1.); swim(transformed, n_, uv);"); if (thin) s.fragmentShader = s.fragmentShader.replace("void main() {", "void main() { if (mod(floor(gl_FragCoord.x) + floor(gl_FragCoord.y), 2.) < 1.) discard;"); };
        return m; };
      b.customDepthMaterial = shade(false); f.customDepthMaterial = shade(true);
      for (const m of [b, f]) { m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; m.layers.enable(1); }
      g.add(b, f); g.rotation.order = "YZX"; g.visible = false; scene.add(g);
      koi.push({ i, g, own, len: 1, x: 0, z: 0, y: -0.45, h: 0, v: 0.5, w: 0, pitch: 0, roll: 0, arch: 0, curl: 0, reach: 1, beat: i * 1.7, seed: k.seed, side: i % 2 ? 1 : -1, mode: "swim", pool: 0, dir: 1, t: 0, wait: 0, leap: null, deep: -0.36 - (i % 3) * 0.07, close: 0, pts: SPINE.map(() => [0, 0, 0, 0]) });
    });
  }
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const level = (x, z) => { const g = U.uGap.value, l = U.uLow.value * g.w; if (l <= 0) return 0; const dz = z - g.z; return -1.02 * l * smooth(-0.9, 1.3, dz) * mix(1 - smooth(g.y - 0.5, g.y + 0.3, Math.abs(x - g.x)), 1, smooth(-0.02, 0.1, dz)); };

  /* what there is to bump into. Each gives how far away it is, and leaves the way out of it in out[] */
  const out = [0, 0]; let solids = [];
  function toWall(q, x, z) { // from inside the glass
    const R = 0.5, dx = x - q[0], dz = z - q[1], ax = Math.abs(dx) - q[2] + R, az = Math.abs(dz) - q[3] + R, sx = dx < 0 ? 1 : -1, sz = dz < 0 ? 1 : -1;
    if (ax > 0 && az > 0) { const l = Math.hypot(ax, az) || 1; out[0] = (sx * ax) / l; out[1] = (sz * az) / l; return R - l; }
    if (ax > az) { out[0] = sx; out[1] = 0; return R - ax; }
    out[0] = 0; out[1] = sz; return R - az;
  }
  const lp = new V3(), shapes = new WeakMap();
  function shapeOf(g) { // how far the stone reaches in every direction, read off the mesh itself
    if (shapes.has(g)) return shapes.get(g);
    const A = 64, B = 32, R = new Float32Array(A * B), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), l = Math.hypot(x, y, z), a = Math.floor((Math.atan2(z, x) / 6.28319 + 0.5) * A) % A, b = Math.min(B - 1, Math.floor((Math.acos(clamp(-1, 1, y / l)) / 3.14159) * B)); R[b * A + a] = Math.max(R[b * A + a], l); }
    for (let k = 0; k < 6; k++) { const was = R.slice(); for (let b = 0; b < B; b++) for (let a = 0; a < A; a++) if (!was[b * A + a]) { let m = 0; for (let v = -1; v < 2; v++) for (let u = -1; u < 2; u++) m = Math.max(m, was[clamp(0, B - 1, b + v) * A + ((a + u + A) % A)]); R[b * A + a] = m; } } // no holes
    const at = (a, b) => R[clamp(0, B - 1, b) * A + ((a + A) % A)];
    const gap = (q) => { const l = q.length() || 1e-6, a = (Math.atan2(q.z, q.x) / 6.28319 + 0.5) * A - 0.5, b = (Math.acos(clamp(-1, 1, q.y / l)) / 3.14159) * B - 0.5, a0 = Math.floor(a), b0 = Math.floor(b), u = a - a0, v = b - b0; return l - mix(mix(at(a0, b0), at(a0 + 1, b0), u), mix(at(a0, b0 + 1), at(a0 + 1, b0 + 1), u), v); };
    shapes.set(g, gap); return gap;
  }
  function toRock(o, x, y, z) {
    const dx = x - o.x, dz = z - o.z, l = Math.hypot(dx, dz) || 1e-3; out[0] = dx / l; out[1] = dz / l;
    const far = Math.hypot(dx, y - o.y, dz) - o.r * 1.4; if (far > 0.5) return far;
    return o.gap(lp.set(x, y, z).applyMatrix4(o.back)) * o.r * 0.85;
  }
  function toPebbles(p, x, y, z) { // how high above the sand and pebbles this is
    let d = y - groundAt(p, x, z);
    for (const b of boulders[p] || []) { const e = Math.hypot(b[0] - x, b[2] - z) / (b[3] * 1.22); if (e < 1) d = Math.min(d, y - (b[1] + b[3] * 0.74 * Math.sqrt(1 - e * e))); }
    return d;
  }
  function chain(f, x, y, z, h, pitch, arch, curl, pts = f.pts) { // where the seven spheres are
    const L = f.len, c = Math.cos(h), s = Math.sin(h), cp = Math.cos(pitch), sp = Math.sin(pitch);
    for (let i = 0; i < SPINE.length; i++) {
      const u = SPINE[i][0], k = HOLD - u, k2 = k * k, up = -arch * k2 * L, lat = curl * k2 * L, a = u * L, fwd = a * cp - up * sp, t = 0.45 - u, p = pts[i];
      p[0] = x + c * fwd - s * lat; p[1] = y + a * sp + up * cp; p[2] = z + s * fwd + c * lat; p[3] = (SPINE[i][1] + 0.55 * f.reach * (0.01 + 0.02 * t + 0.125 * t * t * t)) * L;
    }
    return pts;
  }
  function stock() { // the first time, and whenever the window changes shape
    const [cx, cz, hw, hh] = pools[0], own_ = HERO[tall ? "tall" : "wide"].koi, at = own_ || (tall ? [[-1.1, 1.0, -1.6], [0.6, -2.6, 0], [1.2, 2.3, 1.6], [-1.3, 2.4, -1.4]] : [[-1.6, 1.9, 0.1], [-0.2, -1.6, 0.3], [3.2, 1.2, 0.2], [0.9, -0.6, 2.9], [-4.5, 0.9, 1.6]]);
    solids = heroes.map((m) => { m.updateMatrixWorld(); return { pool: m.userData.pool, x: m.position.x, y: m.position.y, z: m.position.z, r: m.scale.x, back: m.matrixWorld.clone().invert(), gap: shapeOf(m.geometry) }; }); if (player) solids.push(...player.settle(tall, pools[0], groundAt, boulders));
    koi.forEach((f, i) => {
      const was = f.len; f.len = (tall ? 1.12 : 1.85) * [1, 0.94, 1.06, 0.86, 0.9][i]; f.own.uKoi.value.z = f.len; f.g.scale.setScalar(f.len);
      if (f.placed && Math.abs(was - f.len) < 0.01) return;
      f.placed = true; [f.x, f.z, f.h] = player && !tall && i === 1 ? [3.4, 1.5, 0.2] : at[i]; f.x += cx; f.z += cz; f.y = f.deep; f.mode = "swim"; f.pool = 0; f.leap = null; f.pitch = f.arch = f.curl = f.w = 0; f.home = [f.x, f.z, f.h];
    });
    koi.forEach((f) => { chain(f, f.x, f.y, f.z, f.h, 0, 0, 0); f.to = null; });
    chart();
  }

  /* ---- finding the way: a chart of the open water, and a route across it that never ends in a corner ---- */
  const sea = { g: 0.15, w: 0, h: 0, x: 0, z: 0, cost: null, open: [] };
  function chart() {
    const [cx, cz, hw, hh] = pools[0], L = koi[0].len; sea.w = Math.ceil((hw * 2) / sea.g); sea.h = Math.ceil((hh * 2) / sea.g); sea.x = cx - hw; sea.z = cz - hh; sea.cost = new Float32Array(sea.w * sea.h); sea.open = [];
    const n = sea.w * sea.h, far = new Float32Array(n), at = (k) => [sea.x + ((k % sea.w) + 0.5) * sea.g, sea.z + (Math.floor(k / sea.w) + 0.5) * sea.g], roomy = [];
    for (let k = 0; k < n; k++) { const [x, z] = at(k); let c = toWall(pools[0], x, z); for (const o of solids) if (!o.pool) c = Math.min(c, toRock(o, x, -0.32, z), toRock(o, x, -0.6, z)); far[k] = c; if (c > (tall ? 0.56 : 0.39) * L) roomy.push([x, z]); }
    for (let k = 0; k < n; k++) { // a pocket with no room to turn round in is no place to go
      const [x, z] = at(k), c = far[k], tight = clamp(0, 1, (0.46 * L - c) / (0.26 * L)), pocket = !roomy.some((o) => Math.hypot(o[0] - x, o[1] - z) < (tall ? 0.42 : 0.5) * L);
      sea.cost[k] = 1 + 30 * tight * tight + (pocket ? 25 : 0) + (c < 0.16 * L + 0.10 ? 300 : 0); if (c > (tall ? 0.36 : 0.30) * L && !pocket) sea.open.push([x, z]);
    }
  }
  const cell = (x, z) => clamp(0, sea.h - 1, Math.floor((z - sea.z) / sea.g)) * sea.w + clamp(0, sea.w - 1, Math.floor((x - sea.x) / sea.g));
  function route(f, x, z) { // how far every spot is from (x, z), going round things
    const n = sea.w * sea.h, d = f.map && f.map.length === n ? f.map.fill(1e9) : (f.map = new Float32Array(n).fill(1e9)), line = [cell(x, z)]; d[line[0]] = 0;
    for (let k = 0; k < line.length && k < 60000; k++) { const a = line[k], i = a % sea.w, j = (a - i) / sea.w;
      for (let v = -1; v < 2; v++) for (let u = -1; u < 2; u++) { if (!u && !v || i + u < 0 || i + u >= sea.w || j + v < 0 || j + v >= sea.h) continue; const b = a + v * sea.w + u, e = d[a] + sea.cost[b] * (u && v ? 1.414 : 1); if (e < d[b] - 1e-3) { d[b] = e; line.push(b); } } }
    f.to = [x, z]; f.until = S.t + 11;
  }
  function wander(f) { // somewhere else to be: open, not too near, roughly ahead, and where nobody else is going
    const q = pools[f.pool]; let best = -1e9, at = null;
    for (let k = 0; k < 10; k++) {
      const p = f.pool || !sea.open.length ? [q[0] + (Math.random() * 2 - 1) * Math.max(0.2, q[2] - 0.55 * f.len), q[1] + (Math.random() * 2 - 1) * Math.max(0.1, q[3] - 0.45 * f.len)] : sea.open[Math.floor(Math.random() * sea.open.length)];
      const d = Math.hypot(p[0] - f.x, p[1] - f.z); let v = Math.min(d, 3) - Math.abs(wrap(Math.atan2(p[1] - f.z, p[0] - f.x) - f.h)) * 0.7;
      for (const o of koi) if (o !== f && o.pool === f.pool) v -= Math.max(0, 1.6 - Math.hypot((o.to || [o.x])[0] - p[0], (o.to || [0, o.z])[1] - p[1])) + Math.max(0, 1.2 - Math.hypot(o.x - p[0], o.z - p[1]));
      if (!f.pool && koi.some((o) => o.pool || o.mode === "ride")) v -= 3 * Math.max(0, 2.6 - Math.hypot(p[0] - GAP.x, p[1] - GAP.z)); // leave the way in clear
      if (v > best) { best = v; at = p; }
    }
    if (f.pool) { f.to = at; f.until = S.t + 11; } else route(f, at[0], at[1]);
    f.where = f.pool;
  }
  function bearing(f) { // which way that is from here: a body's length further along the route
    if (f.pool || !f.map) return Math.atan2(f.to[1] - f.z, f.to[0] - f.x);
    let a = cell(f.x, f.z), x = f.to[0], z = f.to[1];
    for (let k = 0; k < Math.round((0.62 * f.len) / sea.g); k++) { const i = a % sea.w, j = (a - i) / sea.w; let b = a; for (let v = -1; v < 2; v++) for (let u = -1; u < 2; u++) if (i + u >= 0 && i + u < sea.w && j + v >= 0 && j + v < sea.h && f.map[a + v * sea.w + u] < f.map[b]) b = a + v * sea.w + u; if (b === a) break; a = b; }
    if (f.map[a] > 0) { x = sea.x + ((a % sea.w) + 0.5) * sea.g; z = sea.z + (Math.floor(a / sea.w) + 0.5) * sea.g; }
    return Math.atan2(z - f.z, x - f.x);
  }

  /* ---- a leap ---- */
  // the line the fish will follow: how far along and how high, 120 times a second
  function flight(f, up, fast) {
    const dt = 1 / 120, s = [0], y = [f.y], lip = 0.10, V = Math.sqrt(2 * GRAV * (up - lip)), T1 = (2 * (lip - f.y)) / V, v0 = Math.min(f.v, fast), ease = (t) => t * t * (3 - 2 * t);
    let vy = 0, a = 0, h = f.y, t = 0;
    for (; t < T1; t += dt) { const k = ease(Math.min(1, t / T1)); vy = V * k; h += vy * dt; a += mix(v0, fast, Math.min(1, k * 1.5)) * dt; s.push(a); y.push(h); } // driving upward, tail in the water
    const off = s.length;
    while (h > 0 || vy > 0) { vy -= GRAV * dt; h += vy * dt; a += fast * dt; s.push(a); y.push(h); }                                                       // in the air: only falling
    const down = s.length, Ve = -vy, T3 = (2 * 0.50) / Ve; let vx = fast;
    for (t = 0; t < T3 + 0.24; t += dt) { h -= Ve * (1 - ease(Math.min(1, t / T3))) * dt; vx += (0.9 - vx) * (1 - Math.exp(-dt * 3.2)); a += vx * dt; s.push(a); y.push(h); } // the water takes the speed out of it
    return { s, y, off, down, n: s.length, vx };
  }
  // the body lies along that line: nose where it is going, tail where it has been
  const lie = { s: 0, y: 0, pitch: 0, arch: 0 };
  function pose(l, L, i) {
    const k = clamp(0, l.n - 1, i), i0 = Math.floor(k), i1 = Math.min(l.n - 1, i0 + 1), e = k - i0, S0 = mix(l.s[i0], l.s[i1], e), Y0 = mix(l.y[i0], l.y[i1], e), ahead = 0.33 * L, behind = 0.62 * L;
    let a = i0, b = i0; while (a < l.n - 1 && Math.hypot(l.s[a] - S0, l.y[a] - Y0) < ahead) a++; while (b > 0 && Math.hypot(l.s[b] - S0, l.y[b] - Y0) < behind) b--;
    const f1 = a > i0 ? Math.atan2(l.y[a] - Y0, Math.max(1e-3, l.s[a] - S0)) : 0, f2 = b > 0 ? Math.atan2(Y0 - l.y[b], Math.max(1e-3, S0 - l.s[b])) : Math.atan2(Y0 - l.y[0], behind);
    const settle = smooth(0, 22, k) * (1 - smooth(l.n - 30, l.n - 1, k)), bend = clamp(-0.72, 0.72, (f2 - f1) / 0.95);
    lie.s = S0; lie.y = Y0; lie.arch = bend * settle; lie.pitch = (f1 * 0.62 + f2 * 0.38 + bend * (0.62 * 0.33 - 0.38 * 0.62)) * settle;
    return lie;
  }
  const put = (f, l, i) => { // that pose, in the tank
    const p = pose(l, f.len, i), c = Math.cos(l.h), s = Math.sin(l.h), o = HOLD * f.len, d = p.s + o - o * Math.cos(p.pitch);
    return [l.x + c * d, p.y - o * Math.sin(p.pitch), l.z + s * d, p.pitch, p.arch];
  };
  const probe = SPINE.map(() => [0, 0, 0, 0]);
  function clear(f, l) { // can it go that way without touching anything?
    const q = pools[0], order = [l.n - 1, l.down + 14, l.down - 6];
    for (let i = 6; i < l.n; i += 6) order.push(i);
    for (const i of order) {
      const [x, y, z, pitch, arch] = put(f, l, i), t = i / 120; chain(f, x, y, z, l.h0 + wrap(l.h - l.h0) * smooth(0, l.off * 0.7, i), pitch, arch, 0, probe);
      for (const p of probe) {
        const r = p[3];
        if (p[1] - r < RIM + 0.06 && toWall(q, p[0], p[2]) < r + 0.10) return false;
        if (toWall(q, p[0], p[2]) < 0.05) return false;
        for (const o of solids) if (!o.pool && toRock(o, p[0], p[1], p[2]) < r + 0.15) return false;
        if (p[1] < -0.3 && toPebbles(0, p[0], p[1], p[2]) < r * 0.75) return false;
        if (p[1] < 0.35) for (const o of koi) if (o !== f && o.pool === 0) { const dx = Math.cos(o.h) * o.v * t, dz = Math.sin(o.h) * o.v * t; for (const b of o.pts) if (Math.hypot(b[0] + dx - p[0], (b[1] - p[1]) * 0.8, b[2] + dz - p[2]) < r + b[3] + 0.10 + 0.30 * t) return false; }
      }
    }
    return true;
  }
  function tryLeap(f) {
    const big = tall ? 0.78 : 1, bold = call ? 1.7 : 0.55, spot = [];
    for (let k = 0; k < 60 && spot.length < (call ? 12 : 6); k++) { // open water within reach, more or less ahead (a startled fish will whip right round)
      const o = sea.open[Math.floor(Math.random() * sea.open.length)]; if (!o) return false;
      const d = Math.hypot(o[0] - f.x, o[1] - f.z), h = Math.atan2(o[1] - f.z, o[0] - f.x); if (d > (tall ? 1.2 : 1.7) && d < (tall ? 3.2 : 4.6) && Math.abs(wrap(h - f.h)) < bold) spot.push([d, h]);
    }
    for (const [d, h] of spot) {
      const up = ((call ? 0.65 : 0.85) + Math.random() * 0.75) * big, trial_ = flight(f, up, 1.6), fast = (1.6 * d) / trial_.s[trial_.n - 1]; if (fast < 0.7 || fast > 3) continue; // as fast as it takes to get there
      const l = Object.assign(flight(f, up, fast), { h, h0: f.h, x: f.x, z: f.z, nose: false, tail: false });
      if (clear(f, l)) { f.leap = l; f.mode = "leap"; f.t = 0; return true; }
    }
    return false;
  }
  function startle(x, z) { call = [x, z, S.t + 5]; }

  function school(dt) {
    X.uLeapA.value = 0;
    // where should they be? in the pool nearest the middle of the window, once there is water in it
    let want = 0; for (let i = 1; i < pools.length; i++) if ((i < 2 ? S.burst > 0.7 : f_[i] > 0.45) && target.z > (i < 2 ? Math.min(4.2, pools[1][1] * 0.32) : (pools[i - 1][1] + pools[i][1]) / 2 - 0.5)) want = i; // they set off down the fall as you do
    if (call && S.t > call[2]) call = null;
    if (!reduced && (S.t > nextLeap || call) && S.tilt < 0.2 && S.veil < 0.3 && !want && !(player && player.busy()) && !koi.some((f) => f.mode !== "swim" || f.pool)) {
      // one fish at a time looks for a way; asked for by a touch, the nearest go first
      const line = call ? [...koi].sort((a, b) => Math.hypot(a.x - call[0], a.z - call[1]) - Math.hypot(b.x - call[0], b.z - call[1])) : koi;
      if (call ? tryLeap(line[0]) || tryLeap(line[1 + (turnOf++ % (line.length - 1))]) || tryLeap(line[1 + (turnOf++ % (line.length - 1))]) : tryLeap(line[turnOf++ % line.length])) { nextLeap = S.t + 2.6 + Math.random() * 3; call = null; }
    }
    for (const f of koi) {
      const ease = (k) => 1 - Math.exp(-dt * k); let pitch = 0, roll = 0, arch = 0, reach = 1, fold = 0.25, hz = 0;
      if (reduced) { const q = pools[want]; if (want) { f.x = q[0] + (f.i / koi.length - 0.42) * q[2] * 1.7; f.z = q[1] + (f.i % 2 ? 1 : -1) * q[3] * 0.62; f.h = 0; f.y = -0.5; } else [f.x, f.z, f.h] = f.home; f.pool = want; }
      else if (f.mode === "leap") {
        const l = f.leap; f.t += dt; const i = f.t * 120, [x, y, z, p, a] = put(f, l, i), k = smooth(0, l.off * 0.7, i), was = f.h;
        // it turns onto its line as it gathers speed
        f.h = l.h0 + wrap(l.h - l.h0) * k; f.x = x; f.y = y; f.z = z; f.pitch = p; f.arch = arch = a; f.w = wrap(f.h - was) / Math.max(dt, 1e-3);
        const air = smooth(l.off - 10, l.off + 20, i) * (1 - smooth(l.down - 4, l.down + 16, i)), vx = i < l.n - 2 ? (l.s[Math.min(l.n - 1, Math.floor(i) + 1)] - l.s[Math.min(l.n - 2, Math.floor(i))]) * 120 : l.vx; f.v = vx;
        reach = mix(1.35, 0.6, air); hz = mix(4.2, 1.6, air); fold = mix(0.75, 0.15, air); roll = 0.16 * Math.sin(f.seed * 40) * Math.sin(Math.PI * clamp(0, 1, (i - l.off) / (l.down - l.off)));
        const pts = chain(f, x, y, z, f.h, p, a, 0), n = pts[0], e = pts[6], c = Math.cos(f.h), s = Math.sin(f.h);
        if (n[1] > 0 !== l.nose) { l.nose = n[1] > 0; l.nose ? splash(n[0], n[2], c, s, 0.45) : crown(n[0], n[2], c, s, clamp(0.7, 1.25, 0.45 + 0.5 * Math.max(...l.y))); }        // the nose goes through first,
        if (e[1] > 0 !== l.tail) { l.tail = e[1] > 0; l.tail ? splash(e[0], e[2], c, s, 0.55) : jet(mix(e[0], n[0], 0.4), mix(e[2], n[2], 0.4), 0.9); }        // the tail follows
        if (e[1] > 0.05 && Math.random() < dt * 40 * (1 - 0.7 * smooth(l.off, l.down, i))) { const b = pts[2 + Math.floor(Math.random() * 5)], up = (l.y[Math.min(l.n - 1, Math.floor(i) + 1)] - l.y[Math.min(l.n - 1, Math.floor(i))]) * 120; fling(b[0], b[1] - b[3], b[2], c * vx * 0.85, up * 0.6, s * vx * 0.85, 0.024 + Math.random() * 0.028); }
        if (y > 0) { const u = U.uSun.value, k = (y - FLOOR) / u.y; X.uLeap.value.set(x - u.x * k, z - u.z * k, c, s); X.uLeapA.value = 1 - smooth(0.5, 0.8, S.tilt); }
        if (i >= l.n - 1) { f.mode = "swim"; f.leap = null; f.w = 0; }
      } else {
        // off to another pool: to the mouth of the ribbon, down it one behind the other, and out at the far end
        if (f.mode === "swim") { if (f.pool === want) f.wait = 0; else if ((f.wait += dt) > 0.05 + f.seed * 0.3 && (f.pool || S.burst > 0.7)) { f.mode = "go"; f.dir = Math.sign(want - f.pool); f.t = 0; } }
        else if (f.mode === "go") {
          if (f.pool === want) f.mode = "swim"; else f.dir = Math.sign(want - f.pool);
        }
        const from = f.dir > 0 ? f.pool : f.pool - 1, rib = ribs[from], room = (z) => !koi.some((o) => o !== f && o.mode === "ride" && (o.dir > 0 ? o.pool : o.pool - 1) === from && Math.abs(o.z - z) < (o.len + f.len) * 0.60);
        if (f.mode === "go") {
          const az = f.dir > 0 ? rib[0] - 0.35 : rib[1] + 0.35, ax = f.dir > 0 ? rib[2] : rib[3], hidden = Math.abs(target.z - f.z) > VIEW * 0.72; f.t += dt; f.goal = [ax, az];
          if (Math.abs(want - f.pool) > 1 || hidden) { // left behind, out of sight: join the others where the water comes into view
            const p = Math.abs(want - f.pool) > 1 ? want - f.dir : f.pool, n = f.dir > 0 ? ribs[p] : ribs[p - 1], z = f.dir > 0 ? clamp(n[0], n[1], target.z - VIEW * 0.7) : clamp(n[0], n[1], target.z + VIEW * 0.7);
            if (!koi.some((o) => o !== f && o.mode === "ride" && Math.abs(o.z - z) < (o.len + f.len) * 0.6)) { f.pool = p; f.mode = "ride"; f.z = z; f.x = along(n, z); f.h = Math.atan2(f.dir, 0); f.y = level(f.x, z) - 0.05; f.v = 4; }
          } else if (Math.hypot(ax - f.x, az - f.z) < 0.55 && room(az)) { f.mode = "ride"; f.v = Math.max(f.v, 3); }
        }
        if (f.mode === "ride") {
          if (f.dir > 0 ? want <= f.pool : want >= f.pool) { f.pool += f.dir; f.dir = -f.dir; } // you turned back, so they do too
          const me = f.dir > 0 ? f.pool : f.pool - 1, n = ribs[me], off = f.dir > 0 ? target.z - f.z : f.z - target.z, pace = off > VIEW * 0.72 ? 13 : f.dir < 0 && target.z < 2 ? 8.5 : off > 2.5 ? 7.5 : 4.6; // hurrying while you are well ahead
          let go = f.v = f.v + (pace - f.v) * ease(pace > 10 ? 20 : 4); go *= dt;
          for (const o of koi) if (o !== f && o.pool !== undefined) { // never closer than nose to tail
            const same = o.mode === "ride" && (o.dir > 0 ? o.pool : o.pool - 1) === me, ahead = f.dir * (o.z - f.z);
            if ((same || (!(f.held > 0.9) && o.mode !== "leap" && Math.abs(o.x - f.x) < 0.75 && ahead < f.len * 1.7)) && ahead > 0) { const gap = ahead - (o.len + f.len) * 0.56; if (gap < go) { go = Math.max(0, gap * 0.5); f.v = Math.max(0.6, f.v * (1 - 6 * dt)); } }
          }
          f.held = go < 0.4 * dt ? (f.held || 0) + dt : Math.max(0, (f.held || 0) - dt * 0.5);
          let z = f.z + f.dir * go; if (f.dir > 0) z = Math.min(z, Math.max(n[0], S.front - f.len * 0.55));
          const end = f.dir > 0 ? n[1] + 0.55 : n[0] - f.len * 0.62, x = along(n, z), was = f.y, slope = (along(n, z + f.dir * 0.15) - along(n, z)) / 0.15, moved = Math.max(1e-4, Math.abs(z - f.z));
          f.t += dt; f.z = z; f.x += (x - f.x) * ease(10); const h = Math.atan2(f.dir, slope), dh = wrap(h - f.h); f.h = wrap(f.h + dh * ease(9)); f.w = clamp(-2, 2, dh * 5);
          // it lies in the shallow water, dives where the pool opens, and swims up the fall when it comes home
          const into = f.dir > 0 ? smooth(n[1] - 0.45, n[1] + 0.35, z) : me ? smooth(n[0] + 0.45, n[0] - 0.35, z) : smooth(n[0] - 0.1, n[0] - 1.0, z), y = mix(level(f.x, z) - 0.06, f.dir > 0 || me ? -0.46 : f.deep, into);
          f.y += (y - f.y) * ease(14); pitch = clamp(-0.8, 0.8, Math.atan2(f.y - was, moved)); reach = 1.35; fold = 0.6; hz = f.v * 0.35;
          if (f.dir * (z - end) > 0) { f.pool += f.dir; f.mode = f.pool === want ? "swim" : "go"; f.t = 0; f.to = null; f.held = 0; f.v = Math.min(f.v, 2.2); if (Math.abs(target.z - z) < VIEW * 0.7) splash(f.x, z, 0, f.dir, 0.3); }
        } else {
          const q = pools[f.pool], home = !f.pool, y = f.y, L = f.len, c = Math.cos(f.h), s = Math.sin(f.h), going = f.mode === "go", open = (x, z) => rib && going && Math.abs(x - (f.dir > 0 ? rib[2] : rib[3])) < 0.62 && (f.dir > 0 ? z > q[1] : z < q[1]);
          // it feels its way: toward where it is going, or wandering; and round whatever is ahead
          if (going) { if (home && (!f.to || f.to[0] !== f.goal[0])) route(f, ...f.goal); else if (!home) f.to = f.goal; f.where = -1; }
          else if (!f.to || f.where !== f.pool || S.t > f.until || Math.hypot(f.to[0] - f.x, f.to[1] - f.z) < 0.45 * L) wander(f);
          const off = wrap(bearing(f) - f.h); let turn = clamp(-3, 3, off * (going ? 2.6 : 1.7)) + (going ? 0 : Math.sin(S.t * 0.83 + f.seed * 71) * 0.22);
          const shy = (nx, nz, d, reachOut, gain) => { const k = 1 - d / reachOut; if (k <= 0) return; const face = c * nx + s * nz; if (face > 0.35) return; const side = c * nz - s * nx; if (Math.abs(side) > 0.12) f.side = Math.sign(side); turn += f.side * Math.min(1.4, k) * gain * (0.65 - face * 0.6); };
          // held up: it changes its mind and goes somewhere else
          const gone = Math.hypot(f.x - (f.px ?? f.x - 1), f.z - (f.pz ?? f.z)) / dt; f.px = f.x; f.pz = f.z;
          f.stuck = gone > 0.2 ? Math.max(0, (f.stuck || 0) - dt * 2) : (f.stuck || 0) + dt;
          if (f.stuck > 0.6 && !(f.back > S.t - 0.8)) { f.back = S.t + 0.8 + Math.random() * 1.1; f.stuck = 0; if (!going) wander(f); } // no room to turn: it paddles backwards out of there
          const backing = f.back > S.t;
          for (const o of koi) if (o !== f && o.mode === "ride" && Math.abs(o.z - f.z) < 5 && Math.hypot(o.x - f.x, o.z - f.z) < 3.4) { // make way for one coming in
            const u = clamp(0, 2.6, (f.x - o.x) * Math.cos(o.h) + (f.z - o.z) * Math.sin(o.h)), dx = f.x - o.x - Math.cos(o.h) * u, dz = f.z - o.z - Math.sin(o.h) * u, d = Math.hypot(dx, dz) || 1, k = 1 - d / 1.1;
            if (k > 0 && !going) { f.x += (dx / d) * k * 0.9 * dt; f.z += (dz / d) * k * 0.9 * dt; turn += clamp(-2.4, 2.4, wrap(Math.atan2(dz, dx) - f.h) * 1.6) * k; } }
          for (const o of koi) if (o !== f && o.pool === f.pool && o.mode !== "ride") {
            if (o.mode === "leap") { const l = o.leap, e = put(o, l, l.down + 20), dx = f.x - e[0], dz = f.z - e[2], d = Math.hypot(dx, dz) || 1; if (o.t * 120 < l.down + 20) shy(dx / d, dz / d, d - L * 0.6, 1.2, 3.0); } // someone is about to come down there
            else for (const b of o.pts) { const nx = f.x + c * L * 0.5 - b[0], nz = f.z + s * L * 0.5 - b[2], d = Math.hypot(nx, nz) || 1; if (d < L * 0.5) shy(nx / d, nz / d, d - 0.12 * L, L * 0.36, 0.9); }
          }
          if (!going && S.t - lure[2] < 2.5) { const dx = lure[0] - f.x, dz = lure[1] - f.z, e = Math.hypot(dx, dz); if (e < 2.6 && e > 0.7) turn += clamp(-0.8, 0.8, wrap(Math.atan2(dz, dx) - f.h)) * 0.9; }
          f.w += (clamp(going ? -3.4 : -1.9, going ? 3.4 : 1.9, turn) - f.w) * ease(going ? 6 : 3.2);
          const stroll = going ? 3.8 : 0.52 + 0.22 * Math.sin(S.t * 0.47 + f.seed * 23) + Math.min(0.3, Math.abs(S.vel) * 0.02), slow = mix(1, 0.42, smooth(0.5, 1.7, Math.abs(off))); // it slows to turn sharply
          f.v += ((backing ? (Math.abs(off) > 1.2 ? -0.3 : 0) : stroll * slow) - f.v) * ease(backing ? 5 : going ? 3 : 1.4);
          if (backing) { const b = f.h + off; f.x += Math.cos(b) * 0.34 * dt; f.z += Math.sin(b) * 0.34 * dt; } // and sideways, on its front fins
          f.h = wrap(f.h + f.w * dt); f.x += Math.cos(f.h) * f.v * dt; f.z += Math.sin(f.h) * f.v * dt;
          // over the pebbles and under the surface (and, in the pools, under the screens)
          let low = -9; for (const b of f.pts) low = Math.max(low, 0.80 * b[3] + 0.03 - (toPebbles(f.pool, b[0], b[1], b[2]) - b[1]));
          // two that meet slide past at different depths, one over the other
          let pass = 0; for (const o of koi) if (o !== f && o.pool === f.pool && o.mode !== "leap" && Math.hypot(o.x - f.x, o.z - f.z) < (o.len + L) * 0.62) pass = o.y > f.y + 0.02 || (Math.abs(o.y - f.y) <= 0.02 && o.i < f.i) ? -0.22 : 0.16;
          const aim = clamp(low, home ? Math.min(-0.26, level(f.x, f.z) - 0.24) : -0.44, (home ? f.deep : -0.50) + pass + 0.07 * Math.sin(S.t * 0.36 + f.seed * 50));
          const vy = (aim - f.y) * 2.4; f.y += vy * (1 - Math.exp(-dt * 2.4)) / 2.4; pitch = clamp(-0.32, 0.32, Math.atan2(vy, Math.max(0.5, f.v)) * 0.8);
          roll = clamp(-0.28, 0.28, f.w * 0.14); reach = clamp(0.4, 1.3, 0.55 + f.v * 0.45); fold = Math.max(clamp(0, 0.7, f.v * 0.45 - 0.1), 0.95 * f.close);
          // and the whole length of it is solid: pushed off whatever it touches, and swung round by it
          f.touch = 0;
          for (let n = 0; n < 3; n++) {
            chain(f, f.x, f.y, f.z, f.h, f.pitch, 0, f.curl); let px = 0, pz = 0, ph = 0, hits = 0;
            const push = (b, nx, nz, d) => { if (d <= 0) return; f.touch = Math.max(f.touch, d); px += nx * d; pz += nz * d; ph += ((b[0] - f.x) * nz - (b[2] - f.z) * nx) * d; hits++; };
            for (const b of f.pts) {
              const w = toWall(q, b[0], b[2]); if (!open(b[0], b[2])) push(b, out[0], out[1], b[3] + 0.10 - w);
              for (const o of solids) if (o.pool === f.pool) { const e = toRock(o, b[0], b[1], b[2]); push(b, out[0], out[1], b[3] + (tall ? 0.07 : 0.11) - e); }
              for (const o of koi) if (o !== f && (o.pool === f.pool || o.mode === "ride") && Math.hypot(o.x - f.x, o.z - f.z) < (o.len + L) * 0.7) { const mine = o.mode === "swim" || o.mode === "go" ? 0.5 : 1; for (const a of o.pts) { const dx = b[0] - a[0], dz = b[2] - a[2], d = Math.hypot(dx, dz) || 1e-3; const R = b[3] + a[3] + 0.12, dy = b[1] - a[1]; if (Math.abs(dy) < R) push(b, dx / d, dz / d, (Math.sqrt(R * R - dy * dy) - d) * mine); } }
            }
            if (!hits) break;
            const k = Math.min(0.9 / Math.sqrt(hits), (2.6 * dt) / (Math.hypot(px, pz) || 1)); f.x += px * k; f.z += pz * k; f.h = wrap(f.h + clamp(-0.05, 0.05, (ph * k) / (0.14 * L * L)));
          }
          let near = 9; for (const b of f.pts.slice(1, 4)) { near = Math.min(near, toWall(q, b[0], b[2])); for (const o of solids) if (o.pool === f.pool) near = Math.min(near, toRock(o, b[0], b[1], b[2])); }
          f.close += (1 - smooth(0.18 * L, 0.30 * L, near) - f.close) * ease(6); // it folds its fins to slip through a gap
        }
      }
      if (f.mode !== "leap") { f.pitch += (pitch - f.pitch) * ease(6); f.arch += (arch - f.arch) * ease(9); }
      f.roll += (roll - f.roll) * ease(5); f.reach += (reach - f.reach) * ease(6); f.curl += (clamp(-0.7, 0.7, f.w * 0.32) - f.curl) * ease(6);
      if (!reduced) f.beat += dt * (hz ? hz * 6.28 * 0.55 : 2.6 + Math.abs(f.v) * 5.2);
      f.own.uSwim.value.set(f.beat, f.reach, f.curl, f.arch); f.own.uPaddle.value.set(f.mode === "swim" ? 0.12 : 0.4, fold);
      chain(f, f.x, f.y, f.z, f.h, f.pitch, f.arch, f.curl);
      f.g.position.set(f.x, f.y, f.z); f.g.rotation.set(f.roll, -f.h, f.pitch);
      const sweep = Math.sin(f.beat) > 0 ? 1 : -1; // each sweep of the tail shows faintly above it: more the faster it swims, less the deeper it is
      if (sweep !== f.sweep) { f.sweep = sweep; const e = f.pts[6]; if (f.mode !== "leap" && e[1] < 0 && Math.abs(f.z - target.z) < VIEW * 0.7) drop(e[0] - Math.sin(f.h) * sweep * 0.06, e[2] + Math.cos(f.h) * sweep * 0.06, 0.24, 0.016 * Math.exp(e[1] / 0.30) * clamp(0.3, 1.6, Math.abs(f.v) + Math.abs(f.w) * 0.35)); }
      f.g.visible = Math.abs(f.z - target.z) < VIEW * 1.3;
    }
  }
  // for tuning: let them live for a while without drawing, and report how deep any of them ever got into anything
  function trial(seconds, dt = 1 / 60) {
    const r = { leaps: 0, tops: [], swim: { wall: 0, rock: 0, fish: 0 }, leap: { wall: 0, rock: 0, fish: 0, bed: 0 }, frames: 0, bad: 0, still: 0, jerk: 0 }, was = koi.map((f) => ({ x: f.x, y: f.y, z: f.z, m: f.mode })), mark = koi.map((f) => [f.x, f.z]);
    for (let n = 0; n < seconds / dt; n++) {
      S.t += dt; if (player) player.nudge(dt); school(dt); drops.length = 0;
      koi.forEach((f, i) => {
        const w = was[i], k = f.mode === "leap" ? "leap" : "swim", o = r[k]; let deep = 0;
        if (k === "leap") { if (w.m !== "leap") { r.leaps++; r.tops.push(0); } r.tops[r.tops.length - 1] = Math.max(r.tops[r.tops.length - 1], +f.y.toFixed(2)); }
        r.jerk = Math.max(r.jerk, k === "swim" ? Math.hypot(f.x - w.x, f.y - w.y, f.z - w.z) / dt : 0); was[i] = { x: f.x, y: f.y, z: f.z, m: f.mode };
        if (f.pool || f.mode === "ride") return;
        f.pts.forEach((b, j) => {
          const R = SPINE[j][1] * f.len; if (b[1] - R < RIM) { const e = R - toWall(pools[0], b[0], b[2]); o.wall = Math.max(o.wall, e); deep = Math.max(deep, e); }
          for (const q of solids) if (!q.pool) { const e = R - toRock(q, b[0], b[1], b[2]); o.rock = Math.max(o.rock, e); deep = Math.max(deep, e); }
          if (o.bed !== undefined) o.bed = Math.max(o.bed, R - toPebbles(0, b[0], b[1], b[2]));
          for (const g of koi) if (g.i !== f.i && !g.pool) g.pts.forEach((a, m) => { const e = R + SPINE[m][1] * g.len - Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); o.fish = Math.max(o.fish, e); deep = Math.max(deep, e); });
        });
        r.frames++; if (deep > 0.03) r.bad++;
        if (n % 300 === 299) { if (Math.hypot(f.x - mark[i][0], f.z - mark[i][1]) < 0.4) r.still++; mark[i] = [f.x, f.z]; }
      });
    }
    for (const k of ["swim", "leap"]) for (const j in r[k]) r[k][j] = +r[k][j].toFixed(3); r.jerk = +r.jerk.toFixed(2);
    return r;
  }

  /* ------------------------------------------------------------------------
     What never moves is not drawn over and over.
     · The ground of every pool below the tank is only ever seen from above, so it
       is painted once, behind the loading screen, onto a sheet that keeps its
       heights (a stone still slides past the one behind it as you scroll).
     · The tank can be turned, so there the ground and the stones are kept as you
       see them, and used again until the view moves.
     Koi, screens, petals, light and shadows are drawn live on top of either one.
     ------------------------------------------------------------------------ */
  const opts = { paint: true, reuse: true }, floats = !!gl.getExtension("EXT_color_buffer_float");
  const lean = floats ? { format: THREE.RGBFormat, type: HF, internalFormat: "R11F_G11F_B10F" } : { type: HF }, plain = { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
  const L = { uField: U.uField, uCaustic: U.uCaustic, uMoving: { value: null }, uShadowM: { value: sun.shadow.matrix }, uShadeK: { value: 1 }, uMapSize: { value: small ? 1024 : 2048 } };
  const dot = new THREE.WebGLRenderTarget(1, 1), blind = new THREE.PerspectiveCamera(1, 1, 0.1, 0.2); blind.position.y = 900; blind.lookAt(0, 1000, 0.1); blind.updateMatrixWorld();
  let stillMap = null, stillDue = true;
  function aim(mid, deep = 9) { // where the sun's shadows are looked at from
    sun.target.position.set(0, -0.5, mid); sun.position.copy(sun.target.position).addScaledVector(U.uSun.value, 24); sun.target.updateMatrixWorld(); sun.updateMatrixWorld();
    const c = sun.shadow.camera, r = Math.max(wide / 2 + 1.5, 9);
    c.left = -r; c.right = r; c.top = deep; c.bottom = -deep; c.near = 8; c.far = 40; c.updateProjectionMatrix();
  }
  function shade(pool = 0) { // the shadows of still things: the stones, and the ground of one pool
    const cast = [], seen = [], live = sun.shadow.map, all = [...beds, ...heroes];
    scene.traverse((o) => { if (o.castShadow && !o.isLight) { cast.push(o); o.castShadow = false; } });
    for (const o of all) { seen.push(o.visible); const q = o.userData.pool || 0, here = heroes.includes(o) || q === pool || (!opts.paint && !pool); if (here) o.visible = true; o.castShadow = here && o.userData.casts; }
    sun.shadow.map = stillMap; renderer.shadowMap.needsUpdate = true; U.uStill.value = null;
    renderer.setRenderTarget(dot); renderer.render(scene, blind);
    stillMap = sun.shadow.map; U.uStill.value = stillMap.texture; sun.shadow.map = live;
    all.forEach((o, i) => { o.visible = seen[i]; o.castShadow = false; }); cast.forEach((o) => { o.castShadow = true; });
    renderer.shadowMap.needsUpdate = true;
  }
  const only = (keep_, f) => { const was = []; for (const o of scene.children) { was.push([o, o.visible]); if (!o.isLight) o.visible = keep_(o); } f(); was.forEach(([o, v]) => { o.visible = v; }); };

  const sheets = (() => {
    const TILE_ = 1024, top = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 30), list = []; let due = false, queue = [], easel = null, key = "", ground_ = null;
    const lift = shader(`varying vec2 vU; uniform sampler2D uFrom; uniform vec2 uPart; void main(){ gl_FragColor = texture2D(uFrom, vec2(vU.x*uPart.x, 1. - (1. - vU.y)*uPart.y)); }`, { uFrom: { value: null }, uPart: { value: new V2(1, 1) } });
    const look_ = (s) => new THREE.ShaderMaterial({
      uniforms: { ...L, uPool: U.uPool, uRib: U.uRib, uFill: U.uFill, uFront: U.uFront, uDrift: U.uDrift, uGap: U.uGap, uLow: U.uLow, uSettle: U.uSettle, uClip: U.uClip, uA: { value: s.a.texture }, uB: { value: s.b.texture }, uHigh: { value: s.h.texture }, uSheet: { value: new V2(s.x, s.z) }, uSunK: { value: new V3(1, 1, 1) } },
      vertexShader: `varying vec3 vW; varying vec2 vT; uniform sampler2D uHigh; uniform vec2 uSheet; void main(){ vT = uv; vec2 h = textureLod(uHigh, uv, 0.).rg; vW = vec3(uSheet.x + position.x, h.g > .3 ? h.r/h.g : -.9, uSheet.y + position.z); gl_Position = projectionMatrix*viewMatrix*vec4(vW, 1.); }`,
      fragmentShader: `varying vec3 vW; varying vec2 vT; uniform sampler2D uA, uB, uHigh, uCaustic; uniform vec4 uField; uniform vec3 uSunK; uniform float uClip; ${REGION} ${AGAIN}
        void main(){ if (uClip > .5 && vW.y < -.09) discard; vec2 h = texture2D(uHigh, vT).rg; if (h.g < .5 || region(vW.xz).x > -.015) discard; vec4 b = texture2D(uB, vT); b.rgb *= uSunK; gl_FragColor = vec4(again(texture2D(uA, vT).rgb, b, vec3(vW.x, h.r/h.g, vW.z)), 1.); }`,
    });
    const drop_ = () => { for (const s of list) { scene.remove(s.mesh); s.mesh.geometry.dispose(); s.mesh.material.dispose(); s.a.dispose(); s.b.dispose(); s.h.dispose(); } list.length = 0; };
    function measure() { // a sheet for each pool, a little finer than the screen
      const px = (Math.min(window.devicePixelRatio || 1, 2, Math.sqrt((small ? 1.5e6 : 3.4e6) / (W * H))) * H * 1.2) / VIEW, now = JSON.stringify([pools.slice(1), Math.round(px)]);
      if (now === key && ground_ === beds) return; key = now; ground_ = beds; due = true; drop_(); if (!opts.paint) return;
      pools.slice(1).forEach(([x, z, hw, hh], i) => {
        const most = Math.min(4096, renderer.capabilities.maxTextureSize), w = Math.min(most, Math.ceil(hw * 2 * px)), h = Math.min(most, Math.ceil(hh * 2 * px)), fine = { depthBuffer: false, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true };
        const s = { n: i + 1, x, z, hw, hh, w, h, a: new THREE.WebGLRenderTarget(w, h, { ...lean, ...fine }), b: new THREE.WebGLRenderTarget(w, h, { type: HF, ...fine }), h: new THREE.WebGLRenderTarget(w >> 1, h >> 1, { ...plain, format: THREE.RGFormat, type: HF }), sun: new V3(1, 1, 1) };
        s.a.texture.anisotropy = s.b.texture.anisotropy = 4;
        const step_ = small ? 0.09 : 0.055, gx = Math.ceil((hw * 2) / step_), gz = Math.ceil((hh * 2) / step_), pos = [], uv = [], idx = [];
        for (let j = 0; j <= gz; j++) for (let k = 0; k <= gx; k++) { pos.push(mix(-hw, hw, k / gx), 0, mix(-hh, hh, j / gz)); uv.push(k / gx, 1 - j / gz); if (k < gx && j < gz) { const q = j * (gx + 1) + k; idx.push(q, q + gx + 1, q + 1, q + 1, q + gx + 1, q + gx + 2); } }
        const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
        s.mesh = new THREE.Mesh(g, look_(s)); s.mesh.frustumCulled = false; s.mesh.visible = false; s.box = new THREE.Box3(new V3(x - hw, -2, z - hh), new V3(x + hw, 0.2, z + hh)); scene.add(s.mesh); list.push(s);
      });
    }
    const sunNow = () => new V3(sun.color.r, sun.color.g, sun.color.b).multiplyScalar(sun.intensity);
    function paint(s, all = true) { // all: everything; otherwise only what the time of day changes
      easel = easel || new THREE.WebGLRenderTarget(TILE_, TILE_, { type: HF, samples: 4, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
      const clip = U.uClip.value; aim(s.z, Math.max(9, s.hh + 2)); if (all) shade(s.n);
      top.left = -s.hw; top.right = s.hw; top.top = s.hh; top.bottom = -s.hh; top.position.set(s.x, 10, s.z); top.up.set(0, 0, -1); top.lookAt(s.x, 0, s.z); top.updateMatrixWorld();
      U.uPaint.value = 1; U.uClip.value = 0;
      for (const [bake, to] of all ? [[1, s.a], [2, s.b], [3, s.h]] : [[1, s.a]]) {
        U.uBake.value = bake; const mips = to.texture.generateMipmaps; to.texture.generateMipmaps = false;
        const w = to.width, h = to.height; for (let y = 0; y < h; y += TILE_) for (let x = 0; x < w; x += TILE_) {
          const cw = Math.min(TILE_, w - x), ch = Math.min(TILE_, h - y); if (mips && x + TILE_ >= w && y + TILE_ >= h) to.texture.generateMipmaps = true;
          top.setViewOffset(w, h, x, y, TILE_, TILE_);
          only((o) => beds.includes(o) && o.userData.pool === s.n, () => { renderer.setRenderTarget(easel); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(scene, top); });
          lift.uniforms.uFrom.value = easel.texture; lift.uniforms.uPart.value.set(cw / TILE_, ch / TILE_); to.viewport.set(x, h - y - ch, cw, ch); pass(lift, to);
        }
        to.texture.generateMipmaps = mips;
      }
      U.uBake.value = U.uPaint.value = 0; U.uClip.value = clip; if (all) s.sun.copy(sunNow()); s.mesh.material.uniforms.uSunK.value.copy(sunNow()).divide(s.sun);
      shadowAt = 1e9; stillDue = true; tank.stale();
    }
    return {
      list, measure,
      all: () => { if (!due) return; due = false; queue = []; list.forEach((s) => paint(s)); if (easel) easel.dispose(); easel = null; },
      relight: () => { queue = list.map((s) => s).sort((a, b) => Math.abs(a.z - target.z) - Math.abs(b.z - target.z)); }, // day has turned to night: the nearest first, one a frame
      next: () => { if (!queue.length) return false; paint(queue.shift(), false); if (!queue.length) { easel.dispose(); easel = null; } return true; },
    };
  })();

  // the tank as you see it: steady light (with depth), and sunlight, for the picture from here and the one looking down
  const tank = (() => {
    const lay = shader(`varying vec2 vU; uniform sampler2D uFrom, uDeep; void main(){ gl_FragColor = texture2D(uFrom, vU); gl_FragDepth = texture2D(uDeep, vU).r; }`, { uFrom: { value: null }, uDeep: { value: null } }, { depthTest: true, depthFunc: THREE.AlwaysDepth, depthWrite: true });
    const replay = new THREE.Mesh(quad.geometry, new THREE.ShaderMaterial({ vertexShader: QUAD_VS, uniforms: { ...L, uA: { value: null }, uB: { value: null }, uDeep: { value: null }, uInv: { value: new M4() } }, depthTest: true, depthFunc: THREE.AlwaysDepth, depthWrite: true,
      fragmentShader: `varying vec2 vU; uniform sampler2D uA, uB, uDeep, uCaustic; uniform vec4 uField; uniform mat4 uInv; ${AGAIN}
        void main(){ float d = texture2D(uDeep, vU).r; if (d >= .99999) discard; vec4 p = uInv*vec4(vec3(vU, d)*2. - 1., 1.); gl_FragDepth = d; gl_FragColor = vec4(again(texture2D(uA, vU).rgb, texture2D(uB, vU), p.xyz/p.w), 1.); }` }));
    replay.frustumCulled = false; replay.renderOrder = -1e6; replay.visible = false; scene.add(replay);
    const at = new M4(), was = new M4(), a_ = new V3(), b_ = new V3(); let at_ = 0, ready_ = false, calm = 0, hot = 0;
    const glow = () => heroes.reduce((t, m, i) => t + m.userData.own.uHot.value * (i + 1), 0);
    const moved = (m, n) => { const [cx, cz, hw, hh] = pools[0]; let most = 0; for (let i = 0; i < 4; i++) { a_.set(cx + (i & 1 ? hw : -hw), i & 2 ? -1 : 0, cz + (i & 2 ? hh : -hh)); b_.copy(a_).applyMatrix4(n); a_.applyMatrix4(m); most = Math.max(most, Math.abs(a_.x - b_.x) * W, Math.abs(a_.y - b_.y) * H); } return most / 2; }; // in window pixels
    const isStill = (o) => !!o.userData.still;
    function fill(kit, n) { // one of the four pictures, or a band of it
      const bands = kit.bands, k = n >> 0, which = Math.floor(k / bands), band = k % bands, deep = which > 1, rt = deep ? kit.well : kit.under, to = kit.keep[which], c = deep ? deepCam : cam, y0 = Math.floor((rt.height * band) / bands), y1 = Math.floor((rt.height * (band + 1)) / bands);
      if (deep) { lookFrom(); if (rt === well) X.uWellOn.value = 0; } // drawn over the picture that is on show: it has to be made again before this frame is seen
      U.uBake.value = (which % 2) + 1; U.uClip.value = deep ? -1 : 0;
      rt.scissorTest = to.scissorTest = true; rt.scissor.set(0, y0, rt.width, y1 - y0); to.scissor.set(0, y0, rt.width, y1 - y0);
      const due = renderer.shadowMap.needsUpdate; renderer.shadowMap.needsUpdate = false; // not now: with the koi and the player hidden, their shadows would go too
      only(isStill, () => { heroes.forEach((m) => { m.visible = true; }); cull(c); renderer.setRenderTarget(rt); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(scene, c); });
      renderer.shadowMap.needsUpdate = due; U.uBake.value = U.uClip.value = 0;
      lay.uniforms.uFrom.value = rt.texture; lay.uniforms.uDeep.value = rt.depthTexture; pass(lay, to);
      rt.scissorTest = to.scissorTest = false;
      return n + 1 >= bands * 4;
    }
    return {
      stale: () => { ready_ = false; at_ = 0; calm = 0; },
      ready: () => ready_,
      // is what we kept still what you would see? if not, and nothing is moving, keep it anew, a piece a frame
      check: (inside) => {
        const still = moved(was, VPm) < 0.04; was.copy(VPm);
        if (!opts.reuse || !inside || S.burst > 0 || S.held) { ready_ = false; at_ = 0; calm = 0; return false; }
        const same = moved(at, VPm) < 0.3 && Math.abs(hot - glow()) < 0.01;
        if (ready_ && same) return true;
        if (ready_ || !same) { ready_ = false; at_ = 0; }
        calm = still ? calm + 1 : 0; if (calm < 5) return false;
        if (!at_) { at.copy(VPm); hot = glow(); }
        ready_ = fill(kits.still, at_++); return false;
      },
      now: () => { tank.stale(); at.copy(VPm); hot = glow(); for (let n = 0; !fill(kits.still, n); n++); ready_ = true; was.copy(VPm); }, // all of it at once: only behind the loading screen
      through: (c, deep, f) => { // draw the scene with the kept part put back
        const k = kits.still.keep, u = replay.material.uniforms, hid = []; u.uA.value = k[deep ? 2 : 0].texture; u.uB.value = k[deep ? 3 : 1].texture; u.uDeep.value = k[deep ? 2 : 0].depthTexture; u.uInv.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse).invert();
        for (const o of scene.children) if (isStill(o) && o.visible) { hid.push(o); o.visible = false; }
        replay.visible = true; f(); replay.visible = false; hid.forEach((o) => { o.visible = true; });
      },
    };
  })();

  // when it has to be drawn smaller than the screen: enlarged along smooth curves, crisped, and never beyond what was there
  const crisp = shader(`varying vec2 vU; uniform sampler2D uFrom; uniform vec2 uSize; vec3 T(float x, float y){ return texture2D(uFrom, vec2(x, y)).rgb; }
    void main(){ vec2 p = vU*uSize, c = floor(p - .5) + .5, f = p - c;
      vec2 w0 = f*(-.5 + f*(1. - .5*f)), w1 = 1. + f*f*(-2.5 + 1.5*f), w2 = f*(.5 + f*(2. - 1.5*f)), w3 = f*f*(-.5 + .5*f), wm = w1 + w2, a = (c - 1.)/uSize, m = (c + w2/wm)/uSize, d = (c + 2.)/uSize;
      vec3 n = T(m.x, a.y), w = T(a.x, m.y), o = T(m.x, m.y), e = T(d.x, m.y), s = T(m.x, d.y); vec4 k = vec4(wm.x*w0.y, w0.x*wm.y, w3.x*wm.y, wm.x*w3.y); float q = wm.x*wm.y;
      vec3 col = (n*k.x + w*k.y + o*q + e*k.z + s*k.w)/(k.x + k.y + k.z + k.w + q);
      vec3 lo = min(o, min(min(n, w), min(e, s))), hi = max(o, max(max(n, w), max(e, s))), room = min(lo, 1. - hi)/max(hi, .004); // the plainer the spot, the harder it can be crisped
      col += (col - (n + w + e + s)*.25)*.55*sqrt(clamp(room, 0., 1.));
      gl_FragColor = vec4(clamp(col, lo, hi), 1.); }`, { uFrom: { value: null }, uSize: { value: new V2(1, 1) } });

  /* ------------------------------------------------------------------------
     Fitting it to the page
     ------------------------------------------------------------------------ */
  let kits = null, kit_ = null, full_ = [1, 1], clear_ = 1; // clear_: how sharp the picture is with the tank at rest, or out of sight (scale: while it moves)
  function kit(size) { // everything a frame is drawn into, at one size
    const w = Math.round(full_[0] * size), h = Math.round(full_[1] * size), soft = { type: HF, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    const wq = Math.min(w, Math.round((HERO[tall ? "tall" : "wide"].pool[2] * 1.4 * h) / VIEW)), [, , phw, phh] = HERO[tall ? "tall" : "wide"].pool, wh = Math.round(wq * (phh / phw) * (tall ? 0.8486 : 0.8833)); // about as sharp as the tank is on the screen
    return {
      w, h, bands: 1,
      under: new THREE.WebGLRenderTarget(w, h, { ...soft, samples: 4, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) }),
      image: new THREE.WebGLRenderTarget(w >> 1, h >> 1, soft),
      well: new THREE.WebGLRenderTarget(wq, wh, { ...soft, samples: 2, depthTexture: new THREE.DepthTexture(wq, wh, THREE.UnsignedIntType) }),
      out: w === full_[0] ? null : new THREE.WebGLRenderTarget(w, h, { type: THREE.UnsignedByteType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false }),
    };
  }
  function keeping(k) { // and room for what is kept of the tank
    const one = (rt) => [new THREE.WebGLRenderTarget(rt.width, rt.height, { ...lean, ...plain, depthBuffer: true, depthTexture: new THREE.DepthTexture(rt.width, rt.height, THREE.UnsignedIntType) }), new THREE.WebGLRenderTarget(rt.width, rt.height, { type: HF, ...plain })];
    k.keep = [...one(k.under), ...one(k.well)]; k.bands = scale < 1 ? 3 : 1;
  }
  const scrap = (k) => [k.under, k.image, k.well, k.out, ...(k.keep || [])].forEach((t) => { if (t) { if (t.depthTexture) t.depthTexture.dispose(); t.dispose(); } });
  function use(k) {
    if (kit_ === k) return; kit_ = k; under = k.under; image = k.image; well = k.well; X.uWellOn.value = 0;
    X.uWell.value = well.texture; X.uWellDeep.value = well.depthTexture;
    X.uScene.value = under.texture; X.uDepth.value = under.depthTexture; X.uMirror.value = image.texture; X.uRes.value.set(k.w, k.h); G.uDepth.value = under.depthTexture; G.uRes.value.set(k.w, k.h);
  }
  function resize(full = true) {
    W = window.innerWidth; H = canvas.clientHeight || window.innerHeight; K = H / VIEW;
    tall = W / H < 0.85; wide = W / K;
    const dpr = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt((small ? 1.5e6 : 3.4e6) / (W * H)));
    full_ = [Math.round(W * dpr), Math.round(H * dpr)]; renderer.setPixelRatio(1); renderer.setSize(full_[0], full_[1], false);
    if (kits) new Set([kits.move, kits.still]).forEach(scrap);
    const move = kit(scale); kits = { move, still: clear_ > scale + 0.01 ? kit(clear_) : move }; // two sizes: one it can keep up while the view moves, one for when it rests
    keeping(kits.still); tank.stale(); use(move);
    cam.aspect = mirror.aspect = W / H; cam.updateProjectionMatrix(); mirror.updateProjectionMatrix();
    if (!full) return;
    U.uField.value.z = wide * 1.24 + 1; U.uField.value.w = 17.5;
    const across = Math.round(Math.sqrt(((small ? 7e4 : 1.46e5) * U.uField.value.z) / 17.5) / 8) * 8;
    if (Math.abs(across / RIP[0] - 1) > 0.05) { RIP[0] = across; RIP[1] = Math.round((small ? 7e4 : 1.46e5) / across); rip.forEach((r) => r.setSize(...RIP)); ripM.uniforms.uTexel.value.set(1 / RIP[0], 1 / RIP[1]); }
    for (const p of phones) {
      const r = p.rect();
      p.x = (r.x + r.w / 2 - W / 2) / K; p.z = (r.y + r.h / 2 - H / 2) / K;
      const pw = r.w / K, ph = r.h / K;
      if (Math.abs(pw - p.w) > 0.004) {
        p.w = pw; p.h = ph; p.g.clear();
        const paper = p.kind === "print", film = p.kind === "film", edge = paper ? 0.075 : film ? 0.05 : pw * 0.03; // a sheet of paper with a white border, a slate with a film on it, or a phone
        const b = new THREE.Mesh(paper ? roundedBox(pw, ph, 0.022, 0.012, 0.005) : roundedBox(pw, ph, film ? 0.09 : 0.13, film ? 0.09 : pw * 0.145, film ? 0.02 : 0.03), paper ? paperM : bodyM);
        const f = new THREE.Mesh(roundedFace(pw - edge * 2, ph - edge * 2, paper ? 0.004 : film ? 0.05 : pw * 0.118), p.mat);
        if (paper) { const was = pw / ph, now = (pw - edge * 2) / (ph - edge * 2), u = f.geometry.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, 0.5 + (u.getX(i) - 0.5) * Math.min(1, now / was), 0.5 + (u.getY(i) - 0.5) * Math.min(1, was / now)); } // cropped by the border, never squashed
        b.castShadow = true; f.position.z = 0.0035;
        p.g.add(b, f); p.g.traverse((o) => o.layers.enable(1));
      }
    }
    course();
    shadowAt = 1e9; if (painted) { sheets.all(); step(0); }
  }

  /* ------------------------------------------------------------------------
     The clock
     ------------------------------------------------------------------------ */
  const S = { t: 0, veil: 1, tilt: 0, front: -99, on: true, last: window.scrollY, vel: 0, px: 0, py: 0, x: 0, y: 0, yaw: 0, pitch: 0, spin: 0, nod: 0, held: false, loose: 1, crack: 0, burst: 0 };
  let painted = false, reused = false, light = false;
  const f_ = Array(POOLS).fill(0); // how full each pool is
  let shadowAt = 1e9, cur = 0, wasAt = new V2(), slow = 0, climbs = 0, busy = 0, beat = 0, rehearsing = false, best = 1, rate = 1 / 60, halve = false, odd = false, held = 0, spilled = false, climbed = -99;
  const target = new V3(), ray = new V3();
  function look(c, p, yaw, flip) {
    const s = Math.sin(p), k = Math.cos(p), a = Math.sin(yaw), b = Math.cos(yaw), near = player ? smooth(0, 1, player.D.near) * (1 - S.tilt) : 0, o = near ? player.focus() : target, D = DIST * mix(1, near ? player.zoom() : 1, near); // closer, while there is a record to choose
    const x = target.x + o.x * near, y = flip * o.y * near, z = target.z + (near ? o.z * near : 0);
    c.position.set(x + D * k * a, y + flip * D * s, z + D * k * b);
    c.up.set(-s * a, flip * k, -s * b); c.lookAt(x, y, z); c.updateMatrixWorld();
  }
  const VPm = new M4(), sight = new THREE.Frustum();
  const seenFrom = new M4();
  function cull(c = cam) { // beds out of sight, or still dry, aren't drawn. Nor is ground that has been painted: its sheet is
    sight.setFromProjectionMatrix(seenFrom.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse));
    const wet = (pool, box) => (!pool || U.uFill.value[pool] > 0) && sight.intersectsBox(box), flat_ = opts.paint && painted;
    for (const b of beds) { const { pool, box } = b.userData || {}; if (box) b.visible = !(flat_ && pool) && wet(pool, box); }
    for (const s of sheets.list) s.mesh.visible = flat_ && wet(s.n, s.box);
  }
  function place() {
    if (!env.onPlace) return;
    const v = new V3(), right = new V3().setFromMatrixColumn(cam.matrixWorld, 0), at = (p) => { v.copy(p).project(cam); return [((v.x + 1) / 2) * W, ((1 - v.y) / 2) * H]; };
    env.onPlace(heroes.map((m) => {
      const r = m.scale.x, p = m.position.clone(); p.y = r * 0.3;
      const c = at(p), e = at(p.addScaledVector(right, r * 1.15));
      return { x: c[0], y: c[1], r: Math.hypot(e[0] - c[0], e[1] - c[1]) };
    }));
    if (player && S.tilt < 0.3) player.place(at, W, H);
  }
  function hit(cx, cy) { // a point in the window → a point on the water
    ray.set((cx / W) * 2 - 1, 1 - (cy / H) * 2, 0.5).unproject(cam).sub(cam.position);
    if (ray.y > -0.01) return null;
    const t = -cam.position.y / ray.y;
    return [cam.position.x + ray.x * t, cam.position.z + ray.z * t];
  }
  function step(real) {
    const dt = Math.min(real, 0.05), sy = window.scrollY, ease = (k) => 1 - Math.exp(-dt * k);
    S.t += dt;
    S.vel += ((sy - S.last) / K / Math.max(real, 0.004) - S.vel) * ease(6); S.last = sy;
    // the first few turns of the wheel crack the glass; then it gives way, and only then does the view begin to tip
    const p = clamp(0, 1, sy / (H * 0.92)), tip = clamp(0, 1, (p - 0.17) / 0.83), broke = p > 0.115;
    S.tilt = reduced ? (p > 0.25 ? 1 : 0) : tip * tip * (3 - 2 * tip);
    S.loose = reduced ? 1 - S.tilt : S.loose + (1 - smooth(0.0, 0.14, p) - S.loose) * ease(5);
    if (!S.held) { S.yaw += S.spin * dt; S.spin *= Math.exp(-dt * 2.6); S.pitch += S.nod * dt; S.nod *= Math.exp(-dt * 4); if (Math.abs(S.spin) < 0.003) S.spin = 0; if (Math.abs(S.nod) < 0.003) S.nod = 0; }
    S.pitch = clamp(0.2 - PITCH(), 1.42 - PITCH(), S.pitch);
    S.crack = reduced ? +broke : smooth(0.008, 0.10, p);
    if (broke !== spilled) { spilled = broke; if (env.onSpill) env.onSpill(broke); }
    if (broke && S.burst === 0 && !reduced) burstOut();
    // the wall only closes again once every koi is home
    let away = -99; if (!reduced) for (const f of koi) if (f.pool || f.mode === "ride") away = Math.max(away, Math.min(f.z, target.z + VIEW * 0.72));
    S.burst = reduced ? (broke ? 2.6 : 0) : clamp(0, 2.6, S.burst + (broke || away > -99 ? dt : -dt * 2.4)); if (S.burst > 0) S.crack = 1;
    U.uGap.value.set(GAP.x, GAP.half, GAP.z, smooth(0.06, 0.5, S.burst)); U.uSettle.value = smooth(0.7, 2.3, S.burst); U.uLow.value = 1 - smooth(0.08, 0.75, S.tilt);
    if (env.onTilt) env.onTilt(S.tilt);
    if (!reduced) { S.x += (S.px - S.x) * ease(2); S.y += (S.py - S.y) * ease(2); if (Math.abs(S.px - S.x) < 0.008) S.x = S.px; if (Math.abs(S.py - S.y) < 0.012) S.y = S.py; } // (and come to rest: a hair's breadth)
    target.set(0, 0, sy / K);

    // the water: still at first; tipping the view lets it go, and scrolling hurries it
    const pour = Math.max(smooth(0.02, 0.5, S.tilt), 0.85 * U.uGap.value.w);
    // how far down the page it has run: always a little ahead of you, and never faster than water would
    const lip = GAP.z, goal = S.burst > 0.08 ? Math.max(broke ? -99 : away + 1.2, lip + 2.2, target.z + (tall ? 3.6 : 2.9) - (1 - S.tilt) * 4.5) : lip - 0.6, pace = (Math.abs(goal - S.front) * 3.2 + 1.2) * dt;
    S.front = reduced || S.front < -50 ? goal : S.front + clamp(-pace * 1.6, pace, goal - S.front);
    U.uFront.value = S.front; if (!reduced) U.uDrift.value += dt * 1.6;
    pools.forEach((q, i) => { if (i) { const size = Math.hypot(q[2] + Math.abs(ribs[i - 1][3]), q[3] * 3) * 1.25; U.uFill.value[i] = size * clamp(0, 1, (S.front - ribs[i - 1][1] + 0.1) / 3.4); f_[i] = clamp(0, 1, (S.front - ribs[i - 1][1]) / 3.4); } });
    U.uPour.value = mix(0.1, 1, pour) * (1 + Math.min(0.5, Math.abs(S.vel) * 0.03));
    if (!reduced) { U.uTime.value = S.t; U.uRun.value += dt * (0.10 + 0.26 * pour + Math.min(0.9, Math.abs(S.vel) * 0.05)); }

    // the patch of live ripples travels with the view, one whole texel at a time
    const F = U.uField.value, cx = F.z / RIP[0], cz = F.w / RIP[1], ax = 0, az = Math.round((target.z - mix(2.6, 0, S.tilt)) / cz) * cz;
    ripM.uniforms.uSize.value.set(F.z, F.w); ripM.uniforms.uAt.value.set(ax, az);
    if (dt > 0 || F.y !== az || F.x !== ax) {
      const t = Math.min(dt, 1 / 30), most = 0.62 / Math.max(t, 1e-4); // rings spread at about a metre a second
      ripM.uniforms.uPace.value.set(Math.min(most, RIP[0] / F.z), Math.min(most, RIP[1] / F.w), t);
      ripM.uniforms.uMove.value.set((ax - wasAt.x) / F.z, (az - wasAt.y) / F.w);
      ripM.uniforms.uDrop.value.forEach((d) => { const i = drops.findIndex((q) => q[4] <= S.t); i < 0 ? d.set(0, 0, 1, 0) : d.set(...drops.splice(i, 1)[0].slice(0, 4)); });
      ripM.uniforms.uWas.value = rip[cur].texture;
      pass(ripM, rip[1 - cur]); cur = 1 - cur; wasAt.set(ax, az); F.x = ax; F.y = az;
    }
    U.uRipple.value = rip[cur].texture;

    /* screens: they wait on the bottom, float up as they come into view, and rise right out when touched */
    busy = 0;
    for (const f of phones) {
      const dz = f.z - target.z, shown = Math.abs(dz) < VIEW * 0.95;
      f.g.visible = shown;
      if (!shown) { f.seen = 0; continue; }
      const come = smooth(0.35, 0.95, f_[f.pool] - f.seed * 0.12), out = f.lift ? 1 : 0, was = f.up;
      f.seen += (come - f.seen) * (reduced ? 1 : ease(3.2)); f.up += (out - f.up) * (reduced ? 1 : ease(out ? 5 : 3));
      if (out && was < 0.05 && f.up >= 0.05) { drop(f.x, f.z - f.h * 0.3, f.w * 0.75, 0.07); drop(f.x, f.z + f.h * 0.3, f.w * 0.75, 0.07); }
      const bob = reduced ? 0 : Math.sin(S.t * 0.7 + f.seed * 20) * 0.022, y = mix(mix(-0.36, -0.13, f.seen) + bob, 0.22, f.up);
      if (Math.abs(y - f.y) > 0.002) busy++;
      f.y = y;
      const calm = 1 - f.up, rx = reduced ? 0 : Math.sin(S.t * 0.53 + f.seed * 31) * 0.022 * calm, rz = reduced ? 0 : (Math.sin(S.t * 0.41 + f.seed * 17) * 0.012 + (f.seed - 0.5) * 0.035) * calm;
      const s = 1 - y / DIST; // it sits a little nearer or further than the surface; keep it the size the page says
      f.g.position.set(f.x * s, y, target.z + dz * s); f.g.scale.setScalar(s); f.g.rotation.set(-Math.PI / 2 + rx, rx * 0.8, rz);
      f.mat.emissiveIntensity = mix(mix(0.25, 0.86, f.seen), 0.96, f.up) * mix(1.28 - 0.2 * f.up, 0.92, U.uNight.value);
    }

    heroes.forEach((m) => { const u = m.userData; u.own.uHot.value += (u.hot - u.own.uHot.value) * ease(9); });
    if (player) player.step(dt, S, broke); school(dt); spray(dt);
    if (tree) tree.step(dt, { pools, ribs, along, level, drop, open: S.burst > 0.7, still: reduced });
    G.uBurst.value = S.burst; G.uCrack.value = S.crack;

    beat = (beat + 1) % (small ? 3 : 2);
    if (!beat && !reduced) renderer.shadowMap.needsUpdate = true; // the koi carry their shadows over the pebbles
    if (busy) renderer.shadowMap.needsUpdate = true;
    if (Math.abs(target.z - shadowAt) > 1.6) { shadowAt = target.z; aim(target.z - mix(2.5, 0, S.tilt)); stillDue = true; }
  }
  /* The water bends your line of sight steeper, as if you stood higher up. This looks from there, at the tank and nothing
     else, so that what is behind a stone or under a koi is there to be seen when the water brings it round */
  const corner = new V3();
  function lookFrom() {
    const [cx, cz, hw, hh] = pools[0], e = cam.position, dx = e.x - cx, dz = e.z - cz, flat_ = Math.max(0.02, Math.hypot(dx, dz)), s = (flat_ / Math.hypot(flat_, e.y)) / 1.333, up = mix((flat_ * Math.sqrt(1 - s * s)) / s, e.y, S.tilt);
    deepCam.position.set(e.x, up, e.z); deepCam.up.set(-dx / flat_, 0.01, -dz / flat_); deepCam.lookAt(cx, -0.5, cz); deepCam.updateMatrixWorld();
    let ax = 0, ay = 0; for (let i = 0; i < 8; i++) { corner.set(cx + (i & 1 ? hw : -hw), i & 2 ? 0.1 : FLOOR, cz + (i & 4 ? hh : -hh)).applyMatrix4(deepCam.matrixWorldInverse); ax = Math.max(ax, Math.abs(corner.x / corner.z)); ay = Math.max(ay, Math.abs(corner.y / corner.z)); }
    deepCam.fov = (Math.atan(ay * 1.02) * 360) / Math.PI; deepCam.aspect = ax / ay; deepCam.updateProjectionMatrix();
  }
  function lookDown() {
    lookFrom(); if (!rehearsing) cull(deepCam);
    const go = () => { U.uClip.value = -1; renderer.setRenderTarget(well); renderer.setClearColor(0, 1); renderer.clear(); renderer.render(scene, deepCam); U.uClip.value = 0; }; reused ? tank.through(deepCam, true, go) : go();
    X.uWellVP.value.multiplyMatrices(deepCam.projectionMatrix, deepCam.matrixWorldInverse);
  }
  function frameTank() { // where on the screen the glass is
    const [cx, cz, hw, hh] = pools[0], b = X.uBox.value.set(1, 1, 0, 0);
    for (let i = 0; i < 8; i++) { corner.set(cx + (i & 1 ? 1 : -1) * (hw + PANE), i & 2 ? RIM : FLOOR, cz + (i & 4 ? 1 : -1) * (hh + PANE)).project(cam); if (corner.z > 1) { b.set(0, 0, 1, 1); return; } const u = corner.x / 2 + 0.5, v = corner.y / 2 + 0.5; b.x = Math.min(b.x, u - 0.003); b.y = Math.min(b.y, v - 0.003); b.z = Math.max(b.z, u + 0.003); b.w = Math.max(b.w, v + 0.003); }
  }
  let heavy = false; // for timing: as if the view were moving
  function draw() {
    const p = mix(clamp(0.16, 1.5, PITCH() + (S.pitch + S.y * 0.018) * S.loose + (player ? 0.20 * player.D.near : 0)), Math.PI / 2, S.tilt), sway = (S.yaw + S.x * 0.045) * S.loose * (1 - S.tilt);
    look(cam, p, sway, 1);
    VPm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    if (!rehearsing && painted) sheets.next() && step(0);
    if (stillDue) { stillDue = false; shade(); tank.stale(); }
    const inside = pools[0][1] + pools[0][3] > target.z - VIEW * 0.6;
    reused = !rehearsing && painted && !heavy && tank.check(inside); light = !heavy && painted && !rehearsing && (reused || !inside); use(light ? kits.still : kits.move); // out among the pools there is as little to draw as with the tank at rest
    if (!rehearsing) cull();
    L.uMoving.value = sun.shadow.map ? sun.shadow.map.texture : null; L.uShadeK.value = sun.shadow.intensity;
    renderer.setRenderTarget(caus); renderer.setClearColor(0, 1); renderer.clear(); renderer.render(netScene, flat);
    const go = () => { renderer.setRenderTarget(under); renderer.setClearColor(0, 1); renderer.clear(); renderer.render(scene, cam); }; reused ? tank.through(cam, false, go) : go();
    if (inside && (beat === 1 || !X.uWellOn.value || rehearsing)) { lookDown(); if (!rehearsing) cull(); } X.uWellOn.value = inside ? 1 : 0; frameTank();
    const mirrored = S.tilt < 0.9;
    if (mirrored) {
      look(mirror, p, sway, -1);
      U.uClip.value = 1;
      renderer.setRenderTarget(image); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(scene, mirror);
      U.uClip.value = 0;
      X.uMirrorVP.value.multiplyMatrices(mirror.projectionMatrix, mirror.matrixWorldInverse);
    }
    X.uMirrorOn.value = mirrored ? 1 : 0; X.uVeil.value = S.veil; X.uTilt.value = S.tilt;
    X.uVP.value.copy(VPm); X.uInv.value.copy(VPm).invert(); X.uEye.value.copy(cam.position);
    pass(waterM, kit_.out);
    G.uVeil.value = S.veil; G.uEye.value.copy(cam.position);
    renderer.setRenderTarget(kit_.out); renderer.render(overlay, cam);
    if (kit_.out) { crisp.uniforms.uFrom.value = kit_.out.texture; crisp.uniforms.uSize.value.set(kit_.w, kit_.h); pass(crisp, null); }
    place();
  }
  function frame(_, ms) {
    if (!S.on || document.hidden) return;
    if (halve && (odd = !odd)) { held = ms; return; } // an even 60 looks smoother than an uneven 90
    const real = Math.min((ms + held) / 1000, 0.25); held = 0;
    step(real); draw();
    // if this machine can't keep up, draw fewer pixels (a pause isn't slowness: the window was only out of sight)
    const now = light ? rest : go_; if (real >= 0.12 || ++now.seen <= 30) return; now.sum += real; if (now.seen % 60 !== 30) return; slow = now.slow = now.sum / 60; now.sum = 0; // judged a second at a time
    const size = light ? clear_ : scale, resized = () => { now.seen = now.sum = 0; resize(false); }, set = (v) => { if (light) { clear_ = v; scale = Math.min(scale, v); } else { scale = v; clear_ = Math.max(clear_, v); } resized(); }; // never softer at rest than on the move
    if (now.slow > limit && S.t > now.wait) {
      // fewer pixels only help if pixels are the trouble. A phone saving its battery runs at 30 whatever we do: if three cuts change nothing, put it back
      if (now.cuts && now.slow < now.before * 0.9) now.cuts = 0; // that helped
      if (now.cuts >= 3 || (now.cuts && size <= 0.45)) { [scale, clear_] = now.from; now.cuts = 0; now.wait = S.t + (now.pause *= 6); resized(); }
      else if (size > 0.45) { if (!now.cuts) { now.before = now.slow; now.from = [scale, clear_]; } now.cuts++; if (S.t - climbed < 12) climbs += 3; set(Math.max(0.45, size * 0.84)); }
    }
    else if (now.slow < rate * 1.06 && size < 1 && now.seen > 400 && Math.abs(S.vel) < 0.05 && climbs++ < 8) { climbed = S.t; set(Math.min(1, size / 0.84)); }
  }
  let limit = 0.023; // slower than this and something has to give
  const go_ = { slow: 0, sum: 0, seen: 0, cuts: 0, before: 0, from: null, wait: 0, pause: 10 }, rest = { ...go_ }; // timed apart: the view moving, and at rest

  /* ---- touch ---- */
  // drag to look round it. A finger can still scroll the page: only sideways turns the tank
  let grip = null, dragged = false;
  window.addEventListener("dragstart", (e) => { if (e.target.closest && e.target.closest(".hero")) e.preventDefault(); }); // a stone is a link, but it isn't picked up like one
  window.addEventListener("pointerdown", (e) => {
    dragged = false;
    if (e.button || S.loose < 0.5 || !(e.target.closest && e.target.closest(".hero"))) return;
    grip = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now(), touch: e.pointerType === "touch" };
  });
  const turn = (e) => {
    if (!grip) return;
    if (!dragged && Math.hypot(e.clientX - grip.x0, e.clientY - grip.y0) < 6) return;
    if (!dragged) { dragged = true; S.held = true; S.spin = S.nod = 0; document.documentElement.classList.add("is-turning"); if (env.onTurn) env.onTurn(); grip.x = e.clientX; grip.y = e.clientY; return; }
    const now = performance.now(), dt = Math.max(0.004, (now - grip.t) / 1000), a = -(e.clientX - grip.x) * (small ? 0.0085 : 0.0052), b = grip.touch ? 0 : (e.clientY - grip.y) * 0.0042;
    S.yaw += a; S.pitch += b; S.spin = mix(S.spin, clamp(-5, 5, a / dt), 0.35); S.nod = mix(S.nod, clamp(-3, 3, b / dt), 0.35);
    grip.x = e.clientX; grip.y = e.clientY; grip.t = now;
  };
  const release = () => { if (grip && dragged) { if (performance.now() - grip.t > 90 || reduced) S.spin = S.nod = 0; S.yaw = Math.atan2(Math.sin(S.yaw), Math.cos(S.yaw)); } grip = null; S.held = false; document.documentElement.classList.remove("is-turning"); };
  window.addEventListener("pointermove", turn, { passive: true });
  window.addEventListener("pointerup", release); window.addEventListener("pointercancel", release); window.addEventListener("blur", release);
  window.addEventListener("click", (e) => { if (dragged) { e.preventDefault(); e.stopPropagation(); dragged = false; } }, true); // letting go over a stone isn't a click on it
  // a tap on the water sends the nearest koi into the air
  window.addEventListener("click", (e) => { const h = !e.defaultPrevented && e.target.closest && e.target.closest(".hero") && !e.target.closest("a, button") && hit(e.clientX, e.clientY); if (h) startle(h[0], h[1]); });

  let lastHit = null;
  window.addEventListener("pointermove", (e) => {
    S.px = (e.clientX / W) * 2 - 1; S.py = 1 - (e.clientY / H) * 2;
    const h = hit(e.clientX, e.clientY);
    if (!h || S.held) return;
    lure[0] = h[0]; lure[1] = h[1]; lure[2] = S.t;
    const d = lastHit ? Math.hypot(h[0] - lastHit[0], h[1] - lastHit[1]) : 1;
    if (d > 0.16) { drop(h[0], h[1], 0.22, -clamp(0.003, 0.010, d * 0.012)); lastHit = h; }
  }, { passive: true });
  window.addEventListener("pointerdown", (e) => { const h = hit(e.clientX, e.clientY); if (h) ripple(h[0], h[1], 0.28, -0.030, 3); }, { passive: true });

  function recolor(now) {
    const night = env.night() ? 1 : 0;
    U.uNight.value = night;
    const c = env.bg(); X.uBg.value.set(c[0] / 255, c[1] / 255, c[2] / 255); if (player) player.paper(c);
    scene.environment = environment(night); scene.environmentIntensity = night ? 1.7 : 0.40;
    sun.color.set(night ? "#cbdcf6" : "#ffeccf"); sun.intensity = night ? 1.9 : 4.4; sun.shadow.intensity = night ? 0.75 : 0.6; keyC.value.set(night ? "#dfe6f2" : "#fff1dc").multiplyScalar(night ? 5.2 : 4.6);
    shadowAt = 1e9; tank.stale(); if (painted) sheets.relight();
  }
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); location.reload(); });

  let rt = 0, lastW = W;
  let ready = false;
  const again = () => { if (!ready) return; clearTimeout(rt); rt = setTimeout(() => resize(true), 120); };
  window.addEventListener("resize", () => { if (small && window.innerWidth === lastW) return; lastW = window.innerWidth; again(); });
  new ResizeObserver(again).observe(document.body);
  /* ------------------------------------------------------------------------
     Before the curtain: a graphics card stops to think the first time it meets a
     shader or a picture. So it meets them all here, behind the loading screen, and
     we see how fast it is and settle on a sharpness it can hold — rather than
     finding out while you scroll. say(0–1) reports how far along it is.
     ------------------------------------------------------------------------ */
  const breath = () => new Promise((r) => setTimeout(r)); // let the loading screen move
  const settled = () => new Promise((done) => { // the graphics card has finished what it was given
    const s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush();
    const ask = () => { if (gl.isContextLost() || gl.clientWaitSync(s, 0, 0) !== gl.TIMEOUT_EXPIRED) { gl.deleteSync(s); done(); } else setTimeout(ask, 4); }; ask();
  });
  function compile() { // all of them at once, off the main thread where the browser can
    const kit = (...ms) => { const s = new THREE.Scene(); ms.forEach((m) => s.add(new THREE.Mesh(quad.geometry, m))); return s; };
    renderer.setRenderTarget(under); const jobs = [renderer.compileAsync(scene, cam), renderer.compileAsync(netScene, flat), renderer.compileAsync(kit(ripM), flat)];
    renderer.setRenderTarget(null); jobs.push(renderer.compileAsync(kit(waterM), flat), renderer.compileAsync(overlay, cam));
    return Promise.all(jobs);
  }
  function rehearse() { // one frame with everything in it, wherever it is on the page
    const was = [], tilt = S.tilt;
    scene.traverse((o) => { was.push([o, o.visible, o.frustumCulled]); o.visible = true; o.frustumCulled = false; });
    rehearsing = true; renderer.shadowMap.needsUpdate = true; S.tilt = 0;
    draw();
    rehearsing = false; S.tilt = tilt; shadowAt = 1e9; was.forEach(([o, v, f]) => { o.visible = v; o.frustumCulled = f; });
  }
  async function gauge() { // how sharp can it be, and still keep time with this display?
    const key = `water3 ${env.scene ? env.scene.name + " " : ""}${W}x${H}@${window.devicePixelRatio}`; let known = null;
    try { known = JSON.parse(sessionStorage.getItem(key)); } catch {}
    if (known) { [rate, halve, limit] = known; return; }
    heavy = true;
    const px = new Uint8Array(4), one = (b = 1) => { const t = performance.now(); beat = b; renderer.shadowMap.needsUpdate = !b; draw(); renderer.setRenderTarget(null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return performance.now() - t; };
    const time = async () => { const v = [1e9, 1e9]; let sum = 0; for (let n = 0; n < 4 || (n < 14 && sum < 160); n++) { const t = one(n % 2); v[n % 2] = Math.min(v[n % 2], t); sum += t; if (n % 4 === 3) await breath(); } return Math.max(...v); }; // shadows on one beat, the look down into the tank on the next, as it really runs: the heavier of the two. And the quickest of each: anything slower was something else getting in the way
    const beatOf = () => document.hidden ? Promise.resolve(0) : new Promise((r) => { const v = []; let l = 0; const f = (t) => { if (l) v.push(t - l); l = t; if (v.length < 8) return requestAnimationFrame(f); const m = v.sort((a, b) => a - b)[3]; if (m > 28) limit = Math.min(m, 40) * 0.00138; r(clamp(6.9, 16.7, m)); }; /* a phone saving its battery only shows 30 a second: that is not slowness */ requestAnimationFrame(f); setTimeout(() => r(0), 600); });
    if (one() > 250) { best = scale = clear_ = 0.45; heavy = false; resize(false); return; } // no graphics card to speak of: don't keep anyone waiting
    const seenBeat = await beatOf(), every = seenBeat || 16.7, full = await time();
    const fit = (a, b, ms) => (full <= ms ? 1 : Math.sqrt(clamp(0.36, 1, (ms - a) / b))); // cost = a + b × pixels
    let a = 0, b = full;
    if (full > every * 0.75) { scale = 0.6; resize(false); const less = await time(); b = Math.max(full * 0.5, (full - less) / 0.64); a = Math.max(0, full - b); } // at least half the work goes with the pixels: one unlucky reading must not blur the whole visit
    best = fit(a, b, every * 0.75);
    if (every < 12 && best < 0.85) { halve = true; best = fit(a, b, every * 2 * 0.75); } // a fast display it can't fill: every second beat instead
    best = Math.round(best * 20) / 20;
    if (best !== scale) { scale = best; resize(false); }
    rate = (every * (halve ? 2 : 1)) / 1000; heavy = false;
    if (best < 1) { // it has to give something up while the view moves. At rest there is less to draw: how sharp can that be?
      const at = async (v) => { clear_ = v; resize(false); step(0); draw(); tank.now(); return time(); }, ms = rate * 750, cost = await at(1); still_ = +cost.toFixed(1);
      const v = cost <= ms ? 1 : Math.max(best, Math.round(Math.sqrt(clamp(0.2, 1, ms / cost)) * 20) / 20); if (v < 1) { clear_ = v; resize(false); }
    }
    if (best === 1 && seenBeat) try { sessionStorage.setItem(key, JSON.stringify([rate, halve, limit])); } catch {} // only a clear pass is remembered: a poor one may just have been a busy moment
    gauged = { every: +every.toFixed(1), full: +full.toFixed(1), a: +a.toFixed(1), b: +b.toFixed(1), still: still_ };
  }
  let gauged = null, still_ = null;
  async function prepare(say = () => {}) {
    const face = Promise.resolve(env.fonts).then(() => document.fonts.load('800 190px "Shippori Mincho"', (env.names || ["NEW DEAL"]).join(" ").toUpperCase())).then((f) => f.length > 0, () => false);
    const cut = await Promise.race([face, new Promise((r) => setTimeout(r, 2500))]); // the names are cut once, in the right letters
    letter(); recolor(); resize(); ready = true; say(0.15); await breath();
    environment(0); await breath(); environment(1); recolor(); step(0.016); say(0.5); await breath();
    await compile(); say(0.6);
    let n = 0;
    await Promise.all(phones.map(async (f) => { await f.here; if (f.map.image) renderer.initTexture(f.map); say(0.6 + (0.2 * ++n) / phones.length); await breath(); }));
    if (player) await player.here();
    rehearse(); painted = true; sheets.all(); await settled(); step(0.016); draw(); tank.now(); draw(); if (!kit_.out) pass(crisp, dot); await settled(); say(0.9);
    await gauge(); step(0.016); draw(); await settled(); say(1);
    env.ticker.add(frame);
    if (cut === undefined) face.then((ok) => { if (ok) { letter(); carve(); } }); // unless they are very late
  }

  return {
    prepare, S, recolor, drop, resize: again,
    peek: (x, y, k, id = null) => { // for tuning: hold still and look closely (x, y in window pixels, k times larger; or follow koi number id)
      if (id !== null) { const v = koi[id].g.position.clone().project(cam); x = ((v.x + 1) / 2) * W; y = ((1 - v.y) / 2) * H; }
      if (k) cam.setViewOffset(W, H, x - W / k / 2, y - H / k / 2, W / k, H / k); else cam.clearViewOffset();
      draw();
    },
    trial, koi, sea, step, player, tree,
    hot: (i, on) => { heroes[i].userData.hot = on ? 1 : 0; },
    lift: (i, on) => { phones[i].lift = on; },
    video: (i, v) => { const f = phones[i]; if (v) { f.video = f.video || Object.assign(new THREE.VideoTexture(v), { colorSpace: THREE.SRGBColorSpace }); f.mat.emissiveMap = f.video; } else f.mat.emissiveMap = f.map; f.uFilm.value = v ? 1 : 0; },
    ring: (i) => { const m = heroes[i]; drop(m.position.x, m.position.z, m.scale.x * 1.5, 0.10); },
    opts, tank, sheets, fresh: () => { shadowAt = 1e9; tank.stale(); step(0); }, size: (moving, resting = moving) => { scale = moving; clear_ = resting; resize(false); }, stats: () => ({ scale, limit, rest: clear_, reused, halve, gauged, fps: Math.round(1 / (slow || 1 / 60)), size: [under.width, under.height], tris: renderer.info.render.triangles, z: target.z, front: S.front, fill: [...U.uFill.value], phones: phones.length, pools, koi: koi.map((f) => ({ mode: f.mode, pool: f.pool, x: +f.x.toFixed(2), y: +f.y.toFixed(2), z: +f.z.toFixed(2) })), burst: S.burst }),
  };
}
