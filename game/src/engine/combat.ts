import cardsData from '../data/cards.json';
import enemiesData from '../data/enemies.json';
import { nextRandom } from './rng';
import type {
  CardDef,
  CardInstance,
  CombatConfig,
  CombatState,
  Effect,
  EnemyDef,
  EnemyState,
  Intent,
  PowerId,
} from './types';

const MAX_HAND = 10;
const MAX_ENEMIES = 4;
const SLIDER_LIMIT = 10;

const CARDS = new Map((cardsData as CardDef[]).map((c) => [c.id, c]));
const ENEMIES = new Map((enemiesData as EnemyDef[]).map((e) => [e.id, e]));

export function allCards(): CardDef[] {
  return [...CARDS.values()];
}

/** 小桓的穩定度、小穎的精神 */
export function sanityLabel(state: CombatState): string {
  return state.actorName === '小桓' ? '穩定度' : '精神';
}

/** 升級套件：強化後的牌 id 是原本的 id 加上「+」 */
export const UPGRADE_BONUS = 3;
/** 爆肝模式：每層讓處理 +2，每回合開始扣 2 精神 */
export const OVERDRIVE_DAMAGE = 2;
export const OVERDRIVE_COST = 2;
/** 心法持續的回合數：打出的這回合之後再撐 3 個回合，再打一張會疊加並重設 */
export const POWER_TURNS = 3;
export const POWER_NAMES: Record<PowerId, string> = {
  dodgeDiscount: '反正要走了',
  headphones: '耳機一戴',
  resignDraft: '離職信草稿',
  overdrive: '爆肝模式',
  multitask: '多開視窗',
};
const UPGRADED = new Map<string, CardDef>();

export function isUpgraded(id: string): boolean {
  return id.endsWith('+');
}

export function baseCardId(id: string): string {
  return id.replace(/\+$/, '');
}

/** 能被升級套件強化的牌：有處理或推託數值、還沒強化過、不是戰鬥中變出來的 */
export function canUpgrade(card: CardDef): boolean {
  return !isUpgraded(card.id) && !card.token && card.cost !== null && card.effects.some((e) => e.type === 'damage' || e.type === 'block');
}

function upgradedDef(base: CardDef): CardDef {
  const hasDamage = base.effects.some((e) => e.type === 'damage');
  const hasBlock = base.effects.some((e) => e.type === 'block');
  const parts = [hasDamage ? `處理 +${UPGRADE_BONUS}` : '', hasBlock ? `推託 +${UPGRADE_BONUS}` : ''].filter(Boolean).join('、');
  return {
    ...base,
    id: base.id + '+',
    name: base.name + '+',
    text: `${base.text}（已強化：${parts}）`,
    effects: base.effects.map((e) =>
      e.type === 'damage' || e.type === 'block' ? { ...e, amount: e.amount + UPGRADE_BONUS } : e,
    ),
  };
}

export function getCard(id: string): CardDef {
  const card = CARDS.get(id);
  if (card) return card;
  if (isUpgraded(id)) {
    let up = UPGRADED.get(id);
    if (!up) {
      up = upgradedDef(getCard(baseCardId(id)));
      UPGRADED.set(id, up);
    }
    return up;
  }
  throw new Error(`Unknown card: ${id}`);
}

export function getEnemyDef(id: string): EnemyDef {
  const def = ENEMIES.get(id);
  if (!def) throw new Error(`Unknown enemy: ${id}`);
  return def;
}

export function getIntent(enemy: EnemyState): Intent {
  const { intents } = getEnemyDef(enemy.defId);
  return intents[enemy.intentIndex % intents.length];
}

/** 這回合結束後的截止倒數（被催促且沒被擋掉/甩鍋時多扣 1）。<= 0 代表這回合結束就到期。 */
export function deadlineAfterTurn(enemy: EnemyState): number {
  const intent = getIntent(enemy);
  const rushing = intent.type === 'rush' && !enemy.cancelled && enemy.redirectTo === null;
  return enemy.deadline - 1 - (rushing ? 1 : 0);
}

