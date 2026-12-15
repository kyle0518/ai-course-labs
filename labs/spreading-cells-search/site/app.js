"use strict";
const $ = id => document.getElementById(id);
const labels = { bfs: "Breadth-first search", ida: "IDA*", sweep: "Two-way sweep" };
let results, line, selected = "bfs", index = 0, timer = null;

function stop() {
  if (timer !== null) clearInterval(timer);
  timer = null;
  $("play").textContent = "Play";
}

function render() {
  const { frames, path } = results[selected], now = frames[index];
  const active = path[index];
  $("progress").textContent = "Move " + index + " / " + path.length;
  $("solver-name").textContent = labels[selected];
  $("cells").replaceChildren();
  $("cells").style.setProperty("--n", line.length);
  $("cells").setAttribute("aria-label", "Board " + now.split("").join(" "));
  [...now].forEach((v, i) => {
    const tile = document.createElement("div");
    tile.className = "tile" + (v === "1" ? " live" : "") + (i + 1 === active ? " pick" : "");
    const dot = document.createElement("span");
    const label = document.createElement("small");
    label.textContent = i + 1;
    tile.append(dot, label);
    $("cells").append(tile);
  });
  $("instruction").textContent = active
    ? "Next: remove cell " + active + ", then spread."
    : (path.length ? "Line cleared in " + path.length + " moves." : "Already clear. Try another line.");
  $("timeline").max = path.length;
  $("timeline").value = index;
  $("prev").disabled = $("start").disabled = index === 0;
  $("next").disabled = index === path.length;
  $("play").disabled = $("timeline").disabled = !path.length;
  if (index === path.length) { stop(); $("play").textContent = "Replay"; }
  document.querySelectorAll(".method").forEach(button =>
    button.setAttribute("aria-pressed", String(button.dataset.method === selected)));
}

function load() {
  const value = $("line").value.trim();
  try { Cells.parse(value); } catch (error) { $("error").textContent = error.message; return; }
  stop();
  line = value;
  index = 0;
  $("error").textContent = "";
  results = {};
  $("methods").replaceChildren();
  Object.keys(labels).forEach(name => {
    const r = results[name] = Cells.solve(line, name);
    const button = document.createElement("button");
    button.className = "method";
    button.dataset.method = name;
    for (const text of [labels[name], r.path.length, name === "sweep" ? "n/a" : r.expanded]) {
      const span = document.createElement("span");
      span.textContent = text;
      button.append(span);
    }
    button.onclick = () => { stop(); selected = name; index = 0; render(); };
    $("methods").append(button);
  });
  const gap = results.sweep.path.length - results.bfs.path.length;
  $("insight").textContent = gap
    ? "The sweep uses " + gap + " more " + (gap === 1 ? "move" : "moves") + " on this line."
    : "The sweep matches the shortest path length on this line.";
  render();
}

$("form").onsubmit = event => { event.preventDefault(); load(); };
$("random").onclick = () => {
  const n = Math.max(4, Math.min(12, $("line").value.length || 8));
  let fresh;
  do {
    fresh = Array.from({length: n}, () => Math.random() < 0.62 ? "1" : "0").join("");
  } while (fresh === line || !fresh.includes("1"));
  $("line").value = fresh;
  load();
};
$("start").onclick = () => { stop(); index = 0; render(); };
$("prev").onclick = () => { stop(); index = Math.max(0, index - 1); render(); };
$("next").onclick = () => { stop(); index = Math.min(results[selected].path.length, index + 1); render(); };
$("timeline").oninput = () => { stop(); index = Number($("timeline").value); render(); };
$("play").onclick = () => {
  if (timer !== null) { stop(); return; }
  if (index === results[selected].path.length) index = 0;
  render();
  $("play").textContent = "Pause";
  timer = setInterval(() => { ++index; render(); }, 780);
};
load();
