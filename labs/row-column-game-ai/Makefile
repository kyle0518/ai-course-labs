CXX ?= c++
CXXFLAGS ?= -std=c++20 -O3 -Wall -Wextra -Wpedantic

.PHONY: all test web-test check bench
all: build/rowgame

build/rowgame: src/main.cpp src/game.hpp
	mkdir -p build
	$(CXX) $(CXXFLAGS) -Isrc src/main.cpp -o $@

build/test_game: tests/test_game.cpp src/game.hpp
	mkdir -p build
	$(CXX) $(CXXFLAGS) -Isrc tests/test_game.cpp -o $@

test: build/test_game build/rowgame
	./build/test_game
	./build/rowgame solve 110/001/011 --json
	./build/rowgame bench --repeat 3

web-test: build/rowgame
	node tests/web.cjs

check: test web-test

bench: build/rowgame
	./build/rowgame bench --repeat 11
