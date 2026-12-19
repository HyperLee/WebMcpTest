# iPhone 比較表差異與優勢標示開發規格書

草案 1.0，2026-12-19。適用於 `/News`，以 [spec3](spec3.md) 和 [spec4](spec4.md) 為基礎。

## 1. 目標與後續規格

使用者勾選機型與規格後，可隱藏相同項目、找出最輕或續航最長的機型，並隨時恢復原本的選擇。

| 規格 | 預計交付 |
| --- | --- |
| 本篇 | 差異篩選、優勢標示與讀取 |
| [spec6](spec6.md) | 條件搜尋與智慧推薦 |
| [spec7](spec7.md) | 復原、重做與歷史 |
| [spec8](spec8.md) | WebMCP 測試控制台 |
| [spec9](spec9.md) | 執行紀錄與統計 |
| [spec10](spec10.md) | 多步驟 Agent 情境 |
| [spec11](spec11.md) | 自動化與契約測試 |
| [spec12](spec12.md) | 多頁整合、匯出與分享 |
| [spec13](spec13.md) | 獨立的模擬購物實驗 |

## 2. 共通契約（spec5 至 spec13）

- 沿用 [spec4](spec4.md) 的介面優先序、單次註冊、探索、執行與取消規則。七項工具為原始基準，各階段依已開發功能與當頁清單驗收。保留原工具名稱及回傳結構。
- 新工具均提供繁中標題與說明、inputSchema、outputSchema。輸入為封閉物件，拒絕額外欄位、錯誤型別與無效識別碼。Schema 及 callback 均驗證，跨欄位限制至少由 callback 驗證。機型與規格沿用 [spec2](spec2.md) 的識別碼。
- 成功物件所列欄位除明示可省略者外皆必填。失敗沿用 `{ error: { code, message } }`，使用 `invalid_input`、`aborted`、`execution_failed` 或各篇新增代碼，訊息使用繁中。宿主拒絕另記。套用前取消或驗證失敗不得部分更新。
- 查詢用 `readOnlyHint: true`，操作用 `false`。除另有規定，`consequentialHint`、`untrustedContentHint` 均為 `false`。不持久化使用者狀態，不呼叫外部服務。

## 3. 操作與資料規則

在比較表加入「只顯示差異」「標示優勢」兩個預設關閉的核取方塊。改動機型或規格後即時計算。既有三個畫面工具的 `criteria` 仍代表勾選項目，允許暫時隱藏已勾選的列。此處修訂 spec3 對「顯示」的定義。完整重設會關閉兩個開關。

1. 僅比較已選機型的原始欄位。陣列型容量與外觀按集合比較，相機合併前後鏡頭，Duo 的螢幕與播放資料保留內外螢幕標籤。共同特色視為相同。缺值與有值視為不同。
2. 差異模式隱藏全部相同的列。只有一款時保留已選列並提示需至少兩款。多款無差異時顯示空結果提示與關閉篩選按鈕，保留選項。
3. 僅在可見列標示 `weightGrams` 最小值與 `typicalUseHours` 最大值。至少兩款、數值齊全且有差距才標示，並列最佳全部標示。以文字「最輕」「續航最長」搭配色彩，透過既有即時狀態區播報可見列數。

## 4. 工具與驗收

- 操作 `highlight-iphone-differences` 接受兩個必填布林值 `differencesOnly`、`highlightBest`。規格選擇交由既有畫面工具處理。
- 唯讀 `get-iphone-comparison-highlights` 接受 `{}`。兩者均回傳兩個開關、`visibleCriteria`（依表格順序的字串陣列，可空）及 `highlights`（每項含字串 `criterion`、`model` 與 `label` 的陣列，可空）。

以目前固定資料選三款的重量、一般續航與晶片，開啟兩項後只見重量與一般續航，Pro 標「最輕」、Pro Max 標「續航最長」。移除 Pro Max 後兩款均為 24 小時，續航列隱藏。關閉差異模式後恢復三列。逐步核對手動操作、工具讀回與 DOM，另測單款、全相同、重設及取消。