export function needsTarget(card: CardDef): boolean {
  return card.effects.some(
    (e) =>
      (e.type === 'damage' && e.target !== 'all') ||
      e.type === 'redirect' ||
      e.type === 'cancelIntent' ||
      e.type === 'weaken' ||
      (e.type === 'delayDeadline' && e.target !== 'all'),
  );
}

export function effectiveCost(state: CombatState, card: CardDef, inst?: CardInstance): number | null {
  if (card.cost === null) return null;
  if (inst?.free) return 0;
  if (card.type === 'dodge' && state.powers.dodgeDiscount && !state.dodgePlayedThisTurn) {
    return Math.max(0, card.cost - state.powers.dodgeDiscount);
  }
  return card.cost;
}

export function canPlay(state: CombatState, uid: number): boolean {
  if (state.status !== 'playing') return false;
  const inst = state.hand.find((c) => c.uid === uid);
  if (!inst) return false;
  const cost = effectiveCost(state, getCard(inst.cardId), inst);
  return cost !== null && cost <= state.energy;
}

// ---------- 內部工具（直接修改傳入的草稿狀態） ----------

function rand(s: CombatState): number {
  const [value, next] = nextRandom(s.seed);
  s.seed = next;
  return value;
}

function shuffle<T>(s: CombatState, arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand(s) * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function log(s: CombatState, line: string) {
  s.log.push(line);
}

function makeCard(s: CombatState, cardId: string): CardInstance {
  return { uid: s.nextUid++, cardId };
}

/** 回傳實際抽到幾張 */
function drawCards(s: CombatState, count: number): number {
  for (let i = 0; i < count; i++) {
    if (s.hand.length >= MAX_HAND) return i;
    if (s.drawPile.length === 0) {
      if (s.discard.length === 0) return i;
      s.drawPile = shuffle(s, s.discard);
      s.discard = [];
    }
    s.hand.push(s.drawPile.pop()!);
  }
  return count;
}

function spawnEnemy(s: CombatState, defId: string) {
  const def = getEnemyDef(defId);
  const power = s.enemyScale ?? 1;
  const workload = Math.round(def.workload * power * (s.workloadMul ?? 1));
  const deadline = Math.max(2, def.deadline + (s.deadlineDelta ?? 0));
  s.enemies.push({
    uid: s.nextUid++,
    defId,
    name: def.name,
    power,
    bonus: s.pressureBonus || undefined,
    workload,
    maxWorkload: workload,
    deadline,
    maxDeadline: deadline,
    deadlineDamage: Math.round(def.deadlineDamage * power),
    intentIndex: 0,
    redirectTo: null,
    cancelled: false,
    weakened: false,
  });
}

function removeFinished(s: CombatState) {
  for (const e of s.enemies) {
    if (e.workload <= 0) log(s, `✅「${e.name}」處理完畢`);
  }
  s.enemies = s.enemies.filter((e) => e.workload > 0);
}

function checkEnd(s: CombatState) {
  if (s.status !== 'playing') return;
  if (s.waverMax !== null && s.waver >= s.waverMax) {
    s.waver = s.waverMax;
    s.status = 'lost';
    s.retained = true;
    log(s, `🪤 ${s.actorName}動搖了……「好吧，我再想想。」`);
    return;
  }
  if (s.sanity <= 0) {
    s.sanity = 0;
    s.status = 'lost';
    log(s, `💀 ${s.actorName}撐不住了`);
  } else if (s.enemies.length === 0) {
    s.status = 'won';
    log(s, `🎉 所有工作都處理完了`);
  }
}

function dealToActor(s: CombatState, amount: number, source: string) {
  const blocked = Math.min(s.block, amount);
  s.block -= blocked;
  const taken = amount - blocked;
  s.sanity -= taken;
  log(s, `「${source}」施壓 ${amount}（推託擋下 ${blocked}，精神 -${taken}）`);
}

/** 「再對另一件工作」的對象：最快做完的那件；只有一件就是同一件 */
export function secondTarget(s: CombatState, target: EnemyState): EnemyState {
  const others = s.enemies.filter((e) => e.uid !== target.uid && e.workload > 0);
  if (others.length === 0) return target;
  return [...others].sort((a, b) => a.workload - b.workload)[0];
}

/** 一張處理牌現在享有的額外加成（越做越順＋爆肝模式） */
export function handleBonus(s: CombatState, card: CardDef): number {
  if (card.type !== 'handle') return 0;
  return (s.handleBonusTurn ?? 0) + OVERDRIVE_DAMAGE * (s.powers.overdrive ?? 0);
}

/** 一張處理牌現在的倍率（死線前一晚） */
export function handleMult(s: CombatState, card: CardDef): number {
  return card.type === 'handle' ? 1 + (s.handleMultTurn ?? 0) : 1;
}

/** 這個傷害效果現在每下會處理多少 */
export function damagePer(s: CombatState, effect: Extract<Effect, { type: 'damage' }>, bonus: number, mult = 1): number {
  return mult * (
    effect.amount +
    (effect.perHandle ?? 0) * s.handlesPlayedThisTurn +
    (effect.perCard ?? 0) * (s.cardsPlayedThisTurn ?? 0) +
    (effect.fromBlock ? s.block : 0) +
    bonus
  );
}

/** 連打的牌（一次打 2 下以上）：多開視窗每層讓它多打 1 下 */
export function isMultiHit(effect: Extract<Effect, { type: 'damage' }>): boolean {
  return (effect.times ?? 1) > 1 || (effect.timesPerHandle ?? 0) > 0;
}

/** 這個傷害效果現在會打幾下 */
export function damageTimes(s: CombatState, effect: Extract<Effect, { type: 'damage' }>): number {
  const base = (effect.times ?? 1) + (effect.timesPerHandle ?? 0) * s.handlesPlayedThisTurn;
  return base + (isMultiHit(effect) ? s.powers.multitask ?? 0 : 0);
}

function applyEffect(s: CombatState, effect: Effect, target: EnemyState | undefined, bonus = 0, self?: CardInstance, mult = 1) {
  switch (effect.type) {
    case 'damage': {
      const targets = effect.target === 'all' ? s.enemies : target ? [target] : [];
      const per = damagePer(s, effect, bonus, mult);
      const times = damageTimes(s, effect);
      for (const t of targets) {
        t.workload -= per * times;
        log(s, `　→「${t.name}」工作量 -${per}${times > 1 ? ` ×${times}` : ''}`);
      }
      if (effect.alsoOther && target) {
        const other = secondTarget(s, target);
        const extra = (effect.alsoOther + bonus) * mult;
        other.workload -= extra;
        log(s, `　→「${other.name}」工作量 -${extra}`);
      }
      break;
    }
    case 'heal': {
      const healed = Math.max(0, Math.min(effect.amount, s.maxSanity - s.sanity));
      s.sanity += healed;
      log(s, `　→ ${s.actorName}${sanityLabel(s)} +${healed}`);
      break;
    }
    case 'weaken':
      if (target) {
        target.weakened = true;
        log(s, `　→「${target.name}」這回合施壓減半`);
      }
      break;
    case 'purgeChores': {
      const chores = s.hand.filter((c) => getCard(c.cardId).type === 'chore');
      s.hand = s.hand.filter((c) => getCard(c.cardId).type !== 'chore');
      s.exhausted.push(...chores);
      if (chores.length > 0) {
        log(s, `　→ 一口氣處理掉 ${chores.length} 張雜事`);
        s.sanity = Math.min(s.maxSanity, s.sanity + chores.length * effect.healPer);
        drawCards(s, chores.length * effect.drawPer);
      }
      break;
    }
    case 'nextTurn':
      s.nextTurnEnergy += effect.energy;
      s.nextTurnDraw += effect.draw;
      break;
    case 'block':
      s.block += effect.amount;
      break;
    case 'draw': {
      const got = drawCards(s, effect.amount);
      if (got > 0) log(s, `　→ 抽了 ${got} 張`);
      if (got < effect.amount) log(s, s.hand.length >= MAX_HAND ? `　→ 手牌滿了（${MAX_HAND} 張），沒抽到` : '　→ 牌庫和棄牌堆都沒牌了，沒抽到');
      break;
    }
    case 'energy':
      s.energy += effect.amount;
      break;
    case 'loseSanity':
      s.sanity -= effect.amount;
      log(s, `　→ ${s.actorName}精神 -${effect.amount}`);
      break;
    case 'handover':
      s.handoverEarned += effect.amount;
      break;
    case 'slider':
      s.slider = Math.max(-SLIDER_LIMIT, Math.min(SLIDER_LIMIT, s.slider + effect.amount));
      break;
    case 'redirect': {
      if (!target) break;
      const others = s.enemies.filter((e) => e.uid !== target.uid && e.workload > 0);
      if (others.length > 0) {
        const to = others[Math.floor(rand(s) * others.length)];
        target.redirectTo = to.uid;
        target.cancelled = false;
        log(s, `　→「${target.name}」的行動甩給了「${to.name}」`);
      } else {
        target.cancelled = true;
        log(s, `　→「${target.name}」的行動被擋掉了`);
      }
      break;
    }
    case 'cancelIntent':
      if (target) {
        target.cancelled = true;
        target.redirectTo = null;
        log(s, `　→「${target.name}」的行動被擋掉了`);
      }
      break;
    case 'delayDeadline': {
      const targets = effect.target === 'all' ? s.enemies : target ? [target] : [];
      for (const t of targets) t.deadline += effect.amount;
      break;
    }
    case 'calm':
      if (s.waverMax !== null) {
        const down = Math.min(s.waver, effect.amount);
        s.waver -= down;
        log(s, `　→ 動搖值 -${down}`);
      }
      break;
    case 'power':
      s.powers[effect.power] = (s.powers[effect.power] ?? 0) + (effect.amount ?? 1);
      s.powerTurns = { ...s.powerTurns, [effect.power]: POWER_TURNS };
      log(s, `　→ 心法「${POWER_NAMES[effect.power]}」生效 ${POWER_TURNS} 回合`);
      break;
    case 'momentum':
      s.handleBonusTurn = (s.handleBonusTurn ?? 0) + effect.amount;
      log(s, `　→ 這回合處理牌每一下處理 +${s.handleBonusTurn}`);
      break;
    case 'crunch':
      s.handleMultTurn = (s.handleMultTurn ?? 0) + 1;
      s.crunchCost = (s.crunchCost ?? 0) + effect.cost;
      log(s, `　→ 這回合處理牌每一下 ×${1 + s.handleMultTurn}，回合結束失去 ${s.crunchCost} 精神`);
      break;
    case 'refactor':
      s.nextHandleAll = (s.nextHandleAll ?? 0) + 1;
      log(s, '　→ 下一張處理牌會打全部工作');
      break;
    case 'replay':
      s.replayNext = (s.replayNext ?? 0) + 1;
      log(s, '　→ 下一張牌會再執行一次');
      break;
    case 'automate': {
      let n = 0;
      for (const c of s.hand) {
        if (getCard(c.cardId).type === 'chore') {
          c.cardId = effect.cardId;
          n++;
        }
      }
      log(s, n > 0 ? `　→ ${n} 張雜事變成「${getCard(effect.cardId).name}」` : '　→ 手上沒有雜事可以自動化');
      break;
    }
    case 'freeCostliest': {
      const pick = s.hand
        .filter((c) => c !== self && !c.free)
        .map((c) => ({ c, cost: effectiveCost(s, getCard(c.cardId)) ?? -1 }))
        .filter((x) => x.cost > 0)
        .sort((a, b) => b.cost - a.cost)[0];
      if (pick) {
        pick.c.free = true;
        log(s, `　→「${getCard(pick.c.cardId).name}」這回合費用變 0`);
      } else {
        log(s, '　→ 手上沒有要花體力的牌');
      }
      break;
    }
    case 'upgrade': {
      const pick = s.hand
        .filter((c) => c !== self && canUpgrade(getCard(c.cardId)))
        .sort((a, b) => (getCard(b.cardId).cost ?? 0) - (getCard(a.cardId).cost ?? 0))[0];
      if (pick) {
        const from = pick.cardId;
        pick.cardId = from + '+';
        s.upgraded = [...(s.upgraded ?? []), from];
        log(s, `　→「${getCard(from).name}」永久強化成「${getCard(pick.cardId).name}」`);
      } else {
        log(s, '　→ 手上沒有可以強化的牌');
      }
      break;
    }
  }
}

/** 回合開始：過期的心法移除，其餘倒數 1 */
function tickPowers(s: CombatState) {
  const turns = { ...s.powerTurns };
  for (const p of Object.keys(s.powers) as PowerId[]) {
    const left = turns[p] ?? POWER_TURNS; // 舊存檔沒有回合數：從現在開始算
    if (left <= 0) {
      delete s.powers[p];
      delete turns[p];
      log(s, `✨ 心法「${POWER_NAMES[p]}」效果結束`);
    } else {
      turns[p] = left - 1;
    }
  }
  s.powerTurns = turns;
}

function startTurn(s: CombatState) {
  s.block = 0;
  if (s.turn > 1) tickPowers(s);
  s.energy = s.maxEnergy + (s.powers.resignDraft ?? 0) + s.nextTurnEnergy;
  s.dodgePlayedThisTurn = false;
  s.handlesPlayedThisTurn = 0;
  s.cardsPlayedThisTurn = 0;
  s.handleBonusTurn = 0;
  s.handleMultTurn = 0;
  s.crunchCost = 0;
  const extraDraw = s.nextTurnDraw;
  s.nextTurnEnergy = 0;
  s.nextTurnDraw = 0;
  if (s.powers.headphones) s.block += 4 * s.powers.headphones;
  log(s, `── 第 ${s.turn} 回合 ──`);
  if (s.powers.overdrive) {
    const cost = OVERDRIVE_COST * s.powers.overdrive;
    s.sanity -= cost;
    log(s, `🔥 爆肝模式：精神 -${cost}`);
  }
  // 卡在手上的牌佔掉抽牌的位置
  const stuck = s.hand.filter((c) => getCard(c.cardId).retain).length;
  drawCards(s, Math.max(0, s.handSize + extraDraw - stuck));
}

/** 實際施壓量（被「先釐清需求」減半） */
export function pressureOf(enemy: EnemyState, amount: number): number {
  const scaled = Math.round(amount * (enemy.power ?? 1)) + (enemy.bonus ?? 0);
  return enemy.weakened ? Math.floor(scaled / 2) : scaled;
}

function applyIntent(s: CombatState, enemy: EnemyState, intent: Intent) {
  if (enemy.cancelled) {
    log(s, `「${enemy.name}」的行動被擋掉，什麼都沒發生`);
    return;
  }
  const redirectTarget =
    enemy.redirectTo !== null
      ? s.enemies.find((e) => e.uid === enemy.redirectTo && e.workload > 0)
      : undefined;
  if (enemy.redirectTo !== null && !redirectTarget) {
    log(s, `「${enemy.name}」的行動被甩出去了，但接鍋的工作已經做完，行動落空`);
    return;
  }

  switch (intent.type) {
    case 'persuade': {
      const amount = pressureOf(enemy, intent.amount);
      if (redirectTarget) {
        redirectTarget.workload -= amount;
        log(s, `「${enemy.name}」的話術被甩到「${redirectTarget.name}」身上`);
      } else {
        dealToActor(s, amount, enemy.name);
        if (s.waverMax !== null) {
          s.waver = Math.min(s.waverMax, s.waver + intent.waver);
          log(s, `🪤「${enemy.name}」的話術讓你動搖了（動搖值 +${intent.waver}）`);
        }
      }
      break;
    }
    case 'pressure': {
      const amount = pressureOf(enemy, intent.amount);
      if (redirectTarget) {
        redirectTarget.workload -= amount;
        log(s, `「${enemy.name}」的 ${amount} 壓力被甩到「${redirectTarget.name}」身上`);
      } else {
        dealToActor(s, amount, enemy.name);
      }
      break;
    }
    case 'rush':
      if (redirectTarget) {
        log(s, `「${enemy.name}」想催促，但被甩鍋了`);
      } else {
        enemy.deadline -= 1;
        log(s, `⏩「${enemy.name}」催你：截止時間多倒數 1（剩 ${Math.max(0, enemy.deadline - 1)}）`);
      }
      break;
    case 'summon':
      if (redirectTarget) {
        log(s, `「${enemy.name}」想追加工作，但被甩鍋了`);
      } else if (s.enemies.length < MAX_ENEMIES) {
        spawnEnemy(s, intent.enemyId);
        log(s, `「${enemy.name}」追加了「${getEnemyDef(intent.enemyId).name}」`);
      }
      break;
    case 'dump':
      if (redirectTarget) {
        log(s, `「${enemy.name}」想塞雜事，但被甩鍋了`);
      } else {
        for (let i = 0; i < intent.count; i++) s.discard.push(makeCard(s, intent.cardId));
        log(s, `「${enemy.name}」塞了 ${intent.count} 張「${getCard(intent.cardId).name}」給${s.actorName}`);
      }
      break;
  }
}

function enemyPhase(s: CombatState) {
  for (const enemy of [...s.enemies]) {
    if (enemy.workload <= 0) continue;
    applyIntent(s, enemy, getIntent(enemy));
    enemy.intentIndex++;
    enemy.redirectTo = null;
    enemy.cancelled = false;
    enemy.weakened = false;
  }
  removeFinished(s);

  for (const enemy of s.enemies) {
    enemy.deadline -= 1;
    if (enemy.deadline <= 0) {
      s.sanity -= enemy.deadlineDamage;
      log(s, `⏰「${enemy.name}」截止時間到！精神 -${enemy.deadlineDamage}`);
      enemy.deadline = enemy.maxDeadline;
    }
  }
}

// ---------- 對外 API（不修改傳入的狀態，回傳新狀態） ----------

export function createCombat(config: CombatConfig): CombatState {
  const s: CombatState = {
    actorName: config.actorName,
    turn: 1,
    energy: config.energy,
    maxEnergy: config.energy,
    sanity: config.sanity,
    maxSanity: config.maxSanity,
    block: 0,
    handSize: config.handSize,
    drawPile: [],
    hand: [],
    discard: [],
    exhausted: [],
    enemies: [],
    powers: {},
    dodgePlayedThisTurn: false,
    handlesPlayedThisTurn: 0,
    nextTurnEnergy: 0,
    nextTurnDraw: 0,
    handoverEarned: 0,
    slider: 0,
    turnLimit: config.turnLimit ?? null,
    waver: 0,
    waverMax: config.waverMax ?? null,
    enemyScale: config.enemyScale ?? 1,
    workloadMul: config.workloadMul ?? 1,
    pressureBonus: config.pressureBonus ?? 0,
    deadlineDelta: config.deadlineDelta ?? 0,
    cardsPlayedThisTurn: 0,
    handleBonusTurn: 0,
    nextHandleAll: 0,
    replayNext: 0,
    upgraded: [],
    status: 'playing',
    log: [],
    seed: config.seed,
    nextUid: 1,
  };
  s.drawPile = shuffle(
    s,
    config.deck.map((id) => {
      getCard(id); // 檢查卡片存在
      return makeCard(s, id);
    }),
  );
  for (const id of config.enemies) spawnEnemy(s, id);
  startTurn(s);
  return s;
}

export function playCard(state: CombatState, uid: number, targetUid?: number): CombatState {
  if (!canPlay(state, uid)) return state;
  const s = structuredClone(state);
  const idx = s.hand.findIndex((c) => c.uid === uid);
  const inst = s.hand[idx];
  const card = getCard(inst.cardId);
  const cost = effectiveCost(s, card, inst)!;

  let target = s.enemies.find((e) => e.uid === targetUid);
  if (needsTarget(card) && !target) target = s.enemies[0];

  s.energy -= cost;
  s.hand.splice(idx, 1);
  inst.free = undefined;
  if (card.type === 'dodge') s.dodgePlayedThisTurn = true;
  log(s, `${s.actorName}打出「${card.name}」`);

  let effects = card.effects;
  if (card.type === 'handle' && (s.nextHandleAll ?? 0) > 0 && effects.some((e) => e.type === 'damage')) {
    s.nextHandleAll! -= 1;
    effects = effects.map((e) => (e.type === 'damage' ? { ...e, target: 'all' as const, alsoOther: undefined } : e));
    log(s, '　→ 重構生效：這張改成打全部工作');
  }
  const bonus = handleBonus(s, card);
  const mult = handleMult(s, card);
  for (const effect of effects) applyEffect(s, effect, target, bonus, inst, mult);
  const isReplayCard = card.effects.some((e) => e.type === 'replay');
  if (!isReplayCard && (s.replayNext ?? 0) > 0) {
    s.replayNext! -= 1;
    log(s, '　→ Code Review：再執行一次');
    if (target && target.workload <= 0) target = s.enemies.find((e) => e.workload > 0);
    for (const effect of effects) applyEffect(s, effect, target, bonus, inst, mult);
  }
  if (card.type === 'handle') s.handlesPlayedThisTurn += 1;
  s.cardsPlayedThisTurn = (s.cardsPlayedThisTurn ?? 0) + 1;

  if (card.exhaust ?? card.type === 'mindset') s.exhausted.push(inst);
  else s.discard.push(inst);

  removeFinished(s);
  checkEnd(s);
  return s;
}

export function endTurn(state: CombatState): CombatState {
  if (state.status !== 'playing') return state;
  const s = structuredClone(state);
  const blockAtEnd = s.block;
  s.lastTurnBlock = undefined;

  for (const inst of s.hand) {
    const card = getCard(inst.cardId);
    if (card.endTurnInHand) {
      log(s, `「${card.name}」還卡在手上`);
      for (const effect of card.endTurnInHand) applyEffect(s, effect, undefined);
    }
  }
  if (s.crunchCost) {
    s.sanity -= s.crunchCost;
    log(s, `⏰ 死線前一晚的代價：${s.actorName}精神 -${s.crunchCost}`);
    s.crunchCost = 0;
  }
  for (const inst of s.hand) inst.free = undefined;
  // 會卡在手上的牌（例如野格的簽核單）不丟，其他的進棄牌堆
  const stuck = s.hand.filter((c) => getCard(c.cardId).retain);
  if (stuck.length > 0) log(s, `「${[...new Set(stuck.map((c) => getCard(c.cardId).name))].join('、')}」還卡在手上，佔掉一個位置`);
  s.discard.push(...s.hand.filter((c) => !getCard(c.cardId).retain));
  s.hand = stuck;
  checkEnd(s);
  if (s.status !== 'playing') return s;

  enemyPhase(s);
  checkEnd(s);
  if (s.status !== 'playing') return s;

  // 推託只撐到這回合：記下擋了多少、剩多少作廢
  s.lastTurnBlock = { blocked: blockAtEnd - s.block, wasted: s.block };
  if (s.block > 0) log(s, `🛡️ 回合結束：沒用到的 ${s.block} 推託作廢`);

  if (s.turnLimit !== null && s.turn >= s.turnLimit) {
    s.status = 'lost';
    log(s, `⏰ ${s.turnLimit} 回合到了，工作還沒做完`);
    return s;
  }

  s.turn += 1;
  startTurn(s);
  checkEnd(s);
  return s;
}

/** 小桓憑空捏造的步驟：花體力、扣自己穩定度 */
export function selfHarm(state: CombatState, energyCost: number, damage: number, line: string): CombatState {
  if (state.status !== 'playing') return state;
  const s = structuredClone(state);
  if (s.energy < energyCost) {
    log(s, `${s.actorName}想「${line}」，但體力不夠`);
    return s;
  }
  s.energy -= energyCost;
  s.sanity -= damage;
  log(s, `🌀 ${s.actorName}執行「${line}」……一本正經地胡說八道（穩定度 -${damage}）`);
  checkEnd(s);
  return s;
}

/** 場外指導：換牌（把手上 1 張丟掉，重抽 1 張） */
export function discardAndDraw(state: CombatState, uid: number): CombatState {
  const idx = state.hand.findIndex((c) => c.uid === uid);
  if (idx < 0 || state.status !== 'playing') return state;
  const s = structuredClone(state);
  const [inst] = s.hand.splice(idx, 1);
  s.discard.push(inst);
  log(s, `📣 場外指導：把「${getCard(inst.cardId).name}」換掉`);
  drawCards(s, 1);
  return s;
}

/** 場外指導：喊暫停（獲得推託，直接結束回合） */
export function pauseTurn(state: CombatState, block: number): CombatState {
  if (state.status !== 'playing') return state;
  const s = structuredClone(state);
  s.block += block;
  log(s, `📣 場外指導：喊暫停！${s.actorName}獲得 ${block} 推託`);
  return endTurn(s);
}

export interface EndTurnForecast {
  /** 會打到自己的施壓總和 */
  pressure: number;
  /** 推託擋下的量 */
  blocked: number;
  /** 截止到期的傷害（擋不住） */
  deadline: number;
  /** 卡在手上的雜事扣的精神 */
  chores: number;
  /** 動搖值增加 */
  waver: number;
  /** 死線前一晚的代價 */
  crunch: number;
  /** 總共會扣的精神 */
  total: number;
}

/** 現在按「結束回合」，預計會發生什麼 */
export function forecastEndTurn(s: CombatState): EndTurnForecast {
  let pressure = 0;
  let waver = 0;
  for (const e of s.enemies) {
    if (e.workload <= 0 || e.cancelled || e.redirectTo !== null) continue;
    const intent = getIntent(e);
    if (intent.type === 'pressure') pressure += pressureOf(e, intent.amount);
    if (intent.type === 'persuade') {
      pressure += pressureOf(e, intent.amount);
      waver += intent.waver;
    }
  }
  let chores = 0;
  for (const inst of s.hand) {
    for (const eff of getCard(inst.cardId).endTurnInHand ?? []) if (eff.type === 'loseSanity') chores += eff.amount;
  }
  const deadline = s.enemies.filter((e) => e.workload > 0 && deadlineAfterTurn(e) <= 0).reduce((n, e) => n + e.deadlineDamage, 0);
  const blocked = Math.min(s.block, pressure);
  const crunch = s.crunchCost ?? 0;
  return { pressure, blocked, deadline, chores, crunch, waver: s.waverMax === null ? 0 : waver, total: pressure - blocked + deadline + chores + crunch };
}

/** 意圖的完整說明，例如「回合結束時：扣你 4 精神（推託可擋）」 */
export function describeIntent(state: CombatState, enemy: EnemyState): string {
  if (enemy.cancelled) return '這回合的行動已被擋掉';
  const intent = getIntent(enemy);
  const who = state.actorName === '小桓' ? '小桓' : '你';
  let text: string;
  switch (intent.type) {
    case 'pressure': {
      const amount = pressureOf(enemy, intent.amount);
      text = `回合結束時：扣${who} ${amount} ${sanityLabel(state)}（推託可擋）${enemy.weakened ? '［已減半］' : ''}`;
      break;
    }
    case 'persuade': {
      const amount = pressureOf(enemy, intent.amount);
      text = `回合結束時：話術！扣${who} ${amount} ${sanityLabel(state)}（推託可擋），動搖值 +${intent.waver}（推託擋不住，甩鍋可以）${enemy.weakened ? '［施壓已減半］' : ''}`;
      break;
    }
    case 'rush':
      text = '回合結束時：催你！⏰ 截止時間這回合會倒數 2 格';
      break;
    case 'summon':
      text = `回合結束時：追加一件工作「${getEnemyDef(intent.enemyId).name}」`;
      break;
    case 'dump':
      text = `回合結束時：塞 ${intent.count} 張「${getCard(intent.cardId).name}」進${who}的牌組`;
      break;
  }
  if (enemy.redirectTo !== null) {
    const to = state.enemies.find((e) => e.uid === enemy.redirectTo);
    if (to) text += ` → 已甩給「${to.name}」`;
  }
  return text;
}
