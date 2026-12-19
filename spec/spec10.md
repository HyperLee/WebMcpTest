# 多步驟 Agent 比較任務開發規格書

草案 1.0，2026-12-19。適用於 `/News`，依賴 [spec5](spec5.md)、[spec6](spec6.md)，診斷參考 [spec9](spec9.md)。

## 1. 任務與責任

> 找出續航最長和重量最輕的手機，只比較重量、一般續航和相機，隱藏相同規格，標示兩款的優勢，再說明差距。

由 Agent 規劃並依序執行既有工具。網站提供可讀取的狀態及驗收情境，不新增任意指令執行工具，也不要求網站串接模型。只要求文字分析時略過畫面操作。

## 2. 標準流程

| 步驟 | 工具與輸入 | 檢查點 |
| --- | --- | --- |
| 1 | 探索可用工具，呼叫 `compare-iphone-models`，傳入 `{}` | 取得全體原始規格 |
| 2 | `recommend-iphone-model` 分別以 `priority` 為 `battery` 及 `weight` 查詢 | 對照數值，首選依序為 Pro Max、Pro |
| 3 | `set-iphone18-comparison-view` 使用下方輸入 | 一次套用兩組完整選擇 |
| 4 | `highlight-iphone-differences` 傳入兩個 true | 只顯示差異並標出優勢 |
| 5 | `get-iphone-comparison-view` 與 `get-iphone-comparison-highlights` 各傳入 `{}` | 核對機型、勾選列、可見列及標示 |
| 6 | 依讀回結果回覆 | 分開說明資料結論及畫面是否完成 |

```json
{
  "models": ["iphone-18-pro", "iphone-18-pro-max"],
  "criteria": ["weightGrams", "typicalUseHours", "cameraSummary"]
}
```

## 3. 分支與驗收

- 依目前資料，Pro 輕 38 公克（249 − 211），Pro Max 一般續航多 6 小時（30 − 24）。相機依實際前後鏡頭資料判斷是否可見，不能直接評定優劣。
- 有額外條件時兩次推薦均帶入相同限制。兩次首選相同則去重並說明；無符合者保留原畫面。缺少必要操作工具時先回覆可確認的資料與限制。
- 取消或失敗即停止後續寫入，回報最後完成步驟。已完成的步驟保留，依 [spec7](spec7.md) 可逐次復原。讀回不符時指出差異，不覆蓋可能的使用者操作。
- 分別以受控工具序列與可用的真實 Agent 驗收，記錄呼叫順序、最終 DOM 與回覆。未執行的環境須明列。
