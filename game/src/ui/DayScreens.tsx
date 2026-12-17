/** 20 天版的日常畫面：選行程、茶水間、午休、碎紙機 */
import { useState, type ReactNode } from 'react';
import { dayLabel, NODE_INFO, type NodeKind } from '../engine/calendar';
import { getCard } from '../engine/combat';
import { getEvent, type EventEffect } from '../engine/events';
import { isChore, LUNCH_HEAL, MAX_SANITY, MIN_DECK, SHRED_MAX } from '../engine/run';
import { CardView } from './CardView';
import { MonthGrid } from './Calendar';
import { PixelSprite } from './PixelSprite';
import type { RunState } from './save';
import { AVATARS } from './sprites';

export function Bar({ title }: { title: string }) {
  return (
    <div className="titlebar">
      <span>{title}</span>
      <span className="win-btns"><i /><i /><i /></span>
    </div>
  );
}

export function Speaker({ who, children }: { who: string; children: ReactNode }) {
  return (
    <div className="speaker">
      <PixelSprite sprite={AVATARS[who]} scale={4} />
      <div className="speaker-bubble">{children}</div>
    </div>
  );
}

/** 目前狀態一行 */
export function StatusLine({ run, handover, version }: { run: RunState; handover: number; version: string }) {
  return (
    <div className="status-line">
      <span>🧠 精神 <b>{run.sanity}</b>/{MAX_SANITY}</span>
      <span>📦 交接 <b>{handover}%</b></span>
      <span>🂠 牌組 <b>{run.deck.length}</b> 張</span>
      <span>🤖 小桓 <b>{version}</b></span>
    </div>
  );
}

