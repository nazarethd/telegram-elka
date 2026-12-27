import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { rnd, bakeGlow, withGlow, glow } from "./tree.js";

const range = (a, b) => a + (b - a) * rnd();
const TAU = Math.PI * 2;
const NOISE = `
  float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*f*(f*(f*6.-15.)+10.); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
  float fbm(vec2 p){ float s = 0., a = .5; for(int i=0;i<5;i++){ s += a*vn(p); p = mat2(1.6,1.2,-1.2,1.6)*p; a *= .5; } return s; }`;

// Небо задано одной функцией, и земля с лесом вдали растворяются ровно в её цвет: края мира не видно
export const sky = { uTop: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uGlow: { value: new THREE.Color() }, uSky: { value: new THREE.Vector3(1, 1, 1) }, uFade: { value: new THREE.Vector2(30, 74) }, uForest: { value: 1 } };
const SKY = `uniform vec3 uTop, uHor, uGlow, uSky;
  vec3 skyBase(vec3 d){ float h = max(d.y, 0.), az = max(0., -d.z * .92 - d.x * .39); // закат за ёлкой и слабее вокруг
    vec3 c = mix(uHor, uTop, smoothstep(0., .55, h)); c += uGlow * uSky.x * exp(-h * 8.5) * (.30 + .70 * az * az);
    return c + vec3(.105,.032,.115) * uSky.x * exp(-h * 3.6) * (.5 + .5 * az); }`;
