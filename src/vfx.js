import * as THREE from '../vendor/three.module.js';
import { TAU, clamp, rand, radialTexture, fireTexture, iceTexture, poisonTexture } from './util.js';

const MAX_PARTICLES = 1500;

export class VFX {
  constructor(scene) {
    this.scene = scene;
    this.pos = new Float32Array(MAX_PARTICLES * 3);
    this.col = new Float32Array(MAX_PARTICLES * 3);
    this.baseCol = new Float32Array(MAX_PARTICLES * 3);
    this.size = new Float32Array(MAX_PARTICLES);
    this.alpha = new Float32Array(MAX_PARTICLES);
    this.vel = new Float32Array(MAX_PARTICLES * 3);
    this.life = new Float32Array(MAX_PARTICLES);
    this.maxLife = new Float32Array(MAX_PARTICLES);
    this.drag = new Float32Array(MAX_PARTICLES);
    this.grav = new Float32Array(MAX_PARTICLES);
    this.baseSize = new Float32Array(MAX_PARTICLES);
    this.cursor = 0;
    this.alive = 0;

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    const mat = new THREE.PointsMaterial({
      size: 0.16,
      vertexColors: true,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 8;
    scene.add(this.points);
    this.geo = geo;

    this.effects = [];
    this.trauma = 0;
    this.texFire = fireTexture();
    this.texIce = iceTexture();
    this.texPoison = poisonTexture();
    this.texGlow = radialTexture();
    this.tmpColor = new THREE.Color();
  }

  spawn(p) {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % MAX_PARTICLES;
    const i3 = i * 3;
    this.pos[i3] = p.x; this.pos[i3 + 1] = p.y; this.pos[i3 + 2] = p.z;
    const c = p.color !== undefined ? this.tmpColor.set(p.color) : this.tmpColor.set(0xffffff);
    this.baseCol[i3] = c.r; this.baseCol[i3 + 1] = c.g; this.baseCol[i3 + 2] = c.b;
    this.col[i3] = c.r; this.col[i3 + 1] = c.g; this.col[i3 + 2] = c.b;
    this.vel[i3] = p.vx || 0; this.vel[i3 + 1] = p.vy || 0; this.vel[i3 + 2] = p.vz || 0;
    this.life[i] = p.life || 0.5;
    this.maxLife[i] = this.life[i];
    this.drag[i] = p.drag !== undefined ? p.drag : 2.5;
    this.grav[i] = p.gravity !== undefined ? p.gravity : 0;
    this.baseSize[i] = p.size || 1;
    this.size[i] = p.size || 1;
    this.alpha[i] = p.alpha !== undefined ? p.alpha : 1;
    if (this.life[i] > 0) this.alive++;
  }

  burst(pos, color, count = 12, opts = {}) {
    const speed = opts.speed !== undefined ? opts.speed : 4;
    const spread = opts.spread !== undefined ? opts.spread : 1;
    const life = opts.life !== undefined ? opts.life : 0.5;
    const size = opts.size !== undefined ? opts.size : 1.2;
    const gravity = opts.gravity !== undefined ? opts.gravity : 0;
    const up = opts.up !== undefined ? opts.up : 0.35;
    const dir = opts.dir;
    for (let i = 0; i < count; i++) {
      let vx, vy, vz;
      if (dir) {
        const a = rand(-spread, spread);
        const ca = Math.cos(a), sa = Math.sin(a);
        vx = (dir.x * ca - dir.z * sa) * speed * rand(0.35, 1);
        vz = (dir.x * sa + dir.z * ca) * speed * rand(0.35, 1);
        vy = rand(-0.2, 1) * up * speed;
      } else {
        const a = Math.random() * TAU;
        const r = Math.sqrt(Math.random());
        vx = Math.cos(a) * speed * r;
        vz = Math.sin(a) * speed * r;
        vy = rand(0, 1) * up * speed;
      }
      this.spawn({
        x: pos.x + rand(-0.15, 0.15), y: pos.y + rand(-0.1, 0.35), z: pos.z + rand(-0.15, 0.15),
        vx, vy, vz,
        color: Array.isArray(color) ? color[i % color.length] : color,
        life: life * rand(0.7, 1.3),
        size: size * rand(0.7, 1.25),
        gravity, drag: opts.drag !== undefined ? opts.drag : 2.2,
        alpha: opts.alpha !== undefined ? opts.alpha : 1,
      });
    }
  }

  spark(pos, color = 0xffb060, n = 4) {
    this.burst(pos, color, n, { speed: 5, life: 0.28, size: 0.8, gravity: 7, spread: 1, up: 1 });
  }

  ring(pos, color, opts = {}) {
    const from = opts.from !== undefined ? opts.from : 0.3;
    const to = opts.to !== undefined ? opts.to : 5;
    const life = opts.life !== undefined ? opts.life : 0.45;
    const arc = opts.arc !== undefined ? opts.arc : TAU;
    const start = opts.startAngle || 0;
    const opacity = opts.opacity !== undefined ? opts.opacity : 0.9;
    const geo = new THREE.RingGeometry(0.88, 1.0, 72, 1, start, arc);
    const mat = new THREE.MeshBasicMaterial({
      color, transparent: true, opacity, side: THREE.DoubleSide,
      blending: opts.normal ? THREE.NormalBlending : THREE.AdditiveBlending,
      depthWrite: false,
    });
    const m = new THREE.Mesh(geo, mat);
    m.rotation.x = -Math.PI / 2;
    m.position.copy(pos);
    m.position.y += opts.y || 0.03;
    m.renderOrder = 7;
    this.scene.add(m);
    this.effects.push({ type: 'ring', mesh: m, life, maxLife: life, from, to, opacity, billboard: false });
  }

  disk(pos, color, radius, life, opacity = 0.5) {
    const geo = new THREE.CircleGeometry(1, 48);
    const mat = new THREE.MeshBasicMaterial({
      color, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const m = new THREE.Mesh(geo, mat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(pos.x, pos.y + 0.02, pos.z);
    m.scale.setScalar(radius);
    m.renderOrder = 6;
    this.scene.add(m);
    this.effects.push({ type: 'disk', mesh: m, life, maxLife: life, opacity, radius });
  }

  decal(pos, texture, radius, life, color = 0xffffff, opacity = 0.9) {
    const mat = new THREE.MeshBasicMaterial({
      map: texture, color, transparent: true, opacity, depthWrite: false,
      blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2,
    });
    const m = new THREE.Mesh(new THREE.CircleGeometry(1, 48), mat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(pos.x, 0.04, pos.z);
    m.scale.setScalar(radius);
    m.renderOrder = 5;
    this.scene.add(m);
    this.effects.push({ type: 'decal', mesh: m, life, maxLife: life, opacity, radius, spin: rand(-0.2, 0.2) });
  }

  telegraphCircle(pos, radius, life, color = 0xffc24a) {
    const mat = new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false,
      blending: THREE.NormalBlending,
    });
    const fill = new THREE.Mesh(new THREE.CircleGeometry(1, 48), mat);
    fill.rotation.x = -Math.PI / 2;
    fill.position.set(pos.x, 0.05, pos.z);
    fill.scale.setScalar(radius);
    fill.renderOrder = 4;
    this.scene.add(fill);
    const ringMat = new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.96, 1.0, 64), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.copy(fill.position);
    ring.scale.setScalar(radius);
    ring.renderOrder = 5;
    this.scene.add(ring);
    this.effects.push({ type: 'tele', fill, ring, life, maxLife: life, radius });
  }

  telegraphRect(pos, w, l, life, angle = 0, color = 0xffc24a) {
    const g = new THREE.PlaneGeometry(w, l);
    const mat = new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false,
      blending: THREE.NormalBlending,
    });
    const m = new THREE.Mesh(g, mat);
    m.rotation.x = -Math.PI / 2;
    m.rotation.z = -angle;
    m.position.set(pos.x, 0.05, pos.z);
    m.renderOrder = 4;
    this.scene.add(m);
    this.effects.push({ type: 'rect', mesh: m, life, maxLife: life, w, l, angle });
  }

  sector(pos, radius, startAngle, arc, color = 0xffc24a, life = 0.2, opacity = 0.35, inner = 0.55) {
    const seg = 24;
    const verts = [];
    const idx = [];
    for (let i = 0; i <= seg; i++) {
      const a = startAngle + (arc * i) / seg;
      const si = Math.sin(a), ci = Math.cos(a);
      verts.push(si * radius * inner, 0, ci * radius * inner);
      verts.push(si * radius, 0, ci * radius);
    }
    for (let i = 0; i < seg; i++) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      idx.push(a, b, d, a, d, c);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const mat = new THREE.MeshBasicMaterial({
      color, transparent: true, opacity, side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const m = new THREE.Mesh(geo, mat);
    m.position.set(pos.x, 0.07, pos.z);
    m.renderOrder = 7;
    this.scene.add(m);
    this.effects.push({ type: 'sector', mesh: m, life, maxLife: life, opacity });
  }

  slash(pos, dir, color = 0xffffff, opts = {}) {
    const radius = opts.radius || 2.6;
    const arc = opts.arc || Math.PI * 0.9;
    const base = Math.atan2(dir.x, dir.z);
    const geo = new THREE.RingGeometry(radius * 0.55, radius, 40, 1, base - arc / 2, arc);
    const mat = new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: 0.85, side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const m = new THREE.Mesh(geo, mat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(pos.x, pos.y + 0.6, pos.z);
    m.renderOrder = 8;
    this.scene.add(m);
    this.effects.push({ type: 'slash', mesh: m, life: opts.life || 0.18, maxLife: opts.life || 0.18, dir, radius });
  }

  beam(a, b, color = 0xffffff, width = 0.12, life = 0.18) {
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = dir.length();
    if (len < 0.01) return;
    const geo = new THREE.CylinderGeometry(width, width * 0.6, len, 6, 1, true);
    const mat = new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const m = new THREE.Mesh(geo, mat);
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    m.renderOrder = 8;
    this.scene.add(m);
    this.effects.push({ type: 'beam', mesh: m, life, maxLife: life });
  }

  pillar(pos, color = 0xffe2a0, height = 9, life = 0.4) {
    const geo = new THREE.CylinderGeometry(0.55, 0.9, height, 10, 1, true);
    const mat = new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending,
      depthWrite: false, side: THREE.DoubleSide,
    });
    const m = new THREE.Mesh(geo, mat);
    m.position.set(pos.x, height / 2, pos.z);
    m.renderOrder = 8;
    this.scene.add(m);
    this.effects.push({ type: 'pillar', mesh: m, life, maxLife: life, height });
  }

  afterimage(group, color = 0x9fe8ff, life = 0.22) {
    if (!this.ghostGeo) this.ghostGeo = new THREE.ConeGeometry(0.42, 1.3, 7);
    const m = new THREE.Mesh(this.ghostGeo, new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: 0.28, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    m.position.copy(group.position);
    m.position.y += 0.7;
    m.rotation.y = group.rotation.y;
    m.renderOrder = 6;
    this.scene.add(m);
    this.effects.push({ type: 'ghost', mesh: m, life, maxLife: life, mat: m.material });
  }

  shake(amount) {
    this.trauma = Math.min(1, this.trauma + amount);
  }

  update(dt) {
    // particles
    let alive = 0;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      const i3 = i * 3;
      if (this.life[i] <= 0) { this.alpha[i] = 0; continue; }
      alive++;
      const drag = Math.max(0, 1 - this.drag[i] * dt);
      this.vel[i3] *= drag;
      this.vel[i3 + 1] = this.vel[i3 + 1] * drag - this.grav[i] * dt;
      this.vel[i3 + 2] *= drag;
      this.pos[i3] += this.vel[i3] * dt;
      this.pos[i3 + 1] += this.vel[i3 + 1] * dt;
      this.pos[i3 + 2] += this.vel[i3 + 2] * dt;
      if (this.pos[i3 + 1] < 0.05) { this.pos[i3 + 1] = 0.05; this.vel[i3 + 1] *= -0.2; }
      const t = this.life[i] / this.maxLife[i];
      this.alpha[i] = t * t * 0.9;
      const f = t * t;
      this.col[i3] = this.baseCol[i3] * f;
      this.col[i3 + 1] = this.baseCol[i3 + 1] * f;
      this.col[i3 + 2] = this.baseCol[i3 + 2] * f;
    }
    this.alive = alive;
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.color.needsUpdate = true;

    // effects
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const e = this.effects[i];
      e.life -= dt;
      const t = clamp(e.life / e.maxLife, 0, 1);
      if (e.type === 'ring') {
        const r = e.to + (e.from - e.to) * t;
        e.mesh.scale.setScalar(r);
        e.mesh.material.opacity = e.opacity * t;
      } else if (e.type === 'disk') {
        e.mesh.material.opacity = e.opacity * t * (0.7 + 0.3 * Math.sin(t * 20));
      } else if (e.type === 'decal') {
        e.mesh.material.opacity = e.opacity * Math.min(1, t * 2.5);
        e.mesh.rotation.z += e.spin * dt;
      } else if (e.type === 'tele') {
        e.fill.material.opacity = 0.12 + 0.22 * (1 - t);
        e.ring.material.opacity = 0.5 + 0.45 * Math.sin((1 - t) * Math.PI);
        const s = e.radius * (0.96 + 0.04 * t);
        e.ring.scale.setScalar(s);
      } else if (e.type === 'rect') {
        e.mesh.material.opacity = 0.12 + 0.24 * (1 - t);
      } else if (e.type === 'sector') {
        e.mesh.material.opacity = e.opacity * t;
      } else if (e.type === 'slash') {
        const s = 1 + (1 - t) * 0.28;
        e.mesh.scale.setScalar(s);
        e.mesh.material.opacity = t * 0.9;
      } else if (e.type === 'beam') {
        e.mesh.material.opacity = t;
        e.mesh.scale.x = e.mesh.scale.z = 0.6 + t * 0.6;
      } else if (e.type === 'pillar') {
        e.mesh.material.opacity = t * 0.55;
        e.mesh.scale.y = 0.6 + t * 0.4;
      } else if (e.type === 'ghost') {
        e.mat.opacity = t * 0.3;
      }
      if (e.life <= 0) {
        const meshes = [];
        if (e.type === 'tele') { meshes.push(e.fill, e.ring); }
        else if (e.mesh) meshes.push(e.mesh);
        for (const m of meshes) {
          if (!m) continue;
          this.scene.remove(m);
          if (e.type !== 'ghost') m.geometry?.dispose?.();
          if (m.material) m.material.dispose?.();
        }
        this.effects.splice(i, 1);
      }
    }
    // trauma decay
    this.trauma = Math.max(0, this.trauma - dt * 1.9);
  }

  clear() {
    for (const e of this.effects) {
      this.scene.remove(e.mesh);
      if (e.mesh.material) e.mesh.material.dispose?.();
    }
    this.effects.length = 0;
    for (let i = 0; i < MAX_PARTICLES; i++) { this.life[i] = 0; this.alpha[i] = 0; }
  }
}
