import {activations, optimizers, config, defaults} from "./engine.js";

const $ = id => document.getElementById(id);
const ui = Object.fromEntries([
  "settings", "controls", "problem", "width", "steps", "seed", "rate", "activation-a", "activation-b",
  "optimizer-a", "optimizer-b", "run", "stop", "progress", "status", "step-label", "prediction", "loss",
  "score-a", "score-b", "detail-a", "detail-b", "score-baseline"
].map(id => [id, $(id)]));
const presets = {
  optimizer: {problem:"wave", width:16, steps:500, seed:19, rate:0.015, aa:"tanh", ab:"tanh", oa:"adam", ob:"sgd"},
  activation: {problem:"wave", width:16, steps:500, seed:19, rate:0.015, aa:"tanh", ab:"linear", oa:"adam", ob:"adam"},
  bend: {problem:"bend", width:16, steps:500, seed:19, rate:0.012, aa:"relu", ab:"sigmoid", oa:"adam", ob:"adam"}
};
const pretty = {tanh:"Tanh", relu:"ReLU", "leaky-relu":"Leaky ReLU", sigmoid:"Sigmoid", linear:"Linear",
  sgd:"SGD", rmsprop:"RMSprop", adam:"Adam"};
const pigment = {a:"#6640bc", b:"#006f62", baseline:"#68616b", target:"#8d779f"};
let running = null;
let lastStep = 0;
let targetSteps = defaults.steps;

for (const arm of ["a", "b"]) {
  for (const value of activations) ui["activation-" + arm].add(new Option(pretty[value], value));
  for (const value of optimizers) ui["optimizer-" + arm].add(new Option(pretty[value], value));
}

function setup(preset) {
  for (const k of ["problem","steps","seed","rate","width"]) ui[k].value = preset[k];
  ui["activation-a"].value = preset.aa;
  ui["activation-b"].value = preset.ab;
  ui["optimizer-a"].value = preset.oa;
  ui["optimizer-b"].value = preset.ob;
}

function updateStep(n) {
  lastStep = n;
  ui.progress.max = targetSteps;
  ui.progress.value = n;
  ui["step-label"].textContent = n + " / " + targetSteps;
}

function setBusy(busy) {
  ui.controls.disabled = ui.run.disabled = busy;
  ui.stop.disabled = !busy;
  document.querySelectorAll("[data-preset]").forEach(b => { b.disabled = busy; });
}

function finish(status) {
  if (running) running.terminate();
  running = null;
  setBusy(false);
  ui.status.textContent = status;
}

function start() {
  if (running || !ui.settings.reportValidity()) return;
  try {
    const shared = {
      problem:ui.problem.value, width:Number(ui.width.value), steps:Number(ui.steps.value),
      rate:Number(ui.rate.value), seed:Number(ui.seed.value), batch:24
    };
    const arms = ["a", "b"].map(arm => ({
      activation:ui["activation-" + arm].value, optimizer:ui["optimizer-" + arm].value
    }));
    arms.forEach(arm => config({...shared, ...arm}));
    targetSteps = shared.steps;
    setBusy(true);
    updateStep(0);
    ui.status.textContent = "Training comparison";
    for (const arm of ["a","b"]) {
      ui["score-" + arm].textContent = "—";
      ui["score-" + arm].dataset.state = "empty";
      ui["detail-" + arm].textContent = pretty[arms[arm === "a" ? 0 : 1].activation] + " · "
        + pretty[arms[arm === "a" ? 0 : 1].optimizer];
    }
    ui["score-baseline"].textContent = "—";
    ui.prediction.replaceChildren(); ui.loss.replaceChildren();
    const worker = new Worker(new URL("./worker.js", import.meta.url), {type:"module"});
    running = worker;
    worker.onmessage = ({data}) => {
      if (running !== worker) return;
      if (data.kind === "error") { finish("Training could not run: " + data.message); return; }
      const states = data.states;
      try {
        render(states);
        updateStep(Math.max(...states.map(s => s.step)));
        if (data.done) finish(states.some(s => s.diverged) ? "One model diverged; try a lower rate" : "Comparison complete");
      } catch (e) { finish("Chart error: " + e.message); }
    };
    worker.onerror = () => {
      if (running === worker) finish("Could not start browser training. Serve the lab over HTTP.");
    };
    worker.postMessage({shared, arms});
  } catch (e) { finish("Invalid setup: " + e.message); }
}

ui.settings.addEventListener("submit", e => {e.preventDefault(); start();});
ui.stop.addEventListener("click", () => finish("Stopped at step " + lastStep));
ui.settings.addEventListener("input", () => {
  if (!running) ui.status.textContent = "Settings changed. Run again to apply.";
});
document.querySelectorAll("[data-preset]").forEach(b => b.addEventListener("click", () => {
  setup(presets[b.dataset.preset]); start();
}));

const NS = "http://www.w3.org/2000/svg";
function svg(name, attributes, content) {
  const node = document.createElementNS(NS, name);
  for (const [k,v] of Object.entries(attributes)) node.setAttribute(k, v);
  if (content !== undefined) node.textContent = content;
  return node;
}

