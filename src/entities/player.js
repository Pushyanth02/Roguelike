import { WEAPONS } from '../data/weapons.js';
import { CONFIG } from '../config.js';
import { outDmg, procOnHit, incomingDamage } from '../systems/combat.js';

export class Player {
  constructor(weaponId, meta) {
    this.weapon = WEAPONS[weaponId] || WEAPONS.blade;
    this.weaponId = this.weapon.id;
    this.x = 0; this.y = 0;
    this.r = CONFIG.player.r;
    this.aim = 0;
    this.vx = 0; this.vy = 0;
    this.alive = true;
    this.facing = 1;

    this.hammer = { atkDmg: 0, spDmg: 0, atkSpeed: 0, atkRange: 0, comboBonus: 0, pierce: 0, knock: 0, dashCd: 1 };
    this.hammerList = [];
    this.boons = { attack: null, special: null, cast: null, dash: null };
    this.passives = {};
    this.mirror = {};
    this.keepsake = null;
    this.bossDmgBonus = 1;
    this.hunterStacks = 0;
    this.hunterT = 0;
    this.dashCritT = 0;

    this.maxhp = CONFIG.player.baseHp;
    this.hp = this.maxhp;
    this.defiance = 0;

    this.speed = CONFIG.player.speed;
    this.dashMax = CONFIG.player.baseDashCharges;
    this.dashCharges = this.dashMax;
    this.dashCd = 0;
    this.dashT = 0;
    this.dashVx = 0; this.dashVy = 0;
    this.iframe = 0;

    this.atkCd = 0;
    this.comboIdx = 0;
    this.comboT = 0;
    this.charging = false;
    this.chargeT = 0;
    this.swing = null;
    this.rush = null;
    this.spin = null;
    this.regenBuffer = 0;

    this.stonesMax = CONFIG.player.baseStones;
    this.stones = this.stonesMax;
    this.castCd = 0;
    this.acornUsed = false;
  }

  get dashesLeft() { return this.dashCharges; }

  applyMirror(mirrorMods) {
    this.mirror = mirrorMods;
    this.maxhp = CONFIG.player.baseHp + (mirrorMods.maxHp || 0) + (this.passives.aphP ? this.passives.aphP : 0);
    this.hp = this.maxhp;
    this.defiance = mirrorMods.defiance || 0;
    this.dashMax = CONFIG.player.baseDashCharges + (mirrorMods.dashCharges || 0);
    this.dashCharges = this.dashMax;
  }

  applyKeepsake(id) {
    this.keepsake = id;
    if (id === 'sigil') {
      this.stonesMax += 1;
      this.stones = this.stonesMax;
    }
  }

  applyPassive(boonId, rarity, value) {
    if (boonId === 'aphP') {
      this.passives.aphP = (this.passives.aphP || 0) + Math.round(value);
      this.maxhp += Math.round(value);
      this.hp = Math.min(this.maxhp, this.hp + Math.round(value));
    } else {
      this.passives[boonId] = value;
    }
  }

  applyHammer(h) {
    this.hammerList.push(h);
    h.apply(this);
  }

  atkCooldown() {
    const w = this.weapon;
    return w.atk.cd / (1 + (this.hammer.atkSpeed || 0));
  }

  atkRange() {
    return this.weapon.atk.range * (1 + (this.hammer.atkRange || 0));
  }

  atkDamage() {
    return this.weapon.atk.dmg;
  }

