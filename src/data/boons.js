export const RARITIES = [
  { id: 'common', name: 'Common', color: '#b8c4d0', mult: 1.0, weight: 60 },
  { id: 'rare', name: 'Rare', color: '#5cc8ff', mult: 1.5, weight: 30 },
  { id: 'epic', name: 'Epic', color: '#c07cff', mult: 2.1, weight: 10 }
];

export const GODS = {
  zeus: { name: 'Zeus', title: 'God of the Sky', color: '#f7e05b', icon: '⚡' },
  poseidon: { name: 'Poseidon', title: 'God of the Sea', color: '#4fc3f7', icon: '🌊' },
  athena: { name: 'Athena', title: 'Goddess of Wisdom', color: '#cfd8dc', icon: '🛡' },
  artemis: { name: 'Artemis', title: 'Goddess of the Hunt', color: '#a5d6a7', icon: '🏹' },
  aphrodite: { name: 'Aphrodite', title: 'Goddess of Love', color: '#f48fb1', icon: '💗' },
  ares: { name: 'Ares', title: 'God of War', color: '#ef5350', icon: '☠' },
  dionysus: { name: 'Dionysus', title: 'God of Wine', color: '#ba68c8', icon: '🍷' },
  demeter: { name: 'Demeter', title: 'Goddess of Seasons', color: '#90caf9', icon: '❄' }
};

const B = (god, slot, id, name, base, perTier, desc) => ({
  id, god, slot, name,
  desc,
  val: r => base + perTier * r
});

