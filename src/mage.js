import * as THREE from 'three';
import { ELEMENTS } from './spells.js';
import { toon } from './arena.js';

// The character model, built from simple shapes. It faces +z and is about 1.8 tall.
export class Mage {
  constructor(style = 'hat') {
    this.root = new THREE.Group();
    this.body = new THREE.Group();
    this.root.add(this.body);
    this.mat = {
      robe: toon('#888'), trim: toon('#555'), second: toon('#aaa'),
      skin: toon(style === 'hat' ? '#f3c9a5' : '#3b3550'), boot: toon('#3a2c2a'),
      eye: new THREE.MeshBasicMaterial({ color: style === 'hat' ? '#1b2036' : '#ffffff' }),
      glow: new THREE.MeshBasicMaterial({ color: '#fff' }),
      hair: toon(style === 'hat' ? '#e9e4f0' : '#2a2540'), wood: toon('#7a4f35'), gold: toon('#e3b54a'),
      cape: toon('#888', { side: THREE.DoubleSide }),
      ink: new THREE.MeshBasicMaterial({ color: '#1b2036', side: THREE.BackSide }),
    };
    // A thin dark outline: a slightly bigger copy of every part, seen from the inside
    this.mat.ink.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position + normal * 0.013;'); };
    const M = this.mat;
    const mesh = (parent, geo, mat, x = 0, y = 0, z = 0) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.castShadow = true;
      if (mat !== M.eye && mat !== M.glow && mat !== M.cape) m.add(new THREE.Mesh(geo, M.ink));
      parent.add(m);
      return m;
    };
    const lathe = (pts) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 18);
    const B = this.body;

    mesh(B, lathe([[0, 0.34], [0.43, 0.32], [0.4, 0.42], [0.27, 0.78], [0.25, 0.92], [0.3, 1.16], [0.2, 1.32], [0, 1.36]]), M.robe);
    mesh(B, lathe([[0.445, 0.31], [0.455, 0.36], [0.415, 0.44], [0.4, 0.42]]), M.second);
    mesh(B, new THREE.CylinderGeometry(0.275, 0.285, 0.09, 18), M.trim, 0, 0.84);
    mesh(B, new THREE.OctahedronGeometry(0.075), M.glow, 0, 0.84, 0.28);
    mesh(B, lathe([[0.39, 1.04], [0.4, 1.09], [0.25, 1.34], [0.12, 1.4]]), M.second);

    // Cape, hanging from the shoulders
    this.cape = new THREE.Group();
    this.cape.position.set(0, 1.26, -0.1);
    B.add(this.cape);
    mesh(this.cape, new THREE.CylinderGeometry(0.24, 0.5, 1.02, 14, 4, true, Math.PI * 0.62, Math.PI * 0.76).translate(0, -0.5, 0.06), M.cape);
    for (const s of [-1, 1]) mesh(B, new THREE.SphereGeometry(0.055, 10, 8), M.gold, s * 0.19, 1.25, 0.2);
    mesh(B, new THREE.BoxGeometry(0.13, 0.5, 0.03), M.trim, 0, 0.56, 0.35).rotation.x = -0.28;

    this.head = new THREE.Group();
    this.head.position.y = 1.36;
    B.add(this.head);
    mesh(this.head, new THREE.SphereGeometry(0.215, 20, 14), M.skin, 0, 0.17);
    for (const s of [-1, 1]) {
      const e = mesh(this.head, new THREE.SphereGeometry(0.033, 8, 8), M.eye, s * 0.08, 0.19, 0.19);
      e.scale.y = style === 'hat' ? 1.6 : 0.8;
    }
    if (style === 'hat') {
      mesh(this.head, new THREE.SphereGeometry(0.235, 18, 14), M.hair, 0, 0.19, -0.045);
      for (const s of [-1, 1]) {
        const lock = mesh(this.head, new THREE.ConeGeometry(0.065, 0.36, 8), M.hair, s * 0.19, 0.03, 0.06);
        lock.rotation.x = Math.PI;
        const ear = mesh(this.head, new THREE.SphereGeometry(0.022, 8, 6), M.gold, s * 0.215, -0.1, 0.09);
        ear.scale.y = 1.8;
      }
      mesh(this.head, lathe([[0, 0.3], [0.44, 0.27], [0.45, 0.3], [0.23, 0.35], [0.2, 0.36]]), M.robe);
      mesh(this.head, new THREE.CylinderGeometry(0.2, 0.225, 0.08, 18), M.second, 0, 0.37);
      mesh(this.head, new THREE.CylinderGeometry(0.11, 0.2, 0.24, 14), M.robe, 0, 0.52, -0.01);
      const tip = mesh(this.head, new THREE.ConeGeometry(0.115, 0.32, 14), M.robe, 0, 0.75, -0.07);
      tip.rotation.x = -0.5;
    } else {
      const hood = mesh(this.head, new THREE.SphereGeometry(0.29, 20, 14, 0, Math.PI * 2, 0, 1.9), M.robe, 0, 0.2, -0.06);
      hood.rotation.x = -0.5;
      const tip = mesh(this.head, new THREE.ConeGeometry(0.15, 0.36, 12), M.robe, 0, 0.42, -0.24);
      tip.rotation.x = -1;
      for (const s of [-1, 1]) {
        const h = mesh(this.head, new THREE.ConeGeometry(0.055, 0.28, 8), M.second, s * 0.21, 0.46, 0.02);
        h.rotation.z = -s * 0.45;
      }
    }

    const limb = (x, y) => { const g = new THREE.Group(); g.position.set(x, y, 0); B.add(g); return g; };
    this.armL = limb(0.29, 1.2); this.armR = limb(-0.29, 1.2);
    this.legL = limb(0.13, 0.5); this.legR = limb(-0.13, 0.5);
    for (const a of [this.armL, this.armR]) {
      mesh(a, new THREE.CylinderGeometry(0.075, 0.135, 0.44, 12), M.robe, 0, -0.2);
      mesh(a, new THREE.CylinderGeometry(0.138, 0.142, 0.06, 12), M.trim, 0, -0.42);
      mesh(a, new THREE.SphereGeometry(0.08, 12, 10), M.skin, 0, -0.5);
    }
    // Staff in the right hand, with the glowing stone on top
    this.staff = new THREE.Group();
    this.staff.position.set(0, -0.5, 0.05);
    this.armR.add(this.staff);
    mesh(this.staff, new THREE.CylinderGeometry(0.026, 0.032, 1.55, 8), M.wood, 0, 0.18);
    mesh(this.staff, new THREE.TorusGeometry(0.15, 0.028, 8, 20, Math.PI * 1.5).rotateZ(-Math.PI * 0.25), M.gold, 0, 1.12);
    mesh(this.staff, new THREE.CylinderGeometry(0.05, 0.035, 0.09, 8), M.gold, 0, 0.95);
    this.orb = mesh(this.staff, new THREE.OctahedronGeometry(0.085, 1), M.glow, 0, 1.12);
    this.orb.castShadow = false;
    for (const l of [this.legL, this.legR]) {
      mesh(l, new THREE.CylinderGeometry(0.075, 0.075, 0.4, 10), M.trim, 0, -0.2);
      mesh(l, new THREE.BoxGeometry(0.16, 0.13, 0.28), M.boot, 0, -0.435, 0.05);
    }
    this.walk = 0; this.stride = 0; this.lean = 0; this.fall = 0;
  }

  setElements(els) {
    const a = ELEMENTS[els[0]] || { color: '#8b97a8', dark: '#4e5968' }, b = ELEMENTS[els[1]] || { color: '#fff7e6' };
    this.mat.robe.color.set(a.color);
    this.mat.trim.color.set(a.dark);
    this.mat.second.color.set(b.color);
    this.mat.cape.color.set(els[1] ? b.dark : a.dark);
    this.mat.glow.color.set(a.color).lerp(new THREE.Color('#fff'), 0.45);
  }

  handPosition(out) { return this.orb.getWorldPosition(out); }

  hit(on) { for (const k of ['robe', 'second', 'cape']) this.mat[k].emissive.setScalar(on ? 0.6 : 0); }

  // move: speed over the ground, cast: { pose, k } with k from 0 (start) to 1 (released) and back
  animate(dt, { speed = 0, air = false, pose = null, k = 0, color = null, dead = false, time = 0 }) {
    const ease = (v, to, rate) => v + (to - v) * Math.min(1, dt * rate);
    this.stride = ease(this.stride, Math.min(1, speed / 5), 10);
    this.walk += dt * (5 + speed * 1.1);
    const s = Math.sin(this.walk) * this.stride;
    this.legL.rotation.x = air ? -0.6 : s * 0.85;
    this.legR.rotation.x = air ? 0.4 : -s * 0.85;
    this.body.position.y = Math.abs(Math.cos(this.walk)) * 0.07 * this.stride + Math.sin(time * 2) * 0.012;
    const t = { lx: -s * 0.6, rx: s * 0.6, lz: 0.22, rz: -0.22, twist: 0, lean: 0.12 * this.stride };
    const mix = (key, v) => { t[key] += (v - t[key]) * k; };
    if (pose === 'weak') { mix('rx', -1.6); mix('rz', 0); mix('twist', 0.35); }
    if (pose === 'medium') { mix('rx', -1.6); mix('lx', -1.6); mix('rz', 0.25); mix('lz', -0.25); mix('lean', 0.22); }
    if (pose === 'strong') { mix('rx', -2.9); mix('lx', -2.9); mix('lean', -0.18); }
    if (pose === 'curse') { mix('rx', -1.5); mix('rz', -1.1 + k * 1.3); mix('twist', 0.6); }
    if (pose === 'power') { mix('rz', -2.4); mix('lz', 2.4); mix('lean', -0.12); }
    if (pose === 'barrier') { mix('rx', -1.35); mix('lx', -1.35); mix('rz', -0.6); mix('lz', 0.6); }
    const r = 28;
    this.armL.rotation.x = ease(this.armL.rotation.x, t.lx, r); this.armR.rotation.x = ease(this.armR.rotation.x, t.rx, r);
    this.armL.rotation.z = ease(this.armL.rotation.z, t.lz, r); this.armR.rotation.z = ease(this.armR.rotation.z, t.rz, r);
    // Upright while walking, tipped forward while casting
    this.staff.rotation.x = -this.armR.rotation.x + (pose && pose !== 'power' ? k * 1.05 : 0.08);
    this.staff.rotation.z = -this.armR.rotation.z * 0.8;
    this.cape.rotation.x = ease(this.cape.rotation.x, 0.06 + this.stride * 0.5 + (air ? 0.35 : 0) + Math.sin(time * 3) * 0.03 + Math.abs(s) * 0.06, 9);
    this.body.rotation.y = ease(this.body.rotation.y, t.twist, r);
    this.fall = ease(this.fall, dead ? 1 : 0, 5);
    this.body.rotation.x = t.lean - this.fall * 1.5;
    this.body.position.y += this.fall * 0.2;
    if (color) this.orb.material.color.set(color);
    this.orb.scale.setScalar(0.7 + k * 1.3 + Math.sin(time * 6) * 0.08);
  }
}
