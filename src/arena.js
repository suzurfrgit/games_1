import * as THREE from 'three';

export const RADIUS = 24;

// Every obstacle is an upright cylinder: x, z, radius, height.
// The low ones can be jumped on, the tall ones block shots.
export const OBSTACLES = [
  { x: 0, z: 0, r: 2.1, h: 3.6, kind: 'pillar' },
  { x: 9, z: 6, r: 1.3, h: 4.4, kind: 'pillar' }, { x: -9, z: -6, r: 1.3, h: 4.4, kind: 'pillar' },
  { x: -10, z: 7, r: 1.7, h: 2.3, kind: 'rock' }, { x: 10, z: -7, r: 1.7, h: 2.3, kind: 'rock' },
  { x: 2.5, z: 11, r: 1.2, h: 1.1, kind: 'rock' }, { x: -2.5, z: -11, r: 1.2, h: 1.1, kind: 'rock' },
  { x: 17, z: 0, r: 1.4, h: 1.2, kind: 'rock' }, { x: -17, z: 0, r: 1.4, h: 1.2, kind: 'rock' },
];

const steps = new THREE.DataTexture(new Uint8Array([120, 190, 255]), 3, 1, THREE.RedFormat);
steps.needsUpdate = true;
export const toon = (color, more = {}) => new THREE.MeshToonMaterial({ color, gradientMap: steps, ...more });

const add = (parent, geo, mat, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
};

