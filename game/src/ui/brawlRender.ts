/** 驗收大亂鬥的畫面：會議室背景、需求單、國軍、子彈、碎紙特效、王老大的台詞、浮動搖桿 */
import { bossOf, H, W, type BrawlState, type Enemy } from '../brawl/brawl';
import { AVATARS, BRAWL_ART, PALETTE, type Sprite } from './sprites';

const FONT = "'Cubic 11', 'Microsoft JhengHei', monospace";
const INK = '#1d1d26';

// ---------- 像素圖 ----------

const spriteCache = new Map<Sprite, HTMLCanvasElement>();
function spriteCanvas(sprite: Sprite): HTMLCanvasElement {
  let c = spriteCache.get(sprite);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = 16;
  c.height = 16;
  const ctx = c.getContext('2d')!;
  sprite.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === '.') continue;
      ctx.fillStyle = PALETTE[ch];
      ctx.fillRect(x, y, 1, 1);
    }
  });
  spriteCache.set(sprite, c);
  return c;
}

function drawSprite(ctx: CanvasRenderingContext2D, sprite: Sprite, cx: number, cy: number, size: number) {
  ctx.drawImage(spriteCanvas(sprite), Math.round(cx - size / 2), Math.round(cy - size / 2), size, size);
}

export function drawText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, color: string, size = 14) {
  ctx.font = `${size}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 4;
  ctx.strokeStyle = INK;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

function shadow(ctx: CanvasRenderingContext2D, x: number, y: number, w: number) {
  ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
  ctx.fillRect(Math.round(x - w / 2), Math.round(y), Math.round(w), Math.max(3, Math.round(w / 6)));
}

// ---------- 會議室背景（畫一次就重複用） ----------

const bgCache = new Map<boolean, HTMLCanvasElement>();

function px(ctx: CanvasRenderingContext2D, color: string, x: number, y: number, w: number, h: number) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

function chair(ctx: CanvasRenderingContext2D, x: number, y: number, facing: 1 | -1) {
  // 椅背在外側、椅面朝場內
  const back = facing === 1 ? x : x + 18;
  px(ctx, INK, x - 1, y - 1, 24, 26);
  px(ctx, '#3d4656', x, y, 22, 24);
  px(ctx, '#2c3340', back, y, 4, 24);
  px(ctx, '#56617a', facing === 1 ? x + 6 : x + 2, y + 6, 14, 12);
}

function plant(ctx: CanvasRenderingContext2D, x: number, y: number) {
  px(ctx, INK, x - 13, y - 30, 26, 2);
  px(ctx, '#2f8f5b', x - 12, y - 28, 24, 14);
  px(ctx, '#8fd3a8', x - 8, y - 26, 6, 6);
  px(ctx, '#2f8f5b', x - 6, y - 36, 12, 10);
  px(ctx, '#8fd3a8', x + 1, y - 34, 4, 4);
  px(ctx, INK, x - 10, y - 14, 20, 16);
  px(ctx, '#b5533c', x - 8, y - 12, 16, 12);
  px(ctx, '#d9744f', x - 8, y - 12, 16, 3);
}

function makeBackground(boss: boolean): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  // 地毯：方塊地毯＋細點
  px(ctx, '#56606f', 0, 0, W, H);
  for (let y = 0; y < H; y += 48) {
    for (let x = 0; x < W; x += 48) {
      if (((x + y) / 48) % 2 === 0) px(ctx, '#525c6b', x, y, 48, 48);
      for (let i = 6; i < 48; i += 12) for (let j = 6; j < 48; j += 12) px(ctx, '#5c6777', x + i, y + j, 2, 2);
    }
  }
  // 會議桌的長地毯（中央深色條）
  px(ctx, '#4b5464', 120, 150, W - 240, 240);
  // 地毯滾邊：外框＋內框
  px(ctx, '#3f4757', 120, 150, W - 240, 6);
  px(ctx, '#3f4757', 120, 384, W - 240, 6);
  px(ctx, '#3f4757', 120, 150, 6, 240);
  px(ctx, '#3f4757', W - 126, 150, 6, 240);
  px(ctx, '#6a7488', 134, 164, W - 268, 2);
  px(ctx, '#6a7488', 134, 374, W - 268, 2);
  px(ctx, '#6a7488', 134, 164, 2, 212);
  px(ctx, '#6a7488', W - 136, 164, 2, 212);
  for (let x = 150; x < W - 150; x += 24) {
    px(ctx, '#56607a', x, 170, 8, 2);
    px(ctx, '#56607a', x, 368, 8, 2);
  }
  // 公司 logo 織在地毯中央
  ctx.font = `40px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#525c70';
  ctx.fillText('AI未來', W / 2, 262);
  ctx.font = `14px ${FONT}`;
  ctx.fillText('AI FUTURE・讓 AI 取代一切', W / 2, 300);

  // 牆面與踢腳板
  px(ctx, '#d8d0bd', 0, 0, W, 44);
  px(ctx, '#e6dfcf', 0, 0, W, 6);
  px(ctx, '#8a7f6a', 0, 44, W, 4);
  px(ctx, INK, 0, 48, W, 2);

  // 白板（左）
  px(ctx, INK, 58, 5, 148, 36);
  px(ctx, '#f7f7f2', 60, 7, 144, 32);
  px(ctx, '#3b74c4', 68, 14, 60, 2);
  px(ctx, '#c8402f', 68, 22, 90, 2);
  px(ctx, '#3b74c4', 68, 30, 40, 2);
  px(ctx, '#c8402f', 150, 12, 2, 22);
  px(ctx, '#c8402f', 150, 12, 40, 2);
  px(ctx, '#c8402f', 188, 12, 2, 22);

  // 投影幕（中）
  px(ctx, INK, 358, 2, 244, 42);
  px(ctx, boss ? '#8f2a20' : '#f4f4ee', 362, 6, 236, 34);
  ctx.font = `16px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = boss ? '#ffd34d' : INK;
  ctx.fillText(boss ? '⚠ 最終驗收・國軍' : '小桓 交接驗收簡報', W / 2, 24);

  // 時鐘（右）
  px(ctx, INK, 806, 8, 30, 30);
  px(ctx, '#f7f7f2', 808, 10, 26, 26);
  px(ctx, INK, 820, 14, 2, 10);
  px(ctx, INK, 820, 22, 8, 2);
  // 窗戶（右）
  px(ctx, INK, 860, 6, 80, 34);
  px(ctx, boss ? '#3b2f4a' : '#9cc3ef', 862, 8, 76, 30);
  px(ctx, INK, 899, 8, 2, 30);

  // 兩側椅子
  for (let y = 100; y < H - 60; y += 86) {
    chair(ctx, 6, y, 1);
    chair(ctx, W - 28, y, -1);
  }
  plant(ctx, 32, H - 8);
  plant(ctx, W - 170, H - 8);

  if (boss) {
    // 燈光變暗＋紅色邊緣
    px(ctx, 'rgba(20, 10, 30, 0.28)', 0, 0, W, H);
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = `rgba(200, 40, 30, ${0.1 - i * 0.015})`;
      ctx.fillRect(i * 8, 50 + i * 8, W - i * 16, 6);
      ctx.fillRect(i * 8, H - 6 - i * 8, W - i * 16, 6);
      ctx.fillRect(i * 8, 50 + i * 8, 6, H - 50 - i * 16);
      ctx.fillRect(W - 6 - i * 8, 50 + i * 8, 6, H - 50 - i * 16);
    }
  }
  return c;
}

function background(boss: boolean): HTMLCanvasElement {
  let c = bgCache.get(boss);
  if (!c) {
    c = makeBackground(boss);
    bgCache.set(boss, c);
  }
  return c;
}

/** 王老大的主管桌（畫在他前面，蓋住下半身） */
function wangDesk(ctx: CanvasRenderingContext2D, x: number, y: number) {
  px(ctx, INK, x - 46, y + 8, 92, 30);
  px(ctx, '#8e5f3c', x - 44, y + 10, 88, 26);
  px(ctx, '#a8744c', x - 44, y + 10, 88, 5);
  // 桌上的茶杯和名牌
  px(ctx, INK, x - 36, y + 2, 12, 10);
  px(ctx, '#f7f7f2', x - 34, y + 4, 8, 7);
  px(ctx, INK, x + 6, y + 4, 32, 8);
  px(ctx, '#f2c230', x + 8, y + 6, 28, 5);
}

// ---------- 敵人 ----------

function drawEnemy(ctx: CanvasRenderingContext2D, e: Enemy, t: number) {
  if (e.kind === 'boss') {
    shadow(ctx, e.x, e.y + 44, 80);
    // 走路時上下晃
    const bob = Math.round(Math.sin(t * 6) * 2);
    drawSprite(ctx, e.flash > 0 ? BRAWL_ART.guojun_hit : BRAWL_ART.guojun, e.x, e.y + bob, 104);
    if (e.flash > 0) {
      ctx.globalAlpha = 0.35;
      ctx.globalCompositeOperation = 'lighter';
      drawSprite(ctx, BRAWL_ART.guojun_hit, e.x, e.y + bob, 104);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
    }
    drawText(ctx, '客戶・國軍', e.x, e.y - 62, '#ffd34d', 14);
    return;
  }
  if (e.kind === 'fake') {
    // 幻覺：半透明、左右錯位閃爍
    const j = Math.sin(t * 40 + e.id) > 0 ? 2 : -2;
    ctx.globalAlpha = 0.35;
    drawSprite(ctx, BRAWL_ART.note, e.x + j, e.y, 34);
    ctx.globalAlpha = 0.5;
    drawSprite(ctx, BRAWL_ART.note, e.x - j, e.y, 34);
    ctx.globalAlpha = 1;
    drawText(ctx, e.label, e.x, e.y + 22, '#c3a6ef', 10);
    return;
  }
  const elite = e.kind === 'elite';
  const size = elite ? 48 : 34;
  shadow(ctx, e.x, e.y + size / 2 - 4, size * 0.7);
  // 需求單會微微搖晃
  const tilt = Math.round(Math.sin(t * 5 + e.id) * 1.5);
  drawSprite(ctx, elite ? BRAWL_ART.change : BRAWL_ART.note, e.x + tilt, e.y, size);
  if (e.flash > 0) {
    ctx.globalAlpha = 0.6;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(Math.round(e.x - size * 0.35), Math.round(e.y - size * 0.4), Math.round(size * 0.7), Math.round(size * 0.75));
    ctx.globalAlpha = 1;
  }
  drawText(ctx, e.label, e.x, e.y + size / 2 + 6, elite ? '#ffb27a' : '#ffffff', elite ? 12 : 10);
  if (elite) {
    px(ctx, INK, Math.round(e.x - 22), Math.round(e.y - size / 2 - 6), 44, 5);
    px(ctx, '#c8402f', Math.round(e.x - 21), Math.round(e.y - size / 2 - 5), Math.round(42 * Math.max(0, e.hp / e.maxHp)), 3);
  }
}

// ---------- 畫面特效（只在畫面這邊，不影響遊戲判定） ----------

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  color: string;
  w: number;
  h: number;
}

export interface Fx {
  particles: Particle[];
  /** 受傷時畫面抖動剩餘秒數 */
  shake: number;
  /** 王老大頭上的台詞 */
  wangLine: { text: string; left: number } | null;
  wangNext: number;
  /** 上一格的敵人（找出這格被打倒的） */
  lastEnemies: Map<number, Enemy>;
  lastHp: number;
  lastBoss: boolean;
  lastToWang: number;
  /** 浮動搖桿（畫布座標）；沒按住時是 null */
  stick: { ox: number; oy: number; kx: number; ky: number; r: number } | null;
}

export function createFx(s: BrawlState): Fx {
  return { particles: [], shake: 0, wangLine: null, wangNext: 6, lastEnemies: new Map(), lastHp: s.hp, lastBoss: s.bossSpawned, lastToWang: 0, stick: null };
}

const SHRED = ['#fff1a8', '#ffffff', '#d9c27a', '#f7f7f2'];
const CONFETTI = ['#ffd34d', '#8fd3a8', '#9cc3ef', '#ff8ad8', '#ffffff'];

function burst(fx: Fx, x: number, y: number, n: number, colors: string[], speed: number) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.4 + Math.random() * 0.8);
    const max = 0.45 + Math.random() * 0.4;
    fx.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.4, life: max, max, color: colors[i % colors.length], w: 2 + Math.floor(Math.random() * 3), h: 5 + Math.floor(Math.random() * 5) });
  }
}

const WANG_IDLE = ['拍照！拍照！', '這就是 AI 的力量！', '小桓加油～', '我早就說 AI 可以吧', '這段剪進尾牙影片', '兆大郎，有在錄嗎？'];

function say(fx: Fx, text: string, seconds = 2.6) {
  fx.wangLine = { text, left: seconds };
}

/** 每格更新畫面特效：被打倒的需求碎掉、受傷抖動、王老大講話 */
export function updateFx(fx: Fx, s: BrawlState, dt: number, running: boolean) {
  const alive = new Map(s.enemies.map((e) => [e.id, e]));
  for (const [id, e] of fx.lastEnemies) {
    if (alive.has(id)) continue;
    if (e.kind === 'boss') burst(fx, e.x, e.y, 60, CONFETTI, 260);
    else if (e.kind !== 'fake') burst(fx, e.x, e.y, e.kind === 'elite' ? 18 : 9, SHRED, 150);
  }
  fx.lastEnemies = alive;

  if (s.hp < fx.lastHp) fx.shake = 0.22;
  fx.lastHp = s.hp;

  if (!fx.lastBoss && s.bossSpawned) say(fx, '國軍是大客戶！別出包！', 3.5);
  fx.lastBoss = s.bossSpawned;

  const toWang = s.bullets.filter((b) => b.toWang).length;
  if (toWang > fx.lastToWang && toWang > 0) say(fx, '欸？寄給我幹嘛？');
  fx.lastToWang = toWang;

  if (running) {
    fx.shake = Math.max(0, fx.shake - dt);
    if (fx.wangLine) {
      fx.wangLine.left -= dt;
      if (fx.wangLine.left <= 0) fx.wangLine = null;
    }
    fx.wangNext -= dt;
    if (fx.wangNext <= 0) {
      fx.wangNext = 11 + Math.random() * 8;
      if (!fx.wangLine) say(fx, s.hp < s.maxHp * 0.3 ? '穩住！客戶在看！' : bossOf(s) ? '國軍：「規格不符。」' : WANG_IDLE[Math.floor(Math.random() * WANG_IDLE.length)]);
    }
  }
  for (const p of fx.particles) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 420 * dt;
    p.vx *= 0.98;
  }
  fx.particles = fx.particles.filter((p) => p.life > 0);
}

function speech(ctx: CanvasRenderingContext2D, text: string, rightX: number, bottomY: number) {
  ctx.font = `12px ${FONT}`;
  const w = Math.ceil(ctx.measureText(text).width) + 16;
  const h = 22;
  const x = Math.round(rightX - w);
  const y = Math.round(bottomY - h);
  px(ctx, INK, x - 2, y - 2, w + 4, h + 4);
  px(ctx, '#ffffff', x, y, w, h);
  px(ctx, INK, x + w - 16, y + h + 2, 6, 6);
  px(ctx, '#ffffff', x + w - 14, y + h, 4, 4);
  ctx.fillStyle = INK;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x + w / 2, y + h / 2 + 1);
}

// ---------- 主畫面 ----------

export function render(ctx: CanvasRenderingContext2D, s: BrawlState, face: Sprite, fx: Fx) {
  ctx.imageSmoothingEnabled = false;
  ctx.save();
  if (fx.shake > 0) ctx.translate(Math.round((Math.random() - 0.5) * 8), Math.round((Math.random() - 0.5) * 8));

  ctx.drawImage(background(s.bossSpawned), 0, 0);

  // 經驗：交接文件／金色資料夾
  for (const g of s.gems) drawSprite(ctx, g.v > 1 ? BRAWL_ART.folder : BRAWL_ART.doc, g.x, g.y + Math.round(Math.sin(s.t * 4 + g.x) * 1.5), g.v > 1 ? 28 : 22);

  // 王老大坐在主管桌後面旁觀
  drawSprite(ctx, AVATARS[bossOf(s) ? 'wang_shock' : fx.wangLine ? 'wang_smug' : 'wang'] ?? AVATARS.wang, s.wang.x, s.wang.y - 14, 64);
  wangDesk(ctx, s.wang.x, s.wang.y);
  if (fx.wangLine) speech(ctx, fx.wangLine.text, s.wang.x + 20, s.wang.y - 50);

  for (const e of s.enemies) if (e.kind !== 'boss') drawEnemy(ctx, e, s.t);
  for (const e of s.enemies) if (e.kind === 'boss') drawEnemy(ctx, e, s.t);

  // 批次處理的震波
  if (s.pulseFx > 0) {
    ctx.strokeStyle = 'rgba(255, 211, 77, 0.9)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(s.x, s.y, (90 + 25 * s.pulseLevel) * (1 - s.pulseFx / 0.3 / 2), 0, Math.PI * 2);
    ctx.stroke();
  }

  // 會議通知（繞著小桓轉）
  for (let i = 0; i < s.orbiters; i++) {
    const a = s.orbitAngle + (i / s.orbiters) * Math.PI * 2;
    drawSprite(ctx, BRAWL_ART.meeting, s.x + Math.cos(a) * 72, s.y + Math.sin(a) * 72, 28);
  }

  // 郵件（寄錯給王老大的是粉紅色）
  for (const b of s.bullets) {
    const size = Math.max(18, b.r * 3);
    drawSprite(ctx, BRAWL_ART.mail, b.x, b.y, size);
    if (b.toWang) {
      ctx.globalAlpha = 0.45;
      px(ctx, '#ff8ad8', Math.round(b.x - size * 0.44), Math.round(b.y - size * 0.22), Math.round(size * 0.88), Math.round(size * 0.55));
      ctx.globalAlpha = 1;
    }
  }
  // 客戶的追問
  for (const b of s.enemyBullets) drawSprite(ctx, BRAWL_ART.ask, b.x, b.y, 22);

  // 小桓
  shadow(ctx, s.x, s.y + 20, 34);
  const blink = s.invuln > 0 && Math.floor(s.t * 12) % 2 === 0;
  if (!blink) drawSprite(ctx, face, s.x, s.y, 48);
  if (s.shieldReady) {
    ctx.strokeStyle = '#8fd3a8';
    ctx.lineWidth = 3;
    ctx.strokeRect(s.x - 30, s.y - 30, 60, 60);
  }
  if (s.meetingLeft > 0) drawText(ctx, '開會中…', s.x, s.y - 36, '#c3a6ef', 12);

  // 碎紙
  for (const p of fx.particles) {
    ctx.globalAlpha = Math.min(1, p.life / p.max + 0.2);
    px(ctx, p.color, Math.round(p.x), Math.round(p.y), p.w, p.h);
  }
  ctx.globalAlpha = 1;

  for (const p of s.popups) drawText(ctx, p.text, p.x, p.y, p.color, 16);
  ctx.restore();

  // 浮動搖桿（不跟著抖）
  if (fx.stick) {
    const { ox, oy, kx, ky, r } = fx.stick;
    ctx.globalAlpha = 0.28;
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(ox, oy, r + 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f2ead6';
    ctx.beginPath();
    ctx.arc(ox, oy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(kx, ky, r * 0.45 + 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f2c230';
    ctx.beginPath();
    ctx.arc(kx, ky, r * 0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}
