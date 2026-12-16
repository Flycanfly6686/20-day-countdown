import { describe, expect, it } from 'vitest';
import { BOSS_SCENES, MORNING_SCENES, WEEKEND_SCENES } from '../engine/calendar';
import { AVATARS, MEMORY_ICONS } from '../ui/sprites';
import { addToAlbum, loadAlbum } from '../ui/save';
import { getMemory, MEMORIES } from './memories';
import { epilogueScene, MORNINGS, SCENES } from './scenes';
import { avatarKey, flatten, memoriesIn, sayIndices, stageAt, type Cmd } from './story';

describe('劇情引擎', () => {
  it('回憶會展開成多句，並標記開始與結束', () => {
    const flat = flatten([{ say: 'a' }, { memory: 'badge' }, { say: 'b' }]);
    expect(sayIndices(flat)).toHaveLength(2 + getMemory('badge').lines.length);
    const firstMemLine = sayIndices(flat)[1];
    expect(stageAt(flat, firstMemLine).memory).toBe('badge');
    expect(stageAt(flat, flat.length - 1).memory).toBeNull();
  });

  it('同一個位置換人、表情泡泡只維持一句', () => {
    const cmds: Cmd[] = [
      { show: 'wang', at: 'left' },
      { emote: 'wang', mark: '！' },
      { shake: true },
      { say: '1', who: 'wang' },
      { show: 'jing', at: 'left' },
      { say: '2', who: 'jing' },
    ];
    const flat = flatten(cmds);
    const [s1, s2] = sayIndices(flat).map((i) => stageAt(flat, i));
    expect(s1.emotes.wang).toBe('！');
    expect(s1.shake).toBe(true);
    expect(s2.emotes.wang).toBeUndefined();
    expect(s2.shake).toBe(false);
    expect(s2.actors.map((a) => a.id)).toEqual(['jing']);
  });

  it('所有劇本的人物表情、回憶都存在，而且至少有一句', () => {
    const scenes = [...Object.values(SCENES), epilogueScene(MEMORIES.map((m) => m.id), 'perfect')];
    for (const scene of scenes) {
      const flat = flatten(scene.cmds);
      expect(sayIndices(flat).length, scene.id).toBeGreaterThan(0);
      for (const c of flat) {
        if ('show' in c) expect(AVATARS[avatarKey(c.show, c.face)], `${scene.id} ${c.show}`).toBeDefined();
        else if ('to' in c) expect(AVATARS[avatarKey(c.face, c.to)], `${scene.id} ${c.face}`).toBeDefined();
      }
    }
  });

  it('每天早上都有劇情，每段回憶都有圖示', () => {
    for (const id of [...Object.values(MORNING_SCENES), ...BOSS_SCENES, ...WEEKEND_SCENES]) expect(SCENES[id], id).toBeDefined();
    expect(MORNINGS.length).toBeGreaterThan(0);
    for (const m of MEMORIES) expect(MEMORY_ICONS[m.icon], m.id).toBeDefined();
    expect(memoriesIn(SCENES.flashback.cmds)).toEqual(['prototype']);
  });

  it('收集到的回憶越多，結局最後一幕越長', () => {
    const short = sayIndices(flatten(epilogueScene([], 'sage').cmds)).length;
    const long = sayIndices(flatten(epilogueScene(['badge', 'coffee', 'fan'], 'sage').cmds)).length;
    expect(long).toBeGreaterThan(short + 2);
  });
});

describe('回憶相簿', () => {
  function fakeStorage(): Storage {
    const m = new Map<string, string>();
    return {
      getItem: (k) => m.get(k) ?? null,
      setItem: (k, v) => void m.set(k, v),
      removeItem: (k) => void m.delete(k),
      clear: () => m.clear(),
      key: () => null,
      get length() {
        return m.size;
      },
    };
  }

  it('收集過的回憶會累積、不重複', () => {
    const store = fakeStorage();
    expect(loadAlbum(store)).toEqual([]);
    addToAlbum(['badge'], store);
    addToAlbum(['badge', 'coffee'], store);
    expect(loadAlbum(store)).toEqual(['badge', 'coffee']);
  });
});
