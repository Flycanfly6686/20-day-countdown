/** 把牌組依稀有度分區、同一張牌排在一起（交接、碎紙機等選牌畫面共用） */
import type { ReactNode } from 'react';
import { getCard } from '../engine/combat';
import type { CardType, Rarity } from '../engine/types';

const RARITY_ORDER: Rarity[] = ['legendary', 'epic', 'rare', 'common', 'chore'];
const TYPE_ORDER: CardType[] = ['handle', 'dodge', 'blame', 'mindset', 'chore'];
const GROUP_TITLE: Record<Rarity, string> = {
  legendary: '★★★ 傳說',
  epic: '★★ 史詩',
  rare: '★ 稀有',
  common: '普通',
  chore: '📎 雜事',
};

export interface DeckEntry {
  id: string;
  /** 在牌組裡原本的位置（選牌、交牌都用這個） */
  i: number;
}

/** 依稀有度分組，組內依類型、牌名排序，同一張牌會相鄰 */
export function groupDeck(deck: string[], choresFirst = false): { rarity: Rarity; cards: DeckEntry[] }[] {
  const order = choresFirst ? (['chore', ...RARITY_ORDER.filter((r) => r !== 'chore')] as Rarity[]) : RARITY_ORDER;
  const entries = deck.map((id, i) => ({ id, i }));
  return order
    .map((rarity) => ({
      rarity,
      cards: entries
        .filter((e) => getCard(e.id).rarity === rarity)
        .sort((a, b) => {
          const ca = getCard(a.id);
          const cb = getCard(b.id);
          return TYPE_ORDER.indexOf(ca.type) - TYPE_ORDER.indexOf(cb.type) || ca.name.localeCompare(cb.name, 'zh-Hant') || a.id.localeCompare(b.id) || a.i - b.i;
        }),
    }))
    .filter((g) => g.cards.length > 0);
}

export function DeckGroups({
  deck,
  render,
  choresFirst = false,
  choreHint,
}: {
  deck: string[];
  render: (entry: DeckEntry) => ReactNode;
  choresFirst?: boolean;
  /** 雜事區標題後面的提示（例如碎紙機的「建議先丟」） */
  choreHint?: string;
}) {
  return (
    <>
      {groupDeck(deck, choresFirst).map((g) => (
        <section key={g.rarity} className={`deck-group deck-group-${g.rarity}`}>
          <h3 className="deck-group-title">
            {GROUP_TITLE[g.rarity]} <span className="dim">{g.cards.length} 張</span>
            {g.rarity === 'chore' && choreHint && <span className="deck-group-hint">：{choreHint}</span>}
          </h3>
          <div className="pool">{g.cards.map(render)}</div>
        </section>
      ))}
    </>
  );
}
