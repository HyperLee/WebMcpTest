(() => {
    // 手動操作也需要原始數值，不能等 WebMCP 註冊成功才讀取。
    const readArticle = (id) => {
        try {
            return JSON.parse(document.getElementById(id).textContent);
        } catch (error) {
            console.warn(`無法讀取新聞資料 ${id}`, error);
            return null;
        }
    };
    const newsData = readArticle("news-data");
    const duoData = readArticle("duo-news-data");
    const displayCriteria = ["displaySizeInches", "displayResolution", "videoPlaybackHours", "streamedVideoPlaybackHours"];
    const bestRules = {
        weightGrams: { best: Math.min, label: "最輕" },
        typicalUseHours: { best: Math.max, label: "續航最長" }
    };

    const comparisonValue = (model, criterion) => {
        const value = model[criterion];
        if (criterion === "sharedFeatures") {
            return null;
        }
        if (criterion === "storageOptionsGb" || criterion === "finishes") {
            return value == null ? null : [...new Set(value)].sort();
        }
        if (criterion === "cameraSummary") {
            return [value, model.frontCamera];
        }
        if (model.displays && displayCriteria.includes(criterion)) {
            return model.displays.map((display) => [display.id, display.label, display[criterion]]);
        }
        return value ?? null;
    };

    const compareSelection = (products, criteria, { differencesOnly, highlightBest }) => {
        const visibleCriteria = [];
        const highlights = [];
        for (const criterion of criteria) {
            const values = products.map((product) => comparisonValue(product, criterion));
            // 複合欄位已依固定順序組成陣列，逐值比較可避開畫面格式與單位。
            const different = new Set(values.map((value) => JSON.stringify(value))).size > 1;
            if (differencesOnly && products.length > 1 && !different) {
                continue;
            }
            visibleCriteria.push(criterion);

            const rule = bestRules[criterion];
            if (highlightBest && rule && different && values.every(Number.isFinite)) {
                const best = rule.best(...values);
                products.forEach((product, index) => {
                    if (values[index] === best) {
                        highlights.push({ criterion, model: product.id, label: rule.label });
                    }
                });
            }
        }
        return { differencesOnly, highlightBest, visibleCriteria, highlights };
    };

    const historyLimit = 50;
    const initializeComparisonView = () => {
        const section = document.getElementById("comparison-heading")?.parentElement;
        const controls = section?.querySelector(".news-comparison-controls");
        const table = section?.querySelector(".news-comparison-table");
        const modelOptions = controls?.querySelector('[data-comparison-options="models"]');
        const criterionOptions = controls?.querySelector('[data-comparison-options="criteria"]');
        const reset = controls?.querySelector("[data-comparison-reset]");
        const undoButton = controls?.querySelector("[data-comparison-undo]");
        const redoButton = controls?.querySelector("[data-comparison-redo]");
        const status = controls?.querySelector("[data-comparison-status]");
        const differences = controls?.querySelector("[data-differences-only]");
        const best = controls?.querySelector("[data-highlight-best]");
        const clearDifferences = controls?.querySelector("[data-clear-differences]");
        if (!differences || !best || !clearDifferences || !undoButton || !redoButton) {
            return null;
        }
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

        // 前鏡頭只用於畫面比較，避免改動既有查詢工具的機型結構。
        const byId = new Map(modelHeaders.map((header) => {
            const id = header.dataset.comparisonModel;
            return [id, { ...comparisonModels.find((product) => product.id === id), id, frontCamera: header.dataset.frontCamera }];
        }));
        const readModes = () => ({ differencesOnly: differences.checked, highlightBest: best.checked });
        const calculate = (snapshot) =>
            compareSelection(snapshot.models.map((id) => byId.get(id)), snapshot.criteria, snapshot);

        // change 事件發生時核取方塊已改變，保留上次套用的完整狀態才能復原手動操作。
        let current;
        let undo = [];
        let redo = [];
        const render = (snapshot, nextUndo, nextRedo) => {
            const { models, criteria, differencesOnly, highlightBest } = snapshot;
            const result = calculate(snapshot);
            const { visibleCriteria, highlights } = result;
            differences.checked = differencesOnly;
            best.checked = highlightBest;
            updateChoices(modelChoices, models);
            updateChoices(criterionChoices, criteria);

            for (const cell of modelCells) {
                cell.hidden = !models.includes(cell.dataset.comparisonModel);
            }
            for (const row of criterionRows) {
                row.hidden = !visibleCriteria.includes(row.dataset.comparisonCriterion);
            }
            for (const badge of table.querySelectorAll(".news-comparison-best")) {
                badge.remove();
            }
            for (const { criterion, model, label } of highlights) {
                const cell = table.querySelector(`[data-comparison-criterion="${criterion}"] td[data-comparison-model="${model}"]`);
                const badge = document.createElement("span");
                badge.className = "news-comparison-best";
                badge.textContent = label;
                cell.append(badge);
            }

            sharedFeatures.colSpan = models.length;
            clearDifferences.hidden = visibleCriteria.length > 0;
            let message = `顯示 ${models.length} 款機型、${visibleCriteria.length} 項規格`;
            if (differencesOnly && models.length === 1) {
                message += "。至少選擇兩款機型才能比較差異。";
            } else if (visibleCriteria.length === 0) {
                message += "。所選規格皆相同，沒有差異可顯示。";
            }
            undoButton.disabled = nextUndo.length === 0;
            redoButton.disabled = nextRedo.length === 0;
            status.textContent = `${message} 可復原 ${nextUndo.length} 次，可重做 ${nextRedo.length} 次。`;
            current = snapshot;
            undo = nextUndo;
            redo = nextRedo;
            return result;
        };

        // 內部快照建立後不再修改，最新一筆放在最前面。對外回傳時另做深複製。
        const pushCurrent = (stack) => [current, ...stack].slice(0, historyLimit);
        const sameIds = (a, b) => a.length === b.length && a.every((id, i) => id === b[i]);
        const commit = ({ models, criteria }, { differencesOnly, highlightBest }) => {
            if (current && sameIds(current.models, models) && sameIds(current.criteria, criteria) &&
                current.differencesOnly === differencesOnly && current.highlightBest === highlightBest) {
                return calculate(current);
            }
            const snapshot = { models: [...models], criteria: [...criteria], differencesOnly, highlightBest };
            return render(snapshot, current ? pushCurrent(undo) : [], []);
        };
        const historyState = () => ({
            current: structuredClone(current), undoCount: undo.length, redoCount: redo.length
        });
        const readHistory = () => ({ ...historyState(), undo: structuredClone(undo), redo: structuredClone(redo) });
        const undoView = () => {
            if (!undo.length) {
                return { error: { code: "nothing_to_undo", message: "目前沒有可復原的操作。" } };
            }
            render(undo[0], undo.slice(1), pushCurrent(redo));
            return historyState();
        };
        const redoView = () => {
            if (!redo.length) {
                return { error: { code: "nothing_to_redo", message: "目前沒有可重做的操作。" } };
            }
            render(redo[0], pushCurrent(undo), redo.slice(1));
            return historyState();
        };
        const apply = (selection, modes = readModes()) => {
            commit(selection, modes);
            return selection;
        };

        const selectedIds = (choices) => choices.filter((choice) => choice.checked).map((choice) => choice.value);
        const readSelection = () => ({
            models: selectedIds(modelChoices),
            criteria: selectedIds(criterionChoices)
        });
        const setModes = (modes) => commit(readSelection(), modes);
        const readHighlights = () => calculate(current);
        const restore = () => apply({ models: [...allModels], criteria: [...allCriteria] },
            { differencesOnly: false, highlightBest: false });
        clearDifferences.addEventListener("click", () => {
            setModes({ ...readModes(), differencesOnly: false });
            differences.focus();
        });
        controls.addEventListener("change", () => apply(readSelection()));
        undoButton.addEventListener("click", undoView);
        redoButton.addEventListener("click", redoView);
        reset.addEventListener("click", restore);
        restore();
        controls.hidden = false;
        return { apply, restore, setModes, undoView, redoView, readHistory, readSelection, readHighlights, allModels, allCriteria };
    };

    const comparisonModels = [...(newsData?.models ?? []), ...(duoData?.models ?? [])];
    const comparisonView = initializeComparisonView();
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

    const filterFields = {
        maxWeightGrams: { type: "integer", minimum: 1, description: "最大重量（公克，含上限）" },
        minTypicalUseHours: { type: "integer", minimum: 1, description: "最低一般續航（小時，不含影片播放）" },
        minStorageGb: { type: "integer", minimum: 1, description: "至少一種可選容量達到的門檻（GB）" }
    };
    const searchFields = {
        ...filterFields,
        sortBy: { type: "string", enum: ["weightGrams", "typicalUseHours"], default: "weightGrams" },
        sortOrder: { type: "string", enum: ["asc", "desc"], default: "asc" }
    };
    const recommendationFields = {
        ...filterFields,
        priority: { type: "string", enum: ["battery", "weight"] }
    };

    // 手動輸入已轉成數字，工具傳入的字串則必須拒絕，避免隱式轉型。
    const validateQuery = (input, fields) => {
        if (!isObject(input) || hasUnexpectedKeys(input, Object.keys(fields))) {
            return invalidInputResult("請提供僅含允許欄位的查詢物件。");
        }
        for (const [key, value] of Object.entries(input)) {
            const field = fields[key];
            if (field.enum) {
                if (!field.enum.includes(value)) {
                    return invalidInputResult(`${key} 必須是 ${field.enum.join(" 或 ")}。`);
                }
            } else if (!Number.isInteger(value) || value < field.minimum) {
                return invalidInputResult(`${field.description}必須是正整數。`);
            }
        }
        return null;
    };

    const rankModels = ({ maxWeightGrams, minTypicalUseHours, minStorageGb }, key, direction) => {
        // filter 產生新陣列，穩定排序使同分者保留原表格順序，也不會改動其他工具的資料。
        return comparisonModels.filter((model) =>
            Number.isFinite(model[key]) &&
            (maxWeightGrams === undefined ||
                (Number.isFinite(model.weightGrams) && model.weightGrams <= maxWeightGrams)) &&
            (minTypicalUseHours === undefined ||
                (Number.isFinite(model.typicalUseHours) && model.typicalUseHours >= minTypicalUseHours)) &&
            (minStorageGb === undefined || (Array.isArray(model.storageOptionsGb) &&
                model.storageOptionsGb.some((gb) => Number.isFinite(gb) && gb >= minStorageGb)))
        ).sort((a, b) => direction * (a[key] - b[key]));
    };

    const searchModels = (input) => {
        const error = validateQuery(input, searchFields);
        if (error) {
            return error;
        }
        const matches = rankModels(input, input.sortBy ?? "weightGrams", input.sortOrder === "desc" ? -1 : 1);
        return { models: matches.map((model) => model.id), count: matches.length };
    };

    const recommendModel = (input) => {
        const error = validateQuery(input, recommendationFields);
        if (error) {
            return error;
        }
        if (!Object.hasOwn(input, "priority")) {
            return invalidInputResult("請指定優先條件 priority（battery 或 weight）。");
        }
        const battery = input.priority === "battery";
        const key = battery ? "typicalUseHours" : "weightGrams";
        const [first, ...others] = rankModels(input, key, battery ? -1 : 1);
        if (!first) {
            const conditions = [];
            if (input.maxWeightGrams !== undefined) {
                conditions.push(`重量不超過 ${input.maxWeightGrams} 公克`);
            }
            if (input.minTypicalUseHours !== undefined) {
                conditions.push(`一般續航至少 ${input.minTypicalUseHours} 小時`);
            }
            if (input.minStorageGb !== undefined) {
                conditions.push(`可選容量至少 ${input.minStorageGb} GB`);
            }
            const reason = conditions.length ? `沒有機型符合「${conditions.join("、")}」。` : "缺少可比較的規格資料。";
            return { recommendedModel: null, reasons: [reason], alternatives: [] };
        }

        const reasons = [battery
            ? `依一般續航由長到短排序，${first.name} 的一般續航最長（${first.typicalUseHours} 小時）。`
            : `依重量由輕到重排序，${first.name} 最輕（${first.weightGrams} 公克）。`];
        if (battery && input.maxWeightGrams !== undefined) {
            reasons.push(`重量 ${first.weightGrams} 公克，未超過 ${input.maxWeightGrams} 公克。`);
        }
        if (!battery && input.minTypicalUseHours !== undefined) {
            reasons.push(`一般續航 ${first.typicalUseHours} 小時，達到 ${input.minTypicalUseHours} 小時門檻。`);
        }
        if (input.minStorageGb !== undefined) {
            const capacity = first.storageOptionsGb.find((gb) => Number.isFinite(gb) && gb >= input.minStorageGb);
            reasons.push(`可選 ${capacity} GB，達到 ${input.minStorageGb} GB 門檻。`);
        }
        const tied = others.filter((model) => model[key] === first[key]);
        if (tied.length) {
            reasons.push(`與 ${tied.map((model) => model.name).join("、")} 同分，依原表格順序決定首選。`);
        }
        return { recommendedModel: first.id, reasons, alternatives: others.map((model) => model.id) };
    };

    const initializeFinder = () => {
        const form = document.getElementById("iphone-finder");
        const results = document.getElementById("finder-results");
        if (!form || !results) {
            return;
        }
        const byId = new Map(comparisonModels.map((model) => [model.id, model]));
        const element = (tag, text) => {
            const node = document.createElement(tag);
            node.textContent = text;
            return node;
        };
        const clearResults = () => results.replaceChildren();
        form.addEventListener("reset", clearResults);
        form.addEventListener("input", clearResults);
        form.addEventListener("submit", (event) => {
            event.preventDefault();
            const filters = {};
            for (const key of Object.keys(filterFields)) {
                const field = form.elements.namedItem(key);
                if (field.value !== "") {
                    filters[key] = field.valueAsNumber;
                }
            }
            const { sortBy, sortOrder, priority } = form.elements;
            const search = searchModels({ ...filters, sortBy: sortBy.value, sortOrder: sortOrder.value });
            const pick = recommendModel({ ...filters, priority: priority.value });
            const error = search.error ?? pick.error;
            if (error) {
                results.textContent = error.message;
                return;
            }

            const card = document.createElement("div");
            card.className = "news-card";
            card.append(element("h3", `搜尋結果（${search.count} 款）`));
            if (search.count) {
                const list = document.createElement("ol");
                for (const id of search.models) {
                    const model = byId.get(id);
                    const details = [model.name];
                    if (Number.isFinite(model.weightGrams)) details.push(`${model.weightGrams} 公克`);
                    if (Number.isFinite(model.typicalUseHours)) details.push(`一般續航 ${model.typicalUseHours} 小時`);
                    if (model.storageOptionsGb?.length) details.push(`${model.storageOptionsGb.join(" / ")} GB`);
                    list.append(element("li", details.join(" · ")));
                }
                card.append(list);
            }
            card.append(element("h3", pick.recommendedModel ? `首選 ${byId.get(pick.recommendedModel).name}` : "無符合條件的推薦"));
            for (const reason of pick.reasons) {
                card.append(element("p", reason));
            }
            if (pick.alternatives.length) {
                card.append(element("p", `其他選擇（依推薦順序）　${pick.alternatives.map((id) => byId.get(id).name).join("、")}`));
            }
            results.replaceChildren(card);
        });
        form.closest("section").hidden = false;
    };

    if (newsData && duoData) {
        initializeFinder();
    }

    // 2026-12 草案將註冊移至 ToolManager，Chrome 159 仍由 ModelContext 負責。
    const toolManager = window.toolManager;
    const useToolManager = typeof toolManager?.registerTool === "function";
    const registry = useToolManager ? toolManager : document.modelContext;
    if (typeof registry?.registerTool !== "function") {
        return;
    }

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

    if (comparisonView) {
        const { apply, restore, setModes, readSelection, readHighlights, allModels, allCriteria } = comparisonView;
        const viewProperties = {
            models: arraySchema(allModels, "目前顯示的機型識別碼，依表格順序排列。"),
            criteria: arraySchema(allCriteria, "目前勾選的規格識別碼，依表格順序排列。")
        };
        const viewOutput = resultSchema(viewProperties);
        void register({
            name: "set-iphone18-comparison-view",
            title: "自訂 iPhone 18 Pro、Pro Max 與 Duo 比較畫面",
            description: "更新目前比較表勾選的機型與規格，可選 iPhone 18 Pro、Pro Max 與 Duo。省略任一欄位會勾選該組全部選項，傳入空物件會完整重設並關閉差異與優勢標示。",
            inputSchema: {
                type: "object",
                properties: {
                    models: arraySchema(allModels, "畫面要顯示的機型。省略時顯示三款。"),
                    criteria: arraySchema(allCriteria, "畫面要勾選的規格。省略時勾選全部規格。")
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
                return Object.keys(input).length === 0 ? restore() : apply(selection);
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

        const modeProperties = {
            differencesOnly: { type: "boolean", description: "只顯示所選機型之間有差異的規格。" },
            highlightBest: { type: "boolean", description: "標示最輕或一般續航最長的機型。" }
        };
        const snapshotSchema = recordOf({ ...viewProperties, ...modeProperties });
        const countSchema = { type: "integer", minimum: 0, maximum: historyLimit };
        const historyProperties = { current: snapshotSchema, undoCount: countSchema, redoCount: countSchema };
        const stackSchema = { ...listOf(snapshotSchema), maxItems: historyLimit };
        const registerHistoryTool = (name, title, description, action, emptyCode) => {
            const readOnly = !emptyCode;
            void register({
                name, title, description,
                inputSchema: emptyObjectSchema,
                outputSchema: readOnly
                    ? resultSchema({ ...historyProperties, undo: stackSchema, redo: stackSchema }, "execution_failed")
                    : resultSchema(historyProperties, "execution_failed", emptyCode),
                annotations: { ...readOnlyAnnotations, readOnlyHint: readOnly },
                execute: (input, options) => executeWithAbort(options?.signal, () => {
                    if (!isObject(input) || Object.keys(input).length !== 0) {
                        return invalidInputResult("比較畫面歷史工具只接受空物件 {}。");
                    }
                    return action();
                })
            });
        };
        registerHistoryTool("undo-comparison-view", "復原比較畫面",
            "還原上一次操作前的機型、規格及比較方式，回傳目前快照與可復原、重做次數。",
            comparisonView.undoView, "nothing_to_undo");
        registerHistoryTool("redo-comparison-view", "重做比較畫面",
            "重新套用最近復原的操作，回傳目前快照與可復原、重做次數。",
            comparisonView.redoView, "nothing_to_redo");
        registerHistoryTool("get-comparison-history", "讀取比較畫面歷史",
            "讀取目前快照、可復原與重做次數及兩組歷史快照，下一筆可用快照排在最前面。",
            comparisonView.readHistory);

        const highlightsOutput = resultSchema({
            ...modeProperties,
            visibleCriteria: { uniqueItems: true, ...listOf({ type: "string", enum: allCriteria }) },
            highlights: listOf(recordOf({
                criterion: { type: "string", enum: Object.keys(bestRules) },
                model: { type: "string", enum: allModels },
                label: { type: "string", enum: Object.values(bestRules).map((rule) => rule.label) }
            }))
        }, "execution_failed");

        void register({
            name: "highlight-iphone-differences",
            title: "設定 iPhone 差異篩選與優勢標示",
            description: "保留勾選的機型與規格，設定是否只顯示差異及標示優勢，回傳可見規格與標示。",
            inputSchema: recordOf(modeProperties),
            outputSchema: highlightsOutput,
            annotations: { ...readOnlyAnnotations, readOnlyHint: false },
            execute: (input, options) => executeWithAbort(options?.signal, () => {
                const keys = Object.keys(modeProperties);
                if (!isObject(input) || hasUnexpectedKeys(input, keys) ||
                    !keys.every((key) => Object.hasOwn(input, key) && typeof input[key] === "boolean")) {
                    return invalidInputResult("請只提供 differencesOnly 與 highlightBest 兩個必填布林值。");
                }
                return setModes(input);
            })
        });

        void register({
            name: "get-iphone-comparison-highlights",
            title: "讀取 iPhone 比較表差異與優勢",
            description: "讀取兩個開關、目前可見的規格識別碼與各機型的優勢標示。",
            inputSchema: emptyObjectSchema,
            outputSchema: highlightsOutput,
            annotations: readOnlyAnnotations,
            execute: (input, options) => executeWithAbort(options?.signal, () => {
                if (!isObject(input) || Object.keys(input).length !== 0) {
                    return invalidInputResult("讀取差異與優勢請傳入空物件 {}。");
                }
                return readHighlights();
            })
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
                    return invalidInputResult("更新後至少要勾選一項規格，請少移除一項或用 addCriteria 加入另一項。");
                }

                if (options?.signal?.aborted) {
                    return abortedResult();
                }
                return apply({ models, criteria });
            }
        });
    }

    if (!newsData) {
        return;
    }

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

    if (!duoData) {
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

    const comparisonModelIds = comparisonModels.map((model) => model.id);
    const modelId = { type: "string", enum: comparisonModelIds };
    void register({
        name: "search-iphone-models",
        title: "搜尋 iPhone 機型",
        description: "依重量、一般續航及可選容量搜尋所有機型，預設由輕到重，不改變比較表。",
        inputSchema: { type: "object", properties: searchFields, additionalProperties: false },
        outputSchema: resultSchema({
            models: listOf(modelId),
            count: { type: "integer", minimum: 0 }
        }, "execution_failed"),
        annotations: readOnlyAnnotations,
        execute: (input, options) => executeWithAbort(options?.signal, () => searchModels(input))
    });

    void register({
        name: "recommend-iphone-model",
        title: "推薦 iPhone 機型",
        description: "從所有符合條件的機型中優先推薦一般續航最長（battery）或最輕（weight）者，附理由及替代機型。",
        inputSchema: { type: "object", properties: recommendationFields, required: ["priority"], additionalProperties: false },
        outputSchema: resultSchema({
            recommendedModel: { anyOf: [modelId, { type: "null" }] },
            reasons: { ...listOf({ type: "string", minLength: 1 }), minItems: 1 },
            alternatives: listOf(modelId)
        }, "execution_failed"),
        annotations: readOnlyAnnotations,
        execute: (input, options) => executeWithAbort(options?.signal, () => recommendModel(input))
    });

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
