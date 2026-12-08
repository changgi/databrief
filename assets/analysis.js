/*!
 * analysis.js — 표 한 장을 프로파일·이상치·집단 통계·상관·4개 회귀모형으로 바꾸는 엔진.
 * 의존 0. 모든 계산은 브라우저(또는 vitest) 안에서만 한다.
 *
 * 원본(2026-07-27 세션 f94671a4)의 analysis.py 가 하던 순서를 그대로 옮겼다:
 *   읽기 → 형 추론 → 기술통계 → Z-score(|z|>3) 이상치 제거 → 집단별 평균 → 상관
 *   → 4모델(Linear·Ridge·Tree·Forest) 비교 → depth 곡선 → 중요도 → 문장.
 * 파이썬과 다른 점은 두 가지다. ① 이상치를 '지우지 않고' 표시만 하고, 지운 결과와
 * 남긴 결과를 나란히 보여 준다(원본은 지운 쪽만 남겼다). ② 결과를 문장으로 만들 때
 * 표본 수·분할·seed 를 함께 적는다(재현 가능성).
 */

/* ── 작은 유틸 ─────────────────────────────────────────────── */

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function round(v, d = 2) {
  if (!Number.isFinite(v)) return null;
  const f = 10 ** d;
  return Math.round((v + Number.EPSILON) * f) / f;
}

export function mean(xs) {
  if (!xs.length) return null;
  let s = 0;
  for (const x of xs) s += x;
  return s / xs.length;
}

export function sd(xs, sample = true) {
  if (xs.length < (sample ? 2 : 1)) return null;
  const m = mean(xs);
  let s = 0;
  for (const x of xs) s += (x - m) ** 2;
  return Math.sqrt(s / (xs.length - (sample ? 1 : 0)));
}

export function quantile(sorted, q) {
  if (!sorted.length) return null;
  if (sorted.length === 1) return sorted[0];
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

/* ── 1. 읽기 ──────────────────────────────────────────────── */

/** 구분자 추정: 따옴표 밖에서 가장 많이 나온 후보. */
export function detectDelimiter(text) {
  const cands = ["\t", ",", ";", "|"];
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length).slice(0, 20);
  let best = { d: ",", score: -1 };
  for (const d of cands) {
    const counts = lines.map((line) => {
      let n = 0;
      let q = false;
      for (let i = 0; i < line.length; i++) {
        const c = line[i];
        if (c === '"') q = !q;
        else if (!q && c === d) n++;
      }
      return n;
    });
    const nonZero = counts.filter((n) => n > 0).length;
    const consistent = counts.length > 1 && counts.every((n) => n === counts[0]);
    const score = nonZero * 10 + (consistent ? 8 : 0) + (counts[0] || 0);
    if (score > best.score) best = { d, score };
  }
  return best.d;
}

/** RFC4180 에 가까운 한 줄 파서. 따옴표 안 구분자·줄바꿈·"" 이스케이프를 지킨다. */
export function parseLine(line, delimiter) {
  const out = [];
  let cur = "";
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) {
      if (c === '"') {
        if (line[i + 1] === '"') {
          cur += '"';
          i++;
        } else q = false;
      } else cur += c;
    } else if (c === '"') q = true;
    else if (c === delimiter) {
      out.push(cur);
      cur = "";
    } else cur += c;
  }
  out.push(cur);
  return out;
}

/**
 * 표 텍스트 → { header, rows, delimiter, warnings }
 * - 머리글은 첫 줄. 같은 이름이 겹치면 `이름 (2)` 로 바꾼다(원본 이름은 warnings 에 남김).
 * - 열 수가 머리글보다 많은 행은 남기고 경고, 적은 행은 빈 칸으로 채운다.
 */
