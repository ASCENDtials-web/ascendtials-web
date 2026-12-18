import { defineConfig } from 'vite';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { resolve, join, relative, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { applyIncludes } from './src/js/include.js';
import { renderCourseLibrary } from './src/js/course-catalog.js';
import { renderCourseHead, renderCoursePage, renderCertificateHead, renderCertificatePage } from './src/js/course-page.js';

const root = dirname(fileURLToPath(import.meta.url));

// Top-level folders that are never routes.
const NOT_ROUTES = new Set([
  'node_modules', 'dist', 'public', 'src', 'scripts', 'ascendtials-assets',
]);

/** Every `<route>/index.html` becomes a Rollup input (Vite multi-page build). */
function findPages(dir = root, out = {}) {
  for (const name of readdirSync(dir)) {
    if (name.startsWith('.') || (dir === root && NOT_ROUTES.has(name))) continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) findPages(full, out);
    else if (name === 'index.html') {
      const route = relative(root, dir) || 'home';
      out[route.replaceAll('/', '--')] = full;
    }
  }
  return out;
}

const PARTIALS = [
  'src/partials/head.html',
  'src/partials/header.html', 'src/partials/footer.html',
  'src/data/nav.json', 'src/data/images.json', 'src/data/flyers.json',
];
const read = (p) => readFileSync(resolve(root, p), 'utf8');

const COURSE_DATA = ['src/data/catalog.json', 'src/data/courses'];

/** catalog.json plus every src/data/courses/<id>.json, read fresh on each call. */
function loadCourses() {
  const dir = resolve(root, 'src/data/courses');
  const courses = Object.fromEntries(readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => [f.slice(0, -5), JSON.parse(readFileSync(join(dir, f), 'utf8'))]));
  return { catalog: JSON.parse(read('src/data/catalog.json')), courses };
}

/** Old course URLs, mirroring the redirect in vercel.json (dev and preview only). */
const OLD_COURSE_URL = /^\/curriculum-courses\/([\w-]+)\/?$/;

/** `/about-us` → `/about-us/index.html`, matching Vercel's cleanUrls in dev and preview. */
function cleanUrlRewrite(baseDir) {
  return (req, res, next) => {
    const [path, query] = req.url.split('?');
    const old = path.match(OLD_COURSE_URL);
    if (old) {
      res.writeHead(308, { Location: `/courses/${old[1]}${query ? `?${query}` : ''}` });
      res.end();
      return;
    }
    if (path !== '/' && !path.endsWith('/') && !extname(path)
        && existsSync(join(baseDir, path, 'index.html'))) {
      req.url = `${path}/index.html${query ? `?${query}` : ''}`;
    }
    next();
  };
}

/**
 * Inlines the shared header/footer partials and the nav (from nav.json) into
 * every page at build time, so pages ship as complete static HTML.
 */
function siteIncludes() {
  return {
    name: 'ascendtials-includes',
    transformIndexHtml: {
      order: 'pre',
      handler(html, ctx) {
        const pagePath = ctx.path.replace(/index\.html$/, '').replace(/\/$/, '') || '/';
        if (/<!--\s*@course-(library|head|page|certificate)\b/.test(html)) {
          const { catalog, courses } = loadCourses();
          const course = (id) => {
            if (!courses[id]) throw new Error(`[course-page] No src/data/courses/${id}.json`);
            return courses[id];
          };
          html = html
            .replace(/<!--\s*@course-library\s*-->/, () => renderCourseLibrary(catalog, courses))
            .replace(/<!--\s*@course-head\s+([\w-]+)(\s+certificate)?\s*-->/, (_, id, cert) => (cert ? renderCertificateHead : renderCourseHead)(course(id)))
            .replace(/<!--\s*@course-certificate\s+([\w-]+)\s*-->/, (_, id) => renderCertificatePage(course(id)))
            .replace(/<!--\s*@course-page\s+([\w-]+)\s*-->/, (_, id) => renderCoursePage(course(id), courses));
        }
        return applyIncludes(html, {
          partials: { head: read(PARTIALS[0]), header: read(PARTIALS[1]), footer: read(PARTIALS[2]) },
          nav: JSON.parse(read(PARTIALS[3])),
          images: JSON.parse(read(PARTIALS[4])),
          flyers: JSON.parse(read(PARTIALS[5])),
          pagePath,
        });
      },
    },
    configureServer(server) {
      const watched = [...PARTIALS, ...COURSE_DATA];
      server.watcher.add(watched.map((p) => resolve(root, p)));
      server.watcher.on('change', (file) => {
        if (watched.some((p) => file.includes(p))) server.ws.send({ type: 'full-reload' });
      });
      server.middlewares.use(cleanUrlRewrite(root));
    },
    configurePreviewServer(server) {
      server.middlewares.use(cleanUrlRewrite(resolve(root, 'dist')));
    },
  };
}

/**
 * Build only: preloads the two web fonts used above the fold (body text and the
 * bold serif headings) so they arrive with the CSS instead of after it.
 */
const PRELOAD_FONTS = [/source-sans-3-latin-wght-normal-.*\.woff2$/, /cormorant-garamond-latin-700-normal-.*\.woff2$/];
function preloadFonts() {
  return {
    name: 'ascendtials-preload-fonts',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        const files = Object.keys(ctx.bundle ?? {});
        const links = PRELOAD_FONTS
          .map((pattern) => files.find((f) => pattern.test(f)))
          .filter(Boolean)
          .map((f) => ({ tag: 'link', attrs: { rel: 'preload', as: 'font', type: 'font/woff2', href: `/${f}`, crossorigin: '' }, injectTo: 'head-prepend' }));
        return { html, tags: links };
      },
    },
  };
}

export default defineConfig({
  appType: 'mpa',
  plugins: [siteIncludes(), preloadFonts()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: { input: { ...findPages(), '404': resolve(root, '404.html') } },
  },
});
