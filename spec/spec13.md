# 模擬購物車與訂單 WebMCP 開發規格書

草案 1.0，2026-12-19。依據 [spec12](spec12.md) 的路由隔離與 [spec5](spec5.md) §2。本篇為獨立選配實驗，僅在 `/ShopDemo` 擴充原專案排除的購物情境。

## 1. 範圍與資料

頁首、購物車、預覽與結果持續標示「模擬交易，不會付款或出貨」。使用本機固定商品、模擬點數及庫存。禁止真實金流、外部訂單、帳號、地址與個資蒐集。資料限本頁記憶體，重新載入恢復初始值。其他路由不得註冊購物工具。

驗收商品 A 單價 100 點、庫存 3，B 單價 250 點、庫存 2，C 單價 50 點、庫存 0。商品含字串 `productId`、`name` 與非負整數 `unitPoints`、`stock`。購物車含 `items`、`totalPoints`、`revision`。明細含商品 ID、數量、單價與小計，版本從 0 起，每次有效變更加一。

## 2. 工具契約

| 工具 | 輸入 | 成功結果 | 類型 |
| --- | --- | --- | --- |
| `get-products` | `{}` | `{ products }` 商品陣列 | 唯讀 |
| `get-product-stock` | productId | `{ productId, stock }` | 唯讀 |
| `get-cart` | `{}` | 購物車快照 | 唯讀 |
| `add-to-cart` | productId、quantity | 累加數量後的購物車 | 操作 |
| `update-cart-item` | productId、quantity | 指定新數量後的購物車 | 操作 |
| `remove-cart-item` | productId | 移除整項後的購物車 | 操作 |
| `prepare-order` | `{}` | `{ previewId, cart }` | 操作 |
| `confirm-order` | previewId | `{ orderId, totalPoints, status }` | 重要操作 |

每列輸入均為物件，列出欄位必填。ID 均為非空字串，quantity 為正整數。新增後合計不得超過庫存，更新與移除須已有明細。商品不存在或非法輸入回 `invalid_input`，超量回 `insufficient_stock`。點數由固定資料計算，不接受呼叫端提供單價或總額。

## 3. 預覽與確認

1. 空車預覽回 `empty_cart`。建立預覽時顯示明細、總點數與版本，不扣庫存。新預覽或購物車變更使舊預覽失效。
2. `confirm-order` 設 `consequentialHint: true`。驗證預覽後顯示該筆明細，等待使用者在頁面親自選擇「確認模擬訂單」或「取消」。工具不得代按或透過輸入略過確認。手動結帳走同一流程。
3. 同時只允許一個等待中的確認，重入回 `confirmation_pending`。拒絕或取消回 `aborted`。預覽過期回 `stale_preview`。提交前重新核對取消訊號、版本、明細與庫存。
4. 成功時一次完成扣庫存、清空購物車、更新版本與建立模擬訂單，status 固定為 `simulated`。同一已完成 previewId 再次送出時回傳原訂單，不重複扣庫存。失敗不得留下部分變更。

## 4. 驗收

- 加入 A 兩件及 B 一件共 450 點。A 改一件後為 350 點，移除 B 後為 100 點。另測 C 缺貨、數量 0、超量、未知 ID 及空車。
- 以 450 點購物車分別測試拒絕、取消及預覽後改量，均不得建立訂單。等待確認時再次呼叫只顯示一個確認介面。
- 確認原始 450 點訂單後，A、B 庫存各剩 1，購物車為空。重送相同預覽取得相同訂單編號。檢查無外部交易請求，重新整理後回復初始庫存。
