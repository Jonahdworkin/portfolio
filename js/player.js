/* ==========================================================================
   The record player — 蓄音機, sunk in the tank on a red thread

   It lies on the bottom with a thread tied to it, and that is all there is to see
   until you pull. Then it comes up, streaming, and the records are laid out on
   the bare page in front of the tank. Choose one: it is held up, the record slides
   out, settles on the platter, the arm swings over, and it plays. Put it back and
   the records are cleared away. Under water it sounds like it.

   Everything is built here from plain shapes. Each point carries its colour and
   what it is made of (aTone, aSurf), so the whole machine is one material.
   Lengths are the machine's own: it is 2 wide, and a record is 1.31 across.
   ========================================================================== */
import * as THREE from "../assets/vendor/three.module.min.js";
import { RECORDS } from "./records.js?v=2";

const { Vector3: V3, Matrix4: M4, Quaternion: Q4 } = THREE;
const clamp = (a, b, v) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp(0, 1, (v - a) / (b - a)); return t * t * (3 - 2 * t); };

const SPINDLE = [-0.24, 0], PIVOT = [0.72, -0.50], ARM = 1.14, TOP = 0.36, PLAY = 0.474, HANDLE = 1.42, SLEEVE = 1.36, LP = 0.655;
const PLAIN = 0, WOOD = 1, BRUSHED = 2, SPUN = 3, MAT = 4, STROBE = 5, THREAD = 6;

/* ---- what it is made of (these slot into matter() in water.js) ---- */
const lamp = (fade) => /* glsl */ `
  { IncidentLight low; low.direction = normalize((viewMatrix*vec4(normalize(vec3(-.50,.62,.60)), 0.)).xyz); low.visible = true; low.color = mix(vec3(1.,.95,.87)*.9, vec3(.86,.91,1.)*2.0, uNight)${fade};
    RE_Direct(low, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight); }`;
const KEYLIGHT = lamp("*smoothstep(-1.1, .1, vW.y)"), DRY = lamp("");
export const DECK_PARS = {
  deck: /* glsl */ `varying vec3 vTone, vSurf, vObj, vObjN; uniform float uWet; uniform vec3 uPageC; varying vec2 vHigh; float gFade;
    // drops of water standing on it
    float beads(vec2 p){ vec2 i = floor(p), f = fract(p); float h = 0.; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 o = vec2(x, y); vec2 r = fract(sin(vec2(dot(i + o, vec2(127.1, 311.7)), dot(i + o, vec2(269.5, 183.3))))*43758.5); float s = .10 + .34*r.x*r.y; vec2 d = o + .2 + .6*r - f; h = max(h, sqrt(max(s*s - dot(d, d), 0.))); } return h; }`,
  wax: "varying vec3 vObj, vRad; uniform sampler2D uArt; uniform float uWet; float gWax;",
  sleeve: "varying vec3 vObj, vObjN; uniform sampler2D uArt; uniform vec3 uTint; uniform float uWet;",
};
export const DECK_VERTEX = {
  deck: ["attribute vec3 aTone, aSurf; varying vec3 vTone, vSurf, vObj, vObjN; varying vec2 vHigh;", "vHigh = (projectionMatrix*viewMatrix*vec4(vW, 1.)).yw; vTone = aTone; vSurf = aSurf; vObj = position; vObjN = normal;"],
  wax: ["varying vec3 vObj, vRad;", "vObj = position; vRad = mat3(modelMatrix)*vec3(position.x, 0., position.z);"],
  sleeve: ["varying vec3 vObj, vObjN;", "vObj = position; vObjN = normal;"],
};
export const DECK_KIND = {
  deck: /* glsl */ `{ float k = floor(vSurf.z + .5), r = length(vObj.xz); vec3 c = vTone, o = vObj; gRough = vSurf.x; gFade = k == 6. ? smoothstep(.70, .85, vHigh.x/vHigh.y) : 0.; if (gFade > .94) discard;
      if (k == 1.) { // walnut: long fibres, darker rings, and pores
        vec2 g = abs(vObjN.x) > .7 ? vec2(o.z*.9, o.y*2.4) : vec2(o.x*.16, o.z*.85 + o.y*1.1); vec4 a = texture2D(uGrain, g + .13), b = texture2D(uGrain, g*vec2(2.1, 6.) + .4), p = texture2D(uGrain, g*vec2(5., 31.));
        float ring = .5 + .5*sin((o.z*1.3 + o.y*1.9 + a.r*1.5 + o.x*.10)*21.); c *= mix(.52, 1.28, ring*.55 + b.g*.45); c = mix(c, c*vec3(1.25,.92,.70), a.b*.6); float pore = smoothstep(.60, .74, p.g); c *= 1. - .45*pore; gRough += .10*pore; gBump -= .0010*pore; }
      else if (k == 2.) { float s = texture2D(uGrain, vec2(o.x*.30, o.z*7.)).g + texture2D(uGrain, vec2(o.x*.9, o.z*23.)).g - 1.; c *= 1. + .16*s; gRough += .16*s; }
      else if (k == 3.) { float s = texture2D(uGrain, vec2(r*9. + o.y*7., .37)).g - .5; c *= 1. + .20*s; gRough += .22*s; }
      else if (k == 4.) { float w = fwidth(r)*150., on = 1. - smoothstep(.8, 2.6, w); float s = sin(r*150.); gBump += .0011*s*on*step(.25, r); c *= 1. + .25*s*on; }
      else if (k == 5.) { vec2 q = vec2(atan(o.z, o.x)*60./3.14159, o.y*42.), f = fract(q + vec2(floor(q.y)*.5, 0.)) - .5; float w = max(fwidth(q.x), fwidth(q.y)), d = length(f*vec2(.95, 1.)); float dot_ = mix(smoothstep(.30 + w*.6, .30 - w*.6, d), .28, smoothstep(.5, 1.3, w)); c = mix(vec3(.035), vec3(.80,.79,.76), dot_); gRough = mix(.5, .22, dot_); }
      else if (k == 6.) { float s = sin(o.y*900. + atan(o.z, o.x)*2.); c *= .85 + .15*s; }
      float dust = texture2D(uGrain, o.xz*1.3 + o.y).r; gRough = clamp(gRough + (dust - .5)*.10, .06, 1.);
      if (k != 6. && vObjN.y > .8) { float on = uWet*uWet*smoothstep(.0, .06, vW.y)*smoothstep(.44, .56, dust), h = beads(o.xz*24.)*on; gBump += h*.009; gRough = mix(gRough, .10, smoothstep(.02, .10, h)); }
      gRough *= mix(1., .72, uWet); diffuseColor.rgb = c; }`,
  wax: /* glsl */ `{ float r = length(vObj.xz); gWax = step(.245, r); vec3 c = vec3(.0085, .0085, .0095); gRough = .24;
      float w = fwidth(r), gap = 0.; for (int i = 0; i < 4; i++) { float at = .345 + .076*float(i) + .012*sin(float(i)*4.1); gap = max(gap, smoothstep(.0035 + w, .0015, abs(r - at))); }
      float loud = texture2D(uGrain, vec2(r*6.5, .21)).g; c *= .75 + .9*loud; c += .012*gap; if (r < .285 || r > .640) c = vec3(.007); // the bands between songs; the smooth wax at either end
      if (r < .245) { vec2 u = vec2(vObj.x, -vObj.z)/.49 + .5; c = texture2D(uArt, u).rgb*.92; c *= 1. - .55*smoothstep(.012, .0, abs(r - .239)); c = mix(c, vec3(.02), smoothstep(.016, .013, r)); gRough = .50; }
      diffuseColor.rgb = c; }`,
  sleeve: /* glsl */ `{ vec2 u = vObj.xy/${SLEEVE.toFixed(2)} + .5; vec3 c = uTint*.55; vec2 e = min(u, 1. - u); float edge = min(e.x, e.y); vec4 g = texture2D(uGrain, u*.9 + uTint.xy), g2 = texture2D(uGrain, u*3.7);
      if (vObjN.z > .5) { c = texture2D(uArt, u).rgb; float ring = abs(length(u - .5) - .455), worn = smoothstep(.012, .0, edge)*smoothstep(.45, .75, g.g)*.6 + .20*smoothstep(.010, .0, ring)*smoothstep(.45, .7, g.g); c = mix(c, vec3(.74,.71,.65), worn*.55); gRough = .34 + .22*(g.g - .5) + .3*worn; gBump += .0016*g.r; }
      else gRough = .7;
      gRough *= mix(1., .75, uWet); diffuseColor.rgb = c; }`,
};
export const DECK_METAL = { deck: "float metalnessFactor = vSurf.y*mix(.30, 1., smoothstep(-.10, .02, vW.y));" };
export const DECK_LIGHT = {
  deck: KEYLIGHT, sleeve: DRY + " totalEmissiveRadiance += diffuseColor.rgb*mix(.04, .16, uNight);",
  wax: DRY,
};
// a groove is a mirror bent across its width: light smears along the radius, and that is the bow-tie you see turning a record under a lamp
export const DECK_SHINE = {
  // the thread comes out of nowhere: it fades into the page before it reaches the menu
  deck: "if (gFade > 0.) { float f_ = 1. - gFade; reflectedLight.directDiffuse *= f_; reflectedLight.directSpecular *= f_; reflectedLight.indirectDiffuse *= f_; radiance *= f_; iblIrradiance *= f_; irradiance *= f_; totalEmissiveRadiance = mix(totalEmissiveRadiance, uPageC, gFade); }",
  wax: /* glsl */ `if (gWax > .5) { vec3 R_ = normalize((viewMatrix*vec4(normalize(vRad), 0.)).xyz), T_ = normalize(cross(geometryNormal, R_)); vec3 sum_ = vec3(0.);
      for (int i = 0; i < 5; i++) sum_ += getIBLRadiance(geometryViewDir, normalize(geometryNormal + R_*(float(i) - 2.)*.30), .10); radiance = sum_*.2;
      vec3 L_[2]; L_[0] = directLight.direction; L_[1] = normalize((viewMatrix*vec4(normalize(vec3(-.50,.62,.60)), 0.)).xyz);
      for (int i = 0; i < 2; i++) { vec3 H_ = normalize(L_[i] + geometryViewDir); float th = dot(T_, H_), s = sqrt(max(0., 1. - th*th)); reflectedLight.directSpecular += mix(vec3(1.,.96,.90), vec3(.82,.89,1.), uNight)*(pow(s, 420.)*.30 + pow(s, 60.)*.045)*smoothstep(0., .35, dot(geometryNormal, L_[i])); } }`,
};

