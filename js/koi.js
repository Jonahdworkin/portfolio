/* ==========================================================================
   Koi — 鯉. The fish itself: its shape, how it bends, and its skin.

   A koi here is one unit long, nose at x = +.45, tail behind it at −x, back up.
   Every part is modelled flat and straight; the vertex shader swims it.
   How a koi decides where to go is in water.js.
   ========================================================================== */
import * as THREE from "../assets/vendor/three.module.min.js";

const clamp = (a, b, v) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp(0, 1, (v - a) / (b - a)); return t * t * (3 - 2 * t); };

/* half-width, height above and height below the spine, from the nose (0) to where the tail begins */
const SHAPE = [
  [0.00, 0.036, 0.028, 0.030], [0.04, 0.051, 0.042, 0.042], [0.09, 0.066, 0.061, 0.056], [0.15, 0.079, 0.081, 0.069], [0.22, 0.089, 0.096, 0.080],
  [0.32, 0.096, 0.105, 0.088], [0.43, 0.094, 0.103, 0.089], [0.55, 0.082, 0.090, 0.078], [0.66, 0.064, 0.070, 0.061], [0.76, 0.045, 0.053, 0.046], [0.83, 0.036, 0.045, 0.040], [0.88, 0.026, 0.040, 0.036],
];
function girth(s, k) {
  let i = 0; while (i < SHAPE.length - 2 && s > SHAPE[i + 1][0]) i++;
  const a = SHAPE[Math.max(0, i - 1)], b = SHAPE[i], c = SHAPE[i + 1], d = SHAPE[Math.min(SHAPE.length - 1, i + 2)], t = clamp(0, 1, (s - b[0]) / (c[0] - b[0])), h = c[0] - b[0];
  const m0 = ((c[k] - a[k]) / Math.max(c[0] - a[0], 1e-6)) * h, m1 = ((d[k] - b[k]) / Math.max(d[0] - b[0], 1e-6)) * h, t2 = t * t, t3 = t2 * t;
  const v = (2 * t3 - 3 * t2 + 1) * b[k] + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * c[k] + (t3 - t2) * m1;
  const n = 1 - Math.min(s / 0.05, 1); // the blunt round of the nose
  return v * Math.sqrt(Math.max(0, 1 - n * n));
}

/* position, normal, uv, and aPart: 0 body · 1 eye · 2 barbel · 3 still fin · 4/5 left/right paddle */
class Mesh_ {
  constructor() { this.p = []; this.n = []; this.uv = []; this.part = []; this.ix = []; }
  grid(cols, rows, at, part, close = false) {
    const base = this.p.length / 3, P = [];
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) { const v = at(i / cols, j / rows); P.push(v); this.p.push(v[0], v[1], v[2]); this.uv.push(v[3], v[4]); this.part.push(part); }
    const id = (i, j) => j * (cols + 1) + i;
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
      const l = close ? (i + cols - 1) % cols : Math.max(0, i - 1), r = close ? (i + 1) % cols : Math.min(cols, i + 1);
      const a = P[id(l, j)], b = P[id(r, j)], c = P[id(i, Math.max(0, j - 1))], d = P[id(i, Math.min(rows, j + 1))];
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [d[0] - c[0], d[1] - c[1], d[2] - c[2]];
      let x = u[1] * w[2] - u[2] * w[1], y = u[2] * w[0] - u[0] * w[2], z = u[0] * w[1] - u[1] * w[0]; const q = Math.hypot(x, y, z);
      if (q < 1e-9) { x = 1; y = 0; z = 0; } else { x /= q; y /= q; z /= q; }
      this.n.push(x, y, z);
    }
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) this.ix.push(base + id(i, j), base + id(i + 1, j), base + id(i, j + 1), base + id(i + 1, j), base + id(i + 1, j + 1), base + id(i, j + 1));
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute("aPart", new THREE.Float32BufferAttribute(this.part, 1));
    g.setIndex(this.ix);
    return g;
  }
}

