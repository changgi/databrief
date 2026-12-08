.PHONY: test e2e audit check serve og sample

test:
	NODE_OPTIONS="--require ./scripts/local-dns.cjs" npx vitest run

e2e:
	python3 scripts/e2e_check.py --shots snapshots

audit:
	bash scripts/audit_local.sh 8161 reports/d17

check:
	python3 harness/check.py --with-e2e --with-audit

serve:
	python3 -m http.server 8080 --bind 127.0.0.1

og:
	python3 scripts/make_og.py

sample:
	python3 scripts/make_sample.py
