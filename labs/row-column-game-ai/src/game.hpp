#pragma once

#include <algorithm>
#include <array>
#include <bit>
#include <cstdint>
#include <stdexcept>
#include <string>
#include <string_view>
#include <unordered_map>
#include <utility>
#include <vector>

namespace rowgame {

// Internal actions 0..7 select rows and 8..15 columns. Text coordinates are 1-based.
constexpr int pass = -1;
constexpr int infinity = 128;  // At most 64 points remain.

inline std::string label(int action) {
    if (action == pass) return "-";
    if (action < 0 || action >= 16) throw std::invalid_argument("invalid action");
    return std::string(1, action < 8 ? 'r' : 'c') + char('1' + action % 8);
}

inline int action_for(std::string_view text) {
    if (text.size() != 2 || (text[0] != 'r' && text[0] != 'c') ||
        text[1] < '1' || text[1] > '8') {
        throw std::invalid_argument("use r1..r8 or c1..c8");
    }
    return (text[0] == 'r' ? 0 : 8) + text[1] - '1';
}

struct Position {
    int height = 0, width = 0;
    std::uint64_t cells = 0;

    static Position parse(std::string_view input) {
        Position p;
        int col = 0;
        for (char ch : input) {
            if (ch == '/') {
                if (col == 0 || (p.width && col != p.width) || p.height >= 7)
                    throw std::invalid_argument("expected 1–8 equal, nonempty rows");
                p.width = col;
                ++p.height;
                col = 0;
            } else {
                if ((ch != '0' && ch != '1') || col >= 8)
                    throw std::invalid_argument("each row needs 1–8 binary digits");
                if (ch == '1') p.cells |= std::uint64_t{1} << (8 * p.height + col);
                ++col;
            }
        }
        if (!col || (p.width && col != p.width))
            throw std::invalid_argument("expected equal, nonempty rows");
        p.width = col;
        ++p.height;
        return p;
    }

    [[nodiscard]] std::string text() const {
        std::string out;
        for (int y = 0; y < height; ++y) {
            if (y) out += '/';
            for (int x = 0; x < width; ++x)
                out += ((cells >> (8 * y + x)) & 1U) ? '1' : '0';
        }
        return out;
    }

    [[nodiscard]] bool contains(int action) const {
        return (action >= 0 && action < height) || (action >= 8 && action < 8 + width);
    }
};

struct BitBoard {
    std::uint64_t cells;
    explicit BitBoard(Position p) : cells(p.cells) {}
    [[nodiscard]] std::uint64_t key() const { return cells; }

    int take(int action) {
        const auto mask = action < 8 ? std::uint64_t{255} << (8 * action)
            : std::uint64_t{0x0101010101010101ULL} << (action - 8);
        const auto removed = cells & mask;
        cells ^= removed;
        return std::popcount(removed);
    }
};

struct ArrayBoard {
    std::array<unsigned char, 64> cells{};
    explicit ArrayBoard(Position p) {
        for (int i = 0; i < 64; ++i) cells[i] = (p.cells >> i) & 1U;
    }
    [[nodiscard]] std::uint64_t key() const {
        std::uint64_t result = 0;
        for (int i = 0; i < 64; ++i)
            result |= std::uint64_t{cells[i]} << i;
        return result;
    }
    int take(int action) {
        int removed = 0;
        for (int i = 0; i < 8; ++i) {
            const int at = action < 8 ? action * 8 + i : i * 8 + (action - 8);
            removed += cells[at];
            cells[at] = 0;
        }
        return removed;
    }
};

inline int play(Position& position, int action) {
    if (!position.contains(action)) throw std::invalid_argument("line is outside the board");
    BitBoard board(position);
    const int count = board.take(action);
    if (!count) throw std::invalid_argument("cannot select an empty line");
    position.cells = board.cells;
    return count;
}

struct Answer {
    int action = pass, score = 0;
    std::uint64_t nodes = 0, hits = 0, cutoffs = 0;
};

// Score is the final point difference from the current player's perspective.
// Capturing k on an edge reverses the child window to [k-beta, k-alpha].
template<class Board>
class Solver {
    struct Entry { int score; enum Bound { exact, lower, upper } bound; };
    std::unordered_map<std::uint64_t, Entry> table;
    bool cached;
    Position shape;
    Answer result;

    int visit(const Board& board, int left, int alpha, int beta, bool root = false) {
        ++result.nodes;
        if (left == 0) return 0;
        const auto key = cached ? board.key() : 0;
        const int original_alpha = alpha, original_beta = beta;
        if (cached) {
            auto found = table.find(key);
            if (found != table.end()) {
                ++result.hits;
                const auto entry = found->second;
                if (entry.bound == Entry::exact) return entry.score;
                if (entry.bound == Entry::lower) alpha = std::max(alpha, entry.score);
                if (entry.bound == Entry::upper) beta = std::min(beta, entry.score);
                if (alpha >= beta) return entry.score;
            }
        }

        int best = -infinity;
        for (int action = 0; action < 16; ++action) {
            if (!shape.contains(action)) continue;
            Board child = board;
            const int points = child.take(action);
            if (!points) continue;
            const int score = points - visit(child, left - points,
                                             points - beta, points - alpha);
            if (score > best) {
                best = score;
                if (root) result.action = action;
            }
            alpha = std::max(alpha, best);
            if (alpha >= beta) {
                ++result.cutoffs;
                break;
            }
        }
        if (cached) {
            auto bound = best <= original_alpha ? Entry::upper
                       : best >= original_beta ? Entry::lower : Entry::exact;
            table.insert_or_assign(key, Entry{best, bound});
        }
        return best;
    }

public:
    explicit Solver(bool use_cache) : cached(use_cache) {}

    Answer solve(Position p) {
        shape = p;
        table.clear();
        result = {};
        result.score = visit(Board(p), std::popcount(p.cells), -infinity, infinity, true);
        return result;
    }
};

inline Answer solve(Position p, bool array = false, bool cache = true) {
    // Uncached search can be impractical at large sizes. Use the exact cached mode.
    if (!cache && p.width + p.height > 10) {
        int active = 0;
        for (int a = 0; a < 16; ++a)
            if (p.contains(a) && BitBoard(p).take(a) != 0) ++active;
        if (active > 10)
            throw std::invalid_argument("plain search allows at most 10 nonempty lines");
    }
    return array ? Solver<ArrayBoard>(cache).solve(p) : Solver<BitBoard>(cache).solve(p);
}

}  // namespace rowgame
