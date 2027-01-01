// All the numbers of the game live here. Change them and reload to rebalance.

// strong: attacks of this element do extra damage to barriers of that element.
export const ELEMENTS = {
  fire:   { name: 'Fire',   color: '#f0502a', dark: '#8f2413', strong: 'plant',  specials: ['ignite', 'firewall', 'power', 'drain'] },
  water:  { name: 'Water',  color: '#1f86e0', dark: '#114a86', strong: 'fire',   specials: ['wave1', 'wave2', 'wave3', 'bind', 'slow', 'weaken'] },
  plant:  { name: 'Plant',  color: '#3f9e3a', dark: '#1f5a26', strong: 'water',  specials: ['heal', 'bloom', 'bind', 'slow'] },
  light:  { name: 'Light',  color: '#f2b61c', dark: '#8a5a00', strong: 'shadow', specials: ['sprint', 'haste', 'heal'] },
  shadow: { name: 'Shadow', color: '#5a3d8c', dark: '#2a1c4a', strong: 'light',  specials: ['bind', 'blackout', 'blind', 'weaken'] },
};

export const RULES = {
  health: 100, mana: 100, manaRegen: 6,
  speed: 5.2, jump: 7.5, gravity: 20,
  dashSpeed: 19, dashTime: 0.18, dashCooldown: 1.6,
  slots: 5, maxElements: 2,
  strongBonus: 1.6, // extra damage to a barrier your element beats
};

