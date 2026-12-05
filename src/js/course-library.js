/**
 * Course library (/courses/): search, track filter chips, per-course progress
 * and staff mode (?staff=1 also shows courses that still need content).
 * The cards themselves are static HTML from src/js/course-catalog.js.
 */
import { loadProgress, stepsDone } from './course-progress.js';

const isStaff = () => new URLSearchParams(location.search).get('staff') === '1';

function showProgress(card) {
  const progress = loadProgress(card.dataset.id);
  const total = Number(card.dataset.steps) || 0;
  const done = Math.min(stepsDone(progress), total);
  const pct = total ? Math.round((done / total) * 100) : 0;
  const complete = Boolean(progress.completedAt);

  card.querySelector('.progress-bar__fill').style.width = `${complete ? 100 : pct}%`;
  const text = card.querySelector('[data-card-progress-text]');
  text.className = complete ? 'progress-badge' : '';
  if (complete) text.dataset.state = 'done';
  else delete text.dataset.state;
  text.textContent = complete ? 'Completed' : done ? `${pct}% complete` : 'Not started';
  card.classList.toggle('is-complete', complete);
}

function showStaffInfo(card) {
  card.hidden = false;
  card.removeAttribute('data-staff-only');
  const badge = document.createElement('p');
  badge.className = 'lib-card__status';
  badge.textContent = `Status: ${card.dataset.status}`;
  card.querySelector('.lib-card__body').prepend(badge);
}

export function mountCourseLibrary(root) {
  const staff = isStaff();
  const cards = [...root.querySelectorAll('[data-course-card]')];
  const search = root.querySelector('[data-course-search]');
  const chips = [...root.querySelectorAll('[data-track-filter]')];
  const count = root.querySelector('[data-library-count]');
  const empty = root.querySelector('[data-library-empty]');
  const sections = [...root.querySelectorAll('[data-library-section]')];

  // Courses that need content stay out of the library unless in staff mode.
  const listed = cards.filter((card) => staff || !card.hasAttribute('data-staff-only'));
  if (staff) {
    cards.forEach(showStaffInfo);
    const note = document.createElement('p');
    note.className = 'lib-staff-note';
    note.textContent = 'Staff view: course status is shown, and courses that need content are listed.';
    root.prepend(note);
    // Keep staff mode when opening a course.
    root.querySelectorAll('[data-course-link]').forEach((a) => { a.search = '?staff=1'; });
  }

  // Search text: title plus description.
  const haystack = new Map(listed.map((card) => [card, [
    card.querySelector('[data-course-link]').textContent,
    card.querySelector('[data-course-desc]').textContent,
  ].join(' ').toLowerCase()]));

  listed.forEach(showProgress);

  let track = '';
  const apply = () => {
    const terms = search.value.toLowerCase().split(/\s+/).filter(Boolean);
    let shown = 0;
    for (const card of listed) {
      const text = haystack.get(card);
      const match = (!track || card.dataset.track === track) && terms.every((t) => text.includes(t));
      card.hidden = !match;
      if (match) shown += 1;
    }
    for (const section of sections) {
      section.hidden = !section.querySelector('[data-course-card]:not([hidden])');
    }
    empty.hidden = shown > 0;
    count.textContent = `${shown} ${shown === 1 ? 'course' : 'courses'}`;
  };

  chips.forEach((chip) => chip.addEventListener('click', () => {
    track = chip.dataset.trackFilter;
    chips.forEach((c) => c.setAttribute('aria-pressed', String(c === chip)));
    apply();
  }));
  search.addEventListener('input', apply);
  // Progress may change in another tab, or when coming back with the Back button.
  window.addEventListener('pageshow', () => listed.forEach(showProgress));
  window.addEventListener('storage', () => listed.forEach(showProgress));

  // Hide chips for tracks that have no listed course (e.g. only a needs-content course).
  chips.forEach((chip) => {
    if (chip.dataset.trackFilter && !listed.some((c) => c.dataset.track === chip.dataset.trackFilter)) {
      chip.parentElement.hidden = true;
    }
  });

  apply();
}