export function parseTable(text, opts = {}) {
  const warnings = [];
  let raw = String(text ?? "").replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  if (!raw.trim()) return { header: [], rows: [], delimiter: ",", warnings: ["empty"] };

  const delimiter = opts.delimiter || detectDelimiter(raw);
  const lines = [];
  // 따옴표 안 줄바꿈을 살려서 레코드로 자른다.
  let buf = "";
  let q = false;
  for (let i = 0; i < raw.length; i++) {
    const c = raw[i];
    if (c === '"') {
      q = !q;
      buf += c;
    } else if (c === "\n" && !q) {
      lines.push(buf);
      buf = "";
    } else buf += c;
  }
  if (buf.length) lines.push(buf);

  const nonEmpty = lines.filter((l) => l.trim().length);
  if (!nonEmpty.length) return { header: [], rows: [], delimiter, warnings: ["empty"] };

  const header = parseLine(nonEmpty[0], delimiter).map((h) => h.trim());
  const seen = new Map();
  const fixed = header.map((h, i) => {
    const base = h || `column_${i + 1}`;
    const n = (seen.get(base) || 0) + 1;
    seen.set(base, n);
    if (n === 1) return base;
    warnings.push(`dup_header:${base}`);
    return `${base} (${n})`;
  });

  const rows = nonEmpty.slice(1).map((line) => {
    const cells = parseLine(line, delimiter);
    if (cells.length > fixed.length) warnings.push("extra_cells");
    if (cells.length < fixed.length) warnings.push("short_row");
    return fixed.map((_, i) => (cells[i] ?? "").trim());
  });

  return { header: fixed, rows, delimiter, warnings: [...new Set(warnings)] };
}

/* ── 2. 형 추론 ───────────────────────────────────────────── */

const NUMBER_RE = /^[-+]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?%?$/;
const PAREN_NUM_RE = /^\((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?\)$/;
const DATE_RE = /^(\d{4})[-./](\d{1,2})[-./](\d{1,2})$|^(\d{4})[-./](\d{1,2})$|^(\d{4})$/;

/** "1,234" "12.5%" "(30)" "약 150" → 숫자. 못 읽으면 null. */
export function toNumber(v) {
  if (v == null) return null;
  let s = String(v).trim();
  if (!s) return null;
  s = s.replace(/^약\s*/, "").replace(/\s/g, "");
  let pct = false;
  if (s.endsWith("%")) {
    pct = true;
    s = s.slice(0, -1);
  }
  let neg = false;
  if (PAREN_NUM_RE.test(s)) {
    neg = true;
    s = s.slice(1, -1);
  }
  if (!NUMBER_RE.test(s)) return null;
  const n = Number(s.replace(/,/g, ""));
  if (!Number.isFinite(n)) return null;
  void pct;
  return neg ? -n : n;
}

/** 범위 표기 "12~15"·"12-15" 를 [12,15] 로. 숫자 한 개면 [n,n]. */
export function toRange(v) {
  const s = String(v ?? "").trim();
  const m = s.match(/^([-+]?[\d,.]+)\s*[~∼〜～-]\s*([-+]?[\d,.]+)$/);
  if (!m) {
    const n = toNumber(s);
    return n == null ? null : [n, n];
  }
  const a = toNumber(m[1]);
  const b = toNumber(m[2]);
  if (a == null || b == null) return null;
  return [a, b];
}

export function parseDate(v) {
  const s = String(v ?? "").trim();
  const m = s.match(DATE_RE);
  if (!m) return null;
  const y = Number(m[1] || m[4] || m[6]);
  const mo = Number(m[2] || m[5] || 1) - 1;
  const d = Number(m[3] || 1);
  const t = Date.UTC(y, mo, d);
  return Number.isFinite(t) ? t : null;
}

export function inferType(values) {
  const vals = values.filter((v) => String(v ?? "").trim() !== "");
  if (!vals.length) return "empty";
  let num = 0;
  let date = 0;
  for (const v of vals) {
    const n = toNumber(v);
    if (n != null) num++;
    else if (parseDate(v) != null) date++;
  }
  if (num / vals.length >= 0.9) return "number";
  if (date / vals.length >= 0.9) return "date";
  const uniq = new Set(vals.map((v) => String(v).trim()));
  if (uniq.size <= Math.max(12, Math.ceil(vals.length * 0.5))) return "category";
  return "text";
}

/* ── 3. 프로파일 ──────────────────────────────────────────── */

export function profile(table) {
  const { header, rows } = table;
  const columns = header.map((name, i) => {
    const values = rows.map((r) => r[i] ?? "");
    const type = inferType(values);
    const nonEmpty = values.filter((v) => String(v).trim() !== "").length;
    const col = {
      name,
      index: i,
      type,
      nonEmpty,
      missing: values.length - nonEmpty,
      unique: new Set(values.filter((v) => String(v).trim() !== "").map((v) => String(v).trim())).size,
      top: [],
      numeric: null,
      date: null,
    };
    if (type === "number") {
      const nums = values.map(toNumber).filter((n) => n != null).sort((a, b) => a - b);
      if (nums.length) {
        col.numeric = {
          min: nums[0],
          q1: quantile(nums, 0.25),
          median: quantile(nums, 0.5),
          q3: quantile(nums, 0.75),
          max: nums[nums.length - 1],
          mean: mean(nums),
          sd: sd(nums),
          count: nums.length,
        };
      }
    } else if (type === "date") {
      const ds = values.map(parseDate).filter((n) => n != null).sort((a, b) => a - b);
      if (ds.length) col.date = { min: ds[0], max: ds[ds.length - 1], count: ds.length };
    } else {
      const counts = new Map();
      for (const v of values) {
        const k = String(v).trim();
        if (!k) continue;
        counts.set(k, (counts.get(k) || 0) + 1);
      }
      col.top = [...counts.entries()]
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "ko"))
        .slice(0, 6)
        .map(([value, count]) => ({ value, count }));
    }
    return col;
  });

  const keys = new Set(rows.map((r) => r.join("\u0001")));
  return {
    rows: rows.length,
    columns,
    totals: {
      rows: rows.length,
      cols: header.length,
      missingCells: columns.reduce((s, c) => s + c.missing, 0),
      duplicateRows: rows.length - keys.size,
      numericCols: columns.filter((c) => c.type === "number").length,
      categoryCols: columns.filter((c) => c.type === "category").length,
    },
  };
}