  update(dt, input, world) {
    if (!this.alive) return;
    this.iframe = Math.max(0, this.iframe - dt);
    this.atkCd = Math.max(0, this.atkCd - dt);
    this.castCd = Math.max(0, this.castCd - dt);
    this.dashCd = Math.max(0, this.dashCd - dt);
    this.comboT = Math.max(0, this.comboT - dt);
    this.dashCritT = Math.max(0, this.dashCritT - dt);
    if (this.hunterT > 0) {
      this.hunterT -= dt;
      if (this.hunterT <= 0) this.hunterStacks = 0;
    }
    if (this.dashCd <= 0 && this.dashCharges < this.dashMax) {
      this.dashCharges++;
      this.dashCd = CONFIG.player.dashCd * this.hammer.dashCd;
    }

    this.aim = Math.atan2(input.aimY - this.y, input.aimX - this.x);
    if (Math.abs(Math.cos(this.aim)) > 0.2) this.facing = Math.cos(this.aim) > 0 ? 1 : -1;

    let mx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    let my = (input.down ? 1 : 0) - (input.up ? 1 : 0);
    const len = Math.hypot(mx, my);
    if (len > 0) { mx /= len; my /= len; }

    if (this.rush) {
      this.rush.t -= dt;
      this.vx = this.rush.vx;
      this.vy = this.rush.vy;
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      world.addParticles(this.x, this.y, this.weapon.color, 1, { life: 0.3, size: 3, spread: 20 });
      if (this.rush.deflect) world.deflectAround(this.x, this.y, this.r + 26);
      world.rushHits(this.rush, this);
      if (this.rush.t <= 0) {
        if (this.rush.finisher) {
          this.startSwing(this.rush.finisher, 'special');
        }
        this.rush = null;
        this.atkCd = 0.1;
      }
    } else if (this.dashT > 0) {
      this.dashT -= dt;
      this.x += this.dashVx * dt;
      this.y += this.dashVy * dt;
      world.addParticles(this.x, this.y, 0x9fd8ff, 1, { life: 0.25, size: 3, spread: 10 });
      world.deflectAround(this.x, this.y, this.r + 20);
      this.vx = 0; this.vy = 0;
    } else {
      const slow = this.charging ? 0.55 : 1;
      this.vx = mx * this.speed * slow;
      this.vy = my * this.speed * slow;
      this.x += this.vx * dt;
      this.y += this.vy * dt;
    }

    world.clampToArena(this);
    world.collideObstacles(this);

    if (this.swing) {
      this.swing.t += dt;
      this.checkSwingHits(world);
      if (this.swing.t >= this.swing.dur) this.swing = null;
    }

    if (this.spin) {
      this.spin.t -= dt;
      if (this.spin.t <= 0 && !this.spin.fired) {
        this.spin.fired = true;
        this.doSpinDamage(world);
        this.spin = null;
      }
    }

    if (this.charging) {
      this.chargeT = Math.min(this.weapon.atk.charge, this.chargeT + dt);
      if (!input.attackHeld) this.releaseShot(world);
    }

    if (input.attackPressed && this.atkCd <= 0 && !this.charging && !this.rush) this.tryAttack(world);
    if (input.specialPressed && this.atkCd <= 0 && !this.rush && !this.spin) this.trySpecial(world);
    if (input.castPressed) this.tryCast(world);
    if (input.dashPressed) this.tryDash(mx, my, world);
  }

  tryAttack(world) {
    const w = this.weapon;
    if (w.atk.kind === 'shot') {
      this.charging = true;
      this.chargeT = 0;
      return;
    }
    this.comboIdx = this.comboT > 0 ? (this.comboIdx + 1) % w.atk.combo : 0;
    this.comboT = w.atk.cd * 1.6;
    const swing = {
      arc: w.atk.arc,
      range: this.atkRange(),
      dmg: w.atk.dmg,
      kind: 'attack',
      knock: w.atk.knock || 0
    };
    if (w.atk.combo && this.comboIdx === w.atk.combo - 1) {
      swing.dmg *= 1 + w.atk.comboBonus + (this.hammer.comboBonus || 0);
      swing.arc = w.atk.comboArc || swing.arc;
      world.sfx('swingBig');
    } else {
      world.sfx('swing');
    }
    this.startSwing(swing, 'attack');
  }

  startSwing(swing, kind) {
    this.swing = Object.assign({
      t: 0,
      dur: this.weapon.atk.swingDur || 0.14,
      angle: this.aim,
      hitIds: new Set()
    }, swing);
    this.swing.kind = kind;
    if (kind === 'special') this.atkCd = this.weapon.sp.cd;
    else this.atkCd = this.atkCooldown();
  }

