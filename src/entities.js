import * as THREE from '../vendor/three.module.js';
import { TAU, clamp, rand, choice, angleOf, angleDelta, damp } from './util.js';
import { createPlayerMesh, createThrallMesh, createAcolyteMesh, createMonkMesh, createBossMesh, createWidowMesh, createZealotMesh, createTotemMesh, createArcherMesh, createMirrorMesh, PALETTE } from './world.js';

const BOUND = 13.4;

export const WEAPONS = {
  greatsword: {
    id: 'greatsword', name: '裂钟巨剑', glyph: '剑', desc: '均衡三段，第三段击退',
    dmg: [19, 22, 34], dur: [0.28, 0.28, 0.40], range: [2.5, 2.5, 3.2], arc: [1.0, 1.0, 1.5],
    lunge: [1.6, 1.6, 2.2], color: 0xcfc6b4, edge: 0xffb060,
  },
  dual: {
    id: 'dual', name: '双刃', glyph: '双', desc: '高速低伤，宽幅二连',
    dmg: [10, 11, 18], dur: [0.18, 0.18, 0.26], range: [2.2, 2.2, 2.6], arc: [1.2, 1.2, 1.6],
    lunge: [1.2, 1.2, 1.6], color: 0xe8c87a, edge: 0xffe2a0,
  },
  crossbow: {
    id: 'crossbow', name: '手弩', glyph: '弩', desc: '远程射击，第三段三连发',
    dmg: [18, 18, 26], dur: [0.30, 0.30, 0.42], ranged: true, speed: 22, color: 0x9a7b45,
  },
  staff: {
    id: 'staff', name: '法杖', glyph: '杖', desc: '远程元素弹，命中爆炸',
    dmg: [16, 16, 30], dur: [0.34, 0.34, 0.46], ranged: true, speed: 16, explode: 2.2, color: 0x6fd2ff,
  },
  mace: {
    id: 'mace', name: '链锤', glyph: '锤', desc: '大范围重击，强击退',
    dmg: [26, 28, 42], dur: [0.40, 0.40, 0.56], range: [3.0, 3.0, 3.8], arc: [2.2, 2.2, 2.8],
    lunge: [1.0, 1.0, 1.2], color: 0x8a8a96, edge: 0xffd27a,
  },
};

export class Player {
  constructor(game, pos) {
    this.game = game;
    this.mesh = createPlayerMesh();
    game.scene.add(this.mesh);
    this.pos = pos.clone();
    this.vel = new THREE.Vector3();
    this.radius = 0.38;
    this.maxHp = 100;
    this.hp = 100;
    this.ember = 0;
    this.gold = 0;
    this.speed = 5.2;
    this.accel = 42;
    this.decel = 58;
    this.facing = 0;
    this.aim = new THREE.Vector3(0, 0, 1);
    this.affixes = new Set();
    this.affixIdList = [];
    this.stats = { damage: 1, crit: 0.05, critMult: 1.5, cooldown: 1, move: 1, lifesteal: 0, armor: 0, greed: 0, resist: 0, dashCd: 0 };
    this.comboHits = 0;
    this.comboTimer = 0;
    this.huntTime = 0;
    this.debt = 0;
    this.overchargeReady = true;
    this.damageBuff = 0;
    this.reflectShield = false;
    this.dashMax = 1.1;
    this.attackTimer = 0;
    this.attackDur = 0.3;
    this.attackIndex = 0;
    this.comboWindow = 0;
    this.attackHit = false;
    this.attackQueued = false;
    this.dashTimer = 0;
    this.dashDir = new THREE.Vector3();
    this.dashCd = 0;
    this.invuln = 0;
    this.castLock = 0;
    this.skillDash = 0;
    this.skillDashDir = new THREE.Vector3();
    this.skillDashHit = new Set();
    this.cd = { q: 0, e: 0, c: 0 };
    this.cdMax = { q: 7, e: 5, c: 6 };
    this.kit = 'ember';
    this.weaponId = 'greatsword';
    this.weapon = WEAPONS.greatsword;
    this.shield = 0;
    this.shieldTime = 0;
    this.flash = 0;
    this.hurtCd = 0;
    this.dead = false;
    this.shakeT = 0;
    this.hitFlashMats = [];
    this.ghostT = 0;
    this.mesh.traverse((o) => {
      if (o.isMesh) {
        o.userData.baseEmissive = o.material.emissive ? o.material.emissive.clone() : null;
        o.userData.baseEmissiveIntensity = o.material.emissiveIntensity || 1;
      }
    });
    this.baseY = 0;
    this.lastMove = new THREE.Vector3(0, 0, 1);
  }

  get alive() { return !this.dead; }
  has(a) { return this.affixes.has(a); }

  update(dt, input) {
    if (this.dead) return;
    this.invuln = Math.max(0, this.invuln - dt);
    this.hurtCd = Math.max(0, this.hurtCd - dt);
    if (this.comboTimer > 0) { this.comboTimer -= dt; if (this.comboTimer <= 0) this.comboHits = 0; }
    if (this.huntTime > 0) this.huntTime -= dt;
    if (this.damageBuff > 0) this.damageBuff -= dt;
    if (this.has('overcharge')) {
      if (this.ember >= 100 && this.overchargeReady) {
        this.overchargeReady = false;
        this.shield = Math.max(this.shield, 25);
        this.shieldTime = Math.max(this.shieldTime, 3.2);
        this.game.vfx.ring(this.pos, 0xffb060, { from: 0.3, to: 1.8, life: 0.4 });
      }
      if (this.ember < 85) this.overchargeReady = true;
    }
    if (this.shield > 0) {
      this.shieldTime -= dt;
      const sm = this.mesh.userData.parts.shieldMesh;
      if (sm) { sm.visible = true; sm.material.opacity = 0.12 + Math.sin(this.game.time * 6) * 0.04 + 0.06; }
      if (this.shieldTime <= 0) this.shieldNova();
    } else {
      const sm = this.mesh.userData.parts.shieldMesh;
      if (sm) sm.visible = false;
    }
    this.dashCd = Math.max(0, this.dashCd - dt);
    this.castLock = Math.max(0, this.castLock - dt);
    this.comboWindow = Math.max(0, this.comboWindow - dt);
    for (const k of ['q', 'e', 'c']) this.cd[k] = Math.max(0, this.cd[k] - dt);
    if (this.flash > 0) this.flash = Math.max(0, this.flash - dt);

    // aim
    if (input.aimPoint) {
      const d = new THREE.Vector3(input.aimPoint.x - this.pos.x, 0, input.aimPoint.z - this.pos.z);
      if (d.lengthSq() > 0.04) this.aim.copy(d.normalize());
    }
    const targetFacing = Math.atan2(this.aim.x, this.aim.z);
    this.facing += angleDelta(this.facing, targetFacing) * Math.min(1, dt * 18);

    // skill dash
    if (this.skillDash > 0) {
      this.skillDash -= dt;
      const step = 28 * dt;
      this.moveBy(this.skillDashDir.x * step, this.skillDashDir.z * step);
      this.ghostT -= dt;
      if (this.ghostT <= 0) { this.game.vfx.afterimage(this.mesh, 0xff6a2a, 0.2); this.ghostT = 0.045; }
      if (Math.random() < 0.8) {
        this.game.vfx.burst(new THREE.Vector3(this.pos.x, 0.4, this.pos.z), [0xff5a1f, 0xffb03a], 3, { speed: 2, life: 0.5, size: 1.2, gravity: -1 });
      }
      for (const e of this.game.enemies) {
        if (!e.alive || this.skillDashHit.has(e)) continue;
        if (this.pos.distanceTo(e.pos) < 1.6 + e.radius) {
          this.skillDashHit.add(e);
          this.dealDamage(e, 55, { element: 'fire', knockback: 2.5, source: '烬火突进' });
          this.applyBurn(e, 4, 8);
          this.game.vfx.burst(e.pos, [0xff5a1f, 0xffb03a], 16, { speed: 5, life: 0.4, size: 1.3, gravity: 2 });
        }
      }
      if (Math.random() < 0.9) this.dropFire(this.pos);
      this.mesh.position.copy(this.pos);
      this.mesh.rotation.y = this.facing;
      this.animate(dt, 'dash');
      return;
    }

    // dash
    if (this.dashTimer > 0) {
      this.dashTimer -= dt;
      const step = 34 * dt;
      this.moveBy(this.dashDir.x * step, this.dashDir.z * step);
      this.ghostT -= dt;
      if (this.ghostT <= 0) { this.game.vfx.afterimage(this.mesh, 0x9fe8ff, 0.18); this.ghostT = 0.045; }
      if (this.has('phaseDash')) {
        for (const e of this.game.enemies) {
          if (!e.alive || this.skillDashHit.has(e)) continue;
          if (this.pos.distanceTo(e.pos) < 1.5 + e.radius) {
            this.skillDashHit.add(e);
            this.dealDamage(e, 30, { element: 'physical', knockback: 1.5, source: '相位冲刺' });
            e.armorBreak = 3;
          }
        }
      }
      if (this.dashTimer <= 0) { this.dashMax = 1.1 * (1 - this.stats.dashCd); this.dashCd = this.dashMax; }
      this.mesh.position.copy(this.pos);
      this.mesh.rotation.y = this.facing;
      this.animate(dt, 'dash');
      return;
    }

    // attack
    if (this.attackTimer > 0) {
      this.attackTimer -= dt;
      const total = this.attackDur;
      const t = 1 - this.attackTimer / total;
      if (!this.attackHit && t > 0.35) {
        this.attackHit = true;
        this.hitEnemies();
      }
      if (this.attackTimer <= 0 && this.attackQueued) {
        this.attackQueued = false;
        this.startAttack(this.attackIndex < 2 ? this.attackIndex + 1 : 0);
      }
    }

    // movement
    const move = input.moveWorld ? input.moveWorld.clone() : new THREE.Vector3();
    if (move.lengthSq() > 0) move.normalize();
    const slow = this.attackTimer > 0 ? 0.62 : (this.castLock > 0 ? 0.45 : 1);
    const target = move.multiplyScalar(this.speed * this.stats.move * slow * (this.huntTime > 0 ? 1.15 : 1));
    const rate = target.lengthSq() > this.vel.lengthSq() ? this.accel : this.decel;
    const dv = new THREE.Vector3().subVectors(target, this.vel);
    const dl = dv.length();
    if (dl > 0) {
      const step = Math.min(dl, rate * dt);
      this.vel.add(dv.multiplyScalar(step / dl));
    }
    if (move.lengthSq() > 0.01) this.lastMove.copy(move.normalize());
    this.moveBy(this.vel.x * dt, this.vel.z * dt);

    // regen ember? no
    this.mesh.position.copy(this.pos);
    this.mesh.rotation.y = this.facing;
    const anim = this.attackTimer > 0 ? 'attack' : (this.castLock > 0 ? 'cast' : 'move');
    this.animate(dt, anim);
  }

  animate(dt, state) {
    const parts = this.mesh.userData.parts;
    const t = this.game.time;
    const moving = this.vel.lengthSq() > 0.4;
    const bob = moving ? Math.sin(t * 12) * 0.035 : Math.sin(t * 2.4) * 0.012;
    this.mesh.position.y = bob;
    parts.swordPivot.rotation.z = 0;
    if (state === 'attack') {
      const p = 1 - this.attackTimer / this.attackDur;
      const e = 1 - Math.pow(1 - clamp(p, 0, 1), 3);
      if (this.attackIndex === 2) {
        parts.swordPivot.rotation.x = -1.5 + e * 2.4;
        parts.swordPivot.rotation.y = 0;
      } else {
        parts.swordPivot.rotation.x = -0.25 + Math.sin(p * Math.PI) * 0.35;
        parts.swordPivot.rotation.y = -1.35 + e * 2.5 * (this.attackIndex === 0 ? 1 : 1);
      }
    } else if (state === 'dash') {
      this.mesh.rotation.x = -0.28;
      parts.swordPivot.rotation.x = -0.9;
      parts.swordPivot.rotation.y = -0.4;
    } else if (state === 'cast') {
      this.mesh.rotation.x = 0;
      parts.swordPivot.rotation.x = -0.3;
      parts.swordPivot.rotation.y = -0.2;
      parts.orb.scale.setScalar(1.4 + Math.sin(t * 24) * 0.2);
      parts.orbLight.intensity = 4;
    } else {
      this.mesh.rotation.x = 0;
      parts.swordPivot.rotation.x = -0.25 + Math.sin(t * 2.2) * 0.03;
      parts.swordPivot.rotation.y = 0.1;
      parts.orb.scale.setScalar(1);
      parts.orbLight.intensity = 1.5;
    }
    if (state !== 'dash') this.mesh.rotation.x = 0;
    // flash on hurt
    if (this.flash > 0) {
      this.mesh.traverse((o) => {
        if (o.isMesh && o.material.emissive) {
          o.material.emissive.setHex(0xffffff);
          o.material.emissiveIntensity = 2;
        }
      });
    } else {
      this.mesh.traverse((o) => {
        if (o.isMesh && o.material.emissive) {
          o.material.emissive.copy(o.userData.baseEmissive);
          o.material.emissiveIntensity = o.userData.baseEmissiveIntensity;
        }
      });
    }
  }

