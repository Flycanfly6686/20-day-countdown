import { useEffect, useRef, useState } from 'react';
import { canPlay, deadlineAfterTurn, endTurn, getCard, needsTarget, playCard } from '../engine/combat';
import type { CombatState } from '../engine/types';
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
              ✨ {p === 'dodgeDiscount' ? '反正要走了' : '耳機一戴'}
              {n && n > 1 ? ` ×${n}` : ''}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

export function LogPanel({ log }: { log: string[] }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.scrollTo({ top: ref.current.scrollHeight });
  }, [log.length]);
  return (
    <div className="log" ref={ref}>
      {log.slice(-40).map((line, i) => (
        <div key={i}>{line}</div>
      ))}
    </div>
  );
}

export function CombatView({ title, state, onChange, onFinish }: Props) {
  const [selected, setSelected] = useState<number | null>(null);
  const [hoverEnemy, setHoverEnemy] = useState<number | null>(null);
  const { popups, shaking } = useHitEffects(state);
  const { flights, launch } = useFlights();
  const finished = state.status !== 'playing';

  function cardRect(uid: number): DOMRect {
    return document.querySelector(`[data-hand-uid="${uid}"]`)?.getBoundingClientRect() ?? new DOMRect(0, 0, 0, 0);
  }

  function play({ uid, targetUid, from }: PlayRequest) {
    const inst = state.hand.find((c) => c.uid === uid);
    if (!inst || !canPlay(state, uid)) return;
    launch(inst.cardId, from, targetUid);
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
          {(() => {
            const due = state.enemies.filter((e) => e.workload > 0 && deadlineAfterTurn(e) <= 0);
            const dmg = due.reduce((n, e) => n + e.deadlineDamage, 0);
            return (
              <button
                type="button"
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
            <div className="dialog-title">{state.status === 'won' ? '✅ 下班了' : '💀 撐不住了'}</div>
            <p>{state.status === 'won' ? '今天的工作都處理完了。' : '小穎的精神歸零了……'}</p>
            <button type="button" className="btn primary" onClick={() => onFinish(state)}>
              繼續 →
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
