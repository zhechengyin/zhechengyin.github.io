import * as T from "../neural-interface/vendor/three.module.min.js";
import { onTheme } from "../theme.js?v=1";
import { vec, mesh, roundedPlate, makeCircuit, CIRCUITS } from "./scene.js?v=15";

const { clamp, lerp, smoothstep } = T.MathUtils;
const GREEN = 0x2f7a52, AMBER = 0xd9861f, PAPER = 0xe6eef6, SHEET = 0xfbfaf5, METAL = 0x3b5a49, INK = 0x2f4a3b;
const START = -5.3, GATE = -2.3, CHECK = 1.3, END = 3.7, GAP = 1.1, SPEED = 2.8, TRAY = 5.1, AGENT = 8.3, OUT = 11.7;
const VIEWS = [
  { x: -.1, y: .35, span: [6.6, 2.4], azimuth: -.12, elevation: .78 },
  { x: GATE, y: 1.35, span: [4.6, 2.1], azimuth: -.1, elevation: .34 },
  { x: CHECK, y: 1.25, span: [4.8, 2.1], azimuth: -.1, elevation: .46 },
  { x: 8.4, y: .75, span: [5.3, 2.3], azimuth: -.14, elevation: .5 },
];

export function createFlow(demo, data, onView) {
  const stage = demo.querySelector(".story-stage"), details = demo.closest("details");
  const renderer = new T.WebGLRenderer({ antialias: true, powerPreference: "low-power" });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
  const canvas = renderer.domElement;
  canvas.tabIndex = 0; canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", "Rotatable 3D production line that turns random circuits into a training set for an AI agent. Use the buttons below to look inside each checkpoint.");
  stage.prepend(canvas);
  const scene = new T.Scene(); scene.background = new T.Color(0xf3f3f3);
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, .1, 80);
  const sun = new T.DirectionalLight(0xfff4dc, 2.2);
  sun.position.set(-1, 11, 6); sun.target.position.set(3, 0, 0); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 6, bottom: -6, near: 1, far: 30 });
  sun.shadow.normalBias = .02; sun.shadow.radius = 4;
  scene.add(new T.HemisphereLight(0xffffff, 0xa3ad98, 2), sun, sun.target);
  const grid = new T.GridHelper(60, 120, 0xcccccc, 0xdadada);
  grid.material.transparent = true; grid.material.opacity = .6; grid.position.y = -.01; scene.add(grid);
  const ground = new T.Mesh(new T.PlaneGeometry(60, 50), new T.ShadowMaterial({ color: 0x2b3a27, opacity: .16, depthWrite: false }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  onTheme(dark => {
    scene.background.set(dark ? 0x171717 : 0xf3f3f3);
    grid.material.color.set(dark ? 0x363636 : 0xffffff);
    ground.material.color.set(dark ? 0x000000 : 0x2b3a27); ground.material.opacity = dark ? .42 : .16;
  });

  const sets = [[0, 3], [1], [2]].map(views => {
    const entry = { group: new T.Group(), views, shown: views.includes(0) ? 1 : 0 };
    entry.group.visible = entry.shown > 0; scene.add(entry.group);
    return entry;
  });
  const [line, gateSet, checkSet] = sets.map(entry => entry.group);
  gateSet.position.x = GATE; checkSet.position.x = CHECK;

  const tags = [];
  function tag(views, text, point, style = "", go) {
    const node = document.createElement("span");
    node.className = `story-tag ${style}`; node.textContent = text; node.hidden = true; node.setAttribute("aria-hidden", "true");
    if (go !== undefined) { node.classList.add("is-link"); node.addEventListener("click", () => choose(go)); }
    stage.append(node);
    const entry = { node, views, point, show: true }; tags.push(entry);
    return entry;
  }
  const say = (entry, text, style) => { entry.node.textContent = text; if (style !== undefined) entry.node.className = `story-tag is-large ${style}`; };
  const show = (item, on, rate) => { item.userData.local += ((on ? 1 : 0) - item.userData.local) * rate; };
  const thin = points => points.filter((p, i, all) => !i || p.distanceTo(all[i - 1]) > .012);
  const tube = (parent, points, color, radius) => mesh(parent, new T.TubeGeometry(new T.CatmullRomCurve3(thin(points)), 80, radius, 6), color, 0, 0, 0, { lit: false });

  // ---- The line: a machine, a belt, two gates, a tray and the agent.
  mesh(line, new T.BoxGeometry(END - START + .5, .16, 1.25), 0x5c7466, (START + END) / 2, .1, 0);
  const slats = Array.from({ length: 24 }, () => mesh(line, new T.BoxGeometry(.03, .012, 1.1), 0x86998d, 0, .186, 0));
  mesh(line, new T.BoxGeometry(1.25, 1.15, 1.6), METAL, START - .1, .58, 0);
  mesh(line, new T.BoxGeometry(.04, .42, 1.15), 0x16241c, START + .53, .42, 0);
  const arches = [GATE, CHECK].map((x, i) => {
    const group = new T.Group(); group.position.x = x; group.userData.view = i + 1; line.add(group);
    for (const z of [-.72, .72]) mesh(group, new T.BoxGeometry(.18, 1.05, .1), METAL, 0, .52, z);
    mesh(group, new T.BoxGeometry(.18, .14, 1.54), METAL, 0, 1.09, 0);
    // A generous invisible target makes the slim gate easy to select.
    const hit = new T.Mesh(new T.BoxGeometry(1.1, 1.4, 1.8), new T.MeshBasicMaterial({ visible: false })); hit.position.y = .7; group.add(hit);
    return group;
  });
  const beam = mesh(line, new T.PlaneGeometry(1.1, .8).rotateY(Math.PI / 2), 0x5fd39a, CHECK, .62, 0, { lit: false, opacity: .4, side: T.DoubleSide, depthWrite: false });
  mesh(line, roundedPlate(1.35, 1.35), PAPER, TRAY, 0, 0);

  const agent = new T.Group(); agent.position.x = AGENT; agent.userData.view = 3; line.add(agent);
  const shell = mesh(agent, new T.BoxGeometry(2.3, 1.75, 1.9), 0x15191b, 0, .9, 0, { roughness: .28, metalness: .35 });
  const lid = mesh(agent, new T.BoxGeometry(2.36, .05, 1.96), 0x2b3235, 0, 1.79, 0, { roughness: .3, metalness: .5 });
  for (const side of [-1, 1]) mesh(agent, new T.BoxGeometry(.05, 1.15, 1.5), 0x000000, side * 1.14, .72, 0, { lit: false });
  // A black box would vanish on the dark stage.
  onTheme(dark => { shell.material.color.set(dark ? 0x3a4144 : 0x15191b); lid.material.color.set(dark ? 0x596265 : 0x2b3235); });
  const glow = mesh(agent, new T.BoxGeometry(1.5, .035, .02), 0x7fe0b4, 0, .42, .96, { lit: false });

  tag([0], "Make circuits", vec(START - .1, 0, 1.35));
  tag([0], "Keep what’s different", vec(GATE, 0, 1.35), "is-lower", 1);
  tag([0], "Quick check", vec(CHECK, 0, 1.35), "", 2);
  tag([0], "Training set", vec(TRAY, 0, 1.35));
  const ready = tag([0], "", vec(TRAY, .9, 0), "is-large is-good");
  tag([3], "RL agent", vec(AGENT, 2.25, 0), "is-large is-dark");
  const input = tag([3], "", vec(TRAY, 1.95, 0), "is-large"), output = tag([3], "The circuit", vec(OUT, 1.05, 0), "is-large is-good");

  // A new measured curve goes into the agent and a circuit comes out.
  const question = new T.Group(); line.add(question);
  mesh(question, new T.PlaneGeometry(1.9, 1.3), SHEET, 0, .8, 0, { lit: false, side: T.DoubleSide });
  tube(question, data.measured.map(([x, y]) => vec((x - .5) * 1.5, .35 + y * .85, .03)), INK, .022);
  const answer = makeCircuit(CIRCUITS[1]); answer.group.position.x = -answer.width * .35; answer.group.scale.setScalar(.7); answer.group.position.y = .05;
  const reply = new T.Group(); line.add(reply); reply.add(answer.group); mesh(reply, roundedPlate(2.7, 1.3), PAPER, 0, 0, 0);

  // Each card carries a real curve and its circuit's parts. The amber part does nothing.
  const shapes = data.cards.map(flat => Array.from({ length: flat.length / 2 }, (_, k) => [flat[k * 2] / 100, flat[k * 2 + 1] / 100]));
  const apart = (a, b) => a.reduce((sum, p, k) => sum + Math.hypot(p[0] - b[k][0], p[1] - b[k][1]), 0) / a.length;
  const plate = new T.BoxGeometry(.9, .06, .9), bead = new T.CapsuleGeometry(.045, .09, 4, 12).rotateZ(Math.PI / 2);
  function makeCard(n) {
    const group = new T.Group(), shape = shapes[data.line[n]];
    const base = mesh(group, plate, PAPER);
    const ink = tube(group, shape.map(([x, y]) => vec((x - .5) * .66, .045, .14 - y * .46)), INK, .016);
    const parts = [-.24, 0, .24].map((x, i) => mesh(group, bead, i === 2 ? AMBER : 0x5f9186, x, .06, .31));
    line.add(group);
    return { group, base, ink, spare: parts[2], shape, x: START, state: "belt", judged: false, checked: false, time: 0, since: 0, tint: 0 };
  }
  function discard(card) {
    line.remove(card.group);
    [card.ink.geometry, ...card.group.children.map(o => o.material)].forEach(o => o.dispose());
  }
  let cards = [], kept = [], made = 0, done = 0, belt = 0, finished = false, ask = 0;
  const white = new T.Color(PAPER), green = new T.Color(0x3f8f63), ink = new T.Color(INK), pale = new T.Color(0xffffff);
  function restartLine() { cards.forEach(discard); cards = []; kept = []; made = done = ask = 0; finished = false; }

  function runLine(dt) {
    const queue = cards.filter(card => card.state === "belt"), back = queue.at(-1);
    if (made < data.line.length && (!back || back.x > START + GAP)) { const card = makeCard(made++); cards.push(card); queue.push(card); }
    let ahead = Infinity, moved = false, checking = null;
    for (const card of queue) {
      const was = card.x;
      card.x = Math.min(card.x + SPEED * dt, Math.max(was, ahead - GAP), card.checked ? Infinity : CHECK);
      moved ||= card.x > was;
      if (!card.judged && card.x >= GATE) {
        card.judged = true;
        // Keep a curve only if it differs enough from every curve kept so far.
        if (kept.some(shape => apart(shape, card.shape) < .1)) { card.state = "drop"; continue; }
        kept.push(card.shape); card.chosen = true;
      }
      if (!card.checked && card.x >= CHECK) { card.time += dt; checking = card; if (card.time >= .4) card.checked = true; }
      if (card.x >= END) { card.state = "stack"; card.slot = done++; card.from = card.group.position.clone(); continue; }
      ahead = card.x;
    }
    if (moved) belt = (belt + SPEED * dt) % .42;
    for (const card of cards) {
      const { group } = card;
      card.tint = clamp(card.tint + (card.chosen ? dt * 4 : 0), 0, 1);
      card.base.material.color.lerpColors(white, green, card.tint);
      card.ink.material.color.lerpColors(ink, pale, card.tint);
      if (card.checked) {
        card.since += dt;
        const t = clamp(card.since / .7, 0, 1);
        card.spare.position.y = .06 + t * 1.1; card.spare.userData.local = 1 - t;
      }
      if (card.state === "belt") group.position.set(card.x, .225, 0);
      else if (card.state === "drop") {
        card.since += dt;
        const t = clamp(card.since / .8, 0, 1);
        group.position.set(card.x + t * .3, .225 - t * t * .17, t * 1.5);
        group.children.forEach(o => { o.userData.local = 1 - smoothstep(t, .45, 1); });
      } else {
        card.land = Math.min(1, (card.land ?? 0) + dt / .45);
        group.position.set(lerp(card.from.x, TRAY, card.land), lerp(.225, .1 + card.slot * .075, card.land) + Math.sin(card.land * Math.PI) * .35, 0);
        group.rotation.y = card.land * Math.sin(card.slot * 2.7) * .09;
      }
    }
    beam.userData.local = checking ? 1 : 0;
    if (checking) beam.position.x = CHECK - .42 + .84 * checking.time / .4;
    slats.forEach((slat, i) => { slat.position.x = START + .6 + i * .42 + belt; slat.userData.local = slat.position.x < END + .2 ? 1 : 0; });
    say(ready, `${done} ready`);
    finished = made === data.line.length && cards.every(card => (card.state === "stack" && card.land === 1) || (card.state === "drop" && card.since >= .8));
  }

  function runAgent() {
    // The training set goes in first, then one new curve, and a circuit comes back.
    cards.filter(card => card.state === "stack").forEach(card => {
      const t = smoothstep(ask, .9 + (done - card.slot) * .18, 1.7 + (done - card.slot) * .18);
      card.group.position.set(lerp(TRAY, AGENT, t), .1 + card.slot * .075 + Math.sin(Math.min(1, t * 1.6) * Math.PI / 2) * .5, 0);
      card.group.children.forEach(o => { if (o !== card.spare) o.userData.local = t < .97 ? 1 : 0; });
    });
    const goes = smoothstep(ask, 4.2, 5.4), comes = smoothstep(ask, 6.6, 7.9), appears = smoothstep(ask, 2.9, 3.4);
    question.position.set(lerp(TRAY - .1, AGENT, goes), 0, 0);
    question.scale.setScalar(Math.max(.001, appears * (goes > .97 ? 0 : 1)));
    reply.position.set(lerp(AGENT, OUT, comes), .12 * (1 - comes), 0);
    reply.scale.setScalar(comes > .02 ? 1 : .001);
    const busy = (ask > 1.2 && ask < 2.8) || (ask > 4.9 && ask < 6.9);
    glow.userData.local = busy ? .65 + .35 * Math.sin(ask * 9) : ask > 7 ? 1 : .3;
    say(input, ask < 2.8 ? "Training set" : "A new curve"); input.show = ask < 1.6 || (ask > 3.2 && goes < .15);
    output.show = comes > .95;
  }

  // ---- Inside the first gate: compare point by point, then map the spread.
  function sheet(parent, x, w, h) {
    const group = new T.Group(); group.position.x = x; parent.add(group);
    mesh(group, new T.PlaneGeometry(w, h), SHEET, 0, h / 2 + .1, 0, { lit: false, side: T.DoubleSide });
    return { group, at: ([a, b], z = .04) => vec((a - .5) * w * .78, .1 + h * (.15 + b * .68), z) };
  }
  const compare = sheet(gateSet, -2.1, 3.7, 2.5);
  const keptShape = shapes[data.gate.kept];
  tube(compare.group, keptShape.map(p => compare.at(p)), GREEN, .034);
  const rivals = [data.gate.same, data.gate.other].map(id => {
    const items = [tube(compare.group, shapes[id].map(p => compare.at(p, .06)), AMBER, .024)];
    for (let k = 1; k < keptShape.length; k += 3) {
      const a = compare.at(keptShape[k], .08), b = compare.at(shapes[id][k], .08);
      for (const p of [a, b]) items.push(mesh(compare.group, new T.SphereGeometry(.045, 10, 8), INK, p.x, p.y, p.z, { lit: false }));
      if (a.distanceTo(b) > .02) items.push(mesh(compare.group, new T.TubeGeometry(new T.LineCurve3(a, b), 1, .012, 5), INK, 0, 0, 0, { lit: false }));
    }
    items.forEach(item => { item.userData.local = 0; });
    return items;
  });
  const verdict = tag([1], "", vec(GATE - 2.1, 2.95, 0), "is-large");
  const spread = sheet(gateSet, 2.1, 3.7, 2.5), picked = new Set(data.map.picks);
  const dots = data.map.pca.map((_, i) => mesh(spread.group, new T.SphereGeometry(picked.has(i) ? .06 : .03, 8, 6), picked.has(i) ? GREEN : 0xa9bbae, 0, 0, 0, { lit: false }));
  const mapName = tag([1], "", vec(GATE + 2.1, 2.95, 0), "is-large");
  function runGate(t, rate) {
    const other = t % 7 > 3.2 ? 1 : 0;
    rivals.forEach((items, i) => items.forEach(item => show(item, i === other, rate)));
    say(verdict, other ? "Big gap: keep it" : "Small gap: seen before", other ? "is-good" : "is-weak");
    const mix = smoothstep(t % 10, 4, 5.2) * (1 - smoothstep(t % 10, 9, 10));
    dots.forEach((dot, i) => {
      const a = data.map.pca[i], b = data.map.umap[i], p = spread.at([lerp(a[0], b[0], mix), lerp(a[1], b[1], mix)], picked.has(i) ? .09 : .05);
      dot.position.copy(p);
    });
    say(mapName, mix > .5 ? "Spread seen with UMAP" : "Spread seen with PCA");
  }

  // ---- Inside the second gate: nudge each part and see whether the curve moves.
  const tested = makeCircuit(CIRCUITS[1]); tested.group.position.set(-4.1, .05, .3); tested.group.scale.setScalar(1.05); checkSet.add(tested.group);
  mesh(checkSet, roundedPlate(4.4, 2), PAPER, -2.25, 0, .3);
  const weak = [...tested.parts.filter(p => p.top === 2).flatMap(p => p.group.children), ...tested.wires.filter(w => w.top === 2).map(w => w.item)];
  const [from, to] = tested.spans[2];
  const bridge = mesh(tested.group, new T.CylinderGeometry(.024, .024, to - from, 10).rotateZ(Math.PI / 2), 0x8f7a55, (from + to) / 2, .2, 0); bridge.userData.local = 0;
  const probe = sheet(checkSet, 2.3, 3.9, 2.5);
  tube(probe.group, data.before.map(p => probe.at(p)), GREEN, .036);
  const moved = data.nudge.map(points => { const item = tube(probe.group, points.map(p => probe.at(p, .075)), AMBER, .018); item.userData.local = 0; return item; });
  const finding = tag([2], "", vec(CHECK + 2.3, 2.95, 0), "is-large"), nudge = tag([2], "Nudge this part", vec(0, 0, 0), "is-large"), spot = new T.Vector3();
  function runCheck(t, rate) {
    const beat = 1.7, now = t % (beat * 5 + 3.6), i = Math.floor(now / beat), trimmed = i > 4, push = Math.sin(Math.min(1, now % beat / 1.2) * Math.PI);
    tested.parts.forEach((part, k) => { part.group.position.y = .2 + (k === i ? push * .32 : 0); });
    moved.forEach((item, k) => show(item, k === i && push > .25, rate * 1.6));
    weak.forEach(item => show(item, !trimmed, rate)); show(bridge, trimmed, rate);
    nudge.show = !trimmed;
    if (!trimmed) { tested.parts[i].group.getWorldPosition(spot); nudge.point.set(spot.x, spot.y + .62, spot.z); }
    if (trimmed) say(finding, "Removed. Same curve, fewer parts", "is-good");
    else say(finding, i < 3 ? "The curve moves: keep" : "Nothing moves: remove", i < 3 ? "" : "is-weak");
  }

  // ---- Camera, loop and input.
  const eye = { x: VIEWS[0].x, y: VIEWS[0].y, span: [...VIEWS[0].span], azimuth: VIEWS[0].azimuth, elevation: VIEWS[0].elevation };
  const reduced = matchMedia("(prefers-reduced-motion: reduce)"), center = new T.Vector3();
  let view = 0, clock = 0, rest = 0, flight = null, frame = 0, last = 0, visible = false;
  function choose(next) {
    if (next === 0 && (finished || view === 3)) restartLine();
    if (next === 3) { for (let i = 0; i < 3000 && !finished; i++) runLine(1 / 60); ask = 0; }
    view = next; clock = rest = 0;
    const to = { ...VIEWS[view] };
    // On small screens leave room for the Return button above the labels.
    if (view && stage.clientWidth < 560) to.y += .65;
    const spin = Math.atan2(Math.sin(to.azimuth - eye.azimuth), Math.cos(to.azimuth - eye.azimuth));
    flight = { from: { ...eye, span: [...eye.span] }, to: { ...to, azimuth: eye.azimuth + spin }, t: 0 };
    hover(null); onView(view); wake();
  }
  function step(dt) {
    clock += dt;
    if (view === 0) {
      runLine(dt); runAgentIdle();
      if (finished) { rest += dt; if (rest > .9) choose(3); }
    } else if (view === 3) { ask = Math.min(9, ask + dt); runAgent(); }
    const rate = reduced.matches ? 1 : 1 - Math.exp(-9 * dt);
    if (view === 1) runGate(clock, rate);
    if (view === 2) runCheck(Math.max(0, clock - 1), rate);
    if (flight) {
      flight.t = reduced.matches ? 1 : Math.min(1, flight.t + dt / 1.4);
      const { from: a, to: b, t } = flight, e = t * t * t * (t * (t * 6 - 15) + 10);
      for (const key of ["x", "y", "azimuth", "elevation"]) eye[key] = lerp(a[key], b[key], e);
      eye.span = a.span.map((v, i) => v * (b.span[i] / v) ** e);
      if (t === 1) flight = null;
    }
    for (const entry of sets) {
      const wanted = entry.views.includes(view);
      // Zoom towards the gate first, then open it up.
      const hold = wanted && flight && entry.shown === 0 && flight.t < .4;
      if (!hold) entry.shown = reduced.matches ? Number(wanted) : clamp(entry.shown + (wanted ? dt / .5 : -dt / .7), 0, 1);
    }
  }
  function runAgentIdle() { question.scale.setScalar(.001); reply.scale.setScalar(.001); glow.userData.local = .3; }
  function draw() {
    for (const { group, shown } of sets) {
      group.visible = shown > 0;
      if (group.visible) group.traverse(o => {
        if (!o.userData.base) return;
        o.material.opacity = o.userData.base * o.userData.local * shown;
        o.visible = o.material.opacity > .01; o.castShadow = o.material.opacity > .5 && o.material.isMeshStandardMaterial;
      });
    }
    const w = stage.clientWidth, h = stage.clientHeight, aspect = w / Math.max(1, h), half = Math.max(eye.span[1], eye.span[0] / aspect);
    Object.assign(camera, { left: -half * aspect, right: half * aspect, top: half, bottom: -half });
    const c = Math.cos(eye.elevation); center.set(eye.x, eye.y, .2);
    camera.position.set(Math.sin(eye.azimuth) * c, Math.sin(eye.elevation), Math.cos(eye.azimuth) * c).multiplyScalar(25).add(center);
    camera.lookAt(center); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    for (const { node, views, point, show: on } of tags) {
      node.hidden = !on || !views.includes(view) || Boolean(flight && flight.t < .75);
      if (node.hidden) continue;
      spot.copy(point).project(camera);
      node.style.transform = `translate(${((spot.x + 1) / 2 * w).toFixed(1)}px,${((1 - spot.y) / 2 * h).toFixed(1)}px) translate(-50%,-50%)`;
    }
    renderer.render(scene, camera);
  }
  function render(time) {
    frame = 0;
    if (!visible || document.hidden || !details.open) { last = 0; return; }
    const dt = last ? Math.min(time - last, 100) / 1000 : 1 / 60;
    last = time;
    // Fixed small steps keep the queue orderly at any frame rate.
    for (let left = dt; left > 1e-4; left -= 1 / 60) step(Math.min(left, 1 / 60));
    draw();
    if (view === 3 && ask >= 9 && !flight) last = 0; else wake();
  }
  function wake() { if (!frame) frame = requestAnimationFrame(render); }
  document.addEventListener("themechange", wake);

  let lit = null;
  function hover(group) {
    if (group === lit) return;
    for (const [item, color] of [[lit, METAL], [group, 0x5fa37f]]) item?.children.forEach(o => { if (o.userData.base) o.material.color.set(color); });
    lit = group; canvas.style.cursor = group ? "pointer" : ""; wake();
  }
  const ray = new T.Raycaster();
  function pick(e) {
    if (view !== 0 || flight) return null;
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(new T.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), camera);
    return ray.intersectObjects(arches, true)[0]?.object.parent ?? null;
  }
  function rotate(dx, dy) {
    for (const v of flight ? [eye, flight.from, flight.to] : [eye]) { v.azimuth -= dx * .008; v.elevation = clamp(v.elevation + dy * .007, .12, 1.45); }
    draw(); wake();
  }
  let drag = null;
  canvas.addEventListener("pointerdown", e => { if (e.isPrimary && e.button === 0) { drag = { id: e.pointerId, x: e.clientX, y: e.clientY, far: 0 }; canvas.setPointerCapture(e.pointerId); } });
  canvas.addEventListener("pointermove", e => {
    if (!drag) { if (e.pointerType !== "touch") hover(pick(e)); return; }
    if (drag.id !== e.pointerId) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag.far += Math.hypot(dx, dy); drag.x = e.clientX; drag.y = e.clientY;
    if (drag.far > 5) rotate(dx, dy);
  });
  canvas.addEventListener("pointerup", e => { const tap = drag && drag.far <= 5; drag = null; const gate = tap && pick(e); if (gate) choose(gate.userData.view); });
  for (const name of ["pointercancel", "lostpointercapture"]) canvas.addEventListener(name, () => { drag = null; });
  canvas.addEventListener("pointerleave", () => hover(null));
  canvas.addEventListener("keydown", e => {
    const by = { ArrowLeft: [18, 0], ArrowRight: [-18, 0], ArrowUp: [0, 12], ArrowDown: [0, -12] }[e.key];
    if (by) { e.preventDefault(); rotate(...by); }
  });
  demo.addEventListener("keydown", e => { if (e.key === "Escape" && view) { e.preventDefault(); choose(0); } });

  new ResizeObserver(() => {
    if (!stage.clientWidth || !stage.clientHeight) return;
    renderer.setSize(stage.clientWidth, stage.clientHeight, false);
    stage.classList.toggle("is-narrow", stage.clientWidth < 560);
    draw(); wake();
  }).observe(stage);
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; wake(); }, { threshold: .35 }).observe(stage);
  document.addEventListener("visibilitychange", wake);
  details.addEventListener("toggle", wake);
  runLine(1 / 60); runAgentIdle(); onView(0);
  return { choose };
}
