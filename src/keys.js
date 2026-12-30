// Which key or mouse button does what. Each action can have two.

export const ACTIONS = {
  forward: 'Move forward', back: 'Move back', left: 'Move left', right: 'Move right',
  jump: 'Jump', dash: 'Dash',
  shoot: 'Shoot spell', next: 'Next spell', prev: 'Previous spell',
  spell1: 'Pick spell 1', spell2: 'Pick spell 2', spell3: 'Pick spell 3', spell4: 'Pick spell 4', spell5: 'Pick spell 5',
};
const DEFAULTS = {
  forward: ['KeyW', null], back: ['KeyS', null], left: ['KeyA', null], right: ['KeyD', null],
  jump: ['Space', null], dash: ['ShiftLeft', 'ShiftRight'],
  shoot: ['Mouse0', null], next: ['WheelDown', null], prev: ['WheelUp', null],
  spell1: ['Digit1', null], spell2: ['Digit2', null], spell3: ['Digit3', null], spell4: ['Digit4', null], spell5: ['Digit5', null],
};
const STORE = 'duel-keys';
const okCode = (c) => c === null || (typeof c === 'string' && /^\w{1,24}$/.test(c));

export let binds = structuredClone(DEFAULTS);
let names = {}; // what a key is called on this keyboard, learned when it is pressed
try {
  const s = JSON.parse(localStorage.getItem(STORE));
  for (const a in DEFAULTS) if (Array.isArray(s?.binds?.[a]) && s.binds[a].length === 2 && s.binds[a].every(okCode)) binds[a] = s.binds[a];
  for (const c in s?.names) if (okCode(c) && typeof s.names[c] === 'string') names[c] = s.names[c].slice(0, 3);
} catch { /* nothing saved */ }
const save = () => { try { localStorage.setItem(STORE, JSON.stringify({ binds, names })); } catch { /* storage is off */ } };

const LABELS = { WheelUp: 'Scroll up', WheelDown: 'Scroll down', Mouse0: 'Left click', Mouse1: 'Middle click', Mouse2: 'Right click', Mouse3: 'Mouse back', Mouse4: 'Mouse forward', ShiftLeft: 'Left Shift', ShiftRight: 'Right Shift', ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right' };
export const label = (c) => (!c ? 'None' : LABELS[c] || names[c] || c.replace(/^(Key|Digit)/, '').replace(/^Numpad/, 'Num ').replace(/([a-z])([A-Z])/g, '$1 $2'));
export const firstLabel = (a) => label(binds[a][0] || binds[a][1]);
export const actionOf = (code) => Object.keys(binds).find((a) => binds[a].includes(code));
export const isHeld = (keys, a) => binds[a].some((c) => c && keys.has(c));

// These belong to the browser or to the pause menu
const refused = (code) => /^(Control|Alt|Meta|OS|F\d+$|ContextMenu|Escape$)/.test(code) || !code;

const $ = (id) => document.getElementById(id);
let waiting = null, done = () => {}, swallow = false;
export const settingsOpen = () => !$('settings').hidden;

function draw(message = 'Click a box, then press the new key or mouse button, or scroll.') {
  $('keyTip').textContent = message;
  $('keyList').replaceChildren(...Object.entries(ACTIONS).flatMap(([a, name]) => {
    const text = document.createElement('span');
    text.textContent = name;
    return [text, ...[0, 1].map((i) => {
      const b = document.createElement('button'), on = waiting && waiting[0] === a && waiting[1] === i;
      b.id = `key-${a}-${i}`;
      b.textContent = on ? 'Press a key' : label(binds[a][i]);
      b.className = on ? 'wait' : binds[a][i] ? '' : 'none';
      b.setAttribute('aria-label', `${name}, ${i ? 'second' : 'main'} key: ${b.textContent}`);
      b.addEventListener('click', () => { waiting = [a, i]; draw('Press the new key. Esc cancels, Delete clears the box.'); $(b.id).focus(); });
      return b;
    })];
  }));
}

function assign(code, name) {
  if (/^Wheel/.test(code) && /^(shoot|forward|back|left|right)$/.test(waiting[0])) { draw('Scrolling can\'t be held down, so pick a key or button for this one.'); $(`key-${waiting[0]}-${waiting[1]}`).focus(); return; }
  const [a, i] = waiting, id = `key-${a}-${i}`;
  if (code === 'Escape') { waiting = null; draw(); $(id).focus(); return; }
  if (code && refused(code)) { draw(`The browser uses that key. Pick another one.`); $(id).focus(); return; }
  let message;
  if (code) {
    for (const other in binds) for (const j of [0, 1]) {
      if (binds[other][j] !== code || (other === a && j === i)) continue;
      binds[other][j] = null;
      if (other !== a) message = `${ACTIONS[other]} was using that key${binds[other].some(Boolean) ? '.' : ', so it has no key now.'}`;
    }
    if (name) names[code] = name;
  }
  binds[a][i] = code;
  waiting = null;
  save();
  draw(message);
  $(id).focus();
}

addEventListener('keydown', (e) => {
  if (!settingsOpen()) return;
  if (waiting) {
    e.preventDefault(); e.stopImmediatePropagation();
    if (e.repeat) return;
    if (e.code === 'Delete') assign(null);
    else assign(e.code, /^(Key|Digit|[A-Z][a-z]+$|Bracket|Intl)/.test(e.code) && e.key.length === 1 && e.key !== ' ' && !e.shiftKey ? e.key.toUpperCase() : null);
  } else if (e.code === 'Escape') { e.stopImmediatePropagation(); closeSettings(); }
}, true);
addEventListener('mousedown', (e) => {
  swallow = false;
  if (!settingsOpen() || !waiting) return;
  e.preventDefault(); e.stopImmediatePropagation();
  swallow = true;
  assign(`Mouse${e.button}`);
}, true);
addEventListener('wheel', (e) => {
  if (!settingsOpen() || !waiting || !e.deltaY) return;
  e.preventDefault();
  assign(e.deltaY > 0 ? 'WheelDown' : 'WheelUp');
}, { capture: true, passive: false });
// The press that set a mouse button must not also click whatever is under it
addEventListener('click', (e) => { if (swallow && e.detail) { swallow = false; e.preventDefault(); e.stopImmediatePropagation(); } }, true);
addEventListener('mouseup', (e) => { if (e.button > 2) e.preventDefault(); });
addEventListener('contextmenu', (e) => { if (swallow || e.target.id === 'view') e.preventDefault(); });

export function openSettings(onClose) {
  done = onClose; waiting = null;
  $('settings').hidden = false;
  draw();
  $('keyDone').focus();
}
function closeSettings() { waiting = null; $('settings').hidden = true; done(); }
$('keyDone').addEventListener('click', closeSettings);
$('keyReset').addEventListener('click', () => { binds = structuredClone(DEFAULTS); names = {}; waiting = null; save(); draw('All keys are back to normal.'); });
