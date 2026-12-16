import { describe, expect, it } from 'vitest';
import { EXPRESSIONS, FACE_MAPS, issuerFace } from './expressions';
import { AVATARS } from './sprites';

describe('程式產生的表情', () => {
  for (const id of Object.keys(FACE_MAPS)) {
    for (const kind of EXPRESSIONS) {
      it(`${id}_${kind} 是 16×16，而且跟普通表情不一樣`, () => {
        const face = AVATARS[`${id}_${kind}`];
        expect(face).toHaveLength(16);
        for (const row of face) expect(row).toHaveLength(16);
        expect(face.join('')).not.toBe(AVATARS[id].join(''));
        // 三種表情彼此也要看得出差別
        for (const other of EXPRESSIONS) if (other !== kind) expect(face.join('')).not.toBe(AVATARS[`${id}_${other}`].join(''));
      });
    }
  }

  it('丟工作的人看意圖變臉', () => {
    expect(issuerFace('pressure')).toBe('angry');
    expect(issuerFace('dump')).toBe('smug');
    expect(issuerFace(undefined)).toBeUndefined();
  });
});
