import { ENEMY_TYPES, BOSSES } from '../data/enemies.js';
import { enemyHpScale, enemyDmgScale } from '../systems/balance.js';

let nextId = 1;

export class Enemy {
  constructor(typeId, x, y, biomeIndex, roomIdx, elite = false) {
    const t = ENEMY_TYPES[typeId];
    this.id = nextId++;
    this.typeId = typeId;
    this.type = t;
    this.x = x; this.y = y;
    this.r = t.r * (elite ? 1.18 : 1);
    const hpScale = enemyHpScale(biomeIndex, roomIdx);
    this.maxhp = Math.round(t.hp * hpScale * (elite ? 1.85 : 1));
    this.hp = this.maxhp;
    this.speed = t.speed;
    this.dmg = t.dmg * enemyDmgScale(biomeIndex, roomIdx) * (elite ? 1.3 : 1);
    this.elite = elite;
    this.gold = t.gold * (elite ? 3 : 1);
    this.alive = true;
    this.boss = false;
    this.state = 'idle';
    this.t = 0;
    this.cd = Math.random() * 0.8;
    this.stones = 0;
    this.chill = 0;
    this.chillSlow = 0;
    this.weak = 0;
    this.doom = null;
    this.hang = null;
    this.kbx = 0; this.kby = 0;
    this.flashT = 0;
    this.dir = Math.random() * Math.PI * 2;
    this.animT = Math.random() * 10;
  }

  get effSpeed() {
    return this.speed * (this.chill > 0 ? (1 - this.chillSlow) : 1);
  }

  update(dt, world) {
    if (!this.alive) return;
    this.animT += dt;
    this.flashT = Math.max(0, this.flashT - dt);
    this.telegraphT = Math.max(0, (this.telegraphT || 0) - dt);

    if (this.chill > 0) this.chill -= dt;
    if (this.weak > 0) this.weak -= dt;
    if (this.doom) {
      this.doom.t -= dt;
      if (this.doom.t <= 0) {
        world.doomBlast(this, this.doom.dmg);
        this.doom = null;
      }
    }
    if (this.hang) {
      this.hang.t -= dt;
      this.hang.tick -= dt;
      if (this.hang.tick <= 0) {
        this.hang.tick = 0.25;
        world.dotDamage(this, this.hang.dps * 0.25, '#ba68c8');
      }
      if (this.hang.t <= 0) this.hang = null;
    }

    this.x += this.kbx * dt;
    this.y += this.kby * dt;
    this.kbx *= Math.pow(0.0001, dt);
    this.kby *= Math.pow(0.0001, dt);
    world.clampToArena(this);
    world.collideObstacles(this);

    const p = world.player;
    const dx = p.x - this.x, dy = p.y - this.y;
    const dist = Math.hypot(dx, dy) || 1;
    const ang = Math.atan2(dy, dx);
    this.cd = Math.max(0, this.cd - dt);
    this.t += dt;
    this.ai(dt, world, p, dist, ang);
  }

