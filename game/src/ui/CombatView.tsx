import { useEffect, useRef, useState } from 'react';
import { CardView } from './CardView';
import { canPlay, deadlineAfterTurn, effectiveCost, endTurn, forecastEndTurn, getCard, needsTarget, playCard, POWER_NAMES, POWER_TURNS } from '../engine/combat';
import type { CombatState, PowerId } from '../engine/types';
import { BG_H, BG_W, bgRects, type BgId, type Light } from './backgrounds';
import { play as sfx } from './audio';
import { Flights, Popups, useFlights, useHitEffects } from './effects';
import { EnemyView } from './EnemyView';
import { Hand, liveText, type PlayRequest } from './Hand';
import { PixelSprite } from './PixelSprite';
import { AVATARS } from './sprites';

interface Props {
  title: string;
  state: CombatState;
  /** 戰鬥背景（辦公室場景，淡淡地墊在工作後面） */
  bg?: { id: BgId; light: Light };
  onChange: (s: CombatState) => void;
  onFinish: (s: CombatState) => void;
}

/** 結束回合預告：現在按下去會扣多少精神、從哪裡來 */
/** 結束回合的預告等級：給按鈕上色、給預覽框用 */
export function forecastLevel(state: CombatState): '' | 'safe' | 'warn' | 'fatal' {
  const f = forecastEndTurn(state);
  return f.total === 0 ? 'safe' : f.total >= state.sanity ? 'fatal' : f.total >= 10 ? 'warn' : '';
}

/** 滑鼠移到「結束回合」上才出現的預覽 */
function Forecast({ state }: { state: CombatState }) {
  const f = forecastEndTurn(state);
  const rows: [string, string][] = [];
  if (f.pressure > 0) rows.push(['💢 施壓', f.blocked > 0 ? `${f.pressure}（推託擋 ${f.blocked}，扣 ${f.pressure - f.blocked}）` : `${f.pressure}`]);
  if (f.deadline > 0) rows.push(['⏰ 到期', `${f.deadline}（擋不住）`]);
  if (f.chores > 0) rows.push(['📎 手上的雜事', `${f.chores}`]);
  if (f.crunch > 0) rows.push(['⏰ 死線前一晚', `${f.crunch}（擋不住）`]);
  if (f.waver > 0) rows.push(['🪤 動搖', `+${f.waver}`]);
  if (state.block > f.blocked) rows.push(['🛡️ 推託作廢', `${state.block - f.blocked}（用不完的推託不會留到下回合）`]);
  return (
    <div className={`forecast forecast-pop ${forecastLevel(state)}`} role="tooltip">
      <div className="forecast-head">{f.total === 0 ? '✅ 現在結束回合：不扣精神' : `現在結束回合：精神 -${f.total}${f.total >= state.sanity ? '（會撐不住！）' : ''}`}</div>
      {rows.map(([k, v]) => (
        <div className="forecast-row" key={k}>
          <span>{k}</span>
          <b>{v}</b>
        </div>
      ))}
      <div className="forecast-tip">甩鍋、擋掉讓施壓歸零；推託擋施壓；到期只能靠做完或延後截止。</div>
    </div>
  );
}

export function yingFace(state: CombatState) {
  const ratio = state.sanity / state.maxSanity;
  if (ratio > 0.5) return AVATARS.ying_normal;
  if (ratio > 0.25) return AVATARS.ying_tired;
  return AVATARS.ying_broken;
}

