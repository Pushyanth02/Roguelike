import Phaser from 'phaser';
import { CONFIG } from '../config.js';
import { makeRng } from '../systems/rng.js';
import { Player } from '../entities/player.js';
import { Enemy, Boss } from '../entities/enemy.js';
import { saveMeta, unlockKeepsake } from '../state/save.js';
import { GODS, RARITIES, boonById, boonValue } from '../data/boons.js';
import { doorRewards, genShopStock, waveComposition } from '../systems/rewards.js';
import { SPAWN_WEIGHTS, ELITE_CHANCE, BOSSES } from '../data/enemies.js';
import { totalAbsRoom } from '../systems/balance.js';
import { computeMirrorMods } from '../data/meta.js';
import { rollBoonChoices, rollHammerChoices } from '../systems/boonroll.js';
import { BOON_REF } from '../systems/combat.js';
import { sfx } from '../fx/sfx.js';

const A = CONFIG.arena;

const DOOR_ICONS = { boon: '\u{1F377}', health: '\u2764', gold: '\u{1F4B0}', hammer: '\u{1F528}', shop: '\u{1F6D2}', dark: '\u{1F48E}', boss: '\u2620', next: '\u2193' };
const REWARD_LABELS = { boon: 'Boon', health: 'Heart', gold: 'Gold', hammer: 'Hammer', shop: 'Shop', dark: 'Darkness', boss: 'Boss', next: 'Deeper' };
const BOSS_KEEP = { megaera: 'hairpin', hydra: 'tooth', theseus: 'acorn', hades: 'sigil' };

export class GameScene extends Phaser.Scene {
  constructor() {
    super({ key: 'Game' });
  }

  init(data) {
    this.meta = data.meta;
    this.runCfg = data.runCfg;
  }

  create() {
    this.rng = makeRng();
    this.floorG = this.add.graphics().setDepth(0);
    this.worldG = this.add.graphics().setDepth(10);
    this.uiG = this.add.graphics().setDepth(100);
    this.overlayG = this.add.graphics().setDepth(200).setScrollFactor(0);
    this.overlayTexts = [];
    this.overlayButtons = [];
    this.dmgTexts = [];
    this.hudPool = [];
    this.worldPool = [];

    this.keys = this.input.keyboard.addKeys('W,A,S,D,E,Q,SPACE,SHIFT,ESC,M,J,K,L,UP,LEFT,DOWN,RIGHT,ONE,TWO,THREE');
    this.input.mouse.disableContextMenu();
    this.pointerUsed = false;
    this.cameras.main.setBounds(0, 0, A.w, A.h);

    this.player = new Player(this.runCfg.weaponId, this.meta);
    this.player.applyMirror(computeMirrorMods(this.meta));
    if (this.runCfg.keepsake) this.player.applyKeepsake(this.runCfg.keepsake);
    if (this.player.keepsake === 'tooth') this.player.bossDmgBonus = 1.35;

    this.run = {
      biome: 0, roomIdx: 0, absRoom: 1,
      gold: 100 + this.player.mirror.startGold,
      darkRun: 0, hammersTaken: 0, boonsTaken: 0, kills: 0, time: 0
    };

    this.enemies = [];
    this.projectiles = [];
    this.hazards = [];
    this.pickups = [];
    this.particles = [];
    this.doors = [];
    this.obstacles = [];
    this.waveComps = [];
    this.spawnQueue = [];
    this.roomCleared = false;
    this.roomIsBoss = false;
    this.bossRef = null;
    this.pendingReward = null;
    this.pendingRoom = null;
    this.pendingWave = null;
    this.transitionT = 0;
    this.bannerText = '';
    this.bannerT = 0;
    this.state = 'play';
    this.overlayState = null;

    this.buildFloor();
    this.enterRoom(0, 0, null);
    sfx.startMusic(0);

    this.input.keyboard.on('keydown-M', () => {
      const on = sfx.toggle();
      if (on) sfx.startMusic(0);
      this.toast(on ? 'Sound on' : 'Sound muted');
    });
  }

  get palette() {
    return CONFIG.biomes[this.run.biome].palette;
  }

  toast(msg) {
    this.floatText(this.player.x, this.player.y - 46, msg, '#ffffff', 16);
  }

  buildFloor() {
    const g = this.floorG;
    const p = this.palette;
    g.clear();
    g.fillStyle(p.bg, 1);
    g.fillRect(-2000, -2000, A.w + 4000, A.h + 4000);
    g.fillStyle(p.floor, 1);
    g.fillRect(0, 0, A.w, A.h);
    g.fillStyle(p.floor2, 1);
    for (let x = 0; x < A.w; x += 170) {
      for (let y = 0; y < A.h; y += 170) {
        if ((x / 170 + y / 170) % 2 === 0) g.fillRect(x + 2, y + 2, 166, 166);
      }
    }
    g.lineStyle(14, p.wall, 1);
    g.strokeRect(-7, -7, A.w + 14, A.h + 14);
    g.fillStyle(p.wall, 1);
    for (let i = 0; i < 30; i++) {
      g.fillRect(this.rng.int(40, A.w - 40), this.rng.int(40, A.h - 40), 6, 6);
    }
    const col = Phaser.Display.Color.IntegerToColor(p.hazard).brighten(25).color;
    for (const o of this.obstacles) {
      g.fillStyle(0x000000, 0.3);
      g.fillCircle(o.x + 6, o.y + 8, o.r);
      g.fillStyle(p.hazard, 1);
      g.fillCircle(o.x, o.y, o.r);
      g.fillStyle(col, 1);
      g.fillCircle(o.x - o.r * 0.2, o.y - o.r * 0.2, o.r * 0.72);
    }
  }

  enterRoom(biome, roomIdx, reward) {
    this.run.biome = biome;
    this.run.roomIdx = roomIdx;
    this.run.absRoom = totalAbsRoom(biome, roomIdx);
    this.enemies = [];
    this.projectiles = [];
    this.hazards = [];
    this.pickups = [];
    this.doors = [];
    this.spawnQueue = [];
    this.roomCleared = false;
    this.bossRef = null;
    this.pendingReward = reward || null;
    this.player.acornUsed = false;
    this.player.stones = this.player.stonesMax;

    this.obstacles = [];
    const n = this.rng.int(4, 8);
    for (let i = 0; i < n; i++) {
      const ox = this.rng.int(180, A.w - 180);
      const oy = this.rng.int(140, A.h - 140);
      if (Math.hypot(ox - A.w / 2, oy - A.h / 2 - 120) < 220) continue;
      this.obstacles.push({ x: ox, y: oy, r: this.rng.int(36, 64) });
    }

    this.player.x = A.w / 2;
    this.player.y = A.h / 2 + 120;
    this.player.dashCharges = this.player.dashMax;
    this.cameras.main.scrollX = Phaser.Math.Clamp(this.player.x - CONFIG.width / 2, 0, A.w - CONFIG.width);
    this.cameras.main.scrollY = Phaser.Math.Clamp(this.player.y - CONFIG.height / 2, 0, A.h - CONFIG.height);

    this.buildFloor();

    const biomeDef = CONFIG.biomes[biome];
    if (roomIdx >= biomeDef.rooms) {
      this.startBossRoom(biomeDef);
    } else {
      this.roomIsBoss = false;
      this.waveComps = waveComposition(biomeDef.id, roomIdx, biome, this.rng, SPAWN_WEIGHTS, ELITE_CHANCE);
      this.queueWave(this.waveComps[0]);
      this.pendingWave = this.waveComps.length > 1 ? this.waveComps[1] : null;
    }
    if (reward) this.grantReward(reward);
    this.showBanner(biomeDef.name + (roomIdx >= biomeDef.rooms ? ' — Boss' : ' — Chamber ' + (roomIdx + 1)));
  }

  startBossRoom(biomeDef) {
    this.roomIsBoss = true;
    const bossId = biomeDef.boss;
    const bx = A.w / 2, by = A.h / 2 - 180;
    this.enemies.push(new Boss(bossId, bx, by, biomeDef.id));
    if (bossId === 'theseus') {
      this.enemies.push(new Boss('asterius', bx + 220, by + 120, biomeDef.id));
    }
    sfx.play('boss');
    this.cameras.main.shake(600, 0.01);
  }

  queueWave(comp) {
    for (const c of comp) {
      let x, y, tries = 0;
      do {
        const a = Math.random() * Math.PI * 2;
        const d = 420 + Math.random() * 320;
        x = Phaser.Math.Clamp(this.player.x + Math.cos(a) * d, 80, A.w - 80);
        y = Phaser.Math.Clamp(this.player.y + Math.sin(a) * d, 80, A.h - 80);
        tries++;
      } while (this.hitsObstacle(x, y, 30) && tries < 12);
      this.spawnQueue.push({ x, y, type: c.type, elite: c.elite, t: 0.9 + Math.random() * 0.6 });
    }
  }

