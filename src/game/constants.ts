export const ARENA_SIZE = 28;
export const PLAYER_SPEED = 7;
export const PLAYER_MAX_HP = 110;
export const MELEE_RANGE = 2.2;
export const MELEE_DAMAGE = 18;
export const MELEE_COOLDOWN = 0.45;
export const SKILL_COOLDOWNS = { slash: 4, dash: 6, ward: 8 } as const;
export const SKILL_DAMAGE = { slash: 35, dash: 12, ward: 0 } as const;

export const STORY_PREMISE = `Karanlık Lord Malveth, tacı zehir ve ihanetle aldı; saray küllü bir gölgeye döndü.
Sen, kaçak veliaht Kaelen, tacın gölgesi altında hayatta kalan son soy dalısın.
Bu gece, usurpatorun muhafızlarını yıkıp taht salonuna ilk adımı atacaksın — ya gölge kalkacak, ya krallık sonsuza dek susacak.`;