  ai(dt, world, p, dist, ang) {
    const t = this.type;
    switch (t.ai) {
      case 'melee': {
        if (this.state === 'windup') {
          if (this.t >= t.windup) {
            this.state = 'idle'; this.t = 0; this.cd = t.cd;
            const d = Math.hypot(p.x - this.x, p.y - this.y);
            if (d < t.range + p.r + 12) {
              world.damagePlayer(this.dmg);
            }
            world.slashFx(this.x + Math.cos(ang) * 30, this.y + Math.sin(ang) * 30);
          }
        } else {
          if (dist > t.range * 0.8) this.moveToward(world, ang, dt);
          if (dist < t.range + p.r && this.cd <= 0) {
            this.state = 'windup'; this.t = 0;
          }
        }
        break;
      }
      case 'ranged': {
        if (dist < t.minRange) this.moveToward(world, ang + Math.PI, dt);
        else if (dist > t.maxRange) this.moveToward(world, ang, dt);
        else this.strafe(world, ang, dt);
        if (this.cd <= 0 && dist < t.maxRange + 60) {
          this.cd = t.cd;
          world.spawnProj({
            x: this.x, y: this.y,
            vx: Math.cos(ang) * t.projSpeed, vy: Math.sin(ang) * t.projSpeed,
            r: 7, dmg: this.dmg, friendly: false, color: 0x7fb0d8, life: 2.2
          });
          world.sfx('shoot');
        }
        break;
      }
      case 'caster': {
        if (this.state === 'cast') {
          if (this.t >= 0.5) {
            this.state = 'idle'; this.t = 0; this.cd = t.cd;
            for (let i = 0; i < t.burst; i++) {
              const a = this.t * 2 + (i / t.burst) * t.burstSpread;
              world.spawnProj({
                x: this.x, y: this.y,
                vx: Math.cos(a) * t.projSpeed, vy: Math.sin(a) * t.projSpeed,
                r: 6, dmg: this.dmg, friendly: false, color: 0x9a7fd0, life: 2.4
              });
            }
            world.sfx('cast');
          }
        } else {
          if (dist > 420) this.moveToward(world, ang, dt);
          else if (dist < 240) this.moveToward(world, ang + Math.PI, dt);
          if (this.cd <= 0) { this.state = 'cast'; this.t = 0; }
        }
        break;
      }
      case 'charge': {
        if (this.state === 'windup') {
          if (this.t >= t.windup) {
            this.state = 'charging'; this.t = 0;
            this.chargeAng = Math.atan2(p.y - this.y, p.x - this.x);
            world.sfx('dash');
          }
        } else if (this.state === 'charging') {
          const oldx = this.x, oldy = this.y;
          this.x += Math.cos(this.chargeAng) * t.chargeSpeed * dt;
          this.y += Math.sin(this.chargeAng) * t.chargeSpeed * dt;
          world.clampToArena(this);
          if (world.hitsObstacle(this.x, this.y, this.r)) {
            this.x = oldx; this.y = oldy;
            this.state = 'idle'; this.t = 0; this.cd = t.cd;
            world.shake(0.15, 0.004);
          }
          if (Math.hypot(p.x - this.x, p.y - this.y) < this.r + p.r + 4) {
            world.damagePlayer(this.dmg);
            world.knockback(p, this.chargeAng, 500);
            this.state = 'idle'; this.t = 0; this.cd = t.cd;
          }
          if (this.t >= t.chargeDur) { this.state = 'idle'; this.t = 0; this.cd = t.cd; }
        } else {
          if (dist > 300) this.moveToward(world, ang, dt);
          if (dist < 340 && dist > 90 && this.cd <= 0) { this.state = 'windup'; this.t = 0; }
        }
        break;
      }
      case 'bomber': {
        this.moveToward(world, ang, dt);
        if (dist < 34) {
          world.explode(this.x, this.y, t.blastR, this.dmg, 0xffaa55);
          world.damagePlayer(this.dmg);
          this.kill(world, false);
        }
        break;
      }
      case 'brute': {
        if (this.state === 'windup') {
          if (this.t >= t.windup) {
            this.state = 'idle'; this.t = 0; this.cd = t.cd;
            world.explode(this.x + Math.cos(ang) * 40, this.y + Math.sin(ang) * 40, t.slamR, this.dmg, 0xff7744);
            if (Math.hypot(p.x - this.x, p.y - this.y) < t.slamR) {
              world.damagePlayer(this.dmg);
              world.knockback(p, ang, 420);
            }
            world.shake(0.25, 0.006);
          }
        } else {
          if (dist > t.slamR * 0.7) this.moveToward(world, ang, dt);
          if (dist < t.slamR + p.r && this.cd <= 0) { this.state = 'windup'; this.t = 0; }
        }
        break;
      }
      case 'boss': this.bossAI(dt, world, p, dist, ang); break;
      default: break;
    }
  }

  moveToward(world, ang, dt) {
    const s = this.effSpeed;
    this.x += Math.cos(ang) * s * dt;
    this.y += Math.sin(ang) * s * dt;
  }

