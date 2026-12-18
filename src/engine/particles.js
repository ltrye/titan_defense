import * as THREE from 'three';

export class ParticleSystem {
  constructor(scene) {
    this.scene = scene;
    this.particles = [];
    this.tracers = [];
    this.boxGeo = new THREE.BoxGeometry(1, 1, 1);
  }

  spawnTracer(start, end, color = 0xffe4a0, life = 0.085) {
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

  spawnBurst(position, { count = 12, color = 0xffaa33, speed = 10, size = 0.35, gravity = 18, life = 0.5 } = {}) {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1 });
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(this.boxGeo, mat.clone());
      mesh.position.copy(position);
      const s = size * (0.6 + Math.random() * 0.8);
      mesh.scale.set(s, s, s);

      const dir = new THREE.Vector3(
        Math.random() * 2 - 1,
        Math.random() * 1.4,
        Math.random() * 2 - 1
      ).normalize();

      const vel = dir.multiplyScalar(speed * (0.4 + Math.random() * 0.85));
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vel,
        gravity,
        life: life * (0.7 + Math.random() * 0.5),
        maxLife: life,
      });
    }
  }

  spawnMuzzleFlash(position) {
    this.spawnBurst(position, {
      count: 4,
      color: 0xffd56b,
      speed: 3.5,
      size: 0.16,
      gravity: 0,
      life: 0.09,
    });
  }

  spawnWeakPointShatter(position) {
    this.spawnBurst(position, {
      count: 26,
      color: 0xffd147,
      speed: 19,
      size: 0.65,
      gravity: 14,
      life: 0.65,
    });
    this.spawnBurst(position, {
      count: 14,
      color: 0xff3d2e,
      speed: 13,
      size: 0.55,
      gravity: 18,
      life: 0.55,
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
        p.mesh.material.opacity = alpha;
        p.mesh.scale.multiplyScalar(0.985);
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
    for (const p of this.particles) {
      this.scene.remove(p.mesh);
      p.mesh.material.dispose();
    }
    this.particles = [];
  }
}
