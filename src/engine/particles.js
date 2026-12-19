import * as THREE from 'three';

const UP_AXIS = new THREE.Vector3(0, 1, 0);

export class ParticleSystem {
  constructor(scene) {
    this.scene = scene;
    this.particles = [];
    this.bolts = [];
    this.rings = [];
    this.decals = [];

    this.boxGeo = new THREE.BoxGeometry(1, 1, 1);
    this.sphereGeo = new THREE.SphereGeometry(0.5, 7, 6);
    this.ringGeo = new THREE.RingGeometry(0.62, 1.0, 24);
    this.boltGeo = new THREE.CylinderGeometry(0.055, 0.025, 1, 6, 1, true);
  }

  /**
   * Volumetric 3D glowing tracer bolt that streaks rapidly from muzzle to impact.
   */
  spawnTracer(start, end, color = 0xffe29a, isHeavy = true) {
    const dir = new THREE.Vector3().subVectors(end, start);
    const totalDist = dir.length();
    if (totalDist < 0.5) return;
    dir.normalize();

    const segLen = Math.min(totalDist, isHeavy ? 14 : 9);
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: isHeavy ? 0.95 : 0.72,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.boltGeo, mat);
    mesh.scale.set(isHeavy ? 1.4 : 0.95, segLen, isHeavy ? 1.4 : 0.95);
    mesh.quaternion.setFromUnitVectors(UP_AXIS, dir);

    // Start slightly ahead of muzzle so it doesn't clip camera
    const startOffset = Math.min(totalDist * 0.45, 2.2);
    mesh.position.copy(start).addScaledVector(dir, startOffset + segLen * 0.5);
    this.scene.add(mesh);

    const speed = isHeavy ? 380 : 320;
    const life = Math.max(0.045, Math.min(0.14, totalDist / speed));

