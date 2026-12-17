/**
 * 驗收大亂鬥（最終戰）：WASD／浮動搖桿操作的割草生存。
 * 純邏輯，不碰畫面；step() 每一幀推進一次（為了效能，直接修改狀態）。
 */
import { nextRandom } from '../engine/rng';

export const W = 960;
export const H = 540;

// ---------- 小桓能力值（由交接 % 決定） ----------

export interface ChoreTraits {
  /** 會議記錄：每 30 秒強制停下來開會 */
  meetings: number;
  /** 王老大轉傳的 AI 文章：不定時遮住畫面 */
  articles: number;
  /** 野格的簽核單：升級前要先跑流程 */
  approvals: number;
}

export interface BrawlStats {
  handover: number;
  version: string;
  versionLine: string;
  maxHp: number;
  /** 每秒移動像素 */
  speed: number;
  /** 發射間隔（秒） */
  fireCd: number;
  dmgMult: number;
  /** 平均幾秒發生一次幻覺事件 */
  halluEvery: number;
  bossHpMult: number;
  traits: ChoreTraits;
}

export const VERSIONS = [
  { min: 0, version: 'v0.3', line: '我已完全理解您的系統。（完全沒有）' },
  { min: 25, version: 'v0.5', line: '大致理解了。大致。' },
  { min: 50, version: 'v0.8', line: '這段我看得懂了！' },
  { min: 75, version: 'v1.0', line: '小穎，謝謝你。' },
];

export function versionFor(handover: number) {
  return [...VERSIONS].reverse().find((v) => handover >= v.min)!;
}

export interface StatMods {
  /** 特休找菁姐：幻覺事件變少 */
  lessHallucination?: boolean;
  /** 特休找昱甲：Boss 血量變少 */
  weakerBoss?: boolean;
  /** 難度：小桓多幾個壞習慣（等同多甩幾張雜事） */
  extraChores?: number;
  /** 難度：客戶 Boss 血量倍率 */
  bossHp?: number;
}

/** 每甩一張雜事：穩定度上限 -6、幻覺頻率 +10% */
export const CHORE_HP_PENALTY = 6;
export const CHORE_HALLU_FACTOR = 0.9;

export function xiaohuanStats(handover: number, traits: ChoreTraits, mods: StatMods = {}): BrawlStats {
  const h = Math.max(0, Math.min(100, handover)) / 100;
  const v = versionFor(handover);
  const chores = traits.meetings + traits.articles + traits.approvals + (mods.extraChores ?? 0);
  return {
    handover,
    version: v.version,
    versionLine: v.line,
    maxHp: Math.max(40, Math.round(90 + 110 * h) - CHORE_HP_PENALTY * chores),
    speed: Math.round(160 + 150 * h),
    fireCd: +(0.8 - 0.35 * h).toFixed(3),
    dmgMult: +(0.95 + 0.5 * h).toFixed(3),
    halluEvery: (9 + 26 * h) * (mods.lessHallucination ? 1.5 : 1) * CHORE_HALLU_FACTOR ** chores,
    bossHpMult: +((mods.weakerBoss ? 0.8 : 1) * (mods.bossHp ?? 1)).toFixed(3),
    traits,
  };
}

// ---------- 升級：小穎的遠端支援 ----------

export type UpgradeId =
  | 'handover_doc'
  | 'tune_prompt'
  | 'ship_mvp'
  | 'seen_no_reply'
  | 'headphones'
  | 'align_meeting'
  | 'batch_process'
  | 'afternoon_tea'
  | 'bathroom_break'
  | 'automation';

export const UPGRADES: Record<UpgradeId, { name: string; desc: string; max: number; card: string }> = {
  handover_doc: { name: '寫交接文件', desc: '郵件變大，多穿透 1 個需求', max: 3, card: 'handover_doc' },
  tune_prompt: { name: '「這個 prompt 再調一下」', desc: '發射速度 +25%', max: 4, card: 'tune_prompt' },
  ship_mvp: { name: '「先上 MVP」', desc: '每次多發 1 封郵件', max: 3, card: 'ship_mvp' },
  seen_no_reply: { name: '已讀不回', desc: '護盾：擋下一次傷害，會自動充能', max: 3, card: 'seen_no_reply' },
  headphones: { name: '耳機一戴', desc: '移動速度 +20%', max: 3, card: 'headphones' },
  align_meeting: { name: '開會對齊', desc: '多一張繞著小桓轉的會議通知', max: 4, card: 'align_meeting' },
  batch_process: { name: '批次處理', desc: '每隔幾秒，對周圍的需求造成傷害', max: 3, card: 'batch_process' },
  afternoon_tea: { name: '下午茶', desc: '回復 35% 穩定度，上限 +10', max: 99, card: 'afternoon_tea' },
  bathroom_break: { name: '帶薪上廁所', desc: '吸取經驗的範圍 +60%', max: 2, card: 'bathroom_break' },
  automation: { name: '全自動化腳本', desc: '所有傷害 +35%', max: 2, card: 'automation' },
};

