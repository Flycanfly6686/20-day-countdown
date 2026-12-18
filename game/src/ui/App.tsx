import { useEffect, useState } from 'react';
import { PHASE_BOSS } from '../brawl/brawl';
import { dayLabel, NODE_INFO, TOTAL_DAYS, weekOf, BOSS_TITLES } from '../engine/calendar';
import { getCard } from '../engine/combat';
import {
  BATTLE_HANDOVER_CAP,
  CHORE_DUMP_SLIDER,
  DAYOFF_OPTIONS,
  DAYOFF_REMOTE_GIVE,
  HIGH_HANDOVER,
  MAX_SANITY,
  MIN_DECK,
  REST_HEAL,
  cardHandover,
  formatPct,
  getDayOff,
  handoverValue,
  isChore,
  DIFFICULTIES,
  DIFFICULTY_ORDER,
  difficultyDef,
  type Difficulty,
} from '../engine/run';
import { MEMORIES } from '../story/memories';
import { epilogueScene, SCENES } from '../story/scenes';
import { memoriesIn, type Scene } from '../story/story';
import { Album } from './Album';
import type { BgId, Light } from './backgrounds';
import { BrawlView } from './BrawlView';
import { Calendar } from './Calendar';
import { CardView } from './CardView';
import { CombatView } from './CombatView';
import { DeckGroups } from './DeckGroups';
import { Bar, countLabel, EventScreen, LunchScreen, MapScreen, ShredScreen, Speaker } from './DayScreens';
import {
  afterBattle,
  afterEvent,
  afterFinal,
  afterGacha,
  afterHandover,
  afterStory,
  beginNode,
  brawlStatsOf,
  canRetryWeek,
  chooseDayOff,
  chooseEvent,
  endingOf,
  finishRemote,
  freshRun,
  goToFinal,
  handoverOf,
  lunchEat,
  meetingsLeftAfter,
  retryWeek,
  shredCards,
  startDay,
} from './flow';
import { GachaScreen } from './GachaScreen';
import { Help, OpenHelpContext, useOpenHelp } from './Help';
import { BackupScreen, LoadScreen, MainMenu, NewGameScreen, SaveDialog } from './MainMenu';
import { PixelSprite } from './PixelSprite';
import { addToAlbum, AUTO, isUnlocked, loadSlot, markCleared, migrateToAuto, saveSlot, type RunState, type SlotId } from './save';
import { Tutorial } from './Tutorial';
import { installAudio, play, setMusic, type Track } from './audio';
import { AVATARS } from './sprites';
import { StoryScene } from './StoryScene';

type Screen = { kind: 'menu' } | { kind: 'new' } | { kind: 'load' } | { kind: 'album' } | { kind: 'backup' } | { kind: 'game' };

/** initial：直接從某個進度開始（測試用） */
export function App({ initial }: { initial?: RunState } = {}) {
  const [help, setHelp] = useState(false);
  useEffect(() => installAudio(), []);
  return (
    <OpenHelpContext.Provider value={() => setHelp(true)}>
      <Game initial={initial} />
      {help && <Help onClose={() => setHelp(false)} />}
    </OpenHelpContext.Provider>
  );
}

/** 這個進度該放哪首背景音樂 */
/** 戰鬥背景：例行公事在座位區、臨時需求在會議室、週五 Boss 在那個人的地盤 */
function battleBg(node: RunState['node'], week: number): { id: BgId; light: Light } {
  if (node === 'urgent') return { id: 'meeting', light: 'day' };
  if (node === 'boss') return [{ id: 'boss', light: 'evening' } as const, { id: 'meeting', light: 'evening' } as const, { id: 'desk', light: 'evening' } as const][week] ?? { id: 'boss', light: 'evening' };
  return { id: 'desk', light: 'day' };
}