// shape: bolt = flies straight, area = lands on a marked circle, wave = rolls along the ground,
// wall = stands where you aim, self = cast on you. tier (1 to 3) sets how big the magic circle is.
// cast is the time in seconds the magic circle takes before the spell comes out.
// "by" holds what is different when a certain element casts it.
export const SPELLS = {
  weak:   { type: 'attack', name: 'Weak attack',   shape: 'bolt', tier: 1, cost: 6,  cooldown: 0.3, cast: 0.08, damage: 6,  speed: 46, size: 0.16, text: '6 damage. Comes out almost at once.' },
  medium: { type: 'attack', name: 'Medium attack', shape: 'bolt', tier: 2, cost: 20, cooldown: 1.3, cast: 0.35, damage: 18, speed: 30, size: 0.3, splash: 2.2, text: '18 damage. Bursts in a small circle.' },
  strong: { type: 'attack', name: 'Strong attack', shape: 'area', tier: 3, cost: 38, cooldown: 4,   cast: 0.75, damage: 36, radius: 3.2, delay: 0.8, text: '36 damage. Slow to cast, lands on a marked circle.' },

  ignite:   { type: 'attack', name: 'Ignite',    shape: 'bolt', tier: 2, cost: 24, cooldown: 3, cast: 0.3, damage: 3, speed: 32, size: 0.26, effect: 'burn', text: '3 damage, then burns for 18 more over 4s.' },
  firewall: { type: 'attack', name: 'Fire wall', shape: 'wall', tier: 2, cost: 28, cooldown: 9, cast: 0.45, damage: 4, every: 0.4, width: 7, height: 2.3, lasts: 6, range: 16, text: 'A wall of fire for 6s. Touching it burns 10 a second.' },
  wave1:    { type: 'attack', name: 'Small wave', shape: 'wave', tier: 1, cost: 14, cooldown: 2,   cast: 0.18, damage: 10, speed: 14, width: 3,    height: 1.1, range: 16, push: 5,  text: '10 damage. Narrow, and can be jumped over.' },
  wave2:    { type: 'attack', name: 'Tidal wave', shape: 'wave', tier: 2, cost: 26, cooldown: 5,   cast: 0.45, damage: 18, speed: 12.5, width: 6.5, height: 1.9, range: 22, push: 8,  text: '18 damage. A wide wave that pushes back.' },
  wave3:    { type: 'attack', name: 'Tsunami',    shape: 'wave', tier: 3, cost: 42, cooldown: 9,   cast: 0.85, damage: 28, speed: 11.5, width: 12,  height: 3,   range: 30, push: 12, text: '28 damage. A huge wave, slow to cast.' },

  slow:   { type: 'curse', name: 'Slow',       shape: 'bolt', tier: 2, cost: 18, cooldown: 7, cast: 0.25, speed: 30, size: 0.26, lasts: 5, factor: 0.5,  text: 'Opponent moves at half speed for 5s.' },
  blind:  { type: 'curse', name: 'Darkness',   shape: 'bolt', tier: 2, cost: 20, cooldown: 9, cast: 0.25, speed: 30, size: 0.26, lasts: 5,               text: 'Opponent can only see what is close for 5s.' },
  blackout: { type: 'curse', name: 'Blackout', shape: 'bolt', tier: 2, cost: 30, cooldown: 13, cast: 0.4, speed: 30, size: 0.26, lasts: 2.5,            text: 'Opponent sees nothing at all for 2.5s.' },
  drain:  { type: 'curse', name: 'Mana drain', shape: 'bolt', tier: 2, cost: 18, cooldown: 9, cast: 0.25, speed: 30, size: 0.26, lasts: 7, factor: 0.35, text: 'Opponent regains far less mana for 7s.' },
  weaken: { type: 'curse', name: 'Weaken',     shape: 'bolt', tier: 2, cost: 18, cooldown: 8, cast: 0.25, speed: 30, size: 0.26, lasts: 6, factor: 0.6,  text: 'Opponent deals 40% less damage for 6s.' },
  bind:   { type: 'curse', name: 'Bind',       shape: 'bolt', tier: 2, cost: 26, cooldown: 11, cast: 0.35, speed: 30, size: 0.26, lasts: 2, text: '',
    by: {
      shadow: { name: 'Shadow chains', lasts: 3, text: 'Opponent cannot move for 3s. The longest hold.' },
      water:  { name: 'Water prison', lasts: 1.8, endDamage: 6, text: 'Opponent cannot move for 1.8s, then takes 6 damage.' },
      plant:  { name: 'Root trap', lasts: 2, text: 'Opponent cannot move for 2s.' },
    } },

  heal:   { type: 'power', name: 'Healing', shape: 'self', tier: 2, cost: 30, cooldown: 10, cast: 0.4, lasts: 3, perSecond: 7, text: 'Restores 21 health over 3s.',
    by: { plant: { perSecond: 12, text: 'Restores 36 health over 3s. The best healing.' } } },
  bloom:  { type: 'power', name: 'Mana bloom',  shape: 'self', tier: 2, cost: 25, cooldown: 20, cast: 0.4, lasts: 14, factor: 1.7, text: 'Mana comes back 70% faster for 14s.' },
  power:  { type: 'power', name: 'Attack boost', shape: 'self', tier: 2, cost: 22, cooldown: 11, cast: 0.3, lasts: 6, factor: 1.5, text: 'You deal 50% more damage for 6s.' },
  haste:  { type: 'power', name: 'Speed boost', shape: 'self', tier: 1, cost: 16, cooldown: 9, cast: 0.2, lasts: 6, factor: 1.45, text: 'You move 45% faster for 6s.' },
  sprint: { type: 'power', name: 'Light speed', shape: 'self', tier: 2, cost: 24, cooldown: 12, cast: 0.2, lasts: 3, factor: 2.4, text: 'You run more than twice as fast for 3s.' },

  barrier1: { type: 'barrier', name: 'Weak barrier',   shape: 'self', tier: 1, cost: 12, cooldown: 4,  cast: 0.06, lasts: 4, blocks: 12, text: 'Blocks 12 damage. Lasts 4s.' },
  barrier2: { type: 'barrier', name: 'Medium barrier', shape: 'self', tier: 2, cost: 24, cooldown: 7,  cast: 0.2, lasts: 5, blocks: 26, text: 'Blocks 26 damage. Lasts 5s.' },
  barrier3: { type: 'barrier', name: 'Strong barrier', shape: 'self', tier: 3, cost: 40, cooldown: 12, cast: 0.45, lasts: 6, blocks: 45, text: 'Blocks 45 damage. Lasts 6s.' },
};

// Left behind by Ignite, so it can't be picked as a spell
export const BURN = { name: 'Burning', lasts: 4, every: 0.5, damage: 2.25 };

// The spell as a certain element casts it
export const spellOf = (id, element) => ({ ...SPELLS[id], ...SPELLS[id].by?.[element] });

