/*!
 * app.js — Databrief 화면. 엔진(analysis.js)은 의존 0, 이 파일은 DOM 만 만진다.
 * 표는 여기서 읽고, 계산은 엔진에 맡기고, 결과는 문장과 표로 그린다.
 */
import {
  parseTable,
  profile,
  detectOutliers,
  groupStats,
  correlation,
  buildDesign,
  runModels,
  depthCurve,
  permutationImportance,
  narrative,
  splitIndices,
} from "./analysis.js";

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => [...document.querySelectorAll(sel)];
const LANG = () => (document.documentElement.lang === "en" ? "en" : "ko");
const KO = LANG() === "ko";

const TX = {
  ko: {
    rows: "행",
    cols: "열",
    missing: "빈 칸",
    dup: "같은 행",
    typeNumber: "숫자",
    typeCategory: "범주",
    typeDate: "날짜",
    typeText: "텍스트",
    typeEmpty: "빈 열",
    topIs: (v, n) => `상위 「${v}」 ${n}건`,
    statLine: (min, med, max) => `${min} ~ ${max} · 중앙 ${med}`,
    outNone: "이상치 표시를 껐습니다. 값은 그대로입니다.",
    outSummary: (n, col, c, rule) => `${rule} 기준으로 표시된 행 ${n}개 · 가장 많은 열 「${col}」 ${c}건`,
    outEmpty: "표시된 행이 없습니다. 분포가 한쪽으로 길게 늘어나지 않았습니다.",
    colCount: (n) => `열 ${n}개`,
    excluded: (n) => `이상치 ${n}행 제외`,
    included: (n) => `이상치 ${n}행 포함`,
    modelNote: (n, tr, te, seed) => `n=${n} · 학습 ${tr} · 시험 ${te} · seed ${seed}`,
    bestLine: (label, r2, mae, spread) =>
      `시험 R²가 가장 높은 모형은 <b>${label}</b>입니다 (R² ${r2} · MAE ${mae}). ` +
      (spread == null ? "" : `선형 대비 차이 ${spread > 0 ? "+" : ""}${spread}. `) +
      `이 차이는 모형 선택의 근거이지 인과의 근거가 아닙니다.`,
    chartTrain: "학습",
    chartTest: "시험",
    chartBest: (d, r2) => `최적 깊이 ${d} (${r2})`,
    depthAxis: "나무 깊이",
    impEmpty: "중요도를 계산할 모형이 없습니다.",
    impNote: "시험셋에서 한 열을 섞어 R²가 떨어진 양",
    emptyReport: "표를 먼저 넣어 주세요.",
    copied: "문장을 복사했습니다.",
    copyFail: "복사가 막혔습니다. Markdown 저장을 사용하세요.",
    runWait: "계산 중…",
    tooFew: "행이 8개보다 적어 모형을 돌릴 수 없습니다.",
    targetBad: "맞힐 열은 숫자 열이어야 합니다.",
    loaded: (rows, cols, name) => `${name} — ${rows}행 ${cols}열을 읽었습니다.`,
    empty: "읽을 표가 없습니다. 표를 붙여넣거나 파일을 선택하세요.",
    toggleOutlier: (n) => `이상치 ${n}행을 학습에서 제외했습니다.`,
    noFeature: "설명에 쓸 열을 하나 이상 고르세요.",
    mdTitle: "분석 보고서",
    mdTable: "열 요약",
    mdModel: "모형 비교",
    mdFinding: "발견",
    mdCond: "조건",
    csvHeader: "열,형,빈 칸,고유값,요약",
  },
  en: {
    rows: "Rows",
    cols: "Columns",
    missing: "Blank cells",
    dup: "Duplicated rows",
    typeNumber: "number",
    typeCategory: "category",
    typeDate: "date",
    typeText: "text",
    typeEmpty: "empty",
    topIs: (v, n) => `top “${v}” ×${n}`,
    statLine: (min, med, max) => `${min} – ${max} · median ${med}`,
    outNone: "Outlier flagging is off. Values are unchanged.",
    outSummary: (n, col, c, rule) => `${n} rows flagged by ${rule} · most in “${col}” (${c})`,
    outEmpty: "No rows flagged — the distributions do not stretch far to one side.",
    colCount: (n) => `${n} columns`,
    excluded: (n) => `${n} outlier rows excluded`,
    included: (n) => `${n} outlier rows included`,
    modelNote: (n, tr, te, seed) => `n=${n} · train ${tr} · test ${te} · seed ${seed}`,
    bestLine: (label, r2, mae, spread) =>
      `The highest test R² belongs to <b>${label}</b> (R² ${r2} · MAE ${mae}). ` +
      (spread == null ? "" : `Gap vs linear ${spread > 0 ? "+" : ""}${spread}. `) +
      `That gap justifies a model choice, not a causal claim.`,
    chartTrain: "Train",
    chartTest: "Test",
    chartBest: (d, r2) => `best depth ${d} (${r2})`,
    depthAxis: "Tree depth",
    impEmpty: "No model available for importance.",
    impNote: "R² lost when a column is shuffled on the test set",
    emptyReport: "Add a table first.",
    copied: "Sentences copied.",
    copyFail: "Copying was blocked. Use “Save Markdown”.",
    runWait: "Calculating…",
    tooFew: "Fewer than 8 rows — cannot fit models.",
    targetBad: "The target column must be numeric.",
    loaded: (rows, cols, name) => `${name} — read ${rows} rows and ${cols} columns.`,
    empty: "Nothing to read. Paste a table or choose a file.",
    toggleOutlier: (n) => `${n} outlier rows excluded from training.`,
    noFeature: "Choose at least one feature column.",
    mdTitle: "Analysis report",
    mdTable: "Column summary",
    mdModel: "Model comparison",
    mdFinding: "Findings",
    mdCond: "Conditions",
    csvHeader: "column,type,missing,unique,summary",
  },
};
const t = TX[KO ? "ko" : "en"];

