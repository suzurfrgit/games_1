import * as THREE from 'three';
import { SPELLS, ELEMENTS, RULES, TYPES, ICONS, LEVELS, BURN, spellsFor, spellOf } from './spells.js';
import { buildArena, trace, solidAt } from './arena.js';
import { Fighter, Duel, AURA } from './duel.js';
import { Opponent, randomLoadout } from './ai.js';
import { firstLabel, actionOf, isHeld, openSettings, settingsOpen } from './keys.js';

const $ = (id) => document.getElementById(id);
const clamp = THREE.MathUtils.clamp;

// ---- scene ----
const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
const SKY = new THREE.Color('#d3eafc'), NIGHT = new THREE.Color('#0d0820');
scene.background = SKY.clone();
scene.fog = new THREE.Fog(SKY.clone(), 50, 210);
const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 260);
scene.add(new THREE.HemisphereLight('#ffffff', '#9fb4d0', 1.45));
const sun = new THREE.DirectionalLight('#fff1d6', 1.95);
sun.position.set(16, 30, 12);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -27, right: 27, top: 27, bottom: -27, far: 80 });
sun.shadow.bias = -0.0005;
sun.shadow.normalBias = 0.08;
scene.add(sun);
const skies = buildArena(scene);

const player = new Fighter('hat', 'You'), enemy = new Fighter('hood', 'Opponent');
const duel = new Duel(scene, player, enemy);
let ai = null, mode = 'menu', pitch = 0, countdown = 0, clock = 0, endWait = 0;

// ---- pick screen ----
const START = { elements: ['fire', 'water'], level: 'normal', slots: [
  { id: 'weak', element: 'fire' }, { id: 'ignite', element: 'fire' }, { id: 'wave2', element: 'water' }, { id: 'bind', element: 'water' }, { id: 'barrier2', element: 'water' }] };
let build = structuredClone(START), slot = 0, tab = 'fire';
try {
  const s = JSON.parse(localStorage.getItem('duel-build'));
  if (s && s.elements.length && s.elements.length <= RULES.maxElements && s.elements.every((e) => ELEMENTS[e]) && LEVELS[s.level] && s.slots.length === RULES.slots
    && s.slots.every((x) => !x || (s.elements.includes(x.element) && spellsFor(x.element).includes(x.id)))) build = s;
} catch { /* nothing saved */ }
tab = build.elements[0];

const paint = (el) => `--c:${ELEMENTS[el].color};--c2:${ELEMENTS[el].dark};--on:${el === 'light' ? '#16264a' : '#fff'}`;

function drawMenu() {
  $('els').innerHTML = Object.entries(ELEMENTS).map(([id, e]) => `<button id="el-${id}" data-el="${id}" style="${paint(id)}" aria-pressed="${build.elements.includes(id)}">${e.name}</button>`).join('');
  $('slots').innerHTML = build.slots.map((s, i) => s
    ? `<button id="slot-${i}" data-slot="${i}" class="full" style="${paint(s.element)}" aria-pressed="${i === slot}"><small>${i + 1}</small>${ICONS[s.id]}${spellOf(s.id, s.element).name}</button>`
    : `<button id="slot-${i}" data-slot="${i}" aria-pressed="${i === slot}"><small>${i + 1}</small>Empty</button>`).join('');
  $('tabs').innerHTML = build.elements.map((e) => `<button id="tab-${e}" data-tab="${e}" aria-pressed="${e === tab}">${ELEMENTS[e].name} spells</button>`).join('');
  $('book').innerHTML = spellsFor(tab).map((id) => {
    const s = spellOf(id, tab), used = build.slots.some((x) => x && x.id === id && x.element === tab);
    return `<button id="spell-${id}" data-spell="${id}" class="${used ? 'used' : ''}" style="${paint(tab)}">${ICONS[id]}<span><b>${s.name}</b>${TYPES[s.type]}, ${s.cost} mana. ${s.text}</span></button>`;
  }).join('');
  $('strong').textContent = `${ELEMENTS[tab].name} attacks do 60% more damage to ${ELEMENTS[ELEMENTS[tab].strong].name} barriers.`;
  $('levels').innerHTML = Object.entries(LEVELS).map(([id, l]) => `<button id="level-${id}" data-level="${id}" aria-pressed="${id === build.level}">${l.name}</button>`).join('');
  const ready = build.slots.some((s) => s && SPELLS[s.id].type === 'attack');
  $('fight').disabled = !ready;
  $('tip').textContent = ready ? 'Choose a slot, then a spell to put in it.' : 'You need at least one attack to win a fight.';
  drawKeyLine();
  player.mage.setElements(build.elements);
  try { localStorage.setItem('duel-build', JSON.stringify(build)); } catch { /* storage is off */ }
}

