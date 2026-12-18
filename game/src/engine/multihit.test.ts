import { describe, expect, it } from 'vitest';
import { liveText } from '../ui/Hand';
import { createCombat, damageTimes, getCard, playCard } from './combat';
import { chooseCard } from './ai';
import type { CombatConfig, CombatState } from './types';

function setup(deck: string[], enemies: string[] = ['boss_wang'], extra: Partial<CombatConfig> = {}): CombatState {
  return createCombat({ actorName: '測試', deck, enemies, sanity: 60, maxSanity: 60, energy: 9, handSize: deck.length, seed: 7, ...extra });
}

function uid(s: CombatState, cardId: string): number {
  const inst = s.hand.find((c) => c.cardId === cardId);
  if (!inst) throw new Error(`no ${cardId} in hand`);
  return inst.uid;
}

function hit(s: CombatState, cardId: string): [CombatState, number] {
  const hp = s.enemies[0].workload;
  const next = playCard(s, uid(s, cardId), s.enemies[0].uid);
  return [next, hp - next.enemies[0].workload];
}

describe('連打牌', () => {
  it('一則一則回訊息 1×5、批次修 bug 3×4', () => {
    let s = setup(['reply_one_by_one', 'bug_bash']);
    let d: number;
    [s, d] = hit(s, 'reply_one_by_one');
    expect(d).toBe(5);
    [s, d] = hit(s, 'bug_bash');
    expect(d).toBe(12);
  });

  it('越做越順的加成每一下都吃到', () => {
    let s = setup(['on_a_roll', 'reply_one_by_one']);
    s = playCard(s, uid(s, 'on_a_roll'));
    const [, d] = hit(s, 'reply_one_by_one');
    expect(d).toBe((1 + 3) * 5);
  });

  it('for 迴圈：這回合每打過 1 張處理牌多打 1 下', () => {
    let s = setup(['grind', 'grind', 'for_loop']);
    expect(damageTimes(s, getCard('for_loop').effects[0] as never)).toBe(1);
    s = playCard(s, uid(s, 'grind'), s.enemies[0].uid);
    s = playCard(s, uid(s, 'grind'), s.enemies[0].uid);
    const [, d] = hit(s, 'for_loop');
    expect(d).toBe(2 * 3);
  });

  it('多開視窗：只讓連打牌多打 1 下，單發牌不變；可疊加', () => {
    let s = setup(['multitask', 'multitask', 'copy_paste', 'grind']);
    s = playCard(s, uid(s, 'multitask'));
    expect(s.powers.multitask).toBe(1);
    let d: number;
    [s, d] = hit(s, 'grind');
    expect(d).toBe(6);
    s = playCard(s, uid(s, 'multitask'));
    [s, d] = hit(s, 'copy_paste');
    expect(d).toBe(2 * (3 + 2));
  });

  it('手牌即時數值顯示打幾下', () => {
    let s = setup(['multitask', 'copy_paste']);
    s = playCard(s, uid(s, 'multitask'));
    const inst = s.hand.find((c) => c.cardId === 'copy_paste')!;
    expect(liveText(s, getCard('copy_paste'), inst)).toContain('處理 2 ×4');
  });
});

describe('把鍋甩回去', () => {
  it('處理量等於現在的推託，推託不會被用掉', () => {
    let s = setup(['out_of_office', 'blame_back']);
    s = playCard(s, uid(s, 'out_of_office'));
    expect(s.block).toBe(12);
    const [next, d] = hit(s, 'blame_back');
    expect(d).toBe(12);
    expect(next.block).toBe(12);
  });

  it('沒有推託就是 0，AI 不會白打', () => {
    const s = setup(['blame_back']);
    expect(chooseCard(s)).toBeNull();
    expect(getCard('blame_back').hardOnly).toBeUndefined();
  });
});

describe('網路上抄一下', () => {
  it('第二段也吃越做越順', () => {
    let s = setup(['on_a_roll', 'stack_overflow'], ['client_message', 'boss_wang']);
    s = playCard(s, uid(s, 'on_a_roll'));
    const [a, b] = s.enemies.map((e) => e.workload);
    s = playCard(s, uid(s, 'stack_overflow'), s.enemies[1].uid);
    const lost = [a - (s.enemies.find((e) => e.defId === 'client_message')?.workload ?? 0), b - s.enemies.find((e) => e.defId === 'boss_wang')!.workload];
    expect(lost[1]).toBe(4 + 3);
    expect(lost[0]).toBe(3 + 3);
  });
});
