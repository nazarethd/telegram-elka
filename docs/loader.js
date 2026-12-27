// Экран загрузки: спутанное пиксельное кольцо гирлянды, свет бежит по лампочкам по кругу.
// Анимируется только прозрачность, поэтому огоньки не замирают, пока собирается сцена.
import { pixelate } from "./pixel.js";

const COLORS = [["#ff5a4d", "#ffd0c4"], ["#ffb43a", "#fff1c9"], ["#4be36d", "#dcffe0"], ["#4aa8ff", "#d8eeff"], ["#ff6bb5", "#ffdff0"]];
const N = 15, S = 320, TURN = 1.8, TAU = Math.PI * 2, r = (a, b) => a + (b - a) * Math.random();

const root = document.getElementById("loader");
const bulbs = [], knots = [];
let color = -1;
for (let i = 0; i < N; i++) {
  const a = ((i + r(-0.3, 0.3)) / N) * TAU, R = 72 + r(-8, 8), next = a + TAU / N / 2;
  color = (color + 1 + Math.floor(r(0, 4))) % 5; // соседние никогда не совпадают
  bulbs.push({ x: S / 2 + Math.sin(a) * R, y: S / 2 - Math.cos(a) * R, turn: (a * 180) / Math.PI + r(-38, 38), size: r(0.82, 1.18), c: COLORS[color] });
  knots.push([S / 2 + Math.sin(a) * (R - 5), S / 2 - Math.cos(a) * (R - 5)], [S / 2 + Math.sin(next) * (R + r(-17, 3)), S / 2 - Math.cos(next) * (R + r(-17, 3))]);
}
let wire = `M${knots[0]}`;
knots.forEach((p, i) => { const n = knots.length, a = knots[(i + n - 1) % n], b = knots[(i + 1) % n], c = knots[(i + 2) % n], k = 0.2; wire += `C${p[0] + (b[0] - a[0]) * k} ${p[1] + (b[1] - a[1]) * k} ${b[0] - (c[0] - p[0]) * k} ${b[1] - (c[1] - p[1]) * k} ${b}`; });

const shape = "M0 -25C5.6 -20 9 -12.5 9 -6.5C9 -1 5.6 2.4 0 2.4C-5.6 2.4 -9 -1 -9 -6.5C-9 -12.5 -5.6 -20 0 -25Z";
const ring = root.querySelector(".ring"), box = [0, 0, S, S];
let base = `<path d="${wire}" fill="none" stroke="#06231a" stroke-width="5.5"/><path d="${wire}" fill="none" stroke="#2f7a55" stroke-width="2.2" stroke-dasharray="5 5"/>`;
const lit = bulbs.map(({ x, y, turn, size, c: [c, l] }, i) => {
  const t = `translate(${x} ${y}) rotate(${turn}) scale(${size * 1.12})`, shine = (o) => `<path d="M-4.4 -14.5Q-6 -10 -5.2 -6" stroke="#fff" stroke-opacity="${o}" stroke-width="2.4" fill="none" stroke-linecap="round"/>`;
  base += `<defs><linearGradient id="g${i}" x1="0" x2="1"><stop offset="0" stop-color="${c}" stop-opacity=".62"/><stop offset=".5" stop-color="${c}" stop-opacity=".36"/><stop offset="1" stop-color="#000" stop-opacity=".4"/></linearGradient></defs>
    <g transform="${t}"><path d="${shape}" fill="#1a1030"/><path d="${shape}" fill="url(#g${i})"/>${shine(0.55)}<rect x="-6" y="1" width="12" height="10" rx="2" fill="#0d3a29"/><path d="M-6 5.5H6" stroke="#2f7a55" stroke-width="2"/></g>`;
  const layer = pixelate(`<defs><radialGradient id="h"><stop offset="0" stop-color="${c}" stop-opacity=".9"/><stop offset=".3" stop-color="${c}" stop-opacity=".46"/><stop offset=".64" stop-color="${c}" stop-opacity=".14"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient><radialGradient id="b" cx=".5" cy=".62" r=".62"><stop offset="0" stop-color="#fff"/><stop offset=".42" stop-color="${l}"/><stop offset="1" stop-color="${c}"/></radialGradient></defs>
    <g transform="${t}"><circle cy="-10" r="48" fill="url(#h)"/><path d="${shape}" fill="url(#b)"/>${shine(1)}</g>`, box, { soft: 9 });
  layer.className = "lit";
  layer.style.animation = `lit ${TURN}s ${((i / N - 1) * TURN).toFixed(3)}s linear infinite`;
  return layer;
});
ring.append(pixelate(base, box), ...lit);

// Если сцена так и не запустилась (например, блокировщик не пустил библиотеку), не крутим загрузку молча
setTimeout(() => {
  const p = root.querySelector("p");
  if (!root.classList.contains("done") && !p.textContent) p.textContent = "This is taking too long. Reload the page or turn off your ad blocker for this site.";
}, 20000);