/* ---- building it ---- */
const tone = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
function kit() { // parts are added one at a time and come out as one mesh
  const pos = [], nor = [], ton = [], sur = [], v = new V3(), n = new V3(), N = new THREE.Matrix3();
  const add = (geo, hex, rough, metal, kind, m = new M4()) => {
    const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position, q = g.attributes.normal, t = tone(hex); N.getNormalMatrix(m);
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m); n.fromBufferAttribute(q, i).applyMatrix3(N).normalize(); pos.push(v.x, v.y, v.z); nor.push(n.x, n.y, n.z); ton.push(...t); sur.push(rough, metal, kind); }
    if (g !== geo) g.dispose(); geo.dispose();
  };
  const done = () => { const g = new THREE.BufferGeometry(); [["position", pos], ["normal", nor], ["aTone", ton], ["aSurf", sur]].forEach(([k, a]) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, 3))); return g; };
  return { add, done };
}
const at = (x, y, z, rx = 0, ry = 0, rz = 0) => new M4().compose(new V3(x, y, z), new Q4().setFromEuler(new THREE.Euler(rx, ry, rz)), new V3(1, 1, 1));
const turned = (pts, n) => { // a profile spun on a lathe, keeping its corners crisp. From the bottom, round the outside, to the top: the other way and it comes out inside out
  const g = new THREE.LatheGeometry(pts.flatMap((p, i) => (i && i < pts.length - 1 ? [p, p] : [p])).map(([x, y]) => new THREE.Vector2(x, y)), n);
  return g;
};
const SILVER = "#cfcbc2", CHROME = "#e6e6e6", BLACK = "#141414", RED = "#b3261e";

