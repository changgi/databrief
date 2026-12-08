#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""출시 전 점검 하네스 H1~H7.

  H1 파일·발행 메타·사전 커버리지   H2 샘플 엔진 수치   H3 비밀값·개인정보   H4 단위 테스트
  H5 화면 실조작      H6 디자인 감사      H7 외부 의존(CDN 0)

빠른 점검(기본): H1·H2·H3·H4·H7
전체 점검: --with-e2e --with-audit  (브라우저 필요)

사용법: python3 harness/check.py [--with-e2e] [--with-audit] [--json 보고서경로]
"""
from __future__ import annotations

import argparse
import json
import pathlib
import re
import struct
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
PB: list[tuple[str, str, bool, str]] = []
NODE_BIN = pathlib.Path("/workspace/.node/node-v22.23.5-linux-x64/bin")
NODE_PATH = str(NODE_BIN / "node") if (NODE_BIN / "node").exists() else "node"


def ok(key: str, name: str, detail: str = "") -> None:
    PB.append((key, name, True, detail))
    print(f"  ✓ {key} {name}" + (f" — {detail}" if detail else ""))


def bad(key: str, name: str, detail: str = "") -> None:
    PB.append((key, name, False, detail))
    print(f"  ✗ {key} {name}" + (f" — {detail}" if detail else ""))


def png_size(path: pathlib.Path):
    with open(path, "rb") as fh:
        head = fh.read(24)
    if head[:8] != b"\x89PNG\r\n\x1a\n":
        return None
    return struct.unpack(">II", head[16:24])


def h1_files() -> None:
    need = [
        "index.html", "og.png", "robots.txt", "sitemap.xml", "manifest.webmanifest",
        "assets/app.css", "assets/app.js", "assets/analysis.js",
        "assets/favicon.svg", "assets/favicon-32.png", "assets/apple-touch-icon.png",
        "data/sample-projects.csv", "data/sample-projects-en.csv", "data/i18n-ko-en.json", "i18n.js",
        "README.md", "LICENSE",
    ]
    missing = [f for f in need if not (ROOT / f).exists()]
    if missing:
        bad("H1", "필수 파일", ",".join(missing))
    else:
        ok("H1", "필수 파일", f"{len(need)}개")

    html = (ROOT / "index.html").read_text(encoding="utf-8")
    meta_need = [
        'property="og:image"', 'property="og:image:width"', 'property="og:image:height"',
        'rel="canonical"', 'property="og:url"', 'rel="apple-touch-icon"', 'rel="icon"',
        'name="viewport"', 'name="twitter:card"', 'name="theme-color"',
    ]
    missing_meta = [m for m in meta_need if m not in html]
    if missing_meta:
        bad("H1", "발행 메타", ", ".join(missing_meta))
    else:
        ok("H1", "발행 메타", "og·canonical·아이콘·viewport")

    size = png_size(ROOT / "og.png")
    if size == (1200, 630):
        ok("H1", "공유 카드 크기", "1200×630")
    else:
        bad("H1", "공유 카드 크기", str(size))

    sitemap = (ROOT / "sitemap.xml").read_text(encoding="utf-8")
    if "<urlset" in sitemap and "databrief" in sitemap:
        ok("H1", "sitemap", "URL 1건")
    else:
        bad("H1", "sitemap", "형식 오류")

    out = subprocess.run([sys.executable, "scripts/check_dict.py"], cwd=ROOT, capture_output=True, text=True, timeout=60)
    if out.returncode == 0:
        ok("H1", "KO/EN 사전 커버리지", out.stdout.strip().splitlines()[-1][:80])
    else:
        bad("H1", "KO/EN 사전 커버리지", out.stdout.strip()[-200:])


def h2_engine() -> None:
    script = r"""
