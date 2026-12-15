#include "game.hpp"

#include <charconv>
#include <chrono>
#include <iomanip>
#include <iostream>
#include <random>
#include <string>

using namespace rowgame;

namespace {
constexpr const char* help = R"(Row / Column
  rowgame solve BOARD [--board bits|array] [--plain] [--json]
  rowgame play BOARD [--two]
  rowgame new HEIGHT WIDTH [--seed N]
  rowgame bench [BOARD] [--repeat ODD]
  rowgame batch                 Read one BOARD per line and emit JSON lines.

BOARD is 1–8 rows of 1–8 cells, e.g. 110/001/011. Remove a nonempty
row (r1) or column (c2). Each removed piece is one point. Higher score wins.
The reported margin is for the side to move, assuming optimal play.
)";

int number(std::string_view s, int low, int high) {
    int value{};
    auto [end, error] = std::from_chars(s.data(), s.data() + s.size(), value);
    if (error != std::errc{} || end != s.data() + s.size() || value < low || value > high)
        throw std::invalid_argument("expected an integer between " +
                                    std::to_string(low) + " and " + std::to_string(high));
    return value;
}

void json_answer(Position p, Answer a) {
    std::cout << "{\"board\":\"" << p.text() << "\",\"move\":\"" << label(a.action)
              << "\",\"margin\":" << a.score << ",\"nodes\":" << a.nodes
              << ",\"hits\":" << a.hits << ",\"cutoffs\":" << a.cutoffs << "}\n";
}

void display(Position p) {
    std::cout << "   ";
    for (int col = 1; col <= p.width; ++col) std::cout << " c" << col;
    std::cout << '\n';
    for (int r = 0; r < p.height; ++r) {
        std::cout << "r" << r + 1 << " ";
        for (int c = 0; c < p.width; ++c)
            std::cout << (((p.cells >> (r * 8 + c)) & 1U) ? "  *" : "  .");
        std::cout << '\n';
    }
}

struct Round {
    Position board;
    int scores[2] = {0, 0};
    int player = 0;
};

void interactive(Position initial, bool two) {
    Round current{initial};
    std::vector<Round> history;
    std::cout << "Enter r1, c2, hint, undo or quit. P1 starts.\n";
    while (current.board.cells) {
        display(current.board);
        auto& [board, scores, player] = current;
        std::cout << "P1 " << scores[0] << " : " << scores[1] << " P2\n";
        if (player == 1 && !two) {
            const auto choice = solve(board);
            std::cout << "AI takes " << label(choice.action) << '\n';
            scores[1] += play(board, choice.action);
            player = 0;
            continue;
        }
        std::cout << "P" << (player + 1) << "> " << std::flush;
        std::string token;
        if (!std::getline(std::cin, token) || token == "quit") return;
        if (token == "hint") {
            const auto choice = solve(board);
            std::cout << "Try " << label(choice.action)
                      << "; remaining margin " << choice.score << ".\n";
            continue;
        }
        if (token == "undo") {
            if (history.empty()) std::cout << "No turn to undo.\n";
            else {
                current = history.back();
                history.pop_back();
            }
            continue;
        }
        try {
            const auto before = current;
            scores[player] += play(board, action_for(token));
            history.push_back(before);
            player = 1 - player;
        } catch (const std::invalid_argument& problem) {
            std::cout << problem.what() << '\n';
        }
    }
    const int diff = current.scores[0] - current.scores[1];
    std::cout << "Final: " << current.scores[0] << " : " << current.scores[1]
              << " | " << (diff == 0 ? "Draw" : (diff > 0 ? "P1 wins" : "P2 wins"))
              << '\n';
}

