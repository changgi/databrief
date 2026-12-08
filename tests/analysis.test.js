import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  parseTable,
  detectDelimiter,
  parseLine,
  toNumber,
  toRange,
  inferType,
  profile,
  detectOutliers,
  groupStats,
  corr,
  correlation,
  buildDesign,
  splitIndices,
  standardize,
  fitLinear,
  fitTree,
  fitForest,
  metrics,
  runModels,
  depthCurve,
  permutationImportance,
  narrative,
  quantile,
  sd,
  mulberry32,
} from "../assets/analysis.js";

const ROOT = path.resolve(__dirname, "..");
const SAMPLE = fs.readFileSync(path.join(ROOT, "data/sample-projects.csv"), "utf8");

const SMALL = [
  "코드,유형,예산,집행률",
  "A-1,문화,10,90",
  "A-2,문화,12,88",
  "A-3,복지,30,70",
  "A-4,복지,32,72",
  "A-5,환경,11,91",
];
const smallTable = () => parseTable(SMALL.join("\n"));

describe("읽기", () => {
  it("탭이 더 많으면 탭을 구분자로 고른다", () => {
    expect(detectDelimiter("a\tb\tc\n1\t2\t3")).toBe("\t");
  });
  it("쉼표 표는 쉼표를 고른다", () => {
    expect(detectDelimiter("a,b,c\n1,2,3")).toBe(",");
  });
  it("따옴표 안의 쉼표를 한 칸으로 읽는다", () => {
    expect(parseLine('"가,나",다', ",")).toEqual(["가,나", "다"]);
  });
  it("따옴표 두 번은 따옴표 한 글자다", () => {
    expect(parseLine('"그는 ""좋다""고 했다",x', ",")).toEqual(['그는 "좋다"고 했다', "x"]);
  });
  it("BOM 을 떼어 낸다", () => {
    const t = parseTable("\uFEFFa,b\n1,2");
    expect(t.header).toEqual(["a", "b"]);
  });
  it("머리글이 겹치면 번호를 붙이고 경고한다", () => {
    const t = parseTable("a,a,b\n1,2,3");
    expect(t.header).toEqual(["a", "a (2)", "b"]);
    expect(t.warnings).toContain("dup_header:a");
  });
  it("칸이 모자란 행은 빈 칸으로 채운다", () => {
    const t = parseTable("a,b,c\n1,2");
    expect(t.rows[0]).toEqual(["1", "2", ""]);
    expect(t.warnings).toContain("short_row");
  });
  it("따옴표 안 줄바꿈을 한 행으로 유지한다", () => {
    const t = parseTable('a,b\n"줄1\n줄2",2');
    expect(t.rows.length).toBe(1);
    expect(t.rows[0][0]).toContain("줄2");
  });
  it("빈 입력은 빈 표다", () => {
    expect(parseTable("   ").header).toEqual([]);
  });
});

describe("숫자 해석", () => {
  it("천 단위 쉼표를 읽는다", () => expect(toNumber("1,234")).toBe(1234));
  it("퍼센트를 숫자로 읽는다", () => expect(toNumber("12.5%")).toBe(12.5));
  it("괄호는 음수다", () => expect(toNumber("(30)")).toBe(-30));
  it("「약」 접두사를 떼고 읽는다", () => expect(toNumber("약 150")).toBe(150));
  it("글자는 null 이다", () => expect(toNumber("미정")).toBeNull());
  it("범위를 두 수로 읽는다", () => expect(toRange("12~15")).toEqual([12, 15]));
  it("범위가 아니면 같은 수 두 개", () => expect(toRange("7")).toEqual([7, 7]));
});

describe("형 추론", () => {
  it("숫자 열", () => expect(inferType(["1", "2.5", "3"])).toBe("number"));
  it("범주 열", () => expect(inferType(["가", "나", "가", "나"])).toBe("category"));
  it("날짜 열", () => expect(inferType(["2024-01-02", "2024-03-04"])).toBe("date"));
  it("고유값이 많은 글자는 텍스트", () => {
    const vals = Array.from({ length: 20 }, (_, i) => `설명 ${i} ${"가".repeat(i)}`);
    expect(inferType(vals)).toBe("text");
  });
  it("빈 열", () => expect(inferType(["", "  "])).toBe("empty"));
});

