export type CardType = 'handle' | 'dodge' | 'blame' | 'mindset' | 'chore';
export type PowerId = 'dodgeDiscount' | 'headphones' | 'resignDraft' | 'overdrive' | 'multitask';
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
      /** 再對另一件工作處理這麼多（只有一件時打同一件） */
      alsoOther?: number;
      /** 這回合每打過 1 張牌（任何牌），傷害再加這麼多 */
      perCard?: number;
      /** 這回合每打過 1 張處理牌，多打這麼多下 */
      timesPerHandle?: number;
      /** 再加上目前的推託值 */
      fromBlock?: boolean;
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
  | { type: 'power'; power: PowerId; amount?: number }
  /** 動搖值 -amount（王老大的慰留談話） */
  | { type: 'calm'; amount: number }
  /** 這回合之後打的處理牌，每一下處理 +amount（可疊加） */
  | { type: 'momentum'; amount: number }
  /** 下一張處理牌改成打全部工作 */
  | { type: 'refactor' }
  /** 手上的雜事全部變成 cardId（這場戰鬥） */
  | { type: 'automate'; cardId: string }
  /** 下一張牌的效果再執行一次 */
  | { type: 'replay' }
  /** 手上費用最高的另一張牌，這回合費用變 0 */
  | { type: 'freeCostliest' }
  /** 永久強化手上一張處理／推託牌（數值 +UPGRADE_BONUS，戰後保留） */
  | { type: 'upgrade' }
  /** 這回合之後打的處理牌，每一下翻倍（加成算完再翻）；回合結束失去 cost 精神 */
  | { type: 'crunch'; cost: number };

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
  /** 回合結束不會被丟掉，一直卡在手上（下回合也少抽一張） */
  retain?: boolean;
  /** 交給小桓時增加的交接進度（%） */
  handoverValue: number;
  /** 只在困難／地獄模式的抽卡池出現 */
  hardOnly?: boolean;
  /** 只在地獄模式的抽卡池出現 */
  hellOnly?: boolean;
  /** 戰鬥中變出來的牌，不會出現在抽卡池 */
  token?: boolean;
}

export type Intent =
  | { type: 'pressure'; amount: number }
  | { type: 'rush' }
  | { type: 'summon'; enemyId: string }
  | { type: 'dump'; cardId: string; count: number }
  /** 話術：施壓 amount（推託可擋）＋動搖 waver（推託擋不住，甩鍋可以） */
  | { type: 'persuade'; amount: number; waver: number };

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
  /** 這回合免費（抽象化） */
  free?: boolean;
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
  /** 強度倍率（越後面的週越強；影響施壓與截止傷害） */
  power?: number;
  /** 難度加成：施壓額外 +bonus */
  bonus?: number;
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
  /** 敵人強度倍率（工作量、施壓、截止傷害） */
  enemyScale?: number;
  /** 動搖值上限：有設定才會出現動搖量表，滿了就被慰留 */
  waverMax?: number;
  /** 難度：工作量倍率 */
  workloadMul?: number;
  /** 難度：施壓 +N */
  pressureBonus?: number;
  /** 難度：截止回合數 +N（負數 = 更趕） */
  deadlineDelta?: number;
}

export interface CombatState {
  actorName: string;
  /** 敵人強度倍率 */
  enemyScale?: number;
  workloadMul?: number;
  pressureBonus?: number;
  deadlineDelta?: number;
  /** 這回合已打出的牌數（任何牌） */
  cardsPlayedThisTurn?: number;
  /** 這回合處理牌的額外加成（越做越順） */
  handleBonusTurn?: number;
  /** 這回合處理牌的翻倍層數（死線前一晚；1 層 ×2、2 層 ×3） */
  handleMultTurn?: number;
  /** 這回合結束要扣的精神（死線前一晚） */
  crunchCost?: number;
  /** 接下來幾張處理牌改成打全部（重構） */
  nextHandleAll?: number;
  /** 接下來幾張牌會再執行一次（Code Review） */
  replayNext?: number;
  /** 這場戰鬥被永久強化的牌（原本的 id） */
  upgraded?: string[];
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
  /** 心法剩幾回合（0 = 這是最後一回合，下回合開始時移除） */
  powerTurns?: Partial<Record<PowerId, number>>;
  /** 上一次結束回合時：推託擋下多少、剩多少作廢（畫面跳字用） */
  lastTurnBlock?: { blocked: number; wasted: number };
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
  /** 動搖值（只存在於王老大的慰留談話） */
  waver: number;
  waverMax: number | null;
  /** 因為動搖值滿了而輸（被慰留） */
  retained?: boolean;
  status: 'playing' | 'won' | 'lost';
  log: string[];
  seed: number;
  nextUid: number;
}
