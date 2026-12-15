#include "game.hpp"

#include <iostream>
#include <stdexcept>
#include <string>
#include <vector>

using namespace rowgame;

namespace {
void check(bool ok, const std::string& why) {
    if (!ok) throw std::logic_error(why);
}

template<class Fn>
void invalid(Fn fn) {
    try { fn(); }
    catch (const std::invalid_argument&) { return; }
    throw std::logic_error("invalid input was accepted");
}

// Independent exhaustive minimax: strings, alternating signs, no pruning or cache.
using Grid = std::vector<std::string>;
std::pair<int, std::string> minimax(const Grid& input, bool maximize) {
    const int rows = int(input.size()), cols = int(input.front().size());
    int value = maximize ? -1000 : 1000;
    std::string best = "-";
    for (int i = 0; i < rows + cols; ++i) {
        auto next = input;
        int points = 0;
        for (int y = 0; y < rows; ++y)
            for (int x = 0; x < cols; ++x)
                if ((i == y || i == rows + x) && next[y][x] == '1') {
                    next[y][x] = '0';
                    ++points;
                }
        if (points == 0) continue;
        const int trial = (maximize ? points : -points) + minimax(next, !maximize).first;
        if (maximize ? trial > value : trial < value) {
            value = trial;
            best = i < rows ? "r" + std::to_string(i + 1)
                            : "c" + std::to_string(i - rows + 1);
        }
    }
    return {best == "-" ? 0 : value, best};
}

void verify(const Grid& grid) {
    std::string text;
    for (const auto& row : grid) {
        if (!text.empty()) text += '/';
        text += row;
    }
    auto pos = Position::parse(text);
    check(pos.text() == text, "round-trip failed: " + text);
    const auto [value, move] = minimax(grid, true);
    for (bool array : {false, true})
        for (bool cached : {false, true}) {
            const auto result = solve(pos, array, cached);
            check(result.score == value && label(result.action) == move,
                  "minimax mismatch: " + text);
        }
}
}  // namespace

int main() {
    int count = 0;
    for (int h = 1; h <= 3; ++h)
        for (int w = 1; w <= 3; ++w)
            for (int state = 0; state < (1 << (h * w)); ++state) {
                Grid grid(h, std::string(w, '0'));
                for (int i = 0; i < h * w; ++i)
                    if ((state >> i) & 1) grid[i / w][i % w] = '1';
                verify(grid);
                ++count;
            }
    verify({"0110", "1011", "1001", "1110"});
    verify({"10101", "00000", "00010", "00000", "10100"});
    verify({"00000001", "00000000", "00000000", "00000000",
            "00000000", "00000000", "00000000", "10000001"});

    for (auto s : {"", "/", "0/", "/1", "1//1", "10/1", "bad", "123",
                   "000000000", "0/0/0/0/0/0/0/0/0"})
        invalid([&] { Position::parse(s); });
    for (auto s : {"r0", "c9", "t1", "C2", "r10", ""})
        invalid([&] { action_for(s); });

    auto p = Position::parse("10/11");
    check(play(p, action_for("c1")) == 2 && p.text() == "00/01", "wrong column");
    for (int move : {-1, 0, 2, 8, 10, 15, 16}) invalid([&] { play(p, move); });
    check(p.text() == "00/01", "invalid move changed the board");
    check(play(p, action_for("r2")) == 1 && p.cells == 0, "wrong row");
    auto full = Position::parse("11111111/11111111/11111111/11111111/"
                                "11111111/11111111/11111111/11111111");
    invalid([&] { solve(full, false, false); });
    const auto bit = solve(full);
    const auto arr = solve(full, true);
    check(bit.score == arr.score && bit.action == arr.action, "8x8 backend mismatch");
    check(bit.hits > 0 && bit.cutoffs > 0, "expected caching and pruning");
    std::cout << count << " exhaustive boards + 3 fixtures agree with independent minimax"
              << " (two engines x two cache modes); validation and 8x8 checks passed.\n";
}
