import { useEffect, useState } from 'react';
import { getAudioSettings, onAudioSettings, setAudioSettings, type AudioSettings } from './audio';

function useAudioSettings(): AudioSettings {
  const [s, setS] = useState(getAudioSettings);
  useEffect(() => onAudioSettings(setS), []);
  return s;
}

/** 記住關掉前的音量，再按一次恢復 */
const lastOn: AudioSettings = { music: 0.6, sfx: 0.7 };

function toggle(key: keyof AudioSettings, s: AudioSettings) {
  if (s[key] > 0) {
    lastOn[key] = s[key];
    setAudioSettings({ [key]: 0 });
  } else {
    setAudioSettings({ [key]: lastOn[key] || 0.6 });
  }
}

/** 小按鈕版：月曆列用 */
export function AudioToggles() {
  const s = useAudioSettings();
  return (
    <span className="audio-toggles">
      <button type="button" className={`btn tiny ${s.music ? '' : 'off'}`} title={s.music ? '關閉音樂' : '開啟音樂'} onClick={() => toggle('music', s)}>
        {s.music ? '🎵' : '🔇'}
      </button>
      <button type="button" className={`btn tiny ${s.sfx ? '' : 'off'}`} title={s.sfx ? '關閉音效' : '開啟音效'} onClick={() => toggle('sfx', s)}>
        {s.sfx ? '🔊' : '🔈'}
      </button>
    </span>
  );
}

/** 滑桿版：主畫面用 */
export function AudioSliders() {
  const s = useAudioSettings();
  const row = (key: keyof AudioSettings, label: string) => (
    <label className="audio-row">
      <span>{label}</span>
      <input
        type="range"
        min={0}
        max={100}
        step={5}
        value={Math.round(s[key] * 100)}
        onChange={(e) => setAudioSettings({ [key]: Number(e.target.value) / 100 })}
      />
      <b>{s[key] === 0 ? '關' : Math.round(s[key] * 100)}</b>
    </label>
  );
  return (
    <div className="audio-sliders">
      {row('music', '🎵 音樂')}
      {row('sfx', '🔊 音效')}
    </div>
  );
}
