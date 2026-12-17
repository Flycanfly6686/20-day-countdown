/**
 * 產生 APP 圖示：小穎的「遺照」（黑白頭像＋黑色相框＋黑色緞帶）。
 * 輸出到 public/：icon.svg（分頁圖示）、apple-touch-icon.png（iPhone 加入主畫面）、
 * icon-192.png / icon-512.png（Android／網頁 App）。
 *
 * 重新產生：npx tsx scripts/make-icon.ts
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { AVATARS, PALETTE } from '../src/ui/sprites';

const N = 24; // 圖示的像素格數（24×24）
const BG = '#3d8a88'; // 遊戲主畫面的藍綠色
const FRAME = '#1d1d26';
const PHOTO_BG = '#a9aeb4'; // 照相館的灰底，比臉暗，臉才跳得出來
const SATIN = '#5a5a66'; // 緞帶的反光

/** 轉成黑白（遺照） */
function gray(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  // 拉高對比、整體提亮一點，小尺寸才看得清楚
  let y = 0.299 * r + 0.587 * g + 0.114 * b;
  y = Math.max(0, Math.min(255, (y - 128) * 1.25 + 140));
  const v = Math.round(y).toString(16).padStart(2, '0');
  return `#${v}${v}${v}`;
}

const grid: string[][] = Array.from({ length: N }, () => Array<string>(N).fill(BG));
const rect = (x0: number, y0: number, x1: number, y1: number, c: string) => {
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) grid[y][x] = c;
};

// 相框（黑框兩格寬，內緣一圈灰線）與相片
rect(1, 4, 22, 23, FRAME);
rect(2, 5, 21, 22, '#34343e');
rect(3, 6, 20, 21, PHOTO_BG);

// 小穎（黑白），放在相片裡，底部貼齊相框
const ying = AVATARS.ying_normal;
for (let y = 1; y < 16; y++) {
  for (let x = 0; x < 16; x++) {
    const ch = ying[y][x];
    if (ch === '.') continue;
    const gy = y + 6, gx = x + 4;
    if (gy >= 6 && gy <= 21 && gx >= 3 && gx <= 20) grid[gy][gx] = gray(PALETTE[ch]);
  }
}

// 相片上方兩角，斜斜繞過去的黑色緞帶
for (let y = 6; y <= 9; y++) {
  for (let x = 3; x <= 6; x++) {
    const d = x - 3 + (y - 6);
    if (d === 2 || d === 3) {
      grid[y][x] = FRAME;
      grid[y][N - 1 - x] = FRAME;
    }
  }
}

// 相框上緣正中間的黑色緞帶結（兩個圈＋中間的結＋往下垂的帶子）
const BOW = [
  '..kkk..kkk..',
  '.kSSSkkSSSk.',
  'kSSSSkkSSSSk',
  'kSSSkKKkSSSk',
  '.kkk.KK.kkk.',
  '....kk..kk..',
];
const BOW_COLOR: Record<string, string> = { k: FRAME, S: SATIN, K: '#2e2e38' };
BOW.forEach((row, dy) =>
  [...row].forEach((c, dx) => {
    if (c !== '.') grid[dy][6 + dx] = BOW_COLOR[c];
  }),
);

// ---------- 輸出 SVG ----------
let rects = '';
for (let y = 0; y < N; y++) {
  let x = 0;
  while (x < N) {
    const c = grid[y][x];
    let w = 1;
    while (x + w < N && grid[y][x + w] === c) w++;
    rects += `<rect x="${x}" y="${y}" width="${w}" height="1" fill="${c}"/>`;
    x += w;
  }
}
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${N} ${N}" shape-rendering="crispEdges">${rects}</svg>\n`;

// ---------- 輸出 PNG（最近鄰放大，保持像素感） ----------
const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(size: number): Buffer {
  const raw = Buffer.alloc((size * 3 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 3 + 1)] = 0; // filter: none
    for (let x = 0; x < size; x++) {
      const c = grid[Math.floor((y * N) / size)][Math.floor((x * N) / size)];
      const n = parseInt(c.slice(1), 16);
      const o = y * (size * 3 + 1) + 1 + x * 3;
      raw[o] = (n >> 16) & 255;
      raw[o + 1] = (n >> 8) & 255;
      raw[o + 2] = n & 255;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // 8-bit
  ihdr[9] = 2; // RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const out = new URL('../public/', import.meta.url);
mkdirSync(out, { recursive: true });
writeFileSync(new URL('icon.svg', out), svg);
// 尺寸取 24 的倍數，像素才不會一格寬一格窄
writeFileSync(new URL('apple-touch-icon.png', out), png(192)); // iPhone 會自己縮成 180
writeFileSync(new URL('icon-192.png', out), png(192));
writeFileSync(new URL('icon-512.png', out), png(512));
writeFileSync(new URL('favicon-48.png', out), png(48));
console.log('已輸出 public/icon.svg、apple-touch-icon.png、icon-192.png、icon-512.png、favicon-48.png');
