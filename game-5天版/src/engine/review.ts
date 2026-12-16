/**
 * 審核式最終戰：小桓提出出牌計畫（可能含幻覺），玩家用修正額度改正後核准。
 */
import { chooseCard, pickTarget } from './ai';
import { canPlay, getCard, needsTarget, playCard, selfHarm } from './combat';
import { nextRandom } from './rng';
import type { CombatState } from './types';

export type Flaw = 'wrongTarget' | 'badCard' | 'fake';

/** confidence：小桓自稱的把握度（0–100）。有幻覺的步驟通常比較低，但會有重疊 */
export type PlanStep =
  | { kind: 'card'; uid: number; targetUid?: number; flaw?: Flaw; confidence: number }
  | { kind: 'fake'; name: string; cost: number; selfDamage: number; flaw: 'fake'; confidence: number };

export const FIXES_PER_TURN = 3;
export const FINAL_TURN_LIMIT = 5;
const MAX_STEPS = 6;
const FAKE_DAMAGE = 3;

export const FAKE_STEPS = [
  '用 AI 重寫整個系統',
  '把正式資料庫清空來優化效能',
  '回覆客戶：這是 feature 不是 bug',
  'git push --force 到 main',
  '宣布專案已完成（其實沒有）',
  '把需求轉寄回給王老大',
  '自動產生 300 頁的會議記錄',
  '把所有測試註解掉讓 CI 變綠',
];

/** 把握度範圍：[最低, 最高] */
const CONFIDENCE: Record<Flaw | 'ok', [number, number]> = {
  ok: [72, 99],
  wrongTarget: [45, 82],
  badCard: [50, 85],
  fake: [25, 60],
};

/** 每一步出現幻覺的機率：交接越完整越低，甩越多雜事越高 */
export function hallucinationRate(handover: number, choresDumped: number): number {
  const rate = 0.45 - 0.4 * (handover / 100) + 0.07 * choresDumped;
  return Math.max(0.05, Math.min(0.6, rate));
}

/** 產生小桓這回合的計畫。不會改動傳入的戰鬥狀態。 */
export function makePlan(state: CombatState, rate: number): PlanStep[] {
  let seed = (state.seed ^ (state.turn * 7919)) | 0;
  const rand = () => {
    const [v, next] = nextRandom(seed);
    seed = next;
    return v;
  };

  const confidence = (kind: Flaw | 'ok') => {
    const [lo, hi] = CONFIDENCE[kind];
    return Math.round(lo + rand() * (hi - lo));
  };

  let sim = state;
  const steps: PlanStep[] = [];
  for (let i = 0; i < MAX_STEPS && sim.status === 'playing'; i++) {
    const choice = chooseCard(sim);
    if (!choice) break;

    let step: PlanStep = { kind: 'card', uid: choice.uid, targetUid: choice.targetUid, confidence: confidence('ok') };

    if (rand() < rate) {
      const card = choice.card;
      const otherTargets = sim.enemies.filter((e) => e.uid !== choice.targetUid);
      const otherCards = sim.hand.filter((c) => c.uid !== choice.uid && canPlay(sim, c.uid));
      const options: Flaw[] = ['fake'];
      if (needsTarget(card) && otherTargets.length > 0) options.push('wrongTarget');
      if (otherCards.length > 0) options.push('badCard');
      const flaw = options[Math.floor(rand() * options.length)];

      if (flaw === 'fake') {
        step = {
          kind: 'fake',
          name: FAKE_STEPS[Math.floor(rand() * FAKE_STEPS.length)],
          cost: 1,
          selfDamage: FAKE_DAMAGE,
          flaw: 'fake',
          confidence: confidence('fake'),
        };
      } else if (flaw === 'wrongTarget') {
        // 挑最不該打的目標：工作量最高的
        const wrong = [...otherTargets].sort((a, b) => b.workload - a.workload)[0];
        step = { kind: 'card', uid: choice.uid, targetUid: wrong.uid, flaw, confidence: confidence(flaw) };
      } else {
        const pick = otherCards[Math.floor(rand() * otherCards.length)];
        const pickCard = getCard(pick.cardId);
        step = { kind: 'card', uid: pick.uid, targetUid: pickTarget(sim, pickCard)?.uid, flaw, confidence: confidence(flaw) };
      }
    }

    steps.push(step);
    sim = executeStep(sim, step, true);
  }
  return steps;
}

/** 執行一個步驟。quiet = 模擬用，不在意紀錄文字 */
export function executeStep(state: CombatState, step: PlanStep, quiet = false): CombatState {
  if (state.status !== 'playing') return state;
  if (step.kind === 'fake') return selfHarm(state, step.cost, step.selfDamage, step.name);

  const inst = state.hand.find((c) => c.uid === step.uid);
  if (!inst || !canPlay(state, step.uid)) {
    if (quiet || !inst) return state;
    const s = structuredClone(state);
    s.log.push(`${s.actorName}想打「${getCard(inst.cardId).name}」，但體力不夠`);
    return s;
  }
  const target = state.enemies.find((e) => e.uid === step.targetUid) ?? state.enemies[0];
  return playCard(state, step.uid, target?.uid);
}

// ---------- 玩家的修正（每次花 1 點額度） ----------

export function retarget(plan: PlanStep[], index: number, targetUid: number): PlanStep[] {
  return plan.map((step, i) =>
    i === index && step.kind === 'card'
      ? { ...step, targetUid, flaw: step.flaw === 'wrongTarget' ? undefined : step.flaw, confidence: 100 }
      : step,
  );
}

export function replaceCard(state: CombatState, plan: PlanStep[], index: number, uid: number): PlanStep[] {
  const inst = state.hand.find((c) => c.uid === uid);
  if (!inst) return plan;
  const target = pickTarget(state, getCard(inst.cardId));
  return plan.map((step, i) => (i === index ? { kind: 'card', uid, targetUid: target?.uid, confidence: 100 } : step));
}

export function deleteStep(plan: PlanStep[], index: number): PlanStep[] {
  return plan.filter((_, i) => i !== index);
}

/** 手上還沒被排進計畫、可以拿來換的牌 */
export function unusedHand(state: CombatState, plan: PlanStep[]) {
  const used = new Set(plan.flatMap((s) => (s.kind === 'card' ? [s.uid] : [])));
  return state.hand.filter((c) => !used.has(c.uid) && getCard(c.cardId).cost !== null);
}

export function countFlaws(plan: PlanStep[]): number {
  return plan.filter((s) => s.flaw).length;
}

/** 依 uid 找卡（計畫裡可能有小桓預期這回合才會抽到的牌） */
export function findCardId(state: CombatState, uid: number): string | undefined {
  for (const pile of [state.hand, state.drawPile, state.discard, state.exhausted]) {
    const inst = pile.find((c) => c.uid === uid);
    if (inst) return inst.cardId;
  }
  return undefined;
}