export function koiBody(small) {
  const m = new Mesh_(), round = small ? 28 : 44, long = small ? 48 : 84;
  m.grid(round, long, (u, v) => {
    const s = 0.88 * Math.pow(v, 1.25), a = u * Math.PI * 2, c = -Math.cos(a), q = Math.sin(a); // u = 0 is the belly, .5 the back
    const y = c * girth(s, c > 0 ? 2 : 3), z = Math.sign(q) * Math.pow(Math.abs(q), 0.88) * girth(s, 1);
    return [0.45 - s, y - 0.012 * smooth(0.1, 0, s), z, s, 1 - Math.abs(1 - 2 * u)]; // uv: how far along; 1 on the back, 0 under the belly
  }, 0, true);
  // eyes
  for (const side of [-1, 1]) {
    const s = 0.084, e = [0.45 - s, 0.012, side * (girth(s, 1) * 0.875)], out = new THREE.Vector3(0.22, 0.16, side).normalize(), t = new THREE.Vector3(0, 1, 0).cross(out).normalize(), b = t.clone().cross(out);
    m.grid(18, 10, (u, v) => {
      const a = u * Math.PI * 2, k = v * Math.PI * 0.62, r = 0.0128, d = out.clone().multiplyScalar(Math.cos(k)).addScaledVector(t, Math.sin(k) * Math.cos(a)).addScaledVector(b, Math.sin(k) * Math.sin(a));
      return [e[0] + d.x * r, e[1] + d.y * r, e[2] + d.z * r, Math.sin(k), Math.cos(k)];
    }, 1, true);
  }
  // barbels: a short pair on the lip and a longer one at the corner of the mouth
  for (const side of [-1, 1]) for (const [s, len, y] of [[0.018, 0.026, -0.006], [0.036, 0.046, -0.018]]) {
    const z = side * girth(s, 1) * 0.86;
    m.grid(6, 6, (u, v) => {
      const a = u * Math.PI * 2, r = 0.0036 * (1 - v * 0.85), c = v * len;
      return [0.45 - s + Math.cos(a) * r - c * 0.25, y - c * 0.72 + Math.sin(a) * r * 0.4, z + side * (c * 0.62) + Math.sin(a) * r, u, v];
    }, 2, true);
  }
  return m.geometry();
}

export function koiFins(small) {
  const m = new Mesh_(), nu = small ? 12 : 22, nv = small ? 7 : 12, top = (s) => girth(s, 2), low = (s) => girth(s, 3);
  // the tail: two long lobes and a fork
  m.grid(nu * 2, nv, (u, v) => {
    const k = u * 2 - 1, a = Math.abs(k), len = 0.235 * (0.50 + 0.50 * Math.pow(a, 1.35)) * (1 - 0.10 * smooth(0.86, 1, a)), y0 = mix(-0.032, 0.036, u), spread = 0.128 * Math.sign(k) * Math.pow(a, 0.82);
    return [0.45 - 0.862 - len * v * (1 - 0.06 * v), y0 * (1 - v) + spread * Math.pow(v, 0.78) * (0.35 + 0.65 * v) + y0 * v * 0.4, 0.052 * k * a * Math.pow(v, 1.5), u, v];
  }, 3);
  // the back fin: tall in front, then a long low skirt
  m.grid(nu, nv, (u, v) => {
    const s = mix(0.335, 0.655, u), h = 0.088 * smooth(-0.02, 0.10, u) * mix(1, 0.42, smooth(0.08, 0.75, u)) * (1 + 0.12 * smooth(0.8, 1, u));
    return [0.45 - s - v * h * mix(0.85, 1.05, u), top(s) - 0.012 + h * v * (1 - 0.20 * v), h * 0.42 * v * v, u, v];
  }, 3);
  // the small fin under the tail
  m.grid(8, nv, (u, v) => { const s = mix(0.665, 0.735, u), h = 0.085 * mix(1, 0.55, u); return [0.45 - s - v * h * 0.78, -low(s) + 0.012 - h * v * 0.72, 0, u, v]; }, 3);
  // the paired fins: big rounded paddles behind the gills, smaller ones under the belly
  for (const side of [-1, 1]) {
    const paddle = (s, y, z, len, turn, fan, drop, part) => m.grid(nu, nv, (u, v) => {
      const k = u * 2 - 1, a = turn + k * fan, r = len * (1 - 0.10 * k) * mix(0.42, 1.04, Math.sqrt(1 - k * k * k * k)), w = 0.018 * k * (1 - v);
      return [0.45 - s - Math.sin(a) * r * v - w, y - drop * r * v * (0.6 + 0.4 * v), side * (z + Math.cos(a) * r * v), u, v];
    }, part);
    paddle(0.205, -0.042, 0.068, 0.158, 0.62, 0.60, 0.20, side < 0 ? 4 : 5);
    paddle(0.455, -0.074, 0.040, 0.092, 0.82, 0.48, 0.42, side < 0 ? 4 : 5);
  }
  return m.geometry();
}

