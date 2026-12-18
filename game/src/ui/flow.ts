/**
 * 20 天流程：每個函式接收目前的進度，回傳下一步的進度（不修改原本的物件）。
 * App 只負責畫面，什麼時候去哪裡都在這裡決定。
 */
import { xiaohuanStats, type BrawlStats, type ChoreTraits } from '../brawl/brawl';
import {
  BASE_TICKETS_BY_KIND,
  BONUS_TICKETS_BY_KIND,
  BOSS_SCENES,
  encounterFor,
  isFriday,
  makeCalendar,
  MORNING_SCENES,
  TOTAL_DAYS,
  WEEKEND_SCENES,
  weekdayOf,
  weekOf,
  type BattleKind,
  type NodeKind,
} from '../engine/calendar';
import { allCards, createCombat, getCard } from '../engine/combat';
import { getEvent, pickEvent } from '../engine/events';
import {
  CHORE_DUMP_SLIDER,
  DAYOFF_OFFLINE_SLIDER,
  DAYOFF_REMOTE_SLIDER,
  LUNCH_HEAL,
  MAX_GIVE_PER_MEETING,
  MAX_SANITY,
  MEETING_MAX_GIVE,
  REST_HEAL,
  START_DECK,
  START_SANITY,
  WEEKEND_HEAL,
  battleConfig,
  choresKept,
  difficultyDef,
  decideEnding,
  gachaPull,
  isChore,
  ticketsFor,
  totalHandover,
  type DayOffId,
  type Difficulty,
  MIN_DECK,
  SHRED_MAX,
} from '../engine/run';
import type { CombatState } from '../engine/types';
import type { RunState, StoryNext } from './save';

const newSeed = () => Math.floor(Math.random() * 1_000_000_000);

export function freshRun(seed = newSeed(), difficulty: Difficulty = 'normal'): RunState {
  return {
    phase: 'story',
    difficulty,
    story: { id: 'opening', step: 0, then: { kind: 'intro' } },
    day: 0,
    calendar: makeCalendar(seed),
    history: [],
    deck: START_DECK,
    sanity: difficulty === 'normal' ? START_SANITY : difficultyDef(difficulty).startSanity,
    earned: 0,
    bonusHandover: 0,
    slider: 0,
    given: [],
    battle: null,
    pulls: [],
    revealed: [],
    ticketReasons: [],
    picked: [],
    meetingMax: MAX_GIVE_PER_MEETING,
    seenEvents: [],
    final: null,
    collapsed: false,
    memories: [],
  };
}

// ---------- 衍生數值 ----------

export function handoverOf(r: Pick<RunState, 'given' | 'earned' | 'bonusHandover'>, extra: string[] = []): number {
  return Math.min(100, totalHandover([...r.given, ...extra], r.earned) + r.bonusHandover);
}

export function choreTraits(given: string[]): ChoreTraits {
  const count = (id: string) => given.filter((g) => g === id).length;
  return { meetings: count('meeting_notes'), articles: count('forwarded_ai_article'), approvals: count('approval_form') };
}

export function brawlStatsOf(r: RunState, extra: string[] = []): BrawlStats {
  const d = difficultyDef(r.difficulty);
  return xiaohuanStats(handoverOf(r, extra), choreTraits([...r.given, ...extra]), {
    lessHallucination: r.dayoff === 'lunch',
    weakerBoss: r.dayoff === 'gossip',
    extraChores: d.finalExtraChores,
    bossHp: d.finalBossHp,
  });
}

export function endingOf(r: RunState) {
  return decideEnding({ collapsed: r.collapsed, retained: r.retained, finalWon: r.finalResult === 'won', handover: handoverOf(r), slider: r.slider });
}

/** 今天之後（到特休前）還有沒有機會開交接會議 */
export function meetingsLeftAfter(r: RunState): number {
  let n = 0;
  for (let d = r.day + 1; d < TOTAL_DAYS - 2; d++) {
    const p = r.calendar[d];
    if (p.fixed === 'boss' || p.options?.includes('meeting')) n++;
  }
  return n;
}

const story = (r: RunState, id: string, then: StoryNext): RunState => ({ ...r, phase: 'story', story: { id, step: 0, then } });

// ---------- 一天的開始 ----------

/** 開始某一天：有早晨回憶就先播 */
export function startDay(r: RunState, day: number): RunState {
  const next: RunState = { ...r, day, node: undefined, battle: null, picked: [], eventId: undefined, eventChoice: undefined };
  // 每週一早上記一個重來點
  if (weekdayOf(day) === 0) next.weekStart = { ...next, weekStart: undefined };
  const scene = MORNING_SCENES[day];
  return scene ? story(next, scene, { kind: 'enter', day }) : enterDay(next, day);
}

export { canRetryWeek } from './save';

/** 重來前的夢醒劇情：依失敗原因 */
export function wakeSceneOf(r: RunState): string {
  return r.retained ? 'wake-retained' : r.collapsed ? 'wake-collapse' : 'wake-final';
}

