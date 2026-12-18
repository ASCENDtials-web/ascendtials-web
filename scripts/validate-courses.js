#!/usr/bin/env node
/**
 * Checks every course in src/data/courses/ and src/data/catalog.json.
 * Runs before `npm run build` (and `npm run dev`); any error stops the build.
 *
 *   npm run validate
 *
 * Errors: a missing required field, a bad visibility/status value, a
 * multiple_choice or true_false question whose answerIndex is out of range, a
 * duplicate module/lesson id, a slide or PDF path missing from public/, or a
 * catalog entry that doesn't match its course file, or a completionEndpoint in
 * src/data/site.json that isn't an https:// URL.
 *
 * Warnings (the build continues): completionEndpoint is empty, so "Report
 * completion" falls back to an email (see apps-script/README.md).
 */
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, basename, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const COURSES_DIR = join(root, 'src/data/courses');
const CATALOG = join(root, 'src/data/catalog.json');
const PUBLIC = join(root, 'public');
const SITE = join(root, 'src/data/site.json');

const REQUIRED = ['id', 'title', 'description', 'audience', 'track', 'visibility', 'requiredForAllTeam', 'passingScore', 'status', 'overview', 'modules'];
const VISIBILITY = ['public', 'team'];
const STATUS = ['Ready', 'Ready (draft quizzes)', 'Needs content'];
const QUESTION_TYPES = ['multiple_choice', 'true_false', 'short_answer'];

const errors = [];
const warnings = [];
const fail = (where, msg) => errors.push(`${where}: ${msg}`);
const warn = (where, msg) => warnings.push(`${where}: ${msg}`);
const isText = (v) => typeof v === 'string' && v.trim() !== '';

function readJson(file) {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch (err) {
    fail(basename(file), `not valid JSON (${err.message})`);
    return null;
  }
}

function checkAsset(where, path) {
  if (!isText(path) || !path.startsWith('/')) return fail(where, `path must start with "/" (got ${JSON.stringify(path)})`);
  if (!existsSync(join(PUBLIC, path))) fail(where, `${path} does not exist in public/`);
}

function checkQuestion(where, q) {
  if (!QUESTION_TYPES.includes(q?.type)) return fail(where, `unknown question type ${JSON.stringify(q?.type)}`);
  if (!isText(q.prompt)) fail(where, 'missing prompt');
  if (q.type === 'short_answer') {
    if ('expected' in q && !isText(q.expected)) fail(where, '"expected" must be text when present');
    return;
  }
  if (!Array.isArray(q.options) || q.options.length < 2) return fail(where, 'needs at least 2 options');
  if (q.options.some((o) => !isText(o))) fail(where, 'every option must be text');
  if (q.type === 'true_false' && q.options.length !== 2) fail(where, 'true_false needs exactly 2 options');
  if (!Number.isInteger(q.answerIndex) || q.answerIndex < 0 || q.answerIndex >= q.options.length) {
    fail(where, `answerIndex ${JSON.stringify(q.answerIndex)} is out of range (0–${q.options.length - 1})`);
  }
}

function checkQuiz(where, quiz, quizIds) {
  if (!isText(quiz.id)) fail(where, 'quiz is missing an id');
  else if (quizIds.has(quiz.id)) fail(where, `duplicate quiz id "${quiz.id}"`);
  else quizIds.add(quiz.id);
  if (!Array.isArray(quiz.questions) || !quiz.questions.length) return fail(where, 'quiz has no questions');
  quiz.questions.forEach((q, i) => checkQuestion(`${where} question ${i + 1}`, q));
}