/* how a straight fish becomes a swimming one. uSwim: beat, reach of the beat, turn, arch · uPaddle: how the paddles are held */
export const SWIM = /* glsl */ `
  uniform vec4 uSwim; uniform vec2 uPaddle; attribute float aPart;
  void swim(inout vec3 p, inout vec3 n, vec2 fin){
    if (aPart > 3.5) { float o = fin.y*fin.y, side = aPart < 4.5 ? -1. : 1.; float z0 = side*.06; float lift = uPaddle.x + .10*sin(uSwim.x*.55 + side*.5 - fin.y*1.6);
      p.y += lift*o*.13; p.x -= uPaddle.y*fin.y*abs(p.z - z0)*.95; p.z = mix(p.z, z0 + (p.z - z0)*.42, uPaddle.y*step(.001, fin.y)); }
    float s = .45 - p.x, trail = aPart > 2.5 && aPart < 3.5 ? fin.y*fin.y : 0.;
    float A = uSwim.y*(.010 + .02*s + .125*s*s*s), dA = uSwim.y*(.02 + .375*s*s), w = uSwim.x - s*5.4 - trail*.55, c = s - .33;
    float z = A*sin(w) + uSwim.z*c*c, dz = dA*sin(w) - 5.4*A*cos(w) + 2.*uSwim.z*c;
    float y = -uSwim.w*c*c, dy = -2.*uSwim.w*c;
    n.x += n.z*dz + n.y*dy; n = normalize(n);
    p.z += z; p.y += y; p.x += .5*uSwim.z*uSwim.z*c*c*c*.6; }`;

