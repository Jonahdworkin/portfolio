/* ==========================================================================
   The glass — 硝子

   The tank is one piece of clear glass bent round four corners, PANE thick,
   polished along its top edge. Nothing about it is painted on: every line of
   sight is followed through it. It bends going into the pane and again going
   into the water, so the corners are lenses. Past a certain angle water will
   not let light out through a wall, so from inside the walls are mirrors. And
   what enters the polished edge is trapped between the two faces and comes out
   green at the bottom, which is why the edge of a pane is darker than its face.

   TANK is the part of the water's shader that does this (see water.js). The
   pieces it breaks into are cut here too: the whole pane is drawn with its
   cracks in it, and once a piece is loose it is a thing of its own.
   ========================================================================== */
export const PANE = 0.085;           // how thick the glass is, in metres of water. It only ever grows outwards
const SEEDS = 64;

export const TANK = (FLOOR, RIM) => /* glsl */ `
  uniform sampler2D uPanes, uWell, uWellDeep; uniform mat4 uWellVP; uniform float uWellOn; uniform vec4 uBox; uniform vec4 uFront4; uniform float uCrack, uBurst, uTilt; uniform vec3 uHit;
  const float PN = ${PANE.toFixed(3)}, RR = .5, RIM = ${RIM.toFixed(3)}, FL = ${FLOOR.toFixed(3)}, NG = 1.52, NW = 1.333;
  const vec3 GREEN = vec3(.40, .070, .135); // what a metre of glass takes out of the light

  float slab0(vec2 e, vec2 b, float r){ vec2 q = abs(e) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
  vec2 across(vec2 e, vec2 b, float r){ vec2 q = abs(e) - b + r, s = vec2(e.x < 0. ? -1. : 1., e.y < 0. ? -1. : 1.); return s*(q.x > 0. && q.y > 0. ? normalize(q) : q.x > q.y ? vec2(1.,0.) : vec2(0.,1.)); }
  float fresnel(float ci, float eta){ float s2 = eta*eta*(1. - ci*ci); if (s2 >= 1.) return 1.; float ct = sqrt(1. - s2), a = (eta*ci - ct)/(eta*ci + ct), b = (ci - eta*ct)/(ci + eta*ct); return .5*(a*a + b*b); }
  vec2 whole(vec2 d){ return vec2(abs(d.x) < 1e-5 ? 1e-5 : d.x, abs(d.y) < 1e-5 ? 1e-5 : d.y); }
  // out through the wall of a rounded box, from inside it
  float leave(vec2 o, vec2 d, vec2 b, float r, out vec2 n){ d = whole(d); vec2 s = sign(d), t2 = (s*b - o)/d; float t = min(t2.x, t2.y); n = t2.x < t2.y ? vec2(s.x, 0.) : vec2(0., s.y);
    vec2 q = o + d*t, k = sign(q)*(b - r); if (abs(q.x) > b.x - r && abs(q.y) > b.y - r) { vec2 m = o - k; float A = dot(d,d), B = dot(m,d), h = B*B - A*(dot(m,m) - r*r); t = (-B + sqrt(max(h, 0.)))/A; n = normalize(o + d*t - k); }
    return max(t, 0.); }
  // and in, from outside. Less than nothing: it misses
  float enter(vec2 o, vec2 d, vec2 b, float r, out vec2 n){ d = whole(d); vec2 s = sign(d), t1 = (-s*b - o)/d, t2 = (s*b - o)/d; float t = max(t1.x, t1.y); n = t1.x > t1.y ? vec2(-s.x, 0.) : vec2(0., -s.y); if (t > min(t2.x, t2.y)) return -1.;
    vec2 q = o + d*t, k = sign(q)*(b - r); if (abs(q.x) > b.x - r && abs(q.y) > b.y - r) { vec2 m = o - k; float A = dot(d,d), B = dot(m,d), h = B*B - A*(dot(m,m) - r*r); if (h < 0.) return -1.; t = (-B - sqrt(h))/A; n = normalize(o + d*t - k); }
    return t; }

  // the page and the room, as seen past the glass (undoing the film, so that bare page is still exactly the page)
  vec3 unfilm(vec3 c){ return mix(c, .72 - .28*log(max(1. - (c - .72)/.28, .02)), step(.72, c)); }
  vec3 outside(vec3 a, vec3 d){ vec3 far = unfilm(pow(uBg, vec3(2.2))); if (d.y > -.02) return mix(far, sky(normalize(vec3(d.x, abs(d.y), d.z))), smoothstep(-.02, .3, d.y)); vec2 f = a.xz + d.xz*((FL - a.y)/d.y); return unfilm(page(f)); }

  // what a line of sight meets first: 0 none of it, 1 its side, 2 the polished edge, 3 the open top
  int meet(vec3 o, vec3 d, out float t, out vec3 n){ vec2 e = o.xz - uPool[0].xy, b = uPool[0].zw, m; t = 1e6; n = vec3(0.,1.,0.); if (d.y > -1e-3 || uPool[0].z < 0.) return 0;
    float up = (RIM - o.y)/d.y; vec2 a = e + d.xz*up;
    if (slab0(a, b + PN, RR + PN) < 0.) { t = up; return slab0(a, b, RR) > 0. ? 2 : 3; }
    float q = enter(e, d.xz, b + PN, RR + PN, m); if (q < 0.) return 0;
    float y = o.y + d.y*q; if (y > RIM || y < FL) return 0; t = q; n = vec3(m.x, 0., m.y); return 1; }
  // the front pane, divided the way it breaks. r: how near a crack, g: which piece, b: which way that crack faces, a: whether this one does
  vec4 piece(vec3 a, out vec4 id){ vec2 u = (a.xy - uFront4.xy)/uFront4.zw; id = vec4(0.); if (any(lessThan(u, vec2(0.))) || any(greaterThan(u, vec2(1.)))) return vec4(1., 0., 1., 0.); id = texelFetch(uPanes, ivec2(u*vec2(textureSize(uPanes, 0))), 0); return texture2D(uPanes, u); }

  // Two pictures of the tank are kept: one from where you are, and one from where you would have to be, without the
  // water, to see down into it at the angle the water bends you to (uWell). Follow a line until it touches something in one
  float lin(float z){ return 90./(90. - z*89.); }
  bool seek(sampler2D pic, sampler2D deep, mat4 vp, vec3 a, vec3 d, float far, out vec3 col, out float len){
    vec4 A = vp*vec4(a, 1.), D = vp*vec4(d, 0.); float was = 0., t = 0., last = far/18.; bool behind = false; len = far; col = vec3(0.);
    for (int i = 1; i <= 18; i++) { t = far*pow(float(i)/18., 1.2); vec4 q = A + D*t; vec3 s = q.xyz/q.w*.5 + .5;
      if (any(lessThan(s.xy, vec2(.001))) || any(greaterThan(s.xy, vec2(.999)))) return false;
      float over = lin(s.z) - lin(textureLod(deep, s.xy, 0.).r);
      if (over > .003) { float lo = was, hi = t;
        if (!behind) for (int k = 0; k < 6; k++) { float m = (lo + hi)*.5; q = A + D*m; s = q.xyz/q.w*.5 + .5; if (lin(s.z) > lin(textureLod(deep, s.xy, 0.).r) + .003) hi = m; else lo = m; }
        q = A + D*hi; s = q.xyz/q.w*.5 + .5; float gap = lin(s.z) - lin(textureLod(deep, s.xy, 0.).r);
        if (gap < .035 + (hi - lo)*1.1) { col = textureLod(pic, s.xy, 0.).rgb; len = hi; return true; }
        behind = true; } // it has gone behind something, and may come out again
      else behind = false;
      was = t; }
    return false; }
  bool find(bool well, vec3 a, vec3 d, float far, out vec3 col, out float len){
    if (well) return seek(uWell, uWellDeep, uWellVP, a, d, far, col, len) || seek(uScene, uDepth, uVP, a, d, far, col, len);
    return seek(uScene, uDepth, uVP, a, d, far, col, len) || seek(uWell, uWellDeep, uWellVP, a, d, far, col, len); }
  vec3 murk(vec3 c, float L){ vec3 body = mix(vec3(.125,.165,.160), vec3(.012,.019,.024), uNight), k = exp(-L*mix(vec3(.21,.105,.12), vec3(.36,.20,.17), uNight)); return c*k + body*(1. - k.g); }
  vec3 ground(vec3 a){ vec4 q = uWellVP*vec4(uPool[0].xy.x + clamp(a.x - uPool[0].x, -uPool[0].z + .07, uPool[0].z - .07), -.95, uPool[0].y + clamp(a.z - uPool[0].y, -uPool[0].w + .07, uPool[0].w - .07), 1.); return textureLod(uWell, q.xy/q.w*.5 + .5, 0.)  .rgb*.95; } // what must be there, when neither picture can say
  // everything seen along a line that has just gone into the water
  vec3 wet(bool well, vec3 a, vec3 d){ vec3 sum = vec3(0.), keep = vec3(1.), col; vec2 c0 = uPool[0].xy, b = uPool[0].zw, m; float L = max(-a.y, 0.)*.4, len; a.xz = c0 + clamp(a.xz - c0, -b + .002, b - .002);
    for (int i = 0; i < 3; i++) { float wall = leave(a.xz - c0, d.xz, b - .05, RR - .05, m), end = d.y < 0. ? (FL - a.y)/d.y : max(-a.y, 0.)/max(d.y, 1e-4), far = min(wall, end);
      if (find(well || i > 0, a, d, far, col, len)) return sum + keep*murk(col, L + len + max(-(a.y + d.y*len), 0.));
      a += d*far; L += far;
      if (end <= wall) { if (d.y < 0.) return sum + keep*murk(ground(a - d*.22 + vec3(d.x, 0., d.z)*(i == 0 ? far*5. : 0.))*(i == 0 ? .62 : 1.), L + .3); d.y = -d.y; continue; } // the bottom; or the surface from below, which is a mirror
      vec3 n = vec3(m.x, 0., m.y); float F = fresnel(max(dot(d, n), 0.), NW + .10); if (well) F = max(F, .9); // a ripple would flash the page through it
      if (F < .999) { vec3 o = refract(d, -n, NW); if (F < .5) return sum + keep*murk(outside(a, o)*(1. - F)*exp(-GREEN*PN*1.4), L); sum += keep*murk(outside(a, o)*(1. - F), L)*.98; }
      float dn = dot(d, n), st = sqrt(max(0., 1. - dn*dn)), sg = st*NW/NG, in_ = PN*2./sqrt(1. - sg*sg); // silvered by nothing but the angle: in through the pane, back off its far face
      keep *= F*exp(-GREEN*in_)*.97; a += vec3(d.x - n.x*dn, 0., d.z - n.z*dn)/max(st, 1e-3)*in_*sg; /* along, but not down: it would come back under the gravel */ d = reflect(d, n); a.xz = c0 + clamp(a.xz - c0, -b + .052, b - .052); }
    return sum + keep*murk(ground(a), L); }

  // light caught between the two faces. 1: it gets out into the water, going the way d says
  int duct(inout vec3 a, inout vec3 d, inout vec3 add, inout vec3 thru){ vec2 e = a.xz - uPool[0].xy, N2 = across(e, uPool[0].zw, RR); vec3 N = vec3(N2.x, 0., N2.y);
    float x = clamp(slab0(e, uPool[0].zw, RR), .001, PN - .001), dn = dot(d, N), L = 0.; if (abs(dn) < .02) { d = normalize(d + N*(.02 - dn)); dn = dot(d, N); }
    for (int i = 0; i < 12; i++) { float to = dn > 0. ? (PN - x)/dn : -x/dn, fl = (FL - a.y)/min(d.y, -1e-3), t = min(to, fl); a += d*t; L += t;
      if (fl <= to) { add += thru*exp(-GREEN*L)*outside(a + N*(.02 + .25*(PN - x)), vec3(0.,-1.,0.))*mix(.52, .60, uNight)*(.80 + .40*texture2D(uGrain, a.xz*.7).g + .25*(texture2D(uGrain, a.xz*.09).r - .5)); return 0; }
      bool in_ = dn < 0.; float nn = in_ && a.y < 0. ? NW : 1., F = fresnel(abs(dn), NG/nn);
      if (F < .55) { vec3 o = refract(d, in_ ? N : -N, NG/nn); thru *= (1. - F)*exp(-GREEN*L); if (in_ && a.y < 0.) { d = o; return 1; } add += thru*outside(a, o); return 0; }
      d -= 2.*dn*N; dn = -dn; x = in_ ? 0. : PN; }
    add += thru*exp(-GREEN*L)*outside(a, vec3(N.x*.6, -.8, N.z*.6))*.5; return 0; }

  // a pixel that falls across an edge of the glass is looked at four times. Which part of it is this?
  float part(vec3 d){ float t; vec3 n; int k = meet(uEye, d, t, n); if (k == 3) { vec2 s = (uEye + d*(-uEye.y/d.y)).xz - uPool[0].xy; return slab0(s, uPool[0].zw, RR) < 0. ? 3. : 4.; } if (k == 1) { float y = uEye.y + d.y*t; return y - PN*.45 > .03 ? 5. : 6. + floor(max(0., n.x)*8. + max(0., -n.x)*8.)*.0; } return float(k); }
`;

