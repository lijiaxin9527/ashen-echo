import { worldToScreen, clamp } from './util.js';

const $ = (id) => document.getElementById(id);

export class UI {
  constructor(game) {
    this.game = game;
    this.hpFill = $('hp-fill');
    this.hpText = $('hp-text');
    this.emberFill = $('ember-fill');
    this.emberText = $('ember-text');
    this.goldText = $('gold-text');
    this.affixList = $('affix-list');
    this.affixCount = $('affix-count');
    this.roomKicker = $('room-kicker');
    this.roomTitle = $('room-title');
    this.roomObjective = $('room-objective');
    this.bossBar = $('boss-bar');
    this.bossFill = $('boss-fill');
    this.bossPhase = $('boss-phase');
    this.minimap = $('minimap');
    this.hint = $('hint');
    this.damageLayer = $('damage-layer');
    this.cards = $('reward-cards');
    this.rewardScreen = $('screen-reward');
    this.endScreen = $('screen-end');
    this.pauseScreen = $('screen-pause');
    this.skills = {};
    for (const el of document.querySelectorAll('.skill')) this.skills[el.dataset.skill] = el;
    this.enemyBars = new Map();
    this.hintTimer = 0;
    this.boss = null;
    this.lastAffixHTML = '';
  }

  bindButtons(handlers) {
    const on = (id, fn) => { const el = $(id); if (el) el.onclick = fn; };
    on('btn-start', handlers.start);
    on('btn-start-plague', handlers.startPlague);
    on('btn-start-blood', handlers.startBlood);
    on('btn-help', () => this.showScreen('help'));
    on('btn-help-close', () => this.showScreen('title'));
    on('btn-again', handlers.again);
    on('btn-menu', handlers.menu);
    on('btn-resume', handlers.resume);
    on('btn-restart', handlers.restart);
    on('btn-quit', handlers.quit);
    $('btn-reroll').onclick = () => this.rewardReroll?.();
    $('opt-shake').onchange = (e) => { this.game.shakeEnabled = e.target.checked; };
    $('opt-sound').onchange = (e) => { this.game.audio.setMuted(!e.target.checked); };
  }

  applyKit(kit) {
    if (!kit || !kit.skills) return;
    for (const slot of ['q', 'e', 'c']) {
      const el = this.skills[slot];
      if (!el) continue;
      const d = kit.skills[slot];
      el.querySelector('.glyph').textContent = d.glyph;
      el.querySelector('.name').textContent = d.name;
    }
  }

  renderWeapons(weapons, selected, onPick) {
    const wrap = document.getElementById('weapons');
    if (!wrap) return;
    wrap.innerHTML = '';
    for (const w of weapons) {
      const b = document.createElement('button');
      b.className = 'weapon-btn' + (w.id === selected ? ' active' : '');
      b.innerHTML = `<b>${w.glyph}</b>${w.name}`;
      b.title = w.desc;
      b.onclick = () => onPick(w.id);
      wrap.appendChild(b);
    }
  }

  renderContracts(meta, onPick) {
    const wrap = document.getElementById('contracts');
    if (!wrap) return;
    wrap.innerHTML = '';
    for (let i = 0; i <= 10; i++) {
      const b = document.createElement('button');
      b.className = 'contract' + ((meta.contract || 0) === i ? ' active' : '');
      b.textContent = i;
      b.title = i === 0 ? '无契约' : `敌人生命 +${i * 8}% / 伤害 +${i * 5}% / 余烬 +${i * 5}`;
      b.onclick = () => onPick(i);
      wrap.appendChild(b);
    }
  }

  showScreen(name) {
    for (const id of ['title', 'help', 'reward', 'shop', 'end', 'pause']) {
      const el = $('screen-' + id);
      if (el) el.classList.toggle('hidden', id !== name);
    }
    if (!name) {
      for (const id of ['title', 'help', 'reward', 'shop', 'end', 'pause']) $('screen-' + id)?.classList.add('hidden');
    }
  }

  hideScreens() { this.showScreen(null); }

  showHUD(v) { $('hud').classList.toggle('hidden', !v); }

