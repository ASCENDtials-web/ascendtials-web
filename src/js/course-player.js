/**
 * Course home + lesson player for /courses/<id>/.
 *
 * The course home is static HTML (src/js/course-page.js). This module loads
 * src/data/courses/<id>.json and adds:
 * - Hash routing: #<lesson id> (e.g. #m2l3), #<module id> for overview-only
 *   modules, #<module id>-quiz, #final-quiz and #start (the overview slide).
 *   No hash (or an unknown one) shows the course home.
 * - Sidebar (collapsible on small screens), Prev/Next, arrow keys, progress bar.
 * - Large slides (click for full screen, next slide preloaded) with the lesson
 *   text underneath; "Mark complete"; auto-advance to the module quiz.
 * - Quizzes (src/js/course-quiz.js), completion, completion assignment.
 * - Progress in this browser (src/js/course-progress.js), export and reset.
 * - Staff mode (?staff=1): course status and a list of quizzes to review.
 *
 * Course text is rendered with src/js/markdown.js, which escapes everything;
 * other values are escaped with escapeHtml or set with textContent.
 */
import { courseSteps } from './course-page.js';
import { renderMarkdown } from './markdown.js';
import { escapeHtml as esc } from './include.js';
import { loadProgress, saveProgress, resetProgress, storageKey } from './course-progress.js';
import { mountQuiz } from './course-quiz.js';
import { loadCourse, isStaff, formatDate, renderCompletionBox } from './course-completion.js';

const WIDE = window.matchMedia('(min-width: 64em)');

const slideSources = (src) => ({
  src,
  srcset: `${src.replace(/\.webp$/, '-640.webp')} 640w, ${src.replace(/\.webp$/, '-1024.webp')} 1024w, ${src} 2047w`,
  sizes: '(min-width: 64em) 52rem, 100vw',
});

