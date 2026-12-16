/**
 * 數值平衡模擬：用 AI 自動跑完整個迷你一週。
 * 執行：npm run sim
 */
import { aiPlayTurn, pickTarget } from '../src/engine/ai';
import { createCombat, endTurn, getCard, needsTarget } from '../src/engine/combat';
import {
  FIXES_PER_TURN,
  deleteStep,
  executeStep,
  findCardId,
  hallucinationRate,
  makePlan,
  replaceCard,
  retarget,
  unusedHand,
  type PlanStep,
} from '../src/engine/review';
import {
  DAYS,
  MAX_GIVE_PER_MEETING,
  MAX_SANITY,
  MIN_DECK,
  REST_HEAL,
  START_DECK,
  START_SANITY,
  battleConfig,
  decideEnding,
  finalConfig,
  isChore,
  gachaPull,
  ticketsFor,
  totalHandover,
} from '../src/engine/run';
import type { CombatState } from '../src/engine/types';

const RUNS = 1500;

type GiveStrategy = (deck: string[]) => string[];

const byValueDesc = (a: string, b: string) => getCard(b).handoverValue - getCard(a).handoverValue;

function takeUpTo(deck: string[], pick: string[]): string[] {
  const max = Math.min(MAX_GIVE_PER_MEETING, deck.length - MIN_DECK);
  return pick.slice(0, Math.max(0, max));
}

const STRATEGIES: Record<string, GiveStrategy> = {
  '每次交 3 張最強的': (deck) => takeUpTo(deck, deck.filter((c) => !isChore(c)).sort(byValueDesc)),
  '每次交 2 張最強的': (deck) => takeUpTo(deck, deck.filter((c) => !isChore(c)).sort(byValueDesc)).slice(0, 2),
  '每次交 1 強 1 基礎': (deck) => {
    const strong = deck.filter((c) => !isChore(c)).sort(byValueDesc)[0];
    const basic = deck.find((c) => c === 'grind' || c === 'seen_no_reply');
    return takeUpTo(deck, [strong, basic].filter(Boolean) as string[]);
  },
  '只交基礎牌': (deck) => takeUpTo(deck, deck.filter((c) => c === 'grind' || c === 'seen_no_reply')),
  '先甩雜事再交強牌': (deck) =>
    takeUpTo(deck, [...deck.filter(isChore), ...deck.filter((c) => !isChore(c)).sort(byValueDesc)]),
};

function remove(deck: string[], cards: string[]): string[] {
  const rest = [...deck];
  for (const c of cards) rest.splice(rest.indexOf(c), 1);
  return rest;
}

function playBattle(s: CombatState): CombatState {
  while (s.status === 'playing' && s.turn <= 40) s = endTurn(aiPlayTurn(s));
  return s;
}

/** 完美審核者：知道哪些步驟有幻覺，優先修正 */
function review(s: CombatState, plan: PlanStep[]): PlanStep[] {
  let fixes = FIXES_PER_TURN;
  const priority = (st: PlanStep) => (st.flaw === 'fake' ? 0 : st.flaw === 'badCard' ? 1 : 2);
  const flawed = plan.map((st, i) => ({ st, i })).filter((x) => x.st.flaw).sort((a, b) => priority(a.st) - priority(b.st));
  let result = plan;
  const deleted: number[] = [];
  for (const { st, i } of flawed) {
    if (fixes <= 0) break;
    fixes--;
    const idx = i - deleted.filter((d) => d < i).length;
    if (st.kind === 'card' && st.flaw === 'wrongTarget') {
      const id = findCardId(s, st.uid);
      const right = id ? pickTarget(s, getCard(id)) : undefined;
      if (right) result = retarget(result, idx, right.uid);
    } else {
      const spare = unusedHand(s, result)[0];
      if (spare) result = replaceCard(s, result, idx, spare.uid);
      else {
        result = deleteStep(result, idx);
        deleted.push(i);
      }
    }
  }
  return result;
}

