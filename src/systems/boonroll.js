import { BOONS, RARITIES } from '../data/boons.js';
import { HAMMERS, hammersFor } from '../data/weapons.js';

export function rollRarity(rng, bonus = 0) {
  const weights = RARITIES.map((r, i) => r.weight * (i === 0 ? 1 : 1 + bonus));
  let total = weights.reduce((a, b) => a + b, 0);
  let roll = rng.next() * total;
  for (let i = 0; i < weights.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return i;
  }
  return 0;
}

export function rollBoonChoices(rng, owned, count = 3, rarityBonus = 0) {
  const slots = ['attack', 'special', 'cast', 'dash', 'passive'];
  const ownedKeys = new Set(owned.map(b => b.god + ':' + b.slot));
  const pool = BOONS.filter(b => !ownedKeys.has(b.god + ':' + b.slot));
  const chosen = [];
  const usedSlots = new Set();
  const shuffled = rng.shuffle(pool);
  for (const b of shuffled) {
    if (chosen.length >= count) break;
    if (usedSlots.has(b.slot) && usedSlots.size < slots.length) continue;
    usedSlots.add(b.slot);
    chosen.push({ god: b.god, slot: b.slot, id: b.id, rarity: rollRarity(rng, rarityBonus) });
  }
  let fallback = shuffled.filter(b => !chosen.some(c => c.id === b.id));
  for (const b of fallback) {
    if (chosen.length >= count) break;
    chosen.push({ god: b.god, slot: b.slot, id: b.id, rarity: rollRarity(rng, rarityBonus) });
  }
  return chosen.slice(0, count);
}

export function rollHammerChoices(rng, owned, weaponId, count = 3) {
  const ownedIds = new Set(owned.map(h => h.id));
  const pool = hammersFor(weaponId).filter(h => !ownedIds.has(h.id));
  return rng.shuffle(pool).slice(0, count);
}
