import { useEffect, useMemo, useState } from 'react';
import { getMemory } from '../story/memories';
import { avatarKey, CHARS, flatten, sayIndices, stageAt, type Scene } from '../story/story';
import { BG_H, BG_W, bgRects, lampRects } from './backgrounds';
import { play, setMusicOverride } from './audio';
import { PixelSprite } from './PixelSprite';
import { AVATARS, MEMORY_ICONS } from './sprites';

interface Props {
  scene: Scene;
  /** 播到第幾句（存檔用） */
  step: number;
  onStep: (step: number) => void;
  onDone: () => void;
}

const TYPE_MS = 28;

/** 辦公室劇情演出：像素背景＋半身像＋打字機對話框 */
export function StoryScene({ scene, step, onStep, onDone }: Props) {
  const flat = useMemo(() => flatten(scene.cmds), [scene]);
  const says = useMemo(() => sayIndices(flat), [flat]);
  const safeStep = Math.min(step, says.length - 1);
  const stage = useMemo(() => stageAt(flat, says[safeStep] ?? flat.length - 1), [flat, says, safeStep]);
  const text = stage.line?.text ?? '';
  const [shown, setShown] = useState(0);
  const typing = shown < text.length;

  // 換句時重新打字
  useEffect(() => {
    setShown(0);
    const timer = setInterval(() => {
      setShown((n) => {
        if (n >= text.length) {
          clearInterval(timer);
          return n;
        }
        if (n % 2 === 0 && text[n].trim()) play('blip');
        return n + 1;
      });
    }, TYPE_MS);
    return () => clearInterval(timer);
  }, [text, safeStep]);

  function advance() {
    if (typing) {
      setShown(text.length);
      return;
    }
    if (safeStep + 1 < says.length) onStep(safeStep + 1);
    else onDone();
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        advance();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // 回憶片段換成音樂盒；震動、表情泡泡各有音效
  useEffect(() => {
    if (!stage.memory) return;
    play('memory');
    setMusicOverride('memory');
    return () => setMusicOverride(null);
  }, [stage.memory]);
  useEffect(() => {
    if (stage.shake) play('thud');
    else if (Object.keys(stage.emotes).length > 0) play('pop');
  }, [safeStep]); // eslint-disable-line react-hooks/exhaustive-deps

  const memory = stage.memory ? getMemory(stage.memory) : null;
  const who = stage.line?.who;
  const isMemoryLine = stage.line?.style === 'memory';

  return (
    <div className="story-page">
      <div
        key={stage.shake ? `shake-${safeStep}` : "stage"}
        className={`stage light-${stage.light} ${memory ? 'flashback' : ''} ${stage.lightsOff ? 'lights-off' : ''} ${stage.shake ? 'shake' : ''}`}
        onClick={advance}
      >
        <svg className="stage-bg" viewBox={`0 0 ${BG_W} ${BG_H}`} preserveAspectRatio="xMidYMid slice" shapeRendering="crispEdges" aria-hidden="true">
          {bgRects(stage.bg, stage.light).map((r, i) => (
            <rect key={i} x={r.x} y={r.y} width={r.w} height={r.h} fill={r.c} />
          ))}
          {lampRects().map((r, i) => (
            <rect key={`lamp-${i}`} className="lamp" style={{ animationDelay: `${0.5 + i * 0.6}s` }} x={r.x} y={r.y} width={r.w} height={r.h} fill={r.c} />
          ))}
        </svg>
        <div className="stage-tint" />

        {!memory &&
          stage.actors.map((a) => (
            <div key={a.id} className={`actor at-${a.at} ${who && who !== a.id ? 'listening' : ''} ${who === a.id ? 'speaking' : ''}`}>
              {stage.emotes[a.id] && <span className="emote">{stage.emotes[a.id]}</span>}
              <PixelSprite sprite={AVATARS[avatarKey(a.id, a.face)]} scale={11} />
            </div>
          ))}

        {memory && (
          <div className="memory-card">
            <span className="memory-tag">回憶</span>
            <PixelSprite sprite={MEMORY_ICONS[memory.icon]} scale={7} />
            <b>{memory.title}</b>
            <small>
              {memory.item}｜{memory.when}
            </small>
          </div>
        )}

        <div className={`dialog ${isMemoryLine ? 'memory' : ''} ${who ? '' : 'narration'}`}>
          {who && <span className="dialog-name">{CHARS[who].name}</span>}
          <p>{text.slice(0, shown)}</p>
          {!typing && <span className="dialog-next">▼</span>}
        </div>

        <button
          type="button"
          className="btn tiny story-skip"
          onClick={(e) => {
            e.stopPropagation();
            onDone();
          }}
        >
          跳過 ⏭
        </button>
      </div>
      <p className="story-hint">點擊畫面、空白鍵或 Enter 繼續</p>
    </div>
  );
}
