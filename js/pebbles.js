/* ==========================================================================
   New Deal — two glass pebbles, the app's own mark made real

   Purple is the artist, blue is the label. They lie on the page like paperweights:
   apart at first, each going down the page with its own side's screens, and
   together at the end, where the glass turns deep blue. That is the deal.

   The page is flat, so it is drawn flat (the name and the screens, into a picture);
   then the glass is traced over it, one ray for each point: in through the top, tinted
   by how far it goes, bent, out of the bottom, and onto the picture. Lengths are in
   pixels, x right, y down, z towards you. It only draws when something has moved.
   ========================================================================== */
const clamp = (a, b, v) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t;
const ease = (t) => t * t * t * (t * (6 * t - 15) + 10);

const QUAD = `#version 300 es
uniform vec4 uBox; uniform vec2 uSize; out vec2 vAt; out vec2 vPx;
void main(){ vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1); vPx = uBox.xy + c*uBox.zw; vAt = c; gl_Position = vec4(vPx/uSize*2. - 1., 0., 1.); gl_Position.y *= -1.; }`;

/* the flat things: the name (uKind 0), a phone (1) and the shadow it stands in (2) */
const FLAT = `#version 300 es
precision highp float; in vec2 vAt, vPx; out vec4 o;
uniform int uKind; uniform vec4 uRect; uniform vec3 uInk; uniform float uNight, uUp, uDpr; uniform sampler2D uPic;
float rr(vec2 p, vec2 h, float r){ vec2 q = abs(p) - h + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
void main(){
  if (uKind == 0) { o = vec4(uInk, 1.)*texture(uPic, vAt).a; return; }
  vec2 h = uRect.zw*.5, p = vPx - uRect.xy - h; float w = uRect.z;
  if (uKind == 2) { float s = w*(.05 + .05*uUp); float d = rr(p - vec2(.5, .62)*w*(.035 + .05*uUp), h - s*.4, w*.15); o = vec4(0., 0., 0., (1. - smoothstep(-s, s*1.5, d))*mix(.30, .62, uNight)); return; }
  float d = rr(p, h, w*.15), e = w*.026, i = rr(p, h - e, w*.128), a = clamp(.5 - d*uDpr, 0., 1.);
  vec3 body = mix(vec3(.055), vec3(.035), uNight) + smoothstep(1.6, .2, abs(d + 1.)*uDpr*.7)*mix(.10, .22, uNight)*clamp(.6 - (p.x + p.y)/(w*2.4), 0., 1.);
  vec3 c = mix(body, texture(uPic, (p/(h - e))*.5 + .5).rgb, clamp(.5 - i*uDpr, 0., 1.));
  o = vec4(c*a, a); }`;

/* the shape of them, and where a line goes in and out */
const EGG = `uniform vec4 uEgg[2]; uniform vec2 uLift; uniform vec3 uLamp;
const float B = .71, C = .46, IOR = 1.46;
// how much of each colour the glass takes out of the light, for one half-length of glass
const vec3 SIG[2] = vec3[2](vec3(.62, 1.55, .07), vec3(2.3, .82, .03));
const vec3 HUE[2] = vec3[2](vec3(.36, .13, 1.), vec3(.03, .22, 1.));

float taper(float x){ return 1. - .15*x - .05*x*x; }
vec3 into(int i, vec3 p){ vec4 e = uEgg[i]; p.xy -= e.xy; p.z -= e.z*(C + uLift[i]); float c = cos(e.w), s = sin(e.w); return vec3(c*p.x + s*p.y, -s*p.x + c*p.y, p.z)/e.z; }
vec3 back(int i, vec3 v){ float a = uEgg[i].w, c = cos(a), s = sin(a); return vec3(c*v.x - s*v.y, s*v.x + c*v.y, v.z); }
vec3 turn(int i, vec3 v){ float a = uEgg[i].w, c = cos(a), s = sin(a); return vec3(c*v.x + s*v.y, -s*v.x + c*v.y, v.z)/uEgg[i].z; }
vec3 normal(int i, vec3 q){ float k = taper(q.x), y = q.y/B, z = q.z/C; return normalize(back(i, vec3(q.x + (y*y + z*z)/(k*k*k)*(.15 + .1*q.x), y/(B*k*k), z/(C*k*k)))); }
// where a line goes into a pebble and comes out of it. An ellipsoid whose girth changes along it, so: guess the girth, look, guess again
bool cross_(int i, vec3 ro, vec3 rd, out vec2 t){
  vec3 q = into(i, ro), d = turn(i, rd); vec2 k = vec2(1.); t = vec2(0.);
  for (int n = 0; n < 4; n++) for (int s = 0; s < 2; s++) {
    vec3 g = vec3(1., 1./(B*k[s]), 1./(C*k[s])), O = q*g, D = d*g; float a = dot(D, D), b = dot(O, D), h = b*b - a*(dot(O, O) - 1.);
    if (h < 0.) { if (n > 0) return false; h = 0.; }
    t[s] = (-b + (s == 0 ? -1. : 1.)*sqrt(h))/a; k[s] = taper(clamp(q.x + d.x*t[s], -1., 1.)); }
  return t.y > t.x; }

`;

