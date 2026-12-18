import type { DayPlan, NodeKind } from '../engine/calendar';
import type { DayOffId, Difficulty } from '../engine/run';
import type { CombatState } from '../engine/types';

export type Phase =
  | 'story'
  | 'intro'
  | 'map'
  | 'battle'
  | 'gacha'
  | 'handover'
  | 'event'
  | 'lunch'
  | 'shred'
  | 'dayoff'
  | 'final'
  | 'result';

/** 劇情播完之後要去哪裡 */
export type StoryNext =
  | { kind: 'intro' }
  /** 開始某一天（可能先播早晨回憶） */
  | { kind: 'start'; day: number }
  /** 進入某一天的行程（早晨劇情播完後） */
  | { kind: 'enter'; day: number }
  /** 開打今天的戰鬥（Boss 前劇情播完後） */
  | { kind: 'battle' }
  | { kind: 'dayoff' }
  | { kind: 'final' }
  | { kind: 'result' };

export interface StoryState {
  /** 劇本 id（epilogue 會依回憶與結局動態產生） */
  id: string;
  step: number;
  then: StoryNext;
}

/** 一局的完整進度（全部可以直接轉成 JSON） */
export interface RunState {
  phase: Phase;
  /** 難度（舊存檔沒有 = 普通） */
  difficulty?: Difficulty;
  /** 月曆列下方的通知（例如地獄模式週末塞進來的雜事），過完當天或手動關掉就消失 */
  notice?: string;
  /** 第幾天（0～19） */
  day: number;
  /** 整個月曆（開局時決定） */
  calendar: DayPlan[];
  /** 每天實際走了哪個行程 */
  history: NodeKind[];
  /** 今天的行程 */
  node?: NodeKind;
  deck: string[];
  sanity: number;
  earned: number;
  /** 事件給的交接進度（不受戰鬥保底上限限制） */
  bonusHandover: number;
  slider: number;
  given: string[];
  battle: CombatState | null;
  /** 這次抽到的牌 */
  pulls: string[];
  /** 已翻開的牌（索引） */
  revealed: number[];
  /** 抽卡券的來源說明 */
  ticketReasons: string[];
  /** 這場戰鬥帶回牌組的雜事（下班畫面提醒用） */
  choresBrought?: string[];
  picked: number[];
  /** 這次交接會議最多能交幾張 */
  meetingMax: number;
  /** 茶水間事件 */
  eventId?: string;
  /** 選了第幾個選項（選完才有） */
  eventChoice?: number;
  seenEvents: string[];
  final: CombatState | null;
  collapsed: boolean;
  /** 被王老大慰留成功（本局結束） */
  retained?: boolean;
  /** 特休選了什麼 */
  dayoff?: DayOffId;
  /** 特休的行動做完了（遠端交接要先挑牌） */
  dayoffDone?: boolean;
  /** 結局標題（打完才有） */
  endingTitle?: string;
  /** 正在播的劇情 */
  story?: StoryState;
  /** 這一局收集到的回憶 */
  memories: string[];
  /** 驗收大亂鬥的結果 */
  finalResult?: 'won' | 'lost';
  /** 這週一早上的進度（失敗時可以從這裡重來；本身不再含 weekStart） */
  weekStart?: RunState;
}

export interface SaveData {
  version: 3;
  updatedAt: number;
  run: RunState;
}

/** 手動存檔的格數（只在遊戲裡按「📥 存檔」才會寫入） */
export const SLOT_COUNT = 5;
/** 自動存檔：遊戲進行中一直存在這格；開始新遊戲會取代它 */
export const AUTO = 'auto';
/** 存檔位置：手動存檔 0～4，或自動存檔 */
export type SlotId = number | typeof AUTO;
const VERSION = 3;
const key = (slot: SlotId) => `resign-countdown-20.save.${slot}`;

function storage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null; // 例如瀏覽器禁止存取
  }
}

