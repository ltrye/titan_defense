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
    this.spawnTimer = 0.7;
    this.isBossDay = day % 5 === 0;

    // Every 5th day: ONLY 1 colossal Iron Wall Boss emerges from The Mist
    if (this.isBossDay) {
      this.spawnQueue = [{ type: 'iron_wall', laneX: 0, spawnX: 0 }];
      this.spawnTimer = 0.7;
    } else {
      // Fewer, much more imposing Titans: 2 on Days 1-3, 3 on Days 4-7, up to 4-5 on very late days
      const total = Math.min(5, 2 + Math.floor((day - 1) / 3));
      // Build evenly spaced wide horizontal lanes across [-145, +145] so Titans NEVER walk single-file!
      const span = total === 2 ? 190 : 280;
      const lanes = [];
      for (let i = 0; i < total; i++) {
        const frac = total === 1 ? 0.5 : i / (total - 1);
        const baseX = (frac - 0.5) * span;
        const jitter = (Math.random() - 0.5) * 18;
        const spawnX = Math.max(-165, Math.min(165, baseX + jitter));
        // Each Titan marches down its own dedicated wide lane toward the long 320m megawall!
        const laneX = Math.max(-128, Math.min(128, spawnX * 0.82));
        lanes.push({ type: 'wall', spawnX, laneX });
      }
      // Shuffle spawn order so flanks & center emerge unpredictably while keeping wide even spacing
      for (let i = lanes.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [lanes[i], lanes[j]] = [lanes[j], lanes[i]];
      }
      this.spawnQueue = lanes;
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

    // Fewer concurrent colossal giants (2 early, max 3 later) for clean epic spacing
    const maxConcurrent = this.day >= 4 ? 3 : 2;
    const aliveCount = activeTitans.filter((t) => t.alive).length;
    if (aliveCount >= maxConcurrent) return;

    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      const nextEntry = this.spawnQueue.shift();
      const typeKey = typeof nextEntry === 'string' ? nextEntry : nextEntry.type;
      const cfg = TITAN_TYPES[typeKey];

      // Stronger HP scaling (+55%/day regular, +125%/tier Boss)
      const dayScale = cfg.isBoss
        ? 1 + (Math.max(1, Math.floor(this.day / 5)) - 1) * 1.25
        : 1 + (this.day - 1) * 0.55;

      // Titan physical height grows each day, reaching 2x base size on Day 10
      const sizeScale = getTitanSizeScaleForDay(this.day);
      const scaledCfg = {
        ...cfg,
        baseHeight: cfg.height,
        height: cfg.height * sizeScale,
        weakPointRadius: cfg.weakPointRadius * Math.pow(sizeScale, 0.72),
        mass: (cfg.mass || 5.0) * Math.pow(sizeScale, 0.5),
        laneX: cfg.isBoss ? 0 : nextEntry.laneX ?? 0,
      };

      // Guarantee wide horizontal clearance from any active Titan on spawn
      let spawnX = cfg.isBoss ? 0 : nextEntry.spawnX ?? 0;
      if (!cfg.isBoss) {
        let tooClose = false;
        for (const other of activeTitans) {
          if (other.alive && Math.abs(other.root.position.x - spawnX) < 72) {
            tooClose = true;
            break;
          }
        }
        if (tooClose) {
          let bestX = spawnX;
          let bestMin = -1;
          for (const cand of [-150, -90, -30, 30, 90, 150]) {
            let minD = Infinity;
            for (const other of activeTitans) {
              if (!other.alive) continue;
              minD = Math.min(minD, Math.abs(other.root.position.x - cand));
            }
            if (minD > bestMin) {
              bestMin = minD;
              bestX = cand;
            }
          }
          spawnX = bestX;
          scaledCfg.laneX = Math.max(-128, Math.min(128, spawnX * 0.82));
        }
      }

      const spawnZ = cfg.isBoss
        ? 465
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
      } else {
        onSpawnAlert?.('COLOSSAL WALL TITAN EMERGING FROM THE MIST!', false);
      }

      const baseInterval = Math.max(4.5, 6.8 - this.day * 0.1);
      this.spawnTimer = baseInterval * (0.85 + Math.random() * 0.3);
    }
  }
}
