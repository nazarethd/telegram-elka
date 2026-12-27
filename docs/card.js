import { imageUrl } from "./telegram.js";

export const W = 720, PAD = 58, FOOT = 172;          // рамка: ширина, поля, низ под подпись
const IN = 14;
const BX = PAD + IN, BW = W - 2 * PAD - 2 * IN;      // пузырь поста
const TX = 24, MAX_LINES = 13, LINE = 36;
const FONT = '-apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji"';
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

const load = (u) => new Promise((ok) => {
  if (!u) return ok(null);
  const i = new Image();
  i.crossOrigin = "anonymous";
  i.onload = () => ok(i);
  i.onerror = () => ok(null);
  i.src = imageUrl(u);
});

function wrap(g, text, width) {
  const lines = [];
  for (const para of text.split("\n")) {
    let line = "";
    for (let word of para.split(/\s+/)) {
      const next = line ? line + " " + word : word;
      if (g.measureText(next).width <= width) { line = next; continue; }
      if (line) lines.push(line);
      while (g.measureText(word).width > width) {
        const chars = [...word];
        let n = chars.length;
        while (n > 1 && g.measureText(chars.slice(0, n).join("")).width > width) n--;
        lines.push(chars.slice(0, n).join(""));
        word = chars.slice(n).join("");
      }
      line = word;
    }
    lines.push(line);
    if (lines.length > MAX_LINES) break;
  }
  if (lines.length > MAX_LINES) {
    lines.length = MAX_LINES;
    let last = lines[MAX_LINES - 1];
    while (last && g.measureText(last + "…").width > width) last = [...last].slice(0, -1).join("");
    lines[MAX_LINES - 1] = last.trimEnd() + "…";
  }
  return lines;
}

function cover(g, img, x, y, w, h) {
  const s = Math.max(w / img.width, h / img.height), sw = w / s, sh = h / s;
  g.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, x, y, w, h);
}

function album(imgs) {
  if (!imgs.length) return { h: 0, cells: [] };
  if (imgs.length === 1) {
    const h = Math.round(Math.min(BW * 1.1, Math.max(BW * 0.4, (BW * imgs[0].height) / imgs[0].width)));
    return { h, cells: [[0, 0, BW, h]] };
  }
  const gap = 4;
  if (imgs.length === 2) { const w = (BW - gap) / 2; return { h: w, cells: [[0, 0, w, w], [w + gap, 0, w, w]] }; }
  const n = imgs.length - 1, w = (BW - gap * (n - 1)) / n, top = BW * 0.56, low = Math.min(w, BW * 0.36);
  return { h: top + gap + low, cells: imgs.map((_, i) => (i ? [(i - 1) * (w + gap), top + gap, w, low] : [0, 0, BW, top])) };
}

