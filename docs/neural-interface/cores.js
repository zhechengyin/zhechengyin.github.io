import * as T from "./vendor/three.module.min.js";

const vec = (x, y, z) => new T.Vector3(x, y, z);

// A magnifier window onto the STM32: the M4 strip moves data in and out, the M7 computes.
export function makeCores(stage) {
  const svg = "http://www.w3.org/2000/svg";
  const beam = document.createElementNS(svg, "svg");
  beam.classList.add("core-beam"); beam.setAttribute("aria-hidden", "true"); beam.append(document.createElementNS(svg, "polygon"));
  const frame = document.createElement("div");
  frame.className = "core-window"; frame.hidden = true;
  frame.setAttribute("role", "group"); frame.setAttribute("aria-label", "Inside the STM32");
  stage.append(beam, frame);
  // An SVG has no hidden property of its own, so mirror it to the attribute.
  Object.defineProperty(beam, "hidden", { get: () => beam.hasAttribute("hidden"), set: value => beam.toggleAttribute("hidden", value) });
  beam.hidden = true;
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.domElement.setAttribute("aria-hidden", "true"); frame.append(renderer.domElement);
  const scene = new T.Scene(), group = new T.Group(); scene.add(group);
  const key = new T.DirectionalLight(0xfff4dc, 2.2); key.position.set(-3, 6, 4);
  scene.add(new T.HemisphereLight(0xffffff, 0x9aa894, 2), key);
  const solid = (color, options = {}) => new T.MeshStandardMaterial({ color, roughness: .5, metalness: .1, ...options });
  const block = (surface, x, y, z, w, h, d) => {
    const mesh = new T.Mesh(new T.BoxGeometry(w, h, d), surface);
    mesh.position.set(x, y, z); group.add(mesh);
    return mesh;
  };
  const M7Z = -.2, M4Z = .42, TOP = .165;
  block(solid(0x1d2422), 0, .03, 0, 1.9, .06, 1.36);
  block(solid(0xb99a55, { roughness: .4 }), 0, .005, 0, 1.94, .02, 1.4);
  const m7 = solid(0x3f7f5e, { emissive: 0x2f7a52, emissiveIntensity: 0 }), m4 = solid(0xb67a3c, { emissive: 0xb8661c, emissiveIntensity: .1 });
  block(m7, 0, .1, M7Z, 1.7, .1, .74);
  block(m4, 0, .1, M4Z, 1.7, .1, .3);

  function print(text, x, z, size) {
    const canvas = document.createElement("canvas"); canvas.width = canvas.height = 128;
    const c = canvas.getContext("2d");
    c.fillStyle = "#fff"; c.font = "700 76px system-ui, sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(text, 64, 68);
    const map = new T.CanvasTexture(canvas); map.colorSpace = T.SRGBColorSpace;
    const mesh = new T.Mesh(new T.PlaneGeometry(size, size), new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false }));
    mesh.rotation.x = -Math.PI / 2; mesh.position.set(x, TOP - .01, z); group.add(mesh);
  }
  print("M7", -.62, M7Z, .42); print("M4", 0, M4Z, .3);

  // A little network on the M7 lights up layer by layer as the model runs.
  const layers = [[-.17, .02, .21], [-.24, -.08, .08, .24], [0]].map((rows, i) => rows.map(z => vec(-.12 + i * .34, TOP + .012, M7Z + (i ? z : z - .02))));
  const threads = [];
  for (let i = 0; i < 2; i++) for (const a of layers[i]) for (const b of layers[i + 1]) threads.push(a, b);
  group.add(new T.LineSegments(new T.BufferGeometry().setFromPoints(threads), new T.LineBasicMaterial({ color: 0xa8d8bd, transparent: true, opacity: .55 })));
  const neurons = layers.map(points => {
    const surface = new T.MeshBasicMaterial({ color: 0xcfeedd });
    for (const p of points) { const dot = new T.Mesh(new T.SphereGeometry(.034, 14, 10), surface); dot.position.copy(p); group.add(dot); }
    return surface;
  });

  // Samples enter through the M4 and go up to the M7. Results come back and leave for the PC.
  const path = points => new T.CatmullRomCurve3(points.map(([x, z]) => vec(x, TOP + .03, z)), false, "catmullrom", .15);
  const into = path([[-1.45, M4Z], [-.75, M4Z], [-.4, M4Z], [-.36, .2], [-.34, M7Z], [-.14, M7Z]]);
  const out = path([[.58, M7Z], [.68, M7Z], [.7, .2], [.72, M4Z], [.95, M4Z], [1.45, M4Z]]);
  const beads = [[into, 0x8df0ba, 5], [out, 0xffd08a, 3]].flatMap(([curve, color, count]) => Array.from({ length: count }, (_, i) => {
    const mesh = new T.Mesh(new T.SphereGeometry(.036, 14, 10), new T.MeshBasicMaterial({ color })); group.add(mesh);
    return { mesh, curve, offset: i / count };
  }));
  for (const [curve, color] of [[into, 0x4f9a72], [out, 0xb98857]])
    group.add(new T.Mesh(new T.TubeGeometry(curve, 60, .009, 6), new T.MeshBasicMaterial({ color })));

  const camera = new T.OrthographicCamera(-1, 1, 1, -1, .1, 30);
  camera.position.set(0, 9, 3.9); camera.lookAt(0, .05, .02); camera.updateMatrixWorld();

  const tags = [
    ["is-m7 is-above", "Cortex-M7", "Processes the data and runs the model", vec(0, .16, -.8)],
    ["is-m4 is-below", "Cortex-M4", "Receives the data and talks to the PC", vec(0, .02, .8)],
    ["is-end is-above", "", "Signals in", vec(-1.27, .24, M4Z)],
    ["is-end is-above", "", "To the PC", vec(1.27, .24, M4Z)],
  ].map(([style, title, text, point]) => {
    const node = document.createElement("div");
    node.className = `core-tag ${style}`;
    if (title) node.append(Object.assign(document.createElement("strong"), { textContent: title }));
    node.append(Object.assign(document.createElement("span"), { textContent: text }));
    frame.append(node);
    return { node, point };
  });

  let open = false, clock = 0;
  const spot = vec(0, 0, 0);
  function resize() {
    const w = frame.clientWidth, h = frame.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    const half = Math.max(1.42, 1.62 * h / w);
    Object.assign(camera, { left: -half * w / h, right: half * w / h, top: half, bottom: -half });
    camera.updateProjectionMatrix();
    for (const { node, point } of tags) {
      spot.copy(point).project(camera);
      node.style.left = `${((spot.x + 1) / 2 * w).toFixed(1)}px`;
      node.style.top = `${((1 - spot.y) / 2 * h).toFixed(1)}px`;
    }
    renderer.render(scene, camera);
  }
  new ResizeObserver(resize).observe(frame);
  return {
    get open() { return open; },
    set(next) {
      if (next === open) return;
      open = next;
      if (open) { frame.hidden = beam.hidden = false; resize(); frame.offsetWidth; }
      frame.classList.toggle("is-open", open); beam.classList.toggle("is-open", open);
      if (!open) setTimeout(() => { if (!open) frame.hidden = beam.hidden = true; }, 350);
    },
    // The beam joins the outline of the real chip to the near edge of the window.
    aim(corners) {
      const below = frame.offsetTop > stage.clientHeight * .3;
      const x = frame.offsetLeft, y = frame.offsetTop, w = frame.offsetWidth, h = frame.offsetHeight;
      const [a, b] = below ? [corners[3], corners[2]] : [corners[1], corners[2]];
      const [c, d] = below ? [[x + w - 8, y], [x + 8, y]] : [[x, y + h - 8], [x, y + 8]];
      beam.firstChild.setAttribute("points", [a, b, c, d].map(p => p.map(v => v.toFixed(1)).join()).join(" "));
      frame.style.transformOrigin = `${(a[0] + b[0]) / 2 - x}px ${(a[1] + b[1]) / 2 - y}px`;
    },
    update(dt, still) {
      if (frame.hidden) return;
      clock += still ? 0 : dt;
      const beat = still ? .7 : clock * .42 % 1;
      beads.forEach(({ mesh, curve, offset }) => curve.getPointAt((offset + (still ? .1 : clock * .3)) % 1, mesh.position));
      neurons.forEach((surface, i) => {
        const lit = still ? .5 : Math.max(0, 1 - Math.abs(beat - .3 - i * .18) / .14);
        surface.color.setRGB(.42 + lit * .58, .72 + lit * .28, .55 + lit * .4);
      });
      m7.emissiveIntensity = still ? .2 : .08 + .2 * Math.max(0, 1 - Math.abs(beat - .48) / .3);
      renderer.render(scene, camera);
    },
  };
}
