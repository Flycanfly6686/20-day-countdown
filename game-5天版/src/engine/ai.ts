import { canPlay, effectiveCost, getCard, getIntent, playCard, pressureOf } from './combat';
import type { CardDef, CombatState, EnemyState } from './types';

/** 這回合敵人會造成的可擋壓力 */
export function incomingPressure(s: CombatState): number {
  let total = 0;
  for (const e of s.enemies) {
    const intent = getIntent(e);
    if (!e.cancelled && e.redirectTo === null && intent.type === 'pressure') total += pressureOf(e, intent.amount);
  }
  return total;
}

function intentPressure(e: EnemyState): number {
  if (e.cancelled || e.redirectTo !== null) return 0;
  const intent = getIntent(e);
  return intent.type === 'pressure' ? pressureOf(e, intent.amount) : 0;
}

/** 這張牌現在打出去的總傷害（含連打與心流加成） */
function damageOf(s: CombatState, e: { amount: number; times?: number; perHandle?: number }): number {
  return (e.amount + (e.perHandle ?? 0) * s.handlesPlayedThisTurn) * (e.times ?? 1);
}

function singleDamage(s: CombatState, card: CardDef): number {
  let dmg = 0;
  for (const e of card.effects) if (e.type === 'damage' && e.target !== 'all') dmg += damageOf(s, e);
  return dmg;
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
        const targets = e.target === 'all' ? s.enemies : target ? [target] : [];
        const amount = damageOf(s, e);
        for (const t of targets) {
          score += Math.min(amount, t.workload);
          if (amount >= t.workload) score += 8 + intentPressure(t) + (t.deadline <= 2 ? 10 : 0);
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
        const others = s.hand.filter((c) => {
          const cost = getCard(c.cardId).cost;
          return cost !== null && cost > 0;
        }).length;
        score += others > 1 ? 4 * e.amount : 0;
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
        score += (e.power === 'resignDraft' ? 1.5 : 1) * (s.turn <= 2 ? 14 : 6);
        break;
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
    const cost = effectiveCost(s, card) ?? 0;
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
