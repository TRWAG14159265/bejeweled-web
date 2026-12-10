# BEJEWELED — 寶石迷陣（iPhone 觸控網頁版）

專為 **iPhone Safari 觸控** 與 **GitHub Pages** 設計的純前端經典三消遊戲，無需任何後端伺服器或建置工具。

## 特色功能
- **流暢觸控手勢**：支援手指直接滑動交換相鄰寶石，也支援點擊兩顆寶石交換，並鎖定畫面防止 Safari 誤捲動。
- **7 種獨特切割寶石**：每種寶石都有不同顏色與幾何切面造型，辨識度高。
- **經典特殊寶石與連鎖反應**：
  - **4 連消 → 🔥 烈焰寶石**：消除時引爆周圍 3×3 範圍。
  - **L / T 型消除 → ⭐ 星辰寶石**：消除時發射十字雷射清除整行與整列。
  - **5 連消 → 🌈 超立方體**：與任意寶石交換即可消滅全場所有同色寶石（兩顆超立方體互換直接清場）。
- **雙模式遊玩**：
  - **經典模式**：無時間壓力、過關升級制。
  - **60 秒競速**：限時衝高分，死局會自動洗牌不中斷節奏。
- **獨立音樂與音效開關**：
  - 右上角提供獨立的 **🎵 背景音樂** 與 **🔊 音效** 開關（設定自動記憶）。
  - 平時播放輕鬆療癒的寶石氛圍音樂，在 **60 秒競速模式剩下最後 10 秒** 時，會自動切換成緊湊刺激的倒數加速配樂與紅橘警戒邊框！
- **PWA 支援**：加入 iPhone 主畫面後可全螢幕啟動，像原生 App 一樣遊玩。

## 放上 GitHub Pages 並在 iPhone 上遊玩的步驟

1. 登入 [GitHub](https://github.com/)，點右上角 **+** → **New repository**。
2. 輸入專案名稱（例如 `bejeweled-web`），設為 **Public**，點 **Create repository**。
3. 點 **uploading an existing file**，把這個資料夾內所有檔案（`index.html`、`style.css`、`audio.js`、`game.js`、`manifest.webmanifest`、`icon.svg`、`README.md`）全部拖曳上傳，再點 **Commit changes**。
4. 進入該專案的 **Settings** → 左側選單 **Pages**：
   - **Source** 選 `Deploy from a branch`
   - **Branch** 選 `main`、資料夾選 `/ (root)`，點 **Save**。
5. 等待約 1～2 分鐘，頁面會顯示你的專屬網址：
   `https://<你的GitHub帳號>.github.io/bejeweled-web/`
6. 用 **iPhone 的 Safari** 打開這個網址 → 點底部 **分享按鈕** → 選 **「加入主畫面」**，之後點桌面圖示就能全螢幕直接玩！
