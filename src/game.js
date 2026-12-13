import * as THREE from '../vendor/three.module.js';
import { TAU, clamp, rand, randInt, choice, shuffle, damp, formatTime, angleDelta } from './util.js';
import { buildArena } from './world.js';
import { Player, Enemy, Boss, WEAPONS } from './entities.js';
import { VFX } from './vfx.js';
import { Audio } from './audio.js';
import { UI } from './ui.js';

const META_KEY = 'ashen_echo_meta_v1';

const AFFIX_DEFS = {
  echoWave: { name: '回响剑气', icon: '刃', type: '形', rarity: 'rare', rarityLabel: '异质 · 形', desc: '裂钟斩第三段发射一道 8m 剑气，造成 42 伤害并穿透敌人。' },
  fanSpread: { name: '扇刃增殖', icon: '扇', type: '形', rarity: 'rare', rarityLabel: '异质 · 形', desc: '扇刃回响额外射出 2 道刃光，覆盖更宽，清群能力质变。' },
  burnBrand: { name: '灼痕', icon: '灼', type: '触发', rarity: 'rare', rarityLabel: '异质 · 触发', desc: '火伤附加 4 秒点燃；点燃的敌人死亡时爆炸，对 2.8m 内造成 28 伤害。' },
  frostCore: { name: '霜核', icon: '霜', type: '形', rarity: 'rare', rarityLabel: '异质 · 形', desc: '霜棱穿刺额外留下 3.5 秒冰面，减速 30% 并持续造成伤害。' },
  phaseDash: { name: '相位冲刺', icon: '影', type: '形', rarity: 'rare', rarityLabel: '异质 · 形', desc: '冲刺穿过敌人造成 30 伤害并破甲 3 秒（受到伤害 +30%）。' },
  emberRecycle: { name: '余烬回收', icon: '循', type: '资源', rarity: 'rare', rarityLabel: '异质 · 资源', desc: '每次击杀使所有技能冷却减少 1 秒。' },
  sacrifice: { name: '献祭', icon: '祭', type: '风险', rarity: 'rare', rarityLabel: '异质 · 风险', desc: '技能消耗 8 生命，但冷却缩短 35%。生命不足时无法施放。' },
  doubleCast: { name: '双重施法', icon: '双', type: '触发', rarity: 'relic', rarityLabel: '圣痕 · 触发', desc: 'Q/E/C 有 20% 概率重复施放一次（不重复触发词条）。' },
  conductive: { name: '导电', icon: '雷', type: '形', rarity: 'rare', rarityLabel: '异质 · 形', desc: '电弧链额外跳跃 2 次，且不再衰减伤害。' },
  plagueSeed: { name: '疫种', icon: '疫', type: '形', rarity: 'rare', rarityLabel: '异质 · 形', desc: '疫雾范围 +1.2m、持续 +2s；中毒敌人死亡时留下 3.5s 毒云。' },
  shieldBurst: { name: '护盾爆裂', icon: '盾', type: '触发', rarity: 'rare', rarityLabel: '异质 · 触发', desc: '圣辉护盾破碎时伤害 +55%，范围 +1.2m。' },
  vitality: { name: '生命', icon: '血', type: '质', rarity: 'magic', rarityLabel: '铭记 · 数值', desc: '最大生命 +20，并立即回复 20。' },
  fury: { name: '狂怒', icon: '怒', type: '质', rarity: 'magic', rarityLabel: '铭记 · 数值', desc: '所有伤害 +12%。' },
  focus: { name: '专注', icon: '准', type: '质', rarity: 'magic', rarityLabel: '铭记 · 数值', desc: '暴击率 +10%。' },
  swift: { name: '疾行', icon: '疾', type: '质', rarity: 'magic', rarityLabel: '铭记 · 数值', desc: '移动速度 +8%。' },
  leech: { name: '吸血', icon: '噬', type: '质', rarity: 'magic', rarityLabel: '铭记 · 数值', desc: '造成伤害的 4% 转化为生命。' },
  execute: { name: '处决', icon: '决', type: '触发', rarity: 'rare', rarityLabel: '异质 · 触发', desc: '对生命低于 18% 的非 Boss 敌人直接斩杀。' },
  combo: { name: '连击', icon: '连', type: '资源', rarity: 'rare', rarityLabel: '异质 · 资源', desc: '连续命中每次 +5% 伤害，最多 5 层；2.5 秒未命中清空。' },
  overcharge: { name: '超载', icon: '溢', type: '资源', rarity: 'rare', rarityLabel: '异质 · 资源', desc: '余烬达到 100 时获得 25 护盾，余烬回落后可再次触发。' },
  thorns: { name: '荆棘', icon: '棘', type: '触发', rarity: 'rare', rarityLabel: '异质 · 触发', desc: '受到伤害时，对 4m 内最近敌人反弹 40% 伤害。' },
  hunt: { name: '猎杀', icon: '猎', type: '触发', rarity: 'rare', rarityLabel: '异质 · 触发', desc: '击杀后 4 秒内移动速度 +15%。' },
  echoCast: { name: '回响', icon: '响', type: '资源', rarity: 'rare', rarityLabel: '异质 · 资源', desc: '施放技能时有 15% 概率立即重置该技能冷却。' },
  bloodDebt: { name: '血债', icon: '债', type: '风险', rarity: 'rare', rarityLabel: '异质 · 风险', desc: '受到伤害的 30% 记为血债（上限 60），下次攻击附加等额伤害。' },
  frostbite: { name: '霜噬', icon: '噬', type: '形', rarity: 'rare', rarityLabel: '异质 · 形', desc: '攻击被减速的敌人时伤害 +20%。' },
  guard: { name: '余烬护体', icon: '护', type: '触发', rarity: 'rare', rarityLabel: '异质 · 触发', desc: '每次击杀获得 10 护盾（上限 40）。' },
  armor: { name: '护甲', icon: '甲', type: '质', rarity: 'magic', rarityLabel: '铭记 · 数值', desc: '护甲 +10（减伤 armor/(armor+120)）。' },
  greed: { name: '贪婪', icon: '金', type: '质', rarity: 'magic', rarityLabel: '铭记 · 数值', desc: '金币获取 +20%。' },
  resist: { name: '抗性', icon: '抗', type: '质', rarity: 'magic', rarityLabel: '铭记 · 数值', desc: '受到的所有伤害 -8%。' },
  critDmg: { name: '暴伤', icon: '暴', type: '质', rarity: 'magic', rarityLabel: '铭记 · 数值', desc: '暴击伤害 +25%。' },
  dashCd: { name: '疾步', icon: '步', type: '质', rarity: 'magic', rarityLabel: '铭记 · 数值', desc: '冲刺冷却 -15%。' },
};

