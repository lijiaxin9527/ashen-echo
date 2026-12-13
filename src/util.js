import * as THREE from '../vendor/three.module.js';

export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const invLerp = (a, b, v) => (v - a) / (b - a);
export const rand = (a = 0, b = 1) => a + Math.random() * (b - a);
export const randInt = (a, b) => Math.floor(rand(a, b + 1));
export const choice = (arr) => arr[Math.floor(Math.random() * arr.length)];
export const shuffle = (arr) => {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
export const damp = (a, b, lambda, dt) => lerp(a, b, 1 - Math.exp(-lambda * dt));
export const angleOf = (v) => Math.atan2(v.x, v.z);
export const angleDelta = (a, b) => {
  let d = b - a;
  while (d > Math.PI) d -= TAU;
  while (d < -Math.PI) d += TAU;
  return d;
};
export const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const flat = (v) => new THREE.Vector3(v.x, 0, v.z);

export function makeCanvas(size, draw) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  draw(ctx, size);
  return c;
}

export function radialTexture(stops = [[0, 'rgba(255,255,255,1)'], [0.4, 'rgba(255,255,255,.55)'], [1, 'rgba(255,255,255,0)']], size = 128) {
  const c = makeCanvas(size, (ctx, s) => {
    const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    for (const [p, col] of stops) g.addColorStop(p, col);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function ringTexture(color = '255,255,255', size = 128) {
  const c = makeCanvas(size, (ctx, s) => {
    ctx.clearRect(0, 0, s, s);
    ctx.strokeStyle = `rgba(${color},1)`;
    ctx.lineWidth = 5;
    ctx.shadowColor = `rgba(${color},1)`;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(s / 2, s / 2, s * 0.4, 0, TAU);
    ctx.stroke();
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function fireTexture() {
  const c = makeCanvas(256, (ctx, s) => {
    const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    g.addColorStop(0, 'rgba(255,210,120,.95)');
    g.addColorStop(.25, 'rgba(255,120,40,.8)');
    g.addColorStop(.6, 'rgba(180,40,10,.35)');
    g.addColorStop(1, 'rgba(40,10,5,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 40; i++) {
      const a = Math.random() * TAU, r = Math.random() * s * 0.42;
      const x = s / 2 + Math.cos(a) * r, y = s / 2 + Math.sin(a) * r;
      const rr = 2 + Math.random() * 8;
      const gg = ctx.createRadialGradient(x, y, 0, x, y, rr);
      gg.addColorStop(0, 'rgba(255,180,80,.5)');
      gg.addColorStop(1, 'rgba(255,80,20,0)');
      ctx.fillStyle = gg;
      ctx.fillRect(x - rr, y - rr, rr * 2, rr * 2);
    }
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function iceTexture() {
  const c = makeCanvas(256, (ctx, s) => {
    const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    g.addColorStop(0, 'rgba(220,245,255,.85)');
    g.addColorStop(.45, 'rgba(90,190,255,.5)');
    g.addColorStop(1, 'rgba(20,60,120,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
    ctx.strokeStyle = 'rgba(200,240,255,.7)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 9; i++) {
      const a = Math.random() * TAU, r = Math.random() * s * 0.32;
      const x = s / 2 + Math.cos(a) * r, y = s / 2 + Math.sin(a) * r;
      const l = 12 + Math.random() * 34;
      ctx.beginPath();
      for (let k = 0; k < 3; k++) {
        const ang = (k / 3) * TAU + Math.random() * 0.5;
        ctx.moveTo(x, y);
        ctx.lineTo(x + Math.cos(ang) * l, y + Math.sin(ang) * l);
      }
      ctx.stroke();
    }
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function poisonTexture() {
  const c = makeCanvas(256, (ctx, s) => {
    const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    g.addColorStop(0, 'rgba(190,255,110,.55)');
    g.addColorStop(.5, 'rgba(80,170,40,.35)');
    g.addColorStop(1, 'rgba(20,50,10,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 26; i++) {
      const x = Math.random() * s, y = Math.random() * s, r = 3 + Math.random() * 14;
      ctx.fillStyle = `rgba(${120 + Math.random() * 80 | 0},255,${80 + Math.random() * 60 | 0},.12)`;
      ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    }
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function worldToScreen(pos, camera, w, h) {
  const p = pos.clone().project(camera);
  return { x: (p.x * 0.5 + 0.5) * w, y: (-p.y * 0.5 + 0.5) * h, visible: p.z < 1 };
}

export function formatTime(sec) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}
