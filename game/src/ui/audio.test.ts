import { beforeAll, describe, expect, it, vi } from 'vitest';

/** 假的 Web Audio：只記錄建立了幾個發聲器 */
let oscStarted = 0;
class FakeParam {
  value = 0;
  setValueAtTime() {}
  exponentialRampToValueAtTime() {}
  setTargetAtTime() {}
}
class FakeNode {
  gain = new FakeParam();
  frequency = new FakeParam();
  type = '';
  buffer: unknown = null;
  connect(n: unknown) {
    return n;
  }
  start() {
    oscStarted++;
  }
  stop() {}
}
class FakeContext {
  currentTime = 0;
  sampleRate = 8000;
  state = 'running';
  destination = new FakeNode();
  createGain = () => new FakeNode();
  createOscillator = () => new FakeNode();
  createBiquadFilter = () => new FakeNode();
  createBufferSource = () => new FakeNode();
  createDynamicsCompressor = () => new FakeNode();
  createBuffer = (_c: number, len: number) => ({ getChannelData: () => new Float32Array(len) });
  resume = async () => {};
  suspend = async () => {};
}

const listeners: Record<string, ((e: unknown) => void)[]> = {};
const fakeTarget = {
  addEventListener: (t: string, f: (e: unknown) => void) => (listeners[t] ??= []).push(f),
  removeEventListener: () => {},
};

let audio: typeof import('./audio');

beforeAll(async () => {
  vi.useFakeTimers();
  Object.assign(globalThis, { AudioContext: FakeContext, window: fakeTarget, document: { ...fakeTarget, hidden: false } });
  const store = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', {
    value: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) },
    configurable: true,
  });
  audio = await import('./audio');
  audio.installAudio();
  listeners.pointerdown?.forEach((f) => f({})); // 模擬第一次點擊
});

describe('音效與音樂', () => {
  it('音名換算正確', () => {
    expect(audio.noteFreq('A4')).toBeCloseTo(440);
    expect(audio.noteFreq('C4')).toBeCloseTo(261.63, 1);
    expect(audio.noteFreq('Bb2')).toBeCloseTo(116.54, 1);
  });

  it('每首曲子的音符、節奏格都寫對', () => {
    for (const [name, t] of Object.entries(audio.TRACKS)) {
      for (const chord of t.chords) for (const n of chord) expect(() => audio.noteFreq(n), name).not.toThrow();
      if (t.melody) {
        const tokens = t.melody.notes.split(/\s+/);
        expect(tokens.length, `${name} 旋律長度要等於 小節數×8`).toBe(t.chords.length * 8);
        for (const tok of tokens) if (tok !== '-' && tok !== '.') expect(() => audio.noteFreq(tok), `${name}：${tok}`).not.toThrow();
      }
      if (t.arp) expect(t.arp.pattern, name).toHaveLength(16);
      if (t.bass) expect(t.bass.pattern, name).toHaveLength(16);
      if (t.drums) expect(t.drums, name).toHaveLength(16);
    }
  });

  it('每個音效都播得出來', () => {
    const sfx = ['click', 'select', 'card', 'hit', 'kill', 'hurt', 'heal', 'block', 'turn', 'win', 'lose', 'flip', 'rare', 'epic', 'legendary', 'give', 'blip', 'memory', 'pop', 'thud', 'waver', 'alarm', 'shoot', 'levelup', 'boss', 'glitch'] as const;
    for (const s of sfx) {
      const before = oscStarted;
      expect(() => audio.play(s), s).not.toThrow();
      expect(oscStarted, s).toBeGreaterThan(before);
    }
  });

  it('背景音樂會排程音符，關掉音樂就停', () => {
    for (const track of Object.keys(audio.TRACKS) as (keyof typeof audio.TRACKS)[]) {
      audio.setMusic(track);
      const before = oscStarted;
      vi.advanceTimersByTime(100);
      expect(oscStarted, track).toBeGreaterThan(before);
    }
    audio.setAudioSettings({ music: 0 });
    const before = oscStarted;
    vi.advanceTimersByTime(200);
    expect(oscStarted).toBe(before);
    expect(audio.loadAudioSettings().music).toBe(0);
  });

  it('關掉音效就不出聲', () => {
    audio.setAudioSettings({ sfx: 0 });
    const before = oscStarted;
    audio.play('legendary');
    expect(oscStarted).toBe(before);
  });
});