  spawnEnemy(type, x, y, elite) {
    const e = new Enemy(type, Phaser.Math.Clamp(x, 60, A.w - 60), Phaser.Math.Clamp(y, 60, A.h - 60), this.run.biome, this.run.roomIdx, elite);
    this.enemies.push(e);
    return e;
  }

  grantReward(reward) {
    switch (reward.type) {
      case 'boon': {
        const bonus = this.player.keepsake === 'hairpin' && this.run.boonsTaken < 3 ? 1.2 : 0;
        const cards = rollBoonChoices(this.rng, this.ownedBoonList(), 3, bonus);
        if (cards.length === 0) { this.toast('The gods are silent...'); break; }
        this.openBoonChoice(cards);
        break;
      }
      case 'health': {
        const heal = Math.round(this.player.maxhp * 0.3);
        this.player.heal(heal);
        this.player.maxhp += 5;
        this.player.hp += 5;
        this.toast('+' + heal + ' HP');
        break;
      }
      case 'gold': {
        const g = 45 + this.run.biome * 25;
        this.run.gold += g;
        this.toast('+' + g + ' gold');
        break;
      }
      case 'dark':
        this.run.darkRun += 30 + this.run.biome * 10;
        this.toast('+Darkness');
        break;
      case 'hammer': {
        const hammers = rollHammerChoices(this.rng, this.player.hammerList, this.player.weaponId);
        if (hammers.length === 0) { this.toast('The anvil is silent...'); break; }
        this.openHammerChoice(hammers);
        break;
      }
      case 'shop':
        this.openShop();
        break;
      default:
        break;
    }
  }

  ownedBoonList() {
    const list = [];
    for (const k of ['attack', 'special', 'cast', 'dash']) {
      if (this.player.boons[k]) list.push(this.player.boons[k]);
    }
    for (const id of Object.keys(this.player.boons.passive || {})) {
      const b = boonById(id);
      if (b) list.push({ god: b.god, slot: 'passive', id, rarity: this.player.boons.passive[id] });
    }
    return list;
  }

  applyBoonChoice(card) {
    const boon = boonById(card.id);
    if (!boon) return;
    if (boon.slot === 'passive') {
      this.player.boons.passive = this.player.boons.passive || {};
      this.player.boons.passive[boon.id] = card.rarity;
      this.player.applyPassive(boon.id, card.rarity, boonValue(boon, card.rarity));
    } else {
      this.player.boons[boon.slot] = { god: boon.god, slot: boon.slot, id: boon.id, rarity: card.rarity };
    }
    this.run.boonsTaken++;
    sfx.play('boon');
    this.toast(GODS[boon.god].name + ': ' + boon.name);
    this.closeOverlay();
    this.afterReward();
  }

  applyHammerChoice(h) {
    this.player.applyHammer(h);
    this.run.hammersTaken++;
    sfx.play('boon');
    this.toast('Hammer: ' + h.name);
    this.closeOverlay();
    this.afterReward();
  }

  afterReward() {
    if (this.pendingRoom) {
      const pr = this.pendingRoom;
      this.pendingRoom = null;
      this.pendingReward = null;
      this.enterRoom(pr.biome, pr.roomIdx, null);
    }
    this.state = 'play';
  }

  update(time, delta) {
    const dt = Math.min(0.033, delta / 1000);

    if (Phaser.Input.Keyboard.JustDown(this.keys.ESC)) {
      if (this.state === 'play') this.openPause();
      else if (this.state === 'pause') this.closeOverlay();
    }

    if (this.state === 'transition') {
      this.transitionT -= dt;
      this.drawTransition();
      if (this.transitionT <= 0) {
        const pr = this.pendingRoom;
        this.pendingRoom = null;
        this.enterRoom(pr.biome, pr.roomIdx, null);
        this.state = 'play';
      }
      return;
    }

    if (this.state !== 'play') {
      this.handleOverlayInput();
      this.drawOverlay();
      this.drawHUD();
      return;
    }

    const input = this.buildInput();
    this.player.update(dt, input, this);

    for (const e of this.enemies) {
      if (e.alive) {
        e.update(dt, this);
        e.separate(this);
      }
    }
    this.enemies = this.enemies.filter(e => e.alive);

    this.updateSpawns(dt);
    this.updateProjectiles(dt);
    this.updateHazards(dt);
    this.updatePickups(dt);
    this.updateParticles(dt);
    this.checkRoomClear();

    const cam = this.cameras.main;
    const tx = Phaser.Math.Clamp(this.player.x - CONFIG.width / 2, 0, A.w - CONFIG.width);
    const ty = Phaser.Math.Clamp(this.player.y - CONFIG.height / 2, 0, A.h - CONFIG.height);
    cam.scrollX += (tx - cam.scrollX) * 0.12;
    cam.scrollY += (ty - cam.scrollY) * 0.12;

    this.drawWorld();
    this.drawHUD();
  }

  buildInput() {
    const k = this.keys;
    const ptr = this.input.activePointer;
    if (ptr.worldX !== 0 || ptr.worldY !== 0) this.pointerUsed = true;
    let aimX = ptr.worldX, aimY = ptr.worldY;
    if (!this.pointerUsed) {
      let near = null, nd = 1e9;
      for (const e of this.enemies) {
        if (!e.alive) continue;
        const d = Math.hypot(e.x - this.player.x, e.y - this.player.y);
        if (d < nd) { nd = d; near = e; }
      }
      if (near) { aimX = near.x; aimY = near.y; }
      else { aimX = this.player.x + Math.cos(this.player.aim) * 100; aimY = this.player.y + Math.sin(this.player.aim) * 100; }
    }
    const atkDown = ptr.leftButtonDown() || k.J.isDown;
    const spDown = ptr.rightButtonDown() || k.K.isDown || k.SHIFT.isDown;
    const prev = this._prevInput || {};
    const input = {
      left: k.A.isDown || k.LEFT.isDown,
      right: k.D.isDown || k.RIGHT.isDown,
      up: k.W.isDown || k.UP.isDown,
      down: k.S.isDown || k.DOWN.isDown,
      aimX, aimY,
      attackHeld: atkDown,
      attackPressed: atkDown && !prev.atk,
      attackReleased: !atkDown && prev.atk,
      specialPressed: spDown && !prev.sp,
      castPressed: Phaser.Input.Keyboard.JustDown(k.Q) || Phaser.Input.Keyboard.JustDown(k.L),
      dashPressed: Phaser.Input.Keyboard.JustDown(k.SPACE)
    };
    this._prevInput = { atk: atkDown, sp: spDown };
    if (Phaser.Input.Keyboard.JustDown(k.E)) this.tryInteract();
    return input;
  }

  tryInteract() {
    if (!this.roomCleared) return;
    for (const d of this.doors) {
      if (Math.hypot(this.player.x - d.x, this.player.y - d.y) < 70) {
        this.useDoor(d);
        return;
      }
    }
  }

  useDoor(d) {
    sfx.play('door');
    const r = d.reward;
    if (r.type === 'boss') {
      this.pendingRoom = { biome: this.run.biome, roomIdx: CONFIG.biomes[this.run.biome].rooms };
      this.startTransition();
      return;
    }
    if (r.type === 'next') {
      this.pendingRoom = { biome: this.run.biome + 1, roomIdx: 0 };
      this.startTransition();
      return;
    }
    this.pendingRoom = { biome: this.run.biome, roomIdx: this.run.roomIdx + 1 };
    if (this.needsOverlay(r.type)) {
      this.grantReward(r);
    } else {
      this.startTransition();
      this.grantReward(r);
    }
  }

  needsOverlay(type) {
    return type === 'boon' || type === 'hammer' || type === 'shop';
  }

  startTransition() {
    this.state = 'transition';
    this.transitionT = 0.9;
    this.overlayState = null;
    this.overlayClear();
  }

  checkRoomClear() {
    if (this.roomCleared) return;
    const alive = this.enemies.filter(e => e.alive).length;
    if (alive === 0 && this.spawnQueue.length === 0) {
      if (this.pendingWave) {
        this.queueWave(this.pendingWave);
        this.pendingWave = null;
        return;
      }
      this.roomCleared = true;
      sfx.play('pickup');
      const heal = this.player.mirror.roomHeal || 0;
      if (heal > 0) this.player.heal(heal);
      this.player.stones = this.player.stonesMax;
      if (this.roomIsBoss) this.onBossDefeated();
      else this.generateDoors(false);
    }
  }

  onBossDefeated() {
    const bossId = CONFIG.biomes[this.run.biome].boss;
    if (BOSS_KEEP[bossId]) {
      unlockKeepsake(this.meta, BOSS_KEEP[bossId]);
      this.toast('Keepsake acquired: ' + BOSS_KEEP[bossId]);
    }
    const def = BOSSES[bossId];
    this.run.darkRun += def.dark;
    for (let i = 0; i < 4; i++) {
      this.pickups.push({ type: 'dark', x: this.player.x + this.rng.int(-90, 90), y: this.player.y + this.rng.int(-90, 90), ttl: 60, val: Math.max(1, Math.round(def.dark / 4)) });
    }
    for (let i = 0; i < 3; i++) {
      this.pickups.push({ type: 'hp', x: this.player.x + this.rng.int(-70, 70), y: this.player.y + this.rng.int(-70, 70), ttl: 60, val: 15 });
    }
    this.generateDoors(true);
  }

