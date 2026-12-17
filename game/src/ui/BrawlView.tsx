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
  type Input,
} from '../brawl/brawl';
import { SCENES } from '../story/scenes';
import { play } from './audio';
import { PixelSprite } from './PixelSprite';
import { createFx, render, updateFx, type Fx } from './brawlRender';
import { AVATARS, BRAWL_ART, CARD_ART, type Sprite } from './sprites';
import { StoryScene } from './StoryScene';

interface Props {
  stats: BrawlStats;
  onFinish: (won: boolean) => void;
  /** 驗收中觸發了回憶（閃回） */
  onMemory: (id: string) => void;
  /** 建立戰鬥後再調整（DEMO 直接打 Boss 用）；重試時也會套用 */
  setup?: (s: BrawlState) => void;
}

type Overlay = 'start' | 'paused' | null;

/** 浮動搖桿推到底的距離（螢幕 px） */
const STICK_R = 44;
/** 推不到這個比例就當作沒推（避免手指微抖） */
const STICK_DEAD = 0.15;

const KEY_DIR: Record<string, [number, number]> = {
  KeyW: [0, -1],
  ArrowUp: [0, -1],
  KeyS: [0, 1],
  ArrowDown: [0, 1],
  KeyA: [-1, 0],
  ArrowLeft: [-1, 0],
  KeyD: [1, 0],
  ArrowRight: [1, 0],
};

/** 鍵盤方向：同時按兩個方向就斜走（長度一樣是 1） */
export function keyboardInput(keys: Set<string>): Input {
  let dx = 0;
  let dy = 0;
  for (const k of keys) {
    const d = KEY_DIR[k];
    if (d) {
      dx += d[0];
      dy += d[1];
    }
  }
  const len = Math.hypot(dx, dy);
  return len > 0 ? { dx: dx / len, dy: dy / len } : { dx: 0, dy: 0 };
}

/** 搖桿方向：手指離起點的距離換成 0～1，太小當作沒推 */
export function stickInput(ox: number, oy: number, x: number, y: number, r = STICK_R): Input {
  const dx = x - ox;
  const dy = y - oy;
  const len = Math.hypot(dx, dy);
  if (len < r * STICK_DEAD) return { dx: 0, dy: 0 };
  const k = Math.min(len, r) / r / len;
  return { dx: dx * k, dy: dy * k };
}

/** 驗收前的圖鑑：畫面上的東西是什麼、要躲還是要撿 */
const LEGEND: { sprite: Sprite; name: string; tip: string; kind: 'avoid' | 'get' | 'you' }[] = [
  { sprite: BRAWL_ART.note, name: '需求', tip: '碰到扣穩定度', kind: 'avoid' },
  { sprite: BRAWL_ART.change, name: '需求變更', tip: '打倒會分裂', kind: 'avoid' },
  { sprite: BRAWL_ART.ask, name: '客戶追問', tip: '子彈，要躲', kind: 'avoid' },
  { sprite: BRAWL_ART.guojun, name: '客戶・國軍', tip: '最後的 Boss', kind: 'avoid' },
  { sprite: BRAWL_ART.doc, name: '交接文件', tip: '經驗，去撿', kind: 'get' },
  { sprite: BRAWL_ART.folder, name: '金色資料夾', tip: '大量經驗', kind: 'get' },
  { sprite: BRAWL_ART.mail, name: '你的郵件', tip: '自動發射', kind: 'you' },
];

export function BrawlLegend() {
  return (
    <div className="brawl-legend">
      {LEGEND.map((l) => (
        <div key={l.name} className={`legend-item legend-${l.kind}`}>
          <PixelSprite sprite={l.sprite} scale={2} />
          <b>{l.name}</b>
          <span>{l.tip}</span>
        </div>
      ))}
    </div>
  );
}

function botFace(s: BrawlState): Sprite {
  if (s.hallu) return AVATARS.bot_hallucinating;
  if (s.meetingLeft > 0) return AVATARS.bot_thinking;
  if (s.hp < s.maxHp * 0.3) return AVATARS.bot_crashed;
  return AVATARS.bot_confident;
}

