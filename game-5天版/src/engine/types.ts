export type CardType = 'handle' | 'dodge' | 'blame' | 'mindset' | 'chore';
export type PowerId = 'dodgeDiscount' | 'headphones' | 'resignDraft';
/** 普通／稀有／史詩／傳說；雜事另外一類 */
export type Rarity = 'common' | 'rare' | 'epic' | 'legendary' | 'chore';

/** 效果原子：所有卡牌效果都由這些組合而成 */
export type Effect =
  | {
      type: 'damage';
      amount: number;
      target?: 'single' | 'all';
      /** 連打次數 */
      times?: number;
      /** 這回合每打過 1 張處理牌，傷害再加這麼多 */
      perHandle?: number;
    }
  | { type: 'heal'; amount: number }
  /** 目標這回合施壓減半 */
  | { type: 'weaken' }
  /** 手上的雜事全部消耗，每張抽 drawPer 張、回 healPer 精神 */
  | { type: 'purgeChores'; drawPer: number; healPer: number }
  | { type: 'nextTurn'; energy: number; draw: number }
  | { type: 'block'; amount: number }
  | { type: 'draw'; amount: number }
  | { type: 'energy'; amount: number }
  | { type: 'loseSanity'; amount: number }
  | { type: 'handover'; amount: number }
  | { type: 'slider'; amount: number }
  | { type: 'redirect' }
  | { type: 'cancelIntent' }
  | { type: 'delayDeadline'; amount: number; target?: 'single' | 'all' }
  | { type: 'power'; power: PowerId; amount?: number };

export interface CardDef {
  id: string;
  name: string;
  /** null = 無法打出 */
  cost: number | null;
  type: CardType;
  rarity: Rarity;
  text: string;
  effects: Effect[];
  /** 打出後移出本場戰鬥 */
  exhaust?: boolean;
  /** 回合結束時若還在手上，觸發這些效果 */
  endTurnInHand?: Effect[];
  /** 交給小桓時增加的交接進度（%） */
  handoverValue: number;
}

export type Intent =
  | { type: 'pressure'; amount: number }
  | { type: 'rush' }
  | { type: 'summon'; enemyId: string }
  | { type: 'dump'; cardId: string; count: number };

export interface EnemyDef {
  id: string;
  name: string;
  workload: number;
  deadline: number;
  deadlineDamage: number;
  intents: Intent[];
  /** 丟這件工作的人（角色 id，對應像素頭像） */
  issuer?: string;
  /** 依意圖順序輪流顯示的台詞 */
  quotes?: string[];
}

export interface CardInstance {
  uid: number;
  cardId: string;
}

export interface EnemyState {
  uid: number;
  defId: string;
  name: string;
  workload: number;
  maxWorkload: number;
  deadline: number;
  maxDeadline: number;
  deadlineDamage: number;
  intentIndex: number;
  /** 這回合的行動被甩給哪件工作 */
  redirectTo: number | null;
  /** 這回合的行動被擋掉 */
  cancelled: boolean;
  /** 這回合施壓減半 */
  weakened: boolean;
}

export interface CombatConfig {
  actorName: string;
  deck: string[];
  enemies: string[];
  sanity: number;
  maxSanity: number;
  energy: number;
  handSize: number;
  seed: number;
  /** 限時回合數：時間到還沒處理完就輸 */
  turnLimit?: number;
}

export interface CombatState {
  actorName: string;
  turn: number;
  energy: number;
  maxEnergy: number;
  sanity: number;
  maxSanity: number;
  block: number;
  handSize: number;
  drawPile: CardInstance[];
  hand: CardInstance[];
  discard: CardInstance[];
  exhausted: CardInstance[];
  enemies: EnemyState[];
  powers: Partial<Record<PowerId, number>>;
  dodgePlayedThisTurn: boolean;
  /** 這回合已打出的處理牌數（心流加成用） */
  handlesPlayedThisTurn: number;
  /** 「明天再說」留到下回合的加成 */
  nextTurnEnergy: number;
  nextTurnDraw: number;
  /** 戰鬥中累積的交接進度（保底來源） */
  handoverEarned: number;
  /** 擺爛(-) ↔ 責任感(+) 的變化量 */
  slider: number;
  turnLimit: number | null;
  status: 'playing' | 'won' | 'lost';
  log: string[];
  seed: number;
  nextUid: number;
}
