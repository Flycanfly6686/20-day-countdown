/**
 * 20 天整局的平衡模擬：AI 打牌、依策略選行程與交接，最後用自動玩家打驗收大亂鬥。
 * 執行：npm run sim
 */
import { aiPlayTurn } from '../src/engine/ai';
import { botBrawl } from '../src/brawl/bot';
import { xiaohuanStats } from '../src/brawl/brawl';
import { BASE_TICKETS_BY_KIND, BONUS_TICKETS_BY_KIND, encounterFor, makeCalendar, TOTAL_DAYS, isFriday, type NodeKind } from '../src/engine/calendar';
import { createCombat, endTurn, getCard } from '../src/engine/combat';
import { pickEvent, type EventEffect } from '../src/engine/events';
import {
  LUNCH_HEAL,
  MAX_GIVE_PER_MEETING,
  MAX_SANITY,
  MEETING_MAX_GIVE,
  MIN_DECK,
  SHRED_MAX,
  REST_HEAL,
  START_DECK,
  START_SANITY,
  WEEKEND_HEAL,
  battleConfig,
  choresKept,
  decideEnding,
  gachaPull,
  isChore,
  ticketsFor,
  totalHandover,
  DIFFICULTIES,
  type Difficulty,
  type EndingId,
} from '../src/engine/run';
import { applyUpgrades } from '../src/ui/flow';
import type { CombatState } from '../src/engine/types';

const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const RUNS = Number(env.RUNS ?? 300);
const DIFF = (env.DIFF ?? 'normal') as Difficulty;
const D = DIFFICULTIES[DIFF];
if (env.OVR) Object.assign(D, JSON.parse(env.OVR));
const ONLY = env.ONLY;

const byValueDesc = (a: string, b: string) => getCard(b).handoverValue - getCard(a).handoverValue;

function playBattle(s: CombatState): CombatState {
  while (s.status === 'playing' && s.turn <= 40) s = endTurn(aiPlayTurn(s));
  return s;
}

function remove(deck: string[], cards: string[]): string[] {
  const rest = [...deck];
  for (const c of cards) rest.splice(rest.indexOf(c), 1);
  return rest;
}

type Give = (deck: string[], max: number) => string[];
const GIVES: Record<string, Give> = {
  '不交': () => [],
  '每次交 2 張（留 14 張、不交前 3 強）': (deck, max) => deck.filter((c) => !isChore(c)).sort(byValueDesc).slice(3, 3 + Math.min(2, max, deck.length - 14)),
  '適量（留 12 張、不交前 3 強）': (deck, max) => deck.filter((c) => !isChore(c)).sort(byValueDesc).slice(3, 3 + Math.min(max, deck.length - 12)),
  // '交最強的': (deck, max) => deck.filter((c) => !isChore(c)).sort(byValueDesc).slice(0, Math.min(max, deck.length - MIN_DECK)),
  // '交一半': (deck, max) => deck.filter((c) => !isChore(c)).sort(byValueDesc).slice(0, Math.min(Math.ceil(max / 2), deck.length - MIN_DECK)),
  '先甩雜事': (deck, max) => [...deck.filter(isChore), ...deck.filter((c) => !isChore(c)).sort(byValueDesc)].slice(0, Math.min(max, deck.length - MIN_DECK)),
};

type Choose = (options: NodeKind[], sanity: number) => NodeKind;
const CHOOSERS: Record<string, Choose> = {
  穩健: (o, hp) => (hp < MAX_SANITY * 0.5 && o.includes('lunch') ? 'lunch' : o.includes('meeting') ? 'meeting' : o.includes('routine') ? 'routine' : o[0]),
  拚搏: (o, hp) => (hp > MAX_SANITY * 0.6 && o.includes('urgent') ? 'urgent' : o.includes('meeting') ? 'meeting' : o.includes('lunch') ? 'lunch' : o[0]),
  避戰: (o) => (['meeting', 'lunch', 'pantry', 'routine', 'urgent'] as NodeKind[]).find((k) => o.includes(k))!,
};

