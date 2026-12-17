/** 驗收大亂鬥的自動玩家（平衡模擬用）：遠離敵人與子彈、偏向中央、順手撿經驗 */
import { applyFlashback, chooseUpgrade, createBrawl, H, step, W, type BrawlState, type BrawlStats, type UpgradeId } from './brawl';

const PRIORITY: UpgradeId[] = ['ship_mvp', 'tune_prompt', 'align_meeting', 'batch_process', 'handover_doc', 'seen_no_reply', 'automation', 'afternoon_tea', 'headphones', 'bathroom_break'];

export function botInput(s: BrawlState, skill: number) {
  let fx = (W / 2 - s.x) * 0.002;
  let fy = (H / 2 - s.y) * 0.002;
  for (const e of [...s.enemies, ...s.enemyBullets]) {
    const dx = s.x - e.x;
    const dy = s.y - e.y;
    const d2 = dx * dx + dy * dy + 1;
    if (d2 > 200 * 200) continue;
    fx += (dx / d2) * 120 * skill;
    fy += (dy / d2) * 120 * skill;
  }
  const g = s.gems[0];
  if (g) {
    fx += (g.x - s.x) * 0.001;
    fy += (g.y - s.y) * 0.001;
  }
  // 換算成方向：和以前「往目標點走、每格最多走 speed×dt」的移動量相同（模擬固定 1/30 秒一格）
  const tx = fx * 400;
  const ty = fy * 400;
  const d = Math.hypot(tx, ty);
  if (d <= 3) return { dx: 0, dy: 0 };
  const k = Math.min(1, d / ((s.stats.speed * s.speedMult) / 30)) / d;
  return { dx: tx * k, dy: ty * k };
}

/** 自動打一場，回傳結束時的狀態 */
export function botBrawl(stats: BrawlStats, seed: number, skill = 0.8): BrawlState {
  const s = createBrawl(stats, seed);
  const dt = 1 / 30;
  while (s.status === 'playing' && s.t < 400) {
    if (s.choices) chooseUpgrade(s, PRIORITY.find((p) => s.choices!.includes(p)) ?? s.choices[0]);
    if (s.flashbackPending) applyFlashback(s);
    step(s, botInput(s, skill), dt);
  }
  return s;
}