  checkSwingHits(world) {
    const s = this.swing;
    for (const e of world.enemies) {
      if (!e.alive || s.hitIds.has(e.id)) continue;
      const d = Math.hypot(e.x - this.x, e.y - this.y);
      if (d > s.range + e.r) continue;
      const ang = Math.atan2(e.y - this.y, e.x - this.x);
      let diff = Math.abs(((ang - s.angle) + Math.PI * 3) % (Math.PI * 2) - Math.PI);
      if (diff > s.arc / 2) continue;
      s.hitIds.add(e.id);
      this.hitEnemy(world, e, s.dmg, s.kind, { knock: s.knock, baseDmg: s.dmg });
    }
  }

  releaseShot(world) {
    const w = this.weapon;
    this.charging = false;
    const pow = this.chargeT / w.atk.charge;
    const full = pow >= 1;
    const dmg = w.atk.dmg + (w.atk.maxDmg - w.atk.dmg) * pow;
    world.spawnProj({
      x: this.x + Math.cos(this.aim) * 20,
      y: this.y + Math.sin(this.aim) * 20,
      vx: Math.cos(this.aim) * (w.atk.speed + (w.atk.speedMax - w.atk.speed) * pow),
      vy: Math.sin(this.aim) * (w.atk.speed + (w.atk.speedMax - w.atk.speed) * pow),
      r: w.atk.r, dmg, friendly: true, kind: 'attack', baseDmg: w.atk.dmg,
      color: full ? 0xffe08a : 0x9fe6b8, pierce: this.hammer.pierce || 0, life: 1.4
    });
    world.sfx('shoot');
    this.atkCd = w.atk.cd;
  }

  trySpecial(world) {
    const w = this.weapon;
    const sp = w.sp;
    if (sp.kind === 'melee') {
      world.sfx('dash');
      this.rush = {
        t: 0.16, vx: Math.cos(this.aim) * sp.dash * 3.2, vy: Math.sin(this.aim) * sp.dash * 3.2,
        dmg: sp.dmg, kind: 'special', hitIds: new Set(), knock: 200, deflect: false
      };
      this.atkCd = sp.cd;
    } else if (sp.kind === 'volley') {
      for (let i = 0; i < sp.count; i++) {
        const a = this.aim + (i - (sp.count - 1) / 2) * (sp.spread / sp.count);
        world.spawnProj({
          x: this.x + Math.cos(a) * 20, y: this.y + Math.sin(a) * 20,
          vx: Math.cos(a) * sp.speed, vy: Math.sin(a) * sp.speed,
          r: sp.r, dmg: sp.dmg, friendly: true, kind: 'special', baseDmg: sp.dmg,
          color: 0x9fe6b8, pierce: this.hammer.pierce || 0, life: 1.2
        });
      }
      world.sfx('shoot');
      this.atkCd = sp.cd;
    } else if (sp.kind === 'rush') {
      world.sfx('dash');
      this.rush = {
        t: sp.dur, vx: Math.cos(this.aim) * sp.speed, vy: Math.sin(this.aim) * sp.speed,
        dmg: sp.dmg, kind: 'special', hitIds: new Set(), knock: 380 + (this.hammer.knock || 0),
        deflect: sp.deflect
      };
      this.iframe = Math.max(this.iframe, sp.dur + 0.05);
      this.atkCd = sp.cd;
    } else if (sp.kind === 'spin') {
      world.sfx('swingBig');
      this.spin = { t: sp.windup, radius: sp.radius, dmg: sp.dmg, hitIds: new Set(), fired: false };
      this.atkCd = sp.cd;
    } else if (sp.kind === 'dashpunch') {
      world.sfx('dash');
      this.rush = {
        t: sp.dur, vx: Math.cos(this.aim) * (sp.dash / sp.dur), vy: Math.sin(this.aim) * (sp.dash / sp.dur),
        dmg: sp.dmg, kind: 'special', hitIds: new Set(), knock: 260, deflect: false,
        finisher: { arc: sp.arc, range: sp.range, dmg: sp.dmg * 0.8, knock: 120 }
      };
      this.iframe = Math.max(this.iframe, sp.dur);
      this.atkCd = sp.cd;
    }
  }