describe("프로파일", () => {
  const p = profile(smallTable());
  it("행·열 수", () => {
    expect(p.totals.rows).toBe(5);
    expect(p.totals.cols).toBe(4);
  });
  it("빈 칸 0", () => expect(p.totals.missingCells).toBe(0));
  it("예산 평균", () => {
    const col = p.columns.find((c) => c.name === "예산");
    expect(col.numeric.mean).toBe(19);
    expect(col.numeric.min).toBe(10);
    expect(col.numeric.max).toBe(32);
  });
  it("범주 상위 값", () => {
    const col = p.columns.find((c) => c.name === "유형");
    expect(col.top[0]).toEqual({ value: "문화", count: 2 });
  });
  it("같은 행 세기", () => {
    const t = parseTable("a,b\n1,2\n1,2\n3,4");
    expect(profile(t).totals.duplicateRows).toBe(1);
  });
  it("사분위", () => {
    expect(quantile([1, 2, 3, 4], 0.5)).toBe(2.5);
    expect(quantile([5], 0.75)).toBe(5);
  });
  it("표본 표준편차", () => {
    expect(sd([2, 4, 4, 4, 5, 5, 7, 9])).toBeCloseTo(2.138, 3);
  });
});

describe("이상치", () => {
  const rows = ["x,y"];
  for (let i = 1; i <= 30; i++) rows.push(`${i},${i + 9}`);
  rows.push("31,900");
  const t = parseTable(rows.join("\n"));
  const p = profile(t);
  it("z 기준으로 큰 값 하나를 잡는다", () => {
    const o = detectOutliers(t, p, { method: "z", threshold: 3 });
    expect(o.rows.length).toBe(1);
    expect(o.rows[0].index).toBe(30);
    expect(o.byColumn.y).toBe(1);
  });
  it("IQR 기준도 같은 행을 잡는다", () => {
    const o = detectOutliers(t, p, { method: "iqr" });
    expect(o.rows.map((r) => r.index)).toEqual([30]);
  });
  it("표시를 끄면 아무 행도 잡지 않는다", () => {
    const o = detectOutliers(t, p, { method: "none" });
    expect(o.rows.length).toBe(0);
    expect(o.dropIndex.size).toBe(0);
  });
  it("이상치가 없으면 빈 목록", () => {
    const tt = parseTable("x\n1\n2\n3\n4\n5");
    expect(detectOutliers(tt, profile(tt), { method: "z" }).rows.length).toBe(0);
  });
});

describe("집단 통계", () => {
  const t = smallTable();
  const p = profile(t);
  it("평균 내림차순으로 세운다", () => {
    const g = groupStats(t, p, "유형", "예산");
    expect(g.map((r) => r.key)).toEqual(["복지", "문화", "환경"]);
    expect(g[0].mean).toBe(31);
  });
  it("건수를 함께 센다", () => {
    expect(groupStats(t, p, "유형", "예산")[0].count).toBe(2);
  });
  it("숫자 열이 아니면 빈 배열", () => {
    expect(groupStats(t, p, "유형", "코드")).toEqual([]);
  });
});

describe("상관", () => {
  it("완전한 양의 상관", () => expect(corr([1, 2, 3, 4], [2, 4, 6, 8])).toBeCloseTo(1, 6));
  it("완전한 음의 상관", () => expect(corr([1, 2, 3, 4], [8, 6, 4, 2])).toBeCloseTo(-1, 6));
  it("값이 하나면 null", () => expect(corr([1], [2])).toBeNull());
  it("행렬의 대각은 1", () => {
    const t = smallTable();
    const c = correlation(t, profile(t), ["예산", "집행률"]);
    expect(c.matrix[0][0]).toBe(1);
    expect(c.matrix[0][1]).toBe(c.matrix[1][0]);
  });
});

