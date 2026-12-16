/** 驗收大亂鬥的難度模擬：不同交接 % 各跑多局 */
import { botBrawl } from '../src/brawl/bot';
import { xiaohuanStats } from '../src/brawl/brawl';

for (const skill of [0.6, 1]) {
  console.log(`\n=== 自動玩家技巧 ${skill} ===`);
  for (const h of [10, 30, 50, 70, 90]) {
    let wins = 0;
    let time = 0;
    const N = 30;
    for (let i = 0; i < N; i++) {
      const s = botBrawl(xiaohuanStats(h, { meetings: 0, articles: 0, approvals: 0 }), 1000 + i, skill);
      if (s.status === 'won') wins++;
      time += s.t;
    }
    console.log(`交接 ${h}%：勝率 ${((wins / N) * 100).toFixed(0)}%｜平均 ${(time / N).toFixed(0)} 秒`);
  }
}
