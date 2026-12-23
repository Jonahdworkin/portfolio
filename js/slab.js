/* ==========================================================================
   Apple Music — the slab

   In the redesign the player takes its colour from whatever is on. So does this: a
   thick square of clear glass, about the shape of an album cover, lying on the page.
   Whatever the phone beside it is playing fills it, moving as the film moves, and
   the light that comes through lands on the page in the same colours.

   It can be picked up and thrown: it bounces off the edges of the window, and lights
   up on the side that was hit (the flying is in desk.js).
   ========================================================================== */
export const slab = {
  glsl: `
uniform sampler2D uArt, uArtB; uniform float uBlend, uFull; uniform vec3 uHit;
const float EDGE = .20, DEEP = .30, IOR = 1.5;
float sq(vec2 p, float r){ vec2 q = abs(p) - 1. + r; vec2 m = max(q, 0.); return pow(pow(m.x, 2.6) + pow(m.y, 2.6), 1./2.6) + min(max(q.x, q.y), 0.) - r; }
vec2 slope(vec2 p){ vec2 e = vec2(.004, 0.); return normalize(vec2(sq(p + e.xy, .42) - sq(p - e.xy, .42), sq(p + e.yx, .42) - sq(p - e.yx, .42)) + 1e-6); }
vec2 local(vec2 d){ float c = cos(uObj.w), s = sin(uObj.w); d /= uObj.z; return vec2(c*d.x + s*d.y, -s*d.x + c*d.y); }
vec2 world(vec2 v){ float c = cos(uObj.w), s = sin(uObj.w); return vec2(c*v.x - s*v.y, s*v.x + c*v.y); }

// the picture, so far out of focus that only its colours are left
vec3 blur(sampler2D t, vec2 u){ vec3 c = vec3(0.); for (int i = 0; i < 5; i++) { float a = float(i)*1.2566; c += linear(textureLod(t, clamp(u + vec2(cos(a), sin(a)*.55)*.13, .04, .96), 6.2).rgb); } return c/5.; }
vec3 art(vec2 p){
  p += .10*vec2(sin(p.y*2.1 + uTime*.21), cos(p.x*1.8 + uTime*.17)); vec2 u = p*vec2(.36, .30) + vec2(.5, .47); vec3 c = mix(blur(uArt, u), blur(uArtB, u), uBlend);
  float l = dot(c, vec3(.25, .62, .13)); c = max(mix(vec3(l), c, 1.75), 0.); float m = max(c.r, max(c.g, c.b)); return c*(.80/(m + .16))*smoothstep(0., .05, m + .012); }

void shade(vec2 q, inout vec3 c){
  float a = uObj.z, h = uLift/a; vec2 s = uLamp.xy/uLamp.z, p = local(q - uObj.xy + s*a*(h + DEEP*.45)), p0 = local(q - uObj.xy); float d = sq(p, .42), pen = .05 + h*.5;
  if (d > 1.6) return; float in_ = 1. - smoothstep(-pen, pen*1.4, d), near = exp(-max(sq(p0, .42), 0.)*5.);
  vec3 tint = art(clamp(p, -1., 1.)); float full = uFull;
  float ring = exp(-pow((d + .10 + h*.1)/(.055 + h*.25), 2.))*clamp(.25 - dot(slope(p), local(uLamp.xy*a)), 0., 1.); // the edge is a lens: it gathers its light into a line on the far side
  vec3 through = mix(vec3(.60), mix(vec3(.52), tint*1.05, .78), full); c *= mix(vec3(1.), through, in_*mix(.80, .5, uNight)) - near*.10*(1. - in_);
  c += (ring*mix(.30, .16, uNight)*mix(vec3(1.), tint*1.5, full*.8) + tint*full*(in_*mix(.05, .10, uNight) + exp(-max(d, 0.)*3.4)*mix(.012, .055, uNight)))*(1. - .4*h); }

vec4 look(vec2 q, vec3 under){
  float a = uObj.z; vec2 p = local(q - uObj.xy); float d = sq(p, .42), cov = clamp(.5 - d*a*uDpr, 0., 1.); if (cov <= 0.) return vec4(0.);
  vec2 out_ = slope(p); float t = clamp(-d/EDGE, 0., 1.), k = 1. - t, rise = sqrt(max(1. - k*k*k*k, 0.)), lean = min(k*k*k/max(rise, .12)*1.9, 5.5); // flat on top, rolling over at the edge
  vec3 n = normalize(vec3(world(out_)*lean - uN.xy*-.9, 1.)); vec3 V = vec3(0., 0., -1.);
  float fr = .04 + .96*pow(1. - n.z, 5.); vec3 r = refract(V, n, 1./IOR);
  // through it, onto the page. Three colours, each bent a little differently
  float far = (DEEP*(.55 + .45*rise) + uLift/a*.5)*a*1.55; vec2 bend = r.xy/max(-r.z, .2)*far, mag = (q - uObj.xy)*-.045*t;
  vec3 s = vec3(page(q + mag + bend*.95).r, page(q + mag + bend).g, page(q + mag + bend*1.06).b);
  vec2 inner = p + local(bend*1.) *.9; vec3 tint = art(inner), across = art(-out_*.85 + p*.15); float full = uFull;
  float dayl = 1. - uNight, thick = mix(1., 1.5, k*k);
  vec3 glass = s*mix(vec3(.93, .96, .955), mix(vec3(1.), tint*1.18, mix(.62, .50, uNight)), full);
  glass += tint*full*mix(.12, .34, uNight)*(1. - .25*t) + across*full*k*k*mix(.30, .42, uNight); // colour hangs in it, and runs round the edge
  glass += mix(vec3(.75, .86, .84), vec3(.10, .125, .13), uNight)*k*k*k*.32; // clear glass is a little green where you look along it
  // light caught inside the far edge
  float back_ = clamp(-dot(out_, normalize(local(uLamp.xy*a))), 0., 1.); glass += mix(vec3(1.), tint*1.6 + .15, full*.75)*pow(back_, 3.)*smoothstep(.85, .25, t)*smoothstep(.0, .16, t)*mix(.42, .55, uNight);
  glass += (tint*1.3 + .18)*uHit.z*smoothstep(-.35, 1.05, dot(world(p), uHit.xy))*(.25 + .9*k*k); // struck: the light runs in from that side
  // the window is caught by the rounded edge only: a face this flat would mirror all of it at once, and go white
  vec3 refl = min(room(reflect(V, n)), vec3(mix(1.1, 16., smoothstep(.22, .62, k)))); float line = smoothstep(2.4, .4, abs(d*a*uDpr + 1.6))*(.35 + .65*max(dot(out_, normalize(local(uLamp.xy*a))), 0.));
  return vec4(mix(glass, refl, fr) + line*mix(.30, .34, uNight)*mix(vec3(1.), tint + .4, .4), cov); }
`,
  start({ gl, obj, items, reduced }) {
    let time = 0, a = 0, b = 0, blend = 1, full = 0, want = 0, to = 0;
    const pic = (i) => { const p = items[i]; return p.film && p.on > 0.5 ? p.film : p.tex; };
    return {
      lean: 0.35, toss: true,
      over: (x, y, o) => { const c = Math.cos(o.r), s = Math.sin(o.r); return Math.max(Math.abs(c * x + s * y), Math.abs(-s * x + c * y)) < o.a; },
      play: (i, amount = 1) => { to = amount; if (i === want) return; want = i; }, // what is on
      step(dt, { lamp }) {
        const was = [blend, full]; if (want !== b && blend >= 1) { a = b; b = want; blend = 0; }
        blend = reduced ? 1 : Math.min(1, blend + dt * 1.5); full = reduced ? to : full + (to - full) * (1 - Math.exp(-dt * 3)); if (Math.abs(to - full) < 0.003) full = to;
        obj.lx = reduced ? 0 : lamp.x * 0.10; obj.ly = reduced ? 0 : -lamp.y * 0.10; const on = items.some((p) => p.video && !p.video.paused); if (on) time += dt; return on || blend !== was[0] || full !== was[1];
      },
      bind(U) { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, pic(a)); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, pic(b)); gl.uniform1i(U.uArt, 1); gl.uniform1i(U.uArtB, 2); const k = blend * blend * (3 - 2 * blend); gl.uniform1f(U.uBlend, k); gl.uniform1f(U.uFull, full); gl.uniform1f(U.uTime, time); gl.uniform3f(U.uHit, obj.hx, obj.hy, obj.hit); gl.activeTexture(gl.TEXTURE0); },
    };
  },
};
