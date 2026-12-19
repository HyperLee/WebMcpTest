# iPhone 條件搜尋與智慧推薦開發規格書

草案 1.0，2026-12-19。適用於 `/News`，遵循 [spec5](spec5.md) §2。

## 1. 使用情境

使用者希望手機不超過 250 公克，符合條件時優先選續航最長的款式。提供可手動輸入的條件表單、搜尋清單、推薦理由及清除按鈕。兩種查詢都使用頁面內建的完整機型資料，不依賴目前比較表的勾選狀態，不改動畫面選擇。

## 2. 兩個唯讀工具

| 欄位 | 規則 |
| --- | --- |
| maxWeightGrams | 可選正整數，重量小於或等於此值，單位公克 |
| minTypicalUseHours | 可選正整數，一般使用時間至少達此時數，排除影片播放時數 |
| minStorageGb | 可選正整數，至少有一個可選容量大於或等於此值，單位 GB |

- `search-iphone-models` 另接受可選 `sortBy`（`weightGrams` 或 `typicalUseHours`）與 `sortOrder`（`asc` 或 `desc`），預設重量升冪。回傳 `{ models, count }`，models 為排序後的機型識別碼陣列，count 為陣列長度。
- `recommend-iphone-model` 另要求 `priority` 為 `battery`（一般續航降冪）或 `weight`（重量升冪）。回傳 `{ recommendedModel, reasons, alternatives }`，依序為首選識別碼或 null、非空繁中理由字串陣列、剩餘候選識別碼陣列。理由須列出實際數值、單位及排序依據。

所有條件取交集，缺少必要比較值的機型排除。排序同值依原表格順序，並列首位時說明同分。無符合者為成功結果，搜尋回空陣列與 0，推薦回 null、未符合的條件說明及空替代清單，不自動放寬門檻。

## 3. 驗收範例

```json
{
  "maxWeightGrams": 250,
  "minTypicalUseHours": 24,
  "priority": "battery"
}
```

- Pro 211 g、24 小時及 Pro Max 249 g、30 小時均通過。Duo 254 g 被排除。首選 `iphone-18-pro-max`，替代為 `iphone-18-pro`。
- 最大重量 249 仍包含 Pro Max，248 排除它。最大重量 210 查無結果。最低容量 512 可匹配三款。
- 搜尋傳入 `{}` 回三款，續航升冪時 Pro 與 Duo 同為 24 小時，Pro 在前。推薦缺少 priority、重量為字串或負數均拒絕。手動與工具輸入相同時結果一致。
