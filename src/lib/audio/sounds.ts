'use client';

let audioCtx: AudioContext | null = null;
let soundMuted = false;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined' || soundMuted) return null;
  if (!audioCtx) {
    const AudioCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtor) return null;
    audioCtx = new AudioCtor();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume();
  }
  return audioCtx;
}

export function setSoundMuted(muted: boolean): void {
  soundMuted = muted;
}

export function isSoundMuted(): boolean {
  return soundMuted;
}

function playTone(
  frequency: number,
  durationMs: number,
  type: OscillatorType = 'triangle',
  volume = 0.14,
  delayMs = 0
): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime + delayMs / 1000;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(frequency, now);

  gain.gain.setValueAtTime(0.001, now);
  gain.gain.exponentialRampToValueAtTime(volume, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationMs / 1000);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + durationMs / 1000 + 0.02);
}

export function playCardSnapSound(): void {
  playTone(320, 70, 'triangle', 0.12);
  playTone(180, 55, 'sine', 0.09, 15);
}

export function playDealCardSound(delayMs = 0): void {
  playTone(460, 42, 'triangle', 0.08, delayMs);
  playTone(240, 35, 'sine', 0.06, delayMs + 10);
}

export function playCaidaSound(points: number): void {
  // Golpe seco y fanfarria escalada según el valor de la caída (1..8+)
  playTone(130, 140, 'sawtooth', 0.16);
  const baseFreq = points >= 4 ? 523.25 : points === 3 ? 440 : points === 2 ? 392 : 349.23;
  playTone(baseFreq, 170, 'triangle', 0.16, 40);
  playTone(baseFreq * 1.25, 220, 'triangle', 0.16, 120);
  if (points >= 4) {
    playTone(baseFreq * 1.5, 320, 'triangle', 0.18, 210);
  }
}

export function playLimpiaSound(): void {
  playTone(523.25, 130, 'sine', 0.14, 0);
  playTone(659.25, 130, 'sine', 0.14, 90);
  playTone(783.99, 160, 'sine', 0.16, 180);
  playTone(1046.5, 280, 'triangle', 0.18, 270);
}

export function playCantoSound(): void {
  playTone(440, 110, 'triangle', 0.14, 0);
  playTone(554.37, 180, 'triangle', 0.16, 85);
}

export function playPiedraClickSound(): void {
  playTone(980, 45, 'sine', 0.11, 0);
  playTone(720, 50, 'triangle', 0.09, 30);
}