export function loadSlot(slot: SlotId, store: Storage | null = storage()): SaveData | null {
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

export function saveSlot(slot: SlotId, run: RunState, store: Storage | null = storage()): boolean {
  if (!store) return false;
  try {
    const data: SaveData = { version: VERSION, updatedAt: Date.now(), run };
    store.setItem(key(slot), JSON.stringify(data));
    return true;
  } catch {
    return false; // 空間不足等
  }
}

export function deleteSlot(slot: SlotId, store: Storage | null = storage()) {
  store?.removeItem(key(slot));
}

export function listSlots(store: Storage | null = storage()): (SaveData | null)[] {
  return Array.from({ length: SLOT_COUNT }, (_, i) => loadSlot(i, store));
}

/** 自動存檔裡還沒打完的一局（主畫面的「繼續」） */
export function autoInProgress(store: Storage | null = storage()): SaveData | null {
  const s = loadSlot(AUTO, store);
  return s && s.run.phase !== 'result' ? s : null;
}

/** 這局失敗了（崩潰、被慰留、驗收沒過）而且有週一的重來點 */
export function canRetryWeek(r: RunState): boolean {
  return !!r.weekStart && (r.collapsed || !!r.retained || r.finalResult === 'lost');
}

/** 自動存檔是一局失敗的結果、可以從那週一重來（主畫面的「重來」） */
export function autoRetry(store: Storage | null = storage()): SaveData | null {
  const s = loadSlot(AUTO, store);
  return s && s.run.phase === 'result' && canRetryWeek(s.run) ? s : null;
}

/** 有沒有任何存檔（自動或手動） */
export function hasAnySave(store: Storage | null = storage()): boolean {
  return !!loadSlot(AUTO, store) || listSlots(store).some(Boolean);
}

/**
 * 舊版存檔沒有「自動存檔」：把最近一次還沒打完的那格複製一份當作自動存檔，
 * 原本 5 格保留下來變成手動存檔。
 */
export function migrateToAuto(store: Storage | null = storage()) {
  if (!store || loadSlot(AUTO, store)) return;
  const latest = latestInProgress(store);
  if (latest === null) return;
  const s = loadSlot(latest, store)!;
  try {
    store.setItem(key(AUTO), JSON.stringify(s));
  } catch {
    // 存不了就算了
  }
}

/** 手動存檔裡最近一次存的、還沒打完的一格 */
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

// ---------- 破關紀錄（跨存檔：走完驗收就算，用來解鎖更高難度） ----------

const CLEAR_KEY = 'resign-countdown-20.cleared';

export function loadCleared(store: Storage | null = storage()): Difficulty[] {
  try {
    const raw = store?.getItem(CLEAR_KEY);
    const list = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(list) ? list.filter((x): x is Difficulty => x === 'normal' || x === 'hard' || x === 'hell') : [];
  } catch {
    return [];
  }
}

export function markCleared(d: Difficulty, store: Storage | null = storage()): Difficulty[] {
  const next = [...new Set([...loadCleared(store), d])];
  try {
    store?.setItem(CLEAR_KEY, JSON.stringify(next));
  } catch {
    // 存不了就算了
  }
  return next;
}

/** 這個難度能不能選：普通永遠可以；困難要破過普通；地獄要破過困難 */
export function isUnlocked(d: Difficulty, cleared: Difficulty[] = loadCleared()): boolean {
  if (d === 'normal') return true;
  if (d === 'hard') return cleared.includes('normal');
  return cleared.includes('hard');
}

// ---------- 回憶相簿（跨存檔，收集過就永久解鎖） ----------

const ALBUM_KEY = 'resign-countdown-20.album';

export function loadAlbum(store: Storage | null = storage()): string[] {
  try {
    const raw = store?.getItem(ALBUM_KEY);
    const list = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function addToAlbum(ids: string[], store: Storage | null = storage()): string[] {
  const next = [...new Set([...loadAlbum(store), ...ids])];
  try {
    store?.setItem(ALBUM_KEY, JSON.stringify(next));
  } catch {
    // 存不了就算了，不影響遊戲
  }
  return next;
}

// ---------- 備份／還原（匯出、匯入） ----------

const PREFIX = 'resign-countdown-20.';
const BACKUP_TAG = 'RC20-';

export interface BackupInfo {
  /** 匯出時間 */
  at: number;
  /** 原始 localStorage 內容（不含前綴的 key → 值） */
  data: Record<string, string>;
  /** 裡面有幾個存檔（自動＋手動） */
  saves: number;
}

function toBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

function fromBase64(code: string): string {
  const bin = atob(code);
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

/** 把這台裝置上這個遊戲的所有資料（存檔、解鎖難度、回憶相簿、設定）打包成一串備份碼 */
export function exportBackup(store: Storage | null = storage()): string {
  const data: Record<string, string> = {};
  if (store) {
    for (let i = 0; i < store.length; i++) {
      const k = store.key(i);
      if (k?.startsWith(PREFIX)) data[k.slice(PREFIX.length)] = store.getItem(k) ?? '';
    }
  }
  return BACKUP_TAG + toBase64(JSON.stringify({ app: 'resign-countdown-20', v: 1, at: Date.now(), data }));
}

/** 解析備份碼；格式不對回傳錯誤訊息 */
export function parseBackup(code: string): BackupInfo | string {
  const text = code.replace(/\s+/g, '');
  if (!text) return '請先貼上備份碼';
  if (!text.startsWith(BACKUP_TAG)) return '這不是《離職倒數 20 天》的備份碼';
  try {
    const obj = JSON.parse(fromBase64(text.slice(BACKUP_TAG.length)));
    if (obj?.app !== 'resign-countdown-20' || typeof obj.data !== 'object' || obj.data === null) return '備份碼內容看不懂';
    const data: Record<string, string> = {};
    for (const [k, v] of Object.entries(obj.data)) if (typeof v === 'string') data[k] = v;
    const saves = Object.keys(data).filter((k) => k.startsWith('save.')).length;
    return { at: Number(obj.at) || 0, data, saves };
  } catch {
    return '備份碼不完整或壞掉了（可能少複製到一段）';
  }
}

/** 用備份整個取代這台裝置上的資料 */
export function importBackup(info: BackupInfo, store: Storage | null = storage()): boolean {
  if (!store) return false;
  try {
    const old: string[] = [];
    for (let i = 0; i < store.length; i++) {
      const k = store.key(i);
      if (k?.startsWith(PREFIX)) old.push(k);
    }
    for (const k of old) store.removeItem(k);
    for (const [k, v] of Object.entries(info.data)) store.setItem(PREFIX + k, v);
    return true;
  } catch {
    return false;
  }
}