  moveBy(dx, dz) {
    this.pos.x += dx;
    this.pos.z += dz;
    this.pos.x = clamp(this.pos.x, -BOUND, BOUND);
    this.pos.z = clamp(this.pos.z, -BOUND, BOUND);
    for (const o of this.game.arena.obstacles) {
      const dx2 = this.pos.x - o.x, dz2 = this.pos.z - o.z;
      const rr = o.r + this.radius;
      const d2 = dx2 * dx2 + dz2 * dz2;
      if (d2 < rr * rr && d2 > 0.0001) {
        const d = Math.sqrt(d2);
        this.pos.x = o.x + (dx2 / d) * rr;
        this.pos.z = o.z + (dz2 / d) * rr;
      }
    }
  }

  applyWeapon(id) {
    const w = WEAPONS[id] || WEAPONS.greatsword;
    this.weaponId = w.id;
    this.weapon = w;
    const p = this.mesh.userData.parts;
    if (!p) return;
    const ranged = !!w.ranged;
    if (p.blade) {
      p.blade.visible = !ranged;
      p.blade.scale.z = w.id === 'mace' ? 0.45 : w.id === 'dual' ? 0.72 : 1;
      p.blade.material.color.setHex(w.color);
    }
    if (p.edge) {
      p.edge.visible = !ranged && w.id !== 'mace';
      p.edge.material.emissive.setHex(w.edge || 0xffb060);
    }
    if (p.guard) p.guard.visible = !ranged;
    if (p.offBlade) p.offBlade.visible = w.id === 'dual';
    if (p.crossbow) p.crossbow.visible = w.id === 'crossbow';
    if (p.staff) p.staff.visible = w.id === 'staff';
    if (p.maceHead) p.maceHead.visible = w.id === 'mace';
  }

  startAttack(index) {
    const w = this.weapon || WEAPONS.greatsword;
    this.attackIndex = index;
    this.attackDur = w.dur[index] || 0.3;
    this.attackTimer = this.attackDur;
    this.attackHit = false;
    this.attackQueued = false;
    this.game.audio.play('slash', { pitch: 1 + index * 0.08 });
    const lunge = w.lunge ? w.lunge[index] : (w.ranged ? 0.2 : 1.6);
    this.vel.addScaledVector(this.aim, lunge);
    if (w.ranged) {
      this.game.vfx.burst(this.pos.clone().addScaledVector(this.aim, 0.6).setY(1.2), [w.color, 0xffffff], 6, { speed: 2, life: 0.2, size: 0.8, dir: this.aim });
    } else {
      const radius = w.range ? w.range[index] : 2.7;
      const arc = w.arc ? w.arc[index] : 2.0;
      this.game.vfx.slash(this.pos, this.aim, index === 2 ? 0xffd27a : 0xe8e2d6, { radius, arc, life: 0.18 });
    }
  }

  queueAttack() {
    if (this.attackTimer > 0) {
      if (this.attackTimer < 0.16) this.attackQueued = true;
      return;
    }
    if (this.dashTimer > 0 || this.skillDash > 0) return;
    const next = (this.comboWindow > 0 && this.attackIndex < 2) ? this.attackIndex + 1 : 0;
    this.comboWindow = 0.9;
    this.startAttack(next);
  }

  hitEnemies() {
    const w = this.weapon || WEAPONS.greatsword;
    if (w.ranged) { this.fireBolts(w); return; }
    const range = w.range ? w.range[this.attackIndex] : 2.5;
    const half = (w.arc ? w.arc[this.attackIndex] : 2.0) / 2;
    const baseDmg = w.dmg[this.attackIndex];
    let hit = false;
    for (const e of this.game.enemies) {
      if (!e.alive) continue;
      const d = e.pos.clone().sub(this.pos);
      const dist = d.length();
      if (dist > range + e.radius) continue;
      const ang = Math.abs(angleDelta(this.facing, Math.atan2(d.x, d.z)));
      if (ang > half) continue;
      hit = true;
      const crit = Math.random() < this.stats.crit;
      const dmg = baseDmg * this.stats.damage * (crit ? this.stats.critMult : 1);
      this.dealDamage(e, dmg, {
        crit,
        element: 'physical',
        knockback: this.attackIndex === 2 ? 4.5 : 1.6,
        source: '裂钟斩',
        heavy: this.attackIndex === 2,
      });
      if (this.attackIndex === 2) {
        this.game.vfx.burst(e.pos, [0xffd27a, 0xffffff], 12, { speed: 6, life: 0.35, size: 1.1, gravity: 4 });
      }
      if (this.stats.lifesteal > 0) this.heal(dmg * this.stats.lifesteal);
    }
    if (hit) {
      this.game.hitstop = Math.max(this.game.hitstop, this.attackIndex === 2 ? 0.075 : 0.04);
      this.game.vfx.shake(this.attackIndex === 2 ? 0.22 : 0.1);
      this.game.audio.play('hit', { pitch: rand(0.92, 1.08) });
    }
    if (this.attackIndex === 2 && this.has('echoWave')) {
      this.game.spawnSwordWave(this.pos, this.aim, 42 * this.stats.damage);
    }
    if (this.has('burnBrand')) {
      // fire skills only, handled in damage element fire; nothing here
    }
  }

  fireBolts(w) {
    const idx = this.attackIndex;
    const count = w.id === 'crossbow' && idx === 2 ? 3 : 1;
    const base = Math.atan2(this.aim.x, this.aim.z);
    for (let i = 0; i < count; i++) {
      const a = base + (count > 1 ? (i - (count - 1) / 2) * 0.1 : 0);
      const dir = new THREE.Vector3(Math.sin(a), 0, Math.cos(a));
      const crit = Math.random() < this.stats.crit;
      const dmg = w.dmg[idx] * this.stats.damage * (crit ? this.stats.critMult : 1);
      this.game.spawnPlayerBolt(
        this.pos.clone().addScaledVector(dir, 0.8).setY(1.15),
        dir, dmg,
        { color: w.color, speed: w.speed || 20, explode: w.explode || 0, crit, element: w.id === 'staff' ? 'fire' : 'physical' }
      );
    }
    this.game.audio.play(w.id === 'staff' ? 'fire' : 'slash', { pitch: 1.2 });
  }

  dealDamage(enemy, amount, opts = {}) {
    let amt = amount;
    if (this.damageBuff > 0) amt *= 1.4;
    if (this.has('combo')) amt *= 1 + Math.min(5, this.comboHits) * 0.05;
    if (this.has('frostbite') && enemy.slow > 0) amt *= 1.2;
    if (this.has('execute') && !enemy.isBoss && enemy.hp / enemy.maxHp < 0.18) amt = enemy.hp + 20;
    if (this.has('bloodDebt') && this.debt > 0) {
      this.game.vfx.burst(enemy.pos, [0xc23a44, 0xff8a6a], 14, { speed: 4, life: 0.4, size: 1.2 });
      amt += this.debt;
      this.debt = 0;
    }
    enemy.takeDamage(amt, { ...opts, from: this.pos });
    if (this.has('combo')) { this.comboHits = Math.min(5, this.comboHits + 1); this.comboTimer = 2.5; }
    if (opts.crit) this.game.vfx.shake(0.08);
    if (this.stats.lifesteal > 0) this.heal(Math.max(1, amt * this.stats.lifesteal));
  }

  applyBurn(e, dur, dps) {
    if (!this.has('burnBrand')) return;
    e.burn = { time: Math.max(e.burn ? e.burn.time : 0, dur), dps: Math.max(e.burn ? e.burn.dps : 0, dps) };
  }

  dash(input) {
    if (this.dashCd > 0 || this.dashTimer > 0 || this.skillDash > 0) return false;
    let dir = input && input.moveWorld ? input.moveWorld.clone() : new THREE.Vector3();
    if (dir.lengthSq() < 0.1) dir.copy(this.aim);
    dir.y = 0; dir.normalize();
    // quantize to 8
    const ang = Math.round(Math.atan2(dir.x, dir.z) / (Math.PI / 4)) * (Math.PI / 4);
    dir.set(Math.sin(ang), 0, Math.cos(ang));
    this.dashDir.copy(dir);
    this.dashTimer = 0.2;
    this.invuln = Math.max(this.invuln, 0.18);
    this.dashCd = 0.05;
    this.skillDashHit.clear();
    this.game.audio.play('dash');
    this.game.vfx.burst(this.pos, [0x9fe8ff, 0xffffff], 10, { speed: 3, life: 0.3, size: 0.9, dir });
    return true;
  }

  cast(slot) {
    if (this.dead || this.dashTimer > 0 || this.skillDash > 0) return false;
    if (slot === 'r') {
      if (this.ember < 100) { this.game.toast('余烬不足（100）'); return false; }
      this.ember = 0;
      this.castUlt();
      return true;
    }
    if (this.cd[slot] > 0) return false;
    if (this.kit === 'blood' && slot === 'q' && this.hp <= this.maxHp * 0.12 + 1) {
      this.game.toast('生命不足，无法立契');
      return false;
    }
    const cost = this.has('sacrifice') ? 8 : 0;
    if (cost && this.hp <= cost + 1) { this.game.toast('生命不足，无法献祭'); return false; }
    if (slot === 'q') this.kit === 'plague' ? this.castPlague() : this.kit === 'blood' ? this.castBloodPact() : this.castEmberDash();
    if (slot === 'e') this.kit === 'plague' ? this.castChain() : this.kit === 'blood' ? this.castThorns() : this.castFan();
    if (slot === 'c') this.kit === 'plague' ? this.castShield() : this.kit === 'blood' ? this.castTrap() : this.castIce();
    if (cost) this.hp -= cost;
    const baseCd = (this.skillDefs && this.skillDefs[slot] ? this.skillDefs[slot].cd : (slot === 'q' ? 7 : slot === 'e' ? 5 : 6));
    this.cdMax[slot] = baseCd * (this.has('sacrifice') ? 0.65 : 1) * this.stats.cooldown;
    this.cd[slot] = this.cdMax[slot];
    if (this.has('echoCast') && Math.random() < 0.15) {
      this.cd[slot] = 0;
      this.game.vfx.ring(this.pos, 0x9fe8ff, { from: 0.3, to: 1.6, life: 0.35 });
      this.game.toast('回响：技能冷却重置');
    }
    this.castLock = 0.18;
    return true;
  }

  castEmberDash() {
    this.skillDashDir.copy(this.aim).setY(0).normalize();
    this.skillDash = 0.24;
    this.skillDashHit.clear();
    this.invuln = Math.max(this.invuln, 0.22);
    this.game.audio.play('fire');
    this.game.vfx.burst(this.pos, [0xff5a1f, 0xffb03a], 24, { speed: 5, life: 0.5, size: 1.4, gravity: -1 });
    this.game.vfx.shake(0.12);
    if (this.has('doubleCast') && Math.random() < 0.2) {
      this.game.schedule(0.18, () => {
        this.skillDashDir.copy(this.aim).setY(0).normalize();
        this.skillDash = 0.2;
        this.skillDashHit.clear();
        this.game.vfx.burst(this.pos, [0xffb03a, 0xffffff], 18, { speed: 4, life: 0.4, size: 1.2 });
      });
    }
  }

  castFan() {
    const count = 3 + (this.has('fanSpread') ? 2 : 0);
    const spread = this.has('fanSpread') ? 0.28 : 0.2;
    const baseAng = Math.atan2(this.aim.x, this.aim.z);
    this.game.audio.play('fan');
    this.game.vfx.shake(0.1);
    for (let i = 0; i < count; i++) {
      const a = baseAng + (i - (count - 1) / 2) * spread;
      const dir = new THREE.Vector3(Math.sin(a), 0, Math.cos(a));
      this.game.vfx.slash(
        new THREE.Vector3(this.pos.x + dir.x * 0.6, 0, this.pos.z + dir.z * 0.6),
        dir, i % 2 ? 0xffd7a0 : 0xe8e2d6,
        { radius: 3.1 + i * 0.18, arc: 0.9, life: 0.24 }
      );
      this.game.vfx.burst(new THREE.Vector3(this.pos.x + dir.x * 1.8, 0.6, this.pos.z + dir.z * 1.8), [0xffd7a0, 0xffffff], 6, { speed: 4, life: 0.25, size: 0.9, dir });
    }
    this.game.schedule(0.05, () => this.fanDamage(baseAng, count, spread));
    if (this.has('doubleCast') && Math.random() < 0.2) {
      this.game.schedule(0.16, () => this.fanDamage(baseAng, count, spread));
    }
  }

  fanDamage(baseAng, count, spread) {
    for (const e of this.game.enemies) {
      if (!e.alive) continue;
      const d = e.pos.clone().sub(this.pos);
      const dist = d.length();
      if (dist > 4.0 + e.radius) continue;
      const a = Math.atan2(d.x, d.z);
      let inArc = false;
      for (let i = 0; i < count; i++) {
        const ang = baseAng + (i - (count - 1) / 2) * spread;
        if (Math.abs(angleDelta(ang, a)) < 0.42) { inArc = true; break; }
      }
      if (!inArc) continue;
      const crit = Math.random() < this.stats.crit;
      this.dealDamage(e, 42 * this.stats.damage * (crit ? this.stats.critMult : 1), { crit, element: 'physical', knockback: 1.4, source: '扇刃回响' });
      this.game.vfx.burst(e.pos, [0xffd7a0, 0xffffff], 8, { speed: 4, life: 0.3, size: 0.9 });
    }
    this.game.audio.play('hit', { pitch: 1.12 });
  }

