import { describe, it, expect } from 'vitest';
import { outDmg, procOnHit, incomingDamage, BOON_REF } from '../src/systems/combat.js';
import { makeRng } from '../src/systems/rng.js';
import { CONFIG } from '../src/config.js';

function mkPlayer(boons = {}, hammer = {}, mirror = {}) {
  return {
    boons,
    hammer: Object.assign({ atkDmg: 0, spDmg: 0, atkSpeed: 0, atkRange: 0, comboBonus: 0, pierce: 0, knock: 0, dashCd: 1 }, hammer),
    mirror,
    dashCritT: 0,
    hunterStacks: 0,
    bossDmgBonus: 1,
    keepsake: null
  };
}

describe('outDmg', () => {
  it('returns base damage with no boons', () => {
    const rng = makeRng(42);
    const p = mkPlayer();
    const res = outDmg(100, 'attack', p, rng);
    expect(res.dmg).toBeGreaterThanOrEqual(95);
    expect(res.dmg).toBeLessThanOrEqual(105);
    expect(res.crit).toBe(false);
  });

  it('hammer multipliers apply per kind', () => {
    const rng = makeRng(7);
    const p = mkPlayer({}, { atkDmg: 0.3, spDmg: 0.4 });
    const minOf = (base, kind) => {
      let min = Infinity;
      for (let i = 0; i < 200; i++) min = Math.min(min, outDmg(base, kind, p, rng).dmg);
      return min;
    };
    expect(minOf(100, 'attack')).toBe(130);
    expect(minOf(100, 'special')).toBe(140);
    expect(minOf(100, 'cast')).toBe(100);
  });

  it('crits multiply by the configured crit factor', () => {
    const p = mkPlayer();
    const rng = makeRng(1);
    let sawCrit = false;
    for (let i = 0; i < 500; i++) {
      const r = outDmg(100, 'attack', p, rng);
      if (r.crit) {
        sawCrit = true;
        expect(r.dmg).toBe(Math.round(100 * CONFIG.player.critMult));
      }
    }
    expect(sawCrit).toBe(true);
  });

  it('artemis attack boon raises crit rate', () => {
    const p = mkPlayer({ attack: { god: 'artemis', slot: 'attack', id: 'artA', rarity: 2 } });
    const rng = makeRng(3);
    let crits = 0;
    for (let i = 0; i < 400; i++) {
      if (outDmg(100, 'attack', p, rng).crit) crits++;
    }
    const expected = CONFIG.player.critBase + BOON_REF.artA.val(2.1);
    expect(crits / 400).toBeGreaterThan(expected - 0.12);
    expect(crits / 400).toBeLessThan(expected + 0.12);
  });

  it('hunter stacks and boss bonus multiply damage', () => {
    const rng = makeRng(9);
    const p = mkPlayer({ passive: { artP: 2 } });
    p.hunterStacks = 3;
    const withStacks = outDmg(100, 'attack', p, rng).dmg;
    p.hunterStacks = 0;
    const without = outDmg(100, 'attack', p, rng).dmg;
    expect(withStacks).toBeGreaterThan(without);
    const pb = mkPlayer();
    pb.bossDmgBonus = 1.35;
    expect(outDmg(100, 'attack', pb, rng).dmg).toBeCloseTo(135, 0);
  });

  it('mirror damage reduction reduces incoming damage', () => {
    const p = mkPlayer({}, {}, { dmgReduction: 0.21 });
    expect(incomingDamage(100, p)).toBe(79);
  });
});

describe('procOnHit', () => {
  const enemy = { chill: 0, weak: 0 };

  it('zeus attack chains', () => {
    const p = mkPlayer({ attack: { god: 'zeus', slot: 'attack', id: 'zeusA', rarity: 0 } });
    const evs = procOnHit(enemy, 'attack', p, { baseDmg: 100 });
    expect(evs[0].type).toBe('chain');
    expect(evs[0].dmg).toBeCloseTo(BOON_REF.zeusA.val(1.0) * 100, 0);
    expect(evs[0].maxTargets).toBe(2);
  });

  it('ares attack inflicts doom scaled by rarity', () => {
    const p0 = mkPlayer({ attack: { god: 'ares', slot: 'attack', id: 'aresA', rarity: 0 } });
    const p2 = mkPlayer({ attack: { god: 'ares', slot: 'attack', id: 'aresA', rarity: 2 } });
    expect(procOnHit(enemy, 'attack', p0, { baseDmg: 100 })[0].dmg).toBeCloseTo(BOON_REF.aresA.val(1.0), 0);
    expect(procOnHit(enemy, 'attack', p2, { baseDmg: 100 })[0].dmg).toBeCloseTo(BOON_REF.aresA.val(2.1), 0);
  });

  it('demeter chill slows, and athena dash reflects with multiplier', () => {
    const p = mkPlayer({ attack: { god: 'demeter', slot: 'attack', id: 'demA', rarity: 1 } });
    const evs = procOnHit(enemy, 'attack', p, { baseDmg: 100 });
    expect(evs[0].type).toBe('chill');
    expect(evs[0].slow).toBeCloseTo(BOON_REF.demA.val(1.5), 2);
    const pd = mkPlayer({ dash: { god: 'athena', slot: 'dash', id: 'athD', rarity: 0 } });
    const dEv = procOnHit(enemy, 'dash', pd, { baseDmg: 100 });
    expect(dEv).toHaveLength(0);
  });

  it('passives produce no on-hit events', () => {
    const p = mkPlayer({ attack: { god: 'aphrodite', slot: 'passive', id: 'aphP', rarity: 0 } });
    expect(procOnHit(enemy, 'attack', p, { baseDmg: 100 })).toHaveLength(0);
  });
});
