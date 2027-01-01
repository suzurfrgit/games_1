import * as THREE from 'three';
import { ELEMENTS, RULES, spellOf } from './spells.js';
import { canSee } from './arena.js';

// The computer opponent. It uses the same moves and rules as the player.
export class Opponent {
  constructor(me, duel, level) {
    Object.assign(this, { me, duel, level, foe: duel.foe(me) });
    this.think = 0; this.wait = 1; this.side = 1; this.turn = 2; this.sees = true;
    this.seen = this.foe.chest;
    this.offset = new THREE.Vector3();
  }

  update(dt) {
    const { me, foe, level } = this;
    if (me.hp <= 0 || this.duel.over) { me.wish.set(0, 0, 0); return; }
    this.wait -= dt;
    const to = foe.pos.clone().sub(me.pos).setY(0), dist = to.length() || 0.01;
    to.divideScalar(dist);

    if ((this.think -= dt) <= 0) {
      this.think = level.think;
      this.sees = canSee(me.chest, foe.chest) && !(me.has('blind') && dist > 8) && !me.has('blackout');
      if (this.sees) this.seen = foe.chest;
      this.offset.randomDirection().multiplyScalar(dist * level.error * (me.has('blackout') ? 8 : me.has('blind') ? 4 : 1));
      if ((this.turn -= level.think) <= 0) { this.side *= -1; this.turn = 1 + Math.random() * 2.5; }
      if (Math.random() < 0.05) me.jump();
      this.dodge();
      if (this.wait <= 0 && this.choose(dist)) this.wait = level.gap * (0.7 + Math.random() * 0.6);
    }

    const sideways = new THREE.Vector3(to.z, 0, -to.x).multiplyScalar(this.side);
    const pull = this.sees ? THREE.MathUtils.clamp((dist - 11) * 0.2, -1, 1) : 0.8;
    me.wish.copy(sideways).multiplyScalar(this.sees ? 0.85 : 0.6).addScaledVector(to, pull);
    if (Math.hypot(me.pos.x, me.pos.z) > 19) me.wish.addScaledVector(me.pos.clone().setY(0).normalize(), -0.9);
    if (this.escape) me.wish.copy(this.escape);
    if (me.wish.length() > 1) me.wish.normalize();

    // Aim ahead of a moving target
    const next = me.casting?.spell;
    const travel = (next ? next.cast - me.casting.t : 0) + (next?.shape === 'area' ? next.delay : next?.shape === 'wall' ? 0.3 : dist / (next?.speed || 30));
    me.aim.copy(this.seen).addScaledVector(this.sees ? foe.vel : new THREE.Vector3(), travel * level.lead).add(this.offset);
    const want = Math.atan2(me.aim.x - me.pos.x, me.aim.z - me.pos.z);
    let turn = want - me.yaw;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    me.yaw += turn * Math.min(1, dt * 10);
  }

  dodge() {
    const { me, level } = this;
    this.escape = null;
    for (const a of this.duel.areas) {
      if (a.owner === me) continue;
      const away = me.pos.clone().sub(a.pos).setY(0);
      if (away.length() < a.spell.radius + 0.9 && Math.random() < level.dodge + 0.2) {
        this.escape = away.lengthSq() < 0.01 ? new THREE.Vector3(1, 0, 0) : away.normalize();
        me.wish.copy(this.escape);
        if (Math.random() < level.dodge) me.tryDash();
      }
    }
    for (const w of this.duel.waves) {
      if (w.owner === me || w.hit) continue;
      const to = me.pos.clone().sub(w.pos), ahead = to.dot(w.dir), side = to.dot(w.side);
      if (ahead < 0 || ahead > 9 || Math.abs(side) > w.spell.width / 2 + 0.8 || Math.random() > level.dodge + 0.2) continue;
      this.escape = w.side.clone().multiplyScalar(side < 0 ? -1 : 1);
      if (w.spell.tier === 1 && ahead < 3.2) me.jump();
      else if (ahead < 5 && Math.random() < level.dodge) { me.wish.copy(this.escape); me.tryDash(); }
    }
    for (const w of this.duel.walls) {
      if (w.owner === me) continue;
      const to = me.pos.clone().sub(w.pos), away = to.dot(w.dir);
      if (Math.abs(away) < 1.7 && Math.abs(to.dot(w.side)) < w.spell.width / 2 + 0.8) this.escape = w.dir.clone().multiplyScalar(away < 0 ? -1 : 1);
    }
    this.threat = this.duel.bolts.some((b) => b.owner !== me && b.pos.distanceTo(me.pos) < 14 && b.dir.dot(me.chest.sub(b.pos).normalize()) > 0.97);
    if (this.threat && Math.random() < level.dodge * 0.35) { me.wish.set(Math.cos(me.yaw), 0, -Math.sin(me.yaw)).multiplyScalar(this.side); me.tryDash(); }
  }

  choose(dist) {
    const { me, foe } = this;
    let best = -1, top = 0;
    me.loadout.forEach((s, i) => {
      if (!me.canCast(i)) return;
      const sp = spellOf(s.id, s.element);
      let v = 0;
      if (sp.type === 'attack') {
        v = { weak: 3, medium: 4, strong: me.mana > 55 ? 4.5 : 1, ignite: foe.has('burn') ? 0 : 4.6, firewall: dist < 14 ? 3.8 : 0, wave1: 3.6, wave2: 4.2, wave3: me.mana > 60 ? 4.6 : 1.5 }[s.id];
        if (!this.sees || (sp.shape === 'wave' && dist > sp.range - 3)) v = 0;
        if (sp.cast > 0.4 && foe.has('bind')) v *= 1.8; // a held target can't step aside
        if (foe.barrier) v *= ELEMENTS[s.element].strong === foe.barrier.element ? 1.5 : 0.8;
      }
      else if (sp.type === 'curse') v = this.sees && dist < 18 && !foe.has(s.id) ? 4.6 : 0;
      else if (sp.type === 'barrier') v = !me.barrier && (this.threat || this.escape) ? 7 : 0;
      else if (s.id === 'heal') v = me.hp < 60 && !me.has('heal') ? 8 : 0;
      else if (s.id === 'bloom') v = me.mana < 75 && !me.has('bloom') ? 5 : 0;
      else v = this.sees && !me.has(s.id) && me.mana > 45 ? 4 : 0;
      v *= 0.6 + Math.random() * 0.8;
      if (v > top) { top = v; best = i; }
    });
    return best >= 0 && me.cast(best);
  }
}

const pick = (l) => l.splice(Math.floor(Math.random() * l.length), 1)[0];

export function randomLoadout() {
  const all = Object.keys(ELEMENTS), elements = [pick(all), pick(all)];
  const slots = [{ id: 'weak', element: elements[0] }, { id: Math.random() < 0.5 ? 'medium' : 'strong', element: elements[1] }];
  slots.push({ id: ['barrier1', 'barrier2', 'barrier3'][Math.floor(Math.random() * 3)], element: elements[0] });
  const specials = elements.flatMap((element) => ELEMENTS[element].specials.map((id) => ({ id, element })));
  while (slots.length < RULES.slots) {
    const s = pick(specials);
    if (!slots.some((o) => o.id === s.id)) slots.push(s);
  }
  return { elements, slots };
}