// ---------- 狀態 ----------

export type EnemyKind = 'small' | 'elite' | 'boss' | 'fake';
export type HalluKind = 'invert' | 'friendlyFire' | 'fakes' | 'overdrive';

export const HALLU_TEXT: Record<HalluKind, string> = {
  invert: '幻覺：方向顛倒了！',
  friendlyFire: '幻覺：小桓把郵件寄給王老大！',
  fakes: '幻覺：出現了不存在的需求！',
  overdrive: '幻覺：小桓開始「自我優化」，停不下來！',
};

export interface Enemy {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  r: number;
  hp: number;
  maxHp: number;
  speed: number;
  dmg: number;
  label: string;
  /** 被打中的閃白時間 */
  flash: number;
  /** 被會議通知打到的冷卻 */
  orbitCd: number;
  /** 假需求的存活時間 */
  life?: number;
}

export interface Bullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  dmg: number;
  pierce: number;
  life: number;
  /** 已經打過的敵人（穿透用） */
  hit: number[];
  toWang?: boolean;
}

export interface Gem {
  x: number;
  y: number;
  v: number;
}

export interface Popup {
  x: number;
  y: number;
  text: string;
  life: number;
  color: string;
}

export interface BrawlState {
  t: number;
  seed: number;
  stats: BrawlStats;
  status: 'playing' | 'won' | 'lost';
  // 小桓
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  speedMult: number;
  fireCd: number;
  fireTimer: number;
  dmgMult: number;
  projCount: number;
  projSize: number;
  pierce: number;
  shieldLevel: number;
  shieldReady: boolean;
  shieldTimer: number;
  orbiters: number;
  orbitAngle: number;
  pulseLevel: number;
  pulseTimer: number;
  /** 震波特效剩餘時間 */
  pulseFx: number;
  pickupR: number;
  invuln: number;
  level: number;
  xp: number;
  xpNext: number;
  pendingLevels: number;
  choices: UpgradeId[] | null;
  upgrades: Partial<Record<UpgradeId, number>>;
  // 場上
  enemies: Enemy[];
  bullets: Bullet[];
  enemyBullets: Bullet[];
  gems: Gem[];
  popups: Popup[];
  nextId: number;
  spawnTimer: number;
  eliteTimer: number;
  bossSpawned: boolean;
  bossTimers: { radial: number; aimed: number; summon: number };
  /** 王老大坐在角落看 */
  wang: { x: number; y: number };
  // 幻覺與雜事
  hallu: { kind: HalluKind; left: number } | null;
  halluTimer: number;
  overdriveDir: { x: number; y: number };
  meetingTimer: number;
  meetingLeft: number;
  articleTimer: number;
  articleLeft: number;
  approvalLeft: number;
  // 閃回
  flashbackPending: boolean;
  flashbackUsed: boolean;
  kills: number;
}

export const FLASHBACK_AT = 0.25;
export const FLASHBACK_HEAL = 0.3;
export const PHASE_ELITE = 60;
export const PHASE_BOSS = 120;
const BOSS_HP = 280;
const BULLET_SPEED = 430;
const BASE_DMG = 3;

const SMALL_LABELS = ['改個顏色', '加個 AI', 'LOGO 大一點', '順便', '快一點', '再一版', '這很簡單吧', '老闆想看', '能不能也', '先這樣'];

function rand(s: BrawlState): number {
  const [v, next] = nextRandom(s.seed);
  s.seed = next;
  return v;
}

function pick<T>(s: BrawlState, list: readonly T[]): T {
  return list[Math.floor(rand(s) * list.length)];
}

