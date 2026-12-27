// Экран загрузки: спутанное кольцо гирлянды, лампочки вспыхивают вразнобой.
// Анимируется только прозрачность, поэтому огоньки не замирают, пока собирается сцена.
const COLORS = [["#ff5a4d", "#ffd0c4"], ["#ffb43a", "#fff1c9"], ["#4be36d", "#dcffe0"], ["#4aa8ff", "#d8eeff"], ["#ff6bb5", "#ffdff0"]];
const N = 15, S = 240, TAU = Math.PI * 2, r = (a, b) => a + (b - a) * Math.random();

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
const svg = (body) => `<svg viewBox="0 0 ${S} ${S}" aria-hidden="true">${body}</svg>`;
let html = svg(`<path d="${wire}" fill="none" stroke="#06231a" stroke-width="4.4"/><path d="${wire}" fill="none" stroke="#2c6a4b" stroke-width="1.6" stroke-dasharray="4 3.4"/>`);
bulbs.forEach(({ x, y, turn, size, c: [c, l] }, i) => {
  const t = `translate(${x} ${y}) rotate(${turn}) scale(${size})`, shine = (o) => `<path d="M-4.6 -14.5Q-6.4 -10 -5.6 -6" stroke="#fff" stroke-opacity="${o}" stroke-width="1.7" fill="none" stroke-linecap="round"/>`;
  html += svg(`<defs><linearGradient id="g${i}" x1="0" x2="1"><stop offset="0" stop-color="${c}" stop-opacity=".5"/><stop offset=".5" stop-color="${c}" stop-opacity=".26"/><stop offset="1" stop-color="#000" stop-opacity=".4"/></linearGradient></defs>
    <g transform="${t}"><path d="${shape}" fill="#1a1030" opacity=".72"/><path d="${shape}" fill="url(#g${i})"/>${shine(0.5)}<rect x="-6" y="1" width="12" height="9.5" rx="2.2" fill="#0d3a29"/><path d="M-6 4.2H6M-6 7.2H6" stroke="#2f7a55" stroke-width="1.1"/></g>`);
  const time = r(1.3, 3.4);
  html += `<div class="lit" style="animation:${["lit", "blink", "glow"][Math.floor(r(0, 3))]} ${time.toFixed(2)}s ${(-r(0, time)).toFixed(2)}s infinite">` + svg(`<defs><radialGradient id="h${i}"><stop offset="0" stop-color="${c}" stop-opacity=".95"/><stop offset=".28" stop-color="${c}" stop-opacity=".42"/><stop offset=".62" stop-color="${c}" stop-opacity=".12"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient><radialGradient id="b${i}" cx=".5" cy=".62" r=".62"><stop offset="0" stop-color="#fff"/><stop offset=".42" stop-color="${l}"/><stop offset="1" stop-color="${c}"/></radialGradient></defs>
    <g transform="${t}"><circle cy="-10" r="44" fill="url(#h${i})"/><path d="${shape}" fill="url(#b${i})"/>${shine(1)}</g>`) + `</div>`;
});
root.querySelector(".ring").innerHTML = html;

// Если сцена так и не запустилась (например, блокировщик не пустил библиотеку), не крутим загрузку молча
setTimeout(() => {
  const p = root.querySelector("p");
  if (!root.classList.contains("done") && !p.textContent) p.textContent = "This is taking too long. Reload the page or turn off your ad blocker for this site.";
}, 20000);
