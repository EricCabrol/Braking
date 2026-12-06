// Reusable 3D "studio" with a car: dark floor that scrolls with the car's travel, body that can pitch,
// wheels that spin, preset camera views. Chapters add their own arrows and markers.
// Frame: X forward, Y up, Z to the car's right. The camera sits on the right side, so the car
// faces right on screen, as in the 2D diagrams.

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { rootUrl } from './shell.js';

const VIEWS = {
  quarter: { pos: [3.6, 1.7, 6.4], target: [0, 0.55, 0] },
  side: { pos: [0, 0.7, 8.6], target: [0, 0.6, 0] },
};
const TILE = 2; // m, floor grid pitch

// Models in one file, as downloaded: the wheels are detached by node name when the model loads, then the
// whole car is turned to face +X, scaled to its real wheelbase and set on the floor. Models not listed
// here come as two prepared files, <model>.glb (body) and <model>_wheels.glb (wheel_fl ... wheel_rr).
const MODELS = {
  porsche_911: {
    file: 'porsche_911_gt3_rs.glb', wheelbase: 2.453,   // 911 GT3 RS (991.1), m
    // node names as three.js gives them: GLTFLoader drops the dots (WheelFL.002 -> WheelFL002)
    wheels: { wheel_fl: 'WheelFL002', wheel_fr: 'WheelFR002', wheel_rl: 'WheelBL002', wheel_rr: 'WheelBR002' },
    hide: ['lights_'],   // light-glow planes made for another engine: opaque black here
  },
  mercedes_w14: {
    file: 'mercedes_w14.glb', wheelbase: 3.6,             // F1 2023, m (lightened file: tools/lighten_w14.mjs)
    wheels: { wheel_fl: 'wheel_fl', wheel_fr: 'wheel_fr', wheel_rl: 'wheel_rl', wheel_rr: 'wheel_rr' },
  },
};

