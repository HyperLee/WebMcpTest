# WebMCP 註冊與輸出契約相容性升級

版本 1.0，2026-12-19。適用於 .NET 11 Razor Pages 的 `/News`。

## 1. 適用範圍

以 [2026-12-18 社群草案 §4](https://webmachinelearning.github.io/webmcp/#api) 與 [Chrome 2026-12-14 更新紀錄](https://developer.chrome.com/docs/ai/webmcp/updates) 為依據。草案仍可能變動。此版取代 [spec1](spec1.md) §6、§9.3、[spec2](spec2.md) §4–5、[spec3](spec3.md) §3 及驗收條件中關於單一註冊或執行介面、略過輸出 Schema 及工具總數的規定。既有名稱、輸入、回傳值、取消、驗證與比較畫面行為維持不變。

## 2. 介面選擇

1. 先初始化手動篩選。若可呼叫 `window.toolManager.registerTool`，傳入頂層 `name`、`execute`，其餘的 `title`、`description`、`inputSchema`、`outputSchema` 和 `annotations` 放在 `naturalLanguageProperties`，供瀏覽器 agent 探索。
2. 僅在上述方法不可用時採 `document.modelContext.registerTool`，各屬性同層。兩者皆不可用時保留手動操作。每項工具只嘗試一次，失敗記錄名稱與錯誤，不跨介面重試，不阻擋其餘工具。
3. Razor 內嵌資料可立即讀取，無須等待額外請求或呼叫 `waitForToolsUntil()`。保留註冊 Promise 的例外處理。
4. 驗收時以 `document.modelContext.getTools()` 取得工具原件。優先用 `tool.execute(input, options)`，不可用時用 `document.modelContext.executeTool(tool, input, options)`。不因執行失敗而重試。輸入為物件，回傳字串才解析 JSON。

## 3. 輸出 Schema

每項工具回傳物件須符合成功或錯誤其中一種結構。成功欄位皆必填，以下沿用前三份規格的欄位型別與順序。

| 工具 | 成功欄位 |
| --- | --- |
| `get-iphone18-pro-overview` | type、model、announcementDate、lastVerifiedDate、summary、highlights、release、models、officialLinks |
| `get-iphone-duo-overview` | 同上，省略 model，models 僅含 Duo |
| `compare-iphone18-pro-models` | type、criteria、models、officialLinks |
| `compare-iphone-models` | type、criteria、models、sharedFeatures、officialLinks |
| `get-iphone-comparison-view`、`set-iphone18-comparison-view`、`update-iphone-comparison-view` | models、criteria，皆為非空、不重複的識別碼陣列 |

Pro 機型直接提供尺寸、解析度及兩種播放時間，Duo 在 `displays` 依序提供 inner、outer。錯誤結構為 `{ error: { code, message } }`，代碼依工具涵蓋 invalid_input、invalid_model、aborted 或 execution_failed。若宿主提前拒絕輸入或呼叫端取消，Promise rejection 不屬於回傳物件。

## 4. 驗收

- Chrome 159 啟用 WebMCP、僅草案介面、兩介面並存三種環境各發現七個工具，五個唯讀、兩個操作。並存時僅草案介面收到註冊。首頁及 Privacy 無本頁工具。
- 逐一核對輸入與輸出 Schema、成功結果、錯誤物件及取消行為。Pro 單機、Duo 雙螢幕與混合比較皆須符合 Schema。缺少必要欄位或回傳錯誤型別應驗證失敗。
- 驗證手動選擇、完整設定、局部更新、讀取與重設同步。衝突與套用前取消均保留原狀。
- 模擬單項註冊拒絕時其餘六項仍成功。沒有 WebMCP 時可手動篩選，停用 JavaScript 時仍顯示完整比較表。記錄原生與模擬結果，避免混淆瀏覽器支援程度。
