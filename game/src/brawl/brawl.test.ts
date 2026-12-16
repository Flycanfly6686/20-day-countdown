import { describe, expect, it } from 'vitest';
import {
  applyFlashback,
  bossOf,
  chooseUpgrade,
  createBrawl,
  FLASHBACK_HEAL,
  isPaused,
  PHASE_BOSS,
  step,
  versionFor,
  xiaohuanStats,
  type BrawlState,
} from './brawl';

const NO_TRAITS = { meetings: 0, articles: 0, approvals: 0 };
const still = (s: BrawlState) => ({ mx: s.x, my: s.y });

/** 跑到指定秒數；升級一律選第一個、閃回直接套用、無敵（只測流程） */
function runUntil(s: BrawlState, seconds: number) {
  while (s.t < seconds && s.status === 'playing') {
    if (s.choices) chooseUpgrade(s, s.choices[0]);
    if (s.flashbackPending) applyFlashback(s);
    s.hp = s.maxHp;
    step(s, still(s), 1 / 30);
  }
}

describe('小桓能力值', () => {
  it('交接越高，各項能力越好', () => {
    const low = xiaohuanStats(10, NO_TRAITS);
    const high = xiaohuanStats(90, NO_TRAITS);
    expect(high.maxHp).toBeGreaterThan(low.maxHp);
    expect(high.speed).toBeGreaterThan(low.speed);
    expect(high.fireCd).toBeLessThan(low.fireCd);
    expect(high.dmgMult).toBeGreaterThan(low.dmgMult);
    expect(high.halluEvery).toBeGreaterThan(low.halluEvery);
  });

  it('版本分段', () => {
    expect(versionFor(0).version).toBe('v0.3');
    expect(versionFor(25).version).toBe('v0.5');
    expect(versionFor(60).version).toBe('v0.8');
    expect(versionFor(100).version).toBe('v1.0');
  });

  it('特休效果：菁姐讓幻覺變少、昱甲讓 Boss 變弱', () => {
    const base = xiaohuanStats(50, NO_TRAITS);
    expect(xiaohuanStats(50, NO_TRAITS, { lessHallucination: true }).halluEvery).toBeCloseTo(base.halluEvery * 1.5);
    expect(xiaohuanStats(50, NO_TRAITS, { weakerBoss: true }).bossHpMult).toBeLessThan(1);
  });
});

describe('驗收大亂鬥流程', () => {
  it('一開始就會出現需求，小桓會自動發射', () => {
    const s = createBrawl(xiaohuanStats(50, NO_TRAITS), 1);
    runUntil(s, 5);
    expect(s.enemies.length + s.kills).toBeGreaterThan(0);
    expect(s.bullets.length + s.kills).toBeGreaterThan(0);
  });

  it(`${PHASE_BOSS} 秒後客戶 Boss 登場，打倒就通過`, () => {
    const s = createBrawl(xiaohuanStats(50, NO_TRAITS), 2);
    runUntil(s, PHASE_BOSS + 1);
    const boss = bossOf(s);
    expect(boss).toBeDefined();
    boss!.hp = 0;
    step(s, still(s), 1 / 30);
    expect(s.status).toBe('won');
  });

  it('升級會暫停遊戲，選完才繼續', () => {
    const s = createBrawl(xiaohuanStats(50, NO_TRAITS), 3);
    s.xp = s.xpNext;
    step(s, still(s), 1 / 30);
    expect(s.choices).toHaveLength(3);
    expect(isPaused(s)).toBe(true);
    const t = s.t;
    step(s, still(s), 1 / 30);
    expect(s.t).toBe(t);
    chooseUpgrade(s, s.choices![0]);
    expect(s.choices).toBeNull();
    expect(s.level).toBe(2);
  });

  it('簽核單：升級前要先跑流程', () => {
    const s = createBrawl(xiaohuanStats(50, { meetings: 0, articles: 0, approvals: 1 }), 4);
    s.xp = s.xpNext;
    step(s, still(s), 1 / 30);
    expect(s.choices).toBeNull();
    expect(s.approvalLeft).toBeGreaterThan(0);
    for (let i = 0; i < 60 && !s.choices; i++) step(s, still(s), 1 / 30);
    expect(s.choices).not.toBeNull();
  });

  it('穩定度第一次很低時觸發閃回，回血後不會再觸發', () => {
    const s = createBrawl(xiaohuanStats(50, NO_TRAITS), 5);
    s.hp = s.maxHp * 0.2;
    step(s, still(s), 1 / 30);
    expect(s.flashbackPending).toBe(true);
    const before = s.hp;
    applyFlashback(s);
    expect(s.hp).toBe(Math.min(s.maxHp, before + Math.round(s.maxHp * FLASHBACK_HEAL)));
    s.hp = s.maxHp * 0.1;
    step(s, still(s), 1 / 30);
    expect(s.flashbackPending).toBe(false);
  });

  it('穩定度歸零就失敗', () => {
    const s = createBrawl(xiaohuanStats(50, NO_TRAITS), 6);
    s.flashbackUsed = true;
    s.hp = 0;
    step(s, still(s), 1 / 30);
    expect(s.status).toBe('lost');
  });

  it('需求變更被打倒會分裂成三個小需求', () => {
    const s = createBrawl(xiaohuanStats(50, NO_TRAITS), 7);
    s.enemies.push({ id: 999, kind: 'elite', x: 100, y: 100, r: 22, hp: 0, maxHp: 30, speed: 0, dmg: 0, label: '需求變更', flash: 0, orbitCd: 0 });
    step(s, { mx: 800, my: 400 }, 1 / 30);
    expect(s.enemies.filter((e) => e.kind === 'small').length).toBeGreaterThanOrEqual(3);
  });
});
