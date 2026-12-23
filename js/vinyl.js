/* ==========================================================================
   Cue — the record

   In the app it is the button: black, with a purple label, and you press it to
   choose the day's song. Here it is a real one. It turns by itself, turns with
   the page, and you can put a finger on it and scratch. The label carries today's
   date, since there is one song for each.
   ========================================================================== */
const TAU = 6.28319;

export const vinyl = {
  glsl: `
uniform sampler2D uLabel; uniform float uSpin;
vec2 onto(vec2 d, vec2 x, vec2 y){ float k = x.x*y.y - x.y*y.x; return vec2(d.x*y.y - d.y*y.x, x.x*d.y - x.y*d.x)/(abs(k) < .02 ? .02 : k); }
void shade(vec2 q, inout vec3 c){ // its shadow: the disc, slid along the light onto the page. The further it is from the page the softer
  vec2 s = uLamp.xy/uLamp.z; float a = uObj.z, h = uLift + a*.02, up = h/a; vec2 x = uX.xy - s*uX.z, y = uY.xy - s*uY.z;
  float r = length(onto(q - (uObj.xy - s*h), x, y))/a, pen = .035 + up*.42, sh = 1. - smoothstep(1. - pen, 1. + pen*1.3, r);
  float near = 1. - smoothstep(.9, 1.22 + up, length(q - uObj.xy)/a); // and the room it shuts out just by being there
  c *= 1. - sh*mix(.62, .80, uNight)*(1. - .35*smoothstep(0., .8, up)) - near*.12*(1. - sh); }

float smear(vec3 l, vec3 t, float p){ vec3 h = normalize(l + vec3(0., 0., 1.)); float k = dot(t, h); return pow(max(1. - k*k, 0.), p); } // a groove is a mirror bent across its width, so light smears along the radius
vec4 look(vec2 q, vec3 under){
  float a = uObj.z; vec2 d = q - uObj.xy, p = onto(d, uX.xy, uY.xy)/a; float r = length(p), px = max(fwidth(r), 1e-4);
  float rim = length(onto(d + uN.xy*a*.016, uX.xy, uY.xy))/a; // the thickness of it, seen past the edge when it leans
  float cov = clamp(.5 + (1. - min(r, rim))/px, 0., 1.); if (cov <= 0.) return vec4(0.);
  float hole = clamp(.5 + (r - .0205)/px, 0., 1.); vec2 e = r > 1e-4 ? p/r : vec2(1., 0.);
  vec3 R = uX*e.x + uY*e.y, T = -uX*e.y + uY*e.x, N = uN, V = vec3(0., 0., 1.); if (N.z < 0.) N = -N;
  vec3 key = mix(vec3(1.0, .98, .95), vec3(.92, .95, 1.), uNight), low = normalize(vec3(.72, .60, .34)); float side = .72 + .28*dot(R.xy, normalize(uLamp.xy));
  // the wax: how loud the music is, where one song stops, the smooth run in and run out
  float loud = wander(r*46. + 3.)*.6 + wander(r*150.)*.4, fine = wander(r*620.), see = clamp(.0032/px, 0., 1.), song = 0.;
  for (int i = 0; i < 5; i++) { float at_ = .452 + float(i)*.098 + .021*hash(float(i) + 2.); song = max(song, smoothstep(.0045 + px, .0012, abs(r - at_))); }
  float smooth_ = max(song, max(smoothstep(.962, .968, r), smoothstep(.402, .396, r)));
  float gleam = mix(.55 + .75*loud + (fine - .5)*.5*see, .16, smooth_);
  vec3 wax = vec3(.0065, .0064, .0068) + key*(smear(uLamp, T, 170.)*mix(.36, .30, uNight) + smear(uLamp, T, 20.)*.060)*gleam*side + key*smear(low, T, 60.)*.055*gleam;
  float hue = dot(T, normalize(uLamp + V)); wax += (vec3(.9, .25, .5)*smoothstep(.0, .10, hue - .06)*smoothstep(.24, .10, hue) + vec3(.2, .5, 1.)*smoothstep(.0, .10, -hue - .06)*smoothstep(.24, .10, -hue))*.022*gleam*see; // so fine it splits the light a little
  vec3 mirror = room(reflect(-V, normalize(N + R*(fine - .5)*.02))); wax += mirror*mix(.012, .034, smooth_);
  // the bead round the outside, and the edge
  float bead = smoothstep(.978, .990, r)*smoothstep(1.004, .994, r); vec3 Nb = normalize(N + R*(r - .989)*62.); wax = mix(wax, vec3(.008) + room(reflect(-V, Nb))*.050 + key*pow(max(dot(Nb, normalize(uLamp + V)), 0.), 50.)*.5, bead);
  if (r > 1.) wax = vec3(.010) + key*max(dot(R, uLamp), 0.)*.10;
  // the label: paper, pressed into the wax while it was hot
  float lab = clamp(.5 + (.345 - r)/px, 0., 1.);
  if (lab > 0.) {
    float s = sin(uSpin), k = cos(uSpin); vec2 u = vec2(k*p.x + s*p.y, -s*p.x + k*p.y)/.345*.5 + .5; vec3 ink = linear(texture(uLabel, u).rgb);
    float press = smoothstep(.006, .0, abs(r - .285)) - smoothstep(.006, .0, abs(r - .292)); vec3 n = normalize(N + R*press*.35);
    float dif = max(dot(n, uLamp), 0.); vec3 h = normalize(uLamp + V); vec3 paper = ink*(mix(.52, .22, uNight) + mix(.62, .78, uNight)*dif) + key*pow(max(dot(n, h), 0.), 24.)*.05;
    wax = mix(wax, paper*(1. - .5*smoothstep(.335, .345, r)), lab); }
  return vec4(wax, cov*hole); }
`,
  start({ gl, texture, upload, obj, reduced }) {
    const tex = texture(true), ani = gl.getExtension("EXT_texture_filter_anisotropic"); let spin = -1.1, speed = 0, hand = null, seen = null;
    const print = () => { // today's date, in the app's own serif; the rest runs round the edge
      const n = 768, c = document.createElement("canvas"), g = c.getContext("2d"); c.width = c.height = n; const day = new Date();
      const p = g.createRadialGradient(n * 0.42, n * 0.36, 0, n / 2, n / 2, n * 0.56); p.addColorStop(0, "#8a68c4"); p.addColorStop(1, "#5f4596"); g.fillStyle = p; g.fillRect(0, 0, n, n);
      g.fillStyle = "#f3ecff"; g.textAlign = "center"; g.textBaseline = "alphabetic";
      const serif = '"Source Serif 4", "New York", Georgia, serif', say = (s, y, size, w = 500, f = serif) => { g.font = `${w} ${size}px ${f}`; g.fillText(s, n / 2, y); };
      say("Cue", n * 0.335, n * 0.135, 600); say(day.toLocaleDateString("en-US", { month: "long", day: "numeric" }), n * 0.725, n * 0.068);
      g.globalAlpha = 0.75; g.font = `400 ${n * 0.030}px "IBM Plex Mono", monospace`; const ring = "ONE SONG, ONCE A DAY  ·  33⅓ RPM  ·  SIDE A  ·  ", all = ring.repeat(2).trimEnd() + "  ";
      [...all].forEach((ch, i) => { g.save(); g.translate(n / 2, n / 2); g.rotate((i / all.length) * TAU); g.fillText(ch, 0, -n * 0.440); g.restore(); });
      upload(tex, c); if (ani) gl.texParameterf(gl.TEXTURE_2D, ani.TEXTURE_MAX_ANISOTROPY_EXT, 8); };
    print();
    const ang = (x, y) => Math.atan2(y, x), turn = (d) => Math.atan2(Math.sin(d), Math.cos(d));
    return {
      drag: "spin", lean: 1.0, print,
      over: (x, y, o) => Math.hypot(x, y) < o.a,
      grab: (x, y) => { hand = { a: ang(x, y), to: 0 }; }, move: (x, y) => { const a = ang(x, y); if (hand) { hand.to += turn(a - hand.a); hand.a = a; } }, drop: () => { hand = null; },
      step(dt, { lamp, scroll }) {
        if (reduced) return false; const by = seen === null ? 0 : scroll - seen; seen = scroll;
        if (hand) { const d = hand.to * Math.min(1, dt * 30); hand.to -= d; speed = speed * 0.7 + (d / dt) * 0.3; spin += d; }
        else { speed += (0.7 - speed) * (1 - Math.exp(-dt * 0.9)); spin += speed * dt + by * 0.0022; }
        spin %= TAU; obj.lx = lamp.x * 0.05; obj.ly = -lamp.y * 0.05; const y = obj.y - scroll; return y > -obj.a * 1.6 && y < window.innerHeight + obj.a * 1.6; // it only needs drawing while it can be seen
      },
      bind(U) { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(U.uLabel, 1); gl.uniform1f(U.uSpin, spin); gl.activeTexture(gl.TEXTURE0); },
      get spin() { return spin; },
    };
  },
};
