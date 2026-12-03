import { RARITIES, BOONS } from '../data/boons.js';
import { CONFIG } from '../config.js';

export const BOON_REF = Object.fromEntries(BOONS.map(b => [b.id, b]));

export function boonValue(boon, rarity) {
  return boon.val(RARITIES[rarity].mult);
}

export function hammerKindMult(p, kind) {
  if (kind === 'attack') return 1 + (p.hammer.atkDmg || 0);
  if (kind === 'special') return 1 + (p.hammer.spDmg || 0);
  return 1;
}

export function castMult(p) {
  let m = 1 + (p.mirror.castMult || 0);
  const c = p.boons.cast;
  if (c) {
    if (c.god === 'artemis') m += boonValue(BOON_REF.artC, c.rarity);
    if (c.god === 'dionysus') m += 0.20;
    if (c.god === 'athena') m += 0.10 * c.rarity;
  }
  if (p.keepsake === 'sigil') m += 0.15;
  return m;
}

export function kindCritChance(p, kind) {
  let c = CONFIG.player.critBase;
  const b = p.boons[kind];
  if (b && b.god === 'artemis') {
    if (kind === 'attack') c += boonValue(BOON_REF.artA, b.rarity);
    else if (kind === 'special') c += boonValue(BOON_REF.artS, b.rarity);
    else if (kind === 'cast') c += 0.08;
  }
  if (kind === 'dash' && p.boons.dash && p.boons.dash.god === 'artemis' && p.dashCritT > 0) {
    c += boonValue(BOON_REF.artD, p.boons.dash.rarity);
  }
  return c;
}

export function outDmg(base, kind, p, rng, e = null) {
  let dmg = base;
  dmg *= hammerKindMult(p, kind);
  dmg *= p.mirror.dmgMult || 1;
  if (p.hunterStacks > 0 && p.boons.passive && p.boons.passive.artP) {
    dmg *= 1 + boonValue(BOON_REF.artP, p.boons.passive.artP) * p.hunterStacks;
  }
  dmg *= p.bossDmgBonus || 1;
  if (kind === 'cast') dmg *= castMult(p);
  if (e && e.chill > 0 && p.boons.passive && p.boons.passive.demP) {
    dmg *= 1 + boonValue(BOON_REF.demP, p.boons.passive.demP);
  }
  if (e && e.weakDmgTaken) dmg *= e.weakDmgTaken;
  const crit = rng.chance(kindCritChance(p, kind));
  if (crit) dmg *= CONFIG.player.critMult;
  return { dmg: Math.max(1, Math.round(dmg)), crit };
}

export function procOnHit(e, kind, p, ctx) {
  const events = [];
  const b = p.boons[kind];
  if (b) {
    const v = boonValue(BOON_REF[b.id], b.rarity);
    switch (b.id) {
      case 'zeusA':
        events.push({ type: 'chain', src: e, dmg: ctx.baseDmg * v, maxTargets: 2 });
        break;
      case 'zeusC':
        events.push({ type: 'chain', src: e, dmg: ctx.baseDmg * v, maxTargets: 3 });
        break;
      case 'zeusS':
        events.push({ type: 'ring', src: e, radius: 120, dmg: ctx.baseDmg * v });
        break;
      case 'poseiA':
        events.push({ type: 'knock', src: e, force: v, dmgBonus: 0.1 });
        break;
      case 'poseiS':
        events.push({ type: 'knock', src: e, force: v, dmgBonus: 0.15 });
        break;
      case 'poseiC':
        events.push({ type: 'splash', src: e, radius: 100, dmg: ctx.baseDmg * v, force: 500 });
        break;
      case 'athA':
        events.push({ type: 'deflectChance', chance: v });
        break;
      case 'athS':
        events.push({ type: 'deflectChance', chance: v });
        break;
      case 'athC':
        events.push({ type: 'shieldWave', src: e, radius: 90 });
        break;
      case 'aphA': case 'aphS': case 'aphD':
        events.push({ type: 'weak', src: e, dur: v });
        break;
      case 'aphC':
        events.push({ type: 'weak', src: e, dur: 3 });
        break;
      case 'aresA': case 'aresS':
        events.push({ type: 'doom', src: e, dmg: v, dur: 1.2 });
        break;
      case 'aresC':
        events.push({ type: 'doom', src: e, dmg: v, dur: 1.0 });
        break;
      case 'dionA': case 'dionS':
        events.push({ type: 'hangover', src: e, stacks: 1, dps: v, max: 5 + dionStackBonus(p) });
        break;
      case 'dionC':
        events.push({ type: 'hangover', src: e, stacks: Math.round(v), dps: 4 * (p.boons.passive && p.boons.passive.dionP ? 1.25 : 1), max: 5 + dionStackBonus(p) });
        break;
      case 'demA': case 'demS':
        events.push({ type: 'chill', src: e, slow: v, dur: 3 });
        break;
      case 'demC':
        events.push({ type: 'iceBlast', src: e, radius: 90, dmg: ctx.baseDmg * v, slow: 0.45, dur: 3 });
        break;
      default: break;
    }
  }
  return events;
}

function dionStackBonus(p) {
  return p.boons.passive && p.boons.passive.dionP ? Math.round(boonValue(BOON_REF.dionP, p.boons.passive.dionP)) : 0;
}

export function incomingDamage(dmg, p) {
  return Math.max(1, Math.round(dmg * (1 - (p.mirror.dmgReduction || 0))));
}