describe("설계행렬", () => {
  const t = parseTable("x,유형,목표\n1,가,10\n2,나,20\n3,가,30\n4,나,40");
  const p = profile(t);
  it("범주는 one-hot, 첫 수준은 뺀다", () => {
    const d = buildDesign(t, p, { target: "목표" });
    expect(d.names).toContain("유형=나");
    expect(d.names).not.toContain("유형=가");
  });
  it("목표가 숫자가 아니면 오류", () => {
    expect(() => buildDesign(t, p, { target: "유형" })).toThrow("target_not_numeric");
  });
  it("결측 목표 행은 뺀다", () => {
    const t2 = parseTable("x,목표\n1,10\n2,\n3,30");
    const d = buildDesign(t2, profile(t2), { target: "목표" });
    expect(d.rows).toBe(2);
    expect(d.droppedRows).toBe(1);
  });
  it("숫자 결측은 열 평균으로 채운다", () => {
    const t2 = parseTable("x,목표\n1,10\n,20\n3,30");
    const d = buildDesign(t2, profile(t2), { target: "목표", features: ["x"] });
    expect(d.X[1][0]).toBe(2);
  });
});

describe("분할", () => {
  it("seed 가 같으면 같은 분할", () => {
    expect(splitIndices(50, 0.25, 7)).toEqual(splitIndices(50, 0.25, 7));
  });
  it("seed 가 다르면 다른 분할", () => {
    expect(splitIndices(50, 0.25, 7).test).not.toEqual(splitIndices(50, 0.25, 8).test);
  });
  it("학습과 시험이 겹치지 않는다", () => {
    const s = splitIndices(40, 0.25, 42);
    expect(s.train.filter((i) => s.test.includes(i))).toEqual([]);
  });
  it("시험 크기", () => expect(splitIndices(40, 0.25, 42).test.length).toBe(10));
});

describe("선형·릿지", () => {
  const X = [[1], [2], [3], [4], [5], [6]];
  const y = X.map(([x]) => 2 * x + 1);
  it("y=2x+1 의 계수를 되찾는다", () => {
    const m = fitLinear(X, y);
    expect(m.coefs[0]).toBeCloseTo(2, 6);
    expect(m.intercept).toBeCloseTo(1, 6);
  });
  it("완전한 직선은 R²=1", () => {
    const m = fitLinear(X, y);
    expect(metrics(y, m.predict(X)).r2).toBeCloseTo(1, 6);
  });
  it("릿지는 계수를 줄인다", () => {
    const lin = fitLinear(X, y);
    const rid = fitLinear(X, y, { lambda: 5 });
    expect(Math.abs(rid.coefs[0])).toBeLessThan(Math.abs(lin.coefs[0]));
  });
  it("표준화는 평균 0", () => {
    const { Z } = standardize(X);
    const mean = Z.reduce((s, [v]) => s + v, 0) / Z.length;
    expect(Math.abs(mean)).toBeLessThan(1e-9);
  });
});

describe("나무·숲", () => {
  const X = [];
  const y = [];
  for (let i = 0; i < 60; i++) {
    X.push([i % 10, i / 60]);
    y.push(i % 10 < 3 ? 1 : i % 10 < 7 ? 5 : 10);
  }
  it("계단 함수를 맞힌다", () => {
    const t = fitTree(X, y, { maxDepth: 4 });
    expect(metrics(y, t.predict(X)).r2).toBeGreaterThan(0.99);
  });
  it("깊이를 제한하면 더 단순하다", () => {
    const depthOf = (node) => (node.leaf ? 0 : 1 + Math.max(depthOf(node.left), depthOf(node.right)));
    const shallow = fitTree(X, y, { maxDepth: 1 });
    const deep = fitTree(X, y, { maxDepth: 6 });
    expect(depthOf(shallow.root)).toBe(1);
    expect(depthOf(deep.root)).toBeGreaterThan(1);
  });
  it("숲은 seed 가 같으면 같은 예측", () => {
    const a = fitForest(X, y, { trees: 12, maxDepth: 4, seed: 3 });
    const b = fitForest(X, y, { trees: 12, maxDepth: 4, seed: 3 });
    expect(a.predict(X)).toEqual(b.predict(X));
  });
  it("숲은 평균보다 잘 맞힌다", () => {
    const f = fitForest(X, y, { trees: 20, maxDepth: 4, seed: 1 });
    expect(metrics(y, f.predict(X)).r2).toBeGreaterThan(0.6);
  });
  it("seed 가 다르면 예측이 달라진다", () => {
    const a = fitForest(X, y, { trees: 8, maxDepth: 3, seed: 3 });
    const b = fitForest(X, y, { trees: 8, maxDepth: 3, seed: 4 });
    expect(a.predict(X)).not.toEqual(b.predict(X));
  });
});

