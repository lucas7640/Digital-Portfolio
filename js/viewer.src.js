/* 3D stage for the project pages. Bundled with three.js into viewer.js:
   npx esbuild viewer.src.js --bundle --minify --format=esm --outfile=viewer.js

   Each model file holds one mesh per named part, plus "<part>|edges" line sets. */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';

/* colors: one per part, also used for the key on the page
   views:  camera, optional point to look at, parts to light up, how far to pull the parts open
   open:   direction each part moves when the assembly is pulled open */
export const MODELS = {
  'rover-frame': {
    colors: { 'Frame top': 0x4fa8a0, Lid: 0xf0c84f, 'Lid mount': 0xa88bd0, Base: 0xaebbc8, 'Left side': 0x6f9fcb, 'Right side': 0x6f9fcb },
    key: [['Frame top', 'Frame top'], ['Lid', 'Lid'], ['Lid mount', 'Lid mount'], ['Side walls', 'Left side'], ['Base', 'Base']],
    open: { 'Frame top': [0, 0.42, 0.1], Lid: [0, 0.42, -0.22], 'Lid mount': [0, 0.62, -0.05], 'Left side': [-0.36, 0, 0], 'Right side': [0.36, 0, 0] },
    views: [
      { cam: [2.25, 2.0, 3.55], at: [0, 0.12, 0], open: 1 },
      { cam: [1.5, 1.9, 2.6], on: ['Frame top'] },
    ],
  },
  'differential-bar': {
    colors: { 'Carbon fiber tube': 0x3a424c, 'Aluminum inserts': 0xaebbc8, 'Pivot housing': 0x4f8fc7, Bearings: 0xe3b341, 'Side rods': 0x5fb5ae, 'Rod ends': 0xb98a2f, 'Rocker brackets': 0xa088cf, Hardware: 0x7b8794 },
    key: [['Carbon fiber tube'], ['Aluminum inserts'], ['Pivot housing'], ['Bearings'], ['Side rods'], ['Rod ends'], ['Rocker brackets'], ['Hardware']],
    open: { 'Carbon fiber tube': [0, 0.34, 0], 'Aluminum inserts': [0, 0.12, 0], Bearings: [0, -0.16, 0], 'Pivot housing': [0, -0.34, 0], 'Rocker brackets': [0, -0.32, 0] },
    views: [
      { cam: [2.25, 1.07, 1.5], at: [0.08, 0.14, 0] },
      { cam: [2.05, 1.2, 2.1], at: [0.05, 0.16, 0], open: 1 },
      { cam: [1.35, 0.85, 2.6], at: [0.1, 0, 0], on: ['Carbon fiber tube', 'Aluminum inserts'] },
      { cam: [0.75, 0.35, 1.0], at: [0, -0.08, 0.12], on: ['Pivot housing', 'Bearings'] },
      { cam: [1.75, 0.6, 0.85], at: [0.98, -0.02, 0], on: ['Rod ends', 'Side rods'] },
      { cam: [-1.75, 0.5, -1.0], at: [-0.98, -0.05, 0], on: ['Rocker brackets'] },
    ],
  },
  'pedal-box': {
    colors: { 'Brake pedal': 0x4f8fc7, 'Accelerator pedal': 0x5fb5ae, 'Pedal faces': 0xa3b2c1, 'Master cylinders': 0x3a424c, 'Balance bar': 0xe3b341, 'Gas springs': 0x8f9cab, 'Sensor mounts': 0xa088cf, 'Frame tabs': 0xd0a27a, Hardware: 0x7b8794 },
    key: [['Brake pedal'], ['Accelerator pedal'], ['Pedal faces'], ['Master cylinders'], ['Balance bar'], ['Gas springs'], ['Sensor mounts'], ['Frame tabs']],
    views: [
      { cam: [2.6, 1.0, 3.6] },
      { cam: [3.3, 0.6, 1.8], on: ['Brake pedal'] },
      { cam: [-3.3, 0.6, 1.8], on: ['Accelerator pedal', 'Gas springs'] },
      { cam: [1.6, 1.3, 2.4], at: [0, -0.7, 0], on: ['Master cylinders'] },
      { cam: [1.0, 0.1, 2.4], at: [0.1, -0.75, 0], on: ['Balance bar'] },
      { cam: [-1.3, 0.9, 2.9], at: [0, -0.4, 0], on: ['Sensor mounts'] },
    ],
  },
  'hat-clamp': {
    colors: { Clamp: 0x5b9bd5 },
    key: [],
    views: [{ cam: [1.4, 1.5, 3.6] }, { cam: [2.5, 1.7, 2.9] }, { cam: [-2.5, 1.5, 2.8] }],
  },
};

