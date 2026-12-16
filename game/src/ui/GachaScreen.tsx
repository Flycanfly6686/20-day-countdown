import { useEffect, useState } from 'react';
import { getCard } from '../engine/combat';
import { DIFFICULTIES, RARITY_LABEL, type Difficulty, type GachaRarity } from '../engine/run';
import { play } from './audio';
import { CardView } from './CardView';
import { PixelSprite } from './PixelSprite';
import { AVATARS } from './sprites';

interface Props {
  pulls: string[];
  revealed: number[];
  reasons: string[];
  onReveal: (index: number) => void;
  onRevealAll: () => void;
  onCollect: () => void;
  difficulty?: Difficulty;
}

export function GachaScreen({ pulls, revealed, reasons, onReveal, onRevealAll, onCollect, difficulty = 'normal' }: Props) {
  const rates = DIFFICULTIES[difficulty].rates;
  const pct = (n: number) => `${Math.round(n * 100)}%`;
  const [flash, setFlash] = useState<GachaRarity | null>(null);
  const shown = new Set(revealed);
  const allShown = pulls.every((_, i) => shown.has(i));

  useEffect(() => {
    if (!flash) return;
    const t = setTimeout(() => setFlash(null), flash === 'legendary' ? 900 : 450);
    return () => clearTimeout(t);
  }, [flash]);

  function reveal(i: number) {
    if (shown.has(i)) return;
    const rarity = getCard(pulls[i]).rarity as GachaRarity;
    if (rarity === 'legendary' || rarity === 'epic') setFlash(rarity);
    play('flip');
    if (rarity !== 'common') setTimeout(() => play(rarity), 120);
    onReveal(i);
  }

  function revealAll() {
    const hidden = pulls.map((id, i) => ({ id, i })).filter((x) => !shown.has(x.i));
    const best = hidden.some((x) => getCard(x.id).rarity === 'legendary')
      ? 'legendary'
      : hidden.some((x) => getCard(x.id).rarity === 'epic')
        ? 'epic'
        : null;
    if (best) setFlash(best);
    play('flip');
    const top = best ?? (hidden.some((x) => getCard(x.id).rarity === 'rare') ? 'rare' : null);
    if (top) setTimeout(() => play(top), 120);
    onRevealAll();
  }

  const counts = revealed.reduce<Record<string, number>>((acc, i) => {
    const r = getCard(pulls[i]).rarity;
    acc[r] = (acc[r] ?? 0) + 1;
    return acc;
  }, {});

  return (
    <div className="window">
      <div className="titlebar">
        <span>🎰 福委會扭蛋機</span>
        <span className="win-btns"><i /><i /><i /></span>
      </div>
      <div className="panel gacha">
        <div className="speaker">
          <PixelSprite sprite={AVATARS.yage} scale={4} />
          <div className="speaker-bubble">
            流程跑完了～這是你今天的抽卡券 {pulls.length} 張。抽到的牌會全部放進你的牌組喔！
            <div className="ticket-reasons">
              {reasons.map((r) => (
                <span key={r} className="chip">🎟 {r}</span>
              ))}
            </div>
          </div>
        </div>

        <div className="gacha-row">
          {pulls.map((id, i) => {
            const card = getCard(id);
            const open = shown.has(i);
            return (
              <div
                key={i}
                className={`flip ${open ? 'open' : ''} glow-${card.rarity}`}
                onClick={() => reveal(i)}
                role="button"
                title={open ? '' : '點一下翻開'}
              >
                <div className="flip-inner">
                  <div className="flip-back">
                    <div className="card-back">
                      <span className="card-back-logo">AI未來</span>
                      <span className="card-back-q">?</span>
                      <span className="card-back-hint">點我翻開</span>
                    </div>
                  </div>
                  <div className="flip-front">
                    <CardView card={card} />
                    {open && <div className={`rarity-banner rb-${card.rarity}`}>{RARITY_LABEL[card.rarity as GachaRarity]}</div>}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="gacha-foot">
          <span className="dim">
            機率：普通 {pct(1 - rates.legendary - rates.epic - rates.rare)}｜稀有 {pct(rates.rare)}｜史詩 {pct(rates.epic)}｜傳說 {pct(rates.legendary)}｜一次 2 張以上保底 1 張稀有{difficulty !== 'normal' && '｜🔥 含困難專屬卡'}
          </span>
          {revealed.length > 0 && (
            <span className="gacha-counts">
              {(['legendary', 'epic', 'rare', 'common'] as const)
                .filter((r) => counts[r])
                .map((r) => (
                  <span key={r} className={`chip rc-${r}`}>
                    {RARITY_LABEL[r]} ×{counts[r]}
                  </span>
                ))}
            </span>
          )}
          {allShown ? (
            <button type="button" className="btn primary" onClick={onCollect}>
              收進牌組，去開交接會議 →
            </button>
          ) : (
            <button type="button" className="btn" onClick={revealAll}>
              全部翻開
            </button>
          )}
        </div>
      </div>
      {flash && <div className={`gacha-flash flash-${flash}`} />}
    </div>
  );
}