export function createBrawl(stats: BrawlStats, seed: number): BrawlState {
  return {
    t: 0,
    seed,
    stats,
    status: 'playing',
    x: W / 2,
    y: H / 2,
    hp: stats.maxHp,
    maxHp: stats.maxHp,
    speedMult: 1,
    fireCd: stats.fireCd,
    fireTimer: 0.5,
    dmgMult: stats.dmgMult,
    projCount: 1,
    projSize: 6,
    pierce: 0,
    shieldLevel: 0,
    shieldReady: false,
    shieldTimer: 0,
    orbiters: 0,
    orbitAngle: 0,
    pulseLevel: 0,
    pulseTimer: 3,
    pulseFx: 0,
    pickupR: 70,
    invuln: 0,
    level: 1,
    xp: 0,
    xpNext: 5,
    pendingLevels: 0,
    choices: null,
    upgrades: {},
    enemies: [],
    bullets: [],
    enemyBullets: [],
    gems: [],
    popups: [],
    nextId: 1,
    spawnTimer: 1,
    eliteTimer: 4,
    bossSpawned: false,
    bossTimers: { radial: 3, aimed: 1.5, summon: 6 },
    wang: { x: W - 50, y: H - 50 },
    hallu: null,
    halluTimer: stats.halluEvery,
    overdriveDir: { x: 1, y: 0 },
    meetingTimer: 30,
    meetingLeft: 0,
    articleTimer: 20,
    articleLeft: 0,
    approvalLeft: 0,
    flashbackPending: false,
    flashbackUsed: false,
    kills: 0,
  };
}

// ---------- 生成 ----------

function edgePoint(s: BrawlState): { x: number; y: number } {
  const side = Math.floor(rand(s) * 4);
  const u = rand(s);
  if (side === 0) return { x: u * W, y: -20 };
  if (side === 1) return { x: W + 20, y: u * H };
  if (side === 2) return { x: u * W, y: H + 20 };
  return { x: -20, y: u * H };
}

function spawn(s: BrawlState, kind: EnemyKind, at?: { x: number; y: number }): Enemy {
  const p = at ?? edgePoint(s);
  const base = {
    small: { r: 14, hp: 4, speed: 55, dmg: 5, label: pick(s, SMALL_LABELS) },
    elite: { r: 22, hp: 30, speed: 42, dmg: 12, label: '需求變更' },
    boss: { r: 46, hp: Math.round(BOSS_HP * s.stats.bossHpMult), speed: 40, dmg: 20, label: '國軍' },
    fake: { r: 14, hp: 9999, speed: 45, dmg: 0, label: '？？？' },
  }[kind];
  // 越後面的小需求跑越快
  const speed = kind === 'small' ? base.speed + Math.min(40, s.t * 0.25) : base.speed;
  const e: Enemy = { id: s.nextId++, kind, x: p.x, y: p.y, ...base, speed, maxHp: base.hp, flash: 0, orbitCd: 0 };
  if (kind === 'fake') e.life = 6;
  s.enemies.push(e);
  return e;
}

function spawnPhase(s: BrawlState, dt: number) {
  s.spawnTimer -= dt;
  if (s.spawnTimer <= 0) {
    const n = s.t < PHASE_ELITE ? 1 + (rand(s) < s.t / 60 ? 1 : 0) : 2;
    for (let i = 0; i < n; i++) spawn(s, 'small');
    s.spawnTimer = s.t < PHASE_ELITE ? Math.max(0.55, 1.4 - s.t / 70) : s.t < PHASE_BOSS ? 0.7 : 1.6;
  }
  if (s.t >= PHASE_ELITE && s.t < PHASE_BOSS) {
    s.eliteTimer -= dt;
    if (s.eliteTimer <= 0) {
      spawn(s, 'elite');
      s.eliteTimer = 6;
    }
  }
  if (s.t >= PHASE_BOSS && !s.bossSpawned) {
    s.bossSpawned = true;
    spawn(s, 'boss', { x: W / 2, y: -40 });
    popup(s, W / 2, 80, '客戶「國軍」登場！', '#ffd34d', 2.5);
  }
}

function popup(s: BrawlState, x: number, y: number, text: string, color = '#ffffff', life = 1) {
  s.popups.push({ x, y, text, life, color });
}

// ---------- 主迴圈 ----------

export interface Input {
  /** 移動方向（搖桿或鍵盤），長度 0～1；超過 1 會被當成 1 */
  dx: number;
  dy: number;
}

/** 是否暫停中（升級選擇、閃回） */
export function isPaused(s: BrawlState): boolean {
  return s.choices !== null || s.flashbackPending || s.status !== 'playing';
}

