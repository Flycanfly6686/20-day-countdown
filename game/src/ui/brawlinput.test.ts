import { describe, expect, it } from 'vitest';
import { keyboardInput, stickInput } from './BrawlView';

describe('驗收戰操作', () => {
  it('WASD／方向鍵：單鍵走直線、兩鍵斜走長度一樣是 1、相反方向抵銷', () => {
    expect(keyboardInput(new Set(['KeyD']))).toEqual({ dx: 1, dy: 0 });
    expect(keyboardInput(new Set(['ArrowUp']))).toEqual({ dx: 0, dy: -1 });
    const diag = keyboardInput(new Set(['KeyW', 'KeyA']));
    expect(Math.hypot(diag.dx, diag.dy)).toBeCloseTo(1, 6);
    expect(diag.dx).toBeLessThan(0);
    expect(diag.dy).toBeLessThan(0);
    expect(keyboardInput(new Set(['KeyA', 'KeyD']))).toEqual({ dx: 0, dy: 0 });
    expect(keyboardInput(new Set(['KeyQ']))).toEqual({ dx: 0, dy: 0 });
  });

  it('浮動搖桿：推一半走一半、推超過也只到 1、微抖不動', () => {
    expect(stickInput(100, 100, 128, 100, 56)).toEqual({ dx: 0.5, dy: 0 });
    const far = stickInput(100, 100, 100, 400, 56);
    expect(far.dx).toBeCloseTo(0, 6);
    expect(far.dy).toBeCloseTo(1, 6);
    expect(stickInput(100, 100, 104, 103, 56)).toEqual({ dx: 0, dy: 0 });
  });
});
