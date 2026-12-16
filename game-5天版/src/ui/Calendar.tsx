import { useOpenHelp } from './Help';

const DAYS = [
  { label: '週一', note: '例行公事' },
  { label: '週二', note: '例行公事' },
  { label: '週三', note: '臨時需求' },
  { label: '週四', note: '特休 🏖️' },
  { label: '週五', note: '交接驗收' },
];

/** 迷你一週的月曆條：current = 0～4 */
export function Calendar({ current, onMenu }: { current: number; onMenu?: () => void }) {
  const openHelp = useOpenHelp();
  return (
    <div className="calendar">
      <span className="calendar-title">📅 離職倒數</span>
      {DAYS.map((d, i) => (
        <div key={d.label} className={`cal-day ${i < current ? 'past' : ''} ${i === current ? 'today' : ''}`}>
          <b>{d.label}</b>
          <small>{d.note}</small>
        </div>
      ))}
      <button type="button" className="btn tiny menu-btn" onClick={openHelp}>
        ❓ 說明
      </button>
      {onMenu && (
        <button type="button" className="btn tiny" onClick={onMenu} title="進度已自動存檔">
          💾 回主畫面
        </button>
      )}
    </div>
  );
}
