/*!
 * i18n.template.js v2.1 — KO/EN bilingual overlay, zero network requests.
 *
 *   <script src="./i18n.js" data-base="ko" data-slot=".topbar__inner" data-theme="light" defer></script>
 *
 * Language resolution, highest priority first:
 *   1. URL            ?lang=ko | ?lang=en      (explicit; remembered for this browser)
 *   2. localStorage   i18n-lang                (the visitor pressed KO | EN)
 *   3. automatic      timezone Asia/Seoul or navigator.language "ko*" → ko, else en
 * Search/preview bots are left on the base language so the Korean original stays indexed.
 *
 * The KO/EN control sits in the header (data-slot); on ≤640px, or inside a header that
 * has backdrop-filter/transform, it moves to <body> as a fixed 44×44 pill (a fixed child
 * of a filtered element would be positioned by that element, not the viewport).
 * <html lang> and data-lang are set synchronously so hub-nav.js (which watches them)
 * follows without extra wiring.
 *
 * Dictionary keys are Korean strings exactly as rendered; values are the English edition.
 * Inline markup (<em>, <b>, <a>) is allowed in values.
 */
(function () {
  'use strict';

  var DICT = {
"0 전송": "0 sent",
"01 — 입력": "01 — input",
"02 — 프로파일": "02 — profile",
"03 — 집단": "03 — groups",
"04 — 모형": "04 — models",
"05 — 보고서": "05 — report",
"06 — 규칙": "06 — rules",
"4개": "4",
"Databrief 홈": "Databrief home",
"GitHub 저장소": "GitHub repository",
"IQR 1.5배": "1.5×IQR",
"MIT 라이선스": "MIT licence",
"Markdown 저장": "Save Markdown",
"|z|가 3을 넘거나 사분위 범위의 1.5배를 벗어난 값을 표시합니다. 지우는 것은 학습에서 제외 토글을 켰을 때뿐이고, 켜고 끈 결과를 모두 볼 수 있습니다.": "Values beyond |z|>3 or 1.5× the interquartile range are flagged. They are only dropped when the training toggle is on, and both results stay visible.",
"© 2026 송창기 · MIT License · 개인정보 처리 없음(no server)": "© 2026 Song Chang-gi · MIT License · no personal data processed (no server)",
"· 외부 CDN 0 · 정적 페이지": "· zero external CDN · static page",
"값": "Value",
"같은 결과를 다시 만들 수 있음": "the same numbers can be reproduced",
"같은 분할, 같은 seed": "One split, one seed",
"같은 분할로 비교하는 모형": "models on one split",
"같은 행": "Duplicated rows",
"개 모형": "models",
"건수": "Rows",
"계산 규칙": "Calculation rules",
"고유값": "Unique",
"구분자": "Delimiter",
"규칙": "Rules",
"근거가 붙은 문장": "Sentences with evidence",
"나무 깊이별 학습·시험 R² 곡선": "Train and test R² by tree depth",
"나무 깊이에 따른 R²": "R² by tree depth",
"내 표 넣기": "Use my own table",
"네 모형, 같은 조건": "Four models, one condition",
"네 모형은 같은 학습·시험 분할에서 채점합니다. 선형·릿지는 표준화한 설계행렬을, 나무·숲은 원값을 씁니다. seed를 바꾸면 결과가 달라지는 폭까지 보여 줍니다.": "All four models are scored on the same train/test split. Linear and ridge use a standardised design matrix; tree and forest use raw values. Changing the seed shows how far the numbers move.",
"만든 사람": "Made by",
"맞힐 숫자 열 하나를 고르고, 설명에 쓸 열을 고릅니다. 학습·시험 분할과 seed를 고정해 두었으므로, 열을 바꾸지 않으면 같은 숫자가 나옵니다. R²는 시험셋에서 계산합니다.": "Choose one numeric column to predict and the columns that should explain it. The train/test split and seed are fixed, so the same numbers come back unless you change the columns. R² is computed on the test set.",
"맞힐 열": "Target",
"모형": "Models",
"모형 돌리기": "Run models",
"모형 비교": "Model comparison",
"모형 비교 예시": "Model comparison example",
"무엇을 계산하고, 무엇은 말하지 않는가": "What it computes, and what it will not say",
"무엇이 비어 있고, 무엇이 튀는가": "What is blank, and what stands out",
"문장 복사": "Copy sentences",
"바닥글 링크": "Footer links",
"버전": "Version",
"범주": "Category",
"범주 하나를 고르면 숫자 한 열을 그 집단별로 다시 더합니다. 평균이 높은 순서로 세우고, 집단 크기와 표준편차를 함께 적습니다 — 작은 집단의 높은 평균은 대개 우연입니다.": "Pick a categorical column and one numeric column is recounted by group. Groups are ranked by mean, with size and standard deviation beside them — a high mean in a tiny group is usually chance.",
"보고서": "Report",
"보고서 한 장": "one report",
"분석하기": "Analyse",
"비우기": "Clear",
"빈 칸": "Blank cells",
"사업성과 표에는 부처·사업명 같은 공개 정보가 들어가지만, 내부 자료에는 사람 이름이 섞일 수 있습니다. 이 도구는 파일을 올리지 않고, 붙여넣은 글자를 네트워크로 보내지 않으며, 결과도 내보내기 전까지 이 탭에만 둡니다.": "Project tables often carry public agency and programme names, but internal files may contain personal names. This tool uploads nothing, sends no pasted text over the network, and keeps results in this tab until you export them.",
"사업성과·운영 표를 붙여넣으면 빈 칸과 중복을 세고, 이상치를 표시하고, 집단별로 다시 더하고, 네 개의 회귀모형을 같은 조건에서 비교합니다. 결과는 숫자가 붙은 문장으로 나옵니다 — 표는 브라우저를 떠나지 않습니다.": "Paste a project or operations table and Databrief counts blank cells and duplicates, flags outliers, recounts by group, and compares four regression models on the same split. The result is a set of sentences with the numbers attached — the table never leaves the browser.",
"사업코드,부처명,사업유형,예산_억원,집행률_퍼센트,KPI달성률_퍼센트": "project_code,ministry,project_type,budget_100m_krw,execution_pct,kpi_pct",
"사용 안내": "How to use",
"샘플 280행으로 시작": "Start with 280 sample rows",
"샘플이 자동으로 열립니다. 내 표를 넣으면 샘플을 덮어씁니다.": "The sample opens automatically. Adding your own table replaces it.",
"선형과 숲의 차이가 작습니다. 숫자만으로 설명되는 몫이 대부분이라는 뜻입니다.": "The gap between linear and forest is small — most of the signal is captured by a straight line.",
"설명에 쓸 열": "Feature columns",
"세미콜론": "Semicolon",
"소스": "Source",
"숫자를 문장으로 옮깁니다. 모든 문장에는 그 숫자가 나온 조건(행 수, 분할, seed)이 함께 적힙니다. 문장은 결론이 아니라 확인 목록입니다 — 인과는 이 도구가 말하지 않습니다.": "Numbers become sentences, and every sentence carries the conditions that produced it (row count, split, seed). The sentences are a checklist, not a conclusion — this tool makes no causal claim.",
"쉼표": "Comma",
"시험 R²": "test R²",
"시험 비율": "Test share",
"시험셋 비교": "Test-set comparison",
"어느 집단이 높은가": "Which group runs higher",
"엑셀에서 복사한 표(탭), CSV, 세미콜론 구분 파일을 모두 읽습니다. 첫 줄이 머리글입니다. 머리글 이름과 열 순서는 바꾸지 마세요 — 결과 문장이 그 이름을 그대로 씁니다.": "It reads a table copied from Excel (tabs), CSV, or semicolon-separated files. The first line is the header. Do not rename or reorder the columns — the sentences quote those names as they are.",
"열": "Columns",
"열 요약 CSV": "Column CSV",
"열별 요약": "Column summary",
"요약": "Summary",
"이 도구는 브라우저에서 표를 계산합니다. JavaScript를 켜 주세요.": "This tool computes tables in your browser. Please enable JavaScript.",
"이상치": "Outliers",
"이상치 기준": "Outlier rule",
"이상치 행을 모형 학습에서 제외 (원본 분석과 같음)": "Exclude flagged rows from model training (as the original analysis did)",
"이상치는 표시만": "Outliers are flagged, not removed",
"인과는 말하지 않음": "No causal claims",
"인쇄 · PDF": "Print · PDF",
"자동": "Auto",
"주요 섹션": "Main sections",
"중요도 — 시험셋에서 열을 섞었을 때": "Importance — shuffling a column on the test set",
"중요도는 「이 모형 안에서」의 뜻입니다. 상관과 R²는 원인을 가리키지 않습니다. 표본이 작으면 그 사실을 문장에 적고, 확정 대신 확인할 것을 남깁니다.": "Importance means “inside this model”. Correlation and R² do not point at causes. When the sample is small the sentences say so, and leave a checklist rather than a verdict.",
"집단": "Group",
"집단별 평균 막대그래프": "Bar chart of group means",
"최대": "Max",
"최소": "Min",
"최적 Ridge": "best Ridge",
"탭": "Tab",
"파생 열(평가등급·라벨처럼 다른 열에서 계산된 값)은 기본으로 꺼 둡니다. 넣으면 R²가 실제보다 좋아 보입니다.": "Derived columns (a grade or label computed from another column) stay off by default. Including them makes R² look better than it is.",
"파일 선택": "Choose a file",
"평균": "Mean",
"표": "Table",
"표 넣기로 바로 가기": "Skip to the table",
"표 붙여넣기": "Paste a table",
"표 한 장,": "One table,",
"표가 서버로 가지 않음": "the table never reaches a server",
"표를 그대로 붙여넣으세요": "Paste the table as it is",
"표시 안 함": "Off",
"표에서 보고서까지": "From table to report",
"표의 빈 칸·중복·이상치·집단 차이·상관·모형 비교를 브라우저 안에서 계산하고, 근거 수치가 붙은 문장으로 돌려줍니다. 자동 문장은 결론을 대신하지 않습니다.": "Blank cells, duplicates, outliers, group gaps, correlation and model comparison are computed inside the browser and returned as sentences with the numbers attached. Automatic sentences do not replace a conclusion.",
"표준편차": "SD",
"프로파일": "Profile",
"학습 207 · 시험 69": "train 207 · test 69",
"학습 R²": "Train R²",
"합성 예시 · KPI달성률": "synthetic example · KPI",
"행": "Rows",
"행·열·빈 칸·같은 행을 먼저 세고, 숫자 열은 분포를, 범주 열은 상위 값을 보여 줍니다. 이상치는 지우지 않고 표시만 합니다 — 지우는 판단은 사람이 합니다.": "Rows, columns, blank cells and duplicated rows are counted first; numeric columns show their spread and categorical columns their top values. Outliers are flagged, not removed — removing is a human decision.",
"형": "Type"
};
  var RULES = [];
  var TITLE_EN = "Databrief — from one table to one report";
  var META_EN = {"description": "Paste a project or operations table: Databrief profiles it, flags outliers, recounts by group, correlates columns, compares four regression models on one split, and returns sentences with the numbers attached. The table never leaves your browser.", "og:locale": "en_US", "og:title": "From one table to one report", "og:description": "Profile · outliers · group means · correlation · four models · sentences with evidence. Pasted tables are never sent.", "og:image:alt": "Databrief screen — R² comparison across four models and the report sentences", "twitter:title": "Databrief — from one table to one report", "twitter:description": "Paste a table; get a profile, outliers, correlation and a four-model comparison, written as sentences with the numbers."};
  var SITE_CSS = "";

  var KO = /[\uac00-\ud7af]/;
  var KO_G = /[\uac00-\ud7af]/g;
  var LS_KEY = 'i18n-lang';
  var BOT = /bot|crawl|spider|slurp|bingpreview|facebookexternalhit|embedly|pinterest|kakaotalk|telegrambot|whatsapp|discordbot/i;

  var script = document.currentScript || document.querySelector('script[src*="i18n.js"]');
  var ds = (script && script.dataset) || {};
  var slotSel = ds.slot || '';
  var baseLang = (ds.base || 'ko').toLowerCase().slice(0, 2) === 'en' ? 'en' : 'ko';
  if (ds.key) LS_KEY = ds.key;

  var params = null;
  try { params = new URLSearchParams(location.search); } catch (e) { params = null; }

  function paramLang() {
    try {
      var v = String((params && params.get('lang')) || '').toLowerCase();
      return v === 'en' || v === 'ko' ? v : '';
    } catch (e) { return ''; }
  }

  function storedLang() {
    try {
      var v = String(localStorage.getItem(LS_KEY) || '').toLowerCase();
      return v === 'en' || v === 'ko' ? v : '';
    } catch (e) { return ''; }
  }

  function remember(lang) {
    try { localStorage.setItem(LS_KEY, lang); } catch (e) { /* private mode */ }
  }

  function autoLang() {
    try {
      if (BOT.test(navigator.userAgent || '')) return baseLang;
      var tz = '';
      try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { tz = ''; }
      var nav = String(navigator.language || navigator.userLanguage || '').toLowerCase();
      if (tz === 'Asia/Seoul' || nav.indexOf('ko') === 0) return 'ko';
      return 'en';
    } catch (e) { return baseLang; }
  }

  var qLang = paramLang();
  var lang, source;
  if (qLang) {
    lang = qLang;
    source = 'url';
    remember(lang);          // a shared ?lang=en link keeps its language on later pages
  } else {
    var s = storedLang();
    if (s) { lang = s; source = 'stored'; }
    else { lang = autoLang(); source = 'auto'; }
  }
  var isEN = lang === 'en';

  /* 계열 내비(hub-nav.js)가 실행 순서와 무관하게 같은 언어를 보도록 즉시 동기화한다. */
  try {
    document.documentElement.lang = lang;
    document.documentElement.setAttribute('data-lang', lang);
    document.documentElement.setAttribute('data-i18n-source', source);
  } catch (e) { /* noop */ }

  function norm(s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); }

  function lookup(s) {
    var k = norm(s);
    if (!k || !KO.test(k)) return null;
    return Object.prototype.hasOwnProperty.call(DICT, k) ? DICT[k] : null;
  }

  /* Dynamic strings (counts, dates, numbers) — an ordered rule list per site. */
  /* 억원 → KRW with a readable magnitude (437억원 → KRW 43.7bn, 74,000억원 → KRW 7.4tn). */
  function eok(n) {
    if (!isFinite(n)) return null;
    var v, u;
    if (n >= 10000) { v = n / 10000; u = 'tn'; }
    else if (n >= 10) { v = n / 10; u = 'bn'; }
    else { v = n * 100; u = 'm'; }
    var d = v >= 100 ? 0 : 1;
    return 'KRW ' + v.toFixed(d).replace(/\.0$/, '') + u;
  }

  function ruleify(s) {
    if (!KO.test(s)) return null;
    var out = s;
    for (var i = 0; i < RULES.length; i++) {
      var r = RULES[i], fmt = r[3] || '';
      try {
        if (fmt === 'eok') {
          out = out.replace(new RegExp(r[0], r[1] || 'g'), function (m, g1) {
            var t = eok(parseFloat(String(g1).replace(/,/g, '')));
            return t == null ? m : t;
          });
        } else {
          out = out.replace(new RegExp(r[0], r[1] || 'g'), r[2]);
        }
      } catch (e) { /* noop */ }
    }
    /* Accept a partial rule pass when most of the Korean is gone — the echo of a
       user's own query (?q=진료기록부) legitimately stays in Korean. */
    if (out === s) return null;
    var before = (s.match(KO_G) || []).length, after = (out.match(KO_G) || []).length;
    return !after || after <= before * 0.4 ? out : null;
  }

  var ATTRS = ['placeholder', 'aria-label', 'title', 'alt', 'aria-description'];

  function applyAttrs(root) {
    var els = root.querySelectorAll('[placeholder],[aria-label],[title],[alt],[aria-description]');
    for (var i = 0; i < els.length; i++) {
      var el = els[i], tag = (el.tagName || '').toLowerCase();
      if (tag === 'script' || tag === 'style') continue;
      for (var j = 0; j < ATTRS.length; j++) {
        var a = ATTRS[j], v = el.getAttribute(a);
        if (!v || !KO.test(v)) continue;
        var t = lookup(v) || ruleify(v);
        if (t != null) el.setAttribute(a, t);
      }
    }
  }

  /* A text node inside <pre>/<code> can hold several lines; translate line by line so the
     terminal layout and its indentation survive. */
  function applyLines(n) {
    var raw = n.nodeValue;
    if (raw.indexOf('\n') < 0) return null;
    var lines = raw.split('\n'), hit = false;
    for (var i = 0; i < lines.length; i++) {
      var m = lines[i].match(/^(\s*)([\s\S]*?)(\s*)$/);
      if (!m || !KO.test(m[2])) continue;
      var t = lookup(m[2]) || ruleify(m[2]);
      if (t != null) { lines[i] = m[1] + t + m[3]; hit = true; }
    }
    return hit ? lines.join('\n') : null;
  }

  function applyTextNodes(root) {
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    var jobs = [], n, t, r;
    while ((n = walker.nextNode())) {
      if (!n.nodeValue || !KO.test(n.nodeValue)) continue;
      var parent = (n.parentNode && n.parentNode.nodeName || '').toLowerCase();
      if (parent === 'script' || parent === 'style') continue;   /* JS/CSS 문자열은 건드리지 않는다 */
      t = lookup(n.nodeValue);
      if (t != null) { jobs.push([n, t, 1]); continue; }
      var pl = applyLines(n);
      if (pl != null) { jobs.push([n, pl, 0]); continue; }
      r = ruleify(n.nodeValue);
      if (r != null) jobs.push([n, r, 0]);
    }
    for (var i = 0; i < jobs.length; i++) {
      if (!jobs[i][2]) { jobs[i][0].nodeValue = jobs[i][1]; continue; }
      var raw = jobs[i][0].nodeValue;
      var lead = (raw.match(/^\s*/) || [''])[0];
      var trail = (raw.match(/\s*$/) || [''])[0];
      jobs[i][0].nodeValue = lead + jobs[i][1] + trail;
    }
  }

  /* Block pass: a sentence split by inline markup (<b>, <br>, <em>) is matched whole.
     Only an element that holds Korean in its *own* text nodes qualifies — a decorative
     container (<div class="ph"><span class="dots">…</span><b>실측 규모</b></div>) whose
     Korean sits inside styled children keeps its structure; the child is translated by
     the text-node pass instead. Interactive or media descendants are never replaced
     unless the EN edition carries its own <a>/<button> markup. */
  var BLOCK_SEL = 'h1,h2,h3,h4,h5,h6,p,li,td,th,summary,figcaption,dt,dd,blockquote,caption,label,div,strong,em,b,small';
  var GUARD = 'a,button,input,select,textarea,img,svg,video,iframe,audio,[role="button"],[onclick]';

  function ownText(el) {
    var s = '';
    for (var n = el.firstChild; n; n = n.nextSibling) {
      if (n.nodeType === 3) s += n.nodeValue;
    }
    return s;
  }

  function applyBlocks(root) {
    var els = root.querySelectorAll(BLOCK_SEL);
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      if (!el.children.length) continue;
      if (!KO.test(ownText(el))) continue;
      if (!KO.test(el.textContent)) continue;
      var t = lookup(el.innerText) || lookup(el.textContent);
      if (t == null) continue;
      if (el.querySelector(GUARD) && t.indexOf('<a ') === -1 && t.indexOf('<button') === -1) continue;
      el.innerHTML = t;
    }
  }

  function setMeta() {
    if (!isEN) return;
    if (TITLE_EN && document.title !== TITLE_EN) document.title = TITLE_EN;
    for (var k in META_EN) {
      if (!Object.prototype.hasOwnProperty.call(META_EN, k)) continue;
      var el = document.querySelector('meta[name="' + k + '"],meta[property="' + k + '"]');
      if (el) el.setAttribute('content', META_EN[k]);
    }
  }

  var applying = false;
  function applyAll() {
    if (applying) return;
    applying = true;
    try {
      if (document.body) {
        applyBlocks(document.body);
        applyTextNodes(document.body);
        applyAttrs(document.body);
      }
      setMeta();
    } finally { applying = false; }
  }

  /* ── KO/EN control — header slot, fixed pill as fallback ─────────────────── */
  var CSS = '' +
    '.ls{--ls-line:rgba(127,127,127,.42);--ls-hover:rgba(127,127,127,.14);--ls-on:rgba(127,127,127,.20);' +
    '--ls-ink:#0f172a;color:var(--ls-ink);' +
    'display:inline-flex;align-items:center;gap:0;flex:0 0 auto;padding:2px;border:1px solid var(--ls-line);' +
    'border-radius:999px;font:800 12px/1 ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,"Apple SD Gothic Neo","Malgun Gothic",sans-serif;' +
    'letter-spacing:.04em;vertical-align:middle}' +
    '.ls[data-ink="light"]{--ls-ink:#f5f7fa;--ls-line:rgba(255,255,255,.46);--ls-hover:rgba(255,255,255,.16);--ls-on:rgba(255,255,255,.24)}' +
    '.ls a{display:inline-flex;align-items:center;justify-content:center;min-width:44px;min-height:44px;padding:0 10px;' +
    'border-radius:999px;color:var(--ls-ink);text-decoration:none;transition:background-color .18s,color .18s}' +
    '.ls a:hover{background:var(--ls-hover)}' +
    '.ls a:focus-visible{outline:2px solid currentColor;outline-offset:2px}' +
    '.ls a[aria-current="true"]{background:var(--ls-on);text-decoration:underline;text-underline-offset:3px;text-decoration-thickness:2px}' +
    '.ls-sep{width:1px;height:14px;background:var(--ls-line)}' +
    '.ls .ls-d{display:contents}' +
    '.ls .ls-m{display:none}' +
    '@media (max-width:640px){.ls .ls-d{display:none}.ls .ls-m{display:inline-flex}}' +
    /* 떠 있는 필: backdrop-filter/transform 이 걸린 헤더 안에서는 position:fixed 의 기준이
       그 헤더가 되므로 body 로 옮겨 단다. 어두운 판 위에서도 4.5:1 이 넘는 밝은 잉크. */
    '.ls[data-placed="float"]{position:fixed;left:12px;bottom:calc(12px + env(safe-area-inset-bottom));z-index:2147483000;' +
    '--ls-ink:#f8fafc;--ls-line:rgba(255,255,255,.46);--ls-hover:rgba(255,255,255,.16);--ls-on:rgba(255,255,255,.24);' +
    'background:rgba(18,22,30,.92);-webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px);' +
    'box-shadow:0 6px 22px rgba(0,0,0,.28)}' +
    '.ls[data-placed="float"] a{min-width:44px;min-height:44px}' +
    '#ls-fixed{position:fixed;left:12px;bottom:calc(12px + env(safe-area-inset-bottom));z-index:2147483000;' +
    'background:rgba(18,22,30,.92);color:#f8fafc;--ls-ink:#f8fafc;--ls-line:rgba(255,255,255,.46);' +
    '--ls-hover:rgba(255,255,255,.16);--ls-on:rgba(255,255,255,.24);' +
    '-webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px);box-shadow:0 6px 22px rgba(0,0,0,.28)}' +
    '#ls-fixed a{min-width:44px;min-height:44px}' +
    '#ls-fixed[data-inv="1"]{background:rgba(255,255,255,.94);color:#0f172a;--ls-ink:#0f172a;' +
    '--ls-line:rgba(15,23,42,.20);--ls-hover:rgba(15,23,42,.06);--ls-on:rgba(15,23,42,.12)}' +
    '@media print{.ls,#ls-fixed{display:none}}';

  function hrefFor(target) {
    var u;
    try { u = new URL(location.href); } catch (e) {
      return target === 'en' ? '?lang=en' : '?lang=ko';
    }
    u.searchParams.set('lang', target);   /* KO 쪽도 lang=ko 로 못 박아 공유·재방문에 같은 언어가 뜨게 */
    return u.pathname + (u.search || '') + u.hash;
  }

  function esc(s) { return String(s).replace(/"/g, '%22').replace(/</g, '%3C'); }

  function buildSwitch() {
    if (document.getElementById('ls-fixed') || document.querySelector('.ls')) return;
    var st = document.createElement('style');
    st.textContent = CSS + SITE_CSS;
    document.head.appendChild(st);

    var box = document.createElement('div');
    box.className = 'ls';
    box.setAttribute('data-ink', ds.ink || 'dark');
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', isEN ? 'Language' : 'Language / 언어');
    box.innerHTML =
      '<span class="ls-d">' +
      '<a href="' + esc(hrefFor('ko')) + '" lang="ko" hreflang="ko" data-set="ko"' + (isEN ? '' : ' aria-current="true"') + '>KO</a>' +
      '<span class="ls-sep" aria-hidden="true"></span>' +
      '<a href="' + esc(hrefFor('en')) + '" lang="en" hreflang="en" data-set="en"' + (isEN ? ' aria-current="true"' : '') + '>EN</a>' +
      '</span>' +
      '<a class="ls-m" href="' + esc(hrefFor(isEN ? 'ko' : 'en')) + '" lang="' + (isEN ? 'ko' : 'en') + '"' +
      ' data-set="' + (isEN ? 'ko' : 'en') + '" hreflang="' + (isEN ? 'ko' : 'en') + '"' +
      ' aria-label="' + (isEN ? 'View in Korean' : 'View in English') + '">' +
      (isEN ? 'KO' : 'EN') + '</a>';

    /* 토글 클릭 = 수동 선택 → localStorage 에 남겨 다음 페이지·재방문에도 유지. */
    box.addEventListener('click', function (e) {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      var a = e.target;
      while (a && a !== box && !(a.getAttribute && a.getAttribute('data-set'))) a = a.parentNode;
      if (a && a !== box) remember(a.getAttribute('data-set'));
    });

    var host = null;
    if (slotSel) {
      try { host = document.querySelector(slotSel); } catch (e) { host = null; }
    }

    function narrow() {
      try { return window.matchMedia('(max-width:640px)').matches; } catch (e) { return false; }
    }
    /* 헤더에 backdrop-filter 가 있으면 fixed 자식이 뷰포트가 아니라 그 헤더 기준으로
       놓인다 → body 로 옮긴다(transform 은 애니메이션 중인 헤더까지 끌어내지 않도록 보지 않는다). */
    function filtered(el) {
      try {
        var cs = window.getComputedStyle(el);
        var v = cs.backdropFilter || cs.webkitBackdropFilter || '';
        return !!v && v !== 'none';
      } catch (e) { return false; }
    }
    function place() {
      if (!host) {
        box.id = 'ls-fixed';
        box.setAttribute('data-placed', 'float');
        if (box.parentNode !== document.body) document.body.appendChild(box);
        return;
      }
      var float = narrow() || filtered(host);
      var target = float ? document.body : host;
      if (box.parentNode !== target) target.appendChild(box);
      box.setAttribute('data-placed', float ? 'float' : 'header');
    }
    place();
    if (window.matchMedia) {
      try {
        var mq = window.matchMedia('(max-width:640px)');
        if (mq.addEventListener) mq.addEventListener('change', place);
        else if (mq.addListener) mq.addListener(place);
      } catch (e) { /* noop */ }
    }
    window.addEventListener('resize', place, { passive: true });
  }

  function start() {
    if (isEN) applyAll();
    buildSwitch();
    if (!isEN) return;
    // dynamic content (React views, hub-nav, tab panels) — re-apply as it appears
    var pending = false;
    var obs = new MutationObserver(function () {
      if (pending) return;
      pending = true;
      setTimeout(function () { pending = false; applyAll(); }, 60);
    });
    obs.observe(document.body, { childList: true, subtree: true, characterData: true });
  }

  function boot() {
    var delay = Number(ds.delay || 0);
    if (ds.when === 'load') setTimeout(start, delay || 150);
    else start();
  }
  if (document.readyState === 'complete') boot();
  else if (ds.when === 'load') window.addEventListener('load', boot);
  else if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
