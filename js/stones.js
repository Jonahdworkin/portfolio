/* ==========================================================================
   The stones — 石, three different rocks, each cut once when the page opens

   Nothing is downloaded: the graphics card works out every stone in fine detail
   (shape, then the way light sits in its hollows, then what it is made of) and
   keeps the result as pictures wrapped round it. Drawing one afterwards costs no
   more than looking those pictures up.

     granite   grey, coarse crystals, broken along flat faces, lichen on top
     basalt    nearly black, river-worn, with a seam of quartz
     gneiss    warm, laid down in bands that have weathered back unevenly
   ========================================================================== */
import * as THREE from "../assets/vendor/three.module.min.js";

const FACE = [ // where each texel of a cube's six faces points
  "vec3(1., -q.y, -q.x)", "vec3(-1., -q.y, q.x)", "vec3(q.x, 1., q.y)", "vec3(q.x, -1., -q.y)", "vec3(q.x, -q.y, 1.)", "vec3(-q.x, -q.y, -1.)",
];
const MAXP = 16;

const COMMON = /* glsl */ `
  precision highp float; precision highp int; precision highp samplerCube;
  varying vec2 vU; uniform int uSide, uKind, uCount; uniform vec4 uPlane[${MAXP}]; uniform float uWear, uSeed; uniform vec3 uDims;
  vec3 toward(vec2 u){ vec2 q = u*2. - 1.; ${FACE.map((f, i) => `if (uSide == ${i}) return normalize(${f});`).join(" ")} return vec3(0.); }
  vec3 h3(ivec3 c){ uvec3 v = uvec3(c + 4096)*1664525u + 1013904223u; v.x += v.y*v.z; v.y += v.z*v.x; v.z += v.x*v.y; v ^= v >> 16u; v.x += v.y*v.z; v.y += v.z*v.x; v.z += v.x*v.y; return vec3(v >> 8u)/16777216.; }
  float gn(vec3 p){ ivec3 i = ivec3(floor(p)); vec3 f = fract(p), u = f*f*f*(f*(f*6. - 15.) + 10.); float s = 0.;
    for (int k = 0; k < 8; k++) { ivec3 o = ivec3(k & 1, (k >> 1) & 1, (k >> 2) & 1); vec3 r = vec3(o), g = h3(i + o)*2. - 1., w = mix(1. - u, u, r); s += w.x*w.y*w.z*dot(g, f - r); }
    return s*1.7; }
  float fbm(vec3 p, int n){ float s = 0., a = .5; for (int i = 0; i < n; i++) { s += a*gn(p); p = p.yzx*2.03 + 7.7; a *= .5; } return s; }
  float ridge(vec3 p, int n){ float s = 0., a = .5; for (int i = 0; i < n; i++) { s += a*(1. - 2.*abs(gn(p))); p = p.zxy*2.1 + 3.3; a *= .5; } return s; }
  // broken faces: every cell is a little plane of its own, tilted its own way
  float facets(vec3 p, float crisp){ ivec3 i = ivec3(floor(p)); vec3 f = fract(p); float n = 0., d = 1e-9;
    for (int k = 0; k < 27; k++) { ivec3 o = ivec3(k%3, (k/3)%3, k/9) - 1; vec3 a = h3(i + o), r = vec3(o) + a - f, t = h3(i + o + 77)*2. - 1.; float w = exp(-crisp*dot(r, r)); n += w*(dot(r, t) + t.x*.35); d += w; }
    return n/d; }
  // crystals: x how near its middle, yz two numbers of its own
  vec3 crystal(vec3 p){ ivec3 i = ivec3(floor(p)); vec3 f = fract(p); float m = 9.; ivec3 b = i;
    for (int k = 0; k < 27; k++) { ivec3 o = ivec3(k%3, (k/3)%3, k/9) - 1; vec3 r = vec3(o) + h3(i + o) - f; float d = dot(r, r); if (d < m) { m = d; b = i + o; } }
    return vec3(sqrt(m), h3(b + 31).xy); }

  float seam(vec3 p){ return dot(p, normalize(vec3(.80, .34, .34))) - .84 + .10*gn(p*1.6 + 4.) + .030*gn(p*5.) + .012*gn(p*15.); }
  float seamWidth(vec3 p){ return .026 + .022*gn(p*2.7 + 8.) + .009*gn(p*11.); }
  float bands(vec3 p){ return dot(p, normalize(vec3(.20, 1., .16)))*6.2 + 1.1*gn(p*1.15 + uSeed) + .28*gn(p*3.7); }

  // how far the surface is from the middle, looking along d. level: how fine to go
  float reach(vec3 d, int level){
    vec3 s = vec3(uSeed, uSeed*.37, -uSeed), w = normalize(d + .09*vec3(gn(d*1.6 + s), gn(d*1.6 + s + 11.), gn(d*1.6 + s + 23.)));
    float sum = 0.; for (int i = 0; i < uCount; i++) { float k = dot(w, uPlane[i].xyz)/uPlane[i].w; if (k > 0.) sum += pow(k, uWear); }
    float r = pow(sum, -1./uWear); vec3 p = d*r*uDims + s; float h = .060*gn(p*1.1) + .022*gn(p*2.6);
    if (uKind == 0) {
      h += .058*facets(p*1.9, 20.) + .024*facets(p*4.4, 16.);
      float c = gn(p*1.25 + 9.) + .35*gn(p*3.4), open_ = smoothstep(-.05, .30, gn(p*.9 + 40.));
      h -= open_*(.046*smoothstep(.040, .0, abs(c)) + .010*smoothstep(.13, .0, abs(c)));
      if (level > 0) { h += .017*fbm(p*7., 5) + .006*facets(p*13., 10.); h -= .009*pow(max(gn(p*15.) + .05, 0.), 1.5); vec3 x = crystal(p*44.); h += (x.y - .5)*.0036 - x.x*.0022; }
    } else if (uKind == 1) {
      h += .076*facets(p*1.45, 17.) + .015*facets(p*3.4, 12.);
      float v = seam(p - s); float w = seamWidth(p - s); h += .0045*smoothstep(w + .010, w - .008, abs(v))*(1. + gn(p*9.)) - .004*smoothstep(.010, .0, abs(abs(v) - w))*smoothstep(-.2, .3, gn(p*6.));
      if (level > 0) { h += .009*fbm(p*6., 6) - .0060*pow(max(gn(p*22.), 0.), 1.6)*smoothstep(-.1, .3, gn(p*2.2)) + .0012*gn(p*70.); }
    } else {
      float b = bands(p - s), i = floor(b), f = fract(b), a0 = h3(ivec3(int(i), 5, 9)).x, a1 = h3(ivec3(int(i) + 1, 5, 9)).x;
      h += (mix(a0, a1, smoothstep(.72, .98, f)) - .5)*.125 + .052*facets(p*1.7, 15.) + .014*facets(p*vec3(4., 9., 4.), 10.);
      if (level > 0) { float g = b*7. + 1.3*gn(p*6.); h += .0075*gn(vec3(g, p.xz*1.6)) + .014*fbm(p*vec3(6., 13., 6.), 5) - .006*pow(max(gn(p*19.), 0.), 1.5); h += .0016*gn(p*80.); }
    }
    return r + h;
  }
  vec3 at(vec3 d, int level){ return d*reach(d, level)*uDims; }
  void frame(vec3 d, out vec3 t, out vec3 b){ t = normalize(cross(d, abs(d.y) < .9 ? vec3(0., 1., 0.) : vec3(1., 0., 0.))); b = cross(d, t); }
`;