export function step(s: BrawlState, input: Input, rawDt: number) {
  if (isPaused(s)) return;
  const dt = Math.min(rawDt, 0.05);
  s.t += dt;

  spawnPhase(s, dt);
  updateTraits(s, dt);
  updateHallucination(s, dt);
  movePlayer(s, input, dt);
  fire(s, dt);
  updateWeapons(s, dt);
  moveEnemies(s, dt);
  updateBoss(s, dt);
  moveBullets(s, dt);
  collectGems(s, dt);

  s.invuln = Math.max(0, s.invuln - dt);
  if (s.shieldLevel > 0 && !s.shieldReady) {
    s.shieldTimer -= dt;
    if (s.shieldTimer <= 0) s.shieldReady = true;
  }
  for (const p of s.popups) {
    p.life -= dt;
    p.y -= 20 * dt;
  }
  s.popups = s.popups.filter((p) => p.life > 0);

  // 升級：簽核單要先跑流程
  if (s.pendingLevels > 0 && s.choices === null) {
    if (s.approvalLeft > 0) {
      s.approvalLeft -= dt;
      if (s.approvalLeft <= 0) s.choices = rollChoices(s);
    } else if (s.stats.traits.approvals > 0) {
      s.approvalLeft = 1.5 * s.stats.traits.approvals;
      popup(s, s.x, s.y - 40, '升級要先跑簽核流程……', '#f2c230', 1.5);
    } else {
      s.choices = rollChoices(s);
    }
  }

  if (s.hp <= 0) {
    s.hp = 0;
    s.status = 'lost';
  } else if (!s.flashbackUsed && s.hp <= s.maxHp * FLASHBACK_AT) {
    s.flashbackPending = true;
  }
}

function updateTraits(s: BrawlState, dt: number) {
  const { meetings, articles } = s.stats.traits;
  if (meetings > 0) {
    if (s.meetingLeft > 0) s.meetingLeft -= dt;
    else {
      s.meetingTimer -= dt;
      if (s.meetingTimer <= 0) {
        s.meetingLeft = 1.5 + 0.5 * meetings;
        s.meetingTimer = 30;
        popup(s, s.x, s.y - 40, '小桓被拉去開會了……', '#c3a6ef', 1.5);
      }
    }
  }
  if (articles > 0) {
    if (s.articleLeft > 0) s.articleLeft -= dt;
    else {
      s.articleTimer -= dt;
      if (s.articleTimer <= 0) {
        s.articleLeft = 3.5;
        s.articleTimer = Math.max(10, 25 - 5 * articles);
      }
    }
  }
}

function updateHallucination(s: BrawlState, dt: number) {
  if (s.hallu) {
    s.hallu.left -= dt;
    if (s.hallu.left <= 0) s.hallu = null;
    return;
  }
  s.halluTimer -= dt;
  if (s.halluTimer > 0) return;
  const kind = pick(s, ['invert', 'friendlyFire', 'fakes', 'overdrive'] as const);
  s.hallu = { kind, left: kind === 'fakes' ? 6 : 4.5 };
  s.halluTimer = s.stats.halluEvery * (0.7 + rand(s) * 0.6);
  if (kind === 'fakes') for (let i = 0; i < 4; i++) spawn(s, 'fake');
  if (kind === 'overdrive') {
    const a = rand(s) * Math.PI * 2;
    s.overdriveDir = { x: Math.cos(a), y: Math.sin(a) };
  }
  popup(s, W / 2, 110, HALLU_TEXT[kind], '#ff8ad8', 2);
}

function movePlayer(s: BrawlState, input: Input, dt: number) {
  if (s.meetingLeft > 0) return;
  const speed = s.stats.speed * s.speedMult;
  if (s.hallu?.kind === 'overdrive') {
    s.x += s.overdriveDir.x * speed * 1.8 * dt;
    s.y += s.overdriveDir.y * speed * 1.8 * dt;
    if (s.x < 20 || s.x > W - 20) s.overdriveDir.x *= -1;
    if (s.y < 20 || s.y > H - 20) s.overdriveDir.y *= -1;
  } else {
    let { dx, dy } = input;
    if (s.hallu?.kind === 'invert') {
      dx = -dx;
      dy = -dy;
    }
    const len = Math.hypot(dx, dy);
    if (len > 1) {
      dx /= len;
      dy /= len;
    }
    s.x += dx * speed * dt;
    s.y += dy * speed * dt;
  }
  s.x = Math.max(16, Math.min(W - 16, s.x));
  s.y = Math.max(16, Math.min(H - 16, s.y));
}

