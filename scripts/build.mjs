// Збірка лендингу без залежностей (Node 18+): src/ + site.config.json -> site/
//   node scripts/build.mjs [--prod] [--theme=graphite|emerald|navy]  -> site/ (публікація: падає без юридичних даних)
//   node scripts/build.mjs --all             -> previews/<тема>/ (чорнетка, noindex, відкривається з диска)
//   node scripts/build.mjs --dev [--theme=…] -> previews/dev/   (чорнетка як на сервері, для перевірок)
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { escapeHtml, legalErrors, LEGAL_PAGES, missingFields, renderMarkdown, softMissingFields } from './legal.mjs';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const read = (path) => readFileSync(join(ROOT, path), 'utf8');
const write = (path, text) => writeFileSync(join(ROOT, path), text);
const copy = (from, to) => copyFileSync(join(ROOT, from), join(ROOT, to));
const THEMES = ['graphite', 'emerald', 'navy'];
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
  const text = ['author', 'currency.code', 'currency.label', 'deadline.local', 'deadline.timeZone', 'FALLBACK_URL'];
  const amounts = ['prices.old', 'prices.new', 'prices.products.marathon', 'prices.products.practicum', 'prices.products.pdf'];
  for (const path of text) {
    if (typeof get(path) !== 'string' || !get(path).trim()) fail(`у конфігу немає поля "${path}"`);
  }
  for (const path of amounts) {
    if (!(Number.isFinite(get(path)) && get(path) > 0)) fail(`у конфігу поле "${path}" відсутнє або не є додатним числом`);
  }
  if (!config.FALLBACK_URL.startsWith('https://')) fail(`посилання має починатися з https://: ${config.FALLBACK_URL}`);
  if (!THEMES.includes(config.theme)) fail(`поле "theme" має бути одним із: ${THEMES.join(', ')}`);
  if (!SNOW_MODES.includes(config.snow)) fail(`поле "snow" має бути одним із: ${SNOW_MODES.join(', ')}`);
  const isTones = Array.isArray(config.tones) && config.tones.length === 11 && config.tones.every((tone) => tone === 'dark' || tone === 'light');
  if (!isTones) fail('поле "tones" має бути списком з 11 значень "dark" або "light" (по одному на блок сторінки)');
  const cents = (value) => Math.round(value * 100);
  const sum = Object.values(config.prices.products).reduce((total, value) => total + cents(value), 0);
  if (sum !== cents(config.prices.old)) {
    fail(`сума цін продуктів (${sum / 100}) не дорівнює старій ціні (${config.prices.old})`);
  }
  if (config.prices.new >= config.prices.old) fail('нова ціна має бути меншою за стару');
  return config;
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

function umamiTag() {
  const id = process.env.UMAMI_WEBSITE_ID;
  if (!id) return '';
  if (!/^[0-9a-f-]{36}$/i.test(id)) fail('UMAMI_WEBSITE_ID має бути у форматі UUID');
  return `\n  <script defer src="https://cloud.umami.is/script.js" data-website-id="${id}"></script>`;
}

