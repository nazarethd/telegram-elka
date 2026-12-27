import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

const TREE_H = 8.4, BASE_Y = 1.1, RADIUS = 3.1;
const radiusAt = (y) => RADIUS * Math.max(0, 1 - (y - BASE_Y) / TREE_H);
const SLOPE = Math.atan(RADIUS / TREE_H);

let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

// Ёлка-заглушка. Чтобы поставить свою модель, достаточно вернуть отсюда другой Object3D
// и поправить TREE_H / BASE_Y / RADIUS под её размеры.
function buildTree() {
  const tree = new THREE.Group();
  const parts = [];
  const stem = new THREE.CylinderGeometry(0.012, 0.03, 1, 4, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5);
  parts.push(stem);
  for (let i = 0; i < 64; i++) {
    const t = 0.08 + 0.92 * (i / 63), len = 0.3 * (1.1 - t * 0.7);
    const n = new THREE.ConeGeometry(0.016, len, 3, 1, true).translate(0, len / 2, 0);
    n.rotateX(0.85);
    n.rotateZ(i * 2.4);
    n.translate(0, 0, t * 0.95);
    parts.push(n);
  }
  const branch = mergeGeometries(parts);
  const COUNT = 1100;
  const mesh = new THREE.InstancedMesh(branch, new THREE.MeshStandardMaterial({ roughness: 0.85, side: THREE.DoubleSide }), COUNT);
  const o = new THREE.Object3D(), color = new THREE.Color();
  for (let i = 0; i < COUNT; i++) {
    const k = 1 - Math.sqrt(1 - (i + 0.5) / COUNT);
    const y = BASE_Y + k * TREE_H * 0.985;
    const r = radiusAt(y), a = i * 2.39996 + rnd() * 0.3;
    const len = Math.min(1.35, 0.42 + r * 0.4) * (0.85 + rnd() * 0.3);
    const inner = Math.max(0, r - len * 0.8);
    o.position.set(Math.sin(a) * inner, y + 0.12, Math.cos(a) * inner);
    o.rotation.set(0.32 + rnd() * 0.25, a, 0, "YXZ");
    o.scale.setScalar(len);
    o.updateMatrix();
    mesh.setMatrixAt(i, o.matrix);
    mesh.setColorAt(i, color.setHSL(0.41 + rnd() * 0.03, 0.42, 0.15 + rnd() * 0.09));
  }
  mesh.castShadow = mesh.receiveShadow = true;
  const core = new THREE.Mesh(new THREE.ConeGeometry(RADIUS * 0.72, TREE_H * 0.9, 24), new THREE.MeshStandardMaterial({ color: 0x0c2119, roughness: 1 }));
  core.position.y = BASE_Y + TREE_H * 0.45 + 0.1;
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.32, 1.6, 12), new THREE.MeshStandardMaterial({ color: 0x4a3527, roughness: 1 }));
  trunk.position.y = 0.6;
  trunk.castShadow = true;
  tree.add(mesh, core, trunk);
  return tree;
}

export function createScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x6f93a8);
  scene.fog = new THREE.Fog(0x6f93a8, 27, 62);
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.enablePan = false;
  controls.minDistance = 5;
  controls.maxDistance = 34;
  controls.maxPolarAngle = Math.PI * 0.52;
  controls.autoRotateSpeed = 0.7;
  controls.autoRotate = !matchMedia("(prefers-reduced-motion: reduce)").matches;

  scene.add(new THREE.HemisphereLight(0xdcecf5, 0x7f93a0, 1.9));
  const sun = new THREE.DirectionalLight(0xffe2bd, 2.3);
  sun.position.set(6, 13, 9);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 12, bottom: -6, far: 40 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.03;
  scene.add(sun);
  const snow = new THREE.Mesh(new THREE.CircleGeometry(60, 64).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xe4edf2, roughness: 1 }));
  snow.receiveShadow = true;
  scene.add(snow, buildTree());

  const cards = new THREE.Group();
  scene.add(cards);
  const pegMat = new THREE.MeshStandardMaterial({ color: 0xc58f55, roughness: 0.8 });

  function makeCard(cv, width, doubleSided) {
    const h = (width * cv.height) / cv.width, group = new THREE.Group();
    const map = new THREE.CanvasTexture(cv);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const paper = new THREE.MeshStandardMaterial({ color: 0xf3f0e8, roughness: 0.9 });
    // Лицо без освещения: текст и цвета поста остаются как в Telegram
    const face = new THREE.MeshBasicMaterial({ map, toneMapped: false, fog: false });
    const body = new THREE.Mesh(new THREE.BoxGeometry(width, h, 0.025), [paper, paper, paper, paper, face, doubleSided ? face : paper]);
    body.position.y = -h / 2;
    body.castShadow = true;
    const peg = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.24, 0.09), pegMat);
    peg.position.y = 0.02;
    group.add(body, peg);
    group.userData = { h, map };
    return group;
  }

  // canvases[0] — победитель, он на макушке; остальные идут по спирали снизу вверх
  function setCards(canvases) {
    for (const c of [...cards.children]) {
      c.userData.map.dispose();
      c.traverse((m) => { if (m.isMesh) { m.geometry.dispose(); [m.material].flat().forEach((x) => x !== pegMat && x.dispose()); } });
      cards.remove(c);
    }
    if (!canvases.length) return;
    const [first, ...rest] = canvases;
    const top = makeCard(first, Math.min(2.7, (3.2 * first.width) / first.height), true);
    top.position.set(0, BASE_Y + TREE_H - 0.2 + top.userData.h, 0);
    cards.add(top);
    rest.forEach((cv, i) => {
      const t = rest.length > 1 ? i / (rest.length - 1) : 0.4;
      const card = makeCard(cv, Math.min(1.36, (2.0 * cv.width) / cv.height), false);
      const h = card.userData.h;
      const y = 2.75 + 4.1 * Math.pow(t, 1.05);
      const a = i * (Math.PI * 2 / 4.5) + 0.35;
      const r = radiusAt(y - h * Math.cos(SLOPE) * 0.5) + h * 0.5 * -Math.sin(SLOPE) + 0.32;
      card.position.set(Math.sin(a) * r, y, Math.cos(a) * r);
      card.rotation.set(-SLOPE, a, 0, "YXZ");
      cards.add(card);
    });
  }

  function resize() {
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  function frameTree() {
    const d = Math.max(27, 15.5 / camera.aspect);
    controls.target.set(0, 5.6, 0);
    camera.position.set(0, 6.6, Math.min(d, 34));
    controls.update();
  }
  addEventListener("resize", resize);
  resize();
  frameTree();
  const render = () => { controls.update(); renderer.render(scene, camera); };
  renderer.setAnimationLoop(render);
  return { setCards, render, renderer, camera, controls };
}
