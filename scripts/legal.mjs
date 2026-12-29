// Юридичні дані з legal.config.json та перетворення legal/*.md на HTML.
// Невідомі факти лишаються null: у чорнетці вони видимі, у публікаційній збірці зупиняють її.

// Без цих полів публікація неможлива
const REQUIRED = [
  'seller.address', 'contacts.hoursDays', 'site.domain', 'site.effectiveDate', 'payments.payUrl',
  'payments.dataReceivedFromPayment', 'analytics.hosting', 'analytics.usesCookies', 'product.accessTerm',
];
// Використовуються в тексті, але не блокують публікацію: у чорнетці видимі, у готовій збірці опускаються
const SOFT = ['privacy.retention', 'site.adultsOnly'];

export const LEGAL_PAGES = [
  { slug: 'oferta', title: 'Публічна оферта', description: 'Умови купівлі цифрового продукту «Новорічний набір»: склад, ціна, оплата та доступ.', hasToc: true },
  { slug: 'konfidentsiynist', title: 'Політика конфіденційності', description: 'Які персональні дані обробляються під час відвідування сайту та купівлі набору.' },
  { slug: 'povernennia', title: 'Умови повернення', description: 'Умови повернення коштів за цифровий продукт «Новорічний набір» і порядок звернення.' },
  { slug: 'kontakty', title: 'Контакти', description: 'Реквізити продавця, електронна пошта, Telegram і години прийому звернень.' },
  { slug: 'oplata', title: 'Статус оплати', description: 'Що робити після оплати набору та куди писати, якщо доступ не відкрився.', isHidden: true },
];

export const getPath = (object, path) => path.split('.').reduce((node, key) => node?.[key], object);
const isEmpty = (value) => value === null || value === undefined || value === '' || (Array.isArray(value) && value.length === 0);

export const escapeHtml = (value) => String(value)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function missingFields(legal) {
  return REQUIRED.filter((path) => isEmpty(getPath(legal, path)));
}

export function softMissingFields(legal) {
  return SOFT.filter((path) => isEmpty(getPath(legal, path)));
}

