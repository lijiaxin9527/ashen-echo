import * as THREE from '../vendor/three.module.js';
import { TAU, rand, makeCanvas } from './util.js';

export const PALETTE = {
  gold: 0xc9a063,
  ember: 0xff6a2a,
  ice: 0x6fd2ff,
  poison: 0x9fe05a,
  blood: 0xc23a44,
  steel: 0xd9d2c4,
  void: 0x8a5cff,
};

export function mat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: opts.roughness !== undefined ? opts.roughness : 0.85,
    metalness: opts.metalness !== undefined ? opts.metalness : 0.08,
    flatShading: opts.flat !== undefined ? opts.flat : true,
    emissive: opts.emissive || 0x000000,
    emissiveIntensity: opts.emissiveIntensity !== undefined ? opts.emissiveIntensity : 1,
    transparent: !!opts.transparent,
    opacity: opts.opacity !== undefined ? opts.opacity : 1,
    side: opts.side || THREE.FrontSide,
  });
}

function shadowDisk(r = 0.5, opacity = 0.35) {
  const m = new THREE.Mesh(
    new THREE.CircleGeometry(r, 24),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity, depthWrite: false })
  );
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.025;
  m.renderOrder = 2;
  return m;
}

export function createPlayerMesh() {
  const g = new THREE.Group();
  g.add(shadowDisk(0.5, 0.4));

  const cloak = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.2, 7), mat(0x34303f, { roughness: 1 }));
  cloak.position.y = 0.68;
  cloak.rotation.y = Math.PI / 7;
  g.add(cloak);

  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.34, 0.12, 7), mat(0x4a3423, { metalness: 0.3 }));
  belt.position.y = 1.03;
  g.add(belt);

  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.42, 0.28), mat(0x3a3330));
  chest.position.y = 1.2;
  g.add(chest);

  const trim = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.06, 0.3), mat(0x8a6a3c, { metalness: 0.6, emissive: 0x3a2410, emissiveIntensity: 0.6 }));
  trim.position.y = 1.03;
  g.add(trim);

  const hood = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.52, 6), mat(0x211f2a, { roughness: 1 }));
  hood.position.y = 1.62;
  g.add(hood);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 8, 6), mat(0x0d0c10));
  head.position.set(0, 1.5, 0.02);
  g.add(head);

  const eyeMat = mat(0x000000, { emissive: 0x9fe8ff, emissiveIntensity: 3 });
  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 4), eyeMat);
    eye.position.set(0.07 * sx, 1.51, 0.17);
    g.add(eye);
  }

  for (const sx of [-1, 1]) {
    const pauldron = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.16, 0.3), mat(0x3b3129, { metalness: 0.4 }));
    pauldron.position.set(0.32 * sx, 1.36, 0);
    pauldron.rotation.z = 0.22 * sx;
    g.add(pauldron);
  }

  const armL = new THREE.Group();
  armL.position.set(-0.3, 1.28, 0);
  const armLMesh = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.5, 0.13), mat(0x241f1d));
  armLMesh.position.y = -0.22;
  armL.add(armLMesh);
  g.add(armL);

  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), mat(0x000000, { emissive: 0x9fe8ff, emissiveIntensity: 2.4 }));
  orb.position.set(-0.34, 0.93, 0.22);
  g.add(orb);
  const orbLight = new THREE.PointLight(0x9fe8ff, 1.5, 3, 2);
  orbLight.position.copy(orb.position);
  g.add(orbLight);
  g.userData.orbLight = orbLight;

  const swordPivot = new THREE.Group();
  swordPivot.position.set(0.36, 1.12, 0.06);
  const bladeMat = mat(0xcfc6b4, { metalness: 0.85, roughness: 0.3, emissive: 0x2a1a0a, emissiveIntensity: 0.4 });
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.035, 1.35), bladeMat);
  blade.position.z = 0.72;
  swordPivot.add(blade);
  const edge = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.012, 1.36), mat(0x000000, { emissive: 0xffb060, emissiveIntensity: 1.4 }));
  edge.position.set(0, 0.026, 0.72);
  swordPivot.add(edge);
  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.06, 0.08), mat(0x8a6a3c, { metalness: 0.8 }));
  guard.position.z = 0.08;
  swordPivot.add(guard);
  swordPivot.rotation.x = -0.25;
  g.add(swordPivot);

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.42, 16),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  g.add(shadow);

  g.userData.parts = { swordPivot, orb, armL, hood, cloak, orbLight };
  return g;
}

