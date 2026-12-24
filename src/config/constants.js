export const WORLD = {
  WALL_HEIGHT: 26.0,
  WALL_WIDTH: 320,
  WALL_DEPTH: 9.0,
  WALL_WALK_X_LIMIT: 140,
  WALL_WALK_Z_MIN: -3.2,
  WALL_WALK_Z_MAX: 3.2,
  GATE_WIDTH: 16,
  GATE_HEIGHT: 18.5,
  BATTLEFIELD_DEPTH: 640,
  SPAWN_Z_MIN: 390,
  SPAWN_Z_MAX: 470,
};

export const BASE_STATS = {
  SQUAD_MAX_HP: 1000,
  GATE_MAX_HP: 1500,
  STARTING_SOLDIERS: 6,
  PLAYER_MOVE_SPEED: 14.5,

  // Player ODM Suit & Chargeable Twin-Blade Slash
  SLASH_DAMAGE: 96,
  WEAK_POINT_MULTIPLIER: 6.4,
  SLASH_COOLDOWN: 1.0,
  SLASH_MAX_CHARGE: 1.0,
  SLASH_CHARGE_DMG_BONUS: 1.65, // up to 2.65x damage at 1.0s full charge
  SLASH_RANGE: 22.0,

  // Legacy aliases kept for compatibility with upgrades/HUD
  RIFLE_DAMAGE: 96,
  RIFLE_FIRE_INTERVAL: 1.0,
  RIFLE_MAG_SIZE: 30,
  RIFLE_RELOAD_TIME: 1.4,
  RIFLE_RANGE: 22.0,

  // AI Soldier Assault Rifle (Garrison covering fire on the wall)
  SOLDIER_DAMAGE: 5,
  SOLDIER_FIRE_INTERVAL: 0.3,
  SOLDIER_RANGE: 260,
};

export const ODM_GEAR = {
  GRAPPLE_RANGE: 195,
  REEL_ACCEL: 102,
  SWING_STEER_ACCEL: 50,
  MAX_AIR_SPEED: 76,
  GAS_BOOST_SPEED: 44,
  GAS_BOOST_COOLDOWN: 0.65,
  GRAVITY: 25,
  AIR_DRAG: 0.28,
  SLASH_LUNGE_SPEED: 40,
};

export const WEAK_POINT = {
  MIN_COOLDOWN: 7.5,
  MAX_COOLDOWN: 9.5,
  ACTIVE_DURATION: 4.5,
  INITIAL_MIN_DELAY: 2.2,
  INITIAL_MAX_DELAY: 5.5,
};

export const TITAN_RAGE = {
  MAX_RAGE: 100,
  BASE_DURATION: 10.0, // 10 seconds base
  RAGE_KILL_EXTEND: 2.8, // killing a titan in rage prolongs rage
  HIT_PENALTY_WALL: 2.2, // seconds lost when struck by a colossal Wall Titan in rage
  RAGE_PER_KILL: {
    wall: 50,
    iron_wall: 100,
  },
  BONE_TITAN_HEIGHT: 64.0, // matches colossal Wall Titan height
  MOVE_SPEED: 32.0,
  PUNCH_COOLDOWN: 0.62,
  PUNCH_RANGE: 42.0,
  PUNCH_DAMAGE: 580,
  SLAM_DAMAGE: 920, // 3rd combo hit: devastating Double-Bone Slam

  // Skill 1: Titan Throw (grab staggered equal/smaller Titan and hurl at another)
  GRAB_RANGE: 38.0,
  GRAB_WINDOW: 1.0, // active for 1 second after getting near a staggered titan
  THROW_EXECUTE_THRESHOLD: 0.25, // < 25% HP -> instant kill on landing/impact
  THROW_IMPACT_DAMAGE: 620, // damage dealt to other titans slammed by thrown titan
  THROW_SELF_DAMAGE: 140, // impact damage taken by thrown titan if >= 25% HP
};
