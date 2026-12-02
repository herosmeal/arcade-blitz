// The whole game, as pure state and one fixed step: the ship, its bullets, four enemy
// kinds, power-ups, particles and the wave schedule. Nothing here touches the DOM, so a
// headless harness can play it; every choice comes from the seeded stream, so the same
// seed and the same inputs always give the same game.

import {
  BULLET, COMBO, ENEMY, FIELD, LIVES, MAX_BULLETS, MAX_ENEMIES, PARTICLES,
  PLAYER, POWERUP, STARS, START_BOMBS, MAX_BOMBS, wavePlan, waveScale,
} from './config.js';
import { randomInt, randomPick } from './random.js';

export const EVENT_HIT = 1;
export const EVENT_OVER = 2;
export const EVENT_WAVE = 4;
export const EVENT_POWERUP = 8;

const POWERUP_KINDS = ['spread', 'rapid', 'shield', 'bomb'];
const TAU = Math.PI * 2;

function makeStars(random) {
  const stars = [];
  for (let i = 0; i < STARS; i += 1) {
    stars.push({
      x: random() * FIELD.width,
      y: random() * FIELD.height,
      speed: 12 + random() * 40,
      size: random() < 0.8 ? 1 : 2,
      phase: random() * TAU,
    });
  }
  return stars;
}

function freshPlayer() {
  return {
    x: PLAYER.x, y: PLAYER.y, radius: PLAYER.radius,
    invulnerable: 0, shield: false, spreadUntil: 0, rapidUntil: 0,
    fireTimer: 0, thrust: 0,
  };
}