/* the light they gather: a net of rays from the window is thrown through each pebble onto the page. Where the net
   bunches up, the page is brighter; that is all a caustic is */
const NET = 150;
const THROW = `#version 300 es
precision highp float; uniform vec2 uSize; uniform int uWhich; out vec2 vFrom; out vec3 vTint; out float vThrough;
${EGG}
void main(){
  const int N = ${NET}; int cell = gl_VertexID/6, k = gl_VertexID%6; ivec2 c = ivec2(cell%N, cell/N) + ivec2(k == 1 || k == 3 || k == 5 ? 1 : 0, k == 2 || k == 4 || k == 5 ? 1 : 0);
  vec2 u = (vec2(c)/float(N)*2. - 1.)*1.06; int i = uWhich; float a = uEgg[i].z; vec3 l = uLamp, x = normalize(cross(l, vec3(0., 0., 1.))), y = cross(x, l);
  vec3 ro = vec3(uEgg[i].xy, a*(C + uLift[i])) + (x*u.x + y*u.y + l*3.)*a; vec2 t; vFrom = u*a; vThrough = 0.; vTint = vec3(0.); gl_Position = vec4(2., 2., 0., 1.);
  vec3 h = ro - l*(ro.z/l.z);
  if (cross_(i, ro, -l, t)) {
    vec3 p = ro - l*t.x, n = normal(i, into(i, p)), r = refract(-l, n, 1./IOR); float f = 1. - pow(1. - max(dot(l, n), 0.), 5.); vec2 q;
    if (cross_(i, p, r, q)) { vec3 e = p + r*q.y, o = refract(r, -normal(i, into(i, e)), IOR); h = e + r*0.; if (dot(o, o) > .01 && o.z < -.04) { h = e + o*(max(e.z, 0.)/-o.z); vThrough = 1.; vec2 w; vec3 od = SIG[i]*q.y/a; if (cross_(1 - i, p, r, w)) od += SIG[1 - i]*max(min(w.y, q.y) - max(w.x, 0.), 0.)/uEgg[1 - i].z; vTint = exp(-od*.8)*f; } } }
  gl_Position = vec4((h.xy/uSize*2. - 1.)*vec2(1., -1.), 0., 1.); }`;
const NETTED = `#version 300 es
precision highp float; in vec2 vFrom; in vec3 vTint; in float vThrough; out vec4 o; uniform vec3 uLamp; uniform float uTexel;
void main(){ if (vThrough < .995) discard; vec2 a = dFdx(vFrom), b = dFdy(vFrom); o = vec4(vTint*min(abs(a.x*b.y - a.y*b.x)/(uTexel*uTexel*uLamp.z), 9.), 1.); }`;