/** 驗收大亂鬥：WASD／方向鍵或浮動搖桿移動，攻擊自動發射 */
export function BrawlView({ stats, onFinish, onMemory, setup }: Props) {
  const fresh = () => {
    const b = createBrawl(stats, Date.now() % 1_000_000);
    setup?.(b);
    return b;
  };
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [initial] = useState(fresh);
  const stateRef = useRef<BrawlState>(initial);
  const keys = useRef(new Set<string>());
  /** 搖桿：起點與目前手指位置（螢幕座標） */
  const stick = useRef<{ id: number; ox: number; oy: number; x: number; y: number } | null>(null);
  const fxRef = useRef<Fx>(createFx(stateRef.current));
  const [bossIntro, setBossIntro] = useState(false);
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
      const running = overlayRef.current === null;
      const st = stick.current;
      const input = st ? stickInput(st.ox, st.oy, st.x, st.y) : keyboardInput(keys.current);
      if (running) step(s, input, dt);
      if (s.bullets.length > snap.bullets) play('shoot');
      if (s.kills > snap.kills) play('pop');
      if (s.hp < snap.hp) play('hurt');
      if (!snap.boss && s.bossSpawned) {
        play('boss');
        setBossIntro(true);
        setTimeout(() => setBossIntro(false), 2800);
      }
      if (!snap.hallu && s.hallu) play('glitch');
      if (!before.choices && s.choices) play('levelup');
      if (before.status === 'playing' && s.status !== 'playing') play(s.status === 'won' ? 'win' : 'lose');
      const ctx = canvasRef.current?.getContext('2d');
      const fx = fxRef.current;
      updateFx(fx, s, Math.min(dt, 0.05), running && !s.choices && !s.flashbackPending);
      fx.stick = null;
      const canvas = canvasRef.current;
      if (st && canvas) {
        // 螢幕座標換成畫布座標，畫出搖桿
        const rect = canvas.getBoundingClientRect();
        const k = W / rect.width;
        const v = stickInput(st.ox, st.oy, st.x, st.y);
        const ox = (st.ox - rect.left) * k;
        const oy = (st.oy - rect.top) * k;
        fx.stick = { ox, oy, kx: ox + v.dx * STICK_R * k, ky: oy + v.dy * STICK_R * k, r: STICK_R * k };
      }
      if (ctx) render(ctx, s, botFace(s), fx);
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
      if (KEY_DIR[e.code]) {
        keys.current.add(e.code);
        e.preventDefault(); // 方向鍵不要捲動頁面
      }
    };
    const onKeyUp = (e: KeyboardEvent) => keys.current.delete(e.code);
    // 切走視窗時放開所有按鍵，免得回來後小桓自己一直走
    const onBlur = () => keys.current.clear();
    const onHide = () => {
      if (document.hidden) setOverlay((o) => (o === null ? 'paused' : o));
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onHide);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onHide);
    };
  }, []);

  // 浮動搖桿：手指按下的地方就是搖桿中心（滑鼠不控制移動，電腦用鍵盤）
  function onPointerDown(e: ReactPointerEvent<HTMLCanvasElement>) {
    if (e.pointerType === 'mouse' || stick.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    stick.current = { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: e.clientX, y: e.clientY };
  }
  function onPointerMove(e: ReactPointerEvent<HTMLCanvasElement>) {
    const st = stick.current;
    if (st && st.id === e.pointerId) stick.current = { ...st, x: e.clientX, y: e.clientY };
  }
  function onPointerUp(e: ReactPointerEvent<HTMLCanvasElement>) {
    if (stick.current?.id === e.pointerId) stick.current = null;
  }

  function retry() {
    stateRef.current = fresh();
    fxRef.current = createFx(stateRef.current);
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
        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        />

        {boss && (
          <div className="boss-bar">
            <span>客戶・國軍</span>
            <div className="pbar">
              <div className="pbar-fill work" style={{ width: `${(boss.hp / boss.maxHp) * 100}%` }} />
            </div>
          </div>
        )}

        {bossIntro && (
          <div className="boss-intro">
            <PixelSprite sprite={BRAWL_ART.guojun} scale={6} />
            <div>
              <small>FINAL・最終驗收</small>
              <b>客戶「國軍」登場！</b>
              <span>「報告！這跟當初講的規格不一樣！」</span>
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
                <li>🕹 <b>手指按住畫面任何地方</b>就會出現搖桿，往哪拖小桓就往哪走，放開就停；回覆郵件會<b>自動發射</b>。</li>
              ) : (
                <li>⌨ <b>WASD 或方向鍵</b>移動小桓，可以斜走；回覆郵件會<b>自動發射</b>。</li>
              )}
              <li>閃開客戶的需求與子彈。撿經驗升級，選擇小穎的遠端支援。</li>
              <li>撐過約 2 分鐘後，客戶「國軍」登場。打倒他就通過驗收。</li>
              <li>小桓偶爾會出現<b>幻覺</b>（方向顛倒、亂寄信……），撐過去就好。</li>
              {!retried && <li>失敗可以重試一次。{coarse ? '按右上角「⏸ 暫停」暫停。' : '按 Esc 暫停。'}</li>}
            </ul>
            <BrawlLegend />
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