function loadLegal(site) {
  let legal;
  try {
    legal = JSON.parse(read('legal.config.json'));
  } catch (error) {
    fail(`legal.config.json не читається: ${error.message}`);
  }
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
const buildJsonLd = (theme) => ({
  '@context': 'https://schema.org',
  '@graph': [
    { '@type': 'Person', '@id': authorId, name: author, url: home, sameAs: [config.FALLBACK_URL] },
    { '@type': 'WebSite', '@id': `${home}#website`, name: author, url: home, inLanguage: 'uk', publisher: { '@id': authorId } },
    {
      '@type': 'Product',
      '@id': `${home}#product`,
      name,
      description: 'Марафон «4 кроки до своєї мети», практикум «Зціли свою родову енергію», PDF-практикум «Сила присвяти» та медитація «Зустріч із душею» в подарунок.',
      image: `${url}/assets/img/og-image-${theme}.jpg`,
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

// Внутрішні посилання: на сервері від кореня, у previews відносні (відкриваються з диска)
function linker(isPreview, depth) {
  const up = depth ? '../' : './';
  return (path) => (isPreview ? `${up}${path.slice(1)}index.html` : path);
}

function pageTokens(theme, { isPreview, isDraft, depth = 0 }) {
  const base = isPreview ? (depth ? '../' : './') : '/';
  const link = linker(isPreview, depth);
  const themeCss = read(`src/themes/${theme}/theme.css`);
  const background = themeCss.match(/--bg:\s*(#[0-9a-fA-F]{6})/)?.[1] ?? fail(`у темі ${theme} немає --bg`);
  const styles = read('src/styles.css').replaceAll('url(/assets/', `url(${base}assets/`);
  const sizes = {};
  // Тема може мати власне декоративне тло hero: <тема>-hero-bg-d/m.webp
  const heroFile = existsSync(join(ROOT, `site/assets/img/${theme}-hero-bg-d.webp`)) ? 'hero-bg' : 'hero';
  const heroColor = themeCss.match(/--hero-bg:\s*(#[0-9a-fA-F]{6})/)?.[1];
  for (const part of ['hero', 'final']) {
    for (const device of ['d', 'm']) {
      const [width, height] = webpSize(`site/assets/img/${theme}-${part === 'hero' ? heroFile : part}-${device}.webp`);
      const name = `${part.toUpperCase()}_${device.toUpperCase()}`;
      sizes[`${name}W`] = String(width);
      sizes[`${name}H`] = String(height);
    }
  }
  // Попереднє завантаження шрифтів з crossorigin не працює для file://
  const fontPreload = isPreview ? '' : ['inter-normal-300', 'cormorant-normal-400'].map((font) => (
    `  <link rel="preload" as="font" type="font/woff2" crossorigin href="/assets/fonts/${font}-cyrillic.woff2">\n`
  )).join('');

  // Тони блоків діють лише в темі, що має світлі токени; світлий фінальний блок обходиться без фото-тла
  const isFinalLight = themeCss.includes('[data-tone="light"]') && config.tones[9] === 'light';
  const tones = Object.fromEntries(config.tones.map((tone, i) => [`TONE_${i + 1}`, tone]));

  // Снігова шапка не лягає на кремове фото, що зливається зі світлим блоком
  const hasLight = themeCss.includes('[data-tone="light"]');
  const caps = Object.fromEntries(config.tones.map((tone, i) => [`CAP_${i + 1}`, hasLight && tone === 'light' ? '' : ' data-snow']));

  const { seller, contacts } = legal;
  const shared = {
    LINK_OFERTA: link('/oferta/'),
    LINK_PRIVACY: link('/konfidentsiynist/'),
    LINK_REFUND: link('/povernennia/'),
    LINK_CONTACTS: link('/kontakty/'),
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
    FOOTER: render(read('src/footer.html'), shared).trimEnd(),
    // Без посилання на оплату вікно згоди не потрібне: кнопки ведуть у Telegram
    CONSENT: payUrl ? render(read('src/consent.html'), shared) : '',
    ...caps,
    ...tones,
    FINAL_CLASS: isFinalLight ? '' : ' has-bg',
    FINAL_BG: isFinalLight ? '' : render(read('src/final-bg.html'), { ...sizes, BASE: base, THEME: theme }),
    ...sizes,
    THEME: theme,
    THEME_COLOR: heroColor ?? background,
    HERO_FILE: heroFile,
    BASE: base,
    HOME: isPreview ? `${base}index.html` : '/',
    ROBOTS: isPreview ? 'noindex, nofollow' : 'index, follow',
    ROBOTS_404: isPreview ? 'noindex, nofollow' : 'noindex',
    CANONICAL: isPreview ? '' : `  <link rel="canonical" href="${escapeHtml(url)}/">\n`,
    FONT_PRELOAD: fontPreload,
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
    PAY_HREF: escapeHtml(payUrl || config.FALLBACK_URL),
    FALLBACK_URL: escapeHtml(config.FALLBACK_URL),
    CONFIG_JSON: safeJson({ payUrl: payUrl || config.FALLBACK_URL, gate: Boolean(payUrl), fallbackUrl: config.FALLBACK_URL, deadline, snow: config.snow }),
    UMAMI: isDraft ? '' : umamiTag(),
    JSON_LD: safeJson(buildJsonLd(theme)),
    STYLES: themeCss + styles + read('src/legal.css'),
    SCRIPT: read('src/main.js') + (payUrl ? read('src/consent.js') : ''),
    SNOW: read('src/snow.js'),
  };
}

function writePages(dir, theme, options) {
  const tokens = pageTokens(theme, options);
  mkdirSync(join(ROOT, dir, 'assets/img'), { recursive: true });
  write(`${dir}/index.html`, render(read('src/index.html'), tokens));
  write(`${dir}/404.html`, render(read('src/404.html'), tokens));
  for (const page of LEGAL_PAGES) writeLegalPage(dir, theme, page, options);
  for (const file of ['favicon.ico', 'favicon.png', 'apple-touch-icon.png']) copy(`src/themes/${theme}/${file}`, `${dir}/${file}`);
  copy(`src/themes/${theme}/og-image.jpg`, `${dir}/assets/img/og-image-${theme}.jpg`);
}

function legalContent(page, tokens, { isDraft, link }) {
  if (page.slug === 'oplata') return render(read('src/oplata.html'), tokens).trimEnd();
  const { html, toc } = renderMarkdown(read(`legal/${page.slug}.uk.md`), legal, { isDraft, link });
  if (!page.hasToc) return html.join('\n');
  const [title, version, ...rest] = html;
  return [title, version, `<nav class="legal-toc" aria-label="Зміст"><ul>${toc}</ul></nav>`, ...rest].join('\n');
}

function writeLegalPage(dir, theme, page, { isPreview, isDraft }) {
  const tokens = pageTokens(theme, { isPreview, isDraft, depth: 1 });
  const pageUrl = `${escapeHtml(url)}/${page.slug}/`;
  const robots = isPreview || page.isHidden ? 'noindex, nofollow' : 'index, follow';
  mkdirSync(join(ROOT, dir, page.slug), { recursive: true });
  write(`${dir}/${page.slug}/index.html`, render(read('src/legal.html'), {
    ...tokens,
    PAGE_TITLE: escapeHtml(`${page.title} | ${author}`),
    PAGE_DESCRIPTION: escapeHtml(page.description),
    PAGE_ROBOTS: robots,
    PAGE_URL: pageUrl,
    PAGE_CANONICAL: isPreview ? '' : `  <link rel="canonical" href="${pageUrl}">\n`,
    CONTENT: legalContent(page, tokens, { isDraft, link: linker(isPreview, 1) }),
    // Вікно згоди потрібне лише там, де є кнопка оплати
    CONSENT: page.slug === 'oplata' && payUrl ? `${tokens.CONSENT}<script>\n${read('src/consent.js')}</script>\n` : '',
  }));
}

// Шрифти й картинки, потрібні саме цій темі
function copyAssets(dir, theme) {
  const others = THEMES.filter((other) => other !== theme);
  for (const folder of ['fonts', 'img']) {
    mkdirSync(join(ROOT, dir, 'assets', folder), { recursive: true });
    for (const file of readdirSync(join(ROOT, 'site/assets', folder))) {
      if (file.startsWith('.') || file.startsWith('og-image') || others.some((other) => file.startsWith(`${other}-`))) continue;
      copy(`site/assets/${folder}/${file}`, `${dir}/assets/${folder}/${file}`);
    }
  }
}

const args = process.argv.slice(2);
const unknown = args.find((arg) => !['--all', '--dev', '--prod'].includes(arg) && !arg.startsWith('--theme='));
if (unknown) fail(`невідомий ключ ${unknown}`);
const isDev = args.includes('--dev');
const isAll = args.includes('--all');
if (args.includes('--prod') && (isDev || isAll)) fail('--prod не поєднується з --dev чи --all');

const missing = missingFields(legal);
function warnDraft() {
  if (missing.length) console.warn(`Увага, чорнетка: не заповнено в legal.config.json (потрібно для публікації):\n  ${missing.join('\n  ')}`);
  const soft = softMissingFields(legal);
  if (soft.length) console.warn(`Увага: також не вирішено: ${soft.join(', ')}`);
  if (!payUrl) console.warn('Увага: payments.payUrl порожній, кнопки ведуть на FALLBACK_URL, вікно згоди не відкривається');
}
if (isAll) {
  for (const theme of THEMES) {
    copyAssets(`previews/${theme}`, theme);
    writePages(`previews/${theme}`, theme, { isPreview: true, isDraft: true });
    console.log(`Готово: previews/${theme}/index.html`);
  }
  warnDraft();
  process.exit(0);
}
const theme = args.find((arg) => arg.startsWith('--theme='))?.slice('--theme='.length) ?? config.theme;
if (!THEMES.includes(theme)) fail(`невідома тема: ${theme}`);

const today = new Date().toISOString().slice(0, 10);
const offerLine = isExpired
  ? `Пропозиція завершилась ${deadlineDate}.`
  : `Ціна набору: ${money(prices.new)} замість ${money(prices.old)}, до ${deadlineDate} включно (за Києвом).`;

if (!isDev && missing.length) {
  fail(`для публікації заповніть у legal.config.json:\n  ${missing.join('\n  ')}\n  (чорнетка: --dev або --all)`);
}
const out = isDev ? 'previews/dev' : 'site';
if (isDev) copyAssets(out, theme);
if (!isDev && new URL(url).hostname !== legal.site.domain) console.warn(`Увага: SITE_URL (${url}) не збігається з site.domain (${legal.site.domain})`);
writePages(out, theme, { isPreview: false, isDraft: isDev });
write(`${out}/robots.txt`, `User-agent: *\nAllow: /\n\nSitemap: ${url}/sitemap.xml\n`);
write(`${out}/sitemap.xml`, `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${['', ...LEGAL_PAGES.filter((page) => !page.isHidden).map((page) => `${page.slug}/`)]
  .map((path) => `  <url><loc>${escapeHtml(home + path)}</loc><lastmod>${today}</lastmod></url>`).join('\n')}
</urlset>
`);
write(`${out}/llms.txt`, `# ${name}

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
- [Telegram авторки](${config.FALLBACK_URL})
`);

console.log(`Готово (${theme}): ${url} · ${money(prices.new)} · до ${deadline}${isExpired ? ' · ЗАВЕРШЕНО' : ''}`);
if (isDev) warnDraft();
