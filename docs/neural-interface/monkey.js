import * as T from "./vendor/three.module.min.js";

const paint = color => new T.MeshStandardMaterial({ color, roughness: .78 });

// A small seated monkey. Returns the points on its head where the two leads attach.
export function makeMonkey(parent) {
  const group = new T.Group();
  // Turned a little towards the viewer, so the face is visible.
  group.rotation.y = -.5; parent.add(group);
  const fur = paint(0xa98d6c), dark = paint(0x8d7356), pale = paint(0xdcc8a8), skin = paint(0xe3b79b), eye = paint(0x1d1a17), white = paint(0xfffbeb), shell = paint(0xe2dbc3);
  const oval = (surface, x, y, z, w, h, d, tilt = 0) => {
    const mesh = new T.Mesh(new T.SphereGeometry(1, 32, 22), surface);
    mesh.position.set(x, y, z); mesh.scale.set(w, h, d); mesh.rotation.z = tilt; group.add(mesh);
    return mesh;
  };
  const limb = (surface, points, radius) => {
    const curve = new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p)));
    group.add(new T.Mesh(new T.TubeGeometry(curve, 40, radius, 14, false), surface));
  };
  oval(fur, -.14, .56, 0, .39, .54, .38, .1);
  oval(pale, .05, .53, 0, .25, .40, .27, .1);
  // Head, brow and face.
  oval(fur, .02, 1.28, 0, .37, .36, .37);
  oval(dark, -.05, 1.42, 0, .31, .24, .31);
  for (const side of [-1, 1]) oval(skin, .27, 1.33, side * .115, .115, .135, .135);
  oval(skin, .33, 1.16, 0, .15, .12, .17);
  limb(dark, [[.44, 1.12, -.09], [.485, 1.095, 0], [.44, 1.12, .09]], .009);
  for (const side of [-1, 1]) {
    oval(eye, .372, 1.33, side * .12, .032, .05, .042);
    oval(white, .40, 1.348, side * .125, .009, .014, .012);
    oval(eye, .478, 1.195, side * .03, .009, .011, .013);
    oval(fur, -.02, 1.31, side * .37, .07, .15, .1);
    oval(skin, .02, 1.31, side * .395, .055, .115, .075);
    // Arms rest on the knees.
    limb(fur, [[-.1, .92, side * .27], [.05, .68, side * .46], [.3, .5, side * .4], [.44, .42, side * .31]], .085);
    oval(fur, -.1, .90, side * .27, .13, .14, .13);
    oval(skin, .47, .40, side * .3, .09, .06, .075);
    oval(fur, .15, .25, side * .31, .34, .19, .16, .22);
    limb(fur, [[.42, .32, side * .31], [.42, .18, side * .32], [.38, .07, side * .32]], .08);
    oval(skin, .47, .06, side * .32, .18, .06, .09);
  }
  limb(fur, [[-.42, .16, 0], [-.8, .08, .1], [-1.02, .09, .45], [-.86, .09, .82], [-.55, .09, .84], [-.5, .09, .62]], .045);
  // The recording connector on the head.
  const mount = new T.Mesh(new T.CylinderGeometry(.13, .15, .07, 28), shell);
  mount.position.set(-.05, 1.66, 0); group.add(mount);
  const socket = new T.Mesh(new T.BoxGeometry(.13, .08, .2), paint(0x25282a));
  socket.position.set(-.05, 1.72, 0); group.add(socket);
  parent.updateWorldMatrix(true, true);
  return [-.06, .06].map(z => group.localToWorld(new T.Vector3(-.05, 1.73, z)).toArray());
}
