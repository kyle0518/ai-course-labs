"use strict";
const $ = id => document.getElementById(id);
let initial = $("position").value, state, scores, side, historyList, moves, ai = true, pending;
const names = () => ai ? ["You", "Computer"] : ["Player 1", "Player 2"];
const thinking = () => Boolean(state.state && ai && side === 1);
const instructions = "Pick a row or column using its label.";
let message;

function reset(line) {
  let parsed;
  try { parsed = RowGame.parse(line); }
  catch (e) { $("error").textContent = e.message; return false; }
  clearTimeout(pending);
  initial = line;
  $("position").value = line;
  $("error").textContent = "";
  state = parsed;
  scores = [0, 0];
  side = 0;
  historyList = [];
  moves = [];
  message = instructions;
  render();
  return true;
}

function highlight(id) {
  const action = state.actions.find(a => a.id === id);
  document.querySelectorAll(".space").forEach(node =>
    node.classList.toggle("chosen", !!(action && (action.mask & (1 << node.dataset.i)))));
  document.querySelectorAll(".pick").forEach(node =>
    node.classList.toggle("target", node.dataset.move === id));
}

function apply(id, computer) {
  if (computer !== thinking() || !state.state) return;
  const next = RowGame.take(state, id);
  if (!computer) historyList.push({state, side, scores: scores.slice(), length: moves.length});
  scores[side] += next.points;
  moves.push({side, id, points: next.points});
  message = names()[side] + " took " +
    id.toUpperCase() + " for " + next.points + (next.points === 1 ? " point." : " points.");
  side = 1 - side;
  state = next.game;
  render();
  if (thinking()) {
    pending = setTimeout(() => {
      if (thinking()) apply(RowGame.best(state).move, true);
    }, 460);
  }
}

function selector(id) {
  const button = document.createElement("button");
  button.className = "pick";
  button.dataset.move = id;
  const action = state.actions.find(a => a.id === id);
  const n = RowGame.count(action.mask & state.state);
  const name = (id[0] === "r" ? "Row " : "Column ") + id.slice(1);
  button.setAttribute("aria-label", name + ", " + n + (n === 1 ? " disc" : " discs"));
  button.textContent = id.toUpperCase();
  button.disabled = thinking() || !n;
  button.onclick = () => apply(id, false);
  button.onmouseenter = button.onfocus = () => { if (!button.disabled) highlight(id); };
  button.onmouseleave = button.onblur = () => highlight("");
  return button;
}

function render() {
  const n = names();
  const over = !state.state;
  const winner = scores[0] === scores[1] ? "Draw" :
    scores[0] > scores[1] ? (ai ? "You win!" : "Player 1 wins!") : n[1] + " wins!";
  $("turn").textContent = over ? winner : thinking() ? "Computer is thinking…" :
    (ai ? "Your turn" : n[side] + "’s turn");
  $("left").textContent = RowGame.count(state.state) + " left";
  $("notice").textContent = over ? "Board cleared. Final score: " + scores.join(" : ") : message;
  $("score0").textContent = scores[0];
  $("score1").textContent = scores[1];
  $("label0").textContent = n[0];
  $("label1").textContent = n[1];
  $("hint").disabled = over || thinking();
  $("undo").disabled = !historyList.length;
  $("ai").setAttribute("aria-pressed", String(ai));
  $("two").setAttribute("aria-pressed", String(!ai));
  const board = $("board");
  board.replaceChildren(document.createElement("span"));
  board.style.setProperty("--columns", state.w + 1);
  board.style.setProperty("--rows", state.h + 1);
  board.style.setProperty("--size", Math.max(state.w, state.h) + 1);
  for (let x = 1; x <= state.w; ++x) board.append(selector("c" + x));
  for (let y = 0; y < state.h; ++y) {
    board.append(selector("r" + (y + 1)));
    for (let x = 0; x < state.w; ++x) {
      const cell = document.createElement("div");
      const index = y * state.w + x;
      cell.dataset.i = index;
      const full = (state.state & (1 << index)) !== 0;
      cell.className = "space" + (full ? " disc" : "");
      cell.setAttribute("role", "img");
      cell.setAttribute("aria-label", "Row " + (y+1) + ", column " + (x+1) + (full ? ", occupied" : ", empty"));
      board.append(cell);
    }
  }
  $("round").textContent = moves.length ? "Turn " + moves.length : "";
  $("log").replaceChildren();
  $("empty-log").hidden = moves.length > 0 || over;
  $("empty-log").textContent = "No moves yet. " + (ai ? "You go" : "Player 1 goes") + " first.";
  moves.slice().reverse().forEach(move => {
    const row = document.createElement("li");
    for (const text of [n[move.side], move.id.toUpperCase(), "+" + move.points]) {
      const item = document.createElement("span");
      item.textContent = text;
      row.append(item);
    }
    $("log").append(row);
  });
}

$("hint").onclick = () => {
  const {move, margin} = RowGame.best(state);
  highlight(move);
  $("notice").textContent = "Try " + move.toUpperCase() + ". Remaining margin with perfect play: " +
    (margin > 0 ? "+" : "") + margin + ".";
};
$("undo").onclick = () => {
  if (!historyList.length) return;
  clearTimeout(pending);
  const previous = historyList.pop();
  ({state, scores, side} = previous);
  moves.length = previous.length;
  message = "Turn undone.";
  render();
};
$("new").onclick = () => {
  let fresh;
  do {
    const rows = Array.from({length:5}, () =>
      Array.from({length:5}, () => Math.random() < 0.65 ? "1" : "0").join(""));
    fresh = rows.join("/");
  } while (fresh === initial || !fresh.includes("1"));
  reset(fresh);
};
$("reset").onclick = () => reset(initial);
$("two").onclick = () => { if (ai) { ai = false; reset(initial); } };
$("ai").onclick = () => { if (!ai) { ai = true; reset(initial); } };
$("custom").onsubmit = e => {
  e.preventDefault();
  if (reset($("position").value.trim())) $("custom").closest("details").open = false;
};
$("rules").onclick = () => {
  $("guide").hidden = !$("guide").hidden;
  $("rules").setAttribute("aria-expanded", String(!$("guide").hidden));
};
reset(initial);
