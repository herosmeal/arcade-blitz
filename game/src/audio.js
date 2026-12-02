// Synthesized sound, no audio files: a tiny WebAudio kit — laser blips, explosions,
// power-up arpeggios, a wave-clear chime and a game-over descent. The context is created
// on the first user gesture, so the game stays silent (and error-free) until then.

export function createAudio() {
  let ctx = null;
  let master = null;
  let muted = false;

  function ensure() {
    if (ctx !== null) return true;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return false;
      ctx = new AudioContext();
      master = ctx.createGain();
      master.gain.value = 0.16;
      master.connect(ctx.destination);
      return true;
    } catch {
      return false;
    }
  }

  function tone(freq, duration, type, slideTo, volume) {
    if (!ensure() || muted || ctx.state === 'suspended') return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo !== undefined) osc.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), now + duration);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(master);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function noise(duration, volume, lowpass) {
    if (!ensure() || muted || ctx.state === 'suspended') return;
    const now = ctx.currentTime;
    const length = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowpass;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(now);
  }

  return {
    /** Call from any user gesture so the browser unlocks sound. */
    unlock() {
      if (ensure() && ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    laser() { tone(880, 0.09, 'square', 220, 0.25); },
    enemyShot() { tone(300, 0.12, 'sawtooth', 140, 0.12); },
    explosion(big) {
      noise(big ? 0.5 : 0.25, big ? 0.5 : 0.3, big ? 900 : 1600);
      tone(big ? 160 : 220, 0.3, 'sine', 40, 0.4);
    },
    powerup() {
      tone(523, 0.1, 'triangle', undefined, 0.3);
      setTimeout(() => tone(659, 0.1, 'triangle', undefined, 0.3), 70);
      setTimeout(() => tone(784, 0.16, 'triangle', undefined, 0.3), 140);
    },
    waveClear() {
      tone(392, 0.12, 'triangle', undefined, 0.3);
      setTimeout(() => tone(523, 0.12, 'triangle', undefined, 0.3), 90);
      setTimeout(() => tone(659, 0.2, 'triangle', undefined, 0.3), 180);
    },
    bomb() {
      noise(0.6, 0.5, 700);
      tone(90, 0.5, 'sine', 30, 0.5);
    },
    gameOver() {
      const notes = [392, 330, 262, 196];
      notes.forEach((freq, i) => setTimeout(() => tone(freq, 0.35, 'triangle', undefined, 0.35), i * 220));
    },
  };
}
