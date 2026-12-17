import { describe, expect, it } from 'vitest';
import cards from '../data/cards.json';
import { AVATARS, BRAWL_ART, CARD_ART, MEMORY_ICONS, PALETTE } from './sprites';

describe('sprites', () => {
  const all = { ...AVATARS, ...CARD_ART, ...MEMORY_ICONS, ...BRAWL_ART };
  for (const [name, sprite] of Object.entries(all)) {
    it(`${name} 是 16×16，且只用色盤裡的顏色`, () => {
      expect(sprite).toHaveLength(16);
      sprite.forEach((row, i) => {
        expect(row.length, `${name} 第 ${i} 列`).toBe(16);
        for (const ch of row) if (ch !== '.') expect(PALETTE[ch], `${name} 的「${ch}」`).toBeDefined();
      });
    });
  }

  it('每張卡都有插圖', () => {
    for (const card of cards) expect(CARD_ART[card.id], card.id).toBeDefined();
  });
});