// the shape alone, for building the mesh (packed into bytes) and for finding its hollows
const SHAPE = COMMON + /* glsl */ `uniform int uPack; void main(){ float r = reach(toward(vU), uPack);
  if (uPack == 0) { float v = clamp(r/2., 0., .99999)*255.; gl_FragColor = vec4(floor(v)/255., fract(v), 0., 1.); } else gl_FragColor = vec4(r - 1., 0., 0., 1.); }`;

// which way each point faces, how much sky it sees, and whether the low light finds it
const RELIEF = COMMON + /* glsl */ `uniform samplerCube uHeight; uniform vec3 uKeyO; uniform float uTexel;
  vec3 spot(vec3 d){ return d*(1. + textureLod(uHeight, d, 0.).r)*uDims; }
  vec2 oct(vec3 n){ n /= abs(n.x) + abs(n.y) + abs(n.z); vec2 e = n.y >= 0. ? n.xz : (1. - abs(n.zx))*vec2(n.x >= 0. ? 1. : -1., n.z >= 0. ? 1. : -1.); return e*.5 + .5; }
  void main(){ vec3 d = toward(vU), t, b; frame(d, t, b); float e = uTexel*1.1;
    vec3 P = at(d, 1), n = normalize(cross(at(normalize(d + t*e), 1) - P, at(normalize(d + b*e), 1) - P)); if (dot(n, d) < 0.) n = -n;
    float turn = h3(ivec3(gl_FragCoord.xy, uSide)).x*6.2832, shut = 0.; vec3 Q = spot(d), m = normalize(cross(spot(normalize(d + t*.03)) - spot(normalize(d - t*.03)), spot(normalize(d + b*.03)) - spot(normalize(d - b*.03)))); if (dot(m, d) < 0.) m = -m;
    for (int i = 0; i < 40; i++) { float k = (float(i) + .5)/40., a = turn + float(i)*2.39996; vec3 v = spot(normalize(d + (t*cos(a) + b*sin(a))*(.006 + .52*k*k))) - Q; float l = length(v); shut += max(dot(v/l, normalize(m + n)) - .06, 0.)/(1. + l*l*7.); }
    float ao = pow(clamp(1. - shut/40.*4.2, 0., 1.), 1.35), lit = 1.;
    for (int i = 1; i < 34; i++) { float s = .004 + .55*pow(float(i)/33., 2.); vec3 p = Q + n*.004 + uKeyO*s, g = p/uDims; float over = length(g) - 1. - textureLod(uHeight, normalize(g), 0.).r; lit = min(lit, smoothstep(-.10*s - .003, .10*s + .002, over)); }
    gl_FragColor = vec4(oct(n), ao, lit); }`;

