import { beforeEach, describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { HelpContent, TABS } from './Help';
import { loadTutorial, markSeen, resetTutorial, setTutorialOff, shouldShow, Spotlight, TUTORIALS } from './Tutorial';

class MemoryStorage {
  private data = new Map<string, string>();
  get length() {
    return this.data.size;
  }
  clear() {
    this.data.clear();
  }
  getItem(k: string) {
    return this.data.get(k) ?? null;
  }
  key(i: number) {
    return [...this.data.keys()][i] ?? null;
  }
  removeItem(k: string) {
    this.data.delete(k);
  }
  setItem(k: string, v: string) {
    this.data.set(k, v);
  }
}

describe('教學 spotlight', () => {
  beforeEach(() => {
    Object.defineProperty(globalThis, 'localStorage', { value: new MemoryStorage(), configurable: true });
  });

  it('每套教學只自動出現一次，可以重置與關閉', () => {
    expect(shouldShow('battle')).toBe(true);
    markSeen('battle');
    expect(shouldShow('battle')).toBe(false);
    expect(shouldShow('map')).toBe(true);
    setTutorialOff(true);
    expect(shouldShow('map')).toBe(false);
    resetTutorial();
    expect(loadTutorial()).toEqual({ seen: [], off: false });
    expect(shouldShow('battle')).toBe(true);
  });

  it('教學指到的畫面元素真的存在於程式碼裡', () => {
    const files = import.meta.glob<string>(['./*.tsx', '!./Tutorial.tsx', '!./*.test.tsx'], { query: '?raw', import: 'default', eager: true });
    const source = Object.values(files).join('\n');
    expect(source.length).toBeGreaterThan(1000);
    for (const [id, t] of Object.entries(TUTORIALS)) {
      for (const step of t.steps) {
        if (!step.target) continue;
        const classes = step.target.match(/\.[a-z][\w-]*/g) ?? [];
        for (const c of classes) expect(source, `${id}：${step.target} 的 ${c}`).toContain(c.slice(1));
        const attr = step.target.match(/data-tut="([\w-]+)"/);
        if (attr) expect(source, `${id}：${step.target}`).toContain(`data-tut="${attr[1]}"`);
      }
    }
  });

  it('spotlight 畫得出來', () => {
    const html = renderToString(<Spotlight steps={TUTORIALS.battle.steps} onDone={() => {}} onOff={() => {}} />);
    expect(html).toContain(TUTORIALS.battle.steps[0].title);
    expect(html).toContain('下一步');
  });

  it('說明的每個分頁都畫得出來', () => {
    for (const tab of TABS) {
      expect(() => renderToString(<HelpContent tab={tab} onClose={() => {}} />), tab).not.toThrow();
    }
    expect(renderToString(<HelpContent tab="登場人物" onClose={() => {}} />)).toContain('福利札');
  });
});
