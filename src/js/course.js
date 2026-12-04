/**
 * Course player. Mount on:
 *   <div data-course-player data-course="<slug>"
 *        [data-lesson-text="/courses/<slug>/lesson-text.txt"]
 *        [data-certificate="Certificate name"]></div>
 *
 * Renders src/data/courses/<slug>.json:
 *   { id, title, pdf, modules: [{ id, title, slides: [{ id, type, title, src, alt }] }] }
 * Slide types: "image" (a rendered course page) and "quiz" ({ quiz: "<quiz-id>" },
 * loaded from src/data/quizzes/<quiz-id>.json).
 *
 * Prev/Next buttons, Left/Right arrow keys, progress bar, module/lesson
 * sidebar (collapsible on small screens), "Mark complete" per lesson,
 * click-to-fullscreen slides, next slide preloaded, #lesson-<id> deep links.
 */
import * as progress from './progress.js';
import { mountQuiz } from './quiz.js';
import { parseLessonText, lessonToHtml } from './lesson-text.js';
import { escapeHtml as esc } from './include.js';

const courseFiles = import.meta.glob('../data/courses/*.json', { import: 'default' });
const quizFiles = import.meta.glob('../data/quizzes/*.json', { import: 'default' });
const WIDE = window.matchMedia('(min-width: 64em)');

const slideSources = (src) => ({
  src,
  srcset: `${src.replace(/\.webp$/, '-640.webp')} 640w, ${src.replace(/\.webp$/, '-1024.webp')} 1024w, ${src} 2047w`,
  sizes: '(min-width: 64em) 52rem, 100vw',
});

async function loadCourse(slug) {
  const load = courseFiles[`../data/courses/${slug}.json`];
  if (!load) throw new Error(`Course "${slug}" not found`);
  return load();
}

