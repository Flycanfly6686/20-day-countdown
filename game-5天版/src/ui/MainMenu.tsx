import { useState } from 'react';
import { DAYS } from '../engine/run';
import { useOpenHelp } from './Help';
import { PixelSprite } from './PixelSprite';
import { deleteSlot, latestInProgress, listSlots, SLOT_COUNT, type SaveData } from './save';
import { AVATARS } from './sprites';

const CAST = ['wang', 'shufu', 'ying_normal', 'bot_confident', 'yage', 'jing', 'yujia'];

const PHASE_TEXT: Record<string, string> = {
  intro: '剛寄出離職信',
  battle: '上班中',
  gacha: '下班抽卡',
  handover: '交接會議',
  dayoff: '特休中',
  final: '週五驗收中',
  result: '已離職',
};

function describe(save: SaveData): string {
  const r = save.run;
  if (r.phase === 'result') return `已離職：${r.endingTitle ?? '結局'}`;
  const day = r.phase === 'final' ? '週五' : DAYS[r.day]?.label ?? '';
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
}

export function MainMenu({ onNew, onLoad, onContinue }: MenuProps) {
  const openHelp = useOpenHelp();
  const latest = latestInProgress();
  const hasAny = listSlots().some(Boolean);
  return (
    <div className="page menu-page">
      <div className="menu">
        <div className="logo">
          <div className="logo-sub">長留智能 工程部 ／ 離職申請已送出</div>
          <h1 className="logo-title">
            離職倒數<span className="logo-num">5</span>天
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
          <button type="button" className="btn big" onClick={openHelp}>
            📖 遊戲說明
          </button>
        </div>

        <div className="menu-foot">M0.5 原型｜進度會自動存檔</div>
      </div>
    </div>
  );
}

interface SlotsProps {
  mode: 'new' | 'load';
  onPick: (slot: number) => void;
  onBack: () => void;
}

export function SlotScreen({ mode, onPick, onBack }: SlotsProps) {
  const [slots, setSlots] = useState(listSlots);
  const [confirm, setConfirm] = useState<number | null>(null);

  function pick(i: number) {
    const s = slots[i];
    if (mode === 'load') {
      if (s) onPick(i);
      return;
    }
    if (s && confirm !== i) {
      setConfirm(i);
      return;
    }
    onPick(i);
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
                        <b>{describe(s)}</b>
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
                    <button type="button" className="btn tiny primary" onClick={() => onPick(i)}>覆蓋</button>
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