describe("지표", () => {
  it("완벽한 예측", () => {
    const m = metrics([1, 2, 3], [1, 2, 3]);
    expect(m.r2).toBe(1);
    expect(m.mae).toBe(0);
    expect(m.rmse).toBe(0);
  });
  it("평균 예측은 R²=0", () => {
    expect(metrics([1, 2, 3], [2, 2, 2]).r2).toBe(0);
  });
  it("MAE 는 절대오차 평균", () => {
    expect(metrics([1, 2, 3], [2, 2, 2]).mae).toBeCloseTo(0.667, 3);
  });
});

describe("샘플 표", () => {
  const table = parseTable(SAMPLE);
  const p = profile(table);
  it("280행 14열", () => {
    expect(p.totals.rows).toBe(280);
    expect(p.totals.cols).toBe(14);
  });
  it("빈 칸 3 · 같은 행 2", () => {
    expect(p.totals.missingCells).toBe(3);
    expect(p.totals.duplicateRows).toBe(2);
  });
  it("숫자 8열 · 범주 5열 · 텍스트 1열", () => {
    expect(p.totals.numericCols).toBe(8);
    expect(p.totals.categoryCols).toBe(5);
  });
  it("표기 편차가 두 가지로 잡힌다", () => {
    const g = groupStats(table, p, "사업유형", "집행률_퍼센트");
    expect(g.some((r) => r.key === "문화.체육")).toBe(true);
    expect(g.some((r) => r.key === "문화·체육")).toBe(true);
  });
  it("z 기준 이상치 4행", () => {
    const o = detectOutliers(table, p, { method: "z", threshold: 3 });
    expect(o.rows.length).toBe(4);
  });
});

describe("모형 비교 (샘플)", () => {
  const table = parseTable(SAMPLE);
  const p = profile(table);
  const o = detectOutliers(table, p, { method: "z", threshold: 3 });
  const kept = { header: table.header, rows: table.rows.filter((_, i) => !o.dropIndex.has(i)) };
  const feats = p.columns.filter((c) => c.type === "number" && c.name !== "KPI달성률_퍼센트").map((c) => c.name);
  const design = buildDesign(kept, profile(kept), { target: "KPI달성률_퍼센트", features: feats });
  const res = runModels(design, { seed: 42 });

  it("모형 네 개를 모두 채점한다", () => {
    expect(Object.keys(res.models)).toEqual(["linear", "ridge", "tree", "forest"]);
    for (const m of Object.values(res.models)) expect(m.r2).toBeTypeOf("number");
  });
  it("학습·시험 크기의 합이 n", () => {
    expect(res.train + res.test).toBe(res.n);
  });
  it("같은 seed 는 같은 결과", () => {
    const again = runModels(design, { seed: 42 });
    expect(again.models.forest.r2).toBe(res.models.forest.r2);
  });
  it("seed 를 바꾸면 결과가 달라진다", () => {
    const other = runModels(design, { seed: 7 });
    expect(other.models.linear.r2).not.toBe(res.models.linear.r2);
  });
  it("최적 모형은 R² 최대", () => {
    const vals = Object.entries(res.models).map(([k, m]) => [k, m.r2]);
    vals.sort((a, b) => b[1] - a[1]);
    expect(res.best).toBe(vals[0][0]);
  });
  it("행이 8개보다 적으면 오류", () => {
    const tiny = buildDesign(parseTable("x,y\n1,1\n2,2\n3,3\n4,4\n5,5\n6,6\n7,7"), profile(parseTable("x,y\n1,1\n2,2\n3,3\n4,4\n5,5\n6,6\n7,7")), { target: "y" });
    expect(() => runModels(tiny)).toThrow("too_few_rows");
  });
  it("깊이 곡선은 15점", () => {
    const dc = depthCurve(design, { seed: 42 });
    expect(dc.points.length).toBe(15);
    expect(dc.best.depth).toBeGreaterThanOrEqual(1);
  });
  it("중요도 1위는 집행률", () => {
    const { test } = splitIndices(design.X.length, 0.25, 42);
    const imp = permutationImportance(res.details.forest, test.map((i) => design.X[i]), test.map((i) => design.y[i]), design.names, { seed: 1, repeats: 2 });
    expect(imp[0].name).toBe("집행률_퍼센트");
  });
});