  generateDoors(postBoss) {
    if (postBoss && this.run.biome >= CONFIG.biomes.length - 1) {
      this.victory();
      return;
    }
    const biomeDef = CONFIG.biomes[this.run.biome];
    const rewards = [];
    if (postBoss) {
      rewards.push({ type: 'next' });
    } else {
      const rs = doorRewards(this.rng, {
        biomeIndex: this.run.biome,
        roomIdx: this.run.roomIdx,
        roomsInBiome: biomeDef.rooms,
        hammersTaken: this.run.hammersTaken,
        absRoom: this.run.absRoom,
        biomeId: biomeDef.id
      });
      for (const r of rs) rewards.push(r);
    }
    const edges = this.rng.shuffle(['top', 'right', 'bottom', 'left']).slice(0, rewards.length);
    this.doors = rewards.map((r, i) => {
      const e = edges[i];
      let x, y;
      if (e === 'top') { x = A.w / 2 + (i - (rewards.length - 1) / 2) * 300; y = 70; }
      else if (e === 'bottom') { x = A.w / 2 + (i - (rewards.length - 1) / 2) * 300; y = A.h - 70; }
      else if (e === 'left') { x = 70; y = A.h / 2 + (i - (rewards.length - 1) / 2) * 240; }
      else { x = A.w - 70; y = A.h / 2 + (i - (rewards.length - 1) / 2) * 240; }
      return { reward: r, x, y };
    });
  }

  updateSpawns(dt) {
    for (const s of this.spawnQueue) s.t -= dt;
    const ready = this.spawnQueue.filter(s => s.t <= 0);
    for (const s of ready) {
      this.spawnEnemy(s.type, s.x, s.y, s.elite);
      this.addParticles(s.x, s.y, 0x8f6fd8, 14, { life: 0.5, size: 4, speed: 140 });
    }
    this.spawnQueue = this.spawnQueue.filter(s => s.t > 0);
  }

  updateProjectiles(dt) {
    for (const pr of this.projectiles) {
      if (pr.dead) continue;
      if (pr.homing && !pr.friendly && this.player.alive) {
        const target = this.player;
        const a = Math.atan2(target.y - pr.y, target.x - pr.x);
        const cur = Math.atan2(pr.vy, pr.vx);
        const diff = ((a - cur + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
        const na = cur + Phaser.Math.Clamp(diff, -pr.homing * dt, pr.homing * dt);
        const sp = Math.hypot(pr.vx, pr.vy);
        pr.vx = Math.cos(na) * sp;
        pr.vy = Math.sin(na) * sp;
      }
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      pr.life -= dt;

      if (pr.x < 20 || pr.x > A.w - 20 || pr.y < 20 || pr.y > A.h - 20) {
        this.projectileDeath(pr);
        continue;
      }
      if (this.hitsObstacle(pr.x, pr.y, pr.r)) {
        this.projectileDeath(pr);
        continue;
      }
      if (pr.friendly) {
        for (const e of this.enemies) {
          if (!e.alive) continue;
          if (Math.hypot(e.x - pr.x, e.y - pr.y) < e.r + pr.r) {
            this.player.hitEnemy(this, e, pr.dmg, pr.kind, { baseDmg: pr.baseDmg, knockAngle: Math.atan2(pr.vy, pr.vx) });
            if (pr.stone) {
              e.stones++;
              this.addParticles(pr.x, pr.y, 0xff6b8a, 8, { life: 0.4, size: 3, speed: 100 });
              pr.dead = true;
            } else if (pr.pierce > 0) {
              pr.pierce--;
              pr.hitIds = pr.hitIds || new Set();
              if (!pr.hitIds.has(e.id)) pr.hitIds.add(e.id);
            } else {
              pr.dead = true;
            }
            if (pr.dead) break;
          }
        }
      } else if (this.player.alive && Math.hypot(this.player.x - pr.x, this.player.y - pr.y) < this.player.r + pr.r) {
        this.player.takeDamage(this, pr.dmg);
        if (pr.splash) {
          this.addParticles(pr.x, pr.y, 0xd94f2a, 12, { life: 0.4, size: 4, speed: 160 });
          if (Math.hypot(this.player.x - pr.x, this.player.y - pr.y) < pr.splash) {
            this.player.takeDamage(this, pr.splashDmg || 0);
          }
        }
        pr.dead = true;
      }
      if (!pr.dead && pr.life <= 0) this.projectileDeath(pr);
    }
    this.projectiles = this.projectiles.filter(pr => !pr.dead);
  }

  projectileDeath(pr) {
    pr.dead = true;
    if (pr.stone) {
      this.pickups.push({ type: 'stone', x: Phaser.Math.Clamp(pr.x, 40, A.w - 40), y: Phaser.Math.Clamp(pr.y, 40, A.h - 40), ttl: 120 });
    }
    this.addParticles(pr.x, pr.y, pr.color || 0xffffff, 5, { life: 0.3, size: 2, speed: 80 });
  }

  spawnProj(o) {
    this.projectiles.push(Object.assign({ life: 2, pierce: 0, color: 0xffffff }, o));
  }

  spawnHazard(x, y, r, dps, ttl, color, friendly = false) {
    this.hazards.push({ x, y, r, dps, ttl, color, friendly, tick: 0 });
  }

  updateHazards(dt) {
    for (const h of this.hazards) {
      h.ttl -= dt;
      h.tick -= dt;
      if (h.tick <= 0) {
        h.tick = 0.5;
        if (h.friendly) {
          for (const e of this.enemies) {
            if (e.alive && Math.hypot(e.x - h.x, e.y - h.y) < h.r + e.r) {
              this.dotDamage(e, h.dps * 0.5, '#ff8844');
            }
          }
        } else if (this.player.alive && Math.hypot(this.player.x - h.x, this.player.y - h.y) < h.r + this.player.r) {
          this.player.takeDamage(this, h.dps * 0.5);
        }
      }
    }
    this.hazards = this.hazards.filter(h => h.ttl > 0);
  }

  updatePickups(dt) {
    const p = this.player;
    for (const pk of this.pickups) {
      pk.ttl -= dt;
      const d = Math.hypot(p.x - pk.x, p.y - pk.y);
      if (d < 70) {
        const a = Math.atan2(p.y - pk.y, p.x - pk.x);
        const pull = 340 * dt;
        pk.x += Math.cos(a) * pull;
        pk.y += Math.sin(a) * pull;
      }
      if (d < 22) {
        this.collectPickup(pk);
        pk.ttl = 0;
      }
    }
    this.pickups = this.pickups.filter(pk => pk.ttl > 0);
  }

  collectPickup(pk) {
    sfx.play('pickup');
    const p = this.player;
    if (pk.type === 'gold') {
      this.run.gold += pk.val;
      if (p.boons.passive && p.boons.passive.poseiP) {
        p.heal(boonValue(BOON_REF.poseiP, p.boons.passive.poseiP));
      }
    } else if (pk.type === 'dark') {
      this.run.darkRun += pk.val;
    } else if (pk.type === 'hp') {
      p.heal(pk.val);
      this.floatText(p.x, p.y - 30, '+' + pk.val, '#7fe0a8', 15);
    } else if (pk.type === 'stone') {
      p.stones = Math.min(p.stonesMax, p.stones + 1);
    }
  }

  updateParticles(dt) {
    for (const pt of this.particles) {
      pt.life -= dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= 0.96;
      pt.vy *= 0.96;
    }
    this.particles = this.particles.filter(pt => pt.life > 0);
    if (this.particles.length > 500) this.particles.splice(0, this.particles.length - 500);
  }

  addParticles(x, y, color, n, opts = {}) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = (opts.speed || 60) * (0.4 + Math.random() * 0.8);
      const life = (opts.life || 0.5) * (0.6 + Math.random() * 0.6);
      this.particles.push({ x, y, color, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life, maxLife: life, size: opts.size || 3 });
    }
  }

  floatText(x, y, str, color, size = 14) {
    let slot = this.dmgTexts.find(t => !t.active);
    if (!slot) {
      if (this.dmgTexts.length > 40) slot = this.dmgTexts[0];
      else {
        slot = this.add.text(0, 0, '', { fontFamily: 'Georgia, serif', fontStyle: 'bold' }).setDepth(60);
        this.dmgTexts.push(slot);
      }
    }
    slot.setActive(true).setVisible(true);
    slot.setText(String(str));
    slot.setColor(color);
    slot.setFontSize(size);
    slot.setPosition(x - slot.width / 2, y);
    slot.alpha = 1;
    slot.dy = -40;
    slot.lifeT = 0.8;
  }