/* the skin. vK: how far along, how far round (1 back, 0 belly); vO: the point on the straight fish */
export const SKIN_PARS = /* glsl */ `
  uniform vec4 uKoi; uniform vec3 uHi, uSkin; varying vec2 vK; varying vec3 vO; varying float vPart;
  float kh(vec3 p){ p = fract(p*vec3(.1031,.1030,.0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y)*p.z); }
  float kn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3. - 2.*f);
    return mix(mix(mix(kh(i), kh(i+vec3(1,0,0)), f.x), mix(kh(i+vec3(0,1,0)), kh(i+vec3(1,1,0)), f.x), f.y), mix(mix(kh(i+vec3(0,0,1)), kh(i+vec3(1,0,1)), f.x), mix(kh(i+vec3(0,1,1)), kh(i+vec3(1,1,1)), f.x), f.y), f.z); }
  // overlapping scales, each lying over the one behind it. x: height, y: shadow at the rim, z: a number of its own
  vec3 scales(vec2 q){ vec3 r = vec3(0., 0., .5);
    for (int j = 1; j >= -1; j--) for (int i = -1; i <= 1; i++) { float cx = floor(q.x) + float(j), odd = mod(cx, 2.)*.5, cy = floor(q.y - odd) + float(i) + odd + .5; vec2 c = vec2(cx - .1, cy);
      vec2 d = (q - c)*vec2(.68, 1.55); float l = length(d); if (q.x > c.x - .5 && l < 1.) r = vec3(l, smoothstep(.70, 1., l), kh(vec3(cx, cy*2., 3.))); }
    return r; }
  // the pattern, laid out by hand the way a breeder would judge it. p: along the fish, and round it from the ridge of the back
  float spot(vec2 p, vec2 c, vec2 r){ return (1. - length((p - c)/r))*min(r.x, r.y); }
  vec2 pattern(vec3 o, float s, float t, float jag){
    vec2 p = vec2(s, t*.30); vec3 q = o*vec3(1., .8, 1.) + uKoi.y*7.3; vec2 r = vec2(-1.); float body = smoothstep(.12, .26, s); p += (vec2(kn(q*8. + 60.), kn(q*8. + 80.)) - .5)*vec2(.115, .150)*mix(.35, 1., body);
    float w = (kn(q*15.) - .5)*.060*mix(.5, 1., body) + (kn(q*34. + 4.) - .5)*.022 + jag*.011, v = (kn(q*17. + 21.) - .5)*.056 + (kn(q*37. + 9.) - .5)*.024 + jag*.011;
    if (uKoi.x < .5) r.x = max(max(spot(p, vec2(.112, .000), vec2(.056, .046)), spot(p, vec2(.300, .018), vec2(.098, .098))), max(spot(p, vec2(.515, -.022), vec2(.078, .080)), spot(p, vec2(.715, .012), vec2(.052, .070)))); // kohaku
    else if (uKoi.x < 1.5) { r.x = max(max(spot(p, vec2(.130, -.022), vec2(.066, .050)), spot(p, vec2(.350, .030), vec2(.094, .090))), spot(p, vec2(.610, -.018), vec2(.088, .080)));                                         // showa
      vec2 b = vec2(p.x - .115, p.y - (p.x - .09)*.75 - .012); r.y = max(max(spot(b, vec2(0.), vec2(.092, .027)), spot(p, vec2(.262, -.070), vec2(.066, .056))), max(max(spot(p, vec2(.470, .020), vec2(.044, .100)), spot(p, vec2(.520, -.105), vec2(.080, .040))), spot(p, vec2(.735, .010), vec2(.040, .070)))); }
    else if (uKoi.x < 2.5) { r.x = spot(vec2(s, o.z), vec2(.118, 0.), vec2(.044, .040)); w *= .30; }                                                                                                                       // tancho
    else if (uKoi.x < 3.5) return vec2(0.);                                                                                                                                                                              // ogon
    else if (uKoi.x < 4.5) { r.x = max(max(spot(p, vec2(.108, .006), vec2(.050, .044)), spot(p, vec2(.345, -.022), vec2(.112, .092))), spot(p, vec2(.640, .016), vec2(.086, .078)));                                          // sanke
      r.y = max(max(spot(p, vec2(.262, .058), vec2(.034, .026)), spot(p, vec2(.405, .048), vec2(.030, .036))), max(spot(p, vec2(.500, -.030), vec2(.040, .030)), spot(p, vec2(.690, -.040), vec2(.032, .022)))); v *= .62; }
    else return vec2(smoothstep(.52, .56, abs(t) + (kn(q*9.) - .5)*.35)*smoothstep(.0, .1, s), 0.);                                                                                                                      // asagi
    return smoothstep(vec2(-.0035), vec2(.0045), r + vec2(w, v)); }`;

