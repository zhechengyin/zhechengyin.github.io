const demo = document.querySelector("#circuit-story");
const details = demo.closest("details");
const buttons = [...demo.querySelectorAll("[data-step]")];
const caption = demo.querySelector(".flow-caption");
const next = demo.querySelector(".story-next");
const phases = demo.querySelector(".story-phases");
const how = demo.querySelector(".story-how");
const steps = [
  [caption.querySelector("h5").textContent, caption.querySelector("p").textContent, how.textContent],
  ["Find the simplest one that fits", "Too few parts and the circuit misses the curve. Too many and the extra parts add nothing. AutoEIS compares the options and shows which ones the data really supports.", "Method: Bayesian inference"],
  ["Teach an AI with examples that differ", "Next, an AI learns to do this by itself. Most random examples look alike, so I repeatedly pick the curve least like those already chosen.", "Method: greedy search"],
  ["Remove the parts that do nothing", "Some examples contain parts that never affect the curve, which would teach the AI the wrong lesson. I find those parts and take them out. The curve stays the same.", "Method: Fisher information"],
];
const LAST = steps.length - 1;

const solution = document.querySelector("#circuit-flow");
const flowButtons = [...solution.querySelectorAll("[data-view]")];
const flowText = solution.querySelector(".flow-caption");
const flowReturn = solution.querySelector(".scene-return");
const stack = solution.querySelector(".tech-stack");
const parts = [
  [flowText.querySelector("h5").textContent, flowText.querySelector("p").textContent, ["EISForge", "Python", "NumPy"]],
  ["Keep what’s different", "Each new curve is compared with those already kept, point by point at the same frequencies. A small gap means we have seen it before. PCA and UMAP draw a map of all the curves, so we can see how well the chosen ones (green) spread out.", ["Greedy search", "NumPy", "PCA · scikit-learn", "UMAP · umap-learn"]],
  ["Quick check", "Nudge one part at a time and watch the curve. If nothing moves, the data can’t tell us about that part, so it is removed. The circuit is then fitted again.", ["Fisher information", "numdifftools", "AutoEIS"]],
  ["From curve to circuit", "The training set prepares a reinforcement learning agent to look at a new curve and work out the circuit behind it. Its design is still open, so for now it is a black box.", ["Reinforcement learning", "In progress"]],
];
let flow;
function showPart(index) {
  flowButtons.forEach((button, i) => button.setAttribute("aria-pressed", String(i === index)));
  [flowText.querySelector("h5").textContent, flowText.querySelector("p").textContent] = parts[index];
  stack.replaceChildren(...parts[index][2].map(text => Object.assign(document.createElement("li"), { textContent: text })));
  flowReturn.hidden = !flow || index === 0;
}
const openPart = index => flow ? flow.choose(index) : showPart(index);
flowButtons.forEach((button, i) => button.addEventListener("click", () => openPart(i)));
flowReturn.addEventListener("click", () => openPart(0));

let story, requested = false, selected = 0;

const views = [...phases.children];
function showPhase(value) {
  views.forEach((button, i) => button.setAttribute("aria-pressed", String(i === value)));
}
views.forEach((button, i) => button.addEventListener("click", () => story.choose(i)));

function selectStep(index) {
  selected = index;
  buttons.forEach((button, i) => button.setAttribute("aria-pressed", String(i === index)));
  [caption.querySelector("h5").textContent, caption.querySelector("p").textContent, how.textContent] = steps[index];
  next.textContent = index === LAST ? "Start again" : "Next →";
  phases.hidden = !story || index !== LAST;
  showPhase(0);
  story?.setStep(index);
}
buttons.forEach((button, i) => button.addEventListener("click", () => selectStep(i)));
next.addEventListener("click", () => selectStep((selected + 1) % steps.length));
async function load() {
  if (!details.open || requested) return;
  requested = true;
  const status = demo.querySelector(".scene-status");
  try {
    const [{ createStory }, { createFlow }, data] = await Promise.all([
      import("./scene.js?v=16"),
      import("./flow.js?v=16"),
      fetch(new URL("./data.json?v=16", import.meta.url)).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }),
    ]);
    story = createStory(demo, data, showPhase);
    selectStep(selected);
    demo.querySelector(".scene-help").hidden = false;
    status.hidden = true;
    flow = createFlow(solution, data, showPart);
    solution.querySelector(".scene-status").hidden = true;
  } catch (error) {
    console.warn("3D view unavailable", error);
    for (const node of [status, solution.querySelector(".scene-status")]) node.textContent = "The 3D view could not load. Select a step below to read through the process.";
  }
}
details.addEventListener("toggle", load);
function openLinked() {
  if (location.hash !== "#circuit-story") return;
  details.open = true;
  requestAnimationFrame(() => demo.scrollIntoView({ block: "start", behavior: "instant" }));
}
window.addEventListener("hashchange", openLinked);
openLinked();
load();
