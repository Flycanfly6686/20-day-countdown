import { describe, expect, it } from 'vitest';
import { xiaohuanStats } from '../brawl/brawl';
import { applyUpgrades, brawlStatsOf, endDay, freshRun } from '../ui/flow';
import { isUnlocked, loadCleared, markCleared } from '../ui/save';
import { allCards, createCombat, endTurn, getCard, getEnemyDef, playCard, POWER_TURNS, pressureOf, UPGRADE_BONUS } from './combat';
import { battleConfig, choresKept, DIFFICULTIES, gachaPool, gachaPull } from './run';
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

function uid(s: CombatState, cardId: string): number {
  const inst = s.hand.find((c) => c.cardId === cardId);
  if (!inst) throw new Error(`no ${cardId} in hand`);
  return inst.uid;
}

const HARD_IDS = [
  'on_a_roll', 'overdrive', 'combo', 'refactor', 'automation_script', 'code_review', 'abstraction', 'upgrade_kit',
  'reply_one_by_one', 'bug_bash', 'for_loop', 'google_it', 'third_coffee',
];

describe('難度', () => {
  it('困難／地獄：第 3 週起工作量、施壓、期限照難度調整', () => {
    const def = getEnemyDef('client_message');
    for (const d of ['normal', 'hard', 'hell'] as const) {
      const s = createCombat(battleConfig(['grind'], ['client_message'], 60, 1, 1, undefined, d));
      const e = s.enemies[0];
      const D = DIFFICULTIES[d];
      expect(e.maxWorkload).toBe(Math.round(def.workload * D.workloadMul));
      expect(e.maxDeadline).toBe(Math.max(2, def.deadline + D.deadlineDelta));
      expect(pressureOf(e, 4)).toBe(4 + D.pressureBonus);
    }
  });

  it('第 1 週只加一半難度', () => {
    const def = getEnemyDef('client_message');
    const e = createCombat(battleConfig(['grind'], ['client_message'], 60, 1, 1, undefined, 'hell', 0)).enemies[0];
    expect(e.maxWorkload).toBe(Math.round(def.workload * (1 + (DIFFICULTIES.hell.workloadMul - 1) * 0.5)));
    expect(pressureOf(e, 4)).toBe(4 + Math.round(DIFFICULTIES.hell.pressureBonus * 0.5));
  });

  it('慰留談話的動搖上限依難度設定', () => {
    expect(createCombat(battleConfig(['grind'], ['boss_wang'], 60, 1, 1, 36, 'normal')).waverMax).toBe(36);
    expect(createCombat(battleConfig(['grind'], ['boss_wang'], 60, 1, 1, 36, 'hard')).waverMax).toBe(DIFFICULTIES.hard.waverMax);
    expect(createCombat(battleConfig(['grind'], ['boss_wang'], 60, 1, 1, 36, 'hell')).waverMax).toBe(DIFFICULTIES.hell.waverMax);
    expect(createCombat(battleConfig(['grind'], ['client_message'], 60, 1, 1, undefined, 'hell')).waverMax).toBeNull();
  });

  it('地獄：起始精神較低，驗收小桓多一個壞習慣、Boss 血量 ×1.5', () => {
    const r = freshRun(1, 'hell');
    expect(r.difficulty).toBe('hell');
    expect(r.sanity).toBe(DIFFICULTIES.hell.startSanity);
    const base = xiaohuanStats(0, { meetings: 0, articles: 0, approvals: 0 });
    const hell = brawlStatsOf(r);
    expect(hell.maxHp).toBeLessThan(base.maxHp);
    expect(hell.bossHpMult).toBe(1.5);
    expect(brawlStatsOf(freshRun(1, 'hard')).bossHpMult).toBe(1.25);
    expect(brawlStatsOf(freshRun(1)).bossHpMult).toBe(1);
  });

  it('地獄：週末塞一張雜事進牌組，並跳出通知；隔天結束後通知消失', () => {
    const hell = { ...freshRun(1, 'hell'), day: 4, node: 'boss' as const };
    const after = endDay(hell);
    expect(after.deck.length).toBe(hell.deck.length + 1);
    expect(getCard(after.deck[after.deck.length - 1]).type).toBe('chore');
    expect(after.notice).toContain('福利札');
    expect(endDay({ ...after, day: 5, node: 'lunch', phase: 'lunch' }).notice).toBeUndefined();
    const normal = endDay({ ...freshRun(1), day: 4, node: 'boss' as const });
    expect(normal.notice).toBeUndefined();
    expect(normal.deck.length).toBe(freshRun(1).deck.length);
  });

  it('困難專屬卡只在困難以上的抽卡池；戰鬥中變出來的牌永遠不會抽到', () => {
    const normalPool = (['common', 'rare', 'epic', 'legendary'] as const).flatMap((r) => gachaPool(r));
    const hardPool = (['common', 'rare', 'epic', 'legendary'] as const).flatMap((r) => gachaPool(r, true));
    for (const id of HARD_IDS) {
      expect(normalPool).not.toContain(id);
      expect(hardPool).toContain(id);
    }
    expect(hardPool).not.toContain('automated_task');
    const normalPulls = Array.from({ length: 200 }, (_, i) => gachaPull(i + 1, 3)).flat();
    expect(normalPulls.some((id) => getCard(id).hardOnly)).toBe(false);
    const hellPulls = Array.from({ length: 200 }, (_, i) => gachaPull(i + 1, 3, 'hell')).flat();
    expect(hellPulls.some((id) => getCard(id).hardOnly)).toBe(true);
  });

  it('解鎖：破普通開困難，破困難開地獄', () => {
    const mem = new Map<string, string>();
    const store = {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => void mem.set(k, v),
      removeItem: (k: string) => void mem.delete(k),
    } as unknown as Storage;
    expect(isUnlocked('hard', loadCleared(store))).toBe(false);
    markCleared('normal', store);
    expect(isUnlocked('hard', loadCleared(store))).toBe(true);
    expect(isUnlocked('hell', loadCleared(store))).toBe(false);
    markCleared('hard', store);
    expect(isUnlocked('hell', loadCleared(store))).toBe(true);
  });
});

