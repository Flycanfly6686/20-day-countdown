/**
 * 音效與音樂：全部用 Web Audio 即時合成（8-bit 風格），不需要任何音檔。
 * 瀏覽器規定要等玩家第一次點擊／按鍵後才能出聲，所以第一次互動時才建立 AudioContext。
 * 在沒有 Web Audio 的環境（測試、SSR）全部安靜地什麼都不做。
 */

export type Sfx =
  | 'click'
  | 'select'
  | 'card'
  | 'hit'
  | 'kill'
  | 'hurt'
  | 'heal'
  | 'block'
  | 'turn'
  | 'win'
  | 'lose'
  | 'flip'
  | 'rare'
  | 'epic'
  | 'legendary'
  | 'give'
  | 'blip'
  | 'memory'
  | 'pop'
  | 'thud'
  | 'waver'
  | 'alarm'
  | 'shoot'
  | 'levelup'
  | 'boss'
  | 'glitch';

export type Track = 'menu' | 'office' | 'battle' | 'boss' | 'brawl' | 'memory' | 'ending';

// ---------- 設定 ----------

export interface AudioSettings {
  /** 0～1 */
  music: number;
  sfx: number;
}

const KEY = 'resign-countdown-20.audio';
const DEFAULTS: AudioSettings = { music: 0.6, sfx: 0.7 };