/* ── 4. 이상치 ────────────────────────────────────────────── */

/**
 * method: 'z' (|z|>threshold) | 'none'
 * 반환: { byColumn, rows:[{index, reasons}], dropIndex:Set, threshold }
 */
export function detectOutliers(table, prof, opts = {}) {
  const method = opts.method || "z";
  const threshold = opts.threshold ?? 3;
  const columns = opts.columns || prof.columns.filter((c) => c.type === "number").map((c) => c.name);
  const byColumn = {};
  const hits = new Map(); // rowIndex -> reasons[]
  if (method === "none") return { method, threshold, byColumn, rows: [], dropIndex: new Set() };

  for (const name of columns) {
    const col = prof.columns.find((c) => c.name === name);
    if (!col || col.type !== "number" || !col.numeric) continue;
    const nums = table.rows.map((r) => toNumber(r[col.index]));
    const valid = nums.filter((n) => n != null);
    const m = mean(valid);
    const s = sd(valid);
    let n = 0;
    nums.forEach((v, i) => {
      if (v == null) return;
      let bad = false;
      let why = "";
      if (method === "z") {
        if (s && Math.abs((v - m) / s) > threshold) {
          bad = true;
          why = `z=${round((v - m) / s, 2)}`;
        }
      } else if (method === "iqr" && col.numeric) {
        const iqr = col.numeric.q3 - col.numeric.q1;
        const lo = col.numeric.q1 - 1.5 * iqr;
        const hi = col.numeric.q3 + 1.5 * iqr;
        if (v < lo || v > hi) {
          bad = true;
          why = `IQR ${round(lo, 1)}~${round(hi, 1)}`;
        }
      }
      if (bad) {
        n++;
        if (!hits.has(i)) hits.set(i, []);
        hits.get(i).push(`${name} ${why}`);
      }
    });
    byColumn[name] = n;
  }

  const rows = [...hits.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([index, reasons]) => ({ index, reasons }));
  return { method, threshold, byColumn, rows, dropIndex: new Set(rows.map((r) => r.index)) };
}

/* ── 5. 집단 통계 ─────────────────────────────────────────── */

export function groupStats(table, prof, groupName, valueName) {
  const g = prof.columns.find((c) => c.name === groupName);
  const v = prof.columns.find((c) => c.name === valueName);
  if (!g || !v || v.type !== "number") return [];
  const buckets = new Map();
  for (const row of table.rows) {
    const key = String(row[g.index] ?? "").trim() || "(blank)";
    const n = toNumber(row[v.index]);
    if (n == null) continue;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(n);
  }
  return [...buckets.entries()]
    .map(([key, xs]) => ({
      key,
      count: xs.length,
      mean: round(mean(xs), 2),
      sd: round(sd(xs), 2),
      min: round(Math.min(...xs), 2),
      max: round(Math.max(...xs), 2),
    }))
    .sort((a, b) => b.mean - a.mean);
}

/* ── 6. 상관 ──────────────────────────────────────────────── */