describe('困難專屬卡', () => {
  it('每張都有說明、在 cards.json 裡標了 hardOnly', () => {
    for (const id of HARD_IDS) {
      const c = getCard(id);
      expect(c.hardOnly, id).toBe(true);
      expect(c.text.length).toBeGreaterThan(4);
    }
    expect(allCards().filter((c) => c.hardOnly)).toHaveLength(HARD_IDS.length);
  });

  it('越做越順：之後的處理牌 +3，可疊加；不會被消耗', () => {
    let s = setup(['on_a_roll', 'on_a_roll', 'grind', 'grind', 'grind'], ['boss_wang'], { energy: 9 });
    const hp = s.enemies[0].workload;
    s = playCard(s, uid(s, 'on_a_roll'));
    s = playCard(s, uid(s, 'on_a_roll'));
    s = playCard(s, uid(s, 'grind'), s.enemies[0].uid);
    expect(s.enemies[0].workload).toBe(hp - (6 + 6));
    expect(s.exhausted.some((c) => c.cardId === 'on_a_roll')).toBe(false);
    s = endTurn(s);
    expect(s.handleBonusTurn).toBe(0);
  });

  it('爆肝模式：處理 +2，每回合開始扣 2 精神', () => {
    let s = setup(['overdrive', 'grind', 'grind', 'grind', 'grind'], ['boss_wang'], { sanity: 60, maxSanity: 60 });
    s = playCard(s, uid(s, 'overdrive'));
    const hp = s.enemies[0].workload;
    s = playCard(s, uid(s, 'grind'), s.enemies[0].uid);
    expect(s.enemies[0].workload).toBe(hp - 8);
    const before = s.sanity;
    s = endTurn(s);
    expect(s.log.some((l) => l.includes('爆肝模式：精神 -2'))).toBe(true);
    expect(s.sanity).toBeLessThan(before);
  });

  it('連續技：這回合每打過一張牌 +2', () => {
    let s = setup(['combo', 'seen_no_reply', 'seen_no_reply', 'grind', 'grind'], ['boss_wang']);
    s = playCard(s, uid(s, 'seen_no_reply'));
    s = playCard(s, uid(s, 'seen_no_reply'));
    const hp = s.enemies[0].workload;
    s = playCard(s, uid(s, 'combo'), s.enemies[0].uid);
    expect(s.enemies[0].workload).toBe(hp - (3 + 2 * 2));
  });

  it('重構：下一張處理牌打全部工作', () => {
    let s = setup(['refactor', 'grind', 'grind', 'grind', 'grind', 'grind'], ['boss_wang', 'client_message']);
    s = playCard(s, uid(s, 'refactor'));
    const [a, b] = s.enemies.map((e) => e.workload);
    s = playCard(s, uid(s, 'grind'), s.enemies[0].uid);
    expect(s.enemies[0].workload).toBe(a - 6);
    expect(s.enemies[1].workload).toBe(b - 6);
    expect(s.nextHandleAll).toBe(0);
  });

  it('自動化腳本：手上的雜事變成 0 費處理 4', () => {
    let s = setup(['automation_script', 'meeting_notes', 'meeting_notes', 'grind', 'grind'], ['boss_wang']);
    s = playCard(s, uid(s, 'automation_script'));
    expect(s.hand.filter((c) => c.cardId === 'automated_task')).toHaveLength(2);
    expect(s.hand.some((c) => getCard(c.cardId).type === 'chore')).toBe(false);
    const hp = s.enemies[0].workload;
    const energy = s.energy;
    s = playCard(s, uid(s, 'automated_task'), s.enemies[0].uid);
    expect(s.enemies[0].workload).toBe(hp - 4);
    expect(s.energy).toBe(energy);
  });

  it('Code Review：下一張牌執行兩次', () => {
    let s = setup(['code_review', 'grind', 'grind', 'grind', 'grind'], ['boss_wang']);
    s = playCard(s, uid(s, 'code_review'));
    const hp = s.enemies[0].workload;
    s = playCard(s, uid(s, 'grind'), s.enemies[0].uid);
    expect(s.enemies[0].workload).toBe(hp - 12);
    expect(s.replayNext).toBe(0);
  });

  it('抽象化：最貴的另一張牌這回合免費，回合結束就失效', () => {
    let s = setup(['abstraction', 'all_nighter', 'grind', 'grind', 'grind'], ['boss_wang']);
    s = playCard(s, uid(s, 'abstraction'));
    const night = s.hand.find((c) => c.cardId === 'all_nighter')!;
    expect(night.free).toBe(true);
    const energy = s.energy;
    s = playCard(s, night.uid, s.enemies[0].uid);
    expect(s.energy).toBe(energy);
    s = endTurn(s);
    expect([...s.hand, ...s.discard, ...s.drawPile].every((c) => !c.free)).toBe(true);
  });

  it('升級套件：強化手上最貴的處理牌，戰後寫回牌組', () => {
    let s = setup(['upgrade_kit', 'grind', 'meeting_notes', 'meeting_notes', 'meeting_notes'], ['boss_wang']);
    s = playCard(s, uid(s, 'upgrade_kit'));
    expect(s.upgraded).toEqual(['grind']);
    const up = getCard('grind+');
    expect(up.name).toBe(getCard('grind').name + '+');
    const hp = s.enemies[0].workload;
    s = playCard(s, uid(s, 'grind+'), s.enemies[0].uid);
    expect(s.enemies[0].workload).toBe(hp - (6 + UPGRADE_BONUS));
    expect(applyUpgrades(['grind', 'grind', 'x'], s.upgraded)).toEqual(['grind+', 'grind', 'x']);
    expect(allCards().some((c) => c.id.endsWith('+'))).toBe(false);
  });
});

