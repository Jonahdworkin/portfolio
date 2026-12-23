/* ==========================================================================
   The bed — 川底, the ground under the water

   Nothing about a stream's bed is even, so nothing here is:
   · the ground itself rises and falls: banked against the glass, scoured out
     beside each big stone, heaped up underneath it;
   · fine sand has settled in some places and buries the gravel there;
   · stones come in every size from a boulder to grit, gather in drifts, and are
     dropped one at a time so that each lies on whatever is already there;
   · behind the glass it is packed with real stones that touch the pane, over
     layers of sand, and lit from the side so that every one of them shows.

   The gravel is one picture of a few thousand overlapping stones, made once on
   the graphics card (PILE), with its slopes and hollows worked out from it
   (RELIEF). No files are downloaded.
   ========================================================================== */
import * as THREE from "../assets/vendor/three.module.min.js";

const clamp = (a, b, v) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp(0, 1, (v - a) / (b - a)); return t * t * (3 - 2 * t); };

const SPAN = 2.4;              // metres of ground the picture covers
const LOW = 0.05, TALL = 0.17; // its heights are kept as (metres + LOW)/TALL

/* ---- the picture of the gravel: rgb its colour (square root), a its height. Needs TILE from water.js ---- */
export const PILE = /* glsl */ `
  vec2 r2(vec2 p){ vec3 q = fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz)*q.zy); }
  vec3 tone(vec2 h, float g){ // what a river carries down: mostly greys, some of it warm, a little of it white, rust or nearly black
    vec3 c = mix(vec3(.13,.135,.14), vec3(.34,.335,.32), h.y);
    if (h.x > .42) c = mix(vec3(.25,.215,.17), vec3(.46,.41,.33), h.y);
    if (h.x > .64) c = mix(vec3(.17,.19,.20), vec3(.30,.34,.34), h.y);
    if (h.x > .77) c = mix(vec3(.26,.15,.10), vec3(.42,.27,.18), h.y);
    if (h.x > .86) c = mix(vec3(.52,.50,.45), vec3(.74,.71,.65), h.y);
    if (h.x > .94) c = vec3(.055,.058,.062);
    return c*g; }
  void main(){
    float n = fbm(vU*8., 8.), f = fbm(vU*96., 96.);
    float H = -.030 + .030*n + .008*f; vec3 C = mix(vec3(.13,.115,.09), vec3(.30,.26,.20), f)*(.6 + .6*n);
    vec2 Q = vec2(0.), W = vec2(-1.); float R = 0.;
    for (int s = 0; s < 8; s++) {
      float per = s==0 ? 12. : s==1 ? 17. : s==2 ? 25. : s==3 ? 36. : s==4 ? 52. : s==5 ? 74. : s==6 ? 104. : 146., fs = float(s);
      vec2 P = vU*per, i = floor(P), F = P - i; float keep = s < 2 ? .40 : s < 4 ? .62 : .85;
      for (int y=-1;y<=1;y++) for (int x=-1;x<=1;x++) {
        vec2 o = vec2(x,y), c = mod(i + o, per) + fs*211.; vec2 a = r2(c), b = r2(c + 57.3), d = r2(c + 131.7);
        if (d.x > keep) continue;
        vec2 q = F - o - .5 - (a - .5)*.85; float an = b.x*6.2832, sz = mix(.24, .60, b.y*b.y);
        q = mat2(cos(an), sin(an), -sin(an), cos(an))*q/sz; if (dot(q, q) > 2.2) continue;
        q.y *= 1.05 + .75*d.y; q += .16*(vec2(vn(q*1.7 + a*40. + 60., 997.), vn(q*1.7 + b*40. + 90., 997.)) - .5);
        // between round and broken: a ring of flat sides, softened by how far each has travelled
        float m = 0.; for (int k = 0; k < 6; k++) { float w = float(k)*1.0472 + a.x*2.; m = max(m, dot(q, vec2(cos(w), sin(w)))/(.80 + .22*fract(a.y*7. + float(k)*.618))); }
        float l = mix(length(q), m, .25 + .6*fract(d.y*13.)); if (l >= 1.) continue;
        float r = sz/per*${SPAN.toFixed(1)}, flat_ = mix(.42, .85, fract(b.x*9.7)), dome = pow(1. - pow(l, 2.6), .5);
        float z = r*(flat_*dome - flat_*mix(.10, .80, a.y) + dot(q, d - .5)*.45) + .012*(n - .5);
        if (z > H) { H = z; Q = q; W = c; R = r; }
      } }
    if (W.x >= 0.) {
      vec2 h = r2(W + 7.), k = r2(W + 19.); vec2 v = Q*R*260. + k*50.;
      float g = vn(v, 997.), e = vn(v*3.1, 997.); C = tone(h, .74 + .30*g + .28*e);
      if (k.x < .30) C = mix(C, mix(vec3(.07), vec3(.66,.63,.58), step(.5, e)), smoothstep(.20, .30, abs(e - .5))*.55);            // speckled like granite
      else if (k.x < .48) C *= .72 + .5*smoothstep(.3, .7, .5 + .5*sin(dot(Q, vec2(.8,.6))*(9. + 9.*k.y) + g*2.5));                  // laid down in bands
      else if (k.x < .56) C = mix(C, vec3(.70,.68,.62), smoothstep(.10, .05, abs(dot(Q, vec2(k.y - .5, .7)) + (g - .5)*.25))*.8);  // a vein
      H += R*.03*(e - .5) + R*.05*(g - .5);
    }
    gl_FragColor = vec4(sqrt(C), clamp((H + ${LOW.toFixed(2)})/${TALL.toFixed(2)}, 0., 1.)); }`;