// Перевірка заповнених значень і збігу з site.config.json; повертає список помилок
export function legalErrors(legal, site) {
  const errors = [];
  const get = (path) => getPath(legal, path);
  const need = ['seller.fullName', 'seller.status', 'seller.rnokpp', 'contacts.email', 'contacts.telegram', 'contacts.telegramUrl', 'contacts.hours', 'product.name', 'product.price', 'site.version'];
  for (const path of need) if (typeof get(path) !== 'string' || !get(path).trim()) errors.push(`у legal.config.json немає поля "${path}"`);
  const payUrl = get('payments.payUrl');
  if (!isEmpty(payUrl) && !/^https:\/\/[^\s"<>]+$/.test(payUrl)) errors.push('payments.payUrl має починатися з https://');
  const date = get('site.effectiveDate');
  if (!isEmpty(date) && !(/^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(Date.parse(date)))) errors.push('site.effectiveDate має бути у форматі РРРР-ММ-ДД');
  if (!isEmpty(get('analytics.usesCookies')) && typeof get('analytics.usesCookies') !== 'boolean') errors.push('analytics.usesCookies має бути true або false');
  if (get('site.gdprSection') !== false) errors.push('site.gdprSection: тексту розділу GDPR немає, залиште false');
  if (site.currency.code !== get('product.currency') || get('product.price') !== `${site.prices.new} ${site.currency.label}`) {
    errors.push('product.price / product.currency не збігаються з ціною в site.config.json');
  }
  if (get('product.priceValidUntil') !== `${site.deadline.local} ${site.deadline.timeZone}`) {
    errors.push('product.priceValidUntil не збігається з deadline у site.config.json');
  }
  return errors;
}

const longDate = (iso) => new Intl.DateTimeFormat('uk-UA', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
  .format(Date.parse(iso)).replace(/\s*р\.$/, ' року');

// Значення для токенів {{a.b}}: конфіг плюс похідні тексти
function values(legal) {
  const { seller, product, analytics, site } = legal;
  const [day, time] = product.priceValidUntil.split(' ')[0].split('T');
  const cookies = analytics.usesCookies;
  const vat = seller.vatPayer;
  return {
    ...legal,
    seller: {
      ...seller,
      publicName: seller.publicNameConfirmed ? seller.publicName : null,
      vatText: typeof vat === 'boolean' ? `Продавець ${vat ? '' : 'не '}є платником ПДВ.` : null,
    },
    product: { ...product, priceUntil: `${longDate(day)} ${time} за київським часом` },
    analytics: {
      ...analytics,
      cookiesText: isEmpty(cookies) ? null : `Інструмент аналітики ${cookies ? '' : 'не '}використовує cookies.`,
    },
    site: {
      ...site,
      effectiveDate: isEmpty(site.effectiveDate) ? null : longDate(site.effectiveDate),
      childrenText: site.adultsOnly === true ? 'Сайт не призначений для осіб віком до 18 років.' : null,
    },
  };
}

// Похідний ключ -> поле конфіга, яке треба заповнити
const SOURCE = { 'analytics.cookiesText': 'analytics.usesCookies', 'site.childrenText': 'site.adultsOnly' };

export const todo = (path) => `<mark class="todo">⟦УТОЧНИТИ: ${path}⟧</mark>`;

// Підмножина Markdown: # і ##, списки "- ", **жирний**, [посилання](адреса), {{a.b}}.
// "{{?a.b}}" на початку рядка: рядок потрапляє на сторінку, лише якщо значення є.
// "#." нумерується автоматично, щоб пропущений розділ не лишав дірки.
export function renderMarkdown(source, legal, { isDraft, link }) {
  const data = values(legal);
  const isShown = (path) => {
    const value = getPath(data, path);
    if (path === 'site.adultsOnly') return value === true || (isDraft && isEmpty(value));
    if (path === 'privacy.retention') return isDraft || !isEmpty(value);
    return !isEmpty(value) && value !== false;
  };
  const fill = (text) => text.replace(/\{\{([a-zA-Z.]+)\}\}/g, (match, path) => {
    const value = getPath(data, path);
    if (isEmpty(value)) return todo(SOURCE[path] ?? path);
    return escapeHtml(Array.isArray(value) ? value.join(', ') : value);
  });
  const inline = (text) => fill(escapeHtml(text)
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (match, label, href) => `<a href="${href.startsWith('/') ? link(href) : href}">${label}</a>`));

  const out = [];
  const toc = [];
  let list = [];
  let section = 0;
  let sections = 0;
  const flush = () => {
    if (list.length) out.push(`<ul>${list.map((item) => `<li>${item}</li>`).join('')}</ul>`);
    list = [];
  };
  for (let line of source.split(/\r?\n/)) {
    const condition = line.match(/^\{\{\?([a-zA-Z.]+)\}\}/);
    if (condition) {
      if (!isShown(condition[1])) continue;
      line = line.slice(condition[0].length);
    }
    if (!line.trim()) continue;
    if (line.startsWith('- ')) { list.push(inline(line.slice(2))); continue; }
    flush();
    if (line === '{{product.contents}}') {
      out.push(`<ul>${data.product.contents.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>`);
      continue;
    }
    if (line.startsWith('## ')) {
      sections += 1;
      section += 1;
      const text = line.slice(3).replace(/^#\./, `${section}.`);
      toc.push({ id: `rozdil-${sections}`, text });
      out.push(`<h2 id="rozdil-${sections}">${inline(text)}</h2>`);
    } else if (line.startsWith('# ')) {
      out.push(`<h1 class="kml-h2">${inline(line.slice(2))}</h1>`);
    } else {
      out.push(`<p>${inline(line.replace(/^#\./, `${section}.`))}</p>`);
    }
  }
  flush();
  return { html: out, toc: toc.map((item) => `<li><a href="#${item.id}">${escapeHtml(item.text)}</a></li>`).join('') };
}
