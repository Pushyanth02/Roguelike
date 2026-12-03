export const MIRROR = [
  { id: 'vitality', name: 'Shadow Presence', max: 3, cost: l => 20 + l * 15, desc: l => `+${20 * l} max HP` },
  { id: 'defiance', name: 'Death Defiance', max: 2, cost: l => 120 + l * 150, desc: l => `${l} extra life${l > 1 ? 's' : ''} per run` },
  { id: 'reflex', name: 'Greater Reflex', max: 2, cost: l => 60 + l * 90, desc: l => `+${l} dash charge${l > 1 ? 's' : ''}` },
  { id: 'ferocity', name: 'Chthonic Ferocity', max: 3, cost: l => 30 + l * 25, desc: l => `+${8 * l}% damage` },
  { id: 'cast', name: 'Chthonic Fever', max: 3, cost: l => 25 + l * 20, desc: l => `+${20 * l}% Cast damage` },
  { id: 'pockets', name: 'Deep Pockets', max: 3, cost: l => 15 + l * 15, desc: l => `Start runs with +${75 * l} gold` },
  { id: 'wind', name: 'Second Wind', max: 3, cost: l => 40 + l * 40, desc: l => `Restore ${5 * l} HP when clearing a room` },
  { id: 'hide', name: 'Thick Hide', max: 3, cost: l => 35 + l * 30, desc: l => `Take ${7 * l}% less damage` }
];

export const KEEPSAKES = [
  { id: 'hairpin', name: "Megaera's Hairpin", from: 'Defeat Megaera', desc: 'Boon rarity is greatly improved for your first 3 boons' },
  { id: 'tooth', name: "Hydra's Tooth", from: 'Defeat the Bone Hydra', desc: '+35% damage against bosses' },
  { id: 'acorn', name: 'Evergreen Acorn', from: 'Defeat Theseus & Asterius', desc: 'Once per room, survive a killing blow at 1 HP' },
  { id: 'sigil', name: 'Sigil of the Dead', from: 'Defeat Hades', desc: '+1 Cast stone and +15% Cast damage' }
];

export function mirrorLevel(meta, id) {
  return (meta.mirror[id] || 0);
}

export function mirrorCost(mdef, level) {
  if (level >= mdef.max) return null;
  return mdef.cost(level);
}

export function computeMirrorMods(meta) {
  return {
    maxHp: 20 * mirrorLevel(meta, 'vitality'),
    defiance: mirrorLevel(meta, 'defiance'),
    dashCharges: mirrorLevel(meta, 'reflex'),
    dmgMult: 1 + 0.08 * mirrorLevel(meta, 'ferocity'),
    castMult: 1 + 0.20 * mirrorLevel(meta, 'cast'),
    startGold: 75 * mirrorLevel(meta, 'pockets'),
    roomHeal: 5 * mirrorLevel(meta, 'wind'),
    dmgReduction: 0.07 * mirrorLevel(meta, 'hide')
  };
}