function nearestEnemy(s: BrawlState): Enemy | null {
  let best: Enemy | null = null;
  let bd = Infinity;
  for (const e of s.enemies) {
    const d = (e.x - s.x) ** 2 + (e.y - s.y) ** 2;
    if (d < bd) {
      bd = d;
      best = e;
    }
  }
  return best;
}

function fire(s: BrawlState, dt: number) {
  if (s.meetingLeft > 0) return;
  s.fireTimer -= dt;
  if (s.fireTimer > 0) return;
  const toWang = s.hallu?.kind === 'friendlyFire';
  const target = toWang ? s.wang : nearestEnemy(s);
  if (!target) return;
  s.fireTimer = s.fireCd;
  const base = Math.atan2(target.y - s.y, target.x - s.x);
  const spread = 0.16;
  for (let i = 0; i < s.projCount; i++) {
    const a = base + (i - (s.projCount - 1) / 2) * spread;
    s.bullets.push({
      x: s.x,
      y: s.y,
      vx: Math.cos(a) * BULLET_SPEED,
      vy: Math.sin(a) * BULLET_SPEED,
      r: s.projSize,
      dmg: BASE_DMG * s.dmgMult,
      pierce: s.pierce,
      life: 1.6,
      hit: [],
      toWang,
    });
  }
}

function damage(e: Enemy, amount: number) {
  if (e.kind === 'fake') {
    e.flash = 0.1;
    return;
  }
  e.hp -= amount;
  e.flash = 0.1;
}

function updateWeapons(s: BrawlState, dt: number) {
  // 會議通知：繞著小桓轉
  if (s.orbiters > 0) {
    s.orbitAngle += 3.2 * dt;
    for (let i = 0; i < s.orbiters; i++) {
      const a = s.orbitAngle + (i / s.orbiters) * Math.PI * 2;
      const ox = s.x + Math.cos(a) * 72;
      const oy = s.y + Math.sin(a) * 72;
      for (const e of s.enemies) {
        if (e.orbitCd > 0) continue;
        if (Math.hypot(e.x - ox, e.y - oy) < e.r + 10) {
          damage(e, 5 * s.dmgMult);
          e.orbitCd = 0.4;
        }
      }
    }
  }
  // 批次處理：周圍震波
  if (s.pulseLevel > 0) {
    s.pulseTimer -= dt;
    if (s.pulseTimer <= 0) {
      const radius = 90 + 25 * s.pulseLevel;
      for (const e of s.enemies) if (Math.hypot(e.x - s.x, e.y - s.y) < radius + e.r) damage(e, 7 * s.pulseLevel * s.dmgMult);
      s.pulseTimer = 3.2 - 0.4 * s.pulseLevel;
      s.pulseFx = 0.3;
    }
  }
  s.pulseFx = Math.max(0, s.pulseFx - dt);
  for (const e of s.enemies) {
    e.orbitCd = Math.max(0, e.orbitCd - dt);
    e.flash = Math.max(0, e.flash - dt);
  }
}

function hurtPlayer(s: BrawlState, amount: number) {
  if (s.invuln > 0 || amount <= 0) return;
  if (s.shieldReady) {
    s.shieldReady = false;
    s.shieldTimer = 10 - 2 * s.shieldLevel;
    s.invuln = 0.5;
    popup(s, s.x, s.y - 30, '已讀不回！', '#8fd3a8');
    return;
  }
  s.hp -= amount;
  s.invuln = 0.8;
  popup(s, s.x, s.y - 30, `-${amount}`, '#ff6b5b');
}

function moveEnemies(s: BrawlState, dt: number) {
  for (const e of s.enemies) {
    if (e.kind === 'boss') continue;
    const dx = s.x - e.x;
    const dy = s.y - e.y;
    const d = Math.hypot(dx, dy) || 1;
    e.x += (dx / d) * e.speed * dt;
    e.y += (dy / d) * e.speed * dt;
    if (e.life !== undefined) e.life -= dt;
    if (e.kind !== 'fake' && d < e.r + 14) {
      hurtPlayer(s, e.dmg);
      // 撞到後彈開一點
      e.x -= (dx / d) * 30;
      e.y -= (dy / d) * 30;
    }
  }
  resolveDeaths(s);
}