function chassis(box, small) {
  const k = kit(), n = small ? 24 : 40, flat = (w, d, h, r, b) => box(w, d, h, r, b).rotateX(-Math.PI / 2); // its top face is at y = 0
  k.add(flat(2, 1.5, 0.255, 0.045, 0.014), "#6b4128", 0.34, 0, WOOD, at(0, 0.345, 0));
  k.add(flat(1.92, 1.42, 0.03, 0.03, 0.006), SILVER, 0.36, 1, BRUSHED, at(0, TOP, 0));
  for (const x of [-0.82, 0.82]) for (const z of [-0.58, 0.58]) { k.add(turned([[0, 0], [0.085, 0], [0.095, 0.012], [0.095, 0.045], [0, 0.045]], n), BLACK, 0.8, 0, PLAIN, at(x, 0, z)); k.add(turned([[0.078, 0.045], [0.082, 0.05], [0.082, 0.092], [0, 0.092]], n), SILVER, 0.3, 1, SPUN, at(x, 0, z)); }
  // the well the platter turns in
  k.add(turned([[0.0, 0.002], [0.712, 0.002], [0.716, 0.0]], small ? 64 : 120), "#1a1a1a", 0.6, 0.2, PLAIN, at(SPINDLE[0], TOP, SPINDLE[1]));
  // start and stop, 33 and 45, and the little lamp that lights the strobe dots
  k.add(flat(0.17, 0.12, 0.03, 0.012, 0.005), SILVER, 0.26, 1, BRUSHED, at(-0.845, TOP + 0.026, 0.625));
  for (const x of [-0.70, -0.60]) k.add(flat(0.07, 0.045, 0.02, 0.008, 0.004), "#d9d6ce", 0.3, 1, BRUSHED, at(x, TOP + 0.015, 0.660));
  k.add(turned([[0.055, 0], [0.055, 0.085], [0.050, 0.092], [0, 0.092]], n), "#22211f", 0.35, 0.6, SPUN, at(-0.875, TOP, 0.47)); k.add(new THREE.SphereGeometry(0.016, 12, 8), RED, 0.2, 0, PLAIN, at(-0.836, TOP + 0.062, 0.445));
  // pitch slider
  k.add(flat(0.075, 0.46, 0.012, 0.01, 0.003), "#161616", 0.55, 0.1, PLAIN, at(0.885, TOP + 0.006, 0.36)); k.add(flat(0.060, 0.034, 0.03, 0.006, 0.004), CHROME, 0.2, 1, BRUSHED, at(0.885, TOP + 0.036, 0.37));
  for (let i = 0; i < 9; i++) k.add(new THREE.BoxGeometry(i % 4 ? 0.012 : 0.022, 0.002, 0.003), "#2a2a28", 0.6, 0, PLAIN, at(0.832, TOP + 0.001, 0.36 + (i - 4) * 0.05));
  // where the arm turns, the lever that lifts it, and its rest
  k.add(turned([[0.165, 0], [0.165, 0.022], [0.155, 0.030], [0.118, 0.032], [0.118, 0.075], [0.110, 0.083], [0.052, 0.085], [0.052, 0.150], [0, 0.150]], small ? 40 : 72), SILVER, 0.24, 1, SPUN, at(PIVOT[0], TOP, PIVOT[1]));
  k.add(new THREE.CylinderGeometry(0.008, 0.008, 0.12, 10), CHROME, 0.12, 1, PLAIN, at(0.875, TOP + 0.075, -0.42, 0.9, 0, 0)); k.add(new THREE.SphereGeometry(0.014, 12, 8), BLACK, 0.4, 0, PLAIN, at(0.875, TOP + 0.112, -0.373));
  k.add(new THREE.CylinderGeometry(0.012, 0.014, 0.17, 12), CHROME, 0.14, 1, PLAIN, at(0.765, TOP + 0.085, 0.12)); k.add(new THREE.TorusGeometry(0.026, 0.007, 8, 16, Math.PI), BLACK, 0.45, 0, PLAIN, at(0.746, TOP + 0.182, 0.12, 0, 0, Math.PI));
  // four eyes for the thread
  for (const x of [-0.93, 0.93]) for (const z of [-0.68, 0.68]) k.add(new THREE.TorusGeometry(0.022, 0.006, 8, 18), "#c9a45c", 0.22, 1, PLAIN, at(x, TOP + 0.018, z, 0, Math.PI / 4 * Math.sign(x * z), 0));
  return k.done();
}
function platter(small) {
  const k = kit(), n = small ? 72 : 144;
  k.add(turned([[0.672, 0.0], [0.692, 0.004], [0.692, 0.074]], n), SILVER, 0.3, 1, STROBE); k.add(turned([[0.692, 0.074], [0.688, 0.084], [0.678, 0.090], [0.662, 0.090]], n), CHROME, 0.18, 1, SPUN);
  k.add(turned([[0.662, 0.090], [0.660, 0.100], [0.250, 0.100], [0.246, 0.096], [0, 0.096]], n), "#121212", 0.78, 0, MAT);
  k.add(turned([[0.011, 0.09], [0.011, 0.150], [0.006, 0.160], [0, 0.161]], 16), CHROME, 0.1, 1, PLAIN);
  return k.done();
}
const NEEDLE = -0.100; // how far below its pivot the arm's needle hangs
function arm(small) {
  const k = kit(), n = small ? 12 : 20, line = new THREE.CatmullRomCurve3([[0, 0, -0.10], [0, 0, 0.10], [0, 0, 0.34], [0.030, 0, 0.55], [0.083, -0.004, 0.75], [0.092, -0.010, 0.87], [0.073, -0.016, 0.965]].map((p) => new V3(...p))), a = -0.384;
  k.add(new THREE.TubeGeometry(line, small ? 40 : 80, 0.0165, n, false), CHROME, 0.10, 1, PLAIN);
  k.add(turned([[0, -0.045], [0.050, -0.045], [0.056, -0.038], [0.056, 0.038], [0.050, 0.045], [0, 0.045]], 32), SILVER, 0.2, 1, SPUN, at(0, 0, 0)); k.add(new THREE.CylinderGeometry(0.014, 0.014, 0.17, 12), CHROME, 0.14, 1, PLAIN, at(0, 0, 0, 0, 0, Math.PI / 2));
  k.add(turned([[0, -0.075], [0.058, -0.075], [0.068, -0.066], [0.068, 0.030], [0.062, 0.036], [0.050, 0.036], [0.050, 0.060], [0, 0.060]], 40), "#b9b6af", 0.25, 1, SPUN, at(0, 0, -0.20, -Math.PI / 2));
  k.add(turned([[0.0505, -0.012], [0.0705, -0.012], [0.0705, 0.0], [0.0505, 0.0]], 40), BLACK, 0.4, 0, PLAIN, at(0, 0, -0.165, -Math.PI / 2));
  const head = (x, y, z, m = new M4()) => at(0, 0, ARM, 0, a, 0).multiply(at(x, y, z)).multiply(m);
  k.add(new THREE.CylinderGeometry(0.021, 0.021, 0.05, 16), SILVER, 0.2, 1, SPUN, head(0, -0.016, -0.175, at(0, 0, 0, Math.PI / 2)));
  k.add(new THREE.BoxGeometry(0.074, 0.010, 0.170), "#2a2a2a", 0.35, 0.7, PLAIN, head(0, -0.016, -0.070)); k.add(new THREE.BoxGeometry(0.004, 0.006, 0.085), CHROME, 0.15, 1, PLAIN, head(0.055, -0.008, -0.010, at(0, 0, 0, -0.25, 0.5, 0)));
  k.add(new THREE.BoxGeometry(0.052, 0.040, 0.085), "#111111", 0.3, 0.1, PLAIN, head(0, -0.041, -0.055)); k.add(new THREE.BoxGeometry(0.044, 0.026, 0.050), RED, 0.25, 0, PLAIN, head(0, -0.062, -0.030, at(0, 0, 0, 0.22)));
  k.add(new THREE.CylinderGeometry(0.0035, 0.0015, 0.045, 8), CHROME, 0.15, 1, PLAIN, head(0, -0.082, -0.010, at(0, 0, 0, 0.55)));
  return k.done();
}
const swing = (r) => { let a = 0, b = 1.1; for (let i = 0; i < 24; i++) { const m = (a + b) / 2; Math.hypot(PIVOT[0] - ARM * Math.sin(m) - SPINDLE[0], PIVOT[1] + ARM * Math.cos(m) - SPINDLE[1]) > r ? (a = m) : (b = m); } return a; }; // how far the arm turns to reach this far from the middle