function store(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export function loadAudioSettings(): AudioSettings {
  try {
    const d = JSON.parse(store()?.getItem(KEY) ?? '{}');
    const clamp = (v: unknown, def: number) => (typeof v === 'number' && v >= 0 && v <= 1 ? v : def);
    return { music: clamp(d.music, DEFAULTS.music), sfx: clamp(d.sfx, DEFAULTS.sfx) };
  } catch {
    return { ...DEFAULTS };
  }
}

let settings = loadAudioSettings();
const listeners = new Set<(s: AudioSettings) => void>();

export function getAudioSettings(): AudioSettings {
  return settings;
}

export function setAudioSettings(patch: Partial<AudioSettings>) {
  settings = { ...settings, ...patch };
  try {
    store()?.setItem(KEY, JSON.stringify(settings));
  } catch {
    /* 存不了就算了 */
  }
  applyVolumes();
  if (settings.music === 0) stopSequencer();
  else if (currentTrack() && !playing) startSequencer();
  listeners.forEach((f) => f(settings));
}

export function onAudioSettings(f: (s: AudioSettings) => void): () => void {
  listeners.add(f);
  return () => listeners.delete(f);
}

// ---------- AudioContext ----------

let ctx: AudioContext | null = null;
let musicBus: GainNode | null = null;
let sfxBus: GainNode | null = null;
let noiseBuf: AudioBuffer | null = null;

const MUSIC_GAIN = 0.32;
const SFX_GAIN = 0.55;

function applyVolumes() {
  if (!ctx || !musicBus || !sfxBus) return;
  musicBus.gain.setTargetAtTime(settings.music * MUSIC_GAIN, ctx.currentTime, 0.05);
  sfxBus.gain.setTargetAtTime(settings.sfx * SFX_GAIN, ctx.currentTime, 0.02);
}

function ensureContext(): AudioContext | null {
  if (ctx) return ctx;
  const AC = (globalThis as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext }).AudioContext ??
    (globalThis as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  const master = ctx.createDynamicsCompressor();
  master.connect(ctx.destination);
  musicBus = ctx.createGain();
  sfxBus = ctx.createGain();
  musicBus.connect(master);
  sfxBus.connect(master);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = noiseBuf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  applyVolumes();
  return ctx;
}

let unlocked = false;

/** 掛在 App 上：第一次互動時解鎖音訊；切到背景時暫停 */
export function installAudio(): () => void {
  if (typeof window === 'undefined') return () => {};
  const unlock = () => {
    const c = ensureContext();
    if (!c) return;
    if (c.state === 'suspended') void c.resume();
    if (!unlocked) {
      unlocked = true;
      if (currentTrack()) startSequencer();
    }
  };
  // 所有按鈕都有「喀」一聲
  const onClick = (e: MouseEvent) => {
    const btn = (e.target as HTMLElement | null)?.closest?.('button');
    if (btn && !(btn as HTMLButtonElement).disabled) play('click');
  };
  const onVisible = () => {
    if (!ctx) return;
    if (document.hidden) void ctx.suspend();
    else void ctx.resume();
  };
  window.addEventListener('pointerdown', unlock, true);
  window.addEventListener('keydown', unlock, true);
  document.addEventListener('click', onClick, true);
  document.addEventListener('visibilitychange', onVisible);
  return () => {
    window.removeEventListener('pointerdown', unlock, true);
    window.removeEventListener('keydown', unlock, true);
    document.removeEventListener('click', onClick, true);
    document.removeEventListener('visibilitychange', onVisible);
  };
}

// ---------- 合成器 ----------

interface ToneOpts {
  freq: number;
  /** 滑音到這個頻率 */
  to?: number;
  dur: number;
  type?: OscillatorType;
  vol?: number;
  /** 相對現在延遲幾秒 */
  at?: number;
  bus?: GainNode | null;
  /** 絕對時間（音樂排程用） */
  when?: number;
}

function tone({ freq, to, dur, type = 'square', vol = 0.3, at = 0, bus = sfxBus, when }: ToneOpts) {
  if (!ctx || !bus) return;
  const t = when ?? ctx.currentTime + at;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(bus);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

function noise({ dur, vol = 0.3, at = 0, filter = 'highpass', freq = 4000, bus = sfxBus, when }: {
  dur: number;
  vol?: number;
  at?: number;
  filter?: BiquadFilterType;
  freq?: number;
  bus?: GainNode | null;
  when?: number;
}) {
  if (!ctx || !bus || !noiseBuf) return;
  const t = when ?? ctx.currentTime + at;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const f = ctx.createBiquadFilter();
  f.type = filter;
  f.frequency.value = freq;
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(bus);
  src.start(t, Math.random() * 0.5);
  src.stop(t + dur + 0.02);
}

const arp = (notes: number[], step: number, opts: Omit<ToneOpts, 'freq'>) =>
  notes.forEach((f, i) => tone({ ...opts, freq: f, at: (opts.at ?? 0) + i * step }));

// 音名 → 頻率
const SEMI: Record<string, number> = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11 };
export function noteFreq(name: string): number {
  const m = /^([A-G][#b]?)(\d)$/.exec(name);
  if (!m) throw new Error(`看不懂的音名：${name}`);
  const midi = SEMI[m[1]] + (Number(m[2]) + 1) * 12;
  return 440 * 2 ** ((midi - 69) / 12);
}
const N = noteFreq;

// ---------- 音效庫 ----------

/** 同一種音效太密集時跳過（例如大亂鬥的連發） */
const MIN_GAP: Partial<Record<Sfx, number>> = { shoot: 0.09, blip: 0.04, hit: 0.04, kill: 0.06, hurt: 0.15, click: 0.03, pop: 0.05 };
const lastPlayed: Partial<Record<Sfx, number>> = {};

const SOUNDS: Record<Sfx, () => void> = {
  click: () => tone({ freq: 1400, to: 900, dur: 0.035, vol: 0.12 }),
  select: () => tone({ freq: 660, to: 990, dur: 0.07, vol: 0.18 }),
  card: () => {
    noise({ dur: 0.09, vol: 0.25, filter: 'bandpass', freq: 2500 });
    tone({ freq: 300, to: 700, dur: 0.08, type: 'triangle', vol: 0.2 });
  },
  hit: () => {
    tone({ freq: 220, to: 80, dur: 0.09, vol: 0.3 });
    noise({ dur: 0.06, vol: 0.2, freq: 1500 });
  },
  kill: () => arp([N('C5'), N('E5'), N('G5'), N('C6')], 0.04, { dur: 0.08, vol: 0.18 }),
  hurt: () => {
    tone({ freq: 180, to: 60, dur: 0.22, type: 'sawtooth', vol: 0.3 });
    noise({ dur: 0.15, vol: 0.18, filter: 'lowpass', freq: 900 });
  },
  heal: () => arp([N('E5'), N('G5'), N('B5')], 0.05, { dur: 0.12, type: 'triangle', vol: 0.22 }),
  block: () => {
    tone({ freq: 900, to: 600, dur: 0.1, type: 'triangle', vol: 0.25 });
    noise({ dur: 0.05, vol: 0.12, freq: 6000 });
  },
  turn: () => arp([N('G4'), N('D5')], 0.07, { dur: 0.09, type: 'triangle', vol: 0.18 }),
  win: () => arp([N('C5'), N('E5'), N('G5'), N('C6'), N('E6')], 0.08, { dur: 0.2, vol: 0.2 }),
  lose: () => arp([N('G4'), N('Eb4'), N('C4'), N('G3')], 0.14, { dur: 0.3, type: 'triangle', vol: 0.28 }),
  flip: () => {
    noise({ dur: 0.07, vol: 0.2, filter: 'bandpass', freq: 3500 });
    tone({ freq: 500, to: 1000, dur: 0.06, type: 'triangle', vol: 0.12 });
  },
  rare: () => arp([N('A5'), N('E6')], 0.06, { dur: 0.14, type: 'triangle', vol: 0.22 }),
  epic: () => arp([N('D5'), N('F#5'), N('A5'), N('D6')], 0.06, { dur: 0.18, vol: 0.18 }),
  legendary: () => {
    arp([N('C5'), N('E5'), N('G5'), N('C6'), N('E6'), N('G6')], 0.06, { dur: 0.25, vol: 0.18 });
    arp([N('C4'), N('G4')], 0.18, { dur: 0.5, type: 'triangle', vol: 0.25 });
  },
  give: () => {
    tone({ freq: 400, to: 1200, dur: 0.25, type: 'triangle', vol: 0.22 });
    arp([N('E6'), N('A6')], 0.08, { dur: 0.12, vol: 0.1, at: 0.18 });
  },
  blip: () => tone({ freq: 620 + Math.random() * 80, dur: 0.03, vol: 0.06 }),
  memory: () => arp([N('E5'), N('B5'), N('G#5'), N('E6')], 0.12, { dur: 0.6, type: 'sine', vol: 0.2 }),
  pop: () => tone({ freq: 500, to: 1100, dur: 0.06, vol: 0.15 }),
  thud: () => {
    tone({ freq: 120, to: 40, dur: 0.2, type: 'sine', vol: 0.5 });
    noise({ dur: 0.12, vol: 0.2, filter: 'lowpass', freq: 600 });
  },
  waver: () => {
    tone({ freq: 440, to: 330, dur: 0.35, type: 'sine', vol: 0.22 });
    tone({ freq: 466, to: 349, dur: 0.35, type: 'sine', vol: 0.18 });
  },
  alarm: () => arp([N('A5'), N('A5')], 0.12, { dur: 0.08, vol: 0.18 }),
  shoot: () => tone({ freq: 1200, to: 500, dur: 0.05, vol: 0.05 }),
  levelup: () => arp([N('C5'), N('G5'), N('C6'), N('G6')], 0.06, { dur: 0.14, vol: 0.18 }),
  boss: () => {
    arp([N('D3'), N('D3'), N('Ab3')], 0.18, { dur: 0.3, type: 'sawtooth', vol: 0.25 });
    noise({ dur: 0.5, vol: 0.15, filter: 'lowpass', freq: 400, at: 0.4 });
  },
  glitch: () => {
    for (let i = 0; i < 6; i++) tone({ freq: 200 + Math.random() * 1600, dur: 0.04, vol: 0.12, at: i * 0.035 });
    noise({ dur: 0.2, vol: 0.12, filter: 'bandpass', freq: 1200 });
  },
};

export function play(name: Sfx) {
  if (!unlocked || settings.sfx === 0) return;
  const c = ensureContext();
  if (!c) return;
  const gap = MIN_GAP[name];
  if (gap && c.currentTime - (lastPlayed[name] ?? -1) < gap) return;
  lastPlayed[name] = c.currentTime;
  SOUNDS[name]();
}

// ---------- 音樂 ----------

interface TrackDef {
  bpm: number;
  /** 每小節一個和弦（音名） */
  chords: string[][];
  /** 琶音：16 格，數字＝和弦第幾個音，-1＝休息 */
  arp?: { pattern: number[]; wave: OscillatorType; vol: number; octave: number };
  /** 低音：16 格，x＝根音、o＝五度、.＝休息 */
  bass?: { pattern: string; wave: OscillatorType; vol: number };
  /** 鼓：16 格，k＝大鼓、s＝小鼓、h＝鈸 */
  drums?: string;
  /** 旋律：每個 token 是一個八分音符，-＝延長、.＝休息 */
  melody?: { notes: string; wave: OscillatorType; vol: number };
}

const AM = ['A3', 'C4', 'E4'];
const F = ['F3', 'A3', 'C4'];
const C = ['C4', 'E4', 'G4'];
const G = ['G3', 'B3', 'D4'];
const ARP_UP = [0, 1, 2, 1, 0, 1, 2, 1, 0, 1, 2, 1, 0, 1, 2, 1];

export const TRACKS: Record<Track, TrackDef> = {
  // 主畫面：有點懷舊
  menu: {
    bpm: 88,
    chords: [AM, F, C, G],
    arp: { pattern: ARP_UP, wave: 'triangle', vol: 0.12, octave: 1 },
    bass: { pattern: 'x.......x.......', wave: 'triangle', vol: 0.22 },
    melody: { notes: 'E5 - - - C5 - D5 E5 F5 - E5 - C5 - A4 - G4 - - - C5 - E5 - D5 - - - - - . .', wave: 'square', vol: 0.05 },
  },
  // 辦公室日常：輕快
  office: {
    bpm: 112,
    chords: [C, AM, F, G],
    arp: { pattern: [0, -1, 2, -1, 1, -1, 2, -1, 0, -1, 2, -1, 1, -1, 2, -1], wave: 'square', vol: 0.035, octave: 1 },
    bass: { pattern: 'x...o...x...o...', wave: 'triangle', vol: 0.22 },
    drums: 'k...h...s...h...',
    melody: { notes: 'G5 E5 - C5 D5 E5 - G5 A5 - G5 E5 - C5 D5 - F5 - E5 - D5 - C5 - D5 - B4 - G4 - . .', wave: 'square', vol: 0.05 },
  },
  // 一般戰鬥：A 小調、有推進感
  battle: {
    bpm: 140,
    chords: [AM, F, G, ['E3', 'G#3', 'B3']],
    bass: { pattern: 'x.x.x.x.x.x.o.x.', wave: 'square', vol: 0.07 },
    drums: 'k.h.s.h.k.k.s.h.',
    melody: { notes: 'A4 - C5 E5 A5 - G5 E5 F5 - E5 C5 A4 - C5 - D5 - B4 G4 D5 - E5 F5 E5 - - - G#4 - B4 -', wave: 'square', vol: 0.05 },
  },
  // 週五 Boss：D 小調、緊張
  boss: {
    bpm: 150,
    chords: [['D3', 'F3', 'A3'], ['Bb2', 'D3', 'F3'], ['C3', 'E3', 'G3'], ['A2', 'C#3', 'E3']],
    arp: { pattern: ARP_UP, wave: 'square', vol: 0.025, octave: 2 },
    bass: { pattern: 'xxo.xxo.xxo.x.o.', wave: 'square', vol: 0.07 },
    drums: 'k.hsk.hsk.hsk.ss',
    melody: { notes: 'D5 - - F5 E5 - D5 - Bb4 - - D5 C5 - Bb4 - C5 - E5 - G5 - E5 - C#5 - - - E5 - A5 -', wave: 'sawtooth', vol: 0.035 },
  },
  // 驗收大亂鬥：最快、最熱血
  brawl: {
    bpm: 164,
    chords: [['E3', 'G3', 'B3'], ['C3', 'E3', 'G3'], ['D3', 'F#3', 'A3'], ['B2', 'D#3', 'F#3']],
    bass: { pattern: 'x.x.x.x.x.x.x.x.', wave: 'square', vol: 0.07 },
    drums: 'k.h.s.hkk.h.s.h.',
    melody: { notes: 'E5 G5 B5 - A5 G5 E5 - C5 E5 G5 - F#5 E5 C5 - D5 F#5 A5 - G5 F#5 D5 - D#5 - F#5 - B5 - - -', wave: 'square', vol: 0.05 },
  },
  // 回憶：音樂盒
  memory: {
    bpm: 70,
    chords: [['F4', 'A4', 'C5'], ['C4', 'E4', 'G4'], ['D4', 'F4', 'A4'], ['Bb3', 'D4', 'F4']],
    arp: { pattern: ARP_UP, wave: 'triangle', vol: 0.09, octave: 1 },
    bass: { pattern: 'x...............', wave: 'sine', vol: 0.18 },
    melody: { notes: 'C6 - - - A5 - - - G5 - - - E5 - - - F5 - - - D5 - - - D5 - - - - - - -', wave: 'sine', vol: 0.09 },
  },
  // 結局：溫柔收尾
  ending: {
    bpm: 84,
    chords: [C, G, AM, F],
    arp: { pattern: ARP_UP, wave: 'triangle', vol: 0.1, octave: 1 },
    bass: { pattern: 'x.......o.......', wave: 'triangle', vol: 0.2 },
    melody: { notes: 'E5 - D5 - C5 - G4 - D5 - - - B4 - - - C5 - E5 - A5 - G5 - F5 - E5 - D5 - C5 -', wave: 'triangle', vol: 0.12 },
  },
};

let baseTrack: Track | null = null;
let overrideTrack: Track | null = null;
let playing: Track | null = null;
let timer: ReturnType<typeof setInterval> | null = null;
let stepIndex = 0;
let nextStepTime = 0;

const currentTrack = () => overrideTrack ?? baseTrack;

/** 設定目前畫面的背景音樂 */
export function setMusic(track: Track | null) {
  baseTrack = track;
  refreshMusic();
}

/** 暫時蓋過背景音樂（例如回憶片段）；傳 null 恢復 */
export function setMusicOverride(track: Track | null) {
  overrideTrack = track;
  refreshMusic();
}

function refreshMusic() {
  const want = currentTrack();
  if (want === playing) return;
  stopSequencer();
  if (want) startSequencer();
}

function stopSequencer() {
  if (timer) clearInterval(timer);
  timer = null;
  playing = null;
}

function startSequencer() {
  const track = currentTrack();
  if (!track || !unlocked || settings.music === 0) return;
  const c = ensureContext();
  if (!c) return;
  if (timer) clearInterval(timer);
  playing = track;
  stepIndex = 0;
  nextStepTime = c.currentTime + 0.08;
  timer = setInterval(schedule, 25);
}

function schedule() {
  if (!ctx || !playing) return;
  const def = TRACKS[playing];
  const stepDur = 60 / def.bpm / 4;
  while (nextStepTime < ctx.currentTime + 0.12) {
    playStep(def, stepIndex, nextStepTime, stepDur);
    stepIndex++;
    nextStepTime += stepDur;
  }
}

function playStep(def: TrackDef, s: number, when: number, stepDur: number) {
  const bars = def.chords.length;
  const chord = def.chords[Math.floor(s / 16) % bars].map(N);
  const i = s % 16;
  const bus = musicBus;

  if (def.arp) {
    const idx = def.arp.pattern[i];
    if (idx >= 0) tone({ freq: chord[idx % chord.length] * 2 ** def.arp.octave, dur: stepDur * 0.9, type: def.arp.wave, vol: def.arp.vol, bus, when });
  }
  if (def.bass) {
    const ch = def.bass.pattern[i];
    const f = ch === 'x' ? chord[0] / 2 : ch === 'o' ? chord[2] / 2 : 0;
    if (f) tone({ freq: f, dur: stepDur * 1.8, type: def.bass.wave, vol: def.bass.vol, bus, when });
  }
  if (def.drums) {
    const ch = def.drums[i];
    if (ch === 'k') tone({ freq: 150, to: 40, dur: 0.12, type: 'sine', vol: 0.5, bus, when });
    else if (ch === 's') noise({ dur: 0.1, vol: 0.18, filter: 'bandpass', freq: 1800, bus, when });
    else if (ch === 'h') noise({ dur: 0.03, vol: 0.08, filter: 'highpass', freq: 7000, bus, when });
  }
  if (def.melody && s % 2 === 0) {
    const tokens = def.melody.notes.split(/\s+/);
    const k = (s / 2) % tokens.length;
    const tok = tokens[k];
    if (tok !== '-' && tok !== '.') {
      let holds = 0;
      while (tokens[(k + 1 + holds) % tokens.length] === '-' && holds < tokens.length) holds++;
      tone({ freq: N(tok), dur: (1 + holds) * stepDur * 2 * 0.92, type: def.melody.wave, vol: def.melody.vol, bus, when });
    }
  }
}
