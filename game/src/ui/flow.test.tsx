import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { aiPlayTurn } from '../engine/ai';
import { endTurn } from '../engine/combat';
import { TOTAL_DAYS, type NodeKind } from '../engine/calendar';
import type { CombatState } from '../engine/types';
import { App } from './App';
import {
  afterBattle,
  afterEvent,
  afterFinal,
  afterGacha,
  afterHandover,
  afterStory,
  beginNode,
  chooseDayOff,
  chooseEvent,
  finishRemote,
  freshRun,
  goToFinal,
  lunchEat,
  shredCard,
  shredCards,
  startDay,
} from './flow';
import type { RunState } from './save';

function playBattle(s: CombatState): CombatState {
  while (s.status === 'playing' && s.turn <= 40) s = endTurn(aiPlayTurn(s));
  return s;
}

/** 模擬玩家按下一個按鈕，回傳下一個狀態 */
function act(r: RunState, i: number): RunState {
  switch (r.phase) {
    case 'story':
      return afterStory(r);
    case 'intro':
      return startDay(r, 0);
    case 'map': {
      const options = r.calendar[r.day].options as NodeKind[];
      return beginNode(r, options[i % options.length]);
    }
    case 'battle':
      // 這裡只測流程不測平衡：精神補滿，確保走得完
      return afterBattle(r, playBattle({ ...r.battle!, sanity: 9999, maxSanity: 9999, waverMax: null }));
    case 'gacha':
      return afterGacha(r);
    case 'handover':
      return afterHandover({ ...r, picked: [0, 1].slice(0, Math.min(r.meetingMax, r.deck.length - 12)).filter((x) => x >= 0) });
    case 'event':
      return r.eventChoice === undefined ? chooseEvent(r, i % 2) : afterEvent(r);
    case 'lunch':
      return i % 2 ? lunchEat(r) : { ...r, phase: 'shred' };
    case 'shred':
      return shredCard(r, 0);
    case 'dayoff':
      if (!r.dayoff) return chooseDayOff(r, 'remote');
      if (!r.dayoffDone) return finishRemote({ ...r, picked: [0] });
      return goToFinal(r);
    case 'final':
      return afterFinal(r, true);
    default:
      throw new Error(`沒處理的畫面：${r.phase}`);
  }
}

describe('20 天流程', () => {
  for (const seed of [1, 7, 42]) {
    it(`種子 ${seed}：每個畫面都畫得出來，一路走到結局`, () => {
      let r = freshRun(seed);
      const seen = new Set<string>();
      let steps = 0;
      while (r.phase !== 'result' && steps < 600) {
        expect(() => renderToString(<App initial={r} />), `第 ${r.day + 1} 天 ${r.phase}`).not.toThrow();
        seen.add(r.phase);
        r = act(r, steps);
        steps++;
      }
      expect(renderToString(<App initial={r} />)).toContain('</');
      expect(r.phase).toBe('result');
      expect(r.collapsed).toBeFalsy();
      {
        expect(r.day).toBe(TOTAL_DAYS - 1);
        expect(r.history.filter(Boolean).length).toBe(TOTAL_DAYS - 1);
        for (const p of ['story', 'map', 'battle', 'gacha', 'handover', 'dayoff', 'final']) expect(seen).toContain(p);
      }
    });
  }
});

describe('被慰留', () => {
  it('王老大的動搖值滿了 → 播慰留劇情 → 結局', () => {
    const r = { ...freshRun(5), day: 4, node: 'boss' as const };
    let next = afterBattle(r, { ...r.battle!, ...{ status: 'lost', retained: true } } as CombatState);
    expect(next.phase).toBe('story');
    expect(next.story?.id).toBe('retained');
    expect(() => renderToString(<App initial={next} />)).not.toThrow();
    next = afterStory(next);
    expect(next.phase).toBe('result');
    expect(next.endingTitle).toContain('被慰留');
    expect(renderToString(<App initial={next} />)).toContain('被慰留');
  });
});

describe('帶回家的雜事', () => {
  it('戰鬥後記下帶回牌組的雜事，下班畫面提醒碎紙機', () => {
    let r = freshRun(1);
    while (r.phase !== 'battle') r = act(r, 0);
    const s: CombatState = { ...r.battle!, status: 'won', enemies: [], discard: [...r.battle!.discard, { uid: 9999, cardId: 'meeting_notes' }] };
    const next = afterBattle(r, s);
    expect(next.phase).toBe('gacha');
    expect(next.choresBrought).toEqual(['meeting_notes']);
    expect(next.deck.filter((c) => c === 'meeting_notes').length).toBe(r.deck.filter((c) => c === 'meeting_notes').length + 1);
    const html = renderToString(<App initial={next} />);
    expect(html).toContain('帶回家的雜事');
    expect(html).toContain('碎紙機');
  });
});

describe('碎紙機', () => {
  it('雜事排在最前面，另外分一區', () => {
    const r = { ...freshRun(1), phase: 'shred' as const };
    const deck = [...r.deck];
    deck.splice(3, 0, 'meeting_notes');
    deck.push('forwarded_ai_article');
    const html = renderToString(<App initial={{ ...r, deck }} />).replace(/<!-- -->/g, '');
    const head = html.indexOf('：建議先丟');
    expect(head).toBeGreaterThan(-1);
    const others = html.indexOf('deck-group-common');
    expect(html.indexOf('會議記錄')).toBeGreaterThan(head);
    expect(html.indexOf('會議記錄')).toBeLessThan(others);
    expect(html.indexOf('王老大轉傳的 AI 文章')).toBeLessThan(others);
  });
});

describe('碎紙機一次 3 張', () => {
  const at = (deck: string[]) => ({ ...freshRun(1), phase: 'shred' as const, deck });
  const deck = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'];

  it('碎掉選的牌，最多 3 張', () => {
    expect(shredCards(at(deck), [0, 2, 4]).deck).toEqual(['b', 'd', 'f', 'g', 'h', 'i', 'j']);
    expect(shredCards(at(deck), [0, 1, 2, 3]).deck).toHaveLength(7);
    expect(shredCards(at(deck), []).deck).toHaveLength(10);
    expect(shredCards(at(deck), [1, 1, 1]).deck).toHaveLength(9);
  });

  it('牌組至少留 6 張', () => {
    expect(shredCards(at(deck.slice(0, 8)), [0, 1, 2]).deck).toHaveLength(6);
    expect(shredCards(at(deck.slice(0, 6)), [0]).deck).toHaveLength(6);
  });

  it('碎紙機畫面寫最多 3 張', () => {
    const html = renderToString(<App initial={at([...freshRun(1).deck])} />).replace(/<!-- -->/g, '');
    expect(html).toContain('選最多 3 張牌');
    expect(html).toContain('碎掉選的 0 張');
  });
});
