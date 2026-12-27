// Отдаёт странице с ёлкой открытую веб-версию канала и картинки постов.
//   /page?channel=durov&before=123  — HTML одной страницы t.me/s/durov
//   /img?u=https://cdn4.telesco.pe/… — картинка из поста
const CORS = { "Access-Control-Allow-Origin": "*" };
const fail = (status, error) => Response.json({ error }, { status, headers: CORS });

function imageAllowed(u) {
  if (u.protocol !== "https:" || u.port || u.username) return false;
  if (u.hostname === "t.me") return u.pathname.startsWith("/i/emoji/");
  return /(^|\.)(telesco\.pe|telegram-cdn\.org|telegram\.org)$/.test(u.hostname);
}

export default {
  async fetch(request) {
    if (request.method === "OPTIONS") return new Response(null, { headers: CORS });
    if (request.method !== "GET") return fail(405, "method");
    const url = new URL(request.url);

    try {
      if (url.pathname === "/page") {
        const channel = url.searchParams.get("channel") || "";
        const before = url.searchParams.get("before") || "";
        if (!/^[a-zA-Z]\w{3,31}$/.test(channel) || !/^\d{0,12}$/.test(before)) return fail(400, "bad_request");
        const r = await fetch(`https://t.me/s/${channel}${before ? `?before=${before}` : ""}`, {
          redirect: "manual",
          headers: { "User-Agent": "Mozilla/5.0", "Accept-Language": "en" },
          cf: { cacheTtlByStatus: { "200-299": 300 }, cacheEverything: true },
        });
        // Нет такого канала или у него выключен веб-просмотр: Telegram уводит на t.me/<имя>
        if (r.status >= 300 && r.status < 400) return fail(404, "no_preview");
        if (!r.ok) return fail(r.status === 429 ? 429 : 502, "telegram");
        return new Response(r.body, {
          headers: { ...CORS, "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=300" },
        });
      }

      if (url.pathname === "/img") {
        let u;
        try { u = new URL(url.searchParams.get("u")); } catch { return fail(400, "bad_request"); }
        if (!imageAllowed(u)) return fail(403, "host");
        const opts = { redirect: "manual", cf: { cacheTtl: 86400, cacheEverything: true } };
        let r = await fetch(u, opts);
        if (r.status >= 300 && r.status < 400) {
          const next = new URL(r.headers.get("Location"), u);
          if (!imageAllowed(next)) return fail(403, "host");
          r = await fetch(next, opts);
        }
        const type = r.headers.get("Content-Type") || "";
        if (!r.ok || !/^image\/(?!svg)/.test(type)) return fail(502, "image");
        return new Response(r.body, {
          headers: { ...CORS, "Content-Type": type, "Cache-Control": "public, max-age=86400" },
        });
      }
    } catch {
      return fail(502, "telegram");
    }
    return fail(404, "not_found");
  },
};
