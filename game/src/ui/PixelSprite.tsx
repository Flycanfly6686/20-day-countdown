import { memo, type JSX } from 'react';
import { PALETTE, type Sprite } from './sprites';

interface Props {
  sprite: Sprite;
  /** 每個像素的大小（px） */
  scale?: number;
  className?: string;
}

/** 把字元格子畫成 SVG，每一格一個方塊 */
export const PixelSprite = memo(function PixelSprite({ sprite, scale = 4, className }: Props) {
  const size = sprite.length;
  const rects: JSX.Element[] = [];
  sprite.forEach((row, y) => {
    // 同一列連續同色的像素合併成一個方塊
    let x = 0;
    while (x < row.length) {
      const ch = row[x];
      let w = 1;
      while (x + w < row.length && row[x + w] === ch) w++;
      if (ch !== '.') rects.push(<rect key={`${x}-${y}`} x={x} y={y} width={w} height={1} fill={PALETTE[ch]} />);
      x += w;
    }
  });
  return (
    <svg
      className={className}
      width={size * scale}
      height={size * scale}
      viewBox={`0 0 ${size} ${size}`}
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      {rects}
    </svg>
  );
});