export function createThrallMesh() {
  const g = new THREE.Group();
  g.add(shadowDisk(0.42, 0.34));
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 0.62, 4, 6), mat(0x6a4a3a, { roughness: 1 }));
  body.position.y = 0.72;
  body.rotation.x = 0.18;
  g.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 7, 5), mat(0x392821));
  head.position.set(0, 1.2, 0.16);
  g.add(head);
  const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.16), mat(0x211611));
  jaw.position.set(0, 1.11, 0.33);
  g.add(jaw);
  const crackMat = mat(0x000000, { emissive: 0xff5a1f, emissiveIntensity: 2.2 });
  for (let i = 0; i < 3; i++) {
    const crack = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.18 - i * 0.03, 0.02), crackMat);
    crack.position.set(rand(-0.18, 0.18), 0.75 + rand(-0.1, 0.25), 0.26);
    crack.rotation.z = rand(-0.5, 0.5);
    g.add(crack);
  }
  const eyeMat = mat(0x000000, { emissive: 0xff7a2a, emissiveIntensity: 3 });
  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.035, 5, 4), eyeMat);
    eye.position.set(0.075 * sx, 1.24, 0.34);
    g.add(eye);
  }
  for (const sx of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.62, 0.12), mat(0x3e2a22));
    arm.position.set(0.34 * sx, 0.74, 0.12);
    arm.rotation.x = -0.4;
    g.add(arm);
    const claw = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.24, 4), mat(0x1b1210));
    claw.position.set(0.34 * sx, 0.36, 0.34);
    claw.rotation.x = Math.PI;
    g.add(claw);
  }
  g.userData.parts = { body, head };
  return g;
}

export function createAcolyteMesh() {
  const g = new THREE.Group();
  g.add(shadowDisk(0.45, 0.34));
  const robe = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.35, 7), mat(0x35485c, { roughness: 1 }));
  robe.position.y = 0.7;
  g.add(robe);
  const trim = new THREE.Mesh(new THREE.ConeGeometry(0.44, 0.16, 7), mat(0x8a6a3c, { metalness: 0.5 }));
  trim.position.y = 0.35;
  g.add(trim);
  const hood = new THREE.Mesh(new THREE.SphereGeometry(0.24, 7, 6), mat(0x18222d));
  hood.position.y = 1.45;
  g.add(hood);
  const face = new THREE.Mesh(new THREE.CircleGeometry(0.15, 10), mat(0x05070a));
  face.position.set(0, 1.44, 0.22);
  g.add(face);
  const eyeMat = mat(0x000000, { emissive: 0x6fd2ff, emissiveIntensity: 3 });
  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.025, 5, 4), eyeMat);
    eye.position.set(0.05 * sx, 1.46, 0.27);
    g.add(eye);
  }
  const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.6, 5), mat(0x3b2b1c));
  staff.position.set(0.42, 0.85, 0.05);
  staff.rotation.z = -0.12;
  g.add(staff);
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), mat(0x000000, { emissive: 0x6fd2ff, emissiveIntensity: 2.8 }));
  orb.position.set(0.5, 1.68, 0.05);
  g.add(orb);
  g.userData.parts = { orb, staff };
  return g;
}

