// The screenshot scenes behind ?shot=title|play|surge|end. Each one plays the real rules
// forward from a fresh world for a fixed number of steps, steered by a simple autopilot,
// so the frame is what a short game really looks like and the same seed always gives the
// same frame. The play pilot dodges and chases; the end pilot is reckless, so it is caught
// out once the waves speed up, as a hurried player is.

import { FIELD, STEP } from './config.js';
import { EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const TITLE_SECONDS = 5;
const PLAY_SECONDS = 24;
const SURGE_SECONDS = 36;
const END_LIMIT_SECONDS = 600;

/** The pilot steers toward the lowest enemy and steps aside from incoming fire and from
 * chargers lining up a dive. A bullet is dodged by where it will be, not where it is.
 * Exported so a headless harness can play the same game the screenshots stage. */
export function shotPilot(state) {
  const p = state.player;
  for (const b of state.enemyBullets) {
    if (b.vy <= 0 || b.y > p.y) continue;
    const t = (p.y - b.y) / b.vy;
    if (t > 1.2) continue;
    const atX = b.x + b.vx * t;
    if (Math.abs(atX - p.x) < 62) {
      return { x: atX > p.x ? -1 : 1, y: 0, mouse: null };
    }
  }
  for (const enemy of state.enemies) {
    if (enemy.kind === 'charger' && enemy.dive >= 1 && enemy.y < p.y && Math.abs(enemy.x - p.x) < 80) {
      return { x: enemy.x > p.x ? -1 : 1, y: 0, mouse: null };
    }
  }
  let target = null;
  for (const enemy of state.enemies) {
    if (enemy.kind === 'charger' && enemy.dive >= 1) continue;
    // An enemy closing on the ship is a rammer, not a target: step aside.
    if (enemy.y > p.y - 220 && Math.abs(enemy.x - p.x) < 90) {
      return { x: enemy.x > p.x ? -1 : 1, y: 0, mouse: null };
    }
    if (enemy.y < 480 && (target === null || enemy.y > target.y)) target = enemy;
  }
  if (target === null) return { x: 0, y: 0, mouse: null };
  const dx = target.x - p.x;
  const dy = 580 - p.y;
  return {
    x: dx > 14 ? 1 : dx < -14 ? -1 : 0,
    y: dy > 14 ? 1 : dy < -14 ? -1 : 0,
    mouse: null,
  };
}

/** The reckless pilot chases kills and never dodges: it always dies in the end. */
function recklessPilot(state) {
  const p = state.player;
  let target = null;
  for (const enemy of state.enemies) {
    if (target === null || enemy.y > target.y) target = enemy;
  }
  if (target === null) return { x: 0, y: 0, mouse: null };
  const dx = target.x - p.x;
  return { x: dx > 10 ? 1 : dx < -10 ? -1 : 0, y: 0, mouse: null };
}

/**
 * Set `world` to the named scene (title, play, surge or end; any other name is title) and
 * return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'surge' && name !== 'end') {
    for (let index = 0; index < TITLE_SECONDS / STEP; index += 1) {
      world.step(STEP, { x: 0, y: 0, mouse: null }, true);
    }
    return { screen: SCREEN_TITLE, best: 0 };
  }
  const limit = name === 'end' ? END_LIMIT_SECONDS : name === 'surge' ? SURGE_SECONDS : PLAY_SECONDS;
  const pilot = name === 'end' ? recklessPilot : shotPilot;
  for (let index = 0; index < limit / STEP; index += 1) {
    if (world.step(STEP, pilot(world.state), false) & EVENT_OVER) break;
  }
  const over = world.state.lives === 0;
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
}
