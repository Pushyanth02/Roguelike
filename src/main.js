import Phaser from 'phaser';
import { CONFIG } from './config.js';
import { TitleScene } from './scenes/title.js';
import { HubScene } from './scenes/hub.js';
import { GameScene } from './scenes/game.js';

const config = {
  type: Phaser.AUTO,
  parent: 'app',
  width: CONFIG.width,
  height: CONFIG.height,
  backgroundColor: '#0a0812',
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH
  },
  render: {
    antialias: true,
    roundPixels: false
  },
  scene: [TitleScene, HubScene, GameScene]
};

new Phaser.Game(config);
