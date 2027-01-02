export const AUDIO_MASTER_PEAK = 0.92;
/** @deprecated legacy single slider; migrated to music+sfx on load */
export const AUDIO_VOLUME_SESSION_KEY = "sot-master-volume";
export const AUDIO_MUSIC_VOLUME_SESSION_KEY = "sot-music-volume";
export const AUDIO_SFX_VOLUME_SESSION_KEY = "sot-sfx-volume";
export const AUDIO_MUSIC_BUS_BASE = 0.62;
export const AUDIO_SFX_BUS_BASE = 0.75;

export const ARENA_SIZE = 28;
export const PLAYER_SPEED = 7;
export const PLAYER_MAX_HP = 110;
export const MELEE_RANGE = 2.2;
export const MELEE_DAMAGE = 18;
export const MELEE_COOLDOWN = 0.45;
export const SKILL_COOLDOWNS = { slash: 4, dash: 6, ward: 8 } as const;
/** Slot order: 1 Kesik, 2 Sıçra, 3 Kalkan */
export const SKILL_COOLDOWN_DURATION_S: readonly [number, number, number] = [
  SKILL_COOLDOWNS.slash,
  SKILL_COOLDOWNS.dash,
  SKILL_COOLDOWNS.ward,
];
export const SKILL_CD_RING_RADIUS_PX = 24;
export const SKILL_CD_RING_STROKE_PX = 4;
export const SKILL_DAMAGE = { slash: 35, dash: 12, ward: 0 } as const;
export const SKILL_MELEE_RANGE_MUL = 1.4;

export const HIT_STOP_TIME_SCALE = 0.15;
export const HIT_STOP_DURATION_S = 0.07;
export const CAMERA_SHAKE_DURATION_S = 0.18;
export const CAMERA_SHAKE_INTENSITY = 0.38;
export const DAMAGE_NUMBER_LIFETIME_S = 0.72;
export const DAMAGE_NUMBER_RISE_PX_S = 52;
export const DAMAGE_NUMBER_POOL_SIZE = 14;
export const ENEMY_HIT_FLASH_DURATION_S = 0.14;
export const ENEMY_HIT_SCALE_PUNCH = 1.2;
export const ENEMY_FLASH_EMISSIVE = 0xcc8844;
export const ENEMY_FLASH_EMISSIVE_INTENSITY = 0.85;

export const TRAIL_DURATION_MELEE_S = 0.22;
export const TRAIL_DURATION_SKILL_S = 0.38;
export const TRAIL_FORWARD_OFFSET = 0.95;
export const TRAIL_HEIGHT = 1.05;
export const TRAIL_SCALE_MELEE: [number, number, number] = [1.65, 1, 1.25];
export const TRAIL_SCALE_SKILL: [number, number, number] = [2.35, 1, 1.55];

export const UPGRADE_HP_BONUS = 15;
export const UPGRADE_HP_BASE_COST = 25;
export const UPGRADE_HP_COST_STEP = 10;
export const UPGRADE_MELEE_BONUS = 3;
export const UPGRADE_MELEE_BASE_COST = 40;
export const UPGRADE_MELEE_COST_STEP = 8;
export const UPGRADE_SPEED_BONUS = 0.4;
export const UPGRADE_SPEED_BASE_COST = 30;
export const UPGRADE_SPEED_COST_STEP = 5;
export const UPGRADE_SKILL_BASE_COST = 32;
export const UPGRADE_SKILL_COST_STEP = 6;
/** Per-skill cooldown multiplier per purchase (Kesik, Sıçra, Kalkan). */
export const UPGRADE_SKILL_CD_MUL: readonly [number, number, number] = [0.88, 0.87, 0.85];
export const UPGRADE_HEAL_COST = 55;
export const UPGRADE_HEAL_FRAC = 0.3;
export const GOLD_MINIBOSS = 50;
export const MINIBOSS_VISUAL_SCALE = 1.72;
/** Min wait after wave clear before the upgrade scene. */
export const UPGRADE_SCENE_DELAY_S = 0.5;

export const STORY_PREMISE = `Karanlık Lord Malveth, tacı zehir ve ihanetle aldı; saray küllü bir gölgeye döndü.
Sen, kaçak veliaht Kaelen, tacın gölgesi altında hayatta kalan son soy dalısın.
Bu gece, usurpatorun muhafızlarını yıkıp taht salonuna ilk adımı atacaksın — ya gölge kalkacak, ya krallık sonsuza dek susacak.`;