  updateDamageTexts(dt) {
    for (const t of this.dmgTexts) {
      if (!t.active) continue;
      t.lifeT -= dt;
      t.y += t.dy * dt;
      t.dy *= 0.92;
      t.alpha = Math.max(0, t.lifeT / 0.8);
      if (t.lifeT <= 0) t.setActive(false).setVisible(false);
    }
  }

  slashFx(x, y) {
    this.addParticles(x, y, 0xffccaa, 6, { life: 0.25, size: 3, speed: 120 });
  }

  explode(x, y, r, dmg, color, hurtPlayer = true) {
    this.addParticles(x, y, color, 20, { life: 0.5, size: 4, speed: 220 });
    this.addParticles(x, y, 0xffffff, 8, { life: 0.3, size: 3, speed: 150 });
    sfx.play('boom');
    this.shake(0.2, 0.005);
    if (hurtPlayer && this.player.alive && Math.hypot(this.player.x - x, this.player.y - y) < r + this.player.r) {
      this.player.takeDamage(this, dmg);
    }
  }

  doomBlast(e, dmg) {
    this.addParticles(e.x, e.y, 0xef5350, 16, { life: 0.5, size: 4, speed: 200 });
    this.floatText(e.x, e.y - 20, 'DOOM', '#ef5350', 16);
    this.damageEnemy(e, dmg, { silent: true });
  }

  dotDamage(e, dmg, color) {
    if (!e.alive) return;
    e.hp -= dmg;
    this.floatText(e.x + this.rng.int(-8, 8), e.y - e.r - 8, Math.max(1, Math.round(dmg)), color, 11);
    if (e.hp <= 0) e.kill(this, true);
  }

  knockback(ent, ang, force) {
    if (ent === this.player) {
      this.player.x += Math.cos(ang) * force * 0.04;
      this.player.y += Math.sin(ang) * force * 0.04;
      this.clampToArena(this.player);
      return;
    }
    ent.kbx += Math.cos(ang) * force * 4;
    ent.kby += Math.sin(ang) * force * 4;
  }

  clampToArena(ent) {
    ent.x = Phaser.Math.Clamp(ent.x, ent.r + 20, A.w - ent.r - 20);
    ent.y = Phaser.Math.Clamp(ent.y, ent.r + 20, A.h - ent.r - 20);
  }

  hitsObstacle(x, y, r) {
    for (const o of this.obstacles) {
      if (Math.hypot(x - o.x, y - o.y) < o.r + r) return true;
    }
    return false;
  }

  collideObstacles(ent) {
    for (const o of this.obstacles) {
      const dx = ent.x - o.x, dy = ent.y - o.y;
      const d = Math.hypot(dx, dy);
      const min = o.r + ent.r;
      if (d > 0 && d < min) {
        ent.x = o.x + (dx / d) * min;
        ent.y = o.y + (dy / d) * min;
      }
    }
  }

  deflectAround(x, y, r) {
    const p = this.player;
    let mult = 2;
    let active = false;
    if (p.rush && p.rush.deflect) {
      active = true;
    } else if (p.boons.dash && p.boons.dash.god === 'athena' && (p.dashT > 0 || p.iframe > 0)) {
      active = true;
      mult = boonValue(BOON_REF.athD, p.boons.dash.rarity);
    }
    if (!active) return;
    for (const pr of this.projectiles) {
      if (pr.friendly || pr.dead) continue;
      if (Math.hypot(pr.x - x, pr.y - y) < r + pr.r) {
        pr.friendly = true;
        pr.kind = 'cast';
        pr.baseDmg = pr.dmg * mult;
        pr.dmg = pr.dmg * mult;
        const sp = Math.hypot(pr.vx, pr.vy) || 300;
        const a = Math.atan2(pr.y - p.y, pr.x - p.x);
        pr.vx = Math.cos(a) * sp * 1.4;
        pr.vy = Math.sin(a) * sp * 1.4;
        pr.color = 0xcfd8dc;
        this.addParticles(pr.x, pr.y, 0xcfd8dc, 6, { life: 0.3, size: 3, speed: 100 });
      }
    }
  }

  rushHits(rush, p) {
    for (const e of this.enemies) {
      if (!e.alive || rush.hitIds.has(e.id)) continue;
      if (Math.hypot(e.x - p.x, e.y - p.y) < e.r + p.r + 6) {
        rush.hitIds.add(e.id);
        p.hitEnemy(this, e, rush.dmg, rush.kind, { baseDmg: rush.dmg, knock: rush.knock, knockAngle: Math.atan2(rush.vy, rush.vx) });
      }
    }
  }

  onDash(p) {
    if (!p.boons.dash) return;
    const b = p.boons.dash;
    const v = boonValue(BOON_REF[b.id], b.rarity);
    switch (b.id) {
      case 'zeusD':
        for (const e of this.enemies) {
          if (e.alive && Math.hypot(e.x - p.x, e.y - p.y) < 100 + e.r) {
            this.damageEnemy(e, v, {});
            this.addParticles(e.x, e.y, 0xf7e05b, 8, { life: 0.3, size: 3, speed: 140 });
          }
        }
        sfx.play('zap');
        break;
      case 'poseiD':
        for (const e of this.enemies) {
          if (e.alive && Math.hypot(e.x - p.x, e.y - p.y) < 120 + e.r) {
            this.damageEnemy(e, 12, {});
            this.knockback(e, Math.atan2(e.y - p.y, e.x - p.x), v);
          }
        }
        break;
      case 'aphD':
        for (const e of this.enemies) {
          if (e.alive && Math.hypot(e.x - p.x, e.y - p.y) < 110 + e.r) {
            e.weak = Math.max(e.weak, 3);
            this.damageEnemy(e, v, {});
          }
        }
        break;
      case 'aresD': {
        const a = Math.atan2(p.dashVy, p.dashVx);
        this.spawnHazard(p.x + Math.cos(a) * 60, p.y + Math.sin(a) * 60, 46, v, 2, 0xef5350, true);
        break;
      }
      case 'artD':
        this.addParticles(p.x, p.y, 0xa5d6a7, 10, { life: 0.4, size: 3, speed: 120 });
        break;
      default: break;
    }
  }

  applyProc(e, ev, p) {
    switch (ev.type) {
      case 'chain': {
        let n = 0;
        for (const o of this.enemies) {
          if (n >= ev.maxTargets) break;
          if (o === e || !o.alive) continue;
          if (Math.hypot(o.x - e.x, o.y - e.y) < 220) {
            this.addParticles(o.x, o.y, 0xf7e05b, 8, { life: 0.3, size: 3, speed: 120 });
            this.damageEnemy(o, ev.dmg, { silent: true });
            sfx.play('zap');
            n++;
          }
        }
        break;
      }
      case 'ring':
        for (const o of this.enemies) {
          if (o.alive && Math.hypot(o.x - e.x, o.y - e.y) < ev.radius + o.r) {
            this.damageEnemy(o, ev.dmg, { silent: true });
          }
        }
        this.addParticles(e.x, e.y, 0xf7e05b, 18, { life: 0.4, size: 3, speed: 200 });
        sfx.play('zap');
        break;
      case 'knock':
        this.knockback(e, Math.atan2(e.y - p.y, e.x - p.x), ev.force);
        break;
      case 'splash':
        for (const o of this.enemies) {
          if (o.alive && o !== e && Math.hypot(o.x - e.x, o.y - e.y) < ev.radius + o.r) {
            this.damageEnemy(o, ev.dmg, { silent: true });
            this.knockback(o, Math.atan2(o.y - e.y, o.x - e.x), ev.force);
          }
        }
        this.addParticles(e.x, e.y, 0x4fc3f7, 16, { life: 0.4, size: 4, speed: 180 });
        break;
      case 'deflectChance':
        if (this.rng.chance(ev.chance)) {
          for (const pr of this.projectiles) {
            if (!pr.friendly && !pr.dead && Math.hypot(pr.x - p.x, pr.y - p.y) < 90) {
              pr.friendly = true;
              pr.kind = 'cast';
              pr.baseDmg = pr.dmg * 2;
              pr.dmg *= 2;
              const sp = Math.hypot(pr.vx, pr.vy) || 300;
              const a = Math.atan2(pr.y - p.y, pr.x - p.x);
              pr.vx = Math.cos(a) * sp * 1.3;
              pr.vy = Math.sin(a) * sp * 1.3;
              pr.color = 0xcfd8dc;
              this.addParticles(pr.x, pr.y, 0xcfd8dc, 6, { life: 0.3, size: 3, speed: 100 });
              break;
            }
          }
        }
        break;
      case 'shieldWave':
        for (const pr of this.projectiles) {
          if (!pr.friendly && !pr.dead && Math.hypot(pr.x - p.x, pr.y - p.y) < ev.radius) {
            pr.dead = true;
            this.addParticles(pr.x, pr.y, 0xcfd8dc, 5, { life: 0.3, size: 2, speed: 90 });
          }
        }
        break;
      case 'weak':
        e.weak = Math.max(e.weak, ev.dur);
        this.floatText(e.x, e.y - e.r - 14, 'Weak', '#f48fb1', 12);
        break;
      case 'doom':
        e.doom = { t: ev.dur, dmg: ev.dmg };
        this.floatText(e.x, e.y - e.r - 14, 'Doom', '#ef5350', 12);
        break;
      case 'hangover':
        if (!e.hang) e.hang = { stacks: 0, dps: ev.dps, t: 3, tick: 0.25, max: ev.max };
        e.hang.stacks = Math.min(ev.max, e.hang.stacks + ev.stacks);
        e.hang.dps = Math.max(e.hang.dps, ev.dps);
        e.hang.t = 3;
        break;
      case 'chill':
        e.chill = Math.max(e.chill, ev.dur);
        e.chillSlow = Math.max(e.chillSlow, ev.slow);
        break;
      case 'iceBlast':
        for (const o of this.enemies) {
          if (o.alive && Math.hypot(o.x - e.x, o.y - e.y) < ev.radius + o.r) {
            this.damageEnemy(o, ev.dmg, { silent: true });
            o.chill = Math.max(o.chill, ev.dur);
            o.chillSlow = Math.max(o.chillSlow, ev.slow);
          }
        }
        this.addParticles(e.x, e.y, 0x90caf9, 16, { life: 0.4, size: 3, speed: 170 });
        break;
      default: break;
    }
  }

