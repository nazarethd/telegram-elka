import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { glow } from "./tree.js";
import { strip } from "./world.js";
import { W, PAD, FOOT } from "./card.js";

const TAU = Math.PI * 2, V3 = THREE.Vector3;
export const STYLES = ["felt", "ribbon", "olive", "clip"]; // красный фетр, белая с бантом, зелёная с фольгой, белая со скрепкой
let seed = 77;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const range = (a, b) => a + (b - a) * rnd();
const canvas = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
const tex = (c, srgb, aniso = 8) => { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; return t; };

// ---------- рисунок рамки: цвет, маска фольги и рельеф ----------
function fibres(color, n, S = 384) {
  const c = canvas(S, S), b = canvas(S, S), g = c.getContext("2d"), q = b.getContext("2d");
  g.fillStyle = color; g.fillRect(0, 0, S, S); q.fillStyle = "#777"; q.fillRect(0, 0, S, S);
  for (let i = 0; i < n; i++) {
    const x = rnd() * S, y = rnd() * S, a = rnd() * TAU, l = range(5, 17), l2 = rnd();
    for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) {
      if (x + ox < -20 || x + ox > S + 20 || y + oy < -20 || y + oy > S + 20) continue;
      const path = (k) => { k.beginPath(); k.moveTo(x + ox, y + oy); k.quadraticCurveTo(x + ox + Math.cos(a + 0.8) * l * 0.6, y + oy + Math.sin(a + 0.8) * l * 0.6, x + ox + Math.cos(a) * l, y + oy + Math.sin(a) * l); k.stroke(); };
      g.strokeStyle = l2 > 0.5 ? `rgba(255,170,160,${(l2 - 0.5) * 0.3})` : `rgba(30,0,4,${(0.5 - l2) * 0.42})`; g.lineWidth = 1.1; path(g);
      const v = Math.round(l2 * 255); q.strokeStyle = `rgba(${v},${v},${v},.5)`; q.lineWidth = 1.5; path(q);
    }
  }
  return [c, b];
}
let felt, crinkle;
const FELT = () => (felt ||= fibres("#b3121f", 9000));
const CRINKLE = () => (crinkle ||= (() => { // мятая поверхность фольги
  const c = canvas(256, 256), g = c.getContext("2d"); g.fillStyle = "#c8c8c8"; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 420; i++) { const v = Math.round(range(150, 255)); g.fillStyle = `rgba(${v},${v},${v},.5)`; const x = rnd() * 256, y = rnd() * 256; g.beginPath(); for (let k = 0; k < 4; k++) g.lineTo(x + range(-16, 16), y + range(-16, 16)); g.fill(); }
  return c;
})());

const star = (r) => (g) => { g.beginPath(); for (let i = 0; i < 10; i++) { const q = i % 2 ? r * 0.44 : r, a = (i / 10) * TAU; g.lineTo(Math.sin(a) * q, -Math.cos(a) * q); } g.closePath(); g.fill(); };
const dot = (r) => (g) => { g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill(); };
function flake(g, r) {
  g.lineCap = "round"; g.lineWidth = Math.max(1.6, r * 0.12);
  for (let i = 0; i < 6; i++) { g.rotate(TAU / 6); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -r); for (const q of [0.45, 0.72]) { g.moveTo(0, -r * q); g.lineTo(r * 0.22, -r * (q + 0.2)); g.moveTo(0, -r * q); g.lineTo(-r * 0.22, -r * (q + 0.2)); } g.stroke(); }
}

