import { describe, expect, it } from 'vitest';
import { allCards, createCombat, endTurn, getCard, getIntent, playCard } from './combat';
import { makePlan } from './review';
import { gachaPool, gachaPull, rollRarity, ticketsFor, finalConfig } from './run';
import type { CombatConfig, CombatState } from './types';

function setup(deck: string[], enemies: string[], extra: Partial<CombatConfig> = {}): CombatState {
  return createCombat({
    actorName: '測試',
    deck,
    enemies,
    sanity: 20,
    maxSanity: 30,
    energy: 3,
    handSize: 5,
    seed: 11,
    ...extra,
  });
}

const uidOf = (s: CombatState, id: string) => s.hand.find((c) => c.cardId === id)!.uid;

describe('新卡機制', () => {
  it('回復精神，但不會超過上限', () => {
    const s = setup(Array(5).fill('afternoon_tea'), ['ai_news']);
    const once = playCard(s, uidOf(s, 'afternoon_tea'));
    expect(once.sanity).toBe(27);
    const twice = playCard(once, uidOf(once, 'afternoon_tea'));
    expect(twice.sanity).toBe(30);
  });

  it('多段處理：2 × 3 次', () => {
    const s = setup(Array(5).fill('copy_paste'), ['client_message']);
    const e = s.enemies[0];
    expect(playCard(s, uidOf(s, 'copy_paste'), e.uid).enemies[0].workload).toBe(e.workload - 6);
  });

  it('先釐清需求：施壓減半', () => {
    const s = setup(Array(6).fill('clarify'), ['client_message']); // 第 1 回合施壓 4
    const intent = getIntent(s.enemies[0]);
    const amount = intent.type === 'pressure' ? intent.amount : 0;
    const next = endTurn(playCard(s, uidOf(s, 'clarify'), s.enemies[0].uid));
    expect(next.sanity).toBe(20 - Math.floor(amount / 2));
  });

  it('進入心流：前面每打 1 張處理牌就更痛', () => {
    const s = setup(['grind', 'grind', 'flow_state', 'seen_no_reply', 'seen_no_reply'], ['legacy_system']);
    const e = s.enemies[0];
    let t = playCard(s, uidOf(s, 'grind'), e.uid);
    t = playCard(t, uidOf(t, 'grind'), e.uid);
    t = playCard(t, uidOf(t, 'flow_state'), e.uid);
    expect(t.enemies[0].workload).toBe(e.workload - 6 - 6 - (4 + 4 * 2));
  });

  it('批次處理：雜事清掉、抽牌、回精神', () => {
    const s = setup(['batch_process', 'meeting_notes', 'meeting_notes', 'meeting_notes', 'meeting_notes', 'grind', 'grind'], ['ai_news'], { handSize: 7 });
    const chores = s.hand.filter((c) => getCard(c.cardId).type === 'chore').length;
    expect(chores).toBeGreaterThan(0);
    const t = playCard(s, uidOf(s, 'batch_process'));
    expect(t.hand.some((c) => getCard(c.cardId).type === 'chore')).toBe(false);
    expect(t.sanity).toBe(Math.min(30, 20 + chores * 2));
  });

  it('明天再說：下回合體力 +1、多抽 1 張', () => {
    const s = setup(Array(12).fill('tomorrow'), ['ai_news']);
    const next = endTurn(playCard(s, uidOf(s, 'tomorrow')));
    expect(next.energy).toBe(4);
    expect(next.hand).toHaveLength(6);
  });

  it('離職信草稿：之後每回合體力 +1', () => {
    const s = setup(Array(8).fill('resign_draft'), ['ai_news']);
    const next = endTurn(playCard(s, uidOf(s, 'resign_draft')));
    expect(next.energy).toBe(4);
  });
});

describe('抽卡', () => {
  it('每種品質都有卡，雜事不會被抽到', () => {
    for (const r of ['common', 'rare', 'epic', 'legendary'] as const) expect(gachaPool(r).length).toBeGreaterThan(0);
    const all = Array.from({ length: 300 }, (_, i) => gachaPull(i + 1, 3)).flat();
    expect(all.every((id) => getCard(id).type !== 'chore')).toBe(true);
  });

  it('機率大致符合設定', () => {
    const counts = { common: 0, rare: 0, epic: 0, legendary: 0 };
    const N = 20000;
    for (let i = 0; i < N; i++) counts[rollRarity((i + 0.5) / N)]++;
    expect(counts.legendary / N).toBeCloseTo(0.03, 2);
    expect(counts.epic / N).toBeCloseTo(0.12, 2);
    expect(counts.common / N).toBeCloseTo(0.55, 2);
  });

  it('保底：抽 2 張以上一定有稀有以上', () => {
    for (let seed = 1; seed <= 500; seed++) {
      const pulls = gachaPull(seed, 2);
      expect(pulls.some((id) => getCard(id).rarity !== 'common')).toBe(true);
    }
  });

  it('抽卡券：基本 2 張，表現好最多 4 張', () => {
    const s = setup(['grind'], ['ai_news']);
    expect(ticketsFor({ ...s, sanity: 5, turn: 6 }).total).toBe(2);
    expect(ticketsFor({ ...s, sanity: 30, turn: 2 }).total).toBe(4);
  });

  it('每張可抽的卡交接價值都依品質遞增', () => {
    const avg = (r: string) => {
      const cs = allCards().filter((c) => c.rarity === r);
      return cs.reduce((a, c) => a + c.handoverValue, 0) / cs.length;
    };
    expect(avg('common')).toBeLessThan(avg('rare'));
    expect(avg('rare')).toBeLessThan(avg('epic'));
    expect(avg('epic')).toBeLessThan(avg('legendary'));
  });
});

describe('小桓的把握度', () => {
  it('每一步都有把握度；全是幻覺時平均比沒有幻覺低', () => {
    const s = createCombat(finalConfig(['grind', 'grind', 'ship_mvp', 'tune_prompt', 'all_nighter', 'copy_paste'], 9));
    const clean = makePlan(s, 0);
    const messy = makePlan(s, 1);
    const avg = (p: typeof clean) => p.reduce((a, st) => a + st.confidence, 0) / p.length;
    expect(clean.every((st) => st.confidence >= 72)).toBe(true);
    expect(avg(messy)).toBeLessThan(avg(clean));
  });
});

describe('週四特休', () => {
  it('菁姐午餐：修正額度 +1', async () => {
    const { fixesFor } = await import('./run');
    const { FIXES_PER_TURN } = await import('./review');
    expect(fixesFor()).toBe(FIXES_PER_TURN);
    expect(fixesFor('lunch')).toBe(FIXES_PER_TURN + 1);
    expect(fixesFor('gossip')).toBe(FIXES_PER_TURN);
  });

  it('昱甲八卦：客戶驗收工作量減少', async () => {
    const { finalCombat, DAYOFF_GOSSIP_CUT } = await import('./run');
    const base = finalCombat(['grind'], 1);
    const cut = finalCombat(['grind'], 1, 'gossip');
    expect(cut.enemies[0].workload).toBe(base.enemies[0].workload - DAYOFF_GOSSIP_CUT);
    expect(cut.enemies[0].maxWorkload).toBe(cut.enemies[0].workload);
  });
});
