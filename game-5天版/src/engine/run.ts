import { allCards, createCombat, getCard } from './combat';
import { nextRandom } from './rng';
import { FINAL_TURN_LIMIT, FIXES_PER_TURN } from './review';
import type { CombatConfig, CombatState, Rarity } from './types';

/** M0.5 迷你一週：週一～週三各打一場，每場後選牌＋小交接，週五驗收 */
export const START_DECK: string[] = [
  'grind', 'grind', 'grind', 'grind',
  'seen_no_reply', 'seen_no_reply', 'seen_no_reply', 'seen_no_reply',
  'handover_doc', 'model_problem',
];

export interface DayDef {
  label: string;
  title: string;
  enemies: string[];
}

export const DAYS: DayDef[] = [
  { label: '週一', title: '📋 例行公事', enemies: ['client_message', 'ai_news'] },
  { label: '週二', title: '📋 例行公事', enemies: ['demo_slides', 'client_message'] },
  { label: '週三', title: '🔥 臨時需求', enemies: ['legacy_system', 'ai_news'] },
];
export const FINAL_DAY_LABEL = '週五';

export const START_SANITY = 50;
export const MAX_SANITY = 50;
/** 下班回家睡一覺 */
export const REST_HEAL = 10;
export const MAX_GIVE_PER_MEETING = 3;
export const MIN_DECK = 6;
/** 戰鬥中累積的交接進度上限（保底不超過約 20%） */
export const BATTLE_HANDOVER_CAP = 20;
export const HIGH_HANDOVER = 50;
/** 甩一張雜事給小桓：擺爛 -2 */
export const CHORE_DUMP_SLIDER = -2;

/** 小桓 v0.3 本身自帶的垃圾牌：交出去的好牌越多，越能稀釋掉 */
export const XIAOHUAN_BUILTIN = ['hallucination', 'hallucination', 'hallucination', 'hallucination'];
export const XIAOHUAN_STABILITY = 36;

export function battleConfig(deck: string[], enemies: string[], sanity: number, seed: number): CombatConfig {
  return {
    actorName: '小穎',
    deck,
    enemies,
    sanity,
    maxSanity: MAX_SANITY,
    energy: 3,
    handSize: 5,
    seed,
  };
}

export function finalConfig(given: string[], seed: number): CombatConfig {
  return {
    actorName: '小桓',
    deck: [...given, ...XIAOHUAN_BUILTIN],
    enemies: ['client_acceptance'],
    sanity: XIAOHUAN_STABILITY,
    maxSanity: XIAOHUAN_STABILITY,
    energy: 3,
    handSize: 5,
    seed,
    turnLimit: FINAL_TURN_LIMIT,
  };
}

// ---------- 週四特休（驗收前一天，四選一） ----------

export type DayOffId = 'remote' | 'lunch' | 'gossip' | 'offline';

export const DAYOFF_REMOTE_GIVE = 2;
export const DAYOFF_REMOTE_SLIDER = 1;
export const DAYOFF_LUNCH_FIXES = 1;
export const DAYOFF_GOSSIP_CUT = 6;
export const DAYOFF_OFFLINE_SLIDER = -2;

export interface DayOffOption {
  id: DayOffId;
  icon: string;
  title: string;
  /** 頭像 key */
  who: string;
  line: string;
  effect: string;
  result: string;
}

export const DAYOFF_OPTIONS: DayOffOption[] = [
  {
    id: 'remote',
    icon: '💻',
    title: '特休還在回 Slack',
    who: 'bot_thinking',
    line: '小穎您好，雖然您今天特休，但我有 47 個問題。',
    effect: `再交最多 ${DAYOFF_REMOTE_GIVE} 張牌給小桓（不用留牌）｜動搖值 +${DAYOFF_REMOTE_SLIDER}（偏責任）`,
    result: '你躺在沙發上回了一整天訊息。這叫特休？這叫在家上班還沒有加班費。',
  },
  {
    id: 'lunch',
    icon: '🍜',
    title: '跟菁姐吃午餐',
    who: 'jing',
    line: '驗收看 AI 的計畫，就跟看新人的週報一樣：越有自信的越要查。',
    effect: `週五每回合修正額度 +${DAYOFF_LUNCH_FIXES}（${FIXES_PER_TURN} → ${FIXES_PER_TURN + DAYOFF_LUNCH_FIXES}）`,
    result: '菁姐請客。她說這是她第五次送人離職，前四個都比你慘。',
  },
  {
    id: 'gossip',
    icon: '☕',
    title: '跟昱甲喝咖啡',
    who: 'yujia',
    line: '我跟你說，客戶那邊的窗口下週也要離職，他現在比你還不想驗收。',
    effect: `週五客戶驗收的工作量 -${DAYOFF_GOSSIP_CUT}`,
    result: '一杯咖啡換到三個情報、兩個謠言、一個你不想知道的秘密。',
  },
  {
    id: 'offline',
    icon: '🏖️',
    title: '關機，真的放假',
    who: 'ying_normal',
    line: '……（手機已關機）',
    effect: `沒有實際加成｜動搖值 ${DAYOFF_OFFLINE_SLIDER}（偏擺爛，結局更瀟灑也更危險）`,
    result: '你睡到中午，去看了一場電影。這是你半年來第一次想不起公司在哪。',
  },
];

export function getDayOff(id: DayOffId): DayOffOption {
  return DAYOFF_OPTIONS.find((o) => o.id === id)!;
}

