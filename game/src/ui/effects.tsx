import { useEffect, useRef, useState } from 'react';
import { getCard } from '../engine/combat';
import type { CombatState, EnemyState } from '../engine/types';
import { CardView } from './CardView';

export interface Popup {
  id: number;
  /** 'actor' = 小穎／小桓本人，其他為工作 uid */
  on: number | 'actor';
  text: string;
  kind: 'damage' | 'block' | 'hurt' | 'expire';
  /** 晚一點才跳（毫秒） */
  delay?: number;
}

let popupId = 1;

/** 剛處理完的工作：留一個殘影蓋「DONE」章，再消失 */
export interface Ghost {
  enemy: EnemyState;
  /** 消失前在桌上的位置 */
  index: number;
  /** 消失前的戰鬥狀態（畫殘影用） */
  state: CombatState;
}

export const GHOST_MS = 750;

/** 比較前後狀態，產生跳數字與抖動效果 */
export function useHitEffects(state: CombatState) {
  const prev = useRef<CombatState | null>(null);
  const [popups, setPopups] = useState<Popup[]>([]);
  const [shaking, setShaking] = useState<Set<number | 'actor'>>(new Set());
  const [ghosts, setGhosts] = useState<Ghost[]>([]);

  useEffect(() => {
    const before = prev.current;
    prev.current = state;
    if (!before) return;

    // 這一步處理完（從桌上消失）的工作
    if (state.turn === before.turn || state.status !== 'playing') {
      const gone: Ghost[] = before.enemies
        .map((enemy, index) => ({ enemy, index, state: before }))
        .filter((g) => !state.enemies.some((x) => x.uid === g.enemy.uid));
      if (gone.length > 0) {
        setGhosts((gs) => [...gs, ...gone]);
        const uids = new Set(gone.map((g) => g.enemy.uid));
        setTimeout(() => setGhosts((gs) => gs.filter((g) => !uids.has(g.enemy.uid))), GHOST_MS);
      }
    }

    const fresh: Popup[] = [];
    for (const e of before.enemies) {
      const now = state.enemies.find((x) => x.uid === e.uid);
      const after = now ? now.workload : 0;
      if (after < e.workload) fresh.push({ id: popupId++, on: e.uid, text: `-${e.workload - Math.max(0, after)}`, kind: 'damage' });
    }
    if (state.sanity < before.sanity) {
      fresh.push({ id: popupId++, on: 'actor', text: `-${before.sanity - state.sanity}`, kind: 'hurt' });
    }
    if (state.block > before.block && state.turn === before.turn) {
      fresh.push({ id: popupId++, on: 'actor', text: `+${state.block - before.block} 推託`, kind: 'block' });
    }
    // 結束回合：先跳「擋下」，再跳「作廢」，讓玩家看到推託去了哪裡
    const tb = state.lastTurnBlock;
    if (state.turn > before.turn && tb) {
      if (tb.blocked > 0) fresh.push({ id: popupId++, on: 'actor', text: `🛡 擋下 ${tb.blocked}`, kind: 'block' });
      if (tb.wasted > 0) fresh.push({ id: popupId++, on: 'actor', text: `推託 -${tb.wasted} 作廢`, kind: 'expire', delay: tb.blocked > 0 ? 500 : 0 });
    }
    if (fresh.length === 0) return;

    setPopups((p) => [...p, ...fresh]);
    setShaking(new Set(fresh.filter((f) => f.kind === 'damage' || f.kind === 'hurt').map((f) => f.on)));
    const ids = new Set(fresh.map((f) => f.id));
    const t1 = setTimeout(() => setShaking(new Set()), 300);
    const longest = Math.max(...fresh.map((f) => f.delay ?? 0));
    const t2 = setTimeout(() => setPopups((p) => p.filter((x) => !ids.has(x.id))), 900 + longest);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [state]);

  return { popups, shaking, ghosts };
}

export function Popups({ popups, on }: { popups: Popup[]; on: number | 'actor' }) {
  return (
    <>
      {popups
        .filter((p) => p.on === on)
        .map((p) => (
          <span key={p.id} className={`popup popup-${p.kind}`} style={p.delay ? { animationDelay: `${p.delay}ms` } : undefined}>
            {p.text}
          </span>
        ))}
    </>
  );
}

export interface Flight {
  id: number;
  cardId: string;
  from: DOMRect;
  to: DOMRect | null;
}

let flightId = 1;

/** 卡片飛向目標的動畫 */
export function useFlights() {
  const [flights, setFlights] = useState<Flight[]>([]);
  function launch(cardId: string, from: DOMRect, targetUid?: number) {
    const el = targetUid !== undefined ? document.querySelector(`[data-enemy-uid="${targetUid}"]`) : document.querySelector('.enemies');
    const to = el?.getBoundingClientRect() ?? null;
    const id = flightId++;
    setFlights((f) => [...f, { id, cardId, from, to }]);
    setTimeout(() => setFlights((f) => f.filter((x) => x.id !== id)), 420);
  }
  return { flights, launch };
}

export function Flights({ flights }: { flights: Flight[] }) {
  return (
    <>
      {flights.map((f) => (
        <FlyingCard key={f.id} flight={f} />
      ))}
    </>
  );
}

function FlyingCard({ flight }: { flight: Flight }) {
  const [go, setGo] = useState(false);
  useEffect(() => {
    const raf = requestAnimationFrame(() => setGo(true));
    return () => cancelAnimationFrame(raf);
  }, []);
  const { from, to } = flight;
  const tx = to ? to.left + to.width / 2 - (from.left + from.width / 2) : 0;
  const ty = to ? to.top + to.height / 2 - (from.top + from.height / 2) : -200;
  return (
    <div
      className="flying-card"
      style={{
        left: from.left,
        top: from.top,
        transform: go ? `translate(${tx}px, ${ty}px) scale(0.35) rotate(12deg)` : 'none',
        opacity: go ? 0 : 1,
      }}
    >
      <CardView card={getCard(flight.cardId)} />
    </div>
  );
}