function gridTexture() {
  const n = 256, c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d');
  g.fillStyle = '#1b1b1b'; g.fillRect(0, 0, n, n);
  g.fillStyle = '#2c2c2c'; g.fillRect(0, 0, n, 2); g.fillRect(0, 0, 2, n);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export function createCarStage(el, { model = 'alpine_a110' } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  el.prepend(renderer.domElement);
  // HTML labels (values next to arrows), drawn over the canvas, under the page's own overlays
  const labels = new CSS2DRenderer();
  labels.domElement.className = 'stage-labels';
  renderer.domElement.after(labels.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x181818);
  scene.fog = new THREE.Fog(0x181818, 9, 26);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.7;

  const key = new THREE.DirectionalLight(0xffffff, 2.2);
  key.position.set(3, 7, 4);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 20 });
  key.shadow.radius = 4;
  scene.add(key, new THREE.HemisphereLight(0xffffff, 0x202020, 0.5));

  const grid = gridTexture();
  grid.repeat.set(60 / TILE, 60 / TILE);
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(60, 60),
    new THREE.MeshStandardMaterial({ map: grid, roughness: 0.85, metalness: 0 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  const FOV = 32;
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 100);
  const controls = new OrbitControls(camera, renderer.domElement);
  Object.assign(controls, {
    enableDamping: true, enablePan: false, minDistance: 3.5, maxDistance: 14,
    maxPolarAngle: Math.PI / 2 - 0.04,
  });

  // car = wheels + pivot; pivot rotates (pitch) and carries bodyRoot (body model + chapter markers)
  const car = new THREE.Group(), pivot = new THREE.Group(), bodyRoot = new THREE.Group();
  pivot.add(bodyRoot); car.add(pivot); scene.add(car);
  const wheels = [];
  const geom = { xFront: 1.15, xRear: -1.25, radius: 0.3, trackHalf: 0.77 };

  const loader = new GLTFLoader(), base = rootUrl('assets/models/');
  const load = url => new Promise((res, rej) => loader.load(url, res, undefined, rej));
  const shadows = root => root.traverse(o => { if (o.isMesh) o.castShadow = true; });
  // precise: the box of the vertices, not of the rotated local box (a rotated wheel would look bigger)
  const box = o => new THREE.Box3().setFromObject(o, true);

  // Each model is built once, hidden: its body under bodyRoot, its wheels under car. setModel shows one.
  // two prepared files: the wheel nodes already sit at the wheel centres
  function fromTwoFiles([b, w], body, spun) {
    shadows(b.scene);
    body.add(b.scene);
    for (const name of ['wheel_fl', 'wheel_fr', 'wheel_rl', 'wheel_rr']) {
      const node = w.scene.getObjectByName(name);
      if (!node) continue;
      shadows(node);
      node.visible = false;
      car.add(node); // keeps its own translation: wheel centre
      spun.push(node);
    }
  }

  // one downloaded file: orient, scale and place the car, then hang each wheel on a group at its centre
  function fromRig(gltf, rig, body, spun) {
    const root = gltf.scene, orient = new THREE.Group();
    root.traverse(o => { if ((rig.hide || []).some(h => o.name.startsWith(h))) o.visible = false; });
    shadows(root);
    orient.add(root);
    body.add(orient);
    const pitch = pivot.rotation.z;
    pivot.rotation.z = 0;                                      // measure in the car's frame
    const centres = () => {
      car.updateMatrixWorld(true);
      return Object.fromEntries(Object.entries(rig.wheels).map(([k, name]) =>
        [k, box(root.getObjectByName(name)).getCenter(new THREE.Vector3())]));
    };
    const mid = (a, b) => a.clone().add(b).multiplyScalar(0.5);
    let c = centres();
    const d = mid(c.wheel_fl, c.wheel_fr).sub(mid(c.wheel_rl, c.wheel_rr));
    orient.rotation.y = Math.atan2(d.z, d.x);                  // front axle towards +X
    orient.scale.setScalar(rig.wheelbase / Math.hypot(d.x, d.z));
    c = centres();
    let ground = Infinity;
    for (const name of Object.values(rig.wheels)) ground = Math.min(ground, box(root.getObjectByName(name)).min.y);
    const m = mid(mid(c.wheel_fl, c.wheel_fr), mid(c.wheel_rl, c.wheel_rr));
    orient.position.set(-m.x, -ground, -m.z);                  // wheelbase centred on x = 0, tyres on the floor
    c = centres();
    for (const [k, name] of Object.entries(rig.wheels)) {
      const g = new THREE.Group();
      g.name = k;
      g.visible = false;
      g.position.copy(c[k]);
      car.add(g);
      g.updateMatrixWorld(true);
      g.attach(root.getObjectByName(name));                    // keeps its place: it now spins about the group's Z
      spun.push(g);
    }
    pivot.rotation.z = pitch;
  }

  function build(name) {
    const rig = MODELS[name], body = new THREE.Group(), spun = [];
    body.visible = false;
    bodyRoot.add(body);
    return (rig
      ? load(`${base}${rig.file}`).then(g => fromRig(g, rig, body, spun))
      : Promise.all([load(`${base}${name}.glb`), load(`${base}${name}_wheels.glb`)]).then(r => fromTwoFiles(r, body, spun))
    ).then(() => {
      // framing: the views are made for a 4.6 m car centred on x = 0; a longer car moves the camera back
      body.visible = true;
      car.updateMatrixWorld(true);
      const b = new THREE.Box3();
      for (const o of [body, ...spun]) o.traverseVisible(m => { if (m.isMesh) b.expandByObject(m, true); });
      body.visible = false;
      const fit = { cx: (b.min.x + b.max.x) / 2, zoom: Math.max(1, (b.max.x - b.min.x) / 4.6) };
      return { body, wheels: spun, fit };
    });
  }

  // show one model (loaded on first use); wheels and geom are updated in place, so chapters keep their references
  const loading = {}, loaded = {};
  let wanted = null, fit = { cx: 0, zoom: 1 };
  function setModel(name) {
    wanted = name;
    loading[name] ??= build(name).then(m => (loaded[name] = m));
    return loading[name].then(shown => {
      if (wanted !== name) return geom;                        // another model was asked for meanwhile
      for (const [n, m] of Object.entries(loaded)) {
        m.body.visible = n === name;
        m.wheels.forEach(w => (w.visible = n === name));
      }
      const first = !wheels.length;
      wheels.length = 0;
      wheels.push(...shown.wheels);
      fit = shown.fit;
      setView(view, first);
      const front = wheels.filter(n => n.name.includes('_f')), rear = wheels.filter(n => n.name.includes('_r'));
      const avg = (arr, k) => arr.reduce((s, n) => s + n.position[k], 0) / arr.length;
      geom.xFront = avg(front, 'x');
      geom.xRear = avg(rear, 'x');
      geom.radius = avg(wheels, 'y');
      geom.trackHalf = Math.abs(front[0].position.z);
      return geom;
    });
  }
  const ready = setModel(model);

  // camera views, with a short eased move
  let move = null, view = 'quarter';
  function setView(name, instant = false) {
    const v = VIEWS[name], shift = new THREE.Vector3(fit.cx, 0, 0);
    view = name;
    const target = new THREE.Vector3(...v.target).add(shift);
    const to = { pos: new THREE.Vector3(...v.pos).add(shift).sub(target).multiplyScalar(fit.zoom).add(target), target };
    if (instant) { camera.position.copy(to.pos); controls.target.copy(to.target); controls.update(); return; }
    move = { from: { pos: camera.position.clone(), target: controls.target.clone() }, to, t: 0 };
  }
  setView('quarter', true);

  function setPitch(theta, px, py) {
    pivot.position.set(px, py, 0);
    bodyRoot.position.set(-px, -py, 0);
    pivot.rotation.z = theta;
  }
  // wheel rotation angle; give a second angle to turn the rear axle on its own (a locked axle stays still)
  function spinWheels(front, rear = front) {
    for (const w of wheels) w.rotation.z = -(w.name.includes('_f') ? front : rear);
  }
  function setTravel(d) { grid.offset.x = (d / TILE) % 1; }

  // render loop, only while the stage is on screen
  const frameFns = [];
  const clock = new THREE.Clock();
  function frame() {
    const dt = Math.min(clock.getDelta(), 0.25);
    if (move) {
      move.t = Math.min(1, move.t + dt / 0.8);
      const k = 1 - Math.pow(1 - move.t, 3);
      camera.position.lerpVectors(move.from.pos, move.to.pos, k);
      controls.target.lerpVectors(move.from.target, move.to.target, k);
      if (move.t >= 1) move = null;
    }
    for (const fn of frameFns) fn(dt);
    controls.update();
    renderer.render(scene, camera);
    labels.render(scene, camera);
  }
  new IntersectionObserver(([e]) => {
    if (e.isIntersecting) { clock.getDelta(); renderer.setAnimationLoop(frame); }
    else renderer.setAnimationLoop(null);
  }).observe(el);

  new ResizeObserver(() => {
    const w = el.clientWidth, h = el.clientHeight;
    renderer.setSize(w, h);
    labels.setSize(w, h);
    camera.aspect = w / h;
    // narrower than 6:5 (three-column lab, phone): widen the vertical field so the car's length still fits
    const ASPECT = 1.2, tanHalf = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    camera.fov = camera.aspect >= ASPECT ? FOV
      : Math.min(70, 2 * THREE.MathUtils.radToDeg(Math.atan(tanHalf * ASPECT / camera.aspect)));
    camera.updateProjectionMatrix();
  }).observe(el);

  // an HTML label attached to a 3D point; cx, cy: which point of the label sits on the anchor
  // (0, 0) lower left, (1, 1) upper right
  function label(cls, cx = 0.5, cy = 0.5) {
    const div = document.createElement('div');
    div.className = 'lbl ' + cls;
    const o = new CSS2DObject(div);
    o.center.set(cx, cy);
    return o;
  }

  return {
    THREE, scene, camera, car, bodyRoot, wheels, geom, ready, setModel,
    setView, setPitch, spinWheels, setTravel, label,
    onFrame: fn => frameFns.push(fn),
  };
}