/* ---- its slopes (rg), and how shut in each point is (b) ---- */
export const RELIEF = /* glsl */ `uniform sampler2D uPile;
  void main(){ vec2 t = 1./vec2(textureSize(uPile, 0)); float h = texture2D(uPile, vU).a;
    #define A(x,y) textureLod(uPile, vU + vec2(x,y)*t, 0.).a
    vec2 g = vec2(A(1.,0.) - A(-1.,0.) + .5*(A(1.,1.) - A(-1.,1.) + A(1.,-1.) - A(-1.,-1.)), A(0.,1.) - A(0.,-1.) + .5*(A(1.,1.) - A(1.,-1.) + A(-1.,1.) - A(-1.,-1.)))*${(TALL / SPAN).toFixed(5)}/(4.*t);
    float o = 0.; for (int i = 0; i < 24; i++) { float a = float(i)*2.39996, r = 4. + float(i)*float(i)*.11; o += clamp((A(cos(a)*r, sin(a)*r) - h)*${TALL.toFixed(2)}/(r*t.x*${SPAN.toFixed(1)}), 0., 1.6); }
    gl_FragColor = vec4(clamp(g/6. + .5, 0., 1.), exp(-o/24.*2.6), 1.); }`;
export const COPY = `uniform sampler2D uPile; void main(){ gl_FragColor = texture2D(uPile, vU); }`;

/* ---- how the ground and its stones are painted. These slot into matter() in water.js ---- */
// the tank's glass: how far behind it a point is, and which way it faces. What lies against it is lit low and from one side,
// whichever side you look from, or it would be in its own shade
const PRESS = /* glsl */ `float gPress, gGap; vec3 gRake;
  void press(vec3 w, vec3 n){ vec4 b = uPool[0]; vec2 p = w.xz - b.xy, q = abs(p) - b.zw + .5; gGap = -slab(w.xz, b, .5); // metres to the glass
    vec2 o = sign(p)*(q.x > 0. && q.y > 0. ? normalize(q) : q.x > q.y ? vec2(1.,0.) : vec2(0.,1.));
    gRake = normalize(vec3(o.x, 0., o.y)*.62 + vec3(o.y, 0., -o.x)*-.62 + vec3(0.,.62,0.));
    gPress = step(0., gGap)*smoothstep(.26, .07, gGap)*(1. - .85*smoothstep(.2, .95, n.y)); }`;
export const BED_LIGHT = /* glsl */ `
  { IncidentLight low; low.direction = normalize((viewMatrix*vec4(gRake, 0.)).xyz); low.visible = true; low.color = mix(vec3(1.,.94,.85)*2.5, vec3(.80,.88,1.)*1.6, uNight)*gPress*gOcc;
    RE_Direct(low, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight); }`;