function resolveDeaths(s: BrawlState) {
  const alive: Enemy[] = [];
  for (const e of s.enemies) {
    if (e.kind === 'fake') {
      if ((e.life ?? 0) > 0) alive.push(e);
      continue;
    }
    if (e.hp > 0) {
      alive.push(e);
      continue;
    }
    s.kills++;
    if (e.kind === 'boss') {
      s.status = 'won';
      popup(s, e.x, e.y, '驗收通過！', '#ffd34d', 3);
      continue;
    }
    s.gems.push({ x: e.x, y: e.y, v: e.kind === 'elite' ? 5 : 1 });
    if (e.kind === 'elite') {
      popup(s, e.x, e.y - 20, '需求分裂了！', '#f5a35f');
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        spawn(s, 'small', { x: e.x + Math.cos(a) * 24, y: e.y + Math.sin(a) * 24 });
      }
    }
  }
  // 分裂出來的小需求在迴圈中 push 進陣列，for...of 會一併走到，所以 alive 已經包含它們
  s.enemies = alive;
  if (s.status === 'won') {
    s.enemies = [];
    s.enemyBullets = [];
  }
}

function updateBoss(s: BrawlState, dt: number) {
  const boss = s.enemies.find((e) => e.kind === 'boss');
  if (!boss) return;
  // 先走到上方，再左右晃
  const tx = W / 2 + Math.sin(s.t * 0.6) * 260;
  const ty = 110;
  boss.x += Math.sign(tx - boss.x) * Math.min(Math.abs(tx - boss.x), 90 * dt);
  boss.y += Math.sign(ty - boss.y) * Math.min(Math.abs(ty - boss.y), 60 * dt);
  if (Math.hypot(s.x - boss.x, s.y - boss.y) < boss.r + 14) hurtPlayer(s, boss.dmg);

  const enraged = boss.hp < boss.maxHp / 2;
  const tm = s.bossTimers;
  tm.radial -= dt;
  tm.aimed -= dt;
  tm.summon -= dt;
  if (tm.radial <= 0) {
    const n = enraged ? 18 : 14;
    const offset = rand(s) * Math.PI;
    for (let i = 0; i < n; i++) {
      const a = offset + (i / n) * Math.PI * 2;
      s.enemyBullets.push(enemyBullet(boss.x, boss.y, a, 150));
    }
    popup(s, boss.x, boss.y - 60, '「我們老闆說……」', '#ffd34d', 1.2);
    tm.radial = enraged ? 2.8 : 3.6;
  }
  if (tm.aimed <= 0) {
    const a = Math.atan2(s.y - boss.y, s.x - boss.x);
    for (const off of [-0.25, 0, 0.25]) s.enemyBullets.push(enemyBullet(boss.x, boss.y, a + off, 220));
    tm.aimed = enraged ? 1.6 : 2.2;
  }
  if (tm.summon <= 0) {
    for (let i = 0; i < 3; i++) spawn(s, 'small', { x: boss.x + (i - 1) * 40, y: boss.y + 40 });
    popup(s, boss.x, boss.y + 60, '「這個也要。」', '#ffffff', 1.2);
    tm.summon = 8;
  }
}

function enemyBullet(x: number, y: number, a: number, speed: number): Bullet {
  return { x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, r: 6, dmg: 8, pierce: 0, life: 5, hit: [] };
}

function moveBullets(s: BrawlState, dt: number) {
  for (const b of s.bullets) {
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.life -= dt;
    if (b.toWang) {
      if (Math.hypot(b.x - s.wang.x, b.y - s.wang.y) < 24) {
        b.life = 0;
        if (rand(s) < 0.3) popup(s, s.wang.x - 40, s.wang.y - 40, '王老大：？？？', '#ffffff');
      }
      continue;
    }
    for (const e of s.enemies) {
      if (b.life <= 0) break;
      if (b.hit.includes(e.id)) continue;
      if (Math.hypot(b.x - e.x, b.y - e.y) < b.r + e.r) {
        damage(e, b.dmg);
        b.hit.push(e.id);
        if (e.kind === 'fake' || b.hit.length > b.pierce) b.life = 0;
      }
    }
  }
  s.bullets = s.bullets.filter((b) => b.life > 0 && b.x > -30 && b.x < W + 30 && b.y > -30 && b.y < H + 30);

  for (const b of s.enemyBullets) {
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.life -= dt;
    if (Math.hypot(b.x - s.x, b.y - s.y) < b.r + 12) {
      hurtPlayer(s, b.dmg);
      b.life = 0;
    }
  }
  s.enemyBullets = s.enemyBullets.filter((b) => b.life > 0 && b.x > -30 && b.x < W + 30 && b.y > -30 && b.y < H + 30);
  resolveDeaths(s);
}

