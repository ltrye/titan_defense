export const UPGRADE_POOL = [
  {
    id: 'high_caliber',
    title: 'Ultrahard Steel Blades',
    tag: 'BLADE DMG',
    description: '+35% Twin-Blade Slash damage and +20% Garrison Squad rifle damage.',
    apply(state) {
      state.playerDamage *= 1.35;
      state.soldierDamage *= 1.2;
    },
  },
  {
    id: 'weakpoint_mastery',
    title: 'Nape Sever Mastery',
    tag: 'WEAK POINT',
    description: '+40% Weak Point slash damage multiplier & faster blade recovery.',
    apply(state) {
      state.weakPointMultiplier *= 1.4;
      state.fireInterval = Math.max(0.18, state.fireInterval * 0.88);
    },
  },
  {
    id: 'reinforce_squad',
    title: 'Garrison Reinforcements',
    tag: 'SQUAD',
    description: '+2 Riflemen on the wall, +200 Max Squad HP, and heal 250 Squad HP.',
    apply(state) {
      state.soldierCount = Math.min(14, state.soldierCount + 2);
      state.squadMaxHp += 200;
      state.squadHp = Math.min(state.squadMaxHp, state.squadHp + 250);
    },
  },
  {
    id: 'rapid_bolt',
    title: 'Overclocked ODM Winch',
    tag: 'ODM SUIT',
    description: '+25% faster Grapple reel speed and +18% faster Twin-Blade Slash speed.',
    apply(state) {
      state.odmReelSpeed = (state.odmReelSpeed || 92) * 1.25;
      state.fireInterval = Math.max(0.16, state.fireInterval * 0.82);
    },
  },
  {
    id: 'fortify_gate',
    title: 'Ironbound Main Gate',
    tag: 'FORTIFICATION',
    description: 'Repair +450 Main Gate HP and increase Max Gate HP by +300.',
    apply(state) {
      state.gateMaxHp += 300;
      state.gateHp = Math.min(state.gateMaxHp, state.gateHp + 450);
    },
  },
  {
    id: 'field_medic',
    title: 'Field Apothecary',
    tag: 'SURVIVAL',
    description: 'Restore +400 Squad HP and increase Max Squad HP by +250.',
    apply(state) {
      state.squadMaxHp += 250;
      state.squadHp = Math.min(state.squadMaxHp, state.squadHp + 400);
    },
  },
  {
    id: 'volley_drill',
    title: 'Volley Fire Drill',
    tag: 'SQUAD DPS',
    description: 'AI Riflemen fire 35% faster and deal +30% more rifle damage.',
    apply(state) {
      state.soldierFireInterval = Math.max(0.32, state.soldierFireInterval * 0.74);
      state.soldierDamage *= 1.3;
    },
  },
  {
    id: 'ossified_fury',
    title: 'Titan-Blood Awakening',
    tag: 'TITAN RAGE',
    description: '+4s Bone Titan duration, +35% pure-bone punch damage, and +25% faster Rage gain.',
    apply(state) {
      state.rageDuration += 4.0;
      state.bonePunchDamage *= 1.35;
      state.rageGainMult *= 1.25;
    },
  },
];

export function rollUpgradeChoices(count = 3) {
  const pool = [...UPGRADE_POOL];
  const picks = [];
  while (picks.length < count && pool.length > 0) {
    const idx = Math.floor(Math.random() * pool.length);
    picks.push(pool.splice(idx, 1)[0]);
  }
  return picks;
}

export const SHOP_ITEMS = [
  {
    id: 'wall_height',
    title: 'Raise Wall Height',
    tag: 'WALL HEIGHT',
    getCost: (s) => 110 + (s.shopCounts.wall_height || 0) * 55,
    getDesc: (s) =>
      `Build +4.5m taller masonry (${s.wallHeight.toFixed(1)}m → ${(s.wallHeight + 4.5).toFixed(1)}m). Shrinks Titan height-gap damage.`,
    apply(state) {
      state.wallHeight += 4.5;
      state.shopCounts.wall_height = (state.shopCounts.wall_height || 0) + 1;
    },
  },
  {
    id: 'wall_health',
    title: 'Reinforce Wall & Gate',
    tag: 'WALL HP',
    getCost: (s) => 95 + (s.shopCounts.wall_health || 0) * 45,
    getDesc: () => '+500 Max Gate HP and repair +650 Gate integrity.',
    apply(state) {
      state.gateMaxHp += 500;
      state.gateHp = Math.min(state.gateMaxHp, state.gateHp + 650);
      state.shopCounts.wall_health = (state.shopCounts.wall_health || 0) + 1;
    },
  },
  {
    id: 'emergency_repair',
    title: 'Garrison Repairs',
    tag: 'RESTORE',
    getCost: () => 75,
    getDesc: () => 'Restore +50% Gate HP and +50% Squad HP immediately.',
    apply(state) {
      state.gateHp = Math.min(state.gateMaxHp, state.gateHp + Math.round(state.gateMaxHp * 0.5));
      state.squadHp = Math.min(state.squadMaxHp, state.squadHp + Math.round(state.squadMaxHp * 0.5));
      state.shopCounts.emergency_repair = (state.shopCounts.emergency_repair || 0) + 1;
    },
  },
  {
    id: 'shop_firepower',
    title: 'Tempered ODM Blades',
    tag: 'BLADE DMG',
    getCost: (s) => 110 + (s.shopCounts.shop_firepower || 0) * 55,
    getDesc: () => '+28% Twin-Blade Slash damage & +20% Squad Rifle damage.',
    apply(state) {
      state.playerDamage *= 1.28;
      state.soldierDamage *= 1.2;
      state.shopCounts.shop_firepower = (state.shopCounts.shop_firepower || 0) + 1;
    },
  },
  {
    id: 'shop_squad',
    title: 'Recruit Riflemen',
    tag: 'GARRISON',
    getCost: (s) => 115 + (s.shopCounts.shop_squad || 0) * 55,
    getDesc: () => '+2 Riflemen on the wall (max 14) & +200 Max Squad HP.',
    apply(state) {
      state.soldierCount = Math.min(14, state.soldierCount + 2);
      state.squadMaxHp += 200;
      state.squadHp = Math.min(state.squadMaxHp, state.squadHp + 200);
      state.shopCounts.shop_squad = (state.shopCounts.shop_squad || 0) + 1;
    },
  },
  {
    id: 'shop_rage',
    title: 'Titan-Blood Reliquary',
    tag: 'TITAN RAGE',
    getCost: (s) => 110 + (s.shopCounts.shop_rage || 0) * 50,
    getDesc: () => '+3s Bone Titan duration & +30% lethal Bone Punch damage.',
    apply(state) {
      state.rageDuration += 3.0;
      state.bonePunchDamage *= 1.3;
      state.shopCounts.shop_rage = (state.shopCounts.shop_rage || 0) + 1;
    },
  },
];
