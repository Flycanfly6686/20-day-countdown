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

export function getCard(id: string): CardDef {
  const card = CARDS.get(id);
  if (!card) throw new Error(`Unknown card: ${id}`);
  return card;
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

export function effectiveCost(state: CombatState, card: CardDef): number | null {
  if (card.cost === null) return null;
  if (card.type === 'dodge' && state.powers.dodgeDiscount && !state.dodgePlayedThisTurn) {
    return Math.max(0, card.cost - state.powers.dodgeDiscount);
  }
  return card.cost;
}

export function canPlay(state: CombatState, uid: number): boolean {
  if (state.status !== 'playing') return false;
  const inst = state.hand.find((c) => c.uid === uid);
  if (!inst) return false;
  const cost = effectiveCost(state, getCard(inst.cardId));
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

function drawCards(s: CombatState, count: number) {
  for (let i = 0; i < count; i++) {
    if (s.hand.length >= MAX_HAND) return;
    if (s.drawPile.length === 0) {
      if (s.discard.length === 0) return;
      s.drawPile = shuffle(s, s.discard);
      s.discard = [];
    }
    s.hand.push(s.drawPile.pop()!);
  }
}

function spawnEnemy(s: CombatState, defId: string) {
  const def = getEnemyDef(defId);
  s.enemies.push({
    uid: s.nextUid++,
    defId,
    name: def.name,
    workload: def.workload,
    maxWorkload: def.workload,
    deadline: def.deadline,
    maxDeadline: def.deadline,
    deadlineDamage: def.deadlineDamage,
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

function applyEffect(s: CombatState, effect: Effect, target: EnemyState | undefined) {
  switch (effect.type) {
    case 'damage': {
      const targets = effect.target === 'all' ? s.enemies : target ? [target] : [];
      const per = effect.amount + (effect.perHandle ?? 0) * s.handlesPlayedThisTurn;
      const times = effect.times ?? 1;
      for (const t of targets) {
        t.workload -= per * times;
        log(s, `　→「${t.name}」工作量 -${per}${times > 1 ? ` ×${times}` : ''}`);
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
    case 'draw':
      drawCards(s, effect.amount);
      break;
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
    case 'power':
      s.powers[effect.power] = (s.powers[effect.power] ?? 0) + (effect.amount ?? 1);
      break;
  }
}

function startTurn(s: CombatState) {
  s.block = 0;
  s.energy = s.maxEnergy + (s.powers.resignDraft ?? 0) + s.nextTurnEnergy;
  s.dodgePlayedThisTurn = false;
  s.handlesPlayedThisTurn = 0;
  const extraDraw = s.nextTurnDraw;
  s.nextTurnEnergy = 0;
  s.nextTurnDraw = 0;
  if (s.powers.headphones) s.block += 4 * s.powers.headphones;
  log(s, `── 第 ${s.turn} 回合 ──`);
  drawCards(s, s.handSize + extraDraw);
}

/** 實際施壓量（被「先釐清需求」減半） */
export function pressureOf(enemy: EnemyState, amount: number): number {
  return enemy.weakened ? Math.floor(amount / 2) : amount;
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

  switch (intent.type) {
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
  const cost = effectiveCost(s, card)!;

  let target = s.enemies.find((e) => e.uid === targetUid);
  if (needsTarget(card) && !target) target = s.enemies[0];

  s.energy -= cost;
  s.hand.splice(idx, 1);
  if (card.type === 'dodge') s.dodgePlayedThisTurn = true;
  log(s, `${s.actorName}打出「${card.name}」`);

  for (const effect of card.effects) applyEffect(s, effect, target);
  if (card.type === 'handle') s.handlesPlayedThisTurn += 1;

  if (card.exhaust || card.type === 'mindset') s.exhausted.push(inst);
  else s.discard.push(inst);

  removeFinished(s);
  checkEnd(s);
  return s;
}

export function endTurn(state: CombatState): CombatState {
  if (state.status !== 'playing') return state;
  const s = structuredClone(state);

  for (const inst of s.hand) {
    const card = getCard(inst.cardId);
    if (card.endTurnInHand) {
      log(s, `「${card.name}」還卡在手上`);
      for (const effect of card.endTurnInHand) applyEffect(s, effect, undefined);
    }
  }
  s.discard.push(...s.hand);
  s.hand = [];
  checkEnd(s);
  if (s.status !== 'playing') return s;

  enemyPhase(s);
  checkEnd(s);
  if (s.status !== 'playing') return s;

  if (s.turnLimit !== null && s.turn >= s.turnLimit) {
    s.status = 'lost';
    log(s, `⏰ ${s.turnLimit} 回合到了，工作還沒做完`);
    return s;
  }

  s.turn += 1;
  startTurn(s);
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