export function corr(xs, ys) {
  const pairs = [];
  for (let i = 0; i < xs.length; i++) if (xs[i] != null && ys[i] != null) pairs.push([xs[i], ys[i]]);
  const n = pairs.length;
  if (n < 3) return null;
  const mx = mean(pairs.map((p) => p[0]));
  const my = mean(pairs.map((p) => p[1]));
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (const [x, y] of pairs) {
    sxy += (x - mx) * (y - my);
    sxx += (x - mx) ** 2;
    syy += (y - my) ** 2;
  }
  if (sxx === 0 || syy === 0) return null;
  return sxy / Math.sqrt(sxx * syy);
}

export function correlation(table, prof, names) {
  const cols = names.map((n) => prof.columns.find((c) => c.name === n)).filter((c) => c && c.type === "number");
  const data = cols.map((c) => table.rows.map((r) => toNumber(r[c.index])));
  const out = { names: cols.map((c) => c.name), matrix: [] };
  for (let i = 0; i < cols.length; i++) {
    const row = [];
    for (let j = 0; j < cols.length; j++) row.push(i === j ? 1 : round(corr(data[i], data[j]), 3));
    out.matrix.push(row);
  }
  return out;
}

/* ── 7. 설계행렬 ──────────────────────────────────────────── */

/** 숫자 열은 그대로, 범주 열은 one-hot(dropFirst). 결측은 열 평균(숫자)·전부 0(범주). */
export function buildDesign(table, prof, opts = {}) {
  const target = opts.target;
  const tCol = prof.columns.find((c) => c.name === target);
  if (!tCol) throw new Error("target_missing");
  if (tCol.type !== "number") throw new Error("target_not_numeric");

  const exclude = new Set([target, ...(opts.exclude || [])]);
  const features = opts.features
    ? prof.columns.filter((c) => opts.features.includes(c.name) && !exclude.has(c.name))
    : prof.columns.filter((c) => !exclude.has(c.name) && (c.type === "number" || c.type === "category"));

  const names = [];
  const blocks = [];
  for (const f of features) {
    if (f.type === "number") {
      const raw = table.rows.map((r) => toNumber(r[f.index]));
      const ok = raw.filter((n) => n != null);
      const m = mean(ok) ?? 0;
      blocks.push({ name: f.name, kind: "numeric", values: raw.map((n) => (n == null ? m : n)) });
      names.push(f.name);
    } else {
      const cats = f.top.map((t) => t.value);
      // 카테고리가 너무 많으면 상위 8개만 두고 나머지는 기타로.
      const top = cats.slice(0, 8);
      const seen = new Set(top);
      const levels = top.slice(1); // dropFirst
      for (const lv of levels) {
        blocks.push({
          name: `${f.name}=${lv}`,
          kind: "dummy",
          values: table.rows.map((r) => {
            const v = String(r[f.index] ?? "").trim();
            const key = seen.has(v) ? v : top[0];
            return key === lv ? 1 : 0;
          }),
        });
        names.push(`${f.name}=${lv}`);
      }
    }
  }
  const y = table.rows.map((r) => toNumber(r[tCol.index]));
  const keep = y.map((v) => v != null);
  const X = table.rows.map((_, i) => blocks.map((b) => b.values[i]));
  const Xk = X.filter((_, i) => keep[i]);
  const yk = y.filter((v) => v != null);
  return {
    X: Xk,
    y: yk,
    names,
    target,
    rows: yk.length,
    droppedRows: y.length - yk.length,
    columnsUsed: features.map((f) => ({ name: f.name, type: f.type })),
  };
}

export function splitIndices(n, testSize = 0.25, seed = 42) {
  const rnd = mulberry32(seed);
  const idx = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [idx[i], idx[j]] = [idx[j], idx[i]];
  }
  const nTest = Math.max(1, Math.round(n * testSize));
  return { test: idx.slice(0, nTest).sort((a, b) => a - b), train: idx.slice(nTest).sort((a, b) => a - b) };
}

export function standardize(X, meanVec, sdVec) {
  const p = X[0]?.length ?? 0;
  const mu = meanVec || Array.from({ length: p }, (_, j) => mean(X.map((r) => r[j])) ?? 0);
  const sg = sdVec || Array.from({ length: p }, (_, j) => sd(X.map((r) => r[j])) || 1);
  const Z = X.map((r) => r.map((v, j) => (sg[j] ? (v - mu[j]) / sg[j] : 0)));
  return { Z, mean: mu, sd: sg };
}

/* ── 8. 모형 ──────────────────────────────────────────────── */

