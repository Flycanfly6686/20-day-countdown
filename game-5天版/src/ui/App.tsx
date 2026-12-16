import { useEffect, useState, type ReactNode } from 'react';
import { createCombat, getCard } from '../engine/combat';
import { FINAL_TURN_LIMIT, hallucinationRate } from '../engine/review';
import {
  BATTLE_HANDOVER_CAP,
  CHORE_DUMP_SLIDER,
  DAYOFF_OPTIONS,
  DAYOFF_REMOTE_GIVE,
  DAYOFF_REMOTE_SLIDER,
  DAYOFF_OFFLINE_SLIDER,
  DAYS,
  HIGH_HANDOVER,
  MAX_GIVE_PER_MEETING,
  MAX_SANITY,
  MIN_DECK,
  REST_HEAL,
  START_DECK,
  START_SANITY,
  XIAOHUAN_BUILTIN,
  battleConfig,
  decideEnding,
  finalCombat,
  fixesFor,
  getDayOff,
  type DayOffId,
  handoverValue,
  isChore,
  gachaPull,
  ticketsFor,
  totalHandover,
} from '../engine/run';
import type { CombatState } from '../engine/types';
import { Calendar } from './Calendar';
import { CardView } from './CardView';
import { CombatView } from './CombatView';
import { GachaScreen } from './GachaScreen';
import { Help, OpenHelpContext, useOpenHelp } from './Help';
import { MainMenu, SlotScreen } from './MainMenu';
import { PixelSprite } from './PixelSprite';
import { ReviewView } from './ReviewView';
import { loadSlot, saveSlot, type RunState } from './save';
import { AVATARS } from './sprites';

type Screen = { kind: 'menu' } | { kind: 'slots'; mode: 'new' | 'load' } | { kind: 'game' };

const newSeed = () => Math.floor(Math.random() * 1_000_000_000);

function freshRun(): RunState {
  return {
    phase: 'intro',
    day: 0,
    deck: START_DECK,
    sanity: START_SANITY,
    earned: 0,
    slider: 0,
    given: [],
    battle: null,
    pulls: [],
    revealed: [],
    ticketReasons: [],
    picked: [],
    final: null,
    collapsed: false,
  };
}

function Speaker({ who, children }: { who: string; children: ReactNode }) {
  return (
    <div className="speaker">
      <PixelSprite sprite={AVATARS[who]} scale={4} />
      <div className="speaker-bubble">{children}</div>
    </div>
  );
}

function Bar({ title }: { title: string }) {
  return (
    <div className="titlebar">
      <span>{title}</span>
      <span className="win-btns"><i /><i /><i /></span>
    </div>
  );
}

export function App() {
  const [help, setHelp] = useState(false);
  return (
    <OpenHelpContext.Provider value={() => setHelp(true)}>
      <Game />
      {help && <Help onClose={() => setHelp(false)} />}
    </OpenHelpContext.Provider>
  );
}

