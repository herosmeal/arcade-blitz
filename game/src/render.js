// The painter: one canvas, one logical 1280x720 field scaled to the window. It draws the
// starfield, the ship, four enemy kinds, bullets, power-ups and particles, the HUD (score
// at the top, ships in a corner, the wave number) and the title, pause and game-over
// screens. It reads state only — it never changes it.

import { FIELD, PALETTE, FONT } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const ENEMY_COLOR = { drifter: '#ff5d8f', weaver: '#b388ff', charger: '#ff9f1c', elite: '#f72585' };

function pad(n, width) {
  return String(n).padStart(width, '0');
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = FIELD.width * dpr;
  canvas.height = FIELD.height * dpr;
  ctx.scale(dpr, dpr);

  function drawBackground(state) {
    const g = ctx.createLinearGradient(0, 0, 0, FIELD.height);
    g.addColorStop(0, PALETTE.backdrop);
    g.addColorStop(0.55, PALETTE.nebula1);
    g.addColorStop(1, PALETTE.nebula2);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    // Two soft nebula glows, fixed in place.
    ctx.save();
    ctx.globalAlpha = 0.11;
    ctx.fillStyle = '#7b2ff7';
    ctx.beginPath(); ctx.arc(220, 180, 130, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#0affef';
    ctx.beginPath(); ctx.arc(1080, 520, 120, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    // Faint grid.
    ctx.strokeStyle = PALETTE.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x <= FIELD.width; x += 80) { ctx.moveTo(x, 0); ctx.lineTo(x, FIELD.height); }
    for (let y = 0; y <= FIELD.height; y += 80) { ctx.moveTo(0, y); ctx.lineTo(FIELD.width, y); }
    ctx.stroke();
    // Stars, twinkling on their seeded phase.
    for (const star of state.stars) {
      ctx.globalAlpha = 0.35 + 0.65 * Math.abs(Math.sin(star.phase));
      ctx.fillStyle = '#dfe8ff';
      ctx.fillRect(star.x, star.y, star.size, star.size);
    }
    ctx.globalAlpha = 1;
  }

  function drawShip(x, y, radius, invulnerable, shield, thrust) {
    ctx.save();
    ctx.translate(x, y);
    if (invulnerable > 0 && Math.floor(invulnerable * 12) % 2 === 0) ctx.globalAlpha = 0.35;
    ctx.shadowColor = PALETTE.player;
    ctx.shadowBlur = 18;
    if (thrust) {
      ctx.fillStyle = '#ff9f1c';
      ctx.beginPath();
      ctx.moveTo(-6, radius * 0.7);
      ctx.lineTo(0, radius + 14 + Math.random() * 6);
      ctx.lineTo(6, radius * 0.7);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = PALETTE.player;
    ctx.beginPath();
    ctx.moveTo(0, -radius - 6);
    ctx.lineTo(radius * 0.85, radius * 0.8);
    ctx.lineTo(0, radius * 0.35);
    ctx.lineTo(-radius * 0.85, radius * 0.8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.playerCore;
    ctx.beginPath();
    ctx.moveTo(0, -radius * 0.4);
    ctx.lineTo(radius * 0.35, radius * 0.45);
    ctx.lineTo(-radius * 0.35, radius * 0.45);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    if (shield) {
      ctx.save();
      ctx.strokeStyle = '#4cc9f0';
      ctx.lineWidth = 2;
      ctx.globalAlpha = 0.8;
      ctx.beginPath();
      ctx.arc(x, y, radius + 12, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawEnemy(enemy) {
    const color = ENEMY_COLOR[enemy.kind];
    ctx.save();
    ctx.translate(enemy.x, enemy.y);
    ctx.shadowColor = color;
    ctx.shadowBlur = 14;
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    const r = enemy.radius;
    if (enemy.kind === 'drifter') {
      ctx.beginPath();
      ctx.moveTo(0, r); ctx.lineTo(r, 0); ctx.lineTo(0, -r); ctx.lineTo(-r, 0);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(0, 0, r * 0.25, 0, Math.PI * 2); ctx.fill();
    } else if (enemy.kind === 'weaver') {
      ctx.rotate(Math.sin(enemy.age * 3) * 0.4);
      ctx.beginPath();
      ctx.moveTo(0, r); ctx.lineTo(r * 0.9, -r * 0.7); ctx.lineTo(-r * 0.9, -r * 0.7);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#1a1033';
      ctx.beginPath(); ctx.arc(0, -r * 0.1, r * 0.3, 0, Math.PI * 2); ctx.fill();
    } else if (enemy.kind === 'charger') {
      ctx.rotate(enemy.dive === 2 ? Math.atan2(enemy.diveY, enemy.diveX) + Math.PI / 2 : 0);
      ctx.beginPath();
      ctx.moveTo(0, r); ctx.lineTo(r, -r * 0.5); ctx.lineTo(0, -r * 0.2); ctx.lineTo(-r, -r * 0.5);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#fff3d6';
      ctx.beginPath(); ctx.arc(0, r * 0.3, r * 0.22, 0, Math.PI * 2); ctx.fill();
    } else {
      // Elite: a hexagon with a pulsing core and a health ring.
      ctx.beginPath();
      for (let i = 0; i < 6; i += 1) {
        const a = (i / 6) * Math.PI * 2 + enemy.age * 0.5;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(0, 0, r * 0.3 + Math.sin(enemy.age * 6) * 2, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.globalAlpha = 0.7;
      ctx.beginPath(); ctx.arc(0, 0, r + 6, 0, Math.PI * 2 * (enemy.hp / 8)); ctx.stroke();
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  function drawBullets(state) {
    ctx.save();
    ctx.shadowColor = PALETTE.bullet;
    ctx.shadowBlur = 8;
    ctx.fillStyle = PALETTE.bullet;
    for (const b of state.bullets) {
      ctx.fillRect(b.x - 2, b.y - 10, 4, 16);
    }
    ctx.shadowColor = PALETTE.enemyBullet;
    ctx.fillStyle = PALETTE.enemyBullet;
    for (const b of state.enemyBullets) {
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawPowerups(state) {
    for (const u of state.powerups) {
      const color = { spread: '#ff9f1c', rapid: '#2ec4b6', shield: '#4cc9f0', bomb: '#f72585' }[u.kind];
      ctx.save();
      ctx.translate(u.x, u.y + Math.sin(u.age * 4) * 3);
      ctx.shadowColor = color;
      ctx.shadowBlur = 12;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(0, 0, u.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0b0b1a';
      ctx.font = `bold 11px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(u.kind === 'spread' ? 'S' : u.kind === 'rapid' ? 'R' : u.kind === 'shield' ? 'H' : 'B', 0, 1);
      ctx.restore();
    }
  }

  function drawParticles(state) {
    for (const pt of state.particles) {
      ctx.globalAlpha = Math.max(0, pt.life / pt.max);
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
    }
    ctx.globalAlpha = 1;
  }

  function drawHud(state, best) {
    // Score, dead centre at the top.
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 13px ${FONT}`;
    ctx.fillText('SCORE', FIELD.width / 2, 30);
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `bold 34px ${FONT}`;
    ctx.fillText(String(state.score).padStart(6, '0'), FIELD.width / 2, 64);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 12px ${FONT}`;
    ctx.fillText(`BEST ${Math.max(best, state.score)}`, FIELD.width / 2, 84);
    // Combo meter under the score while it lives.
    if (state.multiplier > 1) {
      ctx.fillStyle = PALETTE.player;
      ctx.font = `bold 16px ${FONT}`;
      ctx.fillText(`COMBO x${state.multiplier}`, FIELD.width / 2, 110);
      ctx.fillStyle = '#24304a';
      ctx.fillRect(FIELD.width / 2 - 50, 118, 100, 5);
      ctx.fillStyle = PALETTE.player;
      ctx.fillRect(FIELD.width / 2 - 50, 118, 100 * Math.max(0, state.comboTimer / 2.5), 5);
    }
    // Ships left, top-left corner.
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 13px ${FONT}`;
    ctx.fillText('SHIPS', 24, 30);
    for (let i = 0; i < state.lives; i += 1) {
      const x = 34 + i * 30;
      ctx.save();
      ctx.translate(x, 52);
      ctx.fillStyle = PALETTE.player;
      ctx.beginPath();
      ctx.moveTo(0, -10); ctx.lineTo(8, 8); ctx.lineTo(0, 4); ctx.lineTo(-8, 8);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    // Wave number, top-right corner.
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 13px ${FONT}`;
    ctx.fillText('WAVE', FIELD.width - 24, 30);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 34px ${FONT}`;
    ctx.fillText(pad(state.wave, 2), FIELD.width - 24, 64);
    // Bombs, bottom-left.
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 13px ${FONT}`;
    ctx.fillText('BOMBS  [SPACE]', 24, FIELD.height - 44);
    for (let i = 0; i < state.bombs; i += 1) {
      ctx.fillStyle = PALETTE.danger;
      ctx.beginPath();
      ctx.arc(32 + i * 26, FIELD.height - 24, 8, 0, Math.PI * 2);
      ctx.fill();
    }
    // Centre banner messages (wave clear, power-up, shield down).
    if (state.messageTimer > 0 && state.message) {
      ctx.globalAlpha = Math.min(1, state.messageTimer);
      ctx.textAlign = 'center';
      ctx.fillStyle = PALETTE.gold;
      ctx.font = `bold 26px ${FONT}`;
      ctx.fillText(state.message, FIELD.width / 2, 150);
      ctx.globalAlpha = 1;
    }
  }

  function drawTitle(state, best) {
    ctx.fillStyle = 'rgba(5, 5, 16, 0.55)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.player;
    ctx.shadowColor = PALETTE.player;
    ctx.shadowBlur = 26;
    ctx.font = `bold 92px ${FONT}`;
    ctx.fillText('NEON VOID', FIELD.width / 2, 250);
    ctx.shadowBlur = 0;
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `600 22px ${FONT}`;
    ctx.fillText('A FAST NEON SPACE SHOOTER', FIELD.width / 2, 292);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `17px ${FONT}`;
    ctx.fillText('Arrows / WASD or mouse — steer. Your cannon fires on its own.', FIELD.width / 2, 350);
    ctx.fillText('Space — bomb.  P — pause.  M — mute.', FIELD.width / 2, 378);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `15px ${FONT}`;
    ctx.fillText('Chain kills to raise your combo multiplier. Graze enemy fire for bonus points.', FIELD.width / 2, 414);
    ctx.fillText('Catch S for spread shot, R for rapid fire, H for a shield, B for a bomb.', FIELD.width / 2, 440);
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `bold 24px ${FONT}`;
    const blink = Math.floor(state.time * 2) % 2 === 0;
    if (blink) ctx.fillText('PRESS SPACE OR CLICK TO START', FIELD.width / 2, 510);
    if (best > 0) {
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `600 16px ${FONT}`;
      ctx.fillText(`BEST SCORE ${best}`, FIELD.width / 2, 560);
    }
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(5, 5, 16, 0.7)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 56px ${FONT}`;
    ctx.fillText('PAUSED', FIELD.width / 2, 350);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `18px ${FONT}`;
    ctx.fillText('Press P or Space to keep playing', FIELD.width / 2, 396);
  }

  function drawOver(state, best) {
    ctx.fillStyle = 'rgba(5, 5, 16, 0.72)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.danger;
    ctx.shadowColor = PALETTE.danger;
    ctx.shadowBlur = 24;
    ctx.font = `bold 76px ${FONT}`;
    ctx.fillText('GAME OVER', FIELD.width / 2, 250);
    ctx.shadowBlur = 0;
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 16px ${FONT}`;
    ctx.fillText('FINAL SCORE', FIELD.width / 2, 300);
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `bold 64px ${FONT}`;
    ctx.fillText(String(state.score).padStart(6, '0'), FIELD.width / 2, 372);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `20px ${FONT}`;
    ctx.fillText(`Reached wave ${state.wave}  ·  Best ${Math.max(best, state.score)}`, FIELD.width / 2, 420);
    if (state.score >= Math.max(best, state.score) && state.score > 0 && state.score > best) {
      ctx.fillStyle = PALETTE.player;
      ctx.font = `bold 20px ${FONT}`;
      ctx.fillText('NEW BEST!', FIELD.width / 2, 456);
    }
    const blink = Math.floor(state.time * 2) % 2 === 0;
    if (blink) {
      ctx.fillStyle = PALETTE.gold;
      ctx.font = `bold 22px ${FONT}`;
      ctx.fillText('PRESS SPACE TO PLAY AGAIN', FIELD.width / 2, 520);
    }
  }

  return {
    draw(state, screen, best) {
      ctx.save();
      if (state.shake > 0) {
        const mag = state.shake * 14;
        ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
      }
      drawBackground(state);
      drawParticles(state);
      if (screen !== SCREEN_TITLE) {
        for (const enemy of state.enemies) drawEnemy(enemy);
        drawBullets(state);
        drawPowerups(state);
        if (!state.over) drawShip(state.player.x, state.player.y, state.player.radius, state.player.invulnerable, state.player.shield, state.player.thrust);
      } else {
        for (const enemy of state.enemies) drawEnemy(enemy);
      }
      if (state.flash > 0) {
        ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(0.7, state.flash * 2.5)})`;
        ctx.fillRect(0, 0, FIELD.width, FIELD.height);
      }
      ctx.restore();
      if (screen === SCREEN_TITLE) drawTitle(state, best);
      else if (screen === SCREEN_PAUSED) { drawHud(state, best); drawPaused(); }
      else if (screen === SCREEN_OVER) { drawHud(state, best); drawOver(state, best); }
      else drawHud(state, best);
    },
  };
}