// Floor: rings of stone slabs around a carved circle
function floorTexture() {
  const S = 2048, c = Object.assign(document.createElement('canvas'), { width: S, height: S }), g = c.getContext('2d'), T = Math.PI * 2, px = S / 2 / (RADIUS + 1.2);
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) % 10000) / 10000;
  g.fillStyle = '#9fa9a8'; g.fillRect(0, 0, S, S);
  g.translate(S / 2, S / 2);
  const shades = ['#e9e2d2', '#e2d9c5', '#eee8db', '#dad2c2', '#e6dccb', '#d5d3c8'];
  let inner = 4.6;
  for (let row = 0; inner < RADIUS + 1.2; row++) {
    const h = 1.5 + (row % 3) * 0.35, n = Math.round((inner * T) / (2 + (row % 2) * 0.7)), turn = rnd() * 3;
    for (let k = 0; k < n; k++) {
      const a = turn + (k / n) * T, b = turn + ((k + 1) / n) * T, gap = 0.045, r1 = inner + gap, r2 = inner + h - gap;
      g.fillStyle = shades[(rnd() * shades.length) | 0];
      g.beginPath(); g.arc(0, 0, r2 * px, a + gap / r2, b - gap / r2); g.arc(0, 0, r1 * px, b - gap / r1, a + gap / r1, true); g.closePath(); g.fill();
      g.strokeStyle = '#ffffff90'; g.lineWidth = 3; g.beginPath(); g.arc(0, 0, (r2 - 0.05) * px, a + 0.1 / r2, b - 0.1 / r2); g.stroke();
      if (rnd() < 0.16) { // crack
        g.strokeStyle = '#a79e8e'; g.lineWidth = 2.5; g.beginPath();
        let x = Math.cos((a + b) / 2) * r1 * px, y = Math.sin((a + b) / 2) * r1 * px; g.moveTo(x, y);
        for (let q = 0; q < 4; q++) { x += Math.cos(a + rnd() - 0.5) * 15; y += Math.sin(a + rnd() - 0.5) * 15; g.lineTo(x, y); }
        g.stroke();
      }
    }
    inner += h;
  }
  g.fillStyle = '#d8d6ce'; g.beginPath(); g.arc(0, 0, 4.5 * px, 0, T); g.fill();
  g.strokeStyle = '#7f95ad'; g.lineJoin = 'round';
  const ring = (r, w) => { g.lineWidth = w; g.beginPath(); g.arc(0, 0, r * px, 0, T); g.stroke(); };
  ring(4.3, 7); ring(4, 3); ring(3.1, 5); ring(12.2, 9); ring(12.55, 4); ring(21.9, 9);
  for (const t of [0, Math.PI / 5]) { g.lineWidth = 5; g.beginPath(); for (let k = 0; k <= 5; k++) { const a = t + (k * 2 * T) / 5; g.lineTo(Math.cos(a) * 4 * px, Math.sin(a) * 4 * px); } g.stroke(); }
  // Moss creeping in from the edge
  for (let k = 0; k < 900; k++) {
    const a = rnd() * T, r = RADIUS + 1 - Math.abs(rnd() + rnd() - 1) * 5;
    g.fillStyle = ['#8fb56a55', '#7aa65a55', '#a9c47c55'][k % 3]; g.beginPath(); g.arc(Math.cos(a) * r * px, Math.sin(a) * r * px, 5 + rnd() * 16, 0, T); g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

// Nothing on the stage moves, so everything of one material becomes a single mesh. That keeps the game fast.
function merge(g) {
  g.updateMatrixWorld(true);
  const sets = new Map();
  g.traverse((m) => {
    if (!m.isMesh || m.isInstancedMesh || m.material.map || m.material.vertexColors) return;
    const key = m.material.uuid + m.castShadow;
    if (!sets.has(key)) sets.set(key, []);
    sets.get(key).push(m);
  });
  for (const list of sets.values()) {
    const geos = list.map((m) => (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(m.matrixWorld)), out = new THREE.BufferGeometry();
    for (const name of ['position', 'normal']) {
      const all = new Float32Array(geos.reduce((n, x) => n + x.attributes[name].array.length, 0));
      let at = 0;
      for (const x of geos) { all.set(x.attributes[name].array, at); at += x.attributes[name].array.length; }
      out.setAttribute(name, new THREE.BufferAttribute(all, 3));
    }
    const one = new THREE.Mesh(out, list[0].material);
    one.castShadow = list[0].castShadow; one.receiveShadow = list[0].receiveShadow;
    list.forEach((m) => m.removeFromParent());
    g.add(one);
  }
}

// Returns the materials of the sky, so that the darkness curse can dim them
export function buildArena(scene) {
  const stone = toon('#e9e2d4'), edge = toon('#b7ab98'), rock = toon('#8d9bb0', { flatShading: true }), under = toon('#85766b', { flatShading: true });
  const grass = toon('#86b85c'), leaf = toon('#4f9148'), trim = toon('#7f95ad'), blossom = toon('#e79ab4');
  const g = new THREE.Group();
  scene.add(g);
  const rand = (i) => { const v = Math.sin(i * 127.1 + 3.7) * 43758.5453; return v - Math.floor(v); };

  const top = add(g, new THREE.CircleGeometry(RADIUS + 1.2, 96), toon('#ffffff', { map: floorTexture() }), 0, 0.001);
  top.rotation.x = -Math.PI / 2; top.castShadow = false;
  add(g, new THREE.CylinderGeometry(RADIUS + 1.2, RADIUS + 1.2, 1, 72, 1, true), edge, 0, -0.5);
  // Grass shelf and the rock that hangs below it
  add(g, new THREE.CylinderGeometry(RADIUS + 4.5, RADIUS + 3.2, 1.2, 40), grass, 0, -1.3);
  const hang = new THREE.CylinderGeometry(RADIUS + 3.2, 3, 20, 26, 7), q = hang.attributes.position;
  for (let i = 0; i < q.count; i++) { const k = Math.round(q.getY(i)) * 7 + Math.round(Math.atan2(q.getX(i), q.getZ(i)) * 9), m = q.getY(i) > 9 ? 1 : 0.8 + rand(k) * 0.35; q.setX(i, q.getX(i) * m); q.setZ(i, q.getZ(i) * m); }
  add(g, hang, under, 0, -11.9);

  // Low wall with a crystal post every few blocks
  const N = 40, block = new THREE.BoxGeometry(3.3, 0.75, 0.9), cap = new THREE.BoxGeometry(3.4, 0.16, 1.06), post = new THREE.CylinderGeometry(0.5, 0.62, 1.9, 8), gem = new THREE.OctahedronGeometry(0.42);
  const gems = ['#f0502a', '#1f86e0', '#3f9e3a', '#f2b61c', '#5a3d8c'];
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2, x = Math.sin(a) * (RADIUS + 0.7), z = Math.cos(a) * (RADIUS + 0.7);
    add(g, block, stone, x, 0.3, z).rotation.y = a;
    add(g, cap, trim, x, 0.74, z).rotation.y = a;
    if (i % 4 === 0) {
      add(g, post, stone, x, 0.95, z);
      add(g, new THREE.CylinderGeometry(0.66, 0.56, 0.2, 8), trim, x, 1.95, z);
      add(g, gem, toon(gems[(i / 4) % 5], { emissive: gems[(i / 4) % 5], emissiveIntensity: 0.35 }), x, 2.55, z).scale.y = 1.4;
    }
  }

  // Grass tufts, flowers and bushes on the shelf and around the obstacles
  const blade = new THREE.ConeGeometry(0.07, 0.5, 4).translate(0, 0.25, 0), blades = new THREE.InstancedMesh(blade, grass, 900), o3 = new THREE.Object3D();
  for (let i = 0; i < 900; i++) {
    const near = i % 3 === 0 ? OBSTACLES[i % OBSTACLES.length] : null, a = rand(i) * 6.283, r = near ? near.r + 0.1 + rand(i + 900) * 0.25 : RADIUS + 1.5 + rand(i + 900) * 2.6;
    o3.position.set((near?.x || 0) + Math.cos(a) * r, near ? 0 : -0.72, (near?.z || 0) + Math.sin(a) * r);
    o3.rotation.set((rand(i + 5) - 0.5) * 0.8, a, (rand(i + 9) - 0.5) * 0.8);
    o3.scale.setScalar(near ? 0.5 + rand(i + 2) * 0.5 : 0.8 + rand(i + 2) * 1.1);
    o3.updateMatrix();
    blades.setMatrixAt(i, o3.matrix);
  }
  blades.receiveShadow = true;
  blades.frustumCulled = false;
  g.add(blades);
  for (let i = 0; i < 26; i++) {
    const a = i * 2.4, r = RADIUS + 2.9 + rand(i) * 0.9, b = add(g, new THREE.IcosahedronGeometry(0.5 + rand(i + 40) * 0.6, 1), i % 3 ? leaf : blossom, Math.cos(a) * r, -0.5, Math.sin(a) * r);
    b.scale.y = 0.75;
  }

  for (const o of OBSTACLES) {
    if (o.kind === 'pillar') {
      const n = Math.round(o.r * 9);
      add(g, new THREE.CylinderGeometry(o.r * 0.8, o.r * 0.84, o.h, 20), stone, o.x, o.h / 2, o.z);
      for (let i = 0; i < n; i++) { const a = (i / n) * 6.283; add(g, new THREE.CylinderGeometry(0.15, 0.16, o.h - 0.8, 6), stone, o.x + Math.cos(a) * o.r * 0.82, o.h / 2, o.z + Math.sin(a) * o.r * 0.82); }
      for (const [y, h, k] of [[0.18, 0.36, 1], [0.46, 0.2, 0.93], [o.h - 0.18, 0.36, 1], [o.h - 0.46, 0.2, 0.93]]) add(g, new THREE.CylinderGeometry(o.r * k, o.r * k, h, 20), k === 1 ? edge : trim, o.x, y, o.z);
      for (let i = 0; i < 26; i++) { // ivy winding up one side
        const a = o.x + i * 0.16, l = add(g, new THREE.IcosahedronGeometry(0.16 + rand(i) * 0.13, 0), leaf, o.x + Math.cos(a) * o.r * 0.92, 0.4 + (i / 26) * (o.h - 1) * 0.95 + rand(i + 3) * 0.3, o.z + Math.sin(a) * o.r * 0.92);
        l.scale.set(1, 1.2, 0.7);
      }
    } else {
      const geo = new THREE.CylinderGeometry(o.r * 0.8, o.r * 1.04, o.h, 9, 2), p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) if (Math.abs(p.getY(i)) < o.h / 2 - 0.01) { const m = 0.93 + rand(Math.round(Math.atan2(p.getX(i), p.getZ(i)) * 5) + o.x) * 0.14; p.setX(i, p.getX(i) * m); p.setZ(i, p.getZ(i) * m); }
      add(g, geo, rock, o.x, o.h / 2, o.z).rotation.y = o.x * 3 + o.z;
      const moss = add(g, new THREE.CylinderGeometry(o.r * 0.7, o.r * 0.84, 0.12, 9), grass, o.x, o.h, o.z);
      moss.rotation.y = o.x * 3 + o.z;
    }
  }

  // Pale blue sky, whiter towards the horizon
  const dome = new THREE.SphereGeometry(230, 32, 24), d = dome.attributes.position, colors = [], c = new THREE.Color();
  for (let i = 0; i < d.count; i++) {
    const h = d.getY(i) / 230;
    c.set('#f4fbff').lerp(new THREE.Color(h > 0 ? '#8cc4f2' : '#b7daf5'), Math.min(1, Math.abs(h) * 1.5));
    colors.push(c.r, c.g, c.b);
  }
  dome.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const sky = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false });
  const skyMesh = new THREE.Mesh(dome, sky);
  skyMesh.renderOrder = -2;
  g.add(skyMesh);

  const white = new THREE.MeshBasicMaterial({ color: '#ffffff', fog: false }), shade = new THREE.MeshBasicMaterial({ color: '#dcebf8', fog: false });
  for (let i = 0; i < 16; i++) {
    const a = i * 2.4, dist = 95 + (i % 4) * 20, cl = new THREE.Group();
    for (let j = 0; j < 7; j++) {
      const r = 3.5 + rand(i * 7 + j) * 4.5, puff = new THREE.IcosahedronGeometry(r, 2), x = (j - 3) * 4.6, y = (1 - Math.abs(j - 3) / 3) * 3.5;
      const m = new THREE.Mesh(puff, white), s = new THREE.Mesh(puff, shade);
      m.position.set(x, y, 0); s.position.set(x, y - 1.3, -0.8);
      m.scale.y = s.scale.y = 0.6;
      cl.add(s, m);
    }
    cl.position.set(Math.sin(a) * dist, -24 + (i % 5) * 15, Math.cos(a) * dist);
    cl.lookAt(0, cl.position.y, 0);
    g.add(cl);
  }
  // Smaller islands far away
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05 + 0.4, dist = 62 + (i % 3) * 16, s = 3 + (i % 3) * 1.8, isle = new THREE.Group();
    const put = (geo, mat, y) => { const m = new THREE.Mesh(geo, mat); m.position.y = y; isle.add(m); return m; };
    put(new THREE.CylinderGeometry(s, s * 0.92, 0.9, 12), grass, 0);
    put(new THREE.ConeGeometry(s * 0.9, s * 1.9, 9), under, -s * 0.95 - 0.4).rotation.x = Math.PI;
    for (let j = 0; j < 3; j++) { const t = put(new THREE.ConeGeometry(s * 0.24, s * 0.85, 7), leaf, 0.4 + s * 0.42); t.position.x = Math.cos(j * 2.1) * s * 0.5; t.position.z = Math.sin(j * 2.1) * s * 0.5; }
    isle.position.set(Math.sin(a) * dist, -6 + (i % 4) * 5.5, Math.cos(a) * dist);
    g.add(isle);
  }
  merge(g);
  return [sky, white, shade].map((m) => ({ m, day: m.color.clone() }));
}

