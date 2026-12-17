import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import {
  applyFlashback,
  bossOf,
  chooseUpgrade,
  createBrawl,
  H,
  HALLU_TEXT,
  phaseLabel,
  step,
  UPGRADES,
  W,
  type BrawlState,
  type BrawlStats,
  type Enemy,
} from '../brawl/brawl';
import { SCENES } from '../story/scenes';
import { play } from './audio';
import { PixelSprite } from './PixelSprite';
import { AVATARS, CARD_ART, PALETTE, type Sprite } from './sprites';
import { StoryScene } from './StoryScene';

interface Props {
  stats: BrawlStats;
  onFinish: (won: boolean) => void;
  /** 驗收中觸發了回憶（閃回） */
  onMemory: (id: string) => void;
}

type Overlay = 'start' | 'paused' | null;

// 把 16×16 像素圖先畫到小畫布，之後放大貼上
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

const FONT = "'Cubic 11', 'Microsoft JhengHei', monospace";
/** 觸控時小桓停在手指上方多少 px（畫面座標），才不會被手指擋住 */
const TOUCH_LIFT = 56;

function drawText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, color: string, size = 14) {
  ctx.font = `${size}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#1d1d26';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

function drawEnemy(ctx: CanvasRenderingContext2D, e: Enemy) {
  if (e.kind === 'boss') {
    drawSprite(ctx, AVATARS.client, e.x, e.y, 96);
    if (e.flash > 0) {
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.fillRect(e.x - 48, e.y - 48, 96, 96);
    }
    drawText(ctx, '客戶・驗收窗口', e.x, e.y - 60, '#ffd34d', 14);
    return;
  }
  const size = e.kind === 'elite' ? 14 : 12;
  ctx.font = `${size}px ${FONT}`;
  const w = ctx.measureText(e.label).width + 12;
  const h = size + 10;
  const x = Math.round(e.x - w / 2);
  const y = Math.round(e.y - h / 2);
  ctx.globalAlpha = e.kind === 'fake' ? 0.55 : 1;
  ctx.fillStyle = '#1d1d26';
  ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
  ctx.fillStyle = e.flash > 0 ? '#ffd34d' : e.kind === 'elite' ? '#f5a35f' : e.kind === 'fake' ? '#c3a6ef' : '#ffffff';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#1d1d26';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(e.label, e.x, e.y + 1);
  if (e.kind === 'elite') {
    ctx.fillStyle = '#c8402f';
    ctx.fillRect(x, y + h + 3, w * Math.max(0, e.hp / e.maxHp), 3);
  }
  ctx.globalAlpha = 1;
}

function botFace(s: BrawlState): Sprite {
  if (s.hallu) return AVATARS.bot_hallucinating;
  if (s.meetingLeft > 0) return AVATARS.bot_thinking;
  if (s.hp < s.maxHp * 0.3) return AVATARS.bot_crashed;
  return AVATARS.bot_confident;
}

function render(ctx: CanvasRenderingContext2D, s: BrawlState) {
  ctx.imageSmoothingEnabled = false;
  // 會議室地板
  ctx.fillStyle = '#6f7682';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#656b77';
  for (let x = 0; x < W; x += 48) ctx.fillRect(x, 0, 2, H);
  for (let y = 0; y < H; y += 48) ctx.fillRect(0, y, W, 2);

  // 王老大坐在角落旁觀
  drawSprite(ctx, AVATARS.wang, s.wang.x, s.wang.y, 48);
  drawText(ctx, '王老大（旁觀）', s.wang.x - 10, s.wang.y - 34, '#ffffff', 11);

  for (const g of s.gems) {
    ctx.fillStyle = g.v > 1 ? '#ffd34d' : '#8fd3a8';
    ctx.fillRect(Math.round(g.x - 4), Math.round(g.y - 4), 8, 8);
    ctx.fillStyle = '#1d1d26';
    ctx.fillRect(Math.round(g.x - 1), Math.round(g.y - 1), 2, 2);
  }

  for (const e of s.enemies) drawEnemy(ctx, e);

  // 批次處理的震波
  if (s.pulseFx > 0) {
    ctx.strokeStyle = 'rgba(255, 211, 77, 0.9)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(s.x, s.y, (90 + 25 * s.pulseLevel) * (1 - s.pulseFx / 0.3 / 2), 0, Math.PI * 2);
    ctx.stroke();
  }

  // 會議通知
  for (let i = 0; i < s.orbiters; i++) {
    const a = s.orbitAngle + (i / s.orbiters) * Math.PI * 2;
    const ox = s.x + Math.cos(a) * 72;
    const oy = s.y + Math.sin(a) * 72;
    ctx.fillStyle = '#1d1d26';
    ctx.fillRect(ox - 8, oy - 8, 16, 16);
    ctx.fillStyle = '#f2c230';
    ctx.fillRect(ox - 6, oy - 6, 12, 12);
  }

  // 郵件
  for (const b of s.bullets) {
    const w = b.r * 2;
    const h = Math.round(b.r * 1.4);
    ctx.fillStyle = b.toWang ? '#ff8ad8' : '#3b74c4';
    ctx.fillRect(Math.round(b.x - w / 2) - 1, Math.round(b.y - h / 2) - 1, w + 2, h + 2);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(Math.round(b.x - w / 2), Math.round(b.y - h / 2), w, h);
  }
  for (const b of s.enemyBullets) {
    ctx.fillStyle = '#1d1d26';
    ctx.fillRect(Math.round(b.x - 5), Math.round(b.y - 5), 10, 10);
    ctx.fillStyle = '#ff5b4a';
    ctx.fillRect(Math.round(b.x - 4), Math.round(b.y - 4), 8, 8);
  }

  // 小桓
  const blink = s.invuln > 0 && Math.floor(s.t * 12) % 2 === 0;
  if (!blink) drawSprite(ctx, botFace(s), s.x, s.y, 48);
  if (s.shieldReady) {
    ctx.strokeStyle = '#8fd3a8';
    ctx.lineWidth = 3;
    ctx.strokeRect(s.x - 30, s.y - 30, 60, 60);
  }
  if (s.meetingLeft > 0) drawText(ctx, '開會中…', s.x, s.y - 36, '#c3a6ef', 12);

  for (const p of s.popups) drawText(ctx, p.text, p.x, p.y, p.color, 16);
}

/** 驗收大亂鬥：滑鼠帶著小桓走，攻擊自動發射 */
export function BrawlView({ stats, onFinish, onMemory }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef<BrawlState>(createBrawl(stats, Date.now() % 1_000_000));
  const mouse = useRef({ mx: W / 2, my: H / 2 });
  const [overlay, setOverlay] = useState<Overlay>('start');
  const overlayRef = useRef<Overlay>('start');
  const [, setTick] = useState(0);
  const [retried, setRetried] = useState(false);
  const [flashStep, setFlashStep] = useState(0);

  overlayRef.current = overlay;

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let hudAt = 0;
    const loop = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      const s = stateRef.current;
      const before = { choices: s.choices, flash: s.flashbackPending, status: s.status };
      const snap = { kills: s.kills, hp: s.hp, bullets: s.bullets.length, boss: s.bossSpawned, hallu: s.hallu };
      if (overlayRef.current === null) step(s, mouse.current, dt);
      if (s.bullets.length > snap.bullets) play('shoot');
      if (s.kills > snap.kills) play('pop');
      if (s.hp < snap.hp) play('hurt');
      if (!snap.boss && s.bossSpawned) play('boss');
      if (!snap.hallu && s.hallu) play('glitch');
      if (!before.choices && s.choices) play('levelup');
      if (before.status === 'playing' && s.status !== 'playing') play(s.status === 'won' ? 'win' : 'lose');
      const ctx = canvasRef.current?.getContext('2d');
      if (ctx) render(ctx, s);
      // HUD 每 0.1 秒更新一次；狀態有變化時立刻更新
      if (now - hudAt > 100 || before.choices !== s.choices || before.flash !== s.flashbackPending || before.status !== s.status) {
        hudAt = now;
        setTick((t) => t + 1);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  // Esc 暫停；切到別的視窗自動暫停
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOverlay((o) => (o === null ? 'paused' : o === 'paused' ? null : o));
    };
    const onHide = () => {
      if (document.hidden) setOverlay((o) => (o === null ? 'paused' : o));
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('visibilitychange', onHide);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('visibilitychange', onHide);
    };
  }, []);

  function onPointerMove(e: ReactPointerEvent<HTMLCanvasElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    // 手指會擋住小桓：觸控時讓它待在手指上方一點
    const lift = e.pointerType === 'touch' ? TOUCH_LIFT : 0;
    mouse.current = { mx: ((e.clientX - rect.left) / rect.width) * W, my: Math.max(0, ((e.clientY - lift - rect.top) / rect.height) * H) };
  }

  function retry() {
    stateRef.current = createBrawl(stats, Date.now() % 1_000_000);
    setRetried(true);
    setOverlay('start');
  }

  const coarse = typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches;
  const s = stateRef.current;
  const boss = bossOf(s);
  const hpPct = (s.hp / s.maxHp) * 100;

  return (
    <div className="brawl">
      <div className="brawl-hud">
        <span className="brawl-version">
          小桓 <b>{stats.version}</b>
        </span>
        <div className="pbar brawl-hp">
          <div className="pbar-fill sanity" style={{ width: `${hpPct}%` }} />
          <span className="pbar-label">
            穩定度 {Math.ceil(s.hp)}/{s.maxHp}
          </span>
        </div>
        <div className="pbar brawl-xp">
          <div className="pbar-fill handover" style={{ width: `${(s.xp / s.xpNext) * 100}%` }} />
          <span className="pbar-label">Lv {s.level}</span>
        </div>
        <span className="brawl-phase">{phaseLabel(s)}</span>
        <button type="button" className="btn tiny" onClick={() => setOverlay((o) => (o === null ? 'paused' : o))}>
          ⏸ 暫停
        </button>
      </div>

      <div className={`brawl-stage ${s.hallu ? `hallu hallu-${s.hallu.kind}` : ''}`}>
        <canvas ref={canvasRef} width={W} height={H} onPointerMove={onPointerMove} onPointerDown={onPointerMove} />

        {boss && (
          <div className="boss-bar">
            <span>客戶・驗收窗口</span>
            <div className="pbar">
              <div className="pbar-fill work" style={{ width: `${(boss.hp / boss.maxHp) * 100}%` }} />
            </div>
          </div>
        )}

        {s.hallu && <div className="hallu-banner">🌀 {HALLU_TEXT[s.hallu.kind]}</div>}

        {s.articleLeft > 0 && (
          <div className="article-popup">
            <b>王老大 轉傳了一篇文章</b>
            <p>【震驚】AI 將在 6 個月內取代所有工程師！老闆們都在看的 10 個趨勢（第 7 個你一定想不到）</p>
          </div>
        )}

        {s.approvalLeft > 0 && !s.choices && <div className="approval-wait">📝 升級申請送簽中……野格：「要跑個流程喔。」</div>}

        {s.choices && (
          <div className="brawl-overlay">
            <h3>Lv {s.level}！小穎的遠端支援（三選一）</h3>
            <div className="upgrade-list">
              {s.choices.map((id) => (
                <button
                  key={id}
                  type="button"
                  className="upgrade"
                  onClick={() => {
                    chooseUpgrade(s, id);
                    setTick((t) => t + 1);
                  }}
                >
                  <PixelSprite sprite={CARD_ART[UPGRADES[id].card]} scale={3} />
                  <b>{UPGRADES[id].name}</b>
                  <span>{UPGRADES[id].desc}</span>
                  {(s.upgrades[id] ?? 0) > 0 && <small>已有 {s.upgrades[id]} 級</small>}
                </button>
              ))}
            </div>
          </div>
        )}

        {s.flashbackPending && (
          <div className="brawl-story">
            <StoryScene
              scene={SCENES.flashback}
              step={flashStep}
              onStep={setFlashStep}
              onDone={() => {
                applyFlashback(s);
                onMemory('prototype');
                setTick((t) => t + 1);
              }}
            />
          </div>
        )}

        {overlay === 'start' && s.status === 'playing' && (
          <div className="brawl-overlay">
            <h3>{retried ? '流程重跑：再驗收一次' : '週五・驗收大亂鬥'}</h3>
            <p>
              小桓 <b>{stats.version}</b>（交接 {stats.handover}%）：「{stats.versionLine}」
            </p>
            <ul className="brawl-rules">
              {coarse ? (
                <li>👆 <b>手指按住畫面拖曳</b>，小桓會跟著走（停在手指上方一點）；回覆郵件會<b>自動發射</b>。</li>
              ) : (
                <li>🖱 <b>移動滑鼠</b>，小桓會跟著游標走；回覆郵件會<b>自動發射</b>。</li>
              )}
              <li>閃開客戶的需求與子彈。撿經驗升級，選擇小穎的遠端支援。</li>
              <li>撐過約 2 分鐘後，客戶「驗收窗口」登場。打倒它就通過驗收。</li>
              <li>小桓偶爾會出現<b>幻覺</b>（方向顛倒、亂寄信……），撐過去就好。</li>
              {!retried && <li>失敗可以重試一次。{coarse ? '按右上角「⏸ 暫停」暫停。' : '按 Esc 暫停。'}</li>}
            </ul>
            <div className="brawl-statline">
              穩定度 {stats.maxHp}｜速度 {stats.speed}｜發射間隔 {stats.fireCd.toFixed(2)} 秒｜傷害 ×{stats.dmgMult.toFixed(2)}｜幻覺約每 {Math.round(stats.halluEvery)} 秒
            </div>
            <button type="button" className="btn primary big" onClick={() => setOverlay(null)}>
              開始驗收 →
            </button>
          </div>
        )}

        {overlay === 'paused' && s.status === 'playing' && (
          <div className="brawl-overlay">
            <h3>⏸ 暫停中</h3>
            <button type="button" className="btn primary" onClick={() => setOverlay(null)}>
              繼續
            </button>
          </div>
        )}

        {s.status === 'won' && (
          <div className="brawl-overlay win">
            <h3>✅ 驗收通過！</h3>
            <p>客戶：「……好，就這樣吧。」王老大已經在拍照發動態了。</p>
            <button type="button" className="btn primary big" onClick={() => onFinish(true)}>
              下班 →
            </button>
          </div>
        )}

        {s.status === 'lost' && (
          <div className="brawl-overlay lose">
            {!retried ? (
              <>
                <h3>💥 小桓當機了</h3>
                <div className="speaker">
                  <PixelSprite sprite={AVATARS.yage} scale={4} />
                  <div className="speaker-bubble">沒關係～流程可以重跑一次喔。</div>
                </div>
                <button type="button" className="btn primary big" onClick={retry}>
                  重跑流程（最後一次）
                </button>
              </>
            ) : (
              <>
                <h3>❌ 驗收失敗</h3>
                <p>客戶闔上筆電：「我們再評估一下。」</p>
                <button type="button" className="btn primary big" onClick={() => onFinish(false)}>
                  面對現實 →
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
