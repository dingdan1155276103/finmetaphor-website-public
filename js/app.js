(function () {
  "use strict";

  const I18N = window.APP_I18N;
  const CHARTS = window.FinCharts;
  const categories = ["M1", "M2", "M3", "M4", "M5"];
  const strategies = ["T1", "T2", "T3", "T4", "T5", "T6"];
  const sections = [
    "home",
    "explorer",
    "visualisations",
    "codebook",
    "methodology",
    "learning",
    "ai",
    "references",
  ];
  const pageSize = 20;
  const publicBuild = document.body.classList.contains("public-build");


  const state = {
    language: localStorage.getItem("finmetaphor-language") || "en",
    section: "home",
    q: "",
    category: "",
    strategy: "",
    verified: "",
    page: 1,
    viewMode: "cards",
    kwicKeyword: "",
    kwicWindow: 24,
    kwicPage: 1,
    heatMode: "frequency",
    distributionMode: "overall",
    entries: null,
    summary: null,
    methodology: null,
    codebookDocument: null,
    codebookMeta: null,
    reportDocument: null,
    localLoaded: false,
    publicProjection: false,
    localError: "",
  };

  const publicText = {
    en: {
      status: "Public aggregate projection · restricted source excerpts excluded",
      explorerTitle: "Restricted corpus record",
      explorerNotice: "The full bilingual corpus and entry-level records are available only to authorised instructors through the private research repository. This public site displays aggregate statistics and non-restricted methodological material.",
      kwicDisabled: "Restricted data",
      kwicNotice: "The bilingual keyword-in-context view is omitted from the public release because it would expose restricted news excerpts.",
      codebookNote: "Public release: authentic corpus examples are redacted; definitions, decision rules and statistics are retained.",
      reportNote: "Public release: authentic news excerpts are redacted; researcher-authored explanatory text and in-text citations are retained.",
    },
    "zh-Hant": {
      status: "公開彙總資料 · 已排除受限來源節錄",
      explorerTitle: "受限語料紀錄",
      explorerNotice: "完整雙語語料及逐條紀錄僅透過私人研究儲存庫提供授權教師查閱。本公開網站呈現彙總統計及非受限方法資料。",
      kwicDisabled: "受限資料",
      kwicNotice: "公開版本不提供雙語關鍵詞脈絡檢視，以避免公開受限新聞節錄。",
      codebookNote: "公開版本：真實語料示例已遮蔽；定義、判定規則及統計資料予以保留。",
      reportNote: "公開版本：真實新聞節錄已遮蔽；研究者撰寫的說明文字及文內引用予以保留。",
    },
  };

  let searchTimer = null;

  function t(key) {
    const path = key.split(".");
    let value = I18N[state.language];
    for (const part of path) value = value?.[part];
    return value ?? key;
  }

  function publicT(key) {
    return publicText[state.language]?.[key] ?? publicText.en[key] ?? key;
  }

  function labelCategory(code) {
    return I18N[state.language].categories[code] || code;
  }

  function labelStrategy(code) {
    return I18N[state.language].strategies[code] || code;
  }

  function applyLanguage() {
    document.documentElement.lang = state.language === "en" ? "en" : "zh-Hant";
    document.querySelectorAll("[data-i18n]").forEach((element) => {
      element.textContent = t(element.dataset.i18n);
    });
    document.querySelectorAll("[data-i18n-placeholder]").forEach((element) => {
      element.placeholder = t(element.dataset.i18nPlaceholder);
    });
    document.getElementById("language-switch").value = state.language;
    document.title = `${t("common.corpusName")} — ${t("common.projectTitle")}`;
    updateDataStatus();
    populateFilterControls();
    if (state.publicProjection) {
      document.querySelectorAll(".filter-search").forEach((input) => {
        const label = input.closest("label");
        if (label) label.hidden = true;
      });
    }
    renderAll();
  }

  function parseUrl() {
    const params = new URLSearchParams(window.location.search);
    const section = params.get("section") || "home";
    state.section = sections.includes(section) ? section : "home";
    state.q = publicBuild ? "" : params.get("q") || "";
    state.category = categories.includes(params.get("category")) ? params.get("category") : "";
    state.strategy = strategies.includes(params.get("strategy")) ? params.get("strategy") : "";
    state.verified = ["yes", "no"].includes(params.get("verified")) ? params.get("verified") : "";
    const requestedDistribution = params.get("dist");
    const hasActiveFilter = Boolean(
      state.q || state.category || state.strategy || state.verified,
    );
    state.distributionMode =
      requestedDistribution === "overall" || requestedDistribution === "filtered"
        ? requestedDistribution
        : hasActiveFilter
          ? "filtered"
          : "overall";
    state.page = Math.max(1, Number.parseInt(params.get("page") || "1", 10) || 1);
    state.viewMode = params.get("view") === "table" ? "table" : "cards";
    state.kwicKeyword = params.get("kw") || "";
    state.kwicWindow = Math.min(60, Math.max(8, Number.parseInt(params.get("window") || "24", 10) || 24));
    state.kwicPage = Math.max(1, Number.parseInt(params.get("kwpage") || "1", 10) || 1);
  }

  function writeUrl(replace = true) {
    const params = new URLSearchParams();
    params.set("section", state.section);
    if (state.q) params.set("q", state.q);
    if (state.category) params.set("category", state.category);
    if (state.strategy) params.set("strategy", state.strategy);
    if (state.verified) params.set("verified", state.verified);
    if (state.page > 1) params.set("page", String(state.page));
    if (state.viewMode === "table") params.set("view", "table");
    if (state.kwicKeyword) params.set("kw", state.kwicKeyword);
    if (state.kwicWindow !== 24) params.set("window", String(state.kwicWindow));
    if (state.kwicPage > 1) params.set("kwpage", String(state.kwicPage));
    if (state.section === "visualisations") params.set("dist", state.distributionMode);
    const url = `${window.location.pathname}?${params.toString()}`;
    window.history[replace ? "replaceState" : "pushState"]({}, "", url);
  }

  function openSection(section, push = true) {
    state.section = sections.includes(section) ? section : "home";
    writeUrl(!push);
    renderSection();
  }

  function renderSection() {
    document.querySelectorAll("[data-page]").forEach((page) => {
      page.classList.toggle("active", page.dataset.page === state.section);
    });
    document.querySelectorAll("[data-section]").forEach((link) => {
      link.classList.toggle("active", link.dataset.section === state.section);
    });
    document.getElementById("site-nav").classList.remove("open");
    document.getElementById("menu-toggle").setAttribute("aria-expanded", "false");
    const header = document.querySelector(".site-header");
    document.documentElement.style.setProperty(
      "--sticky-offset",
      `${header.offsetHeight + 12}px`,
    );
    window.scrollTo(0, 0);
  }

  function populateFilterControls() {
    document.querySelectorAll(".filter-category").forEach((select) => {
      const current = select.value || state.category;
      select.replaceChildren(new Option(t("explorer.allCategories"), ""));
      categories.forEach((category) => select.add(new Option(labelCategory(category), category)));
      select.value = current;
    });
    document.querySelectorAll(".filter-strategy").forEach((select) => {
      const current = select.value || state.strategy;
      select.replaceChildren(new Option(t("explorer.allStrategies"), ""));
      strategies.forEach((strategy) => select.add(new Option(labelStrategy(strategy), strategy)));
      select.value = current;
    });
    document.querySelectorAll(".filter-verification").forEach((select) => {
      const current = select.value || state.verified;
      select.replaceChildren(
        new Option(t("explorer.allVerification"), ""),
        new Option(t("explorer.verifiedOnly"), "yes"),
        new Option(t("explorer.unverifiedOnly"), "no"),
      );
      select.value = current;
    });
    document.querySelectorAll(".filter-search").forEach((input) => {
      input.value = state.q;
    });
  }

  function filteredEntries() {
    if (!state.entries) return [];
    const query = state.q.trim().toLocaleLowerCase();
    return state.entries.filter((entry) => {
      if (state.category && entry.category !== state.category) return false;
      if (state.strategy && entry.translation_strategy !== state.strategy) return false;
      if (state.verified && entry.human_checked !== state.verified) return false;
      if (!query) return true;
      return [
        entry.entry_id,
        entry.english_title,
        entry.chinese_title,
        entry.source_text,
        entry.target_text,
        entry.source_expression,
        entry.target_expression,
      ].some((value) => String(value || "").toLocaleLowerCase().includes(query));
    });
  }

  function formatPercentage(value, total) {
    return total ? `${((value / total) * 100).toFixed(1)}%` : "0.0%";
  }

  function highlightExpression(text, expression, languageCode) {
    const fragment = document.createDocumentFragment();
    if (!expression) {
      fragment.append(document.createTextNode(text));
      return fragment;
    }
    const lowerText = text.toLocaleLowerCase();
    const lowerExpression = expression.toLocaleLowerCase();
    let cursor = 0;
    let index = lowerText.indexOf(lowerExpression);
    if (index < 0) {
      fragment.append(document.createTextNode(text));
      return fragment;
    }
    while (index >= 0) {
      fragment.append(document.createTextNode(text.slice(cursor, index)));
      const button = document.createElement("button");
      button.type = "button";
      button.className = "expression-link";
      button.dataset.expressionSearch = expression;
      button.setAttribute("lang", languageCode);
      button.textContent = text.slice(index, index + expression.length);
      fragment.append(button);
      cursor = index + expression.length;
      index = lowerText.indexOf(lowerExpression, cursor);
    }
    fragment.append(document.createTextNode(text.slice(cursor)));
    return fragment;
  }

  function renderSummaryStats() {
    if (!state.summary) return;
    document.getElementById("stat-total").textContent = state.summary.row_count;
    document.getElementById("stat-verified").textContent = state.summary.verified_count;
    document.getElementById("stat-unverified").textContent = state.summary.unverified_count;
    document.getElementById("stat-coverage").textContent =
      `${state.summary.verification_coverage_percentage.toFixed(2)}%`;
  }

  function updateDataStatus() {
    const status = document.getElementById("data-status-text");
    const dot = document.querySelector(".status-dot");
    if (!state.summary) {
      status.textContent = "Loading corpus metadata…";
      return;
    }
    if (state.publicProjection) {
      dot.classList.remove("unavailable");
      status.textContent = publicT("status");
    } else if (state.localLoaded) {
      dot.classList.remove("unavailable");
      status.textContent = `${t("common.localDataBadge")} · ${t("common.dataLoaded")}`;
    } else {
      dot.classList.add("unavailable");
      status.textContent =
        `${t("common.aggregateBadge")} · ${t("common.corpusUnavailable")}`;
    }
    document.getElementById("integrity-hash").textContent = state.summary.corpus_sha256;
  }

  function activeFilterLabels() {
    const chips = [];
    if (state.q) chips.push(`${t("common.search")}: ${state.q}`);
    if (state.category) chips.push(labelCategory(state.category));
    if (state.strategy) chips.push(labelStrategy(state.strategy));
    if (state.verified) {
      chips.push(t(state.verified === "yes" ? "explorer.verifiedOnly" : "explorer.unverifiedOnly"));
    }
    return chips;
  }

  function renderActiveFilters(container) {
    container.replaceChildren();
    const chips = activeFilterLabels();
    if (!chips.length) {
      const empty = document.createElement("span");
      empty.className = "result-meta";
      empty.textContent = t("common.noActiveFilters");
      container.append(empty);
      return;
    }
    chips.forEach((label) => {
      const chip = document.createElement("span");
      chip.className = "filter-chip";
      chip.textContent = label;
      container.append(chip);
    });
  }

  function renderExplorer() {
    renderActiveFilters(document.getElementById("active-filters"));
    const resultsContainer = document.getElementById("corpus-results");
    const pagination = document.getElementById("pagination");
    const count = document.getElementById("result-count");
    const unavailable = document.getElementById("explorer-unavailable");
    const cardView = document.getElementById("corpus-results");
    const tableView = document.getElementById("corpus-table-view");
    document.querySelectorAll("[data-view-mode]").forEach((button) => {
      button.classList.toggle("active", button.dataset.viewMode === state.viewMode);
    });
    unavailable.hidden = state.localLoaded;
    if (!state.localLoaded) {
      resultsContainer.replaceChildren();
      tableView.hidden = true;
      pagination.replaceChildren();
      count.textContent = "";
      return;
    }
    document.getElementById("explorer-view-switch").hidden = state.publicProjection;
    document.querySelector('[data-page="explorer"] .filter-panel').hidden = state.publicProjection;
    if (state.publicProjection) {
      resultsContainer.replaceChildren();
      const notice = document.createElement("div");
      notice.className = "notice public-restriction";
      const heading = document.createElement("h2");
      heading.textContent = publicT("explorerTitle");
      const text = document.createElement("p");
      text.textContent = publicT("explorerNotice");
      notice.append(heading, text);
      resultsContainer.append(notice);
      tableView.hidden = true;
      pagination.replaceChildren();
      count.textContent = "";
      return;
    }
    const entries = filteredEntries();
    const pages = Math.max(1, Math.ceil(entries.length / pageSize));
    state.page = Math.min(state.page, pages);
    const start = (state.page - 1) * pageSize;
    const visible = entries.slice(start, start + pageSize);
    count.textContent = entries.length
      ? t("explorer.resultCount")
          .replace("{start}", String(start + 1))
          .replace("{end}", String(start + visible.length))
          .replace("{total}", String(entries.length))
      : `${entries.length} ${t("common.results")}`;
    resultsContainer.replaceChildren();
    cardView.hidden = state.viewMode !== "cards";
    tableView.hidden = state.viewMode !== "table";
    if (!visible.length) {
      const empty = document.createElement("div");
      empty.className = "notice";
      empty.textContent = t("explorer.noResults");
      resultsContainer.append(empty);
    } else if (state.viewMode === "cards") {
      visible.forEach((entry) => resultsContainer.append(renderEntry(entry)));
    } else {
      renderCorpusTable(visible);
    }
    renderPagination(pagination, state.page, pages);
  }

  function appendDefinition(list, label, value) {
    const wrapper = document.createElement("div");
    const dt = document.createElement("dt");
    dt.textContent = label;
    const dd = document.createElement("dd");
    dd.textContent = value;
    wrapper.append(dt, dd);
    list.append(wrapper);
  }

  function renderCorpusTable(entries) {
    const head = document.getElementById("corpus-table-head");
    const body = document.getElementById("corpus-table-body");
    head.replaceChildren();
    body.replaceChildren();
    [
      t("explorer.entry"),
      t("common.category"),
      t("common.strategy"),
      t("common.verified"),
      t("explorer.keyword"),
      t("common.source"),
      t("common.target"),
      t("explorer.unit"),
      t("explorer.tableActions"),
    ].forEach((label) => {
      const cell = document.createElement("th");
      cell.scope = "col";
      cell.textContent = label;
      head.append(cell);
    });
    entries.forEach((entry) => {
      const row = document.createElement("tr");
      const entryCell = document.createElement("td");
      const entryId = document.createElement("strong");
      entryId.textContent = entry.entry_id;
      const title = document.createElement("span");
      title.className = "table-subtitle";
      title.textContent = entry.english_title;
      entryCell.append(entryId, title);
      const values = [
        labelCategory(entry.category),
        labelStrategy(entry.translation_strategy),
        t(entry.human_checked === "yes" ? "common.verified" : "common.unverified"),
        entry.key_term,
        entry.source_expression,
        entry.target_expression,
        entry.unit,
      ];
      row.append(entryCell);
      values.forEach((value) => {
        const cell = document.createElement("td");
        cell.textContent = value;
        row.append(cell);
      });
      const actionCell = document.createElement("td");
      const button = document.createElement("button");
      button.type = "button";
      button.className = "button secondary compact";
      button.textContent = t("common.expand");
      button.setAttribute("aria-expanded", "false");
      actionCell.append(button);
      row.append(actionCell);
      const detailsRow = document.createElement("tr");
      detailsRow.className = "table-detail-row";
      detailsRow.hidden = true;
      const detailsCell = document.createElement("td");
      detailsCell.colSpan = 9;
      const details = document.createElement("div");
      details.className = "table-detail-content";
      const metadata = document.createElement("dl");
      metadata.className = "entry-meta";
      [
        [t("common.articleId"), entry.article_id],
        [t("common.date"), entry.publication_date.slice(0, 10)],
        [t("common.source"), entry.source],
        [t("common.humanStatus"), entry.human_checked],
        [t("explorer.unit"), entry.unit],
        [t("explorer.keyword"), entry.key_term],
        [t("explorer.sourceLocator"), `${entry.raw_source_locator} / ${entry.source_locator}`],
        [t("explorer.targetLocator"), `${entry.raw_target_locator} / ${entry.target_locator}`],
      ].forEach(([label, value]) => appendDefinition(metadata, label, value));
      const passages = document.createElement("div");
      passages.className = "entry-passages";
      const sourceSection = document.createElement("section");
      const sourceHeading = document.createElement("h3");
      sourceHeading.textContent = t("explorer.sourceText");
      const sourceText = document.createElement("p");
      sourceText.append(highlightExpression(entry.source_text, entry.source_expression, "en"));
      sourceSection.append(sourceHeading, sourceText);
      const targetSection = document.createElement("section");
      const targetHeading = document.createElement("h3");
      targetHeading.textContent = t("explorer.targetText");
      const targetText = document.createElement("p");
      targetText.lang = "zh-Hans";
      targetText.append(highlightExpression(entry.target_text, entry.target_expression, "zh-Hans"));
      targetSection.append(targetHeading, targetText);
      passages.append(sourceSection, targetSection);
      const mapping = document.createElement("p");
      const mappingLabel = document.createElement("strong");
      mappingLabel.textContent = `${t("explorer.mapping")}: `;
      mapping.append(mappingLabel, document.createTextNode(entry.conceptual_mapping));
      const evidence = document.createElement("div");
      evidence.className = "evidence-grid";
      [
        [t("explorer.sourceMip"), entry.source_mip_evidence],
        [t("explorer.targetMip"), entry.target_mip_evidence],
        [t("explorer.strategyEvidence"), entry.strategy_evidence],
        [t("explorer.rationale"), entry.short_coding_rationale],
        [t("explorer.sourceContext"), entry.source_paragraph],
        [t("explorer.targetContext"), entry.target_paragraph],
      ].forEach(([label, value], index) => {
        const section = document.createElement("section");
        if (index >= 4) section.classList.add("full-span");
        const heading = document.createElement("h4");
        heading.textContent = label;
        const text = document.createElement("p");
        text.textContent = value;
        if (index === 5) text.lang = "zh-Hans";
        section.append(heading, text);
        evidence.append(section);
      });
      details.append(metadata, passages, mapping, evidence);
      detailsCell.append(details);
      detailsRow.append(detailsCell);
      button.addEventListener("click", () => {
        const open = detailsRow.hidden;
        detailsRow.hidden = !open;
        button.setAttribute("aria-expanded", String(open));
        button.textContent = t(open ? "common.collapse" : "common.expand");
      });
      body.append(row, detailsRow);
    });
  }

  function renderEntry(entry) {
    const article = document.getElementById("entry-template").content.firstElementChild.cloneNode(true);
    article.querySelector(".entry-id").textContent =
      `${entry.entry_id} · ${t("common.queue")} ${entry.queue_rank}`;
    article.querySelector(".entry-title-en").textContent = entry.english_title;
    article.querySelector(".entry-title-zh").textContent = entry.chinese_title;
    const badges = article.querySelector(".entry-badges");
    [
      ["category", labelCategory(entry.category)],
      ["strategy", labelStrategy(entry.translation_strategy)],
      [
        entry.human_checked === "yes" ? "verified" : "unverified",
        t(entry.human_checked === "yes" ? "common.verified" : "common.unverified"),
      ],
    ].forEach(([kind, text]) => {
      const badge = document.createElement("span");
      badge.className = `badge ${kind}`;
      badge.textContent = text;
      badges.append(badge);
    });
    const metadata = article.querySelector(".entry-meta");
    [
      [t("common.articleId"), entry.article_id],
      [t("common.date"), entry.publication_date.slice(0, 10)],
      [t("common.source"), entry.source],
      [t("explorer.sourceLocator"), `${entry.raw_source_locator} / ${entry.source_locator}`],
      [t("explorer.targetLocator"), `${entry.raw_target_locator} / ${entry.target_locator}`],
    ].forEach(([label, value]) => {
      const wrapper = document.createElement("div");
      const dt = document.createElement("dt");
      dt.textContent = label;
      const dd = document.createElement("dd");
      dd.textContent = value;
      wrapper.append(dt, dd);
      metadata.append(wrapper);
    });
    article.querySelector(".source-label").textContent = t("explorer.sourcePassage");
    article.querySelector(".target-label").textContent = t("explorer.targetPassage");
    article.querySelector(".source-passage").append(
      highlightExpression(entry.source_text, entry.source_expression, "en"),
    );
    article.querySelector(".target-passage").append(
      highlightExpression(entry.target_text, entry.target_expression, "zh-Hans"),
    );
    article.querySelector("summary").textContent = t("explorer.evidence");
    article.querySelector(".mapping-label").textContent = t("explorer.mapping");
    article.querySelector(".mapping-value").textContent = entry.conceptual_mapping;
    article.querySelector(".source-mip-label").textContent = t("explorer.sourceMip");
    article.querySelector(".source-mip-value").textContent = entry.source_mip_evidence;
    article.querySelector(".target-mip-label").textContent = t("explorer.targetMip");
    article.querySelector(".target-mip-value").textContent = entry.target_mip_evidence;
    article.querySelector(".rationale-label").textContent = t("explorer.rationale");
    article.querySelector(".rationale-value").textContent = entry.short_coding_rationale;
    article.querySelector(".source-locator-label").textContent = t("explorer.sourceLocator");
    article.querySelector(".source-locator-value").textContent =
      `${entry.raw_source_locator} / ${entry.source_locator}`;
    article.querySelector(".target-locator-label").textContent = t("explorer.targetLocator");
    article.querySelector(".target-locator-value").textContent =
      `${entry.raw_target_locator} / ${entry.target_locator}`;
    article.querySelector(".source-context-label").textContent = t("explorer.sourceContext");
    article.querySelector(".target-context-label").textContent = t("explorer.targetContext");
    article.querySelector(".source-context-value").textContent = entry.source_paragraph;
    article.querySelector(".target-context-value").textContent = entry.target_paragraph;
    return article;
  }

  function renderPagination(container, current, pages) {
    container.replaceChildren();
    if (pages <= 1) return;
    const makeButton = (label, page, disabled = false, active = false) => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = label;
      button.disabled = disabled;
      button.classList.toggle("active", active);
      button.addEventListener("click", () => {
        state.page = page;
        writeUrl();
        renderExplorer();
      });
      return button;
    };
    container.append(makeButton("←", current - 1, current === 1));
    const start = Math.max(1, current - 2);
    const end = Math.min(pages, current + 2);
    for (let page = start; page <= end; page += 1) {
      container.append(makeButton(String(page), page, false, page === current));
    }
    container.append(makeButton("→", current + 1, current === pages));
  }

  function applyChartFilter(change) {
    if ("category" in change) {
      state.category = state.category === change.category ? "" : change.category;
    }
    if ("strategy" in change) {
      state.strategy = state.strategy === change.strategy ? "" : change.strategy;
    }
    state.page = 1;
    state.kwicPage = 1;
    state.distributionMode = "filtered";
    syncFilterControls();
    writeUrl();
    renderAll();
  }

  function aggregateForChart(entries) {
    if (entries) return entries;
    return null;
  }

  function contextSnippet(text, expression, width, languageCode) {
    const position = text.toLocaleLowerCase().indexOf(expression.toLocaleLowerCase());
    if (position < 0) {
      return { before: "", match: expression, after: "", found: false };
    }
    const expressionEnd = position + expression.length;
    let start = Math.max(0, position - width);
    let end = Math.min(text.length, expressionEnd + width);
    if (languageCode === "en") {
      if (start > 0 && !/\s/.test(text[start - 1])) {
        while (start < position && !/\s/.test(text[start])) start += 1;
      }
      while (start < position && /\s/.test(text[start])) start += 1;
      if (end < text.length && !/\s/.test(text[end])) {
        while (end > expressionEnd && !/\s/.test(text[end - 1])) end -= 1;
      }
      while (end > expressionEnd && /\s/.test(text[end - 1])) end -= 1;
    }
    const beforeText = text.slice(start, position);
    const afterText = text.slice(expressionEnd, end);
    return {
      before: `${start > 0 ? "… " : ""}${beforeText}`,
      match: text.slice(position, position + expression.length),
      after: `${afterText}${end < text.length ? " …" : ""}`,
      found: true,
    };
  }

  function appendKwicText(cell, snippet, languageCode) {
    cell.replaceChildren();
    if (!snippet.found) {
      cell.textContent = "—";
      return;
    }
    if (snippet.before) cell.append(document.createTextNode(snippet.before));
    const mark = document.createElement("mark");
    mark.lang = languageCode;
    mark.textContent = snippet.match;
    cell.append(mark);
    if (snippet.after) cell.append(document.createTextNode(snippet.after));
  }

  function renderKwicPagination(container, current, pages) {
    container.replaceChildren();
    if (pages <= 1) return;
    container.setAttribute("aria-label", t("visuals.kwicPaginationAria"));
    const makeButton = (label, page, disabled = false, active = false) => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = label;
      button.disabled = disabled;
      button.classList.toggle("active", active);
      button.addEventListener("click", () => {
        state.kwicPage = page;
        writeUrl();
        renderKwic(filteredEntries());
      });
      return button;
    };
    container.append(makeButton("←", current - 1, current === 1));
    const start = Math.max(1, current - 2);
    const end = Math.min(pages, current + 2);
    for (let page = start; page <= end; page += 1) {
      container.append(makeButton(String(page), page, false, page === current));
    }
    container.append(makeButton("→", current + 1, current === pages));
  }

  function renderKwic(entries) {
    const select = document.getElementById("kwic-keyword");
    const windowInput = document.getElementById("kwic-window");
    const windowOutput = document.getElementById("kwic-window-value");
    const head = document.getElementById("kwic-head");
    const body = document.getElementById("kwic-body");
    const count = document.getElementById("kwic-count");
    const pagination = document.getElementById("kwic-pagination");
    if (state.publicProjection) {
      select.replaceChildren(new Option(publicT("kwicDisabled"), ""));
      select.disabled = true;
      windowInput.disabled = true;
      head.replaceChildren();
      body.replaceChildren();
      const row = document.createElement("tr");
      const cell = document.createElement("td");
      cell.colSpan = 4;
      cell.className = "empty-cell public-restriction";
      cell.textContent = publicT("kwicNotice");
      row.append(cell);
      body.append(row);
      count.textContent = "";
      pagination.replaceChildren();
      return;
    }
    const keywordCounts = new Map();
    entries.forEach((entry) => {
      keywordCounts.set(entry.key_term, (keywordCounts.get(entry.key_term) || 0) + 1);
    });
    const keywords = [...keywordCounts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([keyword]) => keyword);
    const requestedKeyword = state.kwicKeyword;
    const current = requestedKeyword || keywords[0] || "";
    const displayedKeywords = [...keywords];
    if (requestedKeyword && !displayedKeywords.includes(requestedKeyword)) {
      displayedKeywords.unshift(requestedKeyword);
    }
    select.replaceChildren();
    displayedKeywords.forEach((keyword) => {
      select.add(
        new Option(
          `${keyword} (${keywordCounts.get(keyword) || 0})`,
          keyword,
        ),
      );
    });
    select.value = current;
    select.disabled = !keywords.length;
    windowInput.value = String(state.kwicWindow);
    windowOutput.value = String(state.kwicWindow);
    windowOutput.textContent = `${state.kwicWindow} ${t("visuals.characters")}`;
    const headerRow = document.createElement("tr");
    [
      t("explorer.entry"),
      t("visuals.keywordLabel"),
      t("visuals.sourceKwic"),
      t("visuals.targetKwic"),
    ].forEach((label) => {
      const th = document.createElement("th");
      th.scope = "col";
      th.textContent = label;
      headerRow.append(th);
    });
    head.replaceChildren(headerRow);
    body.replaceChildren();
    const matches = current ? entries.filter((entry) => entry.key_term === current) : [];
    const pages = Math.max(1, Math.ceil(matches.length / pageSize));
    state.kwicPage = Math.min(state.kwicPage, pages);
    const start = (state.kwicPage - 1) * pageSize;
    const visibleMatches = matches.slice(start, start + pageSize);
    visibleMatches.forEach((entry) => {
      const row = document.createElement("tr");
      const idCell = document.createElement("td");
      const idLink = document.createElement("a");
      idLink.className = "entry-jump";
      idLink.href = `?section=explorer&view=cards&q=${encodeURIComponent(entry.entry_id)}`;
      idLink.dataset.expressionSearch = entry.entry_id;
      idLink.dataset.entryJump = "true";
      idLink.textContent = `${entry.entry_id} · ${entry.queue_rank}`;
      idLink.setAttribute(
        "aria-label",
        t("explorer.openEntryAria").replace("{entry}", entry.entry_id),
      );
      idCell.append(idLink);
      const keywordCell = document.createElement("td");
      keywordCell.textContent = entry.key_term;
      const sourceCell = document.createElement("td");
      sourceCell.className = "kwic-context";
      appendKwicText(
        sourceCell,
        contextSnippet(entry.source_text, entry.source_expression, state.kwicWindow, "en"),
        "en",
      );
      const targetCell = document.createElement("td");
      targetCell.className = "kwic-context";
      targetCell.lang = "zh-Hans";
      appendKwicText(
        targetCell,
        contextSnippet(entry.target_text, entry.target_expression, state.kwicWindow, "zh-Hans"),
        "zh-Hans",
      );
      row.append(idCell, keywordCell, sourceCell, targetCell);
      body.append(row);
    });
    if (!matches.length) {
      const row = document.createElement("tr");
      const cell = document.createElement("td");
      cell.colSpan = 4;
      cell.className = "empty-cell";
      cell.textContent = t("visuals.noKwic");
      row.append(cell);
      body.append(row);
    }
    count.textContent = matches.length
      ? t("visuals.kwicResultCount")
          .replace("{start}", String(start + 1))
          .replace("{end}", String(start + visibleMatches.length))
          .replace("{total}", String(matches.length))
      : `${matches.length} ${t("common.results")}`;
    renderKwicPagination(pagination, state.kwicPage, pages);
  }

  function renderChartContext(container, displayedCount, overallCount, percentageText) {
    const labels = activeFilterLabels();
    const denominator = state.distributionMode === "overall"
      ? t("visuals.overallDenominator").replace("{n}", String(overallCount))
      : t("visuals.filteredDenominator")
          .replace("{n}", String(displayedCount))
          .replace("{total}", String(overallCount));
    const filters = labels.length
      ? t(
          state.distributionMode === "overall"
            ? "visuals.retainedFiltersLabel"
            : "visuals.activeFiltersLabel",
        ).replace("{filters}", labels.join(" · "))
      : t("visuals.activeFiltersLabel").replace("{filters}", t("visuals.noneLabel"));
    const denominatorNode = document.createElement("strong");
    denominatorNode.textContent = denominator;
    const filterNode = document.createElement("span");
    filterNode.textContent = filters;
    const percentageNode = document.createElement("small");
    percentageNode.textContent = percentageText;
    container.replaceChildren(denominatorNode, filterNode, percentageNode);
  }

  function renderVisualisations() {
    renderActiveFilters(document.getElementById("visual-active-filters"));
    document.querySelectorAll("[data-dist-mode]").forEach((button) => {
      button.classList.toggle(
        "active",
        button.dataset.distMode === state.distributionMode,
      );
      button.setAttribute(
        "aria-pressed",
        String(button.dataset.distMode === state.distributionMode),
      );
    });
    document.getElementById("distribution-mode").setAttribute(
      "aria-label",
      t("visuals.distributionModeLabel"),
    );
    document.getElementById("distribution-mode-note").textContent =
      t(
        state.distributionMode === "overall"
          ? "visuals.overallModeNote"
          : "visuals.filteredModeNote",
      );
    const overallEntries = state.localLoaded ? state.entries : null;
    const filtered = state.localLoaded ? filteredEntries() : null;
    const entries =
      state.distributionMode === "overall" ? overallEntries : filtered;
    const overallCount = overallEntries?.length ?? state.summary.row_count;
    const total = entries ? entries.length : 0;
    document.getElementById("bar-total").textContent = `${total} ${t("common.results")}`;
    document.getElementById("strategy-total").textContent = `${total} ${t("common.results")}`;
    const imagePreservation = document.getElementById("image-preservation-summary");
    if (entries) {
      const t1 = entries.filter((entry) => entry.translation_strategy === "T1").length;
      const preserved = entries.filter(
        (entry) => entry.translation_strategy === "T1" || entry.translation_strategy === "T2",
      ).length;
      imagePreservation.textContent = t("visuals.imagePreservationSummary")
        .replace("{t1}", String(t1))
        .replace("{preserved}", String(preserved))
        .replace("{total}", String(total))
        .replace("{percentage}", formatPercentage(preserved, total));
    } else {
      imagePreservation.textContent = "";
    }
    const labels = {
      category: labelCategory,
      strategy: labelStrategy,
      barAria: t("visuals.barAria"),
      sankeyAria: t("visuals.sankeyAria"),
      heatmapAria: t("visuals.heatmapAria"),
      categoryLegend: t("visuals.categoryLegend"),
      strategyLegend: t("visuals.strategyLegend"),
      zeroFrequency: t("visuals.zeroFrequency"),
      undefinedPercent: t("visuals.undefinedPercent"),
      undefinedPercentage: t("visuals.undefinedPercentage"),
      withinCategoryContext: t("visuals.withinCategoryContext"),
      to: t("visuals.to"),
      heatFormula: t("visuals.heatFormula"),
    };
    const percentageText = t(
      state.distributionMode === "overall"
        ? "visuals.percentScopeAll"
        : "visuals.percentScopeFiltered",
    ).replace("{n}", String(total));
    [
      "bar-context",
      "strategy-context",
      "sankey-context",
    ].forEach((id) => {
      renderChartContext(document.getElementById(id), total, overallCount, percentageText);
    });
    renderChartContext(
      document.getElementById("heatmap-context"),
      total,
      overallCount,
      t("visuals.heatmapPercentScope").replace("{n}", String(total)),
    );
    renderChartContext(
      document.getElementById("kwic-context"),
      total,
      overallCount,
      t("visuals.kwicDistributionScope").replace("{n}", String(total)),
    );

    if (entries) {
      CHARTS.renderBar(document.getElementById("bar-chart"), entries, labels, applyChartFilter);
      CHARTS.renderStrategySummary(document.getElementById("strategy-summary"), entries, labels, applyChartFilter);
      CHARTS.renderSankey(document.getElementById("sankey-chart"), entries, labels, applyChartFilter);
      CHARTS.renderHeatmap(
        document.getElementById("heatmap-chart"),
        entries,
        labels,
        state.heatMode,
        applyChartFilter,
      );
      renderKwic(entries);
    } else {
      const fallback = document.createElement("p");
      fallback.className = "notice";
      fallback.textContent = t("common.corpusUnavailable");
      ["bar-chart", "strategy-summary", "sankey-chart", "heatmap-chart"].forEach((id) => {
        document.getElementById(id).replaceChildren(fallback.cloneNode(true));
      });
      document.getElementById("kwic-keyword").disabled = true;
      document.getElementById("kwic-head").replaceChildren();
      const row = document.createElement("tr");
      const cell = document.createElement("td");
      cell.colSpan = 4;
      cell.className = "empty-cell";
      cell.textContent = t("common.corpusUnavailable");
      row.append(cell);
      document.getElementById("kwic-body").replaceChildren(row);
      document.getElementById("kwic-count").textContent = "";
      document.getElementById("kwic-pagination").replaceChildren();
    }
  }

  function appendCodebookCell(container, value) {
    const paragraphs = String(value).split("\n").filter((line) => line.trim());
    paragraphs.forEach((line) => {
      const paragraph = document.createElement("p");
      paragraph.textContent = line;
      container.append(paragraph);
    });
  }

  function exampleStatusForRow(row, itemId) {
    const label = String(row[0]).toLocaleLowerCase();
    const content = String(row[1]);
    if (/Constructed|CONSTRUCTED|構築/i.test(content)) {
      return { key: "codebook.constructedIllustrative", className: "illustrative" };
    }
    if (/Calibration|Context row|文章 \d+/i.test(content)) {
      return { key: "codebook.provisionalCalibration", className: "provisional" };
    }
    if (label.includes("positive") || label.includes("正向")) {
      return { key: "codebook.authenticCorpus", className: "authentic" };
    }
    if (label.includes("negative") || label.includes("反向")) {
      return { key: "codebook.illustrativeCounterexample", className: "illustrative" };
    }
    if (label.includes("boundary") || label.includes("邊界")) {
      return { key: "codebook.illustrativeBoundary", className: "illustrative" };
    }
    return null;
  }

  function renderCodebookTable(item) {
    const rows = state.language === "en" ? item.rows : item["zh-Hant"];
    const wrapper = document.createElement("div");
    wrapper.className = "table-wrap";
    const table = document.createElement("table");
    table.className = "data-table codebook-document-table";
    const thead = document.createElement("thead");
    const headRow = document.createElement("tr");
    rows[0].forEach((value) => {
      const th = document.createElement("th");
      th.scope = "col";
      th.textContent = value;
      headRow.append(th);
    });
    thead.append(headRow);
    const tbody = document.createElement("tbody");
    rows.slice(1).forEach((row) => {
      const tr = document.createElement("tr");
      row.forEach((value, index) => {
        const td = document.createElement("td");
        appendCodebookCell(td, value);
        if (index === 0) {
          const status = exampleStatusForRow(row, item.id);
          if (status) {
            const badge = document.createElement("span");
            badge.className = `example-status ${status.className}`;
            badge.textContent = t(status.key);
            td.append(badge);
          }
        }
        tr.append(td);
      });
      tbody.append(tr);
    });
    table.append(thead, tbody);
    wrapper.append(table);
    return wrapper;
  }

  function renderCodebookParagraph(item) {
    const language = state.language === "en" ? "en" : "zh-Hant";
    const text = item[language];
    const node = document.createElement(
      item.level === 3 ? "h3" : item.kind === "code" ? "code" : "p",
    );
    node.textContent = text;
    node.classList.add(`codebook-${item.kind}`);
    return node;
  }

  function renderCodebook() {
    const root = document.getElementById("approved-codebook");
    const sourceName = document.getElementById("codebook-source-name");
    const sourceMeta = document.getElementById("codebook-source-meta");
    const currentStatus = document.getElementById("codebook-current-status");
    if (!state.codebookDocument) {
      const notice = document.createElement("p");
      notice.className = "notice";
      notice.textContent = t("codebook.documentUnavailable");
      root.replaceChildren(notice);
      sourceName.textContent = "Codebook_V4_Revised.docx";
      sourceMeta.textContent = "";
      currentStatus.textContent = "";
      return;
    }

    const language = state.language === "en" ? "en" : "zh-Hant";
    const metadata = state.codebookDocument.metadata;
    sourceName.textContent = metadata.source_file;
    sourceMeta.textContent = t("codebook.sourceMetadata")
      .replace("{paragraphs}", String(metadata.paragraph_count))
      .replace("{tables}", String(metadata.table_count))
      .replace("{hash}", metadata.source_sha256);
    if (state.publicProjection) {
      sourceMeta.textContent = `${sourceMeta.textContent} · ${publicT("codebookNote")}`;
    }
    currentStatus.textContent = t("codebook.currentStatus")
      .replace("{entries}", String(state.summary.row_count))
      .replace("{verified}", String(state.summary.verified_count))
      .replace("{unverified}", String(state.summary.unverified_count))
      .replace("{t1}", String(state.summary.strategies.T1))
      .replace("{t2}", String(state.summary.strategies.T2))
      .replace("{t5}", String(state.summary.strategies.T5));
    root.replaceChildren();
    const items = state.codebookDocument.items.filter((item) => item.id !== "p0");
    let currentSection = null;
    items.forEach((item) => {
      if (
        item.kind === "heading"
        && item.level === 2
        && String(item.en).startsWith("12. References")
      ) {
        return;
      }
      if (item.kind === "heading" && item.level === 2) {
        const details = document.createElement("details");
        details.className = "codebook-document-section";
        const summary = document.createElement("summary");
        summary.textContent = item[language];
        details.append(summary);
        root.append(details);
        currentSection = details;
        return;
      }
      if (!currentSection) {
        currentSection = document.createElement("section");
        currentSection.className = "codebook-document-section";
        root.append(currentSection);
      }
      if (item.kind === "table") {
        currentSection.append(renderCodebookTable(item));
      } else {
        currentSection.append(renderCodebookParagraph(item));
      }
    });
    root.querySelector("details")?.setAttribute("open", "");
  }

  function appendLinkedText(element, text) {
    const pattern = /(https?:\/\/[^\s<]+)/g;
    let cursor = 0;
    for (const match of text.matchAll(pattern)) {
      element.append(document.createTextNode(text.slice(cursor, match.index)));
      const link = document.createElement("a");
      link.href = match[0];
      link.textContent = match[0];
      link.rel = "noopener";
      element.append(link);
      cursor = match.index + match[0].length;
    }
    element.append(document.createTextNode(text.slice(cursor)));
  }

  function renderReportDocument(rootId, reportKey, metadataNameId, metadataId) {
    const root = document.getElementById(rootId);
    const sourceName = document.getElementById(metadataNameId);
    const sourceMeta = document.getElementById(metadataId);
    const report = state.reportDocument;
    const i18nKey = reportKey === "learning_report" ? "learning" : "ai";
    if (!report) {
      sourceName.textContent = "Learning Report.docx";
      sourceMeta.textContent = "";
      const notice = document.createElement("p");
      notice.className = "notice";
      notice.textContent = t(`${i18nKey}.unavailable`);
      root.replaceChildren(notice);
      return;
    }
    const metadata = report.metadata;
    const blocks = report[reportKey];
    sourceName.textContent = metadata.source_file;
    sourceMeta.textContent = t(`${i18nKey}.sourceMetadata`)
      .replace("{paragraphs}", String(metadata.source_paragraph_count))
      .replace("{blocks}", String(blocks.length))
      .replace("{hash}", metadata.source_sha256);
    if (state.publicProjection) {
      sourceMeta.textContent = `${sourceMeta.textContent} · ${publicT("reportNote")}`;
    }
    root.replaceChildren();
    blocks.forEach((block) => {
      const tag =
        block.kind === "report_title"
          ? "h2"
          : block.kind === "section_heading"
            ? "h2"
            : block.kind === "subsection_heading"
              ? "h3"
              : block.kind === "prompt_excerpt"
                || block.kind === "bilingual_example"
                ? "blockquote"
                : "p";
      const element = document.createElement(tag);
      element.className = `report-${block.kind}`;
      element.dataset.sourceParagraph = String(block.source_paragraph_index);
      appendLinkedText(element, block.text);
      root.append(element);
    });
  }

  function renderReports() {
    renderReportDocument(
      "learning-report-content",
      "learning_report",
      "learning-source-name",
      "learning-source-meta",
    );
    renderReportDocument(
      "ai-declaration-content",
      "ai_declaration",
      "ai-source-name",
      "ai-source-meta",
    );
  }

  function addMetric(container, label, value) {
    const item = document.createElement("div");
    const dt = document.createElement("span");
    dt.textContent = label;
    const dd = document.createElement("strong");
    dd.textContent = String(value);
    item.append(dt, dd);
    container.append(item);
  }

  function renderMethodology() {
    const data = state.methodology;
    if (!data) return;
    const units = document.getElementById("methodology-units");
    units.replaceChildren();
    const addUnitCard = (label, value, note) => {
      const card = document.createElement("div");
      card.className = "unit-card";
      const valueNode = document.createElement("strong");
      valueNode.textContent = value;
      const labelNode = document.createElement("span");
      labelNode.textContent = label;
      const noteNode = document.createElement("small");
      noteNode.textContent = note;
      card.append(valueNode, labelNode, noteNode);
      units.append(card);
    };
    addUnitCard(
      t("methodology.articlesUnit"),
      t("methodology.articlesUnitValue")
        .replace("{original}", data.cleaning.original_records.toLocaleString())
        .replace("{cleaned}", data.cleaning.cleaned_records.toLocaleString())
        .replace("{eligible}", data.cleaning.eligible_articles.toLocaleString()),
      t("methodology.articlesUnitNote"),
    );
    addUnitCard(
      t("methodology.keywordOccurrencesUnit"),
      data.rule_based_collection.keyword_occurrences.toLocaleString(),
      t("methodology.keywordOccurrencesUnitNote"),
    );
    addUnitCard(
      t("methodology.candidatesUnit"),
      data.rule_based_collection.candidate_population.toLocaleString(),
      t("methodology.candidatesUnitNote"),
    );
    addUnitCard(
      t("methodology.annotationUnitsUnit"),
      data.contextual_rescreen.eligible_in_continuous_prefix.toLocaleString(),
      t("methodology.annotationUnitsUnitNote"),
    );
    addUnitCard(
      t("methodology.seedsUnit"),
      [
        data.seeds.preliminary_context,
        data.seeds.pilot,
        data.seeds.final_sampling,
        data.seeds.manual_verification,
        data.seeds.v4_additional_review,
      ].join(" · "),
      t("methodology.seedsUnitNote"),
    );

    const workflow = document.getElementById("workflow-diagram");
    workflow.replaceChildren();
    const workflowSteps = [
      ["collection", data.cleaning.original_records],
      ["cleaning", data.cleaning.cleaned_records],
      ["eligibility", data.cleaning.eligible_articles],
      ["pilot", data.pilot.screened],
      ["revision", "V4"],
      ["sampling", data.rule_based_collection.candidate_population],
      ["contextual", data.contextual_rescreen.final_stop_rank],
      ["expansion", data.v4_final.added_entries],
      ["verification", data.verification.final_corpus_confirmed],
      ["correction", data.verification.audit_records],
      ["final", state.summary?.row_count ?? "—"],
    ];
    workflowSteps.forEach(([key, value], index) => {
      const step = document.createElement("div");
      step.className = "workflow-step";
      const number = document.createElement("span");
      number.className = "workflow-number";
      number.textContent = String(index + 1);
      const text = document.createElement("div");
      const heading = document.createElement("strong");
      heading.textContent = t(`methodology.steps.${key}`);
      const metric = document.createElement("small");
      metric.textContent = String(value);
      text.append(heading, metric);
      step.append(number, text);
      workflow.append(step);
    });

    const seeds = document.getElementById("methodology-seeds");
    seeds.replaceChildren();
    [
      ["seedPreliminary", data.seeds.preliminary_context],
      ["seedPilot", data.seeds.pilot],
      ["seedFinal", data.seeds.final_sampling],
      ["seedVerification", data.seeds.manual_verification],
      ["seedAdditional", data.seeds.v4_additional_review],
    ].forEach(([key, value]) => addMetric(seeds, t(`methodology.${key}`), value));

    const source = document.getElementById("methodology-source");
    source.replaceChildren();
    addMetric(source, t("methodology.originalRecords"), data.cleaning.original_records);
    addMetric(source, t("methodology.cleanedRecords"), data.cleaning.cleaned_records);
    addMetric(source, t("methodology.eligibleArticles"), data.cleaning.eligible_articles);
    addMetric(source, t("methodology.duplicateRecords"), data.cleaning.duplicates_removed);
    addMetric(source, t("methodology.htmlBefore"), data.cleaning.html_records_before);
    addMetric(source, t("methodology.htmlAfter"), data.cleaning.html_records_after);
    addMetric(source, t("methodology.unresolvedMarkers"), data.cleaning.unresolved_markers);
    addMetric(source, t("methodology.v3BaselineEntries"), data.v3_baseline.entries);
    addMetric(source, t("methodology.v3Verified"), data.v3_baseline.human_checked_yes);
    addMetric(source, t("methodology.v4FinalEntries"), data.v4_final.entries);
    const eligibleNote = document.createElement("p");
    eligibleNote.textContent = t("methodology.eligibleArticlesNote");
    source.append(eligibleNote);
    const rule = document.createElement("p");
    rule.textContent =
      state.language === "en"
        ? `Initial retrieval used ${data.rule_based_collection.keyword_rules} predefined keyword rules in ${data.rule_based_collection.retrieval_groups} retrieval groups, including documented inflections. The final sample used no category or strategy quotas.`
        : `初始檢索在 ${data.rule_based_collection.retrieval_groups} 個檢索組中使用 ${data.rule_based_collection.keyword_rules} 條既定關鍵詞規則，並納入已記錄的詞形變化。最終樣本不設類別或策略配額。`;
    source.append(rule);

    const ruleBased = document.getElementById("methodology-rule-based");
    ruleBased.replaceChildren();
    [
      ["keywordOccurrences", data.rule_based_collection.keyword_occurrences],
      ["priorInspected", data.rule_based_collection.prior_inspected_exclusions],
      ["candidatePopulation", data.rule_based_collection.candidate_population],
      ["screenedCandidates", data.rule_based_collection.screened_candidates],
      ["acceptedCandidates", data.rule_based_collection.accepted],
      ["excludedCandidates", data.rule_based_collection.excluded],
      ["uncertainCandidates", data.rule_based_collection.uncertain],
      ["pilotQueue", data.pilot.queue],
      ["pilotScreened", data.pilot.screened],
      ["pilotReviewed", data.pilot.human_reviewed],
      ["pilotRetained", data.pilot.retained],
      ["pilotManualVerified", data.pilot.manual_source_verification_completed],
    ].forEach(([key, value]) => addMetric(ruleBased, t(`methodology.${key}`), value));
    const eligibilityRules = document.createElement("ul");
    eligibilityRules.className = "method-rules";
    (
      state.language === "en"
        ? [
            "Whole-word, case-insensitive keyword matching with documented inflected forms.",
            "Eligible articles require usable English and Chinese bodies, paragraph_count_match=true and has_corruption=false.",
            "Paragraph-count equality is treated only as a preliminary alignment indicator.",
            "The contextual re-screen follows the fixed queue sequentially without category or strategy quotas.",
          ]
        : [
            "採不分大小寫的全詞匹配，並包含已記錄的詞形變化。",
            "合格文章須有可用的英文與中文正文、paragraph_count_match=true，且 has_corruption=false。",
            "段落數相同只作為初步對齊指標。",
            "脈絡重篩依固定佇列順序進行，不設類別或策略配額。",
          ]
    ).forEach((text) => {
      const item = document.createElement("li");
      item.textContent = text;
      eligibilityRules.append(item);
    });
    ruleBased.append(eligibilityRules);

    const contextual = document.getElementById("methodology-contextual");
    contextual.replaceChildren();
    [
      ["contextualDecisions", data.contextual_rescreen.documented_decisions],
      ["contextualAccepted", data.contextual_rescreen.accepted_decisions],
      ["contextualExcluded", data.contextual_rescreen.excluded_decisions],
      ["continuousPrefixDecisions", data.contextual_rescreen.continuous_prefix_decisions],
      ["continuousPrefixAccepted", data.contextual_rescreen.continuous_prefix_accepted],
      ["continuousPrefixExcluded", data.contextual_rescreen.continuous_prefix_excluded],
      ["laterAuditDecisions", data.contextual_rescreen.later_audit_decisions],
      ["replacementQueueRank", data.contextual_rescreen.replacement_queue_rank],
      ["finalStopRank", data.contextual_rescreen.final_stop_rank],
      ["eligibleInPrefix", data.contextual_rescreen.eligible_in_continuous_prefix],
      ["eligibleBeyond", data.contextual_rescreen.eligible_beyond_stop],
    ].forEach(([key, value]) => addMetric(contextual, t(`methodology.${key}`), value));
    const scopeNote = document.createElement("p");
    scopeNote.textContent = t("methodology.contextualScopeNote")
      .replace("{stop}", String(data.contextual_rescreen.final_stop_rank))
      .replace("{prefix}", String(data.contextual_rescreen.continuous_prefix_decisions))
      .replace("{accepted}", String(data.contextual_rescreen.continuous_prefix_accepted))
      .replace("{excluded}", String(data.contextual_rescreen.continuous_prefix_excluded))
      .replace("{documented}", String(data.contextual_rescreen.documented_decisions))
      .replace("{later}", String(data.contextual_rescreen.later_audit_decisions))
      .replace("{replacement}", String(data.contextual_rescreen.replacement_queue_rank));
    contextual.append(scopeNote);
    const paragraphNote = document.createElement("p");
    paragraphNote.textContent = t("methodology.exceptionNote");
    contextual.append(paragraphNote);

    const rejectionHead = document.getElementById("methodology-rejection-head");
    const rejectionBody = document.getElementById("methodology-rejection-body");
    const rejectionHeader = document.createElement("tr");
    [t("methodology.exclusionReason"), t("common.frequency")].forEach((label) => {
      const th = document.createElement("th");
      th.scope = "col";
      th.textContent = label;
      rejectionHeader.append(th);
    });
    rejectionHead.replaceChildren(rejectionHeader);
    rejectionBody.replaceChildren();
    Object.entries(data.contextual_rescreen.exclusion_reasons)
      .sort((a, b) => b[1] - a[1])
      .forEach(([reason, value]) => {
        const row = document.createElement("tr");
        const label = document.createElement("td");
        label.textContent =
          I18N[state.language].methodology.rejectionReasons[reason] || reason.replaceAll("_", " ");
        const count = document.createElement("td");
        count.textContent = String(value);
        row.append(label, count);
        rejectionBody.append(row);
      });

    const revisionRoot = document.getElementById("methodology-revisions");
    revisionRoot.replaceChildren();
    const revisions = [
      ["v1.0", "2026-11-28", {
        en: "Initial MIP, M1–M5 and T1–T6 operational framework.",
        zh: "初步 MIP、M1–M5 與 T1–T6 操作框架。",
      }],
      ["v1.1", "2026-11-28", {
        en: "Target-language MIP, separate annotation units, T4 and Deletion refinement.",
        zh: "加入目標語 MIP、分離標註單位，並修訂 T4 與省略規則。",
      }],
      ["v2.0", "2026-11-28", {
        en: "Consolidated human-confirmed pilot boundary decisions.",
        zh: "整合經人工確認的先導邊界判定。",
      }],
      ["v2.1", "2026-11-28", {
        en: "Frozen systematic decision procedure and final sampling protocol.",
        zh: "凍結系統化判定程序與最終抽樣方案。",
      }],
      ["V21-EX", "2026-11-28/29", {
        en: "Executed sampling, contextual re-screening, verification and final freeze.",
        zh: "執行抽樣、脈絡重篩、人工核驗與最終凍結。",
      }],
      ["V2.2", "2026-12-03", {
        en: "Revised category and strategy boundaries; expanded contextual screening.",
        zh: "修訂類別與策略邊界，並擴充脈絡篩選。",
      }],
      ["V4", "2026-12-04", {
        en: "Expanded to 1,000 entries; completed review, verification, validation and freeze.",
        zh: "擴充至 1,000 個條目，並完成審查、核驗、驗證與凍結。",
      }],
    ];
    const list = document.createElement("ol");
    list.className = "revision-list";
    revisions.forEach(([version, date, summary]) => {
      const item = document.createElement("li");
      const heading = document.createElement("strong");
      heading.textContent = `${version} · ${date}`;
      const text = document.createElement("span");
      text.textContent = summary[state.language === "en" ? "en" : "zh"];
      item.append(heading, text);
      list.append(item);
    });
    revisionRoot.append(list);

    const verification = document.getElementById("methodology-verification");
    verification.replaceChildren();
    [
      ["auditRecords", data.verification.audit_records],
      ["finalConfirmed", data.verification.final_corpus_confirmed],
      ["excludedAudit", data.verification.excluded_audit_confirmed],
      ["lineageApproved", data.verification.lineage_approved],
      ["seedVerification", data.seeds.manual_verification],
      ["seedAdditional", data.seeds.v4_additional_review],
      ["humanCheckedYes", data.verification.human_checked_yes],
      ["humanCheckedNo", data.verification.human_checked_no],
      ["targetedReviewEntries", data.verification.targeted_review_entries],
      ["targetedReviewApproved", data.verification.targeted_review_approved],
      ["targetedStrategyChanges", data.verification.targeted_strategy_changes],
      ["targetedAlignmentCorrections", data.verification.targeted_alignment_corrections],
      ["targetedReviewHumanChecked", data.verification.targeted_review_human_checked_yes],
    ].forEach(([key, value]) => {
      const label = key === "humanCheckedYes"
        ? t("common.verified")
        : key === "humanCheckedNo"
          ? t("common.unverified")
          : t(`methodology.${key}`);
      addMetric(verification, label, value);
    });
    const coverage = document.createElement("p");
    coverage.textContent =
      state.language === "en"
        ? `${data.verification.coverage_percentage}% of frozen-corpus entries are manually verified; ${data.verification.human_checked_no} retain human_checked=no.`
        : `凍結語料中有 ${data.verification.coverage_percentage}% 已完成人工核驗；另有 ${data.verification.human_checked_no} 筆維持 human_checked=no。`;
    verification.append(coverage);
  }

  function renderAll() {
    renderSection();
    renderSummaryStats();
    renderExplorer();
    renderVisualisations();
    renderCodebook();
    renderMethodology();
    renderReports();
  }

  function syncFilterControls() {
    document.querySelectorAll(".filter-search").forEach((input) => { input.value = state.q; });
    document.querySelectorAll(".filter-category").forEach((select) => { select.value = state.category; });
    document.querySelectorAll(".filter-strategy").forEach((select) => { select.value = state.strategy; });
    document.querySelectorAll(".filter-verification").forEach((select) => { select.value = state.verified; });
  }

  function resetFilters() {
    state.q = "";
    state.category = "";
    state.strategy = "";
    state.verified = "";
    state.page = 1;
    state.kwicPage = 1;
    state.distributionMode = "overall";
    syncFilterControls();
    writeUrl();
    renderAll();
  }

  function bindEvents() {
    document.querySelectorAll("[data-section]").forEach((link) => {
      link.addEventListener("click", (event) => {
        event.preventDefault();
        openSection(link.dataset.section, true);
      });
    });
    document.querySelectorAll(".filter-search").forEach((input) => {
      input.addEventListener("input", () => {
        clearTimeout(searchTimer);
        searchTimer = setTimeout(() => {
          state.q = input.value;
          state.page = 1;
          state.kwicPage = 1;
          state.distributionMode = "filtered";
          syncFilterControls();
          writeUrl();
          renderAll();
        }, 180);
      });
    });
    document.querySelectorAll(".filter-category").forEach((select) => {
      select.addEventListener("change", () => {
        state.category = select.value;
        state.page = 1;
        state.kwicPage = 1;
        state.distributionMode = "filtered";
        syncFilterControls();
        writeUrl();
        renderAll();
      });
    });
    document.querySelectorAll(".filter-strategy").forEach((select) => {
      select.addEventListener("change", () => {
        state.strategy = select.value;
        state.page = 1;
        state.kwicPage = 1;
        state.distributionMode = "filtered";
        syncFilterControls();
        writeUrl();
        renderAll();
      });
    });
    document.querySelectorAll(".filter-verification").forEach((select) => {
      select.addEventListener("change", () => {
        state.verified = select.value;
        state.page = 1;
        state.kwicPage = 1;
        state.distributionMode = "filtered";
        syncFilterControls();
        writeUrl();
        renderAll();
      });
    });
    document.querySelectorAll(".filter-reset").forEach((button) => {
      button.addEventListener("click", resetFilters);
    });
    document.querySelectorAll("[data-heat-mode]").forEach((button) => {
      button.addEventListener("click", () => {
        state.heatMode = button.dataset.heatMode;
        document.querySelectorAll("[data-heat-mode]").forEach((item) => {
          item.classList.toggle("active", item === button);
        });
        renderVisualisations();
      });
    });
    document.querySelectorAll("[data-dist-mode]").forEach((button) => {
      button.addEventListener("click", () => {
        state.distributionMode = button.dataset.distMode;
        writeUrl();
        renderVisualisations();
      });
    });
    document.getElementById("visual-reset-all").addEventListener("click", resetFilters);
    document.querySelectorAll("[data-view-mode]").forEach((button) => {
      button.addEventListener("click", () => {
        state.viewMode = button.dataset.viewMode;
        state.page = 1;
        writeUrl();
        renderExplorer();
      });
    });
    document.getElementById("kwic-keyword").addEventListener("change", (event) => {
      state.kwicKeyword = event.target.value;
      state.kwicPage = 1;
      writeUrl();
      renderVisualisations();
    });
    document.getElementById("kwic-window").addEventListener("input", (event) => {
      state.kwicWindow = Number(event.target.value);
      state.kwicPage = 1;
      writeUrl();
      renderVisualisations();
    });
    document.addEventListener("click", (event) => {
      const expression = event.target.closest("[data-expression-search]");
      if (!expression) return;
      event.preventDefault();
      state.q = expression.dataset.expressionSearch;
      state.page = 1;
      state.kwicPage = 1;
      if (expression.dataset.entryJump === "true") state.viewMode = "cards";
      syncFilterControls();
      openSection("explorer", true);
      writeUrl();
      renderAll();
    });
    document.getElementById("language-switch").addEventListener("change", (event) => {
      state.language = event.target.value;
      localStorage.setItem("finmetaphor-language", state.language);
      applyLanguage();
    });
    document.getElementById("menu-toggle").addEventListener("click", () => {
      const nav = document.getElementById("site-nav");
      const open = !nav.classList.contains("open");
      nav.classList.toggle("open", open);
      document.getElementById("menu-toggle").setAttribute("aria-expanded", String(open));
    });
    window.addEventListener("popstate", () => {
      parseUrl();
      applyLanguage();
    });
  }

  async function fetchJson(path) {
    const response = await fetch(path, { cache: "no-store" });
    if (!response.ok) throw new Error(`${path}: ${response.status}`);
    return response.json();
  }

  async function initialize() {
    parseUrl();
    bindEvents();
    if (window.location.protocol === "file:") {
      document.querySelector(".status-dot").classList.add("unavailable");
      document.getElementById("data-status-text").textContent =
        t("common.fileProtocolError");
      return;
    }
    try {
      state.summary = await fetchJson("data/summary.json");
      state.methodology = await fetchJson("data/methodology.json");
    } catch (error) {
      document.getElementById("data-status-text").textContent = error.message;
      return;
    }
    try {
      state.codebookMeta = await fetchJson("data/codebook_meta.json");
      const payload = await fetchJson("local-data/codebook.local.json");
      if (payload.metadata.source_sha256 !== state.codebookMeta.source_sha256) {
        throw new Error("Local codebook hash does not match published metadata.");
      }
      state.codebookDocument = payload;
    } catch (error) {
      state.codebookDocument = null;
    }
    try {
      const payload = await fetchJson("local-data/corpus.local.json");
      if (payload.metadata.corpus_sha256 !== state.summary.corpus_sha256) {
        throw new Error("Local corpus hash does not match aggregate metadata.");
      }
      if (payload.entries.length !== 1000) {
        throw new Error("Local corpus does not contain 1,000 entries.");
      }
      state.publicProjection = Boolean(payload.metadata.public_projection);
      state.entries = payload.entries;
      state.localLoaded = true;
    } catch (error) {
      state.localLoaded = false;
      state.localError = error.message;
    }
    try {
      state.reportDocument = await fetchJson("local-data/learning_report.local.json");
    } catch (error) {
      state.reportDocument = null;
    }
    applyLanguage();
  }

  initialize();
})();