export async function mountCoursePlayer(root) {
  const slug = root.dataset.course;
  let course;
  try {
    course = await loadCourse(slug);
  } catch {
    root.innerHTML = '<p class="notice">This course could not be loaded. Please use the PDF download instead.</p>';
    return;
  }

  const lessons = course.modules.flatMap((module, moduleIndex) =>
    module.slides.map((slide) => ({ ...slide, module, moduleIndex })));
  const total = lessons.length;
  const showModules = course.modules.length > 1;
  const uid = `course-${course.id}`;
  let lessonText = [];
  let index = 0;

  root.classList.add('player');
  root.innerHTML = `
    <div class="player__progress">
      <div class="progress-bar" role="progressbar" aria-labelledby="${uid}-progress-text" aria-valuemin="0" aria-valuemax="${total}">
        <span class="progress-bar__fill"></span>
      </div>
      <p class="player__progress-text" id="${uid}-progress-text"></p>
    </div>
    <div class="player__complete" data-complete hidden></div>
    <div class="player__layout">
      <aside class="player__sidebar">
        <button class="player__toc-toggle" type="button" aria-expanded="false" aria-controls="${uid}-toc">
          <span>Lessons</span> <span class="player__toc-count" data-toc-count></span>
        </button>
        <nav class="player__toc" id="${uid}-toc" aria-label="Lessons in ${esc(course.title)}">
          <ol class="toc-modules">
            ${course.modules.map((module) => `
              <li>
                ${showModules ? `<p class="toc-module__title">${esc(module.title)}</p>` : ''}
                <ol class="toc-lessons">
                  ${module.slides.map((slide) => {
                    const i = lessons.findIndex((l) => l.id === slide.id && l.module === module);
                    return `<li><button class="toc-lesson" type="button" data-goto="${i}">
                      <span class="toc-lesson__mark" aria-hidden="true"></span>
                      <span class="toc-lesson__num">${i + 1}.</span>
                      <span class="toc-lesson__title">${esc(slide.title)}</span>
                      <span class="visually-hidden" data-done-label></span>
                    </button></li>`;
                  }).join('')}
                </ol>
              </li>`).join('')}
          </ol>
        </nav>
      </aside>

      <section class="player__main" aria-labelledby="${uid}-title">
        <p class="player__crumb" data-crumb></p>
        <h2 class="player__title" id="${uid}-title" tabindex="-1" data-title></h2>

        <figure class="slide" data-slide>
          <button class="slide__zoom" type="button" data-zoom>
            <img class="slide__img" alt="" width="2047" height="1366" decoding="async">
            <span class="slide__hint" aria-hidden="true">Full screen</span>
            <span class="visually-hidden">View this slide full screen</span>
          </button>
        </figure>
        <div class="player__quiz" data-quiz hidden></div>

        <div class="player__controls">
          <button class="button button--outline" type="button" data-prev><span aria-hidden="true">&larr;</span> Previous</button>
          <button class="button player__mark" type="button" aria-pressed="false" data-mark>
            <span class="player__mark-icon" aria-hidden="true"></span> Mark complete
          </button>
          <button class="button" type="button" data-next>Next <span aria-hidden="true">&rarr;</span></button>
        </div>
        <p class="player__keys">Tip: use the Left and Right arrow keys to move between lessons.</p>

        <section class="lesson-text" data-lesson-panel hidden aria-labelledby="${uid}-text-title">
          <h3 id="${uid}-text-title">Lesson text</h3>
          <div class="lesson-text__body" data-lesson-body></div>
        </section>

        <p class="player__tools cluster">
          <a class="button button--outline button--small" href="${esc(course.pdf)}" download>Download PDF<span class="visually-hidden">: ${esc(course.title)}</span></a>
          <button class="button button--outline button--small" type="button" data-reset>Reset progress</button>
        </p>
        <p class="visually-hidden" aria-live="polite" data-announce></p>
      </section>
    </div>`;

  const $ = (sel) => root.querySelector(sel);
  const els = {
    fill: $('.progress-bar__fill'), bar: $('.progress-bar'), progressText: $('.player__progress-text'),
    complete: $('[data-complete]'), toggle: $('.player__toc-toggle'), toc: $('.player__toc'), tocCount: $('[data-toc-count]'),
    crumb: $('[data-crumb]'), title: $('[data-title]'), figure: $('[data-slide]'), img: $('.slide__img'),
    quiz: $('[data-quiz]'), prev: $('[data-prev]'), next: $('[data-next]'), mark: $('[data-mark]'),
    panel: $('[data-lesson-panel]'), body: $('[data-lesson-body]'), announce: $('[data-announce]'),
  };

  // Written lesson text (optional), shown under each slide.
  if (root.dataset.lessonText) {
    try {
      const res = await fetch(root.dataset.lessonText);
      if (res.ok) lessonText = parseLessonText(await res.text());
    } catch { /* Panel stays hidden; slides and PDF still work. */ }
  }

  function setSidebar(open) {
    els.toggle.setAttribute('aria-expanded', String(open));
    els.toc.hidden = !open && !WIDE.matches;
  }
  setSidebar(false);
  els.toggle.addEventListener('click', () => setSidebar(els.toggle.getAttribute('aria-expanded') !== 'true'));
  WIDE.addEventListener('change', () => setSidebar(false));

  function renderProgress() {
    const state = progress.getCourse(course.id);
    const done = lessons.filter((l) => state.completed[l.id]).length;
    els.fill.style.width = `${(done / total) * 100}%`;
    els.bar.setAttribute('aria-valuenow', String(done));
    els.progressText.textContent = `${done} of ${total} lessons complete`;
    els.tocCount.textContent = `(${done}/${total})`;
    root.querySelectorAll('[data-goto]').forEach((btn) => {
      const isDone = Boolean(state.completed[lessons[Number(btn.dataset.goto)].id]);
      btn.classList.toggle('is-done', isDone);
      btn.querySelector('[data-done-label]').textContent = isDone ? ' (complete)' : '';
    });
    const lesson = lessons[index];
    els.mark.setAttribute('aria-pressed', String(Boolean(state.completed[lesson.id])));

    const allDone = done === total;
    els.complete.hidden = !allDone;
    if (allDone) {
      const cert = root.dataset.certificate;
      els.complete.innerHTML = `<p><strong>Course complete.</strong> You have finished all ${total} lessons of ${esc(course.title)}.`
        + `${cert ? ` Certificate: <strong>${esc(cert)}</strong>.` : ''}</p>`;
    }
  }

  async function show(i, { focusTitle = false } = {}) {
    index = Math.max(0, Math.min(total - 1, i));
    const lesson = lessons[index];
    const position = `Lesson ${index + 1} of ${total}`;
    els.crumb.textContent = showModules ? `${lesson.module.title} · ${position}` : position;
    els.title.textContent = lesson.title;

    root.querySelectorAll('[data-goto]').forEach((btn) => {
      if (Number(btn.dataset.goto) === index) btn.setAttribute('aria-current', 'step');
      else btn.removeAttribute('aria-current');
    });
    els.prev.disabled = index === 0;
    els.next.disabled = index === total - 1;

    const isQuiz = lesson.type === 'quiz';
    els.figure.hidden = isQuiz;
    els.quiz.hidden = !isQuiz;
    els.mark.hidden = isQuiz; // Quizzes complete themselves when passed.

    if (isQuiz) {
      await renderQuiz(lesson);
    } else {
      const { src, srcset, sizes } = slideSources(lesson.src);
      els.img.sizes = sizes;
      els.img.srcset = srcset;
      els.img.src = src;
      els.img.alt = lesson.alt || lesson.title;
      preload(index + 1);
    }

    const text = lessonText[index];
    els.panel.hidden = !text;
    if (text) els.body.innerHTML = lessonToHtml(text.lines);

    progress.setLast(course.id, lesson.id);
    history.replaceState(null, '', `#lesson-${lesson.id}`);
    renderProgress();
    els.announce.textContent = `${position}: ${lesson.title}`;
    if (focusTitle) els.title.focus();
  }

  function preload(i) {
    const next = lessons[i];
    if (!next || next.type !== 'image') return;
    const { src, srcset, sizes } = slideSources(next.src);
    Object.assign(new Image(), { sizes, srcset, src });
  }

  async function renderQuiz(lesson) {
    const load = quizFiles[`../data/quizzes/${lesson.quiz}.json`];
    if (!load) {
      els.quiz.innerHTML = '<p class="notice">This quiz has not been published yet.</p>';
      return;
    }
    const quiz = await load();
    els.quiz.innerHTML = `<h3 class="quiz__title">${esc(quiz.title)}</h3><div data-quiz-body></div>`;
    mountQuiz(els.quiz.querySelector('[data-quiz-body]'), quiz, {
      onComplete: (result) => {
        progress.saveQuiz(course.id, quiz.id, result);
        if (result.passed) progress.setComplete(course.id, lesson.id, true);
        renderProgress();
      },
    });
  }

  // Controls
  els.prev.addEventListener('click', () => show(index - 1));
  els.next.addEventListener('click', () => show(index + 1));
  els.mark.addEventListener('click', () => {
    const lesson = lessons[index];
    const done = !progress.getCourse(course.id).completed[lesson.id];
    progress.setComplete(course.id, lesson.id, done);
    renderProgress();
    els.announce.textContent = done ? `${lesson.title} marked complete.` : `${lesson.title} marked not complete.`;
  });
  root.querySelector('.toc-modules').addEventListener('click', (event) => {
    const btn = event.target.closest('[data-goto]');
    if (!btn) return;
    show(Number(btn.dataset.goto), { focusTitle: true });
    if (!WIDE.matches) setSidebar(false);
  });
  $('[data-reset]').addEventListener('click', () => {
    // eslint-disable-next-line no-alert
    if (!window.confirm(`Reset your progress for "${course.title}" in this browser?`)) return;
    progress.resetCourse(course.id);
    show(0, { focusTitle: true });
  });

  // Click a slide for full screen; Escape exits (browser default).
  $('[data-zoom]').addEventListener('click', () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else if (els.figure.requestFullscreen) els.figure.requestFullscreen().catch(() => window.open(els.img.currentSrc || els.img.src, '_blank', 'noopener'));
    else window.open(els.img.currentSrc || els.img.src, '_blank', 'noopener');
  });

  // Arrow keys move between lessons unless the user is in a form field or a dialog is open.
  document.addEventListener('keydown', (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    const target = event.target;
    if (target.closest('input, textarea, select, [contenteditable], dialog[open]')) return;
    if (document.documentElement.classList.contains('nav-open') || document.querySelector('dialog[open]')) return;
    event.preventDefault();
    show(index + (event.key === 'ArrowRight' ? 1 : -1));
  });

  window.addEventListener('progress-change', renderProgress);

  // Start: #lesson-<id> link, else last viewed lesson, else the first.
  const fromHash = location.hash.startsWith('#lesson-') ? location.hash.slice(8) : null;
  const resumeId = fromHash ?? progress.getCourse(course.id).last;
  const startAt = lessons.findIndex((l) => l.id === resumeId);
  els.img.loading = 'eager';
  await show(startAt === -1 ? 0 : startAt);
}

/** Fills [data-course-progress="<course id>"][data-total="N"] badges (catalog cards). */
export function mountProgressBadges() {
  const render = () => document.querySelectorAll('[data-course-progress]').forEach((el) => {
    const total = Number(el.dataset.total);
    const done = progress.completedCount(el.dataset.courseProgress);
    el.textContent = done === 0 ? 'Not started' : done >= total ? 'Completed' : `${done} of ${total} complete`;
    el.dataset.state = done === 0 ? 'new' : done >= total ? 'done' : 'started';
  });
  render();
  window.addEventListener('progress-change', render);
}