const FADE = `{ float f = smoothstep(uFade.x, uFade.y, length(vFar.xz)); gl_FragColor.rgb = mix(gl_FragColor.rgb, skyBase(normalize(vFar - cameraPosition)), f); }`;
function fadeToSky(mat, at) {
  const old = mat.onBeforeCompile;
  mat.onBeforeCompile = (s) => { old(s); Object.assign(s.uniforms, sky);
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vFar;").replace("#include <project_vertex>", `#include <project_vertex>\nvFar = ${at};`);
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vFar; uniform vec2 uFade;\n" + SKY).replace("#include <fog_fragment>", FADE); };
  return mat;
}

export function buildSky() {
  const m = new THREE.Mesh(new THREE.SphereGeometry(180, 48, 32), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: { ...glow, ...sky },
    vertexShader: `varying vec3 vD; void main(){ vD = (modelMatrix * vec4(position, 1.)).xyz - cameraPosition; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
    fragmentShader: `varying vec3 vD; uniform float uTime; ${NOISE} ${SKY}
      void main(){ vec3 d = normalize(vD); float h = d.y; vec3 c = skyBase(d);
        float az = max(0., -d.z * .92 - d.x * .39);
        vec2 q = d.xz / (max(h, 0.) + .28); float t = uTime * .006;
        float f = fbm(q*1.5 + t + fbm(q*1.1 - t)*1.4);
        float cl = smoothstep(.42,.82,f) * smoothstep(.02,.2,h) * uSky.y;
        c = mix(c, mix(uHor * 1.15, uHor * 1.9 + .02, smoothstep(.5,.9,f)), clamp(cl*.7, 0., 1.)); c += uGlow * uSky.x * cl * exp(-max(h,0.) * 6.) * (.3 + .7 * az);
        vec3 m = abs(d); vec2 g = m.x > m.y && m.x > m.z ? d.yz / d.x : m.y > m.z ? d.xz / d.y : d.xy / d.z; g = g * 44. + (m.x > m.y && m.x > m.z ? 100. : m.y > m.z ? 200. : 300.) * sign(d.x + d.y + d.z); vec2 id = floor(g), u = fract(g)-.5; float r = h21(id);
        if (r > .955) { vec2 o = (vec2(h21(id+3.1),h21(id+7.7))-.5)*.6; float s = smoothstep(.11*(.4+h21(id+1.3)),0.,length(u-o)); c += s * mix(vec3(.7,.8,1.),vec3(1.,.85,.7),h21(id+9.)) * (.55+.45*sin(uTime*(1.+2.*r)+r*400.)) * (1.-min(cl,1.)) * smoothstep(.06,.25,h) * uSky.z; }
        gl_FragColor = vec4(c, 0.); }`,
  }));
  m.renderOrder = -10; m.frustumCulled = false;
  return m;
}

// Подарки: угол, расстояние, ширина, высота, глубина, бумага, лента, поворот, круглая ли коробка
const GIFTS = [
  [0.52, 2.55, 1.25, 1.0, 1.1, 0, "white", 0.35], [0.98, 2.75, 0.85, 0.98, 0.85, 2, "gold", -0.2], [0.78, 3.7, 0.75, 0.5, 0.95, 4, "red", 0.8],
  [-0.5, 2.7, 1.0, 0.72, 1.2, 3, "gold", -0.4], [-0.95, 3.05, 0.8, 0.8, 0.8, 1, "red", 0.3], [-0.3, 3.75, 0.62, 0.42, 0.62, 5, "white", 0.6],
  [2.1, 2.7, 1.2, 0.85, 0.95, 5, "gold", 0.5], [2.65, 2.9, 0.75, 0.88, 0.75, 0, "gold", -0.3], [3.5, 2.6, 1.15, 0.6, 1.0, 4, "green", 0.2], [4.1, 2.95, 0.9, 0.95, 0.9, 2, "red", 0.9],
  [1.55, 3.0, 0.8, 0.62, 0.8, 3, "white", 0, true], [4.75, 2.85, 0.95, 0.7, 0.95, 1, "green", 0, true], [0.18, 3.2, 0.68, 0.55, 0.68, 2, "red", 0, true],
];
// Гладкие сугробы: сумма плавных холмов, вытянутых по ветру
function lattice(x, z) { const i = Math.floor(x), j = Math.floor(z), f = x - i, g = z - j, s = (t) => t * t * t * (t * (t * 6 - 15) + 10), h = (a, b) => { const q = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return q - Math.floor(q); }, u = s(f), v = s(g); return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v; }
export function groundY(x, z) {
  const r = Math.hypot(x, z), far = Math.min(1, Math.max(0, (r - 5) / 14)), u = x * 0.86 + z * 0.5, v = -x * 0.5 + z * 0.86;
  let y = 0.26 * Math.exp(-r * r * 0.3) + (lattice(u * 0.16 + 3, v * 0.3 + 8) - 0.5) * (0.35 + far * 1.5) + (lattice(u * 0.42 + 20, v * 0.85) - 0.5) * (0.2 + far * 0.25) + (lattice(u * 1.1, v * 2.1 + 5) - 0.5) * 0.055 + far * far * 0.9;
  for (const [a, d, w, , dp] of GIFTS) { const q = Math.hypot(x - Math.sin(a) * d, z - Math.cos(a) * d) - (w + dp) * 0.3; if (q < 1) y += 0.085 * Math.exp(-q * q * 9); } // снег привален к коробкам
  return y;
}

export function buildGround() {
  const R = 130, A = 280, pos = [], idx = [], rr = [];
  for (let j = 0; j <= 170; j++) rr.push(j < 110 ? (j / 110) * 10 : 10 + Math.pow((j - 110) / 60, 2.1) * (R - 10));
  for (const r of rr) for (let i = 0; i <= A; i++) { const a = (i / A) * TAU, x = Math.sin(a) * r, z = Math.cos(a) * r; pos.push(x, groundY(x, z), z); }
  for (let j = 0; j < rr.length - 1; j++) for (let i = 0; i < A; i++) { const k = j * (A + 1) + i, m = k + A + 1; idx.push(k, m, k + 1, m, m + 1, k + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const N = g.attributes.normal; for (let i = 0; i <= A; i++) N.setXYZ(i, 0, 1, 0);
  for (let j = 1; j < rr.length; j++) { const k = j * (A + 1), m = k + A, x = N.getX(k) + N.getX(m), y = N.getY(k) + N.getY(m), z = N.getZ(k) + N.getZ(m), l = Math.hypot(x, y, z); N.setXYZ(k, x / l, y / l, z / l); N.setXYZ(m, x / l, y / l, z / l); }
  bakeGlow(g, 2.8, 0.085);
  const mat = withGlow(new THREE.MeshPhysicalMaterial({ color: "#ebe4ea", roughness: 0.78, envMapIntensity: 0.5, sheen: 0.6, sheenColor: new THREE.Color("#8fa4ff"), sheenRoughness: 0.55 }), {
    header: NOISE + `
      // рельеф наста: мягкие наносы и редкая ветровая рябь, у самой камеры ещё и зерно
      float crust(vec2 p){ vec2 w = vec2(p.x*.86+p.y*.5, -p.x*.5+p.y*.86); float m = smoothstep(.42,.72, vn(w*vec2(.28,.5)+9.));
        float bend = vn(w*vec2(.7,.5))*5.; return vn(w*vec2(1.3,2.6))*.030 + m * (.5+.5*sin(w.y*7.5 + bend)) * .017; }`,
    extra: `{ float dist = length(vViewPosition); vec3 e = normalize(cameraPosition - vWorld);
      // свет проходит сквозь верхний слой: тени холодные, не серые
      totalEmissiveRadiance += vec3(.030,.034,.085) * (1. - .6 * clamp(normal.y, 0., 1.));
      for (int k = 0; k < 2; k++) { float sc = k == 0 ? 34. : 13.; vec2 c = vWorld.xz * sc + float(k) * 7.3; vec2 id = floor(c), u = fract(c) - .5 - (vec2(h21(id + 2.), h21(id + 5.)) - .5) * .6; float r = h21(id);
        float tw = pow(max(0., sin(r * 90. + dot(e, vec3(31., 17., 23.)) * 2.4 + uTime * .3)), 30.);
        totalEmissiveRadiance += step(.88, r) * smoothstep(k == 0 ? .26 : .11, .0, length(u)) * tw * uSpark * vec3(1.9,2.1,2.8) * smoothstep(k == 0 ? 16. : 40., k == 0 ? 6. : 14., dist); } }`,
  });
  const old = mat.onBeforeCompile; mat.userData.variant = "ground";
  mat.onBeforeCompile = (s) => { old(s); s.fragmentShader = s.fragmentShader.replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
    { vec2 p = vWorld.xz; float d = length(vViewPosition), e = .035, fade = smoothstep(46., 14., d), a = crust(p);
      vec2 sl = vec2(crust(p + vec2(e, 0.)) - a, crust(p + vec2(0., e)) - a) / e * fade;
      float gr = smoothstep(12., 4., d); if (gr > 0.) { vec2 q = p * 55.; float n0 = vn(q); sl += vec2(vn(q + vec2(.5, 0.)) - n0, vn(q + vec2(0., .5)) - n0) * .16 * gr; }
      normal = normalize(normal - (viewMatrix * vec4(sl.x, 0., sl.y, 0.)).xyz); }`); };
  const m = new THREE.Mesh(g, fadeToSky(mat, "(modelMatrix * vec4(transformed, 1.)).xyz"));
  m.receiveShadow = true;
  return m;
}

