#!/usr/bin/env node
/**
 * Link checker for the built site.
 *
 *   npm run build && node scripts/check-links.js            # internal links only
 *   node scripts/check-links.js --external                  # also request every external URL
 *   node scripts/check-links.js --dir=dist                  # site folder (default: dist)
 *
 * Checks, in every .html file under the site folder:
 *   - href, src, srcset, data-full, data-lesson-text: the file or page exists (clean URLs:
 *     /about-us → about-us/index.html or about-us.html), and any #fragment matches an id on that page
 *   - href="#" and empty links (placeholders)
 * And in the data the pages load at runtime:
 *   - src/data/events.json: flyer files and links
 *   - src/data/courses/*.json: every slide (and its -640/-1024 WebP sizes) and the slides PDF
 * Course player links (#m2l3, #m1-quiz, …) count as valid fragments on their course page.
 *
 * External URLs (--external) are requested with HEAD, then GET if HEAD is refused.
 * 404/410 and network errors fail the run; 401/403/429/999 are listed as "blocked" because
 * many sites refuse automated requests. Exits with 1 if anything is broken.
 */
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join, relative, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { courseSteps } from '../src/js/course-page.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const checkExternal = args.includes('--external');
const SITE = resolve(ROOT, args.find((a) => a.startsWith('--dir='))?.slice(6) ?? 'dist');
const ORIGIN = 'https://prototype.local';
/** Ids created by JavaScript at runtime (event cards). */
const RUNTIME_ID_PREFIXES = ['event-'];

if (!existsSync(SITE)) {
  console.error(`No site folder at ${relative(ROOT, SITE) || SITE}. Run "npm run build" first.`);
  process.exit(1);
}

const walk = (dir) => readdirSync(dir).flatMap((name) => {
  const full = join(dir, name);
  return statSync(full).isDirectory() ? walk(full) : [full];
});

/** URL path of a built page, e.g. dist/about-us/index.html → /about-us */
const pagePath = (file) => {
  const rel = `/${relative(SITE, file).split('\\').join('/')}`;
  return rel.replace(/\/index\.html$/, '') || '/';
};

const pages = new Map(); // URL path → { file, ids:Set }
const htmlFiles = walk(SITE).filter((f) => f.endsWith('.html'));
for (const file of htmlFiles) {
  const html = readFileSync(file, 'utf8');
  const ids = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
  pages.set(pagePath(file), { file, ids, html });
}

// Course pages route #<step id> in JavaScript (src/js/course-player.js).
const courseDir = join(ROOT, 'src/data/courses');
const courses = readdirSync(courseDir).filter((n) => n.endsWith('.json'))
  .map((name) => JSON.parse(readFileSync(join(courseDir, name), 'utf8')));
for (const course of courses) {
  const page = pages.get(`/courses/${course.id}`);
  if (page) courseSteps(course).forEach((step) => page.ids.add(step.id));
}

const decode = (s) => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'");

/** Resolves a site path to a file in the site folder, or null. */
function resolveFile(path) {
  const clean = decodeURIComponent(path).replace(/\/+$/, '') || '/';
  if (pages.has(clean)) return pages.get(clean).file;
  for (const candidate of [join(SITE, clean), join(SITE, `${clean}.html`), join(SITE, clean, 'index.html')]) {
    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate;
  }
  return null;
}

const broken = []; // { where, ref, reason }
const external = new Map(); // url → Set(where)

function checkRef(ref, where, fromPath) {
  ref = decode(ref.trim());
  if (ref === '' || ref === '#') { broken.push({ where, ref: ref || '(empty)', reason: 'placeholder link' }); return; }
  if (/^(mailto:|tel:|javascript:|data:|blob:)/i.test(ref)) return;
  if (/^https?:\/\//i.test(ref) || ref.startsWith('//')) {
    const url = ref.startsWith('//') ? `https:${ref}` : ref;
    if (!external.has(url)) external.set(url, new Set());
    external.get(url).add(where);
    return;
  }
  const url = new URL(ref, ORIGIN + fromPath);
  const target = ref.startsWith('#') ? fromPath : url.pathname;
  const file = resolveFile(target);
  if (!file) { broken.push({ where, ref, reason: 'no such page or file' }); return; }
  const id = decodeURIComponent(url.hash.slice(1));
  if (id && file.endsWith('.html') && !RUNTIME_ID_PREFIXES.some((p) => id.startsWith(p))) {
    const page = [...pages.values()].find((p) => p.file === file);
    if (page && !page.ids.has(id)) broken.push({ where, ref, reason: `no element with id="${id}"` });
  }
}

