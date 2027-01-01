import * as THREE from 'three';
import { ELEMENTS } from './spells.js';

// Everything that makes magic look like magic: circles, particles, barriers.

const canvas = (w, h = w) => Object.assign(document.createElement('canvas'), { width: w, height: h });
const basic = (o) => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, ...o });

// ---- magic circles, drawn once for each element ----
const sheets = {};
function sheet(element, part) {
  const key = element + part;
  if (sheets[key]) return sheets[key];
  const c = canvas(512), g = c.getContext('2d'), color = ELEMENTS[element].color, T = Math.PI * 2;
  let seed = 7 + Object.keys(ELEMENTS).indexOf(element) * 31;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) % 1000) / 1000;
  g.translate(256, 256);
  g.strokeStyle = color; g.fillStyle = color; g.shadowColor = color; g.lineCap = g.lineJoin = 'round';
  const ring = (r, w) => { g.lineWidth = w; g.beginPath(); g.arc(0, 0, r, 0, T); g.stroke(); };
  const poly = (n, r, skip = 1, turn = 0, w = 5) => {
    g.lineWidth = w; g.beginPath();
    for (let i = 0; i <= n; i++) { const a = turn + (i * skip * T) / n - Math.PI / 2; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
    g.stroke();
  };
  const paint = () => {
    if (part === 'outer') {
      ring(246, 7); ring(232, 3); ring(190, 5);
      seed = 7 + Object.keys(ELEMENTS).indexOf(element) * 31;
      for (let i = 0; i < 26; i++) { // invented letters between the rings
        g.save(); g.rotate((i / 26) * T); g.translate(0, -211); g.lineWidth = 4; g.beginPath();
        for (let j = 0; j < 3; j++) { g.moveTo(-10 + rnd() * 20, -13 + rnd() * 26); g.lineTo(-10 + rnd() * 20, -13 + rnd() * 26); }
        g.moveTo(0, -13); g.lineTo(0, 13); g.stroke(); g.restore();
      }
    } else {
      ring(184, 4);
      if (element === 'fire') { poly(3, 180); poly(3, 180, 1, Math.PI); poly(3, 88, 1, 0, 6); ring(90, 4); }
      if (element === 'water') { poly(6, 180); for (let i = 0; i < 6; i++) { const a = (i / 6) * T; g.lineWidth = 5; g.beginPath(); g.arc(Math.cos(a) * 78, Math.sin(a) * 78, 78, 0, T); g.stroke(); } ring(60, 5); }
      if (element === 'plant') { for (let i = 0; i < 8; i++) { g.save(); g.rotate((i / 8) * T); g.lineWidth = 5; g.beginPath(); g.moveTo(0, -46); g.quadraticCurveTo(58, -112, 0, -180); g.quadraticCurveTo(-58, -112, 0, -46); g.moveTo(0, -60); g.lineTo(0, -140); g.stroke(); g.restore(); } ring(46, 6); }
      if (element === 'light') { poly(8, 180, 3); poly(4, 120); poly(4, 120, 1, Math.PI / 4); ring(64, 6); for (let i = 0; i < 16; i++) { const a = (i / 16) * T; g.lineWidth = 4; g.beginPath(); g.moveTo(Math.cos(a) * 64, Math.sin(a) * 64); g.lineTo(Math.cos(a) * 88, Math.sin(a) * 88); g.stroke(); } }
      if (element === 'shadow') { poly(5, 180, 2); poly(5, 180); g.beginPath(); g.arc(0, 0, 62, 0.5, T - 0.5); g.arc(26, 0, 46, T - 0.75, 0.75, true); g.closePath(); g.fill(); ring(110, 4); }
    }
  };
  g.globalAlpha = part === 'outer' ? 0.1 : 0.14; g.beginPath(); g.arc(0, 0, part === 'outer' ? 246 : 184, 0, T); g.fill(); g.globalAlpha = 1;
  g.shadowBlur = 16; paint(); g.shadowBlur = 0;
  g.strokeStyle = g.fillStyle = `#${new THREE.Color(color).lerp(new THREE.Color('#fff'), element === 'shadow' ? 0.25 : 0.12).getHexString()}`; paint();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return (sheets[key] = t);
}

