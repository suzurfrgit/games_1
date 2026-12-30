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

export function buildArena(scene) {
  const stone = toon('#efe3cb'), stone2 = toon('#dccaa8'), edge = toon('#b99f7a'), rock = toon('#8fa0b5'), under = toon('#8a7a6d');
  const g = new THREE.Group();
  scene.add(g);

  add(g, new THREE.CylinderGeometry(RADIUS + 1.2, RADIUS + 0.4, 1, 72), stone, 0, -0.5);
  add(g, new THREE.CylinderGeometry(RADIUS + 0.4, 5, 13, 11, 3), under, 0, -7.5);
  for (const [a, b] of [[4, 4.5], [13, 13.4], [21.5, 22.6]]) {
    const ring = add(g, new THREE.RingGeometry(a, b, 72), stone2, 0, 0.012);
    ring.rotation.x = -Math.PI / 2;
    ring.castShadow = false;
  }
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const line = add(g, new THREE.PlaneGeometry(0.22, 8.1), stone2, Math.sin(a) * 17.45, 0.014, Math.cos(a) * 17.45);
    line.rotation.set(-Math.PI / 2, 0, a);
    line.castShadow = false;
  }
  const N = 40, block = new THREE.BoxGeometry(3.3, 0.75, 0.9);
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    add(g, block, i % 2 ? edge : stone2, Math.sin(a) * (RADIUS + 0.7), 0.3, Math.cos(a) * (RADIUS + 0.7)).rotation.y = a;
  }

  for (const o of OBSTACLES) {
    if (o.kind === 'pillar') {
      add(g, new THREE.CylinderGeometry(o.r * 0.86, o.r * 0.9, o.h, 10), stone, o.x, o.h / 2, o.z);
      add(g, new THREE.CylinderGeometry(o.r, o.r, 0.45, 10), edge, o.x, 0.22, o.z);
      add(g, new THREE.CylinderGeometry(o.r, o.r, 0.45, 10), edge, o.x, o.h - 0.22, o.z);
    } else {
      const m = add(g, new THREE.CylinderGeometry(o.r * 0.82, o.r * 1.04, o.h, 7), rock, o.x, o.h / 2, o.z);
      m.rotation.y = o.x * 3 + o.z;
      m.material = m.material.clone();
      m.material.flatShading = true;
    }
  }

  // A few flat clouds so the sky has some depth
  const white = new THREE.MeshBasicMaterial({ color: '#ffffff', fog: false });
  for (let i = 0; i < 12; i++) {
    const a = i * 2.4, d = 75 + (i % 4) * 14, c = new THREE.Group();
    for (let j = 0; j < 4; j++) {
      const p = new THREE.Mesh(new THREE.IcosahedronGeometry(4 + ((i + j * 3) % 4), 2), white);
      p.position.set((j - 1.5) * 5.5, (j % 2) * 1.4, 0);
      p.scale.y = 0.45;
      c.add(p);
    }
    c.position.set(Math.sin(a) * d, -14 + (i % 5) * 9, Math.cos(a) * d);
    c.rotation.y = a;
    g.add(c);
  }
  return white;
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
