"use strict";
// Browser uses exact dynamic programming rather than the CLI's alpha-beta tree.
// The smaller view (up to 5×5) keeps all masks in the low 25 bits.
const RowGame = (() => {
  function parse(text) {
    const lines = text.split("/");
    const h = lines.length, w = lines[0].length;
    if (h > 5 || w < 1 || w > 5 ||
        lines.some(s => s.length !== w || !/^[01]+$/.test(s)))
      throw new Error("Use 1–5 equal rows of 1–5 binary digits, separated by /.");
    const state = parseInt([...lines.join("")].reverse().join(""), 2);
    const actions = [];
    for (let y = 0; y < h; y++)
      actions.push({ id: "r" + (y + 1), mask: ((1 << w) - 1) << (y * w) });
    for (let x = 0; x < w; x++) {
      let mask = 0;
      for (let y = 0; y < h; y++) mask |= 1 << (y * w + x);
      actions.push({id: "c" + (x + 1), mask});
    }
    return { h, w, state, actions };
  }
  function count(mask) {
    let n = 0;
    for (; mask; mask &= mask - 1) n++;
    return n;
  }
  function take(game, id) {
    const line = game.actions.find(a => a.id === id);
    if (!line || !(game.state & line.mask)) throw new Error("Choose a nonempty line.");
    return {
      game: { ...game, state: game.state & ~line.mask },
      points: count(game.state & line.mask)
    };
  }
  function best(game) {
    const memo = new Map([[0, {margin: 0, move: "-"}]]);
    function value(state) {
      if (memo.has(state)) return memo.get(state);
      let answer = { margin: -Infinity, move: "-" };
      for (const {id, mask} of game.actions) {
        const removed = state & mask;
        if (!removed) continue;
        const score = count(removed) - value(state ^ removed).margin;
        if (score > answer.margin) answer = { margin: score, move: id };
      }
      memo.set(state, answer);
      return answer;
    }
    return value(game.state);
  }
  return {parse, take, best, count};
})();
if (typeof module !== "undefined") module.exports = RowGame;
