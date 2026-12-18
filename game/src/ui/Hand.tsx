import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import { play } from './audio';
import { damagePer, damageTimes, effectiveCost, getCard, handleBonus, handleMult, needsTarget } from '../engine/combat';
import type { CardDef, CardInstance, CombatState } from '../engine/types';
import { CardView } from './CardView';

const DRAG_THRESHOLD = 8;
/** 往上拖超過手牌區這麼多 px 才算打出 */
const PLAY_LINE = 60;

/** 會隨這回合狀態變化的牌：顯示現在實際的數值 */
export function liveText(state: CombatState, card: CardDef, inst: CardInstance): string | undefined {
  const parts: string[] = [];
  const hasDamage = card.effects.some((e) => e.type === 'damage');
  for (const e of card.effects) {
    if (e.type !== 'damage') continue;
    const now = damagePer(state, e, handleBonus(state, card), handleMult(state, card));
    const times = damageTimes(state, e);
    if (now !== e.amount || times !== (e.times ?? 1)) parts.push(`處理 ${now}${times > 1 ? ` ×${times}` : ''}`);
  }
  if (card.type === 'handle' && hasDamage && (state.nextHandleAll ?? 0) > 0) parts.push('打全部工作');
  if ((state.replayNext ?? 0) > 0 && !card.effects.some((e) => e.type === 'replay') && card.cost !== null) parts.push('會執行兩次');
  if (inst.free) parts.push('這回合免費');
  return parts.length > 0 ? `⚡ 現在：${parts.join('，')}` : undefined;
}

export interface PlayRequest {
  uid: number;
  targetUid?: number;
  /** 牌放開時的位置，用來播飛出去的動畫 */
  from: DOMRect;
}

interface Props {
  state: CombatState;
  canPlay: (uid: number) => boolean;
  onPlay: (req: PlayRequest) => void;
  /** 點擊（沒有拖曳）時；pointerType 用來分辨手機觸控 */
  onClickCard?: (uid: number, pointerType: string) => void;
  selected?: number | null;
  /** 拖曳中、滑鼠下方的工作 uid（給工作卡高亮用） */
  onHover?: (enemyUid: number | null) => void;
}

interface Drag {
  uid: number;
  startX: number;
  startY: number;
  x: number;
  y: number;
  moved: boolean;
  targeted: boolean;
  rect: DOMRect;
}

function enemyUnder(x: number, y: number): number | null {
  const el = document.elementFromPoint(x, y)?.closest('[data-enemy-uid]');
  return el ? Number(el.getAttribute('data-enemy-uid')) : null;
}

export function Hand({ state, canPlay, onPlay, onClickCard, selected, onHover }: Props) {
  const [drag, setDrag] = useState<Drag | null>(null);
  const handRef = useRef<HTMLDivElement>(null);
  const cards = state.hand;
  const mid = (cards.length - 1) / 2;

  // 回合中途新抽到的牌：亮一下、標 NEW
  const prevHand = useRef<{ turn: number; uids: Set<number> } | null>(null);
  const [fresh, setFresh] = useState<Set<number>>(new Set());
  useEffect(() => {
    const before = prevHand.current;
    const uids = new Set(state.hand.map((c) => c.uid));
    prevHand.current = { turn: state.turn, uids };
    if (!before || before.turn !== state.turn) return;
    const added = state.hand.filter((c) => !before.uids.has(c.uid)).map((c) => c.uid);
    if (added.length === 0) return;
    play('flip');
    setFresh(new Set(added));
    const t = setTimeout(() => setFresh(new Set()), 1400);
    return () => clearTimeout(t);
  }, [state.hand, state.turn]);

  function down(e: ReactPointerEvent, inst: CardInstance) {
    if (e.button !== 0) return;
    const el = e.currentTarget as HTMLElement;
    el.setPointerCapture(e.pointerId);
    const card = getCard(inst.cardId);
    setDrag({
      uid: inst.uid,
      startX: e.clientX,
      startY: e.clientY,
      x: e.clientX,
      y: e.clientY,
      moved: false,
      targeted: needsTarget(card) && state.enemies.length > 0,
      rect: el.getBoundingClientRect(),
    });
  }

  function move(e: ReactPointerEvent) {
    if (!drag) return;
    const moved = drag.moved || Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) > DRAG_THRESHOLD;
    if (moved && !canPlay(drag.uid)) return;
    setDrag({ ...drag, x: e.clientX, y: e.clientY, moved });
    if (moved && drag.targeted) onHover?.(enemyUnder(e.clientX, e.clientY));
  }

  function up(e: ReactPointerEvent) {
    if (!drag) return;
    const d = drag;
    setDrag(null);
    onHover?.(null);
    if (!d.moved) {
      onClickCard?.(d.uid, e.pointerType);
      return;
    }
    if (!canPlay(d.uid)) return;
    const handTop = handRef.current?.getBoundingClientRect().top ?? window.innerHeight;
    const from = new DOMRect(e.clientX - d.rect.width / 2, e.clientY - d.rect.height / 2, d.rect.width, d.rect.height);
    if (d.targeted) {
      const target = enemyUnder(e.clientX, e.clientY);
      if (target !== null) onPlay({ uid: d.uid, targetUid: target, from });
    } else if (e.clientY < handTop - PLAY_LINE) {
      onPlay({ uid: d.uid, from });
    }
  }

  return (
    <div className="hand-area" ref={handRef}>
      <div className="hand-fan">
        {cards.map((inst, i) => {
          const card = getCard(inst.cardId);
          const offset = i - mid;
          const dragging = drag?.uid === inst.uid && drag.moved;
          const style: CSSProperties = dragging && !drag.targeted
            ? {
                transform: `translate(${drag.x - drag.startX}px, ${drag.y - drag.startY}px) rotate(0deg) scale(1.05)`,
                zIndex: 100,
                transition: 'none',
              }
            : {
                transform: `translateY(${Math.abs(offset) * 6}px) rotate(${offset * 4}deg)`,
                zIndex: dragging ? 100 : i,
              };
          return (
            <div
              key={inst.uid}
              data-hand-uid={inst.uid}
              className={`hand-slot ${dragging ? 'dragging' : ''} ${dragging && drag.targeted ? 'aiming' : ''} ${fresh.has(inst.uid) ? 'just-drawn' : ''}`}
              style={style}
              onPointerDown={(e) => down(e, inst)}
              onPointerMove={move}
              onPointerUp={up}
              onPointerCancel={() => {
                setDrag(null);
                onHover?.(null);
              }}
            >
              <div className="card-enter">
                <CardView
                  card={card}
                  live={liveText(state, card, inst)}
                  cost={effectiveCost(state, card, inst)}
                  disabled={!canPlay(inst.uid)}
                  selected={selected === inst.uid}
                />
              </div>
            </div>
          );
        })}
        {cards.length === 0 && <div className="empty">手上沒牌</div>}
      </div>

      {drag?.moved && drag.targeted && (
        <svg className="aim-arrow" width="100%" height="100%">
          <defs>
            <marker id="arrowhead" markerWidth="4" markerHeight="4" refX="2" refY="2" orient="auto">
              <rect x="0" y="0" width="4" height="4" fill="#f2c230" />
            </marker>
          </defs>
          <line
            x1={drag.rect.left + drag.rect.width / 2}
            y1={drag.rect.top + 20}
            x2={drag.x}
            y2={drag.y}
            stroke="#f2c230"
            strokeWidth="6"
            strokeDasharray="10 6"
            markerEnd="url(#arrowhead)"
          />
        </svg>
      )}
    </div>
  );
}
