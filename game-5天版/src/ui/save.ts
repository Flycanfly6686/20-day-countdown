import type { CombatState } from '../engine/types';

import type { DayOffId } from '../engine/run';

export type Phase = 'intro' | 'battle' | 'gacha' | 'handover' | 'dayoff' | 'final' | 'result';

/** 一局的完整進度（全部可以直接轉成 JSON） */
export interface RunState {
  phase: Phase;
  day: number;
  deck: string[];
  sanity: number;
  earned: number;
  slider: number;
  given: string[];
  battle: CombatState | null;
  /** 這次下班抽到的牌 */
  pulls: string[];
  /** 已翻開的牌（索引） */
  revealed: number[];
  /** 抽卡券的來源說明 */
  ticketReasons: string[];
  picked: number[];
  final: CombatState | null;
  collapsed: boolean;
  /** 週四特休選了什麼 */
  dayoff?: DayOffId;
  /** 特休的行動做完了（遠端交接要先挑牌） */
  dayoffDone?: boolean;
  /** 結局標題（打完才有） */
  endingTitle?: string;
}

export interface SaveData {
  version: 2;
  updatedAt: number;
  run: RunState;
}

export const SLOT_COUNT = 3;
const VERSION = 2;
const key = (slot: number) => `resign-countdown-5day.save.${slot}`;

function storage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null; // 例如瀏覽器禁止存取
  }
}

export function loadSlot(slot: number, store: Storage | null = storage()): SaveData | null {
  if (!store) return null;
  try {
    const raw = store.getItem(key(slot));
    if (!raw) return null;
    const data = JSON.parse(raw) as SaveData;
    if (data?.version !== VERSION || !data.run?.phase) return null;
    return data;
  } catch {
    return null; // 存檔壞掉就當作沒有
  }
}

export function saveSlot(slot: number, run: RunState, store: Storage | null = storage()): boolean {
  if (!store) return false;
  try {
    const data: SaveData = { version: VERSION, updatedAt: Date.now(), run };
    store.setItem(key(slot), JSON.stringify(data));
    return true;
  } catch {
    return false; // 空間不足等
  }
}

export function deleteSlot(slot: number, store: Storage | null = storage()) {
  store?.removeItem(key(slot));
}

export function listSlots(store: Storage | null = storage()): (SaveData | null)[] {
  return Array.from({ length: SLOT_COUNT }, (_, i) => loadSlot(i, store));
}

/** 最近一次存的、還沒打完的存檔 */
export function latestInProgress(store: Storage | null = storage()): number | null {
  let best: number | null = null;
  let bestTime = -1;
  listSlots(store).forEach((s, i) => {
    if (s && s.run.phase !== 'result' && s.updatedAt > bestTime) {
      best = i;
      bestTime = s.updatedAt;
    }
  });
  return best;
}