const MECHANICS = ['echoWave', 'fanSpread', 'burnBrand', 'frostCore', 'phaseDash', 'emberRecycle', 'sacrifice', 'doubleCast', 'conductive', 'plagueSeed', 'shieldBurst', 'execute', 'combo', 'overcharge', 'thorns', 'hunt', 'echoCast', 'bloodDebt', 'frostbite', 'guard'];
const STATS = ['vitality', 'fury', 'focus', 'swift', 'leech', 'armor', 'greed', 'resist', 'critDmg', 'dashCd'];

const UNLOCKS = [
  { id: 'vitality', name: '生命上限 +8%', desc: '永久：最大生命 100 → 108', cost: 60 },
  { id: 'sigil', name: '初始烙印', desc: '永久：每局开始随机获得 1 个机制烙印', cost: 100 },
  { id: 'emberGain', name: '余烬亲和', desc: '永久：结算余烬 +25%', cost: 80 },
];

const KITS = {
  ember: {
    name: '断钟者',
    desc: '冲刺取消三段斩，贴脸爆发',
    skills: {
      q: { name: '烬火突进', glyph: '烬', cd: 7 },
      e: { name: '扇刃回响', glyph: '刃', cd: 5 },
      c: { name: '霜棱穿刺', glyph: '霜', cd: 6 },
    },
  },
  plague: {
    name: '疫潮祭司',
    desc: '毒雾铺场、电弧连锁、护盾反打',
    skills: {
      q: { name: '疫雾', glyph: '疫', cd: 8 },
      e: { name: '电弧链', glyph: '雷', cd: 7 },
      c: { name: '圣辉护盾', glyph: '盾', cd: 9 },
    },
  },
  blood: {
    name: '血契者',
    desc: '卖血换伤、荆棘反伤、钟摆陷阱',
    skills: {
      q: { name: '血契', glyph: '契', cd: 10 },
      e: { name: '荆棘回响', glyph: '棘', cd: 9 },
      c: { name: '钟摆陷阱', glyph: '钟', cd: 8 },
    },
  },
};

