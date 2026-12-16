import { difficultyDef, type Difficulty } from '../engine/run';
import { dayLabel, daysLeft, NODE_INFO, TOTAL_DAYS, WEEKDAYS, type DayPlan, type NodeKind } from '../engine/calendar';
import { AudioToggles } from './AudioControl';
import { useOpenHelp } from './Help';

interface CellProps {
  day: number;
  today: number;
  plan: DayPlan;
  done?: NodeKind;
  big?: boolean;
}

function cellIcon(plan: DayPlan, done?: NodeKind): string {
  if (done) return NODE_INFO[done].icon;
  if (plan.fixed) return NODE_INFO[plan.fixed].icon;
  return '？';
}

function cellTitle(day: number, plan: DayPlan, done?: NodeKind): string {
  const what = done ? NODE_INFO[done].title : plan.fixed ? NODE_INFO[plan.fixed].title : `可選：${plan.options!.map((o) => NODE_INFO[o].title).join('／')}`;
  return `${dayLabel(day)}｜${what}`;
}

export function DayCell({ day, today, plan, done, big }: CellProps) {
  const state = day < today ? 'past' : day === today ? 'today' : 'future';
  return (
    <div className={`day-cell ${state} ${big ? 'big' : ''} ${plan.fixed === 'boss' || plan.fixed === 'final' ? 'boss' : ''}`} title={cellTitle(day, plan, done)}>
      {big && <small>{day + 1}</small>}
      <span>{cellIcon(plan, done)}</span>
    </div>
  );
}

/** 畫面上方的月曆條：20 格，今天亮起來 */
export function Calendar({ day, calendar, history, onMenu, onSave, difficulty }: { day: number; calendar: DayPlan[]; history: NodeKind[]; onMenu?: () => void; onSave?: () => void; difficulty?: Difficulty }) {
  const diff = difficultyDef(difficulty);
  const openHelp = useOpenHelp();
  return (
    <div className="calendar">
      <span className="calendar-title">
        {diff.id !== 'normal' && <span className={`diff-tag diff-${diff.id}`} title={diff.desc}>{diff.icon} {diff.label}</span>}
        📅 <span className="cal-date">{dayLabel(day)}｜</span>離職倒數 <b>{daysLeft(day)}</b> 天
      </span>
      <div className="cal-strip">
        {Array.from({ length: TOTAL_DAYS / 5 }, (_, w) => (
          <div key={w} className="cal-week">
            {calendar.slice(w * 5, w * 5 + 5).map((plan, i) => (
              <DayCell key={i} day={w * 5 + i} today={day} plan={plan} done={history[w * 5 + i]} />
            ))}
          </div>
        ))}
      </div>
      <AudioToggles />
      <button type="button" className="btn tiny menu-btn" onClick={openHelp} title="遊戲說明">
        ❓<span className="btn-label"> 說明</span>
      </button>
      {onSave && (
        <button type="button" className="btn tiny" onClick={onSave} title="把目前進度另存到一格">
          📥<span className="btn-label"> 存檔</span>
        </button>
      )}
      {onMenu && (
        <button type="button" className="btn tiny" onClick={onMenu} title="進度已自動存檔">
          🏠<span className="btn-label"> 回主畫面</span>
        </button>
      )}
    </div>
  );
}

/** 大張的月曆（行事曆畫面用） */
export function MonthGrid({ day, calendar, history }: { day: number; calendar: DayPlan[]; history: NodeKind[] }) {
  return (
    <div className="month-grid">
      <div className="month-row head">
        <span />
        {WEEKDAYS.map((w) => (
          <b key={w}>{w}</b>
        ))}
      </div>
      {Array.from({ length: TOTAL_DAYS / 5 }, (_, w) => (
        <div key={w} className="month-row">
          <span className="month-week">第 {w + 1} 週</span>
          {calendar.slice(w * 5, w * 5 + 5).map((plan, i) => (
            <DayCell key={i} day={w * 5 + i} today={day} plan={plan} done={history[w * 5 + i]} big />
          ))}
        </div>
      ))}
    </div>
  );
}
