import { canPlay, canUpgrade, damagePer, damageTimes, handleMult, isMultiHit, effectiveCost, getCard, getIntent, handleBonus, playCard, pressureOf, secondTarget } from './combat';
import type { CardDef, CombatState, EnemyState } from './types';

/** 這回合敵人會造成的可擋壓力 */
export function incomingPressure(s: CombatState): number {
  let total = 0;
  for (const e of s.enemies) {
    const intent = getIntent(e);
    if (!e.cancelled && e.redirectTo === null && (intent.type === 'pressure' || intent.type === 'persuade')) total += pressureOf(e, intent.amount);
  }
  return total;
}

function intentPressure(e: EnemyState): number {
  if (e.cancelled || e.redirectTo !== null) return 0;
  const intent = getIntent(e);
  if (intent.type === 'persuade') return pressureOf(e, intent.amount) + intent.waver * 2;
  return intent.type === 'pressure' ? pressureOf(e, intent.amount) : 0;
}

/** 動搖值越接近上限，降動搖越值錢 */
function waverUrgency(s: CombatState): number {
  if (s.waverMax === null) return 0;
  return s.waver / s.waverMax >= 0.6 ? 3 : 1.5;
}

/** 這張牌現在打出去的總傷害（含連打與心流加成） */
function damageOf(s: CombatState, e: Extract<CardDef['effects'][number], { type: 'damage' }>, card: CardDef): number {
  const mult = (s.replayNext ?? 0) > 0 ? 2 : 1;
  return damagePer(s, e, handleBonus(s, card), handleMult(s, card)) * damageTimes(s, e) * mult;
}

function singleDamage(s: CombatState, card: CardDef): number {
  let dmg = 0;
  for (const e of card.effects) if (e.type === 'damage' && e.target !== 'all') dmg += damageOf(s, e, card);
  return dmg;
}

function handCount(s: CombatState, pred: (c: CardDef) => boolean): number {
  return s.hand.filter((c) => pred(getCard(c.cardId))).length;
}

export function pickTarget(s: CombatState, card: CardDef, forced?: number | null): EnemyState | undefined {
  const forcedEnemy = s.enemies.find((e) => e.uid === forced);
  if (forcedEnemy) return forcedEnemy;

  if (card.effects.some((e) => e.type === 'redirect' || e.type === 'cancelIntent' || e.type === 'weaken')) {
    return [...s.enemies].sort((a, b) => intentPressure(b) - intentPressure(a))[0];
  }
  const dmg = singleDamage(s, card);
  const killable = s.enemies.filter((e) => e.workload <= dmg);
  const pool = killable.length > 0 ? killable : s.enemies;
  return [...pool].sort(
    (a, b) => a.deadline - b.deadline || intentPressure(b) - intentPressure(a) || a.workload - b.workload,
  )[0];
}

