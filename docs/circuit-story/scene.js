import * as T from "../neural-interface/vendor/three.module.min.js";
import { onTheme } from "../theme.js?v=1";

export const vec = (x, y, z) => new T.Vector3(x, y, z);
const { clamp, lerp, smoothstep } = T.MathUtils;
const INK = 0x2f4a3b, GREEN = 0x2f7a52, AMBER = 0xc9761f, WIRE = 0x8f7a55, PAPER = 0xfbfaf5;

// A circuit is a list in series; a nested list holds branches in parallel.
export const CIRCUITS = [1, 2, 3].map(loops => ["R", ...Array.from({ length: loops }, () => [["P"], ["R"]])]);

// Every mesh owns its material so it can fade on its own: opacity = base × act × local.
export function mesh(parent, geometry, color, x = 0, y = 0, z = 0, options = {}) {
  const { opacity = 1, lit = true, ...rest } = options;
  const Kind = lit ? T.MeshStandardMaterial : T.MeshBasicMaterial;
  const item = new T.Mesh(geometry, new Kind({ color, transparent: true, ...(lit && { roughness: .6 }), ...rest }));
  item.position.set(x, y, z);
  item.userData = { base: opacity, local: 1 };
  item.castShadow = item.receiveShadow = lit;
  parent.add(item);
  return item;
}

function line(parent, points, color, opacity) {
  const item = new T.Line(new T.BufferGeometry().setFromPoints(points), new T.LineBasicMaterial({ color, transparent: true, depthWrite: false }));
  item.userData = { base: opacity, local: 1 };
  parent.add(item);
  return item;
}

function tube(parent, points, color, radius, options) {
  return mesh(parent, new T.TubeGeometry(new T.CatmullRomCurve3(points), points.length * 3, radius, 6), color, 0, 0, 0, options);
}

const bodies = {
  resistor: new T.CapsuleGeometry(.125, .3, 6, 20).rotateZ(Math.PI / 2),
  band: new T.CylinderGeometry(.128, .128, .045, 20).rotateZ(Math.PI / 2),
  plate: new T.BoxGeometry(.05, .36, .36),
};

export function makeCircuit(tree) {
  const group = new T.Group(), parts = [], wires = [], HEIGHT = .2;
  let top = 0;
  const wire = (ax, az, bx, bz) => {
    const long = Math.hypot(bx - ax, bz - az);
    if (long < .001) return;
    const item = mesh(group, new T.CylinderGeometry(.024, .024, long + .04, 10), WIRE, (ax + bx) / 2, HEIGHT, (az + bz) / 2, { metalness: .4, roughness: .4 });
    if (Math.abs(bx - ax) > Math.abs(bz - az)) item.rotation.z = Math.PI / 2; else item.rotation.x = Math.PI / 2;
    wires.push({ item, top });
    return item;
  };
  const depth = item => typeof item === "string" ? 1 : item.reduce((sum, branch) => sum + Math.max(...branch.map(depth)), 0);
  const width = item => typeof item === "string" ? .95 : Math.max(...item.map(branch => branch.reduce((sum, child) => sum + width(child), 0))) + .3;
  function place(item, x, z) {
    const w = width(item);
    if (typeof item === "string") {
      const part = new T.Group();
      part.position.set(x + w / 2, HEIGHT, z);
      if (item[0] === "R") {
        mesh(part, bodies.resistor, 0xe0cfa6);
        [0x7a4a2a, 0x31473a, 0xc58b2d].forEach((color, i) => mesh(part, bodies.band, color, -.1 + i * .1));
        wire(x, z, x + .22, z); wire(x + w - .22, z, x + w, z);
      } else {
        for (const side of [-1, 1]) mesh(part, bodies.plate, 0x5f9186, side * .07, 0, 0, { metalness: .25, roughness: .35 });
        wire(x, z, x + w / 2 - .08, z); wire(x + w / 2 + .08, z, x + w, z);
      }
      group.add(part);
      parts.push({ name: item, group: part, top });
      return;
    }
    const rows = [];
    let at = -depth(item) / 2;
    for (const branch of item) {
      const deep = Math.max(...branch.map(depth));
      const bz = z + (at + deep / 2) * .56; at += deep;
      rows.push(bz);
      let bx = x + .15;
      for (const child of branch) { place(child, bx, bz); bx += width(child); }
      wire(bx, bz, x + w - .15, bz);
    }
    for (const bx of [x + .15, x + w - .15]) wire(bx, Math.min(...rows, z), bx, Math.max(...rows, z));
    wire(x, z, x + .15, z); wire(x + w - .15, z, x + w, z);
  }
  let x = 0;
  const spans = [];
  for (const item of tree) { spans.push([x, x + width(item)]); place(item, x, 0); x += width(item); top++; }
  for (const end of [0, x]) mesh(group, new T.SphereGeometry(.06, 16, 12), INK, end, HEIGHT, 0);
  return { group, parts, wires, spans, width: x };
}