export function ActorPanel({ state, face, name, label, popups, shaking }: {
  state: CombatState;
  face: string[];
  name: string;
  label: string;
  popups: ReturnType<typeof useHitEffects>['popups'];
  shaking: boolean;
}) {
  return (
    <div className={`actor-panel ${shaking ? 'shake' : ''}`}>
      <div className="actor-avatar">
        <PixelSprite sprite={face} scale={4} />
        <Popups popups={popups} on="actor" />
      </div>
      <div className="actor-info">
        <b>{name}</b>
        <div className="pbar">
          <div className="pbar-fill sanity" style={{ width: `${(Math.max(0, state.sanity) / state.maxSanity) * 100}%` }} />
          <span className="pbar-label">
            {label} {Math.max(0, state.sanity)}/{state.maxSanity}
          </span>
        </div>
        {state.waverMax != null && (
          <div className={`pbar waver ${state.waver / state.waverMax >= 0.6 ? "danger" : ""}`} title="動搖值：王老大的話術會讓它上升，推託擋不住，甩鍋可以。滿了就會被慰留，本局結束。「打開 104」「想起上次加班到半夜」可以降低。">
            <div className="pbar-fill waver" style={{ width: `${(state.waver / state.waverMax) * 100}%` }} />
            <span className="pbar-label">
              🪤 我要不要留下來…… {state.waver}/{state.waverMax}
            </span>
          </div>
        )}
        <div className="chips">
          <span className="chip" title="推託只在這回合有效：結束回合時先擋施壓，用不完的作廢">
            🛡️ 推託 {state.block}
            {state.block > 0 && <small className="block-note">回合結束作廢</small>}
          </span>
          <span className="chip energy">
            ⚡{' '}
            {Array.from({ length: Math.max(state.maxEnergy, state.energy) }, (_, i) => (
              <i key={i} className={i < state.energy ? 'on' : ''} />
            ))}
          </span>
          <span className="chip">🂠 {state.drawPile.length}｜🗑 {state.discard.length}</span>
          {(Object.entries(state.powers) as [PowerId, number][]).map(([p, n]) => {
            const left = state.powerTurns?.[p] ?? POWER_TURNS;
            return (
              <span className={`chip power${left === 0 ? ' last' : ''}`} key={p} title={left === 0 ? '這是最後一回合，下回合開始失效' : `還會再撐 ${left} 回合`}>
                {p === 'overdrive' ? '🔥' : p === 'multitask' ? '🪟' : '✨'} {POWER_NAMES[p]}
                {n > 1 ? ` ×${n}` : ''}
                <small className="power-left">{left === 0 ? '最後一回合' : `剩 ${left} 回合`}</small>
              </span>
            );
          })}
          {(state.handleBonusTurn ?? 0) > 0 && <span className="chip power" title="這回合處理牌每一下處理的加成">📈 越做越順 +{state.handleBonusTurn}</span>}
          {(state.handleMultTurn ?? 0) > 0 && <span className="chip power" title={`這回合處理牌每一下翻倍，回合結束失去 ${state.crunchCost ?? 0} 精神`}>⏰ 死線前一晚 ×{1 + state.handleMultTurn!}</span>}
          {(state.nextHandleAll ?? 0) > 0 && <span className="chip power" title="下一張處理牌會打全部工作">🔁 重構待命{state.nextHandleAll! > 1 ? ` ×${state.nextHandleAll}` : ''}</span>}
          {(state.replayNext ?? 0) > 0 && <span className="chip power" title="下一張牌會再執行一次">🔍 Code Review 待命{state.replayNext! > 1 ? ` ×${state.replayNext}` : ''}</span>}
        </div>
      </div>
    </div>
  );
}

const LOG_KEY = 'resign-countdown-20.logOpen';