void bench(Position p, int runs) {
    using Clock = std::chrono::steady_clock;
    const auto reference = solve(p);
    std::cout << "Board " << p.text() << " | " << runs << " runs after one warm-up\n"
              << "board mode move margin nodes hits cutoffs median_us\n";
    for (bool array : {true, false}) {
        for (bool cached : {false, true}) {
            const auto warm = solve(p, array, cached);
            if (warm.score != reference.score || warm.action != reference.action)
                throw std::logic_error("solver mismatch");
            std::vector<double> times;
            for (int i = 0; i < runs; ++i) {
                const auto start = Clock::now();
                const auto r = solve(p, array, cached);
                const auto elapsed = Clock::now() - start;
                if (r.action != warm.action || r.score != warm.score || r.nodes != warm.nodes)
                    throw std::logic_error("non-reproducible search");
                times.push_back(std::chrono::duration<double, std::micro>(elapsed).count());
            }
            std::sort(times.begin(), times.end());
            std::cout << (array ? "array" : "bits") << ' '
                      << (cached ? "cached" : "plain") << ' ' << label(warm.action) << ' '
                      << warm.score << ' ' << warm.nodes << ' ' << warm.hits << ' '
                      << warm.cutoffs << ' ' << std::fixed << std::setprecision(2)
                      << times[times.size() / 2] << '\n';
        }
    }
}
}  // namespace

int main(int argc, char** argv) {
    try {
        if (argc < 2 || std::string_view(argv[1]) == "--help") {
            std::cout << help;
            return 0;
        }
        const std::string_view command = argv[1];
        if (command == "batch" && argc == 2) {
            std::string line;
            while (std::getline(std::cin, line)) {
                if (!line.empty() && line.back() == '\r') line.pop_back();
                const auto p = Position::parse(line);
                json_answer(p, solve(p));
            }
        } else if (command == "solve" && argc >= 3) {
            const auto p = Position::parse(argv[2]);
            bool array = false, cache = true, json = false;
            for (int i = 3; i < argc; ++i) {
                const std::string_view flag = argv[i];
                if (flag == "--plain") cache = false;
                else if (flag == "--json") json = true;
                else if (flag == "--board" && i + 1 < argc) {
                    const std::string_view name = argv[++i];
                    if (name != "bits" && name != "array")
                        throw std::invalid_argument("board must be bits or array");
                    array = name == "array";
                } else throw std::invalid_argument("unknown or incomplete option");
            }
            const auto r = solve(p, array, cache);
            if (json) json_answer(p, r);
            else {
                std::cout << "Move: " << label(r.action) << " | margin: " << r.score
                          << " | nodes: " << r.nodes << " | cache hits: " << r.hits
                          << " | cutoffs: " << r.cutoffs << '\n';
            }
        } else if (command == "play" && (argc == 3 ||
                   (argc == 4 && std::string_view(argv[3]) == "--two"))) {
            interactive(Position::parse(argv[2]), argc == 4);
        } else if (command == "new" && (argc == 4 ||
                   (argc == 6 && std::string_view(argv[4]) == "--seed"))) {
            const int height = number(argv[2], 1, 8), width = number(argv[3], 1, 8);
            std::mt19937 rng(argc == 6 ? static_cast<unsigned>(number(argv[5], 0, 1000000000))
                                      : std::random_device{}());
            Position p{height, width, 0};
            for (int y = 0; y < height; ++y)
                for (int x = 0; x < width; ++x)
                    if (rng() & 1U) p.cells |= std::uint64_t{1} << (8 * y + x);
            if (!p.cells) p.cells = 1;
            std::cout << p.text() << '\n';
        } else if (command == "bench") {
            int i = 2;
            auto p = Position::parse("11111/11011/10111/01101/11110");
            if (i < argc && std::string_view(argv[i]) != "--repeat")
                p = Position::parse(argv[i++]);
            int runs = 9;
            if (i + 2 == argc && std::string_view(argv[i]) == "--repeat") {
                runs = number(argv[i + 1], 1, 501);
                i += 2;
            }
            if (i != argc || runs % 2 == 0)
                throw std::invalid_argument("expected --repeat with an odd count");
            bench(p, runs);
        } else {
            throw std::invalid_argument("see rowgame --help for usage");
        }
        return 0;
    } catch (const std::exception& e) {
        std::cerr << "error: " << e.what() << '\n';
        return 2;
    }
}
