import { YEAR } from "./config.js";
import { channelName, loadPosts, loadYear, pickPosts } from "./telegram.js";
import { drawCard, drawAvatar } from "./card.js";
import { encode, decode } from "./link.js";
import { buildUI, flash } from "./ui.js";
import { createScene } from "./scene.js";

const $ = (id) => document.getElementById(id);
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const ERRORS = {
  no_preview: "Can't open this channel. Check the link: the channel must be public with web preview on.",
  empty: "This channel has no posts.",
  no_posts: `This channel has no posts from ${YEAR}.`,
  no_reactions: `No reactions or photos in this channel's ${YEAR} posts.`,
  link: "The posts from this link are gone. Decorate a new tree.",
  network: "Couldn't read the channel. Try again in a minute.",
};
buildUI();

const loaderMessage = (text) => { $("loader").querySelector("p").textContent = text; };
let scene;
try { scene = createScene($("scene")); }
catch (err) { loaderMessage("This page needs WebGL. Try another browser or turn on hardware acceleration."); throw err; }
window.__tree = scene;
scene.ready.then(() => $("loader").classList.add("done"), (err) => { console.error(err); loaderMessage("The tree couldn't start. Reload the page or try another browser."); });

// Готовый результат час хранится в браузере, чтобы повторное открытие не тратило запросы
const key = (c) => `tree2:${YEAR}:${c.toLowerCase()}`;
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
  status("Hanging the posts…");
  await document.fonts.load("600 66px Caveat", "January").catch(() => {});
  const posts = [...data.best].sort((a, b) => (a.date < b.date ? -1 : 1));
  const [avatar, ...cards] = await Promise.all([drawAvatar(data), ...posts.map((p) => drawCard(p, data))]);
  await scene.ready;
  scene.setChannel(cards, avatar);
  current = { channel, ids: posts.map((p) => p.id) };
  $("share").hidden = $("save").hidden = false;
  status("");
}
async function run(job) {
  $("go").disabled = true;
  try { await job(); } catch (err) {
    if (!ERRORS[err.message]) console.error(err);
    status(ERRORS[err.message] || ERRORS.network, true);
  } finally { $("go").disabled = false; }
}

$("form").addEventListener("submit", (e) => {
  e.preventDefault();
  const channel = channelName($("channel").value);
  if (!channel) return status("Paste a link like t.me/channel", true);
  run(async () => {
    let data = readSaved(channel);
    if (!data) {
      status("Opening the channel…");
      const all = await loadYear(channel, (n, oldest) => status(oldest ? `${n} posts read, back to ${MONTHS[new Date(oldest.date).getMonth()]}` : `Big channel! Picking from ${n} posts so far`));
      if (!all.posts.length) throw new Error("no_posts");
      const best = pickPosts(all.posts);
      if (!best.length) throw new Error("no_reactions");
      data = { title: all.title, avatar: all.avatar, best };
      save(channel, data);
    }
    await dress(channel, data);
  });
});

$("save").addEventListener("click", async () => {
  $("save").disabled = true;
  try {
    const blob = await scene.snapshot(), a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${current.channel}-christmas-tree.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    flash($("save"), "Saved!");
  } catch (err) { console.error(err); status("Couldn't save the image. Try again.", true); }
  $("save").disabled = false;
});

// ---------- ссылка на готовую ёлку: ?канал=код ----------
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch {
    const t = document.createElement("textarea"); t.value = text; t.style.position = "fixed"; document.body.append(t); t.select();
    const ok = document.execCommand("copy"); t.remove(); return ok;
  }
}
$("share").addEventListener("click", async () => {
  const link = `${location.href.split(/[?#]/)[0]}?${current.channel}=${encode(current.ids, scene.getView())}`;
  if (await copyText(link)) flash($("share"), "Copied!");
  else status(link); // копирование запрещено: показываем ссылку, чтобы её можно было выделить
});

function readLink() {
  const q = new URLSearchParams(location.search), [name, code] = [...q][0] || [];
  const short = channelName(name || "") && decode(code || "");
  if (short) return { channel: channelName(name), ...short };
  // прежний вид ссылки: ?c=канал&p=номера&v=ракурс
  const channel = channelName(q.get("c") || ""), view = (q.get("v") || "").split(",").map(Number);
  const ids = [...new Set((q.get("p") || "").split(",").filter((x) => /^\d{1,12}$/.test(x)).map(Number))].filter(Boolean).slice(0, 12);
  return channel && ids.length ? { channel, ids, view: view.length === 3 && view.every(Number.isFinite) && view[2] > 0 ? view : null } : null;
}
const link = readLink();
if (link) {
  $("channel").value = `t.me/${link.channel}`;
  if (link.view) scene.setView(link.view);
  status("Opening the tree…");
  run(async () => dress(link.channel, await loadPosts(link.channel, link.ids)));
}