  castIce() {
    const dir = this.aim.clone().setY(0).normalize();
    this.game.audio.play('ice');
    this.game.vfx.shake(0.08);
    for (let i = 0; i < 5; i++) {
      this.game.schedule(0.06 * i, () => {
        const p = this.pos.clone().addScaledVector(dir, 1.8 + i * 1.7);
        this.spawnSpike(p, dir, i);
      });
    }
    this.game.schedule(0.34, () => {
      const p = this.pos.clone().addScaledVector(dir, 10.2);
      this.game.vfx.decal(p, this.game.vfx.texIce, 2.2, 2.6, 0xbfeaff, 0.7);
      this.game.iceFields.push({ pos: p.clone(), radius: 2.2, time: 2.6, tick: 0 });
    });
    if (this.has('frostCore')) {
      this.game.schedule(0.36, () => {
        const p = this.pos.clone().addScaledVector(dir, 9.2);
        this.game.iceFields.push({ pos: p.clone(), radius: 2.4, time: 3.5, tick: 0 });
        this.game.vfx.decal(p, this.game.vfx.texIce, 2.4, 3.5, 0x8fe4ff, 0.8);
      });
    }
  }

  spawnSpike(p, dir, i) {
    const g = new THREE.Group();
    const h = 1.0 + i * 0.12;
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.38, h, 5), new THREE.MeshStandardMaterial({ color: 0x9fdcff, roughness: 0.25, metalness: 0.2, emissive: 0x2b6d9a, emissiveIntensity: 0.6, flatShading: true }));
    spike.position.y = h / 2;
    g.add(spike);
    g.position.copy(p);
    g.position.y = 0;
    g.rotation.y = Math.atan2(dir.x, dir.z);
    g.scale.set(0.2, 0.2, 0.2);
    this.game.scene.add(g);
    this.game.spikeAnims.push({ group: g, t: 0, dur: 0.35, h });
    this.game.vfx.burst(new THREE.Vector3(p.x, 0.2, p.z), [0x8fe4ff, 0xffffff, 0x57c8ff], 16, { speed: 4, life: 0.45, size: 1.1, gravity: 6 });
    this.game.audio.play('ice', { pitch: 1.1 + i * 0.05 });
    for (const e of this.game.enemies) {
      if (!e.alive) continue;
      if (e.pos.distanceTo(p) < 1.2 + e.radius) {
        const crit = Math.random() < this.stats.crit;
        this.dealDamage(e, 38 * this.stats.damage * (crit ? this.stats.critMult : 1), { crit, element: 'ice', knockback: 1.2, source: '霜棱穿刺' });
        e.slow = Math.max(e.slow || 0, 2.0);
      }
    }
  }

  castUlt() {
    this.game.audio.play('ult');
    this.game.vfx.shake(0.28);
    this.game.vfx.ring(this.pos, 0xffd27a, { from: 0.5, to: 8, life: 0.7, opacity: 0.9 });
    this.game.vfx.burst(this.pos, [0xffd27a, 0xffffff, 0xff6a2a], 60, { speed: 8, life: 0.9, size: 1.8, gravity: -2 });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + this.facing;
      const p = this.pos.clone().add(new THREE.Vector3(Math.cos(a) * 3.2, 0, Math.sin(a) * 3.2));
      this.game.schedule(0.35 + i * 0.08, () => {
        this.game.vfx.telegraphCircle(p, 2.2, 0.65, 0xffd27a);
        this.game.schedule(0.65, () => {
          this.game.vfx.pillar(p, 0xffe2a0, 8, 0.5);
          this.game.vfx.ring(p, 0xffd27a, { from: 0.4, to: 3.2, life: 0.45 });
          this.game.vfx.burst(p, [0xffd27a, 0xffffff], 30, { speed: 7, life: 0.6, size: 1.5, gravity: 0 });
          this.game.audio.play('explode', { pitch: 1.3 });
          for (const e of this.game.enemies) {
            if (!e.alive) continue;
            if (e.pos.distanceTo(p) < 2.4 + e.radius) {
              this.dealDamage(e, 60 * this.stats.damage, { element: 'holy', knockback: 3, source: '终末审判' });
            }
          }
        });
      });
    }
  }

  castBloodPact() {
    const cost = Math.round(this.maxHp * 0.12);
    this.hp -= cost;
    this.damageBuff = 6;
    this.game.damageNumber(this.pos, cost, 'hurt');
    this.game.audio.play('hurt', { pitch: 1.3 });
    this.game.vfx.ring(this.pos, 0xc23a44, { from: 0.3, to: 3.2, life: 0.45 });
    this.game.vfx.burst(new THREE.Vector3(this.pos.x, 1.0, this.pos.z), [0xc23a44, 0xff8a6a], 30, { speed: 4, life: 0.5, size: 1.3, gravity: -1 });
  }

  castThorns() {
    this.shield = 70;
    this.shieldTime = 4.5;
    this.reflectShield = true;
    this.game.audio.play('shield', { pitch: 0.8 });
    this.game.vfx.ring(this.pos, 0x8fe04a, { from: 0.4, to: 2.8, life: 0.45 });
    this.game.vfx.burst(this.pos, [0x8fe04a, 0xd6ff7a], 20, { speed: 3, life: 0.5, size: 1.1 });
  }

  castTrap() {
    const aim = this.game.aimPoint || this.pos.clone().addScaledVector(this.aim, 5);
    const d = aim.clone().sub(this.pos).setY(0);
    if (d.length() > 7) d.setLength(7);
    const p = this.pos.clone().add(d);
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.5, 0.2, 6), new THREE.MeshStandardMaterial({ color: 0x3a3020, roughness: 0.9 }));
    base.position.y = 0.1;
    g.add(base);
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 1.2, 5), new THREE.MeshStandardMaterial({ color: 0x8a6a3c, metalness: 0.7 }));
    rod.position.y = 0.7;
    g.add(rod);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.6, 0.9), new THREE.MeshStandardMaterial({ color: 0xd8cbb2, metalness: 0.8, emissive: 0x6a4a1a, emissiveIntensity: 0.8 }));
    blade.position.set(0, 1.2, 0.35);
    g.add(blade);
    g.position.copy(p);
    this.game.scene.add(g);
    this.game.traps.push({ pos: p.clone(), radius: 3.4, damage: 130, time: 1.2, mesh: g });
    this.game.vfx.telegraphCircle(p, 3.4, 1.2, 0xffc24a);
    this.game.audio.play('bell', { pitch: 1.5 });
  }

  castPlague() {
    const aimPoint = this.game.aimPoint || this.pos.clone().addScaledVector(this.aim, 6);
    let target = aimPoint.clone();
    target.y = 0;
    const d = target.clone().sub(this.pos);
    if (d.length() > 8) d.setLength(8);
    target = this.pos.clone().add(d);
    const radius = 3.0 + (this.has('plagueSeed') ? 1.2 : 0);
    const time = 6 + (this.has('plagueSeed') ? 2 : 0);
    this.game.audio.play('poison');
    this.game.vfx.decal(target, this.game.vfx.texPoison, radius, time, 0x8fe04a, 0.8);
    this.game.vfx.ring(target, 0x8fe04a, { from: 0.4, to: radius, life: 0.5, opacity: 0.7 });
    this.game.vfx.burst(new THREE.Vector3(target.x, 0.4, target.z), [0x8fe04a, 0xd6ff7a, 0x4e8f1f], 26, { speed: 4, life: 0.9, size: 1.4, gravity: -1.2 });
    this.game.poisonClouds.push({ pos: target, radius, time, dps: 14, hostile: false, tick: 0 });
    this.game.shakeIf(0.08);
    if (this.has('doubleCast') && Math.random() < 0.2) {
      this.game.schedule(0.3, () => {
        this.game.poisonClouds.push({ pos: target.clone().add(new THREE.Vector3(rand(-2, 2), 0, rand(-2, 2))), radius: radius * 0.8, time: time * 0.7, dps: 12, hostile: false, tick: 0 });
        this.game.vfx.decal(target, this.game.vfx.texPoison, radius * 0.8, time * 0.7, 0x8fe04a, 0.6);
      });
    }
  }

  castChain() {
    this.game.audio.play('chain');
    const jumps = 4 + (this.has('conductive') ? 2 : 0);
    const hit = new Set();
    let current = null;
    let best = 12;
    for (const e of this.game.enemies) {
      if (!e.alive) continue;
      const d = e.pos.distanceTo(this.pos);
      if (d < best) { best = d; current = e; }
    }
    if (!current) {
      const dir = this.aim.clone().setY(0).normalize();
      this.game.vfx.beam(this.pos.clone().setY(1.3), this.pos.clone().addScaledVector(dir, 7).setY(1.3), 0xb98cff, 0.1, 0.2);
      return;
    }
    let from = this.pos.clone().setY(1.25);
    for (let i = 0; i < jumps && current; i++) {
      hit.add(current);
      const to = current.pos.clone().setY(1.0);
      const mid = from.clone().lerp(to, 0.5);
      mid.x += rand(-0.5, 0.5); mid.z += rand(-0.5, 0.5);
      this.game.vfx.beam(from, mid, 0xb98cff, 0.09, 0.18);
      this.game.vfx.beam(mid, to, 0xf2e6ff, 0.06, 0.18);
      this.game.vfx.burst(to, [0xb98cff, 0xffffff], 10, { speed: 4, life: 0.3, size: 1 });
      const crit = Math.random() < this.stats.crit;
      const dmg = 72 * this.stats.damage * (this.has('conductive') ? 1 : 1 - i * 0.1) * (crit ? this.stats.critMult : 1);
      this.dealDamage(current, dmg, { crit, element: 'lightning', knockback: 0.6, source: '电弧链' });
      current.slow = Math.max(current.slow || 0, 0.6);
      from = to;
      let next = null, nd = 8;
      for (const e of this.game.enemies) {
        if (!e.alive || hit.has(e)) continue;
        const d = e.pos.distanceTo(current.pos);
        if (d < nd) { nd = d; next = e; }
      }
      current = next;
    }
    this.game.shakeIf(0.1);
  }

  castShield() {
    if (this.shield > 0) this.shieldNova();
    this.shield = 80;
    this.shieldTime = 3.2;
    const sm = this.mesh.userData.parts.shieldMesh;
    if (sm) { sm.visible = true; sm.material.opacity = 0.18; }
    this.game.audio.play('shield');
    this.game.vfx.ring(this.pos, 0xffd86b, { from: 0.4, to: 2.6, life: 0.45, opacity: 0.9 });
    this.game.vfx.burst(this.pos, [0xffd86b, 0xfff3c4, 0xffffff], 24, { speed: 3.5, life: 0.5, size: 1.2, gravity: -1 });
  }

  shieldNova() {
    const had = this.shield > 0 || this.shieldTime > 0;
    this.shield = 0;
    this.shieldTime = 0;
    this.reflectShield = false;
    const sm = this.mesh.userData.parts.shieldMesh;
    if (sm) sm.visible = false;
    if (!had) return;
    const radius = 3.0 + (this.has('shieldBurst') ? 1.2 : 0);
    const dmg = (this.has('shieldBurst') ? 140 : 90) * this.stats.damage;
    this.game.audio.play('explode', { pitch: 1.3 });
    this.game.vfx.ring(this.pos, 0xffd86b, { from: 0.4, to: radius + 0.5, life: 0.4, opacity: 1 });
    this.game.vfx.burst(new THREE.Vector3(this.pos.x, 1.0, this.pos.z), [0xffd86b, 0xffffff, 0xfff3c4], 40, { speed: 7, life: 0.5, size: 1.4, gravity: 1 });
    this.game.shakeIf(0.22);
    for (const e of this.game.enemies) {
      if (!e.alive) continue;
      if (e.pos.distanceTo(this.pos) < radius + e.radius) {
        this.dealDamage(e, dmg, { element: 'holy', knockback: 3.5, source: '圣辉护盾' });
      }
    }
  }

  applyPoison(e, stacks = 1) {
    e.poison = e.poison || { time: 0, stacks: 0, dps: 6 };
    e.poison.time = Math.max(e.poison.time, 4);
    e.poison.stacks = Math.min(5, e.poison.stacks + stacks);
    e.poison.dps = 6 + e.poison.stacks * 3;
  }

  dropFire(p) {
    const key = `${Math.round(p.x * 2)},${Math.round(p.z * 2)}`;
    if (!this._fireKeys) this._fireKeys = new Set();
    if (this._fireKeys.has(key)) return;
    this._fireKeys.add(key);
    setTimeout(() => this._fireKeys.delete(key), 260);
    this.game.firePatches.push({ pos: p.clone(), radius: 1.1, time: 2.5, tick: 0 });
    this.game.vfx.decal(p, this.game.vfx.texFire, 1.1, 2.5, 0xff8a3a, 0.8);
  }

  takeDamage(amount, source) {
    if (this.dead) return;
    if (this.invuln > 0 || this.dashTimer > 0 || this.hurtCd > 0) return;
    this.hurtCd = 0.42;
    const dr = Math.min(0.65, this.stats.resist + this.stats.armor / (this.stats.armor + 120));
    let dmg = Math.max(1, Math.round(amount * (1 - dr)));
    if (this.shield > 0) {
      const absorbed = Math.min(this.shield, dmg);
      this.shield -= absorbed;
      dmg -= absorbed;
      this.game.vfx.burst(new THREE.Vector3(this.pos.x, 1.0, this.pos.z), [0xffd86b, 0xffffff], 10, { speed: 4, life: 0.3, size: 1 });
      if (this.shield <= 0) this.shieldNova();
      if (dmg <= 0) { this.game.audio.play('hit', { pitch: 1.4 }); return; }
    }
    this.hp -= dmg;
    if (this.has('bloodDebt')) this.debt = Math.min(60, this.debt + dmg * 0.3);
    if (this.reflectShield) {
      let near = null, nd = 7;
      for (const e of this.game.enemies) {
        if (!e.alive) continue;
        const d = e.pos.distanceTo(this.pos);
        if (d < nd) { nd = d; near = e; }
      }
      if (near) this.game.damageEnemyDirect(near, dmg * 0.6, '荆棘回响');
    }
    if (this.has('thorns')) {
      let near = null, nd = 4;
      for (const e of this.game.enemies) {
        if (!e.alive) continue;
        const d = e.pos.distanceTo(this.pos);
        if (d < nd) { nd = d; near = e; }
      }
      if (near) this.game.damageEnemyDirect(near, dmg * 0.4, '荆棘');
    }
    this.flash = 0.08;
    this.game.hitstop = Math.max(this.game.hitstop, 0.05);
    this.game.vfx.shake(0.25);
    this.game.audio.play('hurt');
    this.game.vfx.burst(new THREE.Vector3(this.pos.x, 1.1, this.pos.z), [0xc23a44, 0xff8a6a], 18, { speed: 5, life: 0.45, size: 1.2, gravity: 3 });
    this.game.damageNumber(this.pos, dmg, 'hurt');
    this.game.lastDamage = source || '低语';
    this.game.ui.flashHurt();
    if (this.hp <= 0) {
      this.hp = 0;
      this.die();
    }
  }

  heal(n) {
    this.hp = Math.min(this.maxHp, this.hp + n);
    this.game.damageNumber(this.pos, Math.round(n), 'heal');
  }

  die() {
    if (this.dead) return;
    this.dead = true;
    this.game.audio.play('death');
    this.game.vfx.shake(0.6);
    this.game.vfx.burst(new THREE.Vector3(this.pos.x, 1, this.pos.z), [0x9fe8ff, 0xffffff, 0x3a4a66], 50, { speed: 7, life: 1.2, size: 1.6, gravity: 2 });
    this.mesh.visible = false;
    this.game.onPlayerDeath();
  }

  resetStats() {
    this.stats = { damage: 1, crit: 0.05, critMult: 1.5, cooldown: 1, move: 1, lifesteal: 0, armor: 0, greed: 0, resist: 0, dashCd: 0 };
    this.comboHits = 0;
    this.comboTimer = 0;
    this.huntTime = 0;
    this.debt = 0;
    this.overchargeReady = true;
    this.damageBuff = 0;
    this.reflectShield = false;
    this.dashMax = 1.1;
    if (this.has('vitality')) this.maxHp += 8;
  }
}