describe("문장", () => {
  const table = parseTable(SAMPLE);
  const p = profile(table);
  const feats = p.columns.filter((c) => c.type === "number" && c.name !== "KPI달성률_퍼센트").map((c) => c.name);
  const design = buildDesign(table, p, { target: "KPI달성률_퍼센트", features: feats });
  const res = runModels(design, { seed: 42 });
  const ctx = { profile: p, outliers: { rows: [], method: "z", threshold: 3, byColumn: {} }, target: "KPI달성률_퍼센트", topCorr: { a: "집행률_퍼센트", b: "KPI달성률_퍼센트", r: 0.71 }, group: groupStats(table, p, "사업유형", "집행률_퍼센트"), groupBy: "사업유형", valueBy: "집행률_퍼센트", importance: [{ name: "집행률_퍼센트", drop: 0.4 }] };
  it("한국어 문장에 조건(seed·분할)이 들어간다", () => {
    const lines = narrative(res, ctx, "ko");
    const joined = lines.join(" ");
    expect(joined).toContain("seed 42");
    expect(joined).toContain("시험");
    expect(lines.length).toBeGreaterThanOrEqual(5);
  });
  it("영문 문장에는 한글이 없다 (영문 표 기준)", () => {
    const enTable = parseTable(fs.readFileSync(path.join(ROOT, "data/sample-projects-en.csv"), "utf8"));
    const enProf = profile(enTable);
    const enFeats = enProf.columns.filter((c) => c.type === "number" && c.name !== "kpi_pct").map((c) => c.name);
    const enDesign = buildDesign(enTable, enProf, { target: "kpi_pct", features: enFeats });
    const enRes = runModels(enDesign, { seed: 42 });
    const enLines = narrative(enRes, {
      profile: enProf,
      outliers: { rows: [], method: "z", threshold: 3, byColumn: {} },
      target: "kpi_pct",
      topCorr: { a: "execution_pct", b: "kpi_pct", r: 0.7 },
      group: groupStats(enTable, enProf, "project_type", "execution_pct"),
      groupBy: "project_type",
      valueBy: "execution_pct",
      importance: [{ name: "execution_pct", drop: 0.4 }],
    }, "en");
    expect(enLines.join(" ")).not.toMatch(/[\uac00-\ud7af]/);
  });
  it("인과를 주장하지 않는다고 적는다", () => {
    const joined = narrative(res, ctx, "ko").join(" ");
    expect(joined).toMatch(/인과|원인/);
  });
});

describe("난수", () => {
  it("같은 seed 는 같은 수열", () => {
    const a = mulberry32(9);
    const b = mulberry32(9);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });
  it("0과 1 사이", () => {
    const r = mulberry32(1);
    for (let i = 0; i < 100; i++) {
      const v = r();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
});
