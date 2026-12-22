const demo = document.querySelector("#neural-system");
const details = demo.closest("details");
const buttons = [...demo.querySelectorAll("[data-step]")];
const caption = demo.querySelector(".flow-caption");
const steps = [
  [caption.querySelector("h5").textContent, caption.querySelector("p").textContent],
  ["Signal source", "Tiny electrical signals from the brain travel through thin wires to the recording boards."],
  ["Four Intan RHD2132 boards · recording", "Four boards, with 32 channels each, turn the brain signals into digital data. Each has its own cable to the controller, for 128 channels in total."],
  ["STM32H747 · on-device decoding", "The chip has two processor cores that share the work. The smaller Cortex-M4 receives the brain signals and exchanges data with the PC. The larger Cortex-M7 processes the data and runs the model that predicts movement."],
  ["Intan RHS2116 · feedback", "The device can also send small pulses back to the brain through this board. The orange cables show the way back."],
  ["Laptop · control panel", "The control app runs here. Open the laptop to read signals, predict movement or send a pulse. This demo uses simulated data."],
];
const HOST = 5;
let viewer;
let requested = false;
let failed = false;
let selected = 0;
// The first choice highlights a module. Choosing it again, or its model, moves closer.
let closer = false;

const stage = demo.querySelector(".neural-stage");
const panel = demo.querySelector(".neural-gui");
const status = demo.querySelector(".system-status");
let gui;
let closing;

// Widen the stage past the text column so both halves have room.
function fitStage() {
  const box = demo.getBoundingClientRect();
  const page = document.documentElement.clientWidth;
  const width = Math.max(box.width, Math.min(page - 32, 1280));
  stage.style.setProperty("--split-width", `${width}px`);
  stage.style.setProperty("--split-shift", `${(page - width) / 2 - box.left}px`);
}

async function openPanel() {
  if (!gui) {
    const { createGui } = await import("./gui.js?v=26");
    gui ??= createGui(demo, () => viewer);
  }
  if (selected !== HOST || !closer || stage.classList.contains("is-split")) return;
  clearTimeout(closing);
  fitStage();
  panel.hidden = status.hidden = false;
  panel.offsetWidth; // Start the transition from the closed layout.
  stage.classList.add("is-split");
  gui.open();
  viewer?.openSystem();
  setTimeout(() => {
    if (stage.classList.contains("is-split")) stage.scrollIntoView({ block: "nearest" });
  }, 700);
}

function closePanel() {
  if (!stage.classList.contains("is-split")) return;
  stage.classList.remove("is-split");
  gui.close();
  status.hidden = true;
  closing = setTimeout(() => { panel.hidden = true; }, 650);
}
window.addEventListener("resize", () => { if (stage.classList.contains("is-split")) fitStage(); });

function selectStep(index, near = false) {
  selected = index;
  closer = near;
  buttons.forEach((button, i) => button.setAttribute("aria-pressed", String(i === index)));
  caption.querySelector("h5").textContent = steps[index][0];
  caption.querySelector("p").textContent = steps[index][1];
  if (index !== HOST || !near) closePanel();
  if (near) viewer?.inspect(index - 1);
  else viewer?.setStep(index);
  if (index === HOST && near && failed) openPanel();
}

// The parts stay folded behind the arrow. A selected part remains visible.
const toggle = demo.querySelector(".steps-toggle");
toggle.addEventListener("click", () => {
  const folded = toggle.parentElement.classList.toggle("is-folded");
  toggle.setAttribute("aria-expanded", String(!folded));
});

buttons.forEach((button, i) => button.addEventListener("click", () => selectStep(i, i > 0 && i === selected)));

async function onToggle() {
  if (!details.open || requested) return;
  requested = true;
  const loading = demo.querySelector(".scene-status");
  try {
    const { createViewer } = await import("./scene.js?v=26");
    viewer = createViewer(demo, node => selectStep(node + 1, node >= 0), openPanel);
    if (closer) viewer.inspect(selected - 1);
    else viewer.setStep(selected);
    demo.querySelector(".scene-toolbar").hidden = false;
    loading.hidden = true;
  } catch (error) {
    failed = true;
    console.warn("3D view unavailable", error);
    if (selected === HOST) openPanel();
    loading.textContent = "The 3D view needs WebGL. Select a stage below to explore the signal path.";
  }
}
details.addEventListener("toggle", onToggle);
function openLinkedDemo() {
  if (location.hash !== "#neural-system") return;
  details.open = true;
  requestAnimationFrame(() => demo.scrollIntoView({ block: "start", behavior: "instant" }));
}
window.addEventListener("hashchange", openLinkedDemo);
openLinkedDemo();
onToggle();
