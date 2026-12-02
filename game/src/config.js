// NEON VOID — every tuning number and colour in one place. The playfield is a fixed
// 1280x720 logical area; the renderer scales it to the window, so no rule below depends
// on the screen size. All motion is in logical pixels per second, all timing in seconds.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const PLAYER = {
  x: 640,
  y: 620,
  radius: 14,
  speed: 460,
  fireInterval: 0.16,
  rapidFireInterval: 0.08,
  bulletSpeed: 720,
  invulnerable: 2.0,
  respawnY: 620,
};

export const LIVES = 3;
export const START_BOMBS = 2;
export const MAX_BOMBS = 4;

/** Enemy kinds: drifters sway down, weavers zigzag fast, chargers dive at the ship. */
export const ENEMY = {
  drifter: { radius: 16, hp: 1, speed: 70, score: 50, sway: 60, fire: 0 },
  weaver: { radius: 13, hp: 1, speed: 135, score: 100, sway: 120, fire: 0.7 },
  charger: { radius: 15, hp: 2, speed: 110, score: 150, sway: 0, fire: 0 },
  elite: { radius: 30, hp: 8, speed: 45, score: 500, sway: 40, fire: 1.3 },
};

/** A wave is a list of spawn groups: kind, count, gap between ships, delay before it. */
export function wavePlan(wave) {
  const groups = [];
  groups.push({ kind: 'drifter', count: 4 + wave, gap: 0.7, delay: 0.5 });
  groups.push({ kind: 'weaver', count: 2 + Math.floor(wave / 2), gap: 0.9, delay: 4 });
  if (wave >= 2) groups.push({ kind: 'charger', count: 1 + Math.floor(wave / 2), gap: 1.2, delay: 8 });
  if (wave >= 3) groups.push({ kind: 'drifter', count: 3 + wave, gap: 0.5, delay: 12 });
  if (wave % 3 === 0) groups.push({ kind: 'elite', count: 1, gap: 0, delay: 16 });
  return groups;
}

/** Wave scaling: enemy speed and fire rate grow, but stay readable. */
export function waveScale(wave) {
  return {
    speed: 1 + Math.min(0.9, (wave - 1) * 0.09),
    fire: 1 + Math.min(1.0, (wave - 1) * 0.12),
  };
}

export const POWERUP = {
  spread: { label: 'SPREAD', color: '#ff9f1c', seconds: 12 },
  rapid: { label: 'RAPID', color: '#2ec4b6', seconds: 10 },
  shield: { label: 'SHIELD', color: '#4cc9f0', seconds: 0 },
  bomb: { label: '+BOMB', color: '#f72585', seconds: 0 },
  dropChance: 0.16,
  fallSpeed: 90,
};

/** Combo: kills inside the window raise the multiplier, a hit resets it. */
export const COMBO = { window: 2.5, max: 8, graze: 25 };

export const BULLET = { playerRadius: 4, enemyRadius: 5, enemySpeed: 225 };

/** Starfield and particle budgets; pools are allocated once, at boot. */
export const STARS = 110;
export const PARTICLES = 240;
export const MAX_ENEMIES = 40;
export const MAX_BULLETS = 160;

export const PALETTE = {
  backdrop: '#050510',
  nebula1: '#12082e',
  nebula2: '#0a1a33',
  grid: '#141a2e',
  player: '#3affd8',
  playerCore: '#eafffb',
  bullet: '#ffe66d',
  enemyBullet: '#ff4d6d',
  drifter: '#ff5d8f',
  weaver: '#b388ff',
  charger: '#ff9f1c',
  elite: '#f72585',
  text: '#eef4ff',
  muted: '#8b93b8',
  gold: '#ffe66d',
  danger: '#ff4d6d',
};

export const FONT = '"Segoe UI", system-ui, -apple-system, sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'neon-void.best';