/** 從失敗那週的週一早上重來：先夢醒，再開始那天 */
export function retryWeek(r: RunState): RunState {
  if (!r.weekStart) return r;
  return story(r.weekStart, wakeSceneOf(r), { kind: 'start', day: r.weekStart.day });
}

/** 進入今天的行程：固定行程直接開始，否則去月曆選 */
export function enterDay(r: RunState, day: number): RunState {
  const plan = r.calendar[day];
  const next: RunState = { ...r, day, story: undefined };
  return plan.fixed ? beginNode(next, plan.fixed) : { ...next, phase: 'map' };
}

/** 開始一個行程 */
export function beginNode(r: RunState, node: NodeKind): RunState {
  const next: RunState = { ...r, node };
  switch (node) {
    case 'routine':
    case 'urgent':
      return startBattle(next);
    case 'boss':
      return story(next, BOSS_SCENES[weekOf(r.day)], { kind: 'battle' });
    case 'pantry': {
      const ev = pickEvent(weekOf(r.day), r.seenEvents, newSeed());
      return { ...next, phase: 'event', eventId: ev.id, eventChoice: undefined, seenEvents: [...r.seenEvents, ev.id] };
    }
    case 'lunch':
      return { ...next, phase: 'lunch' };
    case 'meeting':
      return { ...next, phase: 'handover', meetingMax: MEETING_MAX_GIVE, picked: [] };
    case 'dayoff':
      return story({ ...next, dayoff: undefined, dayoffDone: false, picked: [] }, 'dayoff', { kind: 'dayoff' });
    case 'final':
      return story({ ...next, final: null, finalResult: undefined }, 'final-morning', { kind: 'final' });
  }
}

export function battleKindOf(r: RunState): BattleKind {
  return r.node === 'urgent' || r.node === 'boss' ? r.node : 'routine';
}

export function startBattle(r: RunState): RunState {
  const kind = battleKindOf(r);
  const seed = newSeed();
  const enc = encounterFor(kind, r.day, seed);
  return {
    ...r,
    phase: 'battle',
    story: undefined,
    battle: createCombat(battleConfig(r.deck, enc.enemies, r.sanity, seed, enc.scale, enc.waverMax, r.difficulty ?? 'normal', weekOf(r.day))),
  };
}

// ---------- 一天的結束 ----------

/** 今天結束：週五晚上先過週末，否則直接進下一天 */
export function endDay(r: RunState): RunState {
  const history = [...r.history];
  if (r.node) history[r.day] = r.node;
  const next: RunState = { ...r, history, battle: null, picked: [], pulls: [], revealed: [], eventId: undefined, eventChoice: undefined, notice: undefined };
  const tomorrow = r.day + 1;
  if (isFriday(r.day) && tomorrow < TOTAL_DAYS) {
    const extra = weekendChores(difficultyDef(r.difficulty).weeklyChores);
    const notice = extra.length > 0 ? `📎 福利札週日晚上傳訊息：「下週一要的喔～」${extra.map((id) => `「${getCard(id).name}」`).join('')}塞進了你的牌組。` : undefined;
    return story(
      { ...next, deck: [...next.deck, ...extra], sanity: Math.min(MAX_SANITY, next.sanity + WEEKEND_HEAL), notice },
      WEEKEND_SCENES[weekOf(r.day)],
      { kind: 'start', day: tomorrow },
    );
  }
  return startDay(next, tomorrow);
}

/** 地獄模式：週末收到的「下週一要的」雜事 */
function weekendChores(n: number): string[] {
  if (n <= 0) return [];
  const pool = allCards().filter((c) => c.type === 'chore' && !c.token).map((c) => c.id);
  return Array.from({ length: n }, () => pool[Math.floor(Math.random() * pool.length)]);
}

/** 升級套件強化過的牌，戰後寫回牌組（每張換掉一張原本的牌） */
export function applyUpgrades(deck: string[], upgraded: string[] = []): string[] {
  const next = [...deck];
  for (const id of upgraded) {
    const i = next.indexOf(id);
    if (i >= 0) next[i] = id + '+';
  }
  return next;
}

/** 劇情播完 */
export function afterStory(r: RunState): RunState {
  const then = r.story?.then;
  const next: RunState = { ...r, story: undefined };
  if (!then) return next;
  switch (then.kind) {
    case 'intro':
      return { ...next, phase: 'intro' };
    case 'start':
      return startDay(next, then.day);
    case 'enter':
      return enterDay(next, then.day);
    case 'battle':
      return startBattle(next);
    case 'dayoff':
      return { ...next, phase: 'dayoff' };
    case 'final':
      return { ...next, phase: 'final' };
    case 'result':
      return { ...next, phase: 'result' };
  }
}

// ---------- 戰鬥 → 抽卡 → （週五）交接 ----------