function paint(style, H, month) {
  const C = canvas(W, H), M = canvas(W, H), B = canvas(W, H), c = C.getContext("2d"), m = M.getContext("2d"), b = B.getContext("2d");
  const rough = (v) => `rgb(0,${Math.round(v * 255)},0)`;
  const foil = (x, y, rot, draw, tone = "gold") => {
    for (const g of [c, m, b]) { g.save(); g.translate(x, y); g.rotate(rot); }
    const f = tone === "gold" ? ["#ffe08a", "#e2a02f", "#fff0b8", "#d08d22"] : ["#ff4a55", "#b50d22", "#ff7a7a", "#a00a1c"];
    const grad = c.createLinearGradient(-60, -30, 60, 30); f.forEach((q, i) => grad.addColorStop(i / 3, q));
    c.fillStyle = c.strokeStyle = grad; draw(c);
    m.fillStyle = m.strokeStyle = "rgb(0,52,255)"; draw(m);
    b.fillStyle = b.strokeStyle = b.createPattern(CRINKLE(), "repeat"); draw(b);
    for (const g of [c, m, b]) g.restore();
  };
  const white = style === "ribbon" || style === "clip";
  m.fillStyle = rough(white ? 0.62 : style === "felt" ? 1 : 0.72); m.fillRect(0, 0, W, H);
  if (style === "felt") {
    const [f, fb] = FELT();
    c.fillStyle = c.createPattern(f, "repeat"); c.fillRect(0, 0, W, H);
    b.fillStyle = b.createPattern(fb, "repeat"); b.fillRect(0, 0, W, H);
    // строчка золотой нитью по краю окна
    for (const g of [c, m, b]) { g.save(); g.setLineDash([13, 9]); g.lineWidth = 3.4; g.lineCap = "round"; }
    foil(0, 0, 0, (g) => g.strokeRect(PAD - 13, PAD - 13, W - 2 * PAD + 26, H - PAD - FOOT + 26));
    for (const g of [c, m, b]) g.restore();
  } else {
    c.fillStyle = style === "olive" ? "#7c8a34" : style === "ribbon" ? "#c9c5bb" : "#c6c2b8"; c.fillRect(0, 0, W, H);
    b.fillStyle = "#808080"; b.fillRect(0, 0, W, H);
    for (let i = 0; i < 5200; i++) { const v = rnd() < 0.5; c.fillStyle = v ? "rgba(255,255,240,.10)" : "rgba(40,35,10,.055)"; c.fillRect(rnd() * W, rnd() * H, range(1, 5), range(1, 2.4)); const q = Math.round(range(105, 150)); b.fillStyle = `rgb(${q},${q},${q})`; b.fillRect(rnd() * W, rnd() * H, range(1, 4), range(1, 3)); }
  }
  const footY = H - FOOT;
  const spots = []; // места под мелочь на полях рамки, без наложений
  const place = (n, r, zone) => { for (let k = 0, tries = 0; k < n && tries < 400; tries++) { const [x, y] = zone(); if (spots.every((s) => Math.hypot(s[0] - x, s[1] - y) > s[2] + r + 7)) { spots.push([x, y, r]); k++; } } return spots.slice(-n); };
  if (style === "olive") {
    c.strokeStyle = "#dfcf8c"; c.lineWidth = 11; c.lineCap = "butt";
    const line = (x0, y0, x1, y1) => { c.beginPath(); c.moveTo(x0, y0); for (let i = 1; i <= 24; i++) { const t = i / 24, n = Math.sin(t * 9 + x0) * 2.2; c.lineTo(x0 + (x1 - x0) * t + (x0 === x1 || Math.abs(x1 - x0) < 60 ? n : 0), y0 + (y1 - y0) * t + (Math.abs(x1 - x0) >= 60 ? n : 0)); } c.stroke(); };
    line(20, 0, 30, H); line(W - 34, 0, W - 18, H);
    line(0, footY + 34, W, footY + 26); line(0, H - 30, W, H - 40);
    for (const x of [96, W - 110]) line(x, footY + 8, x + 8, H);
    for (const x of [100, W - 180]) line(x, 0, x + 3, PAD - 4);
    const month0 = [W / 2, H - 78, 165]; spots.push(month0, [W / 2, 30, 70]);
    const sides = () => { const k = rnd(); return k < 0.3 ? [range(14, W - 14), range(16, PAD - 16)] : k < 0.52 ? [range(12, PAD - 14), range(PAD, footY)] : k < 0.74 ? [range(W - PAD + 14, W - 12), range(PAD, footY)] : [range(16, W - 16), range(footY + 18, H - 14)]; };
    c.strokeStyle = "#fffdf2";
    for (const [x, y] of place(13, 17, sides)) { c.save(); c.translate(x, y); c.rotate(rnd()); flake(c, 16); c.restore(); }
    for (const [x, y] of place(17, 13, sides)) foil(x, y, range(-0.4, 0.4), star(range(9, 14)));
    for (const [x, y] of place(16, 4, sides)) foil(x, y, 0, dot(range(2.5, 4.5)));
  }
  if (white) {
    for (const g of [c, m, b]) g.lineWidth = 4;
    foil(0, 0, 0, (g) => g.strokeRect(PAD - 9, PAD - 9, W - 2 * PAD + 18, H - PAD - FOOT + 18), style === "ribbon" ? "red" : "gold");
    spots.push([W / 2, H - 78, 175]);
    const foot = () => [range(34, W - 34), range(footY + 30, H - 26)];
    if (style === "clip") {
      for (const [x, y] of place(9, 13, foot)) foil(x, y, range(-0.5, 0.5), star(range(9, 16)));
      for (const [x, y] of place(12, 4, foot)) foil(x, y, 0, dot(range(2.5, 5)));
    } else for (const [x, y] of place(8, 5, foot)) foil(x, y, 0, dot(range(2.5, 4.5)), "red");
  }
  for (const g of [c, m, b]) { g.textAlign = "center"; g.font = "600 82px Caveat, cursive"; }
  const my = style === "felt" ? footY + 80 : H - 54;
  foil(W / 2, my, 0, (g) => { g.lineWidth = 2; g.lineJoin = "round"; g.fillText(month, 0, 0); g.strokeText(month, 0, 0); }, style === "ribbon" ? "red" : "gold");
  // Рисунок рамки чуть крупнее по пикселю, как старые игровые текстуры
  return [C, M, B].map((q) => { const s = canvas(Math.round(W / 2), Math.round(H / 2)), g = s.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(q, 0, 0, s.width, s.height); return s; });
}

