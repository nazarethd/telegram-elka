import { API, YEAR, MAX_POSTS } from "./config.js";

export const imageUrl = (u) => `${API}/img?u=${encodeURIComponent(u)}`;

export function channelName(input) {
  const s = input.trim().replace(/^https?:\/\//i, "").replace(/^(www\.)?(t|telegram)\.me\//i, "").replace(/^s\//, "").replace(/^@/, "");
  const name = s.split(/[/?#]/)[0];
  return /^[a-zA-Z]\w{3,31}$/.test(name) ? name : null;
}

const count = (t) => {
  const m = t.replace(/[\s,]/g, "").match(/^([\d.]+)([KMB]?)/i);
  return m ? Math.round(parseFloat(m[1]) * ({ K: 1e3, M: 1e6, B: 1e9 }[m[2].toUpperCase()] || 1)) : 0;
};
const absolute = (u) => (u && u.startsWith("//") ? "https:" + u : u);
const background = (el) => absolute(el?.getAttribute("style")?.match(/background-image:\s*url\(["']?(.*?)["']?\)/)?.[1]);

function plainText(el) {
  if (!el) return "";
  const c = el.cloneNode(true);
  c.querySelectorAll("br").forEach((b) => b.replaceWith("\n"));
  return c.textContent.replace(/\n{3,}/g, "\n\n").trim();
}

function parseReaction(el) {
  const c = el.cloneNode(true);
  c.querySelectorAll(".emoji, tg-emoji, i").forEach((n) => n.remove());
  const label = c.textContent.trim();
  const paid = el.classList.contains("tgme_reaction_paid");
  const custom = el.querySelector("tg-emoji")?.getAttribute("emoji-id");
  let emoji = el.querySelector(".emoji b")?.textContent.trim() || (paid ? "⭐" : "");
  if (/^\p{Emoji}$/u.test(emoji) && !/\p{Emoji_Presentation}/u.test(emoji)) emoji += "\uFE0F"; // ❤ цветным, а не чёрным
  return { emoji, image: !emoji && custom ? `https://t.me/i/emoji/${custom}.webp` : null, label, value: count(label), paid };
}

export function parsePage(html) {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const posts = [];
  let minId = Infinity;
  for (const el of doc.querySelectorAll(".tgme_widget_message[data-post]")) {
    const id = +el.dataset.post.split("/")[1];
    minId = Math.min(minId, id);
    const time = el.querySelector(".tgme_widget_message_date time[datetime]")?.getAttribute("datetime");
    if (!time) continue;
    const reactions = [...el.querySelectorAll(".tgme_widget_message_reactions .tgme_reaction")].map(parseReaction).filter((r) => r.value);
    let images = [...el.querySelectorAll(".tgme_widget_message_photo_wrap, .tgme_widget_message_video_thumb")].map(background).filter(Boolean);
    if (!images.length) images = [background(el.querySelector(".link_preview_image, .link_preview_right_image"))].filter(Boolean);
    posts.push({
      id,
      date: time,
      service: el.classList.contains("service_message"),
      text: plainText([...el.querySelectorAll(".tgme_widget_message_text")].filter((t) => !t.closest(".tgme_widget_message_reply")).pop()),
      images,
      reactions,
      total: reactions.reduce((a, r) => a + r.value, 0),
      views: el.querySelector(".tgme_widget_message_views")?.textContent.trim() || "",
    });
  }
  return {
    posts,
    minId,
    title: doc.querySelector(".tgme_channel_info_header_title")?.textContent.trim(),
    avatar: absolute(doc.querySelector(".tgme_page_photo_image img")?.getAttribute("src")),
  };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getPage(channel, before) {
  for (let attempt = 0; ; attempt++) {
    let r;
    try { r = await fetch(`${API}/page?channel=${channel}${before ? `&before=${before}` : ""}`); } catch { r = null; }
    if (r?.ok) return parsePage(await r.text());
    if (r?.status === 404) throw new Error("no_preview");
    if (attempt === 3) throw new Error("network");
    await sleep(800 * 2 ** attempt);
  }
}

const inYear = (p) => new Date(p.date).getFullYear() === YEAR;

// Читает посты нужного года. Обычный канал — целиком, очень большой — выборкой.
export async function loadYear(channel, onProgress) {
  const first = await getPage(channel);
  if (!first.posts.length && first.minId === Infinity) throw new Error(first.title ? "empty" : "no_preview");
  const seen = new Map();
  const take = (page) => { for (const p of page.posts) if (inYear(p) && !p.service) seen.set(p.id, p); };
  take(first);
  // Номера постов идут подряд: если пост на MAX_POSTS номеров раньше последнего всё ещё из этого года, канал большой
  const lastId = Math.max(0, ...first.posts.map((p) => p.id));
  const probe = lastId > MAX_POSTS ? await getPage(channel, lastId - MAX_POSTS) : null;
  if (probe?.posts.some((p) => new Date(p.date).getFullYear() >= YEAR)) await sampleYear(channel, first, probe, lastId, take, () => onProgress(seen.size));
  else await readYear(channel, first, take, () => onProgress(seen.size, [...seen.values()].reduce((a, p) => (!a || p.id < a.id ? p : a), null)));
  return { channel, title: first.title || channel, avatar: first.avatar, posts: [...seen.values()] };
}

// От новых постов к старым, пока не закончится год. Соседние страницы запрашиваются пачкой: на странице
// 20 постов, поэтому шаг в 20 номеров не оставляет дыр; если дыра всё же есть, следующая пачка начинается с неё.
async function readYear(channel, first, take, progress) {
  const older = (page) => page.posts.some((p) => new Date(p.date).getFullYear() < YEAR);
  let end = older(first), cursor = first.minId;
  while (!end && cursor > 1) {
    progress();
    const starts = [0, 20, 40, 60].map((d) => cursor - d).filter((b) => b > 1), before = cursor;
    const pages = await Promise.all(starts.map((b) => getPage(channel, b)));
    for (let i = 0; i < pages.length && !end; i++) {
      if (starts[i] < cursor) break; // между страницами дыра: продолжим с cursor
      take(pages[i]);
      end = older(pages[i]);
      cursor = Math.min(cursor, pages[i].minId);
    }
    if (cursor === before) break; // старше постов нет
  }
}

// Большой канал: находим, где начинается год, прикидываем границы месяцев по датам и читаем
// в каждом месяце до PER_MONTH страниц, равномерно разбросанных по нему. Всего около 150 запросов.
const PER_MONTH = 9;
async function sampleYear(channel, first, probe, lastId, take, progress) {
  const points = [], ranges = []; // [номер, время] прочитанных постов и прочитанные отрезки номеров
  const note = (page, before) => { take(page); for (const p of page.posts) points.push([p.id, +new Date(p.date)]); if (page.minId < Infinity) ranges.push([page.minId, before]); };
  const read = async (list) => {
    const out = [];
    for (let i = 0; i < list.length; i += 6) { const part = list.slice(i, i + 6), pages = await Promise.all(part.map((b) => getPage(channel, b))); pages.forEach((p, k) => note(p, part[k])); out.push(...pages); progress(); }
    return out;
  };
  note(first, lastId + 1); note(probe, lastId - MAX_POSTS);
  let a = 1, b = lastId - MAX_POSTS;
  while (b - a > 200) {
    const at = [1, 2, 3, 4, 5, 6].map((k) => Math.round(a + ((b - a) * k) / 7)), pages = await read(at);
    const started = pages.findIndex((p) => p.posts.some((x) => new Date(x.date).getFullYear() >= YEAR));
    [a, b] = started < 0 ? [at[5], b] : [started ? at[started - 1] : a, at[started]];
  }
  await read(Array.from({ length: 24 }, (_, k) => Math.round(b + ((lastId - b) * (k + 0.5)) / 24)));
  points.sort((x, y) => x[0] - y[0]);
  const idAt = (time) => { // номер поста на заданный момент: линейно между двумя ближайшими известными
    const i = points.findIndex((p) => p[1] >= time);
    if (i < 0) return lastId + 1;
    if (!i) return points[0][0];
    const [p, q] = [points[i - 1], points[i]];
    return Math.round(p[0] + ((q[0] - p[0]) * (time - p[1])) / Math.max(1, q[1] - p[1]));
  };
  const plan = [];
  for (let m = 0; m < 12; m++) {
    const from = idAt(+new Date(YEAR, m, 1)), to = idAt(+new Date(YEAR, m + 1, 1)), n = Math.min(PER_MONTH, Math.ceil((to - from) / 20));
    for (let k = 1; k <= n; k++) { const before = Math.round(from + ((to - from) * k) / n); if (!ranges.some(([x, y]) => x <= before - 10 && before - 10 < y)) plan.push(before); }
  }
  await read([...new Set(plan)]);
}

const CARDS = 12;
// Лучший пост каждого месяца. Если постов мало и набралось меньше 12, ёлка добирается
// случайными постами с фото, даже если такой месяц уже есть.
export function pickPosts(posts) {
  const best = [];
  for (const p of posts) {
    if (!p.total) continue;
    const m = new Date(p.date).getMonth();
    if (!best[m] || p.total > best[m].total) best[m] = p;
  }
  const list = best.filter(Boolean), rest = posts.filter((p) => p.images.length && !list.includes(p));
  while (list.length < CARDS && rest.length) list.push(...rest.splice(Math.floor(Math.random() * rest.length), 1));
  return list;
}

// Посты по номерам из ссылки: по одному запросу на пост. Удалённые посты пропускаются.
export async function loadPosts(channel, ids) {
  let info = null;
  const found = await Promise.all(ids.map(async (id) => {
    // запас в 11 номеров, чтобы альбом (до 10 фото) попал на страницу целиком
    const page = await getPage(channel, id + 11);
    if (page.title && !info) info = page;
    // самые свежие посты дополнительно ищем на первой странице канала
    return page.posts.find((p) => p.id === id) || (await getPage(channel)).posts.find((p) => p.id === id);
  }));
  const best = found.filter((p) => p && !p.service);
  if (!best.length) throw new Error("link");
  return { title: info?.title || channel, avatar: info?.avatar, best };
}
