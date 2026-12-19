# WebMcpTest

WebMcpTest 是一個以 ASP.NET Core Razor Pages 與 .NET 11 建立的 WebMCP 示範專案。專案目前以 **/News** 頁面呈現固定的 iPhone 18 Pro 系列與 iPhone Duo 新聞及規格，並提供十四個 WebMCP 工具，包含六個資料查詢、三個畫面讀取與五個畫面操作工具。

本專案的重點不是建立後端 MCP server，而是示範「網頁本身如何提供可被 agent 呼叫的工具」：

- 依瀏覽器能力選擇 **window.toolManager** 或 **document.modelContext** 註冊工具。
- 由頁面專用 JavaScript 註冊 WebMCP tools。
- 查詢工具讀取頁面的固定 JSON，畫面工具更新目前比較表的顯示選擇。
- 支援 JavaScript 的瀏覽器可用核取方塊手動篩選。停用 JavaScript 時，頁面提供完整比較表。

## 專案目標

**/News** 是一個單頁新聞摘要，內容聚焦：

- iPhone 18 Pro、iPhone 18 Pro Max 與 iPhone Duo 的主要亮點。
- 三款機型的尺寸、顯示器、重量、容量、續航、相機、晶片與外觀比較。
- Apple 官方發表、預購與供貨時程。
- Apple 新聞稿、產品頁、技術規格與 WebMCP 官方規格連結。

新聞資料是固定且集中管理的示範資料，不會在頁面載入時抓取外部網站。頁面與 WebMCP tool 共用同一份資料來源，避免畫面顯示內容與 agent 取得的資料不一致。

## 快速開始

### 環境需求

