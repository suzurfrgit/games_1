import * as THREE from 'three';
import { SPELLS, ELEMENTS, RULES } from './spells.js';
import { floorAt, pushOut, solidAt, trace } from './arena.js';
import { Mage } from './mage.js';

const UP = new THREE.Vector3(0, 1, 0);
const clamp = THREE.MathUtils.clamp;

export class Fighter {
  constructor(style, name) {
    this.name = name;
    this.mage = new Mage(style);
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.wish = new THREE.Vector3(); // direction it wants to walk in
    this.aim = new THREE.Vector3();  // point in the world it is aiming at
    this.loadout = [];
    this.elements = ['fire'];
    this.reset(0, 0, 0);
  }

  reset(x, z, yaw) {
    this.pos.set(x, 0, z);
    this.vel.set(0, 0, 0);
    this.wish.set(0, 0, 0);
    this.yaw = yaw; this.vy = 0; this.ground = true;
    this.hp = RULES.health; this.mana = RULES.mana;
    this.effects = {}; this.barrier = null; this.casting = null; this.recover = 0; this.lastPose = null;
    this.cooldowns = Array(RULES.slots).fill(0);
    this.dash = 0; this.dashWait = 0; this.dashDir = new THREE.Vector3();
  }

  has(id) { return this.effects[id] > 0; }
  factor(id) { return this.has(id) ? SPELLS[id].factor : 1; }
  get speed() { return RULES.speed * this.factor('slow') * this.factor('haste') * (this.casting ? 0.6 : 1); }
  get damageFactor() { return this.factor('weaken') * this.factor('power'); }
  get chest() { return this.pos.clone().setY(this.pos.y + 1.1); }

  touches(p, r) {
    return p.y > this.pos.y - r && p.y < this.pos.y + 1.95 + r && Math.hypot(p.x - this.pos.x, p.z - this.pos.z) < 0.45 + r;
  }

  canCast(i) {
    const s = this.loadout[i];
    return !!s && !this.casting && this.cooldowns[i] <= 0 && this.mana >= SPELLS[s.id].cost;
  }

  cast(i) {
    if (!this.canCast(i)) return false;
    const s = this.loadout[i], spell = SPELLS[s.id];
    this.mana -= spell.cost;
    this.cooldowns[i] = spell.cooldown;
    this.casting = { ...s, spell, t: 0 };
    return true;
  }

  jump() { if (this.ground) { this.vy = RULES.jump; this.ground = false; } }

  tryDash() {
    if (this.dashWait > 0) return false;
    this.dashDir.copy(this.wish);
    if (this.dashDir.lengthSq() < 0.01) this.dashDir.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    this.dashDir.normalize();
    this.dash = RULES.dashTime; this.dashWait = RULES.dashCooldown;
    return true;
  }
}