export function createMonkMesh() {
  const g = new THREE.Group();
  g.add(shadowDisk(0.75, 0.4));
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.85, 0.55), mat(0x3f3830));
  torso.position.y = 1.1;
  g.add(torso);
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.62, 0.65, 6), mat(0x2b2622));
  skirt.position.y = 0.45;
  g.add(skirt);
  const helm = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.34, 0.38), mat(0x51483b, { metalness: 0.5 }));
  helm.position.y = 1.68;
  g.add(helm);
  const slit = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 0.02), mat(0x000000, { emissive: 0xff5a1f, emissiveIntensity: 2 }));
  slit.position.set(0, 1.7, 0.2);
  g.add(slit);

  const shieldPivot = new THREE.Group();
  shieldPivot.position.set(0.48, 1.05, 0.42);
  const shield = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.95, 0.12), mat(0x6e6656, { metalness: 0.55 }));
  shield.position.z = 0.15;
  shieldPivot.add(shield);
  const rim = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.99, 0.06), mat(0x9a7b45, { metalness: 0.8, emissive: 0x2a1a08, emissiveIntensity: 0.5 }));
  rim.position.z = 0.1;
  shieldPivot.add(rim);
  g.add(shieldPivot);

  const hammerPivot = new THREE.Group();
  hammerPivot.position.set(-0.55, 1.2, 0.1);
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.1, 5), mat(0x3b2b1c));
  handle.position.y = -0.3;
  hammerPivot.add(handle);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.28, 0.28), mat(0x3d3a36, { metalness: 0.6 }));
  head.position.y = -0.85;
  hammerPivot.add(head);
  g.add(hammerPivot);
  g.userData.parts = { shieldPivot, hammerPivot, torso };
  return g;
}

export function createBossMesh(variant = 'pendulum') {
  const plague = variant === 'plague';
  const collector = variant === 'collector';
  const isEye = variant === 'eye';
  const twin = variant === 'twin';
  const robeC = plague ? 0x1e3326 : collector ? 0x2a1f3a : isEye ? 0x3a3020 : twin ? 0x1e2a3a : 0x241a2c;
  const trimC = plague ? 0x5a7a3a : collector ? 0x8a6a3c : isEye ? 0xc9a063 : twin ? 0x6fa8c9 : 0x6e532e;
  const maskC = plague ? 0xcfe0c0 : collector ? 0xe0d4c0 : isEye ? 0xfff0c8 : twin ? 0xd8e8f0 : 0xd8cbb2;
  const eyeC = plague ? 0x9fe05a : collector ? 0xb36bff : isEye ? 0xffffff : twin ? 0x9fe8ff : 0xffd27a;
  const g = new THREE.Group();
  g.add(shadowDisk(1.5, 0.5));
  const robe = new THREE.Mesh(new THREE.ConeGeometry(1.05, 2.7, 8), mat(robeC, { roughness: 1 }));
  robe.position.y = 1.35;
  g.add(robe);
  const robeTrim = new THREE.Mesh(new THREE.ConeGeometry(1.08, 0.25, 8), mat(trimC, { metalness: 0.6, emissive: plague ? 0x1a3a0a : 0x2a1a05, emissiveIntensity: 0.5 }));
  robeTrim.position.y = 0.18;
  g.add(robeTrim);
  const torso = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.9, 0.7), mat(plague ? 0x29402e : collector ? 0x382a48 : isEye ? 0x4a3e28 : twin ? 0x243648 : 0x332438));
  torso.position.y = 2.5;
  g.add(torso);
  for (const sx of [-1, 1]) {
    const pauldron = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.28, 0.6), mat(plague ? 0x3a5a2a : collector ? 0x5a3a6a : isEye ? 0x8a6a3c : twin ? 0x2a4a6a : 0x4a3420, { metalness: 0.6 }));
    pauldron.position.set(0.78 * sx, 2.85, 0);
    pauldron.rotation.z = 0.2 * sx;
    g.add(pauldron);
  }
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.5, 0.5), mat(maskC));
  head.position.y = 3.25;
  g.add(head);
  const mask = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.46, 0.06), mat(0xe6dcc6, { metalness: 0.3 }));
  mask.position.set(0, 3.25, 0.27);
  g.add(mask);
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), mat(0x000000, { emissive: eyeC, emissiveIntensity: 3.4 }));
  eye.position.set(0, 3.27, 0.31);
  g.add(eye);
  const hatBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.68, 0.12, 8), mat(plague ? 0x16241a : collector ? 0x1a1424 : isEye ? 0x2a2418 : twin ? 0x14202a : 0x1c1422));
  hatBrim.position.y = 3.58;
  g.add(hatBrim);
  const hat = new THREE.Mesh(new THREE.ConeGeometry(0.52, 1.0, 8), mat(plague ? 0x16241a : collector ? 0x1a1424 : isEye ? 0x2a2418 : twin ? 0x14202a : 0x1c1422));
  hat.position.y = 4.12;
  g.add(hat);

  const pendPivot = new THREE.Group();
  pendPivot.position.set(1.35, 2.9, 0.2);
  for (let i = 0; i < 6; i++) {
    const link = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.02, 4, 6), mat(0x8a6a3c, { metalness: 0.8 }));
    link.position.y = -i * 0.22;
    link.rotation.y = i * 0.5;
    pendPivot.add(link);
  }
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.7, 0.5), mat(0x9a9488, { metalness: 0.85, roughness: 0.35 }));
  blade.position.y = -1.75;
  pendPivot.add(blade);
  const bladeGlow = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.72, 0.06), mat(0x000000, { emissive: 0xffc24a, emissiveIntensity: 0.8 }));
  bladeGlow.position.set(0, -1.75, 0.24);
  pendPivot.add(bladeGlow);
  g.add(pendPivot);

  const bell = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.4, 8, 1, true), mat(0xb08a45, { metalness: 0.9, side: THREE.DoubleSide }));
  bell.position.set(-1.25, 2.35, 0.3);
  bell.rotation.x = Math.PI;
  g.add(bell);

  g.userData.parts = { pendPivot, blade, head, hat, bell, eye };
  return g;
}