const GLASS = `#version 300 es
precision highp float; in vec2 vAt, vPx; out vec4 o;
uniform sampler2D uPage, uGather; uniform vec2 uSize; uniform vec3 uBg; uniform float uNight, uVeil, uDpr;
${EGG}
float box(vec2 p, vec2 h, float s){ vec2 q = abs(p) - h; return smoothstep(s, -s, max(q.x, q.y)); }
// what stands round the page: a tall window up to the left, a low strip of light opposite, a room that is otherwise dim
vec3 room(vec3 d){
  float up = clamp(d.z, 0., 1.); vec3 c = mix(mix(vec3(.62, .61, .58), vec3(.95, .95, .93), up), mix(vec3(.012), vec3(.05, .052, .06), up), uNight);
  vec3 l = uLamp, x = normalize(cross(l, vec3(0., 0., 1.))), y = cross(x, l); float f = dot(d, l);
  if (f > 0.) { vec2 p = vec2(dot(d, x), dot(d, y))/f; float pane = box(p, vec2(.34, .46), .035)*(1. - .85*box(p, vec2(.012, .5), .012)); c += pane*mix(vec3(15.), vec3(11., 11.4, 12.), uNight) + exp(-dot(p, p)*2.2)*mix(.5, .22, uNight); }
  vec3 b = normalize(vec3(.72, .60, .34)); c += smoothstep(.88, .99, dot(d, b))*mix(.55, .5, uNight);
  return c; }

// the light on the page: the window's, less what the glass stops, and what the glass gathers instead
vec3 lit(vec2 q, out vec3 glow){
  float open = 1., near = 1.; vec3 od = vec3(0.); glow = vec3(0.); vec2 uv = vec2(q.x/uSize.x, 1. - q.y/uSize.y);
  for (int i = 0; i < 2; i++) {
    vec2 t; float a = uEgg[i].z; if (distance(q, uEgg[i].xy) > a*2.8) continue;
    if (cross_(i, vec3(q, 0.), uLamp, t)) { float l = (t.y - max(t.x, 0.))/a; open *= 1. - smoothstep(0., .85, l); od += SIG[i]*l; }
    vec3 u = into(i, vec3(q, 0.)); near *= 1. - .5*exp(-4.*max(length(u.xy/vec2(1., B)) - .35, 0.)); }
  if (open < .999) { // the window is wide, so nothing it throws has a hard edge
    float r = max(uEgg[0].z, uEgg[1].z)*.075, sum = 0., lod = max(0., log2(r*float(textureSize(uGather, 0).x)/uSize.x*.42)); for (int k = 0; k < 20; k++) { float f = (float(k) + .5)/20., w = float(k)*2.39996, g = exp(-2.*f); glow += textureLod(uGather, uv + vec2(cos(w), sin(w))*sqrt(f)*r/uSize, lod).rgb*g; sum += g; } glow /= sum; glow = glow/(1. + .30*glow); }
  return vec3(open*.76 + .24*near) + (1. - open)*exp(-od*.9)*.52; }

vec3 linear(vec3 c){ return pow(c, vec3(2.2)); }
vec3 page(vec2 q){ return linear(texture(uPage, vec2(q.x/uSize.x, 1. - q.y/uSize.y)).rgb); }
vec3 ground(vec2 q){ vec3 g, k = lit(q, g), c = page(q); return c*(k + g*.62) + g*uNight*.05; }

vec3 look(vec2 q, vec3 c, out bool hit){
  float cover = 0.; hit = false;
  vec2 ta, tb; vec3 ro = vec3(q, 4000.), rd = vec3(0., 0., -1.);
  float cov[2]; for (int i = 0; i < 2; i++) { vec3 u = into(i, vec3(q, 0.)); float k = B*taper(clamp(u.x, -1., 1.)), e = length(vec2(u.x, u.y/k)); cov[i] = clamp(.5 + (1. - e)*uEgg[i].z*uDpr*mix(k, 1., abs(u.x)), 0., 1.); }
  bool A = cov[0] > 0. && cross_(0, ro, rd, ta), Bb = cov[1] > 0. && cross_(1, ro, rd, tb);
  if (A || Bb) {
    hit = true;
    int i = !A ? 1 : !Bb ? 0 : ta.x < tb.x ? 0 : 1; cover = max(A ? cov[0] : 0., Bb ? cov[1] : 0.);
    vec3 p = ro + rd*(i == 0 ? ta.x : tb.x), n = normal(i, into(i, p));
    // where they meet they have run together: the surface rounds over from one to the other
    if (A && Bb) { int j = 1 - i; float gap = abs(ta.x - tb.x)/min(uEgg[0].z, uEgg[1].z), w = .5*(1. - smoothstep(0., .36, gap)); vec3 m = normal(j, into(j, ro + rd*(j == 0 ? ta.x : tb.x))); n = normalize(mix(n, m, w*min(cov[0], cov[1]))); }
    { vec3 u = into(i, p)*3.1; n = normalize(n + vec3(sin(u.y*1.7 + u.x + 1.3), sin(u.x*1.9 - u.y*.8), 0.)*.010); } // made by hand
    if (n.z < .02) n = normalize(vec3(n.xy, .02));
    float fr = .035 + .965*pow(1. - n.z, 5.); vec3 r = refract(rd, n, 1./IOR), refl = room(reflect(rd, n));
    // through the glass; and at the rim, where light can't get out, round the inside of it until it can
    vec3 od = vec3(0.), hue = vec3(0.), see = vec3(0.), at = p, seam = vec3(0.); float all = 0., both = 0., away = 0., left = 1.;
    for (int b = 0; b < 4; b++) {
      vec2 t[2]; bool in_[2]; for (int j = 0; j < 2; j++) in_[j] = cross_(j, at, r, t[j]);
      int last = i; float far = in_[i] ? max(t[i].y, 0.) : 0.; int o_ = 1 - i;
      if (in_[o_] && t[o_].x < far + .5 && t[o_].y > far) { far = t[o_].y; last = o_; }
      if (b == 0 && in_[o_] && t[o_].x > 0. && t[o_].x < far) { vec3 m = at + r*t[o_].x, nn = normal(o_, into(o_, m)); float g = clamp(1. + dot(r, nn), 0., 1.); seam = room(reflect(rd, nn))*(.004 + .05*pow(g, 4.))*smoothstep(0., .3, t[o_].x/uEgg[i].z); }
      float l[2]; for (int j = 0; j < 2; j++) { l[j] = in_[j] ? max(min(t[j].y, far) - max(t[j].x, 0.), 0.)/uEgg[j].z : 0.; od += SIG[j]*l[j]*(b == 0 ? 1. : .22); hue += HUE[j]*l[j]; all += l[j]; }
      both += min(l[0], l[1]);
      vec3 e = at + r*far, ne = -normal(last, into(last, e));
      if (in_[0] && in_[1] && t[1 - last].y > 0.) { int j = 1 - last; float w = .5*(1. - smoothstep(0., .36, (far - t[j].y)/uEgg[last].z)); ne = normalize(mix(ne, -normal(j, into(j, at + r*t[j].y)), w)); } // the underside has run together too
      if (b == 0) away = clamp(.5 - .575*dot(ne, uLamp)*-1., 0., 1.);
      vec3 out_ = refract(r, ne, IOR); float cs = clamp(-dot(r, ne), 0., 1.), f = .035 + .965*pow(1. - cs, 5.);
      if (dot(out_, out_) > .01) {
        vec3 s; if (out_.z > -.03) s = room(out_)*.8;
        else { vec2 h = e.xy + out_.xy*(max(e.z, 0.)/-out_.z), d = h - q; vec3 g, k = lit(h, g); s = vec3(page(q + d*.985).r, page(h).g, page(q + d*1.015).b)*(k + g*.6) + g*uNight*.03; }
        see += s*exp(-od)*left*(1. - f); left *= f; if (left < .1) break; }
      at = e; r = reflect(r, ne); i = last; }
    hue /= max(all, 1e-3); see += left*hue*mix(.45, .10, uNight); hue *= exp(-1.6*both*vec3(1.5, 1.3, .25));
    float milk = 1. - exp(-1.3*min(all, 1.6)); // a little light stays in it, brightest on the side away from the window
    vec3 body = see + hue*milk*(mix(.07, .022, uNight) + mix(.34, .46, uNight)*pow(away, 3.)) + seam;
    c = mix(c, mix(body, refl, fr), cover); }
  return min(c, vec3(4.)); }

uniform int uTaps;
void main(){
  bool hit; vec3 under = ground(vPx), c = look(vPx, under, hit); // on a coarse screen, look four times where there is glass
  if (hit && uTaps > 1) { bool h; float e = .25/uDpr; c = min(c, 1.2); for (int k = 0; k < 4; k++) c += min(look(vPx + e*vec2(k == 0 || k == 3 ? -1.4 : 1.4, k < 2 ? -1.4 : 1.4)*(k%2 == 0 ? vec2(1., .5) : vec2(.5, 1.)), under, h), 1.2); c /= 5.; }
  c = c/(1. + max(max(c.r, max(c.g, c.b)) - .92, 0.)); // only the window is brighter than paper
  c = pow(clamp(c, 0., 1.), vec3(1./2.2)); c = mix(c, uBg, uVeil);
  c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233)))*43758.5453) - .5)/255.;
  o = vec4(c, 1.); }`;