const state = {
  table: null,
  prof: null,
  outliers: null,
  group: [],
  models: null,
  depth: null,
  importance: null,
  topCorr: null,
  target: "",
  groupBy: "",
  valueBy: "",
  source: "",
  exclude: true,
};

const fmt = (v, d = 2) => (v == null || !Number.isFinite(Number(v)) ? "—" : new Intl.NumberFormat(KO ? "ko-KR" : "en-US", { maximumFractionDigits: d }).format(Number(v)));
const typeName = (type) => t["type" + type[0].toUpperCase() + type.slice(1)] || type;

/* ── 표 읽기 ─────────────────────────────────────────────── */

function delimiterValue() {
  const v = $("#delimiter").value;
  return v === "auto" ? undefined : { tab: "\t", comma: ",", semicolon: ";" }[v];
}

function setTableText(text, name) {
  $("#table-input").value = text;
  state.source = name;
  analyze();
}

async function loadSample() {
  const file = KO ? "data/sample-projects.csv" : "data/sample-projects-en.csv";
  try {
    const res = await fetch(file, { cache: "no-store" });
    if (!res.ok) throw new Error(String(res.status));
    const text = await res.text();
    setTableText(text, KO ? "샘플(합성) 280행" : "Sample (synthetic), 280 rows");
  } catch (err) {
    $("#input-status").textContent = `sample: ${err.message}`;
  }
}

function analyze() {
  const text = $("#table-input").value;
  if (!text.trim()) {
    $("#input-status").textContent = t.empty;
    return;
  }
  const table = parseTable(text, { delimiter: delimiterValue() });
  if (!table.header.length || !table.rows.length) {
    $("#input-status").textContent = t.empty;
    return;
  }
  state.table = table;
  state.prof = profile(table);
  $("#kpi-rows").textContent = fmt(state.prof.totals.rows, 0);
  $("#kpi-cols").textContent = fmt(state.prof.totals.cols, 0);
  $("#kpi-missing").textContent = fmt(state.prof.totals.missingCells, 0);
  $("#kpi-dup").textContent = fmt(state.prof.totals.duplicateRows, 0);
  $("#col-count").textContent = t.colCount(state.prof.totals.cols);
  $("#input-status").textContent = t.loaded(state.prof.totals.rows, state.prof.totals.cols, state.source || "—");

  state.prof = profile(table);
  renderColumns();
  renderOutlierControls();
  renderGroupControls();
  renderTargetControls();
  renderFeatureControls();
  runModel();
}

