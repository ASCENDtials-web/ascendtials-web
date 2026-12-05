/**
 * Shared by the course player and the certificate page: loading a course,
 * quiz scores, the learner's name and the "Report completion" email.
 *
 * The email goes to `completionEmail` in src/data/site.json. Staff use it to
 * update the Course Tracker spreadsheet (see README "Course Tracker").
 */
import site from '../data/site.json';
import { courseSteps } from './course-page.js';

const courseFiles = import.meta.glob('../data/courses/*.json', { import: 'default' });
const NAME_KEY = 'ascendtials:learner-name';

/** Loads src/data/courses/<id>.json (one lazy chunk per course). */
export function loadCourse(id) {
  const load = courseFiles[`../data/courses/${id}.json`];
  return load ? load() : Promise.reject(new Error(`Unknown course "${id}"`));
}

export const isStaff = () => new URLSearchParams(location.search).get('staff') === '1';

export const formatDate = (iso) => new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });

export function getLearnerName() {
  try {
    return localStorage.getItem(NAME_KEY) ?? '';
  } catch {
    return '';
  }
}

export function setLearnerName(name) {
  try {
    localStorage.setItem(NAME_KEY, name);
  } catch { /* storage blocked: the name is only kept on the page */ }
}

/** Best score per quiz plus the overall score (mean of the best scores), e.g. for the report. */
export function quizScores(course, progress) {
  const quizzes = courseSteps(course).filter((s) => s.type === 'quiz').map((s) => ({
    label: s.moduleIndex == null ? 'Final quiz' : `Module ${s.moduleIndex + 1} quiz`,
    best: progress.quizzes[s.quiz.id]?.best ?? null,
  }));
  const scored = quizzes.filter((q) => q.best != null);
  const overall = scored.length ? Math.round(scored.reduce((n, q) => n + q.best, 0) / scored.length) : null;
  return { quizzes, overall };
}

/** mailto: link with the learner's name, course, scores, date and completion assignment. */
export function completionMailto(course, progress, name) {
  const { quizzes, overall } = quizScores(course, progress);
  const lines = [
    'Course completion report',
    '',
    `Name: ${name || '(not given)'}`,
    `Course: ${course.title} (${course.id})`,
    `Completed: ${progress.completedAt ? formatDate(progress.completedAt) : 'not yet complete'}`,
    `Score: ${overall == null ? 'no quizzes' : `${overall}% (average of best quiz scores; pass mark ${course.passingScore}%)`}`,
    ...quizzes.map((q) => `- ${q.label}: ${q.best == null ? 'not taken' : `${q.best}%`}`),
  ];
  if (course.completionAssignment) {
    lines.push('', `Completion assignment: ${course.completionAssignment}`, progress.assignment?.trim() || '(no response written)');
  }
  const subject = `Course completion: ${course.title}${name ? ` - ${name}` : ''}`;
  const to = encodeURIComponent(site.completionEmail ?? '').replace(/%40/g, '@');
  return `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(lines.join('\n'))}`;
}

/**
 * Fills a completion box: name field (shared with the certificate),
 * "Get your certificate" and "Report completion".
 */
export function renderCompletionBox(box, course, progress, { staff = false } = {}) {
  const uid = `${box.dataset.uid ?? 'complete'}-${course.id}`;
  box.replaceChildren();
  const h = (tag, props = {}, ...kids) => {
    const el = Object.assign(document.createElement(tag), props);
    el.append(...kids.filter((k) => k != null));
    return el;
  };
  const input = h('input', { id: `${uid}-name`, type: 'text', autocomplete: 'name', value: getLearnerName() });
  const report = h('a', { className: 'button button--outline', textContent: 'Report completion' });
  const update = () => { report.href = completionMailto(course, progress, input.value.trim()); };
  input.addEventListener('input', () => {
    setLearnerName(input.value.trim());
    update();
  });
  // Recomputed on click too, so a completion assignment edited later is included.
  report.addEventListener('click', update);
  update();
  box.append(
    h('p', {}, h('strong', {}, 'Course complete. '), `You finished ${course.title} on ${formatDate(progress.completedAt)}.`),
    h('div', { className: 'completion__name' }, h('label', { htmlFor: input.id, textContent: 'Your name (for the certificate and report)' }), input),
    h('p', { className: 'cluster' },
      h('a', { className: 'button', href: `certificate/${staff ? '?staff=1' : ''}`, textContent: 'Get your certificate' }),
      report),
    h('p', { className: 'completion__note', textContent: 'Report completion opens an email to ASCENDtials staff so they can record it.' }),
  );
}
