# 離職倒數 20 天

像素風卡牌 roguelike：工程師小穎遞出離職信，20 天內要把工作一張一張交給公司的 AI「小桓」，然後體面地離開。

▶ **線上玩：https://flycanfly6686.github.io/20-day-countdown/**

進度存在瀏覽器裡（換瀏覽器或清除瀏覽資料會不見）。

## 資料夾

| 路徑 | 內容 |
|---|---|
| `game/` | 20 天版（主線，Vite + React + TypeScript） |
| `game-5天版/` | 5 天版原型（已凍結） |
| `遊戲製作企劃.md` | 企劃書 |

## 開發

```bash
cd game
npm install
npm run dev     # 開發伺服器
npm test        # 測試
npm run build   # 建置網頁版到 dist/
npm run exe     # 打包 Windows 可攜版 exe
```

推到 `main` 後，GitHub Actions 會自動測試、建置並更新線上版。
