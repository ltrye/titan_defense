import * as THREE from 'three';
import { WORLD } from '../config/constants.js';
import { TITAN_TYPES } from '../config/titans.js';
import { Titan } from '../entities/titan.js';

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

    // Day 1 includes all 3 archetypes so the player experiences the full core loop immediately
    if (day === 1) {
      this.spawnQueue = ['attack', 'rock', 'attack', 'wall', 'rock'];
    } else if (day === 2) {
      this.spawnQueue = ['attack', 'attack', 'rock', 'wall', 'attack', 'rock', 'wall'];
    } else {
      const total = 5 + day * 2;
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

    const maxConcurrent = Math.min(8, 3 + Math.floor(this.day * 0.8));
    const aliveCount = activeTitans.filter((t) => t.alive).length;
    if (aliveCount >= maxConcurrent) return;

    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      const typeKey = this.spawnQueue.shift();
      const cfg = TITAN_TYPES[typeKey];
      const dayScale = 1 + (this.day - 1) * 0.16;

      const spawnX =
        typeKey === 'wall'
          ? (Math.random() - 0.5) * 18
          : (Math.random() - 0.5) * 76;
      const spawnZ =
        WORLD.SPAWN_Z_MIN + Math.random() * (WORLD.SPAWN_Z_MAX - WORLD.SPAWN_Z_MIN);

      const titan = new Titan(
        this.scene,
        cfg,
        new THREE.Vector3(spawnX, 0, spawnZ),
        dayScale
      );
      activeTitans.push(titan);

      if (typeKey === 'wall') {
        onSpawnAlert?.('WARNING: COLOSSAL WALL TITAN APPROACHING THE MAIN GATE!');
      }

      const baseInterval = Math.max(2.1, 4.6 - this.day * 0.25);
      this.spawnTimer = baseInterval * (0.75 + Math.random() * 0.5);
    }
  }
}
