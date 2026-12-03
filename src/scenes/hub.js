import Phaser from 'phaser';
import { CONFIG } from '../config.js';
import { WEAPONS, WEAPON_IDS } from '../data/weapons.js';
import { MIRROR, KEEPSAKES, mirrorCost, computeMirrorMods } from '../data/meta.js';
import { loadMeta, saveMeta, buyMirror } from '../state/save.js';
import { sfx } from '../fx/sfx.js';

export class HubScene extends Phaser.Scene {
  constructor() {
    super({ key: 'Hub' });
  }

  init(data) {
    this.meta = data.meta || loadMeta();
  }

  create() {
    this.W = CONFIG.width;
    this.H = CONFIG.height;
    this.g = this.add.graphics().setDepth(5);
    this.texts = [];
    this.buttons = [];
    this.input.mouse.disableContextMenu();
    this.ptr = this.input.activePointer;
    sfx.startMusic(0);

    this.title = this.add.text(this.W / 2, 34, 'THE HOUSE OF HADES', { fontFamily: 'Georgia, serif', fontSize: '34px', color: '#d8c8ff', fontStyle: 'bold' }).setOrigin(0.5, 0).setDepth(10);
    this.stats = this.add.text(this.W / 2, 74, '', { fontFamily: 'Georgia, serif', fontSize: '15px', color: '#9a90b8' }).setOrigin(0.5, 0).setDepth(10);
    this.darkText = this.add.text(this.W - 24, 20, '', { fontFamily: 'Georgia, serif', fontSize: '20px', color: '#b399ff', fontStyle: 'bold' }).setOrigin(1, 0).setDepth(10);

    this.weapLabel = this.add.text(40, 108, 'INFERNO ARM — choose your weapon', { fontFamily: 'Georgia, serif', fontSize: '17px', color: '#ffd59f', fontStyle: 'bold' }).setDepth(10);
    this.mirrorLabel = this.add.text(40, 348, 'MIRROR OF NIGHT — spend Darkness', { fontFamily: 'Georgia, serif', fontSize: '17px', color: '#b399ff', fontStyle: 'bold' }).setDepth(10);
    this.keepLabel = this.add.text(740, 348, 'KEEPSAKES', { fontFamily: 'Georgia, serif', fontSize: '17px', color: '#7fe0a8', fontStyle: 'bold' }).setDepth(10);

    this.redraw();
  }

