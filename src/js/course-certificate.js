/**
 * Certificate page (/courses/<id>/certificate/). The learner types their name
 * and prints the certificate (print styles: letter, landscape, one page).
 * Available once the course is complete in this browser; staff mode
 * (?staff=1) shows a preview dated today.
 */
import { loadProgress } from './course-progress.js';
import {
  loadCourse, isStaff, formatDate, getLearnerName, setLearnerName, getLearnerEmail, validEmail, wireReport,
} from './course-completion.js';

export async function mountCertificate(root) {
  const id = root.dataset.course;
  const staff = isStaff();
  const status = root.querySelector('[data-cert-status]');
  const form = root.querySelector('[data-cert-form]');
  const input = root.querySelector('[data-cert-input]');
  const error = root.querySelector('[data-cert-error]');
  const cert = root.querySelector('[data-certificate]');
  const nameEl = root.querySelector('[data-cert-name]');
  const report = root.querySelector('[data-cert-report]');
  if (staff) root.querySelector('[data-back-link]').search = '?staff=1';

  const course = await loadCourse(id);
  const progress = loadProgress(id);
  const complete = Boolean(progress.completedAt);

  status.replaceChildren();
  if (!complete && !staff) {
    const p = document.createElement('p');
    p.className = 'notice';
    p.append('This course is not complete in this browser yet. Mark every lesson complete and pass every quiz, then come back here. ');
    const back = Object.assign(document.createElement('a'), { href: `/courses/${id}/`, textContent: 'Go to the course' });
    p.append(back);
    status.append(p);
    return;
  }
  if (!complete) {
    const p = Object.assign(document.createElement('p'), { className: 'notice', textContent: 'Staff preview: this course is not complete in this browser, so today’s date is shown.' });
    status.append(p);
  }

  root.querySelector('[data-cert-date]').textContent = formatDate(progress.completedAt ?? new Date().toISOString());
  form.hidden = false;
  cert.hidden = false;
  if (complete) report.hidden = false;

  // Report completion: sent to the Course Tracker when the learner's email is
  // remembered from the course page's completion box, otherwise an email.
  const reportStatus = Object.assign(document.createElement('p'), { className: 'completion__status', hidden: true });
  reportStatus.setAttribute('role', 'status');
  report.closest('p').after(reportStatus);
  const updateReport = wireReport(report, reportStatus, course, progress, {
    getLearner: () => ({ name: input.value.trim(), email: getLearnerEmail(), website: '' }),
    check: ({ name, email }) => {
      if (!name) {
        error.textContent = 'Type your name to report your completion.';
        error.hidden = false;
        input.setAttribute('aria-invalid', 'true');
        input.focus();
        return false;
      }
      if (!validEmail(email)) {
        location.href = report.href; // no email to send from: open the email instead
        return false;
      }
      return true;
    },
  });

  const update = () => {
    const name = input.value.trim();
    nameEl.textContent = name || 'Your name';
    nameEl.classList.toggle('is-placeholder', !name);
    updateReport();
  };
  input.value = getLearnerName();
  update();

  input.addEventListener('input', () => {
    setLearnerName(input.value.trim());
    error.hidden = true;
    input.removeAttribute('aria-invalid');
    update();
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!input.value.trim()) {
      error.textContent = 'Type your name to print the certificate.';
      error.hidden = false;
      input.setAttribute('aria-invalid', 'true');
      input.focus();
      return;
    }
    window.print();
  });
}