function scoreCard(s: CombatState, card: CardDef, target: EnemyState | undefined): number {
  const need = Math.max(0, incomingPressure(s) - s.block);
  let score = 0;

  for (const e of card.effects) {
    switch (e.type) {
      case 'damage': {
        const all = e.target === 'all' || (card.type === 'handle' && (s.nextHandleAll ?? 0) > 0);
        const targets = all ? s.enemies : target ? [target] : [];
        const amount = damageOf(s, e, card);
        for (const t of targets) {
          score += Math.min(amount, t.workload);
          if (amount >= t.workload) score += 8 + intentPressure(t) + (t.deadline <= 2 ? 10 : 0);
        }
        if (e.alsoOther && target) {
          const other = secondTarget(s, target);
          const left = other.uid === target.uid ? Math.max(0, other.workload - amount) : other.workload;
          const extra = (e.alsoOther + handleBonus(s, card)) * handleMult(s, card);
          score += Math.min(extra, left);
          if (other.uid !== target.uid && extra >= other.workload) score += 8 + intentPressure(other);
        }
        break;
      }
      case 'heal': {
        const missing = s.maxSanity - s.sanity;
        const urgency = s.sanity <= s.maxSanity * 0.4 ? 2 : 0.8;
        score += Math.min(e.amount, missing) * urgency;
        break;
      }
      case 'weaken':
        if (target) score += intentPressure(target) * 0.5 * 1.5;
        break;
      case 'purgeChores': {
        const chores = s.hand.filter((c) => getCard(c.cardId).type === 'chore').length;
        score += chores * 5;
        break;
      }
      case 'nextTurn':
        score += 4 * e.energy + 3 * e.draw;
        break;
      case 'block':
        score += Math.min(e.amount, need) * 1.5 + Math.max(0, e.amount - need) * 0.1;
        break;
      case 'draw':
        score += 3 * e.amount;
        break;
      case 'energy': {
        // 手上其他牌的總費用超過現有體力，多的體力才用得到
        const want = s.hand
          .map((c) => getCard(c.cardId))
          .filter((c) => c !== card && c.cost !== null && c.cost > 0 && c.type !== 'chore')
          .reduce((n, c) => n + (c.cost ?? 0), 0);
        const spare = s.energy - (card.cost ?? 0);
        score += want > spare ? 4 * Math.min(e.amount, want - spare) : 0;
        break;
      }
      case 'loseSanity':
        score -= e.amount * (s.sanity <= 15 ? 4 : 1.2);
        break;
      case 'handover':
        score += e.amount * 0.5;
        break;
      case 'redirect':
      case 'cancelIntent':
        if (target) score += intentPressure(target) * 1.5;
        break;
      case 'delayDeadline': {
        const targets = e.target === 'all' ? s.enemies : target ? [target] : [];
        for (const t of targets) score += t.deadline <= 2 ? t.deadlineDamage * 0.8 : 1;
        break;
      }
      case 'power':
        if (e.power === 'multitask') {
          // 牌庫裡有連打牌才值得
          const pile = [...s.hand, ...s.drawPile, ...s.discard].map((c) => getCard(c.cardId));
          const multi = pile.filter((c) => c.effects.some((x) => x.type === 'damage' && isMultiHit(x))).length;
          score += Math.min(multi, 3) * (s.turn <= 2 ? 5 : 2.5);
        } else score += (e.power === 'resignDraft' ? 1.5 : 1) * (s.turn <= 2 ? 14 : 6);
        break;
      case 'calm':
        score += Math.min(e.amount, s.waver) * waverUrgency(s);
        break;
      case 'momentum':
        score += e.amount * Math.max(0, handCount(s, (c) => c.type === 'handle') - 0) * 0.9;
        break;
      case 'refactor':
        score += s.enemies.length > 1 ? (s.enemies.length - 1) * 4 * Math.min(1, handCount(s, (c) => c.type === 'handle')) : 0;
        break;
      case 'replay':
        score += handCount(s, (c) => c.type !== 'chore' && !c.effects.some((x) => x.type === 'replay')) > 1 ? 7 : 0;
        break;
      case 'automate':
        score += handCount(s, (c) => c.type === 'chore') * 7;
        break;
      case 'freeCostliest': {
        const max = Math.max(0, ...s.hand.map((c) => (c.free ? 0 : getCard(c.cardId).cost ?? 0)));
        score += max >= 2 ? max * 4 : 0;
        break;
      }
      case 'upgrade':
        score += handCount(s, canUpgrade) > 0 ? 9 : 0;
        break;
      case 'crunch': {
        // 手上其他處理牌這回合能多打出多少；體力不夠打就不划算
        const spare = s.energy - (card.cost ?? 0);
        const extra = s.hand
          .map((c) => getCard(c.cardId))
          .filter((c) => c !== card && c.type === 'handle' && (c.cost ?? 99) <= spare)
          .reduce((n, c) => n + singleDamage(s, c) + c.effects.filter((x) => x.type === 'damage' && x.target === 'all').length * 6, 0);
        score += extra * 0.6 - e.cost * (s.sanity - e.cost <= 15 ? 4 : 1.2);
        break;
      }
      case 'slider':
        break;
    }
  }
  return score;
}

export interface AiChoice {
  uid: number;
  targetUid?: number;
  card: CardDef;
}

/** 挑出這一步最值得打的牌；沒有值得打的就回傳 null */
export function chooseCard(s: CombatState, forcedTarget?: number | null): AiChoice | null {
  let best: (AiChoice & { value: number }) | null = null;
  for (const inst of s.hand) {
    if (!canPlay(s, inst.uid)) continue;
    const card = getCard(inst.cardId);
    const target = pickTarget(s, card, forcedTarget);
    const score = scoreCard(s, card, target);
    const cost = effectiveCost(s, card, inst) ?? 0;
    const value = score / (cost + 1);
    if (score > 0.5 && (!best || value > best.value)) {
      best = { uid: inst.uid, targetUid: target?.uid, card, value };
    }
  }
  return best;
}

/** 讓 AI 打出一張牌 */
export function aiStep(
  s: CombatState,
  forcedTarget?: number | null,
): { state: CombatState; card: CardDef | null } {
  if (s.status !== 'playing') return { state: s, card: null };
  const choice = chooseCard(s, forcedTarget);
  if (!choice) return { state: s, card: null };
  return { state: playCard(s, choice.uid, choice.targetUid), card: choice.card };
}

/** 讓 AI 打完整個回合的牌（不結束回合） */
export function aiPlayTurn(s: CombatState, forcedTarget?: number | null): CombatState {
  let state = s;
  for (let i = 0; i < 20; i++) {
    const { state: next, card } = aiStep(state, forcedTarget);
    if (!card) break;
    state = next;
  }
  return state;
}
