#!/usr/bin/env node
/**
 * Turns pdftoppm page images into a playable course.
 *
 *   1. pdftoppm -png -scale-to 2047 path/to/course.pdf public/courses/<slug>/slides/page
 *   2. cp path/to/course.pdf public/courses/<slug>/<slug>.pdf
 *   3. node scripts/add-course.js <slug> "Course title"
 *
 * Converts public/courses/<slug>/slides/page-*.png into slide-01.webp, slide-02.webp, …
 * (deleting the PNGs) and writes src/data/courses/<slug>.json with one lesson per slide.
 * Lesson titles and alt text start as "Slide N"; replace them with the real slide titles.
 * Refuses to overwrite an existing course JSON.
 */
import sharp from 'sharp';
import { readdir, rm, writeFile, access } from 'node:fs/promises';
import { join } from 'node:path';

const [slug, title] = process.argv.slice(2);
if (!slug || !title || !/^[a-z0-9][a-z0-9-]*$/.test(slug)) {
  console.error('Usage: node scripts/add-course.js <slug> "Course title"   (slug: lowercase letters, numbers, hyphens)');
  process.exit(1);
}

const slidesDir = join('public/courses', slug, 'slides');
const jsonPath = join('src/data/courses', `${slug}.json`);
const pdfPath = join('public/courses', slug, `${slug}.pdf`);

if (await access(jsonPath).then(() => true, () => false)) {
  console.error(`${jsonPath} already exists. Delete it first if you mean to rebuild this course.`);
  process.exit(1);
}
if (!(await access(pdfPath).then(() => true, () => false))) {
  console.error(`Missing ${pdfPath}. Copy the course PDF there (it powers the "Download PDF" link).`);
  process.exit(1);
}

// pdftoppm pads page numbers to the width of the last page number (page-1 or page-01 …), so sort numerically.
const pages = (await readdir(slidesDir).catch(() => []))
  .map((file) => ({ file, n: Number(file.match(/^page-(\d+)\.png$/)?.[1]) }))
  .filter((p) => p.n)
  .sort((a, b) => a.n - b.n);
if (!pages.length) {
  console.error(`No page-N.png files in ${slidesDir}. Run the pdftoppm command first (see the README).`);
  process.exit(1);
}

const slides = [];
for (const [i, { file }] of pages.entries()) {
  const num = String(i + 1).padStart(2, '0');
  const out = `slide-${num}.webp`;
  await sharp(join(slidesDir, file)).resize({ width: 2047, withoutEnlargement: true }).webp({ quality: 82 }).toFile(join(slidesDir, out));
  await rm(join(slidesDir, file));
  slides.push({ id: `s${num}`, type: 'image', title: `Slide ${i + 1}`, src: `/courses/${slug}/slides/${out}`, alt: `Slide ${i + 1}` });
}

const course = { id: slug, title, pdf: `/${pdfPath.replace(/^public\//, '')}`, modules: [{ id: 'm1', title: 'Lessons', slides }] };
await writeFile(jsonPath, `${JSON.stringify(course, null, 2)}\n`);
console.log(`Converted ${slides.length} slides and wrote ${jsonPath}.`);
console.log('Next: replace each "Slide N" title and alt with the slide’s real title, then add a page and a catalog card (see README).');
