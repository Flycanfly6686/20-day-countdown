import { useEffect, useRef, useState } from 'react';
import { endTurn, getCard, needsTarget } from '../engine/combat';
import {
  FIXES_PER_TURN,
  countFlaws,
  deleteStep,
  executeStep,
  findCardId,
  makePlan,
  replaceCard,
  retarget,
  unusedHand,
  type PlanStep,
} from '../engine/review';
import type { CombatState } from '../engine/types';
import { ActorPanel, LogPanel } from './CombatView';
import { CardView } from './CardView';
import { Flights, useFlights, useHitEffects } from './effects';
import { EnemyView } from './EnemyView';
import { PixelSprite } from './PixelSprite';
import { AVATARS, CARD_ART } from './sprites';

const STEP_MS = 600;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type Mode = null | { kind: 'retarget'; index: number } | { kind: 'replace'; index: number };

interface Props {
  state: CombatState;
  /** 每一步出現幻覺的機率 */
  rate: number;
  onChange: (s: CombatState) => void;
  onFinish: (s: CombatState) => void;
  /** 每回合修正額度 */
  fixesPerTurn?: number;
}

export function ReviewView({ state, rate, onChange, onFinish, fixesPerTurn = FIXES_PER_TURN }: Props) {
  const [plan, setPlan] = useState<PlanStep[]>([]);
  const [fixes, setFixes] = useState(fixesPerTurn);
  const [mode, setMode] = useState<Mode>(null);
  const [running, setRunning] = useState<number | null>(null);
  const [initialFlaws, setInitialFlaws] = useState(0);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [face, setFace] = useState(AVATARS.bot_thinking);
  const alive = useRef(true);
  const { popups, shaking } = useHitEffects(state);
  const { flights, launch } = useFlights();
  const finished = state.status !== 'playing';

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  // 每回合開始：小桓提出新計畫
  useEffect(() => {
    if (state.status !== 'playing') return;
    const p = makePlan(state, rate);
    setPlan(p);
    setInitialFlaws(countFlaws(p));
    setFixes(fixesPerTurn);
    setMode(null);
    setFace(AVATARS.bot_confident);
    // 只在回合切換時重新產生
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.turn]);

  useEffect(() => {
    if (state.status === 'lost') setFace(AVATARS.bot_crashed);
    if (state.status === 'won') setFace(AVATARS.bot_confident);
  }, [state.status]);

  function spend(next: PlanStep[]) {
    setPlan(next);
    setFixes((f) => f - 1);
    setMode(null);
  }

  async function approve() {
    setRunning(0);
    setMode(null);
    setFeedback(null);
    let s = state;
    for (let i = 0; i < plan.length; i++) {
      const step = plan[i];
      setRunning(i);
      setFace(step.kind === 'fake' ? AVATARS.bot_hallucinating : AVATARS.bot_confident);
      if (step.kind === 'card' && s.hand.some((c) => c.uid === step.uid)) {
        const from = document.querySelector(`[data-step="${i}"]`)?.getBoundingClientRect();
        const id = findCardId(s, step.uid);
        if (from && id) launch(id, from, step.targetUid);
      }
      s = executeStep(s, step);
      onChange(s);
      await sleep(STEP_MS);
      if (!alive.current) return;
      if (s.status !== 'playing') break;
    }
    const missed = countFlaws(plan);
    const caught = initialFlaws - missed;
    setFeedback(
      initialFlaws === 0
        ? '這回合小桓難得沒有幻覺。'
        : `這回合有 ${initialFlaws} 個幻覺，你抓到 ${caught} 個${missed > 0 ? `，漏掉 ${missed} 個` : '，全抓到了！'}`,
    );
    if (s.status === 'playing') {
      s = endTurn(s);
      onChange(s);
    }
    setRunning(null);
  }

  function clickEnemy(uid: number) {
    if (mode?.kind === 'retarget') spend(retarget(plan, mode.index, uid));
  }

  const spare = unusedHand(state, plan);
  const turnsLeft = (state.turnLimit ?? 99) - state.turn + 1;
  const busy = running !== null;

  return (
    <div className="screen combat review">
      <div className="screen-title">
        <span>👔 交接驗收 — 王老大和客戶都在看</span>
        <span className={turnsLeft <= 1 ? 'urgent' : ''}>⏳ 剩 {turnsLeft} 回合</span>
      </div>

      <div className="enemies">
        {state.enemies.map((e) => (
          <EnemyView
            key={e.uid}
            state={state}
            enemy={e}
            highlight={mode?.kind === 'retarget'}
            shaking={shaking.has(e.uid)}
            popups={popups}
            onClick={mode?.kind === 'retarget' ? () => clickEnemy(e.uid) : undefined}
          />
        ))}
      </div>

      <div className="review-body">
        <ActorPanel state={state} face={face} name="小桓 v0.3" label="穩定度" popups={popups} shaking={shaking.has('actor')} />

        <div className="chat">
          <div className="chat-head">
            <PixelSprite sprite={face} scale={2} /> 小桓：我已完全理解您的系統。這回合我打算——（把握度低的步驟要特別小心）
          </div>
          <ol className="plan">
            {plan.map((step, i) => {
              const cardId = step.kind === 'card' ? findCardId(state, step.uid) : undefined;
              const card = cardId ? getCard(cardId) : undefined;
              const inHand = step.kind === 'card' && state.hand.some((c) => c.uid === step.uid);
              const target = step.kind === 'card' ? state.enemies.find((e) => e.uid === step.targetUid) : undefined;
              const targeted = card ? needsTarget(card) : false;
              return (
                <li key={i} className={`plan-step ${running === i ? 'running' : ''} ${running !== null && i < running ? 'done' : ''}`} data-step={i}>
                  <span className="step-no">{i + 1}</span>
                  {step.kind === 'fake' ? (
                    <div className="step-card fake">
                      <PixelSprite sprite={CARD_ART.hallucination} scale={2} />
                      <span>
                        「{step.name}」<small>（{step.cost} 體力）</small>
                      </span>
                    </div>
                  ) : (
                    <div className="step-card">
                      {card && <PixelSprite sprite={CARD_ART[card.id]} scale={2} />}
                      <span>
                        「{card?.name ?? '？？？'}」<small>（{card?.cost ?? '?'} 體力）</small>
                        {!inHand && <small className="dim">（預計會抽到）</small>}
                      </span>
                      {targeted && target && <span className="step-target">→ {target.name}</span>}
                    </div>
                  )}
                  <span
                    className={`confidence ${step.confidence >= 100 ? 'fixed' : step.confidence < 70 ? 'low' : ''}`}
                    title="小桓自稱的把握度。有幻覺的步驟通常把握度比較低，但不一定。"
                  >
                    {step.confidence >= 100 ? '✔ 你改的' : `把握度 ${step.confidence}%`}
                  </span>
                  {!busy && !finished && (
                    <span className="step-actions">
                      {targeted && state.enemies.length > 1 && (
                        <button type="button" className="btn tiny" disabled={fixes <= 0} onClick={() => setMode({ kind: 'retarget', index: i })}>
                          ✏️ 改目標
                        </button>
                      )}
                      <button type="button" className="btn tiny" disabled={fixes <= 0 || spare.length === 0} onClick={() => setMode({ kind: 'replace', index: i })}>
                        🔁 換牌
                      </button>
                      <button type="button" className="btn tiny" disabled={fixes <= 0} onClick={() => spend(deleteStep(plan, i))}>
                        ❌ 刪除
                      </button>
                    </span>
                  )}
                </li>
              );
            })}
            {plan.length === 0 && <li className="plan-step empty">（小桓想不到要做什麼……）</li>}
          </ol>

          {mode?.kind === 'replace' && (
            <div className="replace-pick">
              <span>換成哪一張？</span>
              <div className="replace-cards">
                {spare.map((c) => (
                  <CardView key={c.uid} card={getCard(c.cardId)} size="small" onClick={() => spend(replaceCard(state, plan, mode.index, c.uid))} />
                ))}
              </div>
              <button type="button" className="btn tiny" onClick={() => setMode(null)}>取消</button>
            </div>
          )}
          {mode?.kind === 'retarget' && (
            <div className="replace-pick">
              <span>點上方的工作，改成打那一件</span>
              <button type="button" className="btn tiny" onClick={() => setMode(null)}>取消</button>
            </div>
          )}

          <div className="chat-foot">
            <span className="fixes">
              修正額度{' '}
              {Array.from({ length: fixesPerTurn }, (_, i) => (
                <i key={i} className={i < fixes ? 'on' : ''} />
              ))}
            </span>
            {feedback && <span className="feedback">{feedback}</span>}
            <button type="button" className="btn primary" disabled={busy || finished} onClick={approve}>
              ✅ 核准執行
            </button>
          </div>
        </div>
      </div>

      <div className="mini-hand">
        <span className="dim">小桓手上的牌：</span>
        {state.hand.map((c) => (
          <CardView key={c.uid} card={getCard(c.cardId)} size="small" />
        ))}
      </div>

      <LogPanel log={state.log} />
      <Flights flights={flights} />

      {finished && !busy && (
        <div className="overlay">
          <div className="dialog">
            <div className="dialog-title">{state.status === 'won' ? '✅ 驗收通過' : '💥 驗收失敗'}</div>
            <p>{state.status === 'won' ? '客戶滿意地點點頭。王老大已經開始寫新聞稿了。' : '小桓在客戶面前當機了……'}</p>
            <button type="button" className="btn primary" onClick={() => onFinish(state)}>
              看結局 →
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
