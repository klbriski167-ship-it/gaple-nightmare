import { beforeEach, describe, expect, it, vi } from 'vitest';

type Started = string[];

/** AudioContext tiruan: hanya mencatat node yang di-`start`. */
function fakeAudioContext(started: Started): new () => unknown {
  const param = { value: 0, setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() };
  const node = (kind: string) => ({
    connect: (dest: unknown) => dest,
    start: () => started.push(kind),
    stop: vi.fn(),
    frequency: param,
    gain: param,
    Q: param,
    type: '',
    buffer: null as unknown,
  });
  return class {
    state = 'running';
    sampleRate = 8000;
    currentTime = 0;
    destination = {};
    resume = vi.fn().mockResolvedValue(undefined);
    createBuffer = (_channels: number, length: number) => ({ getChannelData: () => new Float32Array(length) });
    createBufferSource = () => node('noise');
    createBiquadFilter = () => node('filter');
    createOscillator = () => node('osc');
    createGain = () => node('gain');
  };
}

describe('efek suara', () => {
  const started: Started = [];
  const g = globalThis as unknown as { AudioContext?: unknown };

  beforeEach(() => {
    vi.resetModules();
    started.length = 0;
    g.AudioContext = fakeAudioContext(started);
  });

  it('kartu yang dimainkan membunyikan klik dan dentang', async () => {
    const { playTileSound } = await import('../src/lib/sound');
    playTileSound();
    expect(started).toEqual(['noise', 'osc']);
  });

  it('kartu yang tidak bisa dimainkan hanya membunyikan dentang redam', async () => {
    const { playBlockedSound } = await import('../src/lib/sound');
    playBlockedSound();
    expect(started).toEqual(['osc']);
  });

  it('tidak ada bunyi saat suara dimatikan', async () => {
    const { playTileSound, setSoundEnabled } = await import('../src/lib/sound');
    setSoundEnabled(false);
    playTileSound();
    expect(started).toEqual([]);
  });

  it('aman dijalankan bila browser tidak mendukung Web Audio', async () => {
    delete g.AudioContext;
    const { playTileSound, unlockAudio } = await import('../src/lib/sound');
    expect(() => {
      unlockAudio();
      playTileSound();
    }).not.toThrow();
    expect(started).toEqual([]);
  });
});
