export const BAL = {
  wave: {
    threatCap: 100
  },
  enemy: {
    hpRoomGrowth: 0.11,
    hpBiomeGrowth: 0.18,
    dmgRoomGrowth: 0.045,
    eliteHp: 1.85,
    eliteDmg: 1.3,
    eliteGold: 3
  },
  targets: {
    waveClearSecMin: 8,
    waveClearSecMax: 52,
    bossFightSecMin: 30,
    bossFightSecMax: 150,
    roomDmgTakenMaxPct: 0.4
  }
};

export function totalAbsRoom(biomeIndex, roomIdx) {
  const per = [7, 6, 6, 4];
  let n = 0;
  for (let b = 0; b < biomeIndex; b++) n += per[b];
  return n + roomIdx + 1;
}

export function enemyHpScale(biomeIndex, roomIdx) {
  return 1
    + BAL.enemy.hpRoomGrowth * (totalAbsRoom(biomeIndex, roomIdx) - 1)
    + BAL.enemy.hpBiomeGrowth * biomeIndex;
}

export function enemyDmgScale(biomeIndex, roomIdx) {
  return 1 + BAL.enemy.dmgRoomGrowth * (totalAbsRoom(biomeIndex, roomIdx) - 1);
}

export function goldReward(biomeIndex, roomIdx, eliteCount) {
  return 8 + biomeIndex * 4 + roomIdx * 2 + eliteCount * 5;
}

export function bossHp(biomeIndex, base) {
  return Math.round(base * (1 + 0.08 * biomeIndex));
}

export function playerDpsEstimate(weapon) {
  const dps = { blade: 82, bow: 72, shield: 58, spear: 76, fists: 88 };
  return dps[weapon] || 70;
}

export function ttkEnemy(enemyHp, dps, uptime = 0.75) {
  return enemyHp / (dps * uptime);
}

export function ttkBoss(bossHp, dps, boonMult = 1.35, uptime = 0.65) {
  return bossHp / (dps * boonMult * uptime);
}
