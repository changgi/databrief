#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""합성 사업성과 표를 만든다 (seed 고정). 원본 CSV 는 기관 내부 자료라 저장소에 넣지 않고,
같은 열 구성·같은 관계를 가진 가상 표를 만든다. 값은 전부 fiction 이다.

실행: python3 scripts/make_sample.py
출력: data/sample-projects.csv (KO) · data/sample-projects-en.csv (EN)
"""
from __future__ import annotations

import csv
import pathlib
import random

ROOT = pathlib.Path(__file__).resolve().parents[1]
DATA = ROOT / "data"

TYPES = ["문화·체육", "지역개발", "복지", "환경", "산업육성"]
MINISTRIES = {
    "문화·체육": "문화체육관광부",
    "지역개발": "국토교통부",
    "복지": "보건복지부",
    "환경": "환경부",
    "산업육성": "산업통상자원부",
}

EN = {
    "사업코드": "project_code",
    "부처명": "ministry",
    "사업유형": "project_type",
    "착수연도": "start_year",
    "사업기간_년": "duration_years",
    "예산_억원": "budget_100m_krw",
    "집행률_퍼센트": "execution_pct",
    "KPI달성률_퍼센트": "kpi_pct",
    "만족도_점": "satisfaction",
    "고용창출_명": "jobs_created",
    "수혜인원": "beneficiaries",
    "연장여부": "extended",
    "성과_평가등급": "grade",
    "라벨": "label",
    "문화·체육": "Culture & sports",
    "문화.체육": "Culture.sports",
    "지역.개발": "Regional.dev",
    "지역개발": "Regional development",
    "복지": "Welfare",
    "환경": "Environment",
    "산업육성": "Industry",
    "문화체육관광부": "Ministry of Culture, Sports and Tourism",
    "국토교통부": "Ministry of Land, Infrastructure and Transport",
    "보건복지부": "Ministry of Health and Welfare",
    "환경부": "Ministry of Environment",
    "산업통상자원부": "Ministry of Trade, Industry and Energy",
    "신규": "new",
    "연장": "extended",
    "종료": "closed",
    "S": "S",
    "A": "A",
    "B": "B",
    "C": "C",
    "목표달성": "on target",
    "미달": "below target",
}


def main() -> None:
    rnd = random.Random(20260727)
    rows = []
    for i in range(278):
        t = TYPES[i % 5]
        start = rnd.choice([2019, 2020, 2021, 2022, 2023, 2024])
        dur = rnd.choice([1, 1, 2, 2, 3, 4, 5])
        budget = round(max(2.0, rnd.lognormvariate(2.9, 0.85)), 1)
        exec_rate = round(min(99.8, max(41.0, rnd.gauss(86, 9.5))), 1)
        sat = round(min(5.0, max(2.1, rnd.gauss(3.9, 0.55))), 2)
        jobs = max(0, int(rnd.gauss(46, 34)))
        benef = max(30, int(rnd.lognormvariate(7.6, 1.1)))
        kpi = 22 + 0.9 * exec_rate + 12.0 * (sat - 3.9) + 0.5 * (budget ** 0.5)
        # 집행률 90% 를 넘으면 만족도와 무관하게 성과가 한 단계 올라가는 현장 규칙(계단 효과).
        kpi += 7.0 if exec_rate >= 90 else -2.0
        kpi += rnd.gauss(0, 4.0)
        kpi = round(min(139.0, max(28.0, kpi)), 1)
        ext = rnd.choices(["신규", "연장", "종료"], weights=[0.5, 0.28, 0.22])[0]
        grade = "S" if kpi >= 100 else "A" if kpi >= 85 else "B" if kpi >= 70 else "C"
        label = "목표달성" if kpi >= 80 else "미달"
        code = f"HB-{2026}-{i + 101:03d}"
        rows.append(
            [code, MINISTRIES[t], t, start, dur, budget, exec_rate, kpi, sat, jobs, benef, ext, grade, label]
        )

    # 표기 편차 2건 — 같은 유형을 가운뎃점 대신 마침표로 적은 행.
    rows[2][2] = "문화.체육"
    rows[41][2] = "지역.개발"

    # 결측 3건 (만족도 2 · 고용창출 1)
    rows[7][8] = ""
    rows[63][8] = ""
    rows[95][9] = ""

    # 이상치 4건 — 원본 세션에서 실제로 문제가 됐던 종류(예산·고용·수혜인원·KPI).
    rows[12][5] = 4210.0
    rows[33][9] = 980
    rows[58][10] = 5200000
    rows[77][7] = 168.0

    # 완전 중복 2건
    rows.append(list(rows[5]))
    rows.append(list(rows[88]))

    header = ["사업코드", "부처명", "사업유형", "착수연도", "사업기간_년", "예산_억원", "집행률_퍼센트",
              "KPI달성률_퍼센트", "만족도_점", "고용창출_명", "수혜인원", "연장여부", "성과_평가등급", "라벨"]

    DATA.mkdir(exist_ok=True)
    with open(DATA / "sample-projects.csv", "w", encoding="utf-8", newline="") as fh:
        w = csv.writer(fh)
        w.writerow(header)
        w.writerows(rows)

    with open(DATA / "sample-projects-en.csv", "w", encoding="utf-8", newline="") as fh:
        w = csv.writer(fh)
        w.writerow([EN[h] for h in header])
        for r in rows:
            out = []
            for v in r:
                if isinstance(v, str):
                    out.append(EN.get(v, v))
                elif isinstance(v, float):
                    out.append(f"{v:g}")
                else:
                    out.append(str(v))
            w.writerow(out)

    print(f"sample-projects.csv — {len(rows)}행 · {len(header)}열")
    print("결측 3 · 중복 2 · 이상치 4 · 표기 편차 2")


if __name__ == "__main__":
    main()
