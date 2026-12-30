# Elemental duel

A 3D magic fighting game that runs in the browser. Pick up to two elements, fill five spell slots, then beat the computer mage by aiming, shooting and dodging.

## Play it on your computer

Browsers don't load game modules from a double-clicked file, so start a small web server in this folder:

    python -m http.server 8000

Then open http://localhost:8000. `npx serve` works too.

Move with WASD, aim with the mouse, cast with 1 to 5 (click casts slot 1), jump with Space, dash with Shift, pause with Esc.

## Where things are

| File | What it holds |
| --- | --- |
| `src/spells.js` | Every spell, element and number (damage, mana, times). Start here to rebalance. |
| `src/mage.js` | The character model and its animations |
| `src/arena.js` | The stage and its obstacles |
| `src/duel.js` | Fight rules, bolts, curses, barriers and effects |
| `src/ai.js` | The computer opponent |
| `src/main.js` | Controls, camera, pick screen and health bars |
| `vendor/` | three.js 0.180.0, the 3D library (MIT licence) |
