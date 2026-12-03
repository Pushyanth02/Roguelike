export const CONFIG = {
  width: 1280,
  height: 720,
  arena: { w: 1700, h: 1150 },
  player: {
    r: 14,
    baseHp: 50,
    speed: 285,
    dashSpeed: 820,
    dashDur: 0.2,
    dashCd: 0.85,
    baseDashCharges: 2,
    iframeHit: 0.8,
    castDmg: 55,
    castCd: 0.55,
    baseStones: 2,
    critBase: 0.05,
    critMult: 2.5
  },
  biomes: [
    { id: 'tartarus', name: 'Tartarus', rooms: 6, boss: 'megaera',
      palette: { bg: 0x14101f, floor: 0x241b38, floor2: 0x2c2244, wall: 0x0c0916, accent: 0x8f6fd8, hazard: 0x4a2f7a } },
    { id: 'asphodel', name: 'Asphodel', rooms: 5, boss: 'hydra',
      palette: { bg: 0x1f0e0a, floor: 0x3a1c12, floor2: 0x4a2416, wall: 0x140806, accent: 0xff7a3d, hazard: 0xd94f2a } },
    { id: 'elysium', name: 'Elysium', rooms: 5, boss: 'theseus',
      palette: { bg: 0x0b1a12, floor: 0x16352a, floor2: 0x1d4534, wall: 0x071009, accent: 0x7fe0a8, hazard: 0x2e8f5f } },
    { id: 'styx', name: 'Temple of Styx', rooms: 3, boss: 'hades',
      palette: { bg: 0x131313, floor: 0x262626, floor2: 0x303030, wall: 0x0a0a0a, accent: 0xd8d8d8, hazard: 0x554433 } }
  ],
  colors: {
    player: 0xf2e9dc,
    enemy: 0xd85a5a,
    enemyElite: 0xffb84d,
    boss: 0xff5577,
    projFriendly: 0x9fd8ff,
    projEnemy: 0xff8a6b
  }
};
