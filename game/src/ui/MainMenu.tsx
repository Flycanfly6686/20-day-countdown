import { useState } from 'react';
import { dayLabel } from '../engine/calendar';
import { DIFFICULTIES, DIFFICULTY_ORDER, difficultyDef, type Difficulty } from '../engine/run';
import { AudioSliders } from './AudioControl';
import { useOpenHelp } from './Help';
import { PixelSprite } from './PixelSprite';
import { AUTO, autoInProgress, autoRetry, deleteSlot, exportBackup, hasAnySave, importBackup, isUnlocked, listSlots, loadCleared, loadSlot, parseBackup, saveSlot, SLOT_COUNT, type RunState, type SaveData, type SlotId } from './save';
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
  onContinue: () => void;
  /** 從失敗那週的週一重來 */
  onRetry?: () => void;
  onAlbum: () => void;
  onBackup: () => void;
}

export function MainMenu({ onNew, onLoad, onContinue, onRetry, onAlbum, onBackup }: MenuProps) {
  const openHelp = useOpenHelp();
  const auto = autoInProgress();
  const retry = auto ? null : autoRetry();
  const hasAny = hasAnySave();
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
          {auto && (
            <button type="button" className="btn primary big" onClick={onContinue}>
              ▶ 繼續（{dayLabel(auto.run.day)}）
            </button>
          )}
          {retry?.run.weekStart && onRetry && (
            <button type="button" className="btn primary big" onClick={onRetry}>
              ↩ 從{dayLabel(retry.run.weekStart.day)}重來（{difficultyDef(retry.run.difficulty).label}）
            </button>
          )}
          <button type="button" className={`btn big ${auto || retry ? '' : 'primary'}`} onClick={onNew}>
            ✉ 開始遊戲
          </button>
          <button type="button" className="btn big" disabled={!hasAny} onClick={onLoad}>
            📂 讀取存檔
          </button>
          <button type="button" className="btn big" onClick={onAlbum}>
            📷 回憶相簿
          </button>
          <button type="button" className="btn big" onClick={onBackup}>
            💾 備份／還原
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

/** 存檔一格的內容（難度、進度、時間） */
function SlotInfo({ save, avatar }: { save: SaveData; avatar?: boolean }) {
  const d = difficultyDef(save.run.difficulty);
  return (
    <span className="slot-info">
      {avatar && <PixelSprite sprite={save.run.phase === 'final' || save.run.phase === 'result' ? AVATARS.bot_confident : AVATARS.ying_normal} scale={2} />}
      <span>
        <b>
          <span className={`diff-tag diff-${save.run.difficulty ?? 'normal'}`}>
            {d.icon} {d.label}
          </span>{' '}
          {describe(save)}
        </b>
        <small>
          精神 {save.run.sanity}｜已交給小桓 {save.run.given.length} 張｜{formatTime(save.updatedAt)}
        </small>
      </span>
    </span>
  );
}

/** 遊戲中手動存檔：把目前進度存到 5 格中的一格（固定下來，不會再變） */
export function SaveDialog({ run, onClose }: { run: RunState; onClose: () => void }) {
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
          <p className="dim">把現在的進度存到一格，存好就固定不動；之後可以從主畫面「讀取存檔」回到這裡。（遊戲過程會一直存在「自動存檔」，不用擔心沒存到。）</p>
          {saved !== null && (
            <p className={`save-toast ${saved < 0 ? 'fail' : ''}`}>{saved < 0 ? '⚠ 存檔失敗（瀏覽器空間不足或禁止存取）' : `✅ 已存到存檔 ${saved + 1}`}</p>
          )}
          {Array.from({ length: SLOT_COUNT }, (_, i) => {
            const s = slots[i];
            return (
              <div key={i} className={`slot ${s ? '' : 'empty'}`}>
                <button type="button" className="slot-main" onClick={() => save(i)}>
                  <span className="slot-no">存檔 {i + 1}</span>
                  {s ? <SlotInfo save={s} /> : <span className="slot-info dim">（空）點這裡存進來</span>}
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

/** 開始遊戲：只選難度。新遊戲會取代「自動存檔」 */
export function NewGameScreen({ onStart, onBack }: { onStart: (difficulty: Difficulty) => void; onBack: () => void }) {
  const [difficulty, setDifficulty] = useState<Difficulty>('normal');
  const auto = autoInProgress();
  return (
    <div className="page menu-page">
      <div className="window narrow">
        <div className="titlebar">
          <span>✉ 開始遊戲：選擇難度</span>
          <span className="win-btns"><i /><i /><i /></span>
        </div>
        <div className="panel">
          <DifficultyPicker value={difficulty} onChange={setDifficulty} />
          {auto && (
            <p className="new-game-warn">
              ⚠ 自動存檔裡還有一局沒打完（{difficultyDef(auto.run.difficulty).label}・{describe(auto)}），開始新遊戲會取代它。
              想留著的話，先回主畫面按「繼續」，在遊戲裡按「📥 存檔」存到一格。
            </p>
          )}
          <div className="new-game-actions">
            <button type="button" className="btn" onClick={onBack}>← 回主畫面</button>
            <button type="button" className="btn primary big" onClick={() => onStart(difficulty)}>
              {auto ? '取代自動存檔，開始 →' : '寄出離職信，開始 →'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/** 讀取存檔：自動存檔＋5 格手動存檔 */
export function LoadScreen({ onPick, onBack }: { onPick: (slot: SlotId) => void; onBack: () => void }) {
  const [auto, setAuto] = useState(() => loadSlot(AUTO));
  const [slots, setSlots] = useState(listSlots);
  const [confirmDelete, setConfirmDelete] = useState<SlotId | null>(null);

  function remove(id: SlotId) {
    if (confirmDelete !== id) {
      setConfirmDelete(id);
      return;
    }
    deleteSlot(id);
    setAuto(loadSlot(AUTO));
    setSlots(listSlots());
    setConfirmDelete(null);
  }

  const row = (id: SlotId, label: string, s: SaveData | null) => (
    <div key={String(id)} className={`slot ${s ? '' : 'empty disabled'} ${id === AUTO ? 'auto' : ''}`}>
      <button type="button" className="slot-main" disabled={!s} onClick={() => s && onPick(id)}>
        <span className="slot-no">{label}</span>
        {s ? <SlotInfo save={s} avatar /> : <span className="slot-info dim">（空）</span>}
      </button>
      {s && (
        <button type="button" className="btn tiny" onClick={() => remove(id)}>
          🗑 刪除
        </button>
      )}
      {confirmDelete === id && (
        <div className="slot-confirm">
          確定要刪除「{label}」嗎？
          <button type="button" className="btn tiny primary" onClick={() => remove(id)}>刪除</button>
          <button type="button" className="btn tiny" onClick={() => setConfirmDelete(null)}>取消</button>
        </div>
      )}
    </div>
  );

  return (
    <div className="page menu-page">
      <div className="window narrow">
        <div className="titlebar">
          <span>📂 讀取存檔</span>
          <span className="win-btns"><i /><i /><i /></span>
        </div>
        <div className="panel">
          {row(AUTO, '自動存檔', auto)}
          <p className="dim slot-note">手動存檔（在遊戲裡按「📥 存檔」存的）：讀取後從那裡接著玩，之後的進度存在「自動存檔」，這一格不會被改掉。</p>
          {Array.from({ length: SLOT_COUNT }, (_, i) => row(i, `存檔 ${i + 1}`, slots[i]))}
          <button type="button" className="btn" onClick={onBack}>← 回主畫面</button>
        </div>
      </div>
    </div>
  );
}

function stamp(t: number): string {
  const d = new Date(t);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}/${p(d.getMonth() + 1)}/${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** 備份／還原：把整個遊戲資料匯出成備份碼，或貼上備份碼還原（換手機、換瀏覽器用） */
export function BackupScreen({ onBack, onRestored }: { onBack: () => void; onRestored: () => void }) {
  const [code] = useState(() => exportBackup());
  const [copied, setCopied] = useState<'' | 'ok' | 'fail'>('');
  const [input, setInput] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [done, setDone] = useState<'' | 'ok' | 'fail'>('');
  const parsed = input.trim() ? parseBackup(input) : null;
  const info = parsed && typeof parsed !== 'string' ? parsed : null;

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied('ok');
    } catch {
      // 不支援剪貼簿：選取文字讓玩家自己複製
      const el = document.querySelector<HTMLTextAreaElement>('.backup-code');
      el?.select();
      setCopied('fail');
    }
  }

  function download() {
    const url = URL.createObjectURL(new Blob([code], { type: 'text/plain' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `離職倒數20天-備份-${stamp(Date.now()).replace(/[/: ]/g, '')}.txt`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function pickFile(file: File | undefined) {
    if (!file) return;
    file.text().then((t) => {
      setInput(t);
      setConfirm(false);
    });
  }

  function restore() {
    if (!info) return;
    if (!confirm) {
      setConfirm(true);
      return;
    }
    setDone(importBackup(info) ? 'ok' : 'fail');
    setConfirm(false);
  }

  return (
    <div className="page menu-page">
      <div className="window narrow backup">
        <div className="titlebar">
          <span>💾 備份／還原</span>
          <span className="win-btns"><i /><i /><i /></span>
        </div>
        <div className="panel">
          <p className="dim">存檔放在這個瀏覽器裡，清除瀏覽資料、換手機或換瀏覽器就會不見。先匯出備份碼存起來，到新的地方再匯入。</p>

          <h3>📤 匯出</h3>
          <p className="dim">包含自動存檔、手動存檔、已解鎖的難度、回憶相簿和設定。</p>
          <textarea className="backup-code" readOnly rows={3} value={code} onFocus={(e) => e.currentTarget.select()} />
          <div className="backup-actions">
            <button type="button" className="btn primary" onClick={copy}>📋 複製備份碼</button>
            <button type="button" className="btn" onClick={download}>⬇ 下載備份檔</button>
            {copied === 'ok' && <span className="backup-ok">✅ 已複製，貼到記事本或傳給自己</span>}
            {copied === 'fail' && <span className="backup-warn">沒辦法自動複製，已幫你選取，請手動複製</span>}
          </div>

          <h3>📥 匯入</h3>
          {done === 'ok' ? (
            <div className="backup-done">
              <p className="backup-ok">✅ 還原完成！</p>
              <button type="button" className="btn primary" onClick={onRestored}>回主畫面 →</button>
            </div>
          ) : (
            <>
              <textarea
                className="backup-input"
                rows={3}
                placeholder="把備份碼貼在這裡（RC20- 開頭）"
                value={input}
                onChange={(e) => {
                  setInput(e.target.value);
                  setConfirm(false);
                  setDone('');
                }}
              />
              <div className="backup-actions">
                <label className="btn">
                  📄 選擇備份檔
                  <input type="file" accept=".txt,text/plain" hidden onChange={(e) => pickFile(e.target.files?.[0])} />
                </label>
                <button type="button" className={`btn ${confirm ? 'end-danger' : 'primary'}`} disabled={!info} onClick={restore}>
                  {confirm ? '確定取代！' : '還原這份備份'}
                </button>
              </div>
              {typeof parsed === 'string' && <p className="backup-warn">⚠ {parsed}</p>}
              {info && <p className="dim">備份時間 {info.at ? stamp(info.at) : '不明'}，裡面有 {info.saves} 個存檔。</p>}
              {confirm && <p className="backup-warn">⚠ 這台裝置上目前的存檔、解鎖進度和相簿都會被這份備份取代，無法復原。再按一次「確定取代！」。</p>}
              {done === 'fail' && <p className="backup-warn">⚠ 還原失敗：瀏覽器不讓遊戲寫入資料（可能是無痕模式或空間不足）。</p>}
            </>
          )}

          <button type="button" className="btn" onClick={onBack}>← 回主畫面</button>
        </div>
      </div>
    </div>
  );
}