export const TYPES = { attack: 'Attack', curse: 'Curse', power: 'Power-up', barrier: 'Barrier' };

// Every element has the three basic attacks and the barriers. The rest belongs to certain elements.
export const spellsFor = (el) => ['weak', 'medium', 'strong', ...ELEMENTS[el].specials, 'barrier1', 'barrier2', 'barrier3'];

export const LEVELS = {
  easy:   { name: 'Easy',   think: 0.5,  gap: 1.6, error: 0.1, lead: 0.3, dodge: 0.25 },
  normal: { name: 'Normal', think: 0.28, gap: 1, error: 0.06, lead: 0.75, dodge: 0.6 },
  hard:   { name: 'Hard',   think: 0.15, gap: 0.5, error: 0.032, lead: 1, dodge: 0.95 },
};

const P = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
export const ICONS = {
  ignite: P('<path d="M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-4 2-7 2 1 3 2 3 4 1-2 2-5 1-9z"/><path d="M12 14c2 2 2 5 0 6-2-1-2-4 0-6z" class="f"/>'),
  firewall: P('<path d="M3 21c-1-5 2-6 2-11 3 3 3 7 2 11M10 21c-2-6 2-9 2-15 4 5 4 10 2 15M17 21c-1-5 2-6 2-11 3 3 3 7 2 11M2 21h20"/>'),
  wave1: P('<path d="M5 18c0-6 4-9 8-7 2 1 2 4 0 4M3 19h15"/>'),
  wave2: P('<path d="M3 19c0-9 6-13 12-10 3 2 2 6-1 6M2 20h19M9 19c0-3 1-5 3-6"/>'),
  wave3: P('<path d="M2 20C2 8 9 2 17 5c5 2 4 8 0 8M1 21h22M7 20c0-6 2-9 6-10M12 20c0-3 1-4 3-5"/>'),
  blackout: P('<circle cx="12" cy="12" r="9" class="f"/>'),
  bind: P('<rect x="2" y="8" width="9" height="8" rx="4"/><rect x="13" y="8" width="9" height="8" rx="4"/><path d="M8 12h8"/>'),
  bloom: P('<path d="M12 21v-8M12 13C6 13 5 8 5 4c5 0 7 3 7 9zM12 13c6 0 7-5 7-9-5 0-7 3-7 9zM7 21h10"/>'),
  sprint: P('<path d="M13 2 5 13h6l-1 9 9-13h-6z" class="f"/>'),
  weak: P('<path d="M4 20 14 10"/><circle cx="16.500" cy="7.500" r="3" class="f"/>'),
  medium: P('<path d="M3 21l7-7M3 15l4-4M9 21l4-4"/><circle cx="15.500" cy="8.500" r="5" class="f"/>'),
  strong: P('<path d="M12 2v9M7 4v5M17 4v5"/><ellipse cx="12" cy="17" rx="9" ry="4"/><ellipse cx="12" cy="17" rx="4" ry="1.700" class="f"/>'),
  slow: P('<path d="M12 3v12M6 10l6 6 6-6M5 21h14"/>'),
  blind: P('<path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12zM4 20 20 4"/>'),
  drain: P('<path d="M12 3s6 7 6 11a6 6 0 0 1-12 0c0-4 6-11 6-11zM9 14h6"/>'),
  weaken: P('<path d="M5 3l6 6M9 15l-5 5M6 14l4 4M14 12l6 6M20 13v5h-5"/>'),
  heal: P('<path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z" class="f"/>'),
  power: P('<path d="M12 21V6M5 12l7-8 7 8M7 20h10"/>'),
  haste: P('<path d="M4 5l7 7-7 7M12 5l7 7-7 7"/>'),
  barrier1: P('<path d="M4 18a8 8 0 0 1 16 0"/>'),
  barrier2: P('<path d="M3 19a9 9 0 0 1 18 0M7 19a5 5 0 0 1 10 0"/>'),
  barrier3: P('<path d="M2 19a10 10 0 0 1 20 0M5.500 19a6.500 6.500 0 0 1 13 0"/><path d="M9 19a3 3 0 0 1 6 0z" class="f"/>'),
};