function collectGems(s: BrawlState, dt: number) {
  const kept: Gem[] = [];
  for (const g of s.gems) {
    const d = Math.hypot(s.x - g.x, s.y - g.y);
    if (d < 16) {
      s.xp += g.v;
      continue;
    }
    if (d < s.pickupR) {
      g.x += ((s.x - g.x) / d) * 420 * dt;
      g.y += ((s.y - g.y) / d) * 420 * dt;
    }
    kept.push(g);
  }
  s.gems = kept;
  while (s.xp >= s.xpNext) {
    s.xp -= s.xpNext;
    s.level++;
    s.xpNext = 5 + s.level * 4;
    s.pendingLevels++;
  }
}

// ---------- 升級 ----------

export function rollChoices(s: BrawlState): UpgradeId[] {
  const pool = (Object.keys(UPGRADES) as UpgradeId[]).filter((id) => (s.upgrades[id] ?? 0) < UPGRADES[id].max);
  const out: UpgradeId[] = [];
  while (out.length < 3 && pool.length > 0) {
    const i = Math.floor(rand(s) * pool.length);
    out.push(pool.splice(i, 1)[0]);
  }
  return out;
}

export function applyUpgrade(s: BrawlState, id: UpgradeId) {
  s.upgrades[id] = (s.upgrades[id] ?? 0) + 1;
  switch (id) {
    case 'handover_doc':
      s.projSize += 3;
      s.pierce += 1;
      break;
    case 'tune_prompt':
      s.fireCd *= 0.8;
      break;
    case 'ship_mvp':
      s.projCount += 1;
      break;
    case 'seen_no_reply':
      s.shieldLevel += 1;
      s.shieldReady = true;
      break;
    case 'headphones':
      s.speedMult += 0.2;
      break;
    case 'align_meeting':
      s.orbiters += 1;
      break;
    case 'batch_process':
      s.pulseLevel += 1;
      break;
    case 'afternoon_tea':
      s.maxHp += 10;
      s.hp = Math.min(s.maxHp, s.hp + Math.round(s.maxHp * 0.35));
      break;
    case 'bathroom_break':
      s.pickupR *= 1.6;
      break;
    case 'automation':
      s.dmgMult *= 1.35;
      break;
  }
}

/** 玩家選了升級 */
export function chooseUpgrade(s: BrawlState, id: UpgradeId) {
  if (!s.choices?.includes(id)) return;
  applyUpgrade(s, id);
  s.pendingLevels--;
  s.choices = null;
  s.invuln = Math.max(s.invuln, 0.6);
}

/** 閃回播完：回血、清掉子彈 */
export function applyFlashback(s: BrawlState) {
  s.flashbackPending = false;
  s.flashbackUsed = true;
  s.hp = Math.min(s.maxHp, s.hp + Math.round(s.maxHp * FLASHBACK_HEAL));
  s.enemyBullets = [];
  s.invuln = 2;
  popup(s, s.x, s.y - 40, '小桓想起了什麼……', '#ffd34d', 2);
}

export function bossOf(s: BrawlState): Enemy | undefined {
  return s.enemies.find((e) => e.kind === 'boss');
}

export function phaseLabel(s: BrawlState): string {
  if (s.bossSpawned) return '最終階段：客戶・國軍';
  if (s.t >= PHASE_ELITE) return `第二階段：需求變更（Boss 倒數 ${Math.ceil(PHASE_BOSS - s.t)} 秒）`;
  return `第一階段：小需求湧入（${Math.ceil(PHASE_ELITE - s.t)} 秒）`;
}

/** DEMO 用：直接跳到國軍登場前 3 秒，並先升幾級（隨機挑升級），免得 Lv 1 打 Boss */
export function skipToBoss(s: BrawlState, levels = 6) {
  s.t = PHASE_BOSS - 3;
  for (let i = 0; i < levels; i++) {
    const choices = rollChoices(s);
    if (choices.length === 0) break;
    applyUpgrade(s, choices[0]);
    s.level++;
    s.xpNext = 5 + s.level * 4;
  }
}
