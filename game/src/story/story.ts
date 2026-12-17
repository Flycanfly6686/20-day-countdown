/**
 * 劇情引擎：劇本是一串指令，只有「say」會停下來等玩家點擊。
 * stageAt() 從頭套用指令，算出播到某一句時的畫面（所以存檔只要記第幾句）。
 */
import type { BgId, Light } from '../ui/backgrounds';
import { getMemory } from './memories';

export type CharId = 'ying' | 'bot' | 'wang' | 'shufu' | 'yage' | 'jing' | 'yujia' | 'fuli';
export type Pos = 'left' | 'center' | 'right';

export type Cmd =
  | { bg: BgId; light?: Light }
  | { show: CharId; at: Pos; face?: string }
  | { hide: CharId | 'all' }
  | { face: CharId; to: string }
  | { say: string; who?: CharId }
  | { emote: CharId; mark: string }
  | { shake: true }
  | { memory: string }
  | { lightsOff: true };

/** 展開後的內部指令（回憶會展開成多句） */
export type FlatCmd =
  | Exclude<Cmd, { memory: string } | { say: string; who?: CharId }>
  | { say: string; who?: CharId; style?: 'memory' }
  | { memStart: string }
  | { memEnd: true };

export interface Scene {
  id: string;
  cmds: Cmd[];
}

export interface CharDef {
  name: string;
  /** 表情 → 頭像 key（AVATARS） */
  faces: Record<string, string>;
  defaultFace: string;
}

export const CHARS: Record<CharId, CharDef> = {
  ying: { name: '小穎', faces: { normal: 'ying_normal', tired: 'ying_tired', broken: 'ying_broken', angry: 'ying_angry', smug: 'ying_smug', shock: 'ying_shock' }, defaultFace: 'normal' },
  bot: {
    name: '小桓',
    faces: { confident: 'bot_confident', thinking: 'bot_thinking', hallucinating: 'bot_hallucinating', crashed: 'bot_crashed' },
    defaultFace: 'confident',
  },
  wang: { name: '王老大', faces: { normal: 'wang', angry: 'wang_angry', smug: 'wang_smug', shock: 'wang_shock' }, defaultFace: 'normal' },
  shufu: { name: '兆大郎', faces: { normal: 'shufu', angry: 'shufu_angry', smug: 'shufu_smug', shock: 'shufu_shock' }, defaultFace: 'normal' },
  yage: { name: '野格', faces: { normal: 'yage', angry: 'yage_angry', smug: 'yage_smug', shock: 'yage_shock' }, defaultFace: 'normal' },
  jing: { name: '菁姐', faces: { normal: 'jing', angry: 'jing_angry', smug: 'jing_smug', shock: 'jing_shock' }, defaultFace: 'normal' },
  yujia: { name: '昱甲', faces: { normal: 'yujia', angry: 'yujia_angry', smug: 'yujia_smug', shock: 'yujia_shock' }, defaultFace: 'normal' },
  fuli: { name: '福利札', faces: { normal: 'fuli', angry: 'fuli_angry', smug: 'fuli_smug', shock: 'fuli_shock' }, defaultFace: 'normal' },
};

export function avatarKey(id: CharId, face?: string): string {
  const def = CHARS[id];
  return def.faces[face ?? def.defaultFace] ?? def.faces[def.defaultFace];
}

/** 把回憶指令展開成：開始 → 每一句 → 結束 */
export function flatten(cmds: Cmd[]): FlatCmd[] {
  const out: FlatCmd[] = [];
  for (const c of cmds) {
    if ('memory' in c) {
      const m = getMemory(c.memory);
      out.push({ memStart: m.id });
      for (const line of m.lines) out.push({ say: line, style: 'memory' });
      out.push({ memEnd: true });
    } else {
      out.push(c);
    }
  }
  return out;
}

/** 會停下來等點擊的指令位置 */
export function sayIndices(cmds: FlatCmd[]): number[] {
  const idx: number[] = [];
  cmds.forEach((c, i) => {
    if ('say' in c) idx.push(i);
  });
  return idx;
}

export interface Actor {
  id: CharId;
  at: Pos;
  face: string;
}

export interface Stage {
  bg: BgId;
  light: Light;
  actors: Actor[];
  /** 這一句的表情泡泡 */
  emotes: Partial<Record<CharId, string>>;
  /** 這一句要不要震動畫面 */
  shake: boolean;
  /** 正在回憶的道具 id */
  memory: string | null;
  lightsOff: boolean;
  line: { text: string; who?: CharId; style?: 'memory' } | null;
}

/** 套用 cmds[0..upTo]，算出畫面 */
export function stageAt(cmds: FlatCmd[], upTo: number): Stage {
  const s: Stage = { bg: 'desk', light: 'day', actors: [], emotes: {}, shake: false, memory: null, lightsOff: false, line: null };
  let pendingEmotes: Partial<Record<CharId, string>> = {};
  let pendingShake = false;
  for (let i = 0; i <= upTo && i < cmds.length; i++) {
    const c = cmds[i];
    if ('bg' in c) {
      s.bg = c.bg;
      s.light = c.light ?? 'day';
    } else if ('show' in c) {
      s.actors = s.actors.filter((a) => a.id !== c.show && a.at !== c.at);
      s.actors.push({ id: c.show, at: c.at, face: c.face ?? CHARS[c.show].defaultFace });
    } else if ('hide' in c) {
      s.actors = c.hide === 'all' ? [] : s.actors.filter((a) => a.id !== c.hide);
    } else if ('face' in c) {
      s.actors = s.actors.map((a) => (a.id === c.face ? { ...a, face: c.to } : a));
    } else if ('emote' in c) {
      pendingEmotes = { ...pendingEmotes, [c.emote]: c.mark };
    } else if ('shake' in c) {
      pendingShake = true;
    } else if ('memStart' in c) {
      s.memory = c.memStart;
    } else if ('memEnd' in c) {
      s.memory = null;
    } else if ('lightsOff' in c) {
      s.lightsOff = true;
    } else if ('say' in c) {
      s.line = { text: c.say, who: c.who, style: c.style };
      s.emotes = pendingEmotes;
      s.shake = pendingShake;
      pendingEmotes = {};
      pendingShake = false;
    }
  }
  return s;
}

/** 劇本裡出現的回憶（播完或跳過都算收集） */
export function memoriesIn(cmds: Cmd[]): string[] {
  return cmds.flatMap((c) => ('memory' in c ? [c.memory] : []));
}