/* What stands between you and the inside. Leaves: what the glass adds (add), what it lets through (thru),
   and, where the line goes on into water, from where and which way (a, d). 0 clear air beyond, 1 water beyond, 2 nothing: that was all */
export const THROUGH = /* glsl */ `
  int through(vec3 rd, int k, float t, vec3 n, float px, inout vec3 add, inout vec3 thru, out vec3 a, out vec3 d){
    a = uEye + rd*t; d = rd;
    if (k == 2) { // the polished edge, with its corners just taken off
      vec2 e = a.xz - uPool[0].xy, N = across(e, uPool[0].zw, RR); float w = slab0(e, uPool[0].zw, RR)/PN, soft = smoothstep(.76, 1., w) - smoothstep(.24, 0., w);
      n = normalize(vec3(N.x*soft, 1., N.y*soft)); float ci = max(dot(n, -rd), .05), F = fresnel(ci, 1./NG); vec3 r = reflect(rd, n);
      add += thru*F*outside(a, r); thru *= 1. - F; d = refract(rd, n, 1./NG);
      add += thru*mix(vec3(.050,.078,.070), vec3(.022,.031,.036), uNight) + thru*abs(soft)*mix(vec3(.05,.06,.055), vec3(.115,.140,.160), uNight); thru *= .94; // a polish is never perfect
      return duct(a, d, add, thru) == 1 ? 1 : 2; }
    float bev = smoothstep(RIM - .020, RIM, a.y); n = normalize(n + vec3(0., bev*1.1, 0.));
    vec3 torn = vec3(0.);
    if (n.z > .99 && uCrack > 0.) { // a crack is a face that goes right through the pane, and from inside the glass it is a mirror: what enters one piece and would leave by the next has met it
      vec3 wob = vec3(textureLod(uGrain, a.xy*.42, 2.).r - .5, textureLod(uGrain, a.xy*.55 + .3, 2.).r - .5, 0.)*.050, g0 = refract(rd, n, 1./NG); // none runs quite straight
      vec3 far_ = a + g0*(PN/max(-g0.z, .2)); vec4 id, id2, q = piece(a + wob, id), q2 = piece(far_ + wob, id2);
      float reach = length((a.xy - uHit.xy)*vec2(.8, 1.))/uHit.z, seen = smoothstep(0., .10, uCrack*1.12 - reach), h1 = fract(id.b*37.7), rough = textureLod(uGrain, a.xy*vec2(1.7, 2.3), 0.).g;
      n = normalize(n + vec3(fract(id.g*7.13) - .5, fract(id.g*3.71) - .5, 0.)*.05*seen); // each piece has shifted a hair
      float lip = (1. - smoothstep(px*.2, px*.9 + .0006, q.r))*seen, lip2 = (1. - smoothstep(px*.2, px*.9 + .0006, q2.r))*seen, flash = smoothstep(.45, .95, h1)*(.45 + .9*rough); // which way it faces decides whether it catches the light
      vec3 white = mix(vec3(.93,.98,.96), vec3(.46,.55,.62), uNight);
      if (abs(id.g - id2.g) > .001 && seen > .5 && far_.y + wob.y > FL + .004) { torn = vec3(cos(id.b*3.14159), sin(id.b*3.14159), 0.); add += thru*white*(.05 + .50*flash); thru *= vec3(.80,.88,.85)*(1. - .5*flash); }
      add += thru*white*(lip*mix(.16, .85, flash) + lip2*mix(.05, .35, flash)); thru *= 1. - max(lip*mix(.30, .8, flash), lip2*.25);
      float hit_ = length(a.xy - uHit.xy); add += thru*white*seen*smoothstep(.055, .0, hit_ + (rough - .5)*.05)*.6; } // crushed white where it was struck
    float ci = max(dot(n, -rd), .02), F = fresnel(ci, 1./NG); add += thru*F*outside(a, reflect(rd, n)); thru *= 1. - F;
    vec3 g = refract(rd, n, 1./NG); vec2 m; float in_, fl; if (dot(torn, torn) > 0.) g = reflect(g, torn); in_ = enter(a.xz - uPool[0].xy, g.xz, uPool[0].zw, RR, m); fl = g.y < 0. ? (FL - a.y)/g.y : 1e6;
    if (dot(torn, torn) > 0. && (in_ < 0. || in_ > fl)) { add += thru*mix(vec3(.15,.185,.175), vec3(.030,.042,.047), uNight); return 2; } // sent along inside the pane, and lost
    if (in_ < 0. || in_ > fl) { d = g; return duct(a, d, add, thru) == 1 ? 1 : 2; } // it never reaches the inside: the glass alone, end on
    a += g*in_; thru *= exp(-GREEN*in_*1.6); vec3 N = vec3(m.x, 0., m.y); float lvl = topAt(a.xz - N.xz*.02);
    if (a.y > lvl + .042) { thru *= 1. - F; return 0; }
    float climb = smoothstep(-.012, .042, a.y - lvl); // the water's own skin climbs the glass, and bends what is behind it
    d = refract(g, normalize(N + vec3(0., climb*.95, 0.)), NG/NW); if (dot(d, d) < .5) d = reflect(g, vec3(0.,1.,0.)); if (dot(torn, torn) > 0.) d = normalize(vec3(d.x, min(d.y, -.35), d.z)); /* a crack shows you the gravel, not a far window */
    add += thru*smoothstep(.70, 1., climb)*mix(vec3(.55,.57,.55), vec3(.075,.092,.108), uNight); thru *= 1. - .55*climb*(1. - smoothstep(.7, 1., climb)*.4); a.y = min(a.y, lvl - .004); return 1; }`;

