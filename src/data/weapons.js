export const WEAPONS = {
  blade: {
    id: 'blade',
    name: 'Stygian Blade',
    desc: 'Relentless slashes. Third combo strike hits harder and wider.',
    color: 0xc7b9ff,
    atk: { kind: 'melee', dmg: 24, cd: 0.32, arc: 1.9, range: 105, swingDur: 0.14, combo: 3, comboBonus: 0.45, comboArc: 2.5 },
    sp: { kind: 'melee', dmg: 16, cd: 1.9, dash: 240, arc: 2.3, range: 115, swingDur: 0.16 },
    dps: 82
  },
  bow: {
    id: 'bow',
    name: 'Heart-Seeking Bow',
    desc: 'Hold to charge a power shot. Special fires an arrow volley.',
    color: 0x9fe6b8,
    atk: { kind: 'shot', dmg: 20, maxDmg: 58, charge: 0.65, cd: 0.1, speed: 720, speedMax: 980, r: 7 },
    sp: { kind: 'volley', dmg: 13, cd: 2.6, count: 5, spread: 0.55, speed: 780, r: 6 },
    dps: 72
  },
  shield: {
    id: 'shield',
    name: 'Shield of Chaos',
    desc: 'Bash foes back. Special is a charging bull rush that deflects.',
    color: 0x9fc3ff,
    atk: { kind: 'melee', dmg: 22, cd: 0.45, arc: 1.5, range: 90, swingDur: 0.15, knock: 420 },
    sp: { kind: 'rush', dmg: 26, cd: 2.8, dur: 0.42, speed: 660, deflect: true },
    dps: 58
  },
  spear: {
    id: 'spear',
    name: 'Eternal Spear',
    desc: 'Long-reaching thrusts. Special is a spinning sweep around you.',
    color: 0xffd59f,
    atk: { kind: 'melee', dmg: 26, cd: 0.38, arc: 0.85, range: 155, swingDur: 0.13, knock: 160 },
    sp: { kind: 'spin', dmg: 30, cd: 2.5, windup: 0.22, radius: 130 },
    dps: 76
  },
  fists: {
    id: 'fists',
    name: 'Twin Fists of Malphon',
    desc: 'Blistering punch flurries. Special is a dashing uppercut.',
    color: 0xffb0c8,
    atk: { kind: 'melee', dmg: 13, cd: 0.16, arc: 1.55, range: 76, swingDur: 0.08, knock: 60 },
    sp: { kind: 'dashpunch', dmg: 20, cd: 1.6, dur: 0.2, dash: 290, arc: 2.4, range: 85 },
    dps: 88
  }
};

export const WEAPON_IDS = Object.keys(WEAPONS);

export const HAMMERS = [
  { id: 'edge', name: 'Sharpened Edge', desc: '+30% Attack damage', weapons: 'all', apply: p => { p.hammer.atkDmg += 0.30; } },
  { id: 'impact', name: 'Heavy Impact', desc: '+40% Special damage', weapons: 'all', apply: p => { p.hammer.spDmg += 0.40; } },
  { id: 'swift', name: 'Swift Strike', desc: '+25% Attack speed', weapons: 'all', apply: p => { p.hammer.atkSpeed += 0.25; } },
  { id: 'recovery', name: 'Quick Recovery', desc: '-30% Dash cooldown', weapons: 'all', apply: p => { p.hammer.dashCd *= 0.7; } },
  { id: 'stone', name: 'Extra Bloodstone', desc: '+1 Cast stone', weapons: 'all', apply: p => { p.stonesMax += 1; p.stones += 1; } },
  { id: 'splitter', name: 'World Splitter', desc: '+35% Attack range', weapons: ['blade', 'spear'], apply: p => { p.hammer.atkRange += 0.35; } },
  { id: 'combo', name: 'Combo Master', desc: 'Final combo strike +50% damage', weapons: ['blade'], apply: p => { p.hammer.comboBonus += 0.5; } },
  { id: 'piercing', name: 'Piercing Volley', desc: 'Arrows pierce one extra foe', weapons: ['bow'], apply: p => { p.hammer.pierce += 1; } },
  { id: 'colossus', name: 'Colossus Rush', desc: 'Rush deals +60% damage, massive knockback', weapons: ['shield'], apply: p => { p.hammer.spDmg += 0.6; p.hammer.knock += 400; } },
  { id: 'flurry', name: 'Flurry Jab', desc: '+35% Attack speed', weapons: ['fists'], apply: p => { p.hammer.atkSpeed += 0.35; } },
  { id: 'ironskin', name: 'Bronze Skin', desc: '+30 max HP', weapons: 'all', apply: p => { p.maxhp += 30; p.hp += 30; } }
];

export function hammersFor(weaponId) {
  return HAMMERS.filter(h => h.weapons === 'all' || h.weapons.includes(weaponId));
}