/** (X'X + λI)β = X'y — 가우스 소거법. 절편 열(마지막)은 벌점을 주지 않는다. */
export function solveNormal(X, y, lambda = 0) {
  const n = X.length;
  const p = X[0].length;
  const A = Array.from({ length: p }, () => new Array(p + 1).fill(0));
  for (let i = 0; i < p; i++) {
    for (let j = 0; j < p; j++) {
      let s = 0;
      for (let k = 0; k < n; k++) s += X[k][i] * X[k][j];
      A[i][j] = s + (i === j && i < p - 1 ? lambda : 0);
    }
    let s = 0;
    for (let k = 0; k < n; k++) s += X[k][i] * y[k];
    A[i][p] = s;
  }
  // 부분 피벗 가우스 소거
  for (let c = 0; c < p; c++) {
    let piv = c;
    for (let r = c + 1; r < p; r++) if (Math.abs(A[r][c]) > Math.abs(A[piv][c])) piv = r;
    if (Math.abs(A[piv][c]) < 1e-12) continue;
    [A[c], A[piv]] = [A[piv], A[c]];
    const d = A[c][c];
    for (let j = c; j <= p; j++) A[c][j] /= d;
    for (let r = 0; r < p; r++) {
      if (r === c) continue;
      const f = A[r][c];
      if (!f) continue;
      for (let j = c; j <= p; j++) A[r][j] -= f * A[c][j];
    }
  }
  return A.map((row) => (Number.isFinite(row[p]) ? row[p] : 0));
}

function withIntercept(X) {
  return X.map((r) => [...r, 1]);
}

export function fitLinear(X, y, opts = {}) {
  const Xi = withIntercept(X);
  const beta = solveNormal(Xi, y, opts.lambda ?? 0);
  const coefs = beta.slice(0, -1);
  const intercept = beta[beta.length - 1];
  return {
    kind: opts.lambda ? "ridge" : "linear",
    lambda: opts.lambda ?? 0,
    coefs,
    intercept,
    predict: (Z) => Z.map((r) => r.reduce((s, v, j) => s + v * coefs[j], intercept)),
  };
}

/** CART 회귀나무 — 분산 감소가 가장 큰 지점에서 자른다. 후보 분할은 분위수 24개. */
export function fitTree(X, y, opts = {}) {
  const maxDepth = opts.maxDepth ?? 5;
  const minSamples = opts.minSamples ?? 4;
  const featIdx = opts.features || X[0].map((_, j) => j);
  const maxCand = opts.candidates ?? 24;

  function build(idx, depth) {
    const ys = idx.map((i) => y[i]);
    const m = mean(ys) ?? 0;
    const node = { leaf: true, value: m, n: idx.length, depth };
    if (depth >= maxDepth || idx.length < minSamples * 2) return node;
    const parentSse = ys.reduce((s, v) => s + (v - m) ** 2, 0);
    if (parentSse <= 1e-12) return node;

    let best = null;
    for (const j of featIdx) {
      const vals = idx.map((i) => X[i][j]);
      const uniq = [...new Set(vals)].sort((a, b) => a - b);
      if (uniq.length < 2) continue;
      let cands = uniq;
      if (uniq.length > maxCand) {
        cands = [];
        for (let k = 1; k <= maxCand; k++) cands.push(uniq[Math.floor((k / (maxCand + 1)) * (uniq.length - 1))]);
        cands = [...new Set(cands)];
      }
      for (let k = 0; k < cands.length - 1; k++) {
        const thr = (cands[k] + cands[k + 1]) / 2;
        const left = [];
        const right = [];
        for (const i of idx) (X[i][j] <= thr ? left : right).push(i);
        if (left.length < minSamples || right.length < minSamples) continue;
        const ml = mean(left.map((i) => y[i]));
        const mr = mean(right.map((i) => y[i]));
        let sse = 0;
        for (const i of left) sse += (y[i] - ml) ** 2;
        for (const i of right) sse += (y[i] - mr) ** 2;
        const gain = parentSse - sse;
        if (!best || gain > best.gain) best = { gain, j, thr, left, right };
      }
    }
    if (!best || best.gain <= 1e-9) return node;
    return {
      leaf: false,
      j: best.j,
      thr: best.thr,
      n: idx.length,
      depth,
      gain: best.gain,
      left: build(best.left, depth + 1),
      right: build(best.right, depth + 1),
    };
  }

  const root = build(X.map((_, i) => i), 0);
  const predictOne = (row) => {
    let node = root;
    while (!node.leaf) node = row[node.j] <= node.thr ? node.left : node.right;
    return node.value;
  };
  return {
    kind: "tree",
    maxDepth,
    root,
    predictOne,
    predict: (Z) => Z.map(predictOne),
    nodes: countNodes(root),
  };
}