/* ---- the pieces ---- */
export function glazier({ THREE, SKY, FLOOR, RIM, renderer, pass, shader, uniforms, seeded, small }) {
  const mix = (a, b, t) => a + (b - a) * t;
  const own = { uPanes: { value: null }, uFront4: { value: new THREE.Vector4(0, 0, 1, 1) } };
  const cuts = new THREE.WebGLRenderTarget(small ? 1024 : 2048, small ? 224 : 384, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
  own.uPanes.value = cuts.texture;
  const cutM = shader(/* glsl */ `varying vec2 vU; uniform vec4 uSeed[${SEEDS}], uFront4; uniform int uMany;
    void main(){ vec2 p = uFront4.xy + vU*uFront4.zw; float a = 1e9; int me = 0; for (int i = 0; i < ${SEEDS}; i++) { if (i >= uMany) break; vec2 q = p - uSeed[i].xy; float d = dot(q, q); if (d < a) { a = d; me = i; } }
      vec4 s = uSeed[me]; float near = 9., way = 0.; for (int i = 0; i < ${SEEDS}; i++) { if (i >= uMany) break; if (i == me) continue; vec2 o = uSeed[i].xy; float d = dot((o + s.xy)*.5 - p, normalize(o - s.xy)); if (d < near) { near = d; way = atan(o.y - s.y, o.x - s.x)/3.14159265; } }
      gl_FragColor = vec4(near, s.w, fract(way + 1.), s.z); }`, { uSeed: { value: Array.from({ length: SEEDS }, () => new THREE.Vector4()) }, uFront4: own.uFront4, uMany: { value: 0 } });

  const material = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: /* glsl */ `attribute vec3 aCen, aVel; attribute vec4 aWay; attribute float aE; uniform float uBurst; varying vec3 vP, vN; varying float vE;
      mat3 rx(float a){ float s = sin(a), c = cos(a); return mat3(1.,0.,0., 0.,c,s, 0.,-s,c); } mat3 ry(float a){ float s = sin(a), c = cos(a); return mat3(c,0.,-s, 0.,1.,0., s,0.,c); }
      void main(){ vE = aE; vec3 q = position, n = normal; float t = max(0., uBurst - aWay.x);
        if (t > 0.) { // it falls, tumbling, and comes to rest flat on the page
          float g = 7.5, land = (aVel.y + sqrt(aVel.y*aVel.y + 2.*g*max(.02, aCen.y - ${(FLOOR + 0.045).toFixed(3)})))/g, f = min(t, land), slide = (1. - exp(-max(0., t - land)*3.5))*.22;
          mat3 m = ry(aWay.z*(f/land)*(1. + slide))*rx(aWay.y*f/land); n = m*n; q = m*(position - aCen) + aCen + vec3(aVel.x*(f + slide), aVel.y*f - .5*g*f*f, aVel.z*(f + slide)); }
        vP = q; vN = n; gl_Position = projectionMatrix*viewMatrix*vec4(q, 1.); if (uBurst <= 0.) gl_Position = vec4(9., 9., 9., 1.); }`,
    fragmentShader: SKY + /* glsl */ `uniform sampler2D uDepth; uniform vec2 uRes; uniform vec3 uEye; uniform float uVeil; varying vec3 vP, vN; varying float vE;
      void main(){ if (texture2D(uDepth, gl_FragCoord.xy/uRes).r < gl_FragCoord.z - 1e-6) discard;
        vec3 v = normalize(uEye - vP), n = normalize(vN); if (dot(n, v) < 0.) n = -n;
        float nv = dot(n, v), F = .043 + .957*pow(1. - nv, 5.), glint = pow(max(dot(n, normalize(uSun + v)), 0.), 260.); vec3 up = pow(max(sky(reflect(-v, n)), 0.), vec3(1./2.2));
        vec3 c; float a;
        if (vE < 0.) { float g = texture2D(uGrain, vP.xy*.9 + vP.z*.4).g; c = mix(mix(vec3(.44,.60,.56), vec3(.15,.23,.26), uNight), up, clamp(F*1.6 + .30*g, 0., 1.)); c = mix(c, mix(vec3(.97,1.,.99), vec3(.62,.72,.79), uNight), smoothstep(.50, .66, g)*.55 + pow(abs(n.y), 3.)*.25); a = mix(.34, .62, clamp(g*1.2 - .1, 0., 1.)) + F*.4; } // broken edges: green, and bright where they face up
        else { a = clamp(F*1.3, 0., .9); float body = mix(.10, .08, uNight); c = mix(mix(vec3(.45,.60,.56), vec3(.30,.40,.46), uNight), up, a/(a + body)); a += body*(1. - a);
          float fw = fwidth(vE), line = 1. - smoothstep(fw*.4, fw*1.5 + .002, vE); c = mix(c, mix(vec3(.96,1.,.98), vec3(.62,.72,.80), uNight), line); a = max(a, line*.8); }
        c += glint*mix(1., .7, uNight); a = clamp(a + glint, 0., 1.);
        gl_FragColor = vec4(c, a*(1. - uVeil)); }`,
  });
  const clip = (poly, nx, ny, d) => { // keep the part of a polygon where p·n < d
    const out = [];
    poly.forEach((a, i) => { const b = poly[(i + 1) % poly.length], da = a[0] * nx + a[1] * ny - d, db = b[0] * nx + b[1] * ny - d; if (da <= 0) out.push(a); if (da * db < 0) { const t = da / (da - db); out.push([mix(a[0], b[0], t), mix(a[1], b[1], t)]); } });
    return out;
  };
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), material); mesh.frustumCulled = false; mesh.renderOrder = 0;

  // the front is one pane, already divided the way it will break. Pieces are small where it is struck and grow away from it
  function glaze([cx, cz, hw, hh], GAP) {
    const R = 0.5, z = cz + hh, a = { position: [], normal: [], aCen: [], aVel: [], aWay: [], aE: [] };
    const put = (p, n, e, c, v, w) => { a.position.push(...p); a.normal.push(...n); a.aE.push(e); a.aCen.push(...c); a.aVel.push(...v); a.aWay.push(...w); };
    const quad = (p, n, e, ...more) => [0, 1, 2, 0, 2, 3].forEach((i) => put(p[i], n, e, ...more));
    const x0 = cx - hw + R, x1 = cx + hw - R, rnd = seeded(41), seeds = [], hx = GAP.x, hy = -0.42;
    const spokes = Array.from({ length: 13 }, (_, i) => ((i + 0.15 + rnd() * 0.7) / 13) * Math.PI * 2);
    [0.11, 0.30, 0.62, 1.04, 1.5, 2.05, 2.7, 3.5, 4.4].forEach((d, k) => spokes.forEach((t, i) => { if (k && rnd() < 0.24) return; const u = t + (rnd() - 0.5) * 0.10, e = d * (0.84 + rnd() * 0.32); seeds.push([hx + Math.cos(u) * e, hy + Math.sin(u) * e]); }));
    const live = seeds.filter((q) => q[0] > x0 - 0.4 && q[0] < x1 + 0.4 && q[1] > FLOOR - 0.1 && q[1] < RIM + 0.1).slice(0, SEEDS);
    live.forEach((q, j) => {
      q[2] = 0; q[3] = (j * 0.61803) % 1;
      let poly = [[x0, FLOOR], [x1, FLOOR], [x1, RIM], [x0, RIM]];
      for (const o of live) if (o !== q) { const nx = o[0] - q[0], ny = o[1] - q[1]; poly = clip(poly, nx, ny, (o[0] * o[0] + o[1] * o[1] - q[0] * q[0] - q[1] * q[1]) / 2); if (poly.length < 3) break; }
      if (poly.length < 3) return;
      const m = poly.reduce((s, v) => [s[0] + v[0] / poly.length, s[1] + v[1] / poly.length], [0, 0]), away = m[0] - hx, near = Math.max(0, 1 - Math.abs(away) / GAP.half);
      if (Math.abs(away) >= GAP.half - 0.25 + rnd() * 0.5) return; // this one holds
      q[2] = 1;
      const c = [m[0], m[1], z + PANE / 2], v = [away * (0.35 + rnd() * 0.5) + (rnd() - 0.5) * 0.8, 0.5 + rnd() * 1.7 + near * 1.1 + (m[1] - hy) * 0.8, 1.3 + rnd() * 1.6 + near * 1.9], w = [0.02 + Math.abs(away) * 0.075 + rnd() * 0.05, (rnd() < 0.55 ? 0.5 : 1.5) * Math.PI, (rnd() - 0.5) * 5, 1];
      poly.forEach((p, i) => {
        const b = poly[(i + 1) % poly.length], ex = b[0] - p[0], ey = b[1] - p[1], l = Math.hypot(ex, ey) || 1e-6, n = [ey / l, -ex / l, 0], d = Math.abs((m[0] - p[0]) * n[0] + (m[1] - p[1]) * n[1]);
        for (const [q_, e] of [[p, 0], [b, 0], [m, d]]) put([q_[0], q_[1], z + PANE], [0, 0, 1], e, c, v, w);
        quad([[p[0], p[1], z], [b[0], b[1], z], [b[0], b[1], z + PANE], [p[0], p[1], z + PANE]], n, -1, c, v, w);
      });
    });
    mesh.geometry.dispose();
    const g = (mesh.geometry = new THREE.BufferGeometry());
    for (const [k, n] of [["position", 3], ["normal", 3], ["aCen", 3], ["aVel", 3], ["aWay", 4], ["aE", 1]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a[k], n));
    own.uFront4.value.set(x0, FLOOR, x1 - x0, RIM - FLOOR);
    cutM.uniforms.uSeed.value.forEach((s, i) => (live[i] ? s.set(...live[i]) : s.set(0, 0, 0, 0))); cutM.uniforms.uMany.value = live.length;
    pass(cutM, cuts); renderer.setRenderTarget(null);
    uniforms.uHit.value.set(hx, hy, GAP.half * 1.25);
  }
  return { mesh, glaze, own };
}
