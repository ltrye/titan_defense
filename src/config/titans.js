export const TITAN_TYPES = {
  attack: {
    id: 'attack',
    name: 'Attack Titan',
    // Medium size, fast, prioritizes killing humans on the wall
    height: 24.5,
    build: {
      torsoWidth: 1.0,
      torsoDepth: 0.9,
      armLength: 1.05,
      armThickness: 1.0,
      legLength: 1.08,
      headScale: 1.0,
    },
    colors: {
      skin: 0xc98c6b,
      muscle: 0x8f3a2e,
      hair: 0x261d19,
      eyes: 0xffe066,
    },
    maxHp: 620,
    speed: 11.2,
    attackRange: 10.5, // stops right in front of wall to swipe parapet
    attackCooldown: 2.3,
    attackWindup: 0.72,
    damage: 95,
    targetType: 'squad',
    staggerDuration: 2.8,
    weakPointHp: 70,
    weakPointRadius: 1.45,
    weakPointWeights: {
      head: 40,
      leftShoulder: 25,
      rightShoulder: 25,
      torso: 6,
      leftHand: 2,
      rightHand: 2,
    },
  },

  wall: {
    id: 'wall',
    name: 'Wall Titan',
    // Super big colossus that slams the main gate with huge hands
    height: 39.0,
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
    maxHp: 1450,
    speed: 5.2,
    attackRange: 14.5,
    attackCooldown: 3.8,
    attackWindup: 1.25,
    damage: 240,
    targetType: 'gate',
    staggerDuration: 4.0, // bigger titan -> longer stagger
    weakPointHp: 100,
    weakPointRadius: 2.05,
    weakPointWeights: {
      leftFoot: 28,
      rightFoot: 28,
      leftKnee: 20,
      rightKnee: 20,
      torso: 4,
    },
  },

  rock: {
    id: 'rock',
    name: 'Rock Titan',
    // Smallest titan (still ~18m with long arms that can reach the 16m wall)
    height: 18.2,
    build: {
      torsoWidth: 1.12,
      torsoDepth: 1.08,
      armLength: 1.48, // extra long arms to hurl huge rocks & reach wall height
      armThickness: 1.05,
      legLength: 0.92,
      headScale: 1.05,
    },
    colors: {
      skin: 0x6e5d52,
      muscle: 0x4b4039,
      hair: 0x2c2520,
      eyes: 0xff5a36,
    },
    maxHp: 480,
    speed: 6.8,
    attackRange: 58.0, // stops at range to throw boulders
    minThrowRange: 38.0,
    attackCooldown: 4.2,
    attackWindup: 1.15,
    damage: 115,
    targetType: 'squad_ranged',
    staggerDuration: 2.2,
    weakPointHp: 55,
    weakPointRadius: 1.3,
    weakPointWeights: {
      rightHand: 34,
      leftHand: 24,
      rightShoulder: 19,
      leftShoulder: 19,
      head: 4,
    },
  },
};

export function pickWeightedWeakPoint(weights) {
  const entries = Object.entries(weights);
  const total = entries.reduce((sum, [, w]) => sum + w, 0);
  let r = Math.random() * total;
  for (const [part, weight] of entries) {
    r -= weight;
    if (r <= 0) return part;
  }
  return entries[0][0];
}
