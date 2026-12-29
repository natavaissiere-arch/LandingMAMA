// Збірка лендингу без залежностей (Node 18+): src/ + static/ + конфіги -> site/
//   node scripts/build.mjs                        -> site/ з noindex; незаповнені поля видно жовтим
//   node scripts/build.mjs --strict | STRICT_LEGAL=1 -> site/ для запуску: індексація; падає без юридичних даних
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { escapeHtml, legalErrors, LEGAL_PAGES, missingFields, renderMarkdown, softMissingFields } from './legal.mjs';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const read = (path) => readFileSync(join(ROOT, path), 'utf8');
const write = (path, text) => writeFileSync(join(ROOT, path), text);
const SNOW_MODES = ['interactive', 'fall', 'off'];

function fail(message) {
  console.error(`Помилка збірки: ${message}`);
  process.exit(1);
}

function loadConfig() {
  let config;
  try {
    config = JSON.parse(read('site.config.json'));
  } catch (error) {
    fail(`site.config.json не читається: ${error.message}`);
  }
  const get = (path) => path.split('.').reduce((node, key) => node?.[key], config);
  const text = ['author', 'currency.code', 'currency.label', 'deadline.local', 'deadline.timeZone', 'telegram'];
  const amounts = ['prices.old', 'prices.new', 'prices.products.marathon', 'prices.products.practicum', 'prices.products.pdf'];
  for (const path of text) {
    if (typeof get(path) !== 'string' || !get(path).trim()) fail(`у конфігу немає поля "${path}"`);
  }
  for (const path of amounts) {
    if (!(Number.isFinite(get(path)) && get(path) > 0)) fail(`у конфігу поле "${path}" відсутнє або не є додатним числом`);
  }
  if (!/^@[A-Za-z0-9_]{5,32}$/.test(config.telegram)) fail(`поле "telegram" має бути ніком на зразок @name: ${config.telegram}`);
  if (!SNOW_MODES.includes(config.snow)) fail(`поле "snow" має бути одним із: ${SNOW_MODES.join(', ')}`);
  const isTones = Array.isArray(config.tones) && config.tones.length === 11 && config.tones.every((tone) => tone === 'dark' || tone === 'light');
  if (!isTones) fail('поле "tones" має бути списком з 11 значень "dark" або "light" (по одному на блок сторінки)');
  const cents = (value) => Math.round(value * 100);
  const sum = Object.values(config.prices.products).reduce((total, value) => total + cents(value), 0);
  if (sum !== cents(config.prices.old)) {
    fail(`сума цін продуктів (${sum / 100}) не дорівнює старій ціні (${config.prices.old})`);
  }
  if (config.prices.new >= config.prices.old) fail('нова ціна має бути меншою за стару');
  // Нік задано лише в "telegram"; посилання виводиться з нього
  return { ...config, telegramUrl: `https://t.me/${config.telegram.slice(1)}` };
}

