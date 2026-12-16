import { describe, expect, it } from 'vitest';
import { aiPlayTurn } from './ai';
import { createCombat, discardAndDraw, endTurn, getIntent, pauseTurn, playCard } from './combat';
import { battleConfig, decideEnding, finalConfig, totalHandover } from './run';
import { deleteStep, executeStep, hallucinationRate, makePlan, retarget } from './review';
import type { CombatConfig, CombatState } from './types';

function setup(deck: string[], enemies: string[], extra: Partial<CombatConfig> = {}): CombatState {
  return createCombat({
    actorName: '測試',
    deck,
    enemies,
    sanity: 30,
    maxSanity: 30,
    energy: 3,
    handSize: 5,
    seed: 42,
    ...extra,
  });
}

function handUid(s: CombatState, cardId: string): number {
  const inst = s.hand.find((c) => c.cardId === cardId);
  if (!inst) throw new Error(`no ${cardId} in hand`);
  return inst.uid;
}

describe('combat', () => {
  it('處理牌降低工作量並扣體力', () => {
    const s = setup(['grind', 'grind', 'grind', 'grind', 'grind'], ['client_message']);
    const enemy = s.enemies[0];
    const next = playCard(s, handUid(s, 'grind'), enemy.uid);
    expect(next.enemies[0].workload).toBe(enemy.workload - 6);
    expect(next.energy).toBe(2);
    expect(s.enemies[0].workload).toBe(enemy.workload); // 原狀態不變
  });

  it('推託值擋下施壓', () => {
    const s = setup(Array(5).fill('seen_no_reply'), ['client_message']); // 第 1 回合施壓 5
    const next = endTurn(playCard(s, handUid(s, 'seen_no_reply')));
    expect(next.sanity).toBe(30); // 施壓不超過 5
  });

  it('截止時間到會扣精神，且無法用推託擋', () => {
    // client_message 截止 3、扣 6；第 2 回合塞雜事，不施壓
    let s = setup(Array(10).fill('seen_no_reply'), ['client_message']);
    for (let i = 0; i < 3; i++) {
      for (let k = 0; k < 3; k++) s = playCard(s, s.hand.find((c) => c.cardId === 'seen_no_reply')!.uid);
      s = endTurn(s);
    }
    expect(s.log.some((l) => l.includes('截止時間到'))).toBe(true);
    expect(s.sanity).toBeLessThanOrEqual(30 - 6);
  });

  it('甩鍋：把施壓轉到另一件工作身上', () => {
    const s = setup(Array(5).fill('model_problem'), ['client_message', 'demo_slides']);
    const [msg, slides] = s.enemies;
    const intent = getIntent(msg);
    const pressure = intent.type === 'pressure' ? intent.amount : 0;
    const next = endTurn(playCard(s, handUid(s, 'model_problem'), msg.uid));
    const slidesAfter = next.enemies.find((e) => e.uid === slides.uid)!;
    expect(pressure).toBeGreaterThan(0);
    expect(slidesAfter.workload).toBe(slides.workload - pressure);
  });

  it('雜事卡在手上會扣精神', () => {
    const s = setup(Array(5).fill('meeting_notes'), ['ai_news']); // ai_news 第 1 回合只塞牌
    const next = endTurn(s);
    expect(next.sanity).toBe(30 - 2 * 5);
  });

  it('場外指導：換牌與喊暫停', () => {
    const s = setup([...Array(5).fill('hallucination'), 'grind'], ['client_acceptance'], { handSize: 5 });
    const swapped = discardAndDraw(s, s.hand[0].uid);
    expect(swapped.hand).toHaveLength(5);
    expect(swapped.hand.some((c) => c.cardId === 'grind')).toBe(true);

    const before = setup(['grind'], ['client_acceptance']);
    const intent = getIntent(before.enemies[0]);
    const pressure = intent.type === 'pressure' ? intent.amount : 0;
    const paused = pauseTurn(before, 6);
    expect(paused.sanity).toBe(30 - Math.max(0, pressure - 6));
  });

  it('AI 能把整場戰鬥打完', () => {
    for (const config of [battleConfig(['grind', 'grind', 'seen_no_reply', 'handover_doc'], ['client_message'], 50, 1), finalConfig(['grind'], 1)]) {
      let s = createCombat(config);
      while (s.status === 'playing' && s.turn < 60) s = endTurn(aiPlayTurn(s));
      expect(s.status).not.toBe('playing');
    }
  });
});

describe('review', () => {
  it('限時回合到了就算輸', () => {
    let s = createCombat(finalConfig([], 1)); // 只有幻覺輸出，打不完
    while (s.status === 'playing') s = endTurn(s);
    expect(s.status).toBe('lost');
    expect(s.turn).toBeLessThanOrEqual(4);
  });

  it('幻覺機率：交接越高越低，甩雜事越高', () => {
    expect(hallucinationRate(90, 0)).toBeLessThan(hallucinationRate(30, 0));
    expect(hallucinationRate(60, 3)).toBeGreaterThan(hallucinationRate(60, 0));
    expect(hallucinationRate(100, 0)).toBeGreaterThanOrEqual(0.05);
  });

  it('沒有幻覺時，計畫和 AI 自己打的結果一樣', () => {
    const s = createCombat(finalConfig(['grind', 'grind', 'ship_mvp', 'seen_no_reply', 'all_nighter'], 3));
    const plan = makePlan(s, 0);
    expect(plan.every((st) => !st.flaw)).toBe(true);
    let viaPlan = s;
    for (const st of plan) viaPlan = executeStep(viaPlan, st);
    expect(viaPlan.enemies.map((e) => e.workload)).toEqual(aiPlayTurn(s).enemies.map((e) => e.workload));
  });

  it('全是幻覺時會出現捏造步驟，修正可以刪掉或改目標', () => {
    const s = createCombat(finalConfig(['grind', 'grind', 'grind', 'grind', 'grind'], 5));
    const plan = makePlan(s, 1);
    expect(plan.length).toBeGreaterThan(0);
    expect(plan.every((st) => st.flaw)).toBe(true);
    expect(deleteStep(plan, 0)).toHaveLength(plan.length - 1);
    const cardStep = plan.findIndex((st) => st.kind === 'card');
    if (cardStep >= 0) {
      const fixed = retarget(plan, cardStep, s.enemies[0].uid);
      expect(fixed[cardStep]).toMatchObject({ targetUid: s.enemies[0].uid });
    }
  });
});

describe('run', () => {
  it('戰鬥中的交接保底最多 20%', () => {
    expect(totalHandover([], 50)).toBe(20);
    expect(totalHandover(['all_nighter'], 3)).toBe(13);
  });

  it('結局判定', () => {
    expect(decideEnding({ collapsed: true, finalWon: true, handover: 100, slider: 5 }).id).toBe('collapse');
    expect(decideEnding({ collapsed: false, finalWon: true, handover: 70, slider: 2 }).id).toBe('perfect');
    expect(decideEnding({ collapsed: false, finalWon: true, handover: 70, slider: -4 }).id).toBe('sage');
    expect(decideEnding({ collapsed: false, finalWon: false, handover: 90, slider: 1 }).id).toBe('burnout');
    expect(decideEnding({ collapsed: false, finalWon: true, handover: 30, slider: -1 }).id).toBe('burnBridge');
  });
});