const LIVE = new THREE.Color(0xff6b35), PAPER = new THREE.Color(0xe4e9ef), INK = new THREE.Color(0x12171d), PALE = new THREE.Color(0xa3aebb);

export async function createViewer(stage, name, calm) {
  const cfg = MODELS[name];
  const holder = stage.querySelector('.stage-view');
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.NoToneMapping;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(renderer), 0.04).texture;
  pmrem.dispose();
  const key = new THREE.DirectionalLight(0xffffff, 1.35);
  scene.add(key);
  const camera = new THREE.PerspectiveCamera(34, 1, 0.05, 60);

  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const { scene: model } = await loader.loadAsync(new URL(`../assets/models/${name}.glb`, import.meta.url).href);
  model.updateMatrixWorld(true);
  const unit = 2.2 / 100; /* files are saved 100 units long, centered on zero */

  const world = new THREE.Group();
  world.scale.setScalar(unit);
  scene.add(world);
  const parts = {};
  const part = (n) => (parts[n] = parts[n] || { group: world.add(new THREE.Group()).children.at(-1), base: new THREE.Color(cfg.colors[n] ?? 0x9aa5b1) });
  const lineMats = [];
  const meshes = [];
  model.traverse((o) => { if (o.isMesh || o.isLineSegments) meshes.push(o); });
  meshes.forEach((o) => {
    let label = '';
    for (let n = o; n && !label; n = n.parent) label = n.userData.name || '';
    const isLine = o.isLineSegments;
    const p = part(label.replace('|edges', ''));
    if (isLine) {
      const src = o.geometry.attributes.position, flat = new Float32Array(src.count * 3), v = new THREE.Vector3();
      for (let i = 0; i < src.count; i++) v.fromBufferAttribute(src, i).applyMatrix4(o.matrixWorld).toArray(flat, i * 3);
      p.line = new LineMaterial({ color: INK.getHex(), linewidth: 1.35 });
      lineMats.push(p.line);
      p.group.add(new LineSegments2(new LineSegmentsGeometry().setPositions(flat), p.line));
    } else {
      p.mat = new THREE.MeshStandardMaterial({ color: p.base.clone(), metalness: 0.08, roughness: 0.62, envMapIntensity: 0.55, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 6, side: THREE.DoubleSide });
      const m = new THREE.Mesh(o.geometry, p.mat);
      m.matrixAutoUpdate = false;
      m.matrix.copy(o.matrixWorld);
      p.group.add(m);
    }
  });
  const all = Object.entries(parts).map(([n, p]) => ({ ...p, name: n, away: new THREE.Vector3(...((cfg.open || {})[n] || [0, 0, 0])).divideScalar(unit), goal: p.base, ink: INK }));

  const toView = (v) => {
    const at = new THREE.Vector3(...(v.at || [0, 0, 0]));
    const s = new THREE.Spherical().setFromVector3(new THREE.Vector3(...v.cam).sub(at));
    return { az: s.theta, el: s.phi, r: s.radius, at, open: v.open || 0 };
  };
  let goal = toView(cfg.views[0]);
  const now = { ...goal, at: goal.at.clone(), open: 0 };
  let spin = { az: 0, el: 0 }, visible = false, frame = 0;

  const turn = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const gap = (a, b) => Math.abs(a.r - b.r) + Math.abs(a.g - b.g) + Math.abs(a.b - b.b);
  function draw() {
    frame = 0;
    const k = calm.matches ? 1 : 0.085, fade = calm.matches ? 1 : 0.12;
    const daz = turn(goal.az + spin.az - now.az), del = goal.el + spin.el - now.el, dr = goal.r - now.r, dop = goal.open - now.open;
    now.az += daz * k; now.el += del * k; now.r += dr * k; now.open += dop * k; now.at.lerp(goal.at, k);
    let left = Math.abs(daz) + Math.abs(del) + Math.abs(dr) + Math.abs(dop) + now.at.distanceTo(goal.at);
    all.forEach((p) => {
      p.group.position.copy(p.away).multiplyScalar(now.open);
      if (p.mat) { const g = gap(p.mat.color, p.goal); if (g > 0.003) { p.mat.color.lerp(p.goal, fade); left += g; } }
      if (p.line) { const g = gap(p.line.color, p.ink); if (g > 0.003) { p.line.color.lerp(p.ink, fade); left += g; } }
    });
    const el = Math.min(Math.max(now.el, 0.12), Math.PI - 0.12);
    const fit = Math.max(1, 1.3 / camera.aspect);
    camera.position.setFromSphericalCoords(now.r * fit, el, now.az).add(now.at);
    camera.lookAt(now.at);
    key.position.copy(camera.position).add(new THREE.Vector3(1.5, 3, 0));
    renderer.render(scene, camera);
    if (visible && left > 0.003) ask();
  }
  function ask() { if (!frame) frame = requestAnimationFrame(draw); }

  function resize() {
    const w = holder.clientWidth, h = holder.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    lineMats.forEach((m) => m.resolution.set(w, h));
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (frame) { cancelAnimationFrame(frame); frame = 0; }
    draw();
  }

  /* Drag sideways to turn the part; vertical swipes still scroll the page */
  let last = null;
  holder.addEventListener('pointerdown', (e) => {
    if (e.button || !holder.classList.contains('is-model')) return;
    last = [e.clientX, e.clientY];
    holder.setPointerCapture(e.pointerId);
    holder.classList.add('is-dragging');
  });
  holder.addEventListener('pointermove', (e) => {
    if (!last) return;
    spin.az -= (e.clientX - last[0]) * 0.009;
    if (e.pointerType === 'mouse') spin.el = Math.min(Math.max(spin.el - (e.clientY - last[1]) * 0.007, 0.15 - goal.el), Math.PI - 0.15 - goal.el);
    last = [e.clientX, e.clientY];
    stage.classList.add('is-used');
    ask();
  });
  const release = () => { last = null; holder.classList.remove('is-dragging'); };
  holder.addEventListener('pointerup', release);
  holder.addEventListener('pointercancel', release);
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); stage.classList.remove('is-ready'); });
  canvas.addEventListener('webglcontextrestored', () => { stage.classList.add('is-ready'); ask(); });

  holder.prepend(canvas);
  resize();
  new ResizeObserver(resize).observe(holder);

  return {
    key: cfg.key.map(([label, from]) => [label, '#' + cfg.colors[from || label].toString(16).padStart(6, '0')]),
    setStep(i) {
      const v = cfg.views[Math.min(i, cfg.views.length - 1)];
      holder.classList.toggle('is-lit', !!v.on);
      now.az = turn(now.az);
      goal = toView(v);
      spin = { az: 0, el: 0 };
      all.forEach((p) => {
        const lit = !v.on || v.on.includes(p.name);
        p.goal = !v.on ? p.base : lit ? LIVE : p.base.clone().lerp(PAPER, 0.62);
        p.ink = lit ? INK : PALE;
      });
      ask();
    },
    setVisible(on) { if (on !== visible) { visible = on; if (on) ask(); } },
  };
}