export function createWorld(random) {
  const state = {
    score: 0, lives: LIVES, bombs: START_BOMBS, wave: 1,
    combo: 0, comboTimer: 0, multiplier: 1,
    time: 0, elapsed: 0,
    player: freshPlayer(),
    enemies: [], bullets: [], enemyBullets: [], powerups: [], particles: [],
    stars: makeStars(random),
    spawnQueue: [], spawnTimer: 0, waveActive: false,
    message: '', messageTimer: 0, flash: 0, shake: 0,
    over: false,
  };

  function buildWave(wave) {
    const scale = waveScale(wave);
    const queue = [];
    for (const group of wavePlan(wave)) {
      for (let i = 0; i < group.count; i += 1) {
        queue.push({
          kind: group.kind,
          at: group.delay + i * group.gap,
          x: 60 + random() * (FIELD.width - 120),
        });
      }
    }
    queue.sort((a, b) => a.at - b.at);
    state.spawnQueue = queue;
    state.spawnTimer = 0;
    state.waveActive = true;
    return scale;
  }

  function spawnEnemy(kind, x) {
    if (state.enemies.length >= MAX_ENEMIES) return;
    const def = ENEMY[kind];
    const scale = waveScale(state.wave);
    state.enemies.push({
      kind, x, baseX: x, y: -30, age: 0,
      radius: def.radius, hp: def.hp,
      speed: def.speed * scale.speed,
      sway: def.sway, fireTimer: 0.5 + random() * 1.5, fireRate: def.fire * scale.fire,
      dive: 0, diveX: 0, diveY: 0, scored: def.score,
    });
  }

  function burst(x, y, color, count, speed) {
    for (let i = 0; i < count; i += 1) {
      if (state.particles.length >= PARTICLES) return;
      const angle = random() * TAU;
      const v = speed * (0.3 + random() * 0.7);
      state.particles.push({
        x, y, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v,
        life: 0.4 + random() * 0.5, max: 0.9, color, size: 1 + random() * 3,
      });
    }
  }

  function addScore(base) {
    const gained = base * state.multiplier;
    state.score += gained;
    return gained;
  }

  function registerKill() {
    state.combo += 1;
    state.comboTimer = COMBO.window;
    state.multiplier = Math.min(COMBO.max, 1 + Math.floor(state.combo / 4));
  }

  function dropPowerup(x, y) {
    if (random() > POWERUP.dropChance) return;
    const kind = randomPick(random, POWERUP_KINDS);
    state.powerups.push({ kind, x, y, radius: 14, age: 0 });
  }

  function applyPowerup(kind) {
    if (kind === 'spread') state.player.spreadUntil = state.elapsed + POWERUP.spread.seconds;
    else if (kind === 'rapid') state.player.rapidUntil = state.elapsed + POWERUP.rapid.seconds;
    else if (kind === 'shield') state.player.shield = true;
    else if (kind === 'bomb') state.bombs = Math.min(MAX_BOMBS, state.bombs + 1);
    const label = POWERUP[kind].label;
    state.message = label === '+BOMB' ? 'BOMB +1' : `${label}!`;
    state.messageTimer = 1.4;
  }

  function firePlayerBullet(x, y, angle) {
    if (state.bullets.length >= MAX_BULLETS) return;
    state.bullets.push({
      x, y, vx: Math.sin(angle) * PLAYER.bulletSpeed, vy: -Math.cos(angle) * PLAYER.bulletSpeed,
      radius: BULLET.playerRadius, friendly: true, grazed: false,
    });
  }

  function firePlayer() {
    const p = state.player;
    const spread = state.elapsed < p.spreadUntil;
    if (spread) {
      firePlayerBullet(p.x - 10, p.y - 10, -0.14);
      firePlayerBullet(p.x, p.y - 16, 0);
      firePlayerBullet(p.x + 10, p.y - 10, 0.14);
    } else {
      firePlayerBullet(p.x, p.y - 16, 0);
    }
  }

  function fireEnemy(enemy) {
    const p = state.player;
    const dx = p.x - enemy.x;
    const dy = p.y - enemy.y;
    const dist = Math.max(1, Math.hypot(dx, dy));
    const shots = enemy.kind === 'elite' ? 3 : 1;
    for (let i = 0; i < shots; i += 1) {
      const spread = (i - (shots - 1) / 2) * 0.22;
      const angle = Math.atan2(dx, -dy) + spread;
      state.enemyBullets.push({
        x: enemy.x, y: enemy.y + enemy.radius,
        vx: Math.sin(angle) * BULLET.enemySpeed, vy: -Math.cos(angle) * BULLET.enemySpeed,
        radius: BULLET.enemyRadius, friendly: false, grazed: false,
      });
    }
  }

  function damageEnemy(enemy, damage) {
    enemy.hp -= damage;
    if (enemy.hp > 0) return false;
    burst(enemy.x, enemy.y, ENEMY[enemy.kind] === undefined ? '#ffffff' : enemyColor(enemy.kind), enemy.kind === 'elite' ? 26 : 12, 240);
    addScore(enemy.scored);
    registerKill();
    dropPowerup(enemy.x, enemy.y);
    return true;
  }

  function enemyColor(kind) {
    return { drifter: '#ff5d8f', weaver: '#b388ff', charger: '#ff9f1c', elite: '#f72585' }[kind];
  }

  function hitPlayer() {
    const p = state.player;
    if (p.invulnerable > 0 || state.over) return 0;
    if (p.shield) {
      p.shield = false;
      p.invulnerable = 1.0;
      burst(p.x, p.y, '#4cc9f0', 18, 200);
      state.message = 'SHIELD DOWN';
      state.messageTimer = 1.2;
      return EVENT_HIT;
    }
    state.lives -= 1;
    state.combo = 0;
    state.multiplier = 1;
    state.comboTimer = 0;
    state.shake = 0.35;
    burst(p.x, p.y, '#3affd8', 30, 320);
    burst(p.x, p.y, '#ffe66d', 16, 200);
    if (state.lives <= 0) {
      state.over = true;
      return EVENT_HIT | EVENT_OVER;
    }
    p.invulnerable = PLAYER.invulnerable;
    p.x = PLAYER.x;
    p.y = PLAYER.respawnY;
    return EVENT_HIT;
  }

  function updatePlayer(dt, input) {
    const p = state.player;
    if (p.invulnerable > 0) p.invulnerable -= dt;
    let mx = input.x;
    let my = input.y;
    if (input.mouse && input.mouse.down) {
      const dx = input.mouse.x - p.x;
      const dy = input.mouse.y - p.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 6) {
        mx = dx / dist;
        my = dy / dist;
      } else {
        mx = 0;
        my = 0;
      }
    }
    const len = Math.hypot(mx, my) || 1;
    p.x = Math.min(FIELD.width - 24, Math.max(24, p.x + (mx / len) * PLAYER.speed * dt * (mx !== 0 || my !== 0 ? 1 : 0)));
    p.y = Math.min(FIELD.height - 24, Math.max(120, p.y + (my / len) * PLAYER.speed * dt * (mx !== 0 || my !== 0 ? 1 : 0)));
    p.thrust = (mx !== 0 || my !== 0) ? 1 : 0;
    if (state.over) return;
    p.fireTimer -= dt;
    const interval = state.elapsed < p.rapidUntil ? PLAYER.rapidFireInterval : PLAYER.fireInterval;
    if (p.fireTimer <= 0) {
      firePlayer();
      p.fireTimer = interval;
    }
  }

  function updateEnemies(dt) {
    const p = state.player;
    for (const enemy of state.enemies) {
      enemy.age += dt;
      if (enemy.kind === 'drifter' || enemy.kind === 'elite') {
        enemy.y += enemy.speed * dt;
        enemy.x = enemy.baseX + Math.sin(enemy.age * 1.4) * enemy.sway;
      } else if (enemy.kind === 'weaver') {
        enemy.y += enemy.speed * dt;
        enemy.x = enemy.baseX + Math.sin(enemy.age * 2.4) * enemy.sway;
      } else if (enemy.kind === 'charger') {
        if (enemy.dive === 0) {
          enemy.y += enemy.speed * dt;
          if (enemy.y > 190) {
            enemy.dive = 1;
            enemy.diveX = p.x;
            enemy.diveY = p.y;
            enemy.age = 0;
          }
        } else if (enemy.dive === 1) {
          if (enemy.age > 0.8) {
            enemy.dive = 2;
            const dx = enemy.diveX - enemy.x;
            const dy = enemy.diveY - enemy.y;
            const dist = Math.max(1, Math.hypot(dx, dy));
            enemy.diveX = (dx / dist) * 340;
            enemy.diveY = (dy / dist) * 340;
          }
        } else {
          enemy.x += enemy.diveX * dt;
          enemy.y += enemy.diveY * dt;
        }
      }
      enemy.x = Math.min(FIELD.width - 20, Math.max(20, enemy.x));
      if (enemy.fireRate > 0 && enemy.y > 0 && enemy.y < FIELD.height * 0.6) {
        enemy.fireTimer -= dt;
        if (enemy.fireTimer <= 0) {
          fireEnemy(enemy);
          enemy.fireTimer = (2.2 + random() * 1.6) / enemy.fireRate;
        }
      }
    }
    state.enemies = state.enemies.filter((e) => e.y < FIELD.height + 60 && e.y > -80);
  }

  function updateBullets(dt) {
    for (const b of state.bullets) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
    }
    state.bullets = state.bullets.filter((b) => b.y > -20 && b.y < FIELD.height + 20 && b.x > -20 && b.x < FIELD.width + 20);
    for (const b of state.enemyBullets) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
    }
    state.enemyBullets = state.enemyBullets.filter((b) => b.y > -20 && b.y < FIELD.height + 20 && b.x > -20 && b.x < FIELD.width + 20);
  }

  function collide(dt) {
    let events = 0;
    const p = state.player;
    // Player bullets vs enemies.
    for (const b of state.bullets) {
      for (const enemy of state.enemies) {
        if (enemy.hp <= 0) continue;
        const dx = b.x - enemy.x;
        const dy = b.y - enemy.y;
        const r = b.radius + enemy.radius;
        if (dx * dx + dy * dy < r * r) {
          b.y = -9999;
          if (damageEnemy(enemy, 1)) enemy.hp = 0;
          break;
        }
      }
    }
    state.enemies = state.enemies.filter((e) => e.hp > 0);
    state.bullets = state.bullets.filter((b) => b.y > -100);
    // Enemy bullets vs player: graze pays, a hit costs a life.
    if (!state.over && p.invulnerable <= 0) {
      for (const b of state.enemyBullets) {
        const dx = b.x - p.x;
        const dy = b.y - p.y;
        const dist = Math.hypot(dx, dy);
        if (dist < b.radius + p.radius) {
          b.y = FIELD.height + 999;
          events |= hitPlayer();
          break;
        }
        if (!b.grazed && dist < p.radius + 46) {
          b.grazed = true;
          addScore(COMBO.graze);
          state.comboTimer = COMBO.window;
        }
      }
      state.enemyBullets = state.enemyBullets.filter((b) => b.y < FIELD.height + 100);
    }
    // Enemies ramming the ship.
    if (!state.over && p.invulnerable <= 0) {
      for (const enemy of state.enemies) {
        const dx = enemy.x - p.x;
        const dy = enemy.y - p.y;
        const r = enemy.radius + p.radius - 2;
        if (dx * dx + dy * dy < r * r) {
          enemy.hp = 0;
          burst(enemy.x, enemy.y, enemyColor(enemy.kind), 14, 260);
          events |= hitPlayer();
          break;
        }
      }
      state.enemies = state.enemies.filter((e) => e.hp > 0);
    }
    // Power-ups drift down and are collected on touch.
    for (const u of state.powerups) {
      u.y += POWERUP.fallSpeed * dt;
      u.age += dt;
      if (!state.over && Math.hypot(u.x - p.x, u.y - p.y) < u.radius + p.radius + 6) {
        u.y = FIELD.height + 999;
        applyPowerup(u.kind);
        events |= EVENT_POWERUP;
      }
    }
    state.powerups = state.powerups.filter((u) => u.y < FIELD.height + 40);
    return events;
  }

  function updateParticles(dt) {
    for (const pt of state.particles) {
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= 0.98;
      pt.vy *= 0.98;
      pt.life -= dt;
    }
    state.particles = state.particles.filter((pt) => pt.life > 0);
    for (const star of state.stars) {
      star.y += star.speed * dt;
      star.phase += dt * 2;
      if (star.y > FIELD.height) {
        star.y = -2;
        star.x = random() * FIELD.width;
      }
    }
  }

  function updateWave(dt) {
    if (!state.waveActive) return 0;
    state.spawnTimer += dt;
    while (state.spawnQueue.length > 0 && state.spawnQueue[0].at <= state.spawnTimer) {
      const next = state.spawnQueue.shift();
      spawnEnemy(next.kind, next.x);
    }
    if (state.spawnQueue.length === 0 && state.enemies.length === 0 && !state.over) {
      const bonus = 100 * state.wave;
      state.score += bonus;
      state.message = `WAVE ${state.wave} CLEAR  +${bonus}`;
      state.messageTimer = 2.0;
      state.wave += 1;
      buildWave(state.wave);
      return EVENT_WAVE;
    }
    return 0;
  }

  function updateTimers(dt) {
    state.time += dt;
    state.elapsed += dt;
    if (state.comboTimer > 0) {
      state.comboTimer -= dt;
      if (state.comboTimer <= 0) {
        state.combo = 0;
        state.multiplier = 1;
      }
    }
    if (state.messageTimer > 0) state.messageTimer -= dt;
    if (state.flash > 0) state.flash -= dt;
    if (state.shake > 0) state.shake -= dt;
  }

  const world = {
    state,
    reset() {
      state.score = 0;
      state.lives = LIVES;
      state.bombs = START_BOMBS;
      state.wave = 1;
      state.combo = 0;
      state.comboTimer = 0;
      state.multiplier = 1;
      state.time = 0;
      state.elapsed = 0;
      state.player = freshPlayer();
      state.enemies = [];
      state.bullets = [];
      state.enemyBullets = [];
      state.powerups = [];
      state.particles = [];
      state.message = 'WAVE 1 — GOOD HUNTING';
      state.messageTimer = 2.0;
      state.flash = 0;
      state.shake = 0;
      state.over = false;
      buildWave(1);
    },
    /** A bomb wipes the sky: every enemy bullet gone, every enemy hurt. */
    fireBomb() {
      if (state.bombs <= 0 || state.over) return false;
      state.bombs -= 1;
      state.flash = 0.25;
      state.enemyBullets = [];
      for (const enemy of state.enemies) {
        damageEnemy(enemy, 3);
        burst(enemy.x, enemy.y, '#ffffff', 6, 160);
      }
      state.enemies = state.enemies.filter((e) => e.hp > 0);
      return true;
    },
    /** One fixed step. `input` is {x, y, mouse}; `attract` runs the title-screen demo. */
    step(dt, input, attract) {
      updateTimers(dt);
      updateParticles(dt);
      if (attract) {
        if (random() < dt * 1.2 && state.enemies.length < 7) {
          spawnEnemy(randomPick(random, ['drifter', 'weaver', 'drifter']), 60 + random() * (FIELD.width - 120));
        }
        for (const enemy of state.enemies) {
          enemy.age += dt;
          enemy.y += enemy.speed * 0.6 * dt;
          enemy.x = enemy.baseX + Math.sin(enemy.age * 1.4) * enemy.sway;
        }
        state.enemies = state.enemies.filter((e) => e.y < FIELD.height + 60);
        return 0;
      }
      if (state.over) return 0;
      updatePlayer(dt, input);
      updateEnemies(dt);
      updateBullets(dt);
      let events = collide(dt);
      events |= updateWave(dt);
      return events;
    },
  };

  world.reset();
  return world;
}
