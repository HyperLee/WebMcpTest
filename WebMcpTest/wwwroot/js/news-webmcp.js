(() => {
    const initializeComparisonView = () => {
        const section = document.getElementById("comparison-heading")?.parentElement;
        const controls = section?.querySelector(".news-comparison-controls");
        const table = section?.querySelector(".news-comparison-table");
        const modelOptions = controls?.querySelector('[data-comparison-options="models"]');
        const criterionOptions = controls?.querySelector('[data-comparison-options="criteria"]');
        const reset = controls?.querySelector("[data-comparison-reset]");
        const status = controls?.querySelector("[data-comparison-status]");
        const sharedFeatures = table?.querySelector('[data-comparison-criterion="sharedFeatures"] td');
        if (!table || !modelOptions || !criterionOptions || !reset || !status || !sharedFeatures) {
            return null;
        }

        const modelHeaders = Array.from(table.querySelectorAll("th[scope='col'][data-comparison-model]"));
        const modelCells = table.querySelectorAll("[data-comparison-model]");
        const criterionRows = Array.from(table.querySelectorAll("tr[data-comparison-criterion]"));
        if (modelHeaders.length === 0 || criterionRows.length === 0 ||
            criterionRows.some((row) => !row.querySelector("th[scope='row']"))) {
            return null;
        }

        const addChoice = (container, id, text) => {
            const label = document.createElement("label");
            const checkbox = document.createElement("input");
            checkbox.type = "checkbox";
            checkbox.value = id;
            checkbox.autocomplete = "off";
            label.append(checkbox, text.trim());
            container.append(label);
            return checkbox;
        };

        // 依表格順序建立選項，讓工具白名單、回傳順序與畫面使用同一組識別碼。
        const modelChoices = modelHeaders.map((header) =>
            addChoice(modelOptions, header.dataset.comparisonModel, header.textContent));
        const criterionChoices = criterionRows.map((row) =>
            addChoice(criterionOptions, row.dataset.comparisonCriterion, row.querySelector("th[scope='row']").textContent));
        const allModels = modelChoices.map((choice) => choice.value);
        const allCriteria = criterionChoices.map((choice) => choice.value);

        const updateChoices = (choices, selected) => {
            for (const choice of choices) {
                choice.checked = selected.includes(choice.value);
                choice.disabled = choice.checked && selected.length === 1;
            }
        };

        const apply = ({ models, criteria }) => {
            updateChoices(modelChoices, models);
            updateChoices(criterionChoices, criteria);

            for (const cell of modelCells) {
                cell.hidden = !models.includes(cell.dataset.comparisonModel);
            }
            for (const row of criterionRows) {
                row.hidden = !criteria.includes(row.dataset.comparisonCriterion);
            }

            sharedFeatures.colSpan = models.length;
            status.textContent = `顯示 ${models.length} 款機型、${criteria.length} 項規格`;
            return { models, criteria };
        };

        const selectedIds = (choices) => choices.filter((choice) => choice.checked).map((choice) => choice.value);
        const readSelection = () => ({
            models: selectedIds(modelChoices),
            criteria: selectedIds(criterionChoices)
        });
        const restore = () => apply({ models: allModels, criteria: allCriteria });
        controls.addEventListener("change", () => apply(readSelection()));
        reset.addEventListener("click", restore);
        restore();
        controls.hidden = false;
        return { apply, readSelection, allModels, allCriteria };
    };

    const comparisonView = initializeComparisonView();
    // 2026-12 草案將註冊移至 ToolManager，Chrome 159 仍由 ModelContext 負責。
    const toolManager = window.toolManager;
    const useToolManager = typeof toolManager?.registerTool === "function";
    const registry = useToolManager ? toolManager : document.modelContext;
    if (typeof registry?.registerTool !== "function") {
        return;
    }

    const allowedModels = new Set(["all", "iphone-18-pro", "iphone-18-pro-max"]);
    const abortedResult = () => ({
        error: { code: "aborted", message: "工具執行已取消。" }
    });
    const invalidModelResult = () => ({
        error: { code: "invalid_model", message: "model 必須是 all、iphone-18-pro 或 iphone-18-pro-max。" }
    });
    const invalidInputResult = (message) => ({
        error: { code: "invalid_input", message }
    });
    const clone = (value) => JSON.parse(JSON.stringify(value));
    const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
    const hasUnexpectedKeys = (value, allowedKeys) =>
        Object.keys(value).some((key) => !allowedKeys.includes(key));

    const register = async (tool) => {
        try {
            // 草案只向瀏覽器 agent 公開有自然語言描述的工具。註冊失敗時不跨介面重試。
            const { name, execute, ...naturalLanguageProperties } = tool;
            await registry.registerTool(useToolManager ? { name, execute, naturalLanguageProperties } : tool);
        } catch (error) {
            console.warn(`WebMCP tool registration failed: ${tool.name}`, error);
        }
    };

    const arraySchema = (ids, description) => ({
        type: "array",
        description,
        minItems: 1,
        uniqueItems: true,
        items: { type: "string", enum: ids }
    });
    const validSelection = (selection, allowed) =>
        Array.isArray(selection) &&
        selection.length > 0 &&
        new Set(selection).size === selection.length &&
        Array.from(selection).every((id) => allowed.includes(id));

    const emptyObjectSchema = {
        type: "object",
        properties: {},
        additionalProperties: false
    };
    const readOnlyAnnotations = {
        readOnlyHint: true,
        untrustedContentHint: false,
        consequentialHint: false
    };

    // 成功與 callback 錯誤共用一份輸出契約。宿主拒絕 Promise 時不會產生工具結果。
    const stringSchema = { type: "string" };
    const integerSchema = { type: "integer" };
    const listOf = (items) => ({ type: "array", items });
    const recordOf = (properties) => ({
        type: "object",
        properties,
        required: Object.keys(properties),
        additionalProperties: false
    });
    const resultSchema = (properties, ...extraCodes) => ({
        type: "object",
        oneOf: [
            recordOf(properties),
            recordOf({
                error: recordOf({
                    code: { type: "string", enum: ["invalid_input", "aborted", ...extraCodes] },
                    message: stringSchema
                })
            })
        ]
    });

    if (comparisonView) {
        const { apply, readSelection, allModels, allCriteria } = comparisonView;
        const viewOutput = resultSchema({
            models: arraySchema(allModels, "目前顯示的機型識別碼，依表格順序排列。"),
            criteria: arraySchema(allCriteria, "目前顯示的規格識別碼，依表格順序排列。")
        });
        void register({
            name: "set-iphone18-comparison-view",
            title: "自訂 iPhone 18 Pro、Pro Max 與 Duo 比較畫面",
            description: "更新目前比較表顯示的機型與規格，可選 iPhone 18 Pro、Pro Max 與 Duo。省略任一欄位會顯示該組全部選項，傳入空物件可恢復完整比較表。",
            inputSchema: {
                type: "object",
                properties: {
                    models: arraySchema(allModels, "畫面要顯示的機型。省略時顯示三款。"),
                    criteria: arraySchema(allCriteria, "畫面要顯示的規格。省略時顯示全部規格。")
                },
                additionalProperties: false
            },
            outputSchema: viewOutput,
            annotations: { readOnlyHint: false, consequentialHint: false, untrustedContentHint: false },
            execute: async (input, options) => {
                if (!isObject(input)) {
                    return invalidInputResult("輸入必須是物件，可指定 models 或 criteria。");
                }

                const unexpectedKeys = Object.keys(input).filter((key) => key !== "models" && key !== "criteria");
                if (unexpectedKeys.length > 0) {
                    return invalidInputResult(`未定義欄位：${unexpectedKeys.join("、")}。請只使用 models 或 criteria。`);
                }

                const models = Object.hasOwn(input, "models") ? input.models : allModels;
                const criteria = Object.hasOwn(input, "criteria") ? input.criteria : allCriteria;
                if (!validSelection(models, allModels)) {
                    return invalidInputResult("models 必須是非空陣列，並包含有效且不重複的機型識別碼。");
                }
                if (!validSelection(criteria, allCriteria)) {
                    return invalidInputResult("criteria 必須是非空陣列，並包含有效且不重複的規格識別碼。");
                }

                const selection = {
                    models: allModels.filter((id) => models.includes(id)),
                    criteria: allCriteria.filter((id) => criteria.includes(id))
                };
                // 取消檢查與畫面更新之間沒有等待點，成功回傳代表畫面已套用。
                if (options?.signal?.aborted) {
                    return abortedResult();
                }
                return apply(selection);
            }
        });

        void register({
            name: "get-iphone-comparison-view",
            title: "讀取目前 iPhone 比較畫面",
            description: "回傳目前比較畫面選擇的機型與規格識別碼。",
            inputSchema: emptyObjectSchema,
            outputSchema: viewOutput,
            annotations: readOnlyAnnotations,
            execute: async (input, options) => {
                if (!isObject(input) || Object.keys(input).length !== 0) {
                    return invalidInputResult("讀取比較畫面不接受任何欄位，請傳入空物件 {}。");
                }

                if (options?.signal?.aborted) {
                    return abortedResult();
                }
                return readSelection();
            }
        });

        const patchProperties = {
            addModels: arraySchema(allModels, "要加入的機型。"),
            removeModels: arraySchema(allModels, "要移除的機型。"),
            addCriteria: arraySchema(allCriteria, "要加入的規格。"),
            removeCriteria: arraySchema(allCriteria, "要移除的規格。")
        };
        const patchSelection = (allIds, selected, added, removed) => allIds.filter((id) =>
            added.has(id) || (selected.includes(id) && !removed.has(id)));

        void register({
            name: "update-iphone-comparison-view",
            title: "局部更新 iPhone 比較畫面",
            description: "只新增或移除指定的機型或規格，保留其餘選擇並回傳更新後的比較畫面。",
            inputSchema: {
                type: "object",
                properties: patchProperties,
                minProperties: 1,
                additionalProperties: false
            },
            outputSchema: viewOutput,
            annotations: { readOnlyHint: false, consequentialHint: false, untrustedContentHint: false },
            execute: async (input, options) => {
                const allowedFields = Object.keys(patchProperties).join("、");
                if (!isObject(input) || Object.keys(input).length === 0) {
                    return invalidInputResult(`請傳入物件，並指定至少一個欄位：${allowedFields}。`);
                }

                const changes = new Map();
                for (const [field, ids] of Object.entries(input)) {
                    if (!Object.hasOwn(patchProperties, field)) {
                        return invalidInputResult(`未定義欄位：${field}。請只使用 ${allowedFields}。`);
                    }
                    if (!validSelection(ids, patchProperties[field].items.enum)) {
                        return invalidInputResult(`${field} 必須是非空陣列，請使用有效且不重複的識別碼。`);
                    }
                    changes.set(field, new Set(ids));
                }

                const noChanges = new Set();
                const addModels = changes.get("addModels") ?? noChanges;
                const removeModels = changes.get("removeModels") ?? noChanges;
                const addCriteria = changes.get("addCriteria") ?? noChanges;
                const removeCriteria = changes.get("removeCriteria") ?? noChanges;
                if ([...addModels].some((id) => removeModels.has(id))) {
                    return invalidInputResult("addModels 與 removeModels 不可包含同一機型，請將該識別碼只放在其中一個欄位。");
                }
                if ([...addCriteria].some((id) => removeCriteria.has(id))) {
                    return invalidInputResult("addCriteria 與 removeCriteria 不可包含同一規格，請將該識別碼只放在其中一個欄位。");
                }

                // 以當下選擇計算整批結果，允許移除最後一項並在同次呼叫加入替代項目。
                const current = readSelection();
                const models = patchSelection(allModels, current.models, addModels, removeModels);
                const criteria = patchSelection(allCriteria, current.criteria, addCriteria, removeCriteria);
                if (models.length === 0) {
                    return invalidInputResult("更新後至少要顯示一款機型，請少移除一款或用 addModels 加入另一款。");
                }
                if (criteria.length === 0) {
                    return invalidInputResult("更新後至少要顯示一項規格，請少移除一項或用 addCriteria 加入另一項。");
                }

                if (options?.signal?.aborted) {
                    return abortedResult();
                }
                return apply({ models, criteria });
            }
        });
    }

    const dataElement = document.getElementById("news-data");
    if (!dataElement) {
        console.warn("WebMCP News data element is unavailable.");
        return;
    }

    let newsData;
    try {
        newsData = JSON.parse(dataElement.textContent || "{}");
    } catch (error) {
        console.warn("WebMCP News data could not be parsed.", error);
        return;
    }

    const executeWithAbort = (signal, work) => new Promise((resolve) => {
        let completed = false;

        const finish = (result) => {
            if (completed) {
                return;
            }

            completed = true;
            signal?.removeEventListener("abort", onAbort);
            resolve(result);
        };

        const onAbort = () => finish(abortedResult());

        if (signal?.aborted) {
            finish(abortedResult());
            return;
        }

        signal?.addEventListener("abort", onAbort, { once: true });
        Promise.resolve()
            .then(() => {
                if (signal?.aborted) {
                    finish(abortedResult());
                    return;
                }

                finish(work());
            })
            .catch((error) => {
                console.warn("WebMCP News tool execution failed.", error);
                finish({ error: { code: "execution_failed", message: "工具執行失敗。" } });
            });
    });

    const overviewSchema = {
        type: "object",
        properties: {
            model: {
                type: "string",
                enum: ["all", "iphone-18-pro", "iphone-18-pro-max"],
                description: "要查詢的機型；省略或使用 all 時回傳兩款機型。"
            }
        },
        additionalProperties: false
    };

    // Pro 的顯示與播放規格位於機型本身，Duo 則分別位於內外螢幕。
    const displayFields = {
        displaySizeInches: { type: "number" },
        displayResolution: stringSchema,
        videoPlaybackHours: integerSchema,
        streamedVideoPlaybackHours: integerSchema
    };
    const modelFields = {
        name: stringSchema,
        dimensions: stringSchema,
        weightGrams: integerSchema,
        typicalUseHours: integerSchema,
        storageOptionsGb: listOf(integerSchema),
        cameraSummary: stringSchema,
        chip: stringSchema,
        finishes: listOf(stringSchema)
    };
    const proModel = recordOf({
        id: { type: "string", enum: newsData.models.map((model) => model.id) },
        ...modelFields,
        ...displayFields
    });
    const officialLinks = listOf(recordOf({ key: stringSchema, label: stringSchema, url: stringSchema }));
    const overviewFields = {
        announcementDate: stringSchema,
        lastVerifiedDate: stringSchema,
        summary: stringSchema,
        highlights: listOf(recordOf({ key: stringSchema, title: stringSchema, description: stringSchema })),
        release: recordOf({
            preorderStart: stringSchema,
            preorderDisplay: stringSchema,
            availabilityStart: stringSchema,
            timezoneNote: stringSchema
        }),
        officialLinks
    };

    const overviewTool = {
        name: "get-iphone18-pro-overview",
        title: "查詢 iPhone 18 Pro 系列摘要",
        description: "讀取本頁固定的 iPhone 18 Pro 系列官方新聞摘要與機型資料。",
        inputSchema: overviewSchema,
        outputSchema: resultSchema({
            type: { const: "iphone18-pro-overview" },
            ...overviewFields,
            model: overviewSchema.properties.model,
            models: listOf(proModel)
        }, "invalid_model", "execution_failed"),
        annotations: readOnlyAnnotations,
        execute: (inputObject, options) => executeWithAbort(options?.signal, () => {
            const input = inputObject ?? {};
            if (!isObject(input)) {
                return invalidInputResult("輸入必須是物件。");
            }

            if (hasUnexpectedKeys(input, ["model"])) {
                return invalidInputResult("輸入包含未定義欄位。");
            }

            const model = input.model === undefined ? "all" : input.model;
            if (!allowedModels.has(model)) {
                return invalidModelResult();
            }

            return {
                type: "iphone18-pro-overview",
                announcementDate: newsData.announcementDate,
                lastVerifiedDate: newsData.lastVerifiedDate,
                model,
                summary: newsData.summary,
                highlights: clone(newsData.highlights),
                release: clone(newsData.release),
                models: model === "all"
                    ? clone(newsData.models)
                    : clone(newsData.models.filter((item) => item.id === model)),
                officialLinks: clone(newsData.officialLinks)
            };
        })
    };

    const proComparisonCriteria = [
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
    ];

    const comparisonTool = {
        name: "compare-iphone18-pro-models",
        title: "比較 iPhone 18 Pro 與 Pro Max",
        description: "讀取本頁固定的 iPhone 18 Pro 與 iPhone 18 Pro Max 官方比較資料。",
        inputSchema: emptyObjectSchema,
        outputSchema: resultSchema({
            type: { const: "iphone18-pro-comparison" },
            criteria: { const: proComparisonCriteria },
            models: listOf(proModel),
            officialLinks
        }, "execution_failed"),
        annotations: readOnlyAnnotations,
        execute: (inputObject, options) => executeWithAbort(options?.signal, () => {
            const input = inputObject ?? {};
            if (!isObject(input)) {
                return invalidInputResult("輸入必須是物件。");
            }

            if (Object.keys(input).length > 0) {
                return invalidInputResult("比較工具不接受輸入欄位。");
            }

            return {
                type: "iphone18-pro-comparison",
                criteria: [...proComparisonCriteria],
                models: clone(newsData.models),
                officialLinks: clone(newsData.officialLinks)
            };
        })
    };

    void register(overviewTool);
    void register(comparisonTool);

    const duoDataElement = document.getElementById("duo-news-data");
    if (!duoDataElement) {
        console.warn("WebMCP iPhone Duo data element is unavailable.");
        return;
    }

    let duoData;
    try {
        duoData = JSON.parse(duoDataElement.textContent);
    } catch (error) {
        console.warn("WebMCP iPhone Duo data could not be parsed.", error);
        return;
    }

    const duoModel = recordOf({
        id: { const: "iphone-duo" },
        ...modelFields,
        displays: {
            type: "array",
            minItems: 2,
            maxItems: 2,
            prefixItems: ["inner", "outer"].map((id) =>
                recordOf({ id: { const: id }, label: stringSchema, ...displayFields }))
        }
    });

    void register({
        name: "get-iphone-duo-overview",
        title: "查詢 iPhone Duo 摘要",
        description: "取得 iPhone Duo 的台灣上市時程、可摺疊設計、內外螢幕規格及個別續航。",
        inputSchema: emptyObjectSchema,
        outputSchema: resultSchema({
            type: { const: "iphone-duo-overview" },
            ...overviewFields,
            models: listOf(duoModel)
        }, "execution_failed"),
        annotations: readOnlyAnnotations,
        execute: (input, options) => executeWithAbort(options?.signal, () => {
            if (!isObject(input) || Object.keys(input).length > 0) {
                return invalidInputResult("請傳入空物件 {}。");
            }

            return {
                type: "iphone-duo-overview",
                announcementDate: duoData.announcementDate,
                lastVerifiedDate: duoData.lastVerifiedDate,
                summary: duoData.summary,
                highlights: clone(duoData.highlights),
                release: clone(duoData.release),
                models: clone(duoData.models),
                officialLinks: clone(duoData.officialLinks)
            };
        })
    });

    const comparisonModels = [...newsData.models, ...duoData.models];
    const comparisonModelIds = comparisonModels.map((model) => model.id);
    const comparisonCriteria = ["dimensions", ...proComparisonCriteria, "sharedFeatures"];

    void register({
        name: "compare-iphone-models",
        title: "查詢 iPhone 18 Pro、Pro Max 與 Duo 規格比較",
        description: "比較指定的 iPhone 18 Pro、Pro Max 或 Duo。省略機型時查詢三款；Duo 的內外螢幕尺寸、解析度與播放時間分別列在 displays。",
        inputSchema: {
            type: "object",
            properties: {
                models: arraySchema(comparisonModelIds, "要查詢的機型。省略時回傳三款。")
            },
            additionalProperties: false
        },
        outputSchema: resultSchema({
            type: { const: "iphone-comparison" },
            criteria: { const: comparisonCriteria },
            models: listOf({ oneOf: [proModel, duoModel] }),
            sharedFeatures: listOf(stringSchema),
            officialLinks
        }, "execution_failed"),
        annotations: readOnlyAnnotations,
        execute: (input, options) => executeWithAbort(options?.signal, () => {
            if (!isObject(input) || hasUnexpectedKeys(input, ["models"])) {
                return invalidInputResult("請傳入物件，且只可指定 models。");
            }

            const models = Object.hasOwn(input, "models") ? input.models : comparisonModelIds;
            if (!validSelection(models, comparisonModelIds)) {
                return invalidInputResult("models 必須是非空陣列，並包含有效且不重複的機型識別碼。");
            }

            return {
                type: "iphone-comparison",
                criteria: [...comparisonCriteria],
                models: clone(comparisonModels.filter((model) => models.includes(model.id))),
                sharedFeatures: clone(newsData.sharedFeatures),
                officialLinks: clone([...newsData.officialLinks, ...duoData.officialLinks])
            };
        })
    });
})();