export class Duel {
  constructor(scene, player, enemy) {
    this.scene = scene;
    this.fighters = [player, enemy];
    this.bolts = []; this.areas = []; this.fx = [];
    this.time = 0; this.over = null; this.running = false;
    this.onHit = () => {};
    for (const f of this.fighters) {
      scene.add(f.mage.root);
      const m = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.25, depthWrite: false });
      f.shell = new THREE.Mesh(new THREE.IcosahedronGeometry(1.25, 2), m);
      f.shellLines = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(1.27, 1)), new THREE.LineBasicMaterial({ transparent: true }));
      f.shell.add(f.shellLines);
      scene.add(f.shell);
      f.rings = {};
      for (const [id, color] of Object.entries(AURA)) {
        const r = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.035, 6, 32), new THREE.MeshBasicMaterial({ color }));
        r.rotation.x = Math.PI / 2;
        r.visible = false;
        scene.add(r);
        f.rings[id] = r;
      }
    }
  }

  foe(f) { return this.fighters[f === this.fighters[0] ? 1 : 0]; }

  clear() {
    for (const b of this.bolts) if (b.mark) this.drop(b.mark);
    for (const l of [this.bolts, this.areas, this.fx]) { for (const o of l) this.drop(o.obj); l.length = 0; }
    this.over = null; this.time = 0;
  }
  drop(obj) {
    this.scene.remove(obj);
    obj.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
  }

  // ---- rules, stepped in small fixed slices ----
  step(dt) {
    this.time += dt;
    for (const f of this.fighters) this.stepFighter(f, dt);
    const [a, b] = this.fighters;
    const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, d = Math.hypot(dx, dz) || 0.01;
    if (d < 0.9 && Math.abs(a.pos.y - b.pos.y) < 1.8) {
      const p = (0.9 - d) / 2 / d;
      a.pos.x -= dx * p; a.pos.z -= dz * p; b.pos.x += dx * p; b.pos.z += dz * p;
    }
    for (const l of [this.bolts, this.areas]) {
      const step = l === this.bolts ? this.stepBolt : this.stepArea;
      for (let i = l.length - 1; i >= 0; i--) if (step.call(this, l[i], dt)) { this.drop(l[i].obj); l.splice(i, 1); }
    }
  }

  stepFighter(f, dt) {
    if (f.hp <= 0) { f.wish.set(0, 0, 0); f.casting = null; }
    for (const id in f.effects) f.effects[id] = Math.max(0, f.effects[id] - dt);
    if (f.has('heal') && f.hp > 0) f.hp = Math.min(RULES.health, f.hp + SPELLS.heal.perSecond * dt);
    f.mana = Math.min(RULES.mana, f.mana + RULES.manaRegen * f.factor('drain') * dt);
    f.cooldowns = f.cooldowns.map((c) => Math.max(0, c - dt));
    f.dashWait = Math.max(0, f.dashWait - dt);
    f.recover = Math.max(0, f.recover - dt);
    if (f.barrier && (f.barrier.time -= dt) <= 0) f.barrier = null;

    const want = f.wish.clone();
    if (want.lengthSq() > 1) want.normalize();
    want.multiplyScalar(f.speed);
    if (f.dash > 0) { f.dash -= dt; f.vel.copy(f.dashDir).multiplyScalar(RULES.dashSpeed * f.factor('slow')); }
    else f.vel.lerp(want, Math.min(1, dt * (f.ground ? 14 : 5)));
    f.pos.addScaledVector(f.vel, dt);
    pushOut(f.pos, 0.45);
    f.vy -= RULES.gravity * dt;
    f.pos.y += f.vy * dt;
    const floor = floorAt(f.pos.x, f.pos.z, f.pos.y);
    f.ground = f.pos.y <= floor + 0.001;
    if (f.ground) { f.pos.y = floor; f.vy = 0; }

    if (f.casting && (f.casting.t += dt) >= f.casting.spell.cast) {
      const c = f.casting;
      f.casting = null; f.recover = 0.28; f.lastPose = poseOf(c); f.lastColor = ELEMENTS[c.element].color;
      this.release(f, c);
    }
  }

  release(f, { id, element, spell }) {
    const color = ELEMENTS[element].color;
    if (spell.shape === 'self') {
      if (spell.type === 'barrier') f.barrier = { left: spell.blocks, max: spell.blocks, time: spell.lasts, color };
      else f.effects[id] = spell.lasts;
      this.ringFx(f.pos.clone().setY(f.pos.y + 0.08), color, 0.4, 2, 0.45);
      this.sparks(f.chest, color, 10);
      return;
    }
    const foe = this.foe(f);
    if (spell.shape === 'area') {
      const at = f.aim.clone().sub(f.pos).setY(0);
      at.clampLength(0, 30).add(f.pos);
      const d = Math.hypot(at.x, at.z);
      if (d > 23) at.multiplyScalar(23 / d);
      at.y = 0.04;
      const obj = circle(color, spell.radius);
      const line = tube(color, 0.04, 16);
      line.position.y = 8;
      obj.add(line);
      obj.position.copy(at);
      this.scene.add(obj);
      this.areas.push({ obj, owner: f, foe, spell, id, color, pos: at, t: 0, damage: spell.damage * f.damageFactor });
      return;
    }
    // Leave from the chest line, so that hands never poke through a wall
    const dir = f.aim.clone().sub(f.chest).normalize();
    const from = f.chest.addScaledVector(dir, 0.5);
    const obj = new THREE.Group();
    const geo = { fire: new THREE.IcosahedronGeometry(1), water: new THREE.SphereGeometry(1, 14, 10), plant: new THREE.TetrahedronGeometry(1.3), light: new THREE.OctahedronGeometry(1.2), shadow: new THREE.DodecahedronGeometry(1) }[element];
    const ball = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color }));
    ball.scale.setScalar(spell.size);
    obj.add(ball);
    if (spell.type === 'curse') {
      const r = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.035, 6, 24), new THREE.MeshBasicMaterial({ color }));
      obj.add(r);
    }
    const trail = tube(color, spell.size * 0.4, 1);
    trail.geometry.rotateX(Math.PI / 2).translate(0, 0, -0.5);
    obj.add(trail);
    obj.position.copy(from);
    obj.lookAt(from.clone().add(dir));
    this.scene.add(obj);
    const bolt = { obj, ball, trail, owner: f, foe, spell, id, color, pos: from, dir, gone: 0, damage: (spell.damage || 0) * f.damageFactor };
    if (spell.splash) {
      const end = trace(from, dir, 45, foe);
      if (end.hit) {
        bolt.mark = circle(color, spell.splash);
        bolt.mark.position.copy(end.point).setY(Math.max(0.04, floorAt(end.point.x, end.point.z, end.point.y + 0.3) + 0.04));
        this.scene.add(bolt.mark);
      }
    }
    this.bolts.push(bolt);
  }

  stepBolt(b, dt) {
    let left = b.spell.speed * dt;
    while (left > 0) {
      const s = Math.min(0.2, left);
      left -= s;
      b.gone += s;
      b.pos.addScaledVector(b.dir, s);
      const hit = b.foe.hp > 0 && b.foe.touches(b.pos, b.spell.size);
      if (hit || solidAt(b.pos) || b.gone > 60) {
        if (b.mark) this.drop(b.mark);
        if (b.gone > 60) return true;
        this.sparks(b.pos, b.color, b.spell.splash ? 18 : 8);
        if (b.spell.splash) this.ringFx(b.pos.clone(), b.color, 0.3, b.spell.splash, 0.3);
        if (b.spell.type === 'curse') { if (hit) this.curse(b); }
        else if (hit) this.damage(b.foe, b.damage, b.owner);
        else if (b.spell.splash && b.foe.chest.distanceTo(b.pos) < b.spell.splash) this.damage(b.foe, b.damage * 0.6, b.owner);
        return true;
      }
    }
    b.obj.position.copy(b.pos);
    b.ball.rotation.x += dt * 9; b.ball.rotation.y += dt * 7;
    b.trail.scale.z = Math.min(b.gone, b.spell.speed * 0.09);
    return false;
  }

  stepArea(a, dt) {
    a.t += dt;
    const k = a.t / a.spell.delay;
    a.obj.userData.fill.scale.setScalar(clamp(k, 0.01, 1));
    if (k < 1) return false;
    const beam = tube(a.color, a.spell.radius * 0.8, 18);
    beam.position.copy(a.pos).setY(9);
    this.addFx(beam, 0.35, (o, t) => { o.scale.set(1 - t, 1, 1 - t); o.material.opacity = 0.8 * (1 - t); });
    this.ringFx(a.pos.clone().setY(0.1), a.color, 1, a.spell.radius * 1.3, 0.4);
    this.sparks(a.pos.clone().setY(0.5), a.color, 30);
    const f = a.foe;
    if (Math.hypot(f.pos.x - a.pos.x, f.pos.z - a.pos.z) < a.spell.radius + 0.3) this.damage(f, a.damage, a.owner);
    return true;
  }

  curse(b) {
    b.foe.effects[b.id] = b.spell.lasts;
    this.onHit({ target: b.foe, label: b.spell.name, color: b.color });
  }

  // A barrier soaks up damage until it breaks. Whatever is left over goes through.
  damage(f, amount, by) {
    if (f.hp <= 0 || this.over) return;
    let blocked = 0;
    if (f.barrier) {
      blocked = Math.min(f.barrier.left, amount);
      f.barrier.left -= blocked;
      if (f.barrier.left <= 0.01) { this.sparks(f.chest, f.barrier.color, 24); f.barrier = null; }
    }
    const through = amount - blocked;
    f.hp = Math.max(0, f.hp - through);
    f.flash = 0.15;
    if (blocked) this.onHit({ target: f, label: `Blocked ${Math.round(blocked)}`, blocked: true });
    if (through > 0.4) this.onHit({ target: f, label: String(Math.round(through)), amount: through });
    if (f.hp <= 0) this.over = by;
  }

  // ---- looks ----
  addFx(obj, life, update) { this.scene.add(obj); this.fx.push({ obj, life, t: 0, update }); }
  ringFx(pos, color, from, to, life) {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 40), new THREE.MeshBasicMaterial({ color, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
    m.rotation.x = -Math.PI / 2;
    m.position.copy(pos);
    this.addFx(m, life, (o, t) => { o.scale.setScalar(from + (to - from) * t); o.material.opacity = 1 - t; });
  }
  sparks(pos, color, n) {
    const g = new THREE.Group(), v = [];
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.05 + Math.random() * 0.08), new THREE.MeshBasicMaterial({ color }));
      v.push(new THREE.Vector3().randomDirection().multiplyScalar(2 + Math.random() * 3));
      g.add(m);
    }
    g.position.copy(pos);
    this.addFx(g, 0.5, (o, t) => o.children.forEach((c, i) => { c.position.copy(v[i]).multiplyScalar(t * 0.5); c.position.y -= t * t; c.scale.setScalar(1 - t); }));
  }

  draw(dt, time) {
    for (let i = this.fx.length - 1; i >= 0; i--) {
      const e = this.fx[i];
      e.t += dt / e.life;
      if (e.t >= 1) { this.drop(e.obj); this.fx.splice(i, 1); } else e.update(e.obj, e.t);
    }
    for (const f of this.fighters) {
      f.mage.root.position.copy(f.pos);
      f.mage.root.rotation.y = f.yaw;
      const c = f.casting;
      f.mage.animate(dt, {
        speed: Math.hypot(f.vel.x, f.vel.z), air: !f.ground, time, dead: f.hp <= 0,
        pose: c ? poseOf(c) : f.recover > 0 ? f.lastPose : null,
        k: c ? Math.min(1, c.t / c.spell.cast + 0.2) : f.recover / 0.28,
        color: c ? ELEMENTS[c.element].color : null,
      });
      f.flash = Math.max(0, (f.flash || 0) - dt);
      f.mage.mat.robe.emissive.setScalar(f.flash > 0 ? 0.6 : 0);
      f.shell.visible = !!f.barrier;
      if (f.barrier) {
        f.shell.position.copy(f.pos).setY(f.pos.y + 0.95);
        f.shell.rotation.y = time * 0.6;
        f.shell.material.color.set(f.barrier.color);
        f.shellLines.material.color.set(f.barrier.color);
        f.shell.material.opacity = 0.1 + 0.25 * (f.barrier.left / f.barrier.max);
      }
      let n = 0;
      for (const id in f.rings) {
        const r = f.rings[id];
        r.visible = f.has(id);
        if (r.visible) r.position.set(f.pos.x, f.pos.y + 0.1 + n++ * 0.2 + Math.sin(time * 4 + n) * 0.04, f.pos.z);
      }
    }
  }
}

export const AURA = { slow: '#2b7fd0', blind: '#2a1c4a', drain: '#d2451e', weaken: '#7a5bb0', heal: '#35b34a', power: '#ff7a2e', haste: '#ffd23e' };

const poseOf = (c) => (c.spell.type === 'attack' ? c.id : c.spell.type);

function tube(color, r, len) {
  return new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 12, 1, true), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.75, side: THREE.DoubleSide, depthWrite: false }));
}

// The marked circle that shows where an attack is going to land
function circle(color, r) {
  const g = new THREE.Group();
  const flat = (geo, opacity) => {
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false }));
    m.rotation.x = -Math.PI / 2;
    g.add(m);
    return m;
  };
  flat(new THREE.RingGeometry(r - 0.14, r, 48), 0.95);
  flat(new THREE.CircleGeometry(r, 48), 0.16);
  g.userData.fill = flat(new THREE.CircleGeometry(r, 48), 0.35);
  g.userData.fill.scale.setScalar(0.01);
  g.userData.fill.position.y = 0.01;
  return g;
}