  strafe(world, ang, dt) {
    const s = this.effSpeed * 0.6;
    const perp = ang + Math.PI / 2 * (this.dir > Math.PI ? 1 : -1);
    this.x += Math.cos(perp) * s * dt;
    this.y += Math.sin(perp) * s * dt;
  }

  separate(world) {
    for (const o of world.enemies) {
      if (o === this || !o.alive) continue;
      const dx = this.x - o.x, dy = this.y - o.y;
      const d = Math.hypot(dx, dy);
      const min = this.r + o.r;
      if (d > 0 && d < min) {
        const push = (min - d) / d * 0.5;
        this.x += dx * push;
        this.y += dy * push;
      }
    }
  }

  applyProcFromWorld(kind) {}

  damage(amount, world) {
    this.hp -= amount;
    this.flashT = 0.1;
    if (this.hp <= 0 && this.alive) {
      this.kill(world, true);
    }
  }

  kill(world, drops) {
    this.alive = false;
    world.onEnemyDeath(this, drops);
  }
}

export class Boss extends Enemy {
  constructor(bossId, x, y, biomeIndex) {
    const scale = { tartarus: 0, asphodel: 1, elysium: 2, styx: 3 };
    super('shade', x, y, 0, 0, false);
    const def = BOSSES[bossId];
    this.bossId = bossId;
    this.def = def;
    this.id = nextId++;
    this.typeId = 'boss_' + bossId;
    this.type = { ai: 'boss', r: def.r, color: 0xff5577, name: def.name };
    this.x = x; this.y = y;
    this.r = def.r;
    this.maxhp = Math.round(def.hp * (1 + 0.08 * (scale[biomeIndex] || 0)));
    this.hp = this.maxhp;
    this.dmg = def.dmg;
    this.speed = def.speed;
    this.gold = def.gold;
    this.dark = def.dark;
    this.alive = true;
    this.boss = true;
    this.elite = false;
    this.phase = 1;
    this.attack = null;
    this.at = 0;
    this.step = 0;
    this.combo = 0;
    this.shieldUp = 0;
    this.invisible = 0;
  }

  bossAI(dt, world, p, dist, ang) {
    this.at += dt;
    if (this.phase === 1 && this.hp < this.maxhp * 0.5) {
      this.phase = 2;
      world.sfx('boss');
      world.floatText(this.x, this.y - 60, 'ENRAGED!', '#ff5577', 24);
      world.shake(0.5, 0.012);
    }
    const spd = this.phase === 2 ? 0.72 : 1;

    if (this.shieldUp > 0) this.shieldUp -= dt;
    if (this.invisible > 0) {
      this.invisible -= dt;
      if (this.invisible <= 0) {
        const a = Math.atan2(p.y - this.y, p.x - this.x);
        if (Math.hypot(p.x - this.x, p.y - this.y) < 110) world.damagePlayer(this.dmg);
        world.slashFx(this.x, this.y);
        world.sfx('boom');
      }
      return;
    }

    if (!this.attack) {
      this.moveToward(world, ang, dt * 0.8);
      if (this.at >= this.idleTime * spd) {
        this.attack = this.pickAttack(world);
        this.at = 0;
        this.step = 0;
      }
      return;
    }

    switch (this.bossId) {
      case 'megaera': this.megaeraAI(world, p, dist, ang, dt, spd); break;
      case 'hydra': this.hydraAI(world, p, dist, ang, dt, spd); break;
      case 'theseus': this.theseusAI(world, p, dist, ang, dt, spd); break;
      case 'asterius': this.asteriusAI(world, p, dist, ang, dt, spd); break;
      case 'hades': this.hadesAI(world, p, dist, ang, dt, spd); break;
    }
  }