// ---------- лес ----------
// Заснеженная ель из отдельных иголок-треугольников, высота 1
function firGeometry(blades, variant) {
  const pos = [], nor = [], col = [], c = new THREE.Color(), dark = new THREE.Color("#0c2a1c"), green = new THREE.Color("#245a34"), snow = new THREE.Color("#dfe2f4"), T = 10 + variant;
  for (let i = 0; i < blades; i++) {
    const k = 1 - Math.sqrt(1 - rnd() * 0.985), tier = Math.floor(k * T), f = k * T - tier, h0 = 0.1 + 0.9 * (tier / T), a = rnd() * TAU;
    const wob = 1 + 0.16 * Math.sin(a * 5 + tier * 1.9 + variant) + 0.1 * Math.sin(a * 11 + tier), R = 0.27 * Math.pow(1 - tier / T, 0.86) * wob + 0.012, t = Math.sqrt(rnd());
    const r = R * t, y = h0 + (0.9 / T) * (1.25 * (1 - t) + 0.1 * f) - 0.028 * t * t, l = range(0.028, 0.06) * (0.6 + 0.7 * (1 - tier / T)), w = l * range(0.2, 0.32);
    const sa = Math.sin(a), ca = Math.cos(a), b = a + range(-0.7, 0.7), dx = Math.sin(b), dz = Math.cos(b), dy = range(-0.55, 0.15);
    pos.push(sa * r - ca * w, y, ca * r + sa * w, sa * r + ca * w, y, ca * r - sa * w, sa * r + dx * l, y + dy * l, ca * r + dz * l);
    const white = rnd() < 0.3 + 0.38 * Math.sin(a * 3 + tier * 2.1) * t + 0.12;
    c.copy(dark).lerp(white ? snow : green, white ? range(0.55, 1) : 0.25 + 0.75 * t);
    for (let q = 0; q < 3; q++) { nor.push(sa * 0.75, white ? 0.9 : 0.45, ca * 0.75); const m = q === 2 ? 1.1 : 0.72; col.push(c.r * m, c.g * m, c.b * m); }
  }
  // плотная сердцевина ярусов, чтобы сквозь крону не просвечивало небо
  for (let q = 0; q < T; q++) {
    const h0 = 0.1 + 0.9 * (q / T), S = 16, y1 = h0 + 1.25 / T, at = (i) => { const a = (i / S) * TAU, R = 0.27 * Math.pow(1 - q / T, 0.86) * (1 + 0.16 * Math.sin(a * 5 + q * 1.9 + variant)) * 0.86; return [Math.sin(a) * R, h0 - 0.012, Math.cos(a) * R]; };
    for (let i = 0; i < S; i++) { const A = at(i), B = at((i + 1) % S), m = ((i + 0.5) / S) * TAU, sn = 0.5 + 0.5 * Math.sin(m * 3 + q * 2.1); pos.push(...A, ...B, 0, y1, 0); for (let z = 0; z < 3; z++) { nor.push(Math.sin(m) * 0.8, 0.5, Math.cos(m) * 0.8); c.copy(dark).lerp(snow, z < 2 ? sn * 0.42 : 0); col.push(c.r, c.g, c.b); } }
  }
  const trunk = new THREE.CylinderGeometry(0.012, 0.022, 0.2, 7).toNonIndexed(); trunk.translate(0, 0.08, 0); trunk.deleteAttribute("uv");
  trunk.setAttribute("color", new THREE.Float32BufferAttribute(new Array(trunk.attributes.position.count).fill([0.05, 0.028, 0.02]).flat(), 3));
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  return mergeGeometries([g, trunk]);
}
export function buildBackdrop(density = 1) {
  const group = new THREE.Group(), uCam = { value: new THREE.Vector2(0, 1) };
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide, envMapIntensity: 0.6 });
  // Ели между камерой и ёлкой плавно убираются, чтобы не закрывать кадр
  mat.onBeforeCompile = (s) => {
    s.uniforms.uCam = uCam;
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nuniform vec2 uCam; uniform float uForest;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\ntransformed *= uForest * (1. - smoothstep(-3., 2., dot(instanceMatrix[3].xz, uCam)));");
    s.fragmentShader = s.fragmentShader.replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\nnormal = normalize(vNormal);");
  };
  mat.userData.variant = "forest";
  fadeToSky(mat, "(modelMatrix * instanceMatrix * vec4(transformed, 1.)).xyz");
  const o = new THREE.Object3D(), spots = [];
  const plant = (count, from, to, h0, h1, open) => { const list = []; for (let tries = 0; list.length < count && tries < count * 40; tries++) {
    const a = rnd() * TAU, d = Math.sqrt(from * from + rnd() * (to * to - from * from)), h = range(h0, h1) * (d < 21 ? 0.62 : 1), x = Math.sin(a) * d, z = Math.cos(a) * d;
    if (lattice(x * 0.11 + 40, z * 0.11 + 40) < open) continue; // полянами, а не равномерно
    if (spots.every((s) => Math.hypot(s.x - x, s.z - z) > (s.h + h) * 0.15)) { const s = { x, z, h }; spots.push(s); list.push(s); }
  } return list; };
  const grow = (list, geo) => { const m = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((s, i) => { o.position.set(s.x, groundY(s.x, s.z) - 0.15, s.z); o.rotation.set(range(-0.03, 0.03), rnd() * TAU, range(-0.03, 0.03)); o.scale.set(s.h * range(0.9, 1.2), s.h, s.h * range(0.9, 1.2)); o.updateMatrix(); m.setMatrixAt(i, o.matrix); });
    m.frustumCulled = false; group.add(m); };
  const near = plant(Math.round(100 * density), 16.5, 46, 3.6, 8.2, 0.42), far = plant(Math.round(420 * density), 44, 82, 6, 11.5, 0.3);
  for (let v = 0; v < 3; v++) { grow(near.filter((_, i) => i % 3 === v), firGeometry(Math.round(3600 * Math.max(0.6, density)), v)); grow(far.filter((_, i) => i % 3 === v), firGeometry(900, v)); }
  group.userData.update = (camera) => uCam.value.set(camera.position.x, camera.position.z).normalize();
  return group;
}

