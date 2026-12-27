import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { buildTree, crownRadius, glow, bulbs, bulbMesh, halos, SLOPE, TOP } from "./tree.js";
import { S, editing, openPanel } from "./settings.js";
import { tagIds } from "./ids.js";
import { buildCard, look, STYLES } from "./frames.js";
import { W as FRAME_W } from "./card.js";
import { createPost } from "./post.js";
import { buildSky, buildGround, buildBackdrop, buildGifts, buildSnowfall, buildEnvironment, sky } from "./world.js";

const TAU = Math.PI * 2;
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const easeBack = (t) => 1 + 2.4 * Math.pow(t - 1, 3) + 1.4 * Math.pow(t - 1, 2);

export function createScene(canvas) {
  const small = Math.min(innerWidth, innerHeight) < 600;
  const renderer = new THREE.WebGLRenderer({ canvas, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(devicePixelRatio, S.edges.quality));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false; // сцена почти неподвижна, тени обновляем только при смене карточек
  renderer.shadowMap.needsUpdate = true;

  const scene = new THREE.Scene();
  scene.environment = buildEnvironment(renderer);
  scene.environmentIntensity = 0.55;
  const camera = new THREE.PerspectiveCamera(30, 1, 0.3, 420);
  const controls = new OrbitControls(camera, canvas);
  Object.assign(controls, { enableDamping: true, enablePan: false, minDistance: 6, maxDistance: 40, maxPolarAngle: Math.PI * 0.535, autoRotateSpeed: 0.45, autoRotate: !calm });

  const hemi = new THREE.HemisphereLight(0xa9a4dc, 0x5c4468, 0.9);
  scene.add(hemi);
  const moon = new THREE.DirectionalLight(0xe6e2ff, 1.9);
  moon.position.set(-9, 15, 12);
  moon.castShadow = true;
  moon.shadow.mapSize.set(2048, 2048);
  Object.assign(moon.shadow.camera, { left: -10, right: 10, top: 13, bottom: -8, far: 45 });
  moon.shadow.bias = -0.0005; moon.shadow.normalBias = 0.04; moon.shadow.radius = 5;
  const back = new THREE.DirectionalLight(0xff9060, 1.5);
  back.position.set(7, 5, -13);
  const warm = new THREE.PointLight(0xffa04a, 5, 8, 1.6);
  warm.position.set(0, 1.5, 4.4);
  scene.add(moon, back, warm);

  const { tree, toys, halo, lamps } = buildTree(small ? 0.6 : 1);
  const backdrop = buildBackdrop(small ? 0.6 : 1), gifts = buildGifts(), snow = buildSnowfall(small ? 900 : 1700);
  const ground = buildGround();
  scene.add(buildSky(), backdrop, ground, tree, gifts);

  // ---------- макушка ----------
  const gold = new THREE.MeshStandardMaterial({ color: 0xf2b445, metalness: 1, roughness: 0.22, envMapIntensity: 2 });
  const topper = new THREE.Group();
  topper.position.y = TOP - 0.02;
  scene.add(topper);
  const rays = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 5.4), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, uniforms: { uTime: glow.uTime, uK: { value: 1 } },
    vertexShader: `varying vec2 vQ; void main(){ vQ = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
    fragmentShader: `varying vec2 vQ; uniform float uTime, uK; void main(){ float r = length(vQ), a = atan(vQ.y, vQ.x);
      float s = .5 + .5 * sin(a * 9. + uTime * .22) * sin(a * 5. - uTime * .31 + 1.); float f = pow(max(0., 1. - r), 2.4);
      gl_FragColor = vec4(vec3(1., .66, .28) * f * (.30 + .42 * s * smoothstep(.1, .45, r)) * uK, 1.); }`,
  }));
  const warmTop = new THREE.PointLight(0xffc26a, 1.6, 5, 1.8);
  const star = new THREE.Group(), medal = new THREE.Group();
  {
    const s = new THREE.Shape();
    for (let i = 0; i < 10; i++) { const r = i % 2 ? 0.2 : 0.46, a = (i / 10) * TAU; s[i ? "lineTo" : "moveTo"](Math.sin(a) * r, Math.cos(a) * r); }
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.09, bevelSize: 0.06, bevelSegments: 5 }).translate(0, 0.33, -0.025);
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0xf2b445, metalness: 0.9, roughness: 0.25, emissive: 0xff9a26, emissiveIntensity: 0.55, envMapIntensity: 2 }));
    star.add(m);
  }
  const MR = 0.8, MY = 1.12;
  const face = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.86, 0.86, 0.86), fog: false });
  {
    const disc = new THREE.Mesh(new THREE.CircleGeometry(MR, 96), face); disc.position.set(0, MY, 0.062);
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(MR + 0.03, MR + 0.03, 0.11, 96).rotateX(Math.PI / 2), gold); plate.position.y = MY;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(MR + 0.075, 0.088, 20, 120), gold); rim.position.y = MY;
    const inner = new THREE.Mesh(new THREE.TorusGeometry(MR - 0.004, 0.018, 10, 120), gold); inner.position.set(0, MY, 0.07);
    const collar = new THREE.Mesh(new THREE.LatheGeometry([[0.0, 0.36], [0.05, 0.34], [0.06, 0.2], [0.1, 0.17], [0.075, 0.12], [0.1, -0.02], [0.15, -0.22], [0.165, -0.25], [0.14, -0.26]].reverse().map(([x, y]) => new THREE.Vector2(x, y)), 36), gold);
    const list = Array.from({ length: 28 }, (_, i) => { const a = (i / 28) * TAU, d = new THREE.Vector3(Math.sin(a), Math.cos(a), 0); return { p: d.clone().multiplyScalar(MR + 0.075).add(new THREE.Vector3(0, MY, 0.088)), dir: new THREE.Vector3(0, 0, 1), c: new THREE.Color("#ffc163"), g: i % 3 }; });
    const pin = halos(list, 0.3);
    medal.add(plate, disc, rim, inner, collar, bulbMesh(list, new THREE.SphereGeometry(0.03, 12, 8)), pin);
    medal.userData.halo = pin;
  }
  medal.visible = false;
  topper.add(rays, star, medal);
  warmTop.position.set(0, TOP + 0.3, 1.4); scene.add(warmTop);

  // ---------- карточки ----------
  const cards = new THREE.Group();
  scene.add(cards);
  const CARD_W = 1.52, MAX_H = 2.1, N = new THREE.Vector3(), P = new THREE.Vector3();
  function makeCard(data, style) {
    const w = Math.min(CARD_W, (MAX_H * FRAME_W) / data.H), group = new THREE.Group();
    const built = buildCard(data, style, w, scene.environment, renderer.capabilities.getMaxAnisotropy());
    group.add(built.group);
    group.userData = { w, h: built.h, swing: built.group, dispose: built.dispose };
    return group;
  }
  // На сколько отодвинуть плоскость карточки, чтобы она легла на ветки и ничего её не протыкало
  function rest(a, y, w, h) {
    N.set(Math.sin(a) * Math.cos(SLOPE), Math.sin(SLOPE), Math.cos(a) * Math.cos(SLOPE));
    let max = -1, sum = 0, n = 0;
    for (let i = 0; i <= 10; i++) for (let j = -4; j <= 4; j++) {
      const yy = y - (h * Math.cos(SLOPE) * i) / 10, r0 = Math.max(0.5, crownRadius(yy, a)), aa = a + Math.atan((w * 0.54 * j) / 4 / r0), r = crownRadius(yy, aa);
      const d = P.set(Math.sin(aa) * r, yy - y, Math.cos(aa) * r).dot(N);
      max = Math.max(max, d); sum += d; n++;
    }
    return { d: max, gap: max - sum / n };
  }
  const Z = new THREE.Matrix4().makeScale(0, 0, 0), inv = new THREE.Matrix4(), M = new THREE.Matrix4();
  function hideToysBehind() {
    cards.updateMatrixWorld(true);
    const boxes = cards.children.map((c) => ({ inv: c.matrixWorld.clone().invert(), ...c.userData }));
    for (const t of toys) {
      t.userData.list.forEach((x, i) => {
        const hit = boxes.some((b) => { P.copy(x.p).applyMatrix4(b.inv); return Math.abs(P.x) < b.w / 2 + x.r && P.y < 0.2 + x.r && P.y > -b.h - 0.18 - x.r && P.z > -x.r - 0.03 && P.z < 0.8; });
        t.setMatrixAt(i, hit ? Z : x.m);
      });
      t.instanceMatrix.needsUpdate = true;
    }
    // лампочки, которые оказались под карточкой, гасим вместе с их свечением
    const off = bulbs.map((x) => (boxes.some((b) => { P.copy(x.p).applyMatrix4(b.inv); return Math.abs(P.x) < b.w / 2 + 0.05 && P.y < 0.05 && P.y > -b.h - 0.05 && P.z > -0.45 && P.z < 0.8; }) ? 3 : x.g));
    for (const m of [lamps, halo]) { m.geometry.attributes.aG.array.set(off); m.geometry.attributes.aG.needsUpdate = true; }
  }

  let shownAt = -1e9;
  // posts — результат drawCard по порядку месяцев, avatar — квадратное полотно с аватаркой
  function setChannel(posts, avatar) {
    for (const c of [...cards.children]) {
      c.userData.dispose();
      cards.remove(c);
    }
    posts.forEach((data, i) => {
      const t = posts.length > 1 ? i / (posts.length - 1) : 0.4, card = makeCard(data, STYLES[i % STYLES.length]), { w, h } = card.userData;
      let best = null;
      for (let da = -2; da <= 2; da++) for (let dy = -2; dy <= 2; dy++) {
        const a = i * (TAU / 4.55) - 0.32 + da * 0.07, y = 3.2 + 4.9 * Math.pow(t, 0.96) + dy * 0.09, r = rest(a, y, w, h), cost = r.gap + Math.abs(da) * 0.02 + Math.abs(dy) * 0.02;
        if (!best || cost < best.cost) best = { a, y, d: r.d + 0.27, cost };
      }
      const { a, y, d } = best;
      N.set(Math.sin(a) * Math.cos(SLOPE), Math.sin(SLOPE), Math.cos(a) * Math.cos(SLOPE));
      card.position.copy(N).multiplyScalar(d); card.position.y += y;
      // смещение вдоль нормали поднимает карточку, возвращаем её на нужную высоту вдоль плоскости
      const down = N.y * d / Math.cos(SLOPE); card.position.x += Math.sin(a) * Math.sin(SLOPE) * down; card.position.z += Math.cos(a) * Math.sin(SLOPE) * down; card.position.y -= Math.cos(SLOPE) * down;
      card.rotation.set(-SLOPE, a, (i % 2 ? 1 : -1) * 0.035, "YXZ");
      Object.assign(card.userData, { i, ph: i * 1.7 });
      tagIds(card);
      cards.add(card);
    });
    hideToysBehind();
    face.map?.dispose();
    face.map = new THREE.CanvasTexture(avatar); face.map.colorSpace = THREE.SRGBColorSpace; face.map.anisotropy = 8; face.needsUpdate = true;
    star.visible = false; medal.visible = true;
    shownAt = performance.now();
    renderer.shadowMap.needsUpdate = true;
  }

  // ---------- кадр ----------
  const post = createPost(renderer, scene, camera, snow);
  const sizePoints = (shot) => { const { y } = post.resize(shot); for (const m of [halo, medal.userData.halo, snow]) m.material.uniforms.uH.value = y; };
  function resize() {
    renderer.setPixelRatio(Math.min(devicePixelRatio, S.edges.quality));
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
    sizePoints();
  }
  addEventListener("resize", () => { resize(); render(); });
  resize();
  const fit = () => Math.min(38, Math.max(29.5, 17 / camera.aspect));
  // Ракурс для ссылки: поворот, наклон и приближение относительно размера экрана, чтобы ёлка влезала и на телефоне
  const sph = new THREE.Spherical();
  function getView() { sph.setFromVector3(camera.position.clone().sub(controls.target)); return [Math.round(THREE.MathUtils.radToDeg(sph.theta)), Math.round(THREE.MathUtils.radToDeg(sph.phi)), +(sph.radius / fit()).toFixed(2)]; }
  function setView([theta, phi, zoom]) {
    sph.set(THREE.MathUtils.clamp(zoom * fit(), controls.minDistance, controls.maxDistance), THREE.MathUtils.degToRad(THREE.MathUtils.clamp(phi, 5, 96)), THREE.MathUtils.degToRad(theta));
    camera.position.setFromSpherical(sph).add(controls.target); controls.update();
  }
  const placeCamera = () => { controls.target.set(0, 5.2, 0); camera.position.set(S.camera.x, S.camera.y, S.camera.z || fit()); controls.update(); };
  placeCamera();

  let quality = S.edges.quality;
  function apply() {
    moon.intensity = S.light.moon; moon.color.set(S.light.moonColor); back.intensity = S.light.sunset; back.color.set(S.light.sunsetColor);
    hemi.intensity = S.light.fill; scene.environmentIntensity = S.light.reflections;
    glow.uOnTree.value = S.garland.onTree; glow.uFluff.value = S.tree.needles; glow.uTint.value.set(S.tree.tint); glow.uBall.value = S.tree.balls; glow.uSpark.value = S.world.sparkles;
    halo.material.uniforms.uK.value = medal.userData.halo.material.uniforms.uK.value = S.garland.halo; halo.material.uniforms.uSize.value = S.garland.haloSize;
    look.uFoil.value = S.cards.foil; look.post.setRGB(S.cards.brightness, S.cards.brightness, S.cards.brightness); face.color.setScalar(S.cards.brightness + 0.06);
    sky.uTop.value.set(S.sky.top); sky.uHor.value.set(S.sky.horizon); sky.uGlow.value.set(S.sky.glow); sky.uSky.value.set(S.sky.glowPower, S.sky.clouds, S.sky.stars);
    sky.uFade.value.set(Math.min(S.world.fadeStart, S.world.fadeEnd - 1), S.world.fadeEnd); sky.uForest.value = S.world.forest; ground.material.color.set(S.world.snowColor);
    snow.material.uniforms.uFall.value.set(S.snowfall.amount, S.snowfall.size, S.snowfall.speed, S.snowfall.wind);
    controls.autoRotateSpeed = S.camera.rotate; topper.scale.setScalar(S.top.size);
    if (camera.fov !== S.camera.fov) { camera.fov = S.camera.fov; camera.updateProjectionMatrix(); }
    if (quality !== S.edges.quality) { quality = S.edges.quality; resize(); }
    renderer.shadowMap.needsUpdate = true;
  }
  tagIds(scene);
  apply();
  if (editing()) openPanel(apply, (take) => { if (take) Object.assign(S.camera, { x: +camera.position.x.toFixed(2), y: +camera.position.y.toFixed(2), z: +camera.position.z.toFixed(2) }); else placeCamera(); });

  let start = performance.now();
  const SUN = new THREE.Vector3(0, TOP + 1.05, 0);
  let still = false;
  function render(now = performance.now()) {
    const t = (now - start) / 1000, s = (now - shownAt) / 1000;
    glow.uTime.value = calm ? 0 : t;
    const on = Math.min(1, t / 1.6), burst = s < 3 ? Math.exp(-s * 1.6) * 0.9 : 0;
    const lv = (k) => S.garland.brightness * (on * (calm ? 0.95 : 0.82 + S.garland.twinkle * Math.sin(t * S.garland.speed + k * 2.09)) + burst);
    glow.uG.value.set(lv(0), lv(1), lv(2));
    rays.material.uniforms.uK.value = S.top.glow * (on * (medal.visible ? 1 : 0.6) + burst * 1.4);
    rays.position.set(0, medal.visible ? MY : 0.33, -0.16);
    topper.rotation.y = Math.atan2(camera.position.x, camera.position.z); // аватарка всегда лицом к зрителю
    medal.scale.setScalar(calm ? 1 : Math.max(0.001, easeBack(Math.min(1, s / 0.9))));
    still = true;
    for (const c of cards.children) {
      const u = c.userData, k = calm ? 1 : Math.min(1, Math.max(0, (s - 0.25 - u.i * 0.11) / 0.75));
      if (k < 1) still = false;
      c.visible = k > 0; c.scale.setScalar(Math.max(0.001, easeBack(k) * S.cards.size));
      u.swing.rotation.z = calm ? 0 : Math.sin(t * 0.9 + u.ph) * 0.012 * S.cards.sway + Math.sin(s * 7 + u.ph) * 0.14 * Math.exp(-Math.max(0, s - u.i * 0.11) * 1.5);
    }
    if (!still) renderer.shadowMap.needsUpdate = true;
    controls.update();
    backdrop.userData.update(camera);
    SUN.y = TOP - 0.02 + (medal.visible ? MY : 0.33) * S.top.size; // блик исходит из того, что сейчас на макушке
    post.render(SUN, (medal.visible ? 0.96 : 0.42) * S.top.size, medal.visible ? 1 + burst : 0.8);
  }
  // Шейдеры собираются в фоне, пока крутится экран загрузки; потом сцена оживает
  const ready = post.compile().catch(() => {}).then(() => { start = performance.now(); render(); renderer.setAnimationLoop(() => render()); });
  // Квадратный снимок текущего ракурса, 2880×2880, без кнопок и полей
  async function snapshot(side = Math.min(2880, renderer.capabilities.maxTextureSize)) {
    renderer.setAnimationLoop(null);
    try {
      renderer.setPixelRatio(1); renderer.setSize(side, side, false);
      camera.aspect = 1; camera.updateProjectionMatrix();
      sizePoints(true); render();
      const c = document.createElement("canvas"); c.width = c.height = side;
      c.getContext("2d").drawImage(canvas, 0, 0);
      return await new Promise((ok, no) => c.toBlob((x) => (x ? ok(x) : no(new Error("snapshot"))), "image/png"));
    } finally { resize(); render(); renderer.setAnimationLoop(() => render()); }
  }
  return { ready, setChannel, getView, setView, snapshot, render, renderer, camera, controls, cards };
}
