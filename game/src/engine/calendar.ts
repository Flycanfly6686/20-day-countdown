/**
 * 20 天月曆：4 週 × 5 天。
 * 週一固定例行公事；週二～週四從 2–3 個行程挑一個；週五 Boss（第 4 週是驗收）；第 4 週週四固定特休。
 */
import { nextRandom } from './rng';

export const TOTAL_DAYS = 20;
export const WEEKDAYS = ['週一', '週二', '週三', '週四', '週五'];

export type NodeKind = 'routine' | 'urgent' | 'pantry' | 'lunch' | 'meeting' | 'boss' | 'dayoff' | 'final';
export type BattleKind = 'routine' | 'urgent' | 'boss';

export const NODE_INFO: Record<NodeKind, { icon: string; title: string; desc: string }> = {
  routine: { icon: '📋', title: '例行公事', desc: '一般工作。打完抽 1 張卡起跳。' },
  urgent: { icon: '🔥', title: '臨時需求', desc: '比較難，但抽卡券多 1 張。' },
  pantry: { icon: '☕', title: '茶水間', desc: '遇到同事，發生一件小事。' },
  lunch: { icon: '🍱', title: '午休', desc: '回精神，或用碎紙機丟掉不要的牌。' },
  meeting: { icon: '📦', title: '交接會議', desc: '這次最多可以交 5 張牌給小桓。' },
  boss: { icon: '👔', title: '週五 Boss', desc: '這週最大的麻煩。打完開交接會議。' },
  dayoff: { icon: '🏖️', title: '特休', desc: '驗收前一天，四選一。' },
  final: { icon: '🤖', title: '交接驗收', desc: '驗收大亂鬥。' },
};

export const BOSS_TITLES = ['王老大的慰留談話', '兆大郎的臨時大案子', '教會小桓'];

export interface DayPlan {
  /** 固定行程 */
  fixed?: NodeKind;
  /** 可以選的行程 */
  options?: NodeKind[];
}

export const weekOf = (day: number) => Math.floor(day / 5);
export const weekdayOf = (day: number) => day % 5;
export const daysLeft = (day: number) => TOTAL_DAYS - day;
export const isFriday = (day: number) => weekdayOf(day) === 4;

export function dayLabel(day: number): string {
  return `第 ${weekOf(day) + 1} 週・${WEEKDAYS[weekdayOf(day)]}`;
}

function rng(seed: number) {
  let s = seed;
  return () => {
    const [v, next] = nextRandom(s);
    s = next;
    return v;
  };
}

/** 產生整個月曆（開局時決定，存在存檔裡） */
export function makeCalendar(seed: number): DayPlan[] {
  const rand = rng(seed);
  const plan: DayPlan[] = [];
  for (let week = 0; week < 4; week++) {
    // 每週保證有一天可以選交接會議
    const meetingDay = 1 + Math.floor(rand() * (week === 3 ? 2 : 3));
    for (let wd = 0; wd < 5; wd++) {
      if (wd === 0) plan.push({ fixed: 'routine' });
      else if (wd === 4) plan.push({ fixed: week === 3 ? 'final' : 'boss' });
      else if (week === 3 && wd === 3) plan.push({ fixed: 'dayoff' });
      else {
        const pool: NodeKind[] = ['routine', 'urgent', 'pantry', 'lunch'];
        const options: NodeKind[] = [];
        if (wd === meetingDay) options.push('meeting');
        while (options.length < (rand() < 0.5 ? 2 : 3)) {
          const pick = pool.splice(Math.floor(rand() * pool.length), 1)[0];
          options.push(pick);
        }
        // 至少要有一個戰鬥選項
        if (!options.some((o) => o === 'routine' || o === 'urgent')) options[options.length - 1] = rand() < 0.6 ? 'routine' : 'urgent';
        plan.push({ options });
      }
    }
  }
  return plan;
}

// ---------- 遭遇戰 ----------