// ---------------------------------------------------------------------------

let ENEMY_ID = 0;

export class Enemy {
  constructor(game, type, pos, opts = {}) {
    this.game = game;
    this.id = ++ENEMY_ID;
    this.type = type;
    this.pos = pos.clone();
    this.radius = type === 'monk' ? 0.8 : 0.42;
    this.alive = true;
    this.state = 'idle';
    this.stateT = 0;
    this.cooldown = rand(0.4, 1.2);
    this.facing = rand(0, TAU);
    this.flash = 0;
    this.stagger = 0;
    this.slow = 0;
    this.armorBreak = 0;
    this.burn = null;
    this.knock = new THREE.Vector3();
    this.hpBar = null;
    this.deadTimer = 0;
    this.elite = !!opts.elite;
    this.summoned = !!opts.summoned;

    if (type === 'thrall') {
      this.maxHp = 58 * (opts.hpMul || 1);
      this.speed = 3.0;
      this.damage = 10;
      this.mesh = createThrallMesh();
      this.height = 1.5;
    } else if (type === 'acolyte') {
      this.maxHp = 66 * (opts.hpMul || 1);
      this.speed = 2.1;
      this.damage = 9;
      this.mesh = createAcolyteMesh();
      this.height = 1.8;
      this.prefer = rand(5.5, 8);
    } else if (type === 'monk') {
      this.maxHp = 330 * (opts.hpMul || 1);
      this.speed = 1.65;
      this.damage = 20;
      this.mesh = createMonkMesh();
      this.height = 2.0;
      this.radius = 0.8;
      this.shield = true;
    } else if (type === 'widow') {
      this.maxHp = 96 * (opts.hpMul || 1);
      this.speed = 1.45;
      this.damage = 8;
      this.mesh = createWidowMesh();
      this.height = 1.9;
      this.prefer = 6.5;
    } else if (type === 'zealot') {
      this.maxHp = 52 * (opts.hpMul || 1);
      this.speed = 4.1;
      this.damage = 28;
      this.mesh = createZealotMesh();
      this.height = 1.7;
      this.fuse = false;
    } else if (type === 'archer') {
      this.maxHp = 82 * (opts.hpMul || 1);
      this.speed = 1.7;
      this.damage = 16;
      this.mesh = createArcherMesh();
      this.height = 1.8;
      this.prefer = 8;
    } else if (type === 'mirror') {
      this.maxHp = 92 * (opts.hpMul || 1);
      this.speed = 2.5;
      this.damage = 12;
      this.mesh = createMirrorMesh();
      this.height = 1.8;
      this.teleportCd = 4;
    } else if (type === 'totem') {
      this.maxHp = 120;
      this.speed = 0;
      this.damage = 0;
      this.mesh = createTotemMesh();
      this.height = 1.9;
      this.radius = 0.55;
      this.totem = true;
    }
    this.hp = this.maxHp;
    this.mesh.position.copy(this.pos);
    this.mesh.rotation.y = this.facing;
    game.scene.add(this.mesh);
    this.mats = [];
    this.mesh.traverse((o) => {
      if (o.isMesh && o.material && o.material.emissive) {
        o.userData.baseEmissive = o.material.emissive.clone();
        o.userData.baseIntensity = o.material.emissiveIntensity || 1;
        this.mats.push(o);
      }
    });
    this.bar = game.ui.createEnemyBar(this);
  }

  get aliveCheck() { return this.alive; }

  update(dt) {
    if (!this.alive) return;
    this.flash = Math.max(0, this.flash - dt);
    this.stagger = Math.max(0, this.stagger - dt);
    this.slow = Math.max(0, this.slow - dt);
    this.armorBreak = Math.max(0, this.armorBreak - dt);
    if (this.poison) {
      this.poison.time -= dt;
      this.poisonTick = (this.poisonTick || 0) + dt;
      if (this.poisonTick > 0.5) {
        this.poisonTick = 0;
        this.takeDamage(this.poison.dps * 0.5, { element: 'poison', silent: true, from: this.pos });
        this.game.vfx.burst(new THREE.Vector3(this.pos.x, 0.8, this.pos.z), [0x8fe04a, 0xd6ff7a], 3, { speed: 1.2, life: 0.5, size: 0.7, gravity: -1.5 });
      }
      if (this.poison.time <= 0) this.poison = null;
    }
    if (this.burn) {
      this.burn.time -= dt;
      this.burnTick = (this.burnTick || 0) + dt;
      if (this.burnTick > 0.5) {
        this.burnTick = 0;
        this.takeDamage(this.burn.dps * 0.5, { element: 'fire', silent: true, from: this.pos });
        this.game.vfx.burst(new THREE.Vector3(this.pos.x, 0.8, this.pos.z), [0xff5a1f, 0xffb03a], 4, { speed: 1.2, life: 0.5, size: 0.8, gravity: -1.5 });
      }
      if (this.burn.time <= 0) {
        if (this.game.player.has('burnBrand')) {
          this.game.vfx.ring(this.pos, 0xff6a2a, { from: 0.4, to: 2.8, life: 0.4 });
          this.game.vfx.burst(this.pos, [0xff5a1f, 0xffb03a, 0x333333], 22, { speed: 5, life: 0.6, size: 1.2 });
          for (const e of this.game.enemies) {
            if (e !== this && e.alive && e.pos.distanceTo(this.pos) < 2.8) e.takeDamage(28, { element: 'fire', from: this.pos });
          }
        }
        this.burn = null;
      }
    }
    if (!this.alive) return;
    if (this.flash > 0) this.applyFlash(1);
    else this.applyFlash(0);

    // knockback decay
    this.pos.addScaledVector(this.knock, dt);
    this.knock.multiplyScalar(Math.max(0, 1 - dt * 8));

    if (this.stagger > 0) {
      this.mesh.position.copy(this.pos);
      this.updateBar();
      return;
    }

    const player = this.game.player;
    const toP = player.pos.clone().sub(this.pos);
    const dist = toP.length();
    const dir = dist > 0.001 ? toP.clone().normalize() : new THREE.Vector3(0, 0, 1);
    const speedMul = (this.slow > 0 ? 0.7 : 1) * (this.type === 'monk' && this.state === 'slam' ? 0 : 1);

    if (this.type === 'totem') {
      const orb = this.mesh.userData.parts.orb;
      if (orb) orb.scale.setScalar(0.9 + Math.sin(this.game.time * 5 + this.id) * 0.12);
      this.updateBar();
      return;
    }
    if (this.type === 'thrall') this.updateThrall(dt, dist, dir, toP, speedMul);
    else if (this.type === 'acolyte') this.updateAcolyte(dt, dist, dir, toP, speedMul);
    else if (this.type === 'monk') this.updateMonk(dt, dist, dir, toP, speedMul);
    else if (this.type === 'widow') this.updateWidow(dt, dist, dir, toP, speedMul);
    else if (this.type === 'zealot') this.updateZealot(dt, dist, dir, toP, speedMul);
    else if (this.type === 'archer') this.updateArcher(dt, dist, dir, toP, speedMul);
    else if (this.type === 'mirror') this.updateMirror(dt, dist, dir, toP, speedMul);

    this.mesh.position.copy(this.pos);
    this.mesh.position.y = Math.sin(this.game.time * 4 + this.id) * 0.02;
    this.mesh.rotation.y += angleDelta(this.mesh.rotation.y, this.facing) * Math.min(1, dt * 8);
    this.updateBar();
  }

  updateThrall(dt, dist, dir, toP, speedMul) {
    this.stateT += dt;
    if (this.state === 'idle' || this.state === 'chase') {
      this.state = 'chase';
      this.facing = Math.atan2(dir.x, dir.z);
      if (dist > 1.5) {
        this.pos.addScaledVector(dir, this.speed * speedMul * dt);
      }
      if (dist < 2.1 && this.cooldown <= 0) {
        this.state = 'windup'; this.stateT = 0; this.cooldown = 1.4;
        this.game.audio.play('slash', { pitch: 0.7 });
        const p = this.pos.clone().addScaledVector(dir, 1.2);
        this.game.vfx.telegraphCircle(p, 2.0, 0.55, 0xffc24a);
      }
    } else if (this.state === 'windup') {
      this.facing = Math.atan2(dir.x, dir.z);
      if (this.stateT > 0.55) {
        this.state = 'attack'; this.stateT = 0;
        this.mesh.userData.parts.head.rotation.x = 0.5;
        const p = this.pos.clone().addScaledVector(dir, 1.2);
        this.game.vfx.ring(p, 0xff6a2a, { from: 0.4, to: 2.2, life: 0.22 });
        this.game.vfx.burst(p, [0xff6a2a, 0x333333], 10, { speed: 3, life: 0.3, size: 1 });
        if (this.game.player.pos.distanceTo(p) < 2.0 + this.game.player.radius) this.game.player.takeDamage(this.damage, '烬尸的扑击');
      }
    } else if (this.state === 'attack') {
      if (this.stateT > 0.25) { this.state = 'idle'; this.stateT = 0; }
    }
    if (this.cooldown > 0) this.cooldown -= dt;
  }

  updateAcolyte(dt, dist, dir, toP, speedMul) {
    this.stateT += dt;
    this.facing = Math.atan2(dir.x, dir.z);
    if (this.state === 'idle') {
      if (dist > this.prefer + 1) this.pos.addScaledVector(dir, this.speed * speedMul * dt);
      else if (dist < this.prefer - 1.5) this.pos.addScaledVector(dir, -this.speed * speedMul * dt);
      if (this.cooldown <= 0 && dist < 11) {
        this.state = 'cast'; this.stateT = 0; this.cooldown = 3.0;
        this.lockTarget = this.game.player.pos.clone();
        const p0 = this.pos.clone().add(new THREE.Vector3(dir.x, 0, dir.z).multiplyScalar(0.6));
        const p1 = this.lockTarget.clone();
        this.game.vfx.telegraphRect(p0.clone().lerp(p1, 0.5), 0.7, p0.distanceTo(p1), 0.7, Math.atan2(dir.x, dir.z));
        this.game.vfx.burst(this.mesh.userData.parts.orb.position.clone().add(this.pos), [0x6fd2ff, 0xffffff], 8, { speed: 1.5, life: 0.4, size: 0.7 });
      }
    } else if (this.state === 'cast') {
      if (this.stateT > 0.7) {
        this.state = 'idle'; this.stateT = 0;
        const target = this.lockTarget.clone();
        const d = target.sub(this.pos); d.y = 0;
        this.game.spawnEnemyProjectile(this.pos.clone().setY(1.4), d, this.damage, 0x6fd2ff);
        this.game.audio.play('ice', { pitch: 0.7 });
      }
    }
    if (this.cooldown > 0) this.cooldown -= dt;
  }

