/* ==========================================================================
   The cherry tree — 桜, a bonsai grown over a rock (sekijōju), for About

   Its roots grip the stone and run down into the water; the trunk leans one way
   and then the other; the branches lie in flat pads, the way they are pruned.
   Nothing is downloaded: the wood is grown here once, and every blossom is one
   small five-petalled shape, repeated.

   Mono no aware. A petal is red only while it is falling. It lands pale on the
   water, turns there a while, and is gone. When the glass gives way the petals
   on the water go with it, down to the photographs.

   Sizes are in stones: the tree stands on whichever stone it is given, and grows
   with it. water.js lights it, wets it and mirrors it like everything else.
   ========================================================================== */

/* ---- what it is made of: spliced into water.js's material ---- */
const LOW = "uniform vec3 uKey, uKeyC; float gLit;";
export const PARS = { bark: LOW, bloom: LOW, petal: LOW };
export const MATTER = {
  // cherry bark: dark, a little purple, ringed with pale lenticels, mossy where it faces up
  bark: /* glsl */ `{ vec4 a = tri(vW*.9, wn_), b = tri(vW*vec3(.8, 6.5, .8), wn_), c = tri(vW*4.1, wn_), e = tri(vW*vec3(1.7, 15., 1.7) + .3, wn_);
      vec3 col = mix(vec3(.040,.030,.028), vec3(.150,.108,.092), clamp(b.g*.75 + c.r*.6 - .22, 0., 1.)); float ring = smoothstep(.60, .70, e.b)*smoothstep(.40, .60, a.g);
      col = mix(col, vec3(.30,.235,.195), ring*.55); col *= .72 + .56*c.g;
      col = mix(col, mix(vec3(.040,.052,.018), vec3(.105,.125,.045), c.b), smoothstep(.46, .62, a.r*.6 + c.r*.4)*smoothstep(.05, .75, wn_.y)*.7);
      float wet = smoothstep(.10, .0, vW.y); col *= 1. - .5*wet; diffuseColor.rgb = col; gRough = mix(.78, .30, wet); gBump = b.g*.030 + c.r*.016 + ring*.006; gOcc = .45 + .55*smoothstep(-.7, .5, wn_.y); gLit = .9; }`,
  bloom: "{ gRough = .62; gLit = 1.; totalEmissiveRadiance += diffuseColor.rgb*mix(.10, .030, uNight); }", // thin enough for light to come through
  petal: "{ gRough = .5; gLit = 1.; totalEmissiveRadiance += diffuseColor.rgb*mix(.12, .16, uNight); }",
};
// the low light the stones are seen by reaches the tree as well
export const LIGHT = /* glsl */ `
  { IncidentLight low; low.direction = normalize((viewMatrix*vec4(uKey, 0.)).xyz); low.visible = true; low.color = uKeyC*gLit*.55;
    RE_Direct(low, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight); }`;

const PALE = [0.90, 0.70, 0.745], RED = [0.64, 0.055, 0.065]; // blossom, and 茜 akane
const clamp = (a, b, v) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t;

