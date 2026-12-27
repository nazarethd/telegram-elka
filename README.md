# Ёлка из постов Telegram

- `docs/` — страница с ёлкой, для GitHub Pages
- `worker/` — серверная функция Cloudflare, читает канал и картинки

## Запустить у себя (нужен Node.js, аккаунт не нужен)

В одном терминале, из папки `worker`:

    npx wrangler dev

В другом, из папки `docs`:

    npx serve

Открыть адрес, который напечатает вторая команда.

## Выложить

1. В папке `worker`: `npx wrangler login`, затем `npx wrangler deploy`. Команда напечатает адрес вида `https://telegram-tree.<имя>.workers.dev`.
2. Вписать этот адрес в `docs/config.js`.
3. Залить проект в публичный репозиторий GitHub, затем Settings → Pages → ветка `main`, папка `/docs`.

## Настройки картинки

Добавь `?edit` к адресу сайта, откроется панель. Готовый файл `elka-settings.json` переносится в `DEFAULTS` в `docs/settings.js`.
