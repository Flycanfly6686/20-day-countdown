import { allCards, getCard } from './combat';
import { nextRandom } from './rng';
import { FINAL_TURN_LIMIT } from './review';
import type { CombatConfig, CombatState, Rarity } from './types';

/** 20 天版：月曆與行程在 calendar.ts；這裡放一局的數值與共用規則 */
export const START_DECK: string[] = [
  'grind', 'grind', 'grind', 'grind',
  'seen_no_reply', 'seen_no_reply', 'seen_no_reply', 'seen_no_reply',
  'handover_doc', 'model_problem',
];


export const START_SANITY = 60;
export const MAX_SANITY = 60;
/** 下班回家睡一覺 */
export const REST_HEAL = 10;
/** 週末回血 */
export const WEEKEND_HEAL = MAX_SANITY;
/** 午休吃頓好的 */
export const LUNCH_HEAL = 15;
/** 「交接會議」行程一次可以交的張數 */
export const MEETING_MAX_GIVE = 5;
export const MAX_GIVE_PER_MEETING = 3;
export const MIN_DECK = 6;
/** 碎紙機一次最多碎幾張 */
export const SHRED_MAX = 3;
/** 戰鬥中累積的交接進度上限（保底不超過約 20%） */
export const BATTLE_HANDOVER_CAP = 20;
export const HIGH_HANDOVER = 50;
/** 甩一張雜事給小桓：擺爛 -2 */
export const CHORE_DUMP_SLIDER = -2;

/** 小桓 v0.3 本身自帶的垃圾牌：交出去的好牌越多，越能稀釋掉 */
export const XIAOHUAN_BUILTIN = ['hallucination', 'hallucination', 'hallucination', 'hallucination'];
export const XIAOHUAN_STABILITY = 36;

// ---------- 難度 ----------

export type Difficulty = 'normal' | 'hard' | 'hell';
export const DIFFICULTY_ORDER: Difficulty[] = ['normal', 'hard', 'hell'];

export interface DifficultyDef {
  id: Difficulty;
  icon: string;
  label: string;
  /** 解鎖條件說明 */
  unlock: string;
  desc: string;
  /** 敵人工作量倍率 */
  workloadMul: number;
  /** 施壓 +N */
  pressureBonus: number;
  /** 截止回合數 +N */
  deadlineDelta: number;
  /** 王老大慰留談話的動搖上限 */
  waverMax: number;
  startSanity: number;
  /** 驗收大亂鬥：小桓多幾個壞習慣、客戶 Boss 血量倍率 */
  finalExtraChores: number;
  finalBossHp: number;
  /** 每週末多塞幾張雜事進牌組 */
  weeklyChores: number;
  /** 抽卡稀有度機率（由稀有到普通） */
  rates: { legendary: number; epic: number; rare: number };
  /** 抽卡池加入困難專屬卡 */
  hardCards: boolean;
  /** 抽卡池加入地獄專屬卡 */
  hellCards?: boolean;
}