function musicFor(r: RunState): Track {
  switch (r.phase) {
    case 'story': {
      const id = r.story?.id ?? '';
      if (id === 'epilogue' || id === 'retained') return 'ending';
      if (id.startsWith('boss-')) return 'boss';
      if (id === 'opening') return 'menu';
      return 'office';
    }
    case 'battle':
      return r.node === 'boss' ? 'boss' : 'battle';
    case 'final':
      return 'brawl';
    case 'result':
      return 'ending';
    default:
      return 'office';
  }
}

function Game({ initial }: { initial?: RunState }) {
  const openHelp = useOpenHelp();
  const [screen, setScreen] = useState<Screen>(initial ? { kind: 'game' } : { kind: 'menu' });
  const [run, setRun] = useState<RunState>(() => initial ?? freshRun());
  // 換一局時 +1，讓戰鬥等畫面重新掛載
  const [runId, setRunId] = useState(0);
  const [saving, setSaving] = useState(false);

  // 舊版存檔：把最近一局搬成「自動存檔」
  useEffect(() => migrateToAuto(), []);

  // 自動存檔：進度有任何變化就存到「自動存檔」（手動存檔只在按「📥 存檔」時寫入）
  useEffect(() => {
    if (screen.kind === 'game' && !initial) saveSlot(AUTO, run);
  }, [run, screen.kind, initial]);

  // 背景音樂跟著畫面走
  const track: Track = screen.kind === 'game' ? musicFor(run) : 'menu';
  useEffect(() => setMusic(track), [track]);

  // 換畫面時回到最上面，不會停在上一個畫面捲到的位置
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [run.phase, run.day, screen.kind]);

  const update = (patch: Partial<RunState>) => setRun((r) => ({ ...r, ...patch }));
  const go = (fn: (r: RunState) => RunState) => setRun((r) => fn(r));

  /** 換成另一局（新遊戲、讀檔、再玩一次），之後的進度都存到自動存檔 */
  function startRun(next: RunState) {
    setRun(next);
    setRunId((n) => n + 1);
    saveSlot(AUTO, next);
    setScreen({ kind: 'game' });
  }

  function newGame(difficulty: Difficulty) {
    startRun(freshRun(undefined, difficulty));
  }

  /** 讀檔：手動存檔讀進來之後接著玩，那一格本身不會被改 */
  function loadGame(id: SlotId) {
    const data = loadSlot(id);
    if (data) startRun(data.run);
  }

  if (screen.kind === 'menu') {
    return (
      <MainMenu
        onNew={() => setScreen({ kind: 'new' })}
        onLoad={() => setScreen({ kind: 'load' })}
        onContinue={() => loadGame(AUTO)}
        onRetry={() => {
          const s = loadSlot(AUTO);
          if (s) startRun(retryWeek(s.run));
        }}
        onAlbum={() => setScreen({ kind: 'album' })}
        onBackup={() => setScreen({ kind: 'backup' })}
      />
    );
  }
  if (screen.kind === 'album') return <Album onBack={() => setScreen({ kind: 'menu' })} />;
  // 還原後重新載入：音量、教學紀錄等設定也一起換成備份裡的
  if (screen.kind === 'backup') return <BackupScreen onBack={() => setScreen({ kind: 'menu' })} onRestored={() => window.location.reload()} />;
  if (screen.kind === 'new') return <NewGameScreen onStart={newGame} onBack={() => setScreen({ kind: 'menu' })} />;
  if (screen.kind === 'load') return <LoadScreen onPick={loadGame} onBack={() => setScreen({ kind: 'menu' })} />;

  const toMenu = () => setScreen({ kind: 'menu' });

  // ---------- 衍生數值 ----------
  const { phase, day, deck, given } = run;
  const picked = new Set(run.picked);
  const pickedIds = run.picked.map((i) => deck[i]);
  const handover = handoverOf(run);
  const previewHandover = handoverOf(run, pickedIds);
  const stats = brawlStatsOf(run);
  const previewStats = brawlStatsOf(run, pickedIds);
  const choresGiven = given.filter(isChore).length;
  const calendarBar = (
    <>
      <Calendar day={day} calendar={run.calendar} history={run.history} onMenu={toMenu} onSave={() => setSaving(true)} difficulty={run.difficulty} />
      {run.notice && (
        <div className="run-notice" role="status">
          <span>{run.notice}</span>
          <button type="button" className="btn tiny" onClick={() => update({ notice: undefined })} title="知道了">✕</button>
        </div>
      )}
      {saving && <SaveDialog run={run} onClose={() => setSaving(false)} />}
    </>
  );

  function togglePick(i: number) {
    const next = new Set(picked);
    const remote = phase === 'dayoff';
    const max = remote ? DAYOFF_REMOTE_GIVE : run.meetingMax;
    if (next.has(i)) next.delete(i);
    else if (next.size < max && (remote || deck.length - next.size > MIN_DECK)) next.add(i);
    else return;
    play('select');
    update({ picked: [...next] });
  }

  function sceneFor(id: string): Scene | undefined {
    if (id === 'epilogue') return epilogueScene(run.memories, endingOf(run).id);
    return SCENES[id];
  }

  function finishStory() {
    const st = run.story;
    if (!st) return;
    const got = memoriesIn(sceneFor(st.id)?.cmds ?? []);
    if (got.length > 0) addToAlbum(got);
    go((r) => afterStory({ ...r, memories: [...new Set([...r.memories, ...got])] }));
  }

  // ---------- 劇情 ----------
  if (phase === 'story' && run.story) {
    const st = run.story;
    const scene = sceneFor(st.id);
    return (
      <div className="page column">
        {scene ? (
          <StoryScene key={st.id} scene={scene} step={st.step} onStep={(n) => update({ story: { ...st, step: n } })} onDone={finishStory} />
        ) : (
          <button type="button" className="btn primary" onClick={finishStory}>繼續 →</button>
        )}
      </div>
    );
  }

  // ---------- 開場說明 ----------
  if (phase === 'intro') {
    return (
      <div className="page">
        <div className="window narrow">
          <Bar title="📋 離職倒數 20 天｜接下來要做的事" />
          <div className="mail">
            <h3>接下來的 20 個工作天</h3>
            <ol>
              <li>每天選一個行程：例行公事、🔥 臨時需求、☕ 茶水間、🍱 午休、📦 交接會議。週一固定上班，週五是 Boss。</li>
              <li>戰鬥時<b>把牌往上拖曳打出</b>，需要目標的牌拖到工作上。打完會<b>下班抽卡</b>。</li>
              <li>週五 Boss 打完、或選了「交接會議」時，可以把牌<b>交給小桓</b>。交接 % 決定小桓的版本與能力。</li>
              <li>第 20 天是驗收大亂鬥：<b>用 WASD／方向鍵（手機用搖桿）帶著小桓</b>閃開客戶的需求、打倒客戶「國軍」。</li>
            </ol>
            <p className="dim">
              交得多，小桓越強；但你交出去的牌，自己就用不到了。精神歸零就提前崩潰。交接 ≥ {HIGH_HANDOVER}% 且驗收通過，才能好好離開。
            </p>
            <button type="button" className="btn primary big" onClick={() => go((r) => startDay(r, 0))}>
              開始上班 →
            </button>
            <button type="button" className="btn" onClick={openHelp}>📖 遊戲說明</button>
            <button type="button" className="btn" onClick={toMenu}>回主畫面</button>
          </div>
        </div>
      </div>
    );
  }

  // ---------- 選行程 ----------
  if (phase === 'map') {
    return (
      <div className="page column">
        {calendarBar}
        <MapScreen run={run} handover={handover} version={stats.version} onPick={(n) => go((r) => beginNode(r, n))} />
        <Tutorial id="map" />
      </div>
    );
  }

  // ---------- 戰鬥 ----------
  if (phase === 'battle' && run.battle) {
    const kindTitle = run.node === 'boss' ? `👔 ${BOSS_TITLES[weekOf(day)] ?? '週五 Boss'}` : `${NODE_INFO[run.node ?? 'routine'].icon} ${NODE_INFO[run.node ?? 'routine'].title}`;
    return (
      <div className="page column">
        {calendarBar}
        <CombatView
          key={`${runId}-${day}`}
          title={`${dayLabel(day)}｜${kindTitle}`}
          state={run.battle}
          bg={battleBg(run.node, weekOf(day))}
          onChange={(s) => update({ battle: s })}
          onFinish={(s) => go((r) => afterBattle(r, s))}
        />
        {run.battle.waverMax != null ? <Tutorial id="waver" /> : <Tutorial id="battle" />}
      </div>
    );
  }

  // ---------- 抽卡 ----------
  if (phase === 'gacha') {
    const fromBattle = run.node === 'routine' || run.node === 'urgent' || run.node === 'boss';
    return (
      <div className="page column">
        {calendarBar}
        {fromBattle && <p className="day-note">🌙 下班了，精神回復 {REST_HEAL}（明天 {run.sanity}/{MAX_SANITY}）</p>}
        {fromBattle && (run.choresBrought?.length ?? 0) > 0 && (
          <p className="day-note chores-note">
            📎 帶回家的雜事：{countLabel(run.choresBrought!)}，已經混進你的牌組。
            <span className="dim">午休時可以用 🗑 碎紙機丟掉。</span>
          </p>
        )}
        <GachaScreen
          difficulty={run.difficulty}
          pulls={run.pulls}
          revealed={run.revealed}
          reasons={run.ticketReasons}
          onReveal={(i) => update({ revealed: [...run.revealed, i] })}
          onRevealAll={() => update({ revealed: run.pulls.map((_, i) => i) })}
          onCollect={() => go(afterGacha)}
        />
        <Tutorial id="gacha" />
      </div>
    );
  }

  // ---------- 交接會議 ----------
  if (phase === 'handover') {
    const left = meetingsLeftAfter(run);
    const isBoss = run.node === 'boss';
    return (
      <div className="page column">
        {calendarBar}
        <Tutorial id="handover" />
        <div className="window">
          <Bar title={isBoss ? '📦 週五下班・交接會議' : `📦 交接會議（這次最多 ${run.meetingMax} 張）`} />
          <div className="panel">
            {left === 0 && (
              <div className="warn-banner">
                ⚠ <b>這是驗收前最後一次交接會議！</b>之後只剩特休可以遠端再交 {DAYOFF_REMOTE_GIVE} 張。交接 % 決定小桓的版本與能力。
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
                <span>小桓版本</span>
                <span className="version-chip">
                  {stats.version}{previewStats.version !== stats.version && <> → <b>{previewStats.version}</b></>}
                </span>
              </div>
              <span className="dim">
                已交給小桓 {given.length} 張｜這次最多交 {run.meetingMax} 張，自己至少留 {MIN_DECK} 張｜驗收前還有 {left} 次交接機會｜甩雜事：擺爛 {CHORE_DUMP_SLIDER}，驗收時小桓會多一個壞習慣
              </span>
              <button type="button" className="btn primary" onClick={() => { if (picked.size > 0) play('give'); go(afterHandover); }}>
                {picked.size === 0 ? '這次不交，散會' : `交出 ${picked.size} 張，散會`} →
              </button>
            </div>
            <p className="dim">點選要交給小桓的牌（你的牌組，共 {deck.length} 張）：</p>
            <DeckGroups
              deck={deck}
              render={({ id, i }) => (
                <CardView
                  key={i}
                  card={getCard(id)}
                  selected={picked.has(i)}
                  footer={picked.has(i) ? '✔ 交給小桓' : isChore(id) ? `🗑 甩給小桓 +${formatPct(cardHandover(id))}%` : `📦 交給小桓 +${formatPct(cardHandover(id))}%`}
                  onClick={() => togglePick(i)}
                />
              )}
            />
          </div>
        </div>
      </div>
    );
  }

  // ---------- 茶水間、午休、碎紙機 ----------
  if (phase === 'event') {
    return (
      <div className="page column">
        {calendarBar}
        <EventScreen run={run} onChoose={(i) => go((r) => chooseEvent(r, i))} onDone={() => go(afterEvent)} />
        <Tutorial id="event" when={run.eventChoice === undefined} />
      </div>
    );
  }
  if (phase === 'lunch') {
    return (
      <div className="page column">
        {calendarBar}
        <LunchScreen run={run} onEat={() => go(lunchEat)} onShred={() => update({ phase: 'shred' })} />
      </div>
    );
  }
  if (phase === 'shred') {
    return (
      <div className="page column">
        {calendarBar}
        <ShredScreen run={run} onShred={(picked) => go((r) => shredCards(r, picked))} />
      </div>
    );
  }

  // ---------- 特休 ----------
  if (phase === 'dayoff') {
    const chosen = run.dayoff ? getDayOff(run.dayoff) : null;
    return (
      <div className="page column">
        {calendarBar}
        <Tutorial id="dayoff" when={!chosen} />
        <div className="window">
          <Bar title={`🏖️ ${dayLabel(day)}｜特休（驗收前一天）`} />
          <div className="panel">
            {!chosen && (
              <>
                <Speaker who="ying_normal">明天就是驗收了。今天特休……要怎麼過？</Speaker>
                <p className="dim">四選一，選了就不能改。</p>
                <div className="dayoff-grid">
                  {DAYOFF_OPTIONS.map((o) => (
                    <button key={o.id} type="button" className="dayoff-card" onClick={() => go((r) => chooseDayOff(r, o.id))}>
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
                  <span>交接 {handover}% → <b>{previewHandover}%</b>｜小桓 {stats.version} → <b>{previewStats.version}</b></span>
                  <button type="button" className="btn primary" onClick={() => go(finishRemote)}>
                    {picked.size === 0 ? '不交了，關掉 Slack' : `傳出 ${picked.size} 張`} →
                  </button>
                </div>
                <DeckGroups
                  deck={deck}
                  render={({ id, i }) => (
                    <CardView key={i} card={getCard(id)} selected={picked.has(i)} footer={picked.has(i) ? '✔ 傳給小桓' : undefined} onClick={() => togglePick(i)} />
                  )}
                />
              </>
            )}

            {chosen && run.dayoffDone && (
              <>
                <Speaker who={chosen.who}>{chosen.result}</Speaker>
                <p className="dayoff-effect">已套用：{chosen.effect}</p>
                <div className="reminder">
                  <h3>📢 明天第 {TOTAL_DAYS} 天：交接驗收</h3>
                  <ul>
                    <li>驗收是<b>即時動作戰</b>：用 WASD／方向鍵（手機按住畫面出現搖桿）帶著小桓閃開客戶的需求，郵件會自動發射。</li>
                    <li>撐過約 {PHASE_BOSS / 60} 分鐘後客戶 Boss 登場，打倒它就通過。失敗可以重試一次。</li>
                    <li>交接 % 決定小桓的版本：現在是 <b>{stats.version}</b>（穩定度 {stats.maxHp}、幻覺約每 {Math.round(stats.halluEvery)} 秒一次）。你交出的雜事 {choresGiven} 張會變成壞習慣。</li>
                    <li>結局：驗收通過且交接 ≥ {HIGH_HANDOVER}% 才能好好離開。</li>
                  </ul>
                  <div className="summary">
                    <span>交接 <b>{handover}%</b>{handover < HIGH_HANDOVER ? `（還差 ${HIGH_HANDOVER - handover}%）` : ' ✔'}</span>
                    <span>小桓 <b>{stats.version}</b></span>
                    <button type="button" className="btn" onClick={openHelp}>📖 驗收說明</button>
                    <button type="button" className="btn primary" onClick={() => go(goToFinal)}>睡一覺，前往驗收 →</button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ---------- 驗收大亂鬥 ----------
  if (phase === 'final') {
    return (
      <div className="page column">
        {calendarBar}
        <BrawlView
          key={`${runId}-final`}
          stats={stats}
          onMemory={(id) => {
            addToAlbum([id]);
            setRun((r) => ({ ...r, memories: [...new Set([...r.memories, id])] }));
          }}
          onFinish={(won) => {
            markCleared(run.difficulty ?? 'normal');
            go((r) => afterFinal(r, won));
          }}
        />
        <Tutorial id="brawl" />
      </div>
    );
  }

  // ---------- 結局 ----------
  const ending = endingOf(run);
  const finalWon = run.finalResult === 'won';
  const diff = difficultyDef(run.difficulty);
  const nextDiff = DIFFICULTY_ORDER[DIFFICULTY_ORDER.indexOf(diff.id) + 1] as Difficulty | undefined;
  const nextOpen = nextDiff !== undefined && isUnlocked(nextDiff);
  return (
    <div className="page">
      <div className="window narrow">
        <Bar title="📜 離職證明書" />
        <div className="mail ending">
          <h2>
            {ending.title} <span className={`diff-tag diff-${diff.id}`}>{diff.icon} {diff.label}</span>
          </h2>
          {run.finalResult && nextDiff && nextOpen && (
            <p className="unlock-note">🔓 已解鎖「{DIFFICULTIES[nextDiff].icon} {DIFFICULTIES[nextDiff].label}模式」！開新遊戲時可以選。</p>
          )}
          {run.finalResult && diff.id === 'hell' && <p className="unlock-note">🏅 地獄模式制霸。你是真的很想離職。</p>}
          <Speaker who={run.retained ? 'wang' : run.collapsed ? 'ying_broken' : finalWon ? 'ying_normal' : 'ying_tired'}>{ending.text}</Speaker>
          <hr />
          <ul className="stats">
            <li>撐過的天數：{run.retained ? `${day} 天（${dayLabel(day)}被慰留）` : run.collapsed ? `${day} 天（${dayLabel(day)}崩潰）` : `全部 ${TOTAL_DAYS} 天`}</li>
            {!run.collapsed && !run.retained && <li>交接驗收：{finalWon ? '通過' : '失敗'}</li>}
            <li>
              交接進度：{handover}%（交牌 {handoverValue(given)}% ＋ 戰鬥 {Math.min(BATTLE_HANDOVER_CAP, run.earned)}% ＋ 事件 {run.bonusHandover}%）
            </li>
            <li>收集到的回憶：{run.memories.length}/{MEMORIES.length}（主畫面「📷 回憶相簿」可以重看）</li>
            <li>擺爛↔責任感：{run.slider > 0 ? `+${run.slider}` : run.slider}</li>
            <li>交給小桓：{given.length} 張（其中雜事 {choresGiven} 張）｜驗收時的小桓：{stats.version}</li>
          </ul>
          {canRetryWeek(run) && run.weekStart && (
            <button type="button" className="btn primary big" onClick={() => startRun(retryWeek(run))}>
              ↩ 從{dayLabel(run.weekStart.day)}重來（精神 {run.weekStart.sanity}/{MAX_SANITY}）
            </button>
          )}
          <button type="button" className={`btn big${canRetryWeek(run) ? '' : ' primary'}`} onClick={() => startRun(freshRun(undefined, diff.id))}>
            在這個存檔再離職一次（{diff.label}）
          </button>
          {nextDiff && nextOpen && (
            <button type="button" className="btn big" onClick={() => startRun(freshRun(undefined, nextDiff))}>
              {DIFFICULTIES[nextDiff].icon} 挑戰{DIFFICULTIES[nextDiff].label}模式
            </button>
          )}
          <button type="button" className="btn" onClick={toMenu}>回主畫面</button>
        </div>
      </div>
    </div>
  );
}