    this.bolts.push({
      mesh,
      dir,
      speed,
      end: end.clone(),
      life,
      maxLife: life,
    });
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
      drag = 0,
    } = {}
  ) {
    const geo = useSphere ? this.sphereGeo : this.boxGeo;
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95 });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(position);
      const s = size * (0.55 + Math.random() * 0.85);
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
        drag,
        life: life * (0.7 + Math.random() * 0.45),
        maxLife: life,
        grow,
      });
    }
  }

  spawnShockRing(
    position,
    cameraPos,
    { color = 0xffd84d, startScale = 0.5, endScale = 4.2, life = 0.24, flatOnGround = false } = {}
  ) {
    const mat = new THREE.MeshBasicMaterial({
      color,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.ringGeo, mat);
    mesh.position.copy(position);
    if (flatOnGround) {
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.y = Math.max(0.12, mesh.position.y);
    } else if (cameraPos) {
      mesh.lookAt(cameraPos);
    }
    mesh.scale.setScalar(startScale);
    this.scene.add(mesh);
    this.rings.push({ mesh, startScale, endScale, life, maxLife: life });
  }

  /**
   * Brief glowing hot wound ember where a bullet tore into Titan flesh/rock.
   */
  spawnWoundFlash(position, size = 0.55, color = 0xff6a33, life = 0.45) {
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.sphereGeo, mat);
    mesh.position.copy(position);
    mesh.scale.setScalar(size);
    this.scene.add(mesh);
    this.decals.push({ mesh, life, maxLife: life });
  }

  spawnShellCasing(position, rightDir) {
    const mat = new THREE.MeshBasicMaterial({ color: 0xebb944, transparent: true, opacity: 1 });
    const mesh = new THREE.Mesh(this.boxGeo, mat);
    mesh.position.copy(position);
    mesh.scale.set(0.03, 0.03, 0.08);
    const vel = rightDir
      .clone()
      .multiplyScalar(2.6 + Math.random() * 1.4)
      .add(new THREE.Vector3(0, 2.0 + Math.random() * 0.9, (Math.random() - 0.5) * 0.9));
    this.scene.add(mesh);
    this.particles.push({
      mesh,
      vel,
      gravity: 14,
      drag: 0,
      life: 0.55,
      maxLife: 0.55,
      grow: false,
    });
  }

  spawnMuzzleFlash(position) {
    // Hot muzzle sparks + quick gunsmoke puff
    this.spawnBurst(position, {
      count: 4,
      color: 0xffe484,
      speed: 5.5,
      size: 0.16,
      gravity: 0,
      life: 0.065,
    });
    this.spawnBurst(position, {
      count: 2,
      color: 0xd8cfc4,
      speed: 2.2,
      size: 0.28,
      gravity: -1.8,
      life: 0.24,
      grow: true,
      useSphere: true,
    });
  }

  /**
   * Visceral high-velocity bullet impact on colossal Titan body:
   * impact ring + glowing wound ember + flesh/granite chunks + hot sparks + billowing Titan steam.
   */
  spawnBulletImpact(position, normal, { isRock = false, cameraPos = null, scale = 1.0 } = {}) {
    const s = Math.max(0.85, Math.min(1.8, scale));

    this.spawnShockRing(position, cameraPos, {
      color: isRock ? 0xffe9b0 : 0xffaa66,
      startScale: 0.35 * s,
      endScale: 1.85 * s,
      life: 0.13,
    });

    this.spawnWoundFlash(position, 0.72 * s, isRock ? 0xffc466 : 0xff4422, 0.38);

    // Directional crimson flesh / stone shrapnel burst
    this.spawnBurst(position, {
      count: isRock ? 9 : 11,
      color: isRock ? 0x7d7266 : 0xa81614,
      speed: 15 * s,
      size: 0.42 * s,
      gravity: 24,
      life: 0.44,
      normal,
      spread: 0.75,
    });

    // Bright tracer spark spray
    this.spawnBurst(position, {
      count: 6,
      color: 0xffdf7a,
      speed: 20 * s,
      size: 0.22 * s,
      gravity: 16,
      life: 0.22,
      normal,
      spread: 0.68,
    });

    // Billowing rising Titan regeneration steam
    this.spawnBurst(position, {
      count: 4,
      color: 0xf0ebe2,
      speed: 4.8 * s,
      size: 0.95 * s,
      gravity: -5.2,
      drag: 1.5,
      life: 0.78,
      normal,
      spread: 0.95,
      grow: true,
      useSphere: true,
    });
  }

  /**
   * Escalating critical hit impact while drilling a Weak Point toward shatter.
   */
  spawnWeakPointHit(position, normal, progress01, cameraPos, scale = 1.0) {
    const s = Math.max(0.95, scale);
    this.spawnShockRing(position, cameraPos, {
      color: progress01 > 0.6 ? 0xffffff : 0xffd84d,
      startScale: 0.6 * s,
      endScale: (2.8 + progress01 * 2.4) * s,
      life: 0.19,
    });

    this.spawnWoundFlash(position, (0.9 + progress01 * 0.6) * s, 0xfff08a, 0.32);

    this.spawnBurst(position, {
      count: 14,
      color: 0xffe466,
      speed: (20 + progress01 * 10) * s,
      size: 0.48 * s,
      gravity: 14,
      life: 0.36,
      normal,
      spread: 0.85,
    });

    this.spawnBurst(position, {
      count: 6,
      color: 0xff3b1f,
      speed: 15 * s,
      size: 0.42 * s,
      gravity: 18,
      life: 0.42,
      normal,
      spread: 0.9,
    });
  }

  /**
   * Massive Weak Point Shatter explosion: double shockwave ring + magma shards + towering steam eruption.
   */
  spawnWeakPointShatter(position, cameraPos, scale = 1.2) {
    this.spawnShockRing(position, cameraPos, {
      color: 0xffffff,
      startScale: 1.2 * scale,
      endScale: 11.5 * scale,
      life: 0.36,
    });
    this.spawnShockRing(position, cameraPos, {
      color: 0xff9e2c,
      startScale: 0.6 * scale,
      endScale: 8.0 * scale,
      life: 0.45,
    });
    this.spawnBurst(position, {
      count: 38,
      color: 0xffe159,
      speed: 28 * scale,
      size: 0.85 * scale,
      gravity: 16,
      life: 0.78,
    });
    this.spawnBurst(position, {
      count: 24,
      color: 0xff2e1f,
      speed: 22 * scale,
      size: 0.72 * scale,
      gravity: 20,
      life: 0.68,
    });
    this.spawnBurst(position, {
      count: 14,
      color: 0xf5f0e8,
      speed: 9 * scale,
      size: 1.8 * scale,
      gravity: -6.2,
      drag: 1.4,
      life: 1.25,
      grow: true,
      useSphere: true,
    });
  }

  /**
   * Towering golden-white lightning column + steam ring for Titan Rage transformation.
   */
  spawnTransformationLightning(position) {
    const boltMat = new THREE.MeshBasicMaterial({
      color: 0xfff08a,
      transparent: true,
      opacity: 0.98,
      depthWrite: false,
    });
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 5.2, 220, 10, 1, true), boltMat);
    pillar.position.set(position.x, 110, position.z);
    this.scene.add(pillar);
    this.decals.push({ mesh: pillar, life: 0.45, maxLife: 0.45 });

    const groundPos = new THREE.Vector3(position.x, 0.35, position.z);
    this.spawnShockRing(groundPos, null, {
      color: 0xffd84d,
      startScale: 4.0,
      endScale: 36.0,
      life: 0.72,
      flatOnGround: true,
    });
    this.spawnShockRing(groundPos, null, {
      color: 0xffffff,
      startScale: 2.0,
      endScale: 24.0,
      life: 0.5,
      flatOnGround: true,
    });

    // Colossal golden sparks + rising transformation steam cloud
    this.spawnBurst(new THREE.Vector3(position.x, 18, position.z), {
      count: 42,
      color: 0xffe466,
      speed: 36,
      size: 1.4,
      gravity: 12,
      life: 0.85,
    });
    this.spawnBurst(new THREE.Vector3(position.x, 8, position.z), {
      count: 28,
      color: 0xf4efe6,
      speed: 18,
      size: 4.5,
      gravity: -8,
      drag: 1.2,
      life: 1.6,
      grow: true,
      useSphere: true,
    });
  }

  /**
   * Devastating pure-bone fist impact explosion on an enemy Titan.
   */
  spawnBonePunchBurst(position, cameraPos, isSlam = false) {
    const scale = isSlam ? 1.8 : 1.25;
    this.spawnShockRing(position, cameraPos, {
      color: 0xfff4d6,
      startScale: 2.0 * scale,
      endScale: 16.0 * scale,
      life: 0.36,
    });
    this.spawnShockRing(position, cameraPos, {
      color: 0xff4c24,
      startScale: 1.0 * scale,
      endScale: 11.0 * scale,
      life: 0.44,
    });
    // Ivory bone-shock splinters & crimson flesh eruption
    this.spawnBurst(position, {
      count: isSlam ? 34 : 22,
      color: 0xf5ebd6,
      speed: 32 * scale,
      size: 0.95 * scale,
      gravity: 20,
      life: 0.62,
    });
    this.spawnBurst(position, {
      count: isSlam ? 28 : 18,
      color: 0xb81814,
      speed: 26 * scale,
      size: 1.05 * scale,
      gravity: 24,
      life: 0.68,
    });
    this.spawnBurst(position, {
      count: 14,
      color: 0xf0ebe2,
      speed: 12 * scale,
      size: 2.4 * scale,
      gravity: -6,
      drag: 1.2,
      life: 1.15,
      grow: true,
      useSphere: true,
    });
  }

  /**
   * Colossal ground footstep shockwave & dust plume when a Titan plants a foot.
   */
  spawnFootstepDust(position, mass = 1.4) {
    const groundPos = new THREE.Vector3(position.x, 0.25, position.z);
    this.spawnShockRing(groundPos, null, {
      color: 0xc2ab8d,
      startScale: 1.8 * mass,
      endScale: 7.5 * mass,
      life: 0.48,
      flatOnGround: true,
    });
    this.spawnBurst(groundPos, {
      count: Math.round(9 * mass),
      color: 0xa89276,
      speed: 8 * mass,
      size: 1.25 * mass,
      gravity: 2.2,
      drag: 1.8,
      life: 0.95,
      grow: true,
      useSphere: true,
    });
  }

  /**
   * Earth-shaking dust & shockwave when a slain Titan slams onto the battlefield.
   */
  spawnTitanCollapseImpact(position, mass = 1.5) {
    const groundPos = new THREE.Vector3(position.x, 0.3, position.z);
    this.spawnShockRing(groundPos, null, {
      color: 0xd4bea0,
      startScale: 3.0 * mass,
      endScale: 18.0 * mass,
      life: 0.7,
      flatOnGround: true,
    });
    this.spawnBurst(groundPos, {
      count: Math.round(26 * mass),
      color: 0xb59c7e,
      speed: 14 * mass,
      size: 2.2 * mass,
      gravity: 3.5,
      drag: 1.4,
      life: 1.45,
      grow: true,
      useSphere: true,
    });
    // Rising Titan vaporization steam from fallen body
    this.spawnBurst(groundPos, {
      count: Math.round(14 * mass),
      color: 0xf0ece6,
      speed: 7 * mass,
      size: 2.6 * mass,
      gravity: -5.5,
      drag: 1.2,
      life: 1.7,
      grow: true,
      useSphere: true,
    });
  }

  spawnDustCloud(position, scale = 1) {
    this.spawnBurst(position, {
      count: Math.round(14 * scale),
      color: 0xb79f83,
      speed: 9 * scale,
      size: 1.15 * scale,
      gravity: 4,
      drag: 1.1,
      life: 0.95,
      grow: true,
      useSphere: true,
    });
  }

  update(dt) {
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      b.life -= dt;
      if (b.life <= 0) {
        this.scene.remove(b.mesh);
        b.mesh.material.dispose();
        this.bolts.splice(i, 1);
      } else {
        b.mesh.position.addScaledVector(b.dir, b.speed * dt);
        b.mesh.material.opacity = Math.min(1, (b.life / b.maxLife) * 1.4);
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
        // Fast ease-out expansion
        const eased = 1 - (1 - p) * (1 - p);
        const sc = r.startScale + (r.endScale - r.startScale) * eased;
        r.mesh.scale.setScalar(sc);
        r.mesh.material.opacity = (1 - p) * 0.92;
      }
    }

    for (let i = this.decals.length - 1; i >= 0; i--) {
      const d = this.decals[i];
      d.life -= dt;
      if (d.life <= 0) {
        this.scene.remove(d.mesh);
        d.mesh.material.dispose();
        this.decals.splice(i, 1);
      } else {
        const alpha = d.life / d.maxLife;
        d.mesh.material.opacity = alpha * 0.9;
        d.mesh.scale.multiplyScalar(1 - dt * 1.6);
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
        if (p.drag > 0) {
          const damp = Math.max(0, 1 - p.drag * dt);
          p.vel.multiplyScalar(damp);
        }
        p.mesh.position.addScaledVector(p.vel, dt);
        p.mesh.rotation.x += 5 * dt;
        p.mesh.rotation.y += 4 * dt;
        const alpha = Math.max(0, p.life / p.maxLife);
        p.mesh.material.opacity = alpha * (p.grow ? 0.58 : 1.0);
        if (p.grow) {
          p.mesh.scale.multiplyScalar(1 + dt * 1.6);
        } else {
          p.mesh.scale.multiplyScalar(0.982);
        }
      }
    }
  }

  clear() {
    for (const b of this.bolts) {
      this.scene.remove(b.mesh);
      b.mesh.material.dispose();
    }
    this.bolts = [];
    for (const r of this.rings) {
      this.scene.remove(r.mesh);
      r.mesh.material.dispose();
    }
    this.rings = [];
    for (const d of this.decals) {
      this.scene.remove(d.mesh);
      d.mesh.material.dispose();
    }
    this.decals = [];
    for (const p of this.particles) {
      this.scene.remove(p.mesh);
      p.mesh.material.dispose();
    }
    this.particles = [];
  }
}