  damageEnemy(e, dmg, opts = {}) {
    if (!e.alive) return;
    if (!opts.silent) {
      sfx.play(opts.crit ? 'crit' : 'hit');
      this.floatText(e.x + this.rng.int(-10, 10), e.y - e.r - 10, opts.crit ? dmg + '!' : '' + dmg, opts.crit ? '#ffd54f' : '#ffffff', opts.crit ? 20 : 14);
      this.addParticles(e.x, e.y, e.boss ? 0xff5577 : (e.elite ? 0xffb84d : 0xd85a5a), opts.crit ? 10 : 5, { life: 0.35, size: 3, speed: 130 });
    }
    e.damage(dmg, this);
  }

  onEnemyDeath(e, drops) {
    this.run.kills++;
    this.addParticles(e.x, e.y, e.boss ? 0xff5577 : 0xd85a5a, e.boss ? 40 : 14, { life: 0.6, size: e.boss ? 5 : 3, speed: 200 });
    sfx.play(e.boss ? 'boom' : 'kill');
    if (e.boss) this.shake(0.6, 0.012);
    if (!drops) return;
    const p = this.player;
    if (p.boons.passive && p.boons.passive.artP) {
      p.hunterStacks = Math.min(3, p.hunterStacks + 1);
      p.hunterT = 4;
    }
    if (p.boons.passive && p.boons.passive.aresP) {
      p.heal(boonValue(BOON_REF.aresP, p.boons.passive.aresP));
    }
    const goldN = Math.max(1, Math.round(e.gold / 4));
    for (let i = 0; i < goldN; i++) {
      this.pickups.push({ type: 'gold', x: e.x + this.rng.int(-30, 30), y: e.y + this.rng.int(-30, 30), ttl: 45, val: Math.max(1, Math.round(e.gold / goldN)) });
    }
    if (e.elite || this.rng.chance(0.07)) {
      this.pickups.push({ type: 'hp', x: e.x, y: e.y, ttl: 40, val: 8 });
    }
    if (this.rng.chance(0.18)) {
      this.pickups.push({ type: 'dark', x: e.x + this.rng.int(-20, 20), y: e.y + this.rng.int(-20, 20), ttl: 40, val: 3 });
    }
    for (let i = 0; i < e.stones; i++) {
      this.pickups.push({ type: 'stone', x: e.x + this.rng.int(-16, 16), y: e.y + this.rng.int(-16, 16), ttl: 90 });
    }
  }

  damagePlayer(dmg) {
    this.player.takeDamage(this, dmg);
  }

  onPlayerDeath() {
    sfx.play('death');
    this.cameras.main.shake(500, 0.015);
    this.addParticles(this.player.x, this.player.y, 0xf2e9dc, 30, { life: 0.9, size: 4, speed: 200 });
    this.meta.darkness += this.run.darkRun;
    this.meta.runs++;
    this.meta.bestBiome = Math.max(this.meta.bestBiome, this.run.biome);
    saveMeta(this.meta);
    this.time.delayedCall(900, () => this.openDeathScreen());
  }

  victory() {
    sfx.play('victory');
    this.meta.darkness += this.run.darkRun + 100;
    this.meta.runs++;
    this.meta.wins++;
    this.meta.bestBiome = CONFIG.biomes.length;
    saveMeta(this.meta);
    this.overlayState = 'victory';
    this.state = 'overlay';
  }

  shake(dur, intensity) {
    this.cameras.main.shake(dur * 1000, intensity);
  }

  flash(color, dur) {
    this.cameras.main.flash(dur * 1000, (color >> 16) & 255, (color >> 8) & 255, color & 255);
  }

  overlayClear() {
    this.overlayG.clear();
    for (const t of this.overlayTexts) t.destroy();
    this.overlayTexts = [];
    this.overlayButtons = [];
  }

  oText(x, y, str, opts = {}) {
    const t = this.add.text(x, y, str, {
      fontFamily: opts.font || 'Georgia, serif',
      fontSize: (opts.size || 18) + 'px',
      color: opts.color || '#e8e0d0',
      fontStyle: opts.bold ? 'bold' : 'normal',
      align: opts.align || 'left',
      wordWrap: opts.wrap ? { width: opts.wrap } : undefined
    }).setScrollFactor(0).setDepth(210);
    if (opts.origin) t.setOrigin(opts.origin[0], opts.origin[1]);
    this.overlayTexts.push(t);
    return t;
  }

  oButton(x, y, w, h, cb) {
    this.overlayButtons.push({ x, y, w, h, cb });
  }

  handleOverlayInput() {
    const ptr = this.input.activePointer;
    if (Phaser.Input.Keyboard.JustDown(this.keys.ONE) && this.overlayButtons[0]) this.overlayButtons[0].cb();
    if (Phaser.Input.Keyboard.JustDown(this.keys.TWO) && this.overlayButtons[1]) this.overlayButtons[1].cb();
    if (Phaser.Input.Keyboard.JustDown(this.keys.THREE) && this.overlayButtons[2]) this.overlayButtons[2].cb();
    if (this.overlayState === 'shop' && Phaser.Input.Keyboard.JustDown(this.keys.E)) {
      this.closeShop();
      return;
    }
    if (ptr.leftButtonDown() && !this._clickLatch) {
      this._clickLatch = true;
      for (const b of this.overlayButtons) {
        if (ptr.x >= b.x && ptr.x <= b.x + b.w && ptr.y >= b.y && ptr.y <= b.y + b.h) {
          sfx.play('ui');
          b.cb();
          break;
        }
      }
    }
    if (!ptr.leftButtonDown()) this._clickLatch = false;
  }

  drawOverlay() {
    this.overlayClear();
    if (this.overlayState && this[this.overlayState + 'Draw']) {
      this[this.overlayState + 'Draw']();
    }
  }

  panel(x, y, w, h, title) {
    this.overlayG.fillStyle(0x000000, 0.72);
    this.overlayG.fillRect(0, 0, CONFIG.width, CONFIG.height);
    this.overlayG.fillStyle(0x1a1424, 0.96);
    this.overlayG.fillRoundedRect(x, y, w, h, 12);
    this.overlayG.lineStyle(2, 0x8f6fd8, 1);
    this.overlayG.strokeRoundedRect(x, y, w, h, 12);
    if (title) {
      this.oText(CONFIG.width / 2, y + 24, title, { size: 22, color: '#d8c8ff', bold: true, origin: [0.5, 0] });
    }
  }

  openBoonChoice(cards) {
    this.overlayState = 'boon';
    this.state = 'overlay';
    this.boonCards = cards;
  }