export const BED_PARS = {
  gravel: /* glsl */ `${PRESS} uniform sampler2D uPile, uBedRelief; uniform vec3 uSun; varying vec4 vLay;
    float tall_(float a){ return a*${TALL.toFixed(2)} - ${LOW.toFixed(2)}; }`,
  pebble: `${PRESS} varying vec3 vBase;`,
};
export const BED_VERTEX = {
  gravel: ["attribute vec4 aLay; varying vec4 vLay;", "vLay = aLay;"],
  pebble: ["attribute vec3 aBase; varying vec3 vBase;", "vBase = aBase;"],
};
export const BED_KIND = {
  // vLay: how much sand has settled here; how much is standing over it; the way round the outside; the height of the ground above
  gravel: /* glsl */ `{ press(vW, wn_); bool side = abs(wn_.y) < .4; vec2 G = side ? vec2(vLay.z, vW.y + gGap) : vW.xz; // (+ gGap: so the picture carries on over the floor instead of smearing)
      float down = vLay.w - vW.y;
      vec4 far_ = texture2D(uGrain, G*.09 + .3), mid = texture2D(uGrain, G*.41), near_ = texture2D(uGrain, G*2.3), dust = texture2D(uGrain, G*.63);
      // the same picture laid twice, turned and at another size, each showing where the other doesn't
      const mat2 T = mat2(.7986, .6018, -.6018, .7986); vec2 ua = G/${SPAN.toFixed(1)}, ub = T*G/${(SPAN * 0.66).toFixed(3)} + .37;
      vec4 ca = texture2D(uPile, ua), cb = texture2D(uPile, ub); vec4 ra = texture2D(uBedRelief, ua), rb = texture2D(uBedRelief, ub);
      float k = smoothstep(.46, .54, mid.r*.5 + far_.g*.5 + (cb.a - ca.a)*.35);
      vec3 col = mix(ca.rgb, cb.rgb, k); col *= col; float h = mix(tall_(ca.a), tall_(cb.a)*.66, k), occ = mix(ra.b, rb.b, k);
      vec2 sl = mix((ra.rg - .5)*6., ((rb.rg - .5)*6.)*T, k);
      // sand: fills the gaps first, then buries all but the biggest
      float sand = vLay.x, lens = 0., deep = 0.;
      if (side) { // old floods, one on top of another: lenses of sand that swell and pinch out (see strata, below), with ragged seams
        float rag = (mid.r - .5)*1.5 + (near_.g - .5)*1.1 + (texture2D(uGrain, G*1.1 + .2).r - .5)*1.2; lens = smoothstep(.34, .60, vLay.x + rag*.62*smoothstep(.0, .25, vLay.x)); deep = clamp(vLay.y + rag*.35, 0., 1.); sand = mix(.10 + .22*far_.g, .96, lens); }
      vec2 dir = normalize(vec2(.32, 1.)); float way = dot(G, dir)*34. + (mid.r - .5)*13. + (far_.r - .5)*16., rip = side ? 0. : smoothstep(.55, .95, sand)*smoothstep(.36, .56, far_.b);
      float wave = sin(way + .45*sin(way)), level = mix(-.052, .070, sand) + (mid.g - .5)*.030 + (near_.r - .5)*.010 + wave*.0045*rip;
      float in_ = smoothstep(-.004, .005, level - h);
      vec3 grit = mix(vec3(.27,.235,.18), vec3(.47,.42,.335), clamp(near_.g*.7 + mid.b*.5 - .1, 0., 1.)); grit *= .74 + .52*dust.a; grit = mix(grit, vec3(.10,.095,.09), step(.93, texture2D(uGrain, G*.37 + .5).a)*.7); // every grain its own shade
      grit *= 1. - .26*rip*smoothstep(.1, -.9, wave); // the dark, heavy grains stay in the troughs
      grit *= mix(.62, 1., smoothstep(.0, .022, level - h));
      vec2 gs = vec2(dust.a - .5, texture2D(uGrain, G*.63 + .41).a - .5)*.34 + dir*cos(way)*.145*rip;
      col = mix(col, grit, in_); sl = mix(sl, gs, in_); occ = mix(occ, .94, in_); h = max(h, level);
      // no two places are the same colour: paler where it is swept, brown where silt has come to rest in the hollows
      col *= mix(vec3(.74,.77,.80), vec3(1.22,1.13,1.0), smoothstep(.30, .70, far_.r));
      float silt = smoothstep(.50, .74, far_.b*.6 + mid.b*.4 + (.5 - h*7.)*.10); col = mix(col, vec3(.105,.092,.060)*(.7 + .6*near_.g), silt*.62*(1. - .5*in_));
      col = mix(col, col*vec3(.62,.78,.48), smoothstep(.54, .72, texture2D(uGrain, G*.17 + .7).r)*.55*(1. - in_)); // a film of green on what never moves
      if (side) { // darker further down, and stained along the seams
        col *= mix(vec3(1.10,1.04,.96), vec3(.74,.67,.58), deep)*(.72 + .56*mid.b); col = mix(col, vec3(.085,.074,.058)*(.6 + .8*near_.g), smoothstep(.46, .68, texture2D(uGrain, vec2(G.x*.13, G.y*.9) + .2).g)*.45*(1. - .7*lens));
        col = mix(col, col*vec3(1.30,.95,.62), smoothstep(.55, .75, texture2D(uGrain, G*vec2(.23, .8) + .6).r)*.7);
        float leaf = texture2D(uGrain, vec2(G.x*.10, G.y*5.5 + mid.r*.22)).g; col *= mix(1., .62 + .78*leaf, lens); // the seam was laid down a leaf at a time
        sl *= .75; occ *= mix(.34, 1., smoothstep(.10, .034, gGap))*mix(.70, 1., smoothstep(-1.2, -.98, vW.y)); } // it is dark in behind the stones
      else { // each bit of gravel throws its own small shadow
        vec2 to = uSun.xz/uSun.y; float lod = log2(max(1., length(fwidth(G))*${(1024 / SPAN).toFixed(1)})), lit = 1.;
        if (lod < 3.6) for (int i = 0; i < 5; i++) { float t = .007*pow(1.75, float(i)); vec2 g2 = G + to*t;
          float o = k > .5 ? tall_(textureLod(uPile, T*g2/${(SPAN * 0.66).toFixed(3)} + .37, lod).a)*.66 : tall_(textureLod(uPile, g2/${SPAN.toFixed(1)}, lod).a); lit = min(lit, 1. - smoothstep(.0, .010, max(o, level - .004) - h - t)); }
        gSun = mix(1., lit, .85); }
      if (!side) { occ *= 1. - .80*vLay.y; gSun *= 1. - .35*vLay.y; }
      diffuseColor.rgb = col*1.12; gOcc = occ; gRough = mix(.52 + .25*near_.r, .86, in_);
      vec3 across = side ? normalize(cross(vec3(0.,1.,0.), wn_)) : vec3(1.,0.,0.), on_ = side ? vec3(0.,1.,0.) : vec3(0.,0.,1.); gSlope = -(across*sl.x + on_*sl.y)*.9; }`,

  // vBase: the height of whatever this stone lies on; how sandy it is there; which kind of stone it is
  pebble: /* glsl */ `{ press(vW, wn_); bool wall = vBase.z > 1.5; vec3 p = vW + vSeed*vec3(9.1, 4.3, 6.7); float kind = wall ? vBase.z - 2. : vBase.z, s2 = fract(vSeed*57.31); vec4 a = tri(p*.55, wn_), c = tri(p*2.4, wn_), e = tri(p*7.1, wn_);
      vec3 col = diffuseColor.rgb*(.62 + .76*a.r)*(.80 + .40*c.g)*(.86 + .28*e.r), ax = normalize(vec3(.4 + vSeed, .75, s2 - .5)); vec3 q = p + (a.xyz - .5)*.5; gRough = .50; float pit = 0.;
      if (kind < .30) { float f = e.g*.65 + c.b*.35; col = mix(col, vec3(.055,.055,.058), smoothstep(.57, .64, f)*.75); col = mix(col, vec3(.70,.66,.60), smoothstep(.43, .36, f)*.60); gRough = .58; } // granite
      else if (kind < .50) { float w = dot(q, ax)*(26. + 30.*s2), b = .5 + .5*sin(w + 1.6*sin(w*.37)); col *= .66 + .58*b; col = mix(col, col*vec3(1.18,1.,.80), smoothstep(.6, .9, a.g)); gRough = .42; pit = b*.004; } // banded
      else if (kind < .62) { float v = abs(fract(dot(q, ax)*1.4) - .5), v2 = abs(fract(dot(q, ax.zxy)*2.3 + s2) - .5); col = mix(col, vec3(.74,.72,.67)*(.8 + .4*c.r), max(smoothstep(.030, .010, v), .6*smoothstep(.014, .004, v2))*.82); gRough = .36; } // veined
      else if (kind < .74) { col = mix(col, col*vec3(1.35,.92,.66), .5 + .5*a.g); pit = -smoothstep(.62, .72, e.g)*.006; col *= 1. - .35*smoothstep(.62, .72, e.g); gRough = .80; } // sandstone
      else { pit = -smoothstep(.66, .74, e.b)*.004; }
      col *= mix(vec3(.80,.86,.92), vec3(1.18,1.06,.92), s2);
      // what has settled on it: a film where it faces up and has lain a long time, and sand round its foot
      float up_ = vW.y - vBase.x, film = smoothstep(.25, .95, wn_.y)*smoothstep(.42, .66, a.b*.6 + c.r*.4)*smoothstep(.25, .8, fract(vSeed*91.7))*(wall ? .35 : 1.);
      col = mix(col, mix(vec3(.150,.135,.080), vec3(.115,.140,.070), s2)*(.65 + .7*c.g), film*.62); gRough = mix(gRough, .82, film);
      float foot = wall ? 0. : smoothstep(.050 + .03*vBase.y, .0, up_ + (c.g - .5)*.05 + (a.r - .5)*.05); col = mix(col, vec3(.33,.29,.225)*(.6 + .8*e.g), foot*mix(.35, .92, vBase.y)*smoothstep(-.35, .35, wn_.y));
      gBump = c.r*.014 + a.r*.014 + e.r*.004 + pit; gOcc = mix(.22, 1., smoothstep(-.03, .20, up_)) * (.50 + .50*smoothstep(-.6,.6,wn_.y));
      if (wall) { // packed behind the glass: dark in the gaps, dusted with whatever it is bedded in, and clearest where it touches
        gOcc = mix(.10, 1., smoothstep(.105, .026, gGap))*(.62 + .38*smoothstep(-.8, .5, wn_.y)); gBump *= 1.25;
        float low = smoothstep(-.96, -1.18, vW.y); col = mix(col, vec3(.27,.235,.18)*(.45 + 1.1*e.g), (.42 + .45*vBase.y)*smoothstep(.36, .62, c.g*.6 + a.r*.4)*(1. - .45*smoothstep(.040, .022, gGap)));
        col = mix(col, vec3(dot(col, vec3(.3,.5,.2)))*vec3(1.04,1.,.92), .22 + .20*low)*mix(.94, .60, low);
        float touch_ = smoothstep(.0245, .0195, gGap); col *= 1. + .18*touch_; gRough = mix(gRough, .30, touch_); }
      diffuseColor.rgb = col; }`,
};