/** 像真人一樣審核：只看把握度，修正最低的幾步 */
function reviewByConfidence(s: CombatState, plan: PlanStep[]): PlanStep[] {
  let result = plan;
  for (let fix = 0; fix < FIXES_PER_TURN; fix++) {
    const order = result
      .map((st, i) => ({ st, i }))
      .filter((x) => x.st.confidence < 70)
      .sort((a, b) => a.st.confidence - b.st.confidence);
    const worst = order[0];
    if (!worst) break;
    const { st, i } = worst;
    const id = st.kind === 'card' ? findCardId(s, st.uid) : undefined;
    if (st.kind === 'card' && id && needsTarget(getCard(id)) && s.enemies.length > 1) {
      const right = pickTarget(s, getCard(id));
      if (right && right.uid !== st.targetUid) {
        result = retarget(result, i, right.uid);
        continue;
      }
    }
    const spare = unusedHand(s, result)[0];
    result = spare ? replaceCard(s, result, i, spare.uid) : deleteStep(result, i);
  }
  return result;
}

function playFinal(given: string[], handover: number, chores: number, seed: number, reviewer: 'none' | 'confidence' | 'perfect') {
  let s = createCombat(finalConfig(given, seed));
  const rate = hallucinationRate(handover, chores);
  while (s.status === 'playing') {
    let plan = makePlan(s, rate);
    if (reviewer === 'perfect') plan = review(s, plan);
    if (reviewer === 'confidence') plan = reviewByConfidence(s, plan);
    for (const step of plan) s = executeStep(s, step);
    s = endTurn(s);
  }
  return s;
}

function runWeek(strategy: GiveStrategy, seed: number, reviewer: 'none' | 'confidence' | 'perfect') {
  let deck = [...START_DECK];
  let sanity = START_SANITY;
  let earned = 0;
  let slider = 0;
  const given: string[] = [];

  for (let d = 0; d < DAYS.length; d++) {
    const b = playBattle(createCombat(battleConfig(deck, DAYS[d].enemies, sanity, seed * 31 + d)));
    if (b.status === 'lost') return { collapsed: true, finalWon: false, handover: 0, ending: 'collapse' };
    sanity = Math.min(MAX_SANITY, b.sanity + REST_HEAL);
    earned += b.handoverEarned;
    slider += b.slider;
    // 戰鬥中被塞的雜事留在牌組裡
    deck = [...deck, ...[...b.drawPile, ...b.hand, ...b.discard].map((c) => c.cardId).filter(isChore)];

    deck.push(...gachaPull(seed * 17 + d, ticketsFor(b).total));

    const give = strategy(deck);
    deck = remove(deck, give);
    given.push(...give);
  }

  const chores = given.filter(isChore).length;
  slider += chores * -2;
  const handover = totalHandover(given, earned);
  const f = playFinal(given, handover, chores, seed, reviewer);
  const finalWon = f.status === 'won';
  const ending = decideEnding({ collapsed: false, finalWon, handover, slider }).id;
  return { collapsed: false, finalWon, handover, ending };
}

console.log(`\n=== 迷你一週（AI 代打，每種策略 ${RUNS} 局）===`);
console.log('策略'.padEnd(18), '撐過三天', '驗收勝率：不審核', '看把握度審核', '完美審核', '平均交接');
for (const [name, strategy] of Object.entries(STRATEGIES)) {
  let survived = 0;
  const wins = { none: 0, confidence: 0, perfect: 0 };
  let handover = 0;
  for (let seed = 1; seed <= RUNS; seed++) {
    for (const reviewer of ['none', 'confidence', 'perfect'] as const) {
      const r = runWeek(strategy, seed, reviewer);
      if (r.finalWon) wins[reviewer]++;
      if (reviewer === 'perfect') {
        if (!r.collapsed) survived++;
        handover += r.handover;
      }
    }
  }
  const pct = (n: number) => `${((n / RUNS) * 100).toFixed(1)}%`.padStart(7);
  console.log(name.padEnd(16), pct(survived), '     ', pct(wins.none), '      ', pct(wins.confidence), '   ', pct(wins.perfect), '   ', `${(handover / RUNS).toFixed(0)}%`);
}
console.log('');
