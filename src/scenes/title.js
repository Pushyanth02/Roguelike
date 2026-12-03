import Phaser from 'phaser';
import { CONFIG } from '../config.js';
import { loadMeta } from '../state/save.js';
import { sfx } from '../fx/sfx.js';

export class TitleScene extends Phaser.Scene {
  constructor() {
    super({ key: 'Title' });
  }

  create() {
    const W = CONFIG.width, H = CONFIG.height;
    this.add.rectangle(W / 2, H / 2, W, H, 0x0a0812);
    this.add.text(W / 2, 200, 'UNDERWORLD', { fontFamily: 'Georgia, serif', fontSize: '84px', color: '#d8c8ff', fontStyle: 'bold' }).setOrigin(0.5);
    this.add.text(W / 2, 300, 'an action roguelike of blood and darkness', { fontFamily: 'Georgia, serif', fontSize: '20px', color: '#8f86ad' }).setOrigin(0.5);
    this.add.text(W / 2, 420,
      'WASD / Arrows — move          Mouse — aim\nLMB — Attack        RMB / Shift — Special\nQ — Cast (Bloodstones)        Space — Dash\nE — Interact / Choose door    1-3 — Pick boons\nEsc — Pause    M — Sound',
      { fontFamily: 'Georgia, serif', fontSize: '17px', color: '#b8b0d0', align: 'center', lineSpacing: 8 }).setOrigin(0.5);
    const prompt = this.add.text(W / 2, 560, '— Click to descend —', { fontFamily: 'Georgia, serif', fontSize: '24px', color: '#ffd54f' }).setOrigin(0.5);
    this.tweens.add({ targets: prompt, alpha: 0.25, duration: 700, yoyo: true, repeat: -1 });
    this.loadMeta = loadMeta;

    this.input.once('pointerdown', () => {
      sfx.ensure();
      sfx.play('door');
      this.scene.start('Hub', { meta: loadMeta() });
    });
    this.input.keyboard.once('keydown-SPACE', () => {
      sfx.ensure();
      this.scene.start('Hub', { meta: loadMeta() });
    });
    this.input.keyboard.once('keydown-ENTER', () => {
      sfx.ensure();
      this.scene.start('Hub', { meta: loadMeta() });
    });
  }
}
