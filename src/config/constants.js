export const WORLD = {
  WALL_HEIGHT: 22.4,
  WALL_WIDTH: 124,
  WALL_DEPTH: 7.2,
  WALL_WALK_X_LIMIT: 50,
  WALL_WALK_Z_MIN: -2.0,
  WALL_WALK_Z_MAX: 2.0,
  GATE_WIDTH: 14,
  GATE_HEIGHT: 16.1,
  BATTLEFIELD_DEPTH: 600,
  SPAWN_Z_MIN: 384,
  SPAWN_Z_MAX: 448,
};

export const BASE_STATS = {
  SQUAD_MAX_HP: 1000,
  GATE_MAX_HP: 1500,
  STARTING_SOLDIERS: 6,
  PLAYER_MOVE_SPEED: 14.0,

  // Player ODM Suit & Chargeable Twin-Blade Slash
  SLASH_DAMAGE: 92,
  WEAK_POINT_MULTIPLIER: 6.4,
  SLASH_COOLDOWN: 1.0,
  SLASH_MAX_CHARGE: 1.0,
  SLASH_CHARGE_DMG_BONUS: 1.65, // up to 2.65x damage at 1.0s full charge
  SLASH_RANGE: 20.5,

  // Legacy aliases kept for compatibility with upgrades/HUD
  RIFLE_DAMAGE: 92,
  RIFLE_FIRE_INTERVAL: 1.0,
  RIFLE_MAG_SIZE: 30,
  RIFLE_RELOAD_TIME: 1.4,
  RIFLE_RANGE: 20.5,

  // AI Soldier Assault Rifle (Garrison covering fire on the wall)
  SOLDIER_DAMAGE: 4,
  SOLDIER_FIRE_INTERVAL: 0.3,
  SOLDIER_RANGE: 240,
};

export const ODM_GEAR = {
  GRAPPLE_RANGE: 175,
  REEL_ACCEL: 98,
  SWING_STEER_ACCEL: 48,
  MAX_AIR_SPEED: 72,
  GAS_BOOST_SPEED: 42,
  GAS_BOOST_COOLDOWN: 0.65,
  GRAVITY: 25,
  AIR_DRAG: 0.3,
  SLASH_LUNGE_SPEED: 38,
};

export const WEAK_POINT = {
  MIN_COOLDOWN: 8.0,
  MAX_COOLDOWN: 10.0,
  ACTIVE_DURATION: 4.0,
  INITIAL_MIN_DELAY: 2.5,
  INITIAL_MAX_DELAY: 6.0,
};

export const TITAN_RAGE = {
  MAX_RAGE: 100,
  BASE_DURATION: 10.0, // 10 seconds base
  RAGE_KILL_EXTEND: 2.5, // killing a titan in rage prolongs rage
  HIT_PENALTY_ATTACK: 1.8, // seconds lost when hit by Attack Titan in rage
  HIT_PENALTY_ROCK: 2.2, // seconds lost when hit by Rock Titan boulder in rage
  RAGE_PER_KILL: {
    rock: 34,
    attack: 34,
    wall: 50,
  },
  BONE_TITAN_HEIGHT: 49.0, // colossal Wall Titan variant
  MOVE_SPEED: 28.0,
  PUNCH_COOLDOWN: 0.62,
  PUNCH_RANGE: 35.0,
  PUNCH_DAMAGE: 540, // lethal to Attack & Rock Titans in 1-2 punches
  SLAM_DAMAGE: 860, // 3rd combo hit: devastating Double-Bone Slam

  // Skill 1: Titan Throw (grab staggered equal/smaller Titan and hurl at another)
  GRAB_RANGE: 32.0,
  GRAB_WINDOW: 1.0, // active for 1 second after getting near a staggered titan
  THROW_EXECUTE_THRESHOLD: 0.25, // < 25% HP -> instant kill on landing/impact
  THROW_IMPACT_DAMAGE: 560, // damage dealt to other titans slammed by thrown titan
  THROW_SELF_DAMAGE: 120, // impact damage taken by thrown titan if >= 25% HP
};
