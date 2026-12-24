import * as THREE from 'three';

const _tmpEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const _tmpDeltaQ = new THREE.Quaternion();
const _tmpLocalQ = new THREE.Quaternion();
const _tmpWorldQ = new THREE.Quaternion();

/**
 * Resolves canonical humanoid skeleton bones across Mixamo (`mixamorig_*` / `mixamorig:*`)
 * and Blender (`Pelvis`, `Upperarm.L`, `Thigh.L`, `Shin.L`) GLB rigs.
 */
export function resolveHumanoidBones(model) {
  const allBones = [];
  model.traverse((obj) => {
    if (obj.isBone) allBones.push(obj);
  });

  const find = (patterns, exclude = null) => {
    for (const re of patterns) {
      const hit = allBones.find((b) => {
        if (exclude && exclude.test(b.name)) return false;
        return re.test(b.name);
      });
      if (hit) return hit;
    }
    return null;
  };

  const fingerExclude = /thumb|index|middle|ring|pinky|end|top|ik|pole|shape/i;

  return {
    hips: find([/hips/i, /pelvis/i], /shape|ik/i),
    spine: find([/spine1/i, /spine(_|\d|$)/i, /torso/i], /ik|shape/i),
    chest: find([/spine2/i, /torso/i, /chest/i], /ik|shape/i),
    neck: find([/neck/i], /ik|shape/i),
    head: find([/head/i], /top|end|ik|shape/i),

    leftShoulder: find([/leftshoulder/i, /shoulder\.l/i], /ik|shape/i),
    rightShoulder: find([/rightshoulder/i, /shoulder\.r/i], /ik|shape/i),
    leftArm: find([/leftarm/i, /upperarm\.l/i], /forearm|ik|shape/i),
    rightArm: find([/rightarm/i, /upperarm\.r/i], /forearm|ik|shape/i),
    leftForeArm: find([/leftforearm/i, /forearm\.l/i], /ik|shape/i),
    rightForeArm: find([/rightforearm/i, /forearm\.r/i], /ik|shape/i),
    leftHand: find([/lefthand/i, /hand\.l/i], fingerExclude),
    rightHand: find([/righthand/i, /hand\.r/i], fingerExclude),

    leftUpLeg: find([/leftupleg/i, /thigh\.l/i], /base|ik|shape/i),
    rightUpLeg: find([/rightupleg/i, /thigh\.r/i], /base|ik|shape/i),
    leftLeg: find([/leftleg/i, /shin\.l/i], /upleg|ik|shape/i),
    rightLeg: find([/rightleg/i, /shin\.r/i], /upleg|ik|shape/i),
    leftFoot: find([/leftfoot/i, /foot\.l/i], /toe|ik|shape/i),
    rightFoot: find([/rightfoot/i, /foot\.r/i], /toe|ik|shape/i),
  };
}

/**
 * Creates a model-space bone pose controller that applies clean, consistent
 * pitch/yaw/roll deltas (+Z forward, +Y up, +X left) on top of any skeleton's bind pose.
 */
export function createModelSpaceBoneController(root, bones) {
  root.updateMatrixWorld(true);
  const rootWorldInv = new THREE.Quaternion();
  root.getWorldQuaternion(rootWorldInv).invert();

  const entries = {};
  for (const [key, bone] of Object.entries(bones)) {
    if (!bone) continue;
    const parentWorld = new THREE.Quaternion();
    if (bone.parent) {
      bone.parent.getWorldQuaternion(parentWorld);
    }
    // Express parent's bind orientation in root/model space
    const parentModel = rootWorldInv.clone().multiply(parentWorld);
    const parentModelInv = parentModel.clone().invert();

    entries[key] = {
      bone,
      bindQuat: bone.quaternion.clone(),
      parentModel,
      parentModelInv,
      curX: 0,
      curY: 0,
      curZ: 0,
      impX: 0,
      impY: 0,
      impZ: 0,
    };
  }

  function applyEntry(e) {
    _tmpEuler.set(e.curX + e.impX, e.curY + e.impY, e.curZ + e.impZ, 'YXZ');
    _tmpDeltaQ.setFromEuler(_tmpEuler);
    // localDelta = parentModelInv * deltaModel * parentModel
    _tmpLocalQ.copy(e.parentModelInv).multiply(_tmpDeltaQ).multiply(e.parentModel);
    e.bone.quaternion.copy(_tmpLocalQ).multiply(e.bindQuat);
  }

  return {
    entries,
    clearImpulses() {
      for (const e of Object.values(entries)) {
        e.impX = 0;
        e.impY = 0;
        e.impZ = 0;
      }
    },
    setPose(key, tx, ty, tz, alpha) {
      const e = entries[key];
      if (!e) return;
      const t = Math.min(1, alpha);
      e.curX += (tx - e.curX) * t;
      e.curY += (ty - e.curY) * t;
      e.curZ += (tz - e.curZ) * t;
    },
    setImpulse(key, dx, dy, dz) {
      const e = entries[key];
      if (!e) return;
      e.impX = dx;
      e.impY = dy;
      e.impZ = dz;
    },
    commit() {
      for (const e of Object.values(entries)) {
        applyEntry(e);
      }
    },
  };
}