export const SKIN = {
  koi: /* glsl */ `{ float s = vK.x, back = vK.y, t = (1. - back)*(vO.z < 0. ? -1. : 1.); vec3 col; float gloss = .30, bump = 0.;
    if (vPart > 1.5) { col = uSkin*vec3(.90,.80,.70); }
    else if (vPart > .5) { float r = vK.x; col = mix(vec3(.003), vec3(.10,.062,.022), smoothstep(.66,.70,r)); col = mix(col, vec3(.010), smoothstep(.80,.90,r)); gloss = .06; }
    else {
      vec2 q = vec2(s*47., t*12.); float fw = max(fwidth(q.x), fwidth(q.y)), fine = 1. - smoothstep(.35, 1.1, fw), on = smoothstep(.180, .225, s + .14*(back - .5)*(back - .5))*smoothstep(.03, .22, back);
      vec3 sc = scales(q); float a = fine*on, soft = kn(vO*9. + 3.), mott = kn(vO*38.); vec2 hs = pattern(vO, s, t, (.55 - sc.x + (sc.z - .5)*.7)*a);
      // skin like porcelain: warm on the head, cool on the shoulders, a blush under the belly
      col = uSkin*mix(vec3(1.02,.90,.82), mix(vec3(1.02,.985,.93), vec3(.97,.99,1.01), smoothstep(.16,.34,s)), smoothstep(.12,.50,back))*(.88 + .10*soft)*mix(.80, 1., smoothstep(.30, .80, back));
      if (uKoi.x > 4.5) { col = mix(vec3(.62,.66,.68), vec3(.10,.16,.22), smoothstep(.30,.75,back)); col = mix(col, vec3(.66,.72,.74), sc.y*a*.75*smoothstep(.3,.6,back)); col = mix(col, vec3(.74,.76,.75), smoothstep(.21,.15,s)*.75); }
      // red lies in the skin, not on it: deep along the back, orange where it thins toward the edge and the flanks
      float deep = smoothstep(.45, .95, back)*.55 + soft*.45; vec3 hi = mix(uHi*vec3(1.08,1.60,1.4), uHi*vec3(.78,.52,.65), deep)*(.90 + .20*mott); hi = mix(hi*vec3(1.08,1.6,1.5), hi, smoothstep(.55, 1., hs.x));
      col = mix(col, hi, hs.x*(.955 + .045*soft)); col = mix(col, mix(vec3(.034,.036,.044), vec3(.011,.012,.016), smoothstep(.3,.8,back)), hs.y*.97);
      // each scale: a soft shadow under its rim, pearl at its heart, and no two quite alike
      float net = mix(.24, .32, max(hs.x, hs.y)); if (uKoi.x < 4.5) col *= mix(1., (1.045 - .07*sc.x)*(1. - net*sc.y*sc.y)*(.94 + .12*sc.z), a);
      if (uKoi.x > 2.5 && uKoi.x < 3.5) { col *= mix(1., (.74 + .52*(1. - sc.x))*(.92 + .16*sc.z), a*smoothstep(.2,.8,back)); col *= mix(vec3(1.), vec3(1.10,1.06,.92), smoothstep(.5,1.,back)); gloss = .26; }
      gloss += .10*(sc.z - .5)*a + .07*(mott - .5); bump = (sc.x*.0021 - sc.y*.0017)*a;
      // the ridge of the back, and the line of pores along each side
      col *= 1. - .10*smoothstep(.10, .0, abs(t))*smoothstep(.2,.3,s); col *= 1. - .16*a*smoothstep(.030, .0, abs(back - .47))*smoothstep(.45, .1, sc.x);
      // the head: bare skin over bone, a gill cover, nostrils, a mouth
      float head = smoothstep(.205,.165,s); bump += head*(kn(vO*vec3(46.,46.,60.)) - .5)*.0007; col *= 1. - head*.10*smoothstep(.020,.0,abs(abs(vO.z) - .030 - .05*(s - .06)))*smoothstep(.6,.85,back)*smoothstep(.05,.09,s);
      float gill = s - (.186 + .030*cos((back - .42)*4.6)), g_ = smoothstep(.0075, .0, abs(gill))*smoothstep(.08,.22,back)*smoothstep(.88,.66,back); col *= 1. - .42*g_; bump += smoothstep(.014, -.008, gill)*.0032*smoothstep(.90,.66,back);
      col = mix(col, col*vec3(1.05,.84,.79), smoothstep(.17,.09,s)*smoothstep(.55,.3,back)*.55);
      float nos = length(vec2(s - .046, (abs(vO.z) - .0235)*1.2)); col *= 1. - .62*smoothstep(.0046, .0018, nos)*step(.6, back);
      float lip = smoothstep(.0040, .0, abs(s - .0125 - .010*abs(vO.z)*18.))*smoothstep(.50,.40,back)*smoothstep(.12,.3,back); col *= 1. - .45*lip;
      float ring = length(vec2(s - .084, (vO.y - .012)*1.05)); col *= 1. - .50*smoothstep(.0220, .0110, ring)*step(.02, abs(vO.z));
      gloss = mix(gloss, .40, head); gOcc = mix(.55, 1., smoothstep(.0,.40,back)); }
    diffuseColor.rgb = col; gRough = gloss; gBump = bump*uKoi.z; }`,
  fin: /* glsl */ `{ float n = vPart > 3.5 ? 13. : 19., u = vK.x*n, fw = fwidth(u), ray = abs(fract(u) - .5)*2., split = abs(fract(u*2.) - .5)*2.; ray = mix(smoothstep(.45, 1., ray), smoothstep(.45, 1., split)*.8, smoothstep(.35,.70,vK.y)); ray = mix(ray, .35, smoothstep(.25, .8, fw));
    vec3 o = vec3(vO.x, max(vO.y, -.03), vO.z); vec2 hs = pattern(o, clamp(.45 - vO.x, 0., .80), 0., 0.); float root = smoothstep(.62, .02, vK.y + (kn(vO*26.) - .5)*.35);
    vec3 col = uSkin*mix(vec3(1.0,.965,.91), vec3(.90,.95,.98), vK.y); if (uKoi.x < 4.5) col = mix(col, uHi*vec3(1.1,1.7,1.5), hs.x*root*.80*step(vPart, 3.5)); if (uKoi.x > 4.5) col = mix(vec3(.60,.64,.66), uHi, root*step(3.5, vPart));
    if (uKoi.x > .5 && uKoi.x < 1.5) col = mix(col, vec3(.02,.02,.026), root*(vPart > 3.5 ? .95 : hs.y*.9)); // showa: black at the root of the paddles
    col *= .93 + .13*ray; float ragged = 1. - smoothstep(.955, 1., vK.y + .020*kn(vec3(vK.x*24., 3., uKoi.y)));
    float thin = mix(.97, mix(.40, .64, ray), smoothstep(.0, .70, vK.y)); // flesh at the root, glass at the edge
    diffuseColor.rgb = col; diffuseColor.a = ragged*thin; if (diffuseColor.a < .04) discard; gRough = .30; gBump = ray*.0009*uKoi.z; gOcc = .95; }`,
};

/* every kind there is: its pattern, the colour of it, and the colour of the skin */
const EVERY = [
  { kind: 0, seed: 0.13, hi: [0.66, 0.052, 0.013], skin: [0.76, 0.735, 0.685] }, // kohaku
  { kind: 3, seed: 0.40, hi: [0.80, 0.40, 0.05], skin: [0.80, 0.50, 0.130], metal: 0.42 }, // ogon
  { kind: 1, seed: 0.71, hi: [0.64, 0.046, 0.012], skin: [0.75, 0.730, 0.690] }, // showa
  { kind: 2, seed: 0.22, hi: [0.66, 0.030, 0.014], skin: [0.78, 0.765, 0.725] }, // tancho
  { kind: 4, seed: 0.57, hi: [0.68, 0.064, 0.014], skin: [0.76, 0.735, 0.685] }, // sanke
  { kind: 5, seed: 0.90, hi: [0.60, 0.130, 0.040], skin: [0.72, 0.74, 0.74] }, // asagi
];

/* the ones that live in the water: one fish for each */
export const KINDS = [EVERY[0], EVERY[1]]; // kohaku and ogon
