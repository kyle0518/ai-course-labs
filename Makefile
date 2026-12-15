PYTHON ?= python3
NODE ?= node
PORT ?= 8080

.PHONY: check site browser serve
check:
	cd labs/mlp-regression && $(NODE) --test tests/engine.test.mjs
	$(MAKE) -C labs/spreading-cells-search check PYTHON="$(PYTHON)"
	$(MAKE) -C labs/row-column-game-ai check

site:
	$(PYTHON) -B scripts/build_site.py

browser: site
	$(NODE) tests/pages.cjs

serve: site
	$(PYTHON) -B -m http.server $(PORT) --bind 127.0.0.1 --directory _site
