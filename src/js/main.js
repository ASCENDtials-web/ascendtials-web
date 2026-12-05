/**
 * Entry module loaded by every page. Feature modules are imported on demand
 * only when their markup is present, so each page loads just what it uses.
 */
import { initNav } from './nav.js';

initNav();

const upcoming = document.querySelectorAll('[data-upcoming-events]');
if (upcoming.length) {
  import('./events.js').then(({ mountUpcoming }) => upcoming.forEach(mountUpcoming));
}

const calendar = document.querySelector('[data-calendar]');
if (calendar) {
  import('./calendar.js').then(({ mountCalendar }) => mountCalendar(calendar));
}

if (document.querySelector('a[data-lightbox]')) {
  import('./lightbox.js').then(({ initLightbox }) => initLightbox());
}

const library = document.querySelector('[data-course-library]');
if (library) {
  import('./course-library.js').then(({ mountCourseLibrary }) => mountCourseLibrary(library));
}

const player = document.querySelector('[data-course-player]');
if (player) {
  import('./course-player.js').then(({ mountCoursePlayer }) => mountCoursePlayer(player));
}

const certificate = document.querySelector('[data-certificate-page]');
if (certificate) {
  import('./course-certificate.js').then(({ mountCertificate }) => mountCertificate(certificate));
}
