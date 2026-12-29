# 台灣本產牛觀察站

記錄、查詢與追蹤台灣本產肉牛價格。網站使用 Express.js 提供 API，以 SQLite 儲存手動價格和歷史行情。

## 功能

- 查詢五種品項：週齡仔公牛(隻)、乳公架仔牛、肥育乳公牛、肥育肉用母牛、閹公牛。
- 依日期範圍檢視價格，並切換週、月、年彙整。
- 手動新增、編輯及刪除價格紀錄。
- 顯示來源歷史行情；歷史資料為唯讀，手動紀錄可編輯。

想從頭了解如何拆解需求、設計資料庫並實作網站，請參考[不靠 AI，自己打造本產牛價格網站](./IMPLEMENTATION_GUIDE.md)。

## 環境需求

- Git
- Node.js 22.13 以上版本（本專案使用 Node.js 內建的 `node:sqlite`；開發時以 Node.js 24.13.0 驗證）
- npm（隨 Node.js 一起安裝）

確認安裝版本：

```powershell
node --version
npm --version
```

## 從頭架設

### 1. 下載專案

```powershell
git clone https://github.com/axfengcu/webHW05B.git
Set-Location .\webHW05B\myexpress
```

### 2. 安裝套件

```powershell
npm ci
```

`package-lock.json` 會鎖定相依套件版本；不需要提交或手動複製 `node_modules`。

### 3. 建立並匯入歷史資料

```powershell
npm run import:history
```

匯入程式會讀取 `data\bk\taiwan_beef_prices.sqlite3`，將週、月、年歷史行情寫入正式資料庫。若資料庫尚不存在，程式會自動建立。

匯入具有冪等性，可重複執行；已存在的資料會略過，不會重複新增。歷史來源檔是隨專案提供的資料快照，**目前不會自動從官方網站更新**。

### 4. 啟動網站

```powershell
npm start
```

啟動後，在瀏覽器開啟：

```text
http://localhost:3000
```

按 `Ctrl+C` 可停止伺服器。

## 使用網站

1. 在「查詢品項」選擇牛隻品項。
2. 選擇「週」、「月」或「年」查看對應頻率的價格趨勢。
3. 如需縮小範圍，設定開始與結束日期，再按「套用篩選」。
4. 在「新增價格」填入日期、品項及價格；備註可留空，按「儲存紀錄」。
5. 手動紀錄可在列表中編輯或刪除；官方歷史紀錄為唯讀。

價格單位依品項而異：週齡仔公牛以「元／隻」計，其餘品項以「元／公斤」計。

## 資料庫與備份

- 預設資料庫：`data\cattle-prices.sqlite`。
- 資料庫和 SQLite 暫存檔已列入 `.gitignore`，不會推送到 Git。
- 歷史來源檔：`data\bk\taiwan_beef_prices.sqlite3`。它是初始化歷史資料所需的種子檔，請勿與正式資料庫混淆。
- 若要保留手動輸入的紀錄，請另外備份 `data\cattle-prices.sqlite`；重新匯入歷史資料不會取代它。

可用 `CATTLE_DB_PATH` 指定另一個資料庫位置。建議設定絕對路徑，並在同一個 PowerShell 視窗中執行匯入及啟動：

```powershell
$env:CATTLE_DB_PATH = 'D:\Data\cattle-prices.sqlite'
npm run import:history
npm start
```

## API 速查

以下 API 均由 Express 提供，品項名稱需使用網站提供的正式名稱。

| 方法 | 路徑 | 說明 |
| --- | --- | --- |
| `GET` | `/api/prices/items` | 取得品項及價格單位 |
| `GET` | `/api/prices?item=閹公牛&group=week` | 取得價格彙整 |
| `GET` | `/api/prices/records?item=閹公牛&group=week` | 取得該頻率的歷史及手動紀錄 |
| `POST` | `/api/prices` | 新增手動價格紀錄 |
| `PUT` | `/api/prices/:id` | 修改手動價格紀錄 |
| `DELETE` | `/api/prices/:id` | 刪除手動價格紀錄 |

查詢可加上 `from=YYYY-MM-DD` 和 `to=YYYY-MM-DD` 日期條件。`group` 可為 `week`、`month` 或 `year`。

新增資料的 JSON 範例：

```json
{
  "date": "2026-12-27",
  "item": "閹公牛",
  "price": 180,
  "note": "市場紀錄"
}
```

## 常見問題

### `node:sqlite` 無法載入

請確認使用 Node.js 22.13 以上版本：

```powershell
node --version
```

Node.js 顯示 SQLite 實驗性功能警告是目前執行環境的提示，不代表匯入失敗。

### `Port 3000 is already in use`

在 PowerShell 改用其他埠號：

```powershell
$env:PORT = '3100'
npm start
```

接著開啟 `http://localhost:3100`。

### 網站沒有歷史價格

確認 `data\bk\taiwan_beef_prices.sqlite3` 存在，再於 `myexpress` 目錄執行：

```powershell
npm run import:history
```

程式會輸出來源筆數、新增筆數及略過筆數。

## 專案結構

```text
myexpress/
  app.js                         Express 應用程式
  db/database.js                 SQLite 連線與資料表初始化
  data/bk/taiwan_beef_prices.sqlite3  歷史行情種子資料
  public/                        前端頁面、樣式及互動程式
  routes/prices.js               價格查詢及 CRUD API
  scripts/import-history.js      歷史資料匯入程式
```