describe('野格的簽核單', () => {
  const deck = ['approval_form', 'grind', 'grind', 'grind', 'grind', 'seen_no_reply', 'seen_no_reply', 'seen_no_reply', 'seen_no_reply', 'seen_no_reply', 'grind', 'grind'];

  it('沒處理會一直卡在手上，下回合少抽一張', () => {
    let s = setup(deck, ['boss_wang'], { sanity: 60, maxSanity: 60 });
    // 確保簽核單在手上
    while (!s.hand.some((c) => c.cardId === 'approval_form')) s = endTurn(s);
    const formUid = uid(s, 'approval_form');
    s = endTurn(s);
    expect(s.hand.some((c) => c.uid === formUid)).toBe(true);
    // 手牌上限 5：簽核單佔一格，只抽 4 張
    expect(s.hand).toHaveLength(5);
    expect(s.discard.some((c) => c.uid === formUid)).toBe(false);
  });

  it('花 1 體力處理掉就消耗，不會再回來', () => {
    let s = setup(deck, ['boss_wang'], { sanity: 60, maxSanity: 60 });
    while (!s.hand.some((c) => c.cardId === 'approval_form')) s = endTurn(s);
    const energy = s.energy;
    s = playCard(s, uid(s, 'approval_form'));
    expect(s.energy).toBe(energy - 1);
    expect(s.exhausted.some((c) => c.cardId === 'approval_form')).toBe(true);
    s = endTurn(s);
    expect(s.hand).toHaveLength(5);
    expect(s.hand.some((c) => c.cardId === 'approval_form')).toBe(false);
  });
});

