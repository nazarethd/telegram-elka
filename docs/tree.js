import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";

// ---------- общее ----------
let seed = 20261;
export const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const range = (a, b) => a + (b - a) * rnd();
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const TAU = Math.PI * 2;

export const BASE = 1.05, HEIGHT = 9.1, TOP = BASE + HEIGHT, SPREAD = 3.75;
export const SLOPE = 0.33;

// Общие для всех огоньков уровни яркости: три группы дышат в разных фазах
export const glow = { uG: { value: new THREE.Vector3(1, 1, 1) }, uTime: { value: 0 }, uOnTree: { value: 1 }, uFluff: { value: 1 }, uTint: { value: new THREE.Color(1, 1, 1) }, uBall: { value: 1 }, uSpark: { value: 1 } };
const TREE_ID = 0.31;

// ---------- ярусы ели ----------
const envelope = (h) => SPREAD * Math.pow(1 - h, 1.12) + 0.05;
const TIERS = [
  [0.0, 0.25, 9], [0.1, 0.36, 9], [0.205, 0.47, 8], [0.315, 0.58, 8], [0.43, 0.7, 7], [0.55, 0.83, 7], [0.675, 1.0, 6],
].map(([h0, h1, n], i, all) => {
  const last = i === all.length - 1;
  const cuts = []; // неровные границы лап
  let a = rnd() * TAU;
  const w = Array.from({ length: n }, () => range(0.75, 1.25)), sum = w.reduce((x, y) => x + y);
  for (let k = 0; k < n; k++) { cuts.push({ a, w: (w[k] / sum) * TAU, len: range(0.9, 1.13), lift: range(0.02, 0.2), bend: range(-0.22, 0.22) }); a += (w[k] / sum) * TAU; }
  return { y0: BASE + h0 * HEIGHT, y1: BASE + h1 * HEIGHT, r0: envelope(h0), r1: last ? 0.015 : envelope(h1) * 0.6, cuts, last, ph: rnd() * 9 };
});

function lobe(t, a) {
  for (const c of t.cuts) {
    const d = (((a - c.a) % TAU) + TAU) % TAU;
    if (d < c.w) { const u = (d / c.w) * 2 - 1; return [u, c]; }
  }
  return [1, t.cuts[0]];
}

// Точка поверхности яруса: a — угол, v — от верха (0) до края лапы (1), дальше 1 край подворачивается внутрь
export function tierPoint(t, a, v, out = new THREE.Vector3()) {
  const [u, c] = lobe(t, a);
  const p = 1 - Math.pow(Math.abs(u), 1.7);
  const s = Math.min(v, 1) * ((t.last ? 0.86 : 0.76) + 0.27 * p * c.len);
  const flare = 0.42 * s + 0.58 * Math.pow(s, 1.9);
  let r = t.r1 + (t.r0 - t.r1) * flare;
  let y = t.y1 - (t.y1 - t.y0) * Math.pow(s, 0.92);
  const k = s * s;
  r *= 1 - 0.13 * (1 - p) * k;                                  // складка между лапами
  y += c.lift * t.r0 * 0.33 * smooth(0.72, 1.12, s) - 0.05 * t.r0 * (1 - p) * k; // кончик приподнят
  r += (0.018 * Math.sin(a * 23 + t.ph + s * 5) + 0.012 * Math.sin(a * 41 + t.ph * 2 - s * 7)) * k * t.r0 * 0.55; // мелкие пряди
  y += 0.025 * Math.sin(a * 31 + t.ph + s * 9) * k;
  if (v > 1) { const e = (v - 1) / 0.16; r -= (0.1 * Math.sin(e * Math.PI * 0.5) + 0.5 * Math.max(0, e - 1)) * (0.5 + t.r0 * 0.22); y -= 0.055 * Math.sin(Math.min(e, 2) * Math.PI * 0.5) - 0.12 * Math.max(0, e - 1); }
  const b = a + c.bend * 0.16 * k * p;
  return out.set(Math.sin(b) * r, y, Math.cos(b) * r);
}

