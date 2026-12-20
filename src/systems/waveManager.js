import * as THREE from 'three';
import { WORLD } from '../config/constants.js';
import { TITAN_TYPES } from '../config/titans.js';
import { Titan } from '../entities/titan.js';

export function getTitanSizeScaleForDay(day) {
  // Day 1 = 1.0x -> Day 10 = 2.0x (linear growth each day)
  return 1 + Math.max(0, day - 1) / 9;
}

export class WaveManager {
  constructor(scene) {
    this.scene = scene;
    this.spawnQueue = [];
    this.spawnTimer = 0;
    this.day = 1;
    this.totalInDay = 0;
  }

  startDay(day) {
    this.day = day;
    this.spawnQueue = [];
    this.spawnTimer = 0.8;
    this.isBossDay = day % 5 === 0;

    // Every 5th day: ONLY 1 Boss Titan spawns deep inside The Mist!
    if (this.isBossDay) {
      this.spawnQueue = ['iron_wall'];
      this.spawnTimer = 0.7;
    } else if (day === 1) {
      // Day 1 introduces all 3 archetypes emerging cleanly from The Mist
      this.spawnQueue = ['attack', 'rock', 'attack', 'wall'];
    } else {
      // Much slower count growth: ~4 on Day 1 -> ~6 on Day 10 -> ~8 on Day 20 (zero clutter!)
      const total = Math.round(4 + (day - 1) * 0.215);
      for (let i = 0; i < total; i++) {
        const r = Math.random();
        if (r < 0.44) this.spawnQueue.push('attack');
        else if (r < 0.74) this.spawnQueue.push('rock');
        else this.spawnQueue.push('wall');
      }
      // Guarantee at least one Wall Titan per day
      if (!this.spawnQueue.includes('wall')) {
        this.spawnQueue[Math.floor(this.spawnQueue.length / 2)] = 'wall';
      }
    }

    this.totalInDay = this.spawnQueue.length;
  }

  getRemainingCount(activeTitans) {
    const alive = activeTitans.filter((t) => t.alive).length;
    return alive + this.spawnQueue.length;
  }

  isDayCleared(activeTitans) {
    return this.spawnQueue.length === 0 && activeTitans.every((t) => !t.alive);
  }

  update(dt, activeTitans, onSpawnAlert) {
    if (this.spawnQueue.length === 0) return;

    // Strict concurrent cap (2-4 max) so Titans emerge cleanly from The Mist without clutter/clipping
    const maxConcurrent = Math.min(4, 2 + Math.floor((this.day - 1) / 6));
    const aliveCount = activeTitans.filter((t) => t.alive).length;
    if (aliveCount >= maxConcurrent) return;

    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      const typeKey = this.spawnQueue.shift();
      const cfg = TITAN_TYPES[typeKey];

      // Stronger HP scaling (+55%/day regular, +125%/tier Boss) to compensate for fewer Titans
      const dayScale = cfg.isBoss
        ? 1 + (Math.max(1, Math.floor(this.day / 5)) - 1) * 1.25
        : 1 + (this.day - 1) * 0.55;

      // Titan physical height grows each day, reaching 2x original size on Day 10
      const sizeScale = getTitanSizeScaleForDay(this.day);
      const scaledCfg = {
        ...cfg,
        baseHeight: cfg.height,
        height: cfg.height * sizeScale,
        weakPointRadius: cfg.weakPointRadius * Math.pow(sizeScale, 0.72),
        mass: (cfg.mass || 1.2) * Math.pow(sizeScale, 0.5),
      };

      // Pick a well-spaced X position inside The Mist so Titans never spawn clipping into each other
      let spawnX = 0;
      if (!cfg.isBoss) {
        const rangeX = typeKey === 'wall' ? 28 : 88;
        let bestX = (Math.random() - 0.5) * rangeX;
        let bestMinDist = -1;
        for (let attempt = 0; attempt < 8; attempt++) {
          const candX = (Math.random() - 0.5) * rangeX;
          let minDist = Infinity;
          for (const other of activeTitans) {
            if (!other.alive || other.root.position.z < 120) continue;
            minDist = Math.min(minDist, Math.abs(other.root.position.x - candX));
          }
          if (minDist > bestMinDist) {
            bestMinDist = minDist;
            bestX = candX;
          }
          if (minDist >= 26) break;
        }
        spawnX = bestX;
      }

      const spawnZ = cfg.isBoss
        ? 212
        : WORLD.SPAWN_Z_MIN + Math.random() * (WORLD.SPAWN_Z_MAX - WORLD.SPAWN_Z_MIN);

      const titan = new Titan(
        this.scene,
        scaledCfg,
        new THREE.Vector3(spawnX, 0, spawnZ),
        dayScale
      );
      activeTitans.push(titan);

      if (cfg.isBoss) {
        onSpawnAlert?.(`BOSS DAY ${this.day} — ${cfg.name.toUpperCase()} EMERGES FROM THE MIST!`, true);
      } else if (typeKey === 'wall') {
        onSpawnAlert?.('COLOSSAL WALL TITAN EMERGING FROM THE MIST!', false);
      }

      // Deliberate pacing so Titans emerge dramatically one by one out of The Mist
      const baseInterval = Math.max(4.0, 6.4 - this.day * 0.12);
      this.spawnTimer = baseInterval * (0.8 + Math.random() * 0.4);
    }
  }
}
