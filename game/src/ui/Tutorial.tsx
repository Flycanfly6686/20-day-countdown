import { useEffect, useLayoutEffect, useState } from 'react';

/**
 * 教學 spotlight：畫面變暗，只亮出要介紹的區塊，一步一步說明。
 * 每套教學只會自動出現一次（記在 localStorage），可以在「遊戲說明 → 教學」重置。
 */
export interface TutorialStep {
  /** CSS 選擇器；找不到或沒給就置中顯示 */
  target?: string;
  title: string;
  text: string;
}

export type TutorialId = 'battle' | 'waver' | 'map' | 'gacha' | 'handover' | 'event' | 'dayoff' | 'brawl';

export const TUTORIALS: Record<TutorialId, { name: string; steps: TutorialStep[] }> = {
  battle: {
    name: '第一次上班（戰鬥）',
    steps: [
      { title: '上班了', text: '每場戰鬥就是一天的工作。把桌上的工作全部處理完，就能下班。' },
      { target: '.enemies .ticket', title: '工作卡', text: '這是一件工作。上面寫著丟工作給你的人、工作量（血量）、截止時間。' },
      { target: '.enemies .ticket .pbar', title: '工作量', text: '用「處理」牌把工作量清到 0，這件工作就完成了。' },
      { target: '.enemies .ticket .intent', title: '行動預告', text: '你按「結束回合」後，這件工作會做這件事。施壓可以用「推託」擋下來。' },
      { target: '.enemies .ticket .clock', title: '截止時間', text: '每回合倒數 1，被催促時倒數 2。倒數到 0 直接扣精神，推託擋不住。快到期的工作要先處理！' },
      { target: '.actor-panel', title: '小穎', text: '精神是你的血量，會帶到隔天，歸零就提前崩潰。推託只在這回合有效。⚡ 是體力，每回合 3 點。' },
      { target: '.hand-area', title: '手牌', text: '把牌往上拖曳就會打出。需要目標的牌，拖到工作上再放開。也可以直接點牌。左上角的數字是要花的體力。' },
      { target: '.forecast', title: '結束回合預告', text: '這裡會算好：現在結束回合會扣多少精神、來自施壓、到期還是雜事。甩鍋可以讓施壓歸零，但到期的傷害擋不住。' },
      { target: '[data-tut="end-turn"]', title: '結束回合', text: '體力用完或沒牌可打，就按這裡（或 Enter）。工作會照預告行動，然後你抽新的手牌。' },
      { target: '.calendar', title: '月曆', text: '上方是 20 天的月曆。看不懂的時候，按「❓ 說明」隨時查。進度會自動存檔。' },
    ],
  },
  waver: {
    name: '王老大的慰留談話（動搖值）',
    steps: [
      { target: '.pbar.waver', title: '動搖值', text: '「我要不要留下來……」量表。王老大的話術會讓它上升，滿了你就會被慰留，這一局直接結束。' },
      { target: '.enemies .ticket .intent', title: '🪤 話術', text: '話術會扣精神（推託可擋），也會加動搖值（推託擋不住）。用甩鍋牌把話術甩掉或擋掉，就不會動搖。' },
      { target: '.hand-area', title: '冷靜下來', text: '「打開 104」「想起上次加班到半夜」「午休去散步」「離職信草稿」可以降低動搖值。或者，在動搖之前把談話結束。' },
    ],
  },
  map: {
    name: '月曆與行程',
    steps: [
      { target: '.month-grid', title: '這個月的行程', text: '週一上班、週五 Boss 是固定的；❓ 的日子可以自己選。過去的日子會打叉。' },
      { target: '.status-line', title: '現在的狀態', text: '精神、交接 %、牌組張數、小桓的版本。交接 % 越高，最後驗收時小桓越強。' },
      { target: '.node-list', title: '今天要做什麼？', text: '戰鬥可以抽卡變強；茶水間會遇到同事；午休回精神或丟牌；交接會議可以把牌交給小桓。精神低的時候，別硬上。' },
    ],
  },
  gacha: {
    name: '下班抽卡',
    steps: [
      { target: '.ticket-reasons', title: '抽卡券', text: '依今天的表現拿到抽卡券：精神剩一半以上、3 回合內收工都會加券。' },
      { target: '.gacha-row', title: '翻牌', text: '點卡背翻開。抽到的牌全部會加進你的牌組。星星越多越稀有，交接價值也越高。' },
    ],
  },
  handover: {
    name: '交接會議',
    steps: [
      { target: '.pool', title: '選牌', text: '點選要交給小桓的牌。交出去的牌你就用不到了，但會變成交接 %。' },
      { target: '.summary', title: '交接進度與小桓版本', text: '這裡會預覽交完之後的交接 % 和小桓版本。25%、50%、75% 各升一級。' },
      { title: '核心兩難', text: '好牌留著自己撐，還是交出去讓小桓驗收時好打？雜事也能甩給小桓，但它驗收時會變弱、多壞習慣。' },
    ],
  },
  event: {
    name: '茶水間',
    steps: [
      { target: '.event-choices', title: '怎麼回應？', text: '每個選項後面都寫著效果。有的回精神、有的加交接、有的給卡；擺爛和責任感會影響結局。' },
    ],
  },
  dayoff: {
    name: '特休',
    steps: [
      { target: '.dayoff-grid', title: '驗收前一天', text: '四選一：遠端再交牌、找菁姐（幻覺變少）、找昱甲（Boss 變弱），或關機真的放假。' },
    ],
  },
  brawl: {
    name: '驗收大亂鬥',
    steps: [
      { title: '最後一次幫它', text: '驗收是即時動作戰。移動滑鼠，小桓會跟著游標走，郵件會自動發射。' },
      { target: '.brawl-hud', title: '上方資訊', text: '小桓的版本與穩定度（血量）、等級與經驗、目前的流程階段。穩定度歸零就失敗，可以重試一次。' },
      { target: '.brawl-stage', title: '戰場', text: '躲開需求、撿經驗升級。約 2 分鐘後客戶的「驗收窗口」登場，打倒它就通過。按 Esc 暫停。' },
    ],
  },
};