  pickAttack(world) {
    const roll = Math.random();
    switch (this.bossId) {
      case 'megaera': return roll < 0.35 ? 'fan' : roll < 0.65 ? 'dash' : roll < 0.85 ? 'summon' : 'nova';
      case 'hydra': return roll < 0.45 ? 'spit' : roll < 0.8 ? 'heads' : 'pools';
      case 'theseus': return roll < 0.4 ? 'thrust' : roll < 0.75 ? 'throw' : 'shield';
      case 'asterius': return roll < 0.55 ? 'charge' : 'leap';
      case 'hades': return roll < 0.35 ? 'bident' : roll < 0.6 ? 'spin' : roll < 0.8 ? 'summon' : 'vanish';
      default: return 'fan';
    }
  }

  get idleTime() {
    return this.bossId === 'hydra' ? 1.6 : 1.1;
  }

  finish() {
    this.attack = null;
    this.at = 0;
    this.cd = 0.4;
  }

  megaeraAI(world, p, dist, ang, dt, spd) {
    const shots = this.phase === 2 ? 7 : 5;
    if (this.attack === 'fan') {
      if (this.step === 0) { this.telegraphT = 0.5; this.step = 1; }
      if (this.at >= 0.5 && this.step === 1) {
        this.step = 2;
        for (let i = 0; i < shots; i++) {
          const a = ang + (i - (shots - 1) / 2) * 0.28;
          world.spawnProj({ x: this.x, y: this.y, vx: Math.cos(a) * 340, vy: Math.sin(a) * 340, r: 8, dmg: this.dmg, friendly: false, color: 0xff5577, life: 2.5 });
        }
        world.sfx('shoot');
      }
      if (this.at >= 0.9) this.finish();
    } else if (this.attack === 'dash') {
      if (this.step === 0) { this.telegraphT = 0.4; this.step = 1; }
      if (this.step === 1 && this.at >= 0.4) {
        this.step = 2;
        this.dashAng = Math.atan2(p.y - this.y, p.x - this.x);
        world.sfx('dash');
      }
      if (this.step === 2) {
        this.x += Math.cos(this.dashAng) * 640 * dt;
        this.y += Math.sin(this.dashAng) * 640 * dt;
        world.clampToArena(this);
        if (Math.hypot(p.x - this.x, p.y - this.y) < this.r + p.r + 4) {
          world.damagePlayer(this.dmg);
          world.knockback(p, this.dashAng, 380);
        }
        if (this.at >= 0.75) { this.step = 3; }
      }
      if (this.step === 3) {
        this.combo++;
        if (this.combo < 3) { this.attack = 'dash'; this.at = 0; this.step = 0; }
        else { this.combo = 0; this.finish(); }
      }
    } else if (this.attack === 'summon') {
      if (this.step === 0) {
        this.step = 1;
        const minions = world.enemies.filter(e => e.alive && !e.boss).length;
        if (minions < 4) {
          for (let i = 0; i < 2 + this.phase; i++) {
            const a = Math.random() * Math.PI * 2;
            world.spawnEnemy('shade', this.x + Math.cos(a) * 80, this.y + Math.sin(a) * 80, false);
          }
        }
        world.sfx('cast');
      }
      if (this.at >= 0.8) this.finish();
    } else if (this.attack === 'nova') {
      if (this.step === 0) { this.telegraphT = 0.7; this.step = 1; }
      if (this.at >= 0.7 && this.step === 1) {
        this.step = 2;
        const n = this.phase === 2 ? 14 : 10;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2 + this.at;
          world.spawnProj({ x: this.x, y: this.y, vx: Math.cos(a) * 260, vy: Math.sin(a) * 260, r: 8, dmg: this.dmg * 0.8, friendly: false, color: 0xff88aa, life: 3 });
        }
        world.sfx('boom');
      }
      if (this.at >= 1.1) this.finish();
    }
  }

  hydraAI(world, p, dist, ang, dt, spd) {
    if (this.attack === 'spit') {
      if (this.step === 0) { this.step = 1; this.spitCount = 0; }
      if (this.at >= this.spitCount * 0.5 + 0.4 && this.spitCount < (this.phase === 2 ? 4 : 3)) {
        this.spitCount++;
        for (let i = -1; i <= 1; i++) {
          const a = ang + i * 0.3;
          world.spawnProj({
            x: this.x, y: this.y, vx: Math.cos(a) * 300, vy: Math.sin(a) * 300,
            r: 10, dmg: this.dmg, friendly: false, color: 0xd94f2a, life: 2.5, splash: 70, splashDmg: this.dmg * 0.6
          });
        }
        world.sfx('shoot');
      }
      if (this.spitCount >= (this.phase === 2 ? 4 : 3) && this.at >= this.spitCount * 0.5 + 0.6) this.finish();
    } else if (this.attack === 'heads') {
      if (this.step === 0) {
        this.step = 1;
        const heads = world.enemies.filter(e => e.alive && e.typeId === 'skull').length;
        for (let i = heads; i < 3; i++) {
          const a = Math.random() * Math.PI * 2;
          world.spawnEnemy('skull', this.x + Math.cos(a) * 100, this.y + Math.sin(a) * 100, false);
        }
        world.sfx('cast');
      }
      if (this.at >= 0.8) this.finish();
    } else if (this.attack === 'pools') {
      if (this.step === 0) {
        this.step = 1;
        for (let i = 0; i < (this.phase === 2 ? 4 : 3); i++) {
          const a = Math.random() * Math.PI * 2;
          const d = 120 + Math.random() * 300;
          world.spawnHazard(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, 70, this.dmg * 0.35, 6, 0xd94f2a);
        }
        world.sfx('boom');
      }
      if (this.at >= 0.6) this.finish();
    }
  }

  theseusAI(world, p, dist, ang, dt, spd) {
    if (this.attack === 'thrust') {
      if (this.step === 0) { this.step = 1; this.telegraphT = 0.45; }
      if (this.step === 1 && this.at >= 0.45) {
        this.step = 2;
        this.dashAng = ang;
        world.sfx('dash');
      }
      if (this.step === 2) {
        this.x += Math.cos(this.dashAng) * 560 * dt;
        this.y += Math.sin(this.dashAng) * 560 * dt;
        world.clampToArena(this);
        if (Math.hypot(p.x - this.x, p.y - this.y) < this.r + p.r + 26 && !this.thrustHit) {
          this.thrustHit = true;
          world.damagePlayer(this.dmg);
          world.knockback(p, this.dashAng, 300);
        }
        if (this.at >= 0.85) { this.thrustHit = false; this.finish(); }
      }
    } else if (this.attack === 'throw') {
      if (this.step === 0) { this.step = 1; this.telegraphT = 0.5; }
      if (this.at >= 0.5 && this.step === 1) {
        this.step = 2;
        const count = this.phase === 2 ? 3 : 2;
        for (let i = 0; i < count; i++) {
          const a = ang + (i - (count - 1) / 2) * 0.22;
          world.spawnProj({ x: this.x, y: this.y, vx: Math.cos(a) * 430, vy: Math.sin(a) * 430, r: 9, dmg: this.dmg, friendly: false, color: 0xffd59f, life: 3, homing: 1.4 });
        }
        world.sfx('shoot');
      }
      if (this.at >= 1.0) this.finish();
    } else if (this.attack === 'shield') {
      if (this.step === 0) { this.step = 1; this.shieldUp = 1.8; }
      if (this.at >= 1.8) this.finish();
    }
  }

  asteriusAI(world, p, dist, ang, dt, spd) {
    if (this.attack === 'charge') {
      if (this.step === 0) { this.step = 1; this.telegraphT = 0.6; }
      if (this.step === 1 && this.at >= 0.6) {
        this.step = 2;
        this.dashAng = Math.atan2(p.y - this.y, p.x - this.x);
        world.sfx('boss');
      }
      if (this.step === 2) {
        this.x += Math.cos(this.dashAng) * 700 * dt;
        this.y += Math.sin(this.dashAng) * 700 * dt;
        world.clampToArena(this);
        if (Math.hypot(p.x - this.x, p.y - this.y) < this.r + p.r + 4) {
          world.damagePlayer(this.dmg);
          world.knockback(p, this.dashAng, 560);
          this.finish();
        }
        if (this.at >= 1.1) this.finish();
      }
    } else if (this.attack === 'leap') {
      if (this.step === 0) { this.step = 1; this.leapTarget = { x: p.x, y: p.y }; this.telegraphT = 0.5; }
      if (this.step === 1 && this.at >= 0.5) {
        this.step = 2;
        world.sfx('boom');
        world.explode(p.x, p.y, 130, this.dmg, 0xb04a4a);
        if (Math.hypot(p.x - this.x, p.y - this.y) < 130 + p.r) world.damagePlayer(this.dmg);
        this.x = this.leapTarget.x;
        this.y = this.leapTarget.y;
        world.clampToArena(this);
        world.shake(0.3, 0.008);
      }
      if (this.at >= 0.9) this.finish();
    }
  }

  hadesAI(world, p, dist, ang, dt, spd) {
    if (this.attack === 'bident') {
      if (this.step === 0) { this.step = 1; this.telegraphT = 0.45; }
      if (this.at >= 0.45 && this.step === 1) {
        this.step = 2;
        const count = this.phase === 2 ? 5 : 3;
        for (let i = 0; i < count; i++) {
          const a = ang + (i - (count - 1) / 2) * 0.2;
          world.spawnProj({ x: this.x, y: this.y, vx: Math.cos(a) * 470, vy: Math.sin(a) * 470, r: 8, dmg: this.dmg, friendly: false, color: 0xd8d8d8, life: 3, homing: 1.2 });
        }
        world.sfx('shoot');
      }
      if (this.phase === 2 && this.step === 2 && this.at >= 0.9) {
        this.step = 3;
        for (let i = 0; i < 5; i++) {
          const a = ang + (i - 2) * 0.2;
          world.spawnProj({ x: this.x, y: this.y, vx: Math.cos(a) * 470, vy: Math.sin(a) * 470, r: 8, dmg: this.dmg, friendly: false, color: 0xd8d8d8, life: 3, homing: 1.2 });
        }
        world.sfx('shoot');
      }
      if (this.at >= (this.phase === 2 ? 1.3 : 0.9)) this.finish();
    } else if (this.attack === 'spin') {
      if (this.step === 0) { this.step = 1; this.telegraphT = 0.5; }
      if (this.step === 1 && this.at >= 0.5) {
        this.step = 2;
        this.waves = this.phase === 2 ? 3 : 2;
        this.waveT = 0;
      }
      if (this.step === 2) {
        this.waveT -= dt;
        if (this.waveT <= 0 && this.waves > 0) {
          this.waves--;
          this.waveT = 0.45;
          const n = 10;
          const off = this.at * 2;
          for (let i = 0; i < n; i++) {
            const a = (i / n) * Math.PI * 2 + off;
            world.spawnProj({ x: this.x, y: this.y, vx: Math.cos(a) * 280, vy: Math.sin(a) * 280, r: 8, dmg: this.dmg * 0.75, friendly: false, color: 0xffffff, life: 3 });
          }
          world.sfx('boom');
        }
        if (this.waves <= 0) this.finish();
      }
    } else if (this.attack === 'summon') {
      if (this.step === 0) {
        this.step = 1;
        const minions = world.enemies.filter(e => e.alive && !e.boss).length;
        if (minions < 3) {
          for (let i = 0; i < 2; i++) {
            const a = Math.random() * Math.PI * 2;
            world.spawnEnemy('shade', this.x + Math.cos(a) * 90, this.y + Math.sin(a) * 90, false);
          }
        }
        world.sfx('cast');
      }
      if (this.at >= 0.7) this.finish();
    } else if (this.attack === 'vanish') {
      if (this.step === 0) {
        this.step = 1;
        this.invisible = 0.9;
        const a = Math.random() * Math.PI * 2;
        this.x = p.x + Math.cos(a) * 70;
        this.y = p.y + Math.sin(a) * 70;
        world.clampToArena(this);
      }
      if (this.at >= 1.1) this.finish();
    }
  }
}