const square = new THREE.PlaneGeometry(2, 2);
// A circle of radius 1 that faces +z. Scale it to the size you need.
export function magicCircle(element) {
  const g = new THREE.Group();
  for (const part of ['outer', 'inner']) g.add(new THREE.Mesh(square.clone(), basic({ map: sheet(element, part) })));
  g.children[1].position.z = 0.02;
  g.userData.element = element;
  return g;
}
export function spin(circle, dt, speed = 1) {
  circle.children[0].rotation.z += dt * speed;
  circle.children[1].rotation.z -= dt * speed * 1.6;
}
export const fade = (obj, v) => obj.traverse((o) => { if (o.material) o.material.opacity = v; });
export function dye(circle, element) {
  if (circle.userData.element === element) return;
  circle.userData.element = element;
  ['outer', 'inner'].forEach((p, i) => { circle.children[i].material.map = sheet(element, p); });
}

// ---- particles ----
const MAX = 1800;
export const GLOW = 0, LEAF = 1, STAR = 2, SMOKE = 3;
export class Particles {
  constructor(scene) {
    const c = canvas(256, 64), g = c.getContext('2d');
    const soft = (x, a) => { const r = g.createRadialGradient(x, 32, 2, x, 32, 30); a.forEach(([s, o]) => r.addColorStop(s, `rgba(255,255,255,${o})`)); g.fillStyle = r; g.fillRect(x - 32, 0, 64, 64); };
    soft(32, [[0, 1], [0.45, 0.95], [0.7, 0.35], [1, 0]]);
    g.fillStyle = '#fff';
    g.beginPath(); g.moveTo(96, 4); g.quadraticCurveTo(122, 32, 96, 60); g.quadraticCurveTo(70, 32, 96, 4); g.fill();
    g.beginPath(); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, r = i % 2 ? 6 : 29; g.lineTo(160 + Math.cos(a) * r, 32 + Math.sin(a) * r); } g.fill();
    soft(224, [[0, 0.75], [0.6, 0.45], [1, 0]]);
    this.n = 0; this.list = Array.from({ length: MAX }, () => ({ life: 0 }));
    const geo = this.geo = new THREE.BufferGeometry();
    for (const [k, s] of [['position', 3], ['tint', 3], ['info', 4]]) geo.setAttribute(k, new THREE.BufferAttribute(new Float32Array(MAX * s), s).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { map: { value: new THREE.CanvasTexture(c) }, zoom: { value: 600 }, gloom: { value: 0 } },
      vertexShader: `attribute vec3 tint; attribute vec4 info; uniform float zoom, gloom; varying vec3 c; varying vec3 v;
        void main(){ vec4 p = modelViewMatrix * vec4(position,1.); gl_Position = projectionMatrix * p; gl_PointSize = info.x * zoom / max(.2,-p.z);
        c = tint; v = vec3(info.y * (1. - gloom * smoothstep(4.,10.,-p.z)), info.z, info.w); }`,
      fragmentShader: `uniform sampler2D map; varying vec3 c; varying vec3 v;
        void main(){ vec2 p = gl_PointCoord - .5; float s = sin(v.z), k = cos(v.z); p = vec2(k*p.x - s*p.y, s*p.x + k*p.y);
        if (abs(p.x) > .5 || abs(p.y) > .5) discard; float a = texture2D(map, vec2((v.y + p.x + .5) / 4., p.y + .5)).a * v.x;
        if (a < .01) discard; gl_FragColor = vec4(c, a);
        #include <colorspace_fragment>
        }`,
    });
    this.points = new THREE.Points(geo, this.mat);
    this.points.frustumCulled = false; this.points.renderOrder = 3;
    scene.add(this.points);
  }
  clear() { for (const p of this.list) p.life = 0; }

  // at: where, color, then: to (direction), spread, speed, life, size, grow, pull (gravity), shape
  emit(at, color, { to = null, spread = 1, speed = 2, life = 0.5, size = 0.2, grow = -0.8, pull = 0, shape = GLOW, jitter = 0, alpha = 1 } = {}) {
    const p = this.list[this.n = (this.n + 1) % MAX];
    const v = new THREE.Vector3().randomDirection().multiplyScalar(spread);
    if (to) v.add(to);
    v.normalize().multiplyScalar(speed * (0.5 + Math.random() * 0.7));
    Object.assign(p, { x: at.x + (Math.random() - 0.5) * jitter, y: at.y + (Math.random() - 0.5) * jitter, z: at.z + (Math.random() - 0.5) * jitter, vx: v.x, vy: v.y, vz: v.z, life: 1, rate: 1 / (life * (0.7 + Math.random() * 0.6)), size: size * (0.6 + Math.random() * 0.8), grow, pull, shape, alpha, turn: Math.random() * 6, whirl: (Math.random() - 0.5) * 8, color: tone(color) });
  }
  burst(at, color, n, o) { for (let i = 0; i < n; i++) this.emit(at, Array.isArray(color) ? color[i % color.length] : color, o); }

  update(dt) {
    const { position: P, tint: T, info: I } = this.geo.attributes;
    for (let i = 0; i < MAX; i++) {
      const p = this.list[i];
      if (p.life <= 0) { I.array[i * 4] = 0; I.array[i * 4 + 1] = 0; continue; }
      p.life -= p.rate * dt;
      p.vy -= p.pull * dt; p.turn += p.whirl * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const t = 1 - Math.max(0, p.life);
      P.array.set([p.x, p.y, p.z], i * 3);
      T.array.set([p.color.r, p.color.g, p.color.b], i * 3);
      I.array.set([Math.max(0, p.size * (1 + p.grow * t)), p.alpha * Math.min(1, (1 - t) * 3), p.shape, p.turn], i * 4);
    }
    P.needsUpdate = T.needsUpdate = I.needsUpdate = true;
  }
}
const tones = {};
const tone = (c) => (tones[c] ||= new THREE.Color(c));

