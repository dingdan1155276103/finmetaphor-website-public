(function () {
  "use strict";

  const SVG_NS = "http://www.w3.org/2000/svg";
  const categories = ["M1", "M2", "M3", "M4", "M5"];
  const strategies = ["T1", "T2", "T3", "T4", "T5", "T6"];
  const CATEGORY_COLORS = {
    M1: "#274c77",
    M2: "#477fa8",
    M3: "#2f7f83",
    M4: "#66788f",
    M5: "#789b63",
  };
  const STRATEGY_COLORS = {
    T1: "#173f5f",
    T2: "#2f6f91",
    T3: "#3d8ea0",
    T4: "#4b9e99",
    T5: "#75aa94",
    T6: "#9ab7a2",
  };

  function svgElement(name, attributes = {}, text = null) {
    const node = document.createElementNS(SVG_NS, name);
    Object.entries(attributes).forEach(([key, value]) => node.setAttribute(key, value));
    if (text !== null) node.textContent = text;
    return node;
  }

  function countBy(entries, key) {
    const counts = Object.fromEntries((key === "category" ? categories : strategies).map((value) => [value, 0]));
    entries.forEach((entry) => {
      if (entry[key] in counts) counts[entry[key]] += 1;
    });
    return counts;
  }

  function matrixBy(entries) {
    return Object.fromEntries(
      categories.map((category) => [
        category,
        Object.fromEntries(
          strategies.map((strategy) => [
            strategy,
            entries.filter(
              (entry) => entry.category === category && entry.translation_strategy === strategy,
            ).length,
          ]),
        ),
      ]),
    );
  }

  function percentage(value, total) {
    return total ? `${((value / total) * 100).toFixed(1)}%` : "0.0%";
  }

  function rgba(hex, alpha) {
    const value = hex.replace("#", "");
    const red = Number.parseInt(value.slice(0, 2), 16);
    const green = Number.parseInt(value.slice(2, 4), 16);
    const blue = Number.parseInt(value.slice(4, 6), 16);
    return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
  }

  function addTitle(node, text) {
    node.append(svgElement("title", {}, text));
  }

  function renderBar(container, entries, labels, onSelect) {
    const counts = countBy(entries, "category");
    const max = Math.max(...Object.values(counts), 1);
    const width = 980;
    const height = 380;
    const margin = { top: 22, right: 130, bottom: 34, left: 275 };
    const innerWidth = width - margin.left - margin.right;
    const innerHeight = height - margin.top - margin.bottom;
    const svg = svgElement("svg", {
      viewBox: `0 0 ${width} ${height}`,
      role: "img",
      "aria-label": labels.barAria,
    });
    const plot = svgElement("g", { transform: `translate(${margin.left},${margin.top})` });

    [0, 0.25, 0.5, 0.75, 1].forEach((tick) => {
      const x = tick * innerWidth;
      plot.append(
        svgElement("line", {
          x1: x,
          x2: x,
          y1: 0,
          y2: innerHeight,
          stroke: "#dce3ec",
          "stroke-width": 1,
        }),
      );
      plot.append(
        svgElement(
          "text",
          { x, y: innerHeight + 17, "text-anchor": "middle", class: "axis-label" },
          String(Math.round(max * tick)),
        ),
      );
    });

    const step = innerHeight / categories.length;
    const barHeight = Math.min(38, step * 0.58);
    categories.forEach((category, index) => {
      const value = counts[category];
      const barWidth = (value / max) * innerWidth;
      const y = index * step + (step - barHeight) / 2;
      const group = svgElement("g", {
        class: "bar",
        tabindex: "0",
        role: "button",
        "aria-label": `${labels.category(category)}: ${value}, ${percentage(value, entries.length)}`,
      });
      const rect = svgElement("rect", {
        x: 0,
        y,
        width: barWidth,
        height: barHeight,
        rx: 2,
        fill: CATEGORY_COLORS[category],
      });
      addTitle(rect, `${labels.category(category)} — ${value} (${percentage(value, entries.length)})`);
      const label = svgElement(
        "text",
        {
          x: -10,
          y: y + barHeight / 2 + 4,
          "text-anchor": "end",
          "font-size": 13,
          fill: "#12213f",
        },
        labels.category(category),
      );
      const count = svgElement(
        "text",
        {
          x: Math.max(barWidth + 7, 12),
          y: y + barHeight / 2 + 4,
          "font-size": 12.5,
          fill: "#12213f",
          "font-weight": 700,
        },
        `${value} · ${percentage(value, entries.length)}`,
      );
      group.append(rect, label, count);
      const activate = () => onSelect({ category });
      group.addEventListener("click", activate);
      group.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          activate();
        }
      });
      plot.append(group);
    });
    svg.append(plot);
    container.replaceChildren(svg);
  }

  function renderStrategySummary(container, entries, labels, onSelect) {
    const counts = countBy(entries, "translation_strategy");
    container.replaceChildren();
    strategies.forEach((strategy) => {
      const row = document.createElement("button");
      row.type = "button";
      row.className = "strategy-row";
      row.title = `${labels.strategy(strategy)} — ${counts[strategy]} (${percentage(counts[strategy], entries.length)})`;
      row.addEventListener("click", () => onSelect({ strategy }));
      const label = document.createElement("span");
      label.textContent = labels.strategy(strategy);
      const track = document.createElement("span");
      track.className = "strategy-track";
      const fill = document.createElement("span");
      fill.className = "strategy-fill";
      fill.style.background = STRATEGY_COLORS[strategy];
      fill.style.width = `${entries.length ? (counts[strategy] / entries.length) * 100 : 0}%`;
      track.append(fill);
      const value = document.createElement("strong");
      value.textContent = String(counts[strategy]);
      const share = document.createElement("span");
      share.className = "strategy-percent";
      share.textContent = percentage(counts[strategy], entries.length);
      row.append(label, track, value, share);
      container.append(row);
    });
  }

  function renderSankey(container, entries, labels, onSelect) {
    const matrix = matrixBy(entries);
    const categoryTotals = Object.fromEntries(
      categories.map((category) => [
        category,
        strategies.reduce((sum, strategy) => sum + matrix[category][strategy], 0),
      ]),
    );
    const strategyTotals = Object.fromEntries(
      strategies.map((strategy) => [
        strategy,
        categories.reduce((sum, category) => sum + matrix[category][strategy], 0),
      ]),
    );
    const width = 1180;
    const height = 540;
    const nodeWidth = 18;
    const leftX = 300;
    const rightX = 850;
    const top = 34;
    const usableHeight = 450;
    const sourceGap = 16;
    const targetGap = 34;
    const minNodeHeight = 2;
    const sourceZeroCount = categories.filter(
      (category) => categoryTotals[category] === 0,
    ).length;
    const targetZeroCount = strategies.filter(
      (strategy) => strategyTotals[strategy] === 0,
    ).length;
    const sourceNodeSpace =
      usableHeight -
      sourceGap * (categories.length - 1) -
      minNodeHeight * sourceZeroCount;
    const targetNodeSpace =
      usableHeight -
      targetGap * (strategies.length - 1) -
      minNodeHeight * targetZeroCount;
    const nodeScale = Math.min(sourceNodeSpace, targetNodeSpace);
    const scale = (value) =>
      entries.length ? (value / entries.length) * nodeScale : 0;
    const svg = svgElement("svg", {
      viewBox: `0 0 ${width} ${height}`,
      role: "img",
      "aria-label": labels.sankeyAria,
    });

    const sourceNodes = {};
    const sourceBlockHeight =
      nodeScale + minNodeHeight * sourceZeroCount + sourceGap * (categories.length - 1);
    let y = top + Math.max(0, (usableHeight - sourceBlockHeight) / 2);
    const nodeGroups = [];
    categories.forEach((category) => {
      const nodeHeight = Math.max(
        scale(categoryTotals[category]),
        categoryTotals[category] ? 5 : minNodeHeight,
      );
      sourceNodes[category] = { y, height: nodeHeight, offset: 0 };
      y += nodeHeight + sourceGap;
    });
    const targetNodes = {};
    y = top;
    strategies.forEach((strategy) => {
      const nodeHeight = Math.max(
        scale(strategyTotals[strategy]),
        strategyTotals[strategy] ? 5 : minNodeHeight,
      );
      targetNodes[strategy] = { y, height: nodeHeight, offset: 0 };
      y += nodeHeight + targetGap;
    });

    const flows = [];
    categories.forEach((category) => {
      strategies.forEach((strategy) => {
        const value = matrix[category][strategy];
        if (!value) return;
        const flowHeight = Math.max(scale(value), 1.5);
        const sy = sourceNodes[category].y + sourceNodes[category].offset;
        const ty = targetNodes[strategy].y + targetNodes[strategy].offset;
        sourceNodes[category].offset += flowHeight;
        targetNodes[strategy].offset += flowHeight;
        const path = svgElement("path", {
          class: "flow",
          d: `M ${leftX + nodeWidth} ${sy} C 480 ${sy}, 670 ${ty}, ${rightX} ${ty} L ${rightX} ${ty + flowHeight} C 670 ${ty + flowHeight}, 480 ${sy + flowHeight}, ${leftX + nodeWidth} ${sy + flowHeight} Z`,
          fill: CATEGORY_COLORS[category],
          opacity: 0.38,
          tabindex: 0,
          role: "button",
          "aria-label": `${labels.category(category)} ${labels.to} ${labels.strategy(strategy)}: ${value}`,
        });
        addTitle(path, `${labels.category(category)} → ${labels.strategy(strategy)}: ${value} (${percentage(value, entries.length)})`);
        const activate = () => onSelect({ category, strategy });
        path.addEventListener("click", activate);
        path.addEventListener("keydown", (event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            activate();
          }
        });
        flows.push(path);
      });
    });

    categories.forEach((category) => {
      const node = sourceNodes[category];
      const group = svgElement("g", {
        class: "node",
        tabindex: 0,
        role: "button",
        "aria-label": `${labels.category(category)}: ${categoryTotals[category]}, ${percentage(categoryTotals[category], entries.length)}`,
      });
      const rect = svgElement("rect", {
        x: leftX,
        y: node.y,
        width: nodeWidth,
        height: node.height,
        fill: CATEGORY_COLORS[category],
      });
      addTitle(
        rect,
        `${labels.category(category)}: ${categoryTotals[category]} (${percentage(categoryTotals[category], entries.length)})`,
      );
      const text = svgElement(
        "text",
        { x: leftX - 12, y: node.y + Math.max(node.height / 2, 8), "text-anchor": "end", "font-size": 11, fill: "#12213f" },
        `${labels.category(category)} (${categoryTotals[category]})`,
      );
      group.append(rect, text);
      group.addEventListener("click", () => onSelect({ category }));
      group.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onSelect({ category });
        }
      });
      nodeGroups.push(group);
    });
    strategies.forEach((strategy) => {
      const node = targetNodes[strategy];
      const group = svgElement("g", {
        class: "node",
        tabindex: 0,
        role: "button",
        "aria-label": `${labels.strategy(strategy)}: ${strategyTotals[strategy]}, ${percentage(strategyTotals[strategy], entries.length)}`,
      });
      const rect = svgElement("rect", {
        x: rightX,
        y: node.y,
        width: nodeWidth,
        height: node.height,
        fill: STRATEGY_COLORS[strategy],
      });
      addTitle(
        rect,
        `${labels.strategy(strategy)}: ${strategyTotals[strategy]} (${percentage(strategyTotals[strategy], entries.length)})`,
      );
      const fullLabel = labels.strategy(strategy);
      const splitAt = fullLabel.indexOf(": ");
      const firstLine = splitAt >= 0 ? fullLabel.slice(0, splitAt) : fullLabel;
      const secondLine = splitAt >= 0 ? fullLabel.slice(splitAt + 2) : "";
      const text = svgElement(
        "text",
        {
          x: rightX + nodeWidth + 10,
          y: node.y + Math.max(node.height / 2 - (secondLine ? 4 : -4), 9),
          "font-size": 11,
          fill: "#12213f",
        },
        firstLine,
      );
      const second = secondLine
        ? svgElement(
            "text",
            {
              x: rightX + nodeWidth + 10,
              y: node.y + Math.max(node.height / 2, 9) + 12,
              "font-size": 10,
              fill: "#5c687a",
            },
            `${secondLine} (${strategyTotals[strategy]})`,
          )
        : svgElement(
            "text",
            {
              x: rightX + nodeWidth + 10,
              y: node.y + Math.max(node.height / 2, 9) + 12,
              "font-size": 10,
              fill: "#5c687a",
            },
            String(strategyTotals[strategy]),
          );
      group.append(rect, text, second);
      group.addEventListener("click", () => onSelect({ strategy }));
      group.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onSelect({ strategy });
        }
      });
      nodeGroups.push(group);
    });
    svg.append(...flows, ...nodeGroups);
    const wrapper = document.createElement("div");
    const legend = document.createElement("div");
    legend.className = "chart-legend";
    const categoryLegend = document.createElement("div");
    categoryLegend.className = "legend-group";
    categoryLegend.append(document.createTextNode(`${labels.categoryLegend}: `));
    categories.forEach((category) => {
      const item = document.createElement("span");
      item.className = "legend-item";
      const swatch = document.createElement("span");
      swatch.className = "legend-swatch";
      swatch.style.background = CATEGORY_COLORS[category];
      item.append(swatch, document.createTextNode(labels.category(category)));
      categoryLegend.append(item);
    });
    const strategyLegend = document.createElement("div");
    strategyLegend.className = "legend-group";
    strategyLegend.append(document.createTextNode(`${labels.strategyLegend}: `));
    strategies.forEach((strategy) => {
      const item = document.createElement("span");
      item.className = "legend-item";
      const swatch = document.createElement("span");
      swatch.className = "legend-swatch";
      swatch.style.background = STRATEGY_COLORS[strategy];
      item.append(swatch, document.createTextNode(labels.strategy(strategy)));
      strategyLegend.append(item);
    });
    legend.append(categoryLegend, strategyLegend);
    wrapper.append(legend, svg);
    container.replaceChildren(wrapper);
  }

  function renderHeatmap(container, entries, labels, mode, onSelect) {
    const matrix = matrixBy(entries);
    const totals = countBy(entries, "category");
    const cellWidth = 92;
    const cellHeight = 54;
    const left = 72;
    const top = 56;
    const width = left + cellWidth * strategies.length + 12;
    const height = top + cellHeight * categories.length + 18;
    const max = Math.max(
      ...categories.flatMap((category) =>
        strategies.map((strategy) =>
          mode === "percent"
            ? totals[category]
              ? (matrix[category][strategy] / totals[category]) * 100
              : 0
            : matrix[category][strategy],
        ),
      ),
      1,
    );
    const svg = svgElement("svg", {
      viewBox: `0 0 ${width} ${height}`,
      role: "img",
      "aria-label": labels.heatmapAria,
    });
    strategies.forEach((strategy, column) => {
      svg.append(
        svgElement(
          "text",
          { x: left + column * cellWidth + cellWidth / 2, y: 28, "text-anchor": "middle", "font-size": 12, fill: "#12213f" },
          strategy,
        ),
      );
    });
    categories.forEach((category, row) => {
      svg.append(
        svgElement(
          "text",
          {
            x: left - 10,
            y: top + row * cellHeight + cellHeight / 2 + 4,
            "text-anchor": "end",
            "font-size": 12,
            fill: CATEGORY_COLORS[category],
            "font-weight": 700,
          },
          category,
        ),
      );
      strategies.forEach((strategy, column) => {
        const count = matrix[category][strategy];
        const undefinedPercentage = mode === "percent" && totals[category] === 0;
        const displayValue =
          undefinedPercentage
            ? null
            : mode === "percent"
            ? totals[category]
              ? (count / totals[category]) * 100
              : 0
            : count;
        const intensity = displayValue === null ? 0 : displayValue / max;
        const rect = svgElement("rect", {
          class: "heat-cell",
          x: left + column * cellWidth,
          y: top + row * cellHeight,
          width: cellWidth,
          height: cellHeight,
          fill:
            displayValue === null
              ? "#eef1f4"
              : rgba(CATEGORY_COLORS[category], 0.08 + intensity * 0.82),
          stroke: "#ffffff",
          "stroke-width": 2,
          tabindex: 0,
          role: "button",
          "aria-label": `${labels.category(category)}, ${labels.strategy(strategy)}: ${count}, ${undefinedPercentage ? labels.undefinedPercentage : percentage(count, totals[category])}`,
        });
        addTitle(
          rect,
          `${labels.category(category)} · ${labels.strategy(strategy)} — ${count} (${undefinedPercentage ? labels.undefinedPercentage : `${percentage(count, totals[category])} ${labels.withinCategoryContext}`})`,
        );
        const text = svgElement(
          "text",
          {
            x: left + column * cellWidth + cellWidth / 2,
            y: top + row * cellHeight + cellHeight / 2 + 4,
            "text-anchor": "middle",
            "font-size": 12,
            "font-weight": 700,
            fill: intensity > 0.52 ? "#ffffff" : "#12213f",
            "pointer-events": "none",
          },
          displayValue === null
            ? "—"
            : mode === "percent"
              ? `${displayValue.toFixed(1)}%`
              : String(count),
        );
        const activate = () => onSelect({ category, strategy });
        rect.addEventListener("click", activate);
        rect.addEventListener("keydown", (event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            activate();
          }
        });
        svg.append(rect, text);
      });
    });
    const wrapper = document.createElement("div");
    const legend = document.createElement("div");
    legend.className = "chart-legend";
    const categoryLegend = document.createElement("div");
    categoryLegend.className = "legend-group";
    categoryLegend.append(document.createTextNode(`${labels.categoryLegend}: `));
    categories.forEach((category) => {
      const item = document.createElement("span");
      item.className = "legend-item";
      const swatch = document.createElement("span");
      swatch.className = "legend-swatch";
      swatch.style.background = CATEGORY_COLORS[category];
      item.append(swatch, document.createTextNode(labels.category(category)));
      categoryLegend.append(item);
    });
    const strategyLegend = document.createElement("div");
    strategyLegend.className = "legend-group";
    strategyLegend.append(document.createTextNode(`${labels.strategyLegend}: `));
    strategies.forEach((strategy) => {
      const item = document.createElement("span");
      item.className = "legend-item";
      item.append(document.createTextNode(labels.strategy(strategy)));
      strategyLegend.append(item);
    });
    legend.append(categoryLegend, strategyLegend);
    const scaleLegend = document.createElement("div");
    scaleLegend.className = "heat-legend";
    const low = document.createElement("span");
    low.textContent = mode === "percent" ? "0%" : "0";
    const scale = document.createElement("span");
    scale.className = "heat-scale";
    const high = document.createElement("span");
    high.textContent = mode === "percent" ? "100%" : String(max);
    scaleLegend.append(low, scale, high);
    const note = document.createElement("p");
    note.className = "chart-note";
    note.textContent = `${labels.zeroFrequency}; ${labels.undefinedPercent}. ${labels.heatFormula}`;
    wrapper.append(legend, svg, scaleLegend, note);
    container.replaceChildren(wrapper);
  }

  window.FinCharts = {
    renderBar,
    renderStrategySummary,
    renderSankey,
    renderHeatmap,
    percentage,
  };
})();
