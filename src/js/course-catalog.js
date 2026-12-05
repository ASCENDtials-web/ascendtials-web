/**
 * Build-time HTML for the course library (/courses/). Pure functions with no
 * DOM access; vite.config.js replaces <!-- @course-library --> with
 * renderCourseLibrary(...) so the cards ship as static HTML. The browser side
 * (search, track filters, progress, staff mode) is src/js/course-library.js.
 */
import { escapeHtml as esc } from './include.js';

export const START_HERE_ID = 'operational-ecosystem-foundations';

/** URL of a course's home page. */
export const courseUrl = (id) => `/courses/${id}/`;

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** First slide of a course, for the card thumbnail (or null). */
export function courseThumb(course) {
  if (course.overviewSlide) return course.overviewSlide;
  for (const mod of course.modules) for (const lesson of mod.lessons ?? []) if (lesson.slide) return lesson.slide;
  return null;
}

/** Number of quizzes (module quizzes plus the final quiz). */
export const quizCount = (course) => course.modules.filter((m) => m.quiz).length + (course.finalQuiz ? 1 : 0);

const slideSrc = (path, width) => path.replace(/\.webp$/, `-${width}.webp`);

function renderCard(entry, course, { headingLevel, withThumb }) {
  const thumb = withThumb ? courseThumb(course) : null;
  const staffOnly = entry.status === 'Needs content';
  const facts = [
    plural(entry.modules, 'module'),
    plural(entry.lessons, 'lesson'),
    entry.questions ? plural(entry.questions, 'quiz question') : null,
    entry.estimatedTime,
    entry.price,
  ].filter(Boolean);
  const h = `h${headingLevel}`;

  return `<li class="lib-card-item" data-course-card data-id="${esc(entry.id)}" data-track="${esc(entry.track)}"`
    + ` data-status="${esc(entry.status)}" data-steps="${entry.lessons + quizCount(course)}"${staffOnly ? ' data-staff-only hidden' : ''}>`
    + `<article class="lib-card">`
    + (thumb
      ? `<div class="lib-card__thumb"><img src="${esc(slideSrc(thumb, 640))}" srcset="${esc(slideSrc(thumb, 640))} 640w, ${esc(slideSrc(thumb, 1024))} 1024w" sizes="(min-width: 52em) 30rem, 100vw" width="2047" height="1366" loading="lazy" decoding="async" alt=""></div>`
      : '')
    + `<div class="lib-card__body">`
    + `<p class="lib-card__track">${esc(entry.track)}</p>`
    + `<${h} class="lib-card__title"><a href="${courseUrl(entry.id)}" data-course-link>${esc(entry.title)}</a></${h}>`
    + `<p class="lib-card__audience"><strong>Audience:</strong> ${esc(entry.audience)}</p>`
    + `<p class="lib-card__desc" data-course-desc>${esc(course.description)}</p>`
    + `<ul class="lib-card__facts" aria-label="Course details">${facts.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>`
    + `<div class="lib-card__progress" data-card-progress>`
    + `<div class="progress-bar" aria-hidden="true"><span class="progress-bar__fill"></span></div>`
    + `<p class="lib-card__progress-text"><span data-card-progress-text>Not started</span></p>`
    + `</div>`
    + `</div></article></li>`;
}

function renderSection({ id, title, intro = '', cards }) {
  if (!cards.length) return '';
  return `<section class="lib-section" id="${id}" aria-labelledby="${id}-title" data-library-section>`
    + `<h2 class="lib-section__title" id="${id}-title">${esc(title)}</h2>${intro}`
    + `<ul class="lib-grid">${cards.join('')}</ul></section>`;
}

/**
 * @param {Array} catalog  src/data/catalog.json
 * @param {Record<string, object>} courses  course JSON by id
 */
export function renderCourseLibrary(catalog, courses) {
  // Only the pinned "Start here" card shows a slide, so grid cards stay the same height.
  const card = (entry, { withThumb = false } = {}) => {
    const course = courses[entry.id];
    if (!course) throw new Error(`[course-library] catalog lists "${entry.id}" but src/data/courses/${entry.id}.json is missing`);
    return renderCard(entry, course, { headingLevel: 3, withThumb });
  };

  const startHere = catalog.filter((e) => e.id === START_HERE_ID);
  const rest = catalog.filter((e) => e.id !== START_HERE_ID);
  const tracks = [...new Set(catalog.map((e) => e.track))];

  const chips = ['All', ...tracks].map((track, i) => `<li><button class="chip" type="button" data-track-filter="${i ? esc(track) : ''}" aria-pressed="${i ? 'false' : 'true'}">${esc(track === 'All' ? 'All courses' : track)}</button></li>`);

  return `<div class="lib-tools">`
    + `<div class="lib-search"><label for="course-search">Search courses</label>`
    + `<input id="course-search" type="search" autocomplete="off" spellcheck="false" data-course-search></div>`
    + `<div class="lib-filters"><p class="lib-filters__label" id="track-filter-label">Filter by track</p>`
    + `<ul class="chip-list" role="list" aria-labelledby="track-filter-label">${chips.join('')}</ul></div>`
    + `<p class="lib-count" aria-live="polite" data-library-count></p>`
    + `</div>`
    + renderSection({
      id: 'start-here',
      title: 'Start here',
      intro: '<p class="lib-required">Required for all team members.</p>',
      cards: startHere.map((e) => card(e, { withThumb: true })),
    })
    + renderSection({
      id: 'community-learning',
      title: 'Community & Learning',
      cards: rest.filter((e) => e.visibility === 'public').map((e) => card(e)),
    })
    + renderSection({
      id: 'team-training',
      title: 'Team Training',
      cards: rest.filter((e) => e.visibility === 'team').map((e) => card(e)),
    })
    + `<p class="lib-empty" data-library-empty hidden>No courses match your search.</p>`;
}