// ---------- подарки ----------
function paper(base, draw) {
  const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d"); g.scale(0.25, 0.25); // крупные пиксели рисунка — часть стиля
  g.fillStyle = base; g.fillRect(0, 0, 512, 512); draw(g);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.NearestFilter;
  return t;
}
const grid = (g, n, f) => { const s = 512 / n; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { g.save(); g.translate((i + 0.5) * s + (j % 2 ? s / 2 : 0) - s / 4, (j + 0.5) * s); f(g, s, i, j); g.restore(); } };
const fir = (g, s) => { for (const [y, w] of [[-0.3, 0.13], [-0.14, 0.2], [0.04, 0.27]]) { g.beginPath(); g.moveTo(0, y * s); g.lineTo(w * s, (y + 0.24) * s); g.lineTo(-w * s, (y + 0.24) * s); g.fill(); } g.fillRect(-0.04 * s, 0.27 * s, 0.08 * s, 0.09 * s); };
const star = (g, s) => { g.beginPath(); for (let i = 0; i < 10; i++) { const r = (i % 2 ? 0.1 : 0.25) * s, a = (i / 10) * TAU; g.lineTo(Math.sin(a) * r, -Math.cos(a) * r); } g.fill(); };
const flake = (g, s) => { g.lineWidth = s * 0.05; g.lineCap = "round"; for (let i = 0; i < 6; i++) { g.rotate(Math.PI / 3); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -0.3 * s); g.moveTo(0, -0.18 * s); g.lineTo(0.08 * s, -0.27 * s); g.moveTo(0, -0.18 * s); g.lineTo(-0.08 * s, -0.27 * s); g.stroke(); } };

