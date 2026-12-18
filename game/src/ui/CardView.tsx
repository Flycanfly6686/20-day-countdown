import type { CardDef, CardType, Rarity } from '../engine/types';
import { PixelSprite } from './PixelSprite';
import { CARD_ART } from './sprites';

const TYPE_LABEL: Record<CardType, string> = {
  handle: '處理',
  dodge: '推託',
  blame: '甩鍋',
  mindset: '心法',
  chore: '雜事',
};

/** 卡片標題列的「檔名」 */
const TYPE_FILE: Record<CardType, string> = {
  handle: '處理.exe',
  dodge: '推託.msg',
  blame: '甩鍋.fwd',
  mindset: '心法.cfg',
  chore: '雜事.txt',
};

const RARITY: Record<Rarity, { label: string; stars: number }> = {
  common: { label: '普通', stars: 0 },
  rare: { label: '稀有', stars: 1 },
  epic: { label: '史詩', stars: 2 },
  legendary: { label: '傳說', stars: 3 },
  chore: { label: '雜事', stars: 0 },
};

interface Props {
  card: CardDef;
  cost?: number | null;
  disabled?: boolean;
  selected?: boolean;
  /** 底部說明（預設顯示交接價值） */
  footer?: string;
  size?: 'normal' | 'small';
  /** 戰鬥中即時數值，例如「現在：處理 12」 */
  live?: string;
  onClick?: () => void;
}

export function CardView({ card, cost = card.cost, disabled, selected, footer, size = 'normal', live, onClick }: Props) {
  const classes = ['card', `card-${card.type}`, `rarity-${card.rarity}`, `card-${size}`];
  if (card.id.endsWith('+')) classes.push('upgraded');
  if (card.hardOnly) classes.push('hard-only');
  if (card.hellOnly) classes.push('hell-only');
  if (card.text.length > 40) classes.push('long-text');
  else if (card.text.length > 30) classes.push('mid-text');
  if (disabled) classes.push('disabled');
  if (selected) classes.push('selected');
  if (onClick && !disabled) classes.push('clickable');
  const discounted = card.cost !== null && cost !== null && cost < card.cost;

  return (
    <div className={classes.join(' ')} onClick={onClick} role={onClick ? 'button' : undefined}>
      {card.type === 'chore' && <div className="card-tape" />}
      <div className="card-titlebar">
        <span className="card-file">{TYPE_FILE[card.type]}</span>
        <span className="card-dots">
          <i />
          <i />
          <i />
        </span>
      </div>

      <div className={`card-cost ${discounted ? 'discounted' : ''}`} title="體力">
        {cost === null ? '✕' : cost}
      </div>
      {RARITY[card.rarity].stars > 0 && <div className="card-star">{'★'.repeat(RARITY[card.rarity].stars)}</div>}

      <div className="card-art">
        <PixelSprite sprite={CARD_ART[card.id.replace(/\+$/, '')] ?? CARD_ART.hallucination} scale={size === 'small' ? 3 : 4} />
      </div>

      <div className="card-ribbon">
        <span className="card-name">{card.name}</span>
      </div>
      <div className="card-type-tag">
        {card.type === 'chore' ? '雜事' : `${RARITY[card.rarity].label}・${TYPE_LABEL[card.type]}`}
      </div>

      {size === 'normal' && <div className="card-text">{card.text}</div>}
      {live && <div className="card-live">{live}</div>}
      {size === 'normal' && footer && <div className="card-footer">{footer}</div>}
    </div>
  );
}
