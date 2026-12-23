/* ==========================================================================
   Cue — the journal

   Cue is a music journal: one song a day, and the app is drawn like paper. So here
   is a real one, a slim notebook in purple cloth, and its pages are the app's own
   screens. Scrolling opens it and turns it; a page can also be taken by the edge
   and turned by hand. The two films play on the last
   two pages, like photographs stuck in.

   Everything is measured with the height of a page as 1: x right from the spine,
   y down, z up off the table. The table leans with the book, so its shadow always
   touches it. Nothing is drawn unless something has moved.
   ========================================================================== */
const clamp = (a, b, v) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t, soft = (t) => t * t * t * (t * (6 * t - 15) + 10);
const TOP = 92 / 1565, PAGE = 720 / (1565 - 92); // a page is a screen without its status bar
const COVER = 0.0065, THICK = 0.056, OVER = 0.0065;

const NAME_V = `#version 300 es
uniform vec4 uBox; uniform vec2 uSize; out vec2 vAt; void main(){ vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1); vAt = c; gl_Position = vec4((uBox.xy + c*uBox.zw)/uSize*2. - 1., .9999, 1.); gl_Position.y *= -1.; }`;
const NAME_F = `#version 300 es
precision highp float; in vec2 vAt; out vec4 o; uniform sampler2D uPic; uniform vec3 uInk; uniform float uVeil; void main(){ o = vec4(uInk, 1.)*texture(uPic, vAt).a*(1. - uVeil); }`;

/* one mesh for everything: a sheet with an upside, an underside and a rim, bent and placed here */
const SHAPE = `#version 300 es
precision highp float; layout(location = 0) in vec4 aP; // along (0-2, the second half is the round corner), across 0-1, which face of the thickness, part
uniform int uMode; // 0 a leaf, a cover, the paper block; 1 the spine; 2 the table
uniform float uT, uHr, uHl, uZ, uW, uHh, uR, uTh, uBend, uTwist, uOpen, uFill, uRise; // how much of the way from one height to the other: the spine tips up before a cover comes over, and down only after
uniform vec3 uLX, uLY, uL; uniform mat3 uTurn; uniform float uAt; uniform vec3 uView; uniform vec2 uMove; uniform bool uFromLamp;
invariant gl_Position; out vec3 vP, vN; out vec2 vUv; out float vK; flat out int vPart;
const float PI = 3.14159265;
float half_(float x){ float q = max(x - (uW - uR), 0.); return uHh - uR + sqrt(max(uR*uR - q*q, 0.)); }
vec3 at(float x, float b){
  float E = clamp(uT + uTwist*sin(PI*uT)*(b - .5), 0., 1.), A = uBend*sin(2.*PI*E), n = 22., ds = x/n; vec2 p = vec2(0.);
  for (float i = .5; i < n; i++) { float s = i/n*x/uW, f = clamp(PI*E + A*(s*1.7 - .45), 0., PI); p += vec2(cos(f), sin(f))*ds; }
  float lie = cos(PI*E); lie *= lie; float s = max(x, 0.), g = mix(1., 1. - exp(-s/.020), uOpen);
  p.y += uZ + mix(uHr, uHl, uRise < 0. ? E : uRise)*(uTh > 0. ? 1. : g);
  if (uTh == 0.) p.y += uOpen*lie*(.021*(1. - exp(-s/.028))*exp(-s*s/.045) + .003*(1. - cos(s*9.))); // paper springs up out of the fold before it lies down
  return vec3(p.x, (b*2. - 1.)*uHh, p.y); }
void main(){
  vPart = int(aP.w); vK = aP.z; vec3 p, n; vec2 uv = vec2(0.);
  if (uMode == 2) { p = vec3((aP.x - 1.)*3., (aP.y - .5)*5., 0.); n = vec3(0., 0., 1.); }
  else if (uMode == 1) { float t = aP.x*.5*PI, r = max(uHl - uHr, 0.)*.5; p = vec3(uBend*r*sin(t)*.75, (aP.y*2. - 1.)*uHh, (uHl + uHr)*.5 - cos(t)*r); n = normalize(vec3(uBend*sin(t), 0., -cos(t)*.8 + 1e-4)); uv = vec2(aP.x*.02, p.y); }
  else {
    float x = aP.x <= 1. ? pow(aP.x, 1.35)*(uW - uR) : uW - uR + uR*sin((aP.x - 1.)*PI*.5), Y = half_(x), e = .003; p = at(x, aP.y); p.y = (aP.y*2. - 1.)*Y; uv = vec2(x, p.y);
    vec3 tx = normalize(at(x + e, aP.y) - at(x - e, aP.y)), ty = normalize(at(x, aP.y + .01) - at(x, aP.y - .01)); n = normalize(cross(tx, ty));
    if (uTh > 0.) p += n*uTh*uFill*aP.z; else if (uFill > 0.) p.z = mix(uZ, p.z, aP.z);
    if (vPart == 1) n = -n; if (vPart > 1) { float k = clamp((x - uW + uR)/uR, 0., 1.); n = vPart == 3 ? tx : normalize(tx*k + vec3(0., aP.y*2. - 1., 0.)*sqrt(1. - k*k)); } }
  vP = p; vN = n; vUv = uv;
  if (uFromLamp) { gl_Position = vec4(dot(p, uLX), dot(p, uLY), -(dot(p, uL) - .1)/1.4, 1.); return; }
  vec3 w = uTurn*(p - vec3(uAt, 0., 0.)); float D = uView.z, d = D - w.z, N = D*.35, F = D*2.2, k = d/D; // where the table is, one unit is one pixel
  gl_Position = vec4(w.x*uView.x + uMove.x*k, -w.y*uView.y + uMove.y*k, ((F + N)*d - 2.*F*N)/(F - N)/D, k); }`;