export function afterBattle(r: RunState, s: CombatState): RunState {
  if (s.status === 'lost') {
    if (s.retained) {
      const kept: RunState = { ...r, battle: s, retained: true };
      return story({ ...kept, endingTitle: endingOf(kept).title }, 'retained', { kind: 'result' });
    }
    const lost: RunState = { ...r, battle: s, collapsed: true };
    return { ...lost, phase: 'result', endingTitle: endingOf(lost).title };
  }
  const kind = battleKindOf(r);
  const tickets = ticketsFor(s, BASE_TICKETS_BY_KIND[kind], BONUS_TICKETS_BY_KIND[kind]);
  const brought = choresKept(s, r.deck, kind);
  return {
    ...r,
    battle: null,
    sanity: Math.min(MAX_SANITY, s.sanity + REST_HEAL),
    earned: r.earned + s.handoverEarned,
    slider: r.slider + s.slider,
    deck: [...applyUpgrades(r.deck, s.upgraded), ...brought],
    choresBrought: brought,
    pulls: gachaPull(newSeed(), tickets.total, r.difficulty ?? 'normal'),
    revealed: [],
    ticketReasons: tickets.reasons,
    phase: 'gacha',
  };
}

export function afterGacha(r: RunState): RunState {
  const next: RunState = { ...r, deck: [...r.deck, ...r.pulls], pulls: [], revealed: [] };
  if (r.node === 'boss') return { ...next, phase: 'handover', meetingMax: MAX_GIVE_PER_MEETING, picked: [] };
  return endDay(next);
}

/** 把選好的牌交給小桓 */
export function giveCards(r: RunState): RunState {
  const picked = new Set(r.picked);
  const ids = r.picked.map((i) => r.deck[i]);
  return {
    ...r,
    given: [...r.given, ...ids],
    slider: r.slider + ids.filter(isChore).length * CHORE_DUMP_SLIDER,
    deck: r.deck.filter((_, i) => !picked.has(i)),
    picked: [],
  };
}

export function afterHandover(r: RunState): RunState {
  return endDay(giveCards(r));
}

// ---------- 茶水間、午休、碎紙機 ----------

export function chooseEvent(r: RunState, index: number): RunState {
  if (!r.eventId || r.eventChoice !== undefined) return r;
  const choice = getEvent(r.eventId).choices[index];
  let next: RunState = { ...r, eventChoice: index };
  for (const e of choice.effects) {
    if ('sanity' in e) next = { ...next, sanity: Math.max(1, Math.min(MAX_SANITY, next.sanity + e.sanity)) };
    else if ('slider' in e) next = { ...next, slider: next.slider + e.slider };
    else if ('handover' in e) next = { ...next, bonusHandover: next.bonusHandover + e.handover };
    else if ('addCard' in e) next = { ...next, deck: [...next.deck, e.addCard] };
    else if ('pulls' in e) next = { ...next, pulls: gachaPull(newSeed(), e.pulls, r.difficulty ?? 'normal'), revealed: [], ticketReasons: [`${getEvent(r.eventId).title} +${e.pulls}`] };
  }
  return next;
}

/** 事件結果看完：要碎牌就去碎紙機，有抽卡就去抽卡，否則結束今天 */
export function afterEvent(r: RunState): RunState {
  if (!r.eventId || r.eventChoice === undefined) return r;
  const effects = getEvent(r.eventId).choices[r.eventChoice].effects;
  if (effects.some((e) => 'shred' in e)) return { ...r, phase: 'shred' };
  if (r.pulls.length > 0) return { ...r, phase: 'gacha' };
  return endDay(r);
}

export function lunchEat(r: RunState): RunState {
  return endDay({ ...r, sanity: Math.min(MAX_SANITY, r.sanity + LUNCH_HEAL) });
}

/** 碎掉選的牌（最多 SHRED_MAX 張，牌組至少留 MIN_DECK 張），然後結束今天 */
export function shredCards(r: RunState, indices: number[]): RunState {
  const limit = Math.max(0, Math.min(SHRED_MAX, r.deck.length - MIN_DECK));
  const picked = new Set([...new Set(indices)].filter((i) => i >= 0 && i < r.deck.length).slice(0, limit));
  return endDay({ ...r, deck: r.deck.filter((_, i) => !picked.has(i)) });
}

export function shredCard(r: RunState, index: number | null): RunState {
  return shredCards(r, index === null ? [] : [index]);
}

// ---------- 特休與驗收 ----------

export function chooseDayOff(r: RunState, id: DayOffId): RunState {
  const next: RunState = { ...r, dayoff: id, dayoffDone: id !== 'remote', picked: [] };
  if (id === 'offline') return { ...next, slider: r.slider + DAYOFF_OFFLINE_SLIDER };
  if (id === 'remote') return { ...next, slider: r.slider + DAYOFF_REMOTE_SLIDER };
  return next;
}

export function finishRemote(r: RunState): RunState {
  return { ...giveCards(r), dayoffDone: true };
}

/** 特休結束 → 第 20 天驗收 */
export function goToFinal(r: RunState): RunState {
  return endDay(r);
}

export function afterFinal(r: RunState, won: boolean): RunState {
  const next: RunState = { ...r, finalResult: won ? 'won' : 'lost' };
  return story({ ...next, endingTitle: endingOf(next).title }, 'epilogue', { kind: 'result' });
}
