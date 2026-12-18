import * as THREE from 'three';

export class ParticleSystem {
  constructor(scene) {
    this.scene = scene;
    this.particles = [];
    this.tracers = [];
    this.rings = [];
    this.boxGeo = new THREE.BoxGeometry(1, 1, 1);
    this.sphereGeo = new THREE.SphereGeometry(0.5, 7, 6);
    this.ringGeo = new THREE.RingGeometry(0.65, 1.0, 20);
  }

  spawnTracer(start, end, color = 0xffe4a0, life = 0.08) {
    const geom = new THREE.BufferGeometry().setFromPoints([start, end]);
    const mat = new THREE.LineBasicMaterial({
      color,
      transparent: true,
      opacity: 0.9,
    });
    const line = new THREE.Line(geom, mat);
    this.scene.add(line);
    this.tracers.push({ line, life, maxLife: life });
  }

  spawnBurst(
    position,
    {
      count = 10,
      color = 0xffaa33,
      speed = 10,
      size = 0.35,
      gravity = 18,
      life = 0.5,
      normal = null,
      spread = 0.85,
      grow = false,
      useSphere = false,
    } = {}
  ) {
    const geo = useSphere ? this.sphereGeo : this.boxGeo;
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95 });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(position);
      const s = size * (0.6 + Math.random() * 0.75);
      mesh.scale.set(s, s, s);

      const dir = new THREE.Vector3(
        Math.random() * 2 - 1,
        Math.random() * 2 - 1,
        Math.random() * 2 - 1
      ).normalize();

      if (normal) {
        dir.multiplyScalar(spread).add(normal).normalize();
      } else {
        dir.y = Math.abs(dir.y) * 0.85 + 0.15;
        dir.normalize();
      }

      const vel = dir.multiplyScalar(speed * (0.45 + Math.random() * 0.85));
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vel,
        gravity,
        life: life * (0.7 + Math.random() * 0.45),
        maxLife: life,
        grow,
      });
    }
  }

  spawnShockRing(position, cameraPos, { color = 0xffd84d, startScale = 0.5, endScale = 4.2, life = 0.24 } = {}) {
    const mat = new THREE.MeshBasicMaterial({
      color,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.ringGeo, mat);
    mesh.position.copy(position);
    if (cameraPos) mesh.lookAt(cameraPos);
    mesh.scale.setScalar(startScale);
    this.scene.add(mesh);
    this.rings.push({ mesh, startScale, endScale, life, maxLife: life });
  }

  spawnShellCasing(position, rightDir) {
    const mat = new THREE.MeshBasicMaterial({ color: 0xe6b84c, transparent: true, opacity: 1 });
    const mesh = new THREE.Mesh(this.boxGeo, mat);
    mesh.position.copy(position);
    mesh.scale.set(0.025, 0.025, 0.065);
    const vel = rightDir
      .clone()
      .multiplyScalar(2.4 + Math.random() * 1.2)
      .add(new THREE.Vector3(0, 1.8 + Math.random() * 0.8, (Math.random() - 0.5) * 0.8));
    this.scene.add(mesh);
    this.particles.push({
      mesh,
      vel,
      gravity: 14,
      life: 0.55,
      maxLife: 0.55,
      grow: false,
    });
  }

  spawnMuzzleFlash(position) {
    this.spawnBurst(position, {
      count: 3,
      color: 0xffdf7a,
      speed: 3.2,
      size: 0.14,
      gravity: 0,
      life: 0.07,
    });
  }

  /**
   * Directional bullet impact on a Titan's body: impact flash + flesh/rock spray + rising Titan steam.
   */
  spawnBulletImpact(position, normal, { isRock = false, cameraPos = null } = {}) {
    // Instant bright flash dot at strike point
    this.spawnShockRing(position, cameraPos, {
      color: isRock ? 0xffe4a8 : 0xff7755,
      startScale: 0.22,
      endScale: 1.05,
      life: 0.11,
    });

    // Directional flesh / stone spray along hit normal
    this.spawnBurst(position, {
      count: isRock ? 7 : 8,
      color: isRock ? 0x8a7d70 : 0xb8201c,
      speed: 11,
      size: 0.28,
      gravity: 22,
      life: 0.34,
      normal,
      spread: 0.72,
    });

    // Hot spark flecks
    this.spawnBurst(position, {
      count: 4,
      color: 0xffd27a,
      speed: 14,
      size: 0.16,
      gravity: 16,
      life: 0.18,
      normal,
      spread: 0.65,
    });

    // Rising Titan steam wisps
    this.spawnBurst(position, {
      count: 3,
      color: 0xeae5dc,
      speed: 3.6,
      size: 0.6,
      gravity: -3.8, // rises upward
      life: 0.6,
      normal,
      spread: 0.9,
      grow: true,
      useSphere: true,
    });
  }

  /**
   * High-feedback hit effect when shooting an active Weak Point before it shatters.
   */
  spawnWeakPointHit(position, normal, progress01, cameraPos) {
    this.spawnShockRing(position, cameraPos, {
      color: progress01 > 0.65 ? 0xffffff : 0xffd24c,
      startScale: 0.4,
      endScale: 1.8 + progress01 * 1.4,
      life: 0.16,
    });

    this.spawnBurst(position, {
      count: 10,
      color: 0xffe066,
      speed: 16 + progress01 * 6,
      size: 0.34,
      gravity: 14,
      life: 0.32,
      normal,
      spread: 0.85,
    });

    this.spawnBurst(position, {
      count: 4,
      color: 0xff4422,
      speed: 12,
      size: 0.3,
      gravity: 18,
      life: 0.36,
      normal,
      spread: 0.9,
    });
  }

  spawnWeakPointShatter(position, cameraPos) {
    this.spawnShockRing(position, cameraPos, {
      color: 0xfff08a,
      startScale: 0.8,
      endScale: 7.2,
      life: 0.34,
    });
    this.spawnBurst(position, {
      count: 30,
      color: 0xffd84d,
      speed: 22,
      size: 0.68,
      gravity: 14,
      life: 0.7,
    });
    this.spawnBurst(position, {
      count: 18,
      color: 0xff3d2e,
      speed: 16,
      size: 0.58,
      gravity: 18,
      life: 0.6,
    });
    // Dense steam burst on shatter
    this.spawnBurst(position, {
      count: 10,
      color: 0xf2ede4,
      speed: 7,
      size: 1.25,
      gravity: -4.2,
      life: 0.95,
      grow: true,
      useSphere: true,
    });
  }

  spawnDustCloud(position, scale = 1) {
    this.spawnBurst(position, {
      count: Math.round(14 * scale),
      color: 0xb79f83,
      speed: 9 * scale,
      size: 0.85 * scale,
      gravity: 4,
      life: 0.8,
      grow: true,
      useSphere: true,
    });
  }

  update(dt) {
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

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt;
      if (r.life <= 0) {
        this.scene.remove(r.mesh);
        r.mesh.material.dispose();
        this.rings.splice(i, 1);
      } else {
        const p = 1 - r.life / r.maxLife;
        const sc = r.startScale + (r.endScale - r.startScale) * p;
        r.mesh.scale.setScalar(sc);
        r.mesh.material.opacity = (1 - p) * 0.95;
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        p.mesh.material.dispose();
        this.particles.splice(i, 1);
      } else {
        p.vel.y -= p.gravity * dt;
        p.mesh.position.addScaledVector(p.vel, dt);
        p.mesh.rotation.x += 5 * dt;
        p.mesh.rotation.y += 4 * dt;
        const alpha = Math.max(0, p.life / p.maxLife);
        p.mesh.material.opacity = alpha * (p.grow ? 0.65 : 1.0);
        if (p.grow) {
          p.mesh.scale.multiplyScalar(1 + dt * 1.45);
        } else {
          p.mesh.scale.multiplyScalar(0.982);
        }
      }
    }
  }

  clear() {
    for (const t of this.tracers) {
      this.scene.remove(t.line);
      t.line.geometry.dispose();
      t.line.material.dispose();
    }
    this.tracers = [];
    for (const r of this.rings) {
      this.scene.remove(r.mesh);
      r.mesh.material.dispose();
    }
    this.rings = [];
    for (const p of this.particles) {
      this.scene.remove(p.mesh);
      p.mesh.material.dispose();
    }
    this.particles = [];
  }
}