function countNodes(node) {
  return node.leaf ? 1 : 1 + countNodes(node.left) + countNodes(node.right);
}

export function fitForest(X, y, opts = {}) {
  const trees = opts.trees ?? 60;
  const maxDepth = opts.maxDepth ?? 6;
  const seed = opts.seed ?? 42;
  const featFrac = opts.featureFraction ?? 0.6;
  const minSamples = opts.minSamples ?? 4;
  const rnd = mulberry32(seed);
  const p = X[0].length;
  const models = [];
  for (let t = 0; t < trees; t++) {
    const idx = [];
    for (let i = 0; i < X.length; i++) idx.push(Math.floor(rnd() * X.length));
    const feats = [];
    const pool = Array.from({ length: p }, (_, j) => j);
    const take = Math.max(1, Math.round(p * featFrac));
    for (let k = 0; k < take && pool.length; k++) feats.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0]);
    // 부트스트랩 표본으로 나무를 만든다(같은 인덱스 중복 허용).
    const subX = idx.map((i) => X[i]);
    const subY = idx.map((i) => y[i]);
    const m = fitTree(subX, subY, { maxDepth, minSamples, features: feats, candidates: 16 });
    models.push(m);
  }
  return {
    kind: "forest",
    trees: models.length,
    maxDepth,
    models,
    predict: (Z) => Z.map((row) => mean(models.map((m) => m.predictOne(row)))),
    depth: (row) => mean(models.map((m) => depthOf(m.root, row))),
  };
}

function depthOf(node, row) {
  let d = 0;
  let n = node;
  while (!n.leaf) {
    n = row[n.j] <= n.thr ? n.left : n.right;
    d++;
  }
  return d;
}

/* ── 9. 평가 지표 ─────────────────────────────────────────── */

export function metrics(yTrue, yPred) {
  const n = yTrue.length;
  if (!n) return { r2: null, mae: null, rmse: null };
  const m = mean(yTrue);
  let ssr = 0;
  let sst = 0;
  let ae = 0;
  let se = 0;
  for (let i = 0; i < n; i++) {
    const e = yTrue[i] - yPred[i];
    ssr += e ** 2;
    sst += (yTrue[i] - m) ** 2;
    ae += Math.abs(e);
    se += e ** 2;
  }
  return {
    r2: sst === 0 ? null : round(1 - ssr / sst, 4),
    mae: round(ae / n, 3),
    rmse: round(Math.sqrt(se / n), 3),
  };
}

/**
 * 4개 모형을 같은 분할·같은 seed 로 돌린다.
 * 선형·릿지는 표준화한 설계행렬을, 나무·숲은 원값을 쓴다(원본과 같은 선택).
 */
export function runModels(design, opts = {}) {
  const seed = opts.seed ?? 42;
  const testSize = opts.testSize ?? 0.25;
  const { X, y, names } = design;
  if (X.length < 8) throw new Error("too_few_rows");
  const { train, test } = splitIndices(X.length, testSize, seed);
  const Xtr = train.map((i) => X[i]);
  const ytr = train.map((i) => y[i]);
  const Xte = test.map((i) => X[i]);
  const yte = test.map((i) => y[i]);
  const sc = standardize(Xtr);
  const Ztr = sc.Z;
  const Zte = Xte.map((r) => r.map((v, j) => (sc.sd[j] ? (v - sc.mean[j]) / sc.sd[j] : 0)));

  const lin = fitLinear(Ztr, ytr);
  const ridge = fitLinear(Ztr, ytr, { lambda: opts.lambda ?? 1 });
  const tree = fitTree(Xtr, ytr, { maxDepth: opts.treeDepth ?? 5 });
  const forest = fitForest(Xtr, ytr, { trees: opts.trees ?? 60, maxDepth: 6, seed });

  const models = {
    linear: { label: "Linear", ...metrics(yte, lin.predict(Zte)), r2Train: metrics(ytr, lin.predict(Ztr)).r2, coefs: lin.coefs.map((c, j) => ({ name: names[j], value: round(c, 3) })) },
    ridge: { label: "Ridge", ...metrics(yte, ridge.predict(Zte)), r2Train: metrics(ytr, ridge.predict(Ztr)).r2, coefs: ridge.coefs.map((c, j) => ({ name: names[j], value: round(c, 3) })) },
    tree: { label: "Tree", ...metrics(yte, tree.predict(Xte)), r2Train: metrics(ytr, tree.predict(Xtr)).r2, nodes: tree.nodes },
    forest: { label: "Forest", ...metrics(yte, forest.predict(Xte)), r2Train: metrics(ytr, forest.predict(Xtr)).r2, trees: forest.trees },
  };
  const order = Object.entries(models).sort((a, b) => (b[1].r2 ?? -9) - (a[1].r2 ?? -9));
  const spread = models.linear.r2 != null && models.forest.r2 != null ? round(models.forest.r2 - models.linear.r2, 4) : null;

  return {
    seed,
    testSize,
    n: X.length,
    train: train.length,
    test: test.length,
    names,
    models,
    best: order[0][0],
    order: order.map(([k]) => k),
    spread,
    target: design.target,
    details: { tree, forest, lin, ridge, sc },
  };
}

