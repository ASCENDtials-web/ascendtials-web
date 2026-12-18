/**
 * Shared by the course player and the certificate page: loading a course,
 * quiz scores, the learner's name and email, and "Report completion".
 *
 * Report completion POSTs the report to `completionEndpoint` in
 * src/data/site.json (a Google Apps Script web app that adds a row to the
 * Course Tracker's "Web Completions" tab, see apps-script/). If that is empty,
 * or the report can't be sent, it falls back to an email to `completionEmail`
 * (see README "Course Tracker").
 */
import site from '../data/site.json';
import { courseSteps } from './course-page.js';

const courseFiles = import.meta.glob('../data/courses/*.json', { import: 'default' });
const NAME_KEY = 'ascendtials:learner-name';
const EMAIL_KEY = 'ascendtials:learner-email';
const ENDPOINT = site.completionEndpoint ?? '';
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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

export function getLearnerEmail() {
  try {
    return localStorage.getItem(EMAIL_KEY) ?? '';
  } catch {
    return '';
  }
}

export function setLearnerEmail(email) {
  try {
    localStorage.setItem(EMAIL_KEY, email);
  } catch { /* storage blocked: the email is only kept on the page */ }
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
export function completionMailto(course, progress, name, email = '') {
  const { quizzes, overall } = quizScores(course, progress);
  const lines = [
    'Course completion report',
    '',
    `Name: ${name || '(not given)'}`,
    ...(email ? [`Email: ${email}`] : []),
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

/** The JSON body the Apps Script web app expects (see apps-script/Code.gs). */
export function completionReport(course, progress, name, email, website = '') {
  const { quizzes, overall } = quizScores(course, progress);
  const passed = courseSteps(course).filter((s) => s.type === 'quiz')
    .every((s) => progress.quizzes[s.quiz.id]?.passed);
  return {
    name,
    email,
    courseId: course.id,
    courseTitle: course.title,
    completedAt: progress.completedAt,
    overallScore: overall,
    passed: Boolean(progress.completedAt) && passed,
    quizzes: quizzes.map(({ label, best }) => ({ label, best })),
    assignment: progress.assignment?.trim() ?? '',
    pageUrl: `${location.origin}${location.pathname}`,
    website, // honeypot: always empty for people
  };
}

/**
 * Sends a report to completionEndpoint. Resolves to { ok: true } or
 * { ok: false, error } and never throws.
 *
 * Sent as text/plain (a "simple" request), so the browser sends no CORS
 * preflight, which Apps Script can't answer. Apps Script replies with a 302 to
 * script.googleusercontent.com, which fetch follows; that response carries
 * Access-Control-Allow-Origin: *, so the JSON answer can be read and a
 * validation error (e.g. the rate limit) is shown to the learner.
 *
 * If the answer can't be read as JSON even though the request reached the
 * server (status 2xx, an opaque response, or a body that isn't JSON), the
 * report is treated as sent: Apps Script only answers once doPost has run.
 * A failed request (offline, timeout, blocked) rejects inside fetch; we can't
 * tell whether the row was saved, so the learner is offered the email
 * fallback (at worst staff get the report twice).
 */
export async function sendCompletion(report) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    const res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(report),
      redirect: 'follow',
      signal: controller.signal,
    });
    if (res.type === 'opaque') return { ok: true, unconfirmed: true };
    let data = null;
    try {
      data = await res.json();
    } catch { /* not JSON: judged by the status below */ }
    if (data && typeof data.ok === 'boolean') return data.ok ? { ok: true } : { ok: false, error: String(data.error || '') };
    return res.ok ? { ok: true, unconfirmed: true } : { ok: false, error: '' };
  } catch {
    return { ok: false, error: '' };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Wires a "Report completion" link. With completionEndpoint set it POSTs the
 * report and shows the result in `status`; otherwise (or when sending fails)
 * it is a mailto: link. `getLearner()` returns { name, email, website }, and
 * `check(learner)` returns false to stop (after showing its own error).
 */
export function wireReport(link, status, course, progress, { getLearner, check = () => true }) {
  const update = () => {
    const { name, email } = getLearner();
    link.href = completionMailto(course, progress, name, email);
  };
  const show = (kind, ...content) => {
    status.className = `completion__status completion__status--${kind}`;
    status.replaceChildren(...content);
    status.hidden = false;
  };

  // Recomputed on click too, so a completion assignment edited later is included.
  link.addEventListener('click', async (event) => {
    update();
    if (!ENDPOINT) return; // plain mailto: link
    const learner = getLearner();
    event.preventDefault();
    if (link.getAttribute('aria-disabled') === 'true') return;
    if (!check(learner)) return;

    link.setAttribute('aria-disabled', 'true');
    show('pending', 'Sending…');
    const result = await sendCompletion(completionReport(course, progress, learner.name, learner.email, learner.website));
    link.removeAttribute('aria-disabled');
    if (result.ok) {
      show('success', 'Report sent. ASCENDtials staff will record your completion.');
      return;
    }
    const fallback = Object.assign(document.createElement('a'), {
      href: completionMailto(course, progress, learner.name, learner.email),
      textContent: 'Report by email instead',
    });
    show('error', `${result.error || 'The report could not be sent.'} `, fallback);
  });
  return update;
}

export const validEmail = (email) => EMAIL.test(email);

/**
 * Fills a completion box: name and email fields (the name is shared with the
 * certificate), "Get your certificate" and "Report completion".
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
  const emailInput = h('input', { id: `${uid}-email`, type: 'email', autocomplete: 'email', value: getLearnerEmail() });
  const error = h('p', { className: 'quiz__error', id: `${uid}-error`, hidden: true });
  // Honeypot for spam bots: hidden from people and screen readers, never focused.
  const trap = h('input', { type: 'text', name: 'website', tabIndex: -1, autocomplete: 'off' });
  const trapBox = h('div', { className: 'completion__trap' }, h('label', { textContent: 'Leave this empty' }, trap));
  trapBox.setAttribute('aria-hidden', 'true');
  const status = h('p', { className: 'completion__status', hidden: true });
  status.setAttribute('role', 'status');
  const report = h('a', { className: 'button button--outline', textContent: 'Report completion' });

  const clearError = (field) => {
    error.hidden = true;
    field.removeAttribute('aria-invalid');
    field.removeAttribute('aria-describedby');
  };
  const showError = (field, message) => {
    error.textContent = message;
    error.hidden = false;
    field.setAttribute('aria-invalid', 'true');
    field.setAttribute('aria-describedby', error.id);
    field.focus();
  };
  const update = wireReport(report, status, course, progress, {
    getLearner: () => ({ name: input.value.trim(), email: emailInput.value.trim(), website: trap.value }),
    check: ({ name, email }) => {
      if (!name) { showError(input, 'Type your name to report your completion.'); return false; }
      if (!validEmail(email)) { showError(emailInput, 'Type your email address to report your completion.'); return false; }
      return true;
    },
  });
  input.addEventListener('input', () => {
    setLearnerName(input.value.trim());
    clearError(input);
    update();
  });
  emailInput.addEventListener('input', () => {
    setLearnerEmail(emailInput.value.trim());
    clearError(emailInput);
    update();
  });
  update();
  box.append(
    h('p', {}, h('strong', {}, 'Course complete. '), `You finished ${course.title} on ${formatDate(progress.completedAt)}.`),
    h('div', { className: 'completion__name' }, h('label', { htmlFor: input.id, textContent: 'Your name (for the certificate and report)' }), input),
    h('div', { className: 'completion__name' }, h('label', { htmlFor: emailInput.id, textContent: 'Your email (for the report)' }), emailInput),
    trapBox,
    error,
    h('p', { className: 'cluster' },
      h('a', { className: 'button', href: `/courses/${course.id}/certificate/${staff ? '?staff=1' : ''}`, textContent: 'Get your certificate' }),
      report),
    status,
    h('p', {
      className: 'completion__note',
      textContent: ENDPOINT
        ? 'Report completion sends your name, email, scores and completion assignment to ASCENDtials staff so they can record it.'
        : 'Report completion opens an email to ASCENDtials staff so they can record it.',
    }),
  );
}