/* ==========================================================================
   Laying it
   ========================================================================== */
export function makeBed({ scene, small, seeded, noise3, stoneGeometry, gravelM, pebbleM, BED, FLOOR }) {
  // eight stones, from river-worn to freshly broken; how finely each is made depends on how big it will be
  const SHAPES = [
    { planes: 11, wear: 4.2, flat: 0.60, long: 1.22, rough: 0.06 }, { planes: 9, wear: 6.5, flat: 0.50, long: 1.38, rough: 0.08 }, { planes: 13, wear: 4.8, flat: 0.78, long: 1.05, rough: 0.07 },
    { planes: 8, wear: 9.0, flat: 0.64, long: 1.15, rough: 0.09 }, { planes: 10, wear: 5.4, flat: 0.38, long: 1.30, rough: 0.06 }, { planes: 12, wear: 7.5, flat: 0.70, long: 1.55, rough: 0.08 },
  ];
  const FINE = small ? [6, 3, 1, 1] : [8, 4, 2, 1];
  const stones = FINE.map((d, k) => SHAPES.map((o, i) => stoneGeometry(31 + i * 7 + k * 101, d, o)));
  const TONES = ["#8b8982", "#6f7071", "#a7a39a", "#4d4f52", "#bdb8ad", "#94826c", "#7c8485", "#dcd8cc", "#8f6f58", "#64615c", "#3a3b3d", "#a08f76", "#717a72", "#7d5a4a"].map((h) => new THREE.Color(h));
  let laid = [], floors = [];
  const boulders = []; // for each pool, the stones big enough for a fish to notice

  let was = "";
  function lay(pools, rocks) {
    const now = JSON.stringify([pools, rocks]); if (now === was) return laid; was = now; // the window changed, but not the ground
    laid.forEach((m) => { scene.remove(m); if (m.isInstancedMesh) m.dispose(); m.geometry.dispose(); });
    laid = []; floors = []; boulders.length = 0;
    pools.forEach((pool, n) => {
      const first = laid.length, [x, z, w, h] = pool; boulders[n] = []; one(pool, n, rocks.filter((q) => (q[5] || 0) === n));
      const box = new THREE.Box3(new THREE.Vector3(x - w - 1, FLOOR - 1, z - h - 1), new THREE.Vector3(x + w + 1, 1, z + h + 1));
      laid.slice(first).forEach((m) => { m.userData.box = box; m.userData.pool = n; }); // so a pool that is out of sight, or still dry, needn't be drawn
    });
    return laid;
  }

  function one([cx, cz, hw, hh], n, rocks) {
    const rnd = seeded(7 + n * 13), o = 17.3 * n, IN = n ? 0.03 : 0.06, ex = hw - IN, ez = hh - IN, R = 0.5 - IN; // the tank's ground stops a little short of the glass, and stones fill the gap
    const wideAt = (z) => { const k = Math.abs(z) - (ez - R); return k > 0 ? ex - R + Math.sqrt(Math.max(0, R * R - k * k)) : ex; }; // its corners are round
    /* ---- the ground: x and z from the middle of the pool ---- */
    const ground = (x, z) => {
      const e = Math.min(hw - Math.abs(x), hh - Math.abs(z));
      let y = BED + 0.02 + 0.13 * noise3(x * 0.42 + o, 3.1, z * 0.55) + 0.055 * noise3(x * 1.25, 7.7 + o, z * 1.4) + 0.020 * noise3(x * 3.6 + o, 1.3, z * 3.6);
      y += smooth(0.95, 0, e) * (0.05 + 0.15 * noise3(x * 0.75, 21.5 + o, z * 0.75)); // banked against the glass here, sunk away from it there
      y = Math.min(y, -0.76);
      for (const [rx, rz, r, seat] of rocks) {
        const dx = x - rx, dz = z - rz, d = Math.hypot(dx, dz) / r, a = Math.atan2(dz, dx);
        y -= 0.085 * Math.exp(-Math.pow((d - 1.35) / 0.24, 2)) * (0.6 + 0.6 * Math.sin(a * 2 + rx)); // scoured where the water squeezes past
        y += 0.09 * Math.exp(-Math.pow(dx / (r * 0.55), 2) - Math.pow((dz - r * 1.7) / (r * 0.7), 2)); // and dropped in its lee
        y = mix(y, Math.max(y, seat), smooth(1.65, 0.35, d + 0.16 * noise3(x * 2.1, 5, z * 2.1))); // it sits on a heap of its own
      }
      return Math.max(FLOOR + 0.09, y);
    };
    const sandy = (x, z, y) => {
      let s = 0.42 + 0.95 * noise3(x * 0.36 + o, 11.4, z * 0.62) + 0.45 * noise3(x * 1.05, 14.2 + o, z * 1.3) + 0.16 * noise3(x * 3.1, 2.2, z * 3.1 + o);
      s += (BED - y) * 1.6; // it runs down into the hollows
      for (const [rx, rz, r] of rocks) { const d = Math.hypot(x - rx, z - rz) / r; s += 0.5 * Math.exp(-Math.pow((x - rx) / (r * 0.7), 2) - Math.pow((z - rz - r * 1.6) / (r * 0.6), 2)) - 0.35 * smooth(1.3, 0.7, d); }
      return clamp(0, 1, s);
    };

    /* ---- the stones, dropped one by one onto the ground and onto each other ---- */
    const C = 0.045, nx = Math.ceil((hw * 2) / C), nz = Math.ceil((hh * 2) / C), top = new Float32Array(nx * nz), bare = new Float32Array(nx * nz);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) top[j * nx + i] = bare[j * nx + i] = ground((i + 0.5) * C - hw, (j + 0.5) * C - hh);
    floors[n] = (x, z) => bare[clamp(0, nz - 1, ((z - cz + hh) / C) | 0) * nx + clamp(0, nx - 1, ((x - cx + hw) / C) | 0)];
    const reach = (x, z, r, f) => { for (let j = Math.max(0, ((z - r + hh) / C) | 0); j <= Math.min(nz - 1, ((z + r + hh) / C) | 0); j++) for (let i = Math.max(0, ((x - r + hw) / C) | 0); i <= Math.min(nx - 1, ((x + r + hw) / C) | 0); i++) { const d = Math.hypot((i + 0.5) * C - hw - x, (j + 0.5) * C - hh - z) / r; if (d < 1) f(j * nx + i, d); } };
    const sets = FINE.map(() => SHAPES.map(() => []));
    const put = (x, z, r, force) => {
      const i = (rnd() * SHAPES.length) | 0, m = r * SHAPES[i].long * 1.14 + 0.02 - IN; if (Math.abs(z) > ez - m || Math.abs(x) > wideAt(Math.min(ez, Math.abs(z) + m * 0.6)) - m) return false;
      if (!force && rocks.some((q) => Math.hypot(q[0] - x, q[1] - z) < q[2] * 0.72 + r * 0.6)) return false;
      const sq = 0.72 + rnd() * 0.5, tall = r * SHAPES[i].flat * sq;
      let sum = 0, num = 0, hi = -9, lo = 9; reach(x, z, r * 0.85, (k) => { sum += top[k]; num++; hi = Math.max(hi, top[k]); lo = Math.min(lo, top[k]); });
      if (!num) { const k = clamp(0, nz - 1, ((z + hh) / C) | 0) * nx + clamp(0, nx - 1, ((x + hw) / C) | 0); sum = hi = lo = top[k]; num = 1; }
      const mean = sum / num; if (hi - lo > r * 0.75 + 0.035 && !force) return false; // it would roll off
      const s = sandy(x, z, mean), rest = mix(mean, hi, 0.3), y = rest + tall * (r > 0.18 ? mix(0.05, 0.60, rnd()) : mix(0.15, 0.80, rnd())) * (1 - 0.35 * s);
      if (y + tall > (n ? -0.66 : -0.60) && !force) return false; // the koi need the room
      reach(x, z, r * 0.98, (k, d) => { top[k] = Math.max(top[k], y + tall * Math.sqrt(1 - d * d) * 0.96); });
      sets[r > 0.2 ? 0 : r > 0.09 ? 1 : 2][i].push([x, y, z, r, sq, rest, s, r > 0.2 ? 0.35 : 0.8]);
      if (r > 0.2) boulders[n].push([cx + x, y + tall - 0.74 * r, cz + z, r]); // as the koi see it: its top is .74 r above this
      return true;
    };
    for (const [rx, rz, r, , prop] of rocks) if (prop) for (let i = 0; i < 6; i++) { const a = i * 1.05 + rnd() * 0.6, d = r * (0.80 + rnd() * 0.22); put(rx + Math.cos(a) * d, rz + Math.sin(a) * d, r * (0.18 + rnd() * 0.18), true); }
    const area = 4 * hw * hh;
    //  from, to, how many tries, how strongly they keep out of the sand
    [[0.36, n ? 0.42 : 0.52, 0.14, 0.5], [0.22, 0.36, 0.95, 0.75], [0.12, 0.24, 4.2, 0.9], [0.055, 0.12, small ? 14 : 30, 0.95], [0.030, 0.055, small ? 0 : 34, 0.85]].forEach(([a, b, many, shy], lvl) => {
      for (let i = 0; i < area * many; i++) {
        const x = (rnd() * 2 - 1) * hw, z = (rnd() * 2 - 1) * hh, drift = 0.5 + 0.9 * noise3(x * 0.8 + lvl * 9, 31 + o, z * 0.95) + 0.5 * noise3(x * 2.3, 37 + o, z * 2.3 + lvl * 5);
        if (rnd() > drift * (1 - shy * sandy(x, z, BED))) continue;
        put(x, z, a + (b - a) * Math.pow(rnd(), 1.9), false);
      }
    });

    /* ---- the ground as a surface, and the cut through it that shows behind the glass ---- */
    const step = small ? 0.10 : 0.065, gx = Math.ceil((ex * 2) / step), gz = Math.ceil((ez * 2) / step), pos = [], nor = [], layer = [], idx = [];
    const over = (x, z, y) => { // how much stands over this spot: a soft shadow under and between the stones
      let s = 0, w = 0; for (let k = 0; k < 14; k++) { const a = k * 2.4, d = 0.04 + k * 0.021, i = ((x + Math.cos(a) * d + hw) / C) | 0, j = ((z + Math.sin(a) * d + hh) / C) | 0; if (i < 0 || j < 0 || i >= nx || j >= nz) continue; const q = j * nx + i; s += clamp(0, 1, ((top[q] - bare[q]) / (d + 0.05)) * 0.9); w++; }
      s = w ? s / w : 0; for (const [rx, rz, r] of rocks) s = Math.max(s, 0.95 * smooth(1.45, 0.75, Math.hypot(x - rx, z - rz) / r)); return s;
    };
    const point = (x, z) => { const y = ground(x, z), e = 0.03; return [y, ground(x - e, z) - ground(x + e, z), ground(x, z - e) - ground(x, z + e), 2 * e]; };
    for (let j = 0; j <= gz; j++) {
      const z = -ez * Math.cos((j / gz) * Math.PI) * 0.12 + mix(-ez, ez, j / gz) * 0.88, w = wideAt(z); // rows close up toward the ends, where the corners turn
      for (let i = 0; i <= gx; i++) {
        const x = mix(-w, w, i / gx), [y, a, b, c] = point(x, z), l = Math.hypot(a, b, c);
        pos.push(x, y, z); nor.push(a / l, c / l, b / l); layer.push(sandy(x, z, y), over(x, z, y), 0, y);
        if (i < gx && j < gz) { const k = j * (gx + 1) + i; idx.push(k, k + gx + 1, k + 1, k + 1, k + gx + 1, k + gx + 2); }
      }
    }
    const rim = []; // the outline: along the back, round, along the front, and home
    for (let i = 0; i <= gx; i++) rim.push([mix(-wideAt(ez), wideAt(ez), i / gx), -ez]);
    for (let j = 1; j <= gz; j++) { const k = (j * (gx + 1) + gx) * 3; rim.push([pos[k], pos[k + 2]]); }
    for (let i = gx - 1; i >= 0; i--) rim.push([mix(-wideAt(ez), wideAt(ez), i / gx), ez]);
    for (let j = gz - 1; j >= 0; j--) { const k = j * (gx + 1) * 3; rim.push([pos[k], pos[k + 2]]); }
    const from = pos.length / 3, rows = n ? 1 : small ? 6 : 9; let run = 0;
    // what was laid down when: a seam of sand that swells and pinches out, darker stuff below it, and today's sand on top
    const strata = (u, y, top_, s) => {
      const at = -1.05 + 0.14 * noise3(u * 0.33, 51.5, 0.5) + 0.04 * noise3(u * 1.5, 53.5, 0.5), thick = 0.012 + 0.075 * noise3(u * 0.42, 57.5, 0.5) + 0.03 * noise3(u * 1.9, 59.5, 0.5);
      return [Math.max(smooth(-0.012, 0.014, thick - Math.abs(y - at)), smooth(0.5, 0.8, s) * smooth(0.10, 0.04, top_ - y + 0.05 * noise3(u * 2.3, 61.5, 0.5))), smooth(0.04, -0.09, y - at)];
    };
    const face = rim.map(([x, z], i) => {
      const p = rim[Math.max(0, i - 1)], q = rim[Math.min(rim.length - 1, i + 1)], tx = q[0] - p[0], tz = q[1] - p[1], l = Math.hypot(tx, tz) || 1, y = ground(x, z), s = sandy(x, z, y);
      run += Math.hypot(x - p[0], z - p[1]);
      return { x, z, y, s, u: run, nx: tz / l, nz: -tx / l };
    });
    face.forEach(({ x, z, y, s, u, nx: a, nz: b }, i) => {
      const last = n ? rows : rows + 1; // in the tank it spreads right up to the pane along the floor
      for (let k = 0; k <= last; k++) {
        const h = mix(y, FLOOR, Math.min(1, k / rows)), [sand, deep] = strata(u, h, y, s), out = k > rows ? IN - 0.018 : n || !k ? 0 : 0.028 * sand - (1 - sand) * (0.012 + 0.03 * Math.abs(noise3(u * 6, h * 9, 3.5))); // sand lies flush with the glass; gravel doesn't
        pos.push(x + a * out, h, z + b * out); nor.push(a, 0, b); layer.push(sand, deep, u, y);
        if (i && k) { const c = from + i * (last + 1) + k, d = c - last - 1; idx.push(d - 1, c - 1, d, c - 1, c, d); }
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("aLay", new THREE.Float32BufferAttribute(layer, 4)); g.setIndex(idx);
    const bed = new THREE.Mesh(g, gravelM); bed.position.set(cx, 0, cz); bed.receiveShadow = true; laid.push(bed); scene.add(bed);

    const d = new THREE.Object3D(), tint = new THREE.Color();
    const strew = (fine, i, set, cast, pose) => { // many copies of one stone; pose() places d and says what it lies in
      if (!set.length) return;
      const src = stones[fine][i], geo = new THREE.BufferGeometry(), base = new Float32Array(set.length * 3); geo.setAttribute("position", src.attributes.position); geo.setAttribute("normal", src.attributes.normal); if (src.index) geo.setIndex(src.index);
      const im = new THREE.InstancedMesh(geo, pebbleM, set.length);
      set.forEach((e, j) => {
        base.set(pose(e), j * 3); d.updateMatrix(); im.setMatrixAt(j, d.matrix);
        tint.copy(TONES[Math.floor(Math.pow(rnd(), 1.15) * TONES.length)]).offsetHSL((rnd() - 0.5) * 0.03, (rnd() - 0.5) * 0.06, (rnd() - 0.5) * 0.10); im.setColorAt(j, tint);
      });
      geo.setAttribute("aBase", new THREE.InstancedBufferAttribute(base, 3));
      im.castShadow = cast; im.receiveShadow = true; im.computeBoundingSphere(); laid.push(im); scene.add(im); // each pool's stones are only drawn when that pool is in view
    };
    sets.forEach((kinds, fine) => kinds.forEach((set, i) => strew(fine, i, set, fine < 2, ([x, y, z, r, sq, rest, s, tip]) => {
      d.position.set(cx + x, y, cz + z); d.rotation.set((rnd() - 0.5) * tip, rnd() * 6.283, (rnd() - 0.5) * tip); d.scale.set(r, r * sq, r * (0.72 + rnd() * 0.42));
      return [rest, s, rnd()];
    })));
    if (n) return; // the pools are only ever seen from above

    /* ---- what is pressed against the glass: stones packed into the face, each one touching the pane ---- */
    const packed = FINE.map(() => SHAPES.map(() => [])), near = new Map(), B = 0.13, v = new THREE.Vector3();
    [[0.13, 0.20, 0.9], [0.075, 0.13, 2.6], [0.044, 0.075, 9], [0.024, 0.044, small ? 40 : 56], [0.013, 0.024, small ? 0 : 150]].forEach(([a, b, many], lvl) => {
      for (let t = 0; t < run * many; t++) {
        const u = rnd() * run, r = a + (b - a) * Math.pow(rnd(), 1.5); let lo = 0, hi = face.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; face[m].u <= u ? (lo = m) : (hi = m); }
        const p = face[lo], q = face[hi], k = clamp(0, 1, (u - p.u) / (q.u - p.u || 1)), top_ = mix(p.y, q.y, k), y = mix(FLOOR + r * 0.45, top_ + r * 0.35, rnd()), [sand] = strata(u, y, top_, mix(p.s, q.s, k));
        if (rnd() < sand * (lvl < 3 ? 0.72 : 0.86)) continue;
        const g = Math.floor(u / B); let ok = true;
        for (let c = g - 3; c <= g + 3 && ok; c++) for (const e of near.get(c) || []) if (Math.hypot(e[0] - u, (e[1] - y) / 0.70) < (e[2] + r) * 0.80) { ok = false; break; }
        if (!ok) continue;
        near.has(g) ? near.get(g).push([u, y, r]) : near.set(g, [[u, y, r]]);
        const l = Math.hypot(mix(p.nx, q.nx, k), mix(p.nz, q.nz, k)) || 1, i = (rnd() * SHAPES.length) | 0;
        packed[r > 0.07 ? 1 : r > 0.036 ? 2 : 3][i].push([mix(p.x, q.x, k), y, mix(p.z, q.z, k), r, mix(p.nx, q.nx, k) / l, mix(p.nz, q.nz, k) / l, sand, i]);
      }
    });
    packed.forEach((kinds, fine) => kinds.forEach((set, i) => strew(fine, i, set, false, ([x, y, z, r, a, b, sand]) => {
      d.rotation.set((rnd() - 0.5) * 0.9, rnd() * 6.283, (rnd() - 0.5) * 0.9); d.scale.set(r, r * (0.85 + rnd() * 0.45), r * (0.75 + rnd() * 0.4)); d.position.set(0, 0, 0); d.updateMatrix();
      const at = stones[r > 0.07 ? 1 : 3][i].attributes.position; let far = 0, under = 0; for (let j = 0; j < at.count; j++) { v.fromBufferAttribute(at, j).applyMatrix4(d.matrix); far = Math.max(far, v.x * a + v.z * b); under = Math.min(under, v.y); } // how far it reaches toward the glass
      const out = IN - 0.019 - far * 1.02 - r * r * 0.8 - (rnd() < 0.7 ? 0 : rnd() * 0.02);
      y = Math.max(y, FLOOR + 0.004 - under * 1.02); // and none of it hangs out underneath
      d.position.set(cx + x + a * out, y, cz + z + b * out);
      return [y, sand, 2 + rnd() * 0.999];
    })));
  }
  return { lay, boulders, groundAt: (pool, x, z) => (floors[pool] ? floors[pool](x, z) : BED) };
}
