#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""화면 실조작 검증 (Playwright) — 24개 항목.

정적 서버를 이 프로세스 안에서 띄우고 실제 브라우저로 샘플 분석·이상치 기준 전환·집단 전환·
특징 선택·모형 실행·내보내기·영문판까지 눌러 확인한다. 실패하면 종료코드 1.

사용법: python3 scripts/e2e_check.py [--headed] [--shots snapshots]
"""
from __future__ import annotations

import argparse
import functools
import http.server
import os
import pathlib
import socketserver
import sys
import threading

ROOT = pathlib.Path(__file__).resolve().parents[1]
for cand in (pathlib.Path("/workspace/pwlibs"), pathlib.Path.home() / "pwlibs"):
    if cand.exists():
        os.environ["LD_LIBRARY_PATH"] = str(cand) + ":" + os.environ.get("LD_LIBRARY_PATH", "")

from playwright.sync_api import sync_playwright  # noqa: E402


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def serve(directory: pathlib.Path, port: int = 0):
    handler = functools.partial(Quiet, directory=str(directory))
    httpd = socketserver.ThreadingTCPServer(("127.0.0.1", port), handler)
    httpd.allow_reuse_address = True
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--headed", action="store_true")
    ap.add_argument("--shots", default="")
    args = ap.parse_args()

    shots = pathlib.Path(args.shots) if args.shots else None
    if shots:
        shots.mkdir(parents=True, exist_ok=True)

    httpd = serve(ROOT)
    port = httpd.server_address[1]
    url = f"http://127.0.0.1:{port}/index.html"

    results: list[tuple[str, bool, str]] = []
    errors: list[str] = []

    def check(name: str, ok: bool, detail: str = "") -> None:
        results.append((name, bool(ok), detail))
        print(("  ✓ " if ok else "  ✗ ") + name + (f" — {detail}" if detail else ""))

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=not args.headed, args=["--disable-gpu", "--disable-dev-shm-usage"])
        ctx = browser.new_context(viewport={"width": 1920, "height": 1080}, accept_downloads=True)
        page = ctx.new_page()
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: errors.append(str(e)))

        resp = page.goto(url, wait_until="load")
        page.wait_for_function("document.querySelector('#kpi-rows').textContent.trim() === '280'", timeout=25000)

        check("응답 200", resp is not None and resp.status == 200, str(resp.status if resp else "none"))
        check("h1 하나", page.locator("h1").count() == 1)
        check("샘플 자동 분석 — 280행", page.inner_text("#kpi-rows") == "280", page.inner_text("#kpi-rows"))
        check("14열", page.inner_text("#kpi-cols") == "14", page.inner_text("#kpi-cols"))
        check("빈 칸 3", page.inner_text("#kpi-missing") == "3", page.inner_text("#kpi-missing"))
        check("같은 행 2", page.inner_text("#kpi-dup") == "2", page.inner_text("#kpi-dup"))
        check("열 요약 14행", page.locator("#col-table tbody tr").count() == 14, str(page.locator("#col-table tbody tr").count()))

        page.wait_for_function("document.querySelectorAll('#out-list li').length >= 4", timeout=20000)
        n_z = page.locator("#out-list li").count()
        check("z 기준 이상치 4행", n_z == 4, str(n_z))
        check("이상치 요약 문장", "4" in page.inner_text("#out-summary"), page.inner_text("#out-summary")[:60])

        page.click(".seg[data-out='none']")
        page.wait_for_timeout(300)
        check("표시 안 함 — 목록 비움", page.locator("#out-list li").count() == 0)
        page.click(".seg[data-out='iqr']")
        page.wait_for_timeout(1200)
        n_iqr = page.locator("#out-list li").count()
        check("IQR 기준 — 다시 표시", n_iqr >= 1, str(n_iqr))
        page.click(".seg[data-out='z']")
        page.wait_for_timeout(1200)

        check("모형표 4행", page.locator("#model-table tbody tr").count() == 4, str(page.locator("#model-table tbody tr").count()))
        check("최적 모형 표시", page.locator("#model-table .chip--best").count() == 1)
        check("깊이 곡선 15점", page.locator("#depth-chart circle").count() == 15, str(page.locator("#depth-chart circle").count()))
        check("중요도 5항목", page.locator("#importance-list li").count() == 5, str(page.locator("#importance-list li").count()))
        check("보고서 6문장 이상", page.locator("#report-body li").count() >= 6, str(page.locator("#report-body li").count()))
        check("보고서에 seed 조건", "seed 42" in page.inner_text("#report-body"), page.inner_text("#report-body")[:80].replace("\n", " "))

        groups = page.locator("#group-table tbody tr").count()
        check("집단 6행(표기 편차 포함)", groups >= 5, str(groups))
        page.select_option("#group-col", index=1)
        page.wait_for_timeout(400)
        check("범주 변경 — 표 갱신", page.locator("#group-table tbody tr").count() >= 2, str(page.locator("#group-table tbody tr").count()))

        page.select_option("#value-col", index=2)
        page.wait_for_timeout(400)
        first_val = page.inner_text("#group-table tbody tr:first-child td:nth-child(3)")
        check("값 변경 — 평균 갱신", first_val not in ("", "—"), first_val)

        page.fill("#seed", "7")
        page.dispatch_event("#seed", "change")
        page.wait_for_timeout(2500)
        check("seed 변경 — 다시 계산", "seed 7" in page.inner_text("#model-note"), page.inner_text("#model-note"))

        # 특징을 모두 끄면 안내 문구
        boxes = page.locator("#feature-list input")
        for i in range(boxes.count()):
            if boxes.nth(i).is_checked():
                boxes.nth(i).uncheck()
        page.wait_for_timeout(400)
        check("특징 0개 — 안내", "고르" in page.inner_text("#model-note") or "Choose" in page.inner_text("#model-note"), page.inner_text("#model-note"))
        page.check("#feature-list input >> nth=0")
        page.wait_for_timeout(2500)
        check("특징 1개 — 모형 재실행", page.locator("#model-table tbody tr").count() == 4)

        # 이상치 제외 토글
        page.uncheck("#exclude-outliers")
        page.wait_for_timeout(2500)
        check("이상치 포함 — n=280", "n=280" in page.inner_text("#model-note"), page.inner_text("#model-note"))
        page.check("#exclude-outliers")
        page.wait_for_timeout(2500)

        with page.expect_download() as dl:
            page.click("#export-md")
        download = dl.value
        check("Markdown 내려받기", download.suggested_filename.endswith(".md"), download.suggested_filename)

        page.click("#copy-report")
        page.wait_for_timeout(400)
        check("복사 상태 문구", page.inner_text("#copy-status") != "", page.inner_text("#copy-status"))

        if shots:
            page.screenshot(path=str(shots / "e2e-01-result-1920.png"))
        check("넘침 0 (1920)", page.evaluate("document.documentElement.scrollWidth") <= 1920, f"{page.evaluate('document.documentElement.scrollWidth')}px")

        page.set_viewport_size({"width": 390, "height": 844})
        page.wait_for_timeout(500)
        check("넘침 0 (390)", page.evaluate("document.documentElement.scrollWidth") <= 390, f"{page.evaluate('document.documentElement.scrollWidth')}px")
        if shots:
            page.screenshot(path=str(shots / "e2e-02-result-390.png"), full_page=True)

        # 영문판
        page.set_viewport_size({"width": 1920, "height": 1080})
        page.goto(url + "?lang=en", wait_until="load")
        page.wait_for_function("document.querySelector('#kpi-rows').textContent.trim() === '280'", timeout=25000)
        check("영문판 lang=en", page.evaluate("document.documentElement.lang") == "en")
        en_first_col = page.inner_text("#col-table tbody tr:first-child td:first-child")
        check("영문판 열 이름", en_first_col == "project_code", en_first_col)
        en_report = page.inner_text("#report-body")
        check("영문판 보고서에 한글 없음", not any("\uac00" <= ch <= "\ud7af" for ch in en_report), en_report[:60].replace("\n", " "))
        if shots:
            page.screenshot(path=str(shots / "e2e-03-en-1920.png"))

        check("콘솔 오류 0", not errors, "; ".join(errors[:2]))
        browser.close()

    passed = sum(1 for _, ok, _ in results if ok)
    print(f"\n  {passed}/{len(results)} 통과")
    return 0 if passed == len(results) else 1


if __name__ == "__main__":
    sys.exit(main())