/* ── 02 열 요약 ─────────────────────────────────────────── */

function columnSummary(col) {
  if (col.numeric) return t.statLine(fmt(col.numeric.min), fmt(col.numeric.median), fmt(col.numeric.max));
  if (col.top.length) return t.topIs(col.top[0].value, col.top[0].count);
  if (col.date) return `${col.date.count}`;
  return "—";
}

function renderColumns() {
  const body = $("#col-table tbody");
  body.innerHTML = "";
  for (const col of state.prof.columns) {
    const tr = document.createElement("tr");
    tr.innerHTML =
      `<td class="name">${escapeHtml(col.name)}</td>` +
      `<td>${typeName(col.type)}</td>` +
      `<td class="num">${fmt(col.missing, 0)}</td>` +
      `<td class="num">${fmt(col.unique, 0)}</td>` +
      `<td>${escapeHtml(columnSummary(col))}</td>`;
    body.appendChild(tr);
  }
}

function renderOutlierControls() {
  $$(".seg").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.out === currentMethod())));
  renderOutliers();
}

function currentMethod() {
  const pressed = $(".seg[aria-pressed='true']");
  return pressed ? pressed.dataset.out : "z";
}

function renderOutliers() {
  const m = currentMethod();
  state.outliers = detectOutliers(state.table, state.prof, { method: m, threshold: 3 });
  const list = $("#out-list");
  list.innerHTML = "";
  if (m === "none") {
    $("#out-summary").textContent = t.outNone;
    return;
  }
  if (!state.outliers.rows.length) {
    $("#out-summary").textContent = "";
    const li = document.createElement("li");
    li.className = "empty";
    li.textContent = t.outEmpty;
    list.appendChild(li);
    return;
  }
  const sorted = Object.entries(state.outliers.byColumn).sort((a, b) => b[1] - a[1]);
  const rule = m === "z" ? "|z|>3" : "1.5×IQR";
  $("#out-summary").textContent = sorted[0] && sorted[0][1]
    ? t.outSummary(state.outliers.rows.length, sorted[0][0], sorted[0][1], rule)
    : t.outEmpty;
  const labelIdx = state.prof.columns.findIndex((c) => c.type === "category");
  for (const row of state.outliers.rows.slice(0, 8)) {
    const li = document.createElement("li");
    const key = labelIdx >= 0 ? state.table.rows[row.index][labelIdx] : `#${row.index + 2}`;
    li.innerHTML = `<b>${escapeHtml(key || "#" + (row.index + 2))}</b><span>${escapeHtml(row.reasons.join(" · "))}</span>`;
    list.appendChild(li);
  }
  if (state.outliers.rows.length > 8) {
    const li = document.createElement("li");
    li.innerHTML = `<b>+${state.outliers.rows.length - 8}</b><span>${KO ? "행 더" : "more rows"}</span>`;
    list.appendChild(li);
  }
}

/* ── 03 집단 ─────────────────────────────────────────────── */

function renderGroupControls() {
  const cats = state.prof.columns.filter((c) => c.type === "category");
  const nums = state.prof.columns.filter((c) => c.type === "number");
  const gSel = $("#group-col");
  const vSel = $("#value-col");
  const prevG = gSel.value;
  const prevV = vSel.value;
  gSel.innerHTML = cats.map((c) => `<option value="${escapeAttr(c.name)}">${escapeHtml(c.name)}</option>`).join("");
  vSel.innerHTML = nums.map((c) => `<option value="${escapeAttr(c.name)}">${escapeHtml(c.name)}</option>`).join("");
  const preferG = cats.find((c) => /유형|type|부처|ministry|등급|grade/i.test(c.name)) || cats[0];
  const preferV = nums.find((c) => /집행|execution/i.test(c.name)) || nums[0];
  if (cats.some((c) => c.name === prevG)) gSel.value = prevG;
  else if (preferG) gSel.value = preferG.name;
  if (nums.some((c) => c.name === prevV)) vSel.value = prevV;
  else if (preferV) vSel.value = preferV.name;
  renderGroup();
}