- .NET 11 SDK
- 支援 HTTPS 的瀏覽器
- 本機 Chrome 可在 `chrome://flags/#enable-webmcp-testing` 選 Enabled 後重新啟動，詳見 [Chrome 官方指南](https://developer.chrome.com/docs/ai/webmcp)。僅開啟 HTTPS 不保證瀏覽器已啟用 WebMCP。

### 還原、建置與啟動

在儲存庫根目錄執行（macOS zsh 或 PowerShell）

```sh
dotnet restore WebMcpTest/WebMcpTest.csproj
dotnet build WebMcpTest/WebMcpTest.csproj --no-restore
dotnet run --project WebMcpTest/WebMcpTest.csproj --launch-profile https
```

HTTPS 啟動後可使用：

- 首頁：<https://localhost:7020/>
- News 頁面：<https://localhost:7020/News>
- Privacy 頁面：<https://localhost:7020/Privacy>

HTTP 開發網址為 <http://localhost:5133/>。專案啟用 HTTPS 重新導向。WebMCP 需要安全環境，可用 `window.isSecureContext` 檢查。若本機瀏覽器尚未信任開發憑證，可依 .NET SDK 的環境設定使用 **dotnet dev-certs https --trust**。

## 頁面與資料架構

目前的資料流如下：

```text
NewsContent.Article     → SerializedArticle    → #news-data
NewsContent.DuoArticle  → SerializedDuoArticle → #duo-news-data
                              ↓
News.cshtml 以 application/json 嵌入兩份 camelCase JSON
                              ↓
wwwroot/js/news-webmcp.js
  ├─ 初始化比較表、條件搜尋與智慧推薦
  └─ 有 WebMCP 註冊能力時
     ├─ 比較表初始化成功後註冊八個畫面工具
     └─ 讀取兩份 JSON 並註冊六個資料查詢工具
```

[News PageModel](WebMcpTest/Pages/News.cshtml.cs) 提供固定新聞資料。[News Razor Page](WebMcpTest/Pages/News.cshtml) 使用同一份資料產生 HTML、嵌入 JSON 並載入頁面專用腳本。

## WebMCP 整合

### WebMCP 的角色

WebMCP 讓支援的 AI agent 以結構化方式呼叫網頁提供的功能。這個專案使用瀏覽器原生 API，不新增 npm 套件、伺服器端 MCP endpoint、資料庫或外部新聞 API。

查詢工具讀取固定新聞資料。畫面工具的作用範圍限於當前比較表、核取方塊與狀態訊息。以下操作均不開放給工具。

- 導覽到其他頁面。
- 執行購買、登入、下單或資料寫入。
- 呼叫 Apple 網站或其他外部 API。
- 讀取 Cookie、瀏覽紀錄、個人資料或裝置資訊。
- 接受使用者提供的 URL 作為程式碼或請求目的地。

### 瀏覽器與草案相容性

依 [2026-12-18 WebMCP 社群草案 §4](https://webmachinelearning.github.io/webmcp/#api) 與 [Chrome API 更新紀錄](https://developer.chrome.com/docs/ai/webmcp/updates) 整理。草案仍在變動，程式以方法是否可用選擇介面。

| 行為 | 12 月草案 | Chrome 159 啟用 WebMCP |
| --- | --- | --- |
| 註冊 | `window.toolManager.registerTool()` | `document.modelContext.registerTool()` |
| 工具定義 | 頂層保留 name、execute，描述、標題、兩份 Schema 與 annotations 放入 naturalLanguageProperties | 全部屬性同層 |
| 探索 | `document.modelContext.getTools()` | 同左 |
| 執行 | `tool.execute(input, options)` | `document.modelContext.executeTool(tool, input, options)` |

優先使用草案介面，方法不存在才使用 Chrome 159 介面。兩者並存時只註冊一次。每次執行也只選一種方式，失敗時不重試。頁面讀取內嵌 JSON 後立即發出註冊請求，無須使用 `waitForToolsUntil()` 等待額外載入。

### Tool 清單

| Tool name | 用途 | 輸入 | 回傳類型 | Annotation |
| --- | --- | --- | --- | --- |
| **get-iphone18-pro-overview** | 取得 iPhone 18 Pro 系列新聞摘要與機型資料 | 可選的 **model** | **iphone18-pro-overview** | **readOnlyHint: true**、**untrustedContentHint: false**、**consequentialHint: false** |
| **compare-iphone18-pro-models** | 取得兩款機型的比較資料 | 空物件 **{}** | **iphone18-pro-comparison** | **readOnlyHint: true**、**untrustedContentHint: false**、**consequentialHint: false** |
| **get-iphone-duo-overview** | 查詢 Duo 摘要、台灣上市資訊與雙螢幕規格 | 空物件 **{}** | **iphone-duo-overview** | **readOnlyHint: true** |
| **compare-iphone-models** | 查詢三款或指定機型的規格比較 | 可選的 **models** 陣列 | **iphone-comparison** | **readOnlyHint: true** |
| **search-iphone-models** | 搜尋符合條件的機型 | 可選門檻、`sortBy`、`sortOrder` | `{ models, count }` | **readOnlyHint: true** |
| **recommend-iphone-model** | 按續航或重量推薦 | 可選門檻、必填 `priority` | `{ recommendedModel, reasons, alternatives }` | **readOnlyHint: true** |
| **set-iphone18-comparison-view** | 設定比較表勾選的機型與規格 | 可選的 **models**、**criteria** 陣列 | **{ models, criteria }** | **readOnlyHint: false**、**untrustedContentHint: false**、**consequentialHint: false** |
| **get-iphone-comparison-view** | 讀取比較表目前勾選的機型與規格 | 空物件 **{}** | **{ models, criteria }** | **readOnlyHint: true**、**untrustedContentHint: false**、**consequentialHint: false** |
| **update-iphone-comparison-view** | 局部新增或移除比較表上的機型與規格 | **addModels**、**removeModels**、**addCriteria**、**removeCriteria** 至少一欄 | **{ models, criteria }** | **readOnlyHint: false**、**untrustedContentHint: false**、**consequentialHint: false** |
| **highlight-iphone-differences** | 設定差異篩選與優勢標示 | **differencesOnly**、**highlightBest** 兩個必填布林值 | **{ differencesOnly, highlightBest, visibleCriteria, highlights }** | **readOnlyHint: false** |
| **get-iphone-comparison-highlights** | 讀取可見規格與優勢 | 空物件 **{}** | **{ differencesOnly, highlightBest, visibleCriteria, highlights }** | **readOnlyHint: true** |
| **undo-comparison-view** | 復原最近一次變更 | 空物件 **{}** | `{ current, undoCount, redoCount }` | **readOnlyHint: false** |
| **redo-comparison-view** | 重做最近復原的操作 | 空物件 **{}** | `{ current, undoCount, redoCount }` | **readOnlyHint: false** |
| **get-comparison-history** | 讀取比較畫面歷史 | 空物件 **{}** | `{ current, undoCount, redoCount, undo, redo }` | **readOnlyHint: true** |

所有工具皆設定 `untrustedContentHint: false` 及 `consequentialHint: false`。每個工具獨立註冊。註冊失敗會記錄工具名稱及錯誤，手動篩選仍可使用。

### 輸出 Schema

Chrome 159 支援選用的 `outputSchema`。草案要求提供 `naturalLanguageProperties` 時同時提供輸入與輸出 Schema，才能完整描述給瀏覽器 agent 使用的工具。本頁十四個工具都宣告輸出 Schema，透過 `oneOf` 區分成功結果與 `{ error: { code, message } }`。詳細欄位見 [相容性規格 §3](spec/spec4.md#3-輸出-schema) 與 [差異及優勢工具規格](spec/spec5.md)。

- 兩個摘要工具回傳公告、核對日期、摘要、亮點、時程、機型及連結。Pro 摘要另有 `model`。
- 兩個比較查詢回傳規格順序、機型與連結。跨系列比較另有 `sharedFeatures`。Pro 的顯示及播放欄位在機型上，Duo 則在 `displays` 的兩筆資料內。
- 三個選擇工具共用 `{ models, criteria }`，兩者皆為非空、無重複值的識別碼陣列。

Schema 供呼叫端驗證結果，瀏覽器未必會自動驗證。下面的 JSON 只示意欄位，陣列內容已省略。

### get-iphone18-pro-overview

用途是取得固定的官方新聞摘要。輸入 Schema 只允許一個可選欄位：

```json
{
  "type": "object",
  "properties": {
    "model": {
      "type": "string",
      "enum": ["all", "iphone-18-pro", "iphone-18-pro-max"]
    }
  },
  "additionalProperties": false
}
```

行為規則：

- 不傳 **model** 時視為 **all**。
- **all** 回傳兩款機型。
- **iphone-18-pro** 只回傳 iPhone 18 Pro。
- **iphone-18-pro-max** 只回傳 iPhone 18 Pro Max。
- Schema 與 **execute** 都會拒絕未定義欄位。

回傳資料的主要形狀如下：

```json
{
  "type": "iphone18-pro-overview",
  "announcementDate": "2026-09-09",
  "lastVerifiedDate": "2026-09-10",
  "model": "all",
  "summary": "Apple 發表 iPhone 18 Pro 與 iPhone 18 Pro Max。",
  "highlights": [],
  "release": {
    "preorderStart": "2026-09-12T05:00:00-07:00",
    "preorderDisplay": "2026/09/12 05:00 PT",
    "availabilityStart": "2026-09-18",
    "timezoneNote": "實際供貨日期與服務內容可能依國家或地區不同；時程以 Apple 美國官方資料為準。"
  },
  "models": [],
  "officialLinks": []
}
```

**highlights**、**models** 與 **officialLinks** 都是結構化陣列，不會把可被誤解為系統指令的自然語言內容當成 tool 指令傳遞。

### compare-iphone18-pro-models

用途是回傳兩款機型的固定比較資料。輸入 Schema 明確禁止未定義欄位：

```json
{
  "type": "object",
  "properties": {},
  "additionalProperties": false
}
```

回傳資料包含比較欄位順序、兩款機型資料與官方連結：

```json
{
  "type": "iphone18-pro-comparison",
  "criteria": [
    "displaySizeInches",
    "displayResolution",
    "weightGrams",
    "storageOptionsGb",
    "typicalUseHours",
    "videoPlaybackHours",
    "streamedVideoPlaybackHours",
    "cameraSummary",
    "chip",
    "finishes"
  ],
  "models": [],
  "officialLinks": []
}
```

正常呼叫方式是傳入 **{}**；傳入額外欄位會被拒絕。

### iPhone Duo 與三款比較查詢

`get-iphone-duo-overview` 接受 `{}`。`compare-iphone-models` 的 `{}` 會回傳三款，亦可指定 `{ models: ["iphone-duo", "iphone-18-pro"] }`，結果依表格順序排列。Duo 的 `displays` 提供 `inner`、`outer` 各自的尺寸、解析度、影片播放與串流播放數值。兩個工具都不改變比較畫面。

### 條件搜尋與智慧推薦

在 **/News** 輸入最大重量 250 公克、最低一般續航 24 小時，保留預設排序與推薦條件，按「搜尋並推薦」。清單依重量列出 Pro（211 公克）與 Pro Max（249 公克）。Pro Max 一般續航達 30 小時，因此為首選，Pro 為替代機型。「清除」會還原表單並移除結果。查詢與清除都不會改動比較表。

兩個工具都從完整資料篩選，選填的門檻須為正整數，且同時符合。重量上限 `maxWeightGrams`（公克）與一般續航下限 `minTypicalUseHours`（小時）均含邊界。容量下限 `minStorageGb`（GB）只需有一種容量達標。

- `search-iphone-models` 的 `sortBy` 可選 `weightGrams`（預設）或 `typicalUseHours`，`sortOrder` 可選 `asc`（預設）或 `desc`。傳入 `{}` 會列出全部機型。
- `recommend-iphone-model` 的 `priority` 必填，`battery` 優先一般續航最長，`weight` 優先最輕。同分保留表格順序。若最大重量填 210 公克，搜尋回傳 `{ models: [], count: 0 }`，推薦回傳 `recommendedModel: null`、未符合的理由與空的 `alternatives`。

### set-iphone18-comparison-view

在「機型」和「規格」下勾選要顯示的項目，每組至少保留一項。按「顯示完整規格」或重新整理頁面，即可恢復三款機型與全部規格。顯示選擇只存在當前頁面。新聞與規格查詢工具的回傳範圍獨立於畫面選擇。

每次呼叫會設定整張比較表。省略的欄位會勾選該組全部選項。`{}` 和「顯示完整規格」都會恢復完整比較表並關閉兩個開關。已指定的欄位必須是非空陣列，識別碼必須有效且不重複。完整識別碼與顯示順序請見 [自訂比較規格](spec/spec2.md)。

### 讀取與局部更新比較畫面

`get-iphone-comparison-view` 接受 `{}`，回傳目前選擇的快照。手動勾選、重設或執行畫面工具後，下次讀取會反映新的選擇。兩組識別碼皆依表格順序排列。

`update-iphone-comparison-view` 以執行當下的選擇為基準，只處理傳入的欄位。例如 `{ addCriteria: ["streamedVideoPlaybackHours"] }` 會加入「串流影片播放」，保留原有機型與其他規格。每個欄位必須是非空陣列，且只包含有效、不重複的識別碼。

重複加入已勾選的項目，或移除未勾選的項目，仍會成功。可在同次呼叫替換某一組的最後一項。若在同一組同時新增和移除相同識別碼，或更新後有任何一組為空，整批拒絕，畫面維持原樣。完整契約見 [比較畫面讀取與局部更新規格](spec/spec3.md)。

### 差異篩選與優勢標示

「只顯示差異」會暫時隱藏相同的規格。`criteria` 保留勾選項目，`visibleCriteria` 依表格順序列出實際可見的項目。只選一款時會保留所有勾選列。多款規格完全相同時，可按「關閉差異篩選」恢復勾選列。

「標示優勢」只比較可見列的重量與一般續航。數值齊全且有差距時，所有並列最佳的機型都會標示。`highlights` 中每筆包含 `criterion`、`model`、`label`，沒有標示時回傳空陣列。

### 復原與重做

手動勾選、工具設定、局部更新、切換比較方式與「顯示完整規格」共用同一份[比較畫面歷史](spec/spec7.md)。每次有效變更記一筆，並清空重做紀錄。查詢、重複套用相同設定、失敗或套用前取消都會保留歷史。復原與重做各保留最近 50 筆，重新整理後歸零。

例如，取消勾選 iPhone Duo，再用 `update-iphone-comparison-view` 傳入 `{ removeCriteria: ["cameraSummary"] }`。按一次「復原」會恢復相機規格，機型仍只有 Pro 和 Pro Max。按「重做」會再次隱藏相機規格。

三個歷史工具都接受 `{}`。`current` 包含 `models`、`criteria`、`differencesOnly` 與 `highlightBest`。讀取歷史時，`undo[0]` 和 `redo[0]` 分別是下次復原和重做會套用的快照。沒有可用快照時，對應按鈕停用，操作工具回傳 `nothing_to_undo` 或 `nothing_to_redo`。

## 執行流程與防禦性處理

**wwwroot/js/news-webmcp.js** 先初始化手動篩選，再檢查 WebMCP 註冊能力。手動操作和畫面工具共用更新函式，同步更新可見欄列、核取方塊、共同特色跨欄數及狀態訊息。六個資料查詢工具使用 Razor 提供的固定 JSON，畫面讀取工具則從核取方塊取得目前選擇。

工具 callback 內部的錯誤回傳如下。若呼叫端透過任一原生介面的 `{ signal }` 取消尚未完成的呼叫，該次呼叫的 Promise 會 reject；呼叫端應捕捉取消錯誤（通常是 **signal.reason**），不要把它當作工具結果解析。

| 情境 | **error.code** | 說明 |
| --- | --- | --- |
| **model** 不是允許值 | **invalid_model** | 只接受 **all**、**iphone-18-pro**、**iphone-18-pro-max** |
| 輸入不是物件或包含額外欄位 | **invalid_input** | 防禦性檢查補足 Schema 驗證 |
| 工具 callback 內部的 **AbortSignal** 已取消或執行中收到取消 | **aborted** | callback 內部回傳「工具執行已取消」錯誤物件 |
| tool 執行發生未預期例外 | **execution_failed** | 記錄診斷訊息並回傳一般化錯誤 |

回傳前會複製陣列與物件，避免 agent 修改結果時意外改變頁面內嵌的原始資料。

## 安全性與限制

### Secure Context

WebMCP 介面需要 Secure Context。請使用 HTTPS 啟動設定測試：

```text
https://localhost:7020/News
```

在不支援 WebMCP、使用 HTTP，或瀏覽器尚未提供 **document.modelContext** 時，**/News** 仍應正常呈現標題、亮點、比較表、時程與官方連結。

### 固定資料與外部連結

News 頁面的資料是固定內容，程式不會在執行期間重新抓取 Apple 網站。頁面提供的官方連結包括：

- [Apple 新聞稿](https://www.apple.com/newsroom/2026/09/apple-debuts-iphone-18-pro-and-iphone-18-pro-max/)
- [Apple iPhone 18 Pro 產品頁](https://www.apple.com/iphone-18-pro/)
- [Apple 技術規格](https://www.apple.com/iphone-18-pro/specs/)
- [WebMCP 官方規格](https://webmachinelearning.github.io/webmcp/)

上述連結是供使用者閱讀與查證的固定連結，不是 WebMCP tool 的執行目的地。

### 明確不包含的功能

目前不包含：

- 資料庫、CMS、管理介面或排程更新。
- 執行時爬取或解析 Apple 網站。
- 價格、台灣售價、電信方案、庫存或購買流程。
- 登入、留言、收藏、個人化或使用者資料收集。
- tool 觸發的導覽、交易、持久化資料修改或不可逆操作。

## 如何驗證 WebMCP

### 一般頁面驗證

1. 使用 HTTPS 啟動專案。
2. 開啟 **https://localhost:7020/News**。
3. 確認頁面包含主標題、三款機型、比較表、重要時程與官方連結。
4. 另行開啟 **/** 與 **/Privacy**，確認既有頁面仍可使用。
5. 開啟瀏覽器 DevTools Console，確認沒有 JavaScript 錯誤。

### Tool 註冊與執行驗證

在安全環境開啟 `/News`，於 DevTools Console 依序執行以下程式區塊。先檢查工具探索能力，保留 `getTools()` 取得的工具原件。新版 Tool 物件不適合用展開運算或 JSON 序列化複製。

```javascript
const context = document.modelContext;
if (typeof context?.getTools !== "function") {
  throw new Error("無法探索工具，請檢查安全環境與 WebMCP 功能設定。");
}
const tools = await context.getTools();
console.table(tools.map(tool => ({
  name: tool.name,
  readOnly: tool.annotations?.readOnlyHint,
  hasOutputSchema: !!tool.outputSchema
})));
```

預期名稱對應上方清單，共十四個工具，九個唯讀。支援輸出 Schema 的環境應有十四個 `hasOutputSchema` 為 true。下列函式供後續範例共用，`tool.execute` 指的是探索後取得的原生方法。

```javascript
const runTool = async (tool, input, options = {}) => {
  const raw = typeof tool.execute === "function"
    ? await tool.execute(input, options)
    : await context.executeTool(tool, input, options);
  return typeof raw === "string" ? JSON.parse(raw) : raw;
};
const overview = tools.find(tool => tool.name === "get-iphone18-pro-overview");
const comparison = tools.find(tool => tool.name === "compare-iphone18-pro-models");
const overviewResult = await runTool(overview, { model: "iphone-18-pro" });
const comparisonResult = await runTool(comparison, {});
console.log(overviewResult, comparisonResult);
```

預期 `overviewResult.model` 為 `"iphone-18-pro"` 且 `overviewResult.models` 只有一筆；`comparisonResult.models` 應包含兩款機型。

也可用相同的 `runTool()` 方式驗證防禦性行為：

```javascript
const invalid = await Promise.allSettled([
  runTool(overview, { model: "unknown" }),
  runTool(comparison, { unexpected: true })
]);
console.log(invalid);
const running = new AbortController();
const pending = runTool(overview, {}, { signal: running.signal });
running.abort();
console.log(await Promise.allSettled([
  runTool(overview, {}, { signal: AbortSignal.abort() }),
  pending
]));
```

無效輸入若到達 callback，依序回傳 `invalid_model`、`invalid_input`，宿主也可能先拒絕。呼叫前已取消及尚待處理時取消皆應得到 `rejected`，不會取得 callback 的 `aborted` 結果物件。

### 比較畫面驗證

在支援 WebMCP 的 Chrome 中使用 HTTPS 開啟 **/News**，確認 Tool Inspector 列出十四個工具。接續上方的 `tools` 和 `runTool` 驗證完整設定工具。

```javascript
const view = tools.find((tool) => tool.name === "set-iphone18-comparison-view");
const applyView = input => runTool(view, input);

await applyView({ models: ["iphone-duo"], criteria: ["weightGrams"] });
await applyView({ criteria: ["videoPlaybackHours", "weightGrams"] });
await applyView({});
```

第二次呼叫應恢復三款機型，並依序顯示和回傳重量、影片播放。用鍵盤改選單一機型並保留「共同特色」，確認該列跨欄數為 1，重設後為 3。手機寬度下可水平捲動表格。停用 WebMCP 時手動篩選仍可用，停用 JavaScript 時仍可閱讀完整表格。

驗證錯誤與取消時，先記下畫面的篩選狀態。傳入未知欄位、未知識別碼、空陣列或重複值，應由宿主拒絕或收到 callback 的 `invalid_input`。用已取消的 signal 呼叫 `runTool(view, input, { signal })` 應收到 Promise rejection。每次都要核對畫面仍維持呼叫前的狀態。

手動保留 Pro Max、Duo 和「重量」，再執行以下程式。首次讀取應回傳手動選擇。更新後仍顯示同兩款機型，規格依序為 `weightGrams`、`streamedVideoPlaybackHours`，再次讀取應得到相同結果。

```javascript
const getView = tools.find((tool) => tool.name === "get-iphone-comparison-view");
const updateView = tools.find((tool) => tool.name === "update-iphone-comparison-view");

await runTool(getView, {});
await runTool(updateView, { addCriteria: ["streamedVideoPlaybackHours"] });
await runTool(getView, {});
```

依照 [差異與優勢規格](spec/spec5.md) 驗證以下操作。第一次應只見重量與一般續航，Pro 標「最輕」，Pro Max 標「續航最長」。取消勾選 Pro Max 後，再執行讀取工具，應只剩重量和 Pro 的「最輕」。關閉差異篩選後，三列都會恢復。

```javascript
const highlight = tools.find(tool => tool.name === "highlight-iphone-differences");
const readHighlights = tools.find(tool => tool.name === "get-iphone-comparison-highlights");
await applyView({ criteria: ["weightGrams", "typicalUseHours", "chip"] });
console.log(await runTool(highlight, { differencesOnly: true, highlightBest: true }));
console.log(await runTool(readHighlights, {}));
```

用以下程式驗證兩個原生工具的取消行為。兩筆結果的 `status` 都應為 `"rejected"`，畫面仍顯示取消前的選擇。直接測試 callback 時，合法輸入搭配已取消的 signal 則應回傳 `error.code === "aborted"`。

```javascript
const signal = AbortSignal.abort();
await Promise.allSettled([
  runTool(getView, {}, { signal }),
  runTool(updateView, { removeCriteria: ["weightGrams"] }, { signal })
]);
```

## 專案結構

```text
.
├─ WebMcpTest/
│  ├─ Pages/
│  │  ├─ News.cshtml          # News 頁面與 #news-data JSON bootstrap
│  │  ├─ News.cshtml.cs       # 固定新聞資料與 JSON 序列化
│  │  └─ Shared/
│  │     └─ _Layout.cshtml    # 共用版型與 News 導覽
│  ├─ wwwroot/
│  │  └─ js/
│  │     └─ news-webmcp.js    # WebMCP 能力偵測、tool 註冊與 execute
│  ├─ Program.cs              # ASP.NET Core 啟動設定
│  └─ WebMcpTest.csproj       # .NET 11 Razor Pages 專案
├─ spec/
│  └─ spec1.md 至 spec13.md    # 功能與相容性規格
├─ docs/
│  ├─ readme-template.md      # README 初始建立指引
│  └─ superpowers/plans/      # News/WebMCP 實作計畫
└─ README.md
```

## 相關文件

- [iPhone 比較表差異與優勢標示](spec/spec5.md)
- [iPhone 條件搜尋與智慧推薦](spec/spec6.md)
- [WebMCP 註冊與輸出契約相容性升級](spec/spec4.md)
- [WebMCP 功能規格](spec/spec1.md)
- [自訂比較畫面規格](spec/spec2.md)
- [比較畫面讀取與局部更新規格](spec/spec3.md)
- [News/WebMCP 實作計畫](docs/superpowers/plans/2026-09-10-iphone18-pro-news-webmcp.md)
- [News PageModel](WebMcpTest/Pages/News.cshtml.cs)
- [News Razor Page](WebMcpTest/Pages/News.cshtml)
- [WebMCP JavaScript](WebMcpTest/wwwroot/js/news-webmcp.js)
- [WebMCP Draft Community Group Report](https://webmachinelearning.github.io/webmcp/)

本 README 只描述目前已存在的 WebMCP 行為；若未來調整 tool 名稱、輸入 Schema、回傳契約或資料來源，應同步更新程式、對應規格與本文件。
