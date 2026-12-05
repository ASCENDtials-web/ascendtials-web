/**
 * Build-time HTML for a course home page (/courses/<id>/). Pure functions with
 * no DOM access; vite.config.js replaces the markers in the generated stub
 * (scripts/build-course-pages.js):
 *
 *   <!-- @course-head <id> -->   title, description, and noindex for team courses
 *   <!-- @course-page <id> -->   course home + the (empty) lesson player
 *
 * The player and quizzes run in the browser: src/js/course-player.js.
 */
import { escapeHtml as esc } from './include.js';
import { renderMarkdown, markdownToText } from './markdown.js';
import { courseUrl } from './course-catalog.js';

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** The player's steps, in order. Shared with the browser player so ids always match. */
export function courseSteps(course) {
  const steps = [];
  if (course.overviewSlide) steps.push({ id: 'start', type: 'intro', title: course.title, slide: course.overviewSlide });
  course.modules.forEach((mod, moduleIndex) => {
    const lessons = mod.lessons ?? [];
    if (lessons.length) {
      lessons.forEach((lesson, lessonIndex) => steps.push({
        id: lesson.id, type: 'lesson', title: lesson.title, body: lesson.body, slide: lesson.slide ?? null,
        moduleIndex, lessonIndex, lessonCount: lessons.length,
      }));
    } else {
      steps.push({ id: mod.id, type: 'lesson', title: mod.title, body: mod.overview, slide: null, moduleIndex, lessonIndex: 0, lessonCount: 1 });
    }
    if (mod.quiz) steps.push({ id: `${mod.id}-quiz`, type: 'quiz', title: 'Module quiz', quiz: mod.quiz, moduleIndex });
  });
  if (course.finalQuiz) steps.push({ id: 'final-quiz', type: 'quiz', title: 'Final quiz', quiz: course.finalQuiz, moduleIndex: null });
  return steps;
}

/** <head> for the certificate page: never indexed. */
export function renderCertificateHead(course) {
  return `<title>Certificate: ${esc(course.title)} | ASCENDtials Courses</title>\n`
    + `  <meta name="description" content="${esc(`Print your certificate for ${course.title}.`)}">\n`
    + '  <meta name="robots" content="noindex">';
}

/** /courses/<id>/certificate/: name field + printable certificate (src/js/course-certificate.js). */
export function renderCertificatePage(course) {
  return `<section class="section cert-page" aria-labelledby="page-title" data-certificate-page data-course="${esc(course.id)}">`
    + `<div class="container cert-tools">`
    + `<p class="eyebrow"><a href="${courseUrl(course.id)}" data-back-link>${esc(course.title)}</a></p>`
    + `<h1 id="page-title">Your certificate</h1>`
    + `<div data-cert-status><p>Loading…</p></div>`
    + `<form class="cert-form" data-cert-form hidden novalidate>`
    + `<div class="cert-form__field"><label for="cert-name">Your name, as it should appear on the certificate</label>`
    + `<input id="cert-name" type="text" autocomplete="name" aria-describedby="cert-name-error" data-cert-input></div>`
    + `<p class="quiz__error" id="cert-name-error" data-cert-error hidden></p>`
    + `<p class="cluster"><button class="button" type="submit">Print / Save as PDF</button>`
    + `<a class="button button--outline" data-cert-report hidden>Report completion</a></p>`
    + `<p class="course-note">In the print window, choose “Save as PDF” to keep a copy. The page is set to letter size, landscape.</p>`
    + `</form></div>`
    + `<div class="container"><article class="certificate" aria-label="Certificate preview" data-certificate hidden>`
    + `<img class="certificate__logo" src="/logos/ascendtials-main.png" width="400" height="390" alt="ASCENDtials logo">`
    + `<p class="certificate__kicker">Certificate of Completion</p>`
    + `<p class="certificate__lead">This certifies that</p>`
    + `<p class="certificate__name" data-cert-name></p>`
    + `<p class="certificate__lead">has completed the course</p>`
    + `<p class="certificate__course">${esc(course.title)}</p>`
    + (course.certificate ? `<p class="certificate__award">${esc(course.certificate)}</p>` : '')
    + `<p class="certificate__date">Completed on <span data-cert-date></span></p>`
    + `<p class="certificate__org">ASCENDtials · Building Critical Consciousness</p>`
    + `</article></div></section>`;
}

export function renderCourseHead(course) {
  const description = `${course.title}: an ASCENDtials course. ${markdownToText(course.description)}`.slice(0, 300);
  return `<title>${esc(course.title)} | ASCENDtials Courses</title>\n`
    + `  <meta name="description" content="${esc(description)}">`
    + (course.visibility === 'team' ? '\n  <meta name="robots" content="noindex">' : '');
}

const doneMark = '<span class="course-check" aria-hidden="true"></span><span class="visually-hidden" data-done-label></span>';

