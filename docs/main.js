import { YEAR, MAX_POSTS } from "./config.js";
import { channelName, loadYear, pickBest } from "./telegram.js";
import { drawCard } from "./card.js";
import { createScene } from "./scene.js";

const $ = (id) => document.getElementById(id);
const MONTHS = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
const ERRORS = {
  no_preview: "Не удалось открыть канал. Проверьте ссылку: канал должен быть публичным, с включённым веб-просмотром.",
  empty: "В этом канале нет постов.",
  too_big: `Канал слишком большой: за ${YEAR} год в нём больше ${MAX_POSTS} постов.`,
  no_posts: `В этом канале нет постов за ${YEAR} год.`,
  no_reactions: `У постов этого канала за ${YEAR} год нет реакций.`,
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
    status("Развешиваю посты…");
    await document.fonts.load("600 66px Caveat", "Январь").catch(() => {});
    scene.setCards(await Promise.all(data.best.map((p) => drawCard(p, data))));
    status("");
  } catch (err) {
    if (!ERRORS[err.message]) console.error(err);
    status(ERRORS[err.message] || ERRORS.network, true);
  } finally {
    $("go").disabled = false;
  }
});
