/** 從普通表情的頭像，用程式畫出其他表情（改眉毛、眼睛、嘴巴的像素） */
type Sprite = string[];
export type Expression = 'angry' | 'smug' | 'shock';
export const EXPRESSIONS: Expression[] = ['angry', 'smug', 'shock'];

type Span = [number, number];
export interface FaceMap {
  eyeY: number;
  eyes: [Span, Span];
  mouthY: number;
  mouth: Span;
  /** 戴眼鏡：瞇眼、瞪眼時不動眼睛 */
  glasses?: boolean;
}

/** 每個角色臉上五官的位置（對照 sprites.ts 的 16×16 頭像） */
export const FACE_MAPS: Record<string, FaceMap> = {
  ying: { eyeY: 6, eyes: [[4, 5], [10, 11]], mouthY: 8, mouth: [7, 8] },
  wang: { eyeY: 6, eyes: [[5, 6], [9, 10]], mouthY: 9, mouth: [6, 9] },
  shufu: { eyeY: 6, eyes: [[5, 6], [9, 10]], mouthY: 8, mouth: [7, 9] },
  yage: { eyeY: 6, eyes: [[5, 5], [10, 10]], mouthY: 8, mouth: [5, 10] },
  jing: { eyeY: 6, eyes: [[4, 6], [9, 11]], mouthY: 8, mouth: [7, 8], glasses: true },
  yujia: { eyeY: 6, eyes: [[7, 8], [11, 12]], mouthY: 8, mouth: [8, 9] },
  fuli: { eyeY: 5, eyes: [[4, 5], [9, 10]], mouthY: 7, mouth: [6, 9], glasses: true },
};

export function makeExpression(base: Sprite, face: FaceMap, kind: Expression): Sprite {
  const g = base.map((r) => r.split(''));
  /** 只畫在皮膚上，不會蓋掉頭髮、眼鏡、輪廓 */
  const paint = (y: number, x: number, c: string) => {
    if (g[y]?.[x] === 's') g[y][x] = c;
  };
  const set = (y: number, x: number, c: string) => {
    if (g[y]?.[x] !== undefined) g[y][x] = c;
  };
  const { eyeY, eyes, mouthY, mouth } = face;
  const [left, right] = eyes;
  const mid = Math.floor((mouth[0] + mouth[1]) / 2);

  switch (kind) {
    case 'angry': {
      // 皺眉：八字往內壓（外側在上、內側往下靠近眼睛）
      for (let x = left[0] - 1; x < left[1]; x++) paint(eyeY - 2, x, 'k');
      paint(eyeY - 1, left[1], 'k');
      for (let x = right[0] + 1; x <= right[1] + 1; x++) paint(eyeY - 2, x, 'k');
      paint(eyeY - 1, right[0], 'k');
      // 嘴角往下
      for (let x = mouth[0]; x <= mouth[1]; x++) set(mouthY, x, 'k');
      paint(mouthY + 1, mouth[0] - 1, 'k');
      paint(mouthY + 1, mouth[1] + 1, 'k');
      break;
    }
    case 'smug': {
      // 眼睛瞇成一條線，一邊嘴角上揚
      for (const [a, b] of eyes)
        for (let x = a; x <= b; x++) {
          if (!face.glasses) set(eyeY, x, 's');
          paint(eyeY - 1, x, 'k');
        }
      for (let x = mouth[0]; x <= mouth[1]; x++) set(mouthY, x, 's');
      // 往右歪的嘴，右嘴角翹起來
      for (let x = Math.min(mouth[1], mouth[0] + 1); x <= mouth[1]; x++) set(mouthY, x, 'm');
      if (g[mouthY - 1]?.[mouth[1] + 1] === 's') g[mouthY - 1][mouth[1] + 1] = 'm';
      else paint(mouthY, mouth[1] + 1, 'm');
      break;
    }
    case 'shock': {
      // 眉毛挑高、眼睛冒出眼白、嘴巴張成一個洞
      for (const [a, b] of eyes) {
        for (let x = a; x <= b; x++) {
          const browY = g[eyeY - 3]?.[x] === 's' ? eyeY - 3 : eyeY - 2;
          paint(browY, x, 'k');
        }
        if (!face.glasses && b > a) set(eyeY, a, 'w');
      }
      for (let x = mouth[0]; x <= mouth[1]; x++) set(mouthY, x, 's');
      for (const x of mouth[1] > mouth[0] ? [mid, mid + 1] : [mid]) {
        set(mouthY, x, 'k');
        set(mouthY + 1, x, 'k');
      }
      break;
    }
  }
  return g.map((r) => r.join(''));
}

/** 產生 { wang_angry: [...], wang_smug: [...], ... } */
export function expressionAvatars(avatars: Record<string, Sprite>): Record<string, Sprite> {
  const out: Record<string, Sprite> = {};
  for (const [id, face] of Object.entries(FACE_MAPS)) {
    const base = avatars[id];
    if (!base) continue;
    for (const kind of EXPRESSIONS) out[`${id}_${kind}`] = makeExpression(base, face, kind);
  }
  return out;
}

/** 戰鬥中，工作卡上丟工作的人的表情：看這回合的意圖 */
export function issuerFace(intentType: string | undefined): Expression | undefined {
  switch (intentType) {
    case 'pressure':
    case 'rush':
    case 'persuade':
      return 'angry';
    case 'summon':
    case 'dump':
      return 'smug';
    default:
      return undefined;
  }
}
