/**
 * 劇情場景的像素背景：用方塊拼出來（畫布 192×108，畫面上再放大）。
 * 之後可以換成 Aseprite 畫好的圖。
 */
export type BgId = 'desk' | 'pantry' | 'meeting' | 'boss' | 'night' | 'home';
export type Light = 'day' | 'evening' | 'night';

export interface PixelRect {
  x: number;
  y: number;
  w: number;
  h: number;
  c: string;
}

export const BG_W = 192;
export const BG_H = 108;
const WALL_H = 64;

const R = (x: number, y: number, w: number, h: number, c: string): PixelRect => ({ x, y, w, h, c });

const SKY: Record<Light, string> = { day: '#9fd3f5', evening: '#f5a35f', night: '#1d2a4a' };

function room(wall: string, floor: string, floorLine: string): PixelRect[] {
  const rects = [R(0, 0, BG_W, WALL_H, wall), R(0, WALL_H, BG_W, BG_H - WALL_H, floor)];
  for (let y = WALL_H + 6; y < BG_H; y += 9) rects.push(R(0, y, BG_W, 1, floorLine));
  rects.push(R(0, WALL_H - 2, BG_W, 2, '#5d6470'));
  return rects;
}

function windowAt(x: number, y: number, w: number, h: number, light: Light, city = false): PixelRect[] {
  const rects = [R(x - 2, y - 2, w + 4, h + 4, '#5d6470'), R(x, y, w, h, SKY[light])];
  if (city) {
    // 城市天際線
    const bld = light === 'night' ? '#2b3550' : '#7b8ba3';
    const lit = light === 'night' ? '#f2c230' : '#c9d6e6';
    let bx = x;
    const heights = [10, 18, 13, 22, 9, 16, 20, 12];
    heights.forEach((bh, i) => {
      const bw = 6 + (i % 3) * 2;
      if (bx + bw > x + w) return;
      rects.push(R(bx, y + h - bh, bw, bh, bld));
      for (let wy = y + h - bh + 2; wy < y + h - 2; wy += 4) rects.push(R(bx + 2, wy, 1, 1, lit));
      bx += bw + 1;
    });
  } else if (light === 'day') {
    rects.push(R(x + 4, y + 4, 8, 2, '#ffffff'), R(x + 6, y + 3, 4, 1, '#ffffff'));
  } else if (light === 'night') {
    rects.push(R(x + w - 8, y + 3, 3, 3, '#f5f0c8'));
  }
  rects.push(R(x + Math.floor(w / 2) - 1, y, 2, h, '#5d6470'), R(x, y + Math.floor(h / 2), w, 1, '#5d6470'));
  return rects;
}

function deskUnit(x: number, y: number, screen: string, chair = '#3b74c4'): PixelRect[] {
  return [
    // 隔板
    R(x - 2, y - 22, 44, 3, '#a3abb7'),
    // 螢幕
    R(x + 13, y - 16, 16, 12, '#2b2f36'),
    R(x + 14, y - 15, 14, 9, screen),
    R(x + 20, y - 4, 2, 4, '#2b2f36'),
    // 桌面與桌腳
    R(x, y, 42, 4, '#a87b4f'),
    R(x + 2, y + 4, 3, 14, '#6f4e37'),
    R(x + 37, y + 4, 3, 14, '#6f4e37'),
    // 鍵盤、杯子
    R(x + 13, y - 2, 14, 2, '#dddddd'),
    R(x + 33, y - 4, 4, 4, '#ffffff'),
    // 椅子
    R(x + 15, y + 6, 12, 10, chair),
    R(x + 20, y + 16, 2, 6, '#2b2f36'),
    R(x + 15, y + 22, 12, 2, '#2b2f36'),
  ];
}

