import { describe, it, expect } from 'vitest';
import { enemyHpScale, enemyDmgScale, totalAbsRoom, ttkEnemy, ttkBoss, playerDpsEstimate, BAL } from '../src/systems/balance.js';
import { waveComposition, doorRewards, genShopStock } from '../src/systems/rewards.js';
import { rollBoonChoices, rollRarity } from '../src/systems/boonroll.js';
import { makeRng } from '../src/systems/rng.js';
import { ENEMY_TYPES, BOSSES, SPAWN_WEIGHTS, ELITE_CHANCE } from '../src/data/enemies.js';
import { CONFIG } from '../src/config.js';
import { MIRROR } from '../src/data/meta.js';
import { outDmg } from '../src/systems/combat.js';

const WAVE_IDS = ['tartarus', 'asphodel', 'elysium', 'styx'];

function avgDps(weaponId, boonsMult = 1.25) {
  return playerDpsEstimate(weaponId) * boonsMult;
}

describe('run progression curve', () => {
  it('room numbering is monotonic and ends at the final boss', () => {
    let last = 0;
    for (let b = 0; b < CONFIG.biomes.length; b++) {
      const rooms = CONFIG.biomes[b].rooms;
      for (let r = 0; r <= rooms; r++) {
        const n = totalAbsRoom(b, r);
        expect(n).toBeGreaterThan(last);
        last = n;
      }
    }
    expect(last).toBe(23);
  });

  it('enemy hp scaling stays within a playable band', () => {
    expect(enemyHpScale(0, 0)).toBeCloseTo(1, 5);
    expect(enemyHpScale(3, 2)).toBeLessThan(4);
    expect(enemyDmgScale(3, 2)).toBeLessThan(2);
  });

  it('every wave is clearable within the target time window', () => {
    for (let b = 0; b < 4; b++) {
      for (let r = 0; r < CONFIG.biomes[b].rooms; r++) {
        const comps = waveComposition(WAVE_IDS[b], r, b, makeRng(1000 + b * 31 + r), SPAWN_WEIGHTS, ELITE_CHANCE);
        for (const wave of comps) {
          let waveHp = 0;
          for (const c of wave) {
            const t = ENEMY_TYPES[c.type];
            waveHp += t.hp * enemyHpScale(b, r) * (c.elite ? BAL.enemy.eliteHp : 1);
          }
          const worstCaseTtk = ttkEnemy(waveHp, avgDps('shield'), 0.8);
          expect(worstCaseTtk).toBeLessThan(BAL.targets.waveClearSecMax);
          expect(worstCaseTtk).toBeGreaterThan(2);
        }
      }
    }
  });

  it('bosses fall within the target fight duration', () => {
    const bossList = [
      { ids: ['megaera'], b: 0 }, { ids: ['hydra'], b: 1 }, { ids: ['theseus', 'asterius'], b: 2 }, { ids: ['hades'], b: 3 }
    ];
    for (const { ids, b } of bossList) {
      const hp = ids.reduce((s, id) => s + BOSSES[id].hp, 0) * (1 + 0.08 * b);
      const ttk = ttkBoss(hp, avgDps('blade', 1.3));
      expect(ttk).toBeLessThan(BAL.targets.bossFightSecMax);
      expect(ttk).toBeGreaterThan(BAL.targets.bossFightSecMin * 0.8);
    }
  });

  it('total run threat is survivable with healing and pickups', () => {
    const baseHp = CONFIG.player.baseHp;
    const mirrorVitality = MIRROR.find(m => m.id === 'vitality').max;
    const effectiveHp = baseHp + 20 * mirrorVitality;
    for (let b = 0; b < 4; b++) {
      for (let r = 0; r < CONFIG.biomes[b].rooms; r++) {
        const comps = waveComposition(WAVE_IDS[b], r, b, makeRng(2000 + b * 17 + r), SPAWN_WEIGHTS, ELITE_CHANCE);
        for (const wave of comps) {
          const threat = wave.reduce((s, c) => s + ENEMY_TYPES[c.type].dmg * enemyDmgScale(b, r) * (c.elite ? BAL.enemy.eliteDmg : 1), 0);
          expect(threat / effectiveHp).toBeLessThan(1.0);
        }
      }
    }
  });
});

