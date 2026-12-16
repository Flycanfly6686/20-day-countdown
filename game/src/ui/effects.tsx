import { useEffect, useRef, useState } from 'react';
import { getCard } from '../engine/combat';
import type { CombatState } from '../engine/types';
import { CardView } from './CardView';

export interface Popup {
  id: number;
  /** 'actor' = 小穎／小桓本人，其他為工作 uid */
  on: number | 'actor';
  text: string;
  kind: 'damage' | 'block' | 'hurt';
}

let popupId = 1;

/** 比較前後狀態，產生跳數字與抖動效果 */
export function useHitEffects(state: CombatState) {
  const prev = useRef<CombatState | null>(null);
  const [popups, setPopups] = useState<Popup[]>([]);
  const [shaking, setShaking] = useState<Set<number | 'actor'>>(new Set());

  useEffect(() => {
    const before = prev.current;
    prev.current = state;
    if (!before) return;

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
    if (fresh.length === 0) return;

    setPopups((p) => [...p, ...fresh]);
    setShaking(new Set(fresh.filter((f) => f.kind !== 'block').map((f) => f.on)));
    const ids = new Set(fresh.map((f) => f.id));
    const t1 = setTimeout(() => setShaking(new Set()), 300);
    const t2 = setTimeout(() => setPopups((p) => p.filter((x) => !ids.has(x.id))), 900);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [state]);

  return { popups, shaking };
}

export function Popups({ popups, on }: { popups: Popup[]; on: number | 'actor' }) {
  return (
    <>
      {popups
        .filter((p) => p.on === on)
        .map((p) => (
          <span key={p.id} className={`popup popup-${p.kind}`}>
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