function plant(x: number, y: number): PixelRect[] {
  return [
    R(x + 2, y, 3, 6, '#2f8f5b'),
    R(x, y + 2, 3, 4, '#5fb37a'),
    R(x + 5, y + 1, 3, 5, '#5fb37a'),
    R(x, y + 6, 8, 7, '#b5533c'),
  ];
}

function clock(x: number, y: number): PixelRect[] {
  return [R(x, y, 9, 9, '#2b2f36'), R(x + 1, y + 1, 7, 7, '#ffffff'), R(x + 4, y + 2, 1, 3, '#1d1d26'), R(x + 4, y + 4, 2, 1, '#1d1d26')];
}

function desk(light: Light): PixelRect[] {
  const screen = light === 'night' ? '#7fd1ff' : '#5fb3e8';
  return [
    ...room('#d9d4c7', '#8a8f98', '#7d828b'),
    ...windowAt(14, 10, 34, 26, light),
    ...windowAt(144, 10, 34, 26, light),
    ...clock(92, 8),
    // 牆上的公司標語
    R(66, 22, 60, 10, '#ffffff'),
    R(70, 26, 52, 2, '#3b74c4'),
    ...deskUnit(10, 66, screen),
    ...deskUnit(76, 66, screen, '#7d4fc4'),
    ...deskUnit(142, 66, screen),
    ...plant(60, 50),
  ];
}

function pantry(light: Light): PixelRect[] {
  return [
    ...room('#e6dccb', '#b9b2a6', '#aaa397'),
    ...windowAt(84, 10, 30, 24, light),
    // 流理台
    R(10, 50, 66, 4, '#8b8b8b'),
    R(10, 54, 66, 14, '#c9c2b4'),
    R(12, 56, 20, 10, '#b3ab9c'),
    R(36, 56, 20, 10, '#b3ab9c'),
    // 咖啡機
    R(16, 34, 14, 16, '#2b2f36'),
    R(18, 37, 10, 4, '#5d6470'),
    R(26, 44, 2, 2, '#c8402f'),
    // 微波爐
    R(40, 40, 20, 10, '#e8e8e8'),
    R(42, 42, 12, 6, '#2b2f36'),
    // 冰箱
    R(152, 18, 28, 50, '#eef2f5'),
    R(152, 40, 28, 1, '#a3abb7'),
    R(176, 26, 2, 8, '#a3abb7'),
    R(176, 46, 2, 10, '#a3abb7'),
    R(156, 22, 8, 6, '#f2c230'),
    // 飲水機
    R(126, 32, 12, 8, '#9cc3ef'),
    R(124, 40, 16, 28, '#d9d9d9'),
    // 小圓桌
    R(84, 80, 44, 4, '#a87b4f'),
    R(104, 84, 4, 16, '#6f4e37'),
    R(96, 100, 20, 2, '#6f4e37'),
    // 牆上海報
    R(124, 10, 18, 16, '#ffffff'),
    R(127, 13, 12, 2, '#c8402f'),
    R(127, 18, 12, 1, '#5d6470'),
    R(127, 21, 8, 1, '#5d6470'),
  ];
}

function meeting(light: Light): PixelRect[] {
  return [
    ...room('#cfd6de', '#6f7682', '#656b77'),
    ...windowAt(150, 10, 30, 30, light),
    // 白板
    R(30, 10, 80, 40, '#5d6470'),
    R(32, 12, 76, 36, '#fbfbfb'),
    R(36, 16, 30, 2, '#3b74c4'),
    R(36, 22, 50, 1, '#5d6470'),
    R(36, 26, 40, 1, '#5d6470'),
    R(36, 32, 24, 2, '#c8402f'),
    R(36, 38, 56, 1, '#5d6470'),
    R(70, 50, 30, 2, '#5d6470'),
    // 投影螢幕
    R(116, 14, 26, 18, '#2b2f36'),
    R(118, 16, 22, 14, '#5fb3e8'),
    // 椅背
    ...[24, 54, 84, 114, 144].map((cx) => R(cx, 62, 18, 12, '#2b2f36')),
    // 長桌
    R(14, 74, 164, 8, '#7a5a3c'),
    R(14, 82, 164, 3, '#5a3b24'),
    // 桌上筆電與文件
    R(40, 70, 16, 4, '#a3abb7'),
    R(100, 71, 12, 3, '#ffffff'),
    R(140, 70, 16, 4, '#a3abb7'),
  ];
}

function boss(light: Light): PixelRect[] {
  return [
    ...room('#c9b79c', '#6b4a32', '#5d4029'),
    ...windowAt(60, 6, 90, 46, light, true),
    // 書櫃
    R(8, 10, 40, 54, '#5a3b24'),
    ...[14, 28, 42].flatMap((sy) => [
      R(10, sy + 8, 36, 2, '#3e2818'),
      R(12, sy, 4, 8, '#c8402f'),
      R(17, sy + 1, 3, 7, '#3b74c4'),
      R(21, sy, 5, 8, '#f2c230'),
      R(28, sy + 2, 4, 6, '#2f8f5b'),
      R(34, sy, 3, 8, '#e8e8e8'),
    ]),
    // 獎盃
    R(162, 30, 8, 6, '#f2c230'),
    R(165, 36, 2, 4, '#f2c230'),
    R(162, 40, 8, 2, '#b58a1a'),
    R(158, 42, 16, 22, '#5a3b24'),
    // 牆上「願景」框
    R(158, 8, 26, 16, '#f2c230'),
    R(160, 10, 22, 12, '#ffffff'),
    R(163, 14, 16, 2, '#c8402f'),
    // 大辦公桌
    R(54, 72, 92, 6, '#5a3b24'),
    R(58, 78, 84, 20, '#3e2818'),
    R(96, 66, 14, 6, '#2b2f36'),
    R(64, 68, 10, 4, '#ffffff'),
    ...plant(176, 52),
  ];
}

function home(light: Light): PixelRect[] {
  return [
    ...room('#e9dcc9', '#b07d4f', '#9c6c42'),
    ...windowAt(120, 10, 40, 30, light),
    // 窗簾
    R(114, 6, 6, 40, '#c3a6ef'),
    R(160, 6, 6, 40, '#c3a6ef'),
    // 沙發
    R(14, 60, 74, 10, '#c0504d'),
    R(14, 70, 74, 14, '#a8403d'),
    R(10, 62, 6, 22, '#a8403d'),
    R(86, 62, 6, 22, '#a8403d'),
    // 抱枕
    R(22, 62, 12, 8, '#f2c230'),
    // 電視櫃
    R(120, 56, 52, 4, '#2b2f36'),
    R(124, 60, 44, 12, '#6f4e37'),
    // 立燈
    R(100, 30, 10, 8, '#fff1c2'),
    R(104, 38, 2, 34, '#5d6470'),
    R(100, 72, 10, 2, '#5d6470'),
    // 地毯
    R(20, 88, 90, 10, '#7d4fc4'),
    R(24, 90, 82, 6, '#8e6fa8'),
  ];
}

const BUILDERS: Record<BgId, (light: Light) => PixelRect[]> = {
  desk,
  pantry,
  meeting,
  boss,
  night: () => desk('night'),
  home,
};

export function bgRects(id: BgId, light: Light): PixelRect[] {
  return BUILDERS[id](id === 'night' ? 'night' : light);
}

/** 天花板的燈（最後一天熄燈用） */
export function lampRects(): PixelRect[] {
  return [0, 1, 2, 3, 4].map((i) => R(12 + i * 38, 1, 24, 3, '#fff8d0'));
}

export const BG_NAMES: Record<BgId, string> = {
  desk: '開放式辦公區',
  pantry: '茶水間',
  meeting: '會議室',
  boss: '王老大辦公室',
  night: '深夜的辦公室',
  home: '小穎家',
};