function renderGroup() {
  const g = $("#group-col").value;
  const v = $("#value-col").value;
  state.groupBy = g;
  state.valueBy = v;
  state.group = g && v ? groupStats(state.table, state.prof, g, v) : [];
  const chart = $("#group-chart");
  const body = $("#group-table tbody");
  chart.innerHTML = "";
  body.innerHTML = "";
  if (!state.group.length) return;
  const max = Math.max(...state.group.map((r) => Math.abs(r.mean || 0)), 1);
  for (const row of state.group) {
    const bar = document.createElement("div");
    bar.className = "bar";
    const pct = Math.max(2, Math.round((Math.abs(row.mean || 0) / max) * 100));
    bar.innerHTML =
      `<span class="bar__label">${escapeHtml(row.key)}</span>` +
      `<span class="bar__track"><i style="width:${pct}%"></i></span>` +
      `<span class="bar__val">${fmt(row.mean)} <span aria-hidden="true">·</span> ${fmt(row.count, 0)}</span>`;
    chart.appendChild(bar);

    const tr = document.createElement("tr");
    tr.innerHTML =
      `<td class="name">${escapeHtml(row.key)}</td>` +
      `<td class="num">${fmt(row.count, 0)}</td>` +
      `<td class="num">${fmt(row.mean)}</td>` +
      `<td class="num">${fmt(row.sd)}</td>` +
      `<td class="num">${fmt(row.min)}</td>` +
      `<td class="num">${fmt(row.max)}</td>`;
    body.appendChild(tr);
  }
}

/* ── 04 모형 ─────────────────────────────────────────────── */

function derivedColumn(name) {
  return /등급|grade|라벨|label|평가|연장|extended/i.test(name);
}

function renderFeatureControls() {
  const target = state.target || $("#target-col").value;
  const wrap = $("#feature-list");
  wrap.innerHTML = "";
  const prev = new Set($$("#feature-list input:checked").map((i) => i.value));
  const hasPrev = prev.size > 0;
  for (const col of state.prof.columns) {
    if (col.name === target) continue;
    if (col.type !== "number" && col.type !== "category") continue;
    const label = document.createElement("label");
    const checked = hasPrev ? prev.has(col.name) : col.type === "number" && !derivedColumn(col.name) && !/코드|code|id$/i.test(col.name);
    label.innerHTML =
      `<input type="checkbox" value="${escapeAttr(col.name)}"${checked ? " checked" : ""}>` +
      `<span class="cbox" aria-hidden="true"></span>` +
      `<span class="flabel">${escapeHtml(col.name)} <span class="type">${typeName(col.type)}</span></span>`;
    wrap.appendChild(label);
  }
  $$("#feature-list input").forEach((input) => input.addEventListener("change", runModel));
}

function renderTargetControls() {
  const sel = $("#target-col");
  const nums = state.prof.columns.filter((c) => c.type === "number");
  const prev = state.target;
  sel.innerHTML = nums.map((c) => `<option value="${escapeAttr(c.name)}">${escapeHtml(c.name)}</option>`).join("");
  const prefer = nums.find((c) => /kpi/i.test(c.name)) || nums[nums.length - 1];
  if (nums.some((c) => c.name === prev)) sel.value = prev;
  else if (prefer) sel.value = prefer.name;
  state.target = sel.value;
}

function selectedFeatures() {
  return $$("#feature-list input:checked").map((i) => i.value);
}

