import * as THREE from 'three';
import { SPELLS, ELEMENTS, RULES, BURN, spellOf } from './spells.js';
import { RADIUS, floorAt, pushOut, solidAt, trace } from './arena.js';
import { Mage } from './mage.js';
import { Particles, magicCircle, spin, fade, dye, dust, hexShell, tube, boltBody, waveSlice, flame, STAR, LEAF, SMOKE } from './fx.js';

const clamp = THREE.MathUtils.clamp;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export class Fighter {
  constructor(style, name) {
    this.name = name;
    this.mage = new Mage(style);
    this.pos = V(); this.vel = V(); this.push = V();
    this.wish = V(); // direction it wants to walk in
    this.aim = V();  // point in the world it is aiming at
    this.loadout = [];
    this.elements = ['fire'];
    this.reset(0, 0, 0);
  }

  reset(x, z, yaw) {
    this.pos.set(x, 0, z);
    for (const v of [this.vel, this.push, this.wish]) v.set(0, 0, 0);
    this.yaw = yaw; this.vy = 0; this.ground = true;
    this.hp = RULES.health; this.mana = RULES.mana;
    this.effects = {}; this.info = {}; // seconds left, and the spell that caused it
    this.barrier = null; this.casting = null; this.recover = 0; this.lastPose = null;
    this.cooldowns = Array(RULES.slots).fill(0);
    this.dash = 0; this.dashWait = 0; this.dashDir = V();
  }

  has(id) { return this.effects[id] > 0; }
  factor(id) { return this.has(id) ? SPELLS[id].factor : 1; }
  // The two speed-ups don't add together, the better one counts
  get speed() { return this.has('bind') ? 0 : RULES.speed * this.factor('slow') * Math.max(this.factor('haste'), this.factor('sprint')) * (this.casting ? 0.6 : 1); }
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
    const s = this.loadout[i], spell = spellOf(s.id, s.element);
    this.mana -= spell.cost;
    this.cooldowns[i] = spell.cooldown + spell.cast;
    this.casting = { ...s, spell, t: 0 };
    return true;
  }

  jump() { if (this.ground && !this.has('bind')) { this.vy = RULES.jump; this.ground = false; } }

  tryDash() {
    if (this.dashWait > 0 || this.has('bind')) return false;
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
    this.particles = new Particles(scene);
    this.bolts = []; this.areas = []; this.waves = []; this.walls = []; this.fx = [];
    this.time = 0; this.over = null; this.shake = 0;
    this.onHit = () => {};
    for (const f of this.fighters) {
      scene.add(f.mage.root);
      f.shell = hexShell(1.3);
      f.shell.renderOrder = 2;
      // Up to three circles stacked in front of the hands, and one under the feet
      f.circles = [0, 1, 2].map(() => magicCircle('fire'));
      f.feet = magicCircle('fire');
      f.feet.rotation.x = -Math.PI / 2;
      f.cage = new THREE.Group();
      for (const [y, tilt] of [[0.35, 0.25], [0.8, -0.3], [1.2, 0.2]]) {
        const r = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.055, 6, 26), new THREE.MeshBasicMaterial());
        r.position.y = y; r.rotation.set(Math.PI / 2 + tilt, tilt, 0);
        f.cage.add(r);
      }
      scene.add(f.shell, f.feet, f.cage, ...f.circles);
      f.glow = 0; f.feetGlow = 0; f.shellHit = 0;
    }
  }

  foe(f) { return this.fighters[f === this.fighters[0] ? 1 : 0]; }

  clear() {
    for (const b of this.bolts) if (b.mark) this.drop(b.mark);
    for (const l of [this.bolts, this.areas, this.waves, this.walls, this.fx]) { for (const o of l) this.drop(o.obj); l.length = 0; }
    this.particles.clear();
    for (const f of this.fighters) f.glow = f.feetGlow = 0;
    this.over = null; this.time = 0; this.shake = 0;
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
    for (const [l, step] of [[this.bolts, this.stepBolt], [this.areas, this.stepArea], [this.waves, this.stepWave], [this.walls, this.stepWall]]) {
      for (let i = l.length - 1; i >= 0; i--) if (step.call(this, l[i], dt)) { this.drop(l[i].obj); l.splice(i, 1); }
    }
  }

  stepFighter(f, dt) {
    if (f.hp <= 0) { f.wish.set(0, 0, 0); f.casting = null; f.effects = {}; }
    for (const id in f.effects) {
      const before = f.effects[id], now = (f.effects[id] = Math.max(0, before - dt)), info = f.info[id];
      if (!before || !info) continue;
      if (id === 'burn' && Math.floor(before / BURN.every - 1e-6) > Math.floor(now / BURN.every - 1e-6)) this.damage(f, info.damage, info.by, 'fire');
      if (!now && info.spell?.endDamage) {
        this.damage(f, info.spell.endDamage * info.by.damageFactor, info.by, info.element);
        dust(this.particles, f.chest, info.element, 30, { speed: 5 });
      }
    }
    if (f.has('heal') && f.hp > 0) f.hp = Math.min(RULES.health, f.hp + (f.info.heal?.spell || SPELLS.heal).perSecond * dt);
    f.mana = Math.min(RULES.mana, f.mana + RULES.manaRegen * f.factor('drain') * f.factor('bloom') * dt);
    f.cooldowns = f.cooldowns.map((c) => Math.max(0, c - dt));
    f.dashWait = Math.max(0, f.dashWait - dt);
    f.recover = Math.max(0, f.recover - dt);
    if (f.barrier && (f.barrier.time -= dt) <= 0) f.barrier = null;

    const want = f.wish.clone();
    if (want.lengthSq() > 1) want.normalize();
    want.multiplyScalar(f.speed);
    if (f.has('bind')) { f.dash = 0; f.vel.set(0, 0, 0); }
    else if (f.dash > 0) { f.dash -= dt; f.vel.copy(f.dashDir).multiplyScalar(RULES.dashSpeed * f.factor('slow')); }
    else f.vel.lerp(want, Math.min(1, dt * (f.ground ? 14 : 5)));
    f.pos.addScaledVector(f.vel, dt).addScaledVector(f.push, dt);
    f.push.multiplyScalar(Math.exp(-6 * dt));
    pushOut(f.pos, 0.45);
    f.vy -= RULES.gravity * dt;
    f.pos.y += f.vy * dt;
    const floor = floorAt(f.pos.x, f.pos.z, f.pos.y);
    f.ground = f.pos.y <= floor + 0.001;
    if (f.ground) { f.pos.y = floor; f.vy = 0; }

    if (f.casting && (f.casting.t += dt) >= f.casting.spell.cast) {
      const c = f.casting;
      f.casting = null; f.recover = 0.28; f.lastPose = poseOf(c);
      this.release(f, c);
    }
  }

  // The magic circle is finished and the spell comes out
  release(f, { id, element, spell }) {
    const color = ELEMENTS[element].color, foe = this.foe(f);
    const base = { owner: f, foe, spell, id, element, color, t: 0, damage: (spell.damage || 0) * f.damageFactor };
    if (spell.shape === 'self') {
      if (spell.type === 'barrier') f.barrier = { left: spell.blocks, max: spell.blocks, time: spell.lasts, color, element };
      else this.apply(f, id, spell, element, f);
      this.shock(f.pos.clone().setY(f.pos.y + 0.08), element, 0.5, 2.4, 0.5);
      dust(this.particles, f.chest, element, 26, { to: V(0, 1.2, 0), speed: 3 });
      return;
    }
    const ahead = f.aim.clone().sub(f.pos).setY(0);
    if (ahead.length() < 0.8) ahead.set(Math.sin(f.yaw), 0, Math.cos(f.yaw));
    const way = ahead.clone().normalize();
    if (spell.shape === 'area') {
      const at = ahead.clampLength(0, 30).add(f.pos).setY(0);
      at.clampLength(0, RADIUS - 1).setY(0.05);
      const obj = new THREE.Group();
      const ground = magicCircle(element), sky = magicCircle(element), small = magicCircle(element);
      ground.rotation.x = -Math.PI / 2; ground.scale.setScalar(spell.radius);
      sky.rotation.x = small.rotation.x = Math.PI / 2;
      sky.position.y = 9; sky.scale.setScalar(spell.radius * 1.15);
      small.position.y = 7.6; small.scale.setScalar(spell.radius * 0.6);
      const edge = new THREE.Mesh(new THREE.RingGeometry(spell.radius - 0.12, spell.radius, 56).rotateX(-Math.PI / 2), flat(color, 1));
      const fill = new THREE.Mesh(new THREE.CircleGeometry(spell.radius, 48).rotateX(-Math.PI / 2), flat(color, 0.3));
      fill.position.y = 0.02;
      obj.add(ground, sky, small, edge, fill);
      obj.position.copy(at);
      this.scene.add(obj);
      this.areas.push({ ...base, obj, rings: [ground, sky, small], fill, pos: at });
    } else if (spell.shape === 'wave') this.makeWave(f, base, way);
    else if (spell.shape === 'wall') this.makeWall(f, base, ahead, way);
    else this.makeBolt(f, base);
  }

  apply(f, id, spell, element, by) {
    f.effects[id] = spell.lasts;
    f.info[id] = { spell, element, by };
  }

  // ---- bolts ----
  makeBolt(f, base) {
    const { spell, element, color, foe } = base;
    // Leave from the chest line, so that hands never poke through a wall
    const dir = f.aim.clone().sub(f.chest).normalize();
    const from = f.chest.addScaledVector(dir, 0.5);
    const obj = new THREE.Group(), body = boltBody(element, spell.size);
    obj.add(body);
    const trail = new THREE.Group();
    for (const [r, c, o] of [[1, color, 0.4], [0.45, element === 'shadow' ? '#150b28' : '#ffffff', 0.75]]) {
      const t = tube(c, 0.02, 1, o, spell.size * r);
      t.geometry.rotateX(Math.PI / 2).translate(0, 0, -0.5);
      trail.add(t);
    }
    obj.add(trail);
    let halo = null;
    if (spell.type === 'curse') { halo = magicCircle(element); halo.scale.setScalar(0.6); obj.add(halo); }
    obj.position.copy(from);
    obj.lookAt(from.clone().add(dir));
    this.scene.add(obj);
    const bolt = { ...base, obj, body, trail, halo, pos: from, dir, gone: 0 };
    if (spell.splash) {
      const end = trace(from, dir, 45, foe);
      if (end.hit) {
        bolt.mark = magicCircle(element);
        bolt.mark.rotation.x = -Math.PI / 2;
        bolt.mark.scale.setScalar(spell.splash);
        bolt.mark.position.copy(end.point).setY(Math.max(0.05, floorAt(end.point.x, end.point.z, end.point.y + 0.3) + 0.05));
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
        dust(this.particles, b.pos, b.element, b.spell.splash ? 46 : 16, { speed: b.spell.splash ? 6 : 3.5 });
        this.flash(b.pos, b.color, b.spell.splash ? 1.5 : 0.6);
        this.shock(b.pos.clone(), b.element, 0.2, b.spell.splash || 0.9, 0.35, b.dir);
        if (hit) {
          if (b.damage) this.damage(b.foe, b.damage, b.owner, b.element);
          if (b.spell.type === 'curse') { this.apply(b.foe, b.id, b.spell, b.element, b.owner); this.onHit({ target: b.foe, label: b.spell.name, color: b.color }); }
          if (b.spell.effect === 'burn') { b.foe.effects.burn = BURN.lasts; b.foe.info.burn = { by: b.owner, damage: BURN.damage * b.owner.damageFactor }; }
        } else if (b.spell.splash && b.foe.chest.distanceTo(b.pos) < b.spell.splash) this.damage(b.foe, b.damage * 0.6, b.owner, b.element);
        return true;
      }
    }
    b.obj.position.copy(b.pos);
    b.body.rotation.z += dt * 12;
    if (b.halo) spin(b.halo, dt, 6);
    if (b.mark) spin(b.mark, dt, 2);
    b.trail.scale.z = Math.min(b.gone, b.spell.speed * 0.1);
    b.puff = (b.puff || 0) + dt * (b.spell.tier === 1 ? 50 : 110);
    while (b.puff > 1) { b.puff -= 1; dust(this.particles, b.pos, b.element, 1, { speed: 0.9, size: b.spell.size * 1.3, jitter: b.spell.size }); }
    return false;
  }

  // ---- strong attack: falls from a circle in the sky ----
  stepArea(a, dt) {
    a.t += dt;
    const k = a.t / a.spell.delay, { radius } = a.spell;
    a.fill.scale.setScalar(clamp(k, 0.01, 1));
    a.rings.forEach((r, i) => spin(r, dt, 1.5 + i + k * 3));
    if (Math.random() < 0.5) { const s = Math.random() * 6.3; dust(this.particles, V(a.pos.x + Math.cos(s) * radius, 0.1, a.pos.z + Math.sin(s) * radius), a.element, 1, { to: V(0, 3, 0), pull: 0, speed: 2.5 }); }
    if (k < 1) return false;
    this.strike(a);
    const f = a.foe;
    if (Math.hypot(f.pos.x - a.pos.x, f.pos.z - a.pos.z) < radius + 0.3) this.damage(f, a.damage, a.owner, a.element);
    return true;
  }

  strike({ pos, element, color, spell: { radius } }) {
    const at = pos.clone().setY(0.4), white = element === 'shadow' ? '#0d0718' : '#ffffff';
    if (element === 'plant') {
      const g = new THREE.Group();
      for (let i = 0; i < 17; i++) {
        const a = i * 2.4, r = Math.sqrt(i / 17) * radius * 0.92, h = 3.8 - r * 0.7;
        const m = new THREE.Mesh(new THREE.ConeGeometry(0.34, h, 7).translate(0, h / 2, 0), flat(i % 3 ? color : '#1f5a26', 1));
        m.material.depthWrite = true;
        m.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
        m.rotation.set(Math.sin(a) * r * 0.16, 0, -Math.cos(a) * r * 0.16);
        g.add(m);
      }
      g.position.copy(pos);
      this.addFx(g, 0.9, (o, t) => { o.scale.y = Math.max(0.01, t < 0.12 ? t / 0.12 : t > 0.6 ? 1 - (t - 0.6) / 0.4 : 1); });
    } else {
      for (const [r, c, o] of [[0.9, color, 0.45], [0.62, color, 0.6], [0.34, white, 0.95]]) {
        const beam = tube(c, radius * r, 9.2, o);
        beam.position.copy(pos).setY(4.6);
        this.addFx(beam, 0.5, (m, t) => { const s = t < 0.15 ? t / 0.15 : 1 - ((t - 0.15) / 0.85) ** 2; m.scale.set(Math.max(0.01, s), 1, Math.max(0.01, s)); m.material.opacity = o * Math.min(1, s * 1.5); });
      }
    }
    this.flash(at, color, radius * 0.85);
    this.shock(pos.clone().setY(0.1), element, radius * 0.5, radius * 1.5, 0.6);
    dust(this.particles, at, element, 110, { to: V(0, 0.9, 0), speed: 9, size: 0.45, life: 0.8, jitter: radius });
    this.shake = Math.max(this.shake, 0.5);
  }

  // ---- waves: rise from the ground and roll the way you look ----
  makeWave(f, base, way) {
    const { width, height } = base.spell, n = Math.round(width / 0.75), w = width / n;
    const obj = new THREE.Group(), parts = [];
    for (let i = 0; i < n; i++) {
      const m = waveSlice(w * 1.04, height, Math.sin(i * 1.9) * 0.3), x = (i + 0.5) * w - width / 2;
      m.position.x = x;
      obj.add(m);
      parts.push({ m, x, tall: m.scale.y * (1 - 0.35 * Math.abs(x / width * 2) ** 3), on: true, sink: 1 });
    }
    const mark = magicCircle(base.element);
    mark.rotation.x = -Math.PI / 2; mark.position.copy(f.pos).addScaledVector(way, 1.4).setY(0.06);
    this.addFx(mark, 1.1, (o, t, d) => { o.scale.setScalar(Math.max(1.3, width * 0.42) * Math.min(1, t * 6)); spin(o, d, 3); fade(o, 1 - t * t); });
    obj.position.copy(f.pos).addScaledVector(way, 1.4).setY(0);
    obj.rotation.y = Math.atan2(way.x, way.z);
    this.scene.add(obj);
    this.waves.push({ ...base, obj, parts, pos: obj.position, dir: way, side: V(way.z, 0, -way.x), gone: 0, hit: false });
    if (base.spell.tier === 3) this.shake = Math.max(this.shake, 0.35);
  }

  stepWave(w, dt) {
    const { spell } = w;
    w.t += dt; w.gone += spell.speed * dt;
    w.pos.addScaledVector(w.dir, spell.speed * dt);
    const rise = Math.min(1, w.t / 0.25) * clamp((spell.range - w.gone) / 2.5, 0, 1), p = V(), f = w.foe;
    let alive = false;
    for (const s of w.parts) {
      p.copy(w.pos).addScaledVector(w.side, s.x).setY(Math.min(1, spell.height * 0.5));
      if (s.on && (solidAt(p) || Math.hypot(p.x, p.z) > RADIUS)) { s.on = false; dust(this.particles, p, 'water', 10, { speed: 4 }); }
      if (!s.on) s.sink = Math.max(0, s.sink - dt * 5);
      s.m.visible = s.sink > 0;
      s.m.scale.y = Math.max(0.01, s.tall * rise * s.sink * (1 + Math.sin(w.t * 9 + s.x * 1.3) * 0.06));
      if (!s.on) continue;
      alive = true;
      if (Math.random() < dt * 14) dust(this.particles, p.clone().setY(s.m.scale.y), 'water', 1, { to: w.dir.clone().setY(0.8), speed: 4, size: 0.3 });
      const dx = f.pos.x - p.x, dz = f.pos.z - p.z;
      if (!w.hit && f.hp > 0 && f.pos.y < s.m.scale.y * 0.85 && Math.abs(dx * w.side.x + dz * w.side.z) < 0.75 && Math.abs(dx * w.dir.x + dz * w.dir.z) < 0.4 + spell.height * 0.35) {
        w.hit = true;
        f.push.copy(w.dir).multiplyScalar(spell.push);
        this.damage(f, w.damage, w.owner, w.element);
        dust(this.particles, f.chest, 'water', 40, { speed: 6 });
      }
    }
    return !alive || w.gone >= spell.range;
  }

  // ---- fire wall ----
  makeWall(f, base, ahead, way) {
    const { spell } = base;
    const at = ahead.clampLength(1.5, spell.range).add(f.pos).setY(0);
    at.clampLength(0, RADIUS - 1).setY(0);
    const obj = new THREE.Group(), flames = [];
    for (let i = 0; i < 13; i++) {
      const m = flame(spell.height * (i % 2 ? 1.1 : 0.82));
      m.position.set(((i + 0.5) / 13 - 0.5) * spell.width, 0, i % 2 ? 0.16 : -0.16);
      obj.add(m); flames.push(m);
    }
    const mark = magicCircle('fire');
    mark.rotation.x = -Math.PI / 2; mark.position.y = 0.05; mark.scale.set(spell.width * 0.55, 1.5, 1);
    obj.add(mark);
    obj.position.copy(at);
    obj.rotation.y = Math.atan2(way.x, way.z);
    this.scene.add(obj);
    this.walls.push({ ...base, obj, flames, mark, pos: at, dir: way, side: V(way.z, 0, -way.x), wait: 0 });
  }

  stepWall(w, dt) {
    const { spell, foe: f } = w;
    w.t += dt; w.wait -= dt;
    const size = clamp(Math.min(w.t / 0.35, (spell.lasts - w.t) / 0.5), 0.01, 1);
    w.flames.forEach((m, i) => { m.scale.set(1, size * (1 + Math.sin(w.t * 13 + i * 2.1) * 0.16), 1); m.rotation.y += dt * 3; });
    fade(w.mark, size);
    if (Math.random() < dt * 55) dust(this.particles, w.pos.clone().addScaledVector(w.side, (Math.random() - 0.5) * spell.width).setY(Math.random() * 1.8), 'fire', 1, { to: V(0, 2, 0), speed: 2.5 });
    const dx = f.pos.x - w.pos.x, dz = f.pos.z - w.pos.z;
    if (w.t > 0.35 && w.wait <= 0 && f.pos.y < spell.height && Math.abs(dx * w.side.x + dz * w.side.z) < spell.width / 2 + 0.3 && Math.abs(dx * w.dir.x + dz * w.dir.z) < 0.75) {
      w.wait = spell.every;
      this.damage(f, w.damage, w.owner, 'fire');
      dust(this.particles, f.chest, 'fire', 12);
    }
    return w.t >= spell.lasts;
  }

  // A barrier soaks up damage until it breaks. Whatever is left over goes through.
  // An element that beats the barrier's element wears it down faster.
  damage(f, amount, by, element) {
    if (f.hp <= 0 || this.over) return;
    let through = amount;
    if (f.barrier) {
      const strong = ELEMENTS[element]?.strong === f.barrier.element, bonus = strong ? RULES.strongBonus : 1;
      const worn = Math.min(f.barrier.left, amount * bonus);
      through = amount - worn / bonus;
      f.barrier.left -= worn;
      f.shellHit = 0.25;
      const broke = f.barrier.left <= 0.01;
      this.onHit({ target: f, label: broke ? 'Barrier broken!' : `${strong ? 'Strong! ' : ''}Blocked ${Math.round(worn)}`, blocked: true });
      if (broke) { dust(this.particles, f.chest, f.barrier.element, 60, { speed: 6, jitter: 2 }); this.shock(f.chest, f.barrier.element, 1, 2.2, 0.4, V(0, 0, 1)); f.barrier = null; }
    }
    f.hp = Math.max(0, f.hp - through);
    if (through > 0.4) { f.flash = 0.12; this.onHit({ target: f, label: String(Math.round(through)), amount: through }); }
    if (f === this.fighters[0]) this.shake = Math.max(this.shake, Math.min(0.5, through / 45));
    if (f.hp <= 0) this.over = by;
  }

  // ---- looks ----
  addFx(obj, life, update) { this.scene.add(obj); this.fx.push({ obj, life, t: 0, update }); }
  // A magic circle that bursts outward. It lies on the ground unless it gets a direction to face.
  shock(pos, element, from, to, life, face = null) {
    const m = magicCircle(element);
    m.position.copy(pos);
    if (face) m.lookAt(pos.clone().sub(face)); else m.rotation.x = -Math.PI / 2;
    this.addFx(m, life, (o, t, dt) => { o.scale.setScalar(from + (to - from) * (1 - (1 - t) ** 3)); spin(o, dt, 4); fade(o, 1 - t * t); });
  }
  flash(pos, color, r) {
    for (const [k, c] of [[1, color], [0.6, '#ffffff']]) {
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r * k, 2), flat(c, 0.7));
      m.position.copy(pos);
      this.addFx(m, 0.22, (o, t) => { o.scale.setScalar(0.4 + t * 0.9); o.material.opacity = 0.7 * (1 - t); });
    }
  }

  drawCasting(f, dt) {
    const c = f.casting, tier = c ? c.spell.tier : f.lastTier || 1;
    if (c) {
      const self = c.spell.shape === 'self', k = Math.min(1, c.t / c.spell.cast), pop = 1 - (1 - k) ** 3;
      f.lastTier = tier; f.castSelf = self;
      f.grow = pop; f.glow = self ? 0 : 1; f.feetGlow = 1;
      for (const o of [...f.circles, f.feet]) dye(o, c.element);
      f.castDir = f.aim.clone().sub(f.chest).normalize();
      // Power streams in towards the circle
      const to = f.chest.addScaledVector(f.castDir, self ? 0 : 0.9), from = to.clone().add(V().randomDirection().multiplyScalar(1 + tier * 0.3));
      if (Math.random() < 0.35 * tier) dust(this.particles, from, c.element, 1, { to: to.clone().sub(from).normalize().multiplyScalar(6), spread: 0.3, speed: 4, pull: 0, life: 0.3, size: 0.2 });
    } else { f.glow = Math.max(0, f.glow - dt * 3.2); f.feetGlow = Math.max(0, f.feetGlow - dt * 2.2); f.grow = 1 + (1 - f.glow) * 0.25; }
    f.circles.forEach((o, i) => {
      o.visible = f.glow > 0 && i < tier && !!f.castDir;
      if (!o.visible) return;
      const size = [0, 0.72, 1, 1.35][tier] * [1, 0.68, 0.42][i];
      o.position.copy(f.chest).addScaledVector(f.castDir, 0.85 + i * 0.42);
      o.lookAt(o.position.clone().add(f.castDir));
      o.scale.setScalar(Math.max(0.01, size * f.grow));
      spin(o, dt, (i % 2 ? -1 : 1) * (2 + i));
      fade(o, f.glow * 0.95);
    });
    f.feet.visible = f.feetGlow > 0 && (f.castSelf || tier > 1);
    if (f.feet.visible) {
      f.feet.position.copy(f.pos).setY(f.pos.y + 0.05);
      f.feet.scale.setScalar(Math.max(0.01, (f.castSelf ? 1.1 : 0.6) + tier * 0.25) * Math.min(1, f.grow || 1));
      spin(f.feet, dt, 1.5);
      fade(f.feet, f.feetGlow * 0.9);
    }
  }

  // Small signs on a character of everything that is affecting it
  drawEffects(f, dt, time) {
    const p = this.particles, now = (rate) => Math.random() < dt * rate, low = f.pos.clone().setY(f.pos.y + 0.3), up = V(0, 2, 0);
    if (f.has('burn') && now(45)) dust(p, f.chest, 'fire', 1, { to: up, jitter: 0.8, speed: 1.8, size: 0.42 });
    if (f.has('heal') && now(26)) p.emit(low, '#35b34a', { to: up, shape: STAR, jitter: 1.1, speed: 1.6, size: 0.3, life: 0.9 });
    if (f.has('bloom') && now(9)) p.emit(low, ['#3fa7ff', '#8ccf4d'][Math.random() * 2 | 0], { to: up, shape: LEAF, jitter: 1.3, speed: 1.1, size: 0.24, life: 1.1 });
    if (f.has('power') && now(24)) p.emit(low, '#ff5a1f', { to: up, jitter: 1, speed: 2.4, size: 0.22 });
    if (f.has('sprint') && now(70)) p.emit(f.chest, ['#ffc928', '#ffffff'][Math.random() * 2 | 0], { shape: STAR, jitter: 1, speed: 0.4, size: 0.4, life: 0.6 });
    if (f.has('haste') && now(20)) p.emit(low, '#ffc928', { jitter: 0.8, speed: 0.5, size: 0.24 });
    if (f.has('slow') && now(20)) p.emit(low, '#2b7fd0', { jitter: 1.1, speed: 0.5, size: 0.3, pull: 1.5 });
    if (f.has('drain') && now(20)) p.emit(f.chest, '#3fa7ff', { to: V(0, 1, 0), jitter: 0.7, speed: 2, size: 0.18 });
    if (f.has('weaken') && now(16)) p.emit(f.chest, '#7a5bb0', { to: V(0, -2, 0), shape: SMOKE, jitter: 0.9, speed: 1.2, size: 0.4 });
    if ((f.has('blind') || f.has('blackout')) && now(40)) p.emit(f.pos.clone().setY(f.pos.y + 1.6), '#150b28', { shape: SMOKE, jitter: 0.5, speed: 0.4, size: 0.7, life: 0.6 });
    f.cage.visible = f.has('bind');
    if (f.cage.visible) {
      const el = f.info.bind?.element || 'shadow';
      f.cage.position.copy(f.pos);
      f.cage.rotation.y = time * (el === 'plant' ? 0 : 2);
      for (const r of f.cage.children) r.material.color.set(el === 'shadow' ? '#2a1c4a' : el === 'water' ? '#58b4ff' : '#2f7a2c');
      if (now(20)) dust(p, f.chest, el, 1, { jitter: 1.1, speed: 0.6 });
    }
  }

  draw(dt, time) {
    for (let i = this.fx.length - 1; i >= 0; i--) {
      const e = this.fx[i];
      e.t += dt / e.life;
      if (e.t >= 1) { this.drop(e.obj); this.fx.splice(i, 1); } else e.update(e.obj, e.t, dt);
    }
    this.shake = Math.max(0, this.shake - dt * 1.6);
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
      f.mage.hit(f.flash > 0);
      f.shellHit = Math.max(0, f.shellHit - dt);
      f.shell.visible = !!f.barrier;
      if (f.barrier) {
        f.shell.position.copy(f.pos).setY(f.pos.y + 0.95);
        f.shell.rotation.y = time * 0.35;
        const [face, line] = f.shell.children;
        face.material.color.set(f.barrier.color).lerp(WHITE, f.shellHit * 3);
        line.material.color.set(f.barrier.color);
        face.material.opacity = 0.1 + 0.22 * (f.barrier.left / f.barrier.max) + f.shellHit * 1.6;
      }
      this.drawCasting(f, dt);
      this.drawEffects(f, dt, time);
    }
    this.particles.update(dt);
  }
}
const WHITE = new THREE.Color('#fff');

// Everything that can be on a fighter, with the colour of its label
export const AURA = { bind: '#4a3a78', blackout: '#120a22', burn: '#c9341a', slow: '#2b7fd0', blind: '#2a1c4a', drain: '#b8401f', weaken: '#7a5bb0', heal: '#23803a', bloom: '#1d6f8a', power: '#c24d10', haste: '#8a6000', sprint: '#8a6000' };

const poseOf = ({ id, spell }) => (spell.type !== 'attack' ? spell.type : spell.shape === 'bolt' ? (spell.tier === 1 ? 'weak' : 'medium') : spell.shape === 'area' ? 'strong' : id === 'wave1' ? 'medium' : 'strong');
const flat = (color, opacity) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide });
