// All the numbers of the game live here. Change them and reload to rebalance.

export const ELEMENTS = {
  fire:   { name: 'Fire',   color: '#f0502a', dark: '#8f2413', specials: ['power', 'drain'] },
  water:  { name: 'Water',  color: '#1f86e0', dark: '#114a86', specials: ['slow', 'weaken'] },
  plant:  { name: 'Plant',  color: '#3f9e3a', dark: '#1f5a26', specials: ['heal', 'slow'] },
  light:  { name: 'Light',  color: '#f2b61c', dark: '#a8700a', specials: ['haste', 'heal'] },
  shadow: { name: 'Shadow', color: '#5a3d8c', dark: '#2a1c4a', specials: ['blind', 'weaken'] },
};

export const RULES = {
  health: 100, mana: 100, manaRegen: 9,
  speed: 6.5, jump: 7.5, gravity: 20,
  dashSpeed: 19, dashTime: 0.18, dashCooldown: 1.6,
  slots: 5, maxElements: 2,
};

// shape: bolt = flies straight, area = lands on a marked circle, self = cast on you
export const SPELLS = {
  weak:   { type: 'attack', name: 'Weak attack',   shape: 'bolt', cost: 7,  cooldown: 0.35, cast: 0.12, damage: 8,  speed: 38, size: 0.16, text: '8 damage. Fast and cheap.' },
  medium: { type: 'attack', name: 'Medium attack', shape: 'bolt', cost: 20, cooldown: 1.3,  cast: 0.3,  damage: 18, speed: 27, size: 0.3, splash: 2.2, text: '18 damage. Bursts in a small circle.' },
  strong: { type: 'attack', name: 'Strong attack', shape: 'area', cost: 38, cooldown: 4,    cast: 0.45, damage: 36, radius: 3.2, delay: 0.9, text: '36 damage. Lands on a marked circle after a moment.' },

  slow:   { type: 'curse', name: 'Slow',        shape: 'bolt', cost: 18, cooldown: 7, cast: 0.25, speed: 27, size: 0.26, lasts: 5, factor: 0.5,  text: 'Opponent moves at half speed for 5s.' },
  blind:  { type: 'curse', name: 'Darkness',    shape: 'bolt', cost: 22, cooldown: 9, cast: 0.25, speed: 27, size: 0.26, lasts: 5,               text: 'Opponent can barely see for 5s.' },
  drain:  { type: 'curse', name: 'Mana drain',  shape: 'bolt', cost: 18, cooldown: 9, cast: 0.25, speed: 27, size: 0.26, lasts: 7, factor: 0.35, text: 'Opponent regains far less mana for 7s.' },
  weaken: { type: 'curse', name: 'Weaken',      shape: 'bolt', cost: 18, cooldown: 8, cast: 0.25, speed: 27, size: 0.26, lasts: 6, factor: 0.6,  text: 'Opponent deals 40% less damage for 6s.' },

  heal:   { type: 'power', name: 'Healing',     shape: 'self', cost: 30, cooldown: 10, cast: 0.4, lasts: 3, perSecond: 9, text: 'Restores 27 health over 3s.' },
  power:  { type: 'power', name: 'Attack boost', shape: 'self', cost: 22, cooldown: 11, cast: 0.3, lasts: 6, factor: 1.5, text: 'You deal 50% more damage for 6s.' },
  haste:  { type: 'power', name: 'Speed boost', shape: 'self', cost: 16, cooldown: 9,  cast: 0.2, lasts: 6, factor: 1.45, text: 'You move 45% faster for 6s.' },

  barrier1: { type: 'barrier', name: 'Weak barrier',   shape: 'self', cost: 12, cooldown: 4,  cast: 0.1, lasts: 4, blocks: 12, text: 'Blocks 12 damage. Lasts 4s.' },
  barrier2: { type: 'barrier', name: 'Medium barrier', shape: 'self', cost: 24, cooldown: 7,  cast: 0.2, lasts: 5, blocks: 26, text: 'Blocks 26 damage. Lasts 5s.' },
  barrier3: { type: 'barrier', name: 'Strong barrier', shape: 'self', cost: 40, cooldown: 12, cast: 0.3, lasts: 6, blocks: 45, text: 'Blocks 45 damage. Lasts 6s.' },
};

export const TYPES = { attack: 'Attack', curse: 'Curse', power: 'Power-up', barrier: 'Barrier' };

// Every element can cast attacks and barriers. Curses and power-ups belong to certain elements.
export const spellsFor = (el) => ['weak', 'medium', 'strong', ...ELEMENTS[el].specials, 'barrier1', 'barrier2', 'barrier3'];

export const LEVELS = {
  easy:   { name: 'Easy',   think: 0.5,  gap: 1.5, error: 0.085, lead: 0.3, dodge: 0.25 },
  normal: { name: 'Normal', think: 0.28, gap: 0.85, error: 0.045, lead: 0.75, dodge: 0.6 },
  hard:   { name: 'Hard',   think: 0.15, gap: 0.45, error: 0.02, lead: 1, dodge: 0.95 },
};

const P = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
export const ICONS = {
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
