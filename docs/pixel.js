// SVG-рисунок → пиксельная текстура с дизерингом, под стиль сцены. box: x, y, ширина, высота в CSS-пикселях.
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
export function pixelate(body, [x, y, w, h], { px = 2, levels = 15, soft = 0 } = {}) {
  const c = document.createElement("canvas"), img = new Image();
  c.width = w / px; c.height = h / px; c.setAttribute("aria-hidden", "true");
  c.style.cssText = `position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;image-rendering:pixelated;pointer-events:none`;
  img.onload = () => {
    const g = c.getContext("2d", { willReadFrequently: true });
    g.drawImage(img, 0, 0, c.width, c.height);
    const d = g.getImageData(0, 0, c.width, c.height), p = d.data, k = 255 / (levels - 1), a = 255 / (soft || 1);
    for (let i = 0; i < p.length; i += 4) {
      const n = i / 4, t = (BAYER[(((n / c.width) | 0) % 4) * 4 + ((n % c.width) % 4)] + 0.5) / 16 - 0.5;
      // soft: столько ступеней прозрачности остаётся у свечения; без него край жёсткий
      p[i + 3] = soft ? Math.round(p[i + 3] / a + t) * a : p[i + 3] < 128 ? 0 : 255;
      if (p[i + 3]) for (let q = 0; q < 3; q++) p[i + q] = Math.round(p[i + q] / k + t * 0.9) * k;
    }
    g.putImageData(d, 0, 0);
  };
  img.src = "data:image/svg+xml," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${x} ${y} ${w} ${h}">${body}</svg>`);
  return c;
}