export const DIFFICULTIES: Record<Difficulty, DifficultyDef> = {
  normal: {
    id: 'normal', icon: '📄', label: '普通', unlock: '',
    desc: '第一次離職。',
    workloadMul: 1, pressureBonus: 0, deadlineDelta: 0, waverMax: 36, startSanity: 60,
    finalExtraChores: 0, finalBossHp: 1, weeklyChores: 0,
    rates: { legendary: 0.03, epic: 0.12, rare: 0.3 }, hardCards: false,
  },
  hard: {
    id: 'hard', icon: '🔥', label: '困難', unlock: '走完一次普通模式的驗收',
    desc: '工作量最高 ×1.35、施壓 +1（逐週加重）、驗收 Boss 血量 ×1.25。抽卡池加入困難專屬卡，稀有以上機率提高。',
    workloadMul: 1.35, pressureBonus: 1, deadlineDelta: 0, waverMax: 36, startSanity: 60,
    finalExtraChores: 0, finalBossHp: 1.25, weeklyChores: 0,
    rates: { legendary: 0.04, epic: 0.15, rare: 0.33 }, hardCards: true,
  },
  hell: {
    id: 'hell', icon: '💀', label: '地獄', unlock: '走完一次困難模式的驗收',
    desc: '工作量最高 ×1.6、施壓 +2（逐週加重）、動搖上限 34、起始精神 55、每週末多一張雜事、驗收時小桓多一個壞習慣、驗收 Boss 血量 ×1.5。抽卡池再加入地獄專屬卡（翻倍、多打一下）。',
    workloadMul: 1.6, pressureBonus: 2, deadlineDelta: 0, waverMax: 34, startSanity: 55,
    finalExtraChores: 1, finalBossHp: 1.5, weeklyChores: 1,
    rates: { legendary: 0.05, epic: 0.18, rare: 0.35 }, hardCards: true, hellCards: true,
  },
};

/** 難度逐週加重：第 1 週只加一半，第 3 週起全額 */
export const DIFFICULTY_RAMP = [0.5, 0.75, 1, 1];

export function difficultyDef(d: Difficulty | undefined): DifficultyDef {
  return DIFFICULTIES[d ?? 'normal'];
}

