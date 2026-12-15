PYTHON ?= python3
.PHONY: check test web-test bench
test:
	$(PYTHON) -B -m unittest discover -s tests -v
	$(PYTHON) -B -m spreading_cells verify --max-width 8
web-test:
	PYTHON="$(PYTHON)" node tests/web.cjs
check: test web-test
bench:
	$(PYTHON) -B -m spreading_cells bench --repeat 21