const KEY = 'resign-countdown-20.tutorial';

function store(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

interface TutorialSave {
  seen: TutorialId[];
  off?: boolean;
}

export function loadTutorial(s: Storage | null = store()): TutorialSave {
  try {
    const data = JSON.parse(s?.getItem(KEY) ?? '{}');
    return { seen: Array.isArray(data.seen) ? data.seen : [], off: !!data.off };
  } catch {
    return { seen: [] };
  }
}

function saveTutorial(data: TutorialSave, s: Storage | null = store()) {
  try {
    s?.setItem(KEY, JSON.stringify(data));
  } catch {
    /* 存不了就算了 */
  }
}

export function markSeen(id: TutorialId) {
  const data = loadTutorial();
  if (!data.seen.includes(id)) saveTutorial({ ...data, seen: [...data.seen, id] });
}

export function setTutorialOff(off: boolean) {
  saveTutorial({ ...loadTutorial(), off });
}

export function resetTutorial(id?: TutorialId) {
  const data = loadTutorial();
  saveTutorial({ seen: id ? data.seen.filter((x) => x !== id) : [], off: false });
}

export function shouldShow(id: TutorialId): boolean {
  const data = loadTutorial();
  return !data.off && !data.seen.includes(id);
}

const REPLAY_EVENT = 'tutorial-replay';

/** 要求重播某套教學；回傳 true 代表目前畫面上就有，已經開始播 */
export function replayTutorial(id: TutorialId): boolean {
  resetTutorial(id);
  const detail: { id: TutorialId; handled?: boolean } = { id };
  window.dispatchEvent(new CustomEvent(REPLAY_EVENT, { detail }));
  return !!detail.handled;
}

interface Rect {
  top: number;
  left: number;
  width: number;
  height: number;
}

const PAD = 6;

function measure(selector?: string): Rect | null {
  if (!selector || typeof document === 'undefined') return null;
  const el = document.querySelector(selector);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width === 0 && r.height === 0) return null;
  return { top: r.top - PAD, left: r.left - PAD, width: r.width + PAD * 2, height: r.height + PAD * 2 };
}

