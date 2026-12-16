import { useEffect, useRef, useState } from 'react';
import { canPlay, deadlineAfterTurn, endTurn, forecastEndTurn, getCard, needsTarget, playCard } from '../engine/combat';
import type { CombatState } from '../engine/types';
import { play as sfx } from './audio';
import { Flights, Popups, useFlights, useHitEffects } from './effects';
import { EnemyView } from './EnemyView';
import { Hand, type PlayRequest } from './Hand';
import { PixelSprite } from './PixelSprite';
import { AVATARS } from './sprites';

interface Props {
  title: string;
  state: CombatState;
  onChange: (s: CombatState) => void;
  onFinish: (s: CombatState) => void;
}

/** 結束回合預告：現在按下去會扣多少精神、從哪裡來 */
function Forecast({ state }: { state: CombatState }) {
  const f = forecastEndTurn(state);
  const parts: string[] = [];
  if (f.pressure > 0) parts.push(f.blocked > 0 ? `施壓 ${f.pressure}（推託擋 ${f.blocked}）` : `施壓 ${f.pressure}`);
  if (f.deadline > 0) parts.push(`⏰ 到期 ${f.deadline}（擋不住）`);
  if (f.chores > 0) parts.push(`雜事 ${f.chores}`);
  const level = f.total === 0 ? 'safe' : f.total >= state.sanity ? 'fatal' : f.total >= 10 ? 'warn' : '';
  return (
    <span className={`forecast ${level}`} title="甩鍋、擋掉可以讓施壓歸零；推託可以擋施壓；到期的傷害只能靠把工作做完或延後截止。">
      {f.total === 0 ? '✅ 結束回合預計：不扣精神' : `結束回合預計：精神 -${f.total}｜${parts.join('＋')}`}
      {f.waver > 0 && ` ｜🪤 動搖 +${f.waver}`}
    </span>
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
          <span className="chip">🛡️ 推託 {state.block}</span>
          <span className="chip energy">
            ⚡{' '}
            {Array.from({ length: Math.max(state.maxEnergy, state.energy) }, (_, i) => (
              <i key={i} className={i < state.energy ? 'on' : ''} />
            ))}
          </span>
          <span className="chip">🂠 {state.drawPile.length}｜🗑 {state.discard.length}</span>
          {Object.entries(state.powers).map(([p, n]) => (
            <span className="chip power" key={p}>
              {p === 'overdrive' ? '🔥 爆肝模式' : `✨ ${p === 'dodgeDiscount' ? '反正要走了' : p === 'resignDraft' ? '離職信草稿' : '耳機一戴'}`}
              {n && n > 1 ? ` ×${n}` : ''}
            </span>
          ))}
          {(state.handleBonusTurn ?? 0) > 0 && <span className="chip power" title="這回合處理牌每次處理的加成">📈 越做越順 +{state.handleBonusTurn}</span>}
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
      return globalThis.localStorage?.getItem(LOG_KEY) !== '0';
    } catch {
      return true;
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

export function CombatView({ title, state, onChange, onFinish }: Props) {
  const [selected, setSelected] = useState<number | null>(null);
  const [hoverEnemy, setHoverEnemy] = useState<number | null>(null);
  const { popups, shaking } = useHitEffects(state);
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

  function clickCard(uid: number) {
    if (finished || !canPlay(state, uid)) return;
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

      <div className="enemies">
        {state.enemies.map((e) => (
          <EnemyView
            key={e.uid}
            state={state}
            enemy={e}
            highlight={hoverEnemy === e.uid || selected !== null}
            shaking={shaking.has(e.uid)}
            popups={popups}
            onClick={selected !== null ? () => play({ uid: selected, targetUid: e.uid, from: cardRect(selected) }) : undefined}
          />
        ))}
        {state.enemies.length === 0 && <div className="empty big">桌上清空了 ✨</div>}
      </div>

      <div className="midbar">
        <ActorPanel state={state} face={yingFace(state)} name="小穎" label="精神" popups={popups} shaking={shaking.has('actor')} />
        <div className="midbar-actions">
          <span className="hint">
            {selected !== null ? '點一件工作當目標' : '把牌往上拖曳打出；需要目標的牌拖到工作上'}
          </span>
          {!finished && <Forecast state={state} />}
          {(() => {
            const due = state.enemies.filter((e) => e.workload > 0 && deadlineAfterTurn(e) <= 0);
            const dmg = due.reduce((n, e) => n + e.deadlineDamage, 0);
            return (
              <button
                type="button"
                data-tut="end-turn"
                className={`btn primary ${due.length ? 'end-danger' : ''}`}
                disabled={finished}
                title={due.length ? `現在結束回合，${due.map((e) => `「${e.name}」`).join('')}會到期，直接扣 ${dmg} 精神（擋不住）` : undefined}
                onClick={() => { setSelected(null); onChange(endTurn(state)); }}
              >
                結束回合 ⏎{due.length > 0 && <small className="end-warn">⚠ 有工作到期：-{dmg} 精神</small>}
              </button>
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