function renderModuleList(course, steps) {
  const items = course.modules.map((mod, mi) => {
    const moduleSteps = steps.filter((s) => s.moduleIndex === mi);
    const links = moduleSteps.map((s) => `<li><a class="course-outline__link" href="#${esc(s.id)}" data-step-link="${esc(s.id)}">`
      + `${doneMark}<span>${esc(s.type === 'quiz' ? `${s.title} (${plural(s.quiz.questions.length, 'question')})` : s.title)}</span></a></li>`).join('');
    const about = mod.lessons?.length && mod.overview
      ? `<details class="course-outline__about"><summary>About this module</summary><div class="md">${renderMarkdown(mod.overview, { headingLevel: 4 })}</div></details>`
      : '';
    return `<li class="course-outline__module"><h3 class="course-outline__title"><span class="course-outline__num">Module ${mi + 1}</span> ${esc(mod.title)}</h3>`
      + `${about}<ol class="course-outline__steps">${links}</ol></li>`;
  }).join('');
  const final = steps.find((s) => s.id === 'final-quiz');
  const finalHtml = final
    ? `<li class="course-outline__module"><h3 class="course-outline__title">Final quiz</h3><ol class="course-outline__steps"><li><a class="course-outline__link" href="#final-quiz" data-step-link="final-quiz">${doneMark}<span>${esc(`Final quiz (${plural(final.quiz.questions.length, 'question')})`)}</span></a></li></ol></li>`
    : '';
  return `<ol class="course-outline">${items}${finalHtml}</ol>`;
}

/**
 * @param {object} course   src/data/courses/<id>.json
 * @param {Record<string, object>} courses  every course by id (for the "before you start" link)
 */
export function renderCoursePage(course, courses) {
  const steps = courseSteps(course);
  const first = steps[0];
  const lessonTotal = steps.filter((s) => s.type === 'lesson').length;
  const questionTotal = steps.filter((s) => s.type === 'quiz').reduce((n, s) => n + s.quiz.questions.length, 0);
  const secondary = course.secondaryCourse ? courses[course.secondaryCourse] : null;
  const needsContent = course.status === 'Needs content';

  const facts = [
    ['Audience', course.audience],
    ['Course', `${plural(course.modules.length, 'module')} · ${plural(lessonTotal, 'lesson')}`],
    questionTotal ? ['Quizzes', `${plural(questionTotal, 'question')} · pass at ${course.passingScore}%`] : null,
    course.estimatedTime ? ['Time', course.estimatedTime] : null,
    course.price ? ['Price', course.price] : null,
    course.certificate ? ['Certificate', course.certificate] : null,
  ].filter(Boolean);

  const hero = `<section class="page-hero page-hero--plain course-hero" aria-labelledby="page-title">`
    + `<div class="container">`
    + `<p class="eyebrow"><a href="/courses/">Course Library</a> · ${esc(course.track)}</p>`
    + `<h1 id="page-title">${esc(course.title)}</h1>`
    + `<p class="lede course-hero__desc">${esc(course.description)}</p>`
    + `<dl class="course-facts">${facts.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`
    + (secondary
      ? `<p class="course-prereq"><strong>Before you start:</strong> complete <a href="${courseUrl(secondary.id)}">${esc(secondary.title)}</a>.</p>`
      : '')
    + `<p class="cluster course-hero__actions">`
    + `<a class="button" href="#${esc(first.id)}" data-start-course>Start course</a>`
    + (course.slidesPdf ? `<a class="button button--outline" href="${esc(course.slidesPdf)}" download>Download slides (PDF)</a>` : '')
    + `</p>`
    + `<p class="course-note">Your progress is saved in this browser only.</p>`
    + `</div></section>`;

  const certificate = `<section class="course-panel" aria-labelledby="cert-title">`
    + `<h2 id="cert-title" class="course-panel__title">Certificate</h2>`
    + (course.certificate ? `<p><strong>${esc(course.certificate)}</strong></p>` : '')
    + `<p>Mark every lesson complete and pass every quiz (${course.passingScore}% or higher) to finish this course and print your certificate.</p>`
    + `<div class="completion" data-course-complete data-uid="home" hidden></div>`
    + `</section>`;

  const progress = `<section class="course-panel" aria-labelledby="progress-title">`
    + `<h2 id="progress-title" class="course-panel__title">Your progress</h2>`
    + `<div class="progress-bar" aria-hidden="true"><span class="progress-bar__fill" data-home-fill></span></div>`
    + `<p class="course-panel__status" data-home-status>Not started</p>`
    + `<p class="cluster"><button class="button button--outline button--small" type="button" data-export>Export my progress</button>`
    + `<button class="button button--outline button--small" type="button" data-reset>Reset course</button></p>`
    + `</section>`;

  const home = `<section class="section section--white course-home" aria-labelledby="content-title">`
    + `<div class="container course-home__grid">`
    + `<div class="course-home__main">`
    + `<div data-staff-panel></div>`
    + `<h2 id="content-title">Course content</h2>`
    + renderModuleList(course, steps)
    + `<details class="course-overview"><summary>Course overview</summary><div class="md">${renderMarkdown(course.overview, { headingLevel: 3 })}</div></details>`
    + `</div>`
    + `<aside class="course-home__side">${progress}${certificate}</aside>`
    + `</div></section>`;

  const player = `<section class="section section--white course-player" aria-label="Lesson player" data-course-player data-course="${esc(course.id)}" hidden>`
    + `<div class="container" data-player-root></div></section>`;

  const unavailable = `<section class="section section--white"><div class="container prose" data-unavailable>`
    + `<h2>This course is not available yet</h2><p><a href="/courses/">Browse the course library</a></p></div></section>`;

  const noscript = `<noscript><div class="container"><p class="notice">The lessons and quizzes need JavaScript.${course.slidesPdf
    ? ` You can <a href="${esc(course.slidesPdf)}" download>download the course slides (PDF)</a> instead.` : ''}</p></div></noscript>`;

  if (needsContent) {
    // Staff mode (?staff=1) reveals the course; everyone else sees the notice.
    return `${unavailable}<div data-course-home data-needs-content hidden>${hero}${home}</div>${player}`;
  }
  return `<div data-course-home>${hero}${noscript}${home}</div>${player}`;
}
