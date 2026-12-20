export const TITAN_TYPES = {
  attack: {
    id: 'attack',
    name: 'Attack Titan',
    // Medium size (1.4x scaled -> 34.3m), fast, prioritizes killing humans on the 22.4m wall
    height: 34.3,
    mass: 1.4,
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
    speed: 12.6,
    attackRange: 14.5, // stops right in front of wall to swipe parapet
    attackCooldown: 2.3,
    attackWindup: 0.72,
    damage: 95,
    targetType: 'squad',
    staggerDuration: 2.8,
    staggerMax: 220,
    weakPointHp: 70,
    weakPointRadius: 2.05,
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
    // Super big colossus (1.4x scaled -> 54.6m) towering over the 22.4m wall to slam the Main Gate
    height: 54.6,
    mass: 2.8,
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
    speed: 6.0,
    attackRange: 20.0,
    attackCooldown: 3.8,
    attackWindup: 1.3,
    damage: 240,
    targetType: 'gate',
    staggerDuration: 4.0, // bigger titan -> longer stagger
    staggerMax: 340,
    weakPointHp: 100,
    weakPointRadius: 2.85,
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
    // Smallest titan (1.4x scaled -> 25.5m, with long arms reaching over the 22.4m wall)
    height: 25.5,
    mass: 1.0,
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
    speed: 7.6,
    attackRange: 72.0, // stops at range to throw boulders
    minThrowRange: 48.0,
    attackCooldown: 4.2,
    attackWindup: 1.18,
    damage: 115,
    targetType: 'squad_ranged',
    staggerDuration: 2.2,
    staggerMax: 165,
    weakPointHp: 55,
    weakPointRadius: 1.82,
    weakPointWeights: {
      rightHand: 34,
      leftHand: 24,
      rightShoulder: 19,
      leftShoulder: 19,
      head: 4,
    },
  },

  iron_wall: {
    id: 'iron_wall',
    name: 'Iron Wall',
    isBoss: true,
    // Even more massive than Wall Titan (72m vs 54.6m)
    height: 72.0,
    mass: 5.0,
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
    maxHp: 4200,
    speed: 2.65, // Really slow as its core weakness
    attackRange: 25.0,
    attackCooldown: 4.8,
    attackWindup: 1.75,
    damage: 360,
    targetType: 'gate',
    staggerDuration: 2.6,
    downedDuration: 9.0, // Kneels onto damaged knees when Stagger Bar fills!
    staggerMax: 480,
    weakPointHp: 105,
    weakPointRadius: 3.4,
    // Weak points appear ANYWHERE EXCEPT legs
    weakPointWeights: {
      head: 20,
      torso: 24,
      leftShoulder: 18,
      rightShoulder: 18,
      leftHand: 10,
      rightHand: 10,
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