// Highest thing you can stand on at this spot
export function floorAt(x, z, y) {
  let f = 0;
  for (const o of OBSTACLES) if (y >= o.h - 0.25 && Math.hypot(x - o.x, z - o.z) < o.r + 0.2) f = Math.max(f, o.h);
  return f;
}

export function pushOut(p, r) {
  for (const o of OBSTACLES) {
    if (p.y >= o.h - 0.25) continue;
    const dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz) || 0.001, min = o.r + r;
    if (d < min) { p.x = o.x + (dx / d) * min; p.z = o.z + (dz / d) * min; }
  }
  const d = Math.hypot(p.x, p.z), max = RADIUS - r;
  if (d > max) { p.x *= max / d; p.z *= max / d; }
}

export function solidAt(p, pad = 0) {
  if (p.y < 0 && Math.hypot(p.x, p.z) < RADIUS + 1.2) return true;
  for (const o of OBSTACLES) if (p.y < o.h + pad && Math.hypot(p.x - o.x, p.z - o.z) < o.r + pad) return true;
  return false;
}

// Walk along a ray until it meets the ground, an obstacle or the given fighter
export function trace(from, dir, max, fighter = null) {
  const p = from.clone(), step = 0.15;
  for (let d = 0; d < max; d += step) {
    p.addScaledVector(dir, step);
    if (fighter && fighter.touches(p, 0.1)) return { point: p, dist: d, hit: 'fighter' };
    if (solidAt(p)) return { point: p, dist: d, hit: 'solid' };
  }
  return { point: p, dist: max, hit: null };
}

export function canSee(a, b) {
  const dir = b.clone().sub(a), len = dir.length();
  return trace(a, dir.normalize(), len - 0.2).hit === null;
}