function runGame(seed: number, choose: Choose, give: Give) {
  const calendar = makeCalendar(seed);
  let deck = [...START_DECK];
  let sanity = DIFF === 'normal' ? START_SANITY : D.startSanity;
  let earned = 0;
  let bonus = 0;
  let slider = 0;
  let given: string[] = [];
  const seen: string[] = [];
  let battles = 0;
  let maxDeck = deck.length;

  const meeting = (max: number) => {
    const g = give(deck, max);
    given = [...given, ...g];
    slider -= 2 * g.filter(isChore).length;
    deck = remove(deck, g);
  };

  for (let day = 0; day < TOTAL_DAYS - 1; day++) {
    const plan = calendar[day];
    const node: NodeKind = plan.fixed ?? choose(plan.options!, sanity);
    const sd = seed * 97 + day;
    if (node === 'routine' || node === 'urgent' || node === 'boss') {
      const enc = encounterFor(node, day, sd);
      const b = playBattle(createCombat(battleConfig(deck, enc.enemies, sanity, sd, enc.scale, enc.waverMax, DIFF, Math.floor(day / 5))));
      battles++;
      if (b.status !== 'won') return { collapsed: true, day, battles, handover: totalHandover(given, earned) + bonus, ending: (b.retained ? 'retained' : 'collapse') as EndingId, maxDeck };
      sanity = Math.min(MAX_SANITY, b.sanity + REST_HEAL);
      earned += b.handoverEarned;
      slider += b.slider;
      deck = [...applyUpgrades(deck, b.upgraded), ...choresKept(b, deck, node)];
      deck = [...deck, ...gachaPull(sd + 1, ticketsFor(b, BASE_TICKETS_BY_KIND[node], BONUS_TICKETS_BY_KIND[node]).total, DIFF)];
      if (node === 'boss') meeting(MAX_GIVE_PER_MEETING);
    } else if (node === 'meeting') meeting(MEETING_MAX_GIVE);
    else if (node === 'lunch') {
      if (sanity < MAX_SANITY - 8) sanity = Math.min(MAX_SANITY, sanity + LUNCH_HEAL);
      else {
        deck = remove(deck, deck.filter(isChore).slice(0, Math.max(0, Math.min(SHRED_MAX, deck.length - MIN_DECK))));
      }
    } else if (node === 'pantry') {
      const ev = pickEvent(Math.floor(day / 5), seen, sd);
      seen.push(ev.id);
      const choice = sanity < 20 ? ev.choices.find((c) => c.effects.some((e) => 'sanity' in e && e.sanity > 0)) ?? ev.choices[1] : ev.choices[0];
      for (const e of choice.effects as EventEffect[]) {
        if ('sanity' in e) sanity = Math.max(1, Math.min(MAX_SANITY, sanity + e.sanity));
        if ('slider' in e) slider += e.slider;
        if ('handover' in e) bonus += e.handover;
        if ('addCard' in e) deck.push(e.addCard);
        if ('pulls' in e) deck = [...deck, ...gachaPull(sd + 7, e.pulls, DIFF)];
        if ('shred' in e) {
          const junk = [...deck.filter(isChore), ...deck.filter((c) => c === 'grind')];
          deck = remove(deck, junk.slice(0, Math.max(0, Math.min(SHRED_MAX, deck.length - MIN_DECK))));
        }
      }
    } else if (node === 'dayoff') {
      meeting(2);
    }
    maxDeck = Math.max(maxDeck, deck.length);
    if (isFriday(day)) {
      sanity = Math.min(MAX_SANITY, sanity + WEEKEND_HEAL);
      for (let k = 0; k < D.weeklyChores; k++) deck.push(['meeting_notes', 'forwarded_ai_article', 'approval_form'][(seed + day + k) % 3]);
    }
  }

  const handover = Math.min(100, totalHandover(given, earned) + bonus);
  const traits = {
    meetings: given.filter((g) => g === 'meeting_notes').length,
    articles: given.filter((g) => g === 'forwarded_ai_article').length,
    approvals: given.filter((g) => g === 'approval_form').length,
  };
  const stats = xiaohuanStats(handover, traits, { extraChores: D.finalExtraChores, bossHp: D.finalBossHp });
  let won = botBrawl(stats, seed, 0.8).status === 'won';
  if (!won) won = botBrawl(stats, seed + 1, 0.8).status === 'won';
  const ending = decideEnding({ collapsed: false, finalWon: won, handover, slider }).id;
  return { collapsed: false, day: TOTAL_DAYS, battles, handover, won, ending, maxDeck };
}

console.log(`難度：${D.label}（${RUNS} 局）`);
for (const [cname, choose] of Object.entries(CHOOSERS)) {
  if (ONLY && cname !== ONLY) continue;
  for (const [gname, give] of Object.entries(GIVES)) {
    let alive = 0;
    let wins = 0;
    let hand = 0;
    let battles = 0;
    let deckMax = 0;
    const endings: Record<string, number> = {};
    const collapseWeeks = [0, 0, 0, 0];
    for (let i = 0; i < RUNS; i++) {
      const r = runGame(1000 + i, choose, give);
      battles += r.battles;
      deckMax += r.maxDeck;
      endings[r.ending] = (endings[r.ending] ?? 0) + 1;
      if (r.collapsed) collapseWeeks[Math.floor(r.day / 5)]++;
      else {
        alive++;
        hand += r.handover;
        if (r.won) wins++;
      }
    }
    const pct = (n: number) => `${((n / RUNS) * 100).toFixed(0)}%`;
    console.log(
      `${cname}／${gname}：撐到驗收 ${pct(alive)}（崩潰週次 ${collapseWeeks.join('/')}）｜平均交接 ${alive ? (hand / alive).toFixed(0) : '-'}%｜驗收勝 ${alive ? ((wins / alive) * 100).toFixed(0) : '-'}%｜戰鬥 ${(battles / RUNS).toFixed(1)} 場｜牌組最大 ${(deckMax / RUNS).toFixed(0)}｜結局 ${Object.entries(endings).map(([k, v]) => `${k}:${pct(v)}`).join(' ')}`,
    );
  }
}
