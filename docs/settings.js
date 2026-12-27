// Все настройки картинки. Чтобы закрепить свои, замените значения DEFAULTS содержимым скачанного файла.
// Панель открывается по адресу с ?edit на конце.
export const DEFAULTS = {
  edges: { on: true, size: 2.5, inner: 0.28, dither: 1.06, colors: 28, quality: 2.3 },
  bloom: { strength: 0.59, radius: 0.65, threshold: 1.09 },
  flare: { power: 1, rays: 1, streak: 1.64, ring: 1.94, ghosts: 1 },
  color: { exposure: 0.83, contrast: 0.41, saturation: 1.1, warmth: 1, vignette: 0.67 },
  blur: { amount: 2.39, start: 9, length: 45 },
  light: { moon: 1.9, moonColor: "#e6e2ff", sunset: 1.5, sunsetColor: "#ff9060", fill: 0.9, reflections: 0.55 },
  garland: { brightness: 1, halo: 1, haloSize: 0.95, onTree: 1.38, twinkle: 0.25, speed: 1.15 },
  tree: { needles: 1.24, tint: "#ffffff", balls: 1 },
  cards: { brightness: 0.8, foil: 1, size: 1, sway: 0.35 },
  top: { size: 1, glow: 1 },
  sky: { top: "#1d1d46", horizon: "#453071", glow: "#ad6a48", glowPower: 1, clouds: 1, stars: 1 },
  world: { fadeStart: 30, fadeEnd: 74, forest: 1, snowColor: "#ebe4ea", sparkles: 1 },
  snowfall: { amount: 1, size: 1, speed: 1, wind: 1 },
  camera: { fov: 30, rotate: 0.45, x: 0, y: 4.7, z: 0 },
};

const KEY = "tree:settings";
export const editing = () => window.__EDIT || new URLSearchParams(location.search).has("edit");
function merge(to, from) {
  for (const g in to) for (const k in to[g]) if (from?.[g] && typeof from[g][k] === typeof to[g][k]) to[g][k] = from[g][k];
  return to;
}
export const S = structuredClone(DEFAULTS);
if (editing()) try { merge(S, JSON.parse(localStorage.getItem(KEY))); } catch {}

const NAMES = {
  edges: ["Пиксельные края", { on: "включено", size: ["размер пикселя", 1, 10, 0.5], inner: ["пиксели и внутри", 0, 1], dither: ["дизеринг", 0, 1.5], colors: ["цветов на канал", 6, 128, 1], quality: ["чёткость рендера", 0.5, 3] }],
  bloom: ["Блум", { strength: ["сила", 0, 3], radius: ["радиус", 0, 1.5], threshold: ["порог (меньше — больше светится)", 0, 2] }],
  flare: ["Блик объектива", { power: ["сила", 0, 3], rays: ["лучи", 0, 3], streak: ["горизонтальная полоса", 0, 3], ring: ["кольцо", 0, 4], ghosts: ["цветные пятна", 0, 5] }],
  color: ["Цвет", { exposure: ["экспозиция", 0.3, 2.5], contrast: ["контраст", 0, 1], saturation: ["насыщенность", 0, 2], warmth: ["тёплый свет, холодные тени", 0, 3], vignette: ["виньетка", 0, 1] }],
  blur: ["Размытие дали", { amount: ["сила", 0, 4], start: ["начало за ёлкой", 0, 40], length: ["плавность", 5, 90] }],
  light: ["Свет", { moon: ["лунный", 0, 6], moonColor: "цвет лунного", sunset: ["закатный сзади", 0, 8], sunsetColor: "цвет закатного", fill: ["заполняющий", 0, 3], reflections: ["отражения", 0, 2] }],
  garland: ["Гирлянды", { brightness: ["яркость", 0, 3], halo: ["ореолы", 0, 4], haloSize: ["размер ореолов", 0.2, 3], onTree: ["свет на ветках", 0, 4], twinkle: ["сила мигания", 0, 0.8], speed: ["скорость мигания", 0, 6] }],
  tree: ["Ель", { needles: ["длина хвои", 0.3, 2], tint: "оттенок хвои", balls: ["размер шариков", 0.4, 2] }],
  cards: ["Карточки", { brightness: ["яркость поста", 0.4, 1.2], foil: ["блики фольги", 0, 4], size: ["размер", 0.6, 1.4], sway: ["покачивание", 0, 3] }],
  top: ["Макушка", { size: ["размер", 0.4, 2], glow: ["сияние", 0, 3] }],
  sky: ["Небо", { top: "цвет сверху", horizon: "цвет у горизонта", glow: "цвет заката", glowPower: ["сила заката", 0, 4], clouds: ["облака", 0, 2], stars: ["звёзды", 0, 3] }],
  world: ["Земля и лес", { fadeStart: ["дымка: начало", 10, 80], fadeEnd: ["дымка: конец", 25, 84], forest: ["размер деревьев", 0, 2], snowColor: "цвет снега", sparkles: ["искры", 0, 4] }],
  snowfall: ["Снегопад", { amount: ["количество", 0, 1], size: ["размер", 0.3, 4], speed: ["скорость", 0, 4], wind: ["ветер", 0, 4] }],
  camera: ["Камера", { fov: ["угол обзора", 15, 70, 1], rotate: ["автоповорот", -3, 3] }],
};

export async function openPanel(apply, takeView) {
  const { GUI } = await import("three/addons/libs/lil-gui.module.min.js");
  const gui = new GUI({ title: "Настройки ёлки", width: 310 });
  Object.assign(gui.domElement.style, { left: "12px", right: "auto", top: "12px", maxHeight: "calc(100% - 110px)" });
  const changed = () => { apply(); try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
  const refresh = () => { gui.controllersRecursive().forEach((c) => c.updateDisplay()); changed(); };
  const file = document.createElement("input"); file.type = "file"; file.accept = ".json,application/json";
  file.onchange = async () => { try { merge(S, JSON.parse(await file.files[0].text())); refresh(); takeView(false); } catch { copy.name("Файл не прочитался"); } file.value = ""; };
  const text = () => JSON.stringify(S, null, 2);
  gui.add({ f() { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text()], { type: "application/json" })); a.download = "elka-settings.json"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 30000); } }, "f").name("Скачать файл настроек");
  const copy = gui.add({ async f() {
    let ok = false;
    try { await navigator.clipboard.writeText(text()); ok = true; } catch { const t = document.createElement("textarea"); t.value = text(); document.body.append(t); t.select(); ok = document.execCommand("copy"); t.remove(); }
    copy.name(ok ? "Скопировано" : "Не удалось скопировать"); setTimeout(() => copy.name("Скопировать текстом"), 1800);
  } }, "f").name("Скопировать текстом");
  gui.add({ f: () => file.click() }, "f").name("Загрузить файл");
  gui.add({ f() { merge(S, structuredClone(DEFAULTS)); refresh(); takeView(false); } }, "f").name("Сбросить всё");
  for (const g in NAMES) {
    const [title, items] = NAMES[g], folder = gui.addFolder(title);
    for (const k in items) {
      const it = items[k], c = Array.isArray(it) ? folder.add(S[g], k, it[1], it[2], it[3] ?? 0.01).name(it[0]) : typeof S[g][k] === "string" ? folder.addColor(S[g], k).name(it) : folder.add(S[g], k).name(it);
      c.onChange(changed);
    }
    if (g === "camera") folder.add({ f() { takeView(true); changed(); } }, "f").name("Начинать с текущего ракурса");
    if (!["edges", "bloom"].includes(g)) folder.close();
  }
}
