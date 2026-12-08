#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""배포본 실조작 점검 — 라이브 주소에서 샘플을 돌려 결과·넘침·허브 내비·영문판을 확인한다.

사용법: python3 scripts/live_check.py [URL]
"""
from __future__ import annotations

import os
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
for cand in (pathlib.Path("/workspace/pwlibs"), pathlib.Path.home() / "pwlibs"):
    if cand.exists():
        os.environ["LD_LIBRARY_PATH"] = str(cand) + ":" + os.environ.get("LD_LIBRARY_PATH", "")

from playwright.sync_api import sync_playwright  # noqa: E402

URL = sys.argv[1] if len(sys.argv) > 1 else "https://changgi.github.io/databrief/"
SHOTS = ROOT / "snapshots"


def main() -> int:
    SHOTS.mkdir(exist_ok=True)
    errors: list[str] = []
    results: list[tuple[str, bool, str]] = []

    def check(name, ok, detail=""):
        results.append((name, bool(ok), detail))
        print(("  ✓ " if ok else "  ✗ ") + name + (f" — {detail}" if detail else ""))

    with sync_playwright() as p:
        browser = p.chromium.launch(args=["--disable-gpu", "--disable-dev-shm-usage"])
        page = browser.new_page(viewport={"width": 1920, "height": 1080})
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: errors.append(str(e)))
        resp = page.goto(URL, wait_until="load")
        page.wait_for_function("document.querySelector('#kpi-rows').textContent.trim() === '280'", timeout=30000)
        check("라이브 응답 200", resp is not None and resp.status == 200, str(resp.status if resp else "no response"))
        check("라이브 h1", page.locator("h1").count() == 1)
        check("라이브 샘플 280행", page.inner_text("#kpi-rows") == "280", page.inner_text("#kpi-rows"))
        check("라이브 빈 칸 3", page.inner_text("#kpi-missing") == "3", page.inner_text("#kpi-missing"))
        check("라이브 이상치 4행", page.locator("#out-list li").count() == 4, str(page.locator("#out-list li").count()))
        check("라이브 모형 4행", page.locator("#model-table tbody tr").count() == 4)
        check("라이브 최적 모형", page.locator("#model-table .chip--best").count() == 1)
        check("라이브 보고서 6+", page.locator("#report-body li").count() >= 6, str(page.locator("#report-body li").count()))
        check("라이브 넘침 0 (1920)", page.evaluate("document.documentElement.scrollWidth") <= 1920)
        check("라이브 허브 내비", page.evaluate("!!document.querySelector('script[src*=\"hub-nav\"]')"))
        page.screenshot(path=str(SHOTS / "live-result-1920.png"))

        page.set_viewport_size({"width": 390, "height": 844})
        page.wait_for_timeout(500)
        check("라이브 넘침 0 (390)", page.evaluate("document.documentElement.scrollWidth") <= 390,
              f"{page.evaluate('document.documentElement.scrollWidth')}px")
        page.screenshot(path=str(SHOTS / "live-result-390.png"), full_page=True)

        page.set_viewport_size({"width": 1920, "height": 1080})
        page.goto(URL + "?lang=en", wait_until="load")
        page.wait_for_function("document.querySelector('#kpi-rows').textContent.trim() === '280'", timeout=30000)
        check("라이브 영문판 — h1", page.locator("h1").count() == 1)
        check("라이브 영문판 — lang=en", page.evaluate("document.documentElement.lang") == "en")
        check("라이브 영문판 — 열 이름", page.inner_text("#col-table tbody tr:first-child td:first-child") == "project_code")
        page.screenshot(path=str(SHOTS / "live-en-1920.png"))

        check("라이브 콘솔 오류 0", not errors, "; ".join(errors[:2]))
        browser.close()

    passed = sum(1 for _, ok, _ in results if ok)
    print(f"\n  {passed}/{len(results)} 통과")
    return 0 if passed == len(results) else 1


if __name__ == "__main__":
    sys.exit(main())