  boonDraw() {
    const W = CONFIG.width;
    const cw = 330, ch = 400, gap = 40;
    const count = this.boonCards.length;
    const totalW = count * cw + (count - 1) * gap;
    const x = (W - totalW) / 2;
    const y = 160;
    this.panel(x - 30, y - 80, totalW + 60, ch + 130, 'A GOD OFFERS THEIR BLESSING');
    this.boonCards.forEach((card, i) => {
      const boon = boonById(card.id);
      const god = GODS[boon.god];
      const rar = RARITIES[card.rarity];
      const cx = x + i * (cw + gap);
      this.overlayG.fillStyle(0x241c33, 1);
      this.overlayG.fillRoundedRect(cx, y, cw, ch, 10);
      this.overlayG.lineStyle(3, parseInt(god.color.slice(1), 16), 1);
      this.overlayG.strokeRoundedRect(cx, y, cw, ch, 10);
      this.oText(cx + cw / 2, y + 18, god.icon, { size: 40, origin: [0.5, 0] });
      this.oText(cx + cw / 2, y + 72, god.name, { size: 24, color: god.color, bold: true, origin: [0.5, 0] });
      this.oText(cx + cw / 2, y + 102, god.title, { size: 13, color: '#999', origin: [0.5, 0] });
      this.oText(cx + cw / 2, y + 130, rar.name, { size: 15, color: rar.color, bold: true, origin: [0.5, 0] });
      this.oText(cx + cw / 2, y + 156, boon.name, { size: 19, color: '#fff', bold: true, origin: [0.5, 0] });
      this.oText(cx + 20, y + 196, boon.desc(RARITIES[card.rarity].mult), { size: 15, color: '#cfc8e0', wrap: cw - 40 });
      const cur = boon.slot !== 'passive' ? this.player.boons[boon.slot] : null;
      const replaced = cur && cur.id !== boon.id;
      this.oText(cx + cw / 2, y + ch - 44, '[' + (i + 1) + '] ' + (replaced ? 'Replaces ' + boonById(cur.id).name : 'Accept'), { size: 14, color: god.color, origin: [0.5, 0] });
      this.oButton(cx, y, cw, ch, () => this.applyBoonChoice(card));
    });
  }

  openHammerChoice(hammers) {
    this.overlayState = 'hammer';
    this.state = 'overlay';
    this.hammerCards = hammers;
  }

  hammerDraw() {
    const W = CONFIG.width;
    const cw = 330, ch = 280, gap = 40;
    const totalW = this.hammerCards.length * cw + (this.hammerCards.length - 1) * gap;
    const x = (W - totalW) / 2;
    const y = 220;
    this.panel(x - 30, y - 80, totalW + 60, ch + 130, 'DAEDALUS HAMMER — CHOOSE AN UPGRADE');
    this.hammerCards.forEach((h, i) => {
      const cx = x + i * (cw + gap);
      this.overlayG.fillStyle(0x2a2418, 1);
      this.overlayG.fillRoundedRect(cx, y, cw, ch, 10);
      this.overlayG.lineStyle(3, 0xffb84d, 1);
      this.overlayG.strokeRoundedRect(cx, y, cw, ch, 10);
      this.oText(cx + cw / 2, y + 28, '\u{1F528}', { size: 38, origin: [0.5, 0] });
      this.oText(cx + cw / 2, y + 88, h.name, { size: 20, color: '#ffd59f', bold: true, origin: [0.5, 0] });
      this.oText(cx + 24, y + 128, h.desc, { size: 16, color: '#e0d8c8', wrap: cw - 48 });
      this.oText(cx + cw / 2, y + ch - 40, '[' + (i + 1) + '] Forge', { size: 15, color: '#ffb84d', origin: [0.5, 0] });
      this.oButton(cx, y, cw, ch, () => this.applyHammerChoice(h));
    });
  }

  openShop() {
    this.overlayState = 'shop';
    this.state = 'overlay';
    this.shopStock = genShopStock(this.rng, this.run.absRoom).map(it => Object.assign({ sold: false }, it));
  }

  shopDraw() {
    const W = CONFIG.width;
    const pw = 720, ph = 460;
    const x = (W - pw) / 2, y = 130;
    this.panel(x, y, pw, ph, 'CHARON — SHOP OF THE UNDERWORLD');
    this.oText(W / 2, y + 54, 'Gold: ' + this.run.gold, { size: 18, color: '#ffd54f', origin: [0.5, 0] });
    this.shopStock.forEach((it, i) => {
      const iy = y + 94 + i * 74;
      this.overlayG.fillStyle(it.sold ? 0x191919 : 0x241c33, 1);
      this.overlayG.fillRoundedRect(x + 24, iy, pw - 48, 62, 8);
      this.overlayG.lineStyle(2, it.sold ? 0x333333 : 0x8f6fd8, 1);
      this.overlayG.strokeRoundedRect(x + 24, iy, pw - 48, 62, 8);
      this.oText(x + 44, iy + 10, it.name, { size: 18, color: it.sold ? '#666' : '#fff', bold: true });
      this.oText(x + 44, iy + 36, it.desc, { size: 13, color: it.sold ? '#555' : '#aaa' });
      this.oText(x + pw - 60, iy + 20, it.sold ? 'SOLD' : it.cost + 'g', { size: 18, color: it.sold ? '#666' : '#ffd54f', origin: [1, 0] });
      if (!it.sold) this.oButton(x + 24, iy, pw - 48, 62, () => this.buyShopItem(it));
    });
    this.oButton(x + pw / 2 - 80, y + ph - 56, 160, 40, () => this.closeShop());
    this.oText(x + pw / 2, y + ph - 48, 'Leave (E)', { size: 16, color: '#cfc8ff', origin: [0.5, 0] });
  }

  buyShopItem(it) {
    if (it.sold || this.run.gold < it.cost) {
      this.toast('Not enough gold');
      return;
    }
    this.run.gold -= it.cost;
    it.sold = true;
    sfx.play('boon');
    switch (it.id) {
      case 'heal': this.player.heal(Math.round(this.player.maxhp * 0.5)); break;
      case 'maxhp': this.player.maxhp += 25; this.player.hp += 25; break;
      case 'boon': {
        const cards = rollBoonChoices(this.rng, this.ownedBoonList(), 1, 0);
        if (cards.length > 0) this.openBoonChoice(cards);
        else this.toast('The gods are silent...');
        break;
      }
      case 'dash': this.player.dashMax++; this.player.dashCharges++; break;
      case 'dark': this.run.darkRun += 50; break;
      case 'hammer': {
        const hammers = rollHammerChoices(this.rng, this.player.hammerList, this.player.weaponId);
        if (hammers.length > 0) this.openHammerChoice(hammers);
        else this.toast('The anvil is silent...');
        break;
      }
      default: break;
    }
  }

  closeShop() {
    this.closeOverlay();
    this.afterReward();
  }

  openPause() {
    this.overlayState = 'pause';
    this.state = 'pause';
  }

  pauseDraw() {
    const W = CONFIG.width, pw = 520, ph = 440;
    const x = (W - pw) / 2, y = 140;
    this.panel(x, y, pw, ph, 'PAUSED');
    const items = [
      { label: 'Resume', cb: () => this.closeOverlay() },
      { label: sfx.enabled ? 'Mute Sound' : 'Unmute Sound', cb: () => { sfx.toggle(); this.openPause(); } },
      { label: 'Abandon Run', cb: () => this.abandonRun() }
    ];
    items.forEach((it, i) => {
      const iy = y + 64 + i * 68;
      this.overlayG.fillStyle(0x241c33, 1);
      this.overlayG.fillRoundedRect(x + 60, iy, pw - 120, 52, 8);
      this.overlayG.lineStyle(2, 0x8f6fd8, 0.7);
      this.overlayG.strokeRoundedRect(x + 60, iy, pw - 120, 52, 8);
      this.oText(W / 2, iy + 15, it.label, { size: 18, color: '#fff', origin: [0.5, 0] });
      this.oButton(x + 60, iy, pw - 120, 52, it.cb);
    });
    this.oText(W / 2, y + ph - 128,
      'WASD move · Mouse aim · LMB attack · RMB/Shift special\nQ cast · Space dash · E interact · 1-3 choose · M sound',
      { size: 13, color: '#999', align: 'center', origin: [0.5, 0] });
  }

  abandonRun() {
    this.meta.darkness += this.run.darkRun;
    this.meta.runs++;
    saveMeta(this.meta);
    sfx.stopMusic();
    this.scene.start('Hub', { meta: this.meta });
  }

  openDeathScreen() {
    this.overlayState = 'death';
    this.state = 'overlay';
    sfx.stopMusic();
  }

  deathDraw() {
    const W = CONFIG.width, pw = 640, ph = 440;
    const x = (W - pw) / 2, y = 140;
    this.panel(x, y, pw, ph, 'THERE IS NO ESCAPE... YET');
    this.oText(W / 2, y + 66, 'Death is not the end, but a new beginning.', { size: 16, color: '#cfc8e0', origin: [0.5, 0] });
    const stats = [
      'Biome reached: ' + CONFIG.biomes[this.run.biome].name,
      'Foes slain: ' + this.run.kills,
      'Boons collected: ' + this.run.boonsTaken,
      'Darkness gathered: ' + this.run.darkRun,
      'Total darkness: ' + this.meta.darkness
    ];
    stats.forEach((s, i) => this.oText(W / 2, y + 110 + i * 34, s, { size: 16, color: '#e8e0d0', origin: [0.5, 0] }));
    this.overlayG.fillStyle(0x241c33, 1);
    this.overlayG.fillRoundedRect(W / 2 - 130, y + ph - 88, 260, 52, 8);
    this.overlayG.lineStyle(2, 0x8f6fd8, 1);
    this.overlayG.strokeRoundedRect(W / 2 - 130, y + ph - 88, 260, 52, 8);
    this.oText(W / 2, y + ph - 72, 'Return to the House of Hades', { size: 16, color: '#fff', origin: [0.5, 0] });
    this.oButton(W / 2 - 130, y + ph - 88, 260, 52, () => {
      this.scene.start('Hub', { meta: this.meta });
    });
  }