export function roundedPlate(w, d) {
  const shape = new T.Shape(), r = .12, x = -w / 2, y = -d / 2;
  shape.moveTo(x + r, y).lineTo(x + w - r, y).quadraticCurveTo(x + w, y, x + w, y + r).lineTo(x + w, y + d - r)
    .quadraticCurveTo(x + w, y + d, x + w - r, y + d).lineTo(x + r, y + d).quadraticCurveTo(x, y + d, x, y + d - r)
    .lineTo(x, y + r).quadraticCurveTo(x, y, x + r, y);
  return new T.ExtrudeGeometry(shape, { depth: .05, bevelEnabled: false }).rotateX(-Math.PI / 2);
}

export function createStory(demo, data, onPhase) {
  const stage = demo.querySelector(".story-stage");
  const renderer = new T.WebGLRenderer({ antialias: true, powerPreference: "low-power" });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
  const canvas = renderer.domElement;
  canvas.tabIndex = 0;
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", "Rotatable 3D illustration of the current step. Use arrow keys to rotate.");
  stage.prepend(canvas);
  const scene = new T.Scene(); scene.background = new T.Color(0xf3f3f3);
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, .1, 80);
  const sun = new T.DirectionalLight(0xfff4dc, 2.2);
  sun.position.set(-5, 11, 6); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 7, bottom: -7, near: 1, far: 30 });
  sun.shadow.normalBias = .02; sun.shadow.radius = 4;
  scene.add(new T.HemisphereLight(0xffffff, 0xa3ad98, 2), sun);
  const grid = new T.GridHelper(48, 96, 0xcccccc, 0xdadada);
  grid.material.transparent = true; grid.material.opacity = .6; grid.position.y = -.01; scene.add(grid);
  const ground = new T.Mesh(new T.PlaneGeometry(50, 50), new T.ShadowMaterial({ color: 0x2b3a27, opacity: .16, depthWrite: false }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  onTheme(dark => {
    scene.background.set(dark ? 0x171717 : 0xf3f3f3);
    grid.material.color.set(dark ? 0x363636 : 0xffffff);
    ground.material.color.set(dark ? 0x000000 : 0x2b3a27); ground.material.opacity = dark ? .42 : .16;
  });

  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const acts = [], tags = [];
  const shade = new T.Color();
  let step = 0, clock = 0, last = 0, frame = 0, visible = false;

  function act(steps) { const group = new T.Group(); group.visible = false; scene.add(group); const entry = { group, steps, shown: 0 }; acts.push(entry); return entry; }
  function tag(steps, text, point, style = "", when = () => true) {
    const node = document.createElement("span");
    node.className = `story-tag ${style}`; node.textContent = text; node.hidden = true; node.setAttribute("aria-hidden", "true");
    stage.append(node);
    const entry = { node, steps, point, when }; tags.push(entry);
    return entry;
  }

  // An upright sheet with a plot on it. Values run from 0 to 1 on both axes.
  function sheet(parent, w, h) {
    const group = new T.Group(); parent.add(group);
    mesh(group, new T.PlaneGeometry(w, h), PAPER, 0, h / 2 + .1, 0, { lit: false, side: T.DoubleSide });
    const at = ([x, y], z = .03) => vec((x - .5) * w * .8, .1 + h * (.16 + y * .66), z);
    const path = points => points.map(p => at(p, .04)).filter((p, i, all) => !i || p.distanceTo(all[i - 1]) > .015);
    return {
      group,
      dots: points => points.map((p, i) => { const { x, y, z } = at(p); const dot = mesh(group, new T.SphereGeometry(.05, 12, 8), INK, x, y, z, { lit: false }); dot.userData.own = () => clock > .4 + i * .03 || step > 0; return dot; }),
      curve: (points, color, radius = .028) => mesh(group, new T.TubeGeometry(new T.CatmullRomCurve3(path(points)), 90, radius, 6), color, 0, 0, 0, { lit: false }),
    };
  }

  // Steps 1 and 2: one measured curve, then the three circuits that try to explain it.
  const bench = act([0, 1]);
  const verdicts = [["Too simple", "is-weak", AMBER], ["Just right", "is-good", GREEN], ["More than needed", "", 0x7f9684]];
  const columns = CIRCUITS.map((tree, i) => {
    const x = (i - 1) * 4.3, circuit = makeCircuit(tree), plot = sheet(bench.group, 3.7, 2.3);
    circuit.group.scale.setScalar(.78); circuit.group.position.set(x - circuit.width * .39, .05, 1.5); bench.group.add(circuit.group);
    mesh(bench.group, roundedPlate(3.95, 1.35), 0xe6eef6, x, 0, 1.5).castShadow = false;
    plot.dots(data.measured);
    const fit = plot.curve(data.fits[i], verdicts[i][2]);
    fit.userData.own = () => step === 1 && clock > 1.5 + i * .7;
    tag([1], verdicts[i][0], vec(x, 2.75, -.6), `is-large ${verdicts[i][1]}`, () => clock > 1.8 + i * .7);
    return { ...circuit, plot, x };
  });
  tag([0], "The measured curve", vec(0, 2.75, -.6), "is-large");
  tag([0], "Which circuit made it?", vec(0, 0, 2.75), "is-large is-good", () => clock > 3);

  // Step 3: a table of example curves. The most different ones rise, one after another.
  const table = act([2]);
  const ACROSS = 14, PITCH = .82, CARD = .72, LIFT = .55;
  const cards = data.cards.map((flat, i) => {
    const group = new T.Group(), order = data.picks.indexOf(i);
    group.position.set((i % ACROSS - (ACROSS - 1) / 2) * PITCH, 0, (Math.floor(i / ACROSS) - 2.5) * PITCH);
    table.group.add(group);
    const base = mesh(group, new T.BoxGeometry(CARD, .05, CARD), 0xe6eef6, 0, .03, 0);
    const points = Array.from({ length: flat.length / 2 }, (_, k) => vec((flat[k * 2] / 100 - .5) * CARD * .72, .065, (.5 - flat[k * 2 + 1] / 100) * CARD * .66));
    if (order < 0) line(group, points, 0x5f7a69, .75);
    else tube(group, points.filter((p, k) => !k || p.distanceTo(points[k - 1]) > .008), 0x5f7a69, .013, { lit: false });
    return { group, base, ink: group.children[1], order, lift: 0 };
  });
  const riseAt = order => 1.6 + order * .5;
  const tally = tag([2], "", null, "is-good is-pinned", () => clock > 1.4);

  // Step 4: take away the parts that change nothing, and watch the curve stay put.
  const tidy = act([3]);
  const full = makeCircuit(CIRCUITS[1]);
  full.group.position.set(-5.1, .05, .6); full.group.scale.setScalar(1.25); tidy.group.add(full.group);
  mesh(tidy.group, roundedPlate(5.5, 2.2), 0xe6eef6, -2.95, 0, .6).castShadow = false;
  let trimmed = false;
  const spare = item => { item.userData.own = () => !trimmed; item.userData.warn = true; };
  full.parts.filter(p => p.top === 2).forEach(p => p.group.traverse(o => o.isMesh && spare(o)));
  full.wires.filter(w => w.top === 2).forEach(w => spare(w.item));
  const [from, to] = full.spans[2];
  const bridge = mesh(full.group, new T.CylinderGeometry(.024, .024, to - from, 10).rotateZ(Math.PI / 2), WIRE, (from + to) / 2, .2, 0, { metalness: .4 });
  bridge.userData.own = () => trimmed;
  const middle = i => -5.1 + (full.spans[i][0] + full.spans[i][1]) / 2 * 1.25;
  tag([3], "Shapes the curve", vec((middle(0) + middle(1)) / 2, 1.35, .3), "is-large is-good", () => clock > 1.2);
  tag([3], "Does nothing", vec(middle(2), 1.35, .3), "is-large is-weak", () => clock > 1.8 && !trimmed);
  const proof = sheet(tidy.group, 4.4, 2.9); proof.group.position.set(3, 0, 0);
  proof.curve(data.before, GREEN, .05);
  const same = proof.curve(data.after, 0xf0c169, .018); same.position.z = .034; same.userData.own = () => trimmed;
  const result = tag([3], "", vec(3, 3.4, 0), "is-large");

  // Camera, one framing per step.
  const views = [
    { center: vec(0, 1.05, .7), span: [6.9, 2.6], azimuth: -.06, elevation: .5 },
    { center: vec(0, 1.05, .5), span: [6.7, 2.6], azimuth: 0, elevation: .46 },
    { center: vec(0, .2, 0), span: [6.3, 3.3], azimuth: -.18, elevation: .95 },
    { center: vec(-.2, 1.35, .1), span: [5.9, 2.6], azimuth: -.14, elevation: .5 },
  ];
  const eye = { center: views[0].center.clone(), span: [...views[0].span], azimuth: views[0].azimuth, elevation: views[0].elevation };
  let flight = null;
  function flyTo(view) {
    const spin = Math.atan2(Math.sin(view.azimuth - eye.azimuth), Math.cos(view.azimuth - eye.azimuth));
    flight = { from: { ...eye, center: eye.center.clone(), span: [...eye.span] }, to: { ...view, azimuth: eye.azimuth + spin }, t: 0 };
  }
  function moveCamera(dt) {
    if (flight) {
      flight.t = reduced.matches ? 1 : Math.min(1, flight.t + dt / 1.5);
      const { from: a, to: b, t } = flight, e = t * t * t * (t * (t * 6 - 15) + 10);
      eye.center.lerpVectors(a.center, b.center, e);
      eye.span = a.span.map((v, i) => v * (b.span[i] / v) ** e);
      eye.azimuth = lerp(a.azimuth, b.azimuth, e); eye.elevation = lerp(a.elevation, b.elevation, e);
      if (t === 1) flight = null;
    }
    const aspect = stage.clientWidth / Math.max(1, stage.clientHeight), half = Math.max(eye.span[1], eye.span[0] * (aspect < 1.2 ? 1.03 : 1) / aspect);
    Object.assign(camera, { left: -half * aspect, right: half * aspect, top: half, bottom: -half });
    const c = Math.cos(eye.elevation);
    camera.position.set(Math.sin(eye.azimuth) * c, Math.sin(eye.elevation), Math.cos(eye.azimuth) * c).multiplyScalar(25).add(eye.center);
    camera.lookAt(eye.center); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  }

  function animate(dt) {
    const soft = rate => reduced.matches ? 1 : 1 - Math.exp(-rate * dt);
    for (const entry of acts) {
      const wanted = entry.steps.includes(step) ? 1 : 0;
      entry.shown = reduced.matches ? wanted : clamp(entry.shown + (wanted ? dt / .6 : -dt / .4), 0, 1);
      entry.group.visible = entry.shown > 0;
      if (!entry.group.visible) continue;
      entry.group.traverse(item => {
        if (!item.material) return;
        const u = item.userData;
        if (u.own) u.local += ((u.own() ? 1 : 0) - u.local) * soft(6);
        item.material.opacity = u.base * u.local * entry.shown;
        item.visible = item.material.opacity > .01;
      });
    }
    // The three sheets start as one and slide apart to stand behind their circuits.
    if (bench.group.visible) columns.forEach((column, i) => {
      const { group } = column.plot;
      group.position.x += ((step === 0 ? 0 : column.x) - group.position.x) * soft(3.5);
      group.position.z = -.6 - (step === 0 && i !== 1 ? .02 : 0);
      column.parts.forEach((part, k) => {
        const t = reduced.matches || step ? 1 : smoothstep(clock, 1.7 + i * .35 + k * .1, 2.2 + i * .35 + k * .1);
        part.group.position.y = .2 + (1 - t) * 1.2; part.group.scale.setScalar(Math.max(.001, t));
      });
    });
    if (step === 2) {
      cards.forEach(card => {
        const up = card.order >= 0 && clock > riseAt(card.order) ? 1 : 0;
        card.lift += (up - card.lift) * soft(5);
        card.group.position.y = card.lift * LIFT; card.group.scale.setScalar(1 + card.lift * .1);
        card.base.material.color.set(0xe6eef6).lerp(shade.set(0x2f7a52), card.lift);
        card.ink.material.color.set(0x5f7a69).lerp(shade.set(0xffffff), card.lift);
      });
      tally.node.textContent = `${data.picks.filter((_, i) => clock > riseAt(i)).length} picked for variety`;
    }
    if (step === 3) {
      if (!manual) setPhase(clock > 4 ? 1 : 0);
      result.node.textContent = trimmed ? "Same curve, simpler circuit" : "The curve it makes";
    }
  }
  const projected = new T.Vector3();
  function moveTags() {
    const w = stage.clientWidth, h = stage.clientHeight;
    for (const { node, steps, point, when } of tags) {
      const show = steps.includes(step) && !(flight && flight.t < .75) && (reduced.matches || when());
      node.hidden = !(show && when());
      if (node.hidden) continue;
      if (!point) continue;
      projected.copy(point).project(camera);
      node.style.transform = `translate(${((projected.x + 1) / 2 * w).toFixed(1)}px,${((1 - projected.y) / 2 * h).toFixed(1)}px) translate(${node.classList.contains("is-left") ? "0" : "-50%"},-50%)`;
    }
  }

  let manual = false;
  function setPhase(value) {
    if (trimmed === Boolean(value)) return;
    trimmed = Boolean(value); onPhase(value);
  }
  const ends = [5, 6, 8.5, 6.5];
  let quiet = 0;
  function render(time) {
    frame = 0;
    if (!visible || document.hidden || !demo.closest("details").open) { last = 0; return; }
    const dt = last ? Math.min(time - last, 100) / 1000 : 1 / 60;
    last = time; clock += dt;
    if (reduced.matches) clock = Math.max(clock, 20);
    animate(dt); moveCamera(dt); moveTags();
    renderer.render(scene, camera);
    quiet = flight || clock < ends[step] ? 0 : quiet + dt;
    if (quiet < 2.5 && !(reduced.matches && quiet > 0)) wake(); else last = 0;
  }
  function wake() { if (!frame) frame = requestAnimationFrame(render); }
  document.addEventListener("themechange", wake);
  function stir() { quiet = 0; wake(); }

  new ResizeObserver(() => {
    if (!stage.clientWidth || !stage.clientHeight) return;
    renderer.setSize(stage.clientWidth, stage.clientHeight, false);
    stage.classList.toggle("is-narrow", stage.clientWidth < 560);
    moveCamera(0); moveTags(); renderer.render(scene, camera); stir();
  }).observe(stage);
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; stir(); }).observe(stage);
  document.addEventListener("visibilitychange", stir);
  demo.closest("details").addEventListener("toggle", stir);

  function rotate(dx, dy) {
    const all = flight ? [eye, flight.from, flight.to] : [eye];
    for (const v of all) { v.azimuth -= dx * .008; v.elevation = clamp(v.elevation + dy * .007, .08, 1.45); }
    stir();
  }
  let drag = null;
  canvas.addEventListener("pointerdown", e => { if (e.isPrimary && e.button === 0) { drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); } });
  canvas.addEventListener("pointermove", e => { if (drag?.id !== e.pointerId) return; rotate(e.clientX - drag.x, e.clientY - drag.y); drag.x = e.clientX; drag.y = e.clientY; });
  for (const name of ["pointerup", "pointercancel", "lostpointercapture"]) canvas.addEventListener(name, () => { drag = null; });
  canvas.addEventListener("keydown", e => {
    const by = { ArrowLeft: [18, 0], ArrowRight: [-18, 0], ArrowUp: [0, 12], ArrowDown: [0, -12] }[e.key];
    if (by) { e.preventDefault(); rotate(...by); }
  });

  return {
    setStep(index) {
      step = index; clock = 0; manual = false; trimmed = false;
      flyTo(views[index]); stir();
    },
    choose(value) { manual = true; setPhase(value); stir(); },
  };
}
