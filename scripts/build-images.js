#!/usr/bin/env node
/**
 * Builds responsive WebP versions of the event photos and flyers.
 * Runs automatically before `npm run dev` and `npm run build`.
 *
 *   public/images/<name>.jpg  -> public/images/<name>-640.webp, -960.webp, -1280.webp
 *   public/flyers/<name>.png  -> public/flyers/<name>-480.webp, <name>-1080.webp
 *   public/logos/<name>.png   -> public/logos/<name>-96.webp, <name>-176.webp
 *   public/courses/<slug>/slides/slide-NN.webp -> slide-NN-640.webp, slide-NN-1024.webp
 *
 * Existing outputs newer than their source are skipped.
 */
import sharp from 'sharp';
import { readdir, stat } from 'node:fs/promises';
import { join, extname, basename } from 'node:path';

const JOBS = [
  { dir: 'public/images', ext: '.jpg', widths: [640, 960, 1280], quality: 70 },
  { dir: 'public/flyers', ext: '.png', widths: [480, 1080] },
  { dir: 'public/logos', ext: '.png', widths: [96, 176], quality: 85 },
];
for (const slug of await readdir('public/courses')) {
  const dir = join('public/courses', slug, 'slides');
  if ((await stat(dir).catch(() => null))?.isDirectory()) JOBS.push({ dir, ext: '.webp', widths: [640, 1024] });
}

// Generated files end in -<one of the widths above>; never use them as sources.
const WIDTHS = [...new Set(JOBS.flatMap((j) => j.widths))].join('|');
const isGenerated = (file) => new RegExp(`-(${WIDTHS})\\.webp$`).test(file);

const mtime = (p) => stat(p).then((s) => s.mtimeMs, () => 0);

let built = 0;
let skipped = 0;
for (const { dir, ext, widths, quality = 78 } of JOBS) {
  const files = (await readdir(dir)).filter((f) => extname(f).toLowerCase() === ext && !isGenerated(f));
  for (const file of files) {
    const src = join(dir, file);
    const srcTime = await mtime(src);
    for (const width of widths) {
      const out = join(dir, `${basename(file, extname(file))}-${width}.webp`);
      if ((await mtime(out)) > srcTime) { skipped += 1; continue; }
      await sharp(src)
        .resize({ width, withoutEnlargement: true })
        .webp({ quality, effort: 5 })
        .toFile(out);
      built += 1;
    }
  }
}
console.log(`[images] ${built} WebP file(s) built, ${skipped} up to date.`);
