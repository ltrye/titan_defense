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

    // Every 5th day: ONLY 1 Boss Titan spawns!
    if (this.isBossDay) {
      this.spawnQueue = ['iron_wall'];
      this.spawnTimer = 0.6;
    } else if (day === 1) {
      // Day 1 includes all 3 archetypes so the player experiences the full core loop immediately
      this.spawnQueue = ['attack', 'rock', 'attack', 'wall', 'rock'];
    } else {
      // Spawn count increase halved (grows by +1/day instead of +2/day)
      const total = 5 + (day - 1);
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

    const maxConcurrent = Math.min(7, 3 + Math.floor((this.day - 1) * 0.45));
    const aliveCount = activeTitans.filter((t) => t.alive).length;
    if (aliveCount >= maxConcurrent) return;

    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      const typeKey = this.spawnQueue.shift();
      const cfg = TITAN_TYPES[typeKey];

      // Titan HP increase doubled (+32%/day normal, +90%/tier boss) to compensate for fewer spawns
      const dayScale = cfg.isBoss
        ? 1 + (Math.max(1, Math.floor(this.day / 5)) - 1) * 0.9
        : 1 + (this.day - 1) * 0.32;

      // Titan physical height grows each day, reaching 2x original size on Day 10
      const sizeScale = getTitanSizeScaleForDay(this.day);
      const scaledCfg = {
        ...cfg,
        baseHeight: cfg.height,
        height: cfg.height * sizeScale,
        weakPointRadius: cfg.weakPointRadius * Math.pow(sizeScale, 0.72),
        mass: (cfg.mass || 1.2) * Math.pow(sizeScale, 0.5),
      };

      const spawnX = cfg.isBoss
        ? 0
        : typeKey === 'wall'
          ? (Math.random() - 0.5) * 18
          : (Math.random() - 0.5) * 76;
      const spawnZ = cfg.isBoss
        ? 162
        : WORLD.SPAWN_Z_MIN + Math.random() * (WORLD.SPAWN_Z_MAX - WORLD.SPAWN_Z_MIN);

      const titan = new Titan(
        this.scene,
        scaledCfg,
        new THREE.Vector3(spawnX, 0, spawnZ),
        dayScale
      );
      activeTitans.push(titan);

      if (cfg.isBoss) {
        onSpawnAlert?.(
          `BOSS DAY ${this.day} — ${cfg.name.toUpperCase()} APPROACHES!`,
          true
        );
      } else if (typeKey === 'wall') {
        onSpawnAlert?.('WARNING: COLOSSAL WALL TITAN APPROACHING THE MAIN GATE!', false);
      }

      const baseInterval = Math.max(2.3, 4.6 - this.day * 0.18);
      this.spawnTimer = baseInterval * (0.75 + Math.random() * 0.5);
    }
  }
}