export function MapScreen({ run, handover, version, onPick }: { run: RunState; handover: number; version: string; onPick: (n: NodeKind) => void }) {
  const options = run.calendar[run.day].options ?? [];
  return (
    <div className="window">
      <Bar title={`📅 行事曆｜${dayLabel(run.day)}`} />
      <div className="panel">
        <div className="map-layout">
          <MonthGrid day={run.day} calendar={run.calendar} history={run.history} />
          <div className="map-side">
            <StatusLine run={run} handover={handover} version={version} />
            <h3>今天要做什麼？</h3>
            <div className="node-list">
              {options.map((o) => (
                <button key={o} type="button" className={`node-card node-${o}`} onClick={() => onPick(o)}>
                  <span className="node-icon">{NODE_INFO[o].icon}</span>
                  <b>{NODE_INFO[o].title}</b>
                  <small>{NODE_INFO[o].desc}</small>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function effectText(e: EventEffect): string {
  if ('sanity' in e) return `精神 ${e.sanity > 0 ? '+' : ''}${e.sanity}`;
  if ('slider' in e) return e.slider > 0 ? `責任 +${e.slider}` : `擺爛 ${e.slider}`;
  if ('handover' in e) return `交接 +${e.handover}%`;
  if ('addCard' in e) return `得到「${getCard(e.addCard).name}」`;
  if ('pulls' in e) return `多抽 ${e.pulls} 張卡`;
  return '打開碎紙機';
}

export function EventScreen({ run, onChoose, onDone }: { run: RunState; onChoose: (i: number) => void; onDone: () => void }) {
  if (!run.eventId) return null;
  const ev = getEvent(run.eventId);
  const chosen = run.eventChoice !== undefined ? ev.choices[run.eventChoice] : null;
  return (
    <div className="window narrow">
      <Bar title={`☕ 茶水間｜${ev.title}`} />
      <div className="panel">
        <Speaker who={ev.who}>{ev.line}</Speaker>
        {!chosen ? (
          <div className="event-choices">
            {ev.choices.map((c, i) => (
              <button key={i} type="button" className="btn big event-choice" onClick={() => onChoose(i)}>
                {c.label}
              </button>
            ))}
          </div>
        ) : (
          <>
            <p className="event-result">{chosen.result}</p>
            <p className="dayoff-effect">結果：{chosen.effects.map(effectText).join('、')}</p>
            <button type="button" className="btn primary" onClick={onDone}>
              繼續 →
            </button>
          </>
        )}
      </div>
    </div>
  );
}

/** ["a","a","b"] → 「A ×2、B」 */
export function countLabel(ids: string[]): string {
  const counts = new Map<string, number>();
  for (const id of ids) counts.set(id, (counts.get(id) ?? 0) + 1);
  return [...counts].map(([id, n]) => `「${getCard(id).name}」${n > 1 ? ` ×${n}` : ''}`).join('、');
}

export function LunchScreen({ run, onEat, onShred }: { run: RunState; onEat: () => void; onShred: () => void }) {
  const chores = run.deck.filter(isChore).length;
  return (
    <div className="window narrow">
      <Bar title="🍱 午休" />
      <div className="panel">
        <Speaker who="ying_normal">十二點整。這是一天之中，唯一屬於自己的一小時。</Speaker>
        <div className="event-choices">
          <button type="button" className="btn big event-choice" onClick={onEat}>
            🍜 吃頓好的（精神 +{LUNCH_HEAL}，現在 {run.sanity}/{MAX_SANITY}）
          </button>
          <button type="button" className="btn big event-choice" disabled={run.deck.length <= MIN_DECK} onClick={onShred}>
            🗑 去碎紙機（最多 {SHRED_MAX} 張牌永久丟掉）
            {chores > 0 && <span className="choice-note">📎 牌組裡有 {chores} 張雜事，可以丟掉</span>}
          </button>
        </div>
      </div>
    </div>
  );
}

export function ShredScreen({ run, onShred }: { run: RunState; onShred: (picked: number[]) => void }) {
  const limit = Math.max(0, Math.min(SHRED_MAX, run.deck.length - MIN_DECK));
  const [picked, setPicked] = useState<number[]>([]);
  const toggle = (i: number) =>
    setPicked((p) => (p.includes(i) ? p.filter((x) => x !== i) : p.length < limit ? [...p, i] : p));
  const card = ({ id, i }: { id: string; i: number }) => {
    const on = picked.includes(i);
    const full = !on && picked.length >= limit;
    return (
      <CardView
        key={i}
        card={getCard(id)}
        selected={on}
        disabled={full}
        footer={on ? '✓ 要碎掉（再點取消）' : full ? `最多 ${limit} 張` : '🗑 選這張'}
        onClick={full ? undefined : () => toggle(i)}
      />
    );
  };
  // 雜事排最前面；onShred 仍然用牌組裡原本的位置
  const entries = run.deck.map((id, i) => ({ id, i }));
  const chores = entries.filter((e) => isChore(e.id));
  const others = entries.filter((e) => !isChore(e.id));
  return (
    <div className="window">
      <Bar title="🗑 碎紙機" />
      <div className="panel">
        <Speaker who="ying_normal">
          選最多 {SHRED_MAX} 張牌丟進碎紙機。雜事、或是不想再看到的牌都可以。
          {limit === 0 ? `（牌組至少要留 ${MIN_DECK} 張，現在不能再碎了）` : limit < SHRED_MAX ? `（牌組至少要留 ${MIN_DECK} 張，這次最多 ${limit} 張）` : ''}
        </Speaker>
        <div className="shred-actions">
          <button type="button" className="btn primary" disabled={picked.length === 0} onClick={() => onShred(picked)}>
            🗑 碎掉選的 {picked.length} 張 →
          </button>
          <button type="button" className="btn" onClick={() => onShred([])}>
            算了，不碎了 →
          </button>
          <span className="dim">已選 {picked.length}／{limit}</span>
        </div>
        {chores.length > 0 && (
          <>
            <h3 className="shred-group chores">📎 雜事 {chores.length} 張：建議先丟</h3>
            <div className="pool shred-chores">
              {chores.map(card)}
            </div>
            <h3 className="shred-group">其他牌</h3>
          </>
        )}
        <div className="pool">
          {others.map(card)}
        </div>
      </div>
    </div>
  );
}