function drawKeyLine() {
  const k = (...codes) => codes.map((c) => `<kbd>${esc(c)}</kbd>`).join(' ');
  $('keyLine').innerHTML = `Move ${k(...['forward', 'left', 'back', 'right'].map(firstLabel))} Aim ${k('Mouse')} Pick a spell ${k(...[1, 2, 3, 4, 5].map((n) => firstLabel(`spell${n}`)))} or ${k(firstLabel('next'))} Shoot ${k(firstLabel('shoot'))} Jump ${k(firstLabel('jump'))} Dash ${k(firstLabel('dash'))} Pause ${k('Esc')}`;
}
const esc = (s) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
$('openKeys').addEventListener('click', () => openSettings(() => { drawKeyLine(); $('openKeys').focus(); }));
$('pauseKeys').addEventListener('click', () => openSettings(() => { drawHot(); $('again').focus(); }));

$('menu').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  const d = b.dataset;
  if (d.el) {
    const has = build.elements.includes(d.el);
    if (has && build.elements.length > 1) build.elements = build.elements.filter((x) => x !== d.el);
    else if (!has) build.elements = [...build.elements, d.el].slice(-RULES.maxElements);
    // Spells of an element you dropped move to one you still have, if it knows them
    build.slots = build.slots.map((s) => {
      if (!s || build.elements.includes(s.element)) return s;
      const el = build.elements.toReversed().find((x) => spellsFor(x).includes(s.id));
      return el ? { ...s, element: el } : null;
    });
    tab = build.elements.includes(d.el) ? d.el : build.elements[0];
    const empty = build.slots.findIndex((s) => !s);
    if (empty >= 0) slot = empty;
  } else if (d.slot) slot = +d.slot;
  else if (d.tab) tab = d.tab;
  else if (d.level) build.level = d.level;
  else if (d.spell) {
    build.slots = build.slots.map((s, i) => (i !== slot && s?.id === d.spell ? build.slots[slot] : s));
    build.slots[slot] = { id: d.spell, element: tab };
    const empty = build.slots.findIndex((s) => !s);
    slot = empty >= 0 ? empty : (slot + 1) % RULES.slots;
  }
  drawMenu();
  if (b.id) $(b.id)?.focus();
});

// ---- starting and ending ----
function toMenu() {
  mode = 'menu';
  duel.clear();
  player.reset(0, 15, 0); enemy.reset(0, -15, 0);
  $('menu').hidden = false; $('hud').hidden = true; $('over').hidden = true;
  drawMenu();
}

function drawHot() {
  $('hot').innerHTML = player.loadout.map((s, i) => (s ? `<div style="${paint(s.element)}"><small>${esc(firstLabel(`spell${i + 1}`))}</small><em>${SPELLS[s.id].cost}</em>${ICONS[s.id]}${spellOf(s.id, s.element).name}<s></s></div>` : '<div style="--c:#8b97a8;--on:#fff">Empty</div>')).join('');
}

function startFight() {
  duel.clear();
  player.reset(6, 17, Math.PI + 0.33); enemy.reset(-6, -17, 0.33);
  player.elements = build.elements; player.loadout = build.slots;
  const r = randomLoadout();
  enemy.elements = r.elements; enemy.loadout = r.slots;
  enemy.mage.setElements(r.elements);
  ai = new Opponent(enemy, duel, LEVELS[build.level]);
  $('foeName').textContent = `${r.elements.map((e) => ELEMENTS[e].name).join(' and ')} mage`;
  drawHot();
  $('floats').textContent = '';
  floats.length = 0;
  $('menu').hidden = true; $('hud').hidden = false; $('over').hidden = true;
  chosen = Math.max(0, player.loadout.findIndex(Boolean));
  pitch = -0.05; countdown = 2.2; endWait = 0; mode = 'fight';
  lock();
}

