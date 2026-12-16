# 離職倒數 20 天 — 開發中

> 5 天版已凍結在 `../game-5天版/`（exe：`../離職倒數5天.exe`）。

## 執行

雙擊上一層的 `start.bat`，或：

```
npm install      # 第一次
npm run dev      # 開發伺服器 http://localhost:5173
npm test         # 單元測試（引擎＋像素圖檢查）
npm run sim      # 數值平衡模擬（AI 自動跑上千個迷你一週）
npm run build    # 打包到 dist/
```

## 結構

```
src/data/            卡牌、敵人資料（JSON，改數值只動這裡）
src/engine/          遊戲邏輯（純 TS，不依賴畫面）
  combat.ts          出牌、回合、敵人行動、限時回合
  ai.ts              AI 出牌邏輯（小桓的計畫、模擬代打）
  review.ts          審核式最終戰：計畫、幻覺、修正
  run.ts             迷你一週流程設定、結局判定
src/ui/              React 畫面
  sprites.ts         暫用像素圖（人物頭像、卡牌插圖），16×16 字元格
  CardView.tsx       卡面
  Hand.tsx           扇形手牌、拖曳出牌
  ReviewView.tsx     審核式最終戰畫面
  MainMenu.tsx       主畫面、存檔欄位
  save.ts            存檔（瀏覽器 localStorage，3 個欄位，自動存檔）
src/assets/fonts/    俐方體 11 號像素字型（授權見 OFL.txt）
scripts/simulate.ts  平衡模擬
```

## M0.5 流程

週一～週三各打一場 → 每場後選一張新牌＋交接會議（最多交 3 張）→ 週五審核小桓的計畫（4 回合內完成驗收）→ 結局