/** 週五每回合的修正額度 */
export function fixesFor(dayoff?: DayOffId): number {
  return FIXES_PER_TURN + (dayoff === 'lunch' ? DAYOFF_LUNCH_FIXES : 0);
}

/** 建立週五驗收的戰鬥（套用特休的效果） */
export function finalCombat(given: string[], seed: number, dayoff?: DayOffId): CombatState {
  const s = createCombat(finalConfig(given, seed));
  if (dayoff === 'gossip') {
    for (const e of s.enemies) {
      e.workload -= DAYOFF_GOSSIP_CUT;
      e.maxWorkload -= DAYOFF_GOSSIP_CUT;
    }
  }
  return s;
}

// ---------- 下班後抽卡 ----------

export type GachaRarity = Exclude<Rarity, 'chore'>;

export const RARITY_LABEL: Record<GachaRarity, string> = {
  common: '普通',
  rare: '稀有',
  epic: '史詩',
  legendary: '傳說',
};

/** 由稀有到普通排列，方便累加機率 */
export const GACHA_RATES: { rarity: GachaRarity; rate: number }[] = [
  { rarity: 'legendary', rate: 0.03 },
  { rarity: 'epic', rate: 0.12 },
  { rarity: 'rare', rate: 0.3 },
  { rarity: 'common', rate: 0.55 },
];

export const BASE_TICKETS = 2;

export function gachaPool(rarity: GachaRarity): string[] {
  return allCards()
    .filter((card) => card.rarity === rarity)
    .map((card) => card.id);
}

export function rollRarity(value: number): GachaRarity {
  let acc = 0;
  for (const { rarity, rate } of GACHA_RATES) {
    acc += rate;
    if (value < acc) return rarity;
  }
  return 'common';
}

/**
 * 抽 n 張。保底：一次抽 2 張以上時，至少一張稀有以上。
 */
export function gachaPull(seed: number, n: number): string[] {
  let s = seed;
  const rand = () => {
    const [v, next] = nextRandom(s);
    s = next;
    return v;
  };
  const pick = (rarity: GachaRarity) => {
    const pool = gachaPool(rarity);
    return pool[Math.floor(rand() * pool.length)];
  };
  const pulls = Array.from({ length: n }, () => pick(rollRarity(rand())));
  if (n >= 2 && pulls.every((id) => getCard(id).rarity === 'common')) {
    pulls[n - 1] = pick('rare');
  }
  return pulls;
}

export interface Tickets {
  total: number;
  reasons: string[];
}

/** 依當天表現發抽卡券 */
export function ticketsFor(battle: CombatState): Tickets {
  const reasons = [`下班打卡 +${BASE_TICKETS}`];
  let total = BASE_TICKETS;
  if (battle.sanity >= battle.maxSanity / 2) {
    total += 1;
    reasons.push('精神還剩一半以上 +1');
  }
  if (battle.turn <= 3) {
    total += 1;
    reasons.push('3 回合內收工 +1');
  }
  return { total, reasons };
}

export function isChore(cardId: string): boolean {
  return getCard(cardId).type === 'chore';
}

export function handoverValue(cardIds: string[]): number {
  return cardIds.reduce((sum, id) => sum + getCard(id).handoverValue, 0);
}

export function totalHandover(given: string[], battleEarned: number): number {
  return Math.min(100, handoverValue(given) + Math.min(BATTLE_HANDOVER_CAP, battleEarned));
}

export type EndingId = 'perfect' | 'sage' | 'burnout' | 'burnBridge' | 'collapse';

export interface Ending {
  id: EndingId;
  title: string;
  text: string;
}

export const ENDINGS: Record<EndingId, Ending> = {
  perfect: {
    id: 'perfect',
    title: '🏆 完美離職',
    text: '驗收大成功。王老大宣布：「看吧，AI 就能取代工程師！」功勞全歸小桓，沒人記得你。但你走得很乾淨。',
  },
  sage: {
    id: 'sage',
    title: '😎 職場仙人',
    text: '你 6 點準時打卡離開。沒人發現今天是你最後一天，包括兆大郎。',
  },
  burnout: {
    id: 'burnout',
    title: '😵 過勞',
    text: '晚上 11 點，你還在幫小桓修 bug。保全經過：「你不是今天離職嗎？」',
  },
  burnBridge: {
    id: 'burnBridge',
    title: '🚫 業界黑名單',
    text: '驗收當場小桓胡言亂語，客戶當場解約。半年後，新人教材裡有一頁叫「不要成為小穎」。',
  },
  collapse: {
    id: 'collapse',
    title: '🚪 提前崩潰',
    text: '某天早上你沒出現，桌上留著一張便利貼：「Prompt：幫我請一輩子的假。」',
  },
};

/**
 * 結局判定（中間區暫時以 slider >= 0 算責任感）：
 * - 小穎精神歸零 → 提前崩潰
 * - 驗收贏且交接 >= HIGH_HANDOVER → 完美離職／職場仙人
 * - 其他 → 過勞／業界黑名單
 */
export function decideEnding(opts: {
  collapsed: boolean;
  finalWon: boolean;
  handover: number;
  slider: number;
}): Ending {
  if (opts.collapsed) return ENDINGS.collapse;
  const responsible = opts.slider >= 0;
  if (opts.finalWon && opts.handover >= HIGH_HANDOVER) {
    return responsible ? ENDINGS.perfect : ENDINGS.sage;
  }
  return responsible ? ENDINGS.burnout : ENDINGS.burnBridge;
}