/** max_depth 1~15 의 train/test R² — 나무가 언제 과적합으로 넘어가는지 보여 준다. */
export function depthCurve(design, opts = {}) {
  const seed = opts.seed ?? 42;
  const { train, test } = splitIndices(design.X.length, opts.testSize ?? 0.25, seed);
  const Xtr = train.map((i) => design.X[i]);
  const ytr = train.map((i) => design.y[i]);
  const Xte = test.map((i) => design.X[i]);
  const yte = test.map((i) => design.y[i]);
  const out = [];
  for (let d = 1; d <= (opts.maxDepth ?? 15); d++) {
    const t = fitTree(Xtr, ytr, { maxDepth: d });
    out.push({
      depth: d,
      train: metrics(ytr, t.predict(Xtr)).r2,
      test: metrics(yte, t.predict(Xte)).r2,
    });
  }
  let best = out[0];
  for (const p of out) if ((p.test ?? -9) > (best.test ?? -9)) best = p;
  return { points: out, best };
}

/** 순열 중요도 — 테스트셋에서 한 열을 섞었을 때 R² 가 얼마나 떨어지는지. */
export function permutationImportance(model, X, y, names, opts = {}) {
  const rnd = mulberry32(opts.seed ?? 7);
  const repeats = opts.repeats ?? 3;
  const base = metrics(y, model.predict(X)).r2 ?? 0;
  const out = names.map((name, j) => {
    let drop = 0;
    for (let r = 0; r < repeats; r++) {
      const perm = X.map((row) => row.slice());
      const col = perm.map((row) => row[j]);
      for (let i = col.length - 1; i > 0; i--) {
        const k = Math.floor(rnd() * (i + 1));
        [col[i], col[k]] = [col[k], col[i]];
      }
      perm.forEach((row, i) => (row[j] = col[i]));
      drop += base - (metrics(y, model.predict(perm)).r2 ?? 0);
    }
    return { name, drop: round(drop / repeats, 4) };
  });
  return out.sort((a, b) => b.drop - a.drop);
}

/* ── 10. 문장 ─────────────────────────────────────────────── */

/**
 * 결과 → 사람이 읽는 문장 배열. 숫자는 전부 실측값이고, 표본·분할·seed 를 함께 적는다.
 * lang: 'ko' | 'en'
 */
