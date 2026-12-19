import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';

const BASE = import.meta.env.BASE_URL || './';

const ASSET_PATHS = {
  rifle: `${BASE}assets/models/gun_rifle.glb`,
  soldier: `${BASE}assets/models/soldier_swat.glb`,
  boulder: `${BASE}assets/models/boulder.glb`,
  titan: `${BASE}assets/models/titan_humanoid.fbx`,
  trees: [
    `${BASE}assets/models/tree_pine_1.glb`,
    `${BASE}assets/models/tree_pine_2.glb`,
    `${BASE}assets/models/tree_common.glb`,
  ],
  rocks: [
    `${BASE}assets/models/rock_1.glb`,
    `${BASE}assets/models/rock_2.glb`,
    `${BASE}assets/models/rock_moss.glb`,
  ],
};

const cache = {
  ready: false,
  rifle: null,
  soldier: null,
  boulder: null,
  titan: null,
  trees: [],
  rocks: [],
};

let loadPromise = null;

function enableShadows(root) {
  root.traverse((obj) => {
    if (obj.isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });
}

export function preloadGameAssets() {
  if (loadPromise) return loadPromise;

  const gltfLoader = new GLTFLoader();
  const fbxLoader = new FBXLoader();

  const loadGlb = (url) =>
    new Promise((resolve) => {
      gltfLoader.load(
        url,
        (gltf) => {
          enableShadows(gltf.scene);
          resolve(gltf);
        },
        undefined,
        (err) => {
          console.warn('[ModelLoader] Failed to load GLB:', url, err);
          resolve(null);
        }
      );
    });

  const loadFbx = (url) =>
    new Promise((resolve) => {
      fbxLoader.load(
        url,
        (fbx) => {
          enableShadows(fbx);
          resolve(fbx);
        },
        undefined,
        (err) => {
          console.warn('[ModelLoader] Failed to load FBX:', url, err);
          resolve(null);
        }
      );
    });

  loadPromise = Promise.all([
    loadGlb(ASSET_PATHS.rifle),
    loadGlb(ASSET_PATHS.soldier),
    loadGlb(ASSET_PATHS.boulder),
    loadFbx(ASSET_PATHS.titan),
    Promise.all(ASSET_PATHS.trees.map(loadGlb)),
    Promise.all(ASSET_PATHS.rocks.map(loadGlb)),
  ]).then(([rifle, soldier, boulder, titan, trees, rocks]) => {
    cache.rifle = rifle;
    cache.soldier = soldier;
    cache.boulder = boulder;
    cache.titan = titan;
    cache.trees = trees.filter(Boolean);
    cache.rocks = rocks.filter(Boolean);
    cache.ready = true;
    return cache;
  });

  return loadPromise;
}

export function isAssetsReady() {
  return cache.ready;
}

/**
 * Returns a cloned Quaternius CC0 Assault Rifle oriented along +Z (~1.12m long).
 */
export function cloneRifleModel() {
  if (!cache.rifle) return null;
  const wrapper = new THREE.Group();
  const clone = cache.rifle.scene.clone(true);
  // Raw model extends along +X (-1.6 to +3.8, length 5.42). Rotate -90° Y so barrel points +Z.
  clone.rotation.y = -Math.PI / 2;
  clone.scale.setScalar(0.205);
  clone.position.set(0, 0.01, 0.14);
  clone.traverse((o) => {
    if (o.isMesh && o.material) {
      o.material = o.material.clone();
      o.material.roughness = Math.min(0.85, (o.material.roughness ?? 0.5) * 0.9);
      o.castShadow = true;
    }
  });
  wrapper.add(clone);
  return wrapper;
}

/**
 * Returns a cloned Quaternius CC0 SWAT Soldier (1.82m tall, facing +Z) with animations.
 */
export function cloneSoldierModel() {
  if (!cache.soldier) return null;
  const model = SkeletonUtils.clone(cache.soldier.scene);
  model.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
      if (o.material) {
        o.material = Array.isArray(o.material)
          ? o.material.map((m) => m.clone())
          : o.material.clone();
      }
    }
  });
  return {
    model,
    animations: cache.soldier.animations || [],
  };
}

/**
 * Returns a cloned Quaternius CC0 3D Boulder mesh scaled to ~2.85m radius.
 */
export function cloneBoulderModel(radius = 2.85) {
  if (!cache.boulder) return null;
  const wrapper = new THREE.Group();
  const clone = cache.boulder.scene.clone(true);
  // Raw size ~[7.67, 3.29, 7.33]; normalize to chunky boulder of target radius
  const s = radius / 3.6;
  clone.scale.set(s, s * 1.48, s);
  clone.position.y = -radius * 0.55;
  clone.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  wrapper.add(clone);
  return wrapper;
}

/**
 * Returns a cloned Quaternius CC0 Smooth Humanoid Titan (raw height ~704 units, facing +Z) with animations.
 */
export function cloneTitanModel() {
  if (!cache.titan) return null;
  const model = SkeletonUtils.clone(cache.titan);
  model.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
      o.frustumCulled = false; // Prevent skinned colossal titans from culling near camera
    }
  });
  return {
    model,
    animations: cache.titan.animations || [],
    rawHeight: 704.0,
  };
}

/**
 * Returns a cloned Quaternius CC0 3D Tree (pine or common woodland tree, base at y=0).
 */
export function cloneTreeModel(variantIndex = 0) {
  if (!cache.trees.length) return null;
  const gltf = cache.trees[Math.abs(variantIndex) % cache.trees.length];
  const clone = gltf.scene.clone(true);
  clone.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return clone;
}

/**
 * Returns a cloned Quaternius CC0 3D Rock / Mossy Outcrop (base near y=0).
 */
export function cloneRockModel(variantIndex = 0) {
  if (!cache.rocks.length) return null;
  const gltf = cache.rocks[Math.abs(variantIndex) % cache.rocks.length];
  const clone = gltf.scene.clone(true);
  clone.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return clone;
}
