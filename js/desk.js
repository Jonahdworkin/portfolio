/* ==========================================================================
   The desk — a flat page with one real thing lying on it

   Used by the Apple Music page (New Deal's pebbles came first and have their own,
   js/pebbles.js, and so does Cue's journal, js/journal.js). The name and the screens are drawn flat, into a
   picture. The thing itself is then worked out for each point of the window: what
   it hides, what is seen through it, the shadow it throws. What it is comes from
   its own file (slab.js); this one only knows how to lay a page out,
   move something down it, and light it from one tall window up to the left.

   Lengths are in pixels: x right, y down, z towards you. Nothing is drawn unless
   something has moved.
   ========================================================================== */
export const clamp = (a, b, v) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t;
const ease = (t) => t * t * t * (t * (6 * t - 15) + 10);

const QUAD = `#version 300 es
uniform vec4 uBox; uniform vec2 uSize; out vec2 vAt; out vec2 vPx;
void main(){ vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1); vPx = uBox.xy + c*uBox.zw; vAt = c; gl_Position = vec4(vPx/uSize*2. - 1., 0., 1.); gl_Position.y *= -1.; }`;

/* the flat things: lettering (uKind 0), a phone (1), the shadow under a thing (2), a film (3) */
const FLAT = `#version 300 es
precision highp float; in vec2 vAt, vPx; out vec4 o;
uniform int uKind; uniform vec4 uRect; uniform vec3 uInk; uniform vec2 uFit, uFitB; uniform float uNight, uUp, uDpr, uOn, uRound; uniform sampler2D uPic, uFilm;
float rr(vec2 p, vec2 h, float r){ vec2 q = abs(p) - h + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
vec3 pic(vec2 u){ vec3 a = texture(uPic, (u - .5)*uFit + .5).rgb; return uOn > 0. ? mix(a, texture(uFilm, (u - .5)*uFitB + .5).rgb, uOn) : a; }
void main(){
  if (uKind == 0) { o = vec4(uInk, 1.)*texture(uPic, vAt).a; return; }
  vec2 h = uRect.zw*.5, p = vPx - uRect.xy - h; float w = min(uRect.z, uRect.w), R = w*uRound;
  if (uKind == 2) { float s = w*(.05 + .05*uUp); float d = rr(p - vec2(.5, .62)*w*(.035 + .05*uUp), h - s*.4, R); o = vec4(0., 0., 0., (1. - smoothstep(-s, s*1.5, d))*mix(.30, .62, uNight)); return; }
  float d = rr(p, h, R), a = clamp(.5 - d*uDpr, 0., 1.);
  if (uKind == 3) { o = vec4(pic(p/h*.5 + .5)*a, a); return; }
  float e = w*.026, i = rr(p, h - e, R - e*.85);
  vec3 body = mix(vec3(.055), vec3(.035), uNight) + smoothstep(1.6, .2, abs(d + 1.)*uDpr*.7)*mix(.10, .22, uNight)*clamp(.6 - (p.x + p.y)/(w*2.4), 0., 1.);
  o = vec4(mix(body, pic((p/(h - e))*.5 + .5), clamp(.5 - i*uDpr, 0., 1.))*a, a); }`;

/* what every object is lit by, and the last step before the screen. An object brings two functions:
   float shade(vec2 q, inout vec3 c)  what it does to the page at q
   vec4 look(vec2 q, vec3 under)      what is seen of the thing itself, and how much of the point it covers */
