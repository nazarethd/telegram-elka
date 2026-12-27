// Деревянный интерфейс: доски со снегом рисуются в SVG под каждую кнопку.
let seed = 1;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), R = (a, b) => a + (b - a) * rnd();
let uid = 0;
const grad = (stops) => { const id = "ui" + uid++; return [`<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">${stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join("")}</linearGradient>`, `url(#${id})`]; };
const poly = (p) => "M" + p.map((q) => q.map((n) => n.toFixed(1)).join(" ")).join("L") + "Z";

const ICONS = {
  star: (c) => `<path d="M12 1.6L15.2 8.3L22.5 9.3L17.2 14.4L18.5 21.7L12 18.2L5.5 21.7L6.8 14.4L1.5 9.3L8.8 8.3Z" fill="${c}" stroke="${c}" stroke-width="1.6" stroke-linejoin="round"/>`,
  link: (c) => `<g fill="none" stroke="${c}" stroke-width="3.4" stroke-linecap="round"><path d="M10 14.2a4.6 4.6 0 0 0 6.6 0l3.4-3.4a4.67 4.67 0 0 0-6.6-6.6L11.8 5.8"/><path d="M14 9.8a4.6 4.6 0 0 0-6.6 0L4 13.2a4.67 4.67 0 0 0 6.6 6.6l1.6-1.6"/></g>`,
  camera: (c) => `<path fill-rule="evenodd" fill="${c}" d="M8.6 3.2h6.8l1.7 2.7h3.1A2.6 2.6 0 0 1 22.8 8.5v9.7a2.6 2.6 0 0 1-2.6 2.6H3.8a2.6 2.6 0 0 1-2.6-2.6V8.5a2.6 2.6 0 0 1 2.6-2.6h3.1ZM12 8.2a4.9 4.9 0 1 0 0 9.8 4.9 4.9 0 0 0 0-9.8Zm0 2.6a2.3 2.3 0 1 1 0 4.6 2.3 2.3 0 0 1 0-4.6Z"/>`,
};
const icon = (n, x, y, s, c) => `<g transform="translate(${x} ${y}) scale(${s / 24})">${ICONS[n](c)}</g>`;

