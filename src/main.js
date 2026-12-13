import { Game } from './game.js';

const canvas = document.getElementById('game');
const glWarn = document.getElementById('gl-warn');
canvas.addEventListener('webglcontextlost', (e) => {
  window.__GL_LOST__ = { msg: e.statusMessage || '', time: performance.now() };
  console.warn('WEBGL CONTEXT LOST', e.statusMessage);
  glWarn?.classList.remove('hidden');
}, false);
canvas.addEventListener('webglcontextrestored', () => {
  window.__GL_RESTORED__ = true;
  glWarn?.classList.add('hidden');
}, false);
let game;
try {
  game = new Game(canvas);
} catch (err) {
  console.error(err);
  document.body.innerHTML = '<div style="color:#e9e1d2;font-family:sans-serif;padding:40px">无法启动 WebGL。请使用支持 WebGL2 的浏览器。<pre>' + (err && err.message) + '</pre></div>';
  throw err;
}

window.__GAME__ = {
  version: '0.1.0',
  game,
  snapshot() {
    const g = game;
    return {
      state: g.state,
      room: g.roomIndex,
      roomName: g.state === 'menu' ? 'menu' : null,
      hp: g.player ? Math.round(g.player.hp) : null,
      maxHp: g.player ? g.player.maxHp : null,
      ember: g.player ? Math.round(g.player.ember) : null,
      enemies: g.enemies.length,
      bossHp: g.boss ? Math.round(g.boss.hp) : null,
      bossPhase: g.boss ? g.boss.phase : null,
      player: g.player ? { x: +g.player.pos.x.toFixed(2), z: +g.player.pos.z.toFixed(2) } : null,
      affixes: g.player ? g.player.affixIdList : [],
      kills: g.kills,
      particles: g.vfx.alive,
      projectiles: g.projectiles.length,
      fps: g._fps || 0,
      triangles: g.renderer.info.render.triangles,
      calls: g.renderer.info.render.calls,
      sceneChildren: g.scene.children.length,
      contextLost: g.renderer.getContext().isContextLost(),
      camera: g.camera.position.toArray().map((v) => +v.toFixed(1)),
    };
  },
  debug: {
    damage(n) { game.player.takeDamage(n, '调试伤害'); },
    heal(n) { game.player.heal(n); },
    giveAffix(id) { game.applyAffix(id); },
    killAll() { for (const e of [...game.enemies]) e.takeDamage(9999, {}); },
    spawn(type, x = 0, z = 0) { game.spawnEnemy(type, new (Object.getPrototypeOf(game.player.pos).constructor)(x, 0, z), {}); },
    teleport(x, z) { game.player.pos.set(x, 0, z); },
    skipRoom() { game.cleared = true; game.arena.setGate(true); game.nextRoom(); },
    win() { game.onBossDefeated(); },
    resetMeta() { localStorage.removeItem('ashen_echo_meta_v1'); location.reload(); },
  },
};

window.__ERRORS__ = [];
window.addEventListener('error', (e) => {
  window.__ERRORS__.push(String(e.message));
  console.error('GAME ERROR', e.message, e.filename, e.lineno);
});
window.addEventListener('unhandledrejection', (e) => {
  window.__ERRORS__.push('promise: ' + String(e.reason));
});

let frames = 0, lastFps = performance.now();
function tick() {
  frames++;
  const now = performance.now();
  if (now - lastFps > 1000) {
    game._fps = Math.round(frames * 1000 / (now - lastFps));
    frames = 0;
    lastFps = now;
  }
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