function runModel() {
  if (!state.table) return;
  const target = $("#target-col").value;
  state.target = target;
  const features = selectedFeatures();
  if (!features.length) {
    $("#model-note").textContent = t.noFeature;
    return;
  }
  const rowsToUse = state.exclude && state.outliers ? state.table.rows.filter((_, i) => !state.outliers.dropIndex.has(i)) : state.table.rows;
  if (rowsToUse.length < 9) {
    $("#model-note").textContent = t.tooFew;
    return;
  }
  const tableToUse = { header: state.table.header, rows: rowsToUse };
  const profToUse = profile(tableToUse);
  let design;
  try {
    design = buildDesign(tableToUse, profToUse, { target, features });
  } catch (err) {
    $("#model-note").textContent = t.targetBad;
    return;
  }
  const seed = Number($("#seed").value) || 42;
  const testSize = Number($("#test-size").value) || 0.25;
  $("#model-note").textContent = t.runWait;

  setTimeout(() => {
    const res = runModels(design, { seed, testSize });
    const dc = depthCurve(design, { seed, testSize, maxDepth: 15 });
    // 중요도는 모형과 같은 시험셋에서 계산한다.
    const testIdx = splitIndices(design.X.length, testSize, seed).test;
    const Xte = testIdx.map((i) => design.X[i]);
    const yte = testIdx.map((i) => design.y[i]);
    const imp = permutationImportance(res.details.forest, Xte, yte, design.names, { seed: 7, repeats: 2 }).slice(0, 5);
    const top = topCorrelation(design, profToUse);
    state.models = res;
    state.profUsed = profToUse;
    state.depth = dc;
    state.importance = imp;
    state.topCorr = top;
    state.excluded = state.table.rows.length - rowsToUse.length;
    $("#model-note").textContent = t.modelNote(res.n, res.train, res.test, seed) + (state.excluded ? ` · ${t.excluded(state.excluded)}` : "");
    renderModelTable();
    renderDepth();
    renderImportance();
    renderReport();
  }, 30);
}

/** 맞힐 열과 가장 가까운 숫자 열 — 상관은 이상치를 뺀 표에서 계산한다. */
function topCorrelation(design, profToUse) {
  const table = { header: state.table.header, rows: state.table.rows };
  const nums = profToUse.columns.filter((c) => c.type === "number" && c.name !== design.target).map((c) => c.name);
  if (!nums.length) return null;
  const c = correlation(table, profToUse, [design.target, ...nums]);
  let best = null;
  for (let j = 1; j < c.names.length; j++) {
    const r = c.matrix[0][j];
    if (r == null) continue;
    if (!best || Math.abs(r) > Math.abs(best.r)) best = { a: c.names[j], b: design.target, r };
  }
  return best;
}

const LABEL = { linear: "Linear", ridge: "Ridge", tree: "Tree", forest: "Forest" };

function renderModelTable() {
  const res = state.models;
  const body = $("#model-table tbody");
  body.innerHTML = "";
  for (const key of ["linear", "ridge", "tree", "forest"]) {
    const m = res.models[key];
    const tr = document.createElement("tr");
    if (key === res.best) tr.className = "is-best";
    tr.innerHTML =
      `<td class="name">${LABEL[key]}${key === res.best ? ' <span class="chip chip--best">best</span>' : ""}</td>` +
      `<td class="num">${fmt(m.r2, 3)}</td>` +
      `<td class="num">${fmt(m.mae, 2)}</td>` +
      `<td class="num">${fmt(m.rmse, 2)}</td>` +
      `<td class="num">${fmt(m.r2Train, 3)}</td>`;
    body.appendChild(tr);
  }
  const best = res.models[res.best];
  $("#best-line").innerHTML = t.bestLine(LABEL[res.best], fmt(best.r2, 3), fmt(best.mae, 2), res.spread);
}

