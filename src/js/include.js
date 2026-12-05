/**
 * Shared-layout helper. Pure functions with no DOM access, so the Vite config
 * can run them at build time (see vite.config.js) and every page ships as
 * complete static HTML with the header, footer and nav already in place.
 *
 * In a page:   <!-- @include header -->   <!-- @include footer -->
 * In header:   <!-- @nav -->   (rendered from src/data/nav.json)
 */

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (c) => ESC[c]);

const slugify = (s) => s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const NEW_TAB = '<span class="visually-hidden"> (opens in a new tab)</span>';

function linkAttrs(item, pagePath) {
  const href = ` href="${escapeHtml(item.href)}"`;
  if (item.external) return `${href} target="_blank" rel="noopener"`;
  return item.href === pagePath ? `${href} aria-current="page"` : href;
}

function linkText(item) {
  return item.external
    ? `<span class="nav-external">${escapeHtml(item.label)}</span>${NEW_TAB}`
    : escapeHtml(item.label);
}

const leafItem = (item, pagePath) => `<li><a${linkAttrs(item, pagePath)}>${linkText(item)}</a></li>`;

function containsPath(item, pagePath) {
  return item.href === pagePath || (item.children ?? []).some((c) => containsPath(c, pagePath));
}

/** Panel body: runs of plain links become one list; items with children become labelled groups. */
function renderPanel(item, pagePath, idBase) {
  let html = '';
  let run = [];
  const flush = () => {
    if (run.length) html += `<ul class="nav-sublist">${run.join('')}</ul>`;
    run = [];
  };

  if (item.href) {
    run.push(leafItem({ label: item.overviewLabel ?? `${item.label} overview`, href: item.href }, pagePath));
  }
  for (const child of item.children) {
    if (!child.children) { run.push(leafItem(child, pagePath)); continue; }
    flush();
    const id = `${idBase}-${slugify(child.label)}`;
    const title = child.href
      ? `<a class="nav-group__title" id="${id}"${linkAttrs(child, pagePath)}>${escapeHtml(child.label)}</a>`
      : `<p class="nav-group__title" id="${id}">${escapeHtml(child.label)}</p>`;
    const links = child.children.map((c) => leafItem(c, pagePath)).join('');
    html += `<div class="nav-group">${title}<ul class="nav-sublist" aria-labelledby="${id}">${links}</ul></div>`;
  }
  flush();
  return html;
}

/** Renders the main menu as a list of links and disclosure buttons. */
export function renderNav(nav, pagePath = '/') {
  const items = nav.primary.map((item) => {
    if (!item.children) {
      return `<li class="nav-item"><a class="nav-link"${linkAttrs(item, pagePath)}>${linkText(item)}</a></li>`;
    }
    const id = `nav-panel-${slugify(item.label)}`;
    const classes = ['nav-item', item.mega && 'nav-item--mega', containsPath(item, pagePath) && 'is-current']
      .filter(Boolean).join(' ');
    return `<li class="${classes}">`
      + `<button class="nav-link nav-disclosure" type="button" aria-expanded="false" aria-controls="${id}">${escapeHtml(item.label)}</button>`
      + `<div class="nav-panel${item.mega ? ' nav-panel--mega' : ''}" id="${id}">${renderPanel(item, pagePath, id)}</div>`
      + '</li>';
  });
  if (nav.cta) {
    items.push(`<li class="nav-item nav-item--cta"><a class="button button--coral"${linkAttrs(nav.cta, pagePath)}>${escapeHtml(nav.cta.label)}</a></li>`);
  }
  return `<ul class="nav-list">${items.join('')}</ul>`;
}

/**
 * <!-- @photo name [eager] [sizes="..."] -->
 * Responsive <picture> (WebP 640/960/1280 + original JPG) with alt text and
 * dimensions from src/data/images.json. An `eager` photo is the page's hero:
 * it loads with high priority and applyIncludes preloads it from <head>.
 */