// what it is made of. rgb: colour (square root), a: how rough
const MATTER = COMMON + /* glsl */ `uniform samplerCube uRelief, uHeight;
  vec3 unoct(vec2 e){ e = e*2. - 1.; vec3 n = vec3(e.x, 1. - abs(e.x) - abs(e.y), e.y); if (n.y < 0.) n.xz = (1. - abs(n.zx))*vec2(n.x >= 0. ? 1. : -1., n.z >= 0. ? 1. : -1.); return normalize(n); }
  void main(){ vec3 d = toward(vU), s = vec3(uSeed, uSeed*.37, -uSeed), P = d*(1. + textureLod(uHeight, d, 0.).r)*uDims, p = P + s; vec4 q = textureLod(uRelief, d, 0.), wide = textureLod(uRelief, d, 4.); vec3 n = unoct(q.xy), N = unoct(wide.xy);
    float ao = q.z, up = smoothstep(.15, .85, N.y), big = fbm(p*1.3 + 5., 4), mid = fbm(p*5. + 2., 4), tiny = gn(p*62.), worn = clamp(q.z - wide.z, -.3, .3); vec3 c; float rough = .82;
    if (uKind == 0) { // granite
      vec3 x = crystal(p*48.), y = crystal(p*96. + 3.);
      c = x.y < .36 ? vec3(.40,.39,.37) : x.y < .70 ? vec3(.285,.285,.28) : x.y < .87 ? vec3(.35,.31,.275) : vec3(.10,.10,.105); c *= .84 + .32*x.z;
      c = mix(c, y.y < .30 ? vec3(.10,.10,.105) : y.y > .85 ? vec3(.50,.49,.47) : c, .60); rough = mix(.86, .55, step(.66, x.y)*step(x.y, .8));
      c = mix(c, vec3(dot(c, vec3(.3333)))*vec3(1.02,1.,.96), .25);
      c *= mix(vec3(1.), vec3(1.02,.80,.58), smoothstep(.02, .38, big + mid*.35)*.75); // iron, weathering out
    } else if (uKind == 1) { // basalt and quartz
      vec3 y = crystal(p*70.); c = mix(vec3(.046,.051,.053), vec3(.112,.116,.110), smoothstep(-.35, .4, big + mid*.6)); c *= .80 + .40*y.z; c = mix(c, vec3(.27,.275,.25), step(.93, y.y)*.65);
      float v = seam(P), w = seamWidth(P), in_ = smoothstep(w + .008, w - .004, abs(v)), thin = smoothstep(.010, .003, abs(seam(P + vec3(.17,-.10,.16)) + .02*gn(p*9.)))*smoothstep(-.05, .2, gn(p*2.3)); in_ = max(in_, thin*.7);
      vec3 z = crystal(p*26.); vec3 white = mix(vec3(.60,.585,.55), vec3(.42,.40,.37), z.y*.7)*(.80 + .3*z.z); white = mix(white, vec3(.44,.27,.13), smoothstep(.05, .45, mid + gn(p*11.)*.4)*.55); c = mix(c, white, in_); rough = mix(.66, .42, in_);
      c = mix(c, c*vec3(1.25,.96,.72), smoothstep(.1, .5, big)*.6);
    } else { // gneiss
      float b = bands(P), f = fract(b), k = h3(ivec3(int(floor(b)), 5, 9)).y, k1 = h3(ivec3(int(floor(b)) + 1, 5, 9)).y, g = gn(vec3(b*5.5 + .9*gn(p*5.), p.xz*1.4)), h = gn(vec3(b*17. + 1.4*gn(p*8.), p.xz*2.));
      float tone = clamp(mix(k, k1, smoothstep(.72, .98, f))*.75 + g*.55 + h*.30 + .08, 0., 1.);
      c = mix(vec3(.105,.095,.088), vec3(.30,.235,.175), smoothstep(.05, .45, tone)); c = mix(c, vec3(.50,.435,.35), smoothstep(.45, .95, tone));
      vec3 y = crystal(p*vec3(52., 90., 52.)); c *= .70 + .60*y.z; c = mix(c, vec3(.055), step(.88, y.y)*.6); c *= mix(vec3(1.), vec3(1.10,.76,.48), smoothstep(.0, .4, big + .3*mid)*.6);
    }
    // weather: dirt settles in the hollows, corners rub pale, rain draws dark lines down the sides
    c *= mix(.42, 1.06, smoothstep(.25, .92, ao)); c *= 1. + worn*1.5; c *= .90 + .20*tiny + .30*mid;
    float run = fbm(vec3(p.x*5., p.y*.55, p.z*5.), 4); c *= 1. - .34*smoothstep(.05, .38, run)*(1. - up)*smoothstep(-.3, .3, P.y);
    // lichen: crusts that begin at a point and spread, pale at the rim
    float dry = smoothstep(.05, .32, P.y), host = uKind == 1 ? .45 : 1.;
    for (int i = 0; i < 2; i++) { float k = i == 0 ? 3.1 : 7.3; vec3 y = crystal(p*k + float(i)*19. + .22*vec3(gn(p*13.), gn(p*13. + 5.), gn(p*13. + 9.))); float R = (.10 + .46*y.z*y.z)*step(y.y, (i == 0 ? .30 : .20)*host), e = y.x + .16*gn(p*15.) + .12*gn(p*34.) + .05*tiny;
      float on = smoothstep(R, R - .05, e)*step(.01, R)*dry*smoothstep(.0, .45, N.y + .25)*smoothstep(-.30, .05, gn(p*48.) + .22); vec3 crust = fract(y.z*7.) < .13 ? vec3(.33,.235,.10) : mix(vec3(.31,.325,.275), vec3(.42,.43,.375), smoothstep(R - .16, R - .03, e));
      c = mix(c, crust*(.70 + .5*ao + .35*tiny), on*.68); rough = mix(rough, .95, on); }
    // moss, only where water lingers
    float moss = smoothstep(.10, .34, fbm(p*3.4 + 30., 4) + (1. - ao)*.55 - .22 + .10*tiny)*smoothstep(.62, .16, P.y)*smoothstep(-.15, .30, N.y + .1)*host; c = mix(c, mix(vec3(.030,.040,.014), vec3(.090,.115,.034), .5 + .9*tiny + .5*gn(p*31.)), moss*.85); rough = mix(rough, 1., moss);
    gl_FragColor = vec4(sqrt(clamp(c, 0., 1.)), clamp(rough + .10*mid, .3, 1.)); }`;