/** 依目標位置決定說明框放哪：下方放得下就放下方，否則放上方 */
function tipStyle(rect: Rect | null): React.CSSProperties {
  if (!rect) return { top: '50%', left: '50%', transform: 'translate(-50%, -50%)' };
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const width = Math.min(360, vw - 24);
  const left = Math.max(12, Math.min(vw - width - 12, rect.left + rect.width / 2 - width / 2));
  const below = rect.top + rect.height + 12;
  if (below + 180 < vh) return { top: below, left, width };
  const above = rect.top - 12;
  if (above > 180) return { top: above, left, width, transform: 'translateY(-100%)' };
  // 目標太大：放在畫面中間偏上
  return { top: 24, left, width };
}

/** 放在任何畫面裡：第一次出現時自動播放（when 為 false 時先不播） */
export function Tutorial({ id, when = true }: { id: TutorialId; when?: boolean }) {
  const [active, setActive] = useState(false);

  // 說明頁按「重看」：如果這個畫面正開著，就馬上播
  useEffect(() => {
    const onReplay = (e: Event) => {
      const detail = (e as CustomEvent<{ id: TutorialId; handled?: boolean }>).detail;
      if (detail.id === id && when) {
        detail.handled = true;
        setActive(true);
      }
    };
    window.addEventListener(REPLAY_EVENT, onReplay);
    return () => window.removeEventListener(REPLAY_EVENT, onReplay);
  }, [id, when]);

  useEffect(() => {
    if (!when || !shouldShow(id)) return;
    // 等畫面排好版、發牌動畫跑完再開始
    const t = setTimeout(() => setActive(true), 450);
    return () => clearTimeout(t);
  }, [id, when]);

  if (!active) return null;
  return (
    <Spotlight
      steps={TUTORIALS[id].steps}
      onDone={() => {
        markSeen(id);
        setActive(false);
      }}
      onOff={() => {
        markSeen(id);
        setTutorialOff(true);
        setActive(false);
      }}
    />
  );
}

export function Spotlight({ steps, onDone, onOff }: { steps: TutorialStep[]; onDone: () => void; onOff?: () => void }) {
  const [i, setI] = useState(0);
  const [rect, setRect] = useState<Rect | null>(null);
  const step = steps[i];
  const last = i === steps.length - 1;

  useLayoutEffect(() => {
    const el = step.target ? document.querySelector(step.target) : null;
    el?.scrollIntoView?.({ block: 'nearest' });
    const update = () => setRect(measure(step.target));
    update();
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    const t = setInterval(update, 300);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
      clearInterval(t);
    };
  }, [step.target]);

  const next = () => (last ? onDone() : setI(i + 1));

  useEffect(() => {
    // 用捕獲階段攔下鍵盤，避免 Enter 同時觸發「結束回合」、Esc 觸發暫停
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowRight') {
        e.preventDefault();
        e.stopImmediatePropagation();
        next();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        e.stopImmediatePropagation();
        setI((x) => Math.max(0, x - 1));
      } else if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        onDone();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  });

  return (
    <div className="spot-layer" onClick={next} role="dialog" aria-label={step.title}>
      {rect ? (
        <div className="spot-hole" style={{ top: rect.top, left: rect.left, width: rect.width, height: rect.height }} />
      ) : (
        <div className="spot-dim" />
      )}
      <div className="spot-tip" style={tipStyle(rect)} onClick={(e) => e.stopPropagation()}>
        <div className="spot-head">
          <b>{step.title}</b>
          <span className="spot-count">
            {i + 1}/{steps.length}
          </span>
        </div>
        <p>{step.text}</p>
        <div className="spot-btns">
          {onOff && (
            <button type="button" className="btn tiny ghost" onClick={onOff}>
              不再顯示教學
            </button>
          )}
          <span className="spot-gap" />
          {i > 0 && (
            <button type="button" className="btn tiny" onClick={() => setI(i - 1)}>
              ← 上一步
            </button>
          )}
          <button type="button" className="btn tiny" onClick={onDone}>
            跳過
          </button>
          <button type="button" className="btn tiny primary" onClick={next}>
            {last ? '知道了' : '下一步 →'}
          </button>
        </div>
      </div>
    </div>
  );
}
