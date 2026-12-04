import { defineConfig } from 'vite';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { resolve, join, relative, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { applyIncludes } from './src/js/include.js';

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

/** `/about-us` → `/about-us/index.html`, matching Vercel's cleanUrls in dev and preview. */
function cleanUrlRewrite(baseDir) {
  return (req, _res, next) => {
    const [path, query] = req.url.split('?');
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
      server.watcher.add(PARTIALS.map((p) => resolve(root, p)));
      server.watcher.on('change', (file) => {
        if (PARTIALS.some((p) => file.endsWith(p))) server.ws.send({ type: 'full-reload' });
      });
      server.middlewares.use(cleanUrlRewrite(root));
    },
    configurePreviewServer(server) {
      server.middlewares.use(cleanUrlRewrite(resolve(root, 'dist')));
    },
  };
}

export default defineConfig({
  appType: 'mpa',
  plugins: [siteIncludes()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: { input: findPages() },
  },
});