function floorTexture() {
  const c = makeCanvas(512, (ctx, s) => {
    ctx.fillStyle = '#2a2a36';
    ctx.fillRect(0, 0, s, s);
    const n = 8, t = s / n;
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const v = 40 + Math.random() * 16;
        ctx.fillStyle = `rgb(${v},${v - 2},${v + 4})`;
        ctx.fillRect(x * t + 2, y * t + 2, t - 4, t - 4);
        ctx.strokeStyle = 'rgba(0,0,0,.55)';
        ctx.strokeRect(x * t + 2, y * t + 2, t - 4, t - 4);
        if (Math.random() < 0.28) {
          ctx.strokeStyle = 'rgba(0,0,0,.5)';
          ctx.lineWidth = 1 + Math.random();
          ctx.beginPath();
          let px = x * t + Math.random() * t, py = y * t;
          ctx.moveTo(px, py);
          for (let k = 0; k < 4; k++) {
            px += rand(-18, 18); py += t / 4;
            ctx.lineTo(px, py);
          }
          ctx.stroke();
        }
      }
    }
    for (let i = 0; i < 5; i++) {
      ctx.strokeStyle = 'rgba(201,160,99,.06)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(s / 2, s / 2, 60 + i * 36, rand(0, TAU), rand(0, TAU));
      ctx.stroke();
    }
  });
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function runeTexture(color = '#c9a063') {
  const c = makeCanvas(256, (ctx, s) => {
    ctx.clearRect(0, 0, s, s);
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(s / 2, s / 2, s * 0.42, 0, TAU); ctx.stroke();
    ctx.beginPath(); ctx.arc(s / 2, s / 2, s * 0.32, 0, TAU); ctx.stroke();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      const x1 = s / 2 + Math.cos(a) * s * 0.32, y1 = s / 2 + Math.sin(a) * s * 0.32;
      const x2 = s / 2 + Math.cos(a) * s * 0.42, y2 = s / 2 + Math.sin(a) * s * 0.42;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      if (i % 2 === 0) {
        const r = s * 0.24;
        ctx.beginPath();
        ctx.moveTo(s / 2 + Math.cos(a) * r, s / 2 + Math.sin(a) * r);
        ctx.lineTo(s / 2 + Math.cos(a + 0.5) * r * 0.8, s / 2 + Math.sin(a + 0.5) * r * 0.8);
        ctx.stroke();
      }
    }
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function buildArena(scene, opts = {}) {
  const group = new THREE.Group();
  scene.add(group);
  const size = 30;

  const floorTex = opts.noTex ? null : floorTexture();
  const floorMat = new THREE.MeshStandardMaterial({
    map: floorTex, roughness: 0.95, metalness: 0.02, color: floorTex ? 0xffffff : 0x3a3a48,
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(size, size), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = false;
  group.add(floor);

  // central sigil
  const sigil = new THREE.Mesh(
    new THREE.PlaneGeometry(10, 10),
    new THREE.MeshBasicMaterial({ map: opts.noTex ? null : runeTexture(opts.rune || '#c9a063'), transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  if (opts.noTex) sigil.visible = false;
  sigil.rotation.x = -Math.PI / 2;
  sigil.position.y = 0.02;
  sigil.renderOrder = 1;
  group.add(sigil);

  // walls
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x3c3648, roughness: 0.95, flatShading: true });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x564a52, roughness: 0.9, flatShading: true });
  const wallH = 3.2;
  const walls = [
    { x: 0, z: -15, w: 31, d: 1 },
    { x: 0, z: 15, w: 31, d: 1 },
    { x: -15, z: 0, w: 1, d: 31 },
    { x: 15, z: 0, w: 1, d: 31 },
  ];
  for (const w of walls) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w.w, wallH, w.d), wallMat);
    m.position.set(w.x, wallH / 2, w.z);
    group.add(m);
    const t = new THREE.Mesh(new THREE.BoxGeometry(w.w, 0.16, w.d + 0.08), trimMat);
    t.position.set(w.x, wallH - 0.1, w.z);
    group.add(t);
  }

  // columns
  const obstacles = [];
  const colPositions = [
    [-11, -10], [11, -10], [-11, 10], [11, 10],
    [-10, 0], [10, 0],
  ];
  for (const [x, z] of colPositions) {
    const col = new THREE.Group();
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.65, 4.2, 8), wallMat);
    shaft.position.y = 2.1;
    col.add(shaft);
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.35, 1.3), trimMat);
    base.position.y = 0.18;
    col.add(base);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.3, 1.25), trimMat);
    cap.position.y = 4.25;
    col.add(cap);
    col.position.set(x, 0, z);
    group.add(col);
    obstacles.push({ x, z, r: 0.85 });
  }

  // braziers
  const braziers = [];
  for (const [x, z] of [[-6.5, -6.5], [6.5, -6.5], [-6.5, 6.5], [6.5, 6.5]]) {
    const b = new THREE.Group();
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.32, 1.3, 6), mat(0x2e2622, { metalness: 0.4 }));
    stand.position.y = 0.65;
    b.add(stand);
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.24, 0.28, 8), mat(0x4a3420, { metalness: 0.6 }));
    bowl.position.y = 1.34;
    b.add(bowl);
    const flame = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), mat(0x000000, { emissive: 0xff6a2a, emissiveIntensity: 3 }));
    flame.position.y = 1.55;
    b.add(flame);
    const light = new THREE.PointLight(0xff7a35, 24, 12, 2);
    light.position.set(0, 1.9, 0);
    b.add(light);
    b.position.set(x, 0, z);
    group.add(b);
    braziers.push({ group: b, flame, light, pos: new THREE.Vector3(x, 1.55, z) });
  }

  // gate at north
  const gate = new THREE.Group();
  const gateMat = new THREE.MeshBasicMaterial({ color: 0xffc24a, transparent: true, opacity: 0.0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
  const barrier = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 3.0), gateMat);
  barrier.position.set(0, 1.5, -13.9);
  gate.add(barrier);
  const gateRuneMat = new THREE.MeshBasicMaterial({ map: opts.noTex ? null : runeTexture('#ffc24a'), color: 0xffc24a, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false });
  const gateRune = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4), gateRuneMat);
  gateRune.rotation.x = -Math.PI / 2;
  gateRune.position.set(0, 0.05, -12.4);
  gate.add(gateRune);
  for (const sx of [-1, 1]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.5, 4.2, 0.5), trimMat);
    pillar.position.set(2.4 * sx, 2.1, -14);
    gate.add(pillar);
    const top = new THREE.Mesh(new THREE.ConeGeometry(0.4, 0.9, 6), trimMat);
    top.position.set(2.4 * sx, 4.6, -14);
    gate.add(top);
  }
  group.add(gate);

  // rubble
  for (let i = 0; i < 18; i++) {
    const s = rand(0.2, 0.7);
    const r = new THREE.Mesh(new THREE.BoxGeometry(s, s * rand(0.4, 0.9), s * rand(0.6, 1.2)), wallMat);
    let x = rand(-12, 12), z = rand(-12, 12);
    if (Math.abs(x) < 5 && Math.abs(z) < 5) { x += 6 * Math.sign(x || 1); z += 6 * Math.sign(z || 1); }
    r.position.set(x, s * 0.3, z);
    r.rotation.set(rand(0, 1), rand(0, TAU), rand(0, 1));
    group.add(r);
  }

  // ambient dust
  const dustGeo = new THREE.BufferGeometry();
  const dust = [];
  for (let i = 0; i < 180; i++) dust.push(rand(-14, 14), rand(0.2, 5), rand(-14, 14));
  dustGeo.setAttribute('position', new THREE.Float32BufferAttribute(dust, 3));
  const dustMat = new THREE.PointsMaterial({ color: 0xc9a063, size: 0.035, transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending });
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  group.add(dustPoints);

  let gateOpen = false;
  const api = {
    group,
    obstacles,
    braziers,
    gate,
    gatePos: new THREE.Vector3(0, 0, -13),
    isGateOpen: () => gateOpen,
    setGate(open) {
      gateOpen = open;
      barrier.material.opacity = open ? 0.0 : 0.18;
      gateRuneMat.opacity = open ? 0.95 : 0.35;
      gateRuneMat.color.set(open ? 0x9fe8ff : 0xffc24a);
    },
    update(dt, t) {
      sigil.rotation.z += dt * 0.02;
      gateRune.rotation.z -= dt * 0.15;
      for (const b of braziers) {
        const s = 1 + Math.sin(t * 9 + b.pos.x) * 0.12;
        b.flame.scale.set(s, 1.25 * s, s);
        b.light.intensity = 22 + Math.sin(t * 13 + b.pos.z) * 5;
      }
      dustPoints.rotation.y += dt * 0.01;
    },
    dispose() {
      scene.remove(group);
    },
  };
  return api;
}