function panel(title, text, button) {
  keys.clear();
  $('overTitle').textContent = title; $('overText').textContent = text; $('again').textContent = button;
  $('over').hidden = false;
  document.exitPointerLock?.();
  $('again').focus();
}
function pause() {
  if (mode !== 'fight' || duel.over) return;
  mode = 'paused';
  panel('Paused', 'The fight waits for you.', 'Resume');
}
$('fight').addEventListener('click', startFight);
$('change').addEventListener('click', toMenu);
$('again').addEventListener('click', () => {
  if (mode === 'paused') { mode = 'fight'; $('over').hidden = true; lock(); } else startFight();
});

// ---- controls ----
const keys = new Set();
let locked = false;
// Some frames refuse to capture the mouse. The game still works then: moving the
// mouse turns you, and resting it near the left or right edge keeps turning.
let edge = 0;
function lock() {
  try { $('view').requestPointerLock()?.catch?.(() => {}); } catch { /* refused */ }
  document.activeElement?.blur?.();
}
document.addEventListener('pointerlockchange', () => {
  const now = document.pointerLockElement === $('view');
  if (locked && !now) pause();
  locked = now;
  edge = 0;
});
document.addEventListener('mousemove', (e) => {
  if (mode !== 'fight') return;
  player.yaw -= clamp(e.movementX, -200, 200) * 0.0026;
  pitch = clamp(pitch - clamp(e.movementY, -200, 200) * 0.0022, -0.75, 0.6);
  const x = (e.clientX / innerWidth) * 2 - 1;
  edge = locked || Math.abs(x) < 0.75 ? 0 : (x - Math.sign(x) * 0.75) * 4;
});
document.addEventListener('mouseleave', () => { edge = 0; });
$('view').addEventListener('mousedown', (e) => {
  if (mode !== 'fight') return;
  e.preventDefault();
  if (!locked) lock();
  press(`Mouse${e.button}`);
});
addEventListener('mouseup', (e) => keys.delete(`Mouse${e.button}`));
addEventListener('keydown', (e) => {
  if (settingsOpen()) return;
  if (mode === 'paused' && e.code === 'Escape' && !e.repeat) { $('again').click(); return; }
  if (mode !== 'fight') return;
  if (e.code === 'Escape') { pause(); return; }
  if (e.ctrlKey || e.metaKey) return;
  if (actionOf(e.code) || /^(Space|Arrow|Tab)/.test(e.code)) e.preventDefault();
  if (!e.repeat) press(e.code);
});
// The spell in your hand. Left click shoots it.
let chosen = 0;
function step(by) {
  do chosen = (chosen + by + RULES.slots) % RULES.slots; while (!player.loadout[chosen]);
}
// One notch per spell. Touchpads send a stream of tiny scrolls, so those are added up.
let rolled = 0, rolledAt = 0;
addEventListener('wheel', (e) => {
  if (mode !== 'fight' || settingsOpen()) return;
  e.preventDefault();
  if (e.timeStamp - rolledAt > 200 || Math.sign(rolled) !== Math.sign(e.deltaY)) rolled = 0;
  rolledAt = e.timeStamp;
  rolled += e.deltaMode ? e.deltaY * 40 : e.deltaY;
  if (Math.abs(rolled) < 50) return;
  rolled = 0;
  press(e.deltaY > 0 ? 'WheelDown' : 'WheelUp');
}, { passive: false });
function press(code) {
  const a = actionOf(code);
  if (!code.startsWith('Wheel')) keys.add(code);
  if (a?.startsWith('spell') && player.loadout[a.at(-1) - 1]) chosen = a.at(-1) - 1;
  if (a === 'next') step(1);
  if (a === 'prev') step(-1);
  if (countdown > 0 || duel.over) return;
  if (a === 'jump') player.jump();
  if (a === 'dash') { steer(); player.tryDash(); }
}
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => { keys.clear(); pause(); });

