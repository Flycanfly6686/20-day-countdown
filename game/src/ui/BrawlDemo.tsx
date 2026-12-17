/** 小遊戲 DEMO：不用玩完 20 天，直接試玩最後的驗收大亂鬥（網址加 ?demo） */
import { useEffect, useState } from 'react';
import { skipToBoss, versionFor, xiaohuanStats } from '../brawl/brawl';
import { installAudio, setMusic } from './audio';
import { AudioSliders } from './AudioControl';
import { BrawlView } from './BrawlView';
import { PixelSprite } from './PixelSprite';
import { AVATARS, BRAWL_ART } from './sprites';

const HANDOVERS = [10, 30, 50, 70, 90];
type Start = 'full' | 'boss';

export function BrawlDemo() {
  const [handover, setHandover] = useState(50);
  const [start, setStart] = useState<Start>('full');
  const [playing, setPlaying] = useState(0);
  const [result, setResult] = useState<'won' | 'lost' | null>(null);

  useEffect(() => installAudio(), []);
  useEffect(() => setMusic(playing ? 'brawl' : 'menu'), [playing]);

  const stats = xiaohuanStats(handover, { meetings: 0, articles: 0, approvals: 0 });

  if (playing) {
    return (
      <div className="page column demo-page">
        <BrawlView
          key={playing}
          stats={stats}
          setup={start === 'boss' ? (s) => skipToBoss(s) : undefined}
          onMemory={() => {}}
          onFinish={(won) => {
            setResult(won ? 'won' : 'lost');
            setPlaying(0);
          }}
        />
      </div>
    );
  }

  return (
    <div className="page menu-page">
      <div className="window narrow demo">
        <div className="titlebar">
          <span>🕹 驗收大亂鬥 DEMO</span>
          <span className="win-btns"><i /><i /><i /></span>
        </div>
        <div className="panel">
          <div className="demo-cast">
            <PixelSprite sprite={AVATARS.bot_confident} scale={5} />
            <span className="demo-vs">VS</span>
            <PixelSprite sprite={BRAWL_ART.guojun} scale={5} />
          </div>
          <p>
            《離職倒數 20 天》的最後一關：帶著 AI 接班人<b>小桓</b>閃開需求單，撐過兩分鐘，打倒客戶<b>「國軍」</b>。
          </p>
          <ul className="brawl-rules">
            <li>⌨ 電腦：<b>WASD 或方向鍵</b>移動。🕹 手機：<b>按住畫面任何地方</b>出現搖桿。</li>
            <li>郵件會自動發射；撿交接文件升級，三選一。</li>
          </ul>

          {result && <p className={`demo-result ${result}`}>{result === 'won' ? '✅ 上一場：驗收通過！' : '❌ 上一場：驗收失敗'}</p>}

          <h3>小桓的交接程度</h3>
          <div className="demo-choices">
            {HANDOVERS.map((h) => (
              <button key={h} type="button" className={`btn ${handover === h ? 'primary' : ''}`} onClick={() => setHandover(h)}>
                {h}%（{versionFor(h).version}）
              </button>
            ))}
          </div>
          <p className="dim">交接越多，小桓越穩、跑越快、幻覺越少。正式遊戲裡由你 20 天交了多少牌決定。</p>

          <h3>從哪裡開始</h3>
          <div className="demo-choices">
            <button type="button" className={`btn ${start === 'full' ? 'primary' : ''}`} onClick={() => setStart('full')}>
              完整一場（約 3 分鐘）
            </button>
            <button type="button" className={`btn ${start === 'boss' ? 'primary' : ''}`} onClick={() => setStart('boss')}>
              直接打國軍（先升 6 級）
            </button>
          </div>

          <button type="button" className="btn primary big demo-go" onClick={() => setPlaying(Date.now())}>
            開始驗收 →
          </button>

          <AudioSliders />
          <p className="dim demo-foot">
            <a href="./">← 玩完整版《離職倒數 20 天》</a>
          </p>
        </div>
      </div>
    </div>
  );
}