function renderDepth() {
  const { points, best } = state.depth;
  const W = 340;
  const H = 190;
  const P = { l: 34, r: 12, t: 14, b: 30 };
  const vals = points.flatMap((p) => [p.train, p.test]).filter((v) => v != null);
  const lo = Math.min(0, Math.floor(Math.min(...vals) * 10) / 10);
  const hi = Math.max(0.2, Math.ceil(Math.max(...vals) * 10) / 10);
  const x = (d) => P.l + ((d - 1) / (points.length - 1)) * (W - P.l - P.r);
  const y = (v) => P.t + (1 - (v - lo) / (hi - lo || 1)) * (H - P.t - P.b);
  const line = (sel) => points.map((p) => `${x(p.depth).toFixed(1)},${y(p[sel] ?? 0).toFixed(1)}`).join(" ");
  const ticks = [0, 5, 10, 15];
  const svg =
    `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${escapeAttr(t.depthAxis)}">` +
    ticks.filter((d) => d >= 1 && d <= points.length).map((d) => `<text x="${x(d)}" y="${H - 10}" text-anchor="middle">${d}</text>`).join("") +
    [lo, (lo + hi) / 2, hi].map((v) => `<line class="gridline" x1="${P.l}" x2="${W - P.r}" y1="${y(v)}" y2="${y(v)}"/><text x="4" y="${y(v) + 3.5}">${v.toFixed(1)}</text>`).join("") +
    `<line class="marker" x1="${x(best.depth)}" x2="${x(best.depth)}" y1="${P.t}" y2="${H - P.b}"/>` +
    `<polyline class="train" points="${line("train")}"/>` +
    `<polyline class="test" points="${line("test")}"/>` +
    points.map((p) => `<circle class="dot-t" cx="${x(p.depth)}" cy="${y(p.test ?? 0)}" r="1.9"/>`).join("") +
    `<text x="${Math.min(W - P.r - 4, x(best.depth) + 4)}" y="${P.t + 9}" text-anchor="end">${escapeHtml(t.chartBest(best.depth, fmt(best.test, 3)))}</text>` +
    `</svg>`;
  $("#depth-chart").innerHTML = svg;
  const legend = document.createElement("p");
  legend.className = "hint";
  legend.innerHTML = `<span aria-hidden="true">─ ─</span> ${t.chartTrain} · <span aria-hidden="true">──</span> ${t.chartTest}`;
  if (!$("#depth-legend")) {
    legend.id = "depth-legend";
    $("#depth-chart").after(legend);
  } else {
    $("#depth-legend").innerHTML = legend.innerHTML;
  }
}

function renderImportance() {
  const ol = $("#importance-list");
  ol.innerHTML = "";
  if (!state.importance || !state.importance.length) {
    const li = document.createElement("li");
    li.textContent = t.impEmpty;
    ol.appendChild(li);
    return;
  }
  for (const item of state.importance) {
    const li = document.createElement("li");
    li.innerHTML = `${escapeHtml(item.name)} <b>−${fmt(item.drop, 3)}</b>`;
    ol.appendChild(li);
  }
  const note = $("#imp-note");
  if (note) note.textContent = t.impNote;
}

/* ── 05 보고서 ─────────────────────────────────────────── */

function renderReport() {
  const ol = $("#report-body");
  ol.innerHTML = "";
  if (!state.models) {
    const li = document.createElement("li");
    li.className = "empty";
    li.textContent = t.emptyReport;
    ol.appendChild(li);
    return;
  }
  const lines = narrative(state.models, {
    profile: state.profUsed || state.prof,
    outliers: state.exclude ? state.outliers : { ...state.outliers, rows: [] },
    target: state.target,
    topCorr: state.topCorr,
    group: state.group,
    groupBy: state.groupBy,
    valueBy: state.valueBy,
    importance: state.importance,
  }, KO ? "ko" : "en");
  for (const line of lines) {
    const li = document.createElement("li");
    li.textContent = line;
    ol.appendChild(li);
  }
}

/* ── 내보내기 ───────────────────────────────────────────── */