const forward = new THREE.Vector3(), right = new THREE.Vector3();
function steer() {
  forward.set(Math.sin(player.yaw), 0, Math.cos(player.yaw));
  right.set(-forward.z, 0, forward.x);
  const on = (a) => (isHeld(keys, a) ? 1 : 0);
  player.wish.set(0, 0, 0).addScaledVector(forward, on('forward') - on('back')).addScaledVector(right, on('right') - on('left'));
}

function control(dt) {
  const on = (c) => (keys.has(c) && !actionOf(c) ? 1 : 0); // arrow keys turn you unless you gave them a job
  player.yaw -= (on('ArrowRight') - on('ArrowLeft') + edge) * 2.2 * dt;
  pitch = clamp(pitch + (on('ArrowUp') - on('ArrowDown')) * 1.2 * dt, -0.75, 0.6);
  steer();
  if (isHeld(keys, 'shoot')) player.cast(chosen);
}

// ---- camera ----
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const look = new THREE.Vector3();
function followCamera() {
  look.set(Math.sin(player.yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(player.yaw) * Math.cos(pitch));
  right.set(-Math.cos(player.yaw), 0, Math.sin(player.yaw));
  const p = player.pos.clone().addScaledVector(right, 0.75);
  p.y += 1.85;
  const back = look.clone().negate();
  let d = 0;
  for (; d < 4.4; d += 0.1) {
    const q = p.clone().addScaledVector(back, d + 0.1);
    if (q.y < 0.3 || solidAt(q, 0.2)) break;
  }
  camera.position.copy(p).addScaledVector(back, d);
  camera.lookAt(p.add(look));
  player.mage.root.visible = d > 1.1;
  // What is under the crosshair? Skip the stretch between the camera and the player.
  const t = trace(camera.position.clone().addScaledVector(look, d + 0.3), look, 60, enemy.hp > 0 ? enemy : null);
  player.aim.copy(t.point);
  $('cross').classList.toggle('on', t.hit === 'fighter' && !player.has('blackout'));
  if (duel.shake > 0 && !calm) camera.position.add(new THREE.Vector3().randomDirection().multiplyScalar(duel.shake * 0.16));
}
function menuCamera(time) {
  const a = Math.sin(time * 0.25) * 0.5;
  camera.position.set(player.pos.x + Math.sin(a) * 4.6, 1.7, player.pos.z + Math.cos(a) * 4.6);
  camera.lookAt(player.pos.x, 1.05, player.pos.z);
  player.yaw = 0.1;
}
function frameView() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  if (mode === 'menu') {
    if (w > 820) camera.setViewOffset(w, h, Math.min(620, w * 0.6) / 2, 0, w, h);
    else camera.setViewOffset(w, h, 0, h * 0.36, w, h);
  } else camera.clearViewOffset();
  camera.updateProjectionMatrix();
}

