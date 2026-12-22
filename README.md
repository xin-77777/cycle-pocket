# 月曆小管家 (Cycle Pocket)

免後端、隱私優先（Local-First）、離線可用的生理期記錄與週期預測 PWA 網頁應用程式。

## 線上使用

部署於 GitHub Pages：`https://xin-77777.github.io/cycle-pocket/`

## 核心特色

- **100% 本機隱私**：所有資料儲存於瀏覽器 `localStorage`（鍵值 `cycle_pocket_data_v1`），絕不上傳至任何伺服器。
- **零建置純前端**：採用 HTML5 + Tailwind CSS (CDN) + Vanilla JavaScript (ES6+) + Chart.js (CDN)。
- **離線優先 PWA**：完整支援 `manifest.json` 與 `service-worker.js`，所有資源皆採用相對路徑 `./`，可直接部署至 GitHub Pages 子路徑。
- **四大功能分頁**：
  - **首頁儀表板**：環形倒數計時器、階段與受孕機率顯示、今日一鍵經血量（0–5 滴）／心情／症狀快捷紀錄。
  - **互動式月曆**：區分已紀錄經期、預測經期、易孕期與排卵日，點擊日期彈出底部抽屜記錄基礎體溫 (°C) 與備註。
  - **數據分析圖表**：近 6 次週期長度趨勢圖（含平均線）與基礎體溫變化曲線圖。
  - **隱私與設定**：莫蘭迪粉淺色／午夜深色主題切換、週期預設值、隱蔽標題 `.ics` 行事曆匯出、JSON 備份還原、3 個月測試資料與不刪本機資料的無痛快取更新。
