import { ENEMY_TYPES } from '../data/enemies.js';
import { BAL, enemyDmgScale } from './balance.js';

export const REWARD_TYPES = {
  boon: { icon: '🍷', label: 'Boon' },
  health: { icon: '❤', label: 'Centaur Heart' },
  gold: { icon: '💰', label: 'Charon\'s Obol' },
  hammer: { icon: '🔨', label: 'Daedalus Hammer' },
  shop: { icon: '🛒', label: 'Wretched Broker' },
  dark: { icon: '💎', label: 'Darkness' },
  boss: { icon: '☠', label: 'Boss' }
};

export function doorRewards(rng, ctx) {
  const { biomeIndex, roomIdx, roomsInBiome, hammersTaken, absRoom, biomeId } = ctx;
  const doors = [];
  const isLast = roomIdx === roomsInBiome - 1;

  if (isLast) {
    doors.push({ type: 'boss' });
    const second = rng.pick(['boon', 'health', 'gold']);
    doors.push({ type: second });
    return doors;
  }

  if (roomIdx === 1 && hammersTaken < 2) {
    doors.push({ type: 'hammer' });
  } else {
    doors.push({ type: 'boon' });
  }

  if (absRoom === 4 || absRoom === 11) {
    doors.push({ type: 'shop' });
    return doors;
  }

  const roll = rng.next();
  if (roll < 0.32) doors.push({ type: 'boon' });
  else if (roll < 0.55) doors.push({ type: 'health' });
  else if (roll < 0.78) doors.push({ type: 'gold' });
  else if (roll < 0.9) doors.push({ type: 'dark' });
  else doors.push({ type: 'hammer' });

  return doors;
}

export function genShopStock(rng, absRoom) {
  const items = [
    { id: 'heal', name: 'Restorative Drops', desc: 'Restore 50% HP', cost: 120 },
    { id: 'maxhp', name: 'Centaur Heart', desc: '+25 max HP', cost: 150 },
    { id: 'boon', name: 'God\'s Favor', desc: 'A random Boon', cost: 160 },
    { id: 'dash', name: 'Hermes\' Sandals', desc: '+1 dash charge this run', cost: 220 },
    { id: 'dark', name: 'Darkness Crystal', desc: '+50 Darkness', cost: 100 }
  ];
  if (absRoom >= 8) {
    items.push({ id: 'hammer', name: 'Daedalus Hammer', desc: 'An anvil upgrade', cost: 280 });
  }
  return rng.shuffle(items).slice(0, 4);
}

export function waveComposition(biomeId, roomIdx, biomeIndex, rng, spawnWeights, eliteChance) {
  const comps = [];
  const base = Math.min(12, Math.round(4 + roomIdx * 0.7 + biomeIndex * 2));
  const waveCount = roomIdx >= 1 && base >= 8 ? 2 : 1;
  const total = base;
  const entries = Object.entries(spawnWeights[biomeId]);
  const totalW = entries.reduce((a, [, w]) => a + w, 0);
  const dmgScale = enemyDmgScale(biomeIndex, roomIdx);
  const costOf = (type, elite) => ENEMY_TYPES[type].dmg * dmgScale * (elite ? BAL.enemy.eliteDmg : 1);
  const cheapest = entries.map(([id]) => id).sort((a, b) => ENEMY_TYPES[a].dmg - ENEMY_TYPES[b].dmg)[0];
  let remaining = total;
  for (let w = 0; w < waveCount; w++) {
    const n = w === waveCount - 1 ? remaining : Math.ceil(total / waveCount);
    remaining -= n;
    const wave = [];
    let spent = 0;
    for (let i = 0; i < n; i++) {
      let roll = rng.next() * totalW;
      let type = entries[0][0];
      for (const [id, wt] of entries) {
        roll -= wt;
        if (roll <= 0) { type = id; break; }
      }
      const elite = rng.chance(eliteChance[biomeId] + roomIdx * 0.01);
      if (spent + costOf(type, elite) > BAL.wave.threatCap) {
        const affordable = entries
          .map(([id]) => id)
          .filter(id => spent + ENEMY_TYPES[id].dmg * dmgScale <= BAL.wave.threatCap)
          .sort((a, b) => ENEMY_TYPES[a].dmg - ENEMY_TYPES[b].dmg);
        if (!affordable.length) break;
        type = affordable[0];
      }
      spent += costOf(type, elite);
      wave.push({ type, elite });
    }
    if (wave.length) comps.push(wave);
  }
  return comps;
}