/* ---- what you hear ---- */
function speaker(sound) {
  let out = null, tone_ = null, music = null, dust = null, src = null; const got = new Map();
  const ctx = () => sound && sound.ctx;
  function open() {
    const c = ctx(); if (!c || out) return c;
    out = c.createGain(); out.gain.value = 0.85; tone_ = c.createBiquadFilter(); tone_.type = "lowpass"; tone_.frequency.value = 18000; tone_.Q.value = 0.4;
    music = c.createGain(); music.gain.value = 0; dust = c.createGain(); dust.gain.value = 0;
    const len = c.sampleRate * 4, b = c.createBuffer(1, len, c.sampleRate), d = b.getChannelData(0); let low = 0;
    for (let i = 0; i < len; i++) { low = low * 0.96 + (Math.random() * 2 - 1) * 0.04; d[i] = low * 0.10; if (Math.random() < 9 / c.sampleRate) { const a = (0.12 + 0.6 * Math.pow(Math.random(), 4)) * (Math.random() < 0.5 ? -1 : 1), n = 10 + Math.random() * 40; for (let j = 0; j < n && i + j < len; j++) d[i + j] += a * Math.exp(-j / 6) * Math.cos(j * 0.9); } }
    const s = c.createBufferSource(); s.buffer = b; s.loop = true; s.connect(dust); s.start();
    music.connect(tone_); dust.connect(tone_); tone_.connect(out); out.connect(c.destination); return c;
  }
  const again = async (url, how) => { for (let n = 0; ; n++) try { const a = await fetch(url); if (!a.ok) throw new Error(a.status); return await a[how](); } catch (e) { if (n > 2) throw e; await new Promise((ok) => setTimeout(ok, 350 * (n + 1))); } }; // the catalogue sometimes needs asking twice
  const XF = 2.5, round = (buf) => { // the preview is half a minute long: its end is folded into its beginning, so it can go round and round without a gap
    const n = Math.floor(XF * buf.sampleRate), l = buf.length; if (l < n * 4) return buf;
    for (let ch = 0; ch < buf.numberOfChannels; ch++) { const d = buf.getChannelData(ch); for (let i = 0; i < n; i++) { const k = (i / n) * Math.PI / 2; d[l - n + i] = d[l - n + i] * Math.cos(k) + d[i] * Math.sin(k); } }
    return buf;
  };
  const fetchSong = (r) => { // only when it is asked for. Apple's own preview, from Apple
    if (!got.has(r)) got.set(r, again(`https://itunes.apple.com/lookup?id=${r.track}&country=${r.store || "us"}`, "json").then((a) => again(a.results[0].previewUrl, "arrayBuffer")).then((a) => open().decodeAudioData(a)).then(round).catch((e) => { console.warn("record:", e); got.delete(r); return null; }));
    return got.get(r);
  };
  const glide = (p, v, k) => { const c = ctx(); if (c && p) p.setTargetAtTime(v, c.currentTime, k); };
  return {
    fetchSong,
    needle(down) { // it touches, or leaves
      const c = open(); if (!c) return; glide(dust.gain, down ? 0.16 : 0, down ? 0.02 : 0.03);
      const o = c.createOscillator(), g = c.createGain(), t = c.currentTime; o.frequency.setValueAtTime(down ? 90 : 60, t); o.frequency.exponentialRampToValueAtTime(38, t + 0.12); g.gain.setValueAtTime(down ? 0.32 : 0.14, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.18); o.connect(g); g.connect(tone_); o.start(t); o.stop(t + 0.2);
    },
    play(buf) { const c = open(); if (!c || !buf) return; this.stop(); src = c.createBufferSource(); src.buffer = buf; src.loop = true; src.loopStart = buf.duration > XF * 4 ? XF : 0; src.loopEnd = buf.duration; src.connect(music); src.start(); music.gain.cancelScheduledValues(c.currentTime); glide(music.gain, 1, 0.25); },
    stop() { if (!src) return; const s = src; src = null; glide(music.gain, 0, 0.03); try { s.stop(ctx().currentTime + 0.15); } catch {} },
    under(wet) { if (tone_) glide(tone_.frequency, wet ? 320 : 18000, wet ? 0.12 : 0.25); },
    hush(on) { if (out) { out.gain.cancelScheduledValues(ctx().currentTime); glide(out.gain, on ? 0 : 0.85, 0.12); } }, // leaving for another page
    time: () => (ctx() ? ctx().currentTime : 0),
  };
}

