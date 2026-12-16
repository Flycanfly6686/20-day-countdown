import { useState } from 'react';
import { dayLabel } from '../engine/calendar';
import { DIFFICULTIES, DIFFICULTY_ORDER, difficultyDef, type Difficulty } from '../engine/run';
import { AudioSliders } from './AudioControl';
import { useOpenHelp } from './Help';
import { PixelSprite } from './PixelSprite';
import { deleteSlot, isUnlocked, latestInProgress, listSlots, loadCleared, saveSlot, SLOT_COUNT, type RunState, type SaveData } from './save';
import { AVATARS } from './sprites';

const CAST = ['wang', 'shufu', 'fuli', 'ying_normal', 'bot_confident', 'yage', 'jing', 'yujia'];

const PHASE_TEXT: Record<string, string> = {
  story: '劇情中',
  intro: '剛寄出離職信',
  battle: '上班中',
  gacha: '下班抽卡',
  handover: '交接會議',
  map: '選行程',
  event: '茶水間',
  lunch: '午休',
  shred: '碎紙機',
  dayoff: '特休中',
  final: '驗收中',
  result: '已離職',
};

function describe(save: SaveData): string {
  const r = save.run;
  if (r.phase === 'result') return `已離職：${r.endingTitle ?? '結局'}`;
  const day = dayLabel(r.day);
  return `${day}｜${PHASE_TEXT[r.phase]}`;
}