// Лента вдоль кривой: плоская полоса заданной ширины
export function strip(fn, n, width) {
  const pos = [], idx = [];
  for (let i = 0; i <= n; i++) { const [p, side] = fn(i / n), w = width(i / n) / 2; pos.push(p.x - side.x * w, p.y - side.y * w, p.z - side.z * w, p.x + side.x * w, p.y + side.y * w, p.z + side.z * w); if (i < n) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
function bowGeometry() {
  const parts = [], V = THREE.Vector3;
  const loop = (ang, len, high, w) => { const d = new V(Math.sin(ang), 0, Math.cos(ang)), s = new V(d.z, 0, -d.x); return strip((t) => { const a = t * TAU; return [d.clone().multiplyScalar(len * 0.5 * (1 - Math.cos(a))).add(new V(0, high * Math.sin(a) * (0.55 + 0.45 * Math.sin(a / 2)) * 0.62 + high * 0.34 * (1 - Math.cos(a)) * 0.5 + 0.02, 0)), s]; }, 36, (t) => w * (0.35 + 0.65 * Math.sin(Math.PI * t))); };
  for (let i = 0; i < 6; i++) parts.push(loop((i / 6) * TAU + 0.26, 0.34, 0.2, 0.15));
  for (let i = 0; i < 5; i++) parts.push(loop((i / 5) * TAU, 0.22, 0.29, 0.13));
  for (const a of [0.7, 2.5, 4.1]) { const d = new V(Math.sin(a), 0, Math.cos(a)), s = new V(d.z, 0, -d.x); parts.push(strip((t) => [d.clone().multiplyScalar(0.5 * t).add(new V(0, 0.05 * Math.sin(t * 9) + 0.035, 0)), s], 24, () => 0.09)); }
  const knot = new THREE.SphereGeometry(0.065, 14, 10).scale(1, 0.8, 1).translate(0, 0.13, 0); knot.deleteAttribute("uv");
  return mergeGeometries([...parts, knot]);
}

export function buildGifts() {
  const papers = [
    paper("#c3172c", (g) => { g.fillStyle = "#fff4ea"; grid(g, 4, fir); }),
    paper("#f3efe6", (g) => { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? "#c3172c" : "#157347"; g.fillRect(i * 64, 0, 22, 512); } }),
    paper("#12653f", (g) => { g.fillStyle = "#ffd36b"; grid(g, 5, star); }),
    paper("#4527a0", (g) => { g.strokeStyle = "#e8e4ff"; grid(g, 4, flake); }),
    paper("#e2a02c", (g) => { g.fillStyle = "#fff6e0"; grid(g, 7, (q, s) => { q.beginPath(); q.arc(0, 0, s * 0.17, 0, 7); q.fill(); }); }),
    paper("#1668b8", (g) => { g.fillStyle = "#f4f8ff"; grid(g, 5, star); }),
  ];
  const satin = (c) => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.3, sheen: 1, sheenColor: new THREE.Color(c), sheenRoughness: 0.4, clearcoat: 0.4, side: THREE.DoubleSide });
  const gold = satin("#f2b63c"), white = satin("#f5f0ea"), red = satin("#d4182f"), green = satin("#1a9356");
  const bow = bowGeometry(), group = new THREE.Group();
  const RIB = { gold, white, red, green };
  // Развёртка в реальных размерах: рисунок одного масштаба на всех гранях, крышке и коробке
  const boxUV = (geo, y0) => { const p = geo.attributes.position, u = geo.attributes.uv; for (const q of geo.groups) for (let i = q.start; i < q.start + q.count; i++) { const x = p.getX(i), y = p.getY(i) + y0, z = p.getZ(i), f = q.materialIndex; if (f < 2) u.setXY(i, f ? z : -z, y); else if (f < 4) u.setXY(i, x, -z); else u.setXY(i, f === 4 ? x : -x, y); } return geo; };
  const canUV = (geo, r, y0) => { const p = geo.attributes.position, u = geo.attributes.uv, n = geo.attributes.normal, L = Math.max(1, Math.round(TAU * r)); for (let i = 0; i < p.count; i++) if (Math.abs(n.getY(i)) > 0.5) u.setXY(i, p.getX(i), -p.getZ(i)); else u.setXY(i, u.getX(i) * L, p.getY(i) + y0); return geo; };
  for (const [a, d, w, h, dp, pi, ribName, ry, round] of GIFTS) {
    const g = new THREE.Group(), x = Math.sin(a) * d, z = Math.cos(a) * d, rib = RIB[ribName];
    const mat = new THREE.MeshPhysicalMaterial({ map: papers[pi], roughness: 0.42, clearcoat: 0.5, clearcoatRoughness: 0.35 }), L = 0.1, lid = 0.035, lh = h * 0.24;
    const add = (geo, m, y) => { const q = new THREE.Mesh(geo, m); q.position.y = y; q.castShadow = q.receiveShadow = true; g.add(q); return q; };
    const box = (ww, hh, dd, r = 0.03) => new RoundedBoxGeometry(ww, hh, dd, 3, r), rw = Math.min(w, dp) * 0.17;
    if (round) {
      add(canUV(new THREE.CylinderGeometry(w / 2, w / 2, h - 0.02, 48), w / 2, h / 2), mat, h / 2);
      add(new THREE.CylinderGeometry(w / 2 + lid, w / 2 + lid, lh, 48), rib, h - lh / 2 + 0.02);
      add(new THREE.TorusGeometry(w / 2 + lid, 0.014, 8, 48).rotateX(Math.PI / 2), white, h + 0.018);
      add(new THREE.TorusGeometry(w / 2 + lid, 0.014, 8, 48).rotateX(Math.PI / 2), white, h - lh + 0.02);
    } else {
      add(boxUV(box(w, h, dp), h / 2), mat, h / 2);
      add(boxUV(box(w + lid * 2, lh, dp + lid * 2), h - lh / 2), mat, h - lh / 2 + 0.02);
      const e = 0.012;
      add(box(rw, h + e, dp + e * 2, 0.01), rib, h / 2); add(box(w + e * 2, h + e, rw, 0.01), rib, h / 2);
      add(box(rw, lh + e * 2, dp + lid * 2 + e * 2, 0.01), rib, h - lh / 2 + 0.02); add(box(w + lid * 2 + e * 2, lh + e * 2, rw, 0.01), rib, h - lh / 2 + 0.02);
    }
    const b = add(bow, round ? white : rib, h + 0.03); b.scale.setScalar(Math.min(w, dp) * 1.08); b.rotation.y = rnd() * 6;
    g.position.set(x, groundY(x, z) - 0.05, z); g.rotation.y = a + ry;
    group.add(g);
  }
  return group;
}