  updateArcher(dt, dist, dir, toP, speedMul) {
    this.stateT += dt;
    this.facing = Math.atan2(dir.x, dir.z);
    if (this.state === 'idle') {
      if (dist > this.prefer + 2) this.pos.addScaledVector(dir, this.speed * speedMul * dt);
      else if (dist < this.prefer - 2) this.pos.addScaledVector(dir, -this.speed * speedMul * dt);
      if (this.cooldown <= 0 && dist < 13) {
        this.state = 'cast'; this.stateT = 0; this.cooldown = 2.8;
        this.lockTarget = this.game.player.pos.clone();
        const mid = this.pos.clone().lerp(this.lockTarget, 0.5);
        this.game.vfx.telegraphRect(mid, 0.45, this.pos.distanceTo(this.lockTarget), 0.9, this.facing);
        this.game.audio.play('slash', { pitch: 1.4 });
      }
    } else if (this.state === 'cast') {
      if (this.stateT > 0.9) {
        this.state = 'idle'; this.stateT = 0;
        const d = this.lockTarget.clone().sub(this.pos).setY(0).normalize();
        this.game.spawnEnemyProjectile(this.pos.clone().setY(1.35), d, this.damage, 0xe8e2d6, 16);
        this.game.audio.play('chain', { pitch: 1.6 });
      }
    }
    if (this.cooldown > 0) this.cooldown -= dt;
  }

  updateMirror(dt, dist, dir, toP, speedMul) {
    this.stateT += dt;
    this.facing = Math.atan2(dir.x, dir.z);
    this.teleportCd -= dt;
    if (this.teleportCd <= 0 && dist < 11) {
      this.teleportCd = 6;
      const q = this.game.player.pos.clone().add(new THREE.Vector3(rand(-5, 5), 0, rand(-5, 5)));
      q.x = clamp(q.x, -12, 12); q.z = clamp(q.z, -12, 12);
      this.game.vfx.burst(this.pos, [0xb36bff, 0xffffff], 20, { speed: 4, life: 0.5, size: 1.1 });
      this.pos.copy(q);
      this.game.vfx.burst(q, [0xb36bff, 0xffffff], 20, { speed: 4, life: 0.5, size: 1.1 });
    }
    if (this.state === 'idle') {
      if (dist > 4.5) this.pos.addScaledVector(dir, this.speed * speedMul * dt);
      else if (dist < 2.5) this.pos.addScaledVector(dir, -this.speed * speedMul * dt);
      if (this.cooldown <= 0) {
        this.state = 'cast'; this.stateT = 0; this.cooldown = 2.6;
        this.game.vfx.telegraphCircle(this.pos, 1.5, 0.6, 0xffc24a);
      }
    } else if (this.state === 'cast') {
      if (this.stateT > 0.6) {
        this.state = 'idle'; this.stateT = 0;
        const base = Math.atan2(dir.x, dir.z);
        for (const off of [-0.22, 0, 0.22]) {
          const a = base + off;
          this.game.spawnEnemyProjectile(this.pos.clone().setY(1.2), new THREE.Vector3(Math.sin(a), 0, Math.cos(a)), this.damage, 0xb36bff, 9);
        }
        this.game.audio.play('fan', { pitch: 1.2 });
      }
    }
    if (this.cooldown > 0) this.cooldown -= dt;
  }

  updateWidow(dt, dist, dir, toP, speedMul) {
    this.stateT += dt;
    this.facing = Math.atan2(dir.x, dir.z);
    if (this.state === 'idle') {
      if (dist > this.prefer + 1) this.pos.addScaledVector(dir, this.speed * speedMul * dt);
      else if (dist < this.prefer - 2) this.pos.addScaledVector(dir, -this.speed * speedMul * dt);
      if (this.cooldown <= 0 && dist < 11) {
        this.state = 'cast'; this.stateT = 0; this.cooldown = 4.0;
        this.lockTarget = this.game.player.pos.clone();
        this.game.vfx.telegraphCircle(this.lockTarget, 2.6, 0.8, 0xffc24a);
        this.game.audio.play('poison', { pitch: 0.8 });
      }
    } else if (this.state === 'cast') {
      if (this.stateT > 0.8) {
        this.state = 'idle'; this.stateT = 0;
        this.game.poisonClouds.push({ pos: this.lockTarget.clone(), radius: 2.6, time: 4, dps: 8, hostile: true, tick: 0 });
        this.game.vfx.decal(this.lockTarget, this.game.vfx.texPoison, 2.6, 4, 0x8fe04a, 0.7);
        this.game.vfx.burst(new THREE.Vector3(this.lockTarget.x, 0.3, this.lockTarget.z), [0x8fe04a, 0x4e8f1f], 18, { speed: 3, life: 0.6, size: 1.1, gravity: -1 });
      }
    }
    if (this.cooldown > 0) this.cooldown -= dt;
  }

  updateZealot(dt, dist, dir, toP, speedMul) {
    this.stateT += dt;
    this.facing = Math.atan2(dir.x, dir.z);
    const rune = this.mesh.userData.parts.rune;
    if (rune) rune.material.emissiveIntensity = 2.5 + Math.sin(this.game.time * 8) * 1.2;
    if (!this.fuse) {
      if (dist > 1.2) this.pos.addScaledVector(dir, this.speed * speedMul * dt);
      if (dist < 2.8) {
        this.fuse = true;
        this.state = 'fuse'; this.stateT = 0;
        this.game.vfx.telegraphCircle(this.pos, 3.0, 1.3, 0xffc24a);
        this.game.audio.play('bell', { pitch: 1.6 });
      }
    } else if (this.state === 'fuse') {
      if (this.stateT > 1.3) {
        this.state = 'boom';
        const p = this.pos.clone();
        this.game.vfx.ring(p, 0xff6a2a, { from: 0.4, to: 3.2, life: 0.35 });
        this.game.vfx.burst(p, [0xff6a2a, 0xffb03a, 0x333333], 30, { speed: 7, life: 0.6, size: 1.4, gravity: 3 });
        this.game.vfx.shake(0.3);
        this.game.audio.play('explode');
        if (this.game.player.pos.distanceTo(p) < 3.0 + this.game.player.radius) {
          this.game.player.takeDamage(this.damage, '无面信徒的自爆');
        }
        this.die({ selfDestruct: true });
      }
    }
  }

  updateMonk(dt, dist, dir, toP, speedMul) {
    this.stateT += dt;
    const player = this.game.player;
    this.facing = Math.atan2(dir.x, dir.z);
    if (this.state === 'idle' || this.state === 'chase') {
      this.state = 'chase';
      if (dist > 2.4) this.pos.addScaledVector(dir, this.speed * speedMul * dt);
      if (this.cooldown <= 0 && dist < 3.4) {
        this.state = 'windup'; this.stateT = 0; this.cooldown = 2.4;
        const p = this.pos.clone().addScaledVector(dir, 1.0);
        this.game.vfx.telegraphCircle(p, 3.0, 0.9, 0xffc24a);
        this.game.audio.play('boss', { pitch: 1.4 });
      }
    } else if (this.state === 'windup') {
      this.facing = Math.atan2(dir.x, dir.z);
      if (this.stateT > 0.9) {
        this.state = 'slam'; this.stateT = 0;
        const p = this.pos.clone().addScaledVector(new THREE.Vector3(Math.sin(this.facing), 0, Math.cos(this.facing)), 1.0);
        this.game.vfx.ring(p, 0xffb060, { from: 0.4, to: 3.2, life: 0.35 });
        this.game.vfx.burst(p, [0xffb060, 0x555555], 26, { speed: 7, life: 0.5, size: 1.3, gravity: 5 });
        this.game.vfx.shake(0.3);
        this.game.audio.play('slam');
        if (player.pos.distanceTo(p) < 3.0 + player.radius) player.takeDamage(this.damage, '铁面修道士的重锤');
        this.game.hitstop = Math.max(this.game.hitstop, 0.05);
      }
    } else if (this.state === 'slam') {
      this.mesh.userData.parts.hammerPivot.rotation.x = Math.sin(Math.min(1, this.stateT / 0.25) * Math.PI) * 1.2;
      if (this.stateT > 0.8) { this.state = 'chase'; this.stateT = 0; this.mesh.userData.parts.hammerPivot.rotation.x = 0; }
    }
    if (this.cooldown > 0) this.cooldown -= dt;
  }

  applyFlash(v) {
    for (const m of this.mats) {
      if (!m.material || !m.material.emissive) continue;
      if (v > 0) {
        m.material.emissive.setHex(0xffffff);
        m.material.emissiveIntensity = 2.4;
      } else {
        m.material.emissive.copy(m.userData.baseEmissive);
        m.material.emissiveIntensity = m.userData.baseIntensity;
      }
    }
  }

  updateBar() {
    if (this.bar) this.game.ui.positionEnemyBar(this.bar, this);
  }

  takeDamage(amount, opts = {}) {
    if (!this.alive) return;
    if (this.game.boss && this.game.boss === this && this.game.boss.invuln > 0) return;
    let dmg = amount;
    if (this.shield && this.state !== 'slam') {
      const fromDir = opts.from ? new THREE.Vector3().subVectors(opts.from, this.pos).setY(0).normalize() : new THREE.Vector3(0, 0, 1);
      const front = new THREE.Vector3(Math.sin(this.facing), 0, Math.cos(this.facing));
      if (fromDir.dot(front) > 0.1) dmg *= 0.2;
    }
    if (this.armorBreak > 0) dmg *= 1.3;
    dmg = Math.max(1, dmg);
    this.hp -= dmg;
    this.flash = 0.06;
    this.game.damageNumber(this.pos.clone().add(new THREE.Vector3(0, this.height || 1.4, 0)), Math.round(dmg), opts.element || 'physical', opts.crit);
    if (!opts.silent) {
      this.game.vfx.burst(new THREE.Vector3(this.pos.x, 1.0, this.pos.z), opts.element === 'fire' ? [0xff6a2a, 0xffb03a] : opts.element === 'ice' ? [0x8fe4ff, 0xffffff] : [0xc23a44, 0xe8e2d6], 6, { speed: 3, life: 0.28, size: 0.8 });
      if (opts.knockback && !this.isBoss) {
        const kb = opts.knockback;
        const dir = opts.from ? new THREE.Vector3().subVectors(this.pos, opts.from).setY(0).normalize() : new THREE.Vector3(0, 0, 1);
        this.knock.addScaledVector(dir, kb);
      }
      this.game.player.ember = Math.min(100, this.game.player.ember + 3);
    }
    if (this.hp <= 0) this.die(opts);
  }

  die(opts = {}) {
    if (!this.alive) return;
    this.alive = false;
    this.game.audio.play('explode', { pitch: 1.4 });
    this.game.vfx.burst(new THREE.Vector3(this.pos.x, 1.0, this.pos.z), [0x5a3b32, 0xff6a2a, 0x333333], 28, { speed: 5, life: 0.8, size: 1.3, gravity: 6 });
    this.game.vfx.decal(this.pos, this.game.vfx.texFire, 1.0, 1.2, 0xff6a2a, 0.5);
    if (this.poison && this.game.player && this.game.player.has('plagueSeed')) {
      this.game.poisonClouds.push({ pos: this.pos.clone(), radius: 2.6, time: 3.5, dps: 11, hostile: false, tick: 0 });
      this.game.vfx.decal(this.pos, this.game.vfx.texPoison, 2.6, 3.5, 0x8fe04a, 0.65);
    }
    this.game.scene.remove(this.mesh);
    if (this.bar) this.game.ui.removeEnemyBar(this.bar);
    this.game.onEnemyKilled(this, opts);
  }
}

// ---------------------------------------------------------------------------
// Boss
// ---------------------------------------------------------------------------

export class Boss {
  constructor(game, pos, opts = {}) {
    this.game = game;
    this.isBoss = true;
    this.type = 'boss';
    this.variant = opts.variant || 'pendulum';
    this.moveSpeed = 1.3;
    this.name = this.variant === 'plague' ? '疫潮圣母' : this.variant === 'collector' ? '无面收藏家' : this.variant === 'eye' ? '卡尔杜恩之眼' : this.variant === 'twin' ? '双生低语者' : '钟摆主教';
    this.subtitle = this.variant === 'plague' ? 'PLAGUE MATRON' : this.variant === 'collector' ? 'THE FACELESS COLLECTOR' : this.variant === 'eye' ? 'THE EYE OF KALDUN' : this.variant === 'twin' ? 'TWIN WHISPERERS' : 'BISHOP OF THE PENDULUM';
    this.pos = pos.clone();
    this.radius = this.variant === 'plague' ? 1.7 : 1.6;
    this.height = 4.4;
    this.maxHp = opts.hp || 1650;
    this.hp = this.maxHp;
    this.alive = true;
    this.phase = 1;
    this.invuln = 0;
    this.flash = 0;
    this.stagger = 0;
    this.slow = 0;
    this.armorBreak = 0;
    this.state = 'idle';
    this.stateT = 0;
    this.cooldown = 1.8;
    this.facing = Math.PI;
    this.mesh = createBossMesh(this.variant);
    this.twinOffset = 3.2;
    if (this.variant === 'twin') {
      this.twinMesh = createBossMesh('twin');
      this.twinMesh.scale.setScalar(0.82);
      this.twinMesh.position.set(this.twinOffset, 0, 0);
      this.mesh.add(this.twinMesh);
    }
    this.mesh.position.copy(this.pos);
    this.mesh.rotation.y = this.facing;
    game.scene.add(this.mesh);
    this.mats = [];
    this.mesh.traverse((o) => {
      if (o.isMesh && o.material && o.material.emissive) {
        o.userData.baseEmissive = o.material.emissive.clone();
        o.userData.baseIntensity = o.material.emissiveIntensity || 1;
        this.mats.push(o);
      }
    });
    this.attackCount = 0;
    this.summoned = false;
    this.bellDone = false;
    this.sweep = null;
    this.bar = null;
    this.totemsUsed = false;
    this.drownDone = false;
    this.stealUsed = false;
    this.collapseUsed = false;
    this.game.audio.play('boss');
    this.game.vfx.shake(0.4);
    this.intro();
  }