export const BOONS = [
  B('zeus', 'attack', 'zeusA', 'Lightning Strike', 0.7, 0.35,
    r => `Attacks chain lightning for ${Math.round(70 * r)}% attack damage to up to 2 foes`),
  B('zeus', 'special', 'zeusS', 'Thunder Flourish', 0.9, 0.45,
    r => `Specials emit a lightning ring for ${Math.round(90 * r)}% special damage`),
  B('zeus', 'cast', 'zeusC', 'Thunder Dart', 1.0, 0.5,
    r => `Casts chain lightning for ${Math.round(100 * r)}% cast damage to up to 3 foes`),
  B('zeus', 'dash', 'zeusD', 'Lightning Dash', 25, 15,
    r => `Dashing strikes nearby foes for ${Math.round(25 * r)} damage`),
  B('zeus', 'passive', 'zeusP', 'Double Strike', 0.3, 0.1,
    r => `Attacks have ${Math.round(30 * r)}% chance to strike twice`),

  B('poseidon', 'attack', 'poseiA', 'Tempest Strike', 400, 150,
    r => `Attacks knock foes back with force ${Math.round(400 * r)} and deal +10% damage`),
  B('poseidon', 'special', 'poseiS', 'Tempest Flourish', 450, 150,
    r => `Specials knock foes back with force ${Math.round(450 * r)} and deal +15% damage`),
  B('poseidon', 'cast', 'poseiC', 'Flood Shot', 0.8, 0.4,
    r => `Casts burst in a wave: ${Math.round(80 * r)}% cast damage, heavy knockback`),
  B('poseidon', 'dash', 'poseiD', 'Surge Dash', 350, 125,
    r => `Dashing shoves foes with force ${Math.round(350 * r)} for 12 damage`),
  B('poseidon', 'passive', 'poseiP', "Ocean's Bounty", 1, 1,
    r => `Gold motes restore ${Math.round(1 * r)} HP when collected`),

  B('athena', 'attack', 'athA', 'Divine Strike', 0.2, 0.1,
    r => `Attacks deflect enemy projectiles ${Math.round(20 * r)}% of the time`),
  B('athena', 'special', 'athS', 'Divine Flourish', 0.25, 0.15,
    r => `Specials deflect enemy projectiles ${Math.round(25 * r)}% of the time`),
  B('athena', 'cast', 'athC', 'Phalanx Shot', 0.3, 0.15,
    r => `Casts destroy enemy projectiles within 90 and deal +${Math.round(20 * r)}% damage`),
  B('athena', 'dash', 'athD', 'Divine Dash', 2, 1,
    r => `Dashing through projectiles reflects them back at x${2 * r} damage`),

  B('artemis', 'attack', 'artA', 'Deadly Strike', 0.10, 0.05,
    r => `+${Math.round(10 * r)}% critical chance on Attacks`),
  B('artemis', 'special', 'artS', 'Deadly Flourish', 0.10, 0.05,
    r => `+${Math.round(10 * r)}% critical chance on Specials`),
  B('artemis', 'cast', 'artC', 'True Shot', 0.15, 0.1,
    r => `+${Math.round(15 * r)}% Cast damage and +8% Cast crit chance`),
  B('artemis', 'dash', 'artD', "Hunter's Reflex", 0.15, 0.1,
    r => `+${Math.round(15 * r)}% crit chance for 2s after dashing`),
  B('artemis', 'passive', 'artP', "Hunter's Vigor", 0.05, 0.03,
    r => `Kills grant +${Math.round(5 * r)}% damage for 4s (stacks up to 3)`),

  B('aphrodite', 'attack', 'aphA', 'Heartbreak Strike', 3, 1,
    r => `Attacks inflict Weak for ${3 * r}s (foes deal 30% less damage)`),
  B('aphrodite', 'special', 'aphS', 'Heartbreak Flourish', 3, 1,
    r => `Specials inflict Weak for ${3 * r}s`),
  B('aphrodite', 'cast', 'aphC', 'Crush Shot', 0.4, 0.25,
    r => `+${Math.round(40 * r)}% Cast damage and inflicts Weak`),
  B('aphrodite', 'dash', 'aphD', 'Passion Dash', 15, 10,
    r => `Dashing deals ${Math.round(15 * r)} damage and inflicts Weak`),
  B('aphrodite', 'passive', 'aphP', 'Life Affirmation', 25, 20,
    r => `+${Math.round(25 * r)} max life immediately`),

  B('ares', 'attack', 'aresA', 'Curse of Agony', 40, 25,
    r => `Attacks inflict Doom: ${Math.round(40 * r)} damage after 1.2s`),
  B('ares', 'special', 'aresS', 'Curse of Pain', 30, 18,
    r => `Specials inflict Doom: ${Math.round(30 * r)} damage after 1.2s`),
  B('ares', 'cast', 'aresC', 'Slicing Shot', 50, 30,
    r => `Casts inflict Doom: ${Math.round(50 * r)} damage after 1s`),
  B('ares', 'dash', 'aresD', 'Blade Rift', 10, 6,
    r => `Dashing leaves blade rifts dealing ${Math.round(10 * r)} damage/s for 2s`),
  B('ares', 'passive', 'aresP', 'Bloodlust', 1, 1,
    r => `Kills restore ${Math.round(1 * r)} HP`),

  B('dionysus', 'attack', 'dionA', 'Drunken Strike', 4, 2,
    r => `Attacks inflict Hangover: ${Math.round(4 * r)} damage per stack per second (max 5 stacks, 3s)`),
  B('dionysus', 'special', 'dionS', 'Drunken Flourish', 4, 2,
    r => `Specials inflict Hangover (${Math.round(4 * r)} dmg/s per stack)`),
  B('dionysus', 'cast', 'dionC', 'Trippy Shot', 3, 2,
    r => `Casts inflict +${Math.round(3 * r)} Hangover stacks and +20% Cast damage`),
  B('dionysus', 'passive', 'dionP', 'Premium Vintage', 4, 3,
    r => `Hangover max stacks +${Math.round(4 * r)} and +25% Hangover damage`),

  B('demeter', 'attack', 'demA', 'Frost Strike', 0.35, 0.1,
    r => `Attacks inflict Chill: foes are ${Math.round(35 * r)}% slower for 3s`),
  B('demeter', 'special', 'demS', 'Frost Flourish', 0.35, 0.1,
    r => `Specials inflict Chill: ${Math.round(35 * r)}% slow for 3s`),
  B('demeter', 'cast', 'demC', 'Arctic Blast', 0.6, 0.35,
    r => `Casts burst into ice: ${Math.round(60 * r)}% cast damage in radius 90, inflicts Chill`),
  B('demeter', 'passive', 'demP', 'Winter Harvest', 0.1, 0.07,
    r => `Chilled foes take +${Math.round(10 * r)}% damage from you`)
];

export function boonById(id) {
  return BOONS.find(b => b.id === id) || null;
}

export function boonValue(boon, rarity) {
  return boon.val(RARITIES[rarity].mult);
}