/** 遭遇池：from = 從第幾週（0 起算）開始出現 */
interface PoolEntry {
  enemies: string[];
  from?: number;
}

const ROUTINE: PoolEntry[] = [
  { enemies: ['client_message', 'ai_news'] },
  { enemies: ['demo_slides'] },
  { enemies: ['client_message', 'client_message'] },
  { enemies: ['ai_news', 'hotfix_bug', 'ai_news'] },
  { enemies: ['demo_slides', 'ai_news'] },
  { enemies: ['client_message', 'hotfix_bug'] },
  { enemies: ['gantt_chart'] },
  { enemies: ['standup', 'hotfix_bug'] },
  { enemies: ['expense_flow', 'ai_news'] },
  { enemies: ['one_button', 'one_button', 'hotfix_bug'], from: 1 },
  { enemies: ['bot_questions', 'client_message'], from: 2 },
];

const URGENT: PoolEntry[] = [
  { enemies: ['legacy_system', 'ai_news'] },
  { enemies: ['demo_slides', 'client_message'] },
  { enemies: ['legacy_system', 'hotfix_bug'] },
  { enemies: ['client_acceptance'] },
  { enemies: ['prd_v7'] },
  { enemies: ['gantt_chart', 'standup'] },
  { enemies: ['prod_alert', 'hotfix_bug'], from: 1 },
  { enemies: ['bot_refactor', 'bot_questions'], from: 2 },
];

const BOSSES: string[][] = [['boss_wang'], ['boss_shufu'], ['boss_teach', 'hotfix_bug']];

/** 王老大的慰留談話：動搖值上限 */
export const WAVER_MAX = 36;

export interface Encounter {
  enemies: string[];
  scale: number;
  /** 有設定就有動搖量表 */
  waverMax?: number;
}

export function poolFor(kind: 'routine' | 'urgent', week: number): string[][] {
  return (kind === 'urgent' ? URGENT : ROUTINE).filter((p) => (p.from ?? 0) <= week).map((p) => p.enemies);
}

/** 依週數變強：每週 +7%，臨時需求再 +8%；Boss 每週 +5% */
export function encounterFor(kind: BattleKind, day: number, seed: number): Encounter {
  const week = weekOf(day);
  const scale = +(1 + 0.07 * week + (kind === 'urgent' ? 0.08 : 0)).toFixed(2);
  if (kind === 'boss') {
    return {
      enemies: BOSSES[Math.min(week, BOSSES.length - 1)],
      scale: +(1 + 0.05 * week).toFixed(2),
      waverMax: week === 0 ? WAVER_MAX : undefined,
    };
  }
  const pool = poolFor(kind, week);
  const [v] = nextRandom(seed);
  return { enemies: pool[Math.floor(v * pool.length)], scale };
}

/** 每場戰鬥基本的抽卡券 */
export const BASE_TICKETS_BY_KIND: Record<BattleKind, number> = { routine: 1, urgent: 2, boss: 3 };
/** 表現好最多再加幾張 */
export const BONUS_TICKETS_BY_KIND: Record<BattleKind, number> = { routine: 1, urgent: 2, boss: 2 };

/** 有回憶的早晨（day → 劇本 id） */
export const MORNING_SCENES: Record<number, string> = {
  0: 'morning-0',
  1: 'morning-plant',
  2: 'morning-1',
  3: 'morning-sticky',
  5: 'morning-tshirt',
  6: 'morning-2',
  7: 'morning-bet',
  8: 'morning-gantt',
  10: 'morning-key',
  11: 'morning-stock',
  12: 'morning-chair',
  13: 'morning-plaque',
  15: 'morning-ticket',
  16: 'morning-drafts',
  17: 'morning-video',
};

/** 週五 Boss 前的劇情 */
export const BOSS_SCENES = ['boss-0', 'boss-1', 'boss-2'];

/** 週末劇情（第 1～3 週結束後） */
export const WEEKEND_SCENES = ['weekend-0', 'weekend-1', 'weekend-2'];