/** 戰鬥紀錄：右下角的小視窗，可以折疊（記住開關狀態） */
export function LogPanel({ log }: { log: string[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(() => {
    try {
      return globalThis.localStorage?.getItem(LOG_KEY) === '1';
    } catch {
      return false;
    }
  });
  useEffect(() => {
    ref.current?.scrollTo({ top: ref.current.scrollHeight });
  }, [log.length, open]);
  function toggle() {
    setOpen((o) => {
      try {
        globalThis.localStorage?.setItem(LOG_KEY, o ? '0' : '1');
      } catch {
        /* 存不了就算了 */
      }
      return !o;
    });
  }
  const last = [...log].reverse().find((l) => !l.startsWith('──')) ?? '';
  return (
    <div className={`log-window ${open ? 'open' : 'closed'}`}>
      <button type="button" className="log-head" onClick={toggle} title={open ? '收起戰鬥紀錄' : '展開戰鬥紀錄'}>
        <span>📜 戰鬥紀錄</span>
        {!open && <span className="log-peek">{last.trim()}</span>}
        <span className="log-toggle">{open ? '▾ 收起' : '▴ 展開'}</span>
      </button>
      {open && (
        <div className="log" ref={ref}>
          {log.slice(-60).map((line, i) => (
            <div key={i}>{line}</div>
          ))}
        </div>
      )}
    </div>
  );
}

export function CombatView({ title, state, bg, onChange, onFinish }: Props) {
  const [selected, setSelected] = useState<number | null>(null);
  const [hoverEnemy, setHoverEnemy] = useState<number | null>(null);
  // 手機觸控：點牌先放大看說明，再點一次（或按「打出」）才出牌
  const [touch, setTouch] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.('(hover: none)').matches);
  const [forecastOpen, setForecastOpen] = useState(false);
  // 手指放開後瀏覽器會在同一點補一次 click：預覽剛打開的這一下不算
  const previewAt = useRef(0);
  useEffect(() => {
    previewAt.current = performance.now();
  }, [selected]);
  const selectedInst = selected !== null ? state.hand.find((c) => c.uid === selected) : undefined;
  const selectedNeedsTarget = !!selectedInst && needsTarget(getCard(selectedInst.cardId)) && state.enemies.length > 1;
  const previewReady = () => performance.now() - previewAt.current > 400;
  useEffect(() => setForecastOpen(false), [state.turn]);
  const { popups, shaking, ghosts } = useHitEffects(state);
  // 桌上的工作＋剛處理完的殘影（插回原本的位置，避免其他工作瞬間跳位）
  const desk: { enemy: CombatState['enemies'][number]; ghost?: (typeof ghosts)[number] }[] = state.enemies.map((enemy) => ({ enemy }));
  for (const g of [...ghosts].sort((a, b) => a.index - b.index)) {
    if (desk.some((d) => d.enemy.uid === g.enemy.uid)) continue;
    desk.splice(Math.min(g.index, desk.length), 0, { enemy: g.enemy, ghost: g });
  }
  const { flights, launch } = useFlights();
  const finished = state.status !== 'playing';

  // 音效：比較前後狀態
  const prevState = useRef<CombatState | null>(null);
  useEffect(() => {
    const before = prevState.current;
    prevState.current = state;
    if (!before) return;
    if (before.status === 'playing' && state.status !== 'playing') {
      sfx(state.status === 'won' ? 'win' : 'lose');
      return;
    }
    const finishedCount = before.enemies.filter((e) => !state.enemies.some((x) => x.uid === e.uid)).length;
    const damaged = before.enemies.some((e) => {
      const now = state.enemies.find((x) => x.uid === e.uid);
      return now && now.workload < e.workload;
    });
    if (finishedCount > 0) sfx('kill');
    else if (damaged) sfx('hit');
    if (state.sanity < before.sanity) sfx('hurt');
    else if (state.sanity > before.sanity) sfx('heal');
    if (state.block > before.block && state.turn === before.turn) sfx('block');
    if ((state.waver ?? 0) > (before.waver ?? 0)) setTimeout(() => sfx('waver'), 150);
    if (state.turn > before.turn) {
      setTimeout(() => sfx('turn'), 250);
      // 有工作這回合結束就會到期：響一下警報
      if (state.enemies.some((e) => e.workload > 0 && deadlineAfterTurn(e) <= 0)) setTimeout(() => sfx('alarm'), 550);
    }
  }, [state]);

  // Enter：結束回合（教學開著時會先被教學攔下）
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || finished || e.repeat) return;
      if (document.querySelector('.help-overlay, .spot-layer')) return;
      e.preventDefault();
      setSelected(null);
      onChange(endTurn(state));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  function cardRect(uid: number): DOMRect {
    return document.querySelector(`[data-hand-uid="${uid}"]`)?.getBoundingClientRect() ?? new DOMRect(0, 0, 0, 0);
  }

  function play({ uid, targetUid, from }: PlayRequest) {
    const inst = state.hand.find((c) => c.uid === uid);
    if (!inst || !canPlay(state, uid)) return;
    launch(inst.cardId, from, targetUid);
    sfx('card');
    onChange(playCard(state, uid, targetUid));
    setSelected(null);
  }

  function clickCard(uid: number, pointerType = 'mouse') {
    if (finished) return;
    const isTouch = touch || pointerType === 'touch';
    if (isTouch) {
      if (!touch) setTouch(true);
      // 第一下：選起來看說明（打不出的牌也能看）；第二下：出牌
      if (selected !== uid) {
        setSelected(uid);
        return;
      }
      if (!canPlay(state, uid)) return setSelected(null);
      const c = getCard(state.hand.find((x) => x.uid === uid)!.cardId);
      if (needsTarget(c) && state.enemies.length > 1) return;
      play({ uid, targetUid: state.enemies[0]?.uid, from: cardRect(uid) });
      return;
    }
    if (!canPlay(state, uid)) return;
    const card = getCard(state.hand.find((c) => c.uid === uid)!.cardId);
    if (needsTarget(card) && state.enemies.length > 1) {
      setSelected(selected === uid ? null : uid);
    } else {
      play({ uid, targetUid: state.enemies[0]?.uid, from: cardRect(uid) });
    }
  }

  return (
    <div className="screen combat">
      <div className="screen-title">
        <span>{title}</span>
        <span>第 {state.turn} 回合</span>
      </div>

      <div className={`enemies ${bg ? 'has-bg' : ''}`}>
        {bg && (
          <svg className="combat-bg" viewBox={`0 0 ${BG_W} ${BG_H}`} preserveAspectRatio="xMidYMid slice" shapeRendering="crispEdges" aria-hidden="true">
            {bgRects(bg.id, bg.light).map((r, i) => (
              <rect key={i} x={r.x} y={r.y} width={r.w} height={r.h} fill={r.c} />
            ))}
          </svg>
        )}
        {desk.map(({ enemy: e, ghost }) =>
          ghost ? (
            <EnemyView key={`ghost-${e.uid}`} state={ghost.state} enemy={e} highlight={false} popups={popups} done />
          ) : (
          <EnemyView
            key={e.uid}
            state={state}
            enemy={e}
            highlight={hoverEnemy === e.uid || selected !== null}
            shaking={shaking.has(e.uid)}
            popups={popups}
            onClick={selected !== null ? () => play({ uid: selected, targetUid: e.uid, from: cardRect(selected) }) : undefined}
          />
          ),
        )}
        {desk.length === 0 && <div className="empty big">桌上清空了 ✨</div>}
      </div>

      <div className="midbar">
        <ActorPanel state={state} face={yingFace(state)} name="小穎" label="精神" popups={popups} shaking={shaking.has('actor')} />
        <div className="midbar-actions">
          <span className="hint">
            {touch
              ? selected !== null
                ? selectedNeedsTarget
                  ? '👆 點一件工作當目標'
                  : '👆 按「打出」或再點一次'
                : '點牌看說明，點兩下出牌'
              : selected !== null
                ? '👉 點一件工作當目標'
                : '往上拖曳出牌（要目標的拖到工作上）'}
          </span>
          {(() => {
            const due = state.enemies.filter((e) => e.workload > 0 && deadlineAfterTurn(e) <= 0);
            const dmg = due.reduce((n, e) => n + e.deadlineDamage, 0);
            return (
              <div className={`end-turn-wrap ${forecastOpen ? 'open' : ''}`}>
                {!finished && (
                  <button
                    type="button"
                    className={`btn tiny forecast-toggle ${forecastLevel(state)}`}
                    aria-label="結束回合會怎樣"
                    aria-expanded={forecastOpen}
                    onClick={() => setForecastOpen((o) => !o)}
                  >
                    📊
                  </button>
                )}
                <button
                  type="button"
                  data-tut="end-turn"
                  className={`btn primary ${due.length || forecastLevel(state) === 'fatal' ? 'end-danger' : ''}`}
                  disabled={finished}
                  onClick={() => { setSelected(null); onChange(endTurn(state)); }}
                >
                  結束回合 ⏎{due.length > 0 && <small className="end-warn">⚠ 有工作到期：-{dmg} 精神</small>}
                </button>
                {!finished && <Forecast state={state} />}
              </div>
            );
          })()}
        </div>
      </div>

      <Hand
        state={state}
        canPlay={(uid) => !finished && canPlay(state, uid)}
        onPlay={play}
        onClickCard={clickCard}
        selected={selected}
        onHover={setHoverEnemy}
      />

      {touch && selected !== null && state.hand.some((c) => c.uid === selected) && !finished && (() => {
        const inst = state.hand.find((c) => c.uid === selected)!;
        const card = getCard(inst.cardId);
        const playable = canPlay(state, inst.uid);
        const aim = needsTarget(card) && state.enemies.length > 1;
        return (
          <div className="card-preview" role="dialog" aria-label={card.name}>
            <CardView card={card} live={liveText(state, card, inst)} cost={effectiveCost(state, card, inst)} disabled={!playable} />
            <div className="card-preview-actions">
              {!playable ? (
                <span className="card-preview-note">現在打不出來（體力不夠或不能打）</span>
              ) : aim ? (
                <span className="card-preview-note">👆 點上面的一件工作當目標</span>
              ) : (
                <button type="button" className="btn primary" onClick={() => previewReady() && play({ uid: inst.uid, targetUid: state.enemies[0]?.uid, from: cardRect(inst.uid) })}>
                  打出
                </button>
              )}
              <button type="button" className="btn" onClick={() => previewReady() && setSelected(null)}>
                取消
              </button>
            </div>
          </div>
        );
      })()}

      <LogPanel log={state.log} />
      <Flights flights={flights} />

      {finished && (
        <div className="overlay">
          <div className="dialog">
            <div className="dialog-title">{state.status === 'won' ? '✅ 下班了' : state.retained ? '🪤 動搖了' : '💀 撐不住了'}</div>
            <p>{state.status === 'won' ? '今天的工作都處理完了。' : state.retained ? '「……好吧，我再想想。」' : '小穎的精神歸零了……'}</p>
            <button type="button" className="btn primary" onClick={() => onFinish(state)}>
              繼續 →
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