export async function createPebbles({ canvas, reduced, ticker, colors, title, phones, stages, onProgress = () => {} }) {
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, powerPreference: "high-performance" });
  if (!gl) return null;
  const make = (fs, vs = QUAD) => {
    const p = gl.createProgram(); for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); }
    gl.linkProgram(p); return p; };
  const ext = gl.getExtension("KHR_parallel_shader_compile"), flat = make(FLAT), glass = make(GLASS), net = make(NETTED, THROW);
  if (ext) while (!gl.getProgramParameter(glass, ext.COMPLETION_STATUS_KHR)) await new Promise((r) => setTimeout(r, 8));
  for (const p of [flat, glass, net]) if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getAttachedShaders(p).map((s) => gl.getShaderInfoLog(s)).join("\n") + gl.getProgramInfoLog(p));
  const at = (p) => { const m = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const u = gl.getActiveUniform(p, i).name.replace("[0]", ""); m[u] = gl.getUniformLocation(p, u); } return m; }, F = at(flat), G = at(glass), T = at(net), half = gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float");
  gl.bindVertexArray(gl.createVertexArray());
  const texture = (mips) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t; };
  onProgress(0.25);

  // the screens, all of them on the card before the page is shown
  let have = 0; const aniso = gl.getExtension("EXT_texture_filter_anisotropic");
  await Promise.all(phones.map(async (p) => {
    const img = new Image(); img.src = p.src; await img.decode(); p.tex = texture(true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.generateMipmap(gl.TEXTURE_2D);
    if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4); p.up = 0; p.upTo = 0; onProgress(0.25 + (++have / phones.length) * 0.65); }));

  const S = { veil: 1, x: 0, y: 0 }, page = { tex: texture(false), fb: gl.createFramebuffer() }, gather = { tex: texture(true), fb: gl.createFramebuffer(), w: 1, h: 1 }, word = { tex: texture(true), box: null };
  let W = 0, H = 0, dpr = 1, keys = [], ink = [1, 1, 1], bg = [0, 0, 0], night = 1, dirty = true, held = null;
  const eggs = [0, 1].map(() => ({ x: 0, y: 0, a: 1, r: 0, z: 0, vx: 0, vy: 0, dx: 0, dy: 0, set: false }));
  const lamp = { x: 0, y: 0, tx: 0, ty: 0 };

  function letter() { // the name, set in type, as large as the page allows
    const t = title.rect(), c = document.createElement("canvas"), g = c.getContext("2d"), pad = t.size * 0.2, k = Math.min(dpr, 2);
    c.width = Math.ceil((t.w + pad * 2) * k); c.height = Math.ceil((t.h + pad * 2) * k); g.scale(k, k);
    g.font = `${title.weight} ${t.size}px ${title.family}`; g.letterSpacing = `${-0.045 * t.size}px`; g.textAlign = "center"; g.textBaseline = "alphabetic"; g.fillStyle = "#fff";
    t.lines.forEach((s, i) => g.fillText(s, pad + t.w / 2 - 0.022 * t.size, pad + t.size * (0.78 + i * 0.9)));
    word.box = [t.x - pad, t.y - pad, t.w + pad * 2, t.h + pad * 2];
    gl.bindTexture(gl.TEXTURE_2D, word.tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D);
  }
  function resize() {
    W = canvas.clientWidth; H = canvas.clientHeight; dpr = Math.min(window.devicePixelRatio || 1, 2); if (W * H * dpr * dpr > 5.2e6) dpr = Math.sqrt(5.2e6 / (W * H));
    const w = Math.round(W * dpr), h = Math.round(H * dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w; canvas.height = h; gl.bindTexture(gl.TEXTURE_2D, page.tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, page.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, page.tex, 0);
      gather.w = Math.ceil(W * Math.min(dpr, 1.5) * 0.6); gather.h = Math.ceil(H * Math.min(dpr, 1.5) * 0.6); gl.bindTexture(gl.TEXTURE_2D, gather.tex); half ? gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, gather.w, gather.h, 0, gl.RGBA, gl.HALF_FLOAT, null) : gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gather.w, gather.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, gather.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, gather.tex, 0); }
    phones.forEach((p) => (p.box = p.rect())); keys = stages(W, window.innerHeight); letter(); dirty = true;
  }
  function recolor() { const c = colors(); bg = c.bg.map((v) => v / 255); ink = c.ink.map((v) => v / 255); night = c.night ? 1 : 0; dirty = true; }

  // where the two of them should be when the page has come this far
  function goal(i, y) {
    let k = 0; while (k < keys.length - 2 && y > keys[k + 1].at) k++;
    const A = keys[k], B = keys[k + 1], t = ease(clamp(0, 1, (y - A.at) / (B.at - A.at))), a = A.eggs[i], b = B.eggs[i];
    return { x: mix(a.x, b.x, t), y: mix(a.y, b.y, t), a: mix(a.a, b.a, t), r: mix(a.r, b.r, t), z: Math.sin(t * Math.PI) * 0.35 };
  }
  function step(dt) {
    const y = window.scrollY, h = Math.min(dt, 0.034); let moving = false;
    eggs.forEach((e, i) => {
      const g = goal(i, y);
      if (!e.set || reduced) { Object.assign(e, g, { set: true, dx: 0, dy: 0 }); }
      // a touch behind the page, as something heavy would be; and back to its place when it is let go
      if (held && held.i === i) { const nx = held.x - g.x, ny = held.y + y - g.y; e.vx = mix(e.vx, (nx - e.dx) / h, 0.3); e.vy = mix(e.vy, (ny - e.dy) / h, 0.3); e.dx += (nx - e.dx) * (1 - Math.exp(-h * 18)); e.dy += (ny - e.dy) * (1 - Math.exp(-h * 18)); }
      else { e.vx += (-e.dx * 26 - e.vx * 8.4) * h; e.vy += (-e.dy * 26 - e.vy * 8.4) * h; e.dx += e.vx * h; e.dy += e.vy * h; }
      const f = reduced ? 1 : 1 - Math.exp(-h * 9), was = [e.x, e.y, e.r, e.a, e.z];
      e.gx = mix(e.gx ?? g.x, g.x, f); e.gy = mix(e.gy ?? g.y, g.y, f);
      e.x = e.gx + e.dx; e.y = e.gy + e.dy; e.a = mix(e.a, g.a, f); e.r = mix(e.r, g.r + clamp(-0.5, 0.5, e.vx * 0.00035), f); e.z = mix(e.z, held && held.i === i ? 0.3 : g.z, f);
      if ([e.x, e.y, e.r * 200, e.a, e.z * 200].some((v, n) => Math.abs(v - was[n] * (n === 2 || n === 4 ? 200 : 1)) > 0.02)) moving = true;
    });
    if (!reduced) { const f = 1 - Math.exp(-h * 3); lamp.x += (lamp.tx - lamp.x) * f; lamp.y += (lamp.ty - lamp.y) * f; if (Math.abs(lamp.tx - lamp.x) + Math.abs(lamp.ty - lamp.y) > 0.002) moving = true; }
    for (const p of phones) if (Math.abs(p.upTo - p.up) > 0.002) { p.up += (p.upTo - p.up) * (1 - Math.exp(-h * 9)); moving = true; }
    return moving;
  }
  function draw() {
    const y = window.scrollY, w = canvas.width, h = canvas.height;
    gl.viewport(0, 0, w, h); gl.bindFramebuffer(gl.FRAMEBUFFER, page.fb); gl.clearColor(...bg, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(flat); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.activeTexture(gl.TEXTURE0);
    gl.uniform2f(F.uSize, W, H); gl.uniform1i(F.uPic, 0); gl.uniform1f(F.uNight, night); gl.uniform1f(F.uDpr, dpr); gl.uniform3fv(F.uInk, ink);
    const quad = (kind, x, t, ww, hh) => { gl.uniform1i(F.uKind, kind); gl.uniform4f(F.uBox, x, t, ww, hh); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };
    const b = word.box; if (b[1] - y + b[3] > 0) { gl.bindTexture(gl.TEXTURE_2D, word.tex); quad(0, b[0], b[1] - y, b[2], b[3]); }
    for (const p of phones) { const q = p.box, s = 1 + p.up * 0.025, pw = q.w * s, ph = q.h * s, x = q.x - (pw - q.w) / 2, t = q.y - y - (ph - q.h) / 2 - p.up * 6, m = pw * 0.4; if (t + ph + m < 0 || t - m > H) continue;
      gl.uniform4f(F.uRect, x, t, pw, ph); gl.uniform1f(F.uUp, p.up); gl.bindTexture(gl.TEXTURE_2D, p.tex); quad(2, x - m, t - m, pw + m * 2, ph + m * 2); quad(1, x - 1, t - 1, pw + 2, ph + 2); }
    const lx = -0.52 + lamp.x * 0.16, ly = -0.56 + lamp.y * 0.14, n = Math.hypot(lx, ly, 0.92), at_ = eggs.flatMap((e) => [e.x, e.y - y, e.a, e.r]);
    const place = (u) => { gl.uniform2f(u.uSize, W, H); gl.uniform4fv(u.uEgg, at_); gl.uniform2f(u.uLift, eggs[0].z, eggs[1].z); gl.uniform3f(u.uLamp, lx / n, ly / n, 0.92 / n); };
    gl.viewport(0, 0, gather.w, gather.h); gl.bindFramebuffer(gl.FRAMEBUFFER, gather.fb); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); gl.blendFunc(gl.ONE, gl.ONE); gl.useProgram(net); place(T); gl.uniform1f(T.uTexel, W / gather.w);
    eggs.forEach((e, i) => { if (e.y - y > H + e.a * 2.5 || e.y - y < -e.a * 3 || e.x < -e.a * 2.6 || e.x > W + e.a * 1.5) return; gl.uniform1i(T.uWhich, i); gl.drawArrays(gl.TRIANGLES, 0, NET * NET * 6); });
    gl.bindTexture(gl.TEXTURE_2D, gather.tex); gl.generateMipmap(gl.TEXTURE_2D); gl.disable(gl.BLEND); gl.viewport(0, 0, w, h); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.useProgram(glass); place(G); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, gather.tex); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, page.tex);
    gl.uniform1i(G.uPage, 0); gl.uniform1i(G.uGather, 1); gl.uniform1i(G.uTaps, dpr < 1.5 ? 4 : 1); gl.uniform4f(G.uBox, 0, 0, W, H); gl.uniform1f(G.uNight, night); gl.uniform1f(G.uVeil, S.veil); gl.uniform1f(G.uDpr, dpr); gl.uniform3fv(G.uBg, bg); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  const over = (x, y) => { let best = -1; eggs.forEach((e, i) => { const X = x - e.x, Y = y + window.scrollY - e.y, c = Math.cos(e.r), s = Math.sin(e.r); if (Math.hypot((c * X + s * Y) / e.a, (-s * X + c * Y) / (e.a * 0.71)) < 1) best = i; }); return best; };
  let seenY = -1, seenVeil = -1, frames = 0;
  recolor(); resize(); step(0.016); draw(); gl.finish(); onProgress(1);
  ticker.add((time, ms) => { const moving = step(ms / 1000); if (!moving && !dirty && window.scrollY === seenY && S.veil === seenVeil && !held) return; dirty = false; seenY = window.scrollY; seenVeil = S.veil; frames++; draw(); });
  window.addEventListener("resize", resize);
  return {
    S, recolor, resize, over, eggs,
    lift: (i, on) => { phones[i].upTo = +on; },
    look: (x, y) => { lamp.tx = x; lamp.ty = y; },
    grab: (i, x, y) => { const e = eggs[i]; held = { i, x: e.x, y: e.y - window.scrollY, ox: e.x - x, oy: e.y - window.scrollY - y }; },
    drag: (x, y) => { if (held) { held.x = x + held.ox; held.y = y + held.oy; } }, drop: () => { held = null; }, get held() { return !!held; },
    stats: () => ({ frames, dpr, size: [canvas.width, canvas.height] }), draw: () => { draw(); gl.finish(); },
  };
}
