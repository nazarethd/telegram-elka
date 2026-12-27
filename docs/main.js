import { YEAR, MAX_POSTS } from "./config.js";
import { channelName, loadPosts, loadYear, pickBest } from "./telegram.js";
import { drawCard, drawAvatar } from "./card.js";
import { createScene } from "./scene.js";

const $ = (id) => document.getElementById(id);
const MONTHS = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
const ERRORS = {
  no_preview: "Не удалось открыть канал. Проверьте ссылку: канал должен быть публичным, с включённым веб-просмотром.",
  empty: "В этом канале нет постов.",
  too_big: `Канал слишком большой: за ${YEAR} год в нём больше ${MAX_POSTS} постов.`,
  no_posts: `В этом канале нет постов за ${YEAR} год.`,
  no_reactions: `У постов этого канала за ${YEAR} год нет реакций.`,
  link: "Постов из этой ссылки больше нет. Соберите ёлку заново.",
  network: "Не получилось прочитать канал. Попробуйте ещё раз через минуту.",
};
const scene = createScene($("scene"));
window.__tree = scene;

// Готовый результат час хранится в браузере, чтобы повторное открытие не тратило запросы
const key = (c) => `tree:${YEAR}:${c.toLowerCase()}`;
function readSaved(c) {
  try { const s = JSON.parse(localStorage.getItem(key(c))); return s && Date.now() - s.at < 36e5 ? s.data : null; } catch { return null; }
}
function save(c, data) { try { localStorage.setItem(key(c), JSON.stringify({ at: Date.now(), data })); } catch {} }

function status(text, isError = false) {
  $("status").textContent = text;
  $("status").classList.toggle("error", isError);
}

let current = null; // что сейчас висит на ёлке, для ссылки
async function dress(channel, data) {
  status("Развешиваю посты…");
  await document.fonts.load("600 66px Caveat", "Январь").catch(() => {});
  const posts = [...data.best].sort((a, b) => (a.date < b.date ? -1 : 1));
  const [avatar, ...cards] = await Promise.all([drawAvatar(data), ...posts.map((p) => drawCard(p, data))]);
  scene.setChannel(cards, avatar);
  current = { channel, ids: posts.map((p) => p.id) };
  $("share").hidden = false;
  status("");
}

$("form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const channel = channelName($("channel").value);
  if (!channel) return status("Вставьте ссылку вида t.me/канал", true);
  $("go").disabled = true;
  try {
    let data = readSaved(channel);
    if (!data) {
      status("Открываю канал…");
      const all = await loadYear(channel, (n, m) => status(`Прочитано постов: ${n}, дошли до ${MONTHS[m]}`));
      if (!all.posts.length) throw new Error("no_posts");
      const best = pickBest(all.posts);
      if (!best.length) throw new Error("no_reactions");
      data = { title: all.title, avatar: all.avatar, best };
      save(channel, data);
    }
    await dress(channel, data);
  } catch (err) {
    if (!ERRORS[err.message]) console.error(err);
    status(ERRORS[err.message] || ERRORS.network, true);
  } finally {
    $("go").disabled = false;
  }
});

$("save").addEventListener("click", async () => {
  $("save").disabled = true;
  try {
    const blob = await scene.snapshot(), a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `elka-${channelName($("channel").value) || "telegram"}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  } catch (err) { console.error(err); status("Не получилось сохранить картинку. Попробуйте ещё раз.", true); }
  $("save").disabled = false;
});

// ---------- ссылка на готовую ёлку: ?c=канал&p=номера постов&v=ракурс ----------
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch {
    const t = document.createElement("textarea"); t.value = text; t.style.position = "fixed"; document.body.append(t); t.select();
    const ok = document.execCommand("copy"); t.remove(); return ok;
  }
}
$("share").addEventListener("click", async () => {
  const link = `${location.href.split(/[?#]/)[0]}?c=${current.channel}&p=${current.ids.join(",")}&v=${scene.getView().join(",")}`;
  if (await copyText(link)) { $("share").textContent = "Ссылка скопирована"; setTimeout(() => ($("share").textContent = "Скопировать ссылку"), 2000); }
  else status(link); // копирование запрещено: показываем ссылку, чтобы её можно было выделить
});

(async () => {
  const q = new URLSearchParams(location.search), channel = channelName(q.get("c") || "");
  const ids = [...new Set((q.get("p") || "").split(",").filter((x) => /^\d{1,12}$/.test(x)).map(Number))].filter(Boolean).slice(0, 12);
  if (!channel || !ids.length) return;
  $("channel").value = `t.me/${channel}`;
  const view = (q.get("v") || "").split(",").map(Number);
  if (view.length === 3 && view.every(Number.isFinite) && view[2] > 0) scene.setView(view);
  $("go").disabled = true;
  status("Открываю ёлку…");
  try { await dress(channel, await loadPosts(channel, ids)); }
  catch (err) { if (!ERRORS[err.message]) console.error(err); status(ERRORS[err.message] || ERRORS.network, true); }
  finally { $("go").disabled = false; }
})();
