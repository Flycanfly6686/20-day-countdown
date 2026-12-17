import { describe, expect, it } from 'vitest';
import { getCard } from '../engine/combat';
import { groupDeck } from './DeckGroups';

describe('牌組分區', () => {
  const deck = ['grind', 'on_time', 'seen_no_reply', 'grind', 'meeting_notes', 'flow_state', 'seen_no_reply', 'write_handover'].filter((id) => {
    try { getCard(id); return true; } catch { return false; }
  });

  it('依稀有度分組（傳說→普通→雜事），同一張牌相鄰，保留原本位置', () => {
    const groups = groupDeck(deck);
    const order = ['legendary', 'epic', 'rare', 'common', 'chore'];
    const rs = groups.map((g) => g.rarity);
    expect([...rs].sort((a, b) => order.indexOf(a) - order.indexOf(b))).toEqual(rs);
    for (const g of groups) {
      for (const c of g.cards) expect(getCard(c.id).rarity).toBe(g.rarity);
      const ids = g.cards.map((c) => c.id);
      // 同一張牌相鄰：每個 id 第一次和最後一次出現之間沒有別的牌
      for (const id of new Set(ids)) {
        const first = ids.indexOf(id);
        const last = ids.lastIndexOf(id);
        expect(ids.slice(first, last + 1).every((x) => x === id)).toBe(true);
      }
    }
    const all = groups.flatMap((g) => g.cards);
    expect(all).toHaveLength(deck.length);
    for (const c of all) expect(deck[c.i]).toBe(c.id);
    expect(rs.at(-1)).toBe('chore');
  });

  it('碎紙機：雜事排最前面', () => {
    expect(groupDeck(deck, true)[0].rarity).toBe('chore');
  });
});