// The colours and shapes each element scatters
export const DUST = {
  fire:   { colors: ['#ff6a1f', '#ffb020', '#e8321a', '#ffe27a'], o: { shape: GLOW, pull: -3, size: 0.3, life: 0.45 } },
  water:  { colors: ['#2b95f0', '#8fd0ff', '#ffffff', '#1565b8'], o: { shape: GLOW, pull: 7, size: 0.2, life: 0.55 } },
  plant:  { colors: ['#3f9e3a', '#8ccf4d', '#1f6a2a', '#f48fb1'], o: { shape: LEAF, pull: 2, size: 0.28, life: 0.7, grow: -0.3 } },
  light:  { colors: ['#ffc928', '#ffffff', '#ffe58a', '#f0a400'], o: { shape: STAR, pull: 0, size: 0.32, life: 0.5 } },
  shadow: { colors: ['#3b2468', '#1a1030', '#7c55c4', '#0f0a1c'], o: { shape: SMOKE, pull: -0.6, size: 0.45, life: 0.7, grow: 0.4 } },
};
export const dust = (particles, at, element, n, extra = {}) => particles.burst(at, DUST[element].colors, n, { ...DUST[element].o, ...extra });

// ---- barrier: a ball of floating hexagons ----
export function hexShell(radius) {
  const tri = new THREE.IcosahedronGeometry(1, 3).attributes.position, cells = new Map(), v = new THREE.Vector3();
  for (let i = 0; i < tri.count; i += 3) {
    const mid = new THREE.Vector3(), ks = [];
    for (let j = 0; j < 3; j++) { v.fromBufferAttribute(tri, i + j); mid.add(v); const k = v.toArray().map((x) => Math.round(x * 1e3)).join(); ks.push(k); if (!cells.has(k)) cells.set(k, { at: v.clone(), mids: [] }); }
    mid.normalize();
    for (const k of ks) cells.get(k).mids.push(mid);
  }
  const face = [], line = [];
  for (const { at, mids } of cells.values()) {
    const x = new THREE.Vector3(0.3, 1, 0.2).cross(at).normalize(), y = at.clone().cross(x);
    const ps = mids.map((m) => ({ p: at.clone().lerp(m, 0.9), a: Math.atan2(m.dot(y), m.dot(x)) })).sort((a, b) => a.a - b.a);
    ps.forEach(({ p }, i) => { const q = ps[(i + 1) % ps.length].p; face.push(...at.toArray(), ...p.toArray(), ...q.toArray()); line.push(...p.toArray(), ...q.toArray()); });
  }
  const geo = (a) => new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(a, 3)).scale(radius, radius, radius);
  const g = new THREE.Group();
  g.add(new THREE.Mesh(geo(face), basic()), new THREE.LineSegments(geo(line), new THREE.LineBasicMaterial({ transparent: true })));
  return g;
}