// ---- on-screen info ----
const floats = [];
duel.onHit = ({ target, label, amount, blocked, color }) => {
  if (target === enemy && player.has('blackout')) return;
  const el = document.createElement('b');
  el.textContent = label;
  if (amount) { el.style.fontSize = `${22 + Math.min(26, amount * 0.7)}px`; el.style.color = target === player ? '#ff9c94' : '#fff3b0'; }
  if (blocked) el.style.color = '#cfe8ff';
  if (color) el.style.color = '#e3d2ff';
  $('floats').append(el);
  floats.push({ el, t: 0, pos: target.chest.add(new THREE.Vector3((Math.random() - 0.5) * 0.7, 1, 0)) });
};
function drawFloats(dt) {
  for (let i = floats.length - 1; i >= 0; i--) {
    const f = floats[i];
    f.t += dt;
    if (f.t > 1) { f.el.remove(); floats.splice(i, 1); continue; }
    const v = f.pos.clone().setY(f.pos.y + f.t * 0.9).project(camera);
    f.el.style.display = v.z < 1 ? '' : 'none';
    f.el.style.left = `${(v.x + 1) * 50}%`; f.el.style.top = `${(1 - v.y) * 50}%`;
    f.el.style.opacity = Math.min(1, (1 - f.t) * 2.5);
  }
}
const chips = (f) => Object.keys(AURA).filter((id) => f.has(id)).map((id) => `<span style="--c:${AURA[id]}">${id === 'burn' ? BURN.name : f.info[id] ? spellOf(id, f.info[id].element).name : SPELLS[id].name} ${Math.ceil(f.effects[id])}s</span>`).join('');
const setHtml = (el, v) => { if (el.dataset.v !== v) { el.dataset.v = v; el.innerHTML = v; } };
const scale = (id, v) => { $(id).style.transform = `scaleX(${clamp(v, 0, 1)})`; };
function drawHud() {
  scale('foeHp', enemy.hp / RULES.health); scale('foeBar', (enemy.barrier?.left || 0) / 45);
  scale('myHp', player.hp / RULES.health); scale('myBar', (player.barrier?.left || 0) / 45);
  scale('myMana', player.mana / RULES.mana);
  $('myHpText').textContent = `${Math.ceil(player.hp)} health${player.barrier ? ` + ${Math.ceil(player.barrier.left)} barrier` : ''}`;
  $('myManaText').textContent = `${Math.floor(player.mana)} mana`;
  if (!player.casting) player.mage.orb.material.color.set(ELEMENTS[player.loadout[chosen].element].color);
  setHtml($('myFx'), chips(player)); setHtml($('foeFx'), chips(enemy));
  [...$('hot').children].forEach((el, i) => {
    const s = player.loadout[i];
    if (!s) return;
    el.classList.toggle('on', i === chosen);
    el.classList.toggle('low', player.mana < SPELLS[s.id].cost);
    el.lastChild.style.transform = `scaleY(${Math.min(1, player.cooldowns[i] / SPELLS[s.id].cooldown)})`;
  });
  $('note').textContent = countdown > 0.7 ? 'Ready' : duel.time < 0.6 ? 'Duel!' : '';
}

// ---- main loop ----
const STEP = 1 / 60;
let last = performance.now(), bank = 0, gloom = 0;
export function advance(dt) {
  if (mode === 'fight') {
    bank = Math.min(bank + dt, 0.2);
    while (bank >= STEP) {
      bank -= STEP;
      if (countdown > 0) { countdown -= STEP; continue; }
      if (!duel.over) control(STEP);
      ai.update(STEP);
      duel.step(STEP);
      if (duel.over && (endWait += STEP) > 1.6 && mode === 'fight') {
        const won = duel.over === player;
        mode = 'done';
        panel(won ? 'You win!' : 'You lost', won ? `You had ${Math.ceil(player.hp)} health left.` : `Your opponent had ${Math.ceil(enemy.hp)} health left.`, 'Fight again');
      }
    }
  }
}
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  advance(dt);
  if (mode !== 'paused') { clock += dt; duel.draw(dt, clock); }
  if (mode === 'menu') { menuCamera(clock); player.mage.root.visible = true; } else { followCamera(); drawHud(); drawFloats(mode === 'paused' ? 0 : dt); }
  frameView();
  // Darkness curse: the world closes in around you
  gloom += ((mode !== 'menu' && player.has('blind') ? 1 : 0) - gloom) * Math.min(1, dt * 5);
  scene.fog.near = 50 - 49 * gloom; scene.fog.far = 210 - 200 * gloom;
  scene.fog.color.lerpColors(SKY, NIGHT, gloom); scene.background.copy(scene.fog.color);
  for (const { m, day } of skies) m.color.copy(day).lerp(NIGHT, gloom);
  // Petals drifting over the stage
  if (Math.random() < dt * 7) duel.particles.emit({ x: (Math.random() - 0.5) * 44, y: 2 + Math.random() * 5, z: (Math.random() - 0.5) * 44 }, ['#f7b7cb', '#ffffff', '#fbd5e0'][Math.random() * 3 | 0], { to: new THREE.Vector3(3, -0.7, 1), spread: 0.8, speed: 1.3, life: 4, size: 0.17, grow: 0, shape: 1 });
  duel.particles.mat.uniforms.gloom.value = gloom;
  duel.particles.mat.uniforms.zoom.value = renderer.domElement.height / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  $('dark').style.opacity = gloom * 0.55;
  $('black').style.opacity = mode !== 'menu' && player.has('blackout') ? 1 : 0;
  renderer.render(scene, camera);
}
toMenu();
requestAnimationFrame(frame);

window.duel = { duel, player, enemy, keys, state: () => mode, SPELLS, renderer }; // handy in the browser console