export async function mountCoursePlayer(section) {
  const id = section.dataset.course;
  const home = document.querySelector('[data-course-home]');
  const staff = isStaff();

  let course;
  try {
    course = await loadCourse(id);
  } catch {
    section.hidden = false;
    section.querySelector('[data-player-root]').innerHTML = '<p class="notice">This course could not be loaded. Please reload the page.</p>';
    return;
  }

  if (home.hasAttribute('data-needs-content')) {
    if (!staff) return; // The "not available yet" notice stays.
    home.hidden = false;
    document.querySelector('[data-unavailable]')?.closest('section')?.remove();
  }

  const steps = courseSteps(course);
  const counted = steps.filter((s) => s.type !== 'intro');
  const lastLessonId = steps.filter((s) => s.type === 'lesson').at(-1)?.id;
  const moduleCount = course.modules.length;
  const uid = `course-${course.id}`;
  let progress = loadProgress(course.id);
  let index = -1;
  let assignmentTimer;

  const isDone = (step) => (step.type === 'quiz'
    ? Boolean(progress.quizzes[step.quiz.id]?.passed)
    : step.type === 'lesson' && Boolean(progress.lessons[step.id]));
  const doneCount = () => counted.filter(isDone).length;
  const save = () => saveProgress(course.id, progress);

  // ---------- Player markup (built once) ----------
  const tocItem = (step, i) => `<li><a class="toc-lesson" href="#${esc(step.id)}" data-goto="${i}">`
    + `<span class="toc-lesson__mark" aria-hidden="true"></span>`
    + `<span class="toc-lesson__title">${esc(step.title)}</span>`
    + `<span class="visually-hidden" data-done-label></span></a></li>`;
  const intro = steps.find((s) => s.type === 'intro');
  const tocGroups = [
    intro ? `<li><ol class="toc-lessons">${tocItem(intro, 0)}</ol></li>` : '',
    ...course.modules.map((mod, mi) => `<li><p class="toc-module__title">${esc(`${mi + 1}. ${mod.title}`)}</p><ol class="toc-lessons">`
      + steps.map((s, i) => (s.moduleIndex === mi ? tocItem(s, i) : '')).join('') + '</ol></li>'),
    course.finalQuiz ? `<li><ol class="toc-lessons">${tocItem(steps.at(-1), steps.length - 1)}</ol></li>` : '',
  ].join('');

  const root = section.querySelector('[data-player-root]');
  root.innerHTML = `
    <div class="player">
      <div class="player__head">
        <button class="button button--outline button--small" type="button" data-home><span aria-hidden="true">&larr;</span> Course home</button>
        <p class="player__course">${esc(course.title)}</p>
      </div>
      <div class="player__progress">
        <div class="progress-bar" role="progressbar" aria-labelledby="${uid}-progress-text" aria-valuemin="0" aria-valuemax="${counted.length}">
          <span class="progress-bar__fill"></span>
        </div>
        <p class="player__progress-text" id="${uid}-progress-text"></p>
      </div>
      <div class="player__layout">
        <aside class="player__sidebar">
          <button class="player__toc-toggle" type="button" aria-expanded="false" aria-controls="${uid}-toc">
            <span>Lessons</span> <span class="player__toc-count" data-toc-count></span>
          </button>
          <nav class="player__toc" id="${uid}-toc" aria-label="Lessons in ${esc(course.title)}">
            <ol class="toc-modules">${tocGroups}</ol>
          </nav>
        </aside>

        <div class="player__main">
          <p class="player__crumb" data-crumb></p>
          <h2 class="player__title" id="${uid}-title" tabindex="-1" data-title></h2>

          <figure class="slide" data-slide hidden>
            <button class="slide__zoom" type="button" data-zoom>
              <img class="slide__img" alt="" width="2047" height="1366" decoding="async">
              <span class="slide__hint" aria-hidden="true">Full screen</span>
              <span class="visually-hidden">View this slide full screen</span>
            </button>
          </figure>

          <section class="lesson-text" data-text hidden aria-labelledby="${uid}-text-label">
            <h3 class="lesson-text__label" id="${uid}-text-label" data-text-label>Lesson text</h3>
            <div class="lesson-text__body md" data-body></div>
          </section>

          <div class="player__quiz" data-quiz hidden></div>

          <section class="assignment" data-assignment hidden aria-labelledby="${uid}-assign-title">
            <h3 id="${uid}-assign-title">Completion assignment</h3>
            <div class="md">${renderMarkdown(course.completionAssignment ?? '', { headingLevel: 4 })}</div>
            <label for="${uid}-assign">Your response</label>
            <textarea id="${uid}-assign" rows="6" data-assignment-text></textarea>
            <p class="assignment__note">Saved in this browser. It is included when you report your completion.</p>
          </section>

          <div class="player__complete completion" data-complete data-uid="player" hidden></div>

          <div class="player__controls">
            <button class="button button--outline" type="button" data-prev><span aria-hidden="true">&larr;</span> Previous</button>
            <button class="button player__mark" type="button" aria-pressed="false" data-mark>
              <span class="player__mark-icon" aria-hidden="true"></span> Mark complete
            </button>
            <button class="button" type="button" data-next>Next <span aria-hidden="true">&rarr;</span></button>
          </div>
          <p class="player__keys">Tip: use the Left and Right arrow keys to move between lessons.</p>
          <p class="visually-hidden" aria-live="polite" data-announce></p>
        </div>
      </div>
    </div>`;

  const $ = (sel, scope = root) => scope.querySelector(sel);
  const els = {
    fill: $('.progress-bar__fill'), bar: $('.progress-bar'), progressText: $('.player__progress-text'),
    toggle: $('.player__toc-toggle'), toc: $('.player__toc'), tocCount: $('[data-toc-count]'),
    crumb: $('[data-crumb]'), title: $('[data-title]'), figure: $('[data-slide]'), img: $('.slide__img'),
    text: $('[data-text]'), textLabel: $('[data-text-label]'), body: $('[data-body]'),
    quiz: $('[data-quiz]'), assignment: $('[data-assignment]'), assignmentText: $('[data-assignment-text]'),
    complete: $('[data-complete]'), prev: $('[data-prev]'), next: $('[data-next]'), mark: $('[data-mark]'),
    announce: $('[data-announce]'),
  };

  // ---------- Sidebar ----------
  function setSidebar(open) {
    els.toggle.setAttribute('aria-expanded', String(open));
    els.toc.hidden = !open && !WIDE.matches;
  }
  setSidebar(false);
  els.toggle.addEventListener('click', () => setSidebar(els.toggle.getAttribute('aria-expanded') !== 'true'));
  WIDE.addEventListener('change', () => setSidebar(false));
  els.toc.addEventListener('click', (event) => {
    if (event.target.closest('[data-goto]') && !WIDE.matches) setSidebar(false);
  });

  // ---------- Progress and completion ----------
  function checkComplete() {
    if (progress.completedAt || doneCount() < counted.length) return false;
    progress.completedAt = new Date().toISOString();
    save();
    return true;
  }

  function renderProgress() {
    const done = doneCount();
    const total = counted.length;
    const pct = total ? Math.round((done / total) * 100) : 0;
    els.fill.style.width = `${pct}%`;
    els.bar.setAttribute('aria-valuenow', String(done));
    els.progressText.textContent = progress.completedAt
      ? `Course complete · ${done} of ${total} steps`
      : `${done} of ${total} steps complete (${pct}%)`;
    els.tocCount.textContent = `(${done}/${total})`;
    root.querySelectorAll('[data-goto]').forEach((link) => {
      const step = steps[Number(link.dataset.goto)];
      const d = isDone(step);
      link.classList.toggle('is-done', d);
      link.querySelector('[data-done-label]').textContent = d ? ' (complete)' : '';
    });
    // Rebuilt only when it first appears, so typing a name isn't interrupted.
    if (progress.completedAt && els.complete.hidden) renderCompletionBox(els.complete, course, progress, { staff });
    els.complete.hidden = !progress.completedAt;
    const step = steps[index];
    if (step) els.mark.setAttribute('aria-pressed', String(isDone(step)));
    renderHome();
  }

  // ---------- Course home ----------
  const homeEls = {
    fill: home.querySelector('[data-home-fill]'),
    status: home.querySelector('[data-home-status]'),
    start: home.querySelector('[data-start-course]'),
    complete: home.querySelector('[data-course-complete]'),
  };

  function renderHome() {
    const done = doneCount();
    const total = counted.length;
    const pct = total ? Math.round((done / total) * 100) : 0;
    homeEls.fill.style.width = `${progress.completedAt ? 100 : pct}%`;
    homeEls.status.textContent = progress.completedAt
      ? `Completed on ${formatDate(progress.completedAt)}`
      : done ? `${done} of ${total} steps complete (${pct}%)` : 'Not started';
    home.querySelectorAll('[data-step-link]').forEach((link) => {
      const step = steps.find((s) => s.id === link.dataset.stepLink);
      const d = step && isDone(step);
      link.classList.toggle('is-done', Boolean(d));
      link.querySelector('[data-done-label]').textContent = d ? ' (complete)' : '';
    });
    const resume = steps.find((s) => s.id === progress.last);
    const next = steps.find((s) => s.type !== 'intro' && !isDone(s));
    const started = done > 0 || Boolean(progress.last);
    const target = progress.completedAt || !started ? steps[0] : (resume && !isDone(resume) ? resume : next) ?? steps[0];
    homeEls.start.href = `#${target.id}`;
    homeEls.start.textContent = progress.completedAt ? 'Review course' : started ? 'Continue course' : 'Start course';
    if (progress.completedAt && homeEls.complete.hidden) renderCompletionBox(homeEls.complete, course, progress, { staff });
    homeEls.complete.hidden = !progress.completedAt;
  }

  home.querySelector('[data-export]').addEventListener('click', () => {
    const data = {
      course: course.id, title: course.title, exportedAt: new Date().toISOString(), progress,
    };
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: `ascendtials-progress-${course.id}.json` });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  home.querySelector('[data-reset]').addEventListener('click', () => {
    // eslint-disable-next-line no-alert
    if (!window.confirm(`Reset your progress for "${course.title}" in this browser? This cannot be undone.`)) return;
    resetProgress(course.id);
    progress = loadProgress(course.id);
    renderProgress();
    homeEls.status.focus?.();
  });

  if (staff) renderStaffPanel();

  function renderStaffPanel() {
    const panel = home.querySelector('[data-staff-panel]');
    const reviews = steps.filter((s) => s.type === 'quiz' && (s.quiz.draft || s.quiz.source));
    const describe = (s) => (s.moduleIndex == null ? 'Final quiz' : `Module ${s.moduleIndex + 1} quiz: ${course.modules[s.moduleIndex].title}`);
    panel.className = 'course-staff';
    panel.innerHTML = `<h2 class="course-staff__title">Staff view</h2>`
      + `<p><strong>Status:</strong> ${esc(course.status)}</p>`
      + (reviews.length
        ? `<p><strong>Quizzes to review</strong> (drafted for this site, not in the source document):</p><ul>${reviews.map((s) => `<li><a href="#${esc(s.id)}">${esc(describe(s))}</a>`
          + ` (${s.quiz.questions.length} questions)${s.quiz.source ? `. Source: ${esc(s.quiz.source)}` : ''}</li>`).join('')}</ul>`
        : '<p>No draft quizzes in this course.</p>');
    const libraryLink = home.querySelector('.eyebrow a[href="/courses/"]');
    if (libraryLink) libraryLink.search = '?staff=1';
  }

  // ---------- Showing a step ----------
  function crumbFor(step) {
    if (step.type === 'intro') return 'Course overview';
    if (step.moduleIndex == null) return 'Final quiz';
    const mod = course.modules[step.moduleIndex];
    const modLabel = `Module ${step.moduleIndex + 1} of ${moduleCount}`;
    if (step.type === 'quiz') return `${modLabel}: ${mod.title}`;
    if (!mod.lessons?.length) return modLabel;
    return `${modLabel}: ${mod.title} · Lesson ${step.lessonIndex + 1} of ${step.lessonCount}`;
  }

  function showSlide(path, alt) {
    els.figure.hidden = !path;
    if (!path) return;
    const { src, srcset, sizes } = slideSources(path);
    els.img.sizes = sizes;
    els.img.srcset = srcset;
    els.img.src = src;
    els.img.alt = alt;
  }

  function preload(i) {
    const next = steps[i];
    const path = next?.slide;
    if (!path) return;
    const { src, srcset, sizes } = slideSources(path);
    Object.assign(new Image(), { sizes, srcset, src });
  }

  function showQuiz(step, i) {
    els.quiz.hidden = false;
    els.quiz.replaceChildren();
    mountQuiz(els.quiz, step.quiz, {
      passingScore: course.passingScore,
      best: progress.quizzes[step.quiz.id] ?? null,
      onFinish: ({ best, passed, actions }) => {
        progress.quizzes[step.quiz.id] = best;
        save();
        const justCompleted = checkComplete();
        renderProgress();
        const next = steps[i + 1];
        if (passed && next) {
          const link = Object.assign(document.createElement('a'), { className: 'button', href: `#${next.id}`, textContent: 'Continue' });
          actions.append(link);
        }
        if (justCompleted) els.announce.textContent = 'Course complete.';
      },
    });
  }

  function showStep(i, { focus = true } = {}) {
    index = i;
    const step = steps[i];
    home.hidden = true;
    section.hidden = false;

    els.crumb.textContent = crumbFor(step);
    els.title.textContent = step.title;
    root.querySelectorAll('[data-goto]').forEach((link) => {
      if (Number(link.dataset.goto) === i) link.setAttribute('aria-current', 'step');
      else link.removeAttribute('aria-current');
    });

    showSlide(step.slide, step.type === 'intro' ? `Course overview slide: ${course.title}` : `Slide: ${step.title}`);

    const text = step.type === 'intro' ? course.overview : step.body;
    els.text.hidden = !text;
    els.text.classList.toggle('lesson-text--plain', !step.slide);
    els.textLabel.textContent = step.type === 'intro' ? 'Course overview' : 'Lesson text';
    els.textLabel.hidden = !step.slide;
    if (step.slide) els.text.setAttribute('aria-labelledby', els.textLabel.id);
    else els.text.removeAttribute('aria-labelledby');
    els.body.innerHTML = text ? renderMarkdown(text, { headingLevel: step.slide ? 4 : 3 }) : '';

    els.quiz.hidden = true;
    if (step.type === 'quiz') showQuiz(step, i);
    else els.quiz.replaceChildren();

    const showAssignment = Boolean(course.completionAssignment) && step.id === lastLessonId;
    els.assignment.hidden = !showAssignment;
    if (showAssignment) els.assignmentText.value = progress.assignment ?? '';

    els.mark.hidden = step.type !== 'lesson';
    els.prev.disabled = i === 0;
    els.next.disabled = i === steps.length - 1;

    progress.last = step.id;
    save();
    renderProgress();
    preload(i + 1);

    els.announce.textContent = `${crumbFor(step)}: ${step.title}`;
    if (focus) {
      section.scrollIntoView({ block: 'start' });
      els.title.focus({ preventScroll: true });
    }
  }

  function showHome({ focus = false } = {}) {
    index = -1;
    section.hidden = true;
    home.hidden = false;
    renderHome();
    if (focus) {
      window.scrollTo(0, 0);
      document.getElementById('page-title')?.focus?.();
    }
  }

  const go = (i) => {
    if (i < 0 || i >= steps.length) return;
    location.hash = steps[i].id;
  };

  function route({ focus = true } = {}) {
    const hash = decodeURIComponent(location.hash.slice(1));
    const i = steps.findIndex((s) => s.id === hash);
    if (i === -1) {
      if (index !== -1) showHome({ focus });
      else renderHome();
      return;
    }
    showStep(i, { focus });
  }

  // ---------- Controls ----------
  els.prev.addEventListener('click', () => go(index - 1));
  els.next.addEventListener('click', () => go(index + 1));
  $('[data-home]').addEventListener('click', () => {
    history.pushState(null, '', location.pathname + location.search);
    showHome({ focus: true });
  });

  els.mark.addEventListener('click', () => {
    const step = steps[index];
    const done = !progress.lessons[step.id];
    if (done) progress.lessons[step.id] = new Date().toISOString();
    else delete progress.lessons[step.id];
    save();
    const justCompleted = checkComplete();
    renderProgress();
    els.announce.textContent = done ? `${step.title} marked complete.` : `${step.title} marked not complete.`;
    if (justCompleted) els.announce.textContent += ' Course complete.';

    // After the last lesson of a module, go straight to its quiz.
    const next = steps[index + 1];
    if (done && next?.type === 'quiz' && next.moduleIndex === step.moduleIndex && !isDone(next)) go(index + 1);
  });

  els.assignmentText.addEventListener('input', () => {
    clearTimeout(assignmentTimer);
    assignmentTimer = setTimeout(() => {
      progress.assignment = els.assignmentText.value;
      save();
    }, 300);
  });

  $('[data-zoom]').addEventListener('click', () => {
    const fallback = () => window.open(els.img.currentSrc || els.img.src, '_blank', 'noopener');
    if (document.fullscreenElement) document.exitFullscreen();
    else if (els.figure.requestFullscreen) els.figure.requestFullscreen().catch(fallback);
    else fallback();
  });

  document.addEventListener('keydown', (event) => {
    if (section.hidden || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    if (event.target.closest('input, textarea, select, [contenteditable]')) return;
    if (document.documentElement.classList.contains('nav-open') || document.querySelector('dialog[open]')) return;
    event.preventDefault();
    go(index + (event.key === 'ArrowRight' ? 1 : -1));
  });

  window.addEventListener('hashchange', () => route());
  window.addEventListener('storage', (event) => {
    if (event.key === storageKey(course.id)) {
      progress = loadProgress(course.id);
      renderProgress();
    }
  });

  els.img.loading = 'eager';
  route({ focus: false });
}