const HEAD = `#version 300 es
precision highp float; in vec2 vAt, vPx; out vec4 o;
uniform sampler2D uPage; uniform vec2 uSize, uTilt; uniform vec3 uBg, uLamp, uX, uY, uN; uniform vec4 uObj; uniform float uNight, uVeil, uDpr, uLift, uTime;
float box(vec2 p, vec2 h, float s){ vec2 q = abs(p) - h; return smoothstep(s, -s, max(q.x, q.y)); }
float hash(float n){ return fract(sin(n*127.1)*43758.5453); }
float wander(float x){ float i = floor(x), f = fract(x); return mix(hash(i), hash(i + 1.), f*f*(3. - 2.*f)); }
vec3 linear(vec3 c){ return pow(c, vec3(2.2)); }
vec3 page(vec2 q){ return linear(texture(uPage, vec2(q.x/uSize.x, 1. - q.y/uSize.y)).rgb); }
// a tall window up to the left, a low strip of light opposite, a room that is otherwise dim
vec3 room(vec3 d){
  float up = clamp(d.z, 0., 1.); vec3 c = mix(mix(vec3(.62, .61, .58), vec3(.95, .95, .93), up), mix(vec3(.012), vec3(.05, .052, .06), up), uNight);
  vec3 l = uLamp, x = normalize(cross(l, vec3(0., 0., 1.))), y = cross(x, l); float f = dot(d, l); vec2 p = vec2(dot(d, x), dot(d, y))/max(f, .02), w = min(fwidth(p), vec2(4.)); // where the bar of the window would be thinner than a pixel, it fades instead of breaking up
  if (f > 0.) { float pane = box(p, vec2(.34, .46), .035)*(1. - .85*box(p, vec2(.012, .5), .012 + w.x)*min(1., .02/max(w.x, 1e-4))); c += pane*mix(vec3(15.), vec3(11., 11.4, 12.), uNight) + exp(-dot(p, p)*2.2)*mix(.5, .22, uNight); }
  c += smoothstep(.88, .99, dot(d, normalize(vec3(.72, .60, .34))))*mix(.55, .5, uNight);
  return c; }
`;
const TAIL = `
void main(){
  vec3 c = page(vPx); shade(vPx, c); vec4 t = look(vPx, c); c = mix(c, min(t.rgb, vec3(4.)), t.a);
  c = c/(1. + max(max(c.r, max(c.g, c.b)) - .92, 0.)); // only the window is brighter than paper
  c = pow(clamp(c, 0., 1.), vec3(1./2.2)); c = mix(c, uBg, uVeil);
  c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233)))*43758.5453) - .5)/255.;
  o = vec4(c, 1.); }`;

