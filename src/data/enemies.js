export const ENEMY_TYPES = {
  shade: {
    name: 'Shade', hp: 42, speed: 125, dmg: 9, r: 15, gold: 3,
    ai: 'melee', windup: 0.5, range: 52, arc: 2.2, cd: 1.2, color: 0xc06a6a
  },
  archer: {
    name: 'Numbskull Archer', hp: 32, speed: 105, dmg: 7, r: 14, gold: 3,
    ai: 'ranged', minRange: 280, maxRange: 430, projSpeed: 390, cd: 1.7, color: 0x7fb0d8
  },
  thorn: {
    name: 'Thorn Wretch', hp: 36, speed: 70, dmg: 6, r: 16, gold: 4,
    ai: 'caster', burst: 6, burstSpread: Math.PI * 2, cd: 2.6, projSpeed: 260, color: 0x9a7fd0
  },
  charger: {
    name: 'Wringer', hp: 62, speed: 95, dmg: 14, r: 19, gold: 4,
    ai: 'charge', windup: 0.55, chargeSpeed: 540, chargeDur: 0.5, cd: 2.2, color: 0xd8a05a
  },
  bomber: {
    name: 'Skullomaton', hp: 24, speed: 165, dmg: 18, r: 13, gold: 3,
    ai: 'bomber', blastR: 85, color: 0xd8d8d8
  },
  brute: {
    name: 'Brute', hp: 175, speed: 92, dmg: 18, r: 26, gold: 12,
    ai: 'brute', windup: 0.8, slamR: 125, cd: 2.4, color: 0xb04a4a
  },
  skull: {
    name: 'Bone Head', hp: 30, speed: 155, dmg: 10, r: 13, gold: 2,
    ai: 'bomber', blastR: 60, color: 0xe8e0d0
  }
};

export const BOSSES = {
  megaera: {
    name: 'Megaera, Fury of the Furies', hp: 2600, speed: 150, dmg: 14, r: 24,
    contact: 10, gold: 60, dark: 40
  },
  hydra: {
    name: 'The Bone Hydra', hp: 3200, speed: 55, dmg: 16, r: 34,
    contact: 12, gold: 80, dark: 50
  },
  theseus: {
    name: 'Theseus & Asterius', hp: 1800, speed: 130, dmg: 16, r: 22,
    contact: 12, gold: 100, dark: 60, duo: 'asterius'
  },
  asterius: {
    name: 'Asterius, Minotaur', hp: 1600, speed: 175, dmg: 18, r: 24,
    contact: 14, gold: 0, dark: 0
  },
  hades: {
    name: 'Hades, Lord of the Dead', hp: 4800, speed: 140, dmg: 20, r: 26,
    contact: 14, gold: 150, dark: 100
  }
};

export const SPAWN_WEIGHTS = {
  tartarus: { shade: 5, archer: 3, thorn: 2, charger: 1.5, bomber: 1, brute: 0.35 },
  asphodel: { shade: 4, archer: 3, thorn: 3, charger: 2.5, bomber: 2, brute: 0.5 },
  elysium: { shade: 3, archer: 3, thorn: 3, charger: 3, bomber: 2.5, brute: 0.8 },
  styx: { shade: 3, archer: 4, thorn: 3, charger: 3.5, bomber: 3, brute: 1 }
};

export const ELITE_CHANCE = { tartarus: 0.06, asphodel: 0.1, elysium: 0.14, styx: 0.18 };