  victoryDraw() {
    const W = CONFIG.width, pw = 660, ph = 460;
    const x = (W - pw) / 2, y = 130;
    this.panel(x, y, pw, ph, 'YOU HAVE ESCAPED THE UNDERWORLD');
    this.oText(W / 2, y + 66, 'The Fates smile upon you... for now.', { size: 16, color: '#ffd54f', origin: [0.5, 0] });
    const stats = [
      'Foes slain: ' + this.run.kills,
      'Boons collected: ' + this.run.boonsTaken,
      'Time: ' + Math.floor(this.run.time / 60) + 'm ' + Math.floor(this.run.time % 60) + 's',
      'Darkness gathered: ' + this.run.darkRun + ' (+100 victory bonus)'
    ];
    stats.forEach((s, i) => this.oText(W / 2, y + 115 + i * 34, s, { size: 16, color: '#e8e0d0', origin: [0.5, 0] }));
    this.overlayG.fillStyle(0x241c33, 1);
    this.overlayG.fillRoundedRect(W / 2 - 120, y + ph - 88, 240, 52, 8);
    this.overlayG.lineStyle(2, 0xffd54f, 1);
    this.overlayG.strokeRoundedRect(W / 2 - 120, y + ph - 88, 240, 52, 8);
    this.oText(W / 2, y + ph - 72, 'Return triumphant', { size: 16, color: '#fff', origin: [0.5, 0] });
    this.oButton(W / 2 - 120, y + ph - 88, 240, 52, () => {
      sfx.stopMusic();
      this.scene.start('Hub', { meta: this.meta });
    });
  }

  closeOverlay() {
    this.overlayState = null;
    this.overlayClear();
    if (this.state !== 'transition') this.state = 'play';
  }

  showBanner(str) {
    this.bannerText = str;
    this.bannerT = 2.2;
  }

  drawTransition() {
    const a = Math.min(1, this.transitionT / 0.9);
    this.overlayClear();
    this.overlayG.fillStyle(0x000000, a);
    this.overlayG.fillRect(0, 0, CONFIG.width, CONFIG.height);
    if (this.pendingRoom) {
      this.oText(CONFIG.width / 2, CONFIG.height / 2 - 20, CONFIG.biomes[this.pendingRoom.biome].name, { size: 42, color: '#d8c8ff', bold: true, origin: [0.5, 0.5] });
    }
  }

  hudText(str, x, y, size, color, bold = false, alpha = 1, align = 0) {
    const i = this._hudUsed++;
    let t = this.hudPool[i];
    if (!t) {
      t = this.add.text(0, 0, '', { fontFamily: 'Georgia, serif', fontStyle: bold ? 'bold' : 'normal' }).setScrollFactor(0).setDepth(150);
      this.hudPool.push(t);
    }
    t.setText(str).setVisible(true).setAlpha(alpha);
    t.setFontSize(size);
    t.setColor(color);
    if (align === 0.5) t.setPosition(x - t.width / 2, y);
    else if (align === 1) t.setPosition(x - t.width, y);
    else t.setPosition(x, y);
  }

  worldLabel(str, x, y, size, color) {
    const i = this._worldUsed++;
    let t = this.worldPool[i];
    if (!t) {
      t = this.add.text(0, 0, '', { fontFamily: 'Georgia, serif' }).setDepth(40);
      this.worldPool.push(t);
    }
    t.setText(str).setVisible(true).setAlpha(1);
    t.setFontSize(size);
    t.setColor(color);
    t.setPosition(x - t.width / 2, y);
  }

  drawWorld() {
    this._worldUsed = 0;
    const g = this.worldG;
    g.clear();

    for (const h of this.hazards) {
      const pulse = 0.6 + 0.4 * Math.sin(this.run.time * 6 + h.x);
      g.fillStyle(h.color, 0.3 * pulse);
      g.fillCircle(h.x, h.y, h.r);
      g.lineStyle(2, h.color, 0.8);
      g.strokeCircle(h.x, h.y, h.r);
    }

    for (const d of this.doors) {
      const open = this.roomCleared;
      g.fillStyle(0x000000, 0.5);
      g.fillCircle(d.x, d.y, 34);
      g.lineStyle(3, open ? 0xffd54f : 0x444444, 1);
      g.strokeCircle(d.x, d.y, 34);
      g.fillStyle(open ? 0xffd54f : 0x333333, open ? 0.3 : 0.15);
      g.fillCircle(d.x, d.y, 28);
      if (open) {
        this.worldLabel(DOOR_ICONS[d.reward.type] || '?', d.x, d.y - 14, 22, '#ffffff');
        if (Math.hypot(this.player.x - d.x, this.player.y - d.y) < 70) {
          this.worldLabel('Press E', d.x, d.y + 40, 13, '#ffd54f');
        }
      }
    }

    for (const s of this.spawnQueue) {
      const p = 1 - Math.max(0, s.t) / 1.4;
      g.lineStyle(2, 0x8f6fd8, 0.8);
      g.strokeCircle(s.x, s.y, 34 * (1 - p) + 8);
      g.fillStyle(0x8f6fd8, 0.3);
      g.fillCircle(s.x, s.y, 8);
    }

    for (const pk of this.pickups) {
      const bob = Math.sin(this.run.time * 5 + pk.x) * 2;
      const colors = { gold: 0xffd54f, dark: 0x6f5fd8, hp: 0xff6b8a, stone: 0xff6b8a };
      if (pk.type === 'stone') {
        g.fillStyle(colors.stone, 1);
        g.fillCircle(pk.x, pk.y + bob, 5);
        g.lineStyle(1, 0xffffff, 0.6);
        g.strokeCircle(pk.x, pk.y + bob, 5);
      } else {
        g.fillStyle(colors[pk.type] || 0xffffff, 1);
        g.fillCircle(pk.x, pk.y + bob, 6);
        g.fillStyle(0xffffff, 0.5);
        g.fillCircle(pk.x - 2, pk.y - 2 + bob, 2);
      }
    }

    for (const e of this.enemies) this.drawEnemy(g, e);
    if (this.player.alive) this.drawPlayer(g);
    this.drawPlayerFx(g);

    for (const pr of this.projectiles) {
      g.fillStyle(pr.color, 1);
      g.fillCircle(pr.x, pr.y, pr.r);
      g.fillStyle(0xffffff, 0.6);
      g.fillCircle(pr.x - pr.vx * 0.004, pr.y - pr.vy * 0.004, pr.r * 0.5);
    }

    for (const pt of this.particles) {
      g.fillStyle(pt.color, Math.max(0, pt.life / pt.maxLife));
      g.fillCircle(pt.x, pt.y, Math.max(0.5, pt.size * (pt.life / pt.maxLife)));
    }

    for (let i = this._worldUsed; i < this.worldPool.length; i++) this.worldPool[i].setVisible(false);
    this.updateDamageTexts(this.game.loop.delta / 1000);
  }