function Game() {
  const openHelp = useOpenHelp();
  const [screen, setScreen] = useState<Screen>({ kind: 'menu' });
  const [slot, setSlot] = useState<number | null>(null);
  const [run, setRun] = useState<RunState>(freshRun);

  // 自動存檔：進度有任何變化就存
  useEffect(() => {
    if (slot !== null && screen.kind === 'game') saveSlot(slot, run);
  }, [run, slot, screen.kind]);

  const update = (patch: Partial<RunState>) => setRun((r) => ({ ...r, ...patch }));

  function openSlot(i: number, mode: 'new' | 'load') {
    const data = mode === 'load' ? loadSlot(i) : null;
    const next = data?.run ?? freshRun();
    setSlot(i);
    setRun(next);
    if (!data) saveSlot(i, next);
    setScreen({ kind: 'game' });
  }

  if (screen.kind === 'menu') {
    return (
      <MainMenu
        onNew={() => setScreen({ kind: 'slots', mode: 'new' })}
        onLoad={() => setScreen({ kind: 'slots', mode: 'load' })}
        onContinue={(i) => openSlot(i, 'load')}
      />
    );
  }
  if (screen.kind === 'slots') {
    return <SlotScreen mode={screen.mode} onPick={(i) => openSlot(i, screen.mode)} onBack={() => setScreen({ kind: 'menu' })} />;
  }

  const toMenu = () => setScreen({ kind: 'menu' });

  // ---------- 遊戲流程 ----------
  const { phase, day, deck, sanity, earned, slider, given, battle, pulls, final, collapsed } = run;
  const picked = new Set(run.picked);
  const choresGiven = given.filter(isChore).length;
  const handover = totalHandover(given, earned);
  const rate = hallucinationRate(handover, choresGiven);

  const pickedIds = run.picked.map((i) => deck[i]);
  const previewGiven = [...given, ...pickedIds];
  const previewHandover = totalHandover(previewGiven, earned);
  const previewRate = hallucinationRate(previewHandover, previewGiven.filter(isChore).length);

  function battleFor(d: number, currentDeck: string[], currentSanity: number): Partial<RunState> {
    return {
      phase: 'battle',
      day: d,
      battle: createCombat(battleConfig(currentDeck, DAYS[d].enemies, currentSanity, newSeed())),
    };
  }

  function finishBattle(s: CombatState) {
    if (s.status === 'lost') {
      update({ battle: s, collapsed: true, phase: 'result', endingTitle: decideEnding({ collapsed: true, finalWon: false, handover, slider }).title });
      return;
    }
    const chores = [...s.drawPile, ...s.hand, ...s.discard].map((c) => c.cardId).filter(isChore);
    const tickets = ticketsFor(s);
    update({
      battle: null,
      sanity: Math.min(MAX_SANITY, s.sanity + REST_HEAL),
      earned: earned + s.handoverEarned,
      slider: slider + s.slider,
      deck: [...deck, ...chores],
      pulls: gachaPull(newSeed(), tickets.total),
      revealed: [],
      ticketReasons: tickets.reasons,
      phase: 'gacha',
    });
  }

  function collectPulls() {
    update({ deck: [...deck, ...pulls], pulls: [], revealed: [], picked: [], phase: 'handover' });
  }

  function togglePick(i: number) {
    const next = new Set(picked);
    const remote = phase === 'dayoff';
    const max = remote ? DAYOFF_REMOTE_GIVE : MAX_GIVE_PER_MEETING;
    if (next.has(i)) next.delete(i);
    else if (next.size < max && (remote || deck.length - next.size > MIN_DECK)) next.add(i);
    update({ picked: [...next] });
  }

  function finishHandover() {
    const rest = deck.filter((_, i) => !picked.has(i));
    const newGiven = [...given, ...pickedIds];
    const base: Partial<RunState> = {
      given: newGiven,
      slider: slider + pickedIds.filter(isChore).length * CHORE_DUMP_SLIDER,
      deck: rest,
      picked: [],
    };
    const next = day + 1;
    if (next < DAYS.length) {
      update({ ...base, ...battleFor(next, rest, sanity) });
    } else {
      update({ ...base, day: 3, phase: 'dayoff', dayoff: undefined, dayoffDone: false });
    }
  }

  function chooseDayOff(id: DayOffId) {
    const patch: Partial<RunState> = { dayoff: id, dayoffDone: id !== 'remote', picked: [] };
    if (id === 'offline') patch.slider = slider + DAYOFF_OFFLINE_SLIDER;
    if (id === 'remote') patch.slider = slider + DAYOFF_REMOTE_SLIDER;
    update(patch);
  }

  function finishRemote() {
    update({
      given: [...given, ...pickedIds],
      slider: slider + pickedIds.filter(isChore).length * CHORE_DUMP_SLIDER,
      deck: deck.filter((_, i) => !picked.has(i)),
      picked: [],
      dayoffDone: true,
    });
  }

  function startFinal() {
    update({ day: 4, final: finalCombat(given, newSeed(), run.dayoff), phase: 'final' });
  }

  if (phase === 'intro') {
    return (
      <div className="page">
        <div className="window narrow">
          <Bar title="📧 收件匣 — 長留智能" />
          <div className="mail">
            <div className="mail-head">
              <b>寄件者：</b>王老大　<b>主旨：</b>RE: 離職申請
            </div>
            <Speaker who="wang">收到。沒關係，你的工作交給 AI 就好，下個月就不用補人了。</Speaker>
            <Speaker who="bot_confident">您好，我是小桓 v0.3。我已完全理解您的系統。</Speaker>
            <Speaker who="jing">它上一次這樣說，是三任主管以前的事了。</Speaker>
            <hr />
            <h3>這一週要做的事</h3>
            <ol>
              <li>週一～週三各打一場。<b>把牌往上拖曳打出</b>，需要目標的牌拖到工作上。</li>
              <li>每天下班後拿一張新牌，再開一次<b>交接會議</b>：最多交 {MAX_GIVE_PER_MEETING} 張牌給小桓。</li>
              <li>週五驗收：小桓會提出出牌計畫，<b>裡面可能有幻覺</b>。用修正額度抓錯，再核准執行。</li>
            </ol>
            <p className="dim">
              交接越完整，小桓越少胡說八道；但你交出去的牌，自己就用不到了。交接 ≥ {HIGH_HANDOVER}% 且驗收通過，才能好好離開。
            </p>
            <button type="button" className="btn primary big" onClick={() => update(battleFor(0, deck, sanity))}>
              開始上班 →
            </button>
            <button type="button" className="btn" onClick={openHelp}>📖 遊戲說明</button>
            <button type="button" className="btn" onClick={toMenu}>回主畫面</button>
          </div>
        </div>
      </div>
    );
  }

  if (phase === 'battle' && battle) {
    return (
      <div className="page column">
        <Calendar current={day} onMenu={toMenu} />
        <CombatView
          key={`${slot}-${day}`}
          title={`${DAYS[day].label}｜${DAYS[day].title}`}
          state={battle}
          onChange={(s) => update({ battle: s })}
          onFinish={finishBattle}
        />
      </div>
    );
  }

  if (phase === 'gacha') {
    return (
      <div className="page column">
        <Calendar current={day} onMenu={toMenu} />
        <p className="day-note">🌙 下班了，精神回復 {REST_HEAL}（明天 {sanity}/{MAX_SANITY}）</p>
        <GachaScreen
          pulls={pulls}
          revealed={run.revealed}
          reasons={run.ticketReasons}
          onReveal={(i) => update({ revealed: [...run.revealed, i] })}
          onRevealAll={() => update({ revealed: pulls.map((_, i) => i) })}
          onCollect={collectPulls}
        />
      </div>
    );
  }

  if (phase === 'handover') {
    return (
      <div className="page column">
        <Calendar current={day} onMenu={toMenu} />
        <div className="window">
          <Bar title={`📦 交接會議（第 ${day + 1} 次，共 ${DAYS.length} 次）`} />
          <div className="panel">
            {day === DAYS.length - 1 && (
              <div className="warn-banner">
                ⚠ <b>這是最後一次交接會議！</b>散會後是週四特休，接著週五就是驗收：小桓只能用你交給它的牌。
                現在交接 {handover}%，目標 ≥ {HIGH_HANDOVER}%。
              </div>
            )}
            <Speaker who="bot_thinking">請提供交接資料。我會用它們來訓練自己。（品質越好，我越不會胡說八道。）</Speaker>
            <div className="summary">
              <div className="meter">
                <span>交接進度</span>
                <div className="pbar">
                  <div className="pbar-fill handover" style={{ width: `${previewHandover}%` }} />
                  <span className="pbar-label">{handover}% → <b>{previewHandover}%</b></span>
                </div>
              </div>
              <div className="meter">
                <span>小桓幻覺率</span>
                <div className="pbar">
                  <div className="pbar-fill hallu" style={{ width: `${previewRate * 100}%` }} />
                  <span className="pbar-label">{Math.round(rate * 100)}% → <b>{Math.round(previewRate * 100)}%</b></span>
                </div>
              </div>
              <span className="dim">
                已交給小桓 {given.length} 張（另有自帶 {XIAOHUAN_BUILTIN.length} 張幻覺輸出）｜這次最多交 {MAX_GIVE_PER_MEETING} 張，自己至少留 {MIN_DECK} 張｜甩雜事：擺爛 {CHORE_DUMP_SLIDER}、幻覺率上升
              </span>
              <button type="button" className="btn primary" onClick={finishHandover}>
                {picked.size === 0 ? '這次不交，散會' : `交出 ${picked.size} 張，散會`}{day === DAYS.length - 1 ? '（進入特休）' : ''} →
              </button>
            </div>
            <p className="dim">點選要交給小桓的牌（你的牌組，共 {deck.length} 張）：</p>
            <div className="pool">
              {deck.map((id, i) => (
                <CardView
                  key={i}
                  card={getCard(id)}
                  selected={picked.has(i)}
                  footer={picked.has(i) ? '✔ 交給小桓' : isChore(id) ? `🗑 甩鍋 +${getCard(id).handoverValue}%` : undefined}
                  onClick={() => togglePick(i)}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (phase === 'dayoff') {
    const chosen = run.dayoff ? getDayOff(run.dayoff) : null;
    const giveCount = given.filter((id) => !isChore(id)).length;
    return (
      <div className="page column">
        <Calendar current={3} onMenu={toMenu} />
        <div className="window">
          <Bar title="🏖️ 週四｜特休（驗收前一天）" />
          <div className="panel">
            {!chosen && (
              <>
                <Speaker who="ying_normal">明天就是驗收了。今天特休……要怎麼過？</Speaker>
                <p className="dim">四選一，選了就不能改。</p>
                <div className="dayoff-grid">
                  {DAYOFF_OPTIONS.map((o) => (
                    <button key={o.id} type="button" className="dayoff-card" onClick={() => chooseDayOff(o.id)}>
                      <div className="dayoff-head">
                        <PixelSprite sprite={AVATARS[o.who]} scale={3} />
                        <b>{o.icon} {o.title}</b>
                      </div>
                      <q>{o.line}</q>
                      <span className="dayoff-effect">{o.effect}</span>
                    </button>
                  ))}
                </div>
              </>
            )}

            {chosen && !run.dayoffDone && (
              <>
                <Speaker who={chosen.who}>{chosen.line}</Speaker>
                <div className="summary">
                  <span>遠端交接：再挑最多 {DAYOFF_REMOTE_GIVE} 張牌給小桓（之後不用再打牌，不必留牌）</span>
                  <span>交接 {handover}% → <b>{previewHandover}%</b>｜幻覺率 {Math.round(rate * 100)}% → <b>{Math.round(previewRate * 100)}%</b></span>
                  <button type="button" className="btn primary" onClick={finishRemote}>
                    {picked.size === 0 ? '不交了，關掉 Slack' : `傳出 ${picked.size} 張`} →
                  </button>
                </div>
                <div className="pool">
                  {deck.map((id, i) => (
                    <CardView
                      key={i}
                      card={getCard(id)}
                      selected={picked.has(i)}
                      footer={picked.has(i) ? '✔ 傳給小桓' : undefined}
                      onClick={() => togglePick(i)}
                    />
                  ))}
                </div>
              </>
            )}

            {chosen && run.dayoffDone && (
              <>
                <Speaker who={chosen.who}>{chosen.result}</Speaker>
                <p className="dayoff-effect">已套用：{chosen.effect}</p>
                <div className="reminder">
                  <h3>📢 明天週五：交接驗收</h3>
                  <ul>
                    <li>你<b>不能出牌</b>。小桓會用你交給它的牌（{given.length} 張，其中 {giveCount} 張正常牌，再加上自帶 {XIAOHUAN_BUILTIN.length} 張幻覺輸出）。</li>
                    <li>小桓每回合先列計畫，你用<b>修正額度（每回合 {fixesFor(run.dayoff)} 次）</b>抓幻覺：改目標、換牌、刪掉。看「把握度」，越低越可疑。</li>
                    <li>要在 <b>{FINAL_TURN_LIMIT} 回合</b>內把客戶驗收做完，小桓的穩定度不能歸零。</li>
                    <li>結局：驗收通過且交接 ≥ {HIGH_HANDOVER}% 才能好好離開。</li>
                  </ul>
                  <div className="summary">
                    <span>交接 <b>{handover}%</b>{handover < HIGH_HANDOVER ? `（還差 ${HIGH_HANDOVER - handover}%）` : ' ✔'}</span>
                    <span>小桓幻覺率 <b>{Math.round(rate * 100)}%</b></span>
                    <button type="button" className="btn" onClick={openHelp}>📖 驗收說明</button>
                    <button type="button" className="btn primary" onClick={startFinal}>睡一覺，前往週五 →</button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (phase === 'final' && final) {
    return (
      <div className="page column">
        <Calendar current={4} onMenu={toMenu} />
        <ReviewView
          key={`${slot}-final`}
          state={final}
          rate={rate}
          fixesPerTurn={fixesFor(run.dayoff)}
          onChange={(s) => update({ final: s })}
          onFinish={(s) => {
            const ending = decideEnding({ collapsed: false, finalWon: s.status === 'won', handover, slider });
            update({ final: s, phase: 'result', endingTitle: ending.title });
          }}
        />
      </div>
    );
  }

  // result
  const finalWon = final?.status === 'won';
  const ending = decideEnding({ collapsed, finalWon, handover, slider });
  return (
    <div className="page">
      <div className="window narrow">
        <Bar title="📜 離職證明書" />
        <div className="mail ending">
          <h2>{ending.title}</h2>
          <Speaker who={collapsed ? 'ying_broken' : finalWon ? 'ying_normal' : 'ying_tired'}>{ending.text}</Speaker>
          <hr />
          <ul className="stats">
            <li>撐過的天數：{collapsed ? `${day} 天（${DAYS[day].label}崩潰）` : '整週'}</li>
            {!collapsed && <li>交接驗收：{finalWon ? '通過' : '失敗'}</li>}
            <li>
              交接進度：{handover}%（交牌 {handoverValue(given)}% ＋ 戰鬥 {Math.min(BATTLE_HANDOVER_CAP, earned)}%）
            </li>
            <li>擺爛↔責任感：{slider > 0 ? `+${slider}` : slider}</li>
            <li>交給小桓：{given.length} 張（其中雜事 {choresGiven} 張）｜最終幻覺率 {Math.round(rate * 100)}%</li>
          </ul>
          <button type="button" className="btn primary big" onClick={() => { setRun(freshRun()); }}>
            在這個存檔再離職一次
          </button>
          <button type="button" className="btn" onClick={toMenu}>回主畫面</button>
        </div>
      </div>
    </div>
  );
}