export function grow({ THREE, scene, matter, stone, turn, small, seeded, noise3, own, key, FLOOR }) {
  const V = (x, y, z) => new THREE.Vector3(x, y, z), rnd = seeded(151), UP = V(0, 1, 0);
  const group = new THREE.Group(), crown = new THREE.Group(); group.add(crown); scene.add(group);

  /* ---- the stone it stands on ---- */
  const back = turn.clone().invert(), inside = stone.geometry.userData.inside, q = V(0, 0, 0);
  const top = (x, z) => { for (let y = 1.4; y > -1; y -= 0.01) { q.set(x, y, z).applyMatrix4(back); if (inside(q.x, q.y, q.z)) return y; } return null; };

  /* ---- wood: every limb is a tapering tube, and all of them are one mesh ---- */
  const wood = () => ({ pos: [], nor: [], idx: [] }), above = wood(), below = wood();
  function tube(to, line, r0, r1, sides, steps, flare = 0) {
    const f = line.computeFrenetFrames(steps, false), first = to.pos.length / 3, p = V(), seed = rnd() * 40;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps; line.getPointAt(t, p); const r = mix(r0, r1, Math.pow(t, 0.8)) + flare * Math.pow(1 - t, 7);
      for (let j = 0; j <= sides; j++) {
        const a = ((j % sides) / sides) * 6.28319, c = Math.cos(a), s = Math.sin(a), N = f.normals[i], B = f.binormals[i];
        const k = r * (1 + 0.26 * noise3(c * 1.3 + seed, t * 7, s * 1.3) + 0.10 * noise3(c * 3.1, t * 19 + seed, s * 3.1)), nx = c * N.x + s * B.x, ny = c * N.y + s * B.y, nz = c * N.z + s * B.z;
        to.pos.push(p.x + nx * k, p.y + ny * k, p.z + nz * k); to.nor.push(nx, ny, nz);
        if (i && j) { const d = first + i * (sides + 1) + j, e = d - sides - 1; to.idx.push(e - 1, e, d - 1, e, d, d - 1); }
      }
    }
  }
  const curve = (pts) => new THREE.CatmullRomCurve3(pts, false, "centripetal");

  const bx = 0.10, bz = -0.26, by = (top(bx, bz) ?? 0.5) - 0.05, at = (x, y, z) => V(bx + x, by + y, bz + z);
  const trunk = curve([at(0, 0, 0), at(-0.13, 0.20, 0.03), at(-0.05, 0.42, 0.00), at(0.19, 0.64, -0.04), at(0.23, 0.86, 0.02), at(0.05, 1.06, 0.05), at(-0.05, 1.24, 0.01), at(0.00, 1.40, 0)]);
  tube(above, trunk, 0.135, 0.022, small ? 10 : 16, small ? 34 : 60, 0.10);

  // the roots: out from the foot of the trunk, over the stone and down it, keeping to the sides and back so the words stay clear
  [[-2.75, 0.062], [-2.1, 0.050], [-1.35, 0.046], [-0.7, 0.052], [0.05, 0.064], [0.62, 0.046], [2.75, 0.050]].forEach(([a, r]) => {
    const pts = [at(0, 0.10, 0)]; let dir = a, x = bx, z = bz;
    for (let k = 1; k < 26; k++) {
      dir += (rnd() - 0.5) * 0.42; x += Math.cos(dir) * 0.055; z += Math.sin(dir) * 0.055; const y = top(x, z);
      if (y === null) { const l = pts[pts.length - 1]; pts.push(V(l.x + Math.cos(dir) * 0.02, l.y - 0.22, l.z + Math.sin(dir) * 0.02)); break; }
      pts.push(V(x, y + r * 0.25, z)); if (y < -0.25) break;
    }
    tube(below, curve(pts), r, r * 0.30, small ? 6 : 9, pts.length * (small ? 2 : 3));
  });

  /* ---- branches, and where they flower ---- */
  const flowers = [];
  function limb(from, dir, len, r, depth, droop) {
    const side = V().crossVectors(dir, UP).normalize(), w = (rnd() - 0.5) * 0.5, pts = [];
    for (let i = 0; i <= 4; i++) {
      const t = i / 4; pts.push(from.clone().addScaledVector(dir, len * t).addScaledVector(side, len * (w * t * t + (i ? (rnd() - 0.5) * 0.13 : 0))).addScaledVector(UP, len * (0.20 * Math.sin(t * 2.6) - droop * t * t + (i ? (rnd() - 0.5) * 0.07 : 0))));
    }
    const line = curve(pts); tube(above, line, r, r * (depth ? 0.35 : 0.30), [small ? 6 : 9, 5, 4][depth], [small ? 8 : 14, 6, 3][depth]);
    if (depth < 2) {
      const n = depth ? 5 : Math.round(5 + len * 5);
      for (let k = 0; k < n; k++) { // to one side and the other, spreading flat
        const t = mix(depth ? 0.25 : 0.34, 1, (k + 0.6 * rnd()) / n), out = line.getTangentAt(Math.min(1, t)), turn_ = (k % 2 ? 1 : -1) * (0.5 + rnd() * 0.7) * (k === n - 1 ? 0.2 : 1);
        const d = out.clone().applyAxisAngle(UP, turn_); d.y = d.y * 0.35 + 0.10 + rnd() * (depth ? 0.55 : 0.25); d.normalize();
        limb(line.getPointAt(Math.min(1, t)), d, depth ? 0.10 + rnd() * 0.07 : (0.24 + rnd() * 0.12) * (0.65 + len * 0.45), r * (depth ? 0.45 : 0.42), depth + 1, depth ? 0 : 0.10);
      }
    }
    if (depth) { // blossoms sit along the young wood, thickest at the tips
      const n = depth === 2 ? (small ? 4 : 8) : small ? 2 : 4;
      for (let k = 0; k < n; k++) { const t = 1 - Math.pow(rnd(), 1.5) * 0.85, p = line.getPointAt(t); p.x += (rnd() - 0.5) * 0.085; p.y += (rnd() - 0.35) * 0.075; p.z += (rnd() - 0.5) * 0.085; flowers.push(p); }
    }
  }
  // where along the trunk · which way · how long · how much it hangs
  [[0.36, 3.05, 0.80, 0.22], [0.47, 0.10, 0.62, 0.20], [0.52, -1.75, 0.44, 0.12], [0.62, 2.45, 0.50, 0.14], [0.68, 0.72, 0.50, 0.14], [0.74, -2.7, 0.44, 0.10], [0.81, -0.35, 0.42, 0.08], [0.87, 2.9, 0.34, 0.06], [0.92, 1.1, 0.28, 0.04], [0.96, -1.2, 0.24, 0.02]].forEach(([t, a, len, droop]) => {
    limb(trunk.getPointAt(t), V(Math.cos(a), 0.10, Math.sin(a)).normalize(), len, mix(0.060, 0.022, (t - 0.36) / 0.6), 0, droop);
  });
  limb(trunk.getPointAt(1), V(0.1, 1, 0.1).normalize(), 0.12, 0.018, 1, 0);

  const mesh = (w, into) => {
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(w.pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(w.nor, 3)); g.setIndex(w.idx);
    const m = new THREE.Mesh(g, bark); m.castShadow = m.receiveShadow = true; m.layers.enable(1); into.add(m); return m;
  };
  const bark = matter({ color: 0xffffff }, "bark", own); mesh(above, crown); mesh(below, group);

  /* ---- a blossom: five notched petals, cupped, deep pink at the heart ---- */
  function petals(n, cup) {
    const pos = [], col = [], idx = [], heart = [0.62, 0.17, 0.27], mid = [0.88, 0.62, 0.685], tip = [0.94, 0.77, 0.805];
    for (let k = 0; k < n; k++) {
      const a = (k / 5) * 6.28319, c = Math.cos(a), s = Math.sin(a), o = pos.length / 3;
      [[0, 0, 0, heart], [-0.33, 0.55, 0.14, mid], [0.33, 0.55, 0.14, mid], [-0.25, 0.93, 0.26, tip], [0, 0.83, 0.22, tip], [0.25, 0.93, 0.26, tip]].forEach(([u, v, y, h]) => { pos.push(c * v - s * u, y * cup, s * v + c * u); col.push(...h); });
      idx.push(o, o + 2, o + 1, o + 1, o + 2, o + 4, o + 1, o + 4, o + 3, o + 2, o + 5, o + 4);
    }
    if (n === 5) { const o = pos.length / 3; pos.push(0, 0.16, 0); col.push(0.80, 0.55, 0.22); for (let k = 0; k < 5; k++) { const a = (k / 5) * 6.28319 + 0.3; pos.push(Math.cos(a) * 0.17, 0.10, Math.sin(a) * 0.17); col.push(0.60, 0.16, 0.20); idx.push(o, o + 1 + ((k + 1) % 5), o + 1 + k); } }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
    return g;
  }
  const d = new THREE.Object3D(), tint = new THREE.Color(), n_ = V(), heart = V(); flowers.forEach((p) => heart.add(p)); heart.divideScalar(flowers.length);
  const bloom = new THREE.InstancedMesh(petals(5, 1), matter({ color: 0xffffff, vertexColors: true, side: THREE.DoubleSide }, "bloom", own), flowers.length);
  flowers.forEach((p, i) => {
    let over = 0; for (const o of flowers) { const x = o.x - p.x, y = o.y - p.y, z = o.z - p.z, l = x * x + y * y + z * z; if (l > 1e-4 && l < 0.05 && x * key.x + y * key.y + z * key.z > 0.6 * Math.sqrt(l)) over++; } // how much blossom stands between this one and the light
    n_.copy(p).sub(heart).multiply(V(0.8, 1, 0.9)).normalize().add(V((rnd() - 0.5) * 1.3, 0.55 + rnd() * 0.5, (rnd() - 0.5) * 1.3 + 0.25)).normalize();
    d.position.copy(p); d.quaternion.setFromUnitVectors(UP, n_); d.rotateY(rnd() * 6.283); d.scale.setScalar((small ? 0.066 : 0.055) * (0.72 + rnd() * 0.5)); d.updateMatrix(); bloom.setMatrixAt(i, d.matrix);
    const k = (0.42 + 0.60 * Math.exp(-over * (small ? 0.12 : 0.065))) * (0.90 + rnd() * 0.16), rosy = rnd() * 0.12; bloom.setColorAt(i, tint.setRGB(k, k * (1 - rosy), k * (1 - rosy * 0.7)));
  });
  bloom.castShadow = bloom.receiveShadow = true; bloom.frustumCulled = false; bloom.layers.enable(1); crown.add(bloom);

  /* ---- the petals that let go ---- */
  const MANY = small ? 44 : 84, air = [], loose = new THREE.InstancedMesh(petals(1, 0.7), matter({ color: 0xffffff, side: THREE.DoubleSide }, "petal", own), MANY);
  loose.frustumCulled = false; loose.castShadow = true; loose.layers.enable(1); scene.add(loose);
  for (let i = 0; i < MANY; i++) { air.push({ mode: "", red: 0, size: 0 }); loose.setColorAt(i, tint.setRGB(...PALE)); d.scale.setScalar(0); d.updateMatrix(); loose.setMatrixAt(i, d.matrix); }
  let wait = 1.5, gust = 0, wind = 1, t = 0, laid = false;
  const free = () => air.find((p) => !p.mode);
  function letGo() {
    const p = free(); if (!p) return; const f = flowers[Math.floor(Math.random() * flowers.length)];
    Object.assign(p, { mode: "fall", x: group.position.x + f.x * group.scale.x, y: group.position.y + f.y * group.scale.x, z: group.position.z + f.z * group.scale.x, vx: 0, vz: 0, a: Math.random() * 6.28, b: Math.random() * 6.28, spin: 1.5 + Math.random() * 2.5, sway: Math.random() * 6.28, red: 0, size: 0.062 + Math.random() * 0.022, age: 0, life: 9 + Math.random() * 9, pool: 0, fade: 1 });
  }
  const within = (q, x, z, m = 0) => Math.abs(x - q[0]) < q[2] - m && Math.abs(z - q[1]) < q[3] - m;

  function step(dt, { pools, ribs, along, level, drop, open, still }) {
    group.position.copy(stone.position); group.scale.setScalar(stone.scale.x);
    if (!pools) { // standing dry: only the crown moves here, and the petals are bonsai.js's business
      t += dt; gust *= Math.exp(-dt * 0.9); const breeze = 0.10 * Math.sin(t * 0.37) + 0.07 * Math.sin(t * 0.91 + 2) + gust * wind;
      crown.rotation.z = -breeze * 0.012 - 0.003 * Math.sin(t * 1.7) * (0.4 + gust * 2); crown.rotation.x = 0.0025 * Math.sin(t * 1.23 + 1) * (1 + gust * 2); return;
    }
    if (!laid) { laid = true; for (let k = 0; k < (small ? 9 : 18); k++) { const p = free(), q = pools[0]; Object.assign(p, { mode: "float", x: q[0] + (Math.random() * 1.8 - 0.9) * (q[2] - 0.3), y: 0, z: q[1] + (Math.random() * 1.8 - 0.9) * (q[3] - 0.3), a: Math.random() * 6.28, b: 0, vx: 0, vz: 0, red: 0, size: 0.062 + Math.random() * 0.02, age: 0, life: still ? 1e9 : 5 + Math.random() * 16, pool: 0, sway: Math.random() * 6, spin: 1, fade: 1 }); } }
    t += dt;
    if (!still) {
      gust *= Math.exp(-dt * 0.9); const breeze = 0.10 * Math.sin(t * 0.37) + 0.07 * Math.sin(t * 0.91 + 2) + gust * wind;
      crown.rotation.z = -breeze * 0.012 - 0.003 * Math.sin(t * 1.7) * (0.4 + gust * 2); crown.rotation.x = 0.0025 * Math.sin(t * 1.23 + 1) * (1 + gust * 2);
      if ((wait -= dt * (1 + gust * 14)) < 0) { wait = 0.5 + Math.random() * 0.9; letGo(); }
      for (const p of air) {
        if (!p.mode) continue; p.age += dt;
        if (p.mode === "fall") {
          p.red = Math.min(1, p.red + dt * 3.5); p.sway += dt * p.spin; p.a += dt * p.spin * 0.9; p.b += dt * p.spin * 0.6;
          p.vx += (breeze * 1.6 + Math.sin(p.sway) * 0.42 - p.vx) * Math.min(1, dt * 2.2); p.vz += (0.12 + Math.cos(p.sway * 0.8) * 0.26 - p.vz) * Math.min(1, dt * 2.2);
          p.x += p.vx * dt; p.z += p.vz * dt; p.y -= (0.50 + 0.22 * Math.sin(p.sway * 1.7)) * dt;
          const wet = within(pools[0], p.x, p.z, 0.1), ground = wet ? level(p.x, p.z) + 0.012 : FLOOR + 0.012;
          if (p.y <= ground) { p.y = ground; p.mode = wet ? "float" : "rest"; p.age = 0; p.b = 0; if (!wet) p.life = 3; else drop(p.x, p.z, 0.10, -0.022); }
        } else {
          p.red = Math.max(0, p.red - dt * 0.9); p.fade = clamp(0, 1, (p.life - p.age) / 1.6); if (p.age > p.life) { p.mode = ""; p.fade = 0; continue; }
          if (p.mode === "float") {
            const q = pools[p.pool]; p.a += dt * 0.12 * Math.sin(p.sway + t * 0.3); p.vx += (0.05 * Math.sin(t * 0.21 + p.sway) + breeze * 0.10 - p.vx) * dt; p.vz += (0.05 + 0.04 * Math.cos(t * 0.17 + p.sway) - p.vz) * dt;
            if (open && !p.pool && ribs[0]) { const r = ribs[0], gx = r[2] - p.x, gz = r[0] - p.z, l = Math.hypot(gx, gz) || 1, pull = clamp(0, 3.2, 3.6 / (0.5 + l)); p.vx += ((gx / l) * pull - p.vx) * Math.min(1, dt * 2); p.vz += ((gz / l) * pull - p.vz) * Math.min(1, dt * 2); if (l < 0.5) { p.mode = "ride"; p.off = (Math.random() - 0.5) * 0.3; p.life = Math.max(p.life, p.age + 7); } }
            p.x = clamp(q[0] - q[2] + 0.12, q[0] + q[2] - 0.12, p.x + p.vx * dt); p.z = clamp(q[1] - q[3] + 0.12, q[1] + q[3] - 0.12, p.z + p.vz * dt); p.y = level(p.x, p.z) + 0.012;
          } else if (p.mode === "ride") { // over the edge, and down to the photographs
            const r = ribs[0]; p.z += 3.4 * dt; p.x += (along(r, p.z) + p.off - p.x) * Math.min(1, dt * 8); p.y = level(p.x, p.z) + 0.014; p.a += dt * 1.5;
            if (p.z > r[1] + 0.5) { p.mode = "float"; p.pool = 1; p.vz = 0.9; p.vx = p.off * 2; }
          }
        }
      }
    } else for (const p of air) if (p.mode) p.y = 0.012;
    air.forEach((p, i) => {
      const s = p.mode ? p.size * p.fade : 0; d.position.set(p.x || 0, p.y || 0, p.z || 0); d.rotation.set(p.b || 0, p.a || 0, (p.b || 0) * 0.7); d.scale.setScalar(s * group.scale.x * (p.mode === "fall" ? 1.15 : 1.4) || 0); d.updateMatrix(); loose.setMatrixAt(i, d.matrix);
      loose.setColorAt(i, tint.setRGB(mix(PALE[0], RED[0], p.red), mix(PALE[1], RED[1], p.red), mix(PALE[2], RED[2], p.red)));
    });
    loose.instanceMatrix.needsUpdate = loose.instanceColor.needsUpdate = true;
  }
  return { step, group, loose, petals, flowers, count: flowers.length, shake: (k = 0.25) => { gust = Math.min(1.2, gust + k); }, blow: (way) => { wind = way < 0 ? -1 : 1; gust = 1.2; } };
}
