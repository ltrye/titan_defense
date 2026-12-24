export const WEAK_POINT_LABELS = {
  leftFoot: 'Left Foot',
  rightFoot: 'Right Foot',
  leftKnee: 'Left Leg',
  rightKnee: 'Right Leg',
  hips: 'Hips',
  torso: 'Chest',
  leftShoulder: 'Left Shoulder',
  rightShoulder: 'Right Shoulder',
  leftHand: 'Left Arm',
  rightHand: 'Right Arm',
  head: 'Head / Nape',
};

export const TITAN_TYPES = {
  wall: {
    id: 'wall',
    name: 'Wall Titan',
    // 2x monumental colossus (128m!) towering far above the 26m megawall
    height: 128.0,
    mass: 5.2,
    build: {
      torsoWidth: 1.38,
      torsoDepth: 1.25,
      armLength: 1.02,
      armThickness: 1.32,
      legLength: 0.96,
      headScale: 0.88,
    },
    colors: {
      skin: 0x9b3b2c,
      muscle: 0x5c1f19,
      hair: 0x2b1412,
      eyes: 0xff9f1c,
    },
    maxHp: 4800,
    speed: 5.6,
    attackRange: 38.0,
    attackCooldown: 4.2,
    attackWindup: 1.5,
    damage: 260,
    targetType: 'gate',
    staggerDuration: 4.6,
    staggerMax: 440,
    weakPointHp: 58,
    weakPointRadius: 6.2,
    weakPointWeights: {
      leftFoot: 12,
      rightFoot: 12,
      leftKnee: 16,
      rightKnee: 16,
      hips: 14,
      torso: 10,
      leftShoulder: 8,
      rightShoulder: 8,
      head: 4,
    },
  },

  iron_wall: {
    id: 'iron_wall',
    name: 'Iron Wall',
    isBoss: true,
    // 2x monumental Boss Titan (165m!)
    height: 165.0,
    mass: 9.0,
    build: {
      torsoWidth: 1.56,
      torsoDepth: 1.4,
      armLength: 1.04,
      armThickness: 1.48,
      legLength: 0.98,
      headScale: 0.84,
    },
    colors: {
      skin: 0x7d2922,
      muscle: 0x451814,
      hair: 0x1e1414,
      eyes: 0xff6a1a,
    },
    maxHp: 11500,
    speed: 2.6,
    attackRange: 48.0,
    attackCooldown: 5.2,
    attackWindup: 1.85,
    damage: 390,
    targetType: 'gate',
    staggerDuration: 3.2,
    downedDuration: 10.5,
    staggerMax: 680,
    weakPointHp: 68,
    weakPointRadius: 7.4,
    // Weak points appear ANYWHERE EXCEPT iron legs
    weakPointWeights: {
      hips: 14,
      torso: 22,
      leftShoulder: 18,
      rightShoulder: 18,
      leftHand: 10,
      rightHand: 10,
      head: 8,
    },
  },
};

export function pickWeightedWeakPoint(weights, excludePart = null) {
  const allEntries = Object.entries(weights);
  const filtered = excludePart && allEntries.length > 1
    ? allEntries.filter(([part]) => part !== excludePart)
    : allEntries;
  const total = filtered.reduce((sum, [, w]) => sum + w, 0);
  let r = Math.random() * total;
  for (const [part, weight] of filtered) {
    r -= weight;
    if (r <= 0) return part;
  }
  return filtered[0][0];
}
