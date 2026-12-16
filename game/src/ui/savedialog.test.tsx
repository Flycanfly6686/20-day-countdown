import { beforeEach, describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { App } from './App';
import { freshRun, startDay } from './flow';
import { SaveDialog } from './MainMenu';
import { loadSlot, saveSlot } from './save';

class MemoryStorage {
  private data = new Map<string, string>();
  get length() { return this.data.size; }
  clear() { this.data.clear(); }
  getItem(k: string) { return this.data.get(k) ?? null; }
  key(i: number) { return [...this.data.keys()][i] ?? null; }
  removeItem(k: string) { this.data.delete(k); }
  setItem(k: string, v: string) { this.data.set(k, v); }
}

describe('手動存檔', () => {
  beforeEach(() => {
    Object.defineProperty(globalThis, 'localStorage', { value: new MemoryStorage(), configurable: true });
  });

  it('存檔視窗列出 5 格，目前這格標成自動存檔中且不能點', () => {
    const run = freshRun(3, 'hard');
    saveSlot(0, run);
    const html = renderToString(<SaveDialog run={run} current={0} onClose={() => {}} />);
    const text = html.replace(/<!-- -->/g, "");
    for (let i = 1; i <= 5; i++) expect(text).toContain(`存檔 ${i}`);
    expect(html).toContain('目前這局・自動存檔中');
    expect(html.match(/點這裡存進來/g)).toHaveLength(4);
    expect(html).toMatch(/<button[^>]*disabled[^>]*class="slot-main"|<button[^>]*class="slot-main"[^>]*disabled/);
  });

  it('另存一格後，那格的進度和目前這局一樣、而且獨立', () => {
    const run = { ...startDay(freshRun(5), 0), sanity: 33 };
    saveSlot(2, run);
    expect(loadSlot(2)?.run.sanity).toBe(33);
    saveSlot(0, { ...run, sanity: 10 }); // 目前這格繼續自動存檔
    expect(loadSlot(2)?.run.sanity).toBe(33);
  });

  it('遊戲中的月曆列有「存檔」按鈕', () => {
    const r = startDay(freshRun(7), 1);
    const html = renderToString(<App initial={{ ...r, phase: 'map', story: undefined }} />);
    expect(html).toContain('存檔');
    expect(html).toContain('回主畫面');
  });
});