export function narrative(res, ctx, lang = "ko") {
  const ko = lang === "ko";
  const p = ctx.profile;
  const out = [];
  const best = res.models[res.best];
  const tag = { linear: ko ? "선형" : "linear", ridge: ko ? "릿지" : "ridge", tree: ko ? "나무" : "tree", forest: ko ? "숲" : "forest" }[res.best];

  out.push(
    ko
      ? `표는 ${p.totals.rows}행 ${p.totals.cols}열이고, 숫자 열 ${p.totals.numericCols}개·범주 열 ${p.totals.categoryCols}개입니다. 빈 칸 ${p.totals.missingCells}개, 같은 행 ${p.totals.duplicateRows}개를 확인했습니다.`
      : `The table has ${p.totals.rows} rows and ${p.totals.cols} columns — ${p.totals.numericCols} numeric and ${p.totals.categoryCols} categorical. It contains ${p.totals.missingCells} blank cells and ${p.totals.duplicateRows} duplicated rows.`
  );

  if (ctx.outliers && ctx.outliers.rows.length) {
    const worst = Object.entries(ctx.outliers.byColumn).sort((a, b) => b[1] - a[1])[0];
    out.push(
      ko
        ? `이상치(${ctx.outliers.method === "z" ? `|z|>${ctx.outliers.threshold}` : "IQR 1.5배"})로 표시된 행은 ${ctx.outliers.rows.length}개입니다. 가장 많은 열은 「${worst[0]}」 ${worst[1]}건입니다. 지우지 않고 표시만 했습니다.`
        : `${ctx.outliers.rows.length} rows are flagged as outliers (${ctx.outliers.method === "z" ? `|z|>${ctx.outliers.threshold}` : "1.5×IQR"}). The most affected column is “${worst[0]}” with ${worst[1]}. They are flagged, not removed.`
    );
  } else {
    out.push(ko ? "이상치로 표시된 행이 없습니다. 분포가 한쪽으로 길게 늘어나지 않았다는 뜻입니다." : "No rows were flagged as outliers — the distributions do not stretch far to one side.");
  }

  if (ctx.topCorr) {
    const { a, b, r } = ctx.topCorr;
    const dir = r > 0 ? (ko ? "함께 오릅니다" : "move together") : ko ? "반대로 움직입니다" : "move in opposite directions";
    out.push(
      ko
        ? `「${ctx.target}」와 가장 가까운 열은 「${a}」입니다(r=${r}). ${Math.abs(r) >= 0.5 ? "관계가 뚜렷한 편이라 " + dir + "." : "관계는 약한 편이라 " + dir + "."}`
        : `The column closest to “${ctx.target}” is “${a}” (r=${r}). The two ${Math.abs(r) >= 0.5 ? "clearly " : "weakly "}${dir}.`
    );
  }

  if (ctx.group) {
    const top = ctx.group[0];
    const bottom = ctx.group[ctx.group.length - 1];
    if (top && bottom && ctx.group.length > 1) {
      out.push(
        ko
          ? `「${ctx.groupBy}」별로 다시 더한 「${ctx.valueBy}」 평균은 「${top.key}」가 ${top.mean}로 가장 높고 「${bottom.key}」가 ${bottom.mean}로 가장 낮습니다. 차이는 ${round(top.mean - bottom.mean, 2)}입니다.`
          : `Grouped by “${ctx.groupBy}”, the mean of “${ctx.valueBy}” is highest for “${top.key}” (${top.mean}) and lowest for “${bottom.key}” (${bottom.mean}) — a gap of ${round(top.mean - bottom.mean, 2)}.`
      );
    }
  }

  out.push(
    ko
      ? `「${res.target}」를 맞히는 모형 4개를 같은 분할(학습 ${res.train}·시험 ${res.test}, seed ${res.seed})에서 비교했습니다. 시험 R²가 가장 높은 것은 ${tag} 모형(${best.r2})이고, 평균 절대오차는 ${best.mae}입니다.`
      : `Four models predicting “${res.target}” were compared on one split (train ${res.train} · test ${res.test}, seed ${res.seed}). The ${tag} model scored the highest test R² (${best.r2}) with a mean absolute error of ${best.mae}.`
  );

  const lin = res.models.linear;
  if (res.spread != null) {
    out.push(
      ko
        ? `선형 모형과 숲의 R² 차이는 ${res.spread}입니다. ${res.spread > 0.05 ? "차이가 커서 곡선 관계나 상호작용을 먼저 의심해야 합니다." : "차이가 작아, 숫자만으로 설명되는 몫이 대부분이라는 뜻입니다."} 이 차이는 모형 선택의 근거이지 인과의 근거가 아닙니다.`
        : `The R² gap between the linear and forest models is ${res.spread}. ${res.spread > 0.05 ? "That gap is large enough to suspect curvature or interactions first." : "The gap is small, so most of the signal is captured by a straight-line fit."} The gap justifies a model choice, not a causal claim.`
    );
  }
  void lin;

  const imp = ctx.importance?.[0];
  if (imp) {
    out.push(
      ko
        ? `시험셋에서 한 열을 섞었을 때 R²가 가장 크게 떨어지는 열은 「${imp.name}」(−${imp.drop})입니다. 중요도는 「이 모형 안에서」의 뜻이고, 원인이라는 뜻이 아닙니다.`
        : `Shuffling one column on the test set hurts R² most for “${imp.name}” (−${imp.drop}). Importance means “inside this model”, not “the cause”.`
    );
  }

  if (res.n < 60) {
    out.push(
      ko
        ? `표본이 ${res.n}행으로 작습니다. R²는 분할에 따라 크게 흔들릴 수 있으니 seed를 바꿔 두 번 더 돌려 보세요.`
        : `The sample is small (${res.n} rows), so R² can swing with the split. Re-run with another seed before quoting it.`
    );
  }
  return out;
}
