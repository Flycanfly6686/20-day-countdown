import { deadlineAfterTurn, describeIntent, getEnemyDef, getIntent, sanityLabel } from '../engine/combat';
import type { CombatState, EnemyState, Intent } from '../engine/types';
import { Popups, type Popup } from './effects';
import { PixelSprite } from './PixelSprite';
import { issuerFace } from './expressions';
import { AVATARS, CHARACTER_NAMES } from './sprites';

const INTENT_ICON: Record<Intent['type'], string> = {
  pressure: '💢',
  rush: '⏩',
  summon: '➕',
  dump: '🗑️',
  persuade: '🪤',
};

const INTENT_HELP: Record<Intent['type'], string> = {
  pressure: '你按「結束回合」後，這件工作會施加壓力。先用推託牌獲得推託值，就能擋下來；推託只在這回合有效。',
  rush: '催促：你按「結束回合」後，這件工作的截止時間除了正常倒數 1，還會再多扣 1（等於一次少 2 格）。擋掉或甩鍋這個行動就不會被催。',
  summon: '你按「結束回合」後，會多出一件新的工作。',
  dump: '你按「結束回合」後，會有雜事卡塞進你的棄牌堆，之後會抽到。雜事卡卡在手上會扣精神。',
  persuade: '話術：你按「結束回合」後，會施壓（推託可擋），同時讓動搖值上升（推託擋不住）。甩鍋或擋掉這個行動就不會動搖。動搖值滿了，你就會被慰留。',
};

interface Props {
  state: CombatState;
  enemy: EnemyState;
  highlight?: boolean;
  forced?: boolean;
  shaking?: boolean;
  popups: Popup[];
  onClick?: () => void;
  /** 已處理完的殘影：蓋 DONE 章 */
  done?: boolean;
}

/** 一件工作事項：像一張工單，標上丟工作的人 */
export function EnemyView({ state, enemy, highlight, forced, shaking, popups, onClick, done }: Props) {
  const def = getEnemyDef(enemy.defId);
  const issuer = def.issuer;
  const quote = def.quotes?.[enemy.intentIndex % def.quotes.length];
  const intent = getIntent(enemy);
  const pct = (Math.max(0, enemy.workload) / enemy.maxWorkload) * 100;
  const label = sanityLabel(state);
  // 被催促（且沒被擋掉/甩鍋）時，這回合會倒數 2 格
  const rushing = intent.type === 'rush' && !enemy.cancelled && enemy.redirectTo === null;
  const after = deadlineAfterTurn(enemy);
  // alarm：這回合結束就到期；warn：下回合結束到期
  const level = after <= 0 ? 'alarm' : after === 1 ? 'warn' : 'ok';
  const burn = enemy.deadline - Math.max(0, after);
  const pips = Math.max(enemy.maxDeadline, enemy.deadline);
  // 丟工作的人的表情：被處理到會嚇一跳，平常看這回合要幹嘛
  const mood = shaking || done ? 'shock' : enemy.cancelled ? undefined : issuerFace(intent.type);
  const face = issuer && mood && AVATARS[`${issuer}_${mood}`] ? AVATARS[`${issuer}_${mood}`] : issuer ? AVATARS[issuer] : undefined;

  return (
    <div
      className={`ticket ${highlight ? 'highlight' : ''} ${forced ? 'forced' : ''} ${shaking ? 'shake' : level === 'alarm' ? 'alarm' : ''} ${level === 'warn' ? 'warn' : ''} ${onClick ? 'clickable' : ''} ${done ? 'done' : ''}`}
      data-enemy-uid={enemy.uid}
      onClick={onClick}
    >
      <div className="ticket-head">
        {issuer && (
          <div className="issuer">
            <PixelSprite sprite={face!} scale={3} />
            <span>{CHARACTER_NAMES[issuer]}</span>
          </div>
        )}
        <div className="ticket-title">{enemy.name}</div>
        <div
          className={`clock clock-${level}`}
          title={`離截止還剩 ${enemy.deadline} 回合。每回合結束倒數 1，被催促時倒數 2；到 0 直接扣 ${enemy.deadlineDamage} ${label}（擋不住）。`}
        >
          <span className="clock-icon">⏰</span>
          <span className="clock-num">{enemy.deadline}</span>
          <div className="clock-pips">
            {Array.from({ length: pips }, (_, i) => (
              <i key={i} className={i < enemy.deadline ? (i >= enemy.deadline - burn ? 'on burn' : 'on') : ''} />
            ))}
          </div>
        </div>
      </div>

      {quote && !enemy.cancelled && <div className="speech">「{quote}」</div>}
      {enemy.cancelled && <div className="ticket-stamp blocked">🚫 這回合的行動已擋掉</div>}
      {!enemy.cancelled && enemy.redirectTo !== null && (
        <div className="ticket-stamp redirected">↪ 行動甩給「{state.enemies.find((x) => x.uid === enemy.redirectTo)?.name ?? '另一件工作'}」</div>
      )}

      <div className="pbar" title="工作量 = 這件工作的血量。用處理牌把它清到 0 就完成了。">
        <div className="pbar-fill work" style={{ width: `${pct}%` }} />
        <span className="pbar-label">
          工作量 {Math.max(0, enemy.workload)}/{enemy.maxWorkload}
        </span>
      </div>

      <div
        className={`deadline ${after <= 0 ? 'urgent' : ''}`}
        title={`截止時間：每回合結束倒數 1（被催促時倒數 2）。倒數到 0 時直接扣 ${enemy.deadlineDamage} ${label}，推託擋不住，然後重新倒數。`}
      >
        {after <= 0 ? (
          <>⚠ 這回合結束就到期：扣 {enemy.deadlineDamage} {label}<span className="nobr">（擋不住）</span></>
        ) : (
          <>⏰ 還剩 {enemy.deadline} 回合：沒做完扣 {enemy.deadlineDamage} {label}<span className="nobr">（擋不住）</span></>
        )}
        {rushing && <span className="rush-note">⏩ 被催了！這回合倒數 2 格（{enemy.deadline} → {Math.max(0, after)}）</span>}
      </div>
      <div className={`intent intent-${intent.type} ${enemy.cancelled ? 'cancelled' : ''}`} title={INTENT_HELP[intent.type]}>
        {INTENT_ICON[intent.type]} {describeIntent(state, enemy)}
      </div>
      <Popups popups={popups} on={enemy.uid} />
    </div>
  );
}