  intro() {
    this.invuln = 1.6;
    this.game.vfx.ring(this.pos, 0xffc24a, { from: 0.5, to: 12, life: 1.2, opacity: 1 });
    this.game.vfx.burst(this.pos, [0xffc24a, 0xffffff], 60, { speed: 6, life: 1.2, size: 1.4, gravity: -1 });
    this.game.ui.setBossBar(this);
    this.game.toast(this.variant === 'plague' ? '疫潮圣母 · 溺亡的摇篮' : this.variant === 'collector' ? '无面收藏家 · 你的技能归我了' : this.variant === 'eye' ? '卡尔杜恩之眼 · 凝视开始' : this.variant === 'twin' ? '双生低语者 · 二重唱开始' : '钟摆主教 · 第一声钟鸣');
  }

  update(dt) {
    if (!this.alive) return;
    this.invuln = Math.max(0, this.invuln - dt);
    this.flash = Math.max(0, this.flash - dt);
    this.slow = Math.max(0, this.slow - dt);
    this.armorBreak = Math.max(0, this.armorBreak - dt);
    if (this.flash > 0) this.applyFlash(1); else this.applyFlash(0);

    // pendulum idle sway
    const parts = this.mesh.userData.parts;
    parts.pendPivot.rotation.x = Math.sin(this.game.time * 1.2) * 0.08;
    parts.bell.rotation.z = Math.sin(this.game.time * 2.2) * 0.12;
    parts.eye.material.emissiveIntensity = 3 + Math.sin(this.game.time * 4) * 0.8;

    if (this.invuln > 0) return;

    if (this.variant === 'plague') {
      let totems = 0;
      for (const e of this.game.enemies) if (e.alive && e.type === 'totem') totems++;
      if (totems > 0) this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.010 * totems * dt);
    }

    const player = this.game.player;
    const toP = player.pos.clone().sub(this.pos);
    const dist = toP.length();
    const dir = dist > 0.001 ? toP.clone().normalize() : new THREE.Vector3(0, 0, 1);
    const minD = this.radius + player.radius + 0.15;
    if (dist < minD) {
      player.pos.addScaledVector(dir, minD - dist);
      player.pos.x = clamp(player.pos.x, -13.4, 13.4);
      player.pos.z = clamp(player.pos.z, -13.4, 13.4);
    }

    if (this.sweep) {
      this.updateSweep(dt);
      return;
    }