  updateHUD() {
    const p = this.game.player;
    if (!p) return;
    const hpPct = clamp(p.hp / p.maxHp, 0, 1);
    this.hpFill.style.transform = `scaleX(${hpPct})`;
    this.hpText.textContent = `${Math.ceil(p.hp)} / ${p.maxHp}${p.shield > 0 ? `  (+${Math.ceil(p.shield)})` : ''}`;
    document.getElementById('vignette').classList.toggle('low', hpPct < 0.3);
    this.emberFill.style.transform = `scaleX(${clamp(p.ember / 100, 0, 1)})`;
    this.emberText.textContent = `余烬 ${Math.floor(p.ember)}`;
    this.goldText.textContent = p.gold;

    const cds = { attack: 0, dash: p.dashCd / Math.max(0.01, p.dashMax), q: p.cd.q / Math.max(0.01, p.cdMax.q), e: p.cd.e / Math.max(0.01, p.cdMax.e), c: p.cd.c / Math.max(0.01, p.cdMax.c), r: 1 - p.ember / 100 };
    for (const k in this.skills) {
      const el = this.skills[k];
      const v = clamp(cds[k] ?? 0, 0, 1);
      el.querySelector('.cd').style.setProperty('--p', `${v * 100}%`);
      const ready = k === 'r' ? p.ember >= 100 : (k === 'attack' ? true : (k === 'dash' ? p.dashCd <= 0 : p.cd[k] <= 0));
      el.classList.toggle('ready', ready);
    }

    const html = p.affixIdList.map((a) => {
      const def = this.game.affixDefs[a];
      return `<li><b>${def.icon}</b> ${def.name}</li>`;
    }).join('');
    if (html !== this.lastAffixHTML) {
      this.lastAffixHTML = html;
      this.affixList.innerHTML = html;
      this.affixCount.textContent = p.affixIdList.length;
    }

    for (const [bar, enemy] of this.enemyBars) {
      if (!enemy.alive) { this.removeEnemyBar(bar); continue; }
      this.positionEnemyBar(bar, enemy);
    }
    if (this.boss && this.boss.alive) {
      this.bossFill.style.transform = `scaleX(${clamp(this.boss.hp / this.boss.maxHp, 0, 1)})`;
    }
  }

  setRoom(kicker, title, objective) {
    this.roomKicker.textContent = kicker;
    this.roomTitle.textContent = title;
    this.roomObjective.textContent = objective;
  }

  setMinimap(total, current) {
    this.minimap.innerHTML = '';
    for (let i = 0; i < total; i++) {
      const el = document.createElement('i');
      if (i < current) el.className = 'done';
      if (i === current) el.className = 'now';
      this.minimap.appendChild(el);
    }
  }

  toast(msg, dur = 2200) {
    this.hint.textContent = msg;
    this.hint.classList.add('show');
    clearTimeout(this.hintTimer);
    this.hintTimer = setTimeout(() => this.hint.classList.remove('show'), dur);
  }

  flashHurt() {
    const v = $('vignette');
    v.animate([
      { boxShadow: 'inset 0 0 0 rgba(194,58,68,0)' },
      { boxShadow: 'inset 0 0 120px rgba(194,58,68,.55)' },
      { boxShadow: 'inset 0 0 0 rgba(194,58,68,0)' },
    ], { duration: 320, easing: 'ease-out' });
  }

  damageNumber(pos, amount, type = 'physical', crit = false) {
    if (!this.game.camera) return;
    const p = worldToScreen(pos.clone().add({ x: 0, y: 0.4, z: 0 }), this.game.camera, window.innerWidth, window.innerHeight);
    if (!p.visible) return;
    const el = document.createElement('div');
    const tcls = type === 'fire' ? 'fire' : type === 'ice' ? 'ice' : type === 'heal' ? 'heal' : type === 'lightning' ? 'lightning' : type === 'poison' ? 'poison' : type === 'holy' ? 'holy' : '';
    el.className = 'dmg ' + tcls + (crit ? ' crit' : '');
    el.textContent = (type === 'heal' ? '+' : '') + amount;
    el.style.left = p.x + 'px';
    el.style.top = p.y + 'px';
    this.damageLayer.appendChild(el);
    el.animate([
      { transform: 'translate(-50%,-50%) scale(.7)', opacity: 0 },
      { transform: 'translate(-50%,-60%) scale(1.08)', opacity: 1, offset: 0.18 },
      { transform: 'translate(-50%,-140%) scale(1)', opacity: 0 },
    ], { duration: crit ? 950 : 780, easing: 'cubic-bezier(.2,.8,.3,1)' }).onfinish = () => el.remove();
  }

  createEnemyBar(enemy) {
    const el = document.createElement('div');
    el.className = 'ebar';
    el.innerHTML = '<i></i>';
    $('damage-layer').appendChild(el);
    this.enemyBars.set(el, enemy);
    return el;
  }

  positionEnemyBar(el, enemy) {
    const p = worldToScreen(enemy.pos.clone().add({ x: 0, y: enemy.height || 1.4, z: 0 }), this.game.camera, window.innerWidth, window.innerHeight);
    if (!p.visible) { el.style.display = 'none'; return; }
    el.style.display = 'block';
    el.style.left = p.x + 'px';
    el.style.top = p.y + 'px';
    const pct = clamp(enemy.hp / enemy.maxHp, 0, 1);
    el.firstChild.style.transform = `scaleX(${pct})`;
    el.style.opacity = pct < 0.999 ? 1 : 0.35;
  }

