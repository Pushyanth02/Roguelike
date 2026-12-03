import { MIRROR, mirrorCost, KEEPSAKES } from '../data/meta.js';

const KEY = 'underworld-roguelike-save-v1';

export function defaultMeta() {
  return {
    darkness: 0,
    mirror: {},
    keepsakes: [],
    equipped: null,
    runs: 0,
    wins: 0,
    bestBiome: 0,
    weapon: 'blade'
  };
}

export function loadMeta() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaultMeta();
    const data = JSON.parse(raw);
    return Object.assign(defaultMeta(), data);
  } catch (e) {
    return defaultMeta();
  }
}

export function saveMeta(meta) {
  try {
    localStorage.setItem(KEY, JSON.stringify(meta));
  } catch (e) {}
}

export function buyMirror(meta, id) {
  const def = MIRROR.find(m => m.id === id);
  if (!def) return false;
  const lvl = meta.mirror[id] || 0;
  const cost = mirrorCost(def, lvl);
  if (cost === null || meta.darkness < cost) return false;
  meta.darkness -= cost;
  meta.mirror[id] = lvl + 1;
  saveMeta(meta);
  return true;
}

export function unlockKeepsake(meta, id) {
  if (!meta.keepsakes.includes(id)) {
    meta.keepsakes.push(id);
    saveMeta(meta);
  }
}