// Таблица внешнего радиуса кроны: по ней ложатся гирлянды, игрушки и карточки
const NY = 240, NA = 360, table = new Float32Array(NY * NA);
{
  const p = new THREE.Vector3();
  for (const t of TIERS) for (let i = 0; i < 540; i++) for (let j = 0; j <= 130; j++) {
    tierPoint(t, (i / 540) * TAU, j / 130, p);
    const yi = Math.round(((p.y - BASE + 0.6) / (HEIGHT + 0.6)) * (NY - 1)), ai = Math.floor((((Math.atan2(p.x, p.z) / TAU) + 1) % 1) * NA) % NA;
    if (yi < 0 || yi >= NY) continue;
    const k = yi * NA + ai, r = Math.hypot(p.x, p.z);
    if (r > table[k]) table[k] = r;
  }
}
export function crownRadius(y, a, spreadA = 1, spreadY = 1) {
  const yi = Math.round(((y - BASE + 0.6) / (HEIGHT + 0.6)) * (NY - 1)), ai = Math.floor((((a / TAU) % 1) + 1) % 1 * NA);
  let r = 0;
  for (let i = -spreadY; i <= spreadY; i++) for (let j = -spreadA; j <= spreadA; j++) {
    const yy = yi + i;
    if (yy >= 0 && yy < NY) r = Math.max(r, table[yy * NA + ((ai + j + NA) % NA)]);
  }
  return r;
}

// ---------- гирлянды: пути ----------
function ringPath(h, sag, swags, tilt, lift) {
  const pts = [], n = 220, ph = rnd() * TAU;
  const raw = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    const y = BASE + h * HEIGHT + tilt * Math.sin(a + ph) - sag * Math.pow(Math.abs(Math.sin((a * swags) / 2 + ph)), 1.6);
    raw.push([a, y, crownRadius(y, a, 5, 1)]);
  }
  for (let i = 0; i < n; i++) {
    let r = 0, m = 0;
    for (let k = -4; k <= 4; k++) { const q = raw[(i + k + n) % n][2]; r += q; m = Math.max(m, q); }
    r = r / 9 * 0.45 + m * 0.55 + lift;
    pts.push(new THREE.Vector3(Math.sin(raw[i][0]) * r, raw[i][1], Math.cos(raw[i][0]) * r));
  }
  return new THREE.CatmullRomCurve3(pts, true);
}
const LIGHT_RINGS = [[0.045, 0.2, 9], [0.175, 0.2, 8], [0.4, 0.17, 7], [0.565, 0.13, 6], [0.71, 0.1, 5], [0.835, 0.05, 3]].map(([h, s, n]) => ringPath(h, s, n, 0.07, 0.13));
const BEAD_RINGS = [[0.115, 0.17, 7], [0.3, 0.16, 6], [0.49, 0.12, 5], [0.64, 0.09, 4]].map(([h, s, n]) => ringPath(h, s, n, 0.05, 0.13));

const BULB_COLORS = ["#ffb44a", "#ff2f2a", "#36a2ff", "#3dff6a", "#ffd98a", "#ff4fa0"].map((c) => new THREE.Color(c));
export const bulbs = [];
{
  const up = new THREE.Vector3(0, 1, 0);
  let k = 0;
  for (const path of LIGHT_RINGS) {
    const n = Math.round(path.getLength() / 0.3);
    for (let i = 0; i < n; i++, k++) {
      const p = path.getPointAt((i + rnd() * 0.25) / n), out = new THREE.Vector3(p.x, 0, p.z).normalize();
      const dir = out.clone().multiplyScalar(0.75).addScaledVector(up, rnd() < 0.5 ? -0.8 : 0.55).normalize();
      bulbs.push({ p: p.clone().addScaledVector(dir, 0.075), dir, base: p, c: BULB_COLORS[(k * 7 + Math.floor(rnd() * 2)) % 6], g: k % 3 });
    }
  }
}