// снежная шапка: сверху пухлые бугры, снизу подтёки
function snow(x0, x1, y, th, drip) {
  const n = Math.max(3, Math.round((x1 - x0) / 30)), s = (x1 - x0) / n, tops = [];
  let d = `M${x0} ${y + 3}`, x = x0;
  for (let i = 0; i < n; i++) { const w = s * R(0.8, 1.2), nx = i === n - 1 ? x1 : Math.min(x1 - 8, x + w), t = th * R(0.65, 1.12) * (i === 0 || i === n - 1 ? 0.7 : 1); d += `C${x + (nx - x) * 0.12} ${y - t * 1.25} ${nx - (nx - x) * 0.12} ${y - t * 1.25} ${nx} ${y - (i === n - 1 ? -3 : th * 0.32)}`; tops.push([x, nx, t]); x = nx; }
  const m = Math.max(4, Math.round((x1 - x0) / 19)), q = (x1 - x0) / m;
  x = x1;
  for (let i = 0; i < m; i++) { const nx = x1 - (i + 1) * q, l = drip * (i % 2 ? R(0.55, 1.1) : R(0.05, 0.4)); d += `C${x - q * 0.08} ${y + 3 + l * 1.35} ${nx + q * 0.08} ${y + 3 + l * 1.35} ${nx} ${y + 4 + (i === m - 1 ? -1 : R(0, 2))}`; x = nx; }
  const [g, u] = grad([[0, "#ffffff"], [0.55, "#f3f8ff"], [1, "#c4d8f2"]]);
  return `<defs>${g}</defs><path d="${d}Z" transform="translate(0 2.6)" fill="#3b2a66" opacity=".3"/><path d="${d}Z" fill="${u}" stroke="#a9c3e6" stroke-width="1.2"/>` + tops.map(([a, c, t]) => `<path d="M${a + (c - a) * 0.26} ${y - t * 0.55}Q${(a + c) / 2 - 2} ${y - t * 0.98} ${a + (c - a) * 0.66} ${y - t * 0.74}" stroke="#fff" stroke-width="2.6" stroke-linecap="round" fill="none"/>`).join("");
}
function plank(w, h) {
  const p = [[0, R(2, 6)]];
  let x = 0;
  while (x < w - 40) { x += R(38, 90); if (x < w - 24) { p.push([x, R(0, 3)]); if (rnd() < 0.28) p.push([x + 4, R(6, 9)], [x + 9, R(0, 3)]); } }
  p.push([w - R(3, 8), R(0, 4)], [w, h * 0.22], [w - R(5, 11), h * 0.38], [w - 1, h * 0.55], [w - R(4, 9), h * 0.8], [w - 3, h - R(1, 4)]);
  x = w;
  while (x > 40) { x -= R(38, 90); if (x > 24) { p.push([x, h - R(0, 3)]); if (rnd() < 0.28) p.push([x - 4, h - R(6, 9)], [x - 9, h - R(0, 3)]); } }
  p.push([R(2, 6), h - 2], [R(6, 11), h * 0.74], [1, h * 0.52], [R(5, 10), h * 0.3]);
  return poly(p);
}
const PAINT = { wood: ["#d79a5c", "#a86632", "#5b2f16", "#f0c48c"], red: ["#d8483f", "#a51f27", "#560b14", "#ff9a86"], green: ["#66a83e", "#2f7432", "#123d1c", "#b5e07c"], blue: ["#4d93cf", "#25609e", "#0f2f57", "#a5dcff"] };
function wood(w, h, k) {
  const [a, b, d, l] = PAINT[k], p = plank(w, h), [g, u] = grad([[0, a], [1, b]]), c = "ui" + uid++;
  let gr = "";
  for (let i = 0; i < h / 6.5; i++) { const y = 4 + i * 6.5 + R(-1, 1); gr += `<path d="M0 ${y}C${w * 0.25} ${y + R(-5, 5)} ${w * 0.6} ${y + R(-5, 5)} ${w} ${y + R(-2, 2)}" stroke="${rnd() < 0.62 ? d : l}" stroke-opacity="${R(0.16, 0.42)}" stroke-width="${R(1, 2.3)}" fill="none"/>`; }
  for (let i = 0; i < w / 170; i++) { const x = R(30, w - 30), y = R(16, h - 14); gr += `<ellipse cx="${x}" cy="${y}" rx="9" ry="4.4" fill="none" stroke="${d}" stroke-opacity=".5" stroke-width="1.8"/><ellipse cx="${x}" cy="${y}" rx="4" ry="1.9" fill="${d}" fill-opacity=".55"/>`; }
  return `<defs>${g}<clipPath id="${c}"><path d="${p}"/></clipPath></defs><path d="${p}" transform="translate(0 7)" fill="${d}" stroke="${d}" stroke-width="5" stroke-linejoin="round"/><path d="${p}" fill="${d}" stroke="${d}" stroke-width="5" stroke-linejoin="round"/><path d="${p}" fill="${u}"/><g clip-path="url(#${c})">${gr}<path d="${p}" fill="none" stroke="${l}" stroke-width="5" stroke-opacity=".7" transform="translate(0 2)"/></g>`;
}
const nail = (x, y) => `<circle cx="${x}" cy="${y + 1}" r="4.6" fill="#1d0d08" opacity=".5"/><circle cx="${x}" cy="${y}" r="4.2" fill="#c9ccd6"/><circle cx="${x - 1.2}" cy="${y - 1.3}" r="1.5" fill="#fff"/>`;
const H = 64;
const svg = (w, body) => `<svg width="${w}" height="${H}" viewBox="0 0 ${w} ${H}" aria-hidden="true">${body}</svg>`;

