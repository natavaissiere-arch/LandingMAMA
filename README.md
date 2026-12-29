# Лендинг «Новорічний набір»

Отдельный статический сайт: лендинг и юридические страницы. Netlify публикует папку `site/`.

## Собрать и посмотреть

```sh
node scripts/build.mjs --all            # черновик: все три темы в previews/ (noindex, открываются двойным кликом)
node scripts/build.mjs --dev            # черновик как на сервере, в previews/dev/ (--theme=… для другой темы)
python3 -m http.server -d previews/dev 8080   # http://localhost:8080
node scripts/build.mjs --prod           # публикация в site/ (то же самое без --prod); нужен Node 18+
```

## Где что менять

| Что | Где |
|---|---|
| Тема: `graphite`, `emerald` или `navy` | `theme` в `site.config.json` |
| Тона 11 блоков (`dark`/`light`), видны в теме navy | `tones` в `site.config.json` |
| Снег: `interactive`, `fall` или `off` | `snow` в `site.config.json` |
| Цвета темы, фавикон, og-image | `src/themes/<тема>/` |
| Эффект снега | `src/snow.js` |
| Цены, валюта, дедлайн, контакт после дедлайна, имя | `site.config.json` |
| Ссылка на оплату, реквизиты, факты для юридических страниц | `legal.config.json` |
| Тексты оферты, политики, возврата, контактов | `legal/*.uk.md` |
| Окно согласия, футер, шаблон юридических страниц, `/oplata/` | `src/consent.*`, `src/footer.html`, `src/legal.html`, `src/oplata.html` |
| Тексты и разметка | `src/index.html`, `src/404.html` |
| Стили и скрипт | `src/styles.css`, `src/main.js` |
| Картинки, шрифты, иконки, `_headers` | `site/` (лежат готовыми) |

После правки запустите сборку. `site/index.html`, `404.html`, `robots.txt`, `sitemap.xml`, `llms.txt` и папки юридических страниц
генерируются, руками их не меняйте.

- **Ссылка на оплату:** `payments.payUrl` в `legal.config.json`. Пока она пустая, кнопки ведут на `FALLBACK_URL`
  (Telegram), а окно согласия не открывается.
- **Цены:** сумма `prices.products` должна равняться `prices.old`, иначе сборка остановится. Процент скидки считается сам.
- **Евро:** `"currency": { "code": "EUR", "label": "€" }` и новые суммы.
- **Дата:** `deadline.local` в часовом поясе `deadline.timeZone`.
- Картинки в `/assets/` кешируются на год. Заменяя файл, давайте ему новое имя.

## Юридические данные

`legal.config.json` содержит только подтверждённые факты; неизвестное остаётся `null`. В черновике такое поле
видно жёлтым `⟦УТОЧНИТИ: …⟧`. Публикационная сборка **падает**, пока не заполнены: `seller.address`,
`contacts.hoursDays`, `site.domain`, `site.effectiveDate`, `payments.payUrl`, `payments.dataReceivedFromPayment`,
`analytics.hosting`, `analytics.usesCookies`, `product.accessTerm`. Значит, и деплой на Netlify не пройдёт.

Если цена или дедлайн меняются, поменяйте их в обоих конфигах: сборка проверяет, что они совпадают.
Что проверить юристу перед публикацией: [LEGAL-TO-CHECK.md](LEGAL-TO-CHECK.md).

## WayForPay: возврат после оплаты

- В кабинете WayForPay укажите `returnUrl`: `https://<домен>/pay-return`. Правило в `netlify.toml`
  отвечает 303 и превращает POST в GET на `/oplata/`.
- Запасной вариант: в разделе сообщений кабинета WayForPay включить «Вимкнути відправку POST на returnUrl».
- Проверка после деплоя: `curl -i -X POST https://<домен>/pay-return` (ожидаем 303 и `location: /oplata/`).
- В документации Netlify перечислены коды 301, 302, 200 и 404, а 303 там нет. Если проверка покажет другое,
  замените в `netlify.toml` `status = 303` на `302` (браузеры и после 302 переходят методом GET).

## Деплой на Netlify

Подключите репозиторий: команда сборки и папка уже заданы в `netlify.toml`.

- Адрес для canonical, OG, sitemap и JSON-LD берётся из `SITE_URL`, а без неё из `URL` (Netlify задаёт сам).
- Аналитика Umami появляется, только если задана переменная `UMAMI_WEBSITE_ID`.
- Ручной деплой: `SITE_URL=https://ваш-домен node scripts/build.mjs`, затем загрузить `site/`.
  Без `SITE_URL` в файлах останется `http://localhost:8080`.

## После дедлайна

Страница сама переключается в «Пропозиція завершилась»: цены скрыты, кнопки ведут в Telegram.
Чтобы обновились и meta description, JSON-LD и `llms.txt`, после этой даты запустите деплой ещё раз.

## Отступление от стайлгайда

Тёмная тема, светлый текст и золотой акцент на тёмном фоне вместо светлой палитры стайлгайда — сознательное решение для новогодней версии; источники фото в `landing-src/CREDITS.md`.

В теме navy фон hero — фото `navy-hero-bg-*.webp` справа (на телефоне снизу) на плоском цвете `--hero-bg` (средний цвет левых 5% оригинала); край фото смягчён `mask-image` 80px, чтобы не было шва.

Фото в блоці «Енергетична сепарація» (і кремові фото в світлих блоках navy) розчиняють краї через `mask-image` з градієнтом: пряме прохання замовниці, виняток із заборони градієнтів у стайлгайді.