// 1. Every reference in the built HTML.
for (const [path, { html }] of pages) {
  const where = path;
  const body = html.replace(/<!--[\s\S]*?-->/g, '');
  for (const m of body.matchAll(/\s(href|src|data-full|data-lesson-text|poster)="([^"]*)"/g)) {
    if (m[1] === 'href' && /<link[^>]+rel="(preconnect|dns-prefetch)"/.test(body.slice(Math.max(0, m.index - 200), m.index + 1))) continue;
    checkRef(m[2], where, path);
  }
  for (const m of body.matchAll(/\ssrcset="([^"]*)"/g)) {
    for (const candidate of m[1].split(',')) checkRef(candidate.trim().split(/\s+/)[0], where, path);
  }
}

// 2. Data loaded at runtime.
const readJson = (p) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));
const events = readJson('src/data/events.json');
for (const e of events.events) {
  const where = `events.json (${e.id})`;
  if (e.flyer) checkRef(e.flyer, where, '/');
  if (e.link) checkRef(e.link, where, '/');
}
if (events.volunteerLink) checkRef(events.volunteerLink, 'events.json (volunteerLink)', '/');

for (const course of courses) {
  const where = `courses/${course.id}.json`;
  if (course.slidesPdf) checkRef(course.slidesPdf, where, '/');
  const slides = [course.overviewSlide, ...course.modules.flatMap((m) => (m.lessons ?? []).map((l) => l.slide))].filter(Boolean);
  for (const src of slides) {
    checkRef(src, where, '/');
    for (const w of [640, 1024]) checkRef(src.replace(/\.webp$/, `-${w}.webp`), where, '/');
  }
}

// 3. External URLs (optional).
const blocked = [];
if (checkExternal) {
  const urls = [...external.keys()];
  const results = await pool(urls, 6, probe);
  urls.forEach((url, i) => {
    const r = results[i];
    const where = [...external.get(url)].join(', ');
    if (r.ok) return;
    if ([401, 403, 405, 429, 999].includes(r.status)) blocked.push({ where, ref: url, reason: `HTTP ${r.status}` });
    else broken.push({ where, ref: url, reason: r.status ? `HTTP ${r.status}` : r.error });
  });
}

// Report.
const group = (list) => list.reduce((acc, item) => ((acc[item.where] ??= []).push(item), acc), {});
console.log(`Checked ${pages.size} pages, ${external.size} unique external URLs${checkExternal ? '' : ' (not requested; use --external)'}.`);
if (blocked.length) {
  console.log(`\n${blocked.length} external link(s) refused automated requests (check by hand):`);
  for (const [where, items] of Object.entries(group(blocked))) {
    console.log(`  ${where}`);
    for (const b of items) console.log(`    ${b.ref}  (${b.reason})`);
  }
}
if (broken.length) {
  console.log(`\n${broken.length} broken link(s):`);
  for (const [where, items] of Object.entries(group(broken))) {
    console.log(`  ${where}`);
    for (const b of items) console.log(`    ${b.ref}  (${b.reason})`);
  }
  process.exit(1);
}
console.log('\nNo broken links.');

async function probe(url) {
  const attempt = async (method) => {
    const res = await fetch(url, {
      method,
      redirect: 'follow',
      signal: AbortSignal.timeout(15000),
      headers: { 'user-agent': 'Mozilla/5.0 (compatible; link-checker)' },
    });
    if (method === 'GET') res.body?.cancel();
    return res.status;
  };
  try {
    let status = await attempt('HEAD');
    if (status >= 400) status = await attempt('GET');
    return { ok: status < 400, status };
  } catch (error) {
    return { ok: false, error: error.cause?.code ?? error.name ?? 'request failed' };
  }
}

async function pool(items, size, fn) {
  const results = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i]);
    }
  }));
  return results;
}