// Живые блики: полоса света и мелкие искры бегут по фольге при повороте; яркие точки подхватывает bloom
export const look = { uFoil: { value: 1 }, post: new THREE.Color(0.8, 0.8, 0.8) };
function shimmer(mat) {
  mat.onBeforeCompile = (s) => {
    s.uniforms.uTime = glow.uTime; s.uniforms.uFoil = look.uFoil;
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vW;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvW = (modelMatrix * vec4(position, 1.)).xyz;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vW; uniform float uTime, uFoil; float hh(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }")
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
      { vec3 e = normalize(cameraPosition - vW); float ph = dot(e, vec3(9., 5., 9.));
        float sweep = pow(clamp(.5 + .5 * sin(vW.x * 2.1 + vW.y * 3.3 + vW.z * 2.1 + ph + uTime * .8), 0., 1.), 12.);
        vec2 cell = vMapUv * vec2(230., 300.); float r = hh(floor(cell));
        float spark = step(.78, r) * pow(max(0., sin(r * 97. + ph * 5. + uTime * 1.3)), 22.) * smoothstep(.55, .1, length(fract(cell) - .5));
        totalEmissiveRadiance += metalnessFactor * diffuseColor.rgb * (.30 + sweep * 1.1 + spark * 4.5) * uFoil; }`);
  };
  return mat;
}

// ---------- объёмный декор (общие геометрии и материалы) ----------
let kit;
function buildKit(env) {
  const std = (o) => new THREE.MeshStandardMaterial({ envMap: env, envMapIntensity: 1.1, ...o }), phys = (o) => new THREE.MeshPhysicalMaterial({ envMap: env, envMapIntensity: 1.1, ...o });
  const wood = canvas(64, 256); { const g = wood.getContext("2d"); g.fillStyle = "#dcae78"; g.fillRect(0, 0, 64, 256); for (let i = 0; i < 70; i++) { g.strokeStyle = `rgba(${rnd() < 0.6 ? "140,86,42" : "255,226,180"},${range(0.1, 0.4)})`; g.lineWidth = range(0.6, 2.4); const x = rnd() * 64; g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + range(-5, 5), 80, x + range(-5, 5), 170, x + range(-4, 4), 256); g.stroke(); } }
  const washi = canvas(128, 256); { const g = washi.getContext("2d"); g.fillStyle = "#f4e6cf"; g.fillRect(0, 0, 128, 256); for (let i = -6; i < 10; i++) { g.lineWidth = 19; g.strokeStyle = "#c22a26"; const y = i * 44; g.beginPath(); g.moveTo(-10, y + 70); g.lineTo(140, y); g.stroke(); g.lineWidth = 3; g.strokeStyle = "#8d9a4c"; g.beginPath(); g.moveTo(-10, y + 91); g.lineTo(140, y + 21); g.stroke(); } for (let i = 0; i < 900; i++) { g.fillStyle = "rgba(255,255,255,.10)"; g.fillRect(rnd() * 128, rnd() * 256, range(2, 12), 1); } }
  const mat = {
    gold: std({ color: "#f0b13f", metalness: 1, roughness: 0.2, envMapIntensity: 1.9 }),
    bronze: std({ color: "#c08a68", metalness: 1, roughness: 0.32, envMapIntensity: 1.7 }),
    steel: std({ color: "#d9dde6", metalness: 1, roughness: 0.2, envMapIntensity: 1.6 }),
    redMetal: std({ color: "#e0172c", metalness: 0.9, roughness: 0.2, envMapIntensity: 2, emissive: "#5c0610" }),
    satin: phys({ color: "#d3152a", roughness: 0.33, sheen: 1, sheenColor: new THREE.Color("#ff8a8a"), sheenRoughness: 0.35, clearcoat: 0.5, clearcoatRoughness: 0.3, side: THREE.DoubleSide, emissive: "#3c0308" }),
    pearl: phys({ color: "#ffe9e6", roughness: 0.16, clearcoat: 1, iridescence: 0.8, iridescenceIOR: 1.4, emissive: "#50383a", envMapIntensity: 1.5 }),
    berry: phys({ color: "#c90f22", roughness: 0.12, clearcoat: 1, emissive: "#3a0207", envMapIntensity: 1.5 }),
    leaf: phys({ color: "#2f7d3a", roughness: 0.6, side: THREE.DoubleSide, emissive: "#0a2410" }),
    needle: std({ color: "#3f8a4a", roughness: 0.7, side: THREE.DoubleSide, emissive: "#0c2612" }),
    wood: std({ map: tex(wood, true), roughness: 0.7, emissive: "#3a2410" }),
    washi: std({ map: tex(washi, true), roughness: 0.6, side: THREE.DoubleSide, emissive: "#ffffff", emissiveMap: tex(washi, true), emissiveIntensity: 0.12 }),
    cone: std({ color: "#7a4a2e", roughness: 0.65, emissive: "#1c0d06" }),
    dough: std({ color: "#b56a2c", roughness: 0.75, emissive: "#33180a" }),
    icing: std({ color: "#fff7ef", roughness: 0.45, emissive: "#4a4440" }),
    dark: std({ color: "#1c0f06", roughness: 0.6 }),
  };
  // мелкий декор не участвует в ступеньках, иначе он бы рассыпался и мигал
  for (const k in mat) if (!["satin", "wood", "washi"].includes(k)) mat[k].userData.id = "free";
  const ball = (r, x, y, z, sx = 1, sy = 1, sz = 1) => new THREE.SphereGeometry(r, 18, 14).scale(sx, sy, sz).translate(x, y, z);
  const rod = (a, b, r) => { const d = new V3().subVectors(b, a); return new THREE.CylinderGeometry(r, r, d.length(), 8).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), d.clone().normalize())).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); };
  const geo = {};

  // остролист: колючий лист, выгнутый по жилке
  { const s = new THREE.Shape(), P = [[0, 0], [0.028, 0.028], [0.066, 0.03], [0.05, 0.068], [0.084, 0.094], [0.054, 0.12], [0.066, 0.158], [0.03, 0.168], [0, 0.222]];
    s.moveTo(0, 0); for (let i = 1; i < P.length; i++) { const [x0, y0] = P[i - 1], [x, y] = P[i]; s.quadraticCurveTo((x0 + x) / 2 - 0.012, (y0 + y) / 2, x, y); } for (let i = P.length - 2; i >= 0; i--) { const [x0, y0] = P[i + 1], [x, y] = P[i]; s.quadraticCurveTo(-(x0 + x) / 2 + 0.012, (y0 + y) / 2, -x, y); }
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.004, bevelEnabled: true, bevelSize: 0.003, bevelThickness: 0.003, bevelSegments: 2, curveSegments: 5 }), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + Math.abs(p.getX(i)) * 0.42 - p.getY(i) * p.getY(i) * 0.5); g.computeVertexNormals(); geo.leaf = g; }
  // еловая веточка
  { const parts = [rod(new V3(0, 0, 0), new V3(0, 0.4, 0), 0.006)]; for (let i = 0; i < 22; i++) for (const s of [-1, 1]) { const t = i / 21, l = 0.135 * (1 - t * 0.55); parts.push(new THREE.CapsuleGeometry(0.0075, l, 3, 6).translate(0, l / 2, 0).rotateZ(-s * (0.95 - t * 0.35)).rotateX(range(-0.15, 0.2)).translate(0, 0.03 + t * 0.37, 0)); } geo.sprig = mergeGeometries(parts); }
  // прищепка: передняя и задняя половинки, пружина
  { const half = () => { const s = new THREE.Shape(); s.moveTo(-0.042, -0.17); s.lineTo(0.042, -0.17); s.lineTo(0.042, 0.19); s.quadraticCurveTo(0.042, 0.2, 0.03, 0.2); s.lineTo(-0.03, 0.2); s.quadraticCurveTo(-0.042, 0.2, -0.042, 0.19); const g = new THREE.ExtrudeGeometry(s, { depth: 0.028, bevelEnabled: true, bevelSize: 0.005, bevelThickness: 0.005, bevelSegments: 2 }), p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / 0.1 + 0.5, p.getY(i) / 0.4 + 0.5); return g; };
    geo.peg = mergeGeometries([half().rotateX(-0.06).translate(0, 0, 0.055), half().rotateX(0.1).rotateZ(-0.16).translate(0.045, 0.0, -0.045)]);
    geo.spring = mergeGeometries([rod(new V3(-0.055, 0.03, 0.088), new V3(0.055, 0.03, 0.088), 0.006), rod(new V3(-0.055, 0.03, 0.09), new V3(-0.055, 0.045, -0.01), 0.006), rod(new V3(0.055, 0.03, 0.09), new V3(0.055, 0.045, -0.01), 0.006)]); }
  // бумажный скотч с зубчатыми краями
  { const tape = (w, h) => { const s = new THREE.Shape(), n = 9; s.moveTo(-w / 2, -h / 2); for (let i = 1; i <= n; i++) { s.lineTo(-w / 2 + (w * (i - 0.5)) / n, -h / 2 + 0.013); s.lineTo(-w / 2 + (w * i) / n, -h / 2); } for (let i = n; i > 0; i--) { s.lineTo(-w / 2 + (w * i) / n, h / 2); s.lineTo(-w / 2 + (w * (i - 0.5)) / n, h / 2 - 0.013); } s.lineTo(-w / 2, h / 2); const g = new THREE.ShapeGeometry(s), p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / h + 0.5); return g; };
    geo.tape = mergeGeometries([tape(0.165, 0.36).rotateZ(-0.16).translate(0.07, 0.0, 0.058), tape(0.165, 0.42).rotateZ(0.02).translate(-0.02, 0.01, 0.062)]); }
  // бант: две петли, два хвоста, узел
  { const parts = [], side = (z) => new V3(0, 0.25, z).normalize();
    for (const s of [-1, 1]) {
      parts.push(strip((t) => { const a = t * TAU; return [new V3(s * 0.145 * (1 - Math.cos(a)), 0.02 + 0.075 * Math.sin(a) * (0.6 + 0.4 * (1 - Math.cos(a)) / 2) + 0.018 * (1 - Math.cos(a)), 0.03 + 0.03 * Math.sin(a / 2)), new V3(0, 0.35, 1).normalize()]; }, 44, (t) => 0.05 + 0.1 * Math.sin(Math.PI * t)));
      parts.push(strip((t) => [new V3(s * (0.02 + 0.19 * t + 0.018 * Math.sin(t * 7)), -0.02 - 0.15 * t, 0.022 + 0.016 * Math.sin(t * 8)), new V3(1, s * 0.42, 0).normalize()], 28, (t) => 0.05 + 0.045 * t));
    }
    const knot = new THREE.CapsuleGeometry(0.034, 0.03, 6, 16).scale(1, 1, 0.8).translate(0, 0.012, 0.055); knot.deleteAttribute("uv"); parts.push(knot);
    geo.bow = mergeGeometries(parts);
    geo.sash = strip((t) => [new V3(-0.5 + t, 0, 0.004 * Math.sin(t * 20)), new V3(0, 1, 0)], 40, () => 1); void side; }
  // скрепка
  { const p = [], r = 0.05, add = (x, y, z) => p.push(new V3(x, y, z)), arc = (cx, cy, R, a0, a1, z) => { for (let i = 0; i <= 8; i++) { const a = a0 + ((a1 - a0) * i) / 8; add(cx + Math.cos(a) * R, cy + Math.sin(a) * R, z); } };
    add(r * 0.62, -0.02, 0.066); add(r * 0.62, -0.17, 0.066); arc(0, -0.2, r * 0.62, 0, -Math.PI, 0.066); add(-r * 0.62, -0.05, 0.066); add(-r * 0.62, 0.05, 0.05); arc(0.012, 0.09, r * 0.86, Math.PI, 0, 0.03); add(r * 1.1, 0.02, -0.004); add(r * 1.1, -0.1, -0.014); arc(0.0, -0.13, r * 1.08, 0, -Math.PI, -0.014); add(-r * 1.08, -0.02, -0.012);
    geo.clip = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p, false, "centripetal"), 160, 0.0088, 10); }
  // бубенчик
  geo.bell = mergeGeometries([ball(0.046, 0, 0, 0.04), new THREE.TorusGeometry(0.047, 0.005, 8, 28).rotateX(Math.PI / 2).translate(0, 0.006, 0.04), new THREE.TorusGeometry(0.014, 0.005, 8, 16).translate(0, 0.055, 0.04)]);
  geo.bellSlot = mergeGeometries([ball(0.009, -0.017, -0.012, 0.081), ball(0.009, 0.017, -0.012, 0.081), new THREE.BoxGeometry(0.034, 0.006, 0.008).translate(0, -0.012, 0.084)].map((g) => (g.index ? g : g)));
  // подвески: снежинка, шишка, пряник, барабан
  { const parts = [], R = 0.1; for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU, at = (r, da = 0) => new V3(Math.sin(a + da) * r, Math.cos(a + da) * r, 0); parts.push(rod(new V3(), at(R), 0.0085)); for (const q of [0.05, 0.075]) for (const s of [-1, 1]) parts.push(rod(at(q), at(q + 0.026, (s * 0.02) / q), 0.0065)); parts.push(ball(0.012, ...at(R).toArray())); } parts.push(ball(0.02, 0, 0, 0, 1, 1, 0.7), new THREE.TorusGeometry(0.017, 0.005, 8, 18).translate(0, R + 0.022, 0)); geo.flake = mergeGeometries(parts); }
  { const parts = [ball(0.05, 0, 0, 0, 0.8, 1.25, 0.8)]; for (let i = 0; i < 70; i++) { const t = i / 69, y = 0.075 - t * 0.15, r = 0.056 * Math.sqrt(Math.max(0.05, 1 - Math.pow((y + 0.012) / 0.092, 2))), a = i * 2.39996; parts.push(new THREE.SphereGeometry(0.017, 8, 6).scale(1, 0.36, 1.25).rotateX(-0.55).translate(0, 0, r).rotateY(a).translate(0, y, 0)); } geo.cone = mergeGeometries(parts); geo.coneRing = new THREE.TorusGeometry(0.014, 0.004, 8, 16).translate(0, 0.095, 0); }
  { const limb = (x, y, a, l) => new THREE.CapsuleGeometry(0.03, l, 6, 14).rotateZ(a).scale(1, 1, 0.55).translate(x, y, 0);
    geo.ginger = mergeGeometries([ball(0.056, 0, 0.085, 0, 1, 0.95, 0.42), new THREE.CapsuleGeometry(0.043, 0.045, 8, 18).scale(1, 1, 0.5).translate(0, -0.005, 0), limb(-0.062, 0.018, 1.15, 0.05), limb(0.062, 0.018, -1.15, 0.05), limb(-0.036, -0.075, -0.35, 0.045), limb(0.036, -0.075, 0.35, 0.045)]);
    const wav = (x0, y0, x1, y1) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 7 }, (_, i) => new V3(x0 + ((x1 - x0) * i) / 6, y0 + ((y1 - y0) * i) / 6 + (i % 2 ? 0.006 : -0.004), 0.018))), 24, 0.0035, 6);
    geo.icing = mergeGeometries([wav(-0.093, 0.052, -0.076, 0.006), wav(0.093, 0.052, 0.076, 0.006), wav(-0.068, -0.09, -0.022, -0.104), wav(0.068, -0.09, 0.022, -0.104), ball(0.007, -0.019, 0.098, 0.023), ball(0.007, 0.019, 0.098, 0.023), ball(0.0065, 0, 0.0, 0.023), ball(0.0065, 0, -0.025, 0.023), new THREE.TorusGeometry(0.024, 0.0035, 6, 16, Math.PI * 0.8).rotateZ(Math.PI * 1.1).translate(0, 0.082, 0.022)]);
    geo.tie = mergeGeometries([ball(0.013, -0.015, 0.033, 0.024, 1.25, 0.9, 0.6), ball(0.013, 0.015, 0.033, 0.024, 1.25, 0.9, 0.6), ball(0.007, 0, 0.033, 0.028)]); }
  { geo.drum = new THREE.CylinderGeometry(0.07, 0.07, 0.085, 32); geo.drumHead = mergeGeometries([new THREE.CylinderGeometry(0.066, 0.066, 0.1, 32)]);
    const p = Array.from({ length: 21 }, (_, i) => { const a = (i / 20) * TAU; return new V3(Math.sin(a) * 0.072, i % 2 ? 0.036 : -0.036, Math.cos(a) * 0.072); }), zig = []; for (let i = 0; i < 20; i++) zig.push(rod(p[i], p[i + 1], 0.0032));
    geo.drumTrim = mergeGeometries([new THREE.TorusGeometry(0.071, 0.007, 8, 36).rotateX(Math.PI / 2).translate(0, 0.045, 0), new THREE.TorusGeometry(0.071, 0.007, 8, 36).rotateX(Math.PI / 2).translate(0, -0.045, 0), ...zig]); }
  geo.berries = mergeGeometries([ball(0.031, -0.018, 0.016, 0.03), ball(0.031, 0.034, -0.012, 0.034), ball(0.028, -0.014, -0.034, 0.036)]);
  geo.pearl = new THREE.SphereGeometry(1, 16, 12);
  return { mat, geo };
}
// Золотой шнур из двух перевитых нитей
function cord(fn, len) {
  const strand = (ph) => new THREE.TubeGeometry(new (class extends THREE.Curve { getPoint(t, v = new V3()) { const [x, y] = fn(t), a = t * len * 95 + ph; return v.set(x, y + Math.sin(a) * 0.0055, 0.006 + Math.cos(a) * 0.0055); } })(), 230, 0.0062, 5);
  return mergeGeometries([strand(0), strand(Math.PI)]);
}

// ---------- сборка карточки ----------
export function buildCard({ post, H, month }, style, w, env, aniso) {
  kit ||= buildKit(env);
  const { mat, geo } = kit, h = (w * H) / W, k = w / 1.5, D = 0.046, group = new THREE.Group(), own = [];
  const X = (px) => (px / W - 0.5) * w, Y = (py) => (-py / H) * h;
  const add = (g, m, x = 0, y = 0, z = 0, s = k, rz = 0, shadow = true) => { const q = new THREE.Mesh(g, m); q.position.set(x, y, z); q.scale.setScalar(s); q.rotation.z = rz; q.castShadow = shadow; group.add(q); return q; };

  const map = tex(post, true, aniso);
  const win = new THREE.PlaneGeometry(X(W - PAD) - X(PAD) + 0.004, Y(PAD) - Y(H - FOOT) + 0.004);
  // Сам пост не зависит от света сцены: текст читается так же, как в Telegram
  const face = new THREE.MeshBasicMaterial({ map, fog: false }); face.color = look.post;
  add(win, face, 0, (Y(PAD) + Y(H - FOOT)) / 2, 0.02, 1, 0, false);
  const backMat = new THREE.MeshStandardMaterial({ color: style === "felt" ? "#8d0f1a" : style === "olive" ? "#69752b" : "#efe9dd", roughness: 0.9 });
  const back = new THREE.BoxGeometry(w * 0.985, h * 0.985, 0.014); add(back, backMat, 0, -h / 2, 0.008, 1);

  const r = 0.012, s = new THREE.Shape(), rect = (p, x0, y0, x1, y1) => { p.moveTo(x0, y0); p.lineTo(x1, y0); p.lineTo(x1, y1); p.lineTo(x0, y1); p.closePath(); };
  rect(s, -w / 2 + r, -h + r, w / 2 - r, -r);
  const hole = new THREE.Path(); rect(hole, X(PAD) - 0.004, Y(H - FOOT) - 0.004, X(W - PAD) + 0.004, Y(PAD) + 0.004); s.holes.push(hole);
  const fg = new THREE.ExtrudeGeometry(s, { depth: D - 0.02, bevelEnabled: true, bevelSize: style === "felt" ? 0.012 : 0.006, bevelThickness: style === "felt" ? 0.012 : 0.005, bevelSegments: 4 }), p = fg.attributes.position, u = fg.attributes.uv;
  for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / w + 0.5, 1 + p.getY(i) / h);
  const [C, M, B] = paint(style, H, month), cm = tex(C, true, aniso), mm = tex(M, false, aniso), bm = tex(B, false, aniso);
  cm.magFilter = mm.magFilter = THREE.NearestFilter;
  const frame = shimmer(new THREE.MeshStandardMaterial({ map: cm, metalnessMap: mm, roughnessMap: mm, bumpMap: bm, bumpScale: style === "felt" ? 3.2 : 1.1, metalness: 1, roughness: 1, envMap: env, envMapIntensity: 1.25, emissive: "#ffffff", emissiveMap: cm, emissiveIntensity: style === "felt" ? 0.2 : 0.13 }));
  add(fg, frame, 0, 0, 0.018, 1);
  own.push(map, win, face, backMat, back, fg, cm, mm, bm, frame);

  const F = 0.056; // лицевая плоскость рамки
  if (style === "felt") {
    const fy = Y(H - FOOT), fh = fy + h, wave = (y0, a, ph) => (t) => [(-0.5 + t) * w * 0.985, -h + fh * y0 + fh * a * Math.sin(t * 9.5 + ph) + fh * 0.03 * t];
    const waves = [wave(0.23, 0.085, 0), wave(0.11, 0.06, 1.1)];
    for (const f of waves) { const c = cord(f, w); own.push(c); add(c, mat.gold, 0, 0, F, 1, 0, false); }
    for (const [t, i] of [[0.13, 0], [0.86, 0]]) { const [x, y] = waves[i](t); add(geo.bell, mat.gold, x, y, F - 0.008, k); add(geo.bellSlot, mat.dark, x, y, F - 0.008, k, 0, false); }
    for (const t of [0.3, 0.71]) { const [x, y] = waves[0](t); for (const a of [1.15, -1.15]) add(geo.leaf, mat.leaf, x, y, F + 0.004, k * 0.42, a, false); add(geo.berries, mat.berry, x, y, F, k * 0.42, 0, false); }
    const pearls = [[0.06, 0.62], [0.15, 0.8], [0.24, 0.52], [0.93, 0.74], [0.82, 0.86], [0.76, 0.55], [0.42, 0.13], [0.58, 0.05], [0.5, 0.06], [0.95, 0.18], [0.05, 0.1], [0.33, 0.07]];
    pearls.forEach(([x, y], i) => add(geo.pearl, mat.pearl, (x - 0.5) * w, -h + fh * y, F + 0.004, k * (i % 3 ? 0.012 : 0.018), 0, false));
    add(geo.peg, mat.wood, -0.03 * k, 0.03 * k, 0.012); add(geo.spring, mat.steel, -0.03 * k, 0.03 * k, 0.012);
    add(geo.sprig, mat.needle, -0.03 * k, -0.02 * k, 0.108, k * 0.95, 0.92); add(geo.leaf, mat.leaf, 0.02 * k, -0.01 * k, 0.112, k * 1.05, -1.2); add(geo.leaf, mat.leaf, 0.01 * k, -0.03 * k, 0.106, k * 0.8, -2.0);
    add(geo.berries, mat.berry, -0.02 * k, -0.035 * k, 0.1, k * 1.05);
    const y = -h - 0.13 * k;
    const charm = (x, dy) => add(geo.coneRing, mat.gold, x, y + dy - 0.02 * k, 0.03, k * 1.1, 0, false);
    const gx = w * 0.19, dx = w * 0.37;
    add(geo.ginger, mat.dough, gx, y - 0.035 * k, 0.03, k * 0.95, 0.08); add(geo.icing, mat.icing, gx, y - 0.035 * k, 0.03, k * 0.95, 0.08, false); add(geo.tie, mat.berry, gx, y - 0.035 * k, 0.03, k * 0.95, 0.08, false); charm(gx - 0.008 * k, 0.035 * k);
    for (const [g, m] of [[geo.drum, mat.redMetal], [geo.drumHead, mat.icing], [geo.drumTrim, mat.gold]]) { const q = add(g, m, dx, y, 0.035, k * 0.95, -0.1, g === geo.drum); q.rotation.x = 0.3; } charm(dx, 0.0);
  } else if (style === "olive") {
    add(geo.tape, mat.washi, 0, 0.0, 0.004, k, 0.03);
    add(geo.flake, mat.bronze, w * 0.29, -h - 0.075 * k, 0.05, k * 1.05, 0.12); add(geo.cone, mat.cone, w * 0.42, -h - 0.07 * k, 0.05, k * 1.0, -0.12); add(geo.coneRing, mat.bronze, w * 0.42, -h - 0.07 * k, 0.05, k, -0.12, false);
  } else if (style === "ribbon") {
    const sash = new THREE.Mesh(geo.sash, mat.satin); sash.scale.set(w * 1.012, 0.062 * k, 1); sash.position.set(0, -0.052 * k, F + 0.008); group.add(sash);
    add(geo.bow, mat.satin, 0, -0.02 * k, F, k * 1.05);
  } else {
    add(geo.clip, mat.redMetal, w * 0.36, 0.02 * k, 0.006, k * 1.2, -0.1);
    for (const [a, sz] of [[0.55, 0.95], [-0.75, 0.85]]) add(geo.leaf, mat.leaf, w * 0.4, -h + 0.075 * k, F + 0.012, k * sz * 0.8, a);
    add(geo.sprig, mat.needle, w * 0.4, -h + 0.07 * k, F + 0.006, k * 0.6, 1.35); add(geo.berries, mat.berry, w * 0.4, -h + 0.08 * k, F, k * 0.85);
  }
  return { group, w, h, dispose: () => own.forEach((o) => o.dispose()) };
}
