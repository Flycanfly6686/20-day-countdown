import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './ui/App';
import { BrawlDemo } from './ui/BrawlDemo';
import './ui/styles.css';

declare global {
  interface Window {
    /** index.html 的讀取畫面 */
    __boot?: { js: () => void; ready: () => void };
  }
}

window.__boot?.js();
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {/* 網址加 ?demo：直接試玩驗收大亂鬥 */}
    {new URLSearchParams(location.search).has('demo') ? <BrawlDemo /> : <App />}
  </StrictMode>,
);

// 第一個畫面畫好之後，讓讀取畫面收起來
// （背景分頁不會跑 requestAnimationFrame，所以再加一個計時器當備援）
requestAnimationFrame(() => window.__boot?.ready());
setTimeout(() => window.__boot?.ready(), 150);