export async function drawCard(post, channel) {
  const [avatar, photos, icons] = await Promise.all([
    load(channel.avatar),
    Promise.all(post.images.slice(0, 4).map(load)).then((a) => a.filter(Boolean)),
    Promise.all(post.reactions.map((r) => load(r.image))),
  ]);
  const c = document.createElement("canvas"), g = c.getContext("2d");
  c.width = W - 2 * PAD;

  g.font = `27px ${FONT}`;
  const lines = post.text ? wrap(g, post.text, BW - 2 * TX) : [];
  g.font = `600 24px ${FONT}`;
  const chips = [];
  let cx = 0, cy = 0;
  post.reactions.forEach((r, i) => {
    const w = 60 + g.measureText(r.label).width + 16;
    if (cx && cx + w > BW - 2 * TX) { cx = 0; cy += 54; }
    chips.push({ ...r, icon: icons[i], x: cx, y: cy, w });
    cx += w + 8;
  });
  const media = album(photos);
  const HEAD = 84, textH = lines.length ? lines.length * LINE + 18 : 0, chipsH = chips.length ? cy + 46 + 8 : 0;
  const bubbleH = HEAD + media.h + (media.h ? 14 : 0) + textH + chipsH + 44;
  const H = PAD + IN + bubbleH + IN + FOOT;
  c.height = H - PAD - FOOT;
  g.translate(-PAD, -PAD); // полотно только с постом, рамку вокруг собирает frames.js
  g.textBaseline = "alphabetic";

  g.fillStyle = "#efe6d2"; g.fillRect(PAD, PAD, W - 2 * PAD, H - PAD - FOOT);
  const by = PAD + IN;
  g.save();
  g.beginPath(); g.roundRect(BX, by, BW, bubbleH, 22); g.clip();
  g.fillStyle = "#fff"; g.fillRect(BX, by, BW, bubbleH);

  // шапка
  g.save();
  g.beginPath(); g.arc(BX + TX + 26, by + 42, 26, 0, 7); g.clip();
  if (avatar) cover(g, avatar, BX + TX, by + 16, 52, 52);
  else {
    g.fillStyle = "#3390ec"; g.fillRect(BX + TX, by + 16, 52, 52);
    g.fillStyle = "#fff"; g.font = `600 26px ${FONT}`; g.textAlign = "center";
    g.fillText([...channel.title][0].toUpperCase(), BX + TX + 26, by + 51); g.textAlign = "left";
  }
  g.restore();
  g.fillStyle = "#3390ec"; g.font = `600 27px ${FONT}`;
  let title = channel.title;
  while (g.measureText(title).width > BW - 2 * TX - 70) title = [...title].slice(0, -2).join("") + "…";
  g.fillText(title, BX + TX + 68, by + 51);

  let y = by + HEAD;
  photos.forEach((img, i) => { const [a, b, w, h] = media.cells[i]; cover(g, img, BX + a, y + b, w, h); });
  if (media.h) y += media.h + 14;

  g.fillStyle = "#000"; g.font = `27px ${FONT}`;
  lines.forEach((l, i) => g.fillText(l, BX + TX, y + 27 + i * LINE));
  y += textH;

  for (const r of chips) {
    const x = BX + TX + r.x, t = y + r.y;
    g.fillStyle = r.paid ? "#fdf0d5" : "#e8f3fd";
    g.beginPath(); g.roundRect(x, t, r.w, 46, 23); g.fill();
    if (r.icon) g.drawImage(r.icon, x + 12, t + 7, 32, 32);
    else { g.fillStyle = "#000"; g.font = `28px ${FONT}`; g.fillText(r.emoji || "✨", x + 11, t + 33); }
    g.fillStyle = r.paid ? "#b26a00" : "#2481cc"; g.font = `600 24px ${FONT}`;
    g.fillText(r.label, x + 54, t + 32);
  }
  y += chipsH;

  const d = new Date(post.date);
  const time = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  g.fillStyle = "#8a969f"; g.font = `21px ${FONT}`; g.textAlign = "right";
  const right = BX + BW - TX, base = by + bubbleH - 17;
  g.fillText(time, right, base);
  if (post.views) {
    const vx = right - g.measureText(time).width - 14;
    g.fillText(post.views, vx, base);
    const ex = vx - g.measureText(post.views).width - 22;
    g.strokeStyle = g.fillStyle; g.lineWidth = 2;
    g.beginPath(); g.ellipse(ex, base - 7, 12, 7.5, 0, 0, 7); g.stroke();
    g.beginPath(); g.arc(ex, base - 7, 3.2, 0, 7); g.fill();
  }
  g.restore();

  return { post: c, H, month: MONTHS[d.getMonth()] };
}

const LOGO = "telegram.svg";
const loadLogo = () => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = LOGO; });

// Аватарка для макушки; если у канала её нет, логотип Telegram на фирменном синем
export async function drawAvatar(channel) {
  const img = await load(channel.avatar), S = 640, c = document.createElement("canvas"), g = c.getContext("2d");
  c.width = c.height = S;
  if (img) { cover(g, img, 0, 0, S, S); return c; }
  const logo = await loadLogo();
  if (logo) { g.drawImage(logo, -10, -10, S + 20, S + 20); g.globalCompositeOperation = "source-in"; }
  g.fillStyle = "#26a5e4"; g.fillRect(0, 0, S, S);
  g.globalCompositeOperation = "destination-over"; g.fillStyle = "#fff"; g.fillRect(0, 0, S, S);
  return c;
}