// Рисунок доски превращается в пиксельную текстуру с лёгким дизерингом, под стиль сцены.
// Надписи и иконки кладутся поверх в полном разрешении, чтобы их было легко читать.
const PX = 2, PADDING = 24, LEVELS = 15, BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
function texture(el, w, body) {
  const W = w + PADDING * 2, HH = H + PADDING * 2, c = document.createElement("canvas"), img = new Image();
  c.width = W / PX; c.height = HH / PX; c.setAttribute("aria-hidden", "true");
  c.style.cssText = `position:absolute;left:${-PADDING}px;top:${-PADDING}px;width:${W}px;height:${HH}px;image-rendering:pixelated;pointer-events:none`;
  el.prepend(c);
  img.onload = () => {
    const g = c.getContext("2d", { willReadFrequently: true });
    g.drawImage(img, 0, 0, c.width, c.height);
    const d = g.getImageData(0, 0, c.width, c.height), p = d.data, k = 255 / (LEVELS - 1);
    for (let i = 0; i < p.length; i += 4) {
      if (p[i + 3] < 128) { p[i + 3] = 0; continue; }
      const n = i / 4, x = n % c.width, y = (n / c.width) | 0, t = ((BAYER[(y % 4) * 4 + (x % 4)] + 0.5) / 16 - 0.5) * 0.9;
      for (let q = 0; q < 3; q++) p[i + q] = Math.round(p[i + q] / k + t) * k;
      p[i + 3] = 255;
    }
    g.putImageData(d, 0, 0);
  };
  img.src = "data:image/svg+xml," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${HH}" viewBox="${-PADDING} ${-PADDING} ${W} ${HH}">${body}</svg>`);
}

function button(el) {
  const { paint, icon: name, width } = el.dataset, w = +width, d = PAINT[paint][2];
  el.innerHTML = svg(w, icon(name, 30, 21, 26, d) + icon(name, 30, 18.8, 26, "#fff3dc")
    + `<text x="66" y="43.5" font-size="25" fill="#fff3dc" stroke="${d}" stroke-width="5" stroke-linejoin="round" paint-order="stroke">${el.getAttribute("aria-label")}</text>`);
  texture(el, w, wood(w, H, paint) + nail(15, H - 15) + nail(w - 17, H - 15) + snow(6, w * 0.62, 4, 13, 6) + snow(w * 0.78, w - 8, 5, 9, 6));
}
function field(el) {
  const w = +el.dataset.width, [g, u] = grad([[0, "#d9bd8e"], [0.22, "#f8e6c2"], [1, "#fff3d9"]]);
  Object.assign(el.style, { width: w + "px", height: H + "px" });
  texture(el, w, wood(w, H, "wood") + `<defs>${g}</defs><rect x="22" y="13" width="${w - 44}" height="${H - 25}" rx="9" fill="#5b2f16"/><rect x="24" y="15.5" width="${w - 48}" height="${H - 29}" rx="7" fill="${u}"/>` + snow(w * 0.5, w - 10, 4, 12, 8) + snow(8, w * 0.24, 5, 10, 7));
}
export function buildUI() {
  seed = "C".charCodeAt(0) * 97;
  document.querySelectorAll("[data-width]").forEach((el) => (el.dataset.paint ? button(el) : field(el)));
  // всё в одну строку: в узком окне доски уменьшаются, а не переносятся
  const form = document.querySelector("form"), fit = () => { form.style.zoom = Math.min(1, (innerWidth - 40) / 1040); };
  addEventListener("resize", fit); fit();
}
// Временная надпись на кнопке, например «Copied!»
export function flash(el, text, ms = 2000) {
  const t = el.querySelector("text");
  t.textContent = text;
  clearTimeout(el.timer);
  el.timer = setTimeout(() => (t.textContent = el.getAttribute("aria-label")), ms);
}