const ROOMS = [
  { name: '残响中殿', kicker: '第一层 · 锈钟回廊', type: 'combat', rune: '#c9a063', enemies: [['thrall', 0, 2], ['thrall', -4, 0], ['thrall', 4, 0]] },
  { name: '溺亡回廊', kicker: '第一层 · 锈钟回廊', type: 'combat', rune: '#6fa8c9', enemies: [['thrall', -5, 1], ['thrall', 5, 1], ['acolyte', -4, -5], ['zealot', 4, -2]] },
  { name: '钟楼前庭', kicker: '第一层 · 锈钟回廊', type: 'elite', rune: '#c9a063', enemies: [['monk', 0, -4], ['widow', -5, -1], ['thrall', 5, 0]] },
  { name: '余烬圣所', kicker: '第一层 · 锈钟回廊', type: 'rest', rune: '#ffb060', enemies: [] },
  { name: '主教座堂', kicker: '第一层 · 终末', type: 'boss', rune: '#c23a44', enemies: [] },
  { name: '疫潮集市', kicker: '第二层 · 溺亡市集', type: 'combat', rune: '#6a8f4a', enemies: [['widow', -5, -2], ['widow', 5, -2], ['zealot', 0, 2], ['thrall', -3, 3], ['acolyte', 3, -6]] },
  { name: '溃烂长廊', kicker: '第二层 · 溺亡市集', type: 'elite', rune: '#6a8f4a', enemies: [['monk', 0, -3], ['widow', -5, -1], ['acolyte', 5, -5]] },
  { name: '溺亡商队', kicker: '第二层 · 黑市', type: 'shop', rune: '#c9a063', enemies: [] },
  { name: '圣母寝宫', kicker: '第二层 · 终末', type: 'boss', rune: '#4e8f1f', enemies: [] },
  { name: '星骸前厅', kicker: '第三层 · 星骸深井', type: 'combat', rune: '#8a5cff', enemies: [['archer', -5, -3], ['mirror', 4, -2], ['zealot', 0, 3], ['thrall', -4, 4]] },
  { name: '无面画廊', kicker: '第三层 · 星骸深井', type: 'elite', rune: '#8a5cff', enemies: [['monk', 0, -3], ['mirror', -5, 0], ['archer', 5, -4]] },
  { name: '星骸黑市', kicker: '第三层 · 黑市', type: 'shop', rune: '#8a5cff', enemies: [] },
  { name: '余烬圣所', kicker: '第三层 · 星骸深井', type: 'rest', rune: '#ffb060', enemies: [] },
  { name: '双生回廊', kicker: '第三层 · 终末', type: 'boss', rune: '#6fa8c9', enemies: [] },
  { name: '收藏家展廊', kicker: '第三层 · 终末', type: 'boss', rune: '#8a5cff', enemies: [] },
  { name: '卡尔杜恩之眼', kicker: '第三层 · 终局', type: 'boss', rune: '#ffd27a', enemies: [] },
];

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'default', stencil: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.2;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x090b12);
    this.scene.fog = new THREE.FogExp2(0x090b12, 0.008);

    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 120);
    this.cameraOffset = new THREE.Vector3(17, 23, 17);
    this.camera.position.copy(this.cameraOffset);
    this.camera.lookAt(0, 0.8, 0);
    this.camTarget = new THREE.Vector3(0, 0.6, 0);
    this.camLook = new THREE.Vector3(0, 0.6, 0);

    this.hemi = new THREE.HemisphereLight(0x6f7f9f, 0x34251a, 1.6);
    this.ambient = new THREE.AmbientLight(0x8a98b8, 0.35);
    this.scene.add(this.ambient);
    this.scene.add(this.hemi);
    this.dir = new THREE.DirectionalLight(0xffd9a0, 2.2);
    this.dir.position.set(10, 18, 6);
    this.scene.add(this.dir);
    this.rim = new THREE.DirectionalLight(0xff6a2a, 0.8);
    this.rim.position.set(-12, 6, -10);
    this.scene.add(this.rim);

    this.vfx = new VFX(this.scene);
    this.audio = new Audio();
    this.ui = new UI(this);
    this.state = 'menu';
    this.worldTime = 0;
    this.time = 0;
    this.runTime = 0;
    this.hitstop = 0;
    this.shakeEnabled = true;
    this.keys = {};
    this.mouse = new THREE.Vector2(0, 0);
    this.mouseDown = false;
    this.aimPoint = new THREE.Vector3(0, 0.9, 0);
    this.raycaster = new THREE.Raycaster();
    this.aimPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.9);
    this.timers = [];
    this.enemies = [];
    this.projectiles = [];
    this.firePatches = [];
    this.iceFields = [];
    this.poisonClouds = [];
    this.traps = [];
    this.spikeAnims = [];
    this.boss = null;
    this.arena = null;
    this.player = null;
    this.roomIndex = 0;
    this.cleared = false;
    this.transitioning = false;
    this.rewardCards = [];
    this.kills = 0;
    this.lastDamage = '低语';
    this.attackRepeat = 0;
    this.padPrev = {};
    this.qp = new URLSearchParams(location.search);
    this.meta = this.loadMeta();
    this.affixDefs = AFFIX_DEFS;
    this.camShake = new THREE.Vector3();
    this.tmpV = new THREE.Vector3();

    this.ui.bindButtons({
      start: () => this.startRun('ember'),
      startPlague: () => this.startRun('plague'),
      startBlood: () => this.startRun('blood'),
      again: () => this.startRun(this.lastKit || 'ember'),
      menu: () => this.toMenu(),
      resume: () => this.togglePause(false),
      restart: () => this.startRun(this.lastKit || 'ember'),
      quit: () => this.toMenu(),
    });
    this.isTouch = (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) || ('ontouchstart' in window) || this.qp.has('touch');
    this.touchMove = new THREE.Vector3();
    this.bindInput();
    this.initTouch();
    this.resize();
    window.addEventListener('resize', () => this.resize());
    this.buildMenuScene();
    this.renderTitleMeta();
    this.ui.showScreen('title');
    this.ui.showHUD(false);
    this.last = performance.now();
    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
  }

  // ---------------------------------------------------------------- meta
  loadMeta() {
    try {
      const raw = localStorage.getItem(META_KEY);
      if (raw) { const m = JSON.parse(raw); return { ember: 0, best: 0, unlocks: [], ...m }; }
    } catch (e) {}
    return { ember: 0, best: 0, unlocks: [], contract: 0, weapon: 'greatsword' };
  }

  saveMeta() {
    try { localStorage.setItem(META_KEY, JSON.stringify(this.meta)); } catch (e) {}
  }

  emberEarned(win) {
    let e = 12 + this.kills * 1.5 + this.roomIndex * 6 + (win ? 45 : 0) + (this.contract || 0) * 6;
    if (this.meta.unlocks.includes('emberGain')) e *= 1.25;
    return Math.max(5, Math.round(e));
  }

  renderTitleMeta() {
    document.getElementById('meta-ember').textContent = Math.floor(this.meta.ember);
    document.getElementById('meta-depth').textContent = this.meta.best > 0 ? `第 ${this.meta.best} 间` : '未深入';
    this.ui.renderWeapons(Object.values(WEAPONS), this.meta.weapon || 'greatsword', (id) => {
      this.meta.weapon = id;
      this.saveMeta();
      this.audio.play('ui');
      this.renderTitleMeta();
    });
    this.ui.renderContracts(this.meta, (n) => {
      this.meta.contract = n;
      this.saveMeta();
      this.audio.play('ui');
      this.renderTitleMeta();
    });
    const wrap = document.getElementById('unlocks');
    wrap.innerHTML = '';
    for (const u of UNLOCKS) {
      const owned = this.meta.unlocks.includes(u.id);
      const can = this.meta.ember >= u.cost;
      const el = document.createElement('button');
      el.className = 'unlock' + (owned ? ' done' : can ? '' : ' locked');
      el.innerHTML = owned
        ? `<b>${u.name} ✓</b>${u.desc}`
        : `<b>${u.name}</b>${u.desc}<span class="cost">${u.cost} 余烬</span>`;
      if (!owned && can) {
        el.onclick = () => {
          this.meta.ember -= u.cost;
          this.meta.unlocks.push(u.id);
          this.saveMeta();
          this.audio.unlock(); this.audio.play('reward');
          this.renderTitleMeta();
        };
      }
      wrap.appendChild(el);
    }
  }

  // ---------------------------------------------------------------- scene
  buildMenuScene() {
    this.arena?.dispose();
    this.arena = buildArena(this.scene, { rune: '#c9a063', noTex: this.qp.has('notex') });
    this.applyDebugFlags();
    this.camMenu = true;
    this.ui.setRoom('圣所', '余烬祭坛', '等待下一次深入');
  }

  clearRun() {
    for (const e of this.enemies) {
      if (e.mesh) this.scene.remove(e.mesh);
    }
    this.enemies.length = 0;
    if (this.boss && this.boss.mesh) this.scene.remove(this.boss.mesh);
    this.boss = null;
    this.ui.clearEnemyBars();
    this.ui.hideBossBar();
    for (const p of this.projectiles) this.scene.remove(p.mesh);
    this.projectiles.length = 0;
    this.timers.length = 0;
    this.firePatches.length = 0;
    this.iceFields.length = 0;
    this.poisonClouds.length = 0;
    this.traps.forEach((t) => this.scene.remove(t.mesh));
    this.traps.length = 0;
    this.spikeAnims.forEach((s) => this.scene.remove(s.group));
    this.spikeAnims.length = 0;
    this.vfx.clear();
    if (this.player) {
      this.scene.remove(this.player.mesh);
      this.player = null;
    }
  }

  startRun(kit = 'ember') {
    this.lastKit = kit;
    this.selectedWeapon = this.meta.weapon || 'greatsword';
    this.contract = this.meta.contract || 0;
    this.audio.unlock();
    this.audio.startAmbient();
    this.clearRun();
    this.arena?.dispose();
    this.arena = null;
    this.roomIndex = 0;
    this.floor = 1;
    this.kills = 0;
    this.runTime = 0;
    this.cleared = false;
    this.transitioning = false;
    this.camMenu = false;
    this.player = new Player(this, new THREE.Vector3(0, 0, 9));
    this.player.kit = kit;
    this.player.skillDefs = KITS[kit].skills;
    this.player.cdMax = { q: KITS[kit].skills.q.cd, e: KITS[kit].skills.e.cd, c: KITS[kit].skills.c.cd };
    this.player.applyWeapon(this.selectedWeapon);
    this.ui.applyKit(KITS[kit]);
    if (this.meta.unlocks.includes('vitality')) {
      this.player.maxHp = 108;
      this.player.hp = 108;
    }
    if (this.meta.unlocks.includes('sigil')) {
      const id = choice(this.kitMechanics(kit));
      this.applyAffix(id, true);
    }
    this.ui.showHUD(true);
    this.ui.hideScreens();
    this.ui.setMinimap(ROOMS.length, 0);
    this.state = 'playing';
    this.loadRoom(0, true);
  }

  toMenu() {
    this.state = 'menu';
    this.audio.stopAmbient();
    this.clearRun();
    this.arena?.dispose();
    this.arena = null;
    this.buildMenuScene();
    this.ui.showHUD(false);
    this.ui.hideScreens();
    this.ui.showScreen('title');
    this.renderTitleMeta();
  }

  loadRoom(index, instant = false) {
    this.roomIndex = index;
    this.floor = index >= 9 ? 3 : index >= 5 ? 2 : 1;
    const room = ROOMS[index];
    this.cleared = false;
    this.transitioning = false;
    this.enemies = [];
    this.projectiles.forEach((p) => this.scene.remove(p.mesh));
    this.projectiles.length = 0;
    this.timers.length = 0;
    this.firePatches.length = 0;
    this.iceFields.length = 0;
    this.poisonClouds.length = 0;
    this.traps.forEach((t) => this.scene.remove(t.mesh));
    this.traps.length = 0;
    this.arena?.dispose();
    this.arena = buildArena(this.scene, { rune: room.rune, noTex: this.qp.has('notex') });
    this.applyDebugFlags();
    this.arena.setGate(false);
    this.player.pos.set(0, 0, 9);
    this.player.mesh.position.copy(this.player.pos);
    this.player.hp = Math.min(this.player.maxHp, this.player.hp);
    this.ui.setRoom(room.kicker, room.name, room.type === 'boss' ? '击败钟摆主教' : room.type === 'rest' ? '领取余烬祝福' : '清除所有敌人');
    this.ui.setMinimap(ROOMS.length, index);
    this.ui.clearEnemyBars();
    this.ui.hideBossBar();
    this.boss = null;

    if (room.type === 'boss') {
      this.spawnBoss();
      this.ui.setRoom(room.kicker, room.name, `击败${this.boss.name}`);
      this.toast(`${this.boss.name} · 战斗开始`);
    } else if (room.type === 'shop') {
      this.cleared = true;
      this.arena.setGate(false);
      this.schedule(0.7, () => this.showShop());
      this.ui.setRoom(room.kicker, room.name, '与商队交易');
    } else if (room.type === 'rest') {
      const heal = Math.round(this.player.maxHp * 0.3);
      this.player.heal(heal);
      this.player.ember = Math.min(100, this.player.ember + 20);
      this.audio.play('heal');
      this.cleared = true;
      this.arena.setGate(true);
      this.toast(`余烬圣所：回复 ${heal} 生命，获得 20 余烬`);
      this.schedule(0.9, () => this.showReward());
    } else {
      for (const [type, x, z] of room.enemies) {
        this.spawnEnemy(type, new THREE.Vector3(x, 0, z), { hpMul: 1 + index * 0.12 });
      }
    }
    if (!instant) this.flashFade();
    this.last = performance.now();
  }

  applyDebugFlags() {
    if (this.qp.has('nopoints')) this.scene.traverse((o) => { if (o.isPoints) o.visible = false; });
    if (this.qp.has('nolights')) this.scene.traverse((o) => { if (o.isPointLight) o.intensity = 0; });
    if (this.qp.has('notm')) { this.renderer.toneMapping = THREE.NoToneMapping; }
  }

  flashFade() {
    const fade = document.getElementById('fade');
    fade.classList.add('on');
    setTimeout(() => fade.classList.remove('on'), 80);
  }

  nextRoom() {
    if (this.transitioning) return;
    if (this.roomIndex >= ROOMS.length - 1) return;
    this.transitioning = true;
    const fade = document.getElementById('fade');
    fade.classList.add('on');
    setTimeout(() => {
      this.loadRoom(this.roomIndex + 1);
      fade.classList.remove('on');
    }, 380);
  }

  spawnEnemy(type, pos, opts) {
    const mul = 1 + (this.contract || 0) * 0.08;
    const e = new Enemy(this, type, pos, { ...opts, hpMul: (opts?.hpMul || 1) * mul });
    e.damage *= 1 + (this.contract || 0) * 0.05;
    if (this.contract) e.maxHp = e.hp = e.maxHp;
    this.enemies.push(e);
    return e;
  }

  spawnBoss() {
    const idx = this.roomIndex;
    let variant = 'pendulum', hp = 1650;
    if (idx === 8) { variant = 'plague'; hp = 2400; }
    else if (idx === 13) { variant = 'twin'; hp = 2700; }
    else if (idx === 14) { variant = 'collector'; hp = 3000; }
    else if (idx === 15) { variant = 'eye'; hp = 3600; }
    this.boss = new Boss(this, new THREE.Vector3(0, 0, -6.5), { variant, hp: Math.round(hp * (1 + (this.contract || 0) * 0.06)) });
    this.enemies.push(this.boss);
    this.ui.setBossBar(this.boss);
  }

  spawnEnemyProjectile(pos, dir, damage, color, speed = 9) {
    const geo = new THREE.SphereGeometry(0.18, 8, 6);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95 }));
    m.position.copy(pos);
    this.scene.add(m);
    const d = dir.clone().setY(0).normalize();
    this.projectiles.push({ mesh: m, pos: pos.clone(), vel: d.multiplyScalar(speed), damage, life: 4, color });
  }

  spawnPlayerBolt(pos, dir, damage, opts = {}) {
    const color = opts.color || 0xffe2a0;
    const geo = new THREE.SphereGeometry(0.14, 8, 6);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending }));
    m.position.copy(pos);
    this.scene.add(m);
    const d = dir.clone().setY(0).normalize();
    this.projectiles.push({
      mesh: m, pos: pos.clone(), vel: d.multiplyScalar(opts.speed || 20),
      damage, life: 1.1, friendly: true, pierce: new Set(), dieOnHit: !opts.explode,
      explode: opts.explode || 0, element: opts.element || 'physical', crit: !!opts.crit, color,
    });
  }

  spawnSwordWave(pos, dir, damage) {
    const geo = new THREE.BoxGeometry(0.12, 0.55, 1.5);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xffe2a0, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending }));
    m.position.copy(pos).setY(1.0);
    m.rotation.y = Math.atan2(dir.x, dir.z);
    this.scene.add(m);
    this.projectiles.push({ mesh: m, pos: pos.clone().setY(1.0), vel: dir.clone().setY(0).normalize().multiplyScalar(16), damage, life: 0.65, friendly: true, pierce: new Set(), color: 0xffe2a0 });
  }

  // ---------------------------------------------------------------- input
  bindInput() {
    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
      if (this.keys[k]) return;
      this.keys[k] = true;
      if (this.state === 'playing') {
        if (k === ' ') this.player?.dash(this.inputState());
        if (k === 'q') this.useSkill('q');
        if (k === 'e') this.useSkill('e');
        if (k === 'c') this.useSkill('c');
        if (k === 'r') this.useSkill('r');
        if (k === 'escape') this.togglePause(true);
      } else if (this.state === 'paused' && k === 'escape') {
        this.togglePause(false);
      } else if (this.state === 'reward' && ['1', '2', '3'].includes(k)) {
        const i = parseInt(k) - 1;
        if (this.rewardCards[i]) this.pickReward(i);
      }
    });
    window.addEventListener('keyup', (e) => { this.keys[e.key.toLowerCase()] = false; });
    this.canvas.addEventListener('mousemove', (e) => {
      this.mouse.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
    });
    this.canvas.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      this.mouseDown = true;
      if (this.state === 'playing') this.player?.queueAttack();
    });
    window.addEventListener('mouseup', (e) => { if (e.button === 0) this.mouseDown = false; });
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('blur', () => { this.mouseDown = false; this.keys = {}; });
  }

  inputState() {
    const x = (this.keys['d'] ? 1 : 0) - (this.keys['a'] ? 1 : 0);
    const y = (this.keys['w'] ? 1 : 0) - (this.keys['s'] ? 1 : 0);
    let move = this.screenToWorld(x, y);
    if (move.lengthSq() < 0.01 && this.isTouch && this.touchMove.lengthSq() > 0.05) {
      move = this.screenToWorld(this.touchMove.x, -this.touchMove.z);
    } else if (move.lengthSq() < 0.01 && this.padMove && this.padMove.lengthSq() > 0.02) {
      move = this.screenToWorld(this.padMove.x, this.padMove.z);
    }
    return { x, y, moveWorld: move, aimPoint: this.aimPoint };
  }

  screenToWorld(x, y) {
    if (x === 0 && y === 0) return new THREE.Vector3();
    const forward = new THREE.Vector3(-1, 0, -1).normalize();
    const right = new THREE.Vector3(1, 0, -1).normalize();
    return forward.multiplyScalar(y).add(right.multiplyScalar(x)).normalize();
  }

  updateAim() {
    if (!this.player) return;
    this.raycaster.setFromCamera(this.mouse, this.camera);
    const hit = new THREE.Vector3();
    if (this.raycaster.ray.intersectPlane(this.aimPlane, hit)) {
      this.aimPoint.copy(hit);
    }
    // gamepad aim / move
    const pad = this.pollPad();
    if (pad) {
      this.padMove = pad.move;
      if (pad.aim.lengthSq() > 0.04) {
        this.aimPoint.copy(this.player.pos).addScaledVector(pad.aim, 8);
      }
    } else {
      this.padMove = null;
    }
    if (this.isTouch) this.autoAim();
  }

  autoAim() {
    if (!this.player) return;
    let best = null, bestD = 14;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const d = e.pos.distanceTo(this.player.pos);
      if (d < bestD) { bestD = d; best = e; }
    }
    if (best) {
      this.aimPoint.copy(best.pos);
    } else if (this.touchMove.lengthSq() > 0.05) {
      this.aimPoint.copy(this.player.pos).addScaledVector(this.touchMove, 6);
    }
  }

  initTouch() {
    if (!this.isTouch) return;
    document.body.classList.add('touch');
    const touch = document.getElementById('touch');
    touch.classList.add('on');
    const foot = document.querySelector('.title-foot');
    if (foot) foot.textContent = '左摇杆移动 · 自动瞄准 · 右侧按钮攻击/冲刺/技能';
    document.getElementById('touch-hint')?.classList.remove('hidden');
    const zone = document.getElementById('stick-zone');
    const base = document.getElementById('stick-base');
    const knob = document.getElementById('stick-knob');
    let active = null, cx = 0, cy = 0;
    const setStick = (e) => {
      const dx = e.clientX - cx, dy = e.clientY - cy;
      const len = Math.hypot(dx, dy) || 1;
      const r = Math.min(48, len);
      knob.style.left = cx + (dx / len) * r + 'px';
      knob.style.top = cy + (dy / len) * r + 'px';
      const nx = (dx / len) * Math.min(1, len / 48);
      const ny = (dy / len) * Math.min(1, len / 48);
      this.touchMove.set(nx, 0, ny);
    };
    zone.addEventListener('pointerdown', (e) => {
      active = e.pointerId; cx = e.clientX; cy = e.clientY;
      zone.setPointerCapture?.(e.pointerId);
      base.style.display = knob.style.display = 'block';
      base.style.left = cx + 'px'; base.style.top = cy + 'px';
      knob.style.left = cx + 'px'; knob.style.top = cy + 'px';
      setStick(e);
      e.preventDefault();
    });
    zone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== active) return;
      setStick(e);
    });
    const end = (e) => {
      if (e.pointerId !== active) return;
      active = null;
      base.style.display = knob.style.display = 'none';
      this.touchMove.set(0, 0, 0);
    };
    zone.addEventListener('pointerup', end);
    zone.addEventListener('pointercancel', end);
    const btn = (id, fn) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault(); e.stopPropagation();
        if (this.state === 'playing') fn();
      });
    };
    btn('tb-atk', () => this.player.queueAttack());
    btn('tb-dash', () => this.player.dash(this.inputState()));
    btn('tb-q', () => this.useSkill('q'));
    btn('tb-e', () => this.useSkill('e'));
    btn('tb-c', () => this.useSkill('c'));
    btn('tb-r', () => this.useSkill('r'));
  }

  pollPad() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const p of pads) {
      if (!p) continue;
      const dz = (v) => (Math.abs(v) < 0.18 ? 0 : (v - Math.sign(v) * 0.18) / 0.82);
      const mx = dz(p.axes[0] || 0), my = dz(p.axes[1] || 0);
      const ax = dz(p.axes[2] || 0), ay = dz(p.axes[3] || 0);
      const aim = new THREE.Vector3(ax, 0, -ay);
      if (aim.lengthSq() > 0.04) aim.normalize();
      const btns = p.buttons.map((b) => b.pressed);
      const edge = (i) => btns[i] && !this.padPrev[i];
      this.padPrev = btns;
      if (this.state === 'playing') {
        if (edge(0)) this.player?.dash({ moveWorld: this.screenToWorld(mx, -my) });
        if (edge(2)) this.useSkill('q');
        if (edge(3)) this.useSkill('e');
        if (edge(4)) this.useSkill('c');
        if (edge(5)) this.useSkill('r');
        if (btns[7] && !this.mouseDown) this.player?.queueAttack();
      }
      return { move: new THREE.Vector3(mx, 0, -my), aim };
    }
    return null;
  }

  useSkill(slot) {
    if (!this.player || this.state !== 'playing') return;
    const ok = this.player.cast(slot);
    if (ok) {
      const el = this.ui.skills[slot];
      if (el) { el.classList.remove('pulse'); void el.offsetWidth; el.classList.add('pulse'); }
    }
  }

  togglePause(on) {
    if (on && this.state === 'playing') {
      this.state = 'paused';
      this.ui.showPause(true);
      this.audio.play('ui');
    } else if (!on && this.state === 'paused') {
      this.state = 'playing';
      this.ui.showPause(false);
      this.last = performance.now();
    }
  }

  // ---------------------------------------------------------------- loot
  kitMechanics(kit) {
    if (kit === 'plague') return ['conductive', 'plagueSeed', 'shieldBurst', 'phaseDash', 'emberRecycle', 'sacrifice', 'doubleCast', 'execute', 'combo', 'overcharge', 'thorns', 'hunt', 'echoCast', 'bloodDebt', 'guard'];
    if (kit === 'blood') return ['phaseDash', 'emberRecycle', 'sacrifice', 'doubleCast', 'execute', 'combo', 'overcharge', 'thorns', 'hunt', 'echoCast', 'bloodDebt', 'guard', 'shieldBurst'];
    return ['echoWave', 'fanSpread', 'burnBrand', 'frostCore', 'phaseDash', 'emberRecycle', 'sacrifice', 'doubleCast', 'execute', 'combo', 'overcharge', 'thorns', 'hunt', 'echoCast', 'bloodDebt', 'frostbite', 'guard'];
  }

  showShop() {
    if (this.state !== 'playing') return;
    this.state = 'shop';
    const items = [
      { id: 'heal', name: '余烬圣水', icon: '愈', desc: '回复 40% 最大生命。', cost: 60 },
      { id: 'affix', name: '未知烙印', icon: '印', desc: '获得 1 个当前流派可用的随机机制烙印。', cost: 90 },
      { id: 'maxhp', name: '坚韧之血', icon: '血', desc: '最大生命 +15，并回复 15。', cost: 80 },
    ];
    this.shopItems = items;
    const self = this;
    this.ui.showShop(items, this.player.gold, (i) => self.buyShopItem(i), () => self.leaveShop());
  }

  buyShopItem(i) {
    const item = this.shopItems?.[i];
    if (!item || item.sold) return;
    if (this.player.gold < item.cost) { this.toast('金币不足'); return; }
    this.player.gold -= item.cost;
    item.sold = true;
    if (item.id === 'heal') this.player.heal(Math.round(this.player.maxHp * 0.4));
    else if (item.id === 'affix') {
      const pool = this.kitMechanics(this.player.kit).filter((m) => !this.player.affixes.has(m));
      if (pool.length) this.applyAffix(choice(pool));
      else this.player.gold += item.cost;
    } else if (item.id === 'maxhp') { this.player.maxHp += 15; this.player.heal(15); }
    this.audio.play('pickup');
    this.ui.showShop(this.shopItems, this.player.gold, (idx) => this.buyShopItem(idx), () => this.leaveShop());
  }

  leaveShop() {
    this.state = 'playing';
    this.shopItems = null;
    this.ui.hideShop();
    this.arena.setGate(true);
    this.ui.setRoom(ROOMS[this.roomIndex].kicker, ROOMS[this.roomIndex].name, '北门已开启 · 前往下一间');
  }

  rollRewardCards() {
    const p = this.player;
    const usable = this.kitMechanics(p.kit).filter((m) => !p.affixes.has(m));
    let pool = usable.slice();
    if (pool.length < 2) pool = pool.concat(STATS);
    const cards = [];
    const used = new Set();
    while (cards.length < 3) {
      let id;
      if (cards.length < 2 && pool.length) id = choice(pool);
      else id = choice([...usable.filter((m) => !used.has(m)), ...STATS]);
      if (used.has(id)) { if (used.size >= 12) break; continue; }
      used.add(id);
      cards.push({ id, ...AFFIX_DEFS[id] });
      if (cards.length === 2) pool = pool.filter((x) => !used.has(x));
    }
    while (cards.length < 3) {
      const id = choice(STATS);
      cards.push({ id, ...AFFIX_DEFS[id] });
    }
    return cards;
  }

  showReward() {
    if (this.state !== 'playing') return;
    this.state = 'reward';
    this.rewardCards = this.rollRewardCards();
    this.audio.play('reward');
    this.ui.rewardReroll = () => this.rerollReward();
    this.ui.showReward(this.rewardCards, (i) => this.pickReward(i));
  }

  rerollReward() {
    if (this.state !== 'reward' || this.player.gold < 40) return;
    this.player.gold -= 40;
    this.rewardCards = this.rollRewardCards();
    this.audio.play('ui');
    this.ui.showReward(this.rewardCards, (i) => this.pickReward(i));
  }

  pickReward(i) {
    const card = this.rewardCards[i];
    if (!card) return;
    this.applyAffix(card.id);
    this.rewardCards = [];
    this.ui.hideReward();
    this.state = 'playing';
    this.cleared = true;
    this.arena.setGate(true);
    this.ui.setRoom(ROOMS[this.roomIndex].kicker, ROOMS[this.roomIndex].name, '北门已开启 · 前往下一间');
    this.audio.play('pickup');
    this.last = performance.now();
  }

  applyAffix(id, silent) {
    const p = this.player;
    if (MECHANICS.includes(id)) {
      if (p.affixes.has(id)) return;
      p.affixes.add(id);
      p.affixIdList = p.affixIdList || [];
      p.affixIdList.push(id);
    } else {
      if (id === 'vitality') { p.maxHp += 20; p.hp = Math.min(p.maxHp, p.hp + 20); }
      if (id === 'fury') p.stats.damage += 0.12;
      if (id === 'focus') p.stats.crit += 0.10;
      if (id === 'swift') p.stats.move += 0.08;
      if (id === 'leech') p.stats.lifesteal += 0.04;
      if (id === 'armor') p.stats.armor += 10;
      if (id === 'greed') p.stats.greed += 0.20;
      if (id === 'resist') p.stats.resist += 0.08;
      if (id === 'critDmg') p.stats.critMult += 0.25;
      if (id === 'dashCd') p.stats.dashCd += 0.15;
      p.affixIdList = p.affixIdList || [];
      p.affixIdList.push(id);
    }
    if (!silent) this.toast(`烙印：${AFFIX_DEFS[id].name}`);
  }

  // ---------------------------------------------------------------- loop
  loop(now) {
    requestAnimationFrame(this.loop);
    const real = Math.min(0.05, Math.max(0.001, (now - this.last) / 1000));
    this.last = now;
    this.worldTime += real;
    this.update(real);
    this.render();
  }

  update(real) {
    if (this.state === 'menu') {
      this.camMenuTime = (this.camMenuTime || 0) + real;
      const a = Math.sin(this.camMenuTime * 0.12) * 0.12;
      this.camera.position.set(Math.cos(a) * 22, 24, Math.sin(a) * 22);
      this.camera.lookAt(0, 1.2, 0);
      this.arena?.update(real, this.worldTime);
      this.vfx.update(real);
      return;
    }
    if (this.state === 'paused' || this.state === 'reward' || this.state === 'shop' || this.state === 'ended' || this.state === 'end-screen') {
      this.arena?.update(0, this.worldTime);
      return;
    }
    if (this.state === 'dead') {
      this.vfx.update(real);
      this.arena?.update(real, this.worldTime);
      this.camera.position.lerp(new THREE.Vector3(this.player.pos.x + 10, 12, this.player.pos.z + 10), real * 1.5);
      this.camera.lookAt(this.player.pos);
      return;
    }

    let dt = real;
    if (this.hitstop > 0) {
      this.hitstop -= real;
      dt = real * 0.08;
    }
    this.time += dt;
    this.runTime += real;

    // timers
    for (let i = this.timers.length - 1; i >= 0; i--) {
      const t = this.timers[i];
      t.t -= dt;
      if (t.t <= 0) { t.fn(); this.timers.splice(i, 1); }
    }

    this.updateAim();
    const input = this.inputState();
    this.player.update(dt, input);

    // hold attack
    this.attackRepeat -= dt;
    if (this.mouseDown && this.player.attackTimer <= 0 && this.attackRepeat <= 0) {
      this.player.queueAttack();
      this.attackRepeat = 0.16;
    }

    // enemies
    for (const e of this.enemies) if (e.alive) e.update(dt);
    this.enemies = this.enemies.filter((e) => e.alive);

    // projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      p.pos.addScaledVector(p.vel, dt);
      p.mesh.position.copy(p.pos);
      if (p.mesh.material) p.mesh.material.opacity = Math.min(1, p.life * 3);
      let dead = p.life <= 0 || Math.abs(p.pos.x) > 14.2 || Math.abs(p.pos.z) > 14.2;
      if (!dead && p.friendly) {
        for (const e of this.enemies) {
          if (!e.alive || p.pierce.has(e)) continue;
          if (p.pos.distanceTo(e.pos.clone().setY(p.pos.y)) < 1.0 + e.radius) {
            p.pierce.add(e);
            e.takeDamage(p.damage, { crit: p.crit, element: p.element || 'physical', from: this.player.pos, knockback: 1.2 });
            this.vfx.burst(e.pos, [p.color || 0xffe2a0, 0xffffff], 8, { speed: 4, life: 0.3, size: 1 });
            if (p.explode) {
              this.vfx.ring(e.pos, p.color || 0xffd27a, { from: 0.3, to: p.explode, life: 0.3 });
              this.vfx.burst(e.pos, [p.color || 0xffd27a, 0xffffff], 20, { speed: 5, life: 0.4, size: 1.2 });
              for (const o of this.enemies) {
                if (o !== e && o.alive && o.pos.distanceTo(e.pos) < p.explode) {
                  o.takeDamage(p.damage * 0.6, { element: p.element || 'fire', from: e.pos });
                }
              }
            }
            if (p.dieOnHit) p.life = 0;
          }
        }
      } else if (!dead) {
        if (p.pos.distanceTo(this.player.pos.clone().setY(p.pos.y)) < 0.6 + this.player.radius) {
          this.player.takeDamage(p.damage, '侍从的弧光');
          dead = true;
        }
      }
      if (dead) {
        this.vfx.burst(p.pos, [p.color, 0xffffff], 10, { speed: 3, life: 0.3, size: 0.8 });
        this.scene.remove(p.mesh);
        p.mesh.geometry.dispose();
        p.mesh.material.dispose();
        this.projectiles.splice(i, 1);
      }
    }

    // fire patches
    for (let i = this.firePatches.length - 1; i >= 0; i--) {
      const f = this.firePatches[i];
      f.time -= dt;
      f.tick -= dt;
      if (f.tick <= 0) {
        f.tick = 0.5;
        for (const e of this.enemies) {
          if (e.alive && e.pos.distanceTo(f.pos) < f.radius + e.radius) {
            e.takeDamage(8, { element: 'fire', silent: true, from: f.pos });
            this.vfx.burst(e.pos, [0xff6a2a, 0xffb03a], 3, { speed: 1, life: 0.4, size: 0.7, gravity: -1 });
          }
        }
      }
      if (f.time <= 0) this.firePatches.splice(i, 1);
    }

    // ice fields
    for (let i = this.iceFields.length - 1; i >= 0; i--) {
      const f = this.iceFields[i];
      f.time -= dt;
      f.tick -= dt;
      if (f.tick <= 0) {
        f.tick = 0.4;
        for (const e of this.enemies) {
          if (e.alive && e.pos.distanceTo(f.pos) < f.radius + e.radius) {
            e.slow = Math.max(e.slow, 0.5);
            e.takeDamage(5, { element: 'ice', silent: true, from: f.pos });
          }
        }
      }
      if (f.time <= 0) this.iceFields.splice(i, 1);
    }

    // poison clouds
    for (let i = this.poisonClouds.length - 1; i >= 0; i--) {
      const c = this.poisonClouds[i];
      c.time -= dt;
      c.tick -= dt;
      if (c.tick <= 0) {
        c.tick = 0.5;
        if (c.hostile) {
          if (this.player.pos.distanceTo(c.pos) < c.radius + this.player.radius) {
            this.player.takeDamage(c.dps * 0.5, '疫雾');
          }
        } else {
          for (const e of this.enemies) {
            if (e.alive && e.pos.distanceTo(c.pos) < c.radius + e.radius) {
              e.takeDamage(c.dps * 0.5, { element: 'poison', silent: true, from: c.pos });
              this.player.applyPoison(e, 1);
              this.vfx.burst(e.pos, [0x8fe04a, 0xd6ff7a], 2, { speed: 1, life: 0.4, size: 0.6, gravity: -1 });
            }
          }
        }
      }
      if (c.time <= 0) this.poisonClouds.splice(i, 1);
    }

    // traps
    for (let i = this.traps.length - 1; i >= 0; i--) {
      const t = this.traps[i];
      t.time -= dt;
      t.mesh.rotation.y += dt * 6;
      if (t.time <= 0) {
        this.vfx.ring(t.pos, 0xffd27a, { from: 0.4, to: t.radius + 0.6, life: 0.4 });
        this.vfx.pillar(t.pos, 0xffe2a0, 7, 0.4);
        this.vfx.burst(t.pos, [0xffd27a, 0xff6a2a, 0xffffff], 34, { speed: 8, life: 0.6, size: 1.4, gravity: 2 });
        this.vfx.shake(0.28);
        this.audio.play('explode');
        for (const e of this.enemies) {
          if (e.alive && e.pos.distanceTo(t.pos) < t.radius + e.radius) {
            e.takeDamage(t.damage, { element: 'holy', from: t.pos, knockback: 3 });
          }
        }
        this.scene.remove(t.mesh);
        this.traps.splice(i, 1);
      }
    }

    // spikes
    for (let i = this.spikeAnims.length - 1; i >= 0; i--) {
      const s = this.spikeAnims[i];
      s.t += dt;
      const p = s.t / s.dur;
      const sc = p < 0.35 ? p / 0.35 : (p < 0.8 ? 1 : 1 - (p - 0.8) / 0.2);
      s.group.scale.setScalar(Math.max(0.01, sc));
      if (s.t > s.dur) { this.scene.remove(s.group); this.spikeAnims.splice(i, 1); }
    }

    // clear check
    if (!this.cleared && this.state === 'playing' && !this.boss && this.enemies.every((e) => !e.alive)) {
      this.cleared = true;
      this.arena.setGate(true);
      this.audio.play('pickup');
      this.schedule(0.7, () => this.showReward());
    }

    // gate transition
    if (this.cleared && this.arena.isGateOpen() && this.player.pos.z < -11.8 && !this.transitioning) {
      if (this.roomIndex < ROOMS.length - 1) this.nextRoom();
    }

    // camera
    this.updateCamera(real);
    this.arena?.update(dt, this.worldTime);
    this.vfx.update(dt);
    this.ui.updateHUD();
  }

  updateCamera(dt) {
    const p = this.player;
    const aimOff = this.tmpV.subVectors(this.aimPoint, p.pos).setY(0);
    if (aimOff.length() > 3) aimOff.setLength(3);
    const target = new THREE.Vector3(p.pos.x * 0.18 + aimOff.x * 0.25, 0.7, p.pos.z * 0.18 + aimOff.z * 0.25);
    this.camTarget.x = damp(this.camTarget.x, target.x, 4.2, dt);
    this.camTarget.y = damp(this.camTarget.y, target.y, 4.2, dt);
    this.camTarget.z = damp(this.camTarget.z, target.z, 4.2, dt);
    let sx = 0, sy = 0;
    if (this.shakeEnabled) {
      const t = this.vfx.trauma * this.vfx.trauma;
      sx = (Math.random() * 2 - 1) * 0.32 * t;
      sy = (Math.random() * 2 - 1) * 0.32 * t;
    }
    this.camera.position.set(this.camTarget.x + this.cameraOffset.x + sx, this.camTarget.y + this.cameraOffset.y + sy, this.camTarget.z + this.cameraOffset.z);
    this.camera.lookAt(this.camTarget.x + sx * 0.4, 0.8, this.camTarget.z);
    this.camera.updateMatrixWorld();
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h);
    const aspect = w / h;
    const size = Math.min(48, Math.max(32, 46 / Math.max(0.6, aspect)));
    this.camera.left = -size * aspect / 2;
    this.camera.right = size * aspect / 2;
    this.camera.top = size / 2;
    this.camera.bottom = -size / 2;
    this.camera.updateProjectionMatrix();
  }

  schedule(t, fn) { this.timers.push({ t, fn }); }

  toast(msg) { this.ui.toast(msg); }

  damageEnemyDirect(e, amount, source) {
    e.takeDamage(amount, { element: 'physical', from: this.player.pos, silent: true });
    this.vfx.burst(e.pos, [0xc23a44, 0xe8e2d6], 6, { speed: 3, life: 0.3, size: 0.8 });
  }

  shakeIf(a) { if (this.shakeEnabled) this.vfx.shake(a); }

  damageNumber(pos, n, type, crit) { this.ui.damageNumber(pos, n, type, crit); }

  onEnemyKilled(enemy) {
    this.kills++;
    const gold = Math.round(randInt(4, 9) * (1 + this.player.stats.greed));
    if (this.player.has('hunt')) this.player.huntTime = 4;
    if (this.player.has('guard')) {
      this.player.shield = Math.min(40, this.player.shield + 10);
      this.player.shieldTime = Math.max(this.player.shieldTime, 3.2);
    }
    this.player.gold += gold;
    this.player.ember = Math.min(100, this.player.ember + 4);
    this.vfx.burst(enemy.pos.clone().setY(1), [0xffc24a, 0xffe2a0], 8, { speed: 2, life: 0.6, size: 0.7, gravity: -1 });
    if (this.player.has('emberRecycle')) {
      for (const k of ['q', 'e', 'c']) this.player.cd[k] = Math.max(0, this.player.cd[k] - 1);
    }
  }

  onBossDefeated(boss) {
    this.ui.hideBossBar();
    const variant = boss ? boss.variant : 'pendulum';
    this.player.ember = 100;
    this.player.gold += 150;
    this.player.cd = { q: 0, e: 0, c: 0 };
    if (variant !== 'eye') {
      const next = variant === 'pendulum' ? 5 : variant === 'plague' ? 9 : variant === 'twin' ? 14 : 15;
      this.player.heal(Math.round(this.player.maxHp * (variant === 'twin' || variant === 'collector' ? 0.25 : 0.35)));
      this.toast(variant === 'collector' ? '收藏家 · 已陨落 · 最深处的眼睁开' : 'Boss 已陨落 · 深渊下沉');
      this.vfx.shake(0.5);
      this.vfx.ring(this.player.pos, 0xffc24a, { from: 1, to: 14, life: 1.2 });
      this.transitioning = true;
      const fade = document.getElementById('fade');
      setTimeout(() => { fade.classList.add('on'); }, 900);
      setTimeout(() => {
        this.loadRoom(next);
        this.transitioning = false;
        fade.classList.remove('on');
        this.toast(next >= 9 ? '第三层 · 星骸深井' : '第二层 · 溺亡市集');
      }, 1700);
      return;
    }
    this.state = 'ended';
    this.vfx.shake(0.6);
    this.toast('卡尔杜恩之眼 · 已闭合');
    setTimeout(() => this.finish(true), 1600);
  }

  onPlayerDeath() {
    this.state = 'dead';
    this.lastDamage = this.lastDamage || '低语';
    setTimeout(() => this.finish(false), 1400);
  }

  finish(win) {
    if (this.state === 'end-screen') return;
    this.state = 'end-screen';
    const earned = this.emberEarned(win);
    this.meta.ember += earned;
    this.meta.best = Math.max(this.meta.best || 0, this.roomIndex + 1);
    this.saveMeta();
    this.ui.showHUD(false);
    const nextUnlock = UNLOCKS.filter((u) => !this.meta.unlocks.includes(u.id)).sort((a, b) => a.cost - b.cost)[0];
    let next;
    if (nextUnlock) {
      const need = Math.max(0, nextUnlock.cost - this.meta.ember);
      next = need > 0
        ? `距离解锁 <b>${nextUnlock.name}</b> 还差 <b>${need} 余烬</b>。再深入一层，或击杀更多精英。`
        : `<b>${nextUnlock.name}</b> 已可解锁，回到圣所花费 ${nextUnlock.cost} 余烬。`;
    } else {
      next = '所有内容已解锁。尝试在更少生命损失下击败钟摆主教。';
    }
    this.ui.showEnd({
      win,
      cause: win ? (this.floor === 2 ? '你熄灭了疫潮，圣城的第二层安静下来。' : '你击碎了钟摆，但低语仍在更深处回响。') : `死因：${this.lastDamage}`,
      room: this.roomIndex + 1,
      kills: this.kills,
      time: formatTime(this.runTime),
      next,
    });
    this.renderTitleMeta();
  }
}