// ---------- запечённый свет огоньков ----------
// Для каждой вершины считаем, сколько света даёт каждая группа лампочек; яркость группы потом меняется в шейдере
export function bakeGlow(geo, reach = 1.25, power = 0.05) {
  const pos = geo.attributes.position, nor = geo.attributes.normal, n = pos.count;
  const g = [0, 1, 2].map(() => new Float32Array(n * 3));
  const sorted = [...bulbs].sort((a, b) => a.p.y - b.p.y), ys = sorted.map((b) => b.p.y);
  for (let i = 0; i < n; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), nx = nor.getX(i), ny = nor.getY(i), nz = nor.getZ(i);
    let lo = 0, hi = ys.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (ys[m] < y - reach) lo = m + 1; else hi = m; }
    for (let k = lo; k < ys.length && ys[k] < y + reach; k++) {
      const b = sorted[k], dx = b.p.x - x, dy = b.p.y - y, dz = b.p.z - z, d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > reach * reach) continue;
      const d = Math.sqrt(d2) + 1e-4, l = Math.max(0, (dx * nx + dy * ny + dz * nz) / d * 0.75 + 0.25);
      const e = (l * power * (1 - d / reach) ** 2) / (d2 + 0.012), a = g[b.g];
      a[i * 3] += b.c.r * e; a[i * 3 + 1] += b.c.g * e; a[i * 3 + 2] += b.c.b * e;
    }
  }
  g.forEach((a, i) => geo.setAttribute("glow" + i, new THREE.BufferAttribute(a, 3)));
  return geo;
}
export function withGlow(mat, { rim = 0, extra = "", header = "", soft = false, tint = false } = {}) {
  mat.userData.variant = [rim, extra.length, soft, tint].join();
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, glow);
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec3 glow0, glow1, glow2; uniform vec3 uG; varying vec3 vGlow; varying vec3 vWorld;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvGlow = glow0 * uG.x + glow1 * uG.y + glow2 * uG.z; vWorld = (modelMatrix * vec4(position, 1.)).xyz;");
    if (soft) { // хвоя освещается по нормали лапы, а не каждой иголки: крона выглядит мягкой и пышной
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec3 aN; uniform float uFluff;").replace("#include <begin_vertex>", "#include <begin_vertex>\ntransformed *= uFluff;")
        .replace("#include <defaultnormal_vertex>", "#include <defaultnormal_vertex>\ntransformedNormal = normalize(normalize(transformedNormal) * .35 + normalMatrix * aN);");
      s.fragmentShader = s.fragmentShader.replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\nnormal = normalize(vNormal);");
    }
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vGlow; varying vec3 vWorld; uniform float uTime, uOnTree, uSpark; uniform vec3 uTint;\n" + header)
      .replace("#include <color_fragment>", "#include <color_fragment>" + (tint ? "\ndiffuseColor.rgb *= uTint;" : ""))
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
        totalEmissiveRadiance += vGlow * uOnTree * (diffuseColor.rgb * 2.6 + .02);
        ${rim ? `totalEmissiveRadiance += vec3(.16,.30,.62) * pow(clamp(1. - abs(dot(normal, normalize(vViewPosition))), 0., 1.), 3.5) * ${rim.toFixed(3)} * diffuseColor.g * 4.;` : ""}
        ${extra}`);
  };
  return mat;
}

// ---------- крона ----------
function strandTextures() {
  const S = 1024, col = document.createElement("canvas"), bump = document.createElement("canvas");
  for (const c of [col, bump]) { c.width = c.height = S; }
  const a = col.getContext("2d"), b = bump.getContext("2d");
  a.fillStyle = "#b9b9b9"; a.fillRect(0, 0, S, S);
  b.fillStyle = "#505050"; b.fillRect(0, 0, S, S);
  a.lineCap = b.lineCap = "round";
  // Хвоинки: короткие штрихи вдоль лапы, расходящиеся в стороны
  for (let i = 0; i < 15000; i++) {
    const x = rnd() * S, y = rnd() * S, l = range(16, 52), dx = range(-0.42, 0.42) * l, k = i / 15000;
    const g = Math.round(90 + 165 * (0.25 * k + 0.75 * rnd()));
    for (const ox of [0, x < 60 ? S : x > S - 60 ? -S : null]) for (const oy of [0, y > S - 60 ? -S : null]) {
      if (ox === null || oy === null) continue;
      a.strokeStyle = `rgba(${g * 0.93},${g},${g * 0.86},.55)`; a.lineWidth = range(1.2, 3);
      a.beginPath(); a.moveTo(x + ox, y + oy); a.quadraticCurveTo(x + ox + dx * 0.25, y + oy + l * 0.55, x + ox + dx, y + oy + l); a.stroke();
      b.strokeStyle = `rgba(${g},${g},${g},.8)`; b.lineWidth = range(1.4, 3.2);
      b.beginPath(); b.moveTo(x + ox, y + oy); b.quadraticCurveTo(x + ox + dx * 0.25, y + oy + l * 0.55, x + ox + dx, y + oy + l); b.stroke();
    }
  }
  return [col, bump].map((c, i) => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (!i) t.colorSpace = THREE.SRGBColorSpace; return t; });
}

function crownGeometry() {
  const geos = [], p = new THREE.Vector3(), color = new THREE.Color(), deep = new THREE.Color("#04241f"), mid = new THREE.Color("#1f8238"), tip = new THREE.Color("#62c766");
  TIERS.forEach((t, ti) => {
    const A = Math.round(210 + t.r0 * 75), V = 40, vs = [];
    for (let j = 0; j <= V; j++) vs.push(j <= V - 7 ? Math.pow(j / (V - 7), 0.85) : 1 + ((j - V + 7) / 7) * 0.36);
    const pos = [], uv = [], col = [], idx = [], rep = Math.max(2, Math.round(t.r0 * 3.2));
    for (let j = 0; j <= V; j++) for (let i = 0; i <= A; i++) {
      const a = ((i % A) / A) * TAU, v = vs[j];
      tierPoint(t, a, v, p);
      pos.push(p.x, p.y, p.z);
      uv.push((i / A) * rep, 1 - v * (t.y1 - t.y0) * 0.42);
      const [u] = lobe(t, a), q = 1 - Math.pow(Math.abs(u), 1.7);
      const open = t.last ? 1 : smooth(0.28, 0.72, v);             // под верхним ярусом темно
      const s = open * (0.42 + 0.58 * q) * (v > 1 ? Math.max(0.1, 1 - (v - 1) * 4.5) : 1);
      color.copy(deep).lerp(mid, s).lerp(tip, smooth(0.6, 1, v) * q * (v > 1.05 ? 0 : 0.55) + (t.last ? 0.12 : 0));
      const n = 0.88 + 0.12 * Math.sin(a * 5 + ti * 2 + v * 3);
      col.push(color.r * n, color.g * n, color.b * n);
    }
    for (let j = 0; j < V; j++) for (let i = 0; i < A; i++) { const k = j * (A + 1) + i, m = k + A + 1; idx.push(k, m, k + 1, m, m + 1, k + 1); }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const N = g.attributes.normal; // сшиваем нормали на стыке
    for (let j = 0; j <= V; j++) { const k = j * (A + 1), m = k + A, x = N.getX(k) + N.getX(m), y = N.getY(k) + N.getY(m), z = N.getZ(k) + N.getZ(m), l = Math.hypot(x, y, z) || 1; N.setXYZ(k, x / l, y / l, z / l); N.setXYZ(m, x / l, y / l, z / l); }
    geos.push(g);
  });
  return bakeGlow(mergeGeometries(geos));
}

// Хвоя: десятки тысяч иголок пучками по всей кроне, гуще и длиннее к краям лап
function needles(density) {
  const pos = [], col = [], BL = 13;
  for (let i = 0; i < BL; i++) {
    const a = (i / BL) * TAU + range(-0.3, 0.3), open = range(0.22, 0.85), l = range(0.65, 1), w = range(0.034, 0.05);
    const d = [Math.sin(a) * Math.sin(open), Math.cos(open), Math.cos(a) * Math.sin(open)], q = [Math.cos(a) * w, 0, -Math.sin(a) * w];
    pos.push(-q[0], 0, -q[2], q[0], 0, q[2], d[0] * l, d[1] * l, d[2] * l);
    col.push(0.42, 0.42, 0.42, 0.42, 0.42, 0.42, 1.35, 1.4, 1.2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  const mats = [], cols = [], P = [], NN = [], o = new THREE.Object3D(), p = new THREE.Vector3(), q = new THREE.Vector3(), r = new THREE.Vector3(), n = new THREE.Vector3(), d = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color();
  for (const t of TIERS) {
    const count = Math.round((t.r0 * 1050 + 260) * density);
    for (let i = 0; i < count; i++) {
      const a = ((i + rnd()) / count) * TAU * 7, k = rnd(), v = t.last ? 0.06 + 0.94 * Math.sqrt(k) : k < 0.34 ? range(0.93, 1.02) : 0.3 + 0.66 * Math.pow((k - 0.34) / 0.66, 0.65);
      tierPoint(t, a, v, p); tierPoint(t, a, v - 0.04, q); tierPoint(t, a + 0.02, v, r);
      d.subVectors(p, q).normalize(); n.crossVectors(r.sub(p), d).normalize();
      if (n.x * p.x + n.z * p.z < 0) n.negate();
      const edge = v > 0.92, [u] = lobe(t, a), lob = 1 - Math.pow(Math.abs(u), 1.7);
      d.addScaledVector(n, edge ? range(0.0, 0.45) : range(0.3, 0.75)).add(q.set(range(-0.25, 0.25), range(-0.1, 0.1), range(-0.25, 0.25))).normalize();
      o.position.copy(p).addScaledVector(n, -0.02);
      o.quaternion.setFromUnitVectors(up, d); o.rotateY(rnd() * TAU);
      o.scale.setScalar((edge ? range(0.2, 0.34) : range(0.17, 0.27)) * (t.last ? 0.45 + 0.5 * v : 0.72 + t.r0 * 0.09));
      o.updateMatrix(); mats.push(o.matrix.clone());
      const sh = (t.last ? 1 : smooth(0.24, 0.66, v)) * (0.5 + 0.5 * lob);
      cols.push(c.setHSL(range(0.29, 0.365), range(0.5, 0.72), (0.035 + range(0.12, 0.19) * sh)).clone());
      P.push(p.x, p.y, p.z); NN.push(n.x, n.y + 0.12, n.z);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(NN, 3));
  bakeGlow(g);
  for (const k of ["glow0", "glow1", "glow2"]) geo.setAttribute(k, new THREE.InstancedBufferAttribute(g.attributes[k].array, 3));
  geo.setAttribute("aN", new THREE.InstancedBufferAttribute(new Float32Array(NN), 3));
  const m = new THREE.InstancedMesh(geo, withGlow(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.68, side: THREE.DoubleSide, envMapIntensity: 0.6 }), { soft: true, rim: 0.12, tint: true }), mats.length);
  m.material.userData.id = TREE_ID;
  mats.forEach((mm, i) => { m.setMatrixAt(i, mm); m.setColorAt(i, cols[i]); });
  m.receiveShadow = true; m.castShadow = true;
  return m;
}

// ---------- игрушки ----------
function instanced(geo, mat, list) {
  const m = new THREE.InstancedMesh(geo, mat, list.length);
  list.forEach((x, i) => { m.setMatrixAt(i, x.m); if (x.c) m.setColorAt(i, x.c); });
  m.castShadow = true;
  m.userData.list = list;
  return m;
}
function canvasTexture(w, h, draw) {
  const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.NearestFilter;
  return t;
}
const stripes = (w, colors) => canvasTexture(w, w, (g) => {
  const n = colors.length, s = w / n;
  for (let i = -n; i < n * 2; i++) { g.fillStyle = colors[((i % n) + n) % n]; g.beginPath(); g.moveTo(i * s, 0); g.lineTo((i + 1) * s + 0.6, 0); g.lineTo((i + 1) * s + w + 0.6, w); g.lineTo(i * s + w, w); g.fill(); }
});

function ornaments(group) {
  const hang = [], o = new THREE.Object3D(), p = new THREE.Vector3();
  TIERS.forEach((t, ti) => {
    const n = Math.round(4 + t.r0 * (t.last ? 6 : 8.2));
    for (let i = 0; i < n; i++) {
      const a = ((i + range(0.1, 0.9)) / n) * TAU, edge = i % 5 < 2, v = edge ? 0.985 : t.last ? range(0.38, 0.9) : range(0.55, 0.9);
      tierPoint(t, a, v, p);
      const out = new THREE.Vector3(p.x, 0, p.z).normalize();
      hang.push({ p: p.clone().addScaledVector(out, edge ? 0.03 : 0.16), out, a, edge, r: t.r0 });
    }
  });
  const kinds = { ball: [], cane: [], disc: [], candy: [] };
  const BALL = ["#f0b23c", "#dfe6f2", "#7a3ff0", "#d9243c", "#19a5b8", "#f08bb4", "#f0b23c"].map((c) => new THREE.Color(c));
  hang.forEach((h, i) => {
    const k = i % 7 === 2 ? "cane" : i % 7 === 5 ? "disc" : i % 9 === 4 ? "candy" : "ball";
    const s = k === "ball" ? range(0.135, 0.205) * (h.r > 1.2 ? 1 : 0.72) : 1.15;
    o.position.copy(h.p); o.position.y -= k === "ball" ? s * 1.35 : k === "cane" ? 0.13 : 0.16;
    if (!h.edge) o.position.addScaledVector(h.out, k === "ball" ? s * 0.45 : 0.06);
    o.rotation.set(k === "ball" ? 0 : -0.12, h.a + (k === "cane" ? (rnd() < 0.5 ? 0 : Math.PI) + range(-0.3, 0.3) : range(-0.25, 0.25)), range(-0.14, 0.14), "YXZ");
    o.scale.setScalar(s); o.updateMatrix();
    kinds[k].push({ m: o.matrix.clone(), p: o.position.clone(), r: k === "ball" ? s : 0.2, c: k === "ball" ? BALL[i % BALL.length] : null });
  });

  const gold = new THREE.MeshStandardMaterial({ color: "#e9b04a", metalness: 1, roughness: 0.28 });
  gold.userData.id = "free";
  const cap = mergeGeometries([new THREE.CylinderGeometry(0.24, 0.27, 0.24, 14).translate(0, 1.06, 0), new THREE.TorusGeometry(0.14, 0.035, 6, 16).translate(0, 1.27, 0)]);
  const canePath = new THREE.CurvePath();
  canePath.add(new THREE.LineCurve3(new THREE.Vector3(0, -0.17, 0), new THREE.Vector3(0, 0.08, 0)));
  class Hook extends THREE.Curve { getPoint(t, v = new THREE.Vector3()) { const L = 0.27, R = 0.062, arc = Math.PI * 1.08, s = t * (L + R * arc); return s < L ? v.set(0, -0.17 + s, 0) : v.set(R - R * Math.cos((s - L) / R), 0.1 + R * Math.sin((s - L) / R), 0); } }
  const caneGeo = new THREE.TubeGeometry(new Hook(), 40, 0.024, 10).toNonIndexed();
  const caneMap = stripes(128, ["#f7f3ee", "#d8172b", "#f7f3ee", "#d8172b"]); caneMap.repeat.set(4.5, 1);
  const discMap = canvasTexture(64, 64, (g, w) => {
    g.scale(0.25, 0.25); w = 256;
    g.fillStyle = "#2f7fd0"; g.fillRect(0, 0, w, w);
    g.strokeStyle = "#f4f9ff"; g.lineWidth = 11; g.lineCap = "round"; g.translate(w / 2, w / 2);
    for (let i = 0; i < 6; i++) { g.rotate(Math.PI / 3); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -88); for (const q of [38, 62]) { g.moveTo(0, -q); g.lineTo(-20, -q - 18); g.moveTo(0, -q); g.lineTo(20, -q - 18); } g.stroke(); }
  });
  const discGeo = new THREE.CylinderGeometry(0.115, 0.115, 0.035, 32).rotateX(Math.PI / 2);
  const discRim = new THREE.TorusGeometry(0.117, 0.019, 8, 36);
  const enamel = new THREE.MeshStandardMaterial({ map: discMap, roughness: 0.25 });
  const candyMap = stripes(128, ["#c9152a", "#f3e7dc", "#c9152a", "#8f0c1f"]); candyMap.repeat.set(2, 1);
  const candyBody = new THREE.CapsuleGeometry(0.07, 0.1, 6, 18);
  const wing = (s) => new THREE.ConeGeometry(0.075, 0.09, 12, 1, true).rotateX(s > 0 ? Math.PI : 0).translate(0, s * 0.155, 0);
  const sets = [
    instanced(new THREE.SphereGeometry(1, 28, 20), new THREE.MeshPhysicalMaterial({ metalness: 0.75, roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1.7 }), kinds.ball),
    instanced(cap, gold, kinds.ball.map(({ m, p, r }) => ({ m, p, r }))),
    instanced(caneGeo, new THREE.MeshPhysicalMaterial({ map: caneMap, roughness: 0.22, clearcoat: 1 }), kinds.cane),
    instanced(discGeo, enamel, kinds.disc), instanced(discRim, gold, kinds.disc),
    instanced(candyBody, new THREE.MeshPhysicalMaterial({ map: candyMap, roughness: 0.25, clearcoat: 1 }), kinds.candy),
    instanced(mergeGeometries([wing(1), wing(-1)]), new THREE.MeshStandardMaterial({ color: "#f1d9c8", roughness: 0.4, metalness: 0.3, side: THREE.DoubleSide }), kinds.candy),
  ];
  // размер шариков меняется настройкой, крышечка растёт вместе с шаром
  const capMat = sets[1].material = gold.clone(); capMat.userData = { id: "free" };
  for (const m of [sets[0].material, capMat]) { m.userData.variant = "ball"; m.onBeforeCompile = (s) => { s.uniforms.uBall = glow.uBall; s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nuniform float uBall;").replace("#include <begin_vertex>", "#include <begin_vertex>\ntransformed *= uBall;"); }; }
  group.add(...sets);
  return sets;
}

// ---------- огоньки ----------
export function bulbMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: glow,
    vertexShader: `attribute float aG; uniform vec3 uG; varying vec3 vC, vN, vV;
      void main(){ float l = aG < .5 ? uG.x : aG < 1.5 ? uG.y : aG < 2.5 ? uG.z : 0.; vC = instanceColor * l;
      vec4 p = modelViewMatrix * instanceMatrix * vec4(aG > 2.5 ? vec3(0.) : position,1.); vN = normalize(normalMatrix * mat3(instanceMatrix) * normal); vV = normalize(-p.xyz); gl_Position = projectionMatrix * p; }`,
    fragmentShader: `varying vec3 vC, vN, vV; void main(){ float f = pow(max(dot(normalize(vN), normalize(vV)), 0.), 2.2); gl_FragColor = vec4(vC * (1.1 + f * 2.2) + vec3(.9,.8,.65) * f * f * dot(vC, vec3(.4)), 2.); }`,
  });
}
export function bulbMesh(list, geo) {
  const o = new THREE.Object3D(), up = new THREE.Vector3(0, 1, 0), g = geo.clone();
  g.setAttribute("aG", new THREE.InstancedBufferAttribute(new Float32Array(list.map((b) => b.g)), 1));
  const m = new THREE.InstancedMesh(g, bulbMaterial(), list.length);
  list.forEach((b, i) => { o.position.copy(b.p); o.quaternion.setFromUnitVectors(up, b.dir); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, b.c); });
  return m;
}
export function halos(list, size) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(list.flatMap((b) => b.p.toArray()), 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(list.flatMap((b) => b.c.toArray()), 3));
  g.setAttribute("aG", new THREE.Float32BufferAttribute(list.map((b) => b.g), 1));
  const m = new THREE.Points(g, new THREE.ShaderMaterial({
    uniforms: { ...glow, uSize: { value: size }, uH: { value: 800 }, uK: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    vertexShader: `attribute float aG; attribute vec3 color; uniform vec3 uG; uniform float uSize, uH; varying vec3 vC;
      void main(){ float l = aG < .5 ? uG.x : aG < 1.5 ? uG.y : aG < 2.5 ? uG.z : 0.; vC = color * l; vec4 p = modelViewMatrix * vec4(position,1.); p.xyz += normalize(-p.xyz) * .22; gl_Position = projectionMatrix * p; gl_PointSize = uSize * (.7 + .3 * l) * uH * projectionMatrix[1][1] * .5 / -p.z; }`,
    fragmentShader: `varying vec3 vC; uniform float uK; void main(){ vec2 q = gl_PointCoord * 2. - 1.; float r = length(q); if (r > 1.) discard; float a = pow(1. - r, 2.6); vec2 k = abs(q); a += .55 * (exp(-k.y * 34.) * pow(max(0., 1. - k.x), 3.) + exp(-k.x * 34.) * pow(max(0., 1. - k.y), 3.)) * smoothstep(.0, .12, r);
      gl_FragColor = vec4(vC * a * .42 * uK, 1.); }`,
  }));
  m.frustumCulled = false;
  return m;
}

export function buildTree(density = 1) {
  const tree = new THREE.Group(), [map, bump] = strandTextures();
  const crown = new THREE.Mesh(crownGeometry(), withGlow(new THREE.MeshStandardMaterial({ map, bumpMap: bump, bumpScale: 2.2, vertexColors: true, roughness: 0.72, side: THREE.DoubleSide, envMapIntensity: 0.6 }), { rim: 1, tint: true }));
  crown.material.userData.id = TREE_ID;
  crown.castShadow = crown.receiveShadow = true;

  const bark = canvasTexture(256, 256, (g, w) => { g.fillStyle = "#4b3324"; g.fillRect(0, 0, w, w); for (let i = 0; i < 260; i++) { const x = rnd() * w; g.strokeStyle = rnd() < 0.5 ? "rgba(24,13,8,.55)" : "rgba(128,92,64,.4)"; g.lineWidth = range(1, 5); g.beginPath(); const y = rnd() * w; g.moveTo(x, y); g.bezierCurveTo(x + range(-8, 8), y + 25, x + range(-8, 8), y + 50, x + range(-6, 6), y + range(50, 120)); g.stroke(); } });
  bark.repeat.set(3, 1.5);
  const tg = new THREE.CylinderGeometry(0.34, 0.5, 2.6, 40, 12).translate(0, 1.1, 0), tp = tg.attributes.position;
  for (let i = 0; i < tp.count; i++) { const x = tp.getX(i), y = tp.getY(i), z = tp.getZ(i), a = Math.atan2(x, z), r = Math.hypot(x, z), k = 1 + 0.05 * Math.sin(a * 7 + y) + 0.35 * Math.pow(clamp01(0.45 - y), 2) * (1 + Math.sin(a * 5)); if (r > 0.01) tp.setXYZ(i, x * k, y, z * k); }
  tg.computeVertexNormals();
  const trunk = new THREE.Mesh(tg, new THREE.MeshStandardMaterial({ map: bark, bumpMap: bark, bumpScale: 3, roughness: 0.95 }));
  trunk.castShadow = trunk.receiveShadow = true;
  tree.add(trunk, crown, needles(density));

  const wireMat = new THREE.MeshStandardMaterial({ color: "#07261c", roughness: 0.5 }); wireMat.userData.id = "free";
  for (const r of LIGHT_RINGS) tree.add(new THREE.Mesh(new THREE.TubeGeometry(r, 420, 0.011, 5, true), wireMat));
  const socketList = bulbs.map((b) => ({ ...b, p: b.base.clone().addScaledVector(b.dir, 0.022) }));
  const o = new THREE.Object3D(), up = new THREE.Vector3(0, 1, 0), sockets = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.02, 0.02, 0.055, 8), wireMat, socketList.length);
  socketList.forEach((b, i) => { o.position.copy(b.p); o.quaternion.setFromUnitVectors(up, b.dir); o.updateMatrix(); sockets.setMatrixAt(i, o.matrix); });
  const drop = new THREE.LatheGeometry([[0, -0.035], [0.022, -0.03], [0.036, 0], [0.034, 0.03], [0.02, 0.07], [0, 0.092]].map(([x, y]) => new THREE.Vector2(x, y)), 14);
  const lamps = bulbMesh(bulbs, drop);
  tree.add(sockets, lamps);

  // нитки попкорна
  const corn = mergeVertices(new THREE.IcosahedronGeometry(0.043, 2).deleteAttribute("uv").deleteAttribute("normal")), cp = corn.attributes.position;
  for (let i = 0; i < cp.count; i++) { const x = cp.getX(i) * 62, y = cp.getY(i) * 62, z = cp.getZ(i) * 62, k = 1 + 0.17 * Math.sin(x + 0.4) * Math.sin(y * 1.1 + 1) + 0.12 * Math.sin(z * 1.2 + 2); cp.setXYZ(i, cp.getX(i) * k, cp.getY(i) * k, cp.getZ(i) * k); }
  corn.computeVertexNormals();
  const cornList = [];
  for (const path of BEAD_RINGS) { const n = Math.round(path.getLength() / 0.078); for (let i = 0; i < n; i++) { path.getPointAt(i / n, o.position); o.rotation.set(rnd() * 6, rnd() * 6, rnd() * 6); o.scale.setScalar(range(0.8, 1.15)); o.updateMatrix(); cornList.push({ m: o.matrix.clone(), p: o.position.clone(), r: 0.045, c: new THREE.Color().setHSL(range(0.09, 0.12), range(0.3, 0.6), range(0.78, 0.9)) }); } }
  const popcorn = instanced(corn, new THREE.MeshStandardMaterial({ roughness: 0.7, emissive: "#6b4a22", emissiveIntensity: 0.55 }), cornList);
  popcorn.material.userData.id = "free";
  tree.add(popcorn);
  const toys = [...ornaments(tree), popcorn];
  const halo = halos(bulbs, 0.95);
  tree.add(halo);
  return { tree, toys, halo, lamps };
}