export function createWidowMesh() {
  const g = new THREE.Group();
  g.add(shadowDisk(0.42, 0.34));
  const robe = new THREE.Mesh(new THREE.ConeGeometry(0.36, 1.45, 7), mat(0x2a3440, { roughness: 1 }));
  robe.position.y = 0.75;
  g.add(robe);
  const veil = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.6, 6), mat(0x1a2028, { roughness: 1 }));
  veil.position.y = 1.55;
  g.add(veil);
  const face = new THREE.Mesh(new THREE.CircleGeometry(0.14, 10), mat(0x0a0d10));
  face.position.set(0, 1.48, 0.25);
  g.add(face);
  const tearMat = mat(0x000000, { emissive: 0x6fd2ff, emissiveIntensity: 2.8 });
  for (const sx of [-1, 1]) {
    const tear = new THREE.Mesh(new THREE.SphereGeometry(0.025, 5, 4), tearMat);
    tear.position.set(0.05 * sx, 1.42, 0.3);
    g.add(tear);
  }
  for (const sx of [-1, 1]) {
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 5), mat(0xcfc4ae));
    hand.position.set(0.32 * sx, 0.85, 0.25);
    g.add(hand);
  }
  g.userData.parts = { robe, veil };
  return g;
}

export function createZealotMesh() {
  const g = new THREE.Group();
  g.add(shadowDisk(0.4, 0.34));
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 0.7, 4, 6), mat(0x3a2a2a, { roughness: 1 }));
  body.position.y = 0.85;
  g.add(body);
  const hood = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.55, 6), mat(0x241a1a, { roughness: 1 }));
  hood.position.y = 1.42;
  g.add(hood);
  const mask = new THREE.Mesh(new THREE.CircleGeometry(0.16, 12), mat(0xd8cbb2));
  mask.position.set(0, 1.38, 0.24);
  g.add(mask);
  const rune = new THREE.Mesh(new THREE.CircleGeometry(0.13, 6), mat(0x000000, { emissive: 0xff2d2d, emissiveIntensity: 3 }));
  rune.position.set(0, 1.05, 0.3);
  g.add(rune);
  for (const sx of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.55, 0.1), mat(0x2a1e1e));
    arm.position.set(0.32 * sx, 1.0, 0.05);
    arm.rotation.z = sx * 0.5;
    g.add(arm);
  }
  g.userData.parts = { rune, body };
  return g;
}