export async function createDesk({ canvas, reduced, ticker, colors, title, items, thing, stages, onProgress = () => {} }) {
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, powerPreference: "high-performance" });
  if (!gl) return null;
  const make = (fs) => { const p = gl.createProgram(); for (const [type, src] of [[gl.VERTEX_SHADER, QUAD], [gl.FRAGMENT_SHADER, fs]]) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); } gl.linkProgram(p); return p; };
  const ext = gl.getExtension("KHR_parallel_shader_compile"), flat = make(FLAT), solid = make(HEAD + thing.glsl + TAIL);
  if (ext) while (!gl.getProgramParameter(solid, ext.COMPLETION_STATUS_KHR)) await new Promise((r) => setTimeout(r, 8));
  for (const p of [flat, solid]) if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getAttachedShaders(p).map((s) => gl.getShaderInfoLog(s)).join("\n") + gl.getProgramInfoLog(p));
  const names = (p) => { const m = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const u = gl.getActiveUniform(p, i).name.replace("[0]", ""); m[u] = gl.getUniformLocation(p, u); } return m; }, F = names(flat), G = names(solid);
  gl.bindVertexArray(gl.createVertexArray());
  const texture = (mips) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t; };
  const upload = (t, src) => { gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); gl.generateMipmap(gl.TEXTURE_2D); };
  onProgress(0.25);

  // the screens, all of them on the card before the page is shown
  let have = 0; const aniso = gl.getExtension("EXT_texture_filter_anisotropic");
  await Promise.all(items.map(async (p) => {
    const img = new Image(); img.src = p.src; await img.decode(); p.ar = img.naturalWidth / img.naturalHeight; p.tex = texture(true); upload(p.tex, img);
    if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    if (p.video) { p.film = texture(true); upload(p.film, img); p.arB = p.ar; } // the poster stands in, so that the card already has room for the film
    p.up = p.upTo = p.on = p.onTo = 0; onProgress(0.25 + (++have / items.length) * 0.65); }));

  const S = { veil: 1 }, sheet = { tex: texture(false), fb: gl.createFramebuffer() }, word = { tex: texture(true), box: null };
  let W = 0, H = 0, dpr = 1, keys = [], ink = [1, 1, 1], bg = [0, 0, 0], night = 1, dirty = true, held = null, free = null;
  const obj = { set: false, hit: 0, hx: 0, hy: 0, x: 0, y: 0, a: 1, r: 0, z: 0, tilt: 0, way: 0, vx: 0, vy: 0, dx: 0, dy: 0, lx: 0, ly: 0 }, lamp = { x: 0, y: 0, tx: 0, ty: 0 };
  const kit = { gl, texture, upload, S, obj, items, get night() { return night; }, get W() { return W; }, get H() { return H; }, get dpr() { return dpr; }, reduced };
  const own = thing.start(kit); // its own textures and habits

  function letter() { // the name, set in type, as large as the page allows
    const t = title.rect(), c = document.createElement("canvas"), g = c.getContext("2d"), pad = t.size * 0.25, k = Math.min(dpr, 2), sp = title.spacing ?? -0.045, lead = title.lead ?? 0.9;
    c.width = Math.ceil((t.w + pad * 2) * k); c.height = Math.ceil((t.h + pad * 2) * k); g.scale(k, k);
    g.font = `${title.weight} ${t.size}px ${title.family}`; g.letterSpacing = `${sp * t.size}px`; g.textAlign = "center"; g.textBaseline = "alphabetic"; g.fillStyle = "#fff";
    t.lines.forEach((s, i) => g.fillText(s, pad + t.w / 2 + (sp / 2) * t.size, pad + t.size * ((title.base ?? 0.78) + i * lead)));
    word.box = [t.x - pad, t.y - pad, t.w + pad * 2, t.h + pad * 2]; upload(word.tex, c);
  }
  function resize() {
    W = canvas.clientWidth; H = canvas.clientHeight; dpr = Math.min(window.devicePixelRatio || 1, 2); if (W * H * dpr * dpr > 5.2e6) dpr = Math.sqrt(5.2e6 / (W * H));
    const w = Math.round(W * dpr), h = Math.round(H * dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w; canvas.height = h; gl.bindTexture(gl.TEXTURE_2D, sheet.tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, sheet.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, sheet.tex, 0); }
    items.forEach((p) => (p.box = p.rect())); keys = stages(W, window.innerHeight); letter(); dirty = true;
  }
  function recolor() { const c = colors(); bg = c.bg.map((v) => v / 255); ink = c.ink.map((v) => v / 255); night = c.night ? 1 : 0; dirty = true; }

  // where it should be when the page has come this far. On the way from one place to the next it is picked up, and tips
  function goal(y) {
    let k = 0; while (k < keys.length - 2 && y > keys[k + 1].at) k++;
    const A = keys[k], B = keys[k + 1], t = ease(clamp(0, 1, (y - A.at) / Math.max(1, B.at - A.at))), up = Math.sin(t * Math.PI), far = Math.hypot(B.x - A.x, B.y - A.y, (B.a - A.a) * 2) / H;
    return { x: mix(A.x, B.x, t), y: mix(A.y, B.y, t), a: Math.exp(mix(Math.log(A.a), Math.log(B.a), t)), r: mix(A.r || 0, B.r || 0, t), z: mix(A.z || 0, B.z || 0, t) + up * Math.min(0.5, far * 0.45), tilt: up * Math.min(1, far * 1.2), way: Math.atan2(B.y - A.y, B.x - A.x), near: t < 0.5 ? k : k + 1, t: k + t };
  }
  function step(dt) {
    const y = window.scrollY, h = Math.min(dt, 0.034), g = goal(y), e = obj, was = [e.x, e.y, e.a, e.r * 200, e.z * 200, e.tilt * 200]; let moving = false;
    if (!e.set || reduced) Object.assign(e, g, { set: true, dx: 0, dy: 0, gx: g.x, gy: g.y });
    // a touch behind the page, as something heavy would be; and back to its place when it is let go
    if (own.toss && (held || free)) { if (fly(e, g, h, y)) moving = true; }
    else if (held && own.drag !== "spin") { const nx = held.x - g.x, ny = held.y + y - g.y; e.vx = mix(e.vx, (nx - e.dx) / h, 0.3); e.vy = mix(e.vy, (ny - e.dy) / h, 0.3); e.dx += (nx - e.dx) * (1 - Math.exp(-h * 18)); e.dy += (ny - e.dy) * (1 - Math.exp(-h * 18)); }
    else { e.vx += (-e.dx * 26 - e.vx * 8.4) * h; e.vy += (-e.dy * 26 - e.vy * 8.4) * h; e.dx += e.vx * h; e.dy += e.vy * h; }
    const f = reduced ? 1 : 1 - Math.exp(-h * 9), stick = g.near !== undefined && keys[Math.round(g.t)]?.stick ? 1 - Math.exp(-h * 14) : f;
    e.gx = mix(e.gx, g.x, stick); e.gy = mix(e.gy, g.y, stick); e.x = e.gx + e.dx; e.y = e.gy + e.dy; e.a = mix(e.a, g.a, stick);
    if (!(own.toss && (held || free))) e.r = mix(e.r, g.r + clamp(-0.5, 0.5, e.vx * 0.00035), f); e.z = mix(e.z, held && own.drag !== "spin" ? 0.3 : free ? 0.17 : g.z, f); e.tilt = mix(e.tilt, g.tilt, f); e.way = g.way; e.near = g.near; e.t = g.t;
    if ([e.x, e.y, e.a, e.r * 200, e.z * 200, e.tilt * 200].some((v, n) => Math.abs(v - was[n]) > 0.02)) moving = true;
    if (!reduced) { const k = 1 - Math.exp(-h * 3); lamp.x += (lamp.tx - lamp.x) * k; lamp.y += (lamp.ty - lamp.y) * k; if (Math.abs(lamp.tx - lamp.x) + Math.abs(lamp.ty - lamp.y) > 0.002) moving = true; }
    for (const p of items) {
      if (Math.abs(p.upTo - p.up) > 0.002) { p.up += (p.upTo - p.up) * (1 - Math.exp(-h * 9)); moving = true; }
      if (!p.video) continue; const live = p.video.readyState > 1 && !p.video.paused; p.onTo = live ? 1 : p.onTo && p.video.readyState > 1 ? 1 : 0;
      if (Math.abs(p.onTo - p.on) > 0.002) { p.on = clamp(0, 1, p.on + Math.sign(p.onTo - p.on) * h * 4); moving = true; }
      if (live && p.seen !== p.video.currentTime) { p.seen = p.video.currentTime; p.stale = true; moving = true; }
    }
    if (own.step && own.step(h, { lamp, held, scroll: y })) moving = true;
    return moving;
  }
  /* Thrown. While it is loose it belongs to the window, not to the page: it slides as glass would on ice, and the
     four edges of the window are walls. Each one is met by whichever corner gets there first, so a knock off the
     centre sets it turning, and a turning one kicks off sideways. Scrolling on calls it back to its place. */
  function fly(e, g, h, y) {
    const b = free || (free = { x: e.x, y: e.y - y, vx: 0, vy: 0, w: 0, at: y, hit: 0 }), a = e.a, R = a * 0.42, I = 0.667 * a * a; 
    if (held) { // it hangs from where the hand has it, and swings
      const k = 1 - Math.exp(-h * 26), c = Math.cos(e.r - held.r), s = Math.sin(e.r - held.r), hx = c * held.gx - s * held.gy, hy = s * held.gx + c * held.gy, dx = (held.px - hx - b.x) * k, dy = (held.py - hy - b.y) * k, vx = dx / h, vy = dy / h;
      b.w += clamp(-60, 60, ((hx * (vy - b.vy) - hy * (vx - b.vx)) / I) * 0.55); b.w *= Math.exp(-h * 5); b.w = clamp(-9, 9, b.w); b.vx = vx; b.vy = vy; b.x += dx; b.y += dy; e.r += b.w * h; b.at = y;
    } else { const n = Math.max(1, Math.ceil((Math.hypot(b.vx, b.vy) * h) / 14)), d = h / n; for (let i = 0; i < n; i++) { b.x += b.vx * d; b.y += b.vy * d; e.r += b.w * d; walls(b, e, a, R, I); }
      const drag = Math.exp(-h * 0.26); b.vx *= drag; b.vy *= drag; b.w *= Math.exp(-h * 0.3); const v = Math.hypot(b.vx, b.vy); if (v > 0) { const slow = Math.max(0, v - h * 14) / v; b.vx *= slow; b.vy *= slow; } if (v < 8) b.w *= Math.exp(-h * 3); }
    if (held) { const q = reach(e.r, a, R); b.x = clamp(q, Math.max(q, W - q), b.x); b.y = clamp(q, Math.max(q, H - q), b.y); }
    b.hit *= Math.exp(-h * 5); e.hit = b.hit; e.dx = b.x - e.gx; e.dy = b.y + y - e.gy; e.vx = b.vx; e.vy = b.vy;
    if (held) return true;
    if (Math.abs(y - b.at) > H * 0.16) { e.r = g.r + Math.atan2(Math.sin(e.r - g.r), Math.cos(e.r - g.r)); e.hit = e.vx = e.vy = 0; free = null; return true; }
    return Math.hypot(b.vx, b.vy) > 1 || Math.abs(b.w) > 0.02 || b.hit > 0.01; // at rest it stays where it is
  }
  const reach = (r, a, R) => (a - R) * (Math.abs(Math.cos(r)) + Math.abs(Math.sin(r))) + R; // how far a turned square with round corners sticks out
  function walls(b, e, a, R, I) {
    const q = reach(e.r, a, R), c = Math.cos(e.r), s = Math.sin(e.r), m = a - R;
    for (const [nx, ny, deep] of [[1, 0, q - b.x], [-1, 0, b.x + q - W], [0, 1, q - b.y], [0, -1, b.y + q - H]]) {
      if (deep <= 0) continue; b.x += nx * deep; b.y += ny * deep;
      let px = 0, py = 0, sum = 0; for (const [i, j] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { const x = (c * i - s * j) * m, z = (s * i + c * j) * m, k = Math.exp(((-(x * nx + z * ny)) / a) * 24 - 30); px += x * k; py += z * k; sum += k; } // the corner that touches, or both when a side lands flat
      px = px / sum - nx * R; py = py / sum - ny * R; const vx = b.vx - b.w * py, vy = b.vy + b.w * px, vn = vx * nx + vy * ny; if (vn >= 0) continue;
      const rn = px * ny - py * nx, j = (-(1 + 0.87) * vn) / (1 + (rn * rn) / I); b.vx += j * nx; b.vy += j * ny; b.w += (rn * j) / I;
      const tx = -ny, ty = nx, vt = vx * tx + vy * ty, rt = px * ty - py * tx, f = clamp(-0.22 * j, 0.22 * j, -vt / (1 + (rt * rt) / I)); b.vx += f * tx; b.vy += f * ty; b.w += (rt * f) / I; b.w = clamp(-14, 14, b.w);
      b.hit = Math.max(b.hit, Math.min(1, -vn / 1400)); b.nx = nx; b.ny = ny; e.hx = -nx; e.hy = -ny; }
  }
  function draw() {
    const y = window.scrollY, w = canvas.width, h = canvas.height;
    gl.viewport(0, 0, w, h); gl.bindFramebuffer(gl.FRAMEBUFFER, sheet.fb); gl.clearColor(...bg, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(flat); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.uniform2f(F.uSize, W, H); gl.uniform1i(F.uPic, 0); gl.uniform1i(F.uFilm, 1); gl.uniform1f(F.uNight, night); gl.uniform1f(F.uDpr, dpr); gl.uniform3fv(F.uInk, ink); gl.uniform1f(F.uOn, 0);
    const quad = (kind, x, t, ww, hh) => { gl.uniform1i(F.uKind, kind); gl.uniform4f(F.uBox, x, t, ww, hh); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }, fit = (u, ar, box) => gl.uniform2f(u, Math.min(1, box / ar), Math.min(1, ar / box));
    gl.activeTexture(gl.TEXTURE0); const b = word.box; if (b[1] - y + b[3] > 0) { gl.bindTexture(gl.TEXTURE_2D, word.tex); quad(0, b[0], b[1] - y, b[2], b[3]); }
    for (const p of items) {
      const q = p.box, s = 1 + p.up * 0.025, pw = q.w * s, ph = q.h * s, x = q.x - (pw - q.w) / 2, t = q.y - y - (ph - q.h) / 2 - p.up * 6, m = Math.min(pw, ph) * 0.4; if (t + ph + m < 0 || t - m > H) continue;
      gl.activeTexture(gl.TEXTURE1); if (p.film) { if (p.stale) { p.stale = false; upload(p.film, p.video); p.arB = p.video.videoWidth / p.video.videoHeight; } else gl.bindTexture(gl.TEXTURE_2D, p.film); fit(F.uFitB, p.arB, pw / ph); } gl.activeTexture(gl.TEXTURE0);
      gl.uniform4f(F.uRect, x, t, pw, ph); gl.uniform1f(F.uUp, p.up); gl.uniform1f(F.uRound, p.film_ ? 0.02 : 0.15); fit(F.uFit, p.ar, pw / ph); gl.bindTexture(gl.TEXTURE_2D, p.tex);
      gl.uniform1f(F.uOn, 0); quad(2, x - m, t - m, pw + m * 2, ph + m * 2); gl.uniform1f(F.uOn, p.on); quad(p.film_ ? 3 : 1, x - 1, t - 1, pw + 2, ph + 2); gl.uniform1f(F.uOn, 0); }
    gl.disable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.useProgram(solid); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, sheet.tex);
    const lx = -0.52 + lamp.x * 0.16, ly = -0.56 + lamp.y * 0.14, n = Math.hypot(lx, ly, 0.92), e = obj;
    gl.uniform1i(G.uPage, 0); gl.uniform2f(G.uSize, W, H); gl.uniform4f(G.uBox, 0, 0, W, H); gl.uniform1f(G.uNight, night); gl.uniform1f(G.uVeil, S.veil); gl.uniform1f(G.uDpr, dpr); gl.uniform3fv(G.uBg, bg); gl.uniform3f(G.uLamp, lx / n, ly / n, 0.92 / n);
    gl.uniform4f(G.uObj, e.x, e.y - y, e.a, e.r); gl.uniform1f(G.uLift, e.z * e.a);
    // leaning: about a line across the way it is going, and a little towards the cursor
    const lean = e.tilt * (own.lean ?? 0.9), ax = Math.sin(e.way) * lean + e.ly, ay = -Math.cos(e.way) * lean + e.lx, k = Math.hypot(ax, ay), c = Math.cos(k), s = Math.sin(k), u = k ? ax / k : 1, v = k ? ay / k : 0;
    gl.uniform3f(G.uX, c + u * u * (1 - c), u * v * (1 - c), -v * s); gl.uniform3f(G.uY, u * v * (1 - c), c + v * v * (1 - c), u * s); gl.uniform3f(G.uN, v * s, -u * s, c); gl.uniform2f(G.uTilt, ax, ay);
    own.bind(G); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  const over = (x, y) => own.over(x - obj.x, y + window.scrollY - obj.y, obj);
  let seenY = -1, seenVeil = -1, frames = 0;
  recolor(); resize(); step(0.016); draw(); gl.finish(); onProgress(1);
  ticker.add((time, ms) => { const moving = step(ms / 1000); if (!moving && !dirty && window.scrollY === seenY && S.veil === seenVeil && !held) return; dirty = false; seenY = window.scrollY; seenVeil = S.veil; frames++; draw(); });
  window.addEventListener("resize", resize);
  return {
    S, recolor, resize, over, obj, own, items,
    lift: (i, on) => { items[i].upTo = +on; },
    look: (x, y) => { lamp.tx = x; lamp.ty = y; },
    grab: (x, y) => { free = null; held = { gx: x - obj.x, gy: y + window.scrollY - obj.y, r: obj.r, t: [], x: obj.x, y: obj.y - window.scrollY, ox: obj.x - x, oy: obj.y - window.scrollY - y, px: x, py: y }; if (own.grab) own.grab(x - obj.x, y + window.scrollY - obj.y); },
    drag: (x, y) => { if (!held) return; held.x = x + held.ox; held.y = y + held.oy; held.px = x; held.py = y; held.t.push([performance.now(), x, y]); if (held.t.length > 12) held.t.shift(); if (own.move) own.move(x - obj.x, y + window.scrollY - obj.y); },
    drop: (thrown = true) => { // it leaves with the speed the hand had over its last moments
      if (held && own.drop) own.drop();
      if (held && own.toss && free) { const now = performance.now(), t = held.t.filter((p) => now - p[0] < 110), A = t[0], B = t[t.length - 1], d = t.length > 1 ? Math.max(12, B[0] - A[0]) / 1000 : 1, v = thrown && t.length > 1 ? [(B[1] - A[1]) / d, (B[2] - A[2]) / d] : [0, 0], k = Math.min(1, 5200 / (Math.hypot(...v) || 1)); free.vx = v[0] * k; free.vy = v[1] * k; free.at = window.scrollY; if (!thrown) free = null; }
      held = null; },
    get free() { return free; }, get held() { return !!held; },
    stats: () => ({ frames, dpr, size: [canvas.width, canvas.height] }), draw: () => { draw(); gl.finish(); },
  };
}
