# Databrief — 표 한 장에서 분석 보고서까지

사업성과·운영 표를 붙여넣으면 **프로파일 → 이상치 표시 → 집단 통계 → 상관 → 네 모형 비교 → 근거가 붙은 문장**까지
브라우저 안에서 계산하는 정적 페이지입니다. 서버가 없고, 표는 어디로도 전송되지 않습니다.

- 라이브: <https://changgi.github.io/databrief/>
- 영문판: <https://changgi.github.io/databrief/?lang=en>
- 원본: 2026-07-27 Claude 세션 `f94671a4`(Python 분석 파이프라인 + DOCX 보고서) — `deliverables/claude-export-full-audit-20261208/recovered/f94671a4`

## 무엇을 하는가

| 단계 | 계산 | 화면 |
| --- | --- | --- |
| 01 입력 | CSV·TSV·세미콜론, 따옴표·줄바꿈·BOM 처리, 머리글 중복 자동 구분 | 표 붙여넣기 · 파일 선택 |
| 02 프로파일 | 행·열·빈 칸·같은 행, 형 추론, 숫자 분포(최소·사분위·중앙·최대·평균·표준편차), 범주 상위 값 | KPI 4칸 · 열 요약 표 |
| 02 이상치 | Z-score(|z|>3) · IQR 1.5배 · 표시 안 함. **지우지 않고 표시만** | 기준 전환 · 행 목록 |
| 03 집단 | 범주별 평균·표준편차·건수·최소·최대, 평균 내림차순 | 막대 + 표 |
| 04 모형 | 같은 분할·같은 seed로 Linear · Ridge(λ=1) · Tree(depth 5) · Forest(100그루) 비교, 시험 R²·MAE·RMSE·학습 R² | 모형 표 · 깊이 곡선 · 순열 중요도 |
| 05 보고서 | 숫자가 나온 조건(행 수·분할·seed)이 붙은 문장 6~8개, 복사·Markdown·CSV·인쇄 | 문장 목록 |

## 원본 파이프라인에서 옮긴 것과 바꾼 것

원본(`analysis.py`)은 pandas·sklearn으로 같은 순서를 돌리고 matplotlib 차트 5장과 DOCX를 만들었습니다.
브라우저로 옮기면서 두 가지를 바꿨습니다.

1. **이상치를 지우지 않습니다.** 원본은 Z-score로 지운 표만 남겼지만, 지운 사실이 보고서에서 사라지면
   독자는 표본이 줄었다는 것을 모릅니다. 이 도구는 표시만 하고, 학습 제외는 토글로 두며, 켜고 끈 결과를 모두 보여 줍니다.
2. **문장에 조건을 붙입니다.** "R² 0.89"만 적으면 재현할 수 없습니다. 모든 문장에 `n · 학습/시험 · seed`를 함께 적습니다.

## 실측 (샘플 280행, 합성)

| 항목 | 값 |
| --- | --- |
| 표 | 280행 · 14열 (숫자 8 · 범주 5 · 텍스트 1) |
| 빈 칸 / 같은 행 | 3 / 2 |
| 이상치 (|z|>3) | 4행 — 예산·KPI·고용창출·수혜인원 각 1 |
| 학습 / 시험 (seed 42) | 207 / 69 (이상치 4행 제외 시 276행) |
| 모형 (시험 R²) | Linear 0.894 · **Ridge 0.895** · Tree 0.805 · Forest 0.851 |
| 중요도 1위 | 집행률 — 시험셋에서 섞으면 R² −0.58 |

## 검증

| 검증 | 결과 |
| --- | --- |
| 단위 테스트 (vitest) | **77 passed** |
| 화면 실조작 (Playwright) | **32/32** |
| design-17 (1920·390) | **100.0 A+** · P0 발행 게이트 4/4 |
| UI Craft strict | **100.0 A+** (core 6/6 · ext 9/9 · gate 3/3) |
| KO/EN 전환 (`check_i18n --strict`) | **12/12 PASS** · 영문 화면 한글 비율 **0.000** |
| 넘침 | 0px (1920) · 0px (390) |
| 콘솔 오류 | 0 |
| 외부 CDN | 0 (허브 내비 1줄 제외) |

## 구조

```
index.html · i18n.js · og.png · manifest.webmanifest · robots.txt · sitemap.xml
assets/  app.css · app.js · analysis.js          ← 엔진, 의존 0
data/    sample-projects.csv · sample-projects-en.csv · i18n-ko-en.json
tests/   analysis.test.js(77)
scripts/ make_sample.py · check_dict.py · e2e_check.py · live_check.py · audit_local.sh · make_og.py · local-dns.cjs
harness/ check.py(H1~H7)
```

## 재현

```bash
python3 scripts/make_sample.py          # 합성 표 재생성(seed 20260727)
python3 /workspace/design-17-harness/i18n/scripts/build_i18n.py data/i18n-ko-en.json i18n.js \
  /workspace/design-17-harness/i18n/scripts/i18n.template.js
npm test                                 # vitest 77
python3 scripts/e2e_check.py             # 화면 32항목
python3 harness/check.py --with-e2e --with-audit
```

## 정직한 한계

- **인과를 말하지 않습니다.** 상관·R²·중요도는 원인을 가리키지 않습니다. 화면과 문장이 그렇게 적습니다.
- **표본이 작으면 R²가 흔들립니다.** seed를 바꿔 두 번 더 돌려 보라고 문장이 안내합니다.
- **모형은 네 개로 고정**했습니다(원본과 같음). 하이퍼파라미터 탐색은 하지 않습니다 — 비교의 목적이 최적화가 아니라
  "관계가 곧은지, 휘었는지"를 가리는 것이기 때문입니다.
- **날짜 열은 계산에 쓰지 않습니다.** 연도·기간을 숫자로 읽는 것까지만 합니다.
- 파일을 열어 두지 않고 새로고침하면 입력이 사라집니다(저장은 내보내기로).

## 라이선스

MIT · © 2026 송창기(Song Chang-gi). 샘플 데이터는 전부 합성이며 실제 기관 사업과 무관합니다.