  doSpinDamage(world) {
    const sp = this.spin;
    for (const e of world.enemies) {
      if (!e.alive || sp.hitIds.has(e.id)) continue;
      const d = Math.hypot(e.x - this.x, e.y - this.y);
      if (d <= sp.radius + e.r) {
        sp.hitIds.add(e.id);
        this.hitEnemy(world, e, sp.dmg, 'special', { knock: 180, baseDmg: sp.dmg });
      }
    }
  }

  tryCast(world) {
    if (this.stones <= 0 || this.castCd > 0) return;
    this.stones--;
    this.castCd = CONFIG.player.castCd;
    world.spawnProj({
      x: this.x + Math.cos(this.aim) * 18, y: this.y + Math.sin(this.aim) * 18,
      vx: Math.cos(this.aim) * 640, vy: Math.sin(this.aim) * 640,
      r: 9, dmg: CONFIG.player.castDmg, friendly: true, kind: 'cast',
      baseDmg: CONFIG.player.castDmg, color: 0xff6b8a, stone: true, life: 1.6
    });
    world.sfx('cast');
  }

  tryDash(mx, my, world) {
    if (this.dashCharges <= 0) return;
    let dx = mx, dy = my;
    if (dx === 0 && dy === 0) { dx = Math.cos(this.aim); dy = Math.sin(this.aim); }
    const l = Math.hypot(dx, dy);
    dx /= l; dy /= l;
    this.dashCharges--;
    if (this.dashCd <= 0) this.dashCd = CONFIG.player.dashCd * this.hammer.dashCd;
    this.dashT = CONFIG.player.dashDur;
    this.dashVx = dx * CONFIG.player.dashSpeed;
    this.dashVy = dy * CONFIG.player.dashSpeed;
    this.iframe = Math.max(this.iframe, CONFIG.player.dashDur + 0.08);
    this.dashCritT = 2;
    world.sfx('dash');
    world.onDash(this);
  }

  hitEnemy(world, e, dmg, kind, opts = {}) {
    const { dmg: final, crit } = outDmg(dmg, kind, this, world.rng, e);
    const events = procOnHit(e, kind, this, {
      baseDmg: opts.baseDmg || dmg,
      dmg: final
    });
    world.damageEnemy(e, final, { crit, kind, kbAngle: opts.knockAngle !== undefined ? opts.knockAngle : Math.atan2(e.y - this.y, e.x - this.x) });
    for (const ev of events) world.applyProc(e, ev, this, kind);
    if (opts.knock && e.alive) world.knockback(e, Math.atan2(e.y - this.y, e.x - this.x), opts.knock);
  }

  takeDamage(world, dmg) {
    if (!this.alive || this.iframe > 0 || this.dashT > 0) return false;
    if (this.rush && this.rush.deflect) return false;
    const final = incomingDamage(dmg, this);
    this.hp -= final;
    this.iframe = CONFIG.player.iframeHit;
    world.sfx('hurt');
    world.shake(0.2, 0.008);
    world.floatText(this.x, this.y - 24, `-${final}`, '#ff6b6b', 18);
    world.addParticles(this.x, this.y, 0xff5555, 10, { life: 0.4, size: 3, speed: 120 });
    if (this.hp <= 0) {
      if (this.keepsake === 'acorn' && !this.acornUsed) {
        this.acornUsed = true;
        this.hp = 1;
        world.floatText(this.x, this.y - 40, 'Acorn saves you!', '#a5d6a7', 16);
      } else if (this.defiance > 0) {
        this.defiance--;
        this.hp = Math.round(this.maxhp * 0.5);
        world.floatText(this.x, this.y - 40, 'DEATH DEFIANCE!', '#ffd54f', 20);
        world.flash(0xffd54f, 0.25);
      } else {
        this.hp = 0;
        this.alive = false;
        world.onPlayerDeath();
      }
    }
    return true;
  }

  heal(amount) {
    this.hp = Math.min(this.maxhp, this.hp + amount);
  }
}
