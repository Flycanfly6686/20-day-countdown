import { useState } from 'react';
import { MEMORIES } from '../story/memories';
import { PixelSprite } from './PixelSprite';
import { loadAlbum } from './save';
import { MEMORY_ICONS } from './sprites';

/** 回憶相簿：收集過的回憶永久解鎖，可以重看 */
export function Album({ onBack }: { onBack: () => void }) {
  const [album] = useState(loadAlbum);
  const [open, setOpen] = useState<string | null>(null);
  const current = MEMORIES.find((m) => m.id === open && album.includes(m.id));

  return (
    <div className="page menu-page">
      <div className="window narrow">
        <div className="titlebar">
          <span>📷 回憶相簿（{album.filter((id) => MEMORIES.some((m) => m.id === id)).length}/{MEMORIES.length}）</span>
          <span className="win-btns"><i /><i /><i /></span>
        </div>
        <div className="panel">
          <div className="album-grid">
            {MEMORIES.map((m) => {
              const unlocked = album.includes(m.id);
              return (
                <button
                  key={m.id}
                  type="button"
                  className={`album-item ${unlocked ? '' : 'locked'} ${open === m.id ? 'active' : ''}`}
                  disabled={!unlocked}
                  onClick={() => setOpen(m.id)}
                >
                  <PixelSprite sprite={MEMORY_ICONS[m.icon]} scale={4} />
                  <b>{unlocked ? m.item : '？？？'}</b>
                </button>
              );
            })}
          </div>
          {current ? (
            <div className="album-read">
              <h3>{current.title}</h3>
              <small>{current.when}</small>
              {current.lines.map((line, i) => (
                <p key={i}>{line}</p>
              ))}
            </div>
          ) : (
            <p className="dim">在遊戲中每天早上會遇到回憶。點選已解鎖的回憶可以重看。</p>
          )}
          <button type="button" className="btn" onClick={onBack}>← 返回</button>
        </div>
      </div>
    </div>
  );
}
