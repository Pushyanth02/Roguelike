import { describe, it, expect } from 'vitest';
import { WEAPONS, WEAPON_IDS, HAMMERS, hammersFor } from '../src/data/weapons.js';
import { BOONS, GODS, RARITIES } from '../src/data/boons.js';
import { ENEMY_TYPES, BOSSES, SPAWN_WEIGHTS, ELITE_CHANCE } from '../src/data/enemies.js';
import { MIRROR, KEEPSAKES, computeMirrorMods } from '../src/data/meta.js';
import { CONFIG } from '../src/config.js';

describe('weapon data', () => {
  it('has 5 weapons with melee/shot attacks', () => {
    expect(WEAPON_IDS).toHaveLength(5);
    for (const id of WEAPON_IDS) {
      const w = WEAPONS[id];
      expect(w.atk.dmg).toBeGreaterThan(0);
      expect(w.atk.cd).toBeGreaterThan(0);
      expect(w.sp.dmg).toBeGreaterThan(0);
      expect(w.sp.cd).toBeGreaterThan(0);
      expect(w.dps).toBeGreaterThan(0);
    }
  });

  it('every weapon has at least 4 valid hammer options', () => {
    for (const id of WEAPON_IDS) {
      expect(hammersFor(id).length).toBeGreaterThanOrEqual(4);
    }
  });

  it('hammer pool has no duplicate ids', () => {
    const ids = HAMMERS.map(h => h.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('boon data', () => {
  it('covers 8 gods with attack/special/cast/dash slots', () => {
    expect(Object.keys(GODS)).toHaveLength(8);
    for (const god of Object.keys(GODS)) {
      const mine = BOONS.filter(b => b.god === god);
      expect(mine.length).toBeGreaterThanOrEqual(3);
    }
    for (const slot of ['attack', 'special', 'cast', 'dash']) {
      expect(BOONS.filter(b => b.slot === slot).length).toBeGreaterThanOrEqual(6);
    }
  });

  it('rarity scaling is strictly increasing and positive', () => {
    for (const b of BOONS) {
      const c = b.val(1.0), r = b.val(1.5), e = b.val(2.1);
      expect(c).toBeGreaterThan(0);
      expect(r).toBeGreaterThan(c);
      expect(e).toBeGreaterThan(r);
    }
  });

  it('descriptions render without crashing for all rarities', () => {
    for (const b of BOONS) {
      for (const r of RARITIES) {
        expect(typeof b.desc(r.mult)).toBe('string');
        expect(b.desc(r.mult).length).toBeGreaterThan(5);
      }
    }
  });
});

describe('enemy and boss data', () => {
  it('all enemy types used in spawn weights exist', () => {
    for (const biome of Object.keys(SPAWN_WEIGHTS)) {
      for (const type of Object.keys(SPAWN_WEIGHTS[biome])) {
        expect(ENEMY_TYPES[type]).toBeDefined();
      }
      expect(ELITE_CHANCE[biome]).toBeLessThan(0.25);
    }
  });

  it('bosses are defined for every biome and stats are sane', () => {
    for (const b of CONFIG.biomes) {
      expect(BOSSES[b.boss]).toBeDefined();
      expect(BOSSES[b.boss].hp).toBeGreaterThan(500);
      expect(BOSSES[b.boss].hp).toBeLessThan(5000);
    }
    expect(BOSSES.theseus.duo).toBe('asterius');
    expect(BOSSES.asterius).toBeDefined();
  });
});

describe('mirror of night', () => {
  it('8 upgrades with sane costs and max levels', () => {
    expect(MIRROR).toHaveLength(8);
    for (const m of MIRROR) {
      expect(m.max).toBeGreaterThanOrEqual(2);
      expect(m.cost(0)).toBeGreaterThan(0);
      expect(m.cost(m.max - 1)).toBeGreaterThan(m.cost(0));
    }
  });

  it('mirror mods scale with levels', () => {
    const base = computeMirrorMods({ mirror: {} });
    const maxed = computeMirrorMods({ mirror: Object.fromEntries(MIRROR.map(m => [m.id, m.max])) });
    expect(maxed.maxHp).toBeGreaterThan(base.maxHp);
    expect(maxed.dmgMult).toBeGreaterThan(base.dmgMult);
    expect(maxed.defiance).toBeGreaterThanOrEqual(2);
    expect(maxed.dmgReduction).toBeGreaterThan(0);
  });

  it('keepsakes are unique and describable', () => {
    const ids = KEEPSAKES.map(k => k.id);
    expect(new Set(ids).size).toBe(4);
  });
});
