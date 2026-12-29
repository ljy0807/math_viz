/**
 * Zero-dependency Web Audio API procedural harmonic synthesizer.
 * Default OFF so silent environments & automated tests stay quiet.
 * Gracefully no-ops if AudioContext is unavailable or blocked.
 */
let enabled = false;
let audioCtx: AudioContext | null = null;
let lastChimeMs = 0;

// C-major pentatonic frequencies spanning 2 luminous octaves
const PENTATONIC = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0];

function ensureCtx(): AudioContext | null {
  if (!enabled || typeof window === 'undefined') return null;
  try {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    if (!audioCtx) audioCtx = new Ctor();
    if (audioCtx.state === 'suspended') {
      void audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  } catch {
    return null;
  }
}

export function isSoundEnabled(): boolean {
  return enabled;
}

export function setSoundEnabled(next: boolean): void {
  enabled = next;
  if (next) {
    ensureCtx();
    playScrubChime(0.6);
  }
}

export function playScrubChime(norm = 0.5): void {
  const nowMs = performance.now();
  if (nowMs - lastChimeMs < 70) return;
  lastChimeMs = nowMs;
  const ctx = ensureCtx();
  if (!ctx) return;
  try {
    const idx = Math.max(0, Math.min(PENTATONIC.length - 1, Math.round(norm * (PENTATONIC.length - 1))));
    const freq = PENTATONIC[idx];
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.045, ctx.currentTime + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.28);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.3);
  } catch {
    // Ignore autoplay/device failures cleanly
  }
}

export function playConvergenceChord(): void {
  const ctx = ensureCtx();
  if (!ctx) return;
  try {
    const freqs = [261.63, 392.0, 523.25, 659.25];
    freqs.forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t0 = ctx.currentTime + i * 0.045;
      osc.frequency.setValueAtTime(f, t0);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(0.025, t0 + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.95);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 1.0);
    });
  } catch {
    // Ignore cleanly
  }
}