describe('reward and door generation', () => {
  it('last room of a biome always offers a boss door', () => {
    for (const b of WAVE_IDS) {
      for (let seed = 0; seed < 50; seed++) {
        const doors = doorRewards(makeRng(seed), {
          biomeIndex: 0, roomIdx: 5, roomsInBiome: 6, hammersTaken: 0, absRoom: 6, biomeId: b
        });
        expect(doors[0].type).toBe('boss');
      }
    }
  });

  it('second room guarantees a hammer early in a run', () => {
    for (let seed = 0; seed < 50; seed++) {
      const doors = doorRewards(makeRng(seed * 7 + 1), {
        biomeIndex: 0, roomIdx: 1, roomsInBiome: 6, hammersTaken: 0, absRoom: 2, biomeId: 'tartarus'
      });
      expect(doors.some(d => d.type === 'hammer')).toBe(true);
    }
  });

  it('shops appear at fixed checkpoints', () => {
    for (let seed = 0; seed < 50; seed++) {
      const doors = doorRewards(makeRng(seed * 13 + 5), {
        biomeIndex: 0, roomIdx: 3, roomsInBiome: 6, hammersTaken: 1, absRoom: 4, biomeId: 'tartarus'
      });
      expect(doors.some(d => d.type === 'shop')).toBe(true);
    }
  });

  it('shop stock is affordable relative to earnings', () => {
    const stock = genShopStock(makeRng(5), 4);
    expect(stock.length).toBe(4);
    for (const it of stock) {
      expect(it.cost).toBeGreaterThan(50);
      expect(it.cost).toBeLessThan(300);
    }
  });
});

describe('boon economy', () => {
  it('choice offers exactly 3 distinct boons across distinct slots when possible', () => {
    const rng = makeRng(11);
    for (let seed = 0; seed < 100; seed++) {
      const cards = rollBoonChoices(makeRng(seed * 3 + 2), [], 3, 0);
      expect(cards).toHaveLength(3);
      expect(new Set(cards.map(c => c.id)).size).toBe(3);
    }
  });

  it('never re-offers an owned core-slot boon from the same god', () => {
    const owned = [{ god: 'zeus', slot: 'attack', id: 'zeusA', rarity: 0 }];
    for (let seed = 0; seed < 100; seed++) {
      const cards = rollBoonChoices(makeRng(seed * 5 + 3), owned, 3, 0);
      for (const c of cards) {
        expect(c.id).not.toBe('zeusA');
      }
    }
  });

  it('rarity distribution shifts with keepsake bonus', () => {
    const rng = makeRng(99);
    let epics = 0;
    for (let i = 0; i < 5000; i++) {
      if (rollRarity(rng, 0) === 2) epics++;
    }
    const baseRate = epics / 5000;
    let bonusEpics = 0;
    for (let i = 0; i < 5000; i++) {
      if (rollRarity(rng, 1.2) === 2) bonusEpics++;
    }
    expect(bonusEpics / 5000).toBeGreaterThan(baseRate);
    expect(baseRate).toBeGreaterThan(0.05);
    expect(baseRate).toBeLessThan(0.2);
  });
});

describe('combat throughput sanity', () => {
  it('weapon dps values match stat-derived estimates', () => {
    const derived = {
      blade: (24 * (1 + 0.45 * (1 / 3))) / 0.32,
      spear: 26 / 0.38,
      fists: 13 / 0.16,
      shield: 22 / 0.45,
      bow: 40 / 0.55
    };
    for (const id of Object.keys(derived)) {
      const ratio = playerDpsEstimate(id) / derived[id];
      expect(ratio).toBeGreaterThan(0.75);
      expect(ratio).toBeLessThan(1.35);
    }
  });

  it('cast damage is a meaningful spike but not spammable', () => {
    const rng = makeRng(4);
    const p = { boons: {}, hammer: { atkDmg: 0, spDmg: 0 }, mirror: {}, dashCritT: 0, hunterStacks: 0, bossDmgBonus: 1, keepsake: null };
    const cast = outDmg(CONFIG.player.castDmg, 'cast', p, rng).dmg;
    expect(cast).toBeCloseTo(CONFIG.player.castDmg, 0);
    expect(cast).toBeGreaterThan(ENEMY_TYPES.shade.hp * 0.6);
  });
});