// "2027-01-15T23:59:59" у вказаному поясі -> той самий час зі зсувом (+02:00)
function withOffset({ local, timeZone }) {
  const asUtc = Date.parse(`${local}Z`);
  if (Number.isNaN(asUtc)) fail(`неправильна дата дедлайну: ${local}`);
  let format;
  try {
    format = new Intl.DateTimeFormat('en-US', {
      timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit',
    });
  } catch {
    fail(`невідомий часовий пояс: ${timeZone}`);
  }
  const offsetAt = (time) => {
    const p = Object.fromEntries(format.formatToParts(time).map((part) => [part.type, part.value]));
    return Date.UTC(+p.year, p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - time;
  };
  const offset = offsetAt(asUtc - offsetAt(asUtc));
  const minutes = Math.abs(offset / 60000);
  const pad = (value) => String(value).padStart(2, '0');
  return `${local}${offset < 0 ? '-' : '+'}${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
}

function siteUrl() {
  const raw = process.env.SITE_URL || process.env.URL || 'http://localhost:8080';
  if (!/^https?:\/\/[^\s"<>]+$/.test(raw)) fail(`неправильна адреса сайту: ${raw}`);
  return raw.replace(/\/+$/, '');
}

const safeJson = (value) => JSON.stringify(value).replace(/</g, '\\u003c');

// Токени {{NAME}}; значення вже екрановані. Невідомий токен зупиняє збірку.
function render(template, tokens) {
  return template.replace(/\{\{([A-Z0-9_]+)\}\}/g, (match, name) => {
    if (!(name in tokens)) fail(`невідомий токен ${match}`);
    return tokens[name];
  });
}

function loadLegal(site) {
  let legal;
  try {
    legal = JSON.parse(read('legal.config.json'));
  } catch (error) {
    fail(`legal.config.json не читається: ${error.message}`);
  }
  legal.contacts = { ...legal.contacts, telegram: site.telegram, telegramUrl: site.telegramUrl };
  const errors = legalErrors(legal, site);
  if (errors.length) fail(errors.join('\n  '));
  return legal;
}

const config = loadConfig();
const legal = loadLegal(config);
const payUrl = legal.payments.payUrl ?? '';
const url = siteUrl();
const deadline = withOffset(config.deadline);
const isExpired = Date.now() > Date.parse(deadline);
const { author, currency, prices } = config;

const amount = (value) => String(value).replace('.', ',');
const money = (value) => `${amount(value)} ${currency.label}`;
const deadlineDate = new Intl.DateTimeFormat('uk-UA', {
  day: 'numeric', month: 'long', timeZone: config.deadline.timeZone,
}).format(Date.parse(deadline));
const { marathon, practicum, pdf } = prices.products;

const name = 'Новорічний набір «Рік, який я створюю сама»';
const contents = 'Марафон «4 кроки до своєї мети», два практикуми та медитація в подарунок. Усе вже в записі, доступ назавжди.';
const description = isExpired
  ? `${contents} Пропозиція завершилась ${deadlineDate}.`
  : `${contents} ${money(prices.new)} за все до ${deadlineDate}.`;
if (name.length > 60) console.warn(`Увага: title довший за 60 символів (${name.length})`);
if (description.length > 155) console.warn(`Увага: description довший за 155 символів (${description.length})`);

const home = `${url}/`;
const authorId = `${home}#author`;
const buildJsonLd = () => ({
  '@context': 'https://schema.org',
  '@graph': [
    { '@type': 'Person', '@id': authorId, name: author, url: home, sameAs: [config.telegramUrl] },
    { '@type': 'WebSite', '@id': `${home}#website`, name: author, url: home, inLanguage: 'uk', publisher: { '@id': authorId } },
    {
      '@type': 'Product',
      '@id': `${home}#product`,
      name,
      description: 'Марафон «4 кроки до своєї мети», практикум «Зціли свою родову енергію», PDF-практикум «Сила присвяти» та медитація «Зустріч із душею» в подарунок.',
      image: `${url}/assets/img/og-image-navy.jpg`,
      brand: { '@type': 'Brand', name: author },
      offers: {
        '@type': 'Offer',
        url: home,
        price: prices.new,
        priceCurrency: currency.code,
        priceValidUntil: config.deadline.local.slice(0, 10),
        availability: `https://schema.org/${isExpired ? 'Discontinued' : 'InStock'}`,
        seller: { '@id': authorId },
      },
    },
  ],
});

// Розміри фонових фото читаються з самих файлів webp
function webpSize(path) {
  const b = readFileSync(join(ROOT, path));
  const kind = b.toString('ascii', 12, 16);
  if (kind === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
  if (kind === 'VP8X') return [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1];
  fail(`не вдалося визначити розмір: ${path}`);
}

function pageTokens() {
  const themeCss = read('src/theme.css');
  const themeColor = themeCss.match(/--hero-bg:\s*(#[0-9a-fA-F]{6})/)?.[1] ?? fail('у src/theme.css немає --hero-bg');
  const [heroDW, heroDH] = webpSize('static/assets/img/navy-hero-bg-d.webp');
  const [heroMW, heroMH] = webpSize('static/assets/img/navy-hero-bg-m.webp');

  // Тони блоків; снігова шапка не лягає на кремове фото, що зливається зі світлим блоком
  const tones = Object.fromEntries(config.tones.map((tone, i) => [`TONE_${i + 1}`, tone]));
  const caps = Object.fromEntries(config.tones.map((tone, i) => [`CAP_${i + 1}`, tone === 'light' ? '' : ' data-snow']));

  const { seller, contacts } = legal;
  const shared = {
    SELLER_NAME: escapeHtml(seller.fullName),
    SELLER_RNOKPP: seller.showRnokpp ? escapeHtml(` · РНОКПП ${seller.rnokpp}`) : '',
    TELEGRAM: escapeHtml(contacts.telegram),
    TELEGRAM_URL: escapeHtml(contacts.telegramUrl),
    EMAIL: escapeHtml(contacts.email),
    HOURS: escapeHtml(contacts.hours),
    YEAR: String(new Date().getFullYear()),
    AUTHOR: escapeHtml(author),
  };

  return {
    ...shared,
    ...caps,
    ...tones,
    FOOTER: render(read('src/footer.html'), shared).trimEnd(),
    // Без посилання на оплату вікно згоди не потрібне: кнопки ведуть у Telegram
    CONSENT: payUrl ? render(read('src/consent.html'), shared) : '',
    HERO_DW: String(heroDW),
    HERO_DH: String(heroDH),
    HERO_MW: String(heroMW),
    HERO_MH: String(heroMH),
    THEME_COLOR: themeColor,
    ROBOTS: isStrict ? 'index, follow' : 'noindex, nofollow',
    ROBOTS_404: isStrict ? 'noindex' : 'noindex, nofollow',
    SITE_URL: escapeHtml(url),
    HTML_CLASS: isExpired ? ' class="is-expired"' : '',
    TITLE: escapeHtml(name),
    DESCRIPTION: escapeHtml(description),
    PRICE_OLD: escapeHtml(money(prices.old)),
    PRICE_NEW: escapeHtml(money(prices.new)),
    PRICE_MARATHON: escapeHtml(money(marathon)),
    PRICE_PRACTICUM: escapeHtml(money(practicum)),
    PRICE_PDF: escapeHtml(money(pdf)),
    SUM_LINE: escapeHtml(`${[marathon, practicum, pdf].map(amount).join(' + ')} = ${money(prices.old)}`),
    DISCOUNT: String(Math.round((1 - prices.new / prices.old) * 100)),
    DEADLINE_DATE: escapeHtml(deadlineDate),
    PAY_HREF: escapeHtml(payUrl || config.telegramUrl),
    FALLBACK_URL: escapeHtml(config.telegramUrl),
    CONFIG_JSON: safeJson({ payUrl: payUrl || config.telegramUrl, gate: Boolean(payUrl), fallbackUrl: config.telegramUrl, deadline, snow: config.snow }),
    JSON_LD: safeJson(buildJsonLd()),
    STYLES: themeCss + read('src/styles.css') + read('src/legal.css'),
    SCRIPT: read('src/main.js') + (payUrl ? read('src/consent.js') : ''),
    SNOW: read('src/snow.js'),
  };
}

function writePages(tokens) {
  cpSync(join(ROOT, 'static'), join(ROOT, OUT), { recursive: true, filter: (path) => !path.endsWith('.DS_Store') });
  write(`${OUT}/index.html`, render(read('src/index.html'), tokens));
  write(`${OUT}/404.html`, render(read('src/404.html'), tokens));
  for (const page of LEGAL_PAGES) writeLegalPage(tokens, page);
}

function legalContent(page, tokens) {
  if (page.slug === 'oplata') return render(read('src/oplata.html'), tokens).trimEnd();
  const { html, toc } = renderMarkdown(read(`legal/${page.slug}.uk.md`), legal, { isDraft: !isStrict });
  if (!page.hasToc) return html.join('\n');
  const [title, version, ...rest] = html;
  return [title, version, `<nav class="legal-toc" aria-label="Зміст"><ul>${toc}</ul></nav>`, ...rest].join('\n');
}

function writeLegalPage(tokens, page) {
  const pageUrl = `${escapeHtml(url)}/${page.slug}/`;
  mkdirSync(join(ROOT, OUT, page.slug), { recursive: true });
  write(`${OUT}/${page.slug}/index.html`, render(read('src/legal.html'), {
    ...tokens,
    PAGE_TITLE: escapeHtml(`${page.title} | ${author}`),
    PAGE_DESCRIPTION: escapeHtml(page.description),
    PAGE_ROBOTS: !isStrict || page.isHidden ? 'noindex, nofollow' : 'index, follow',
    PAGE_URL: pageUrl,
    CONTENT: legalContent(page, tokens),
    // Вікно згоди потрібне лише там, де є кнопка оплати
    CONSENT: page.slug === 'oplata' && payUrl ? `${tokens.CONSENT}<script>\n${read('src/consent.js')}</script>\n` : '',
  }));
}

const args = process.argv.slice(2);
const unknown = args.find((arg) => arg !== '--strict');
if (unknown) fail(`невідомий ключ ${unknown}`);
const isStrict = args.includes('--strict') || process.env.STRICT_LEGAL === '1';
const OUT = 'site';
const missing = missingFields(legal);

const today = new Date().toISOString().slice(0, 10);
const offerLine = isExpired
  ? `Пропозиція завершилась ${deadlineDate}.`
  : `Ціна набору: ${money(prices.new)} замість ${money(prices.old)}, до ${deadlineDate} включно (за Києвом).`;

if (isStrict && missing.length) {
  fail(`для публікації заповніть у legal.config.json:\n  ${missing.join('\n  ')}`);
}
if (isStrict && new URL(url).hostname !== legal.site.domain) console.warn(`Увага: SITE_URL (${url}) не збігається з site.domain (${legal.site.domain})`);
writePages(pageTokens());
write(`${OUT}/robots.txt`, `User-agent: *\nAllow: /\n\nSitemap: ${url}/sitemap.xml\n`);
write(`${OUT}/sitemap.xml`, `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${['', ...LEGAL_PAGES.filter((page) => !page.isHidden).map((page) => `${page.slug}/`)]
  .map((path) => `  <url><loc>${escapeHtml(home + path)}</loc><lastmod>${today}</lastmod></url>`).join('\n')}
</urlset>
`);
write(`${OUT}/llms.txt`, `# ${name}

> Набір записаних матеріалів від авторки: ${author}. Мова: українська.

## Що всередині
- Марафон «4 кроки до своєї мети», 14 уроків
- Практикум «Зціли свою родову енергію»
- PDF-практикум «Сила присвяти»
- Медитація «Зустріч із душею» (у подарунок)

Продаються лише набором. Усе вже в записі, доступ назавжди.
Марафон не замінює лікування та допомогу фахівця.

## Ціна та строк
${offerLine}

## Посилання
- [Сторінка набору](${home})
- [Telegram авторки](${config.telegramUrl})
`);

console.log(`Готово: ${url} · ${money(prices.new)} · до ${deadline}${isExpired ? ' · ЗАВЕРШЕНО' : ''}`);
if (!isStrict) {
  console.warn('Увага: нестрога збірка, сторінки мають noindex');
  if (missing.length) console.warn(`Не заповнено в legal.config.json:\n  ${missing.join('\n  ')}`);
  const soft = softMissingFields(legal);
  if (soft.length) console.warn(`Також не вирішено: ${soft.join(', ')}`);
  if (!payUrl) console.warn('payments.payUrl порожній: кнопки ведуть у Telegram, вікно згоди не відкривається');
}