export const photoSrcset = (name) => [640, 960, 1280].map((w) => `/images/${name}-${w}.webp ${w}w`).join(', ');

export function renderPhoto(name, images, { eager = false, sizes = '100vw' } = {}) {
  const img = images[name];
  if (!img) throw new Error(`[include] Unknown photo "${name}" (add it to src/data/images.json)`);
  const base = `/images/${name}`;
  const loading = eager ? 'fetchpriority="high"' : 'loading="lazy"';
  return `<picture><source type="image/webp" srcset="${photoSrcset(name)}" sizes="${escapeHtml(sizes)}">`
    + `<img src="${base}.jpg" width="${img.width}" height="${img.height}" ${loading} decoding="async" alt="${escapeHtml(img.alt)}"></picture>`;
}

/**
 * <!-- @flyers id-1,id-2 -->
 * Thumbnail grid of official flyers (data from src/data/flyers.json). Each
 * thumbnail opens the lightbox; links work as plain image links without JS.
 */
export function renderFlyers(ids, flyers, group) {
  const items = ids.map((id) => {
    const f = flyers[id];
    if (!f) throw new Error(`[include] Unknown flyer "${id}" (add it to src/data/flyers.json)`);
    const base = `/flyers/${f.file.replace(/\.png$/, '')}`;
    const href = `/flyers/${f.file}`;
    return `<li><figure class="flyer">`
      + `<a class="flyer__thumb" href="${href}" data-lightbox="${group}" data-full="${base}-1080.webp" data-title="${escapeHtml(f.title)}">`
      + `<picture><source type="image/webp" srcset="${base}-480.webp 480w, ${base}-1080.webp 1080w" sizes="(min-width: 40em) 14rem, 50vw">`
      + `<img src="${href}" width="${f.width}" height="${f.height}" loading="lazy" decoding="async" alt="${escapeHtml(f.alt)}"></picture>`
      + `<span class="visually-hidden"> (open larger view)</span></a>`
      + `<figcaption><span class="flyer__title">${escapeHtml(f.title)}</span>`
      + `<a href="${href}" download>Download flyer<span class="visually-hidden">: ${escapeHtml(f.title)}</span></a></figcaption>`
      + `</figure></li>`;
  });
  return `<ul class="flyer-grid">${items.join('')}</ul>`;
}

const attr = (opts, name) => opts.match(new RegExp(`${name}="([^"]*)"`))?.[1];

/** Replaces include markers in a page with partials, the nav, photos and flyer grids. */
export function applyIncludes(html, { partials, nav, pagePath, images = {}, flyers = {} }) {
  let flyerGroup = 0;
  let heroPreload = '';
  const out = html
    .replace(/<!--\s*@include\s+([\w-]+)\s*-->/g, (_, name) => {
      if (!(name in partials)) throw new Error(`[include] Unknown partial "${name}"`);
      return partials[name];
    })
    .replace(/<!--\s*@nav\s*-->/, () => renderNav(nav, pagePath))
    .replace(/<!--\s*@photo\s+([\w-]+)([^]*?)-->/g, (_, name, opts) => {
      const eager = /\beager\b/.test(opts);
      const sizes = attr(opts, 'sizes') ?? '100vw';
      if (eager && !heroPreload) {
        heroPreload = `<link rel="preload" as="image" type="image/webp" fetchpriority="high" imagesrcset="${photoSrcset(name)}" imagesizes="${escapeHtml(sizes)}">`;
      }
      return renderPhoto(name, images, { eager, sizes });
    })
    .replace(/<!--\s*@flyers\s+([\w,\s-]+?)\s*-->/g, (_, list) => {
      flyerGroup += 1;
      return renderFlyers(list.split(',').map((s) => s.trim()).filter(Boolean), flyers, `flyers-${flyerGroup}`);
    });
  return heroPreload ? out.replace('</head>', `  ${heroPreload}\n</head>`) : out;
}