describe('心法持續回合', () => {
  const deck: string[] = Array(15).fill('seen_no_reply');
  const give = (s: CombatState, uidNo: number) => { s.hand.push({ uid: uidNo, cardId: 'headphones' }); s.energy = 3; return uidNo; };

  it('耳機一戴：之後 3 個回合開始給推託，第 4 回合起失效', () => {
    let s = setup(deck, ['boss_wang'], { sanity: 200, maxSanity: 200 });
    s = playCard(s, give(s, 9998));
    expect(s.powerTurns?.headphones).toBe(POWER_TURNS);
    for (let t = 1; t <= POWER_TURNS; t++) {
      s = endTurn(s);
      expect(s.block).toBe(4);
      expect(s.powers.headphones).toBe(1);
    }
    expect(s.powerTurns?.headphones).toBe(0);
    s = endTurn(s);
    expect(s.powers.headphones).toBeUndefined();
    expect(s.block).toBe(0);
    expect(s.log.some((l) => l.includes('心法「耳機一戴」效果結束'))).toBe(true);
  });

  it('再打一張會疊加並重設回合數', () => {
    let s = setup(deck, ['boss_wang'], { sanity: 200, maxSanity: 200 });
    s = playCard(s, give(s, 9998));
    s = endTurn(s);
    s = endTurn(s);
    expect(s.powerTurns?.headphones).toBe(POWER_TURNS - 2);
    s = playCard(s, give(s, 9999));
    expect(s.powers.headphones).toBe(2);
    expect(s.powerTurns?.headphones).toBe(POWER_TURNS);
    s = endTurn(s);
    expect(s.block).toBe(8);
  });
});

describe('推託回合結束', () => {
  it('記下擋了多少、剩多少作廢，並寫進戰鬥紀錄', () => {
    let s = setup(Array(15).fill('seen_no_reply'), ['client_message'], { sanity: 200, maxSanity: 200 });
    s.block = 20;
    s = endTurn(s);
    const tb = s.lastTurnBlock!;
    expect(tb.blocked + tb.wasted).toBe(20);
    expect(tb.wasted).toBeGreaterThan(0);
    expect(s.block).toBe(0);
    expect(s.log.some((l) => l.includes(`沒用到的 ${tb.wasted} 推託作廢`))).toBe(true);
  });
});

describe('帶回家的雜事', () => {
  const deck = ['grind', 'grind', 'meeting_notes', 'grind', 'grind'];

  it('處理掉（消耗）的雜事不帶回牌組，沒處理的才帶', () => {
    const s = setup(deck, ['client_message']);
    s.discard.push({ uid: 100, cardId: 'approval_form' });
    s.exhausted.push({ uid: 101, cardId: 'meeting_notes' });
    expect(choresKept(s, deck, 'boss')).toEqual(['approval_form']);
  });

  it('全部處理掉就不帶；原本牌組裡的雜事不重複計算', () => {
    const s = setup(deck, ['client_message']);
    s.exhausted.push({ uid: 100, cardId: 'approval_form' }, { uid: 101, cardId: 'meeting_notes' });
    expect(choresKept(s, deck, 'boss')).toEqual([]);
  });

  it('原本的雜事被處理掉、新塞的同名雜事沒處理：新的照樣帶回', () => {
    const s = setup(deck, ['client_message']);
    const orig = [...s.drawPile, ...s.hand].find((c) => c.cardId === 'meeting_notes')!;
    s.drawPile = s.drawPile.filter((c) => c !== orig);
    s.hand = s.hand.filter((c) => c !== orig);
    s.exhausted.push(orig);
    s.discard.push({ uid: 100, cardId: 'meeting_notes' });
    expect(choresKept(s, deck, 'routine')).toEqual(['meeting_notes']);
  });
});