const seeded = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// the three steps, compiled once and used for every stone
export function tools() {
  const uniforms = { uPlane: { value: Array.from({ length: MAXP }, () => new THREE.Vector4(0, 1, 0, 1)) } };
  for (const k of ["uSide", "uKind", "uCount", "uWear", "uSeed", "uDims", "uPack", "uHeight", "uRelief", "uKeyO", "uTexel"]) uniforms[k] = { value: k === "uDims" || k === "uKeyO" ? new THREE.Vector3() : k === "uHeight" || k === "uRelief" ? null : 0 };
  const steps = [SHAPE, RELIEF, MATTER].map((fragmentShader) => new THREE.ShaderMaterial({ vertexShader: "varying vec2 vU; void main(){ vU = uv; gl_Position = vec4(position.xy, 0., 1.); }", fragmentShader, uniforms, depthTest: false, depthWrite: false }));
  return { steps, uniforms, dispose: () => steps.forEach((m) => m.dispose()) };
}

/* One stone. kind: 0 granite, 1 basalt, 2 gneiss. size: texels along a cube face. key: the low light, as the stone sees it */
export function quarry(renderer, { steps, uniforms }, { kind, seed, planes = 12, wear = 14, flat = 0.78, long = 1.2, detail = 60, size = 1024, key }) {
  const rnd = seeded(seed), dims = new THREE.Vector3(long, flat, 1), faces = Array.from({ length: MAXP }, (_, i) => {
    if (i >= planes) return new THREE.Vector4(0, 1, 0, 1);
    const u = 1 - (2 * (i + 0.5)) / planes, a = i * 2.39996 + rnd() * 0.9, r = Math.sqrt(1 - u * u);
    return new THREE.Vector4(Math.cos(a) * r, u, Math.sin(a) * r, 0.84 + rnd() * 0.24);
  });
  const set = { uKind: kind, uCount: planes, uPlane: faces, uWear: wear, uSeed: (seed % 37) + 0.5, uDims: dims, uPack: 0, uKeyO: key, uTexel: 2 / size, uHeight: null, uRelief: null };
  for (const k in set) uniforms[k].value = set[k];
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), stage = new THREE.Scene(), eye = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  quad.frustumCulled = false; stage.add(quad);
  const run = (step, n, type, mips, each) => {
    const t = new THREE.WebGLCubeRenderTarget(n, { type, depthBuffer: false, generateMipmaps: mips, magFilter: THREE.LinearFilter, minFilter: mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter }), m = steps[step];
    t.texture.colorSpace = THREE.NoColorSpace; if (mips) t.texture.anisotropy = 4;
    quad.material = m;
    for (let i = 0; i < 6; i++) { if (i === 3 && step) continue; // nobody sees underneath
      uniforms.uSide.value = i; renderer.setRenderTarget(t, i); renderer.render(stage, eye); if (each) each(t, i); }
    renderer.setRenderTarget(null);
    return t;
  };

  // the mesh: read the shape back at the size a mesh can use
  const N = 128, grid = [];
  run(0, N, THREE.UnsignedByteType, false, (t, i) => { const px = new Uint8Array(N * N * 4), g = (grid[i] = new Float32Array(N * N)); renderer.setRenderTarget(null); renderer.readRenderTargetPixels(t, 0, 0, N, N, px, i); for (let k = 0; k < g.length; k++) g[k] = ((px[k * 4] + px[k * 4 + 1] / 255) / 255) * 2; }).dispose();
  const rad = ([x, y, z]) => {
    const X = Math.abs(x), Y = Math.abs(y), Z = Math.abs(z); let f, a, b, m;
    if (X >= Y && X >= Z) { m = X; f = x > 0 ? 0 : 1; a = x > 0 ? -z : z; b = -y; } else if (Y >= Z) { m = Y; f = y > 0 ? 2 : 3; a = x; b = y > 0 ? z : -z; } else { m = Z; f = z > 0 ? 4 : 5; a = z > 0 ? x : -x; b = -y; }
    const u = Math.min(N - 1.001, Math.max(0, (a / m / 2 + 0.5) * N - 0.5)), v = Math.min(N - 1.001, Math.max(0, (b / m / 2 + 0.5) * N - 0.5)), i = Math.floor(u), j = Math.floor(v), s = u - i, t = v - j, g = grid[f], k = j * N + i;
    return (g[k] * (1 - s) + g[k + 1] * s) * (1 - t) + (g[k + N] * (1 - s) + g[k + N + 1] * s) * t;
  };
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, n = g.attributes.normal, e = 0.03;
  const unit = (v) => { const l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], at = (d) => { const r = rad(d); return [d[0] * r * long, d[1] * r * flat, d[2] * r]; };
  for (let i = 0; i < p.count; i++) {
    const d = unit([p.getX(i), p.getY(i), p.getZ(i)]), t = unit(cross(d, Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), b = cross(d, t), o = at(d), q = at(unit(d.map((x, k) => x + t[k] * e))), w = at(unit(d.map((x, k) => x + b[k] * e)));
    const m = unit(cross([q[0] - o[0], q[1] - o[1], q[2] - o[2]], [w[0] - o[0], w[1] - o[1], w[2] - o[2]]));
    p.setXYZ(i, o[0], o[1], o[2]); n.setXYZ(i, m[0], m[1], m[2]);
  }
  g.deleteAttribute("uv");
  g.userData.inside = (x, y, z) => { const q = [x / long, y / flat, z], l = Math.hypot(...q) || 1e-6; return l < rad([q[0] / l, q[1] / l, q[2] / l]); };

  uniforms.uPack.value = 1;
  const height = run(0, size >> 1, THREE.HalfFloatType, false); uniforms.uHeight.value = height.texture;
  const relief = run(1, size, THREE.UnsignedByteType, true); uniforms.uRelief.value = relief.texture;
  const skin = run(2, size, THREE.UnsignedByteType, true);
  height.dispose(); quad.geometry.dispose();
  return { geometry: g, dims, relief: relief.texture, skin: skin.texture };
}