function download(name, text, mime = "text/plain;charset=utf-8") {
  const blob = new Blob([text], { type: mime });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function reportText() {
  const lines = $$("#report-body li").map((li, i) => `${i + 1}. ${li.textContent}`);
  return lines.join("\n");
}

function buildMarkdown() {
  const p = state.prof.totals;
  const out = [];
  out.push(`# ${t.mdTitle} — Databrief`);
  out.push("");
  out.push(`- ${t.mdCond}: ${p.rows} rows · ${p.cols} columns · ${t.missing} ${p.missingCells} · ${t.dup} ${p.duplicateRows}`);
  if (state.models) out.push(`- ${t.mdCond}: n=${state.models.n} · seed ${state.models.seed} · test ${state.models.testSize * 100}%`);
  out.push("");
  out.push(`## ${t.mdFinding}`);
  out.push("");
  out.push(reportText());
  out.push("");
  out.push(`## ${t.mdTable}`);
  out.push("");
  out.push(`| column | type | missing | unique | summary |`);
  out.push(`| --- | --- | --- | --- | --- |`);
  for (const c of state.prof.columns) out.push(`| ${c.name} | ${typeName(c.type)} | ${c.missing} | ${c.unique} | ${columnSummary(c)} |`);
  if (state.models) {
    out.push("");
    out.push(`## ${t.mdModel}`);
    out.push("");
    out.push(`| model | R2 | MAE | RMSE | R"2 train |`);
    out.push(`| --- | --- | --- | --- | --- |`);
    for (const key of ["linear", "ridge", "tree", "forest"]) {
      const m = state.models.models[key];
      out.push(`| ${LABEL[key]} | ${m.r2} | ${m.mae} | ${m.rmse} | ${m.r2Train} |`);
    }
  }
  return out.join("\n");
}

function buildCSV() {
  const q = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const rows = [t.csvHeader];
  for (const c of state.prof.columns) rows.push([c.name, typeName(c.type), c.missing, c.unique, columnSummary(c)].map(q).join(","));
  return "\uFEFF" + rows.join("\r\n");
}

/* ── 유틸 ───────────────────────────────────────────────── */

function escapeHtml(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
function escapeAttr(s) {
  return escapeHtml(s);
}

/* ── 바인딩 ─────────────────────────────────────────────── */

function bind() {
  $("#load-sample").addEventListener("click", loadSample);
  $("#analyze-btn").addEventListener("click", analyze);
  $("#clear-btn").addEventListener("click", () => {
    $("#table-input").value = "";
    $("#input-status").textContent = t.empty;
  });
  $("#file-input").addEventListener("change", async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const text = await file.text();
    setTableText(text, file.name);
  });
  $("#delimiter").addEventListener("change", analyze);
  $$(".seg").forEach((b) =>
    b.addEventListener("click", () => {
      $$(".seg").forEach((o) => o.setAttribute("aria-pressed", String(o === b)));
      renderOutliers();
      runModel();
    })
  );
  $("#exclude-outliers").addEventListener("change", (e) => {
    state.exclude = e.target.checked;
    runModel();
  });
  $("#group-col").addEventListener("change", () => {
    renderGroup();
    if (state.models) renderReport();
  });
  $("#value-col").addEventListener("change", () => {
    renderGroup();
    if (state.models) renderReport();
  });
  $("#target-col").addEventListener("change", () => {
    state.target = $("#target-col").value;
    renderFeatureControls();
    runModel();
  });
  $("#run-btn").addEventListener("click", runModel);
  $("#seed").addEventListener("change", runModel);
  $("#test-size").addEventListener("change", runModel);

  $("#copy-report").addEventListener("click", async () => {
    const status = $("#copy-status");
    const text = reportText();
    try {
      await navigator.clipboard.writeText(text);
      status.textContent = t.copied;
    } catch (e) {
      // 클립보드 권한이 없는 환경(구형 브라우저·일부 임베드)을 위한 예비 경로.
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.left = "-9999px";
      document.body.appendChild(ta);
      ta.select();
      let ok = false;
      try {
        ok = document.execCommand("copy");
      } catch (err) {
        ok = false;
      }
      ta.remove();
      status.textContent = ok ? t.copied : t.copyFail;
    }
  });
  $("#export-md").addEventListener("click", () => download("databrief-report.md", buildMarkdown(), "text/markdown;charset=utf-8"));
  $("#export-csv").addEventListener("click", () => download("databrief-columns.csv", buildCSV(), "text/csv;charset=utf-8"));
  $("#print-report").addEventListener("click", () => window.print());
}

function boot() {
  bind();
  loadSample();
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
else boot();
