// 一鍵啟動：由上層的 start.bat 呼叫。
// 中文訊息放在這裡印，避免 Windows 批次檔處理 UTF-8 中文時出錯。
import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const gameDir = join(dirname(fileURLToPath(import.meta.url)), '..');
const URL = 'http://localhost:5173/';

function openBrowser(url) {
  spawn('cmd', ['/c', 'start', '""', url], { detached: true, stdio: 'ignore' }).unref();
}

async function alreadyRunning() {
  try {
    const res = await fetch(URL, { signal: AbortSignal.timeout(1500) });
    const html = await res.text();
    return res.ok && html.includes('離職倒數');
  } catch {
    return false;
  }
}

console.log('');
console.log('=== 離職倒數 20 天 v0.7 ===');
console.log('');

if (!existsSync(join(gameDir, 'node_modules'))) {
  console.log('第一次執行，正在安裝套件，請稍等…');
  const install = spawnSync('npm', ['install'], { cwd: gameDir, stdio: 'inherit', shell: true });
  if (install.status !== 0) {
    console.log('');
    console.log('[錯誤] 套件安裝失敗，請把上面的訊息貼給開發者。');
    process.exit(1);
  }
}

if (await alreadyRunning()) {
  console.log('遊戲已經開著了，直接幫你打開瀏覽器。');
  console.log('這個視窗可以關掉。');
  openBrowser(URL);
  process.exit(0);
}

console.log('遊戲啟動中，瀏覽器會自動打開。');
console.log('玩完要關掉時，直接關閉這個視窗即可。');
console.log('');

const vite = spawn('npx', ['vite', '--open'], { cwd: gameDir, stdio: 'inherit', shell: true });
vite.on('exit', (code) => process.exit(code ?? 0));