/* ---- drawing one: spliced into water.js's wet material ---- */
export const ROCK_PARS = /* glsl */ `varying vec3 vObj; uniform samplerCube uRelief, uSkin; uniform vec3 uDims, uKey, uKeyC; uniform sampler2D uName; uniform mat4 uCarve; uniform vec3 uCarveN; uniform float uHot; uniform mat3 uTurn; vec3 gRock; float gLit;
  vec3 unoct(vec2 e){ e = e*2. - 1.; vec3 n = vec3(e.x, 1. - abs(e.x) - abs(e.y), e.y); if (n.y < 0.) n.xz = (1. - abs(n.zx))*vec2(n.x >= 0. ? 1. : -1., n.z >= 0. ? 1. : -1.); return normalize(n); }`;

export const ROCK = /* glsl */ `{ vec3 od = normalize(vObj/uDims); vec4 rl = textureCube(uRelief, od), sk = textureCube(uSkin, od); vec3 col = sk.rgb*sk.rgb; vec4 c = tri(vW*2.3, wn_), e = tri(vW*7.5, wn_), a_ = tri(vW*.7, wn_);
  gRock = normalize(uTurn*unoct(rl.xy)); gLit = rl.w;
  // wet: the film fills the grain, so it goes dark, deep in colour, and shines
  float line = .055 + .10*(texture2D(uGrain, vW.xz*.21 + vW.y*.1).r - .5) + .10*(c.r - .5) + .05*(1. - rl.z), wet = smoothstep(line + .035, line - .035, vW.y), damp = smoothstep(line + .22, line, vW.y);
  float salt = smoothstep(line + .02, line + .05, vW.y)*smoothstep(line + .12, line + .05, vW.y); col = mix(col, vec3(.40,.39,.36), salt*.16*e.g);
  float grey = dot(col, vec3(.3333)); vec3 soaked = max(mix(vec3(grey), col, 1.35), 0.)*.42; col = mix(col, soaked, max(wet, damp*.55));
  float slime = smoothstep(.02, -.18, vW.y)*(.35 + .65*smoothstep(.35, .65, c.r)); col = mix(col, vec3(.050,.058,.030)*(.6 + .8*e.r), slime*.42);
  vec3 broad = normalize(uTurn*unoct(textureCube(uRelief, od, 4.5).xy)); gRough = mix(sk.a, .24 + .16*c.r, wet); gRock = normalize(mix(gRock, broad, wet*.62));
  gOcc = rl.z*mix(.30, 1., smoothstep(-.95, -.05, vW.y))*mix(.62, 1., smoothstep(-.02, .22, vW.y));
  // the project's name, cut with a chisel. The light really has to find its way into the cut
  vec2 k = (uCarve*vec4(vW, 1.)).xy, kx = dFdx(k), ky = dFdy(k);
  // a mason rubs the face smooth before cutting into it, and rubbed stone is darker and quieter than broken stone
  vec2 off = max(abs(k - .5) - .5, 0.)/vec2(length(vec3(uCarve[0].x, uCarve[1].x, uCarve[2].x)), length(vec3(uCarve[0].y, uCarve[1].y, uCarve[2].y)));
  float hone = smoothstep(.20, -.02, length(off) + .16*(c.r - .5) + .10*(a_.r - .5))*smoothstep(.1, .5, dot(wn_, uCarveN)); vec3 calm = textureCube(uSkin, od, 4.).rgb; calm *= calm*(.86 + .28*e.g);
  col = mix(col, calm*.60*mix(1., .55, max(wet, damp*.55)), hone*.74); gRock = normalize(mix(gRock, broad, hone*.62)); gLit = mix(gLit, 1., hone*.15); gOcc = mix(gOcc, max(gOcc, .7), hone*.35);
  if (all(greaterThan(k, vec2(.004))) && all(lessThan(k, vec2(.996))) && dot(wn_, uCarveN) > .15) {
    vec2 sz = vec2(textureSize(uName, 0)), t = 1.3/sz; k += (vec2(c.g, e.r) - .5)*7./sz; float cut = textureGrad(uName, k, kx, ky).r;
    vec2 g = vec2(textureGrad(uName, k + vec2(t.x,0.), kx, ky).r - textureGrad(uName, k - vec2(t.x,0.), kx, ky).r, textureGrad(uName, k + vec2(0.,t.y), kx, ky).r - textureGrad(uName, k - vec2(0.,t.y), kx, ky).r)/(2.*t);
    vec3 ax = vec3(uCarve[0].x, uCarve[1].x, uCarve[2].x), ay = vec3(uCarve[0].y, uCarve[1].y, uCarve[2].y); float far = smoothstep(1.2, 4., length(kx*sz)); /* small on screen, a cut has to be plainer to be read */ float in_ = smoothstep(.02, mix(.30, .13, far), cut);
    gRock = normalize(mix(gRock, wn_, in_*.6) + (ax*g.x + ay*g.y)*.030);
    vec2 toL = normalize(vec2(dot(normalize(ax), uKey), dot(normalize(ay), uKey))); float rise = max(dot(uKey, uCarveN), .15), dark = 0.;
    for (int i = 1; i <= 6; i++) { float s = float(i)*3.2; float other = textureGrad(uName, k + toL*s/sz, kx, ky).r; dark = max(dark, (cut - other)*13. - s*rise*.9); }
    gLit *= 1. - in_*clamp(dark*.16, 0., .9)*(1. - .65*far);
    vec3 fresh = mix(vec3(.74,.72,.67), vec3(.72,.71,.68), uNight)*(.80 + .4*c.r)*mix(1., .72, wet); fresh = mix(fresh, vec3(.80,.050,.020)*mix(1., 1.5, uNight), uHot);
    col = mix(col, fresh, in_*.92); gOcc = mix(gOcc, max(gOcc, .7)*(1. - .42*cut*(1. - far)), in_); gRough = mix(gRough, .85, in_*(1. - wet*.6)); }
  gOcc *= mix(.16, 1., smoothstep(-.55, .95, dot(normalize(mix(gRock, broad, .5)), vec3(-.36,.90,.24))));
  diffuseColor.rgb = col; }`;

// a second, lower light that only the stones answer to: it rakes across the faces you are looking at
export const ROCK_LIGHT = /* glsl */ `
  { IncidentLight low; low.direction = normalize((viewMatrix*vec4(uKey, 0.)).xyz); low.visible = true; low.color = uKeyC*gLit*mix(caustic(), 1., smoothstep(-.3, .0, vW.y));
    RE_Direct(low, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight); }`;
