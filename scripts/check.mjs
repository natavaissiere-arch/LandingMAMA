// Перевірка site/: немає файлів без посилань і посилань на відсутні файли
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const SITE = join(dirname(dirname(fileURLToPath(import.meta.url))), 'site');
const files = readdirSync(SITE, { recursive: true }).filter((f) => statSync(join(SITE, f)).isFile());
// Точки входу: їх відкриває браузер, пошуковик або хостинг
const used = new Set(['index.html', '404.html', 'robots.txt', 'llms.txt', '_headers']);
const missing = new Set();
for (const file of files.filter((f) => /\.(html|css|js|txt|xml)$/.test(f))) {
  const text = readFileSync(join(SITE, file), 'utf8');
  const own = text.match(/rel="canonical" href="(https?:\/\/[^/"]+)/)?.[1];
  const refs = [...text.matchAll(/(?:href|src)="([^"]+)"|srcset="([^"]+)"|url\(['"]?([^'")]+)|content="(https?:[^"]+)"|<loc>([^<]+)|Sitemap: (\S+)|"(?:url|image)":"([^"]+)"/g)]
    .flatMap((m) => m.slice(1).filter(Boolean))
    .flatMap((ref) => ref.split(',').map((part) => part.trim().split(' ')[0]));
  for (let ref of refs) {
    if (own && ref.startsWith(own)) ref = ref.slice(own.length) || '/';
    else if (/^https?:\/\/newyearset\.netlify\.app|^http:\/\/localhost:8080/.test(ref)) ref = new URL(ref).pathname;
    if (/^(https?:|mailto:|tel:|#|data:)/.test(ref)) continue;
    let path = ref.split(/[?#]/)[0];
    path = path.startsWith('/') ? path.slice(1) : relative(SITE, join(SITE, dirname(file), path));
    if (path === '' || path.endsWith('/')) path += 'index.html';
    if (files.includes(path)) used.add(path);
    else missing.add(`${file} -> ${ref}`);
  }
}
const unused = files.filter((f) => !used.has(f));
console.log(`Файлів у site/: ${files.length}; без посилань: ${unused.length}; битих посилань: ${missing.size}`);
for (const f of unused) console.log(`  без посилань: ${f}`);
for (const m of missing) console.log(`  немає файлу: ${m}`);
process.exit(unused.length || missing.size ? 1 : 0);