  removeEnemyBar(el) {
    el.remove();
    this.enemyBars.delete(el);
  }

  clearEnemyBars() {
    for (const el of this.enemyBars.keys()) el.remove();
    this.enemyBars.clear();
  }

  setBossBar(boss) {
    this.boss = boss;
    this.bossBar.classList.remove('hidden');
    const nameEl = this.bossBar.querySelector('.boss-name');
    if (nameEl) nameEl.innerHTML = `${boss.name}<span>${boss.subtitle || ''}</span>`;
    this.bossPhase.textContent = '第一阶段';
  }

  setBossPhase(n) {
    const v = this.boss ? this.boss.variant : 'pendulum';
    if (v === 'plague') this.bossPhase.textContent = n === 2 ? '第二阶段 · 疫潮与图腾' : '第三阶段 · 溺亡之环';
    else if (v === 'collector') this.bossPhase.textContent = n === 2 ? '第二阶段 · 窃取与牢笼' : '第三阶段 · 万相归一';
    else if (v === 'eye') this.bossPhase.textContent = n === 2 ? '第二阶段 · 重力与回响' : '第三阶段 · 终焉之瞳';
    else if (v === 'twin') this.bossPhase.textContent = n === 2 ? '第二阶段 · 换位与合唱' : '第三阶段 · 二重唱';
    else this.bossPhase.textContent = n === 2 ? '第二阶段 · 锁链与侍从' : '第三阶段 · 终末钟鸣';
    this.bossBar.animate([
      { opacity: 0.4 }, { opacity: 1 },
    ], { duration: 500 });
  }

  hideBossBar() {
    this.bossBar.classList.add('hidden');
    this.boss = null;
  }

  showShop(items, gold, onBuy, onLeave) {
    const wrap = $('shop-items');
    wrap.innerHTML = '';
    $('shop-gold').textContent = Math.floor(gold);
    items.forEach((item, i) => {
      const el = document.createElement('div');
      el.className = 'shop-item' + (item.sold ? ' sold' : '');
      const can = !item.sold && gold >= item.cost;
      el.innerHTML = `
        <div class="icon">${item.icon}</div>
        <h3>${item.name}</h3>
        <p>${item.desc}</p>
        <button class="btn ${can ? 'primary' : 'ghost'}" ${can ? '' : 'disabled'}>${item.sold ? '已售出' : (gold >= item.cost ? `购买 · ${item.cost} 金` : `需要 ${item.cost} 金`)}</button>`;
      const btn = el.querySelector('button');
      if (can) btn.onclick = () => onBuy(i);
      wrap.appendChild(el);
    });
    $('btn-shop-leave').onclick = () => onLeave();
    this.showScreen('shop');
  }

  hideShop() { this.showScreen(null); }

  showReward(cards, onPick) {
    this.cards.innerHTML = '';
    const rb = $('btn-reroll');
    if (rb) {
      rb.disabled = !this.game.player || this.game.player.gold < 40;
      rb.textContent = `重随三选一（40 金）· 当前 ${this.game.player ? this.game.player.gold : 0}`;
    }
    cards.forEach((c, i) => {
      const el = document.createElement('div');
      el.className = `card ${c.rarity || ''}`;
      el.innerHTML = `
        <div class="num">${i + 1}</div>
        <div class="rarity">${c.rarityLabel || '烙印'}</div>
        <div class="icon">${c.icon}</div>
        <span class="type">${c.type}</span>
        <h3>${c.name}</h3>
        <p>${c.desc}</p>
        <div class="pick">点击嵌入 · 按 ${i + 1}</div>`;
      el.onclick = () => onPick(i);
      this.cards.appendChild(el);
    });
    this.showScreen('reward');
    this.rewardPick = onPick;
  }

  hideReward() { this.showScreen(null); }

  showEnd(data) {
    $('end-kicker').textContent = data.win ? '钟声止息' : '你被低语吞没';
    $('end-title').textContent = data.win ? '深渊记住了你的名字' : '死亡不是终点';
    $('end-cause').textContent = data.cause || '';
    $('end-stats').innerHTML = `
      <div>抵达房间<b>${data.room}</b></div>
      <div>击杀<b>${data.kills}</b></div>
      <div>本局时长<b>${data.time}</b></div>`;
    $('end-next').innerHTML = data.next;
    this.showScreen('end');
  }

  showPause(v) {
    this.pauseScreen.classList.toggle('hidden', !v);
  }
}
