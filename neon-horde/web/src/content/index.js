// All balance data in one object (G.content). Pure data — importable in Node.
import { weapons, combat } from './data/weapons.js';
import { passives } from './data/passives.js';
import { evolutions } from './data/evolutions.js';
import { enemies, elite } from './data/enemies.js';
import { bosses } from './data/bosses.js';
import { waves } from './data/waves.js';
import { characters, supers } from './data/characters.js';
import { meta, economy } from './data/meta.js';

export const CONTENT = {
  weapons, passives, evolutions, enemies, elite, bosses, waves, characters, meta, economy,
  // extras (not in PLAN §7 but harmless): combat constants, super tunables
  combat, supers,
};