export function battleConfig(
  deck: string[],
  enemies: string[],
  sanity: number,
  seed: number,
  enemyScale = 1,
  waverMax?: number,
  difficulty: Difficulty = 'normal',
  week = 3,
): CombatConfig {
  const d = DIFFICULTIES[difficulty];
  const ramp = DIFFICULTY_RAMP[Math.max(0, Math.min(DIFFICULTY_RAMP.length - 1, week))];
  return {
    actorName: '小穎',
    deck,
    enemies,
    sanity,
    maxSanity: MAX_SANITY,
    energy: 3,
    handSize: 5,
    seed,
    enemyScale,
    waverMax: waverMax === undefined ? undefined : difficulty === 'normal' ? waverMax : d.waverMax,
    workloadMul: +(1 + (d.workloadMul - 1) * ramp).toFixed(3),
    pressureBonus: Math.round(d.pressureBonus * ramp),
    deadlineDelta: week >= 1 ? d.deadlineDelta : 0,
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
    effect: '週五驗收：小桓的幻覺事件變少（間隔 ×1.5）',
    result: '菁姐請客。她說這是她第五次送人離職，前四個都比你慘。',
  },
  {
    id: 'gossip',
    icon: '☕',
    title: '跟昱甲喝咖啡',
    who: 'yujia',
    line: '我跟你說，客戶那邊的窗口下週也要離職，他現在比你還不想驗收。',
    effect: '週五驗收：客戶 Boss 的血量 -20%',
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

export function gachaPool(rarity: GachaRarity, hardCards = false, hellCards = false): string[] {
  return allCards()
    .filter((card) => card.rarity === rarity && !card.token && (hardCards || !card.hardOnly) && (hellCards || !card.hellOnly))
    .map((card) => card.id);
}

function ratesFor(difficulty: Difficulty): { rarity: GachaRarity; rate: number }[] {
  const r = DIFFICULTIES[difficulty].rates;
  return [
    { rarity: 'legendary', rate: r.legendary },
    { rarity: 'epic', rate: r.epic },
    { rarity: 'rare', rate: r.rare },
    { rarity: 'common', rate: 1 - r.legendary - r.epic - r.rare },
  ];
}

export function rollRarity(value: number, difficulty: Difficulty = 'normal'): GachaRarity {
  let acc = 0;
  for (const { rarity, rate } of difficulty === 'normal' ? GACHA_RATES : ratesFor(difficulty)) {
    acc += rate;
    if (value < acc) return rarity;
  }
  return 'common';
}

/**
 * 抽 n 張。保底：一次抽 2 張以上時，至少一張稀有以上。
 */
export function gachaPull(seed: number, n: number, difficulty: Difficulty = 'normal'): string[] {
  let s = seed;
  const rand = () => {
    const [v, next] = nextRandom(s);
    s = next;
    return v;
  };
  const hard = DIFFICULTIES[difficulty].hardCards;
  const hell = DIFFICULTIES[difficulty].hellCards ?? false;
  const pick = (rarity: GachaRarity) => {
    const pool = gachaPool(rarity, hard, hell);
    return pool[Math.floor(rand() * pool.length)];
  };
  const pulls = Array.from({ length: n }, () => pick(rollRarity(rand(), difficulty)));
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
/** 戰鬥結束後會帶回牌組的雜事張數上限（其餘的當天處理掉） */
export const CHORES_KEPT: Record<'routine' | 'urgent' | 'boss', number> = { routine: 1, urgent: 1, boss: 2 };

/** 這場戰鬥結束後，被塞進來的雜事中有幾張會留在牌組 */
export function choresKept(battle: CombatState, deckBefore: string[], kind: 'routine' | 'urgent' | 'boss'): string[] {
  // 原本牌組的牌建立戰鬥時拿到 uid 1..N，之後敵人塞的雜事 uid 比較大。
  // 已處理掉（進消耗堆）的雜事不帶回，只帶還留在牌堆、手上、棄牌堆的
  const fresh = [...battle.drawPile, ...battle.hand, ...battle.discard]
    .filter((c) => c.uid > deckBefore.length && isChore(c.cardId))
    .map((c) => c.cardId);
  return fresh.slice(0, CHORES_KEPT[kind]);
}

export function ticketsFor(battle: CombatState, base = BASE_TICKETS, maxBonus = 2): Tickets {
  const reasons = [`下班打卡 +${base}`];
  let total = base;
  const cap = base + maxBonus;
  if (battle.sanity >= battle.maxSanity / 2 && total < cap) {
    total += 1;
    reasons.push('精神還剩一半以上 +1');
  }
  if (battle.turn <= 3 && total < cap) {
    total += 1;
    reasons.push('3 回合內收工 +1');
  }
  return { total, reasons };
}

export function isChore(cardId: string): boolean {
  return getCard(cardId).type === 'chore';
}

/** 20 天版交得比較多次，交接值打 5 折 */
export const HANDOVER_SCALE = 0.5;

export function handoverValue(cardIds: string[]): number {
  return Math.round(cardIds.reduce((sum, id) => sum + getCard(id).handoverValue, 0) * HANDOVER_SCALE);
}

/** 單張牌的實際交接值（已打折），給畫面顯示用，例如 1.5 */
export function cardHandover(cardId: string): number {
  return getCard(cardId).handoverValue * HANDOVER_SCALE;
}

export function formatPct(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

export function totalHandover(given: string[], battleEarned: number): number {
  return Math.min(100, handoverValue(given) + Math.min(BATTLE_HANDOVER_CAP, battleEarned));
}

export type EndingId = 'perfect' | 'sage' | 'burnout' | 'burnBridge' | 'collapse' | 'retained';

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
  retained: {
    id: 'retained',
    title: '🪤 被慰留',
    text: '你撤回了離職信。王老大拍拍你的肩：「我就知道你是自己人。」加薪 3%。三年後，你又打開了離職信的草稿。',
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
  retained?: boolean;
  finalWon: boolean;
  handover: number;
  slider: number;
}): Ending {
  if (opts.retained) return ENDINGS.retained;
  if (opts.collapsed) return ENDINGS.collapse;
  const responsible = opts.slider >= 0;
  if (opts.finalWon && opts.handover >= HIGH_HANDOVER) {
    return responsible ? ENDINGS.perfect : ENDINGS.sage;
  }
  return responsible ? ENDINGS.burnout : ENDINGS.burnBridge;
}