// ---------- снегопад ----------
export function buildSnowfall(count) {
  const g = new THREE.BufferGeometry(), p = [], s = [];
  for (let i = 0; i < count; i++) { p.push(range(-17, 17), range(0, 18), range(-17, 17)); s.push(rnd(), rnd(), rnd(), rnd()); }
  g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("aS", new THREE.Float32BufferAttribute(s, 4));
  const m = new THREE.Points(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uTime: glow.uTime, uH: { value: 800 }, tDepth: { value: null }, uRes: { value: null }, uFall: { value: new THREE.Vector4(1, 1, 1, 1) } },
    blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    vertexShader: `attribute vec4 aS; uniform vec4 uFall; uniform float uTime, uH; varying float vA, vRot, vBig;
      void main(){ vec3 q = position; float gust = sin(uTime * .21 + q.z * .15) * .8 * uFall.w; q.y = mod(q.y - uTime * uFall.z * (.32 + aS.x * .5 + aS.w * .2), 18.);
      q.x += sin(uTime * (.35 + aS.y * .5) + aS.z * 40.) * .5 + gust * (1. - q.y / 18.); q.z += cos(uTime * (.3 + aS.z * .4) + aS.y * 40.) * .5;
      vec4 v = modelViewMatrix * vec4(q,1.); gl_Position = projectionMatrix * v; float px = uFall.y * (.028 + .085 * pow(aS.w, 3.)) * uH * projectionMatrix[1][1] * .5 / max(-v.z, .1);
      gl_PointSize = clamp(px * 1.5, 1.6, 64.); vBig = smoothstep(9., 18., gl_PointSize); vRot = aS.z * 6.28 + uTime * (aS.x - .5) * 1.4;
      vA = step(aS.y, uFall.x) * (.45 + .5 * aS.w) * smoothstep(18., 15.5, q.y) * smoothstep(.0, .5, q.y) * smoothstep(1.2, 3.5, -v.z) * min(1., px / 1.2); }`,
    // мелкие хлопья мягкие, крупные вблизи превращаются в шестилучевые кристаллы
    fragmentShader: `varying float vA, vRot, vBig; uniform sampler2D tDepth; uniform vec2 uRes; void main(){ if (gl_FragCoord.z > texture2D(tDepth, gl_FragCoord.xy / uRes).r) discard; vec2 p = gl_PointCoord * 2. - 1.; float r = length(p); if (r > 1.) discard;
      float soft = exp(-r * r * 4.5) * (1. - r);
      float a = atan(p.y, p.x) + vRot, s = 1.0472; a = abs(mod(a + s * .5, s) - s * .5); vec2 q = r * vec2(cos(a), sin(a));
      float arm = smoothstep(.055, .02, q.y) * smoothstep(.92, .85, q.x); float b = 0.; for (int i = 0; i < 3; i++) { float c = .34 + float(i) * .2; vec2 w = q - vec2(c, 0.); float t = clamp(dot(w, vec2(.62, .78)), 0., .20 - float(i) * .035); b = max(b, smoothstep(.05, .015, length(w - vec2(.62, .78) * t))); }
      float cr = max(max(arm, b), smoothstep(.2, .1, r)) * .9 + soft * .35;
      gl_FragColor = vec4(vec3(.86,.91,1.), vA * mix(soft * 1.25, cr, vBig)); }`,
  }));
  m.frustumCulled = false;
  return m;
}