/* ========================================================================== */
export function makePlayer({ scene, overlay, G, FLOOR, matter, box, small, reduced, renderer, water, sound, root, view }) {
  const wet = { value: 1 }, pageC = { value: new V3() }, own = { uWet: wet, uPageC: pageC }, all = [], reach = (m) => { m.castShadow = m.receiveShadow = true; m.layers.enable(1); all.push(m); return m; };
  const deckM = matter({ color: 0xffffff }, "deck", own);
  const body = reach(new THREE.Mesh(chassis(box, small), deckM)), plat = reach(new THREE.Mesh(platter(small), deckM)), wand = reach(new THREE.Mesh(arm(small), deckM));
  const deck = new THREE.Group(); deck.matrixAutoUpdate = false; plat.position.set(SPINDLE[0], TOP + 0.014, SPINDLE[1]); wand.position.set(PIVOT[0], PLAY + 0.012 - NEEDLE, PIVOT[1]); wand.rotation.order = "YXZ"; deck.add(body, plat, wand); scene.add(deck);
  // the thread: one long piece, a ring, and four legs down to the corners
  const k0 = kit(); k0.add(new THREE.CylinderGeometry(1, 1, 1, 8, 1, true), "#c02a20", 0.75, 0, THREAD); const strand = k0.done();
  const k1 = kit(); k1.add(new THREE.TorusGeometry(0.055, 0.011, 10, 28), "#c9a45c", 0.2, 1, PLAIN); const ring = reach(new THREE.Mesh(k1.done(), deckM)); scene.add(ring);
  const BITS = small ? 12 : 18, loose = (() => { // the four legs while they lie slack: one mesh, bent afresh whenever the ring moves (see drape)
    const g = new THREE.BufferGeometry(), n = 4 * BITS * 6, t = tone("#c02a20"), idx = [], fill = (v) => new THREE.Float32BufferAttribute(Array.from({ length: n }, () => v).flat(), 3);
    for (const k of ["position", "normal"]) g.setAttribute(k, fill([0, 1, 0]).setUsage(THREE.DynamicDrawUsage)); g.setAttribute("aTone", fill(t)); g.setAttribute("aSurf", fill([0.75, 0, THREAD]));
    for (let i = 0; i < 4; i++) for (let j = 0; j < BITS - 1; j++) for (let e = 0; e < 6; e++) { const o = (i * BITS + j) * 6, f = (e + 1) % 6; idx.push(o + e, o + f, o + 6 + e, o + f, o + 6 + f, o + 6 + e); }
    g.setIndex(idx); const m = reach(new THREE.Mesh(g, deckM)); m.matrixAutoUpdate = false; m.frustumCulled = false; scene.add(m); return m;
  })();
  const legs = Array.from({ length: 5 }, () => { const m = reach(new THREE.Mesh(strand, deckM)); m.matrixAutoUpdate = false; m.frustumCulled = false; scene.add(m); return m; });
  // the records and their sleeves, and the shadow each one lays on the page
  const shadeG = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), SHADE = ["varying vec2 vP; void main(){ vec4 w = modelMatrix*vec4(position, 1.); vP = position.xz*2.*1.5; gl_Position = projectionMatrix*viewMatrix*w; }",
    `uniform sampler2D uDepth; uniform vec2 uRes; uniform float uVeil, uNight, uSoft, uDark; varying vec2 vP; void main(){ if (texture2D(uDepth, gl_FragCoord.xy/uRes).r < gl_FragCoord.z) discard; vec2 q = abs(vP) - 1. + uSoft; float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.); gl_FragColor = vec4(0., 0., 0., uDark*mix(.42, .72, uNight)*smoothstep(uSoft*2., -uSoft, d)*(1. - uVeil)); }`];
  const discG = turned([[0.0055, -0.006], [LP - 0.004, -0.006], [LP, -0.003], [LP, 0.003], [LP - 0.004, 0.006], [0.0055, 0.006]], small ? 72 : 128), sleeveG = box(SLEEVE, SLEEVE, 0.034, 0.012, 0.005), loader = new THREE.TextureLoader(); loader.setCrossOrigin("anonymous");
  const records = RECORDS.map((r, i) => {
    const c = new THREE.Color(r.tint), px = new Uint8Array([...c.clone().convertLinearToSRGB().toArray().map((v) => Math.round(v * 255)), 255]), blank = new THREE.DataTexture(px, 1, 1); blank.colorSpace = THREE.SRGBColorSpace; blank.needsUpdate = true;
    const u = { uArt: { value: blank }, uTint: { value: new V3(c.r, c.g, c.b) }, uWet: { value: 0 } };
    const sleeve = reach(new THREE.Mesh(sleeveG, matter({ color: 0xffffff }, "sleeve", u))), disc = reach(new THREE.Mesh(discG, matter({ color: 0xffffff }, "wax", u))); disc.matrixAutoUpdate = false; disc.visible = sleeve.visible = false; scene.add(sleeve, disc);
    const shade = new THREE.Mesh(shadeG, new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: { ...G, uSoft: { value: 0.03 }, uDark: { value: 0 } }, vertexShader: SHADE[0], fragmentShader: SHADE[1] })); shade.visible = false; shade.renderOrder = -1; overlay.add(shade);
    const here = new Promise((ok) => loader.load(r.cover, (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; renderer.initTexture(t); u.uArt.value = t; ok(); }, undefined, ok));
    return { ...r, i, u, sleeve, disc, shade, here, up: 0, v: 0, lift: 0, hot: 0, q: 0, x: 0, y: 0, z: 0, low: 0, yaw: 0, show: 0, seed: (i * 0.618) % 1 };
  });

  const hear = speaker(sound), D = { p: 0, v: 0, goal: 0, held: null, pull: 0, now: -1, want: -1, playing: false, down: false, heard: 0, from: 0, turn: 0, spin: 0, arm: 0, lift: 1, near: 0, sx: 0, sz: 0, nx: 0, nz: 0, vx: 0, vz: 0, wasOut: false, drip: 0, t: 0 };
  let K = 0.95, C = 0.78, spot = new V3(), restY = -0.95, hangY = 0.5, tall = false;
  const PIT = { wide: { deck: [0.42, -1.75], k: 0.95, c: 0.78, hang: 0.72, out: 0.55, z: 4.12, step: 1.30 }, tall: { deck: [-0.72, 0.42], k: 0.60, c: 0.50, hang: 0.55, out: 0.1, z: 4.25, step: 0.80 } };

  /* ---- where everything lies when nobody has touched it ---- */
  const rock = (t, pool) => { const L = PIT[t ? "tall" : "wide"]; return [L.deck[0] - pool[0], L.deck[1] - pool[1], L.k * 0.95, -0.97, false]; }; // the ground makes room for it
  // at rest its four legs lie slack on the deck, the ring beside the spindle, and one thread goes up from there. A pull lifts the ring, then draws the legs tight, and only then does the machine leave the sand
  const REST = [-0.46, 0.505, 0.05], tight = () => (D.fresh ? 0 : smooth(0, 0.13, D.p)), risen = () => Math.max(0, (D.p - 0.10) / 0.90);
  const thread = { x: 0, y: 0, z: 0, r: 3, back: new M4(), gap: (q) => { // the koi go round the thread, and swim over all the rest until it moves
    if (view.S.tilt > 0.2) return 9; const t = tight(), x = q.x * 3 - spot.x, y = q.y * 3, z = q.z * 3 - spot.z, ry = mix(restY + REST[1] * K, mix(restY, hangY, D.fresh ? 0 : risen()) + HANDLE * K, t);
    if (y > ry) return (Math.hypot(x - (REST[0] * K + D.nx) * (1 - t), z - (REST[2] * K + D.nz) * (1 - t)) - 0.03) / 3;
    if (t < 1 || D.p > 0.3) return 9; const k = Math.min(1, (ry - y) / ((HANDLE - TOP) * K)) * K; return Math.max(Math.abs(x) - 0.95 * k, Math.abs(z) - 0.70 * k) / 3; } };
  function nudge(dt) { // a koi that brushes the thread moves it aside, and it drifts back
    const back = Math.exp(-dt * 0.9); D.nx *= back; D.nz *= back; if (D.p > 0.13) return; const ry = restY + REST[1] * K;
    for (const f of view.koi) if (!f.pool) for (const q of f.pts) { if (q[1] + q[3] < ry) continue; const x = spot.x + REST[0] * K + D.nx - q[0], z = spot.z + REST[2] * K + D.nz - q[2], d = Math.hypot(x, z) || 1e-3, e = q[3] + 0.03 - d; if (e > 0) { const k = Math.min(1, dt * 40) * e / d; D.nx = clamp(-0.4, 0.4, D.nx + x * k); D.nz = clamp(-0.4, 0.4, D.nz + z * k); } }
    thread.x = spot.x + REST[0] * K + D.nx; thread.z = spot.z + REST[2] * K + D.nz;
  }
  const hull = { x: 0, y: 0, z: 0, r: 1, back: new M4(), gap: (q) => (D.p < 0.3 ? 9 : slab(q, 1, 0.36, 0.78, 0.2)) };
  const slab = (q, a, b, c, y0 = 0) => { const x = Math.abs(q.x) - a, y = Math.abs(q.y - y0) - b, z = Math.abs(q.z) - c; return Math.hypot(Math.max(x, 0), Math.max(y, 0), Math.max(z, 0)) + Math.min(0, Math.max(x, y, z)); };
  function settle(t, pool, groundAt, boulders) {
    tall = t; const L = PIT[t ? "tall" : "wide"]; K = L.k; C = L.c; spot.set(L.deck[0], 0, L.deck[1]); let g = -9; for (const x of [-0.7, 0, 0.7]) for (const z of [-0.5, 0, 0.5]) g = Math.max(g, groundAt(0, spot.x + x * K, spot.z + z * K)); restY = g - 0.02; hangY = L.hang;
    const top = restY + 0.60 * K; for (const x of [-0.6, 0, 0.6]) for (const z of [-0.35, 0.35]) if (boulders[0]) boulders[0].push([spot.x + x * K, top - 0.74 * 0.5 * K, spot.z + z * K, 0.5 * K]); // while it is down there they swim over it
    thread.x = spot.x + REST[0] * K; thread.z = spot.z + REST[2] * K; thread.back.makeScale(1 / 3, 1 / 3, 1 / 3); hull.r = K;
    records.forEach((r, i) => { r.x = (i - (records.length - 1) / 2) * L.step; r.home = L.z + 0.05 * Math.sin(i * 2.3); r.yaw = 0.07 * Math.sin(i * 2.7 + 1); });
    D.fresh = true; // the koi draw up their chart straight after this: they should always know where it lies
    return [thread, hull];
  }

  /* ---- what you can do with it ---- */
  const bed = [swing(0.632), swing(0.545)];
  function fish(on) { if (D.goal === +on) return; D.goal = +on; root.classList.toggle("is-out", !!on); say(); if (on && D.now >= 0) hear.fetchSong(records[D.now]); }
  function choose(i) {
    if (sound) sound.start();
    if (!D.goal) fish(true);
    if (i === D.now && D.want === i) { D.playing = !D.playing; say(); return; } // the one that's on: lift the needle, or set it down again
    D.want = i; D.playing = true; hear.fetchSong(records[i]); say();
  }
  const lineOf = (tag, text, cls) => Object.assign(document.createElement(tag), { textContent: text, className: cls || "" });
  const pulls = [Object.assign(lineOf("div", "", "deck__thread")), Object.assign(lineOf("button", "", "deck__body"), { type: "button" })], note = lineOf("p", "", "deck__note mono"), buttons = records.map((r) => { const b = Object.assign(lineOf("button", "", "deck__record"), { type: "button" }); b.setAttribute("aria-label", `Play ${r.title} by ${r.artist}`); return b; });
  pulls[0].setAttribute("aria-hidden", "true"); note.setAttribute("aria-live", "polite"); root.append(...pulls, ...buttons, note);
  function say() {
    const r = records[D.want]; note.replaceChildren(); pulls[1].setAttribute("aria-label", !D.goal ? "Pull the record player out of the water" : D.want < 0 ? "Lower the record player back into the water" : D.playing ? "Lift the needle" : "Play the record");
    const hum = !D.goal && D.playing && D.down; root.classList.toggle("is-humming", hum);
    if (!D.goal) { note.append(lineOf("span", "Pull the red thread")); if (hum) { const b = Object.assign(lineOf("button", "Stop the song", "deck__back"), { type: "button" }); b.addEventListener("click", hush); note.append(b); } return; }
    if (!r) note.append(lineOf("span", "Choose a record"));
    else { const a = Object.assign(lineOf("a", `${r.artist} — ${r.song}`), { href: `https://music.apple.com/${r.store || "us"}/album/${r.album}?i=${r.track}`, target: "_blank", rel: "noopener" }); a.setAttribute("aria-label", `${r.song} by ${r.artist}, on Apple Music`); note.append(a); }
    const b = Object.assign(lineOf("button", "Put it back", "deck__back"), { type: "button" }); b.addEventListener("click", () => fish(false)); note.append(b);
  }
  const hush = () => { D.playing = false; say(); };
  window.addEventListener("leaving", () => hear.hush(true)); window.addEventListener("pagehide", () => hear.hush(true)); // the music belongs to this page
  window.addEventListener("pageshow", (e) => { if (e.persisted) { hush(); hear.hush(false); } });
  say();
  let pulled = false;
  pulls.forEach((el) => {
    el.addEventListener("pointerdown", (e) => { pulled = false; if (e.button || D.goal) return; e.stopPropagation(); if (sound) sound.start(); D.held = { y: e.clientY, id: e.pointerId }; el.setPointerCapture(e.pointerId); document.documentElement.classList.add("is-pulling"); });
    el.addEventListener("pointermove", (e) => { if (!D.held || e.pointerId !== D.held.id) return; const up = D.held.y - e.clientY; if (Math.abs(up) > 5) pulled = true; D.pull = clamp(0, 1, up / (window.innerHeight * 0.30)); if (D.pull > 0.62) { drop(); fish(true); } });
    const drop = () => { D.held = null; D.pull = 0; document.documentElement.classList.remove("is-pulling"); };
    el.addEventListener("pointerup", () => { if (D.held && D.pull > 0.30) fish(true); drop(); }); el.addEventListener("pointercancel", drop);
    el.addEventListener("click", () => { if (pulled) { pulled = false; return; } if (!D.goal) fish(true); else if (D.want >= 0) choose(D.want); else fish(false); });
  });
  buttons.forEach((b, i) => { b.addEventListener("click", () => choose(i)); const hot = (v) => { records[i].hot = v; }; b.addEventListener("pointerenter", (e) => e.pointerType !== "touch" && hot(1)); b.addEventListener("pointerleave", () => hot(0)); b.addEventListener("focus", () => hot(1)); b.addEventListener("blur", () => hot(0)); });
  window.addEventListener("keydown", (e) => e.key === "Escape" && (D.goal ? fish(false) : D.playing && hush()));

  /* ---- each frame ---- */
  const e1 = new THREE.Euler(), q1 = new Q4(), q2 = new Q4(), a = new V3(), b = new V3(), c = new V3(), s1 = new V3(), m1 = new M4(), m2 = new M4(), apex = new V3(), UP = new V3(0, 1, 0), LAY = new M4().makeRotationX(Math.PI / 2), pv = new V3(), pq = new Q4(), oq = new Q4(), ps = new V3();
  const between = (m, p, q, r) => { s1.subVectors(q, p); const l = s1.length(); q1.setFromUnitVectors(UP, s1.multiplyScalar(1 / l)); m.matrix.compose(s1.addVectors(p, q).multiplyScalar(0.5), q1, ps.set(r, l, r)); m.matrixWorldNeedsUpdate = true; };
  const LEG = Math.hypot(0.93, 0.68, HANDLE - TOP - 0.036), had = [];
  function drape(r) { // the slack legs: as long as ever, so the shorter the way the wider they curl, flat on the deck
    const now = [apex.x, apex.y, apex.z, r, deck.matrixWorld.elements[13]]; if (now.every((v, i) => Math.abs(v - had[i]) < 1e-4)) return; now.forEach((v, i) => { had[i] = v; });
    const P = loose.geometry.attributes.position, N = loose.geometry.attributes.normal, tip = pv.copy(apex).applyMatrix4(m1.copy(deck.matrixWorld).invert()), tx = tip.x, ty = tip.y, tz = tip.z, k = r / K; let n = 0;
    for (let i = 0; i < 4; i++) {
      const x = i & 1 ? 0.93 : -0.93, z = i & 2 ? 0.68 : -0.68, dx = tx - x, dy = ty - TOP - 0.036, dz = tz - z, d = Math.hypot(dx, dy, dz), w = Math.sqrt(Math.max(0, 3 * d * (LEG - d) / 8)), f = Math.hypot(dx, dz) || 1, side = i === 0 || i === 3 ? 1 : -1, fall = 0.55 * smooth(0.1, 0.6, dy);
      const px = (-dz / f) * side * w * (1 - fall), pz = (dx / f) * side * w * (1 - fall), spot_ = (t, o) => { const g = 4 * t * (1 - t) * (1 + 0.35 * Math.sin(t * 5 + i)), X = x + dx * t + px * g, Z = z + dz * t + pz * g, floor = Math.hypot(X - SPINDLE[0], Z) < 0.68 ? PLAY + 0.018 : TOP + 0.014; return o.set(X, Math.max(floor, TOP + 0.036 + dy * t - w * fall * g), Z); };
      for (let j = 0; j < BITS; j++) {
        const t = j / (BITS - 1); spot_(Math.min(1, t + 0.02), a).sub(spot_(Math.max(0, t - 0.02), b)).normalize(); spot_(t, c); s1.set(-a.z, 0, a.x).normalize(); b.crossVectors(a, s1);
        for (let e = 0; e < 6; e++) { const u = Math.cos((e / 6) * 6.28319), v = Math.sin((e / 6) * 6.28319), nx = s1.x * u + b.x * v, ny = s1.y * u + b.y * v, nz = s1.z * u + b.z * v; P.setXYZ(n, c.x + nx * k, c.y + ny * k, c.z + nz * k); N.setXYZ(n++, nx, ny, nz); }
      }
    }
    P.needsUpdate = N.needsUpdate = true; loose.matrix.copy(deck.matrixWorld); loose.matrixWorldNeedsUpdate = true;
  }
  const ease2 = (t) => t * t, out2 = (t) => 1 - (1 - t) * (1 - t);
  function carry(r) { // the record's way from its sleeve to the platter, r.q from 0 to 1
    const t = r.q; r.sleeve.updateMatrixWorld(); m1.copy(r.sleeve.matrixWorld).multiply(at(0, 0, -0.017)).multiply(LAY); // lying in the sleeve
    m2.copy(deck.matrixWorld).multiply(at(SPINDLE[0], PLAY + 0.006, SPINDLE[1]));                                       // lying on the platter
    m1.decompose(a, oq, ps); m2.decompose(b, pq, ps); const S = mix(C, K, smooth(0.26, 0.80, t)); // (the sleeves are a touch smaller than they should be, to stand in the water)
    s1.set(0, SLEEVE * 0.98 * C, 0).applyQuaternion(r.sleeve.quaternion); const out = c.copy(a).add(s1), over = pv.copy(b).add(s1.set(0, 0.18 * K, 0));
    if (t < 0.26) { a.lerp(out, ease2(t / 0.26)); q2.copy(oq); }
    else if (t < 0.80) { const k = out2((t - 0.26) / 0.54), cx = over.x, cy = over.y + 0.25, cz = over.z + 2.3 * K, i = 1 - k; a.set(i * i * out.x + 2 * i * k * cx + k * k * over.x, i * i * out.y + 2 * i * k * cy + k * k * over.y, i * i * out.z + 2 * i * k * cz + k * k * over.z); q2.copy(oq).slerp(pq, smooth(0, 0.62, k)); }
    else { a.copy(over).lerp(b, smooth(0.80, 1, t)); q2.copy(pq); }
    q2.multiply(q1.setFromAxisAngle(UP, -D.turn * smooth(0.93, 1, t))); r.disc.matrix.compose(a, q2, ps.set(S, S, S)); r.disc.matrixWorldNeedsUpdate = true;
  }
  function physics(h) {
    const deep = D.p < 0.55, target = D.goal ? 1 : D.held ? 0.40 * D.pull * (1.4 - 0.4 * D.pull) : 0, k = D.goal ? 5.2 : D.held ? 60 : 4.2, damp = D.goal ? (deep ? 4.6 : 3.1) : D.held ? 14 : deep ? 4.4 : 3.2;
    D.v += ((target - D.p) * k - D.v * damp) * h; if (!D.goal && !D.held) D.v = Math.max(D.v, -0.85); D.p += D.v * h; if (D.p < 0) { D.p = 0; D.v = 0; }
    const air = smooth(0.4, 0.8, D.p), g = 11; D.vx += (-g * D.sx - D.vx * mix(5, 0.55, air)) * h; D.vz += (-g * D.sz - D.vz * mix(5, 0.55, air)) * h; D.sx += D.vx * h; D.sz += D.vz * h;
  }
  let bank = 0;
  function step(dt, S, broke) {
    const ease = (k) => (reduced ? 1 : 1 - Math.exp(-dt * k)); D.t += dt; D.fresh = false; if (broke && D.goal) fish(false);
    if (reduced) { D.p = D.goal; D.v = 0; } else { bank = Math.min(bank + dt, 0.06); while (bank >= 1 / 240) { physics(1 / 240); bank -= 1 / 240; } }
    spot.z = PIT[tall ? "tall" : "wide"].deck[1] + PIT[tall ? "tall" : "wide"].out * smooth(0.25, 1, D.p); const lvl = water.level(spot.x, spot.z), y = mix(restY, hangY, risen()), lie = 1 - smooth(0, 0.18, risen()), out = y > lvl - 0.04, shown = view.target.z < 14;
    // breaking the surface, either way
    if (out !== D.wasOut) { D.wasOut = out; if (!reduced && shown) { const w = 0.72 * K; for (const x of [-w, 0, w]) water.drop(spot.x + x, spot.z, 0.55, out ? 0.10 : -0.14); if (out) { D.vx += 0.10; D.vz += 0.16; D.drip = 1; water.splash(spot.x - w, spot.z + 0.2, -0.4, 0.3, 0.45); water.splash(spot.x + w, spot.z + 0.2, 0.4, 0.3, 0.45); } else { water.crown(spot.x - 0.3, spot.z, -0.5, 0.4, 0.9); water.crown(spot.x + 0.3, spot.z, 0.5, 0.4, 0.9); } } hear.under(!out); }
    D.drip *= Math.exp(-dt * 0.75); wet.value += ((out ? 0.42 + 0.58 * D.drip : 1) - wet.value) * ease(2);
    if (out && !reduced && shown) for (let n = dt * (2.2 + 190 * D.drip * D.drip); n > Math.random(); n--) { const s = Math.random() < 0.5, x = s ? (Math.random() * 2 - 1) : Math.random() < 0.5 ? -1 : 1, z = s ? (Math.random() < 0.3 ? -0.75 : 0.75) : Math.random() * 1.5 - 0.75; a.set(x, 0.09, z).applyMatrix4(deck.matrixWorld); water.fling(a.x, a.y, a.z, D.vz * 0.2, D.v * 0.8, 0, 0.020 + 0.022 * Math.random()); }

    // the machine itself, hanging from its ring
    e1.set(0.055 * lie, -0.16 * lie + 0.05 * Math.sin(D.t * 0.31) * (1 - lie) * +!reduced, -0.075 * lie); q1.setFromEuler(e1); e1.set(D.sx, 0, D.sz); q2.setFromEuler(e1).multiply(q1);
    apex.set(spot.x, y + HANDLE * K, spot.z); a.set(0, -HANDLE * K, 0).applyQuaternion(q2).add(apex); if (lie > 0) a.lerp(b.set(spot.x, y, spot.z), lie); deck.matrix.compose(a, q2, ps.set(K, K, K)); deck.matrixWorldNeedsUpdate = true;
    const drive = D.goal && D.want >= 0 && D.now === D.want && records[D.now].q > 0.9 && D.playing ? 1 : 0, on = D.now >= 0 ? records[D.now] : null; D.spin += (((drive || D.down ? 33.33 / 60 * 6.2832 : 0)) - D.spin) * ease(drive ? 2.6 : 1.1); D.turn = (D.turn + D.spin * dt) % 6.28319; plat.rotation.y = -D.turn;
    deck.updateMatrixWorld(true); const taut = tight(); nudge(dt); if (taut < 1) { b.set(...REST).applyMatrix4(deck.matrixWorld); b.x += D.nx; b.z += D.nz; apex.lerp(b, 1 - taut); }; thread.x = apex.x; thread.z = apex.z; hull.x = a.x; hull.y = a.y; hull.z = a.z; hull.back.copy(deck.matrixWorld).invert();
    ring.position.copy(apex); ring.scale.setScalar(K); ring.rotation.y = 0.5; const thin = 0.0125 * (small ? 1.15 : 1) * (1 - smooth(0.02, 0.22, S.tilt)); legs.forEach((m, i) => { m.visible = thin > 0.0005 && (i === 4 || taut >= 1); if (!m.visible) return; if (i === 4) between(m, b.copy(apex), c.set(apex.x, 15, apex.z), thin); else { b.set(i & 1 ? 0.93 : -0.93, TOP + 0.036, i & 2 ? 0.68 : -0.68).applyMatrix4(deck.matrixWorld); between(m, b, c.copy(apex), thin * 0.72); } }); ring.visible = thin > 0.0005; loose.visible = ring.visible && taut < 1; if (loose.visible) drape(thin * 0.72);

    // the sleeves: dealt out along the page, one behind another, and gathered in again. The chosen one is held up while its record goes or comes home
    const free = D.goal && D.p > 0.45, h = 0.5 * SLEEVE * C;
    records.forEach((r, i) => {
      const go = free && D.t - (D.freeAt ?? D.t) > i * 0.09 ? 1 : 0, held = go && (D.want === i || D.now === i) && D.now === i && r.q < 0.34 ? 1 : 0;
      r.up += (go - r.up) * ease(go ? 4.2 : 6); if (!go && r.up < 0.004) r.up = 0; r.lift += ((r.hot && go ? 1 : 0) - r.lift) * ease(9); r.show += (held - r.show) * ease(held ? 5.5 : 4);
      const k = smooth(0, 1, r.show), raise = 0.10 * r.lift * (1 - k) + 1.05 * k, tip = 0.16 * r.lift * (1 - k) + 1.18 * k; // from lying flat to facing you
      r.y = FLOOR + 0.036 * C + raise + h * Math.sin(tip) * (1 - k); r.z = r.home + (1 - r.up) * (tall ? 4.5 : 5.5) - 0.15 * k;
      e1.set(-Math.PI / 2 + tip, 0, r.yaw * (1 - k) + (1 - r.up) * (i % 2 ? 0.5 : -0.5), "YXZ"); r.sleeve.position.set(r.x, r.y, r.z); r.sleeve.quaternion.setFromEuler(e1); r.sleeve.scale.setScalar(C); r.sleeve.visible = shown && r.up > 0.002;
      const off = r.y - h * Math.sin(tip) * 0.5 - FLOOR; r.shade.visible = r.sleeve.visible; r.shade.position.set(r.x + 0.10 * off, FLOOR, r.z + 0.06 + 0.12 * off); r.shade.rotation.y = r.yaw * (1 - k); r.shade.scale.set(h * 2 * 1.5, 1, h * 2 * 1.5 * Math.max(0.25, Math.cos(tip))); r.shade.material.uniforms.uSoft.value = 0.045 + 0.30 * Math.min(1, off); r.shade.material.uniforms.uDark.value = 1 - 0.62 * Math.min(1, off);
    });
    if (free) D.freeAt ??= D.t; else D.freeAt = undefined;

    // records change places: the arm goes home first, then the old one, then the new one comes
    if (D.now !== D.want && D.want >= 0) { if (!on) D.now = D.want; else if (!D.down && D.arm < 0.02 && D.lift > 0.9) { on.q = reduced ? 0 : Math.max(0, on.q - dt / 1.9); if (on.q <= 0) { on.disc.visible = false; D.now = D.want; } } }
    else if (on && D.goal && on.q < 1 && D.p > 0.8 && (on.q > 0 || on.show > 0.93 || reduced)) on.q = reduced ? 1 : Math.min(1, on.q + dt / 2.6);
    for (const r of records) { r.disc.visible = r.i === D.now && r.q > 0 && shown; if (r.disc.visible) carry(r); }

    // the arm
    // it plays on down there, until you leave the page
    const ready = on && D.now === D.want && on.q >= 1 && D.playing && (D.goal || D.down), gone = D.down && D.from ? 1 - Math.exp(-(hear.time() - D.from) / 150) : 0, aim = ready ? mix(bed[0], bed[1], gone) : 0, off = Math.abs(aim - D.arm);
    const low_ = ready && off < 0.012 ? 0 : 1; if (D.down && low_) { D.down = false; D.from = 0; hear.needle(false); hear.stop(); }
    D.lift += clamp(-dt * 1.5, dt * 3.2, low_ - D.lift) * (reduced ? 99 : 1); D.lift = clamp(0, 1, D.lift); if (D.lift > 0.85 || !low_) D.arm = reduced ? aim : D.arm + clamp(-dt * 0.62, dt * 0.50, (aim - D.arm) * Math.min(1, dt * 5)); if (Math.abs(aim - D.arm) < 0.002) D.arm = aim;
    if (!low_ && D.lift <= 0.01 && !D.down) { D.down = true; D.from = 0; hear.needle(true); hear.under(!out); const r = on; hear.fetchSong(r).then((buf) => { if (!D.down || D.now !== r.i) return; if (!buf) { note.firstChild && (note.firstChild.textContent = "That one won't play just now"); D.playing = false; return; } D.from = hear.time(); hear.play(buf); say(); }); }
    wand.rotation.set(-0.075 * D.lift * D.lift * (3 - 2 * D.lift) + (D.down ? 0.0012 * Math.sin(D.turn) : 0), -D.arm, 0);

    D.near += ((D.goal && !broke ? 1 : 0) - D.near) * ease(D.goal ? 1.5 : 2.6);
    for (const m of [deck]) m.visible = shown;
  }
  /* ---- the parts of the page that lie over it ---- */
  function place(project, W, H) {
    const top = window.scrollY, lay = (el, p0, w, h) => { const key = `${p0[0].toFixed(0)} ${(p0[1] + top).toFixed(0)} ${w.toFixed(0)} ${h.toFixed(0)}`; if (el.key === key) return; el.key = key; el.style.transform = `translate(${(p0[0] - w / 2).toFixed(1)}px, ${(p0[1] - h / 2 + top).toFixed(1)}px)`; el.style.width = w.toFixed(1) + "px"; el.style.height = h.toFixed(1) + "px"; };
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (let i = 0; i < 8; i++) { const p = project(a.set(i & 1 ? 1 : -1, i & 2 ? 0.55 : 0, i & 4 ? 0.75 : -0.75).applyMatrix4(deck.matrixWorld)); x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
    lay(pulls[1], [(x0 + x1) / 2, (y0 + y1) / 2], x1 - x0, y1 - y0); const r = project(a.copy(apex)); lay(pulls[0], [r[0], (r[1] + (D.goal ? -20 : (y0 + y1) / 2)) / 2], 44, Math.max(20, (D.goal ? 40 : (y0 + y1) / 2) + (D.goal ? 0 : 0)));
    records.forEach((q, i) => { if (buttons[i].hidden === !!D.goal) buttons[i].hidden = !D.goal; if (!D.goal) return; let l = 1e9, t = 1e9, o = -1e9, u = -1e9; for (let n = 0; n < 4; n++) { const p = project(a.set(n & 1 ? 0.68 : -0.68, n & 2 ? 0.68 : -0.68, 0).applyMatrix4(q.sleeve.matrixWorld)); l = Math.min(l, p[0]); o = Math.max(o, p[0]); t = Math.min(t, p[1]); u = Math.max(u, p[1]); } lay(buttons[i], [(l + o) / 2, (t + u) / 2], o - l, u - t); });
  }
  const focus = () => (tall ? a.set(0, 0, 1.15) : a.set(0, 0, 1.38));
  const paper = (rgb) => pageC.value.set(...rgb.map((v) => { const l = Math.pow(v / 255, 2.2); return l > 0.72 ? 0.72 - 0.28 * Math.log(Math.max(1 - (l - 0.72) / 0.28, 0.02)) : l; })); // the colour that comes out as the page
  return { paper, rock, settle, step, nudge, place, choose, fish, D, records, focus, zoom: () => (tall ? 0.96 : 0.80), here: () => Promise.race([Promise.all(records.map((r) => r.here)), new Promise((r) => setTimeout(r, 2500))]), busy: () => D.p > 0.02 && D.p < 0.98 };
}