// ---- solid pieces ----
export function tube(color, r, len, opacity = 0.75, r2 = r) {
  return new THREE.Mesh(new THREE.CylinderGeometry(r2, r, len, 16, 1, true), basic({ color, opacity }));
}

// What flies through the air. It points along +z.
export function boltBody(element, size) {
  const g = new THREE.Group(), { color, dark } = ELEMENTS[element];
  const put = (geo, c, opacity = 1) => { const m = new THREE.Mesh(geo, basic({ color: c, opacity, depthWrite: opacity === 1 })); g.add(m); return m; };
  if (element === 'light') {
    put(new THREE.CylinderGeometry(0.28, 0.28, 7, 8).rotateX(Math.PI / 2), '#ffffff');
    put(new THREE.CylinderGeometry(0.02, 0.75, 9, 8).rotateX(Math.PI / 2), color, 0.6);
  } else if (element === 'plant') {
    put(new THREE.ConeGeometry(0.75, 3.6, 7).rotateX(Math.PI / 2), color);
    for (const a of [0, 2.1, 4.2]) put(new THREE.ConeGeometry(0.3, 1.6, 5).rotateX(-2.2).translate(0, 0.7, -0.9).rotateZ(a), dark);
  } else {
    put(new THREE.IcosahedronGeometry(0.62, 2), { fire: '#fff0a8', water: '#e3f5ff', shadow: '#0b0616' }[element]);
    put(new THREE.IcosahedronGeometry(1.05, element === 'fire' ? 1 : 3), color, element === 'water' ? 0.5 : 0.6);
  }
  g.scale.setScalar(size);
  return g;
}

// One slice of a wave, curling towards +z, 1 high
const curl = new THREE.Shape();
curl.moveTo(-1.5, 0); curl.bezierCurveTo(-0.9, 0.1, -0.75, 1, 0.1, 1); curl.bezierCurveTo(0.6, 1, 0.8, 0.72, 0.62, 0.55);
curl.bezierCurveTo(0.5, 0.75, 0.1, 0.72, 0.1, 0.4); curl.bezierCurveTo(0.1, 0.2, 0.3, 0.05, 0.6, 0); curl.closePath();
const foam = new THREE.Shape();
foam.moveTo(-0.85, 0.66); foam.bezierCurveTo(-0.45, 1.16, 0.65, 1.14, 0.8, 0.68); foam.bezierCurveTo(0.84, 0.5, 0.66, 0.42, 0.56, 0.52); foam.bezierCurveTo(0.6, 0.8, 0, 1.02, -0.85, 0.66);
export function waveSlice(width, height, shade) {
  const g = new THREE.Group(), deep = new THREE.Color('#0d4f9c'), mid = new THREE.Color('#2f97ee').lerp(new THREE.Color('#8fd0ff'), Math.max(0, shade)), top = new THREE.Color('#f4fbff'), c = new THREE.Color();
  for (const [shape, w] of [[curl, width], [foam, width * 1.02]]) {
    const geo = new THREE.ExtrudeGeometry(shape, { depth: w, bevelEnabled: false, curveSegments: 14 }).translate(0, 0, -w / 2).rotateY(-Math.PI / 2), p = geo.attributes.position, colors = [];
    for (let i = 0; i < p.count; i++) { // deep blue at the foot, white at the crest
      const y = p.getY(i);
      if (shape === foam) c.copy(top); else if (y < 0.5) c.copy(deep).lerp(mid, y / 0.5); else c.copy(mid).lerp(top, Math.min(1, (y - 0.5) / 0.38 + shade * 0.4));
      colors.push(c.r, c.g, c.b);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    g.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.95 })));
  }
  g.scale.set(1, height, Math.max(0.8, height * 0.75));
  return g;
}

export function flame(h) {
  const g = new THREE.Group();
  for (const [r, k, c, order] of [[0.52, 1, '#ee4a1c', 1], [0.36, 0.72, '#ff9a1f', 2], [0.2, 0.44, '#ffec9a', 3]]) {
    const m = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [0.8, 0.06], [1, 0.25], [0.62, 0.58], [0.2, 0.85], [0, 1]].map(([x, y]) => new THREE.Vector2(x * r, y * h * k)), 9), basic({ color: c, opacity: 0.85, side: THREE.FrontSide }));
    m.renderOrder = order;
    g.add(m);
  }
  return g;
}