const SKIN = `#version 300 es
precision highp float; precision highp sampler2DShadow; in vec3 vP, vN; in vec2 vUv; in float vK; flat in int vPart; out vec4 o;
uniform int uMat; // 0 a leaf, 1 cloth, 2 the edge of the pages, 3 the table
uniform sampler2D uFront, uBack, uFrontB, uDeep; uniform sampler2DShadow uDark; uniform vec4 uRectF, uRectB, uRectG, uTexF, uTexB, uTexG; uniform vec2 uHas; // where a picture sits on a page, and what part of it
uniform vec3 uLX, uLY, uL, uEye, uBg; uniform vec2 uFoot; uniform float uNight, uVeil, uOpen, uW, uDpr, uPx, uTh, uFill, uStack;
vec3 linear(vec3 c){ return pow(c, vec3(2.2)); }
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7)))*43758.5453); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3. - 2.*f); return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y); }
float lit(vec3 p, vec3 n){ // the window is large, so a shadow is sharp where it starts and soft further off
  vec3 q = p + n*.0026; vec2 c = vec2(dot(q, uLX), dot(q, uLY))*.5 + .5; float z = -(dot(q, uL) - .1)/1.4*.5 + .5, turn = fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))))*6.2832, sum = 0., n_ = 0.;
  for (float i = 0.; i < 9.; i++) { float r = sqrt((i + .5)/9.)*.045, a = i*2.39996 + turn, d = texture(uDeep, c + vec2(cos(a), sin(a))*r).r; if (d < z - .0018) { sum += d; n_++; } }
  if (n_ < .5) return 1.; float wide = clamp((z - sum/n_)*2.8*.26, .0012, .05), s = 0.;
  for (float i = 0.; i < 16.; i++) { float r = sqrt((i + .5)/16.)*wide, a = i*2.39996 + turn; s += texture(uDark, vec3(c + vec2(cos(a), sin(a))*r, z - .0009 - r*.012)); }
  return s/16.; }
const vec3 PAPER = vec3(.965, .941, .902);
vec3 face(sampler2D t, sampler2D u, vec4 rect, vec4 tex, vec4 rect2, vec4 tex2, vec2 p, bool two){ // p: 0-1 across the page and down it
  vec3 c = PAPER; vec2 q = (p - rect.xy)/(rect.zw - rect.xy), g = fwidth(p)*.5; vec2 k = smoothstep(rect.xy - g, rect.xy + g, p)*smoothstep(rect.zw + g, rect.zw - g, p); vec4 s = texture(t, tex.xy + clamp(q, 0., 1.)*tex.zw); c = mix(c, s.rgb, k.x*k.y);
  if (two) { q = (p - rect2.xy)/(rect2.zw - rect2.xy); k = smoothstep(rect2.xy - g, rect2.xy + g, p)*smoothstep(rect2.zw + g, rect2.zw - g, p); s = texture(u, tex2.xy + clamp(q, 0., 1.)*tex2.zw); c = mix(c, s.rgb, k.x*k.y); }
  return linear(c); }
void main(){
  vec3 V = normalize(uEye - vP), N = normalize(vN), key = mix(vec3(1.02, 1., .965), vec3(1., .985, .95), uNight), sky = mix(vec3(.985, .995, 1.02), vec3(.93, .96, 1.05), uNight); bool up = dot(N, V) > 0.; vec3 c;
  key *= 1.02 + .20*dot(vP.xy, normalize(uL.xy)); // nearer the window, brighter
  if (uMat == 3) { // the bare table: only shadow, and at night a little of the light that falls round the book
    vec2 h = vec2((uFoot.y - uFoot.x)*.5, .5), q = abs(vP.xy - vec2((uFoot.x + uFoot.y)*.5, 0.)) - h; float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.), s = d > .42 ? 1. : lit(vP, vec3(0., 0., 1.)), near = exp(-max(d, 0.)*16.);
    float a = 1. - (1. - (1. - s)*mix(.50, .72, uNight))*(1. - near*mix(.22, .40, uNight)); float pool = uNight*.0042*exp(-max(d, 0.)*max(d, 0.)*9.)*s*(1. - near*.6);
    c = linear(uBg)*(1. - a) + pool*vec3(1., .96, .90); c = pow(c, vec3(1./2.2)); c = mix(c, uBg, max(uVeil, smoothstep(.55, 1.25, d))); c += (hash(gl_FragCoord.xy) - .5)/255.; o = vec4(c, 1.); return; }
  if (uMat == 0) {
    vec2 p = vec2(vUv.x/uW, vUv.y + .5), l = vec2(1. - p.x, p.y); vec3 F = face(uFront, uFrontB, uRectF, uTexF, uRectG, uTexG, p, uHas.y > .5), B = face(uBack, uFrontB, uRectB, uTexB, uRectG, uTexG, l, false);
    if (!up) N = -N; float ndl = dot(N, uL), s = lit(vP, N), other = max(-ndl, 0.); vec3 mine = up ? F : B, theirs = up ? B : F;
    float grain = 1. + (noise(vUv*vec2(900., 520.)) - .5)*.030*clamp(uPx/700., 0., 1.) + (noise(vUv*46.) - .5)*.012; mine *= grain;
    float fold = mix(1., 1. - .62*exp(-vUv.x/.011) - .16*exp(-vUv.x/.05), uOpen); // little light gets down into the fold
    c = mine*(sky*(.40 + .06*N.z) + key*max(ndl, 0.)*s*.80)*fold;
    c += mine*sqrt(theirs)*vec3(1., .90, .76)*other*.62; // held up against the window, the page glows, and what is printed on its other side shows through
  } else if (uMat == 2) { // hundreds of sheets, end on
    float t = vK*uStack/.034; if (dot(N, V) < 0.) N = -N; if (vPart == 0) { c = linear(PAPER)*(sky*.44 + key*max(N.z*uL.z, 0.)*lit(vP, N)*.8); }
    else { float f = t*24., fine = clamp(1.6 - fwidth(f)*1.7, 0., 1.), sheet = noise(vec2(f, (vUv.x + vUv.y)*7.)), gap = smoothstep(.36, .5, abs(fract(f + sheet*.5) - .5));
      c = linear(PAPER)*(.80 + .16*sheet - .42*gap*fine)*(sky*.62*vec3(1.03, 1., .95) + key*max(dot(N, uL), 0.)*lit(vP, N)*.95)*mix(.62, 1., smoothstep(0., .35, vK)); }
  } else { // book cloth: warp over weft, dyed
    bool inside = vPart == 1; vec2 q = vUv; if (uHas.y > .5 && !up) { c = linear(vec3(.20, .15, .31))*sky*.5; c = pow(c, vec3(1./2.2)); c = mix(c, uBg, uVeil); o = vec4(c, 1.); return; } // down inside the spine it is dark
    if (dot(N, V) < 0.) N = -N; float see = vPart > 1 ? 0. : clamp(uPx/300./3.2 - .25, 0., 1.);
    if (inside) { // the endpaper, pasted down
      vec3 dye = linear(vec3(.400, .306, .612)); float edge = min(uW - q.x, .5 + uTh - abs(q.y)); float on = smoothstep(.0045, .0060, edge); c = mix(dye*.62, dye*(1. + (noise(q*380.) - .5)*.05), on);
      float fold = mix(1., 1. - .55*exp(-q.x/.014) - .15*exp(-q.x/.05), uOpen); c *= (sky*.42 + key*max(dot(N, uL), 0.)*lit(vP, N)*.82)*fold;
    } else {
      vec2 th = q*vec2(300., 300.) + (vec2(noise(q.yx*vec2(24., 300.)), noise(q*vec2(24., 300.))) - .5)*.8; float over = step(.5, fract((floor(th.x) + floor(th.y))*.5)); vec2 f = fract(th) - .5; float slub = noise(vec2(floor(th.x), th.y*.06))*.5 + noise(vec2(th.x*.06, floor(th.y)))*.5; if (vPart > 1) slub = .5;
      vec3 bump = vec3(over > .5 ? f.x : f.x*.35, over > .5 ? f.y*.35 : f.y, 0.)*.85*see; float rib = 1. - (over > .5 ? f.x*f.x : f.y*f.y)*1.5*see;
      // pressed into it: a groove along the spine
      float g = smoothstep(.006, .0, abs(q.x - .030)); float groove = clamp((q.x - .030)/.006, -1., 1.)*g; vec3 T = normalize(cross(vec3(0., 1., 0.), N)); bump.x += groove*.7; float press = 1. - .28*g;
      vec3 n = normalize(N + T*bump.x*(uFill < 0. ? -1. : 1.) + vec3(0., 1., 0.)*bump.y), H = normalize(uL + V); float s = lit(vP, N), ndl = max(dot(n, uL), 0.);
      vec3 dye = linear(mix(vec3(.362, .272, .565), vec3(.440, .342, .655), slub)); c = dye*rib*press*(sky*.40 + key*ndl*s*.92) + key*pow(max(dot(n, H), 0.), 18.)*.035*s + dye*pow(1. - max(dot(N, V), 0.), 3.)*.25;
      if (uHas.x > .5 && uFill > 0. && vPart == 0) { // the label, a slip of the same paper as inside, with the date
        vec2 h = uRectF.zw, p = q - uRectF.xy, e = abs(p) - h; float d = length(max(e, 0.)) + min(max(e.x, e.y), 0.), a = clamp(.5 - d*uPx*uDpr, 0., 1.); c *= 1. - .30*smoothstep(.006, 0., d)*(1. - a)*clamp(.6 + dot(normalize(p), -uL.xy), 0., 1.);
        vec3 t = linear(texture(uFront, p/h*.5 + .5).rgb)*(1. + (noise(q*vec2(900., 520.)) - .5)*.035); t *= sky*.42 + key*max(dot(N, uL), 0.)*s*.82; t *= 1. - .12*smoothstep(-.0022, 0., d); c = mix(c, t, a); } } }
  c *= mix(1.03, .97, uNight); c = pow(clamp(c, 0., 1.), vec3(1./2.2)); c = mix(c, uBg, uVeil); c += (hash(gl_FragCoord.xy) - .5)/255.; o = vec4(c, 1.); }`;