export function createTotemMesh() {
  const g = new THREE.Group();
  g.add(shadowDisk(0.55, 0.38));
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.65, 0.3, 6), mat(0x2e3a2a, { roughness: 0.95 }));
  base.position.y = 0.15;
  g.add(base);
  const col = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 1.3, 6), mat(0x3e4a34));
  col.position.y = 0.85;
  g.add(col);
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), mat(0x000000, { emissive: 0x9fe05a, emissiveIntensity: 3 }));
  orb.position.y = 1.65;
  g.add(orb);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.03, 4, 16), mat(0x6a8a4a, { emissive: 0x2a5a1a, emissiveIntensity: 1 }));
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 1.65;
  g.add(ring);
  g.userData.parts = { orb, ring };
  return g;
}

export function createArcherMesh() {
  const g = new THREE.Group();
  g.add(shadowDisk(0.4, 0.34));
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.9, 5), mat(0x5a4a3a));
  body.position.y = 0.85;
  g.add(body);
  const rib = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.22, 0.2), mat(0x8a7a62));
  rib.position.y = 1.05;
  g.add(rib);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.18, 7, 6), mat(0xc9b08a));
  skull.position.y = 1.45;
  g.add(skull);
  const eyeMat = mat(0x000000, { emissive: 0xffd27a, emissiveIntensity: 3 });
  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.03, 5, 4), eyeMat);
    eye.position.set(0.06 * sx, 1.47, 0.16);
    g.add(eye);
  }
  const bow = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.025, 4, 14, Math.PI), mat(0x6a4a2a));
  bow.position.set(0.42, 1.0, 0.1);
  bow.rotation.z = -Math.PI / 2;
  g.add(bow);
  const string = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.76, 3), mat(0xd8cbb2));
  string.position.set(0.42, 1.0, 0.1);
  g.add(string);
  g.userData.parts = { bow, skull };
  return g;
}

export function createMirrorMesh() {
  const g = new THREE.Group();
  g.add(shadowDisk(0.42, 0.34));
  const robe = new THREE.Mesh(new THREE.ConeGeometry(0.4, 1.35, 7), mat(0x3a2a4a, { roughness: 1 }));
  robe.position.y = 0.7;
  g.add(robe);
  const hood = new THREE.Mesh(new THREE.SphereGeometry(0.23, 7, 6), mat(0x241a30));
  hood.position.y = 1.42;
  g.add(hood);
  const face = new THREE.Mesh(new THREE.CircleGeometry(0.15, 12), mat(0x05070a));
  face.position.set(0, 1.42, 0.22);
  g.add(face);
  const eyeMat = mat(0x000000, { emissive: 0xb36bff, emissiveIntensity: 3 });
  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.025, 5, 4), eyeMat);
    eye.position.set(0.05 * sx, 1.44, 0.27);
    g.add(eye);
  }
  const shard = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.5, 0.12), mat(0xd8cbb2, { metalness: 0.6, emissive: 0x4a2a6a, emissiveIntensity: 0.6 }));
  shard.position.set(0.38, 1.0, 0.1);
  g.add(shard);
  g.userData.parts = { shard };
  return g;
}
