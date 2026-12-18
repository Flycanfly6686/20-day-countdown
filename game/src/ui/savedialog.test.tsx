import { beforeEach, describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { App } from './App';
import { freshRun, startDay } from './flow';
import { BackupScreen, LoadScreen, MainMenu, NewGameScreen, SaveDialog } from './MainMenu';
import { addToAlbum, AUTO, autoInProgress, exportBackup, importBackup, loadAlbum, loadCleared, loadSlot, markCleared, migrateToAuto, parseBackup, saveSlot } from './save';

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

  it('存檔視窗列出 5 格手動存檔，每一格都能存（自動存檔不在這裡）', () => {
    const run = freshRun(3, 'hard');
    saveSlot(AUTO, run);
    saveSlot(1, run);
    const html = renderToString(<SaveDialog run={run} onClose={() => {}} />);
    const text = html.replace(/<!-- -->/g, '');
    for (let i = 1; i <= 5; i++) expect(text).toContain(`存檔 ${i}`);
    expect(html.match(/點這裡存進來/g)).toHaveLength(4);
    expect(html).not.toMatch(/class="slot-main"[^>]*disabled|disabled[^>]*class="slot-main"/);
  });

  it('手動存的那格固定不動：之後的進度只會存到自動存檔', () => {
    const run = { ...startDay(freshRun(5), 0), sanity: 33 };
    saveSlot(2, run);
    saveSlot(AUTO, { ...run, sanity: 10 });
    expect(loadSlot(2)?.run.sanity).toBe(33);
    expect(loadSlot(AUTO)?.run.sanity).toBe(10);
  });

  it('開始遊戲只選難度；自動存檔有沒打完的局時會提醒會被取代', () => {
    let html = renderToString(<NewGameScreen onStart={() => {}} onBack={() => {}} />);
    expect(html).toContain('選擇難度');
    expect(html).not.toContain('存檔 1');
    expect(html).toContain('寄出離職信，開始');
    saveSlot(AUTO, startDay(freshRun(5), 0));
    html = renderToString(<NewGameScreen onStart={() => {}} onBack={() => {}} />);
    expect(html).toContain('會取代它');
    expect(html).toContain('取代自動存檔，開始');
  });

  it('讀取存檔列出自動存檔＋5 格手動存檔；主畫面「繼續」讀自動存檔', () => {
    saveSlot(AUTO, startDay(freshRun(5), 2));
    saveSlot(3, startDay(freshRun(6), 1));
    const text = renderToString(<LoadScreen onPick={() => {}} onBack={() => {}} />).replace(/<!-- -->/g, '');
    expect(text).toContain('自動存檔');
    for (let i = 1; i <= 5; i++) expect(text).toContain(`存檔 ${i}`);
    const menu = renderToString(<MainMenu onNew={() => {}} onLoad={() => {}} onContinue={() => {}} onAlbum={() => {}} onBackup={() => {}} />);
    expect(menu).toContain('繼續');
  });

  it('自動存檔是失敗的結局：主畫面出現「從週一重來」，贏了就沒有', () => {
    const mon = startDay(freshRun(5, 'hell'), 5);
    const menu = () =>
      renderToString(<MainMenu onNew={() => {}} onLoad={() => {}} onContinue={() => {}} onRetry={() => {}} onAlbum={() => {}} onBackup={() => {}} />).replace(/<!-- -->/g, '');
    saveSlot(AUTO, { ...mon, day: 7, collapsed: true, phase: 'result' });
    expect(menu()).toContain('從第 2 週・週一重來（地獄）');
    expect(menu()).not.toContain('▶ 繼續');
    saveSlot(AUTO, { ...mon, day: 19, finalResult: 'won', phase: 'result' });
    expect(menu()).not.toContain('重來');
  });

  it('舊版存檔：最近一局沒打完的搬成自動存檔，原本的格子保留', () => {
    const older = { ...startDay(freshRun(1), 0), sanity: 11 };
    const newer = { ...startDay(freshRun(2), 0), sanity: 22 };
    saveSlot(0, older);
    saveSlot(4, newer);
    // 讓存檔 5 比較新
    const raw = JSON.parse(localStorage.getItem('resign-countdown-20.save.4')!);
    raw.updatedAt += 1000;
    localStorage.setItem('resign-countdown-20.save.4', JSON.stringify(raw));
    migrateToAuto();
    expect(autoInProgress()?.run.sanity).toBe(22);
    expect(loadSlot(0)?.run.sanity).toBe(11);
    expect(loadSlot(4)?.run.sanity).toBe(22);
    // 已經有自動存檔就不再搬
    saveSlot(AUTO, { ...newer, sanity: 5 });
    migrateToAuto();
    expect(loadSlot(AUTO)?.run.sanity).toBe(5);
  });

  it('遊戲中的月曆列有「存檔」按鈕', () => {
    const r = startDay(freshRun(7), 1);
    const html = renderToString(<App initial={{ ...r, phase: 'map', story: undefined }} />);
    expect(html).toContain('存檔');
    expect(html).toContain('回主畫面');
  });
});

describe('備份／還原', () => {
  beforeEach(() => {
    Object.defineProperty(globalThis, 'localStorage', { value: new MemoryStorage(), configurable: true });
  });

  it('匯出再匯入：存檔、解鎖難度、相簿都還原（含中文）', () => {
    const run = startDay(freshRun(6), 1);
    saveSlot(AUTO, run);
    saveSlot(2, run);
    markCleared('normal');
    addToAlbum(['m01']);
    const code = exportBackup();
    expect(code.startsWith('RC20-')).toBe(true);

    // 換到一台全新的裝置（還有一點別的舊資料）
    Object.defineProperty(globalThis, 'localStorage', { value: new MemoryStorage(), configurable: true });
    saveSlot(4, run);
    const info = parseBackup(`  ${code.slice(0, 20)}\n${code.slice(20)}  `);
    if (typeof info === 'string') throw new Error(info);
    expect(info.saves).toBe(2);
    expect(importBackup(info)).toBe(true);
    expect(loadSlot(AUTO)?.run.day).toBe(run.day);
    expect(loadSlot(2)?.run.deck).toEqual(run.deck);
    expect(loadSlot(4)).toBeNull(); // 整個取代
    expect(loadCleared()).toContain('normal');
    expect(loadAlbum()).toContain('m01');
    expect(JSON.stringify(loadSlot(AUTO)?.run)).toBe(JSON.stringify(run));
  });

  it('看不懂的備份碼回傳錯誤訊息', () => {
    expect(parseBackup('')).toBe('請先貼上備份碼');
    expect(parseBackup('hello')).toContain('不是');
    expect(parseBackup('RC20-%%%')).toContain('壞掉');
    expect(parseBackup('RC20-' + btoa('{"app":"other"}'))).toContain('看不懂');
  });

  it('主選單有備份按鈕，備份畫面顯示備份碼', () => {
    saveSlot(AUTO, startDay(freshRun(6), 1));
    expect(renderToString(<MainMenu onNew={() => {}} onLoad={() => {}} onContinue={() => {}} onAlbum={() => {}} onBackup={() => {}} />)).toContain('備份／還原');
    expect(renderToString(<BackupScreen onBack={() => {}} onRestored={() => {}} />)).toContain('RC20-');
  });
});
