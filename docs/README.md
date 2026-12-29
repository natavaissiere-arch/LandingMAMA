# Лендинг «Новорічний набір»

Статический сайт: лендинг и юридические страницы. Сборка без зависимостей, нужен Node 18+ (на Netlify 20).

## Собрать и посмотреть

```sh
node scripts/build.mjs             # site/ с noindex; незаполненные поля видны жёлтым
node scripts/build.mjs --strict    # site/ для запуска: индексация; падает на пустых полях
node scripts/check.mjs             # в site/ нет лишних файлов и битых ссылок
python3 -m http.server -d site 8080   # http://localhost:8080
```

`site/` создаётся сборкой и в репозиторий не входит. Сборка не очищает папку: если вы убрали файл из `static/`,
переименуйте или удалите старую `site/` перед проверкой.

## Где что менять

| Что | Где |
|---|---|
| Цены, валюта, дедлайн, имя | `site.config.json` |
| Telegram (один ник для всего сайта) | `telegram` в `site.config.json` |
| Тона 11 блоков (`dark`/`light`) и режим снега (`interactive`, `fall`, `off`) | `tones`, `snow` в `site.config.json` |
| Ссылка на оплату, реквизиты, факты для юридических страниц | `legal.config.json` |
| Тексты и разметка | `src/index.html`, `src/404.html` |
| Тексты юридических страниц | `legal/*.uk.md` |
| Окно согласия, футер, шаблон юридических страниц, `/oplata/` | `src/consent.*`, `src/footer.html`, `src/legal.html`, `src/oplata.html` |
| Цвета и стили, скрипты, снег | `src/theme.css`, `src/styles.css`, `src/legal.css`, `src/main.js`, `src/snow.js` |
| Картинки, шрифты, иконки, `_headers` | `static/` |

## Цена и дата

- Цена: `prices.new` в `site.config.json` и `product.price` в `legal.config.json`.
- Старая цена: `prices.old`; она должна равняться сумме `prices.products`. Процент скидки считается сам.
- Дата: `deadline.local` в `site.config.json` и `product.priceValidUntil` в `legal.config.json`.

Сборка проверяет, что значения в двух конфигах совпадают. В юридических текстах правьте `legal.config.json`,
а не сами тексты. Картинки в `/assets/` кешируются на год: заменяя файл, давайте ему новое имя.

## Юридические данные и режим STRICT_LEGAL

`legal.config.json` содержит только подтверждённые факты, неизвестное остаётся `null`.
Со `--strict` или `STRICT_LEGAL=1` сборка **падает**, пока не заполнены `seller.address`, `contacts.hoursDays`,
`site.domain`, `site.effectiveDate`, `payments.payUrl`, `payments.dataReceivedFromPayment`, `product.accessTerm`,
и включает индексацию. Без строгого режима сборка проходит, все страницы получают `noindex`,
а пустые поля видны посетителям как `⟦УТОЧНИТИ: …⟧`.

Что проверить юристу: [LEGAL-TO-CHECK.md](LEGAL-TO-CHECK.md). Откуда взяты значения: [FACTS-SOURCES.md](FACTS-SOURCES.md).

## Деплой на Netlify

Команда сборки, папка `site` и версия Node заданы в `netlify.toml`. Переменные окружения:

- `STRICT_LEGAL=1`: обязательна для запуска в бой.
- `SITE_URL=https://newyearset.netlify.app`: адрес для canonical, OG, sitemap и JSON-LD. Без неё берётся `URL`,
  который Netlify задаёт сам.

Аналитики и cookies на сайте нет. Если их добавить, исправьте политику конфиденциальности.

## WayForPay: возврат после оплаты

- В кабинете WayForPay укажите `returnUrl`: `https://<домен>/pay-return`.
- Проверка после деплоя: `curl -i -X POST https://<домен>/pay-return` (ожидаем 303 и `location: /oplata/`).
- В документации Netlify кода 303 нет. Если проверка покажет другое, замените в `netlify.toml` `303` на `302`
  или включите в кабинете WayForPay «Вимкнути відправку POST на returnUrl».

## После дедлайна

Страница сама переключается в «Пропозиція завершилась»: цены скрыты, кнопки ведут в Telegram.
Чтобы обновились meta description, JSON-LD и `llms.txt`, после этой даты запустите деплой ещё раз.