function frame(chart, size, xTicks, yTicks, xFormat, yFormat, xTitle, yTitle, describe) {
  const {x0,x1,y0,y1,xMin,xMax,yMin,yMax} = size;
  const x = v => x0 + (x1-x0)*(v-xMin)/(xMax-xMin);
  const y = v => y1 - (y1-y0)*(v-yMin)/(yMax-yMin);
  const content = [];
  chart.setAttribute("aria-label", describe);
  for (const tick of xTicks) {
    content.push(svg("line",{x1:x(tick),x2:x(tick),y1:y0,y2:y1,class:"gridline"}));
    content.push(svg("text",{x:x(tick),y:y1+23,"text-anchor":"middle"},xFormat(tick)));
  }
  for (const tick of yTicks) {
    content.push(svg("line",{x1:x0,x2:x1,y1:y(tick),y2:y(tick),class:"gridline"}));
    content.push(svg("text",{x:x0-10,y:y(tick)+5,"text-anchor":"end"},yFormat(tick)));
  }
  content.push(svg("rect",{x:x0,y:y0,width:x1-x0,height:y1-y0,class:"frame"}));
  content.push(svg("text",{x:(x0+x1)/2,y:y1+45,"text-anchor":"middle",class:"axis-title"},xTitle));
  content.push(svg("text",{transform:"translate(22 " + (y0+y1)/2 + ") rotate(-90)",
    "text-anchor":"middle",class:"axis-title"},yTitle));
  chart.replaceChildren(...content);
  return {x,y};
}

function line(chart, coords, xs, ys, color, dash = "", width = 3.1) {
  let d = "", active = false;
  for (let i = 0; i < xs.length; i++) {
    if (!Number.isFinite(xs[i]) || !Number.isFinite(ys[i])) {active = false; continue;}
    d += (active ? " L" : " M") + coords.x(xs[i]).toFixed(2) + "," + coords.y(ys[i]).toFixed(2);
    active = true;
  }
  if (d) chart.append(svg("path",{d,stroke:color,"stroke-width":width,"stroke-dasharray":dash,
    "stroke-linecap":"round","stroke-linejoin":"round",fill:"none"}));
}

function displayValue(value) {
  return !Number.isFinite(value) ? "—" : value > 0 && (value < 0.0001 || value >= 1e5)
    ? value.toExponential(2) : value.toFixed(4);
}

function render(states) {
  const [a,b] = states;
  const last = s => s.history.at(-1).valid;
  for (const [name, s] of [["a",a],["b",b]]) {
    const score = ui["score-" + name], cur = last(s);
    score.textContent = displayValue(cur.mse);
    score.dataset.state = s.diverged ? "diverged" : "measured";
    score.dataset.mse = String(cur.mse);
    ui["detail-" + name].textContent = s.diverged ? "Diverged" : "R² " + displayValue(cur.r2)
      + " · " + pretty[s.settings.activation] + " / " + pretty[s.settings.optimizer];
  }
  ui["score-baseline"].textContent = displayValue(a.baseline.mse);
  const extent = Math.min(8, Math.max(1.2, ...a.train.y.map(Math.abs),
    ...a.curve.predicted.filter(Number.isFinite).map(Math.abs),
    ...b.curve.predicted.filter(Number.isFinite).map(Math.abs)));
  const clip = value => Number.isFinite(value) ? Math.max(-extent, Math.min(extent, value)) : value;
  const p = frame(ui.prediction, {x0:76,x1:689,y0:15,y1:222,xMin:-1,xMax:1,yMin:-extent,yMax:extent},
    [-1,-0.5,0,0.5,1],[-extent,-extent/2,0,extent/2,extent], String, v => Number(v.toFixed(1)).toString(),
    "Input x", "Target y", "Prediction chart: synthetic targets and fitted curves. Current validation MSE A "
    + displayValue(last(a).mse) + ", B " + displayValue(last(b).mse) + (extent === 8 ? ". Values clipped at ±8." : "."));
  line(ui.prediction,p,a.curve.x,a.curve.y,pigment.target,"4 5",2.4);
  for (let i = 0; i < a.train.x.length; i++) ui.prediction.append(svg("circle",
    {cx:p.x(a.train.x[i]),cy:p.y(a.train.y[i]),r:2.4,fill:pigment.target,opacity:.55}));
  line(ui.prediction,p,a.curve.x,a.curve.predicted.map(clip),pigment.a);
  line(ui.prediction,p,b.curve.x,b.curve.predicted.map(clip),pigment.b,"9 5");
  const toLog = v => Number.isFinite(v) ? Math.log10(Math.max(v, 1e-7)) : NaN;
  const measured = states.flatMap(s => s.history.map(t => toLog(t.valid.mse))).filter(Number.isFinite);
  const lo = Math.floor(Math.min(-2,...measured));
  const hi = Math.max(0,Math.ceil(Math.max(toLog(a.baseline.mse),...measured)));
  const skip = Math.max(1, Math.ceil((hi-lo)/6));
  const grid = Array.from({length:Math.floor((hi-lo)/skip)+1},(_,i)=>lo+i*skip);
  const q = frame(ui.loss,{x0:76,x1:689,y0:15,y1:170,xMin:0,xMax:targetSteps,yMin:lo,yMax:hi},
    Array.from({length:5},(_,i)=>targetSteps*i/4),grid,String,v=>v===0?"1":"1e"+v,
    "Optimizer step","MSE (log scale)","Validation loss chart. Current mean baseline MSE " + displayValue(a.baseline.mse) + ".");
  line(ui.loss,q,[0,targetSteps],[toLog(a.baseline.mse),toLog(a.baseline.mse)],pigment.baseline,"3 5",2);
  for (const [i,s] of states.entries()) {
    line(ui.loss,q,s.history.map(t=>t.step),s.history.map(t=>toLog(t.valid.mse)),i?pigment.b:pigment.a,i?"9 5":"");
  }
}

setup(presets.optimizer);
start();