// Окружение для бликов на шарах: тёмная комната с цветными огнями
export function buildEnvironment(renderer) {
  const s = new THREE.Scene(), b = (c, k) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide });
  s.add(new THREE.Mesh(new THREE.SphereGeometry(20, 24, 16), b("#1c1750", 1)));
  const floor = new THREE.Mesh(new THREE.CircleGeometry(19, 32).rotateX(-Math.PI / 2), b("#4a5488", 1)); floor.position.y = -6; s.add(floor);
  const soft = new THREE.Mesh(new THREE.PlaneGeometry(9, 6), b("#cfe0ff", 7)); soft.position.set(-9, 9, 9); soft.lookAt(0, 0, 0); s.add(soft);
  const soft2 = new THREE.Mesh(new THREE.PlaneGeometry(4, 8), b("#ffc98a", 5)); soft2.position.set(12, 3, 6); soft2.lookAt(0, 0, 0); s.add(soft2);
  const cols = ["#ffb44a", "#ff3a30", "#3aa0ff", "#45ff70", "#ffd98a"];
  for (let i = 0; i < 40; i++) { const q = new THREE.Mesh(new THREE.SphereGeometry(0.4, 8, 6), b(cols[i % 5], 14)), a = i * 2.4; q.position.set(Math.sin(a) * 10, -5 + (i % 8) * 1.7, Math.cos(a) * 10); s.add(q); }
  const pm = new THREE.PMREMGenerator(renderer), t = pm.fromScene(s, 0.02).texture;
  pm.dispose();
  return t;
}