  drawEnemy(g, e) {
    const col = e.boss ? 0xff5577 : (e.elite ? 0xffb84d : (e.type.color || 0xd85a5a));
    if (e.invisible > 0) {
      g.fillStyle(col, 0.15);
      g.fillCircle(e.x, e.y, e.r);
      return;
    }
    g.fillStyle(0x000000, 0.25);
    g.fillCircle(e.x + 3, e.y + 4, e.r);
    g.fillStyle(e.flashT > 0 ? 0xffffff : col, 1);
    g.fillCircle(e.x, e.y, e.r);
    g.fillStyle(0x000000, 0.35);
    g.fillCircle(e.x + Math.cos(e.animT * 2) * 3, e.y - e.r * 0.2, e.r * 0.35);

    if (e.elite) {
      g.lineStyle(2, 0xffb84d, 0.9);
      g.strokeCircle(e.x, e.y, e.r + 4);
    }
    if (e.boss) {
      g.lineStyle(2, 0xffd54f, 0.8);
      g.strokeCircle(e.x, e.y, e.r + 5);
    }
    if (e.state === 'windup' || e.state === 'cast' || (e.telegraphT || 0) > 0) {
      g.lineStyle(3, 0xffffff, 0.7 + 0.3 * Math.sin(this.run.time * 20));
      g.strokeCircle(e.x, e.y, e.r + 7);
    }
    if (e.shieldUp > 0) {
      g.lineStyle(4, 0xcfd8dc, 0.9);
      g.beginPath();
      g.arc(e.x, e.y, e.r + 12, Math.PI * 0.75, Math.PI * 2.25);
      g.strokePath();
    }
    if (e.chill > 0) {
      g.lineStyle(2, 0x90caf9, 0.9);
      g.strokeCircle(e.x, e.y, e.r + 2);
    }
    if (e.weak > 0) {
      g.lineStyle(2, 0xf48fb1, 0.9);
      g.strokeCircle(e.x, e.y, e.r + 5);
    }
    if (e.doom) {
      g.fillStyle(0xef5350, 1);
      g.fillCircle(e.x, e.y - e.r - 8, 4);
    }
    if (e.hang) {
      g.fillStyle(0xba68c8, 1);
      for (let i = 0; i < Math.min(8, e.hang.stacks); i++) {
        g.fillCircle(e.x - 8 + i * 6, e.y - e.r - 8, 2.5);
      }
    }
    for (let i = 0; i < e.stones; i++) {
      g.fillStyle(0xff6b8a, 1);
      g.fillCircle(e.x - 10 + i * 8, e.y + e.r + 8, 3.5);
    }

    if (!e.boss && e.hp < e.maxhp) {
      const w = e.r * 2;
      g.fillStyle(0x000000, 0.6);
      g.fillRect(e.x - w / 2, e.y - e.r - 12, w, 4);
      g.fillStyle(e.elite ? 0xffb84d : 0xd85a5a, 1);
      g.fillRect(e.x - w / 2, e.y - e.r - 12, w * Math.max(0, e.hp / e.maxhp), 4);
    }
  }

  drawPlayer(g) {
    const p = this.player;
    g.fillStyle(0x000000, 0.3);
    g.fillCircle(p.x + 2, p.y + 3, p.r);
    const blink = p.iframe > 0 && Math.floor(this.run.time * 14) % 2 === 0;
    g.fillStyle(blink ? 0xff8888 : CONFIG.colors.player, 1);
    g.fillCircle(p.x, p.y, p.r);
    g.fillStyle(0x2a2438, 1);
    g.fillCircle(p.x, p.y, p.r * 0.55);
    g.fillStyle(CONFIG.colors.player, 1);
    g.fillCircle(p.x + Math.cos(p.aim) * p.r * 0.3, p.y + Math.sin(p.aim) * p.r * 0.3, p.r * 0.28);

    const col = p.weapon.color;
    g.lineStyle(4, col, 1);
    const ax = Math.cos(p.aim), ay = Math.sin(p.aim);
    if (p.weaponId === 'spear') {
      g.lineBetween(p.x + ax * 10, p.y + ay * 10, p.x + ax * (p.atkRange() - 20), p.y + ay * (p.atkRange() - 20));
    } else if (p.weaponId === 'bow') {
      g.strokeCircle(p.x + ax * 22, p.y + ay * 22, 12);
    } else if (p.weaponId === 'shield') {
      g.fillStyle(col, 0.9);
      g.fillCircle(p.x + ax * 16, p.y + ay * 16, 10);
    } else if (p.weaponId === 'blade') {
      g.lineBetween(p.x + ax * 8, p.y + ay * 8, p.x + ax * 46, p.y + ay * 46);
    } else {
      g.fillStyle(col, 1);
      g.fillCircle(p.x + ax * 16, p.y + ay * 16, 4);
      g.fillCircle(p.x + ax * 24, p.y + ay * 24, 3.5);
    }
  }

  drawPlayerFx(g) {
    const p = this.player;
    if (p.swing) {
      const s = p.swing;
      const prog = s.t / s.dur;
      const a0 = s.angle - s.arc / 2 + s.arc * prog;
      g.fillStyle(0xffffff, 0.35 * (1 - prog));
      g.beginPath();
      g.slice(p.x, p.y, s.range * 0.9, a0 - 0.5, a0 + 0.15, false);
      g.fillPath();
    }
    if (p.rush) {
      g.fillStyle(p.weapon.color, 0.3);
      g.fillCircle(p.x, p.y, p.r + 8);
    }
    if (p.spin) {
      g.lineStyle(2, p.weapon.color, 0.6);
      g.strokeCircle(p.x, p.y, p.spin.radius);
    }
    if (p.charging) {
      const pow = p.chargeT / p.weapon.atk.charge;
      g.lineStyle(2, 0x9fe6b8, 0.3 + pow * 0.5);
      g.strokeCircle(p.x, p.y, p.r + 6 + pow * 6);
      g.lineStyle(1, 0x9fe6b8, 0.15 + pow * 0.25);
      g.lineBetween(p.x, p.y, p.x + Math.cos(p.aim) * 500, p.y + Math.sin(p.aim) * 500);
    }
  }

  drawHUD() {
    this._hudUsed = 0;
    const g = this.uiG;
    g.clear();
    const p = this.player;
    const W = CONFIG.width, H = CONFIG.height;

    g.fillStyle(0x000000, 0.45);
    g.fillRect(16, H - 92, 330, 78);

    g.fillStyle(0x1a1424, 1);
    g.fillRect(24, H - 82, 250, 20);
    g.fillStyle(0xd85a5a, 1);
    g.fillRect(24, H - 82, 250 * Math.max(0, p.hp / p.maxhp), 20);
    g.lineStyle(1, 0xffffff, 0.4);
    g.strokeRect(24, H - 82, 250, 20);
    this.hudText(Math.ceil(p.hp) + '/' + p.maxhp, 30, H - 78, 13, '#fff');

    for (let i = 0; i < p.defiance; i++) {
      g.fillStyle(0xffd54f, 1);
      g.fillCircle(290 + i * 18, H - 72, 6);
    }
    for (let i = 0; i < p.dashMax; i++) {
      g.fillStyle(i < p.dashCharges ? 0x9fd8ff : 0x333344, 1);
      g.fillCircle(30 + i * 20, H - 46, 7);
    }
    for (let i = 0; i < p.stonesMax; i++) {
      g.fillStyle(i < p.stones ? 0xff6b8a : 0x333344, 1);
      g.fillCircle(130 + i * 18, H - 46, 6);
    }
    this.hudText(p.weapon.name, 200, H - 55, 13, '#cfc8e0');

    g.fillStyle(0x000000, 0.45);
    g.fillRect(W - 250, 16, 234, 58);
    this.hudText('\u{1F4B0} ' + this.run.gold + '    \u{1F48E} ' + (this.meta.darkness + this.run.darkRun), W - 236, 24, 16, '#ffe9a8');
    const bd = CONFIG.biomes[this.run.biome];
    this.hudText(bd.name + ' — ' + (this.roomIsBoss ? 'BOSS' : 'Chamber ' + (this.run.roomIdx + 1) + '/' + (bd.rooms + 1)), W - 236, 48, 13, '#b8b0d0');

    let bx = 20;
    for (const slot of ['attack', 'special', 'cast', 'dash']) {
      const b = p.boons[slot];
      if (!b) continue;
      const god = GODS[b.god];
      g.fillStyle(0x000000, 0.5);
      g.fillCircle(bx + 16, 34, 16);
      g.lineStyle(2, parseInt(god.color.slice(1), 16), 1);
      g.strokeCircle(bx + 16, 34, 16);
      this.hudText(god.icon, bx + 7, 25, 15, god.color);
      bx += 38;
    }
    if (p.boons.passive) {
      for (const id of Object.keys(p.boons.passive)) {
        const b = boonById(id);
        if (!b) continue;
        const god = GODS[b.god];
        g.fillStyle(0x000000, 0.5);
        g.fillCircle(bx + 16, 34, 16);
        g.lineStyle(2, parseInt(god.color.slice(1), 16), 0.7);
        g.strokeCircle(bx + 16, 34, 16);
        this.hudText(god.icon, bx + 8, 26, 13, god.color);
        bx += 38;
      }
    }

    const bosses = this.enemies.filter(e => e.boss && e.alive);
    if (bosses.length > 0) {
      const boss = bosses[0];
      const bw = 500;
      g.fillStyle(0x000000, 0.5);
      g.fillRect(W / 2 - bw / 2, 22, bw, 32);
      g.fillStyle(0xff5577, 1);
      g.fillRect(W / 2 - bw / 2 + 2, 24, (bw - 4) * Math.max(0, boss.hp / boss.maxhp), 28);
      g.lineStyle(1, 0xffd54f, 0.8);
      g.strokeRect(W / 2 - bw / 2, 22, bw, 32);
      this.hudText(boss.type.name, W / 2, 27, 14, '#fff', true, 1, 0.5);
    }

    if (this.bannerT > 0) {
      this.bannerT -= this.game.loop.delta / 1000;
      this.hudText(this.bannerText, W / 2, 92, 28, '#d8c8ff', true, Math.min(1, this.bannerT / 0.5), 0.5);
    }

    for (let i = this._hudUsed; i < this.hudPool.length; i++) this.hudPool[i].setVisible(false);
  }
}
