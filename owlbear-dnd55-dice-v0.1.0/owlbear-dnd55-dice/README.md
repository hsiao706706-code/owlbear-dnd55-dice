# 梟雄骰子・Owlbear Rodeo D&D 5.5E

繁體中文 Owlbear Rodeo 擲骰擴充功能原型。

## 已包含
- D4、D6、D8、D10、D12、D20、D100 快速骰
- D20 一般／優勢／劣勢
- 檢定加值與自訂骰子公式（例如 `2d6+3`、`1d8+1d4+4`）
- 手動爆擊：公式中骰子數量加倍，固定加值保留一次
- 公開擲骰透過 Owlbear `OBR.broadcast` 發送給房間其他玩家
- 私人擲骰只在本機面板顯示
- 自訂公式收藏可新增、編輯、刪除，保存在目前瀏覽器

## 本機開發
需要 Node.js 18 或更新版本。專案使用 Owlbear Rodeo SDK 3.1.x。

```bash
npm install
npm run dev
```

開啟 Vite 顯示的網址測試介面。

## 安裝到 Owlbear Rodeo
Owlbear 擴充功能需要透過 HTTPS 公開託管 `dist/` 內容，並在個人資料的 Extensions 中加入 `manifest.json` 網址。

1. 執行 `npm install`
2. 執行 `npm run build`
3. 將 `dist/` 資料夾部署到 HTTPS 靜態網站主機
4. 編輯根目錄 `manifest.json`，將 `action.popover` 改成部署後的 `index.html` 完整 HTTPS 網址
5. 將更新後的 `manifest.json` 放在可公開讀取的位置
6. Owlbear Rodeo → Profile → Extensions → Add，貼上 manifest 網址
7. 建立／編輯房間並啟用「梟雄骰子」

## 注意
- 這是可執行的第一版原型，尚未部署成公開 HTTPS 擴充功能，因此目前不能直接在 Owlbear 房間安裝。
- 公開骰結果會同步到其他連線玩家；私人骰不會廣播。
- 自訂公式收藏使用瀏覽器 localStorage，因此不會自動同步到其他裝置或玩家。
- 本版以數字結果顯示為主，尚未實作 3D 物理骰動畫。
