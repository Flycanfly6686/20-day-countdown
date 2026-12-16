import { describe, expect, it } from 'vitest';
import { createCombat } from '../engine/combat';
import { battleConfig, START_DECK } from '../engine/run';
import { freshRun } from './flow';
import { deleteSlot, latestInProgress, listSlots, loadSlot, saveSlot, type RunState } from './save';

class MemoryStorage implements Storage {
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

function run(phase: RunState['phase'] = 'battle'): RunState {
  return {
    ...freshRun(42),
    phase,
    day: 1,
    deck: START_DECK,
    sanity: 40,
    earned: 3,
    slider: -1,
    given: ['ship_mvp'],
    battle: createCombat(battleConfig(START_DECK, ['client_message'], 40, 1)),
    pulls: ['grind', 'on_time'],
    revealed: [0],
    ticketReasons: ['下班打卡 +2'],
    picked: [],
    final: null,
    collapsed: false,
  };
}

describe('save', () => {
  it('存檔後讀回來內容一樣（含戰鬥中狀態）', () => {
    const store = new MemoryStorage();
    const r = run();
    expect(saveSlot(1, r, store)).toBe(true);
    expect(loadSlot(1, store)?.run).toEqual(r);
    expect(loadSlot(0, store)).toBeNull();
  });

  it('壞掉或舊版本的存檔當作沒有', () => {
    const store = new MemoryStorage();
    store.setItem('resign-countdown-20.save.0', '{壞掉');
    store.setItem('resign-countdown-20.save.1', JSON.stringify({ version: 0, run: run() }));
    expect(loadSlot(0, store)).toBeNull();
    expect(loadSlot(1, store)).toBeNull();
  });

  it('刪除與列出欄位、找出最近未完成的存檔', () => {
    const store = new MemoryStorage();
    saveSlot(0, run('result'), store);
    saveSlot(2, run('handover'), store);
    expect(listSlots(store).map((s) => s?.run.phase ?? null)).toEqual(['result', null, 'handover', null, null]);
    expect(latestInProgress(store)).toBe(2);
    deleteSlot(2, store);
    expect(latestInProgress(store)).toBeNull();
  });

  it('沒有 localStorage 時不會壞掉', () => {
    expect(saveSlot(0, run(), null)).toBe(false);
    expect(loadSlot(0, null)).toBeNull();
  });
});
