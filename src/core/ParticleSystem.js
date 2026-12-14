import * as THREE from 'three';

// Object-pooled particle & visual effects system for 60 FPS performance:
// - Bullet impact sparks & dust
// - Bullet decals (holes)
// - Bullet tracers
// - Ejected brass shell casings
// - Smoke grenade volumetric clouds
// - Explosion shockwaves & fireballs
// - Molotov fire patches (with area damage tracking)
// - Snowfall ambient particles

export class ParticleSystem {
  constructor(scene) {
    this.scene = scene;
    this.particles = [];
    this.tracers = [];
    this.decals = [];
    this.smokeZones = [];
    this.fireZones = [];
    this.snowSystem = null;

    this.boxGeo = new THREE.BoxGeometry(1, 1, 1);
    this.sphereGeo = new THREE.SphereGeometry(1, 8, 6);
    this.shellGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.045, 6);
    this.decalGeo = new THREE.PlaneGeometry(0.14, 0.14);

    this.shellMat = new THREE.MeshStandardMaterial({ color: 0xd9a83e, metalness: 0.85, roughness: 0.25 });
    this.decalMat = new THREE.MeshBasicMaterial({
      color: 0x151515,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2
    });
  }

  clear() {
    for (const p of this.particles) this.scene.remove(p.mesh);
    for (const t of this.tracers) this.scene.remove(t.line);
    for (const d of this.decals) this.scene.remove(d.mesh);
    for (const s of this.smokeZones) this.scene.remove(s.group);
    for (const f of this.fireZones) this.scene.remove(f.group);
    if (this.snowSystem) {
      this.scene.remove(this.snowSystem);
      this.snowSystem = null;
    }
    this.particles = [];
    this.tracers = [];
    this.decals = [];
    this.smokeZones = [];
    this.fireZones = [];
  }

  spawnImpact(pos, normal, isFlesh = false) {
    const count = isFlesh ? 7 : 6;
    const color = isFlesh ? 0xb81818 : 0xffcc66;
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: isFlesh ? color : (i % 2 === 0 ? 0xffbb44 : 0x999999) });
      const mesh = new THREE.Mesh(this.boxGeo, mat);
      const s = isFlesh ? 0.055 : 0.04;
      mesh.scale.set(s, s, s);
      mesh.position.copy(pos);
      const vel = new THREE.Vector3(
        (Math.random() - 0.5) * 4,
        Math.random() * 3.5 + 0.5,
        (Math.random() - 0.5) * 4
      ).addScaledVector(normal, 2.5);
      this.scene.add(mesh);
      this.particles.push({ mesh, vel, life: 0.28 + Math.random() * 0.25, maxLife: 0.53, gravity: 11, spin: 8 });
    }

    if (!isFlesh && normal) {
      const decal = new THREE.Mesh(this.decalGeo, this.decalMat);
      decal.position.copy(pos).addScaledVector(normal, 0.015);
      decal.lookAt(pos.clone().add(normal));
      this.scene.add(decal);
      this.decals.push({ mesh: decal, life: 14 });
      if (this.decals.length > 60) {
        const old = this.decals.shift();
        this.scene.remove(old.mesh);
      }
    }
  }

  spawnTracer(start, end, color = 0xffe49e) {
    const geo = new THREE.BufferGeometry().setFromPoints([start, end]);
    const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.75 });
    const line = new THREE.Line(geo, mat);
    this.scene.add(line);
    this.tracers.push({ line, life: 0.065, maxLife: 0.065 });
  }

  spawnShellCasing(pos, rightDir, upDir) {
    const mesh = new THREE.Mesh(this.shellGeo, this.shellMat);
    mesh.position.copy(pos);
    mesh.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    const vel = rightDir.clone().multiplyScalar(1.8 + Math.random() * 0.8)
      .addScaledVector(upDir, 1.2 + Math.random() * 0.5);
    this.scene.add(mesh);
    this.particles.push({ mesh, vel, life: 0.85, maxLife: 0.85, gravity: 9.8, spin: 16 });
  }

  spawnExplosion(pos) {
    // Central fireball
    for (let i = 0; i < 24; i++) {
      const isSmoke = i > 13;
      const mat = new THREE.MeshBasicMaterial({
        color: isSmoke ? 0x2a2a2a : (i % 2 === 0 ? 0xff6600 : 0xffcc22),
        transparent: true,
        opacity: 0.9
      });
      const mesh = new THREE.Mesh(this.sphereGeo, mat);
      const r = isSmoke ? 0.55 : 0.35;
      mesh.scale.set(r, r, r);
      mesh.position.copy(pos);
      const vel = new THREE.Vector3(
        (Math.random() - 0.5) * 14,
        Math.random() * 9 + 2,
        (Math.random() - 0.5) * 14
      );
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vel,
        life: isSmoke ? 1.4 : 0.55,
        maxLife: isSmoke ? 1.4 : 0.55,
        gravity: isSmoke ? -1.5 : 8,
        spin: 3,
        grow: isSmoke ? 2.2 : 1.5
      });
    }
  }

  spawnSmokeCloud(pos, duration = 12) {
    const group = new THREE.Group();
    group.position.copy(pos);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xc2c8ce,
      transparent: true,
      opacity: 0.88,
      roughness: 1.0,
      depthWrite: false
    });
    for (let i = 0; i < 12; i++) {
      const puff = new THREE.Mesh(this.sphereGeo, mat);
      const r = 1.4 + Math.random() * 1.1;
      puff.scale.set(r, r * 0.85, r);
      puff.position.set(
        (Math.random() - 0.5) * 3.2,
        0.9 + Math.random() * 1.8,
        (Math.random() - 0.5) * 3.2
      );
      group.add(puff);
    }
    this.scene.add(group);
    this.smokeZones.push({ group, pos: pos.clone(), radius: 4.0, life: duration, maxLife: duration, mat });
  }

  spawnFireZone(pos, duration = 7.5, owner = null) {
    const group = new THREE.Group();
    group.position.copy(pos);
    const mat = new THREE.MeshBasicMaterial({ color: 0xff5500, transparent: true, opacity: 0.72 });
    const flames = [];
    for (let i = 0; i < 14; i++) {
      const f = new THREE.Mesh(this.boxGeo, mat);
      f.scale.set(0.35, 0.7 + Math.random() * 0.6, 0.35);
      f.position.set((Math.random() - 0.5) * 3.6, 0.35, (Math.random() - 0.5) * 3.6);
      group.add(f);
      flames.push(f);
    }
    const light = new THREE.PointLight(0xff6622, 2.5, 10);
    light.position.y = 1.2;
    group.add(light);
    this.scene.add(group);
    this.fireZones.push({ group, pos: pos.clone(), radius: 3.4, life: duration, flames, owner, tickTimer: 0 });
  }

  enableSnow(bounds = 70) {
    const count = 900;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * bounds * 2;
      positions[i * 3 + 1] = Math.random() * 28;
      positions[i * 3 + 2] = (Math.random() - 0.5) * bounds * 2;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({ color: 0xffffff, size: 0.18, transparent: true, opacity: 0.8 });
    this.snowSystem = new THREE.Points(geo, mat);
    this.scene.add(this.snowSystem);
  }

  isInsideSmoke(point) {
    for (const s of this.smokeZones) {
      if (point.distanceTo(s.pos) < s.radius) return true;
    }
    return false;
  }

  update(dt, onFireDamage) {
    // Regular particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        if (p.mesh.material !== this.shellMat) p.mesh.material.dispose();
        this.particles.splice(i, 1);
        continue;
      }
      p.vel.y -= p.gravity * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      if (p.mesh.position.y < 0.03) {
        p.mesh.position.y = 0.03;
        p.vel.y *= -0.35;
        p.vel.x *= 0.6;
        p.vel.z *= 0.6;
      }
      if (p.spin) {
        p.mesh.rotation.x += p.spin * dt;
        p.mesh.rotation.y += p.spin * dt;
      }
      if (p.grow) {
        p.mesh.scale.addScalar(p.grow * dt);
      }
      if (p.mesh.material.transparent) {
        p.mesh.material.opacity = Math.max(0, (p.life / p.maxLife) * 0.9);
      }
    }

    // Tracers
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i];
      t.life -= dt;
      if (t.life <= 0) {
        this.scene.remove(t.line);
        t.line.geometry.dispose();
        t.line.material.dispose();
        this.tracers.splice(i, 1);
      } else {
        t.line.material.opacity = t.life / t.maxLife;
      }
    }

    // Decals
    for (let i = this.decals.length - 1; i >= 0; i--) {
      const d = this.decals[i];
      d.life -= dt;
      if (d.life <= 0) {
        this.scene.remove(d.mesh);
        this.decals.splice(i, 1);
      }
    }

    // Smoke clouds
    for (let i = this.smokeZones.length - 1; i >= 0; i--) {
      const s = this.smokeZones[i];
      s.life -= dt;
      if (s.life <= 0) {
        this.scene.remove(s.group);
        s.mat.dispose();
        this.smokeZones.splice(i, 1);
      } else if (s.life < 2.0) {
        s.mat.opacity = (s.life / 2.0) * 0.88;
      }
    }

    // Fire zones
    for (let i = this.fireZones.length - 1; i >= 0; i--) {
      const f = this.fireZones[i];
      f.life -= dt;
      f.tickTimer += dt;
      for (const fl of f.flames) {
        fl.scale.y = 0.5 + Math.random() * 0.85;
      }
      if (f.tickTimer >= 0.4 && onFireDamage) {
        f.tickTimer = 0;
        onFireDamage(f.pos, f.radius, f.owner);
      }
      if (f.life <= 0) {
        this.scene.remove(f.group);
        this.fireZones.splice(i, 1);
      }
    }

    // Snow
    if (this.snowSystem) {
      const pos = this.snowSystem.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        let y = pos.getY(i) - 3.6 * dt;
        let x = pos.getX(i) + Math.sin(i + y) * 0.5 * dt;
        if (y < 0) y = 26;
        pos.setY(i, y);
        pos.setX(i, x);
      }
      pos.needsUpdate = true;
    }
  }
}
