export const TITAN_TYPES = {
  wall: {
    id: 'wall',
    name: 'Wall Titan',
    // Colossal giant (64m) towering high above the 26m megawall and tiny woodland groves
    height: 64.0,
    mass: 3.0,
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
    speed: 6.4,
    attackRange: 23.0,
    attackCooldown: 3.8,
    attackWindup: 1.35,
    damage: 240,
    targetType: 'gate',
    staggerDuration: 4.0, // bigger titan -> longer stagger
    staggerMax: 320,
    weakPointHp: 46,
    weakPointRadius: 3.5,
    weakPointWeights: {
      leftFoot: 24,
      rightFoot: 24,
      leftKnee: 20,
      rightKnee: 20,
      torso: 6,
      head: 6,
    },
  },

  iron_wall: {
    id: 'iron_wall',
    name: 'Iron Wall',
    isBoss: true,
    // Even more monumental than Wall Titan (86m vs 64m)
    height: 86.0,
    mass: 5.5,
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
    maxHp: 4400,
    speed: 2.8, // Really slow as its core weakness
    attackRange: 28.0,
    attackCooldown: 4.8,
    attackWindup: 1.75,
    damage: 360,
    targetType: 'gate',
    staggerDuration: 2.6,
    downedDuration: 9.0, // Kneels onto damaged knees when Stagger Bar fills!
    staggerMax: 480,
    weakPointHp: 54,
    weakPointRadius: 4.2,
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