function formatTime(t: number): string {
  const d = new Date(t);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getMonth() + 1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

interface MenuProps {
  onNew: () => void;
  onLoad: () => void;
  onContinue: (slot: number) => void;
  onAlbum: () => void;
}

export function MainMenu({ onNew, onLoad, onContinue, onAlbum }: MenuProps) {
  const openHelp = useOpenHelp();
  const latest = latestInProgress();
  const hasAny = listSlots().some(Boolean);
  return (
    <div className="page menu-page">
      <div className="menu">
        <div className="logo">
          <div className="logo-sub">AI未來 工程部 ／ 離職申請已送出</div>
          <h1 className="logo-title">
            離職倒數<span className="logo-num">20</span>天
          </h1>
          <div className="logo-tag">一張一張把工作交出去，然後體面地離開。</div>
        </div>

        <div className="cast">
          {CAST.map((who) => (
            <div key={who} className={`cast-member ${who === 'ying_normal' ? 'hero' : ''}`}>
              <PixelSprite sprite={AVATARS[who]} scale={who === 'ying_normal' ? 6 : 4} />
            </div>
          ))}
        </div>

        <div className="menu-buttons">
          {latest !== null && (
            <button type="button" className="btn primary big" onClick={() => onContinue(latest)}>
              ▶ 繼續（存檔 {latest + 1}）
            </button>
          )}
          <button type="button" className={`btn big ${latest === null ? 'primary' : ''}`} onClick={onNew}>
            ✉ 開始遊戲
          </button>
          <button type="button" className="btn big" disabled={!hasAny} onClick={onLoad}>
            📂 讀取存檔
          </button>
          <button type="button" className="btn big" onClick={onAlbum}>
            📷 回憶相簿
          </button>
          <button type="button" className="btn big" onClick={openHelp}>
            📖 遊戲說明
          </button>
        </div>

        <AudioSliders />

        <div className="menu-foot">20 天版 v0.8｜進度會自動存檔</div>
      </div>
    </div>
  );
}

/** 遊戲中手動存檔：把目前進度另存到任一格（目前這格本來就會自動存檔） */
export function SaveDialog({ run, current, onClose }: { run: RunState; current: number | null; onClose: () => void }) {
  const [slots, setSlots] = useState(listSlots);
  const [confirm, setConfirm] = useState<number | null>(null);
  const [saved, setSaved] = useState<number | null>(null);

  function save(i: number) {
    if (slots[i] && confirm !== i) {
      setConfirm(i);
      return;
    }
    const ok = saveSlot(i, run);
    setConfirm(null);
    setSaved(ok ? i : -1);
    setSlots(listSlots());
  }

  return (
    <div className="help-overlay save-overlay" onClick={onClose}>
      <div className="window narrow" onClick={(e) => e.stopPropagation()}>
        <div className="titlebar">
          <span>📥 手動存檔</span>
          <button type="button" className="btn tiny" onClick={onClose}>✕ 關閉</button>
        </div>
        <div className="panel">
          <p className="dim">把現在的進度另存到一格。目前這格會一直自動存檔；存到別格的進度會固定下來，之後想重來可以從主畫面讀取。</p>
          {saved !== null && (
            <p className={`save-toast ${saved < 0 ? 'fail' : ''}`}>{saved < 0 ? '⚠ 存檔失敗（瀏覽器空間不足或禁止存取）' : `✅ 已存到存檔 ${saved + 1}`}</p>
          )}
          {Array.from({ length: SLOT_COUNT }, (_, i) => {
            const s = slots[i];
            const isCurrent = i === current;
            return (
              <div key={i} className={`slot ${s ? '' : 'empty'} ${isCurrent ? 'current' : ''}`}>
                <button type="button" className="slot-main" disabled={isCurrent} onClick={() => save(i)}>
                  <span className="slot-no">存檔 {i + 1}</span>
                  {s ? (
                    <span className="slot-info">
                      <span>
                        <b>
                          <span className={`diff-tag diff-${s.run.difficulty ?? 'normal'}`}>
                            {difficultyDef(s.run.difficulty).icon} {difficultyDef(s.run.difficulty).label}
                          </span>{' '}
                          {describe(s)}
                        </b>
                        <small>{isCurrent ? '目前這局・自動存檔中' : `精神 ${s.run.sanity}｜已交給小桓 ${s.run.given.length} 張｜${formatTime(s.updatedAt)}`}</small>
                      </span>
                    </span>
                  ) : (
                    <span className="slot-info dim">（空）點這裡存進來</span>
                  )}
                </button>
                {confirm === i && (
                  <div className="slot-confirm">
                    這格已有存檔，要用現在的進度覆蓋嗎？
                    <button type="button" className="btn tiny primary" onClick={() => save(i)}>覆蓋</button>
                    <button type="button" className="btn tiny" onClick={() => setConfirm(null)}>取消</button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

interface SlotsProps {
  mode: 'new' | 'load';
  onPick: (slot: number, difficulty: Difficulty) => void;
  onBack: () => void;
}

/** 開新遊戲時選難度：沒解鎖的顯示鎖頭與條件 */
export function DifficultyPicker({ value, onChange }: { value: Difficulty; onChange: (d: Difficulty) => void }) {
  const cleared = loadCleared();
  return (
    <div className="difficulty-picker">
      {DIFFICULTY_ORDER.map((id) => {
        const d = DIFFICULTIES[id];
        const open = isUnlocked(id, cleared);
        return (
          <button
            key={id}
            type="button"
            className={`diff-btn diff-${id} ${value === id ? 'on' : ''}`}
            disabled={!open}
            onClick={() => onChange(id)}
            title={open ? d.desc : `🔒 ${d.unlock}後解鎖`}
          >
            <span className="diff-name">
              {open ? d.icon : '🔒'} {d.label}
              {cleared.includes(id) && <span className="diff-cleared" title="已破關">🏅</span>}
            </span>
            <small>{open ? d.desc : `${d.unlock}後解鎖`}</small>
          </button>
        );
      })}
    </div>
  );
}

export function SlotScreen({ mode, onPick, onBack }: SlotsProps) {
  const [slots, setSlots] = useState(listSlots);
  const [confirm, setConfirm] = useState<number | null>(null);
  const [difficulty, setDifficulty] = useState<Difficulty>('normal');

  function pick(i: number) {
    const s = slots[i];
    if (mode === 'load') {
      if (s) onPick(i, s.run.difficulty ?? 'normal');
      return;
    }
    if (s && confirm !== i) {
      setConfirm(i);
      return;
    }
    onPick(i, difficulty);
  }

  function remove(i: number) {
    deleteSlot(i);
    setSlots(listSlots());
    setConfirm(null);
  }

  return (
    <div className="page menu-page">
      <div className="window narrow">
        <div className="titlebar">
          <span>{mode === 'new' ? '✉ 開始遊戲：選擇存檔位置' : '📂 讀取存檔'}</span>
          <span className="win-btns"><i /><i /><i /></span>
        </div>
        <div className="panel">
          {mode === 'new' && (
            <>
              <p className="dim">選擇難度：</p>
              <DifficultyPicker value={difficulty} onChange={setDifficulty} />
              <p className="dim">選擇存檔位置：</p>
            </>
          )}
          {Array.from({ length: SLOT_COUNT }, (_, i) => {
            const s = slots[i];
            const disabled = mode === 'load' && !s;
            return (
              <div key={i} className={`slot ${s ? '' : 'empty'} ${disabled ? 'disabled' : ''}`}>
                <button type="button" className="slot-main" disabled={disabled} onClick={() => pick(i)}>
                  <span className="slot-no">存檔 {i + 1}</span>
                  {s ? (
                    <span className="slot-info">
                      <PixelSprite sprite={s.run.phase === 'final' || s.run.phase === 'result' ? AVATARS.bot_confident : AVATARS.ying_normal} scale={2} />
                      <span>
                        <b>
                          <span className={`diff-tag diff-${s.run.difficulty ?? 'normal'}`}>
                            {difficultyDef(s.run.difficulty).icon} {difficultyDef(s.run.difficulty).label}
                          </span>{' '}
                          {describe(s)}
                        </b>
                        <small>
                          精神 {s.run.sanity}｜已交給小桓 {s.run.given.length} 張｜{formatTime(s.updatedAt)}
                        </small>
                      </span>
                    </span>
                  ) : (
                    <span className="slot-info dim">（空）</span>
                  )}
                </button>
                {s && (
                  <button type="button" className="btn tiny" onClick={() => remove(i)}>
                    🗑 刪除
                  </button>
                )}
                {confirm === i && (
                  <div className="slot-confirm">
                    這個欄位已有存檔，要覆蓋嗎？
                    <button type="button" className="btn tiny primary" onClick={() => onPick(i, difficulty)}>覆蓋</button>
                    <button type="button" className="btn tiny" onClick={() => setConfirm(null)}>取消</button>
                  </div>
                )}
              </div>
            );
          })}
          <button type="button" className="btn" onClick={onBack}>← 回主畫面</button>
        </div>
      </div>
    </div>
  );
}