import fs from 'node:fs';
import { parseTable, profile, detectOutliers, buildDesign, runModels } from './assets/analysis.js';
const t = parseTable(fs.readFileSync('data/sample-projects.csv', 'utf8'));
const p = profile(t);
const o = detectOutliers(t, p, { method: 'z', threshold: 3 });
const kept = { header: t.header, rows: t.rows.filter((_, i) => !o.dropIndex.has(i)) };
const feats = p.columns.filter((c) => c.type === 'number' && c.name !== 'KPI달성률_퍼센트').map((c) => c.name);
const d = buildDesign(kept, profile(kept), { target: 'KPI달성률_퍼센트', features: feats });
const r = runModels(d, { seed: 42 });
const got = { rows: p.totals.rows, cols: p.totals.cols, missing: p.totals.missingCells, dup: p.totals.duplicateRows,
  outliers: o.rows.length, n: r.n, train: r.train, test: r.test, best: r.best, models: Object.keys(r.models).length };
const want = { rows: 280, cols: 14, missing: 3, dup: 2, outliers: 4, n: 276, train: 207, test: 69, models: 4 };
const same = Object.entries(want).every(([k, v]) => got[k] === v);
console.log(JSON.stringify({ ok: same && got.best !== '', got }));
"""
    tmp = ROOT / "_engine_probe.mjs"
    tmp.write_text(script, encoding="utf-8")
    try:
        out = subprocess.run([NODE_PATH, str(tmp)], cwd=ROOT, capture_output=True, text=True, timeout=120)
        data = json.loads(out.stdout.strip().splitlines()[-1]) if out.stdout.strip() else {}
        if data.get("ok"):
            ok("H2", "샘플 분석 수치", str(data.get("got")))
        else:
            bad("H2", "샘플 분석 수치", (out.stdout.strip()[:200] + out.stderr.strip()[:200]))
    finally:
        tmp.unlink(missing_ok=True)


SECRET_PATTERNS = [
    (re.compile(r"sk-ant-[A-Za-z0-9_-]{16,}"), "Anthropic 키"),
    (re.compile(r"ghp_[A-Za-z0-9]{30,}"), "GitHub 토큰"),
    (re.compile(r"AKIA[0-9A-Z]{16}"), "AWS 키"),
    (re.compile(r"eyJhbGciOi[A-Za-z0-9_-]{20,}"), "JWT"),
    (re.compile(r"\b01[016789]-?\d{3,4}-?\d{4}\b"), "휴대전화번호"),
    (re.compile(r"\b\d{6}-[1-4]\d{6}\b"), "주민등록번호"),
]


def h3_privacy() -> None:
    hits: list[str] = []
    for path in ROOT.rglob("*"):
        if not path.is_file():
            continue
        rel = path.relative_to(ROOT)
        if any(part in {"node_modules", ".git", "reports", "snapshots", "__pycache__", "harness"} for part in rel.parts):
            continue
        if path.suffix.lower() not in {".html", ".js", ".css", ".json", ".txt", ".md", ".py", ".xml", ".webmanifest", ".tsv", ".csv"}:
            continue
        text = path.read_text(encoding="utf-8", errors="ignore")
        for pattern, label in SECRET_PATTERNS:
            if pattern.search(text):
                hits.append(f"{rel}:{label}")
    if hits:
        bad("H3", "비밀값·개인정보", ", ".join(hits[:4]))
    else:
        ok("H3", "비밀값·개인정보", "키·연락처·주민번호 0건")

    sample = (ROOT / "data/sample-projects.csv").read_text(encoding="utf-8")
    if "HB-2026-101" not in sample or "가상" in sample:
        bad("H3", "샘플 표기", "샘플 형식 확인 필요")
    else:
        ok("H3", "샘플 표기", "합성 식별번호(HB-)·가상 부처 사업만")


def h4_tests() -> None:
    env = {
        "NODE_OPTIONS": "--require ./scripts/local-dns.cjs",
        "PATH": f"{NODE_BIN}:/usr/local/bin:/usr/bin:/bin",
        "HOME": str(pathlib.Path.home()),
    }
    out = subprocess.run([str(NODE_BIN / "npx"), "vitest", "run", "--pool=forks"], cwd=ROOT, capture_output=True, text=True, timeout=300, env=env)
    line = [ln for ln in out.stdout.splitlines() if "Tests" in ln and "passed" in ln]
    if out.returncode == 0:
        ok("H4", "단위 테스트", line[-1].strip() if line else "vitest ok")
    else:
        bad("H4", "단위 테스트", (out.stdout[-300:] + out.stderr[-200:]).replace("\n", " ")[:200])


def h5_e2e() -> None:
    out = subprocess.run([sys.executable, "scripts/e2e_check.py"], cwd=ROOT, capture_output=True, text=True, timeout=500)
    tail = [ln for ln in out.stdout.splitlines() if "통과" in ln]
    if out.returncode == 0:
        ok("H5", "화면 실조작", tail[-1].strip() if tail else "e2e ok")
    else:
        bad("H5", "화면 실조작", (tail[-1] if tail else out.stdout[-200:]).strip())


def h6_audit() -> None:
    out = subprocess.run(
        ["bash", "scripts/audit_local.sh", "8151", str(ROOT / "reports" / "d17")],
        cwd=ROOT, capture_output=True, text=True, timeout=500,
    )
    m = re.search(r"(\d+\.\d)/100 \(([A-F]\+?)\)", out.stdout)
    if m and float(m.group(1)) >= 97:
        ok("H6", "디자인 감사", f"{m.group(1)} {m.group(2)}")
    else:
        bad("H6", "디자인 감사", out.stdout[-200:].replace("\n", " "))


def h7_deps() -> None:
    html = (ROOT / "index.html").read_text(encoding="utf-8")
    remote = re.findall(r'<script[^>]+src="(https?://[^"]+)"', html)
    for tag in re.findall(r"<link[^>]+>", html):
        rel = re.search(r'rel="([^"]+)"', tag)
        href = re.search(r'href="(https?://[^"]+)"', tag)
        if rel and href and "canonical" not in rel.group(1):
            remote.append(href.group(1))
    for tag in re.findall(r"<img[^>]+>", html):
        src = re.search(r'src="(https?://[^"]+)"', tag)
        if src:
            remote.append(src.group(1))
    allowed = [u for u in remote if "changgi.archives.ai.kr/hub/hub-nav.js" in u]
    extra = [u for u in remote if u not in allowed]
    if extra:
        bad("H7", "외부 의존", ", ".join(extra[:3]))
    else:
        ok("H7", "외부 의존", f"CDN 0 (허브 내비 {len(allowed)}줄)")

    js = "".join((ROOT / "assets" / f).read_text(encoding="utf-8") for f in ("app.js", "analysis.js"))
    if re.search(r"from\s+['\"]https?", js):
        bad("H7", "JS 원격 import", "외부 모듈 import 발견")
    else:
        ok("H7", "JS 원격 import", "0건 — 표준 라이브러리만")


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--with-e2e", action="store_true")
    ap.add_argument("--with-audit", action="store_true")
    ap.add_argument("--json", default="")
    args = ap.parse_args()

    print("H1 파일·발행 메타")
    h1_files()
    print("H2 샘플 엔진 수치")
    h2_engine()
    print("H3 비밀값·개인정보")
    h3_privacy()
    print("H4 단위 테스트")
    h4_tests()
    print("H7 외부 의존")
    h7_deps()
    if args.with_e2e:
        print("H5 화면 실조작")
        h5_e2e()
    if args.with_audit:
        print("H6 디자인 감사")
        h6_audit()

    passed = sum(1 for _, _, good, _ in PB if good)
    total = len(PB)
    print(f"\n  {passed}/{total} 통과")

    if args.json:
        pathlib.Path(args.json).write_text(
            json.dumps({"passed": passed, "total": total, "items": [
                {"key": k, "name": n, "ok": g, "detail": d} for k, n, g, d in PB
            ]}, ensure_ascii=False, indent=2),
            encoding="utf-8",
        )
    return 0 if passed == total else 1


if __name__ == "__main__":
    sys.exit(main())
