/**
 * Efek suara sintetis (Web Audio).
 *
 * Semua bunyi dibuat langsung di perangkat, tanpa berkas audio, sehingga
 * aplikasi tetap ringan dan berjalan penuh secara offline.
 */

type AudioCtor = typeof AudioContext;

interface AudioGlobal {
  AudioContext?: AudioCtor;
  webkitAudioContext?: AudioCtor;
  navigator?: { userActivation?: { hasBeenActive?: boolean } };
}

let ctx: AudioContext | null = null;
let enabled = true;

function getContext(): AudioContext | null {
  if (ctx) return ctx;
  const g = globalThis as unknown as AudioGlobal;
  // Browser hanya mengizinkan suara setelah ada sentuhan/klik dari pengguna.
  if (g.navigator?.userActivation && !g.navigator.userActivation.hasBeenActive) return null;
  const Ctor = g.AudioContext ?? g.webkitAudioContext;
  if (!Ctor) return null;
  try {
    ctx = new Ctor();
  } catch {
    return null;
  }
  return ctx;
}

/** Panggil dari penangan klik/sentuhan agar browser mengizinkan suara. */
export function unlockAudio(): void {
  const ac = getContext();
  if (ac && ac.state === 'suspended') void ac.resume().catch(() => undefined);
}

export function setSoundEnabled(on: boolean): void {
  enabled = on;
}

function noiseBuffer(ac: AudioContext, seconds: number, decay: number): AudioBuffer {
  const length = Math.max(1, Math.floor(ac.sampleRate * seconds));
  const buffer = ac.createBuffer(1, length, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ac.sampleRate * decay));
  }
  return buffer;
}

/** Bunyi kartu domino diletakkan di meja: "klik" gesekan + dentang bodi kartu. */
export function playTileSound(): void {
  if (!enabled) return;
  const ac = getContext();
  if (!ac) return;
  if (ac.state === 'suspended') void ac.resume().catch(() => undefined);
  const t = ac.currentTime;
  const pitch = 0.92 + Math.random() * 0.16;

  const noise = ac.createBufferSource();
  noise.buffer = noiseBuffer(ac, 0.09, 0.012);
  const band = ac.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.value = 2300 * pitch;
  band.Q.value = 1.3;
  const noiseGain = ac.createGain();
  noiseGain.gain.value = 0.55;
  noise.connect(band).connect(noiseGain).connect(ac.destination);
  noise.start(t);

  const body = ac.createOscillator();
  body.type = 'triangle';
  body.frequency.setValueAtTime(190 * pitch, t);
  body.frequency.exponentialRampToValueAtTime(85 * pitch, t + 0.07);
  const bodyGain = ac.createGain();
  bodyGain.gain.setValueAtTime(0.4, t);
  bodyGain.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
  body.connect(bodyGain).connect(ac.destination);
  body.start(t);
  body.stop(t + 0.1);
}

/** Bunyi redam saat kartu yang diketuk tidak bisa dimainkan. */
export function playBlockedSound(): void {
  if (!enabled) return;
  const ac = getContext();
  if (!ac) return;
  if (ac.state === 'suspended') void ac.resume().catch(() => undefined);
  const t = ac.currentTime;

  const body = ac.createOscillator();
  body.type = 'sine';
  body.frequency.setValueAtTime(120, t);
  body.frequency.exponentialRampToValueAtTime(70, t + 0.08);
  const bodyGain = ac.createGain();
  bodyGain.gain.setValueAtTime(0.22, t);
  bodyGain.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
  body.connect(bodyGain).connect(ac.destination);
  body.start(t);
  body.stop(t + 0.11);
}