  redraw() {
    for (const t of this.texts) t.destroy();
    this.texts = [];
    this.buttons = [];
    const meta = this.meta;
    this.darkText.setText('\u{1F48E} ' + meta.darkness + ' Darkness');
    this.stats.setText('Runs: ' + meta.runs + '   Escapes: ' + meta.wins + '   Deepest: ' + (CONFIG.biomes[Math.min(meta.bestBiome, CONFIG.biomes.length - 1)]?.name || '—'));

    const cw = 232, ch = 190, gap = 12;
    WEAPON_IDS.forEach((id, i) => {
      const w = WEAPONS[id];
      const x = 40 + i * (cw + gap);
      const y = 134;
      const sel = meta.weapon === id;
      this.g.fillStyle(sel ? 0x2e2444 : 0x1c1628, 1);
      this.g.fillRoundedRect(x, y, cw, ch, 10);
      this.g.lineStyle(2, sel ? 0xffd54f : 0x4a3f66, 1);
      this.g.strokeRoundedRect(x, y, cw, ch, 10);
      this.t(x + 14, y + 12, w.name, { size: 17, color: sel ? '#ffd54f' : '#e8e0d0', bold: true });
      this.t(x + 14, y + 42, w.desc, { size: 12, color: '#9a90b8', wrap: cw - 28 });
      this.t(x + 14, y + ch - 44, 'DPS ~' + w.dps, { size: 12, color: '#7fe0a8' });
      this.t(x + 14, y + ch - 26, sel ? '[ Equipped ]' : 'Click to equip', { size: 12, color: sel ? '#ffd54f' : '#6a6180' });
      this.b(x, y, cw, ch, () => {
        meta.weapon = id;
        saveMeta(meta);
        sfx.play('ui');
        this.redraw();
      });
    });

    const my = 376;
    MIRROR.forEach((m, i) => {
      const col = i < 4 ? 0 : 1;
      const x = 40 + col * 340;
      const y = my + (i % 4) * 74;
      const lvl = meta.mirror[m.id] || 0;
      const cost = mirrorCost(m, lvl);
      this.g.fillStyle(0x1c1628, 1);
      this.g.fillRoundedRect(x, y, 328, 64, 8);
      this.g.lineStyle(1, 0x4a3f66, 1);
      this.g.strokeRoundedRect(x, y, 328, 64, 8);
      this.t(x + 12, y + 8, m.name, { size: 15, color: '#d8c8ff', bold: true });
      this.t(x + 12, y + 30, m.desc(Math.max(1, lvl + (cost !== null ? 1 : 0))) + '  [', { size: 12, color: '#9a90b8' });
      this.t(x + 316, y + 10, lvl + '/' + m.max, { size: 13, color: '#7fe0a8' });
      if (cost !== null) {
        this.t(x + 316, y + 34, cost + '\u{1F48E}', { size: 13, color: meta.darkness >= cost ? '#ffd54f' : '#886a5a' });
        this.b(x, y, 328, 64, () => {
          if (buyMirror(meta, m.id)) sfx.play('boon');
          else sfx.play('ui');
          this.redraw();
        });
      } else {
        this.t(x + 316, y + 34, 'MAX', { size: 13, color: '#ffd54f' });
      }
    });

    const kx = 740, ky = 376;
    KEEPSAKES.forEach((k, i) => {
      const y = ky + i * 62;
      const unlocked = meta.keepsakes.includes(k.id);
      const equipped = meta.equipped === k.id;
      this.g.fillStyle(equipped ? 0x1e3324 : 0x1c1628, 1);
      this.g.fillRoundedRect(kx, y, 500, 52, 8);
      this.g.lineStyle(1, equipped ? 0x7fe0a8 : 0x4a3f66, 1);
      this.g.strokeRoundedRect(kx, y, 500, 52, 8);
      this.t(kx + 12, y + 6, k.name, { size: 15, color: unlocked ? (equipped ? '#7fe0a8' : '#e8e0d0') : '#55506a', bold: true });
      this.t(kx + 12, y + 28, unlocked ? k.desc : 'Locked — ' + k.from, { size: 12, color: unlocked ? '#9a90b8' : '#44405a' });
      if (unlocked) {
        this.t(kx + 488, y + 18, equipped ? '[E]' : '', { size: 13, color: '#7fe0a8' });
        this.b(kx, y, 500, 52, () => {
          meta.equipped = equipped ? null : k.id;
          saveMeta(meta);
          sfx.play('ui');
          this.redraw();
        });
      }
    });

    const bx = 740, by = ky + 4 * 62 + 16;
    this.g.fillStyle(0x3a2a10, 1);
    this.g.fillRoundedRect(bx, by, 500, 56, 10);
    this.g.lineStyle(3, 0xffd54f, 1);
    this.g.strokeRoundedRect(bx, by, 500, 56, 10);
    this.t(bx + 250, by + 16, 'BEGIN THE ESCAPE', { size: 22, color: '#ffd54f', bold: true, origin: [0.5, 0] });
    this.b(bx, by, 500, 56, () => {
      sfx.play('door');
      this.scene.start('Game', { meta, runCfg: { weaponId: meta.weapon, keepsake: meta.equipped } });
    });

    this.t(40, this.H - 30, 'N — reset save', { size: 11, color: '#55506a' });
  }

  t(x, y, str, opts = {}) {
    const txt = this.add.text(x, y, str, {
      fontFamily: 'Georgia, serif',
      fontSize: (opts.size || 14) + 'px',
      color: opts.color || '#e8e0d0',
      fontStyle: opts.bold ? 'bold' : 'normal',
      wordWrap: opts.wrap ? { width: opts.wrap } : undefined
    }).setDepth(10);
    if (opts.origin) txt.setOrigin(opts.origin[0], opts.origin[1]);
    this.texts.push(txt);
    return txt;
  }

  b(x, y, w, h, cb) {
    this.buttons.push({ x, y, w, h, cb });
  }

  update() {
    if (Phaser.Input.Keyboard.JustDown(this.input.keyboard.addKey('N'))) {
      localStorage.removeItem('underworld-roguelike-save-v1');
      this.scene.restart({ meta: loadMeta() });
      return;
    }
    if (this.ptr.leftButtonDown() && !this._latch) {
      this._latch = true;
      for (const b of this.buttons) {
        if (this.ptr.x >= b.x && this.ptr.x <= b.x + b.w && this.ptr.y >= b.y && this.ptr.y <= b.y + b.h) {
          b.cb();
          break;
        }
      }
    }
    if (!this.ptr.leftButtonDown()) this._latch = false;
  }
}
