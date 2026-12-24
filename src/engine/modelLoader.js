import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { getTitanFleshDetailMaps } from './textures.js';

const BASE = import.meta.env.BASE_URL || './';

const ASSET_PATHS = {
  rifle: `${BASE}assets/models/gun_rifle.glb`,
  soldier: `${BASE}assets/models/soldier_swat.glb`,
  titanColossal: `${BASE}assets/models/colossal_titan.glb`,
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
  titanColossal: null,
  trees: [],
  rocks: [],
};

let loadPromise = null;

function calibrateMaterialPbr(mat, preset = 'default') {
  if (!mat) return;
  if (mat.map) {
    mat.map.colorSpace = THREE.SRGBColorSpace;
    mat.map.anisotropy = 8;
  }
  if (mat.normalMap) {
    mat.normalMap.anisotropy = 8;
  }

  if (preset === 'titan') {
    mat.side = THREE.FrontSide;
    mat.roughness = 0.62;
    mat.metalness = 0.06;
    mat.envMapIntensity = 0.92;
  } else if (preset === 'tree') {
    mat.roughness = Math.max(0.8, mat.roughness ?? 0.86);
    mat.metalness = 0.0;
    mat.envMapIntensity = 0.65;
  } else if (preset === 'rock') {
    mat.roughness = Math.max(0.84, mat.roughness ?? 0.9);
    mat.metalness = 0.03;
    mat.envMapIntensity = 0.78;
  } else if (preset === 'soldier') {
    mat.roughness = Math.max(0.42, mat.roughness ?? 0.68);
    mat.envMapIntensity = 1.05;
  } else if (preset === 'rifle') {
    mat.roughness = Math.min(0.55, (mat.roughness ?? 0.45) * 0.85);
    mat.metalness = Math.max(0.55, mat.metalness ?? 0.6);
    mat.envMapIntensity = 1.3;
  }
  mat.needsUpdate = true;
}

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

  const loadGlb = (url, preset = null, castShadow = true) =>
    new Promise((resolve) => {
      gltfLoader.load(
        url,
        (gltf) => {
          gltf.scene.traverse((obj) => {
            if (obj.name && /bone\s*shape/i.test(obj.name)) {
              obj.visible = false;
              return;
            }
            if (obj.isMesh) {
              obj.castShadow = castShadow;
              obj.receiveShadow = preset !== 'tree' && preset !== 'titan';
              if (preset === 'titan') {
                obj.frustumCulled = false;
              }
              if (preset && obj.material) {
                if (Array.isArray(obj.material)) {
                  obj.material.forEach((m) => calibrateMaterialPbr(m, preset));
                } else {
                  calibrateMaterialPbr(obj.material, preset);
                }
              }
            }
          });
          resolve(gltf);
        },
        undefined,
        (err) => {
          console.warn('[ModelLoader] Failed to load GLB:', url, err);
          resolve(null);
        }
      );
    });

  loadPromise = Promise.all([
    loadGlb(ASSET_PATHS.rifle, 'rifle', false),
    loadGlb(ASSET_PATHS.soldier, 'soldier', true),
    // Colossal Titan has 66,654 skinned tris: use lightweight ground contact shadow instead of 66k-tri shadow-map skinning!
    loadGlb(ASSET_PATHS.titanColossal, 'titan', false),
    Promise.all(ASSET_PATHS.trees.map((u) => loadGlb(u, 'tree', false))),
    Promise.all(ASSET_PATHS.rocks.map((u) => loadGlb(u, 'rock', false))),
  ]).then(([rifle, soldier, titanColossal, trees, rocks]) => {
    cache.rifle = rifle;
    cache.soldier = soldier;
    cache.titanColossal = titanColossal;
    if (titanColossal) {
      titanColossal.scene.updateMatrixWorld(true);
      const box = new THREE.Box3();
      titanColossal.scene.traverse((o) => {
        if (o.isMesh && o.visible && o.geometry) {
          if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
          if (o.geometry.boundingBox) {
            const b = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld);
            box.union(b);
          }
        }
      });
      const size = new THREE.Vector3();
      box.getSize(size);
      titanColossal._cachedBounds = {
        rawHeight: Math.max(0.1, size.y || 10),
        minY: Number.isFinite(box.min.y) ? box.min.y : 0,
      };
    }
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
  clone.rotation.y = -Math.PI / 2;
  clone.scale.setScalar(0.205);
  clone.position.set(0, 0.01, 0.14);
  wrapper.add(clone);
  return wrapper;
}

/**
 * Returns a cloned Quaternius CC0 SWAT Soldier (1.82m tall, facing +Z) with shared calibrated PBR materials.
 */
export function cloneSoldierModel() {
  if (!cache.soldier) return null;
  const model = SkeletonUtils.clone(cache.soldier.scene);
  return {
    model,
    animations: cache.soldier.animations || [],
  };
}

export function cloneBoulderModel() {
  return null;
}

/**
 * Returns a cloned rigged Colossal Titan GLB with shared pre-calibrated PBR materials (zero shader recompile stall!).
 */
export function cloneTitanModel(type = 'wall') {
  const gltf = cache.titanColossal;
  if (!gltf) return null;

  const model = SkeletonUtils.clone(gltf.scene);
  const materials = [];
  model.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = false;
      o.receiveShadow = false;
      o.frustumCulled = false;
      if (o.material) {
        if (Array.isArray(o.material)) {
          materials.push(...o.material);
        } else {
          materials.push(o.material);
        }
      }
    }
  });

  return {
    model,
    materials,
    animations: gltf.animations || [],
    rawHeight: gltf._cachedBounds?.rawHeight || 10,
    minY: gltf._cachedBounds?.minY || 0,
  };
}

/**
 * Returns a cloned Quaternius CC0 3D Tree with shared calibrated matte woodland PBR materials.
 */
export function cloneTreeModel(variantIndex = 0) {
  if (!cache.trees.length) return null;
  const gltf = cache.trees[Math.abs(variantIndex) % cache.trees.length];
  return gltf.scene.clone(true);
}

/**
 * Returns a cloned Quaternius CC0 3D Rock with shared calibrated granite PBR materials.
 */
export function cloneRockModel(variantIndex = 0) {
  if (!cache.rocks.length) return null;
  const gltf = cache.rocks[Math.abs(variantIndex) % cache.rocks.length];
  return gltf.scene.clone(true);
}