const NONE = `#version 300 es
precision highp float; void main(){}`;

export async function createJournal({ canvas, reduced, ticker, colors, title, screens, films, tall, layout, onTurn = () => {}, onProgress = () => {} }) {
  const gl = canvas.getContext("webgl2", { antialias: true, alpha: false, powerPreference: "high-performance" });
  if (!gl) return null;
  const make = (vs, fs) => { const p = gl.createProgram(); for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); } gl.linkProgram(p); return p; };
  const ext = gl.getExtension("KHR_parallel_shader_compile"), flat = make(NAME_V, NAME_F), skin = make(SHAPE, SKIN), deep = make(SHAPE, NONE);
  if (ext) while (!gl.getProgramParameter(skin, ext.COMPLETION_STATUS_KHR)) await new Promise((r) => setTimeout(r, 8));
  for (const p of [flat, skin, deep]) if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getAttachedShaders(p).map((s) => gl.getShaderInfoLog(s)).join("\n") + gl.getProgramInfoLog(p));
  const names = (p) => { const m = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const u = gl.getActiveUniform(p, i).name; m[u] = gl.getUniformLocation(p, u); } return m; }, F = names(flat), G = names(skin), Z = names(deep);
  const aniso = gl.getExtension("EXT_texture_filter_anisotropic");
  const texture = () => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v); if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8); return t; };
  const upload = (t, src) => { gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); gl.generateMipmap(gl.TEXTURE_2D); };
  onProgress(0.2);

  // the sheet
  const verts = [], idx = [], part = {}, A = 46, B = 12, along = (i) => (i <= 36 ? i / 36 : 1 + (i - 36) / (A - 36));
  const grid = (name, k, kind) => { const at = verts.length / 4, from = idx.length; for (let i = 0; i <= A; i++) for (let j = 0; j <= B; j++) verts.push(along(i), j / B, k, kind); for (let i = 0; i < A; i++) for (let j = 0; j < B; j++) { const a = at + i * (B + 1) + j, b = a + B + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); } part[name] = [from, idx.length - from]; };
  grid("top", 1, 0); grid("under", 0, 1);
  { const from = idx.length, wall = (pts, kind) => { const at = verts.length / 4; pts.forEach(([a, b]) => verts.push(a, b, 0, kind, a, b, 1, kind)); for (let i = 0; i < pts.length - 1; i++) { const q = at + i * 2; idx.push(q, q + 2, q + 1, q + 2, q + 3, q + 1); } }, line = [...Array(A + 1)].map((_, i) => along(i));
    wall(line.map((a) => [a, 1]), 2); wall([...Array(B + 1)].map((_, j) => [2, j / B]), 3); wall(line.map((a) => [a, 0]), 4); part.rim = [from, idx.length - from]; }
  const empty = gl.createVertexArray(), vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);

  // what the lamp can see: once for how far, once for whether
  const MAP = 2048, map = gl.createTexture(), mapFb = gl.createFramebuffer(), far = gl.createSampler(), dark = gl.createSampler(); gl.bindTexture(gl.TEXTURE_2D, map); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, MAP, MAP); gl.bindFramebuffer(gl.FRAMEBUFFER, mapFb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, map, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  for (const [s, f] of [[far, gl.NEAREST], [dark, gl.LINEAR]]) for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, f], [gl.TEXTURE_MAG_FILTER, f], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.samplerParameteri(s, k, v);
  gl.samplerParameteri(dark, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.samplerParameteri(dark, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);

  // the pictures, and the date in the app's own serif
  let have = 0; const all = screens.length + films.length, SERIF = title.family;
  const label = () => { const w = 900, h = 300, c = document.createElement("canvas"), g = c.getContext("2d"); c.width = w; c.height = h; g.fillStyle = "#f6f0e6"; g.fillRect(0, 0, w, h); g.textAlign = "center"; g.fillStyle = "#231a17"; g.letterSpacing = "-2px"; g.font = `500 112px ${SERIF}`; g.fillText(new Date().toLocaleDateString("en-US", { month: "long", day: "numeric" }), w / 2, h * 0.62); return c; };
  await Promise.all([...screens, ...films].map(async (p) => { const img = new Image(); img.src = p.src; await img.decode(); p.tex = texture(); upload(p.tex, img); onProgress(0.2 + (++have / all) * 0.65); }));
  const slip = texture(); upload(slip, label());

  /* the pages. A face is a picture and where it sits (x0, y0, x1, y1 of the page), and which part of the picture that is */
  const FULL = [0, 0, 1, 1], SCREEN = (s) => ({ tex: s.tex, rect: FULL, cut: [0, TOP, 1, 1 - TOP] }), PLAIN = { tex: slip, rect: [-2, -2, -1, -1], cut: FULL };
  let leaves = [], last = 0, narrow = null, spots = [];
  function bind() { // the screens face each other, and the films face each other. On a phone only the right-hand page is in view, so everything goes on that side
    narrow = tall(); const h = (PAGE * 0.86) / (4 / 3), film = (f, y) => ({ tex: f.tex, rect: [0.07, y, 0.93, y + h], cut: FULL }), at = (i, spread, side, y) => ({ film: i, at: spread, x0: side < 0 ? -PAGE * 0.93 : PAGE * 0.07, x1: side < 0 ? -PAGE * 0.07 : PAGE * 0.93, y0: y - 0.5, y1: y + h - 0.5 }), [a, b] = films;
    if (narrow) { const y = [0.5 - h - 0.035, 0.5 + 0.035]; leaves = screens.map((s) => ({ front: SCREEN(s), back: PLAIN })); leaves.push({ front: { ...film(a, y[0]), more: film(b, y[1]) }, back: PLAIN }); spots = y.map((v, i) => at(i, leaves.length - 1, 1, v)); }
    else { const y = 0.48 - h / 2, faces = [...screens.map(SCREEN), film(a, y), film(b, y)]; leaves = []; for (let i = 0; i < faces.length; i += 2) leaves.push({ front: faces[i], back: faces[i + 1] || PLAIN }); spots = [at(0, leaves.length - 1, -1, y), at(1, leaves.length - 1, 1, y)]; }
    last = leaves.length - 1;
  }

  const S = { veil: 1 }, word = { tex: texture(), box: null }, lamp = { x: 0, y: 0, tx: 0, ty: 0 };
  let W = 0, H = 0, dpr = 1, ink = [1, 1, 1], bg = [0, 0, 0], night = 1, dirty = true, plan = null, hand = null, told = null, pin = null;
  const e = { set: false, p: -1, v: 0, x: 0, y: 0, s: 1, r: 0, lean: 0, side: 0 };
  function letter() {
    const t = title.rect(), c = document.createElement("canvas"), g = c.getContext("2d"), pad = t.size * 0.25, k = Math.min(dpr, 2), sp = title.spacing; c.width = Math.ceil((t.w + pad * 2) * k); c.height = Math.ceil((t.h + pad * 2) * k); g.scale(k, k);
    g.font = `600 ${t.size}px ${SERIF}`; g.letterSpacing = `${sp * t.size}px`; g.textAlign = "center"; g.fillStyle = "#fff"; g.fillText(title.text, pad + t.w / 2 + (sp / 2) * t.size, pad + t.size * title.base); word.box = [t.x - pad, t.y - pad, t.w + pad * 2, t.h + pad * 2]; upload(word.tex, c); }
  function resize() {
    W = canvas.clientWidth; H = canvas.clientHeight; dpr = Math.min(window.devicePixelRatio || 1, 2); if (W * H * dpr * dpr > 4.6e6) dpr = Math.sqrt(4.6e6 / (W * H));
    const w = Math.round(W * dpr), h = Math.round(H * dpr); if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    if (narrow !== tall()) bind(); plan = layout({ W, H, page: PAGE, turns: last }); letter(); dirty = true; }
  function recolor() { const c = colors(); bg = c.bg.map((v) => v / 255); ink = c.ink.map((v) => v / 255); night = c.night ? 1 : 0; dirty = true; }

  /* how far the book has been read when the page has come this far: -1 shut, 0 opened, then one for every page, and one more to shut it again.
     A page does not hang in the air half turned: it leans as its moment comes near, and then goes */
  const read = (y) => { const { open, step, shut, end } = plan, v = y < open ? y / open - 1 : y < shut ? Math.min(last, (y - open) / step) : last + clamp(0, 1, (y - shut) / Math.max(1, end - shut)); const n = Math.round(v), d = v - n; return clamp(-1, last + 1, n + Math.sign(d) * Math.pow(Math.abs(d) * 2, 3) * (n < 0 || n > last ? 0.03 : 0.07)); };
  const where = (n) => (n < 0 ? 0 : n > last ? plan.end : plan.open + n * plan.step); // and the other way: how far down the page a spread is
  function step(dt) {
    const y = window.scrollY, h = Math.min(dt, 0.034), { hero, mid, foot, open, shut, end } = plan, was = [e.p * 900, e.x, e.y, e.s, e.r * 400, e.lean * 400, e.side * 400];
    const a = soft(clamp(0, 1, y / open)), b = soft(clamp(0, 1, (y - shut) / Math.max(1, end - shut))), g = {}; for (const k of ["x", "y", "s", "r", "lean", "side"]) g[k] = mix(mix(hero[k], mid[k], a), foot[k], b);
    if (pin !== null && Math.round(read(y)) === pin) pin = null;
    let to = hand && hand.t !== undefined ? hand.t : pin !== null ? pin : read(y);
    if (!e.set || reduced) Object.assign(e, g, { set: true, p: to, v: 0 });
    else {
      const w = hand && hand.t !== undefined ? 26 : 8.2 + Math.min(10, Math.max(0, Math.abs(to - e.p) - 1) * 4), n = 4, d = h / n; for (let i = 0; i < n; i++) { e.v += ((to - e.p) * w * w - 2 * w * e.v) * d; e.p += e.v * d; } // several to turn: quicker
      const f = 1 - Math.exp(-h * 9); for (const k in g) e[k] += (g[k] - e[k]) * f; }
    let moving = [e.p * 900, e.x, e.y, e.s, e.r * 400, e.lean * 400, e.side * 400].some((v, i) => Math.abs(v - was[i]) > 0.02);
    if (!reduced) { const k = 1 - Math.exp(-h * 3); lamp.x += (lamp.tx - lamp.x) * k; lamp.y += (lamp.ty - lamp.y) * k; if (Math.abs(lamp.tx - lamp.x) + Math.abs(lamp.ty - lamp.y) > 0.002) moving = true; }
    for (const s of spots) { const v = films[s.film].video; if (v && !v.paused && v.readyState > 1 && s.seen !== v.currentTime) { s.seen = v.currentTime; if (Math.abs(e.p - s.at) < 1) { upload(films[s.film].tex, v); moving = true; } } }
    const now = Math.round(e.p), still = Math.abs(e.p - now) < 0.1; if (told !== `${now}${still}${W}${H}` || (moving && still)) { told = `${now}${still}${W}${H}`; onTurn({ now, still, p: e.p, spots: spots.map((s) => ({ ...s, on: still && s.at === now, corner: screen(s.x0, s.y1) })) }); }
    return moving;
  }

  // the way the book is turned on the screen, and where a point of the table lands
  const turned = () => { const r = e.r, u = e.lean + lamp.y * 0.025, v = e.side + lamp.x * 0.03, cr = Math.cos(r), sr = Math.sin(r), cu = Math.cos(u), su = Math.sin(u), cv = Math.cos(v), sv = Math.sin(v); // about z, then the near edge up, then a side
    const X = [cr, sr, 0], Y = [-sr, cr, 0], N = [0, 0, 1], tip = ([x, y, z]) => { const y1 = y * cu - z * su, z1 = y * su + z * cu; return [x * cv + z1 * sv, y1, -x * sv + z1 * cv]; }; return [tip(X), tip(Y), tip(N)]; };
  const shift = () => { const f = soft(clamp(0, 1, e.p + 1)), b = soft(clamp(0, 1, e.p - last)); return mix(mix(PAGE / 2, narrow ? PAGE / 2 : 0, f), -PAGE / 2, b); };
  const DIST = () => Math.max(W, H) * 2.4;
  function screen(x, y, z = 0.02) { const m = turned(), a = [x - shift(), y, z].map((v) => v * e.s), w = [0, 1, 2].map((i) => m[0][i] * a[0] + m[1][i] * a[1] + m[2][i] * a[2]), k = DIST() / (DIST() - w[2]); return [e.x + w[0] * k, e.y + w[1] * k]; }
  function table(px, py) { // the other way round
    const m = turned(), D = DIST(), d = [px - e.x, py - e.y, -D], n = m[2], t = -(D * n[2]) / (d[0] * n[0] + d[1] * n[1] + d[2] * n[2]), q = [d[0] * t, d[1] * t, D + d[2] * t]; return [(q[0] * m[0][0] + q[1] * m[0][1] + q[2] * m[0][2]) / e.s + shift(), (q[0] * m[1][0] + q[1] * m[1][1] + q[2] * m[1][2]) / e.s]; }

  function draw() {
    const y = window.scrollY, p = e.p, ease = (t) => t * t * (3 - 2 * t), late = (t) => ease(clamp(0, 1, t * 2 - 1)), early = (t) => ease(clamp(0, 1, t * 2)), front = ease(clamp(0, 1, p + 1)), back = ease(clamp(0, 1, p - last)), n = clamp(0, last, p), k = Math.min(last, Math.floor(n + 1e-4)), done = last ? n / last : 0, TR = THICK * (1 - done), TL = THICK * done, open = ease(clamp(0, 1, front * 1.6 - 0.6)) * (1 - ease(clamp(0, 1, back * 1.6)));
    const l = [-0.44 + lamp.x * 0.13, -0.50 + lamp.y * 0.11, 0.78], q = Math.hypot(...l), L = l.map((v) => v / q), lx = Math.hypot(L[2], L[0]), LX = [L[2] / lx, 0, -L[0] / lx], LY = [L[1] * LX[2] - 0, L[2] * LX[0] - L[0] * LX[2], -L[1] * LX[0]];
    const m = turned(), D = DIST(), eye = [m[0][2] * D / e.s + shift(), m[1][2] * D / e.s, m[2][2] * D / e.s], foot = [mix(mix(0, -PAGE, front), -PAGE, back), mix(PAGE, 0, back)];
    gl.enable(gl.DEPTH_TEST); gl.bindVertexArray(vao);
    const pass = (U, lampSide) => {
      gl.uniform3fv(U.uLX, LX); gl.uniform3fv(U.uLY, LY); gl.uniform3fv(U.uL, L); gl.uniform1i(U.uFromLamp, lampSide === 1 ? 1 : 0);
      const set = (o) => { for (const key in o) if (U[key]) { const v = o[key]; if (key === "uMode" || key === "uMat") gl.uniform1i(U[key], v); else if (typeof v === "number") gl.uniform1f(U[key], v); else gl[`uniform${v.length}fv`](U[key], v); } }, run = (...parts) => parts.forEach((t) => gl.drawElements(gl.TRIANGLES, part[t][1], gl.UNSIGNED_SHORT, part[t][0] * 2)), hold = (unit, t) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); };
      const FLAT = [0, 0, 1, 1]; set({ uOpen: open, uHas: [0, 0], uRectF: FLAT, uRectB: FLAT, uRectG: FLAT, uTexF: FLAT, uTexB: FLAT, uTexG: FLAT, uTwist: 0 });
      const cloth = { uMode: 0, uMat: 1, uW: PAGE + OVER, uHh: 0.5 + OVER, uR: 0.030, uTh: COVER, uZ: 0, uBend: 0.16 };
      if (!lampSide) { hold(0, slip); hold(1, slip); hold(2, slip); }
      // the covers and the spine
      set({ ...cloth, uT: front, uRise: late(front), uHr: COVER + THICK, uHl: COVER, uFill: 1, uHas: [1, 0], uRectF: [(PAGE + OVER) / 2 + 0.008, -0.20, 0.120, 0.040] }); run("top", "rim", "under");
      set({ ...cloth, uT: back, uRise: early(back), uHr: COVER, uHl: COVER + THICK, uFill: -1, uHas: [0, 0] }); run("top", "under", "rim");
      const low = 0, high = Math.max(mix(THICK + COVER * 2, 0, late(front)), mix(0, THICK + COVER * 2, early(back))); if (high > 0.002) { set({ uMode: 1, uMat: 1, uHr: low, uHl: high, uBend: front < 1 ? -1 : 1, uFill: 1, uHas: [0, 1] }); run("top"); }
      // the rest of the paper, as two blocks
      const block = { uMode: 0, uMat: 2, uW: PAGE, uHh: 0.5, uR: 0.024, uTh: 0, uZ: COVER, uBend: 0, uFill: 1, uRise: -1 };
      if (TR > 0.0026) { set({ ...block, uT: 0, uHr: TR - 0.0022, uHl: 0, uStack: TR }); run("top", "rim"); } if (TL > 0.0026) { set({ ...block, uT: 1, uHr: 0, uHl: TL - 0.0022, uStack: TL }); run("top", "rim"); }
      // the leaves that can be seen
      for (let i = Math.max(0, k - 1); i <= Math.min(last, k + 1); i++) {
        const t = i === last ? back : clamp(0, 1, p - i), f = leaves[i]; set({ uMode: 0, uMat: 0, uW: PAGE, uHh: 0.5, uR: 0.024, uTh: 0, uZ: COVER, uFill: 0, uRise: i === last ? early(back) : -1, uT: t, uHr: TR - Math.max(0, i - n) * 0.0007, uHl: TL - Math.max(0, n - 1 - i) * 0.0007, uBend: i === last ? 0.16 : 1.05, uTwist: i === last ? 0 : 0.10, uOpen: i === last ? open * (1 - clamp(0, 1, back * 6)) : open });
        if (lampSide !== 1 && i === last && back > 0.02) { gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-1, -40); } // pasted to the cover
        if (!lampSide) { hold(0, f.front.tex); hold(1, f.back.tex); if (f.front.more) hold(2, f.front.more.tex); set({ uHas: [1, f.front.more ? 1 : 0], uRectF: f.front.rect, uTexF: f.front.cut, uRectB: f.back.rect, uTexB: f.back.cut, uRectG: f.front.more ? f.front.more.rect : FULL }); } run("top"); if (lampSide !== 1) gl.disable(gl.POLYGON_OFFSET_FILL); }
      set({ uOpen: open });
      if (!lampSide) { set({ uMode: 2, uMat: 3 }); gl.depthMask(false); run("top"); gl.depthMask(true); }
    };
    gl.bindFramebuffer(gl.FRAMEBUFFER, mapFb); gl.viewport(0, 0, MAP, MAP); gl.clearDepth(1); gl.clear(gl.DEPTH_BUFFER_BIT); gl.useProgram(deep); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.2, 2); pass(Z, 1); gl.disable(gl.POLYGON_OFFSET_FILL);
    const view = (U) => { gl.uniformMatrix3fv(U.uTurn, false, m.flat().map((v) => v * e.s)); gl.uniform1f(U.uAt, shift()); gl.uniform3f(U.uView, 2 / W, 2 / H, D); gl.uniform2f(U.uMove, (e.x / W) * 2 - 1, 1 - (e.y / H) * 2); };
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(...bg, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.depthFunc(gl.LEQUAL);
    gl.colorMask(false, false, false, false); view(Z); pass(Z, 2); gl.colorMask(true, true, true, true); gl.useProgram(skin);
    gl.uniform1i(G.uFront, 0); gl.uniform1i(G.uBack, 1); gl.uniform1i(G.uFrontB, 2); gl.uniform1i(G.uDeep, 3); gl.uniform1i(G.uDark, 4); for (const [u, s] of [[3, far], [4, dark]]) { gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(gl.TEXTURE_2D, map); gl.bindSampler(u, s); }
    view(G);
    gl.uniform3fv(G.uEye, eye); gl.uniform3fv(G.uBg, bg); gl.uniform2fv(G.uFoot, foot); gl.uniform1f(G.uNight, night); gl.uniform1f(G.uVeil, S.veil); gl.uniform1f(G.uDpr, dpr); gl.uniform1f(G.uPx, e.s * dpr); pass(G, 0);
    for (const u of [3, 4]) gl.bindSampler(u, null);
    const b = word.box; if (b[1] - y + b[3] > 0) { gl.depthFunc(gl.LEQUAL); gl.depthMask(false); gl.bindVertexArray(empty); gl.useProgram(flat); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, word.tex); gl.uniform2f(F.uSize, W, H); gl.uniform4f(F.uBox, b[0], b[1] - y, b[2], b[3]); gl.uniform1f(F.uVeil, S.veil); gl.uniform3fv(F.uInk, ink); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.disable(gl.BLEND); gl.depthMask(true); }
  }

  /* by hand. Which leaf, and which way, is decided by where it was taken; on a phone, by the way the finger goes */
  const inside = (x, y) => { const [u, v] = table(x, y), f = e.p > -0.5, b = e.p > last + 0.5; return Math.abs(v) < 0.5 + OVER && u > (f ? -PAGE - OVER : -0.01) && u < (b ? 0.01 : PAGE + OVER) ? [u, v] : null; };
  const spot = (x, y) => { const q = inside(x, y), n = Math.round(e.p); return q && Math.abs(e.p - n) < 0.12 ? spots.find((s) => s.at === n && q[0] > s.x0 && q[0] < s.x1 && q[1] > s.y0 && q[1] < s.y1) : undefined; };
  let seenY = -1, seenVeil = -1, frames = 0;
  recolor(); resize(); step(0.016); draw(); gl.finish(); onProgress(1);
  ticker.add((time, ms) => { const moving = step(ms / 1000); if (!moving && !dirty && window.scrollY === seenY && S.veil === seenVeil) return; dirty = false; seenY = window.scrollY; seenVeil = S.veil; frames++; draw(); });
  window.addEventListener("resize", resize);
  return {
    S, recolor, resize, where, over: inside, book: e, screen, get last() { return last; }, get held() { return !!hand; },
    pin: (n) => { pin = n; }, // turned by hand to a place the page has yet to scroll to
    look: (x, y) => { lamp.tx = x; lamp.ty = y; }, film: (x, y) => { const s = spot(x, y); return s ? s.film : -1; },
    grab: (x, y) => { const q = inside(x, y); if (q) hand = { x, y, q, n: Math.round(e.p), way: 0, seen: [] }; return !!q; },
    drag(x, y) {
      if (!hand) return; const dx = x - hand.x; if (!hand.way) { if (Math.abs(dx) < 5) return; hand.way = narrow || hand.n < 0 || hand.n > last ? -Math.sign(dx) : hand.q[0] > 0 ? 1 : -1; }
      const to = clamp(-1, last + 1, hand.n + hand.way), full = narrow ? W * 0.8 : 0; let t; if (full) t = clamp(0, 1, (-dx * hand.way) / full); else { const r = Math.max(0.1, Math.abs(hand.q[0])), u = table(x, y)[0]; t = Math.acos(clamp(-1, 1, (u * hand.way) / r)) / Math.PI; } // the edge stays under the finger
      hand.t = mix(hand.n, to, t); hand.to = to; hand.seen.push([performance.now(), t]); if (hand.seen.length > 8) hand.seen.shift(); },
    drop(kept = true) { // where it goes from here: null, nothing was moved
      if (!hand) return null; const h = hand; hand = null; if (h.t === undefined) return { tap: true, n: h.n, side: h.q[0] };
      const s = h.seen, a = s[0], b = s[s.length - 1], v = s.length > 1 ? (b[1] - a[1]) / Math.max(0.012, (b[0] - a[0]) / 1000) : 0; return { n: kept && b[1] + v * 0.16 > 0.5 ? h.to : h.n }; },
    stats: () => ({ frames, dpr, size: [canvas.width, canvas.height], p: e.p }), draw: () => { draw(); gl.finish(); },
  };
}