    if (this.state === 'idle' || this.state === 'chase') {
      this.state = 'chase';
      this.facing += angleDelta(this.facing, Math.atan2(dir.x, dir.z)) * Math.min(1, dt * 2.2);
      if (dist > 6) this.pos.addScaledVector(dir, this.moveSpeed * dt);
      else if (dist < 4) this.pos.addScaledVector(dir, -this.moveSpeed * 0.6 * dt);
      this.cooldown -= dt;
      if (this.cooldown <= 0) this.chooseAttack();
    } else if (this.state === 'cast') {
      this.stateT += dt;
      if (this.stateT > this.castDuration) {
        this.state = 'idle'; this.stateT = 0; this.cooldown = rand(1.8, 2.6);
      }
    }
    this.mesh.position.copy(this.pos);
    this.mesh.rotation.y = this.facing;
  }

  twinPos() {
    const a = this.facing;
    return this.pos.clone().add(new THREE.Vector3(Math.cos(a) * this.twinOffset, 0, -Math.sin(a) * this.twinOffset));
  }

  twinChoose() {
    const opts = this.phase === 1 ? ['resonance', 'choir'] : this.phase === 2 ? ['resonance', 'choir', 'swap', 'duet'] : ['resonance', 'choir', 'swap', 'duet'];
    const pick = choice(opts);
    this.attackCount++;
    if (pick === 'resonance') this.doResonance();
    else if (pick === 'choir') this.doChoir();
    else if (pick === 'swap') this.doSwap();
    else if (pick === 'duet') this.doDuet();
  }

  lineDist(p, a, b) {
    const ab = new THREE.Vector3().subVectors(b, a);
    const t = clamp(new THREE.Vector3().subVectors(p, a).dot(ab) / Math.max(0.0001, ab.lengthSq()), 0, 1);
    return p.distanceTo(a.clone().addScaledVector(ab, t));
  }

  doResonance() {
    this.state = 'cast'; this.stateT = 0; this.castDuration = 1.9;
    this.game.audio.play('bell');
    this.game.toast('共鸣波 · 远离双生落点');
    const t = this.twinPos();
    for (const p of [this.pos.clone(), t]) {
      this.game.vfx.telegraphCircle(p, 3.0, 0.9, 0xffc24a);
      this.game.schedule(0.95, () => {
        this.game.vfx.ring(p, 0x9fe8ff, { from: 0.4, to: 3.4, life: 0.35 });
        this.game.vfx.burst(p, [0x9fe8ff, 0xffffff], 22, { speed: 5, life: 0.5, size: 1.2 });
        if (this.game.player.pos.distanceTo(p) < 3.0 + this.game.player.radius) this.game.player.takeDamage(20, '共鸣波');
      });
    }
    this.game.schedule(2.0, () => { this.state = 'idle'; this.stateT = 0; this.cooldown = 2.0; });
  }

  doChoir() {
    this.state = 'cast'; this.stateT = 0; this.castDuration = 1.8;
    this.game.audio.play('chain', { pitch: 0.8 });
    this.game.toast('合唱光束 · 站到连线外');
    const a = this.pos.clone().setY(1.2);
    const b = this.twinPos().setY(1.2);
    this.game.vfx.beam(a, b, 0x6fa8c9, 0.05, 0.9);
    this.game.schedule(0.9, () => {
      this.game.vfx.beam(a, b, 0xb36bff, 0.16, 0.35);
      this.game.vfx.shake(0.2);
      if (this.lineDist(this.game.player.pos.clone().setY(1.2), a, b) < 1.2) this.game.player.takeDamage(24, '合唱光束');
    });
    this.game.schedule(1.9, () => { this.state = 'idle'; this.stateT = 0; this.cooldown = 2.1; });
  }

  doSwap() {
    this.state = 'cast'; this.stateT = 0; this.castDuration = 1.6;
    this.game.audio.play('dash');
    this.game.toast('换位斩 · 离开连线');
    const oldTwin = this.twinPos();
    this.game.vfx.burst(this.pos, [0x9fe8ff, 0xffffff], 26, { speed: 5, life: 0.6, size: 1.3 });
    this.game.vfx.burst(oldTwin, [0x9fe8ff, 0xffffff], 26, { speed: 5, life: 0.6, size: 1.3 });
    this.pos.copy(oldTwin);
    this.twinOffset *= -1;
    this.x = this.pos.x;
    this.game.schedule(0.35, () => {
      const a = this.pos.clone().setY(1.2);
      const b = this.twinPos().setY(1.2);
      this.game.vfx.beam(a, b, 0xb36bff, 0.12, 0.35);
      if (this.lineDist(this.game.player.pos.clone().setY(1.2), a, b) < 1.2) this.game.player.takeDamage(22, '换位斩');
    });
    this.game.schedule(1.7, () => { this.state = 'idle'; this.stateT = 0; this.cooldown = 2.0; });
  }

  doDuet() {
    this.state = 'cast'; this.stateT = 0; this.castDuration = 2.0;
    this.game.audio.play('fan', { pitch: 0.7 });
    this.game.toast('二重唱 · 双重弹幕');
    const origins = [this.pos.clone().setY(1.8), this.twinPos().setY(1.8)];
    this.game.schedule(0.7, () => {
      for (const o of origins) {
        for (let i = 0; i < 10; i++) {
          if (i % 3 === 0) continue;
          const a = (i / 10) * TAU + this.facing;
          this.game.spawnEnemyProjectile(o, new THREE.Vector3(Math.cos(a), 0, Math.sin(a)), 10, 0x9fe8ff, 8);
        }
      }
      this.game.audio.play('fan', { pitch: 0.9 });
    });
    this.game.schedule(2.1, () => { this.state = 'idle'; this.stateT = 0; this.cooldown = 2.2; });
  }

  chooseAttack() {
    if (this.variant === 'plague') { this.plagueChoose(); return; }
    if (this.variant === 'collector') { this.collectorChoose(); return; }
    if (this.variant === 'eye') { this.eyeChoose(); return; }
    if (this.variant === 'twin') { this.twinChoose(); return; }
    const opts = this.phase === 1 ? ['sweep', 'bells'] : this.phase === 2 ? ['sweep', 'bells', 'chain', 'summon'] : ['sweep', 'bells', 'chain'];
    let pick = choice(opts);
    if (pick === 'summon' && this.summoned) pick = 'bells';
    if (this.phase === 1 && this.attackCount === 0) pick = 'sweep';
    this.attackCount++;
    if (pick === 'sweep') this.doPendulumSweep();
    else if (pick === 'bells') this.doBells();
    else if (pick === 'chain') this.doChain();
    else if (pick === 'summon') this.doSummon();
  }

  collectorChoose() {
    const opts = this.phase === 1 ? ['burst', 'slash'] : this.phase === 2 ? ['burst', 'slash', 'cages', 'steal'] : ['burst', 'cages', 'steal', 'adds'];
    let pick = choice(opts);
    if (pick === 'steal' && this.stealUsed) pick = 'cages';
    if (pick === 'adds' && this.summoned) pick = 'burst';
    this.attackCount++;
    if (pick === 'burst') this.doMirrorBurst();
    else if (pick === 'slash') this.doGallerySlash();
    else if (pick === 'cages') this.doCages();
    else if (pick === 'steal') this.doSteal();
    else if (pick === 'adds') this.doCollectorAdds();
  }

  eyeChoose() {
    const opts = this.phase === 1 ? ['gaze', 'meteors'] : this.phase === 2 ? ['gaze', 'meteors', 'gravity', 'echo'] : ['gaze', 'meteors', 'gravity', 'collapse'];
    let pick = choice(opts);
    if (pick === 'collapse' && this.collapseUsed) pick = 'meteors';
    if (pick === 'echo' && this.summoned) pick = 'gaze';
    this.attackCount++;
    if (pick === 'gaze') this.doGaze();
    else if (pick === 'meteors') this.doMeteors();
    else if (pick === 'gravity') this.doGravity();
    else if (pick === 'echo') this.doMemoryEcho();
    else if (pick === 'collapse') this.doCollapse();
  }

  plagueChoose() {
    const opts = this.phase === 1 ? ['cone', 'puddles'] : this.phase === 2 ? ['cone', 'puddles', 'rats', 'totems'] : ['cone', 'puddles', 'rats', 'drown'];
    let pick = choice(opts);
    if (pick === 'totems' && this.totemsUsed) pick = 'puddles';
    if (pick === 'drown' && this.drownDone) pick = 'cone';
    this.attackCount++;
    if (pick === 'cone') this.doPlagueCone();
    else if (pick === 'puddles') this.doPlaguePuddles();
    else if (pick === 'rats') this.doPlagueRats();
    else if (pick === 'totems') this.doPlagueTotems();
    else if (pick === 'drown') this.doDrown();
  }

  doPendulumSweep() {
    this.state = 'cast'; this.stateT = 0; this.castDuration = 1.7;
    this.game.audio.play('bell');
    this.game.toast('钟摆横扫 · 绕到主教身后');
    const arc = Math.PI;
    const start = this.facing - Math.PI / 2;
    this.game.vfx.sector(this.pos, 16, start, arc, 0xffc24a, 1.0, 0.10);
    this.game.vfx.sector(this.pos, 16, start, arc, 0xffc24a, 1.0, 0.32, 0.97);
    this.game.vfx.sector(this.pos, 15.5, start + Math.PI, arc, 0x6fd2ff, 1.0, 0.05);
    for (const a of [start, start + arc]) {
      const p = this.pos.clone().add(new THREE.Vector3(Math.sin(a) * 15, 0, Math.cos(a) * 15));
      this.game.vfx.beam(this.pos.clone().setY(0.1), p.setY(0.1), 0xffc24a, 0.06, 1.0);
    }
    this.game.schedule(1.0, () => {
      this.sweep = {
        t: 0, speed: 16, from: 1.4, max: 20, start, arc, hit: false,
        trail: 0,
      };
      this.game.audio.play('slam');
      this.game.vfx.shake(0.25);
      this.mesh.userData.parts.pendPivot.rotation.z = 1.2;
    });
    this.game.schedule(1.9, () => {
      this.sweep = null;
      this.state = 'idle'; this.stateT = 0; this.cooldown = 2.0;
      this.mesh.userData.parts.pendPivot.rotation.z = 0;
    });
  }

  updateSweep(dt) {
    const s = this.sweep;
    s.t += dt;
    const r = s.from + s.speed * s.t;
    s.trail += dt;
    if (s.trail > 0.035) {
      s.trail = 0;
      this.game.vfx.sector(this.pos, r, s.start, s.arc, 0xffc24a, 0.16, 0.30, 0.92);
    }
    const player = this.game.player;
    const d = player.pos.distanceTo(this.pos);
    if (!s.hit && Math.abs(d - r) < 0.9) {
      const a = Math.atan2(player.pos.x - this.pos.x, player.pos.z - this.pos.z);
      const inArc = Math.abs(angleDelta(s.start + s.arc / 2, a)) < s.arc / 2;
      if (inArc) {
        s.hit = true;
        player.takeDamage(26, '钟摆横扫');
      }
    }
    if (r > s.max) {
      this.sweep = null;
      this.state = 'idle'; this.stateT = 0; this.cooldown = 1.8;
      this.mesh.userData.parts.pendPivot.rotation.z = 0;
    }
  }

  doBells() {
    this.state = 'cast'; this.stateT = 0; this.castDuration = 2.4;
    this.game.audio.play('bell');
    this.game.toast('丧钟三鸣 · 远离地面钟环');
    for (let i = 0; i < 3; i++) {
      const p = this.game.player.pos.clone().add(new THREE.Vector3(rand(-4, 4), 0, rand(-3, 5)));
      p.x = clamp(p.x, -11, 11); p.z = clamp(p.z, -11, 11);
      this.game.vfx.telegraphCircle(p, 2.5, 0.9, 0xffc24a);
      this.game.schedule(1.0 + i * 0.22, () => {
        this.game.vfx.ring(p, 0xffc24a, { from: 0.4, to: 2.8, life: 0.35 });
        this.game.vfx.burst(p, [0xffc24a, 0xffffff], 20, { speed: 6, life: 0.5, size: 1.3 });
        this.game.vfx.shake(0.15);
        this.game.audio.play('bell', { pitch: 1.2 + i * 0.1 });
        if (this.game.player.pos.distanceTo(p) < 2.5 + this.game.player.radius) this.game.player.takeDamage(16, '丧钟');
      });
    }
    this.game.schedule(2.5, () => { this.state = 'idle'; this.stateT = 0; this.cooldown = 2.1; });
  }

  doChain() {
    this.state = 'cast'; this.stateT = 0; this.castDuration = 1.4;
    const p0 = this.pos.clone().setY(1.8);
    const p1 = this.game.player.pos.clone().setY(1.0);
    const mid = p0.clone().lerp(p1, 0.5);
    const ang = Math.atan2(p1.x - p0.x, p1.z - p0.z);
    this.game.vfx.telegraphRect(mid, 0.8, p0.distanceTo(p1), 0.7, ang);
    this.game.audio.play('slash', { pitch: 0.6 });
    this.game.schedule(0.75, () => {
      this.game.vfx.beam(p0, p1, 0xffc24a, 0.14, 0.25);
      this.game.vfx.burst(p1, [0xffc24a, 0xffffff], 18, { speed: 5, life: 0.4, size: 1.2 });
      this.game.vfx.shake(0.2);
      const d = this.game.player.pos.distanceTo(this.pos);
      const a = Math.atan2(this.game.player.pos.x - this.pos.x, this.game.player.pos.z - this.pos.z);
      if (Math.abs(angleDelta(ang, a)) < 0.3 && d < 12) {
        this.game.player.takeDamage(22, '锁链牵引');
        const pull = this.pos.clone().sub(this.game.player.pos).setY(0).normalize();
        this.game.player.pos.addScaledVector(pull, 2.5);
      }
      this.game.audio.play('hit', { pitch: 0.6 });
    });
    this.game.schedule(1.5, () => { this.state = 'idle'; this.stateT = 0; this.cooldown = 2.2; });
  }

  doSummon() {
    this.state = 'cast'; this.stateT = 0; this.castDuration = 2.0;
    this.summoned = true;
    this.game.toast('主教召唤侍从');
    this.game.vfx.ring(this.pos, 0x9fe8ff, { from: 0.5, to: 5, life: 1.8 });
    this.game.audio.play('boss', { pitch: 1.2 });
    this.game.schedule(1.2, () => {
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * TAU + this.facing;
        const p = this.pos.clone().add(new THREE.Vector3(Math.cos(a) * 4.5, 0, Math.sin(a) * 4.5));
        p.x = clamp(p.x, -12, 12); p.z = clamp(p.z, -12, 12);
        this.game.vfx.burst(p, [0x6fd2ff, 0xffffff], 24, { speed: 3, life: 0.6, size: 1.2, gravity: -2 });
        this.game.spawnEnemy('acolyte', p, { summoned: true });
      }
    });
    this.game.schedule(2.1, () => { this.state = 'idle'; this.stateT = 0; this.cooldown = 2.4; });
  }

  doPlagueCone() {
    this.state = 'cast'; this.stateT = 0; this.castDuration = 1.8;
    this.game.audio.play('poison');
    this.game.toast('疫潮喷吐 · 离开正面扇形');
    const toP = this.game.player.pos.clone().sub(this.pos);
    if (toP.lengthSq() < 0.01) toP.set(0, 0, 1);
    const ang = Math.atan2(toP.x, toP.z);
    this.game.vfx.sector(this.pos, 8.5, ang - 0.58, 1.16, 0xffc24a, 1.0, 0.12);
    this.game.vfx.sector(this.pos, 8.5, ang - 0.58, 1.16, 0xffc24a, 1.0, 0.32, 0.96);
    this.game.schedule(0.95, () => {
      const p = this.game.player;
      const d = p.pos.distanceTo(this.pos);
      const a = Math.atan2(p.pos.x - this.pos.x, p.pos.z - this.pos.z);
      if (d < 8.5 && Math.abs(angleDelta(ang, a)) < 0.58) p.takeDamage(20, '疫潮喷吐');
      const dir = toP.clone().setY(0).normalize();
      for (let i = 0; i < 3; i++) {
        const q = this.pos.clone().addScaledVector(dir, 2.6 + i * 2.2);
        this.game.poisonClouds.push({ pos: q, radius: 1.9, time: 3, dps: 7, hostile: true, tick: 0 });
        this.game.vfx.decal(q, this.game.vfx.texPoison, 1.9, 3, 0x8fe04a, 0.65);
        this.game.vfx.burst(new THREE.Vector3(q.x, 0.3, q.z), [0x8fe04a, 0x4e8f1f], 16, { speed: 3.5, life: 0.6, size: 1.2, gravity: -1 });
      }
      this.game.vfx.shake(0.18);
      this.game.audio.play('poison', { pitch: 0.7 });
    });
    this.game.schedule(1.9, () => { this.state = 'idle'; this.stateT = 0; this.cooldown = 2.2; });
  }

  doPlaguePuddles() {
    this.state = 'cast'; this.stateT = 0; this.castDuration = 2.0;
    this.game.audio.play('poison', { pitch: 1.1 });
    this.game.toast('瘴气池 · 不要停在原地');
    const base = this.game.player.pos.clone();
    for (let i = 0; i < 3; i++) {
      const p = base.clone().add(new THREE.Vector3(rand(-4.5, 4.5), 0, rand(-4.5, 4.5)));
      p.x = clamp(p.x, -11, 11); p.z = clamp(p.z, -11, 11);
      this.game.vfx.telegraphCircle(p, 2.5, 0.9, 0xffc24a);
      this.game.schedule(1.0, () => {
        this.game.poisonClouds.push({ pos: p, radius: 2.5, time: 4.5, dps: 8, hostile: true, tick: 0 });
        this.game.vfx.decal(p, this.game.vfx.texPoison, 2.5, 4.5, 0x8fe04a, 0.7);
        this.game.vfx.burst(new THREE.Vector3(p.x, 0.3, p.z), [0x8fe04a, 0x4e8f1f], 22, { speed: 4, life: 0.7, size: 1.3, gravity: -1 });
      });
    }
    this.game.schedule(2.1, () => { this.state = 'idle'; this.stateT = 0; this.cooldown = 2.0; });
  }

  doPlagueRats() {
    this.state = 'cast'; this.stateT = 0; this.castDuration = 2.0;
    this.game.audio.play('boss', { pitch: 1.3 });
    this.game.toast('鼠群分娩 · 清掉小怪');
    this.game.schedule(1.1, () => {
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * TAU + this.facing;
        const p = this.pos.clone().add(new THREE.Vector3(Math.cos(a) * 4.2, 0, Math.sin(a) * 4.2));
        p.x = clamp(p.x, -12, 12); p.z = clamp(p.z, -12, 12);
        this.game.vfx.burst(p, [0x9fe05a, 0x8fe04a, 0x333333], 20, { speed: 3, life: 0.6, size: 1.2, gravity: -1 });
        this.game.spawnEnemy('thrall', p, { hpMul: 0.55, summoned: true });
      }
    });
    this.game.schedule(2.1, () => { this.state = 'idle'; this.stateT = 0; this.cooldown = 2.2; });
  }

  doPlagueTotems() {
    this.state = 'cast'; this.stateT = 0; this.castDuration = 2.2;
    this.totemsUsed = true;
    this.game.audio.play('bell', { pitch: 0.8 });
    this.game.toast('圣愈图腾 · 优先拆掉');
    this.game.vfx.ring(this.pos, 0x9fe05a, { from: 0.5, to: 6, life: 1.6 });
    this.game.schedule(1.2, () => {
      for (const sx of [-1, 1]) {
        const p = this.pos.clone().add(new THREE.Vector3(5.2 * sx, 0, rand(-1, 1)));
        p.x = clamp(p.x, -12, 12);
        this.game.spawnEnemy('totem', p, { hpMul: 1 });
        this.game.vfx.burst(p, [0x9fe05a, 0xffffff], 24, { speed: 2.5, life: 0.8, size: 1.2, gravity: -1 });
      }
    });
    this.game.schedule(2.3, () => { this.state = 'idle'; this.stateT = 0; this.cooldown = 2.0; });
  }

  doDrown() {
    this.drownDone = true;
    this.state = 'cast'; this.stateT = 0; this.castDuration = 3.6;
    this.game.audio.play('boss');
    this.game.toast('溺亡之环 · 按亮起的顺序躲避');
    const n = 8;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      const p = new THREE.Vector3(Math.cos(a) * 6.8, 0, Math.sin(a) * 6.8);
      this.game.schedule(0.35 + i * 0.3, () => {
        this.game.vfx.telegraphCircle(p, 2.2, 0.55, 0xffc24a);
        this.game.audio.play('bell', { pitch: 1.2 + i * 0.02 });
        this.game.schedule(0.55, () => {
          this.game.vfx.pillar(p, 0x9fe05a, 7, 0.4);
          this.game.vfx.ring(p, 0x9fe05a, { from: 0.3, to: 2.4, life: 0.3 });
          this.game.vfx.burst(p, [0x9fe05a, 0x4e8f1f], 26, { speed: 5, life: 0.6, size: 1.4, gravity: 1 });
          if (this.game.player.pos.distanceTo(p) < 2.2 + this.game.player.radius) this.game.player.takeDamage(22, '溺亡之环');
        });
      });
    }
    this.game.schedule(3.7, () => { this.state = 'idle'; this.stateT = 0; this.cooldown = 2.4; });
  }

  doMirrorBurst() {
    this.state = 'cast'; this.stateT = 0; this.castDuration = 1.7;
    this.game.audio.play('chain', { pitch: 0.7 });
    this.game.toast('镜面弹幕 · 穿过缺口');
    this.game.vfx.ring(this.pos, 0xb36bff, { from: 2, to: 12, life: 0.8, opacity: 0.45 });
    this.game.schedule(0.8, () => {
      for (let i = 0; i < 12; i++) {
        if (i % 4 === 0) continue;
        const a = (i / 12) * TAU;
        const dir = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
        this.game.spawnEnemyProjectile(this.pos.clone().setY(1.8), dir, 11, 0xb36bff);
      }
      this.game.vfx.ring(this.pos, 0xb36bff, { from: 0.5, to: 3, life: 0.3 });
      this.game.audio.play('fan', { pitch: 0.8 });
    });
    this.game.schedule(1.8, () => { this.state = 'idle'; this.stateT = 0; this.cooldown = 2.0; });
  }

  doGallerySlash() {
    this.state = 'cast'; this.stateT = 0; this.castDuration = 1.6;
    const toP = this.game.player.pos.clone().sub(this.pos);
    const ang = Math.atan2(toP.x, toP.z);
    this.game.toast('画框斩 · 离开正面');
    this.game.vfx.sector(this.pos, 6.2, ang - 0.6, 1.2, 0xffc24a, 0.75, 0.14);
    this.game.vfx.sector(this.pos, 6.2, ang - 0.6, 1.2, 0xffc24a, 0.75, 0.3, 0.95);
    this.game.schedule(0.8, () => {
      const p = this.game.player;
      const d = p.pos.distanceTo(this.pos);
      const a = Math.atan2(p.pos.x - this.pos.x, p.pos.z - this.pos.z);
      if (d < 6.2 && Math.abs(angleDelta(ang, a)) < 0.6) p.takeDamage(24, '画框斩');
      this.game.vfx.slash(this.pos, new THREE.Vector3(Math.sin(ang), 0, Math.cos(ang)), 0xb36bff, { radius: 5.8, arc: 1.2, life: 0.25 });
      this.game.audio.play('slash', { pitch: 0.7 });
    });
    this.game.schedule(1.7, () => { this.state = 'idle'; this.stateT = 0; this.cooldown = 1.9; });
  }

  doCages() {
    this.state = 'cast'; this.stateT = 0; this.castDuration = 1.9;
    this.game.toast('镜框牢笼 · 离开方框');
    for (let i = 0; i < 3; i++) {
      const p = this.game.player.pos.clone().add(new THREE.Vector3(rand(-5, 5), 0, rand(-5, 5)));
      p.x = clamp(p.x, -11, 11); p.z = clamp(p.z, -11, 11);
      this.game.vfx.telegraphCircle(p, 2.2, 0.85, 0xffc24a);
      this.game.schedule(0.95, () => {
        this.game.vfx.ring(p, 0xb36bff, { from: 0.4, to: 2.4, life: 0.3 });
        this.game.vfx.pillar(p, 0xb36bff, 4, 0.35);
        if (this.game.player.pos.distanceTo(p) < 2.2 + this.game.player.radius) this.game.player.takeDamage(18, '镜框牢笼');
      });
    }
    this.game.schedule(2.0, () => { this.state = 'idle'; this.stateT = 0; this.cooldown = 2.1; });
  }

  doSteal() {
    this.state = 'cast'; this.stateT = 0; this.castDuration = 1.3;
    this.stealUsed = true;
    const slots = ['q', 'e', 'c'];
    const slot = choice(slots);
    const p = this.game.player;
    const label = p.skillDefs && p.skillDefs[slot] ? p.skillDefs[slot].name : slot;
    this.game.toast(`收藏家窃取了「${label}」· 8 秒`);
    this.game.vfx.beam(this.pos.clone().setY(2.2), new THREE.Vector3(p.pos.x, 1.2, p.pos.z), 0xb36bff, 0.12, 0.5);
    this.game.audio.play('chain');
    p.cd[slot] = 999;
    this.game.schedule(8, () => { p.cd[slot] = 0; });
    this.game.schedule(1.4, () => { this.state = 'idle'; this.stateT = 0; this.cooldown = 2.0; });
  }

  doCollectorAdds() {
    this.state = 'cast'; this.stateT = 0; this.castDuration = 2.0;
    this.summoned = true;
    this.game.toast('收藏家展开画廊 · 增援出现');
    this.game.schedule(1.0, () => {
      for (let i = 0; i < 2; i++) {
        const a = (i / 2) * Math.PI + this.facing;
        const q = this.pos.clone().add(new THREE.Vector3(Math.cos(a) * 4.5, 0, Math.sin(a) * 4.5));
        q.x = clamp(q.x, -12, 12); q.z = clamp(q.z, -12, 12);
        this.game.spawnEnemy('acolyte', q, { hpMul: 0.8, summoned: true });
        this.game.vfx.burst(q, [0xb36bff, 0xffffff], 20, { speed: 3, life: 0.6, size: 1.2 });
      }
    });
    this.game.schedule(2.1, () => { this.state = 'idle'; this.stateT = 0; this.cooldown = 2.2; });
  }

  doGaze() {
    this.state = 'cast'; this.stateT = 0; this.castDuration = 2.0;
    const toP = this.game.player.pos.clone().sub(this.pos);
    const ang = Math.atan2(toP.x, toP.z);
    this.game.audio.play('boss');
    this.game.toast('凝视射线 · 离开金色扇区');
    this.game.vfx.sector(this.pos, 15, ang - 1.1, 2.2, 0xffc24a, 1.1, 0.14);
    this.game.vfx.sector(this.pos, 15, ang - 1.1, 2.2, 0xffc24a, 1.1, 0.38, 0.96);
    this.game.schedule(1.15, () => {
      const p = this.game.player;
      const a = Math.atan2(p.pos.x - this.pos.x, p.pos.z - this.pos.z);
      if (Math.abs(angleDelta(ang, a)) < 1.1 && p.pos.distanceTo(this.pos) < 15) p.takeDamage(28, '凝视射线');
      this.game.vfx.pillar(this.pos, 0xffe2a0, 12, 0.5);
      this.game.vfx.shake(0.35);
    });
    this.game.schedule(2.1, () => { this.state = 'idle'; this.stateT = 0; this.cooldown = 2.2; });
  }

  doMeteors() {
    this.state = 'cast'; this.stateT = 0; this.castDuration = 2.2;
    this.game.toast('星骸雨 · 六次落点');
    for (let i = 0; i < 6; i++) {
      const p = this.game.player.pos.clone().add(new THREE.Vector3(rand(-6, 6), 0, rand(-6, 6)));
      p.x = clamp(p.x, -11, 11); p.z = clamp(p.z, -11, 11);
      this.game.vfx.telegraphCircle(p, 2.0, 0.9, 0xffc24a);
      this.game.schedule(0.95, () => {
        this.game.vfx.pillar(p, 0xffe2a0, 8, 0.3);
        this.game.vfx.ring(p, 0xffd27a, { from: 0.3, to: 2.0, life: 0.25 });
        if (this.game.player.pos.distanceTo(p) < 2.0 + this.game.player.radius) this.game.player.takeDamage(16, '星骸雨');
      });
    }
    this.game.schedule(2.3, () => { this.state = 'idle'; this.stateT = 0; this.cooldown = 2.1; });
  }

  doGravity() {
    this.state = 'cast'; this.stateT = 0; this.castDuration = 1.9;
    this.game.toast('重力井 · 向外走');
    this.game.vfx.ring(this.pos, 0xffd27a, { from: 1, to: 9, life: 1.2, opacity: 0.5 });
    this.game.schedule(0.9, () => {
      const p = this.game.player;
      if (p.pos.distanceTo(this.pos) < 9) {
        const dir = this.pos.clone().sub(p.pos).setY(0).normalize();
        p.pos.addScaledVector(dir, 4.0);
        p.takeDamage(18, '重力井');
      }
      this.game.vfx.ring(this.pos, 0xffd27a, { from: 0.4, to: 9, life: 0.4, opacity: 0.9 });
      this.game.vfx.shake(0.25);
      this.game.audio.play('slam');
    });
    this.game.schedule(2.0, () => { this.state = 'idle'; this.stateT = 0; this.cooldown = 2.3; });
  }

  doMemoryEcho() {
    this.state = 'cast'; this.stateT = 0; this.castDuration = 2.0;
    this.summoned = true;
    this.game.toast('记忆回响 · 你的影子站了起来');
    this.game.schedule(1.1, () => {
      for (let i = 0; i < 2; i++) {
        const q = this.pos.clone().add(new THREE.Vector3(rand(-5, 5), 0, rand(-3, 3)));
        q.x = clamp(q.x, -12, 12); q.z = clamp(q.z, -12, 12);
        this.game.spawnEnemy('acolyte', q, { hpMul: 1.0, summoned: true });
        this.game.vfx.burst(q, [0xffd27a, 0xffffff], 24, { speed: 4, life: 0.7, size: 1.3 });
      }
    });
    this.game.schedule(2.1, () => { this.state = 'idle'; this.stateT = 0; this.cooldown = 2.2; });
  }

  doCollapse() {
    this.collapseUsed = true;
    this.state = 'cast'; this.stateT = 0; this.castDuration = 3.4;
    this.game.audio.play('boss');
    this.game.toast('终焉之瞳 · 平台在坍塌');
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      const p = new THREE.Vector3(Math.cos(a) * 7.2, 0, Math.sin(a) * 7.2);
      this.game.schedule(0.3 + i * 0.3, () => {
        this.game.vfx.telegraphCircle(p, 2.2, 0.55, 0xffc24a);
        this.game.schedule(0.55, () => {
          this.game.vfx.pillar(p, 0xffe2a0, 9, 0.4);
          this.game.vfx.ring(p, 0xffd27a, { from: 0.3, to: 2.2, life: 0.3 });
          if (this.game.player.pos.distanceTo(p) < 2.2 + this.game.player.radius) this.game.player.takeDamage(22, '终焉之瞳');
        });
      });
    }
    this.game.schedule(3.5, () => { this.state = 'idle'; this.stateT = 0; this.cooldown = 2.4; });
  }

  bellSequence() {
    this.bellDone = true;
    this.state = 'cast'; this.stateT = 0; this.castDuration = 3.4;
    this.game.toast('终末八钟 · 按亮起顺序躲避');
    this.game.audio.play('bell');
    const zones = [];
    const n = 6;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + rand(-0.1, 0.1);
      const p = new THREE.Vector3(Math.cos(a) * 7.5, 0, Math.sin(a) * 7.5);
      zones.push(p);
    }
    zones.forEach((p, i) => {
      this.game.schedule(0.4 + i * 0.32, () => {
        this.game.vfx.telegraphCircle(p, 2.1, 0.55, 0xffc24a);
        this.game.audio.play('bell', { pitch: 1.4 + i * 0.03 });
        this.game.schedule(0.55, () => {
          this.game.vfx.pillar(p, 0xffc24a, 6, 0.35);
          this.game.vfx.ring(p, 0xffc24a, { from: 0.3, to: 2.3, life: 0.25 });
          this.game.vfx.shake(0.1);
          if (this.game.player.pos.distanceTo(p) < 2.1 + this.game.player.radius) this.game.player.takeDamage(24, '终末八钟');
        });
      });
    });
    this.game.schedule(3.5, () => { this.state = 'idle'; this.stateT = 0; this.cooldown = 2.4; });
  }

  applyFlash(v) {
    for (const m of this.mats) {
      if (!m.material || !m.material.emissive) continue;
      if (v > 0) {
        m.material.emissive.setHex(0xffffff);
        m.material.emissiveIntensity = 2.0;
      } else {
        m.material.emissive.copy(m.userData.baseEmissive);
        m.material.emissiveIntensity = m.userData.baseIntensity;
      }
    }
  }

  updateBar() {}

  takeDamage(amount, opts = {}) {
    if (!this.alive || this.invuln > 0) return;
    let dmg = amount;
    if (this.armorBreak > 0) dmg *= 1.25;
    dmg = Math.max(1, dmg);
    this.hp -= dmg;
    this.flash = 0.05;
    this.game.damageNumber(this.pos.clone().add(new THREE.Vector3(0, 3.6, 0)), Math.round(dmg), opts.element || 'physical', opts.crit);
    this.game.vfx.burst(new THREE.Vector3(this.pos.x + rand(-0.6, 0.6), 2.4, this.pos.z + rand(-0.6, 0.6)), [0xc23a44, 0xe8e2d6], 5, { speed: 3, life: 0.25, size: 0.8 });
    this.game.player.ember = Math.min(100, this.game.player.ember + 2);
    if (this.hp <= 0) { this.hp = 0; this.die(); return; }
    const ratio = this.hp / this.maxHp;
    if (this.phase === 1 && ratio < 0.6) this.phaseChange(2);
    else if (this.phase === 2 && ratio < 0.3) this.phaseChange(3);
  }

  phaseChange(n) {
    this.phase = n;
    this.invuln = 1.6;
    this.state = 'cast'; this.stateT = 0; this.castDuration = 1.6;
    this.sweep = null;
    this.cooldown = 2.2;
    this.game.audio.play('boss');
    this.game.vfx.shake(0.6);
    this.game.vfx.ring(this.pos, this.variant === 'plague' ? 0x9fe05a : 0xffc24a, { from: 0.5, to: 16, life: 1.2, opacity: 0.9 });
    this.game.vfx.burst(this.pos, [0xffc24a, 0xff6a2a, 0xffffff], 60, { speed: 8, life: 1.2, size: 1.6 });
    this.game.toast(this.variant === 'plague'
      ? (n === 2 ? '疫潮圣母 · 第二阶段' : '疫潮圣母 · 溺亡之环')
      : (n === 2 ? '钟摆主教 · 第二阶段' : '钟摆主教 · 终末钟鸣'));
    this.game.ui.setBossPhase(n);
    if (n === 3 && this.variant === 'plague') this.game.schedule(1.8, () => this.doDrown());
    else if (n === 3 && this.variant === 'eye') this.game.schedule(1.8, () => this.doCollapse());
    else if (n === 3 && this.variant === 'collector') this.game.schedule(1.4, () => this.doCollectorAdds());
    else if (n === 3 && this.variant === 'twin') { this.moveSpeed = 1.9; this.twinOffset = 3.8; this.game.schedule(1.4, () => this.doDuet()); }
    else if (n === 3 && !this.bellDone) this.game.schedule(1.8, () => this.bellSequence());
  }

  die() {
    if (!this.alive) return;
    this.alive = false;
    this.game.audio.play('death');
    this.game.audio.play('explode', { pitch: 0.6 });
    this.game.vfx.shake(0.8);
    this.game.vfx.ring(this.pos, 0xffc24a, { from: 0.5, to: 20, life: 1.5, opacity: 1 });
    this.game.vfx.burst(this.pos, [0xffc24a, 0xff6a2a, 0xffffff, 0x333333], 90, { speed: 10, life: 1.5, size: 1.8, gravity: 3 });
    this.game.scene.remove(this.mesh);
    this.game.ui.hideBossBar();
    this.game.onBossDefeated(this);
  }
}