/** Returns { modules, lessons, questions } as the catalog counts them (an overview-only module is one lesson). */
function checkCourse(file, course) {
  const where = basename(file);
  for (const key of REQUIRED) if (!(key in course)) fail(where, `missing required field "${key}"`);
  if (course.id !== basename(file, '.json')) fail(where, `id "${course.id}" must match the file name`);
  if (!VISIBILITY.includes(course.visibility)) fail(where, `visibility must be one of ${VISIBILITY.join(', ')}`);
  if (!STATUS.includes(course.status)) fail(where, `status must be one of ${STATUS.join(', ')}`);
  if (typeof course.passingScore !== 'number' || course.passingScore <= 0 || course.passingScore > 100) fail(where, 'passingScore must be 1–100');
  if (course.slidesPdf) checkAsset(`${where} slidesPdf`, course.slidesPdf);
  if (course.overviewSlide) checkAsset(`${where} overviewSlide`, course.overviewSlide);

  const counts = { modules: 0, lessons: 0, questions: 0 };
  if (!Array.isArray(course.modules)) return counts;

  const moduleIds = new Set();
  const lessonIds = new Set();
  const quizIds = new Set();
  course.modules.forEach((mod, mi) => {
    const mWhere = `${where} module ${mi + 1}`;
    counts.modules += 1;
    if (!isText(mod.id)) fail(mWhere, 'missing id');
    else if (moduleIds.has(mod.id)) fail(mWhere, `duplicate module id "${mod.id}"`);
    else moduleIds.add(mod.id);
    if (!isText(mod.title)) fail(mWhere, 'missing title');

    const lessons = mod.lessons ?? [];
    if (!Array.isArray(lessons)) return fail(mWhere, '"lessons" must be an array');
    if (!lessons.length && !isText(mod.overview)) fail(mWhere, 'has no lessons and no overview');
    counts.lessons += lessons.length || 1;
    // An overview-only module is a page whose id is the module id; it shares the id space with lessons.
    if (!lessons.length && isText(mod.id)) {
      if (lessonIds.has(mod.id)) fail(mWhere, `id "${mod.id}" is also used by a lesson`);
      lessonIds.add(mod.id);
    }

    lessons.forEach((lesson, li) => {
      const lWhere = `${mWhere} lesson ${li + 1}`;
      for (const key of ['id', 'title', 'body']) if (!isText(lesson[key])) fail(lWhere, `missing "${key}"`);
      if (lessonIds.has(lesson.id)) fail(lWhere, `duplicate lesson id "${lesson.id}"`);
      lessonIds.add(lesson.id);
      if (lesson.slide) checkAsset(`${lWhere} slide`, lesson.slide);
    });

    if (mod.quiz) {
      checkQuiz(`${mWhere} quiz`, mod.quiz, quizIds);
      counts.questions += mod.quiz.questions?.length ?? 0;
    }
  });
  if (course.finalQuiz) {
    checkQuiz(`${where} finalQuiz`, course.finalQuiz, quizIds);
    counts.questions += course.finalQuiz.questions?.length ?? 0;
  }
  return counts;
}

// Courses
const files = readdirSync(COURSES_DIR).filter((f) => f.endsWith('.json')).map((f) => join(COURSES_DIR, f));
const courses = new Map();
for (const file of files) {
  const course = readJson(file);
  if (course) courses.set(basename(file, '.json'), { course, counts: checkCourse(file, course) });
}

// Catalog: one entry per course, with matching fields and counts.
const catalog = readJson(CATALOG) ?? [];
const seen = new Set();
const MIRRORED = ['title', 'track', 'audience', 'visibility', 'requiredForAllTeam', 'secondaryCourse', 'status', 'estimatedTime', 'certificate', 'price'];
for (const entry of catalog) {
  const where = `catalog.json "${entry.id}"`;
  if (seen.has(entry.id)) fail(where, 'listed twice');
  seen.add(entry.id);
  const found = courses.get(entry.id);
  if (!found) { fail(where, `no src/data/courses/${entry.id}.json`); continue; }
  for (const key of MIRRORED) {
    if ((entry[key] ?? null) !== (found.course[key] ?? null)) {
      fail(where, `${key} ${JSON.stringify(entry[key])} differs from the course file (${JSON.stringify(found.course[key])})`);
    }
  }
  for (const key of ['modules', 'lessons', 'questions']) {
    if (entry[key] !== found.counts[key]) fail(where, `${key} is ${entry[key]} but the course file has ${found.counts[key]}`);
  }
  if (entry.hasSlides !== Boolean(found.course.slidesPdf)) fail(where, `hasSlides is ${entry.hasSlides} but slidesPdf is ${found.course.slidesPdf ? 'set' : 'not set'}`);
  if (entry.secondaryCourse && !courses.has(entry.secondaryCourse)) fail(where, `secondaryCourse "${entry.secondaryCourse}" is not a course`);
}
for (const id of courses.keys()) if (!seen.has(id)) fail(`${id}.json`, 'missing from catalog.json');

// site.json: where "Report completion" sends reports.
const site = readJson(SITE);
if (site) {
  const endpoint = site.completionEndpoint;
  if (endpoint == null || endpoint === '') {
    warn('site.json', 'completionEndpoint is empty, so "Report completion" opens an email instead of saving to the Course Tracker (see apps-script/README.md)');
  } else if (typeof endpoint !== 'string' || !/^https:\/\/\S+$/.test(endpoint)) {
    fail('site.json', `completionEndpoint must be an https:// URL (got ${JSON.stringify(endpoint)})`);
  }
}

if (warnings.length) console.warn(`[courses] ${warnings.length} warning(s):\n  - ${warnings.join('\n  - ')}`);

if (errors.length) {
  console.error(`[courses] ${errors.length} problem(s):\n  - ${errors.join('\n  - ')}`);
  process.exit(1);
}
console.log(`[courses] ${courses.size} courses OK.`